import { z } from "zod";

export const SCHEMA_VERSION = 1 as const;
export const MAX_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;
export const idSchema = z.string().uuid();
export const timestampSchema = z.string().datetime({ offset: true });
// Constructing a formatter is costly; captured data repeats a handful of zones.
const knownTimezones = new Set<string>();
export const timezoneSchema = z
  .string()
  .max(100)
  .refine((zone) => {
    if (/^[+-]/.test(zone)) return false; // Fixed offsets are not IANA reporting zones.
    if (knownTimezones.has(zone)) return true;
    try {
      new Intl.DateTimeFormat("en", { timeZone: zone });
      knownTimezones.add(zone);
      return true;
    } catch {
      return false;
    }
  }, "Use a valid IANA timezone");
export const categorySchema = z
  .object({
    id: idSchema,
    name: z.string().trim().min(1).max(60),
    color: z.string().regex(/^#[\da-fA-F]{6}$/),
  })
  .strict();
export type Category = z.infer<typeof categorySchema>;

const intervalShape = { start: timestampSchema, end: timestampSchema };
function validRange(value: { start: string; end: string }) {
  const duration = Date.parse(value.end) - Date.parse(value.start);
  return duration > 0 && duration <= MAX_INTERVAL_MS;
}
const eventObject = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    id: idSchema,
    deviceId: idSchema,
    ...intervalShape,
    timezone: timezoneSchema,
    source: z.enum(["manual", "desktop", "browser", "calendar", "health"]),
    evidence: z.enum(["observed", "confirmed", "planned", "estimated"]),
    categoryId: idSchema.nullable(),
    appId: z.string().trim().min(1).max(120).optional(),
    consentRevision: z.number().int().nonnegative(),
    secondary: z.boolean().default(false),
    // Legacy records omit this: absence means unknown, never an inferred 100%.
    confidence: z.number().finite().min(0).max(1).optional(),
  })
  .strict();
export const activityEventSchema = eventObject.superRefine((event, context) => {
  if (!validRange(event))
    context.addIssue({ code: "custom", message: "Invalid interval (maximum seven days)" });
  if (event.source === "manual" && (event.evidence !== "confirmed" || event.appId))
    context.addIssue({
      code: "custom",
      message: "Manual records must be confirmed and contain no app metadata",
    });
  if (event.source !== "manual" && event.consentRevision < 1)
    context.addIssue({ code: "custom", message: "Captured records require a consent revision" });
});
export type ActivityEvent = z.infer<typeof activityEventSchema>;

export const mappingRuleSchema = z
  .object({
    id: idSchema,
    appId: z.string().min(1).max(120),
    categoryId: idSchema,
    effectiveFrom: timestampSchema,
    revision: z.number().int().positive(),
  })
  .strict();
export type MappingRule = z.infer<typeof mappingRuleSchema>;
export const correctionSchema = z
  .object({
    id: idSchema,
    ...intervalShape,
    operation: z.enum(["classify", "suppress"]),
    categoryId: idSchema.nullable(),
    revision: z.number().int().positive(),
  })
  .strict()
  .refine(validRange, "Invalid correction interval")
  .refine(
    (value) => value.operation !== "suppress" || value.categoryId === null,
    "Suppression cannot assign a category",
  );
export type Correction = z.infer<typeof correctionSchema>;

export const consentSchema = z
  .object({
    capture: z.boolean(),
    sync: z.boolean(),
    allowedApps: z.array(z.string().min(1).max(120)).max(500),
    revision: z.number().int().nonnegative(),
  })
  .strict();
export const deviceSchema = z
  .object({
    id: idSchema,
    generation: z.number().int().positive(),
    revoked: z.boolean(),
  })
  .strict();
export const ingestionBatchSchema = z
  .object({
    schemaVersion: z.literal(1),
    deviceId: idSchema,
    generation: z.number().int().positive(),
    events: z.array(activityEventSchema).min(1).max(500),
  })
  .strict()
  .refine(
    (batch) => batch.events.every((event) => event.deviceId === batch.deviceId),
    "Device mismatch",
  );
