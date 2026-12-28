import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import {
  ALLOWED_WEB_ORIGINS,
  BRIDGE_HOST,
  BRIDGE_PORT,
  MAX_PAYLOAD_BYTES,
  REQUEST_TIMEOUT_MS,
} from "./config.js";
import { resolveMock } from "./resolvers/mockResolver.js";

class HttpError extends Error {
  constructor(
    readonly statusCode: number,
    message: string
  ) {
    super(message);
  }
}

function respond(
  response: ServerResponse,
  statusCode: number,
  body: Record<string, unknown>
): void {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(body));
}

function applyLocalCors(request: IncomingMessage, response: ServerResponse): boolean {
  const origin = request.headers.origin;
  if (!origin) return true;
  if (!ALLOWED_WEB_ORIGINS.has(origin)) return false;

  response.setHeader("Access-Control-Allow-Origin", origin);
  response.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type");
  response.setHeader("Vary", "Origin");
  return true;
}

function readJsonBody(request: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const contentLength = Number(request.headers["content-length"] ?? 0);
    if (contentLength > MAX_PAYLOAD_BYTES) {
      request.resume();
      reject(new HttpError(413, "Request body is too large"));
      return;
    }

    const chunks: Buffer[] = [];
    let size = 0;
    let oversized = false;

    request.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_PAYLOAD_BYTES) {
        oversized = true;
        chunks.length = 0;
        return;
      }
      if (!oversized) chunks.push(chunk);
    });
    request.on("end", () => {
      if (oversized) {
        reject(new HttpError(413, "Request body is too large"));
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown);
      } catch {
        reject(new HttpError(400, "Request body must be valid JSON"));
      }
    });
    request.on("aborted", () => reject(new HttpError(400, "Request was interrupted")));
    request.on("error", (error) => reject(error));
  });
}

function validateTargetUrl(body: unknown): string {
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    typeof (body as { url?: unknown }).url !== "string"
  ) {
    throw new HttpError(400, "Expected a JSON object with a string url");
  }

  const value = (body as { url: string }).url.trim();
  if (!value || value.length > 2048) {
    throw new HttpError(400, "url must be between 1 and 2048 characters");
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new HttpError(400, "url must be an absolute HTTP or HTTPS URL");
  }
  if ((url.protocol !== "http:" && url.protocol !== "https:") || url.username || url.password) {
    throw new HttpError(400, "url must use HTTP or HTTPS and cannot include credentials");
  }
  return url.toString();
}

async function resolveWithTimeout(targetUrl: string): Promise<Awaited<ReturnType<typeof resolveMock>>> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      resolveMock(targetUrl),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new HttpError(504, "Stream resolution timed out")),
          REQUEST_TIMEOUT_MS
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const server = createServer(async (request, response) => {
  if (!applyLocalCors(request, response)) {
    respond(response, 403, { error: "Origin is not allowed" });
    return;
  }

  if (request.method === "OPTIONS") {
    response.writeHead(204);
    response.end();
    return;
  }

  if (request.method !== "POST" || request.url !== "/resolve") {
    respond(response, 404, { error: "Not found" });
    return;
  }

  if (!request.headers["content-type"]?.toLowerCase().startsWith("application/json")) {
    respond(response, 415, { error: "Content-Type must be application/json" });
    return;
  }

  try {
    const body = await readJsonBody(request);
    const targetUrl = validateTargetUrl(body);
    const streams = await resolveWithTimeout(targetUrl);
    respond(response, 200, { streams });
  } catch (error) {
    if (response.headersSent || response.destroyed) return;
    if (error instanceof HttpError) {
      respond(response, error.statusCode, { error: error.message });
      return;
    }
    console.error("Bridge request failed:", error);
    respond(response, 500, { error: "Bridge request failed" });
  }
});

server.requestTimeout = REQUEST_TIMEOUT_MS;
server.headersTimeout = REQUEST_TIMEOUT_MS + 1000;
server.listen(BRIDGE_PORT, BRIDGE_HOST, () => {
  console.log(`Yaga mock Bridge listening on http://${BRIDGE_HOST}:${BRIDGE_PORT}`);
});
