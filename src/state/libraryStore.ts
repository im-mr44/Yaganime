import type { MediaItem, MediaMode, SearchScope } from "../types/media";

const STORAGE_KEY = "yaga.library.v1";
const MAX_RECENT_SEARCHES = 10;

export interface ContinueWatchingEntry {
  item: MediaItem;
  moduleId: string;
  progressSec: number;
  updatedAt: string;
}

export interface ContinueWatchingItem extends MediaItem {
  progressSec: number;
  updatedAt: string;
  requiresModuleSwitch: boolean;
}

export interface LibraryState {
  activeModuleId: string | null;
  mediaMode: MediaMode;
  favourites: MediaItem[];
  continueWatching: ContinueWatchingEntry[];
  recentSearches: string[];
  searchScope: SearchScope;
}

export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

const initialState: LibraryState = {
  activeModuleId: null,
  mediaMode: "video",
  favourites: [],
  continueWatching: [],
  recentSearches: [],
  searchScope: "all",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isMediaItem(value: unknown): value is MediaItem {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.moduleId === "string" &&
    (value.mode === "video" || value.mode === "music" || value.mode === "photo") &&
    typeof value.title === "string" &&
    typeof value.posterUrl === "string" &&
    (value.sourceKind === "local" ||
      value.sourceKind === "direct" ||
      value.sourceKind === "bridge")
  );
}

function normalizeState(value: unknown): LibraryState {
  if (!isRecord(value)) return { ...initialState };

  const favourites = Array.isArray(value.favourites)
    ? value.favourites.filter(isMediaItem)
    : [];
  const continueWatching = Array.isArray(value.continueWatching)
    ? value.continueWatching.filter(
        (entry): entry is ContinueWatchingEntry =>
          isRecord(entry) &&
          isMediaItem(entry.item) &&
          typeof entry.moduleId === "string" &&
          typeof entry.progressSec === "number" &&
          Number.isFinite(entry.progressSec) &&
          typeof entry.updatedAt === "string"
      )
    : [];
  const recentSearches = Array.isArray(value.recentSearches)
    ? value.recentSearches.filter(
        (search): search is string => typeof search === "string" && search.trim().length > 0
      )
    : [];

  return {
    activeModuleId:
      typeof value.activeModuleId === "string" ? value.activeModuleId : null,
    mediaMode:
      value.mediaMode === "music" || value.mediaMode === "photo"
        ? value.mediaMode
        : "video",
    favourites,
    continueWatching,
    recentSearches: deduplicateSearches(recentSearches),
    searchScope:
      value.searchScope === "local" || value.searchScope === "online"
        ? value.searchScope
        : "all",
  };
}

function deduplicateSearches(searches: string[]): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const search of searches) {
    const trimmed = search.trim();
    const key = trimmed.toLowerCase();
    if (!trimmed || seen.has(key)) continue;
    seen.add(key);
    unique.push(trimmed);
    if (unique.length === MAX_RECENT_SEARCHES) break;
  }
  return unique;
}

const defaultStorage: KeyValueStorage = {
  async getItem(key) {
    const storage = await import("@react-native-async-storage/async-storage");
    return storage.default.getItem(key);
  },
  async setItem(key, value) {
    const storage = await import("@react-native-async-storage/async-storage");
    await storage.default.setItem(key, value);
  },
};

export function selectFavourites(state: LibraryState): MediaItem[] {
  return [...state.favourites];
}

export function selectRecentSearches(state: LibraryState): string[] {
  return [...state.recentSearches];
}

export function selectContinueWatching(
  state: LibraryState,
  activeModuleId = state.activeModuleId
): ContinueWatchingItem[] {
  return [...state.continueWatching]
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    .map(({ item, moduleId, progressSec, updatedAt }) => ({
      ...item,
      moduleId,
      progressSec,
      updatedAt,
      requiresModuleSwitch: moduleId !== activeModuleId,
    }));
}

