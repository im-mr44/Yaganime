import { resolveViaBridge } from "../bridge/client";
import type { ScraperModule } from "./baseModule";
import { ModuleRegistry } from "./registry";

export const DEFAULT_BRIDGE_URL = "http://127.0.0.1:3000";
export const MOCK_MODULE_ID = "mock-placeholder";

export const moduleRegistry = new ModuleRegistry();

const mockModule: ScraperModule = {
  id: MOCK_MODULE_ID,
  name: "Mock Bridge (placeholder)",
  category: "Anime",
  engine: "Mock Demo",
  enabled: true,
  bridgeUrl: DEFAULT_BRIDGE_URL,
  resolveStreams(targetUrl) {
    return resolveViaBridge(mockModule.bridgeUrl ?? DEFAULT_BRIDGE_URL, targetUrl);
  },
};

moduleRegistry.register(mockModule);

export function setBridgeUrl(bridgeUrl: string): void {
  for (const module of moduleRegistry.listEnabled()) {
    module.bridgeUrl = bridgeUrl;
  }

  const mock = moduleRegistry.get(MOCK_MODULE_ID);
  if (mock) mock.bridgeUrl = bridgeUrl;
}

export function getBridgeUrl(): string {
  return moduleRegistry.get(MOCK_MODULE_ID)?.bridgeUrl ?? DEFAULT_BRIDGE_URL;
}
