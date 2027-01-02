const CONFIGURED_SERVER_URL = (
  process.env.NEXT_PUBLIC_SERVER_URL || "http://localhost:4000"
).replace(/\/+$/, "");

function isLocalhostUrl(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(url);
}

/**
 * Resolves the REST API base URL.
 * - On localhost, uses NEXT_PUBLIC_SERVER_URL (default http://localhost:4000).
 * - On deployed browser hosts, returns "" so REST calls use the same-origin
 *   Next.js /api/* rewrite and do not rely on backend CORS configuration.
 */
export function getApiBaseUrl(): string {
  if (typeof window !== "undefined") {
    const { hostname } = window.location;
    const isLocalBrowser = hostname === "localhost" || hostname === "127.0.0.1";
    // Production and preview browser REST calls go through the Next.js /api
    // rewrite. This keeps auth, rooms, and LiveKit token requests same-origin
    // and avoids failures when the backend's CORS allowlist is incomplete.
    // Socket.IO still uses the configured backend origin below because it
    // needs a native WebSocket connection.
    if (!isLocalBrowser) {
      return "";
    }
  }
  return CONFIGURED_SERVER_URL;
}

/**
 * Resolves the Socket.IO server URL.
 * - On localhost, uses NEXT_PUBLIC_SERVER_URL (default http://localhost:4000).
 * - On proxied development preview hosts (e.g. https://3000-<id>.e2b.app), maps to the
 *   corresponding port-4000 preview origin (https://4000-<id>.e2b.app) so
 *   native WebSocket connections work seamlessly.
 */
export function getSocketServerUrl(): string {
  if (typeof window !== "undefined") {
    const { hostname, protocol, origin } = window.location;
    const isLocalBrowser = hostname === "localhost" || hostname === "127.0.0.1";
    if (!isLocalBrowser && isLocalhostUrl(CONFIGURED_SERVER_URL)) {
      const e2bMatch = hostname.match(/^3000-(.+\.e2b\.app)$/i);
      if (e2bMatch) {
        return `${protocol}//4000-${e2bMatch[1]}`;
      }
      return origin;
    }
  }
  return CONFIGURED_SERVER_URL;
}