export class LibraryStore {
  private state: LibraryState = { ...initialState };
  private hydration?: Promise<void>;
  private writeQueue: Promise<void> = Promise.resolve();
  private readonly listeners = new Set<(state: LibraryState) => void>();

  constructor(private readonly storage: KeyValueStorage = defaultStorage) {}

  getState(): LibraryState {
    return this.state;
  }

  subscribe(listener: (state: LibraryState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    for (const listener of this.listeners) listener(this.state);
  }

  hydrate(): Promise<void> {
    if (!this.hydration) {
      this.hydration = this.storage
        .getItem(STORAGE_KEY)
        .then((serialized) => {
          if (serialized) this.state = normalizeState(JSON.parse(serialized) as unknown);
          this.notify();
        })
        .catch((error: unknown) => {
          this.hydration = undefined;
          throw error;
        });
    }
    return this.hydration;
  }

  private async update<T>(
    mutator: (state: LibraryState) => { state: LibraryState; result: T }
  ): Promise<T> {
    await this.hydrate();
    const write = this.writeQueue.then(async () => {
      const { state: next, result } = mutator(this.state);
      await this.storage.setItem(STORAGE_KEY, JSON.stringify(next));
      this.state = next;
      this.notify();
      return result;
    });
    this.writeQueue = write.then(
      () => undefined,
      () => undefined
    );
    return write;
  }

  async toggleFavourite(item: MediaItem): Promise<boolean> {
    return this.update((state) => {
      const currentlyFavourite = state.favourites.some(
        (favourite) => favourite.id === item.id && favourite.moduleId === item.moduleId
      );
      return {
        state: {
          ...state,
          favourites: currentlyFavourite
            ? state.favourites.filter(
                (favourite) =>
                  favourite.id !== item.id || favourite.moduleId !== item.moduleId
              )
            : [item, ...state.favourites],
        },
        result: !currentlyFavourite,
      };
    });
  }

  async recordSearch(search: string): Promise<void> {
    const trimmed = search.trim();
    if (!trimmed) return;
    await this.update((state) => ({
      state: {
        ...state,
        recentSearches: deduplicateSearches([trimmed, ...state.recentSearches]),
      },
      result: undefined,
    }));
  }

  async removeSearch(search: string): Promise<void> {
    const key = search.trim().toLocaleLowerCase();
    await this.update((state) => ({
      state: {
        ...state,
        recentSearches: state.recentSearches.filter(
          (entry) => entry.toLowerCase() !== key
        ),
      },
      result: undefined,
    }));
  }

  async clearSearchHistory(): Promise<void> {
    await this.update((state) => ({
      state: { ...state, recentSearches: [] },
      result: undefined,
    }));
  }

  async upsertProgress(item: MediaItem, progressSec: number): Promise<void> {
    if (!Number.isFinite(progressSec) || progressSec < 0) {
      throw new Error("Playback progress must be a non-negative number");
    }
    const entry: ContinueWatchingEntry = {
      item: { ...item, progressSec },
      moduleId: item.moduleId,
      progressSec,
      updatedAt: new Date().toISOString(),
    };
    await this.update((state) => ({
      state: {
        ...state,
        continueWatching: [
          entry,
          ...state.continueWatching.filter(
            (existing) =>
              existing.item.id !== item.id || existing.moduleId !== item.moduleId
          ),
        ],
      },
      result: undefined,
    }));
  }

  async switchModuleForItem(item: MediaItem): Promise<void> {
    await this.update((state) => ({
      state: {
        ...state,
        activeModuleId: item.moduleId,
        mediaMode: item.mode,
      },
      result: undefined,
    }));
  }

  async setSearchScope(searchScope: SearchScope): Promise<void> {
    await this.update((state) => ({
      state: { ...state, searchScope },
      result: undefined,
    }));
  }

  async setActiveModule(moduleId: string, mediaMode: MediaMode = "video"): Promise<void> {
    await this.update((state) => ({
      state: {
        ...state,
        activeModuleId: moduleId,
        mediaMode,
      },
      result: undefined,
    }));
  }
}

export const libraryStore = new LibraryStore();
