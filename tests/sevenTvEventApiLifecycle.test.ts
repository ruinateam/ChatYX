import { afterEach, expect, test } from "bun:test";
import { SevenTVEventApiService } from "~/services/chat/seven-tv/eventApi";
import { networkClient } from "~/services/network/networkClient";
import { ChatFeatureIntegrationService } from "~/services/chat/chatFeatureIntegration";
import { sevenTVEventApi } from "~/services/chat/seven-tv/eventApi";

const previousWindow = (globalThis as { window?: unknown }).window;
const previousWebSocket = globalThis.WebSocket;
const previousRequest = networkClient.request;

afterEach(() => {
  networkClient.request = previousRequest;
  globalThis.WebSocket = previousWebSocket;
  if (previousWindow === undefined)
    delete (globalThis as { window?: unknown }).window;
  else (globalThis as unknown as { window: unknown }).window = previousWindow;
});

test("a connect that finishes after a newer connect does not open a socket", async () => {
  const requests: Array<(response: Response) => void> = [];
  let sockets = 0;
  class FakeSocket {
    onopen?: () => void;
    onmessage?: (event: { data: string }) => void;
    onclose?: () => void;
    onerror?: () => void;
    constructor(_url: string) {
      sockets += 1;
    }
    close() {}
  }

  (globalThis as unknown as { window: unknown }).window = {
    setTimeout,
    clearTimeout,
  };
  globalThis.WebSocket = FakeSocket as unknown as typeof WebSocket;
  networkClient.request = (() =>
    new Promise<Response>((resolve) => {
      requests.push(resolve);
    })) as typeof networkClient.request;

  const api = new SevenTVEventApiService();
  const oldConnection = api.connect("111", () => {});
  api.disconnect();
  const newConnection = api.connect("222", () => {});

  requests[0](Response.json({ user: { id: "1" }, emote_set: { id: "2" } }));
  await oldConnection;
  expect(sockets).toBe(0);

  requests[1](Response.json({ user: { id: "3" }, emote_set: { id: "4" } }));
  await newConnection;
  expect(sockets).toBe(1);

  api.disconnect();
});

test("events from a closed socket cannot reconnect or feed the current owner", async () => {
  const sockets: Array<{
    onopen?: () => void;
    onmessage?: (event: { data: string }) => void;
    onclose?: () => void;
    onerror?: (error?: unknown) => void;
    close: () => void;
  }> = [];

  (globalThis as unknown as { window: unknown }).window = {
    setTimeout,
    clearTimeout,
  };
  globalThis.WebSocket = class {
    onopen?: () => void;
    onmessage?: (event: { data: string }) => void;
    onclose?: () => void;
    onerror?: (error?: unknown) => void;
    constructor(_url: string) {
      sockets.push(this);
    }
    close() {}
  } as unknown as typeof WebSocket;
  networkClient.request = (async () =>
    Response.json({
      user: { id: "1" },
      emote_set: { id: "2" },
      data: { cosmetics: { badges: [], paints: [] } },
    })) as typeof networkClient.request;

  const api = new SevenTVEventApiService();
  await api.connect("111", () => {});
  const oldSocket = sockets[0];
  api.disconnect();
  await api.connect("222", () => {});

  expect(sockets).toHaveLength(2);
  const currentSocket = sockets[1];

  oldSocket.onmessage?.({
    data: JSON.stringify({
      op: 1,
      d: { session_id: "stale", heartbeat_interval: 1000 },
    }),
  });
  oldSocket.onerror?.(new Error("late failure"));
  oldSocket.onclose?.();

  expect((api as unknown as { sessionId: unknown }).sessionId).toBeNull();
  expect(
    (api as unknown as { heartbeatInterval: unknown }).heartbeatInterval,
  ).toBeNull();
  expect(sockets).toHaveLength(2);
  expect((api as unknown as { ws: unknown }).ws).toBe(currentSocket);
  expect(
    (api as unknown as { reconnectTimeout: unknown }).reconnectTimeout,
  ).toBeNull();

  api.disconnect();
});

test("destroy during an in-flight connect leaves no orphan socket", async () => {
  let resolveRequest!: (response: Response) => void;
  let markStarted!: () => void;
  const started = new Promise<void>((resolve) => {
    markStarted = resolve;
  });
  let sockets = 0;

  (globalThis as unknown as { window: unknown }).window = {
    setTimeout,
    clearTimeout,
  };
  globalThis.WebSocket = class {
    onopen?: () => void;
    onmessage?: (event: { data: string }) => void;
    onclose?: () => void;
    onerror?: (error?: unknown) => void;
    constructor(_url: string) {
      sockets += 1;
    }
    close() {}
  } as unknown as typeof WebSocket;
  networkClient.request = (() => {
    markStarted();
    return new Promise<Response>((resolve) => {
      resolveRequest = resolve;
    });
  }) as typeof networkClient.request;

  sevenTVEventApi.disconnect();
  const service = new ChatFeatureIntegrationService({
    showFFZAPBadges: false,
    showBTTVBadges: false,
    showChatterinoBadges: false,
    showChatisBadges: false,
    enableBits: false,
    enable7TVEventAPI: true,
  });

  try {
    const initialization = service.initialize("123");
    await started;
    service.destroy();
    resolveRequest(
      Response.json({ user: { id: "1" }, emote_set: { id: "2" } }),
    );
    await initialization;

    expect(sockets).toBe(0);
  } finally {
    service.destroy();
    sevenTVEventApi.disconnect();
  }
});
