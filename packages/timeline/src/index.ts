import { Temporal } from "@js-temporal/polyfill";
import {
  MAX_INTERVAL_MS,
  activityEventSchema,
  correctionSchema,
  mappingRuleSchema,
  type ActivityEvent,
  type Correction,
  type MappingRule,
} from "@timeprint/contracts";

export const RESOLVER_VERSION = 2;
export type Block = {
  start: number;
  end: number;
  categoryId: string | null;
  evidence: ActivityEvent["evidence"] | "unknown";
  conflict: boolean;
  /** Confirmed entry overrides observed activity with a different category. */
  needsReview: boolean;
  eventIds: string[];
  suppressed: boolean;
};
export type Statement = {
  start: number;
  end: number;
  elapsedEnd: number;
  blocks: Block[];
  totals: Record<string, number>;
  elapsedMs: number;
  futureMs: number;
  classifiedMs: number;
  observedMs: number;
  reviewMs: number;
  secondaryMs: number;
  secondaryTotals: Record<string, number>;
  classifiedCoverage: number;
  observedCoverage: number;
  resolverVersion: number;
};

export function dayBounds(date: string, timezone: string) {
  const day = Temporal.PlainDate.from(date);
  return {
    start: day.toZonedDateTime(timezone).epochMilliseconds,
    end: day.add({ days: 1 }).toZonedDateTime(timezone).epochMilliseconds,
  };
}
export function localDate(timestamp: number, timezone: string) {
  return Temporal.Instant.fromEpochMilliseconds(timestamp)
    .toZonedDateTimeISO(timezone)
    .toPlainDate()
    .toString();
}

type ResolverInput = {
  date: string;
  timezone: string;
  now: number;
  events: ActivityEvent[];
  corrections?: Correction[];
  rules?: MappingRule[];
};
type TimedEvent = ActivityEvent & { from: number; to: number };
type TimedCorrection = Correction & { from: number; to: number };
type Prepared = {
  events: TimedEvent[];
  corrections: TimedCorrection[];
  rulesByApp: Map<string, (MappingRule & { from: number })[]>;
  ruleBoundaries: number[];
};

/** Validate and deduplicate once; callers resolving several days reuse the result. */
function prepare(input: ResolverInput): Prepared {
  const unique = new Map<string, ActivityEvent>();
  const serialized = new Map<string, string>();
  for (const value of input.events) {
    const event = activityEventSchema.parse(value);
    const json = JSON.stringify(event);
    const previous = serialized.get(event.id);
    if (previous !== undefined && previous !== json) throw new Error("Conflicting event ID");
    serialized.set(event.id, json);
    unique.set(event.id, event);
  }
  const events = [...unique.values()]
    .map((event) => ({ ...event, from: Date.parse(event.start), to: Date.parse(event.end) }))
    .sort((a, b) => a.from - b.from || a.id.localeCompare(b.id));
  const corrections = (input.corrections ?? [])
    .map((value) => correctionSchema.parse(value))
    .map((value) => ({ ...value, from: Date.parse(value.start), to: Date.parse(value.end) }))
    .sort((a, b) => a.from - b.from || a.revision - b.revision);
  if (new Set(corrections.map((value) => value.revision)).size !== corrections.length)
    throw new Error("Correction revisions must be unique");
  const rulesByApp = new Map<string, (MappingRule & { from: number })[]>();
  for (const value of input.rules ?? []) {
    const rule = mappingRuleSchema.parse(value);
    const list = rulesByApp.get(rule.appId) ?? [];
    list.push({ ...rule, from: Date.parse(rule.effectiveFrom) });
    rulesByApp.set(rule.appId, list);
  }
  // Highest revision first; the first rule already in effect wins.
  for (const list of rulesByApp.values())
    list.sort((a, b) => b.revision - a.revision || a.id.localeCompare(b.id));
  const ruleBoundaries = [...rulesByApp.values()].flat().map((rule) => rule.from);
  return { events, corrections, rulesByApp, ruleBoundaries };
}

/** First index whose `from` is >= value, in a list sorted by `from`. */
function lowerBound(list: { from: number }[], value: number) {
  let low = 0,
    high = list.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (list[middle].from < value) low = middle + 1;
    else high = middle;
  }
  return low;
}

/**
 * Sweep the day once. Intervals that can reach the day are found by binary search on sorted
 * starts (no interval exceeds MAX_INTERVAL_MS), and each slice only inspects intervals active
 * at that moment. Semantics match the original exhaustive resolver.
 */
