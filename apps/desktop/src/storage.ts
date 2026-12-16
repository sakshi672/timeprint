import type { Workspace } from "@timeprint/contracts";
import type { StorageAdapter } from "@timeprint/ui";

export type NativeInvoke = <T>(command: string, args?: Record<string, unknown>) => Promise<T>;

export function createNativeStorage(invoke: NativeInvoke): StorageAdapter {
  let revision: number | null = null;
  async function command<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
    try {
      return await invoke<T>(name, args);
    } catch (cause) {
      throw new Error(typeof cause === "string" ? cause : "Native storage is unavailable.");
    }
  }
  function expectedRevision() {
    if (revision === null) throw new Error("Reload local data before saving or deleting.");
    return revision;
  }
  return {
    async load() {
      const snapshot = await command<{ payload: string | null; revision: number }>(
        "load_workspace",
      );
      revision = snapshot.revision;
      return snapshot.payload ? JSON.parse(snapshot.payload) : null;
    },
    async save(workspace: Workspace) {
      revision = await command<number>("save_workspace", {
        payload: JSON.stringify(workspace),
        expectedRevision: expectedRevision(),
      });
    },
    async clear() {
      revision = await command<number>("clear_workspace", { expectedRevision: expectedRevision() });
    },
  };
}