export const acknowledgementSchema = z
  .object({
    eventId: idSchema,
    status: z.enum(["accepted", "duplicate", "rejected"]),
    error: z
      .enum(["INVALID_EVENT", "CONSENT_REVOKED", "DEVICE_REVOKED", "PAYLOAD_CONFLICT"])
      .optional(),
  })
  .strict();
export const commandSchema = z
  .object({
    id: idSchema,
    expectedRevision: z.number().int().nonnegative(),
    correction: correctionSchema,
  })
  .strict();
export const revisionConflictSchema = z
  .object({
    code: z.literal("REVISION_CONFLICT"),
    currentRevision: z.number().int().nonnegative(),
  })
  .strict();

export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, "Use a real ISO calendar date");
const weeklyDuration = z
  .number()
  .int()
  .nonnegative()
  .max(7 * 25 * 60 * 60 * 1000);
const budgetFields = {
  id: idSchema,
  categoryId: idSchema,
  weekStart: dateSchema,
  timezone: timezoneSchema,
  revision: z.number().int().positive(),
};
export const timeBudgetSchema = z
  .discriminatedUnion("kind", [
    z.object({ ...budgetFields, kind: z.literal("target"), targetMs: weeklyDuration }).strict(),
    z.object({ ...budgetFields, kind: z.literal("limit"), maximumMs: weeklyDuration }).strict(),
    z
      .object({
        ...budgetFields,
        kind: z.literal("range"),
        minimumMs: weeklyDuration,
        maximumMs: weeklyDuration,
      })
      .strict(),
  ])
  .refine(
    (budget) => budget.kind !== "range" || budget.minimumMs <= budget.maximumMs,
    "Minimum must not exceed maximum",
  );
export type TimeBudget = z.infer<typeof timeBudgetSchema>;

export const reviewSchema = z
  .object({
    id: idSchema,
    weekStart: dateSchema,
    timezone: timezoneSchema,
    reflection: z.string().max(4000),
    budgetAdjustmentIds: z
      .array(idSchema)
      .max(200)
      .refine((ids) => new Set(ids).size === ids.length, "Duplicate adjustment IDs"),
    revision: z.number().int().positive(),
  })
  .strict();
export type Review = z.infer<typeof reviewSchema>;

const durationMs = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const reportSchema = z
  .object({
    id: idSchema,
    startDate: dateSchema,
    endDateExclusive: dateSchema,
    timezone: timezoneSchema,
    generatedAt: timestampSchema,
    elapsedMs: durationMs,
    classifiedMs: durationMs,
    observedMs: durationMs,
    totals: z.array(z.object({ categoryId: idSchema.nullable(), durationMs }).strict()).max(201),
    resolverVersion: z.number().int().positive(),
    inputRevision: z.number().int().nonnegative(),
  })
  .strict()
  .superRefine((report, ctx) => {
    if (report.startDate >= report.endDateExclusive)
      ctx.addIssue({ code: "custom", message: "Report range must be nonempty" });
    if (report.classifiedMs > report.elapsedMs || report.observedMs > report.elapsedMs)
      ctx.addIssue({ code: "custom", message: "Coverage cannot exceed elapsed time" });
    if (new Set(report.totals.map((row) => row.categoryId)).size !== report.totals.length)
      ctx.addIssue({ code: "custom", message: "Duplicate report categories" });
    if (
      ![report.elapsedMs, report.classifiedMs, ...report.totals.map((row) => row.durationMs)].every(
        Number.isSafeInteger,
      )
    )
      return;
    const total = report.totals.reduce((sum, row) => sum + BigInt(row.durationMs), 0n);
    const classified = report.totals
      .filter((row) => row.categoryId !== null)
      .reduce((sum, row) => sum + BigInt(row.durationMs), 0n);
    if (total !== BigInt(report.elapsedMs) || classified !== BigInt(report.classifiedMs))
      ctx.addIssue({
        code: "custom",
        message: "Report totals must conserve elapsed and classified duration",
      });
  });
