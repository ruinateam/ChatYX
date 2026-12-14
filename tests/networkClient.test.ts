import { afterEach, expect, test } from "bun:test";
import { networkClient } from "~/services/network/networkClient";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("requestJson parses a successful response", async () => {
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ value: 42 }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })) as unknown as typeof fetch;

  await expect(
    networkClient.requestJson("https://example.test/data"),
  ).resolves.toEqual({
    value: 42,
  });
});

test("requestJson treats a non-2xx response as an error", async () => {
  globalThis.fetch = (async () =>
    new Response("missing", { status: 404 })) as unknown as typeof fetch;

  await expect(
    networkClient.requestJson("https://example.test/data"),
  ).rejects.toThrow("HTTP 404");
});

test("requestWithTimeout aborts a request that never settles", async () => {
  globalThis.fetch = ((_input: RequestInfo | URL, init?: RequestInit) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () =>
        reject(new DOMException("aborted", "AbortError")),
      );
    })) as unknown as typeof fetch;

  await expect(
    networkClient.requestWithTimeout("https://example.test/slow", {
      timeoutMs: 5,
    }),
  ).rejects.toThrow();
});

test("requestWithTimeout honours an external abort signal", async () => {
  globalThis.fetch = ((_input: RequestInfo | URL, init?: RequestInit) =>
    new Promise((_resolve, reject) => {
      if (init?.signal?.aborted) {
        reject(new DOMException("aborted", "AbortError"));
        return;
      }
      init?.signal?.addEventListener("abort", () =>
        reject(new DOMException("aborted", "AbortError")),
      );
    })) as unknown as typeof fetch;

  const controller = new AbortController();
  controller.abort();

  await expect(
    networkClient.requestWithTimeout("https://example.test/slow", {
      timeoutMs: 10_000,
      init: { signal: controller.signal },
    }),
  ).rejects.toThrow();
});

test("requestJson keeps the timeout armed while reading the body", async () => {
  globalThis.fetch = ((_input: RequestInfo | URL, init?: RequestInit) =>
    Promise.resolve({
      ok: true,
      status: 200,
      json: () =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          );
        }),
    } as unknown as Response)) as unknown as typeof fetch;

  await expect(
    networkClient.requestJson("https://example.test/stalled-body", {
      timeoutMs: 5,
    }),
  ).rejects.toThrow();
});
