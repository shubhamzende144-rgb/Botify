/** The live Render origin. Exact host only — not a wildcard. */
export const RENDER_ORIGIN = "https://botify-x03q.onrender.com";

const LOCAL_DEV_ORIGINS = [
  "http://localhost:8080",
  "http://127.0.0.1:8080",
  "http://[::1]:8080",
] as const;

export type AuthBaseURL =
  | string
  | { allowedHosts: string[]; protocol: "auto"; fallback: string };

/** Origin only. Rejects paths, credentials, and non-http(s) values. */
export function exactOrigin(value: string | undefined): string | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;
    if (!url.hostname || url.hostname.includes("*")) return null;
    return url.origin;
  } catch {
    return null;
  }
}

function unique(values: Array<string | null>): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value)))];
}

/**
 * Preview keeps a dynamic base URL. A deployed origin becomes the canonical
 * base URL (OAuth redirect_uri) and is added to trustedOrigins. Local loopback
 * stays trusted so email sign-in on port 8080 still works.
 */
export function resolveAuthOrigins(input: {
  betterAuthUrl?: string;
  renderExternalUrl?: string;
  onRender?: boolean;
  previewHosts: readonly string[];
}): { baseURL: AuthBaseURL; trustedOrigins: string[] } {
  const configured = unique([
    exactOrigin(input.betterAuthUrl),
    exactOrigin(input.renderExternalUrl),
    input.onRender ? RENDER_ORIGIN : null,
  ]);
  if (configured.length === 0) {
    const allowedHosts = [...input.previewHosts, "localhost", "127.0.0.1", "[::1]"];
    return {
      baseURL: { allowedHosts, protocol: "auto", fallback: "http://localhost:8080" },
      trustedOrigins: [
        ...input.previewHosts,
        ...input.previewHosts.flatMap((host) => [`https://${host}`, `http://${host}`]),
        ...LOCAL_DEV_ORIGINS,
      ],
    };
  }
  const baseURL = exactOrigin(input.betterAuthUrl) ?? exactOrigin(input.renderExternalUrl) ?? configured[0];
  return {
    baseURL,
    trustedOrigins: unique([baseURL, ...configured, ...LOCAL_DEV_ORIGINS]),
  };
}
