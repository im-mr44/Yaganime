const parsedPort = Number(process.env.BRIDGE_PORT ?? 3000);

if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
  throw new Error("BRIDGE_PORT must be an integer between 1 and 65535");
}

export const BRIDGE_HOST = "127.0.0.1";
export const BRIDGE_PORT = parsedPort;
export const REQUEST_TIMEOUT_MS = 12_000;
export const MAX_PAYLOAD_BYTES = 64 * 1024;
export const ALLOWED_WEB_ORIGINS = new Set([
  "http://localhost:8081",
  "http://127.0.0.1:8081",
]);
