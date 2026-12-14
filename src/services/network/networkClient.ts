import {
  canRouteThroughRte,
  requestThroughRte,
  rewriteRteHttpUrl,
  rewriteRteWebSocketUrl,
  setRteProxyEnabled,
} from "./rteProxyTransport";

export type NetworkRoute = "direct" | "rte" | "rte-required";

export type NetworkRequestOptions = {
  route?: NetworkRoute;
  init?: RequestInit;
};

export type NetworkTimedRequestOptions = NetworkRequestOptions & {
  /** Abort the request after this many milliseconds. Defaults to 8000. */
  timeoutMs?: number;
};

const DEFAULT_REQUEST_TIMEOUT_MS = 8000;

/**
 * Runs `operation` with a controller that aborts on the caller's signal or on
 * the timeout. The timeout stays armed until the operation settles, so a body
 * read is bounded as well as the headers.
 */
async function withAbortTimeout<T>(
  options: NetworkTimedRequestOptions,
  operation: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const controller = new AbortController();
  const externalSignal = options.init?.signal;
  const abortFromExternalSignal = () => controller.abort();

  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else
      externalSignal.addEventListener("abort", abortFromExternalSignal, {
        once: true,
      });
  }

  const timeout = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await operation(controller.signal);
  } finally {
    globalThis.clearTimeout(timeout);
    externalSignal?.removeEventListener("abort", abortFromExternalSignal);
  }
}

export const networkClient = {
  request(
    target: string,
    options: NetworkRequestOptions = {},
  ): Promise<Response> {
    const route = options.route ?? "direct";
    const init = options.init;
    if (route === "direct") return fetch(target, init);

    if (route === "rte-required" && !canRouteThroughRte(target)) {
      return Promise.reject(
        new Error(`RTE route is not available for ${target}`),
      );
    }

    return requestThroughRte(
      target,
      init,
      route === "rte-required" ? true : undefined,
    );
  },

  /**
   * Request with a hard timeout covering the response body too. An external
   * `init.signal` still aborts the request immediately.
   */
  requestWithTimeout(
    target: string,
    options: NetworkTimedRequestOptions = {},
  ): Promise<Response> {
    return withAbortTimeout(options, (signal) =>
      networkClient.request(target, {
        route: options.route,
        init: { ...options.init, signal },
      }),
    );
  },

  /** Request, require a 2xx response, and parse the JSON body under the same timeout. */
  requestJson<T = unknown>(
    target: string,
    options: NetworkTimedRequestOptions = {},
  ): Promise<T> {
    return withAbortTimeout(options, async (signal) => {
      const response = await networkClient.request(target, {
        route: options.route,
        init: { ...options.init, signal },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return (await response.json()) as T;
    });
  },

  resolveHttpUrl(target: string, route: NetworkRoute = "direct"): string {
    if (route === "direct") return target;
    const rewritten = rewriteRteHttpUrl(
      target,
      route === "rte-required" ? true : undefined,
    );
    if (route === "rte-required" && rewritten === target) {
      throw new Error(`RTE route is not available for ${target}`);
    }
    return rewritten;
  },

  resolveWebSocketUrl(target: string, route: NetworkRoute = "direct"): string {
    if (route === "direct") return target;
    const rewritten = rewriteRteWebSocketUrl(
      target,
      route === "rte-required" ? true : undefined,
    );
    if (route === "rte-required" && rewritten === target) {
      throw new Error(`RTE route is not available for ${target}`);
    }
    return rewritten;
  },
};

export { canRouteThroughRte, setRteProxyEnabled };
