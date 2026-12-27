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
