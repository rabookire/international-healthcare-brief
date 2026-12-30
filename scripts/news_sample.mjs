import { readFileSync } from "node:fs";
import { model, parseDesk, slice } from "../assets/intelligence.mjs";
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
const stories = scope("")
  .latest.filter((e) => e.date >= "2024")
  .map((e) => ({
    date: e.date,
    key: e.key,
    institution: e.rel.institution,
    market:
      e.rel.market ||
      e.rel.markets?.[0] ||
      e.rel.countries?.[0] ||
      e.rel.country,
    partner: e.rel.partner || e.rel.counterparty || "",
    source: e.source,
    summary: e.summary,
  }));
console.log(JSON.stringify(stories));
