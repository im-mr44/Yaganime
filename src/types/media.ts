import type { EngineType, ModuleCategory } from "../modules/baseModule";

export type MediaMode = "video" | "music" | "photo";
export type SearchScope = "all" | "local" | "online";
export type PlaybackResolutionMode = "direct-first" | "direct-only" | "bridge-only";

export interface ModuleDescriptor {
  id: string;
  name: string;
  category: ModuleCategory;
  engine: EngineType;
  enabled: boolean;
  bridgeUrl?: string;
}

export interface MediaItem {
  id: string;
  moduleId: string;
  mode: MediaMode;
  title: string;
  posterUrl: string;
  backdropUrl?: string;
  episodeId?: string;
  durationSec?: number;
  progressSec?: number;
  sourceKind: "local" | "direct" | "bridge";
  badges?: string[];
}

export interface PlaybackRequest {
  item: MediaItem;
  targetUrl: string;
  resolutionMode: PlaybackResolutionMode;
  bridgeUrl?: string;
}