function resolvePrepared(
  prepared: Prepared,
  date: string,
  timezone: string,
  now: number,
): Statement {
  const { start, end } = dayBounds(date, timezone);
  const elapsedEnd = Math.max(start, Math.min(end, now));
  const inDay = <T extends { from: number; to: number }>(list: T[]) =>
    list
      .slice(lowerBound(list, start - MAX_INTERVAL_MS), lowerBound(list, elapsedEnd))
      .filter((value) => value.from < elapsedEnd && value.to > start);
  const events = inDay(prepared.events);
  const corrections = inDay(prepared.corrections);

  const boundaries = new Set([start, elapsedEnd]);
  for (const event of events) {
    boundaries.add(Math.max(start, event.from));
    boundaries.add(Math.min(elapsedEnd, event.to));
  }
  for (const correction of corrections) {
    for (const value of [correction.from, correction.to]) {
      if (value > start && value < elapsedEnd) boundaries.add(value);
    }
  }
  for (const value of prepared.ruleBoundaries) {
    if (value > start && value < elapsedEnd) boundaries.add(value);
  }
  const points = [...boundaries].sort((a, b) => a - b);

  const blocks: Block[] = [];
  const totals: Record<string, number> = {};
  const secondaryTotals: Record<string, number> = {};
  let secondaryMs = 0;
  let observedMs = 0;
  let classifiedMs = 0;
  let reviewMs = 0;
  let activeEvents: TimedEvent[] = [];
  let activeCorrections: TimedCorrection[] = [];
  let nextEvent = 0;
  let nextCorrection = 0;
  const ruleCategory = (event: TimedEvent, from: number) => {
    if (!event.appId) return undefined;
    return prepared.rulesByApp.get(event.appId)?.find((rule) => rule.from <= from)?.categoryId;
  };

  for (let index = 0; index < points.length - 1; index++) {
    const from = points[index],
      to = points[index + 1];
    // Every edge inside the day is a boundary, so "covers this slice" == from <= slice < to.
    while (nextEvent < events.length && events[nextEvent].from <= from)
      activeEvents.push(events[nextEvent++]);
    activeEvents = activeEvents.filter((event) => event.to > from);
    while (nextCorrection < corrections.length && corrections[nextCorrection].from <= from)
      activeCorrections.push(corrections[nextCorrection++]);
    activeCorrections = activeCorrections.filter((correction) => correction.to > from);

    const duration = to - from;
    const active = activeEvents.filter((event) => !event.secondary && event.evidence !== "planned");
    const secondary = activeEvents.filter(
      (event) => event.secondary && event.evidence !== "planned",
    );
    const correction = activeCorrections.reduce<TimedCorrection | undefined>(
      (best, value) => (!best || value.revision > best.revision ? value : best),
      undefined,
    );
    const suppressed = correction?.operation === "suppress";
    const observed = active.some((event) => event.evidence === "observed");

    // Suppression removes the interval's captured data, including secondary lanes.
    if (secondary.length && !suppressed) {
      secondaryMs += duration;
      for (const category of new Set(secondary.map((event) => event.categoryId ?? "unclassified")))
        secondaryTotals[category] = (secondaryTotals[category] ?? 0) + duration;
    }

    let categoryId: string | null = null;
    let evidence: Block["evidence"] = "unknown";
    let conflict = false;
    let needsReview = false;
    if (correction) {
      categoryId = correction.operation === "classify" ? correction.categoryId : null;
      evidence = correction.operation === "classify" ? "confirmed" : "unknown";
    } else if (active.length) {
      const candidates = active.map((event) => {
        const rule = ruleCategory(event, from);
        const category =
          rule !== undefined && event.evidence !== "confirmed" ? rule : event.categoryId;
        const rank = event.evidence === "confirmed" ? 4 : rule !== undefined ? 3 : category ? 1 : 0;
        return { event, category, rank };
      });
      const max = Math.max(...candidates.map((candidate) => candidate.rank));
      const preferred = candidates
        .filter((candidate) => candidate.rank === max)
        .sort((a, b) => a.event.id.localeCompare(b.event.id));
      conflict = new Set(preferred.map((candidate) => candidate.category)).size > 1;
      if (!conflict) {
        categoryId = preferred[0].category;
        evidence = preferred[0].event.evidence;
        // A manual entry overrides captured activity, but if capture saw something else
        // the user should confirm the primary label or split the block.
        needsReview =
          evidence === "confirmed" &&
          candidates.some(
            (candidate) =>
              candidate.event.evidence === "observed" &&
              candidate.category !== null &&
              candidate.category !== categoryId,
          );
      }
    }
    if (needsReview) reviewMs += duration;
    if (observed && !suppressed) observedMs += duration;
    if (categoryId && evidence !== "estimated") classifiedMs += duration;
    const totalKey = categoryId && evidence !== "estimated" ? categoryId : "unclassified";
    totals[totalKey] = (totals[totalKey] ?? 0) + duration;
    const block: Block = {
      start: from,
      end: to,
      categoryId,
      evidence,
      conflict,
      needsReview,
      eventIds: suppressed ? [] : active.map((event) => event.id).sort(),
      suppressed,
    };
    const previous = blocks.at(-1);
    if (
      previous &&
      previous.end === from &&
      previous.categoryId === categoryId &&
      previous.evidence === evidence &&
      previous.conflict === conflict &&
      previous.needsReview === needsReview &&
      previous.suppressed === suppressed &&
      previous.eventIds.join() === block.eventIds.join()
    )
      previous.end = to;
    else blocks.push(block);
  }
  const elapsedMs = elapsedEnd - start;
  return {
    start,
    end,
    elapsedEnd,
    blocks,
    totals,
    elapsedMs,
    futureMs: end - elapsedEnd,
    classifiedMs,
    observedMs,
    reviewMs,
    secondaryMs,
    secondaryTotals,
    classifiedCoverage: elapsedMs ? classifiedMs / elapsedMs : 0,
    observedCoverage: elapsedMs ? observedMs / elapsedMs : 0,
    resolverVersion: RESOLVER_VERSION,
  };
}