export type Report = z.infer<typeof reportSchema>;

export const shareExportSchema = z
  .object({
    id: idSchema,
    reportId: idSchema,
    generatedAt: timestampSchema,
    categoryIds: z
      .array(idSchema)
      .max(200)
      .refine((ids) => new Set(ids).size === ids.length, "Duplicate export categories"),
    includeDates: z.boolean(),
    layout: z.enum(["story", "square"]),
    format: z.literal("png"),
  })
  .strict();
export type ShareExport = z.infer<typeof shareExportSchema>;

export const sourceConnectionSchema = z
  .object({
    id: idSchema,
    deviceId: idSchema.nullable(),
    source: z.enum(["desktop", "browser", "calendar", "health"]),
    status: z.enum(["connected", "disconnected", "error"]),
    consentRevision: z.number().int().nonnegative(),
    scopes: z
      .array(z.enum(["activity", "schedule", "sleep", "workouts"]))
      .max(4)
      .refine((scopes) => new Set(scopes).size === scopes.length, "Duplicate scopes"),
    lastObservedAt: timestampSchema.nullable(),
  })
  .strict()
  .refine(
    (connection) => connection.status !== "connected" || connection.consentRevision > 0,
    "Connected sources require consent",
  );
export type SourceConnection = z.infer<typeof sourceConnectionSchema>;

export const workspaceSchema = z
  .object({
    schemaVersion: z.literal(1),
    deviceId: idSchema,
    categories: z.array(categorySchema).max(200),
    events: z.array(activityEventSchema).max(50000),
    corrections: z.array(correctionSchema).max(50000),
    rules: z.array(mappingRuleSchema).max(1000),
    consent: consentSchema,
  })
  .strict()
  .superRefine((workspace, ctx) => {
    if ((workspace.consent.capture || workspace.consent.sync) && workspace.consent.revision < 1)
      ctx.addIssue({ code: "custom", message: "Enabled sources require a consent revision" });
    if (new Set(workspace.consent.allowedApps).size !== workspace.consent.allowedApps.length)
      ctx.addIssue({ code: "custom", message: "Duplicate allowed apps" });
    const categories = new Set(workspace.categories.map((category) => category.id));
    for (const collection of [
      workspace.categories,
      workspace.events,
      workspace.corrections,
      workspace.rules,
    ]) {
      if (new Set(collection.map((record) => record.id)).size !== collection.length)
        ctx.addIssue({ code: "custom", message: "Duplicate record IDs" });
    }
    if (
      new Set(workspace.corrections.map((correction) => correction.revision)).size !==
      workspace.corrections.length
    )
      ctx.addIssue({ code: "custom", message: "Duplicate correction revisions" });
    for (const record of [...workspace.events, ...workspace.corrections, ...workspace.rules]) {
      if (record.categoryId && !categories.has(record.categoryId))
        ctx.addIssue({ code: "custom", message: "Unknown category" });
    }
    for (const event of workspace.events) {
      if (event.deviceId !== workspace.deviceId)
        ctx.addIssue({ code: "custom", message: "Workspace device mismatch" });
      if (event.appId && !workspace.consent.allowedApps.includes(event.appId))
        ctx.addIssue({ code: "custom", message: "App is outside the allowlist" });
      if (event.consentRevision > workspace.consent.revision)
        ctx.addIssue({ code: "custom", message: "Event references a future consent revision" });
      if (event.source === "desktop" && (event.evidence !== "observed" || !event.appId))
        ctx.addIssue({ code: "custom", message: "Desktop observations require an app ID" });
    }
    for (const rule of workspace.rules) {
      if (!workspace.consent.allowedApps.includes(rule.appId))
        ctx.addIssue({ code: "custom", message: "Mapping is outside the allowlist" });
    }
  });
export type Workspace = z.infer<typeof workspaceSchema>;
