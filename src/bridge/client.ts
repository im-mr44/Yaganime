import type { StreamSource } from "../modules/baseModule";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function resolveViaBridge(
  bridgeUrl: string,
  targetUrl: string,
  timeoutMs = 12000
): Promise<StreamSource[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${bridgeUrl.replace(/\/$/, "")}/resolve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: targetUrl }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Bridge request failed with status ${response.status}`);
    }

    const data: unknown = await response.json();
    if (!isRecord(data) || !Array.isArray(data.streams)) {
      throw new Error("Bridge response must contain a streams array");
    }

    return data.streams.map((stream): StreamSource => {
      if (!isRecord(stream) || typeof stream.url !== "string") {
        throw new Error("Bridge returned an invalid stream");
      }

      const parsedUrl = new URL(stream.url);
      if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
        throw new Error("Bridge returned a stream with an unsupported URL scheme");
      }

      const source: StreamSource = { url: parsedUrl.toString() };
      if (typeof stream.quality === "string") source.quality = stream.quality;
      if (typeof stream.label === "string") source.label = stream.label;

      if (stream.headers !== undefined) {
        if (!isRecord(stream.headers)) {
          throw new Error("Bridge returned invalid stream headers");
        }
        const headers: Record<string, string> = {};
        for (const [name, value] of Object.entries(stream.headers)) {
          if (typeof value !== "string") {
            throw new Error("Bridge returned invalid stream headers");
          }
          headers[name] = value;
        }
        source.headers = headers;
      }
      return source;
    });
  } finally {
    clearTimeout(timer);
  }
}
