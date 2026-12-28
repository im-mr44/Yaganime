import { getBridgeUrl } from "../modules/init";
import type { StreamSource } from "../modules/baseModule";
import { resolveViaBridge } from "../bridge/client";
import { resolveDirect, type DirectResolverOptions } from "./directResolver";
import type { PlaybackRequest, PlaybackResolutionMode } from "../types/media";

export type ResolutionMode = PlaybackResolutionMode;

export interface ResolveStreamOptions {
  mode: ResolutionMode;
  bridgeUrl?: string;
  bridgeEnabled?: boolean;
  directResolverOptions?: DirectResolverOptions;
}

interface InternalResolveStreamOptions {
  mode?: ResolutionMode;
  bridgeUrl?: string;
  bridgeEnabled?: boolean;
  directResolverOptions?: DirectResolverOptions;
}

export function resolveStream(
  request: PlaybackRequest,
  options?: Omit<ResolveStreamOptions, "mode" | "bridgeUrl">
): Promise<StreamSource[]>;
export function resolveStream(
  targetUrl: string,
  options: ResolveStreamOptions
): Promise<StreamSource[]>;
export async function resolveStream(
  targetOrRequest: string | PlaybackRequest,
  options?: InternalResolveStreamOptions
): Promise<StreamSource[]> {
  const isPlaybackRequest = typeof targetOrRequest !== "string";
  const targetUrl = isPlaybackRequest ? targetOrRequest.targetUrl : targetOrRequest;
  const mode = isPlaybackRequest
    ? targetOrRequest.resolutionMode
    : options?.mode;
  if (!mode) throw new Error("A stream resolution mode is required");

  const bridgeUrl =
    (isPlaybackRequest ? targetOrRequest.bridgeUrl : undefined) ??
    options?.bridgeUrl ??
    getBridgeUrl();
  const bridgeEnabled = options?.bridgeEnabled ?? true;
  const directResolverOptions = options?.directResolverOptions;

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
