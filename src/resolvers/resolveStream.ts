import { getBridgeUrl } from "../modules/init";
import type { StreamSource } from "../modules/baseModule";
import { resolveViaBridge } from "../bridge/client";
import { resolveDirect, type DirectResolverOptions } from "./directResolver";
import type { PlaybackRequest, PlaybackResolutionMode } from "../types/media";
import {
  cacheResolution,
  getCachedResolution,
} from "../state/resolverCache";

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

  if (mode === "bridge-only" && !bridgeEnabled) {
    throw new Error("The Bridge module is disabled in Settings.");
  }

  const cached =
    mode === "direct-first" && !bridgeEnabled
      ? undefined
      : getCachedResolution(mode, targetUrl);
  if (cached) return cached;

  let streams: StreamSource[];
  if (mode === "bridge-only") {
    if (!bridgeEnabled) {
      throw new Error("The Bridge module is disabled in Settings.");
    }
    streams = await resolveViaBridge(bridgeUrl, targetUrl);
  } else if (mode === "direct-only") {
    streams = await resolveDirect(targetUrl, directResolverOptions);
  } else {
    try {
      streams = await resolveDirect(targetUrl, directResolverOptions);
    } catch (error) {
      console.warn("Direct resolution failed; trying the local Bridge.", error);
      streams = [];
    }

    if (streams.length === 0) {
      if (!bridgeEnabled) {
        throw new Error("Direct resolution found no streams and the Bridge module is disabled.");
      }
      streams = await resolveViaBridge(bridgeUrl, targetUrl);
    }
  }

  cacheResolution(mode, targetUrl, streams);
  return streams;
}
