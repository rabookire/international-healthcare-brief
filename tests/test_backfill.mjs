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
