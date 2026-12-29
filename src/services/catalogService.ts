import { loadBridgeUrl, loadResolutionMode } from "../bridge/settings";
import { mockCatalog } from "../catalog/mockCatalog";
import { MOCK_MODULE_ID, moduleRegistry } from "../modules/init";
import type {
  MediaItem,
  MediaMode,
  ModuleDescriptor,
  PlaybackRequest,
  SearchScope,
} from "../types/media";
import { libraryStore, selectContinueWatching } from "../state/libraryStore";
import { resolveStream } from "../resolvers/resolveStream";
import type { StreamSource } from "../modules/baseModule";

const PLACEHOLDER_POSTER = "https://example.invalid/mock-poster.jpg";

export interface CatalogContext {
  signal: AbortSignal;
  mode: MediaMode;
  activeModule: ModuleDescriptor | null;
  modules: ModuleDescriptor[];
}

export interface CatalogDetails extends MediaItem {
  description?: string;
  episodes: MediaItem[];
}

export interface HomeFeed {
  items: MediaItem[];
  continueWatching: ReturnType<typeof selectContinueWatching>;
}

export interface CatalogAdapter {
  fetchHomeFeed(context: CatalogContext): Promise<MediaItem[]>;
  searchCatalog(
    query: string,
    context: CatalogContext & { scope: SearchScope }
  ): Promise<MediaItem[]>;
  getItemDetails(id: string, context: CatalogContext): Promise<CatalogDetails | null>;
  resolvePlaybackTarget(
    item: MediaItem,
    context: CatalogContext
  ): Promise<string | null>;
}

export type CatalogAdapterKind = "remote-catalog" | "local-index" | "fixture";

export interface CatalogServiceConfig {
  adapter: CatalogAdapterKind;
  timeoutMs?: number;
  remoteCatalogAdapter?: CatalogAdapter;
  localIndexAdapter?: CatalogAdapter;
  fixtureAdapter?: CatalogAdapter;
}

export interface CatalogRequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface ResolvedPlaybackTarget {
  request: PlaybackRequest;
  streams: StreamSource[];
}

function moduleDescriptor(module: NonNullable<ReturnType<typeof moduleRegistry.get>>): ModuleDescriptor {
  return {
    id: module.id,
    name: module.name,
    category: module.category,
    engine: module.engine,
    enabled: module.enabled,
    bridgeUrl: module.bridgeUrl,
  };
}

function fixtureItems(mode: MediaMode): MediaItem[] {
  return mockCatalog.map((title) => ({
    id: title.id,
    moduleId: MOCK_MODULE_ID,
    mode,
    title: title.title,
    posterUrl: PLACEHOLDER_POSTER,
    sourceKind: "local",
    badges: ["Mock", "Placeholder"],
  }));
}

function fixtureDetails(id: string, mode: MediaMode): CatalogDetails | null {
  const title = mockCatalog.find((entry) => entry.id === id);
  if (title) {
    return {
      ...fixtureItems(mode).find((item) => item.id === title.id)!,
      description: title.description,
      episodes: title.episodes.map((episode) => ({
        id: episode.id,
        moduleId: MOCK_MODULE_ID,
        mode,
        title: episode.title,
        posterUrl: PLACEHOLDER_POSTER,
        episodeId: episode.id,
        sourceKind: "local",
        badges: ["Mock", "Placeholder"],
      })),
    };
  }

  const episode = mockCatalog.flatMap((entry) => entry.episodes).find((entry) => entry.id === id);
  if (!episode) return null;
  const parent = mockCatalog.find((entry) =>
    entry.episodes.some((candidate) => candidate.id === episode.id)
  );
  return {
    id: episode.id,
    moduleId: MOCK_MODULE_ID,
    mode,
    title: episode.title,
    posterUrl: PLACEHOLDER_POSTER,
    episodeId: episode.id,
    sourceKind: "local",
    badges: ["Mock", "Placeholder"],
    description: parent?.title,
    episodes: [],
  };
}

export const fixtureAdapter: CatalogAdapter = {
  async fetchHomeFeed(context) {
    return fixtureItems(context.mode);
  },
  async searchCatalog(query, context) {
    const normalized = query.trim().toLocaleLowerCase();
    return fixtureItems(context.mode).filter((item) =>
      item.title.toLocaleLowerCase().includes(normalized)
    );
  },
  async getItemDetails(id, context) {
    return fixtureDetails(id, context.mode);
  },
  async resolvePlaybackTarget(item) {
    const episodeId = item.episodeId ?? item.id;
    return mockCatalog
      .flatMap((title) => title.episodes)
      .find((episode) => episode.id === episodeId)?.targetUrl ?? null;
  },
};

export const localIndexAdapter: CatalogAdapter = {
  async fetchHomeFeed() {
    return [];
  },
  async searchCatalog() {
    return [];
  },
  async getItemDetails() {
    return null;
  },
  async resolvePlaybackTarget() {
    return null;
  },
};

export const remoteCatalogAdapter: CatalogAdapter = {
  async fetchHomeFeed() {
    return [];
  },
  async searchCatalog() {
    return [];
  },
  async getItemDetails() {
    return null;
  },
  async resolvePlaybackTarget() {
    return null;
  },
};

function withTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  options: CatalogRequestOptions,
  defaultTimeoutMs: number
): Promise<T> {
  if (options.signal?.aborted) {
    return Promise.reject(new Error("Catalog request was aborted"));
  }

  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? defaultTimeoutMs;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return Promise.reject(new Error("Catalog timeout must be a positive number"));
  }
  const abortFromCaller = () => controller.abort();
  options.signal?.addEventListener("abort", abortFromCaller, { once: true });

  let timer: ReturnType<typeof setTimeout>;
  let rejectAbort: (error: Error) => void = () => undefined;
  const aborted = new Promise<never>((_, reject) => {
    rejectAbort = reject;
  });
  const onAbort = () => rejectAbort(new Error("Catalog request was aborted"));
  controller.signal.addEventListener("abort", onAbort, { once: true });
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Catalog request timed out after ${timeoutMs}ms`));
      controller.abort();
    }, timeoutMs);
  });

  return Promise.race([
    Promise.resolve().then(() => operation(controller.signal)),
    timeout,
    aborted,
  ]).finally(() => {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", abortFromCaller);
    controller.signal.removeEventListener("abort", onAbort);
  });
}

function matchesScope(item: MediaItem, scope: SearchScope): boolean {
  if (scope === "all") return true;
  return scope === "local" ? item.sourceKind === "local" : item.sourceKind !== "local";
}

export class CatalogService {
  private readonly adapter: CatalogAdapter;
  private readonly timeoutMs: number;
  private readonly preparedPlaybackTargets = new Map<string, ResolvedPlaybackTarget>();

  constructor(
    config: CatalogServiceConfig,
    private readonly store = libraryStore
  ) {
    this.timeoutMs = config.timeoutMs ?? 8000;
    switch (config.adapter) {
      case "remote-catalog":
        this.adapter = config.remoteCatalogAdapter ?? remoteCatalogAdapter;
        break;
      case "local-index":
        this.adapter = config.localIndexAdapter ?? localIndexAdapter;
        break;
      case "fixture":
        this.adapter = config.fixtureAdapter ?? fixtureAdapter;
        break;
    }
  }

  private getContext(signal: AbortSignal): CatalogContext {
    const modules = moduleRegistry.listEnabled().map(moduleDescriptor);
    const activeModuleId =
      this.store.getState().activeModuleId ?? modules[0]?.id ?? null;
    const activeModule =
      modules.find((module) => module.id === activeModuleId) ?? modules[0] ?? null;
    return {
      signal,
      mode: this.store.getState().mediaMode,
      activeModule,
      modules,
    };
  }

  private async ensureActiveModule(): Promise<void> {
    const state = this.store.getState();
    if (state.activeModuleId) return;
    const firstEnabledModule = moduleRegistry.listEnabled()[0];
    if (firstEnabledModule) {
      await this.store.setActiveModule(firstEnabledModule.id, state.mediaMode);
    }
  }

  async fetchHomeFeed(options: CatalogRequestOptions = {}): Promise<HomeFeed> {
    await this.store.hydrate();
    await this.ensureActiveModule();
    const items = await withTimeout(
      (signal) => this.adapter.fetchHomeFeed(this.getContext(signal)),
      options,
      this.timeoutMs
    );
    return {
      items: items.filter((item) => item.mode === this.store.getState().mediaMode),
      continueWatching: selectContinueWatching(
        this.store.getState(),
        this.store.getState().activeModuleId ??
          moduleRegistry.listEnabled()[0]?.id ??
          null
      ),
    };
  }

  async prefetchHomeFeed(options: CatalogRequestOptions = {}): Promise<void> {
    await this.fetchHomeFeed(options);
  }

  async searchCatalog(
    query: string,
    options: CatalogRequestOptions & { scope?: SearchScope } = {}
  ): Promise<MediaItem[]> {
    await this.store.hydrate();
    await this.ensureActiveModule();
    const scope = options.scope ?? this.store.getState().searchScope;
    if (!query.trim()) return [];
    const items = await withTimeout(
      (signal) =>
        this.adapter.searchCatalog(query, {
          ...this.getContext(signal),
          scope,
        }),
      options,
      this.timeoutMs
    );
    return items.filter(
      (item) =>
        item.mode === this.store.getState().mediaMode && matchesScope(item, scope)
    );
  }

  async getItemDetails(
    id: string,
    options: CatalogRequestOptions = {}
  ): Promise<CatalogDetails | null> {
    await this.store.hydrate();
    await this.ensureActiveModule();
    return withTimeout(
      (signal) =>
        this.adapter.getItemDetails(id, this.getContext(signal)),
      options,
      this.timeoutMs
    );
  }

  async resolvePlaybackTarget(
    item: MediaItem,
    options: CatalogRequestOptions = {}
  ): Promise<ResolvedPlaybackTarget> {
    await this.store.hydrate();
    await this.ensureActiveModule();
    const targetUrl = await withTimeout(
      (signal) =>
        this.adapter.resolvePlaybackTarget(item, this.getContext(signal)),
      options,
      this.timeoutMs
    );
    if (!targetUrl) {
      throw new Error(`No playback target is available for "${item.title}"`);
    }

    const [bridgeUrl, resolutionMode] = await Promise.all([
      loadBridgeUrl(),
      loadResolutionMode(),
    ]);
    const request: PlaybackRequest = {
      item,
      targetUrl,
      resolutionMode,
      bridgeUrl,
    };
    const module = moduleRegistry.get(item.moduleId);
    const streams = await resolveStream(request, {
      bridgeEnabled: module?.enabled ?? false,
    });
    const resolved = { request, streams };
    this.preparedPlaybackTargets.set(this.itemKey(item), resolved);
    return resolved;
  }

  consumePreparedPlaybackTarget(item: MediaItem): ResolvedPlaybackTarget | undefined {
    const key = this.itemKey(item);
    const resolved = this.preparedPlaybackTargets.get(key);
    this.preparedPlaybackTargets.delete(key);
    return resolved;
  }

  private itemKey(item: MediaItem): string {
    return `${item.moduleId}:${item.id}`;
  }
}

export const catalogService = new CatalogService({ adapter: "fixture" });
