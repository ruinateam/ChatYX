import { TWITCH_CONFIG } from "~/config/twitch";
import { networkClient } from "./networkClient";

/**
 * Requests a Twitch-backed primary URL and falls back to a public mirror when
 * the project backend is unavailable.
 *
 * The backend is optional: when `VITE_API_URL` is unset, relative primary URLs
 * are skipped entirely and only the public fallback is requested. Public
 * fallbacks always go through the RTE route, which is the only path that can
 * reach third-party hosts.
 */
export async function fetchTwitchWithFallback(
  primaryUrl: string,
  fallbackUrl: string | null = null,
  options?: RequestInit,
): Promise<Response> {
  const requestFallback = (url: string) =>
    networkClient.request(url, { route: "rte", init: options });

  if (!TWITCH_CONFIG.backendConfigured && primaryUrl.startsWith("/")) {
    if (fallbackUrl) return requestFallback(fallbackUrl);
    return new Response(JSON.stringify({ error: "API unavailable" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const response = await fetch(primaryUrl, options);
    if (response.ok) return response;

    if (fallbackUrl) {
      const fallback = await requestFallback(fallbackUrl);
      if (fallback.ok) return fallback;
    }

    return response;
  } catch (error) {
    if (fallbackUrl) {
      try {
        const fallback = await requestFallback(fallbackUrl);
        if (fallback.ok) return fallback;
      } catch {
        /* fallback also failed, fall through */
      }
    }
    throw error;
  }
}
