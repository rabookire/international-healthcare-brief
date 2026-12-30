import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  model,
  parseDesk,
  slice,
  isDocumented,
} from "../assets/intelligence.mjs";
const read = (n) =>
  JSON.parse(readFileSync(new URL("../data/" + n + ".json", import.meta.url)));
const d = model({
  tracker: read("tracker"),
  research: read("market-research"),
  roster: read("member-directory"),
  access: read("access"),
  relationships: read("relationships"),
});
const scope = (query) => slice(d, parseDesk(query, "updates"));
test("Material plans remain announcements, separate from operating records", () => {
  const { latest, active } = scope("");
  const plans = latest.filter((e) => e.facilityPlan);
  assert.deepEqual(plans.map((e) => e.rel.id).sort(), [
    "gb-cc-cancer",
    "ie-limerick",
    "in-adani-mayo",
    "ua-brody",
  ]);
  for (const e of plans) {
    assert.equal(e.status, "Announced");
    assert.match(e.summary, /plans to build/);
    assert.equal(isDocumented({ ...e, facilityPlan: false }), false);
    assert.ok(!active.includes(e.rel));
  }
  assert.ok(!latest.some((e) => e.corroboration));
  assert.equal(latest.filter((e) => e.rel.id === "ua-brody").length, 2);
});
test("Single-market appointments do not assign an event to the whole region", () => {
  for (const [id, market, other] of [
    ["ec-cc-rep", "Ecuador", "Colombia"],
    ["bs-cc-rep", "Bahamas", "Cayman Islands"],
  ]) {
    const has = (country) =>
      scope(
        "country=" +
          encodeURIComponent(country) +
          "&institution=Cleveland+Clinic&tactic=T9",
      ).latest.some((e) => e.rel.id === id);
    assert.ok(has(market));
    assert.ok(!has(other));
  }
});

test("Shared launches and specific partner releases each count once", () => {
  const news = scope("").latest;
  const deliveries = news.filter((e) => e.rel.id === "mn-uz-stjude");
  assert.equal(deliveries.length, 1);
  for (const market of ["Mongolia", "Uzbekistan"]) {
    assert.ok(scope("country=" + market).latest.includes(deliveries[0]));
  }
  const uz = scope("country=Uzbekistan").latest.find(
    (e) => e.rel.id === "uz-stjude",
  );
  assert.ok(uz);
  assert.ok(!scope("country=Mongolia").latest.includes(uz));
  const sidra = news.filter((e) => e.rel.id === "qa-chla-sidra");
  assert.equal(sidra.length, 1);
  assert.equal(sidra[0].dateKind, "report");
  assert.equal(sidra[0].status, "Signed");
  const opening = news.filter(
    (e) => e.rel.id === "IHB-0070" && e.date.startsWith("2025-03"),
  );
  assert.deepEqual(
    opening.map((e) => e.date),
    ["2025-03-26"],
  );
  assert.equal(opening[0].dateKind, "report");
  assert.ok(!scope("country=Croatia&tactic=T11").latest.includes(opening[0]));
});

test("Provisional RAMQ figures preserve U.S. scope and stay out of trends", () => {
  const rows = d.research.metrics.filter((m) => m.id.startsWith("ca-ramq-"));
  assert.deepEqual(
    rows.map((r) => [r.period, r.unit, r.us]),
    [
      ["2024", "people", 16831],
      ["2024", "CAD", 34643425],
      ["2025", "people", 8337],
      ["2025", "CAD", 24771572],
    ],
  );
  assert.ok(
    rows.every(
      (r) => r.provisional && r.all === null && r.source === "ca-qc-us",
    ),
  );
});
