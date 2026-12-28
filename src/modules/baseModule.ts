export type EngineType = "Mock Demo" | "HTTP" | "Headless Browser";
export type ModuleCategory = "Anime" | "Movies & TV" | "Drama" | "Cartoons";

export interface StreamSource {
  url: string;
  quality?: string;
  label?: string;
  headers?: Record<string, string>;
}

export interface ScraperModule {
  id: string;
  name: string;
  category: ModuleCategory;
  engine: EngineType;
  enabled: boolean;
  bridgeUrl?: string;
  resolveStreams(targetUrl: string): Promise<StreamSource[]>;
}
