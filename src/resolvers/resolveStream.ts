import { getBridgeUrl } from "../modules/init";
import type { StreamSource } from "../modules/baseModule";
import { resolveViaBridge } from "../bridge/client";
import { resolveDirect, type DirectResolverOptions } from "./directResolver";

export type ResolutionMode = "direct-first" | "direct-only" | "bridge-only";

interface ResolveStreamOptions {
  mode: ResolutionMode;
  bridgeUrl?: string;
  bridgeEnabled?: boolean;
  directResolverOptions?: DirectResolverOptions;
}

export async function resolveStream(
  targetUrl: string,
  {
    mode,
    bridgeUrl = getBridgeUrl(),
    bridgeEnabled = true,
    directResolverOptions,
  }: ResolveStreamOptions
): Promise<StreamSource[]> {
  if (mode === "bridge-only") {
    if (!bridgeEnabled) {
      throw new Error("The Bridge module is disabled in Settings.");
    }
    return resolveViaBridge(bridgeUrl, targetUrl);
  }

  if (mode === "direct-only") {
    return resolveDirect(targetUrl, directResolverOptions);
  }

  try {
    const directStreams = await resolveDirect(targetUrl, directResolverOptions);
    if (directStreams.length > 0) return directStreams;
  } catch (error) {
    console.warn("Direct resolution failed; trying the local Bridge.", error);
  }

  if (!bridgeEnabled) {
    throw new Error("Direct resolution found no streams and the Bridge module is disabled.");
  }

  return resolveViaBridge(bridgeUrl, targetUrl);
}
