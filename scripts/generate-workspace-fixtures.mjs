import { readFileSync, writeFileSync } from "node:fs";

const event = JSON.parse(
  readFileSync(new URL("../packages/test-fixtures/manual-event.json", import.meta.url), "utf8"),
);
const base = {
  schemaVersion: 1,
  deviceId: event.deviceId,
  categories: [{ id: event.categoryId, name: "Work", color: "#4e806b" }],
  events: [event],
  corrections: [],
  rules: [],
  consent: { capture: false, sync: false, allowedApps: [], revision: 0 },
};
const change = (path, value) => ({
  path: path.split(".").map((part) => (/^\d+$/.test(part) ? Number(part) : part)),
  value,
});
const capture = [
  change("consent", { capture: true, sync: false, allowedApps: ["editor.exe"], revision: 1 }),
  change("events.0.source", "desktop"),
  change("events.0.evidence", "observed"),
  change("events.0.consentRevision", 1),
  change("events.0.appId", "editor.exe"),
];
const cases = [];
const add = (name, patches, valid = true) => cases.push({ name, patches, valid });
add("legacy manual workspace", []);
add("zero confidence is valid", [change("events.0.confidence", 0)]);
add("full confidence is valid", [change("events.0.confidence", 1)]);
add("confidence above one", [change("events.0.confidence", 1.01)], false);
add("null confidence is not unknown", [change("events.0.confidence", null)], false);
add("manual metadata rejected", [change("events.0.appId", "editor.exe")], false);
add("private title rejected", [change("events.0.windowTitle", "private")], false);
add("app observation with consent", capture);
add("observation outside allowlist", [...capture, change("consent.allowedApps", [])], false);
add(
  "observation without consent revision",
  [...capture, change("events.0.consentRevision", 0)],
  false,
);
add(
  "observation references future consent",
  [...capture, change("events.0.consentRevision", 2)],
  false,
);
add(
  "desktop requires observed evidence",
  [...capture, change("events.0.evidence", "estimated")],
  false,
);
add(
  "duplicate allowlist entries",
  [change("consent.allowedApps", ["editor.exe", "editor.exe"])],
  false,
);
add("enabled source requires revision", [change("consent.capture", true)], false);
add("bad timezone rejected", [change("events.0.timezone", "Invalid/Zone")], false);
add("timezone alias", [change("events.0.timezone", "Asia/Calcutta")]);
add("timezone case", [change("events.0.timezone", "europe/london")]);
add("wrong device rejected", [change("events.0.deviceId", event.id)], false);
add(
  "non-RFC UUID variant rejected",
  [change("events.0.id", "00000000-0000-4000-0000-000000000001")],
  false,
);
add("fixed offset is not an IANA zone", [change("events.0.timezone", "+05:30")], false);
add("dangling category rejected", [change("events.0.categoryId", event.id)], false);
add("duplicate event rejected", [change("events", [event, event])], false);
add("reversed interval rejected", [change("events.0.end", event.start)], false);
add("sub-millisecond boundaries use integer epoch milliseconds", [
  change("events.0.start", "2026-12-11T09:00:00.0009Z"),
  change("events.0.end", "2026-12-11T09:00:00.0012Z"),
]);
add("lowercase timestamp rejected", [change("events.0.start", "2026-12-11t09:00:00Z")], false);
add("unsafe integer revision rejected", [change("consent.revision", 9007199254740992)], false);
add("Unicode category names count code points", [change("categories.0.name", "😀".repeat(31))]);
add("Unicode category length enforced", [change("categories.0.name", "😀".repeat(61))], false);
const rule = {
  id: event.id,
  appId: "editor.exe",
  categoryId: event.categoryId,
  effectiveFrom: event.start,
  revision: 1,
};
add("allowlisted mapping", [
  change("consent.allowedApps", ["editor.exe"]),
  change("rules", [rule]),
]);
add("mapping outside allowlist", [change("rules", [rule])], false);
const correction = {
  id: event.id,
  start: event.start,
  end: event.end,
  operation: "suppress",
  categoryId: null,
  revision: 1,
};
add("suppression", [change("corrections", [correction])]);
add(
  "suppression cannot relabel",
  [change("corrections", [{ ...correction, categoryId: event.categoryId }])],
  false,
);
add(
  "duplicate correction revision",
  [change("corrections", [correction, { ...correction, id: event.deviceId }])],
  false,
);
writeFileSync(
  new URL("../packages/test-fixtures/workspace-cases.json", import.meta.url),
  JSON.stringify({ base, cases }, null, 2) + "\n",
);
