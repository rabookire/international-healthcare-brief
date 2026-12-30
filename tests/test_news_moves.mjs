import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  model,
  parseDesk,
  deskQuery,
  slice,
  facets,
} from "../assets/intelligence.mjs";
import { dataCSV } from "../assets/workspace.mjs";
const read = (n) =>
  JSON.parse(readFileSync(new URL("../data/" + n + ".json", import.meta.url)));
const d = model({
  tracker: read("tracker"),
  research: read("market-research"),
  roster: read("member-directory"),
  access: read("access"),
  relationships: read("relationships"),
});
const state = (q) => parseDesk(q, "updates");
const news = (q, now = new Date("2026-12-30")) =>
  slice(d, state(q), now).latest;
const ids = (q) => news(q).map((e) => e.rel.id);
test("News type round trips only on News and does not change home, maps or facets", () => {
  assert.equal(deskQuery(state("news=people")), "news=people");
  assert.equal(state("news=other").news, "");
  assert.equal(parseDesk("news=people", "compare").news, "");
  assert.deepEqual(news(""), slice(d, parseDesk("news=past")).latest);
  assert.equal(Object.keys(facets).length, 11);
  assert.equal(slice(d, state("news=past")).active.length, d.official.length);
});
test("People filters milestones, not a whole facility or served region", () => {
  assert.deepEqual(ids("news=people&country=United+Kingdom"), ["IHB-0001"]);
  assert.deepEqual(ids("news=people&from=2025-01-01&to=2025-12-31"), [
    "IHB-0025",
  ]);
  assert(!ids("news=people&country=Cayman+Islands").includes("bs-cc-rep"));
  assert(ids("news=people&tactic=T9").includes("ec-cc-rep"));
  assert.deepEqual(ids("news=people&q=Parkinson"), []);
  assert(!news("news=people").some((e) => e.summary.includes("oncology")));
});
test("Business keeps agreements, facility plans and exits separate from staffing and attendance", () => {
  const business = ids("news=business");
  assert(business.includes("lat-co-mayo-hic") && business.includes("ua-brody"));
  assert(
    !business.includes("conf-qa-boston-pmfg") && !business.includes("IHB-0025"),
  );
  assert.deepEqual(
    ids("news=business&evidence=1&kind=Closed%2Fexited"),
    ids("evidence=1&kind=Closed%2Fexited"),
  );
});
test("One scoped Abu Dhabi roster, overlapping dates and direct evidence in export", () => {
  const q =
    "news=past&country=United+Arab+Emirates&from=2026-10-21&to=2026-10-21";
  const rows = news(q);
  assert.equal(rows.length, 1);
  assert.match(rows[0].summary, /AD36/);
  assert.match(rows[0].summary, /sponsor/i);
  assert.equal(rows[0].status, "Listed");
  const s = state(q + "&institution=Duke+Health");
  const csv = dataCSV(d, s, slice(d, s, new Date("2026-12-30")));
  assert.match(csv, /AD37/);
  assert.doesNotMatch(csv, /AD36/);
  assert.match(csv, /exhibitor-listing/);
  assert.equal(news(q + "&tactic=T9").length, 0);
  assert.equal(news(q + "&q=AD36").length, 1);
  assert.equal(
    news("news=past&institution=Mayo+Clinic&q=WHX")[0].date,
    "2026-02-08",
  );
});
test("Use local event end, never roll Dubai or Riyadh into a later edition", () => {
  const upcoming = "news=upcoming";
  assert.equal(
    news(upcoming, new Date("2026-10-22T19:59Z"))[0].end,
    "2026-10-22",
  );
  assert.equal(news(upcoming, new Date("2026-10-22T20:00Z")).length, 0);
  assert.equal(
    news(upcoming + "&evidence=1", new Date("2027-01-01")).length,
    0,
  );
  assert.equal(
    news("news=past&evidence=1&q=Global+Health+Exhibition").length,
    0,
  );
  assert.match(
    d.links.get("IHB-0048").partner,
    /Saudi Aramco.*Johns Hopkins Aramco Healthcare/,
  );
  assert.equal(d.links.get("IHB-0048").tactic_primary, "T2");
  assert(!JSON.stringify(d.research.newsEvents).includes("Aramco"));
});
test("Listed roles preserve attendance evidence independently and never create deals", () => {
  const q =
    "news=past&country=United+Arab+Emirates&from=2026-10-20&to=2026-10-22";
  const s = state(q + "&institution=Children%E2%80%99s+National+Hospital");
  const csv = dataCSV(d, s, slice(d, s, new Date("2026-12-30")));
  assert.match(csv, /advisory-services/);
  assert.match(csv, /3A20/);
  assert(!ids("news=business").includes("ad-future-health-2026"));
  const row = news(q + "&q=AD36")[0];
  assert(!row.summary.includes("attended"));
  assert.match(
    news("news=past&country=Qatar")[0].summary,
    /delivered a keynote/,
  );
});