export function resolveStatement(input: ResolverInput): Statement {
  if (!Number.isSafeInteger(input.now)) throw new Error("now must be integer milliseconds");
  return resolvePrepared(prepare(input), input.date, input.timezone, input.now);
}

/** Seven local dates, never a fixed 168-hour window across DST transitions. */
export function resolveWeek(input: ResolverInput & { weekStart?: number }) {
  if (!Number.isSafeInteger(input.now)) throw new Error("now must be integer milliseconds");
  const weekStart = input.weekStart ?? 1;
  if (!Number.isInteger(weekStart) || weekStart < 1 || weekStart > 7)
    throw new Error("weekStart must be 1 (Monday) through 7 (Sunday)");
  const selected = Temporal.PlainDate.from(input.date);
  const first = selected.subtract({ days: (selected.dayOfWeek - weekStart + 7) % 7 });
  const prepared = prepare(input);
  const days = Array.from({ length: 7 }, (_, index) =>
    resolvePrepared(prepared, first.add({ days: index }).toString(), input.timezone, input.now),
  );
  const totals: Record<string, number> = {};
  for (const day of days)
    for (const [category, duration] of Object.entries(day.totals))
      totals[category] = (totals[category] ?? 0) + duration;
  const elapsedMs = days.reduce((sum, day) => sum + day.elapsedMs, 0);
  const classifiedMs = days.reduce((sum, day) => sum + day.classifiedMs, 0);
  const observedMs = days.reduce((sum, day) => sum + day.observedMs, 0);
  return {
    firstDate: first.toString(),
    days,
    totals,
    elapsedMs,
    classifiedMs,
    observedMs,
    reviewMs: days.reduce((sum, day) => sum + day.reviewMs, 0),
    capacityMs: days.reduce((sum, day) => sum + day.end - day.start, 0),
    classifiedCoverage: elapsedMs ? classifiedMs / elapsedMs : 0,
    observedCoverage: elapsedMs ? observedMs / elapsedMs : 0,
  };
}

/** Allocate rounded minutes once so labels add up to the displayed total. */
export function displayMinutes(totals: Record<string, number>): Record<string, number> {
  const entries = Object.entries(totals).sort(([a], [b]) => a.localeCompare(b));
  const result = Object.fromEntries(entries.map(([id, ms]) => [id, Math.floor(ms / 60000)]));
  let remainder =
    Math.round(entries.reduce((sum, [, ms]) => sum + ms, 0) / 60000) -
    Object.values(result).reduce((a, b) => a + b, 0);
  for (const [id] of [...entries].sort(
    (a, b) => (b[1] % 60000) - (a[1] % 60000) || a[0].localeCompare(b[0]),
  )) {
    if (remainder-- > 0) result[id]++;
  }
  return result;
}

export function csvExport(events: ActivityEvent[]) {
  // Whitelist fields; never export app metadata as part of the manual statement.
  const escape = (value: string) => `"${value.replaceAll('"', '""')}"`;
  return [
    "id,start,end,timezone,category_id,evidence",
    ...events.map((event) =>
      [event.id, event.start, event.end, event.timezone, event.categoryId ?? "", event.evidence]
        .map(escape)
        .join(","),
    ),
  ].join("\r\n");
}
