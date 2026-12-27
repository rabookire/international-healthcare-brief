import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  filterRecords,
  readState,
  stateQuery,
  csvExport,
  TACTICS,
  sortRecords,
} from "../assets/core.mjs";
import {
  secondaryMatch,
  filterChips,
  institutionSummary,
  statusText,
} from "../assets/research.mjs";
import { recordDetail } from "../assets/record-view.mjs";
const data = JSON.parse(
    readFileSync(new URL("../data/tracker.json", import.meta.url), "utf8"),
  ),
  rows = data.records;
const state = (patch) => ({ ...readState(), ...patch });

test("active filtering includes operating baseline facilities without promoting unknowns", () => {
  const active = filterRecords(rows, state({ status: "Operational" }));
  for (const id of ["IHB-0003", "IHB-0018", "IHB-0070"])
    assert.ok(active.some((r) => r.id === id));
  assert.deepEqual(
    active,
    rows.filter((r) => r.status === "Operational"),
  );
  assert.deepEqual(
    filterRecords(rows, state({ status: "Unknown" })),
    rows.filter((r) => r.status === "Unknown"),
  );
  assert.ok(!active.some((r) => r.id === "IHB-0081"));
  assert.equal(rows.find((r) => r.id === "IHB-0003").seed_kind, "baseline");
  assert.ok(rows.every((r) => r.last_verified <= data.generated_as_of));
});

test("legacy baseline and Other URLs remain useful after migration", () => {
  const old = readState("status=Baseline&institution=Mayo+Clinic");
  assert.equal(old.status, "");
  assert.equal(old.footprint, "baseline");
  assert.ok(filterRecords(rows, old).every((r) => r.seed_kind === "baseline"));
  assert.deepEqual(
    filterRecords(rows, readState("region=Other")),
    rows.filter((r) => ["Africa", "Middle East (non-GCC)"].includes(r.region)),
  );
  assert.ok(!stateQuery(old).includes("status=Baseline"));
});

test("secondary filters explain matches and reviewed research becomes discoverable", () => {
  const s = state({ lens: "patient", tactic: "T9" }),
    result = filterRecords(rows, s);
  assert.deepEqual(
    result,
    rows.filter(
      (r) => r.tactic_primary === "T9" || r.tactic_secondary.includes("T9"),
    ),
  );
  assert.ok(secondaryMatch(result[0], s, TACTICS).includes("Inbound patient"));
  assert.deepEqual(
    filterRecords(rows, state({ lens: "research" })),
    rows.filter(
      (r) => r.tactic_primary === "T10" || r.tactic_secondary.includes("T10"),
    ),
  );
  assert.equal(
    filterRecords(rows, state({ lens: "does-not-exist" })).length,
    0,
  );
  const chips = filterChips(
    state({ status: "Unknown", lens: "research", footprint: "baseline" }),
    TACTICS,
  );
  assert.ok(chips.some((c) => c.label === "Status not established"));
  assert.ok(chips.some((c) => c.label === "Research partnerships"));
});

test("shared agreements remain one record across institution comparison membership", () => {
  const a = institutionSummary(rows, "Mass General Brigham"),
    b = institutionSummary(rows, "Dana-Farber Cancer Institute");
  assert.deepEqual(
    a.rows.map((r) => r.id).sort(),
    rows
      .filter((r) => r.institution.split("; ").includes("Mass General Brigham"))
      .map((r) => r.id)
      .sort(),
  );
  assert.deepEqual(
    b.rows.map((r) => r.id).sort(),
    rows
      .filter((r) =>
        r.institution.split("; ").includes("Dana-Farber Cancer Institute"),
      )
      .map((r) => r.id)
      .sort(),
  );
  assert.ok(a.rows.some((r) => r.id === "IHB-0081"));
  assert.ok(b.rows.some((r) => r.id === "IHB-0081"));
  assert.equal(rows.filter((r) => r.id === "IHB-0081").length, 1);
});

test("active advisory status preserves its associated planned facility caveat", () => {
  const r = rows.find((r) => r.id === "IHB-0072"),
    html = recordDetail(r);
  assert.equal(statusText(r), "Active / operational");
  assert.equal(r.facility_status, "Planned");
  assert.ok(html.includes("hospital remains planned"));
  assert.ok(html.includes("Associated facility"));
});

test("filtered export preserves month precision, caveats, evidence and view provenance", () => {
  const r = rows.find((r) => r.id === "IHB-0097"),
    s = state({ country: "Egypt", view: "map" });
  const csv = csvExport([r], {
    inventory_as_of: data.generated_as_of,
    reader_version: data.reader_version,
    source_sha256: data.source_sha256,
    filters: s,
  });
  for (const field of [
    "latest_event_month",
    "status_note",
    "scope_note",
    "source_urls",
    "events",
    "inventory_as_of",
    "reader_version",
    "source_sha256",
    "view_filters",
  ])
    assert.ok(csv.includes('"' + field + '"'));
  assert.ok(csv.includes("2026-01"));
  assert.ok(csv.includes(data.source_sha256));
  assert.ok(csv.includes("country=Egypt&view=map"));
  assert.ok(csv.includes(r.source_note.replaceAll('"', '""')));
  const sorted = sortRecords(
    [
      { id: "a", latest_event_month: "2026-01" },
      { id: "b", latest_event_date: "2025-12-31" },
    ],
    "latest_event_date",
    -1,
  );
  assert.equal(sorted[0].id, "a");
});
