import { describe, expect, it } from "vitest";
import corpus from "../../test-fixtures/workspace-cases.json";
import {
  reportSchema,
  reviewSchema,
  shareExportSchema,
  sourceConnectionSchema,
  timeBudgetSchema,
  workspaceSchema,
} from "./index";

describe("shared workspace compatibility corpus", () => {
  it.each(corpus.cases)("$name", ({ patches, valid }) => {
    const workspace = structuredClone(corpus.base);
    for (const patch of patches) {
      let cursor = workspace as unknown as Record<string, unknown>;
      for (const part of patch.path.slice(0, -1)) cursor = cursor[part] as Record<string, unknown>;
      cursor[patch.path.at(-1)!] = structuredClone(patch.value);
    }
    expect(workspaceSchema.safeParse(workspace).success).toBe(valid);
  });
});

const id = corpus.base.events[0].id;
const categoryId = corpus.base.categories[0].id;
const budget = { id, categoryId, weekStart: "2026-12-07", timezone: "Asia/Kolkata", revision: 1 };
describe("domain contracts", () => {
  it("accepts optional targets, zero limits, and bounded ranges", () => {
    expect(
      timeBudgetSchema.safeParse({ ...budget, kind: "target", targetMs: 3600000 }).success,
    ).toBe(true);
    expect(timeBudgetSchema.safeParse({ ...budget, kind: "limit", maximumMs: 0 }).success).toBe(
      true,
    );
    expect(
      timeBudgetSchema.safeParse({ ...budget, kind: "range", minimumMs: 0, maximumMs: 1000 })
        .success,
    ).toBe(true);
    expect(
      timeBudgetSchema.safeParse({ ...budget, kind: "range", minimumMs: 2, maximumMs: 1 }).success,
    ).toBe(false);
    expect(
      timeBudgetSchema.safeParse({
        ...budget,
        weekStart: "2026-02-30",
        kind: "target",
        targetMs: 1,
      }).success,
    ).toBe(false);
  });
  it("keeps private reflections bounded and adjustment references unique", () => {
    const review = {
      id,
      weekStart: "2026-12-07",
      timezone: "UTC",
      reflection: "Made time for rest",
      budgetAdjustmentIds: [id],
      revision: 1,
    };
    expect(reviewSchema.safeParse(review).success).toBe(true);
    expect(reviewSchema.safeParse({ ...review, reflection: "x".repeat(4001) }).success).toBe(false);
    expect(reviewSchema.safeParse({ ...review, budgetAdjustmentIds: [id, id] }).success).toBe(
      false,
    );
  });
  it("rejects reports that invent coverage or lose elapsed time", () => {
    const report = {
      id,
      startDate: "2026-12-07",
      endDateExclusive: "2026-12-14",
      timezone: "UTC",
      generatedAt: "2026-12-14T00:00:00Z",
      elapsedMs: 1000,
      classifiedMs: 300,
      observedMs: 0,
      totals: [
        { categoryId, durationMs: 300 },
        { categoryId: null, durationMs: 700 },
      ],
      resolverVersion: 2,
      inputRevision: 1,
    };
    expect(reportSchema.safeParse(report).success).toBe(true);
    expect(reportSchema.safeParse({ ...report, observedMs: 1001 }).success).toBe(false);
    expect(reportSchema.safeParse({ ...report, elapsedMs: 2000 }).success).toBe(false);
    expect(reportSchema.safeParse({ ...report, classifiedMs: 0 }).success).toBe(false);
    expect(
      reportSchema.safeParse({ ...report, totals: [...report.totals, report.totals[0]] }).success,
    ).toBe(false);
  });
  it("shares selected category IDs without raw activity fields", () => {
    const share = {
      id,
      reportId: id,
      generatedAt: "2026-12-14T00:00:00Z",
      categoryIds: [categoryId],
      includeDates: false,
      layout: "story",
      format: "png",
    };
    expect(shareExportSchema.safeParse(share).success).toBe(true);
    expect(shareExportSchema.safeParse({ ...share, appId: "private.exe" }).success).toBe(false);
    expect(
      shareExportSchema.safeParse({ ...share, publicUrl: "https://example.com" }).success,
    ).toBe(false);
  });
  it("requires consent for connected sources and never accepts tokens", () => {
    const source = {
      id,
      deviceId: null,
      source: "calendar",
      status: "connected",
      consentRevision: 1,
      scopes: ["schedule"],
      lastObservedAt: null,
    };
    expect(sourceConnectionSchema.safeParse(source).success).toBe(true);
    expect(sourceConnectionSchema.safeParse({ ...source, consentRevision: 0 }).success).toBe(false);
    expect(sourceConnectionSchema.safeParse({ ...source, token: "secret" }).success).toBe(false);
  });
});
