import type { StreamSource } from "../modules/baseModule";

const DIRECT_MEDIA_EXTENSION = /\.(?:m3u8|mpd|mp4|m4v|mov|webm|m4a|mp3)$/i;

export interface DirectResolverOptions {
  endpoint?: string;
  timeoutMs?: number;
  requestHeaders?: Record<string, string>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseStreams(data: unknown): StreamSource[] {
  if (!isRecord(data) || !Array.isArray(data.streams)) {
    throw new Error("Direct resolver response must contain a streams array");
  }

  return data.streams.map((stream): StreamSource => {
    if (!isRecord(stream) || typeof stream.url !== "string") {
      throw new Error("Direct resolver returned an invalid stream");
    }

    const url = new URL(stream.url);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new Error("Direct resolver returned a stream with an unsupported URL scheme");
    }

    const source: StreamSource = { url: url.toString() };
    if (typeof stream.quality === "string") source.quality = stream.quality;
    if (typeof stream.label === "string") source.label = stream.label;

    if (stream.headers !== undefined) {
      if (!isRecord(stream.headers)) {
        throw new Error("Direct resolver returned invalid stream headers");
      }
      const headers: Record<string, string> = {};
      for (const [name, value] of Object.entries(stream.headers)) {
        if (typeof value !== "string") {
          throw new Error("Direct resolver returned invalid stream headers");
        }
        headers[name] = value;
      }
      source.headers = headers;
    }
    return source;
  });
}

export async function resolveDirectPlaceholder(
  _targetUrl: string
): Promise<StreamSource[]> {
  return [];
}

export async function resolveDirect(
  targetUrl: string,
  options: DirectResolverOptions = {}
): Promise<StreamSource[]> {
  const parsedTarget = new URL(targetUrl);
  if (parsedTarget.protocol !== "http:" && parsedTarget.protocol !== "https:") {
    throw new Error("Target URL must use HTTP or HTTPS");
  }

  if (DIRECT_MEDIA_EXTENSION.test(parsedTarget.pathname)) {
    return [{ url: parsedTarget.toString(), quality: "Direct URL" }];
  }

  if (!options.endpoint) {
    return resolveDirectPlaceholder(targetUrl);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 8000);

  try {
    const response = await fetch(options.endpoint, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...options.requestHeaders,
      },
      body: JSON.stringify({ url: targetUrl }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Direct resolver request failed with status ${response.status}`);
    }

    return parseStreams(await response.json());
  } finally {
    clearTimeout(timer);
  }
}
