import { describe, expect, it } from "vitest";
import fixture from "../../test-fixtures/manual-event.json";
import { type ActivityEvent, type Correction } from "@timeprint/contracts";
import { csvExport, dayBounds, displayMinutes, resolveStatement, resolveWeek } from "./index";

const hour = 3600000;
const categoryA = fixture.categoryId;
const categoryB = "00000000-0000-4000-8000-000000000004";
const event = (patch: Partial<ActivityEvent> = {}): ActivityEvent =>
  ({ ...fixture, ...patch }) as ActivityEvent;
const input = { date: "2026-12-11", timezone: "UTC", now: Date.parse("2026-12-12T00:00:00Z") };
const resolve = (events: ActivityEvent[], corrections: Correction[] = []) =>
  resolveStatement({ ...input, events, corrections });

describe("time accounting", () => {
  it("retains every instant, including unknown gaps", () => {
    const result = resolve([event()]);
    expect(result.totals[categoryA]).toBe(hour);
    expect(result.totals.unclassified).toBe(23 * hour);
    expect(result.observedCoverage).toBe(0);
    expect(result.blocks.reduce((sum, block) => sum + block.end - block.start, 0)).toBe(24 * hour);
  });
  it("deduplicates retries and rejects changed payloads", () => {
    expect(resolve([event(), event()])).toEqual(resolve([event()]));
    expect(() => resolve([event(), event({ categoryId: categoryB })])).toThrow(
      "Conflicting event ID",
    );
  });
  it("counts overlap once and flags conflicting categories", () => {
    const result = resolve([event(), event({ id: categoryB, categoryId: categoryB })]);
    expect(result.classifiedMs).toBe(0);
    expect(result.blocks.find((block) => block.conflict)?.end).toBe(Date.parse(fixture.end));
  });
  it("lets confirmed manual time override automatic classification", () => {
    const result = resolve([
      event(),
      event({
        id: categoryB,
        categoryId: categoryB,
        source: "desktop",
        evidence: "observed",
        consentRevision: 1,
      }),
    ]);
    expect(result.totals[categoryA]).toBe(hour);
    expect(result.observedMs).toBe(hour);
    expect(result.reviewMs).toBe(hour);
    expect(result.blocks.find((block) => block.needsReview)?.categoryId).toBe(categoryA);
  });
  it("does not ask for review when capture agrees or has no category", () => {
    const observed = { source: "desktop", evidence: "observed", consentRevision: 1 } as const;
    expect(resolve([event(), event({ id: categoryB, ...observed })]).reviewMs).toBe(0);
    expect(
      resolve([event(), event({ id: categoryB, ...observed, categoryId: null })]).reviewMs,
    ).toBe(0);
  });
  it("clears review once the user corrects the interval", () => {
    const result = resolve(
      [
        event(),
        event({
          id: categoryB,
          categoryId: categoryB,
          source: "desktop",
          evidence: "observed",
          consentRevision: 1,
        }),
      ],
      [
        {
          id: categoryA,
          start: fixture.start,
          end: fixture.end,
          operation: "classify",
          categoryId: categoryB,
          revision: 1,
        },
      ],
    );
    expect(result.reviewMs).toBe(0);
    expect(result.totals[categoryB]).toBe(hour);
  });
  it("keeps planned and secondary activity out of actual totals", () => {
    expect(
      resolve([event({ source: "calendar", evidence: "planned", consentRevision: 1 })])
        .classifiedMs,
    ).toBe(0);
    expect(resolve([event({ secondary: true })]).classifiedMs).toBe(0);
    expect(resolve([event({ secondary: true })]).secondaryMs).toBe(hour);
  });
  it("deduplicates secondary lanes independently from primary totals", () => {
    const result = resolve([
      event(),
      event({ id: categoryB, secondary: true }),
      event({ id: "00000000-0000-4000-8000-000000000005", secondary: true }),
    ]);
    expect(result.secondaryTotals[categoryA]).toBe(hour);
    expect(result.secondaryMs).toBe(hour);
    expect(result.totals[categoryA]).toBe(hour);
  });
  it("removes secondary activity under suppression but keeps it under reclassification", () => {
    const correction: Correction = {
      id: categoryA,
      start: fixture.start,
      end: fixture.end,
      operation: "suppress",
      categoryId: null,
      revision: 1,
    };
    const events = [event(), event({ id: categoryB, secondary: true })];
    expect(resolve(events, [correction]).secondaryMs).toBe(0);
    expect(resolve(events, [correction]).secondaryTotals).toEqual({});
    const relabelled = resolve(events, [
      { ...correction, operation: "classify", categoryId: categoryB },
    ]);
    expect(relabelled.secondaryTotals[categoryA]).toBe(hour);
  });
  it("aggregates a local DST week and separates future capacity", () => {
    const week = resolveWeek({
      date: "2026-03-08",
      timezone: "America/New_York",
      now: Date.parse("2026-03-09T12:00:00Z"),
      events: [],
    });
    expect(week.firstDate).toBe("2026-03-02");
    expect(week.capacityMs).toBe(167 * hour);
    expect(Object.values(week.totals).reduce((a, b) => a + b, 0)).toBe(week.elapsedMs);
    const future = resolveWeek({ ...input, events: [], now: Date.parse("2026-12-08T00:00:00Z") });
    expect(future.elapsedMs).toBe(24 * hour);
    expect(future.capacityMs).toBe(168 * hour);
  });
  it("does not present estimates as classified coverage", () => {
    const result = resolve([
      event({ source: "health", evidence: "estimated", consentRevision: 1 }),
    ]);
    expect(result.classifiedMs).toBe(0);
    expect(result.totals.unclassified).toBe(24 * hour);
  });
  it("replays correction precedence and durable suppression", () => {
    const base: Correction = {
      id: categoryA,
      start: fixture.start,
      end: fixture.end,
      operation: "classify",
      categoryId: categoryB,
      revision: 1,
    };
    expect(resolve([event()], [base]).totals[categoryB]).toBe(hour);
    const suppressed = resolve(
      [event(), event()],
      [{ ...base, operation: "suppress", categoryId: null }],
    );
    expect(suppressed.classifiedMs).toBe(0);
    expect(suppressed.blocks.find((block) => block.suppressed)?.eventIds).toEqual([]);
  });
  it("applies mappings from their effective boundary", () => {
    const result = resolveStatement({
      ...input,
      events: [
        event({
          source: "desktop",
          evidence: "observed",
          consentRevision: 1,
          appId: "editor",
          categoryId: null,
        }),
      ],
      rules: [
        {
          id: categoryB,
          appId: "editor",
          categoryId: categoryA,
          effectiveFrom: "2026-12-11T09:30:00Z",
          revision: 1,
        },
      ],
    });
    expect(result.totals[categoryA]).toBe(hour / 2);
    expect(result.classifiedCoverage).toBe(0.5 / 24);
    expect(result.observedMs).toBe(hour);
  });
  it("separates future time from elapsed unknowns", () => {
    const result = resolveStatement({
      ...input,
      now: Date.parse("2026-12-11T12:00:00Z"),
      events: [],
    });
    expect(result.totals.unclassified).toBe(12 * hour);
    expect(result.futureMs).toBe(12 * hour);
    const future = resolveStatement({
      ...input,
      now: Date.parse("2026-12-10T12:00:00Z"),
      events: [],
    });
    expect(future.blocks).toEqual([]);
    expect(future.elapsedMs).toBe(0);
  });
  it.each([
    ["2026-03-08", 23],
    ["2026-11-01", 25],
  ] as const)("accounts for DST on %s", (date, hours) => {
    const bounds = dayBounds(date, "America/New_York");
    expect(bounds.end - bounds.start).toBe(hours * hour);
    const result = resolveStatement({
      date,
      timezone: "America/New_York",
      now: bounds.end,
      events: [],
    });
    expect(result.totals.unclassified).toBe(hours * hour);
  });
  it("clips events across local midnight", () => {
    const result = resolve([event({ start: "2026-12-10T23:30:00Z", end: "2026-12-11T00:30:00Z" })]);
    expect(result.totals[categoryA]).toBe(hour / 2);
  });
  it("preserves totals and input-order invariance over generated overlaps", () => {
    // Seeded pseudo-random intervals; deterministic and reproducible on every runner.
    let seed = 42;
    const random = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 2 ** 32;
    for (let run = 0; run < 80; run++) {
      const start = dayBounds(input.date, "UTC").start;
      const events = Array.from({ length: 15 }, (_, index) => {
        const offset = Math.floor(random() * 23 * hour);
        return event({
          id: `10000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
          start: new Date(start + offset).toISOString(),
          end: new Date(
            start + Math.min(24 * hour, offset + 1 + Math.floor(random() * hour)),
          ).toISOString(),
          categoryId: index % 2 ? categoryA : categoryB,
        });
      });
      const result = resolve(events);
      expect(resolve([...events].reverse())).toEqual(result);
      expect(Object.values(result.totals).reduce((a, b) => a + b, 0)).toBe(24 * hour);
    }
  });
  it("rounds display allocations to a conserved total", () => {
    const result = displayMinutes({ a: 90000, b: 90000, c: 29999 });
    expect(Object.values(result).reduce((a, b) => a + b, 0)).toBe(3);
  });
  it("exports explicit event fields without private metadata", () => {
    const csv = csvExport([
      event({ source: "desktop", evidence: "observed", consentRevision: 1, appId: "private.exe" }),
    ]);
    expect(csv).not.toContain("private.exe");
    expect(csv).toContain(fixture.id);
  });
  it("resolves a week of five-second samples within budget", () => {
    // Uncoalesced worst case for the Windows collector: 120,960 events. The previous
    // exhaustive resolver took ~87 s here; the sweep takes under 1 s on a laptop.
    const weekStart = Date.parse("2026-12-07T00:00:00Z");
    const step = 5000;
    const events = Array.from({ length: (7 * 24 * hour) / step }, (_, index) =>
      event({
        id: `20000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
        start: new Date(weekStart + index * step).toISOString(),
        end: new Date(weekStart + (index + 1) * step).toISOString(),
        source: "desktop",
        evidence: "observed",
        consentRevision: 1,
        appId: index % 240 < 120 ? "editor" : "browser",
        categoryId: index % 240 < 120 ? categoryA : categoryB,
      }),
    );
    const started = performance.now();
    const week = resolveWeek({ ...input, date: "2026-12-09", events });
    const elapsed = performance.now() - started;
    expect(week.observedMs).toBe(5 * 24 * hour);
    expect(week.totals[categoryA]).toBe(week.totals[categoryB]);
    // Generous ceiling for slow CI runners; a regression to per-slice scans blows far past it.
    expect(elapsed).toBeLessThan(10000);
  }, 30000);
});
