import { afterEach, expect, test } from "bun:test";
import { SevenTVEventApiService } from "~/services/chat/seven-tv/eventApi";
import { networkClient } from "~/services/network/networkClient";

const previousWindow = (globalThis as { window?: unknown }).window;
const previousWebSocket = globalThis.WebSocket;
const previousRequest = networkClient.request;

afterEach(() => {
  networkClient.request = previousRequest;
  globalThis.WebSocket = previousWebSocket;
  if (previousWindow === undefined) delete (globalThis as { window?: unknown }).window;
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
