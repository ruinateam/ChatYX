import { expect, test } from "bun:test";
import {
  SETUP_STORAGE_KEYS,
  readStoredSetupValue,
  writeStoredSetupValue,
  type StorageLike,
} from "~/services/storage/setupStorage";

function memoryStorage(initial: Record<string, string> = {}): StorageLike & {
  values: Map<string, string>;
} {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: (key) => {
      values.delete(key);
    },
  };
}

test("stored setup keys keep their public names", () => {
  // These addresses are part of the persisted contract. Renaming one is a
  // migration, not a cleanup, so this test fails loudly instead.
  expect(SETUP_STORAGE_KEYS).toEqual({
    config: "chatyx.setup.config.v1",
    twitchChannel: "chatyx.setup.twitchChannel",
    previewStageBackdrop: "chatyx.setup.previewStageBackdrop",
    previewStageColor: "chatyx.setup.previewStageColor",
    templates: "chatyx.setup.templates.v1",
  });
});

test("writes a trimmed value and removes the key when it becomes empty", () => {
  const storage = memoryStorage();

  writeStoredSetupValue("chatyx.setup.twitchChannel", "  streamer  ", storage);
  expect(readStoredSetupValue("chatyx.setup.twitchChannel", storage)).toBe(
    "streamer",
  );

  writeStoredSetupValue("chatyx.setup.twitchChannel", "   ", storage);
  expect(storage.values.has("chatyx.setup.twitchChannel")).toBe(false);
});

test("a blocked storage surface never breaks setup", () => {
  const throwing: StorageLike = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
    removeItem: () => {
      throw new Error("blocked");
    },
  };

  expect(readStoredSetupValue("missing", throwing)).toBe("");
  expect(() =>
    writeStoredSetupValue("missing", "value", throwing),
  ).not.toThrow();
});
