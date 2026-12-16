import { expect, it } from "vitest";
import { createNativeStorage, type NativeInvoke } from "../../../apps/desktop/src/storage";
import corpus from "../../test-fixtures/workspace-cases.json";
import { workspaceSchema } from "./index";

it("carries native revisions across load, write, deletion and the next write", async () => {
  let revision = 5;
  const invoke: NativeInvoke = async <T>(
    command: string,
    args?: Record<string, unknown>,
  ): Promise<T> => {
    if (command === "load_workspace")
      return { payload: JSON.stringify(corpus.base), revision } as T;
    expect(args?.expectedRevision).toBe(revision);
    if (command === "save_workspace")
      expect(JSON.parse(String(args?.payload))).toEqual(corpus.base);
    revision++;
    return revision as T;
  };
  const storage = createNativeStorage(invoke);
  const workspace = workspaceSchema.parse(await storage.load());
  await storage.save(workspace);
  await storage.clear();
  await storage.save(workspace);
  expect(revision).toBe(8);
});

it("blocks writes without a loaded revision and presents native conflicts as errors", async () => {
  let calls = 0;
  const invoke: NativeInvoke = async <T>(command: string): Promise<T> => {
    calls++;
    if (command === "load_workspace") return { payload: null, revision: 2 } as T;
    throw "Local data changed in another window. Reload before saving.";
  };
  const storage = createNativeStorage(invoke);
  const workspace = workspaceSchema.parse(corpus.base);
  await expect(storage.save(workspace)).rejects.toThrow("Reload local data");
  expect(calls).toBe(0);
  await storage.load();
  await expect(storage.save(workspace)).rejects.toThrow("Reload before saving");
});
