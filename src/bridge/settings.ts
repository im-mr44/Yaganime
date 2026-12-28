import AsyncStorage from "@react-native-async-storage/async-storage";
import { DEFAULT_BRIDGE_URL, setBridgeUrl } from "../modules/init";
import type { ResolutionMode } from "../resolvers/resolveStream";

const BRIDGE_URL_STORAGE_KEY = "yaga.bridgeUrl";
const RESOLUTION_MODE_STORAGE_KEY = "yaga.resolutionMode";
export const DEFAULT_RESOLUTION_MODE: ResolutionMode = "direct-first";

const resolutionModes = new Set<ResolutionMode>([
  "direct-first",
  "direct-only",
  "bridge-only",
]);

function normalizeBridgeUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error("Enter a valid bridge URL, such as http://127.0.0.1:3000");
  }

  if (
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    url.username ||
    url.password
  ) {
    throw new Error("Bridge URL must use HTTP or HTTPS and cannot include credentials");
  }

  return url.toString().replace(/\/$/, "");
}

export async function loadBridgeUrl(): Promise<string> {
  const saved = await AsyncStorage.getItem(BRIDGE_URL_STORAGE_KEY);
  const bridgeUrl = saved ? normalizeBridgeUrl(saved) : DEFAULT_BRIDGE_URL;
  setBridgeUrl(bridgeUrl);
  return bridgeUrl;
}

export async function saveBridgeUrl(value: string): Promise<string> {
  const bridgeUrl = normalizeBridgeUrl(value);
  await AsyncStorage.setItem(BRIDGE_URL_STORAGE_KEY, bridgeUrl);
  setBridgeUrl(bridgeUrl);
  return bridgeUrl;
}

export async function loadResolutionMode(): Promise<ResolutionMode> {
  const saved = await AsyncStorage.getItem(RESOLUTION_MODE_STORAGE_KEY);
  if (saved && resolutionModes.has(saved as ResolutionMode)) {
    return saved as ResolutionMode;
  }
  return DEFAULT_RESOLUTION_MODE;
}

export async function saveResolutionMode(mode: ResolutionMode): Promise<void> {
  if (!resolutionModes.has(mode)) {
    throw new Error("Choose a supported resolution mode");
  }
  await AsyncStorage.setItem(RESOLUTION_MODE_STORAGE_KEY, mode);
}
