import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { model, parseDesk, slice, deskQuery } from "../assets/intelligence.mjs";
import {
  canvas,
  pickerContent,
  detailPanel,
  topBar,
  footer,
} from "../assets/workspace.mjs";

const read = (key) =>
  JSON.parse(
    readFileSync(new URL("../data/" + key + ".json", import.meta.url), "utf8"),
  );
const data = model({
  tracker: read("tracker"),
  roster: read("member-directory"),
  research: read("market-research"),
  access: read("access"),
  relationships: read("relationships"),
});
const app = new JSDOM('<body data-root="/ihb/"></body>', {
  url: "https://test.invalid/ihb/",
});
globalThis.document = app.window.document;
globalThis.location = app.window.location;
const html = (markup) => JSDOM.fragment(markup);
function page(name, query = "") {
  const state = parseDesk(query, name);
  return html(canvas(data, state, slice(data, state)));
}

test("Explore keeps the map and three lenses, with no record list or mode controls", () => {
  const start = page("home");
  assert.ok(start.querySelector("#atlas"));
  assert.deepEqual(
    [...start.querySelectorAll(".rail .picker")].map((b) => b.dataset.do),
    ["pick-country", "pick-institution", "pick-tactic"],
  );
  assert.deepEqual(
    [...start.querySelectorAll(".quick-choice")].map((b) => b.textContent),
    ["Market", "Institution", "Activity"],
  );
  assert.equal(
    start.querySelector(
      ".view-control,.rail-advanced,.rail-evidence,.record,.records,.evidence-table",
    ),
    null,
  );
  assert.doesNotMatch(start.textContent, /\brecords?\b/i);
  assert.equal(
    html(topBar(parseDesk("", "home"))).querySelectorAll(".main-nav a").length,
    4,
  );
  assert.ok(start.querySelector(".digest-item"));
});

test("The country directory is inside Market and preserves the chosen institution and activity", () => {
  const state = parseDesk("institution=Mayo+Clinic&tactic=T6", "home");
  const picker = html(pickerContent(data, state, "country"));
  const link = picker.querySelector("a.browse-all");
  assert.match(link.textContent, /Browse all markets/);
  const url = new URL(link.getAttribute("href"), location.href);
  assert.equal(url.pathname, "/ihb/markets/");
  assert.equal(url.searchParams.get("institution"), "Mayo Clinic");
  assert.equal(url.searchParams.get("tactic"), "T6");
  const list = page("markets", url.search);
  assert.ok(list.querySelector(".group-row"));
  assert.equal(slice(data, state).markets.length, 19);
  assert.equal(slice(data, state).active.length, 21);
});

test("Citations reveal the original sources without printing a citation list in the brief", () => {
  const market = page("markets", "country=Bermuda");
  assert.equal(
    market.querySelector(
      ".market-lede a[href^='http'],.cites,.cites-group,.cite-list",
    ),
    null,
  );
  const ref = market.querySelector(".market-lede .ref-mark");
  assert.ok(ref.hasAttribute("aria-label"));
  assert.equal(ref.textContent, "");
  const ids = JSON.parse(ref.dataset.patch).source;
  const state = parseDesk(
    deskQuery({ ...parseDesk("country=Bermuda", "markets"), source: ids }),
    "markets",
  );
  const drawer = html(detailPanel(data, state));
  const targets = [...drawer.querySelectorAll("a[href^='https://']")].map((a) =>
    a.getAttribute("href"),
  );
  for (const id of ids.split(","))
    assert.ok(targets.includes(data.src.get(id).url));
});

test("Source index and full evidence remain linked off the home screen", () => {
  assert.ok(html(footer(data)).querySelector('[data-route="sources"]'));
  assert.ok(page("sources").querySelector('[data-route="tracker"]'));
  const tracker = page("tracker");
  assert.ok(tracker.querySelector(".record"));
  assert.equal(tracker.querySelector(".evidence-table"), null);
  assert.ok(page("tracker", "evidence=1").querySelector(".evidence-table"));
});

test("Market review preserves one record for a shared program and separates the physical operator", () => {
  const country = (name) =>
    slice(data, parseDesk("country=" + encodeURIComponent(name), "home"));
  const board = (p) => p.active.filter((r) => r.id === "IHB-0179");
  assert.equal(board(country("Saudi Arabia")).length, 1);
  assert.equal(board(country("United Arab Emirates")).length, 1);
  assert.equal(board(slice(data, parseDesk("", "home"))).length, 1);
  const advisory = country("Saudi Arabia").active.find(
    (r) => r.id === "IHB-0256",
  );
  assert.equal(advisory.tactic_primary, "T4");
  assert.equal(advisory.facility_status, "Planned");
  assert.ok(!advisory.referral);
  const uae = country("United Arab Emirates");
  assert.ok(!uae.active.some((r) => r.id === "IHB-0081"));
  assert.equal(
    country("Cayman Islands").active.find((r) => r.id === "IHB-0082").referral,
    true,
  );
  assert.ok(
    !country("Kuwait").active.find((r) => r.id === "IHB-0094").referral,
  );
  const ireland = country("Ireland").active.find((r) => r.id === "IHB-0098");
  assert.equal(ireland.facility_status, "Open");
  assert.equal(ireland.operational_date, "");
});

test("The timeline preserves each milestone's date, precision and evidence status", () => {
  const list = (q) => slice(data, parseDesk(q, "updates")).latest;
  const dated = list("");
  const all = list("evidence=1");
  assert.ok(
    dated.some(
      (e) =>
        e.rel.id === "IHB-0003" &&
        e.date === "2026-12-23" &&
        e.dateKind === "report",
    ),
  );
  assert.ok(
    dated.some(
      (e) =>
        e.rel.id === "IHB-0292" &&
        e.date === "2026-12-21" &&
        e.status === "Signed",
    ),
  );
  assert.ok(
    dated.some(
      (e) =>
        e.rel.id === "IHB-0097" &&
        e.date === "2026-01" &&
        e.status === "Signed",
    ),
  );
  assert.ok(
    !dated.some((e) => e.rel.id === "IHB-0096" && e.date === "2026-03-20"),
  );
  assert.ok(
    all.some((e) => e.rel.id === "IHB-0096" && e.status === "Announced"),
  );
  assert.ok(!all.some((e) => e.rel.id === "IHB-0179"));
});

test("A reviewed comparison can replace the homepage spotlight without editing the UI", () => {
  const spotlight = {
    title: "Program comparison",
    headline: "Patient and spending shares",
    metrics: ["ae-patient-2021", "ae-medical-2021"],
  };
  const changed = { ...data, research: { ...data.research, spotlight } };
  const s = parseDesk("", "home");
  const dom = html(canvas(changed, s, slice(changed, s)));
  assert.equal(
    dom.querySelector(".insight h3").textContent,
    spotlight.headline,
  );
  assert.match(dom.querySelector(".insight").textContent, /2021/);
  const rows = [...dom.querySelectorAll(".insight a.chart-row")];
  assert.equal(rows.length, 2);
  for (const a of rows) {
    const params = new URL(a.href, location.href).searchParams;
    assert.equal(params.get("period"), "2021");
    assert.equal(params.get("section"), "demand");
    assert.equal(params.get("country"), "United Arab Emirates");
  }
  const ids = JSON.parse(
    dom.querySelector(".insight .ref-mark").dataset.patch,
  ).source.split(",");
  for (const mid of spotlight.metrics) {
    assert.ok(
      ids.includes(data.research.metrics.find((m) => m.id === mid).source),
    );
  }
});
