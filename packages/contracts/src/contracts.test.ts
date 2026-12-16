import { describe, expect, it } from "vitest";
import fixture from "../../test-fixtures/manual-event.json";
import { activityEventSchema, ingestionBatchSchema, workspaceSchema } from "./index";

describe("activity contract", () => {
  it("accepts the shared manual fixture", () =>
    expect(activityEventSchema.parse(fixture)).toEqual(fixture));
  it.each([
    { end: fixture.start },
    { end: "2026-12-01T00:00:00Z" },
    { end: "2026-12-31T00:00:00Z" },
    { timezone: "Imaginary/Zone" },
    { schemaVersion: 2 },
    { id: "not-an-id" },
    { title: "private" },
    { url: "https://private.example" },
    { appId: "private.exe" },
    { evidence: "observed" },
    { source: "desktop", evidence: "observed" },
  ])("rejects invalid or private fields: %j", (patch) =>
    expect(activityEventSchema.safeParse({ ...fixture, ...patch }).success).toBe(false),
  );
  it("rejects unexpected ownership and mismatched device fields", () => {
    expect(
      ingestionBatchSchema.safeParse({
        schemaVersion: 1,
        deviceId: fixture.id,
        generation: 1,
        events: [fixture],
      }).success,
    ).toBe(false);
    expect(activityEventSchema.safeParse({ ...fixture, userId: fixture.id }).success).toBe(false);
  });
  it("rejects duplicate IDs and dangling category references", () => {
    const workspace = {
      schemaVersion: 1,
      deviceId: fixture.deviceId,
      events: [fixture],
      categories: [],
      corrections: [],
      rules: [],
      consent: { capture: false, sync: false, allowedApps: [], revision: 0 },
    };
    expect(workspaceSchema.safeParse(workspace).success).toBe(false);
    expect(
      workspaceSchema.safeParse({
        ...workspace,
        events: [
          { ...fixture, categoryId: null },
          { ...fixture, categoryId: null },
        ],
      }).success,
    ).toBe(false);
  });
});
