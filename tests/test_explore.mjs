import { marketInsight } from "../assets/briefing.mjs";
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

test("Home links five specific stories and leaves the Dubai chart available outside the digest", () => {
  const home = page("home");
  assert.equal(home.querySelector(".insight,.rail-rank"), null);
  const first = slice(data, parseDesk("")).latest.slice(0, 5);
  assert.equal(first.length, 5);
  assert.deepEqual(
    [...home.querySelectorAll(".digest-item .story")].map(
      (a) => a.href || data.src.get(JSON.parse(a.dataset.patch).source).url,
    ),
    first.map((ev) => ev.source),
  );
  assert.deepEqual(
    [...home.querySelectorAll(".digest-item time")].map((e) => e.dateTime),
    first.map((ev) => ev.date),
  );
  assert.ok(
    page(
      "markets",
      "country=United+Arab+Emirates&section=demand&period=2022",
    ).querySelector(".metric"),
  );
  const spotlight = {
    title: "Program comparison",
    headline: "Patient and spending shares",
    metrics: ["ae-patient-2021", "ae-medical-2021"],
  };
  const changed = { ...data, research: { ...data.research, spotlight } };
  const s = parseDesk("", "home");
  const dom = html(marketInsight(changed));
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

test("Signed frameworks and completed teaching stay in dated history without adding operations", () => {
  const panel = page("markets", "country=Kazakhstan");
  assert.match(
    panel.querySelector(".facts-line").textContent,
    /No matching operational records/,
  );
  assert.doesNotMatch(panel.textContent, /0 institutions/);
  assert.match(
    panel.querySelector(".pres-status").textContent,
    /SignedReported Dec 17, 2026/,
  );
  const history = slice(
    data,
    parseDesk("country=Chile", "updates"),
  ).latest.filter((e) => e.rel.id === "cl-cleveland-redsalud");
  assert.deepEqual(
    history.map((e) => e.date),
    ["2026-06-02", "2023-10-10"],
  );
  const bahamas = slice(data, parseDesk("country=Bahamas", "markets"));
  assert.ok(bahamas.active.some((r) => r.id === "IHB-0314"));
  assert.equal(
    bahamas.context.filter((r) => r.id === "bs-baptist-wellness").length,
    1,
  );
  assert.ok(
    !bahamas.active.some((r) => r.partner.includes("Bahamas Wellness")),
  );
});

test("The source drawer links only exact citations, with large directories collapsed", () => {
  const source = (id) =>
    html(detailPanel(data, parseDesk("source=" + id, "sources")));
  const kz = source("kz-umc-cleveland");
  const items = (dom) =>
    [...dom.querySelectorAll(".used-in button[data-patch]")]
      .map((b) => JSON.parse(b.dataset.patch))
      .filter((p) => p.item || p.record);
  assert.deepEqual(items(kz), [{ item: "kz-cleveland-umc" }]);
  const china = source("src-9b5897d077");
  assert.deepEqual(items(china), [{ record: "IHB-0102" }]);
  assert.equal(
    source("src-f6bf796729").querySelector(".used-in details").open,
    false,
  );
});

test("Off-island air ambulance coordination does not inflate U.S. referrals", () => {
  const m = data.markets.get("Cayman Islands");
  const air = m.numbers
    .filter((r) => r.id.startsWith("ky-air-"))
    .sort((a, b) => a.period.localeCompare(b.period));
  assert.deepEqual(
    air.map((r) => [r.period, r.all, r.us]),
    [
      ["2023", 42, null],
      ["2024", 30, null],
      ["2025", 29, null],
    ],
  );
  for (const entry of air) {
    assert.equal(
      entry.parts.reduce((sum, x) => sum + x.all, 0),
      entry.all,
    );
    assert.ok(entry.parts.every((x) => x.us === null));
  }
  const referrals = m.numbers.find((r) => r.id === "ky-usa-2025");
  assert.equal(referrals.us, 3352);
  assert.equal(referrals.all, null);
  const demand = page("markets", "country=Cayman+Islands&section=demand");
  const row = [...demand.querySelectorAll(".metric")].find((r) =>
    r.textContent.includes("air ambulances"),
  );
  assert.match(
    demand.querySelector(".metric strong").textContent,
    /U.S. medical referrals/,
  );
  assert.deepEqual(
    [
      ...row.querySelectorAll(".break-row:not(.break-head) > span:first-child"),
    ].map((el) => el.textContent),
    ["Q1", "Q2", "Q3", "Q4"],
  );
  assert.equal(row.querySelector(".share-bar"), null);
  assert.doesNotMatch(row.textContent, /3,352/);
  assert.match(row.textContent, /\(2025\)/);
});

test("NHIB transport estimates stay separate from actual spending and U.S. totals", () => {
  const m = data.markets.get("Turks and Caicos Islands");
  for (const [type, value] of [
    ["travel", 11078994],
    ["subsistence", 2274323],
  ]) {
    const r = m.numbers.find((x) => x.id === "tc-nhib-" + type + "-26");
    assert.deepEqual(
      [r.group, r.period, r.unit, r.all, r.us],
      ["Budget", "FY2026/27", "USD", value, null],
    );
    assert.match(
      r.scope,
      /National Health Insurance Board · original estimate/,
    );
    assert.match(data.src.get(r.source).url, /#page=643$/);
    assert.match(data.src.get(r.method).url, /#page=639$/);
  }
});

test("An Abu Dhabi virtual care filter isolates the telestroke pilot on the existing record", () => {
  const market = "country=United+Arab+Emirates";
  const ccad = (ev) => ev.rel.id === "IHB-0003";
  for (const tactic of ["T7", "T12"]) {
    const selection = slice(
      data,
      parseDesk(market + "&tactic=" + tactic, "updates"),
    );
    const events = selection.latest.filter(ccad);
    assert.equal(events.length, 1);
    assert.match(events[0].summary, /Since July 2026.*NMC Royal/);
    assert.equal(events[0].dateKind, "report");
    assert.equal(events[0].date, "2026-12-14");
    assert.equal(selection.active.filter((r) => r.id === "IHB-0003").length, 1);
  }
  const all = slice(data, parseDesk(market, "updates")).latest.filter(ccad);
  assert.deepEqual(
    all.map((e) => e.date),
    ["2026-12-23", "2026-12-14"],
  );
  const drawer = html(
    detailPanel(data, parseDesk("record=IHB-0003", "sources")),
  );
  assert.match(drawer.textContent, /Reported Dec 14, 2026/);
});

test("Dubai Health signing and Mayo exit stay separate from active operations", () => {
  const market = "country=United+Arab+Emirates";
  const scope = slice(data, parseDesk(market, "updates"));
  const rush = scope.latest.filter(
    (ev) => ev.rel.id === "ae-rush-dubai-health",
  );
  assert.deepEqual(
    rush.map((ev) => [ev.status, ev.date, ev.dateKind]),
    [["Signed", "2026-07-10", "report"]],
  );
  assert.match(rush[0].rel.summary, /Rush University System for Health/);
  assert.ok(
    !scope.active.some(
      (r) =>
        r.id === "IHB-0262" ||
        (r.partner === "Dubai Health" && /Rush/.test(r.institution)),
    ),
  );
  const txn = page("activity", market + "&tactic=txn");
  const exit = txn.querySelector('a[href*="kind=Closed"]');
  assert.ok(exit);
  const query = new URL(exit.getAttribute("href"), location.href).search;
  assert.equal(page("updates", query).querySelectorAll(".news-row").length, 1);
  const history = slice(data, parseDesk(query, "updates"));
  assert.deepEqual(
    history.latest.map((ev) => ev.rel.id),
    ["IHB-0262"],
  );
  assert.equal(history.latest[0].status, "Closed/exited");
  const drawer = html(
    detailPanel(data, parseDesk("record=IHB-0262", "sources")),
  );
  assert.match(drawer.textContent, /Excluded from the operational map/);
  assert.match(drawer.textContent, /550.806.*1,642.207.*2,193.013/);
  assert.ok(drawer.querySelector('a[href$="#page=70"]'));
});

test("Bermuda separates HIP and FutureCare benefits from LCCA financial aid", () => {
  const payers = [
    ...page("markets", "country=Bermuda&section=access").querySelectorAll(
      ".payer",
    ),
  ];
  const hip = payers.find(
    (p) =>
      p.textContent.includes("HIP and FutureCare") &&
      p.textContent.includes("GMMI"),
  );
  assert.match(hip.textContent, /60%.*40%.*75%.*55%/);
  assert.match(hip.innerHTML, /bm-hid-contact/);
  const lcca = payers.find((p) => p.innerHTML.includes("bm-lcca-directory"));
  assert.match(lcca.textContent, /partial directory is undated/);
  assert.doesNotMatch(lcca.textContent, /GMMI|60%/);
});

test("The public facet set excludes remote representatives without changing historical T6 queries", () => {
  const s = parseDesk("");
  const opts = html(pickerContent(data, s, "tactic"));
  assert.deepEqual(
    [...opts.querySelectorAll("button")].map((x) => x.dataset.value),
    ["local", "T9", "T11", "T7", "T4", "T3", "T5", "T8", "T10", "T2", "txn"],
  );
  assert.equal(data.areas("Cayman Islands"), "Caribbean");
  for (const view of [
    "home",
    "updates",
    "tracker",
    "markets",
    "institutions",
    "activity",
  ]) {
    const pick = (t) =>
      slice(
        data,
        parseDesk(
          "country=Bermuda&institution=Cleveland+Clinic&tactic=" + t,
          view,
        ),
      ).active.map((x) => x.id);
    assert.deepEqual(pick("local"), []);
    assert.ok(pick("T9").includes("IHB-0305"));
    assert.deepEqual(pick("T6"), ["IHB-0305"]);
  }
  assert.equal(data.sourceDate(data.src.get("mayo-dir-68").url), "");
  assert.equal(
    data.sourceDate(data.src.get("ihb-0003-ref-2").url),
    "Dec 23, 2026",
  );
  assert.equal(
    page("updates").querySelector(
      ".news-row .pill,.rail-evidence,select[data-change=kind]",
    ),
    null,
  );
});

test("Both comparison cuts and their source panels keep the selected scope", async () => {
  const { compareScope, comparisonRows, comparePanel } = await import(
    "../assets/workspace.mjs"
  );
  const base =
    "institution=Mayo+Clinic&institution=Cleveland+Clinic&institution=Baptist+Health+South+Florida";
  const state = parseDesk(base, "compare");
  const [mayo, clinic, baptist] = compareScope(data, state).cols;
  assert.equal(comparisonRows(data, state, mayo, "m|Bermuda").length, 0);
  assert.deepEqual(
    comparisonRows(data, state, clinic, "m|Bermuda").map((r) => r.id),
    ["IHB-0017", "IHB-0305"],
  );
  assert.equal(baptist.markets.length, 21);
  assert.equal(
    baptist.markets.filter((m) => data.areas(m) === "Caribbean").length,
    13,
  );
  assert.equal(baptist.active.length, 11);
  for (const query of [
    "",
    "&country=Bermuda",
    "&region=Caribbean",
    "&tactic=T9",
    "&region=Latin+America&tactic=local",
    "&country=Canada&tactic=T7",
    "&tactic=txn",
  ]) {
    for (const mode of ["", "&filter=activity"]) {
      const s = parseDesk(base + query + mode, "compare"),
        dom = page("compare", base + query + mode);
      for (const { dataset: x } of dom.querySelectorAll("[data-cell]")) {
        const c = compareScope(data, s).cols[+x.col],
          panel = html(comparePanel(data, s, x.cell, +x.col, x.title));
        const ids = [...panel.querySelectorAll("[data-id]")].map(
          (el) => el.dataset.id,
        );
        assert.ok(ids.length);
        assert.equal(ids.length, new Set(ids).size);
        assert.equal(
          panel.querySelectorAll("article:has(a.source-link)").length,
          ids.length,
        );
        for (const id of ids) assert.ok(c.active.some((r) => r.id === id));
        if (s.country)
          assert.ok(
            ids.every((id) =>
              data.markets.get(s.country).active.some((r) => r.id === id),
            ),
          );
      }
    }
  }
});
test("Directories, signed frameworks and provincial funding keep different meanings", async () => {
  const { compareScope } = await import("../assets/workspace.mjs");
  const peru = parseDesk("country=Peru&institution=Mayo+Clinic&tactic=local");
  const office = slice(data, peru);
  assert.deepEqual(
    office.active.map((x) => x.id),
    ["IHB-0032"],
  );
  assert.equal(office.latest.length, 0);
  assert.equal(data.sourceDate(data.src.get("mayo-dir-84").url), "");
  assert.doesNotMatch(
    detailPanel(data, { ...peru, source: "mayo-dir-84" }),
    /Dec 27, 2026|Last checked/,
  );
  const q =
    "institution=Baptist+Health+South+Florida&institution=Mayo+Clinic&country=Bahamas";
  const baptist = compareScope(data, parseDesk(q, "compare")).cols[0];
  assert.deepEqual(baptist.markets, ["Bahamas"]);
  assert.deepEqual(
    baptist.active.map((r) => r.id),
    ["IHB-0314"],
  );
  const brief = page("markets", "country=Bahamas");
  assert.match(brief.textContent, /signed memorandum/);
  assert.match(
    page("compare", q).querySelector(".agreement-link").textContent,
    /reported Mar 19, 2026/,
  );
  const drawer = html(detailPanel(data, { item: "bs-baptist-wellness" }));
  assert.match(drawer.textContent, /No completed referral/);
  assert.ok(drawer.querySelector("a[href*=formalize-collaboration]"));
  const on = html(detailPanel(data, { pathway: "on-proton" }));
  assert.match(on.textContent, /Ontario Ministry of Health/);
  assert.match(on.textContent, /before treatment/);
  assert.match(on.textContent, /Cincinnati/);
  assert.doesNotMatch(on.textContent, /Mayo/);
  assert.ok(on.querySelector('a[href*="ontario.ca/page/out-country"]'));
});
test("Clinical views retain original pathways, scope and sources", async () => {
  const { routeList } = await import("../assets/intelligence.mjs");
  const { linesFor, discussions } = await import("../assets/clinical.mjs");
  const { dataCSV } = await import("../assets/workspace.mjs");
  const state = (q) => parseDesk(q, "care");
  const cases = (q) => routeList(data, state(q));
  const oncology = cases("service=Oncology");
  assert.ok(
    oncology.some((p) => p.id === "on-cell") &&
      oncology.some((p) => p.id === "on-proton"),
  );
  for (const service of [
    "Orthopedics",
    "Cardiac",
    "Neurosciences",
    "Transplant",
    "Oncology",
  ])
    assert.ok(cases("service=" + service).length);
  assert.equal(cases("").length, 91);
  for (const p of cases(""))
    for (const line of linesFor(p))
      assert.equal(
        cases("service=" + encodeURIComponent(line)).filter(
          (r) => r.id === p.id,
        ).length,
        1,
      );
  const list = page("care", "country=Canada&service=Oncology");
  assert.equal(list.querySelector(".cell-market,[data-change=kind]"), null);
  assert.equal(
    list.querySelectorAll(".clinical-row").length,
    cases("country=Canada&service=Oncology").length,
  );
  assert.equal(
    page("care", "limit=2000").querySelectorAll(".clinical-row").length,
    91,
  );
  assert.equal(
    page("care", "limit=2000").querySelectorAll(".local-notes .clinical-row")
      .length,
    22,
  );
  const self = cases("filter=self-pay");
  assert.equal(self.length, Object.keys(discussions).length);
  for (const p of self) {
    const x = discussions[p.id];
    assert.ok(x.local.every((id) => data.src.has(id)));
    assert.ok(x.url.startsWith("https://"));
  }
  const selfCanada = state("filter=self-pay&country=Canada&service=Oncology");
  const csv = dataCSV(data, selfCanada);
  assert.match(csv, /Mayo Clinic/);
  assert.doesNotMatch(csv, /Barbados/);
  assert.equal(
    page("care", deskQuery(selfCanada)).querySelectorAll(".discussion").length,
    2,
  );
  assert.equal(
    cases("filter=self-pay&service=Rehabilitation")[0].id,
    "pa-ortho",
  );
});
test("Market overviews offer supported tabs and preserve scope on service links", () => {
  for (const name of data.allMarkets) {
    const query = "country=" + encodeURIComponent(name);
    const view = page("markets", query);
    assert.equal(view.querySelector("h1").textContent, name);
    const m = data.markets.get(name);
    if (!m.care.length)
      assert.ok(
        ![...view.querySelectorAll(".tab")].some(
          (x) => x.textContent === "Clinical",
        ),
      );
    if (!m.numbers.length)
      assert.equal(view.querySelector(".overview-demand"), null);
    for (const a of view.querySelectorAll(".service-links a"))
      assert.equal(
        new URL(a.href, location.href).searchParams.get("country"),
        name,
      );
  }
  const ca = page("markets", "country=Canada");
  assert.match(ca.textContent, /Jan 1–Sep 16, 2026/);
  assert.equal(ca.querySelector(".metric").querySelector(".share-bar"), null);
  assert.match(
    ca.querySelector(".overview-payers").textContent,
    /Ministry|Ministère|Ontario/,
  );
});

test("Source fallbacks preserve original chronology and stay specific to each milestone", async () => {
  const { accessFor } = await import("../assets/source-access.mjs");
  const kazakhCard = html(detailPanel(data, { source: "kz-umc-cleveland" }));
  assert.match(
    kazakhCard.querySelector("a[href*=qazinform]").textContent,
    /Dec 17, 2026/,
  );
  assert.match(kazakhCard.textContent, /No service launch/);
  const [robotics, stroke] = ["ihb-0003-ref-2", "ae-ccad-nmc"];
  for (const [id, originalDate, wireDate, slug] of [
    [robotics, "Dec 23, 2026", "Dec 22, 2026", "c3vp09z"],
    [stroke, "Dec 14, 2026", "Dec 14, 2026", "c3qxjd1"],
  ]) {
    const source = data.src.get(id);
    const card = html(detailPanel(data, { source: id }));
    assert.equal(data.sourceDate(source.url), originalDate);
    assert.ok(card.textContent.includes(originalDate));
    assert.ok(
      card.querySelector("a[href*=wam]").textContent.includes(wireDate),
    );
    assert.ok(card.querySelector("a[href*=wam]").href.includes(slug));
    assert.ok(
      [...card.querySelectorAll("a")].some((a) => a.href === source.url),
    );
  }
  for (const id of [
    "gt8",
    "sv2",
    "mc15",
    "src-c75e643707",
    "ag7",
    "kz-umc-cleveland",
  ]) {
    const c = data.src.get(id),
      alt = accessFor(c.url);
    assert.equal(alt.source, id);
    const links = [
      ...html(detailPanel(data, { source: id })).querySelectorAll("a"),
    ].map((a) => a.href);
    assert.ok(links.includes(c.url) && links.includes(alt.href));
  }
  assert.equal(accessFor(data.src.get("mc15").url + "0"), undefined);
  assert.match(
    html(detailPanel(data, { source: "mc5" })).textContent,
    /may be unavailable/,
  );
  const stories = page("home", "country=United+Arab+Emirates&tactic=T7");
  const ids = [...stories.querySelectorAll(".news-row button.story")].map(
    (a) => JSON.parse(a.dataset.patch).source,
  );
  assert.ok(ids.includes(stroke) && !ids.includes(robotics));
});

test("Local treatment, signed outreach and general review rules do not establish funded referrals", async () => {
  const { contextOnly, discussions } = await import("../assets/clinical.mjs");
  for (const id of [
    "sa-hemoglobin",
    "ky-brain",
    "bb-valve",
    "pa-ortho",
    "id-virtual",
  ]) {
    const p = data.research.pathways.find((p) => p.id === id);
    assert.ok(contextOnly(p));
  }
  for (const id of ["on-proton", "bc-cart-l2"])
    assert.ok(!contextOnly(data.research.pathways.find((p) => p.id === id)));
  assert.match(discussions["sa-hemoglobin"].finding, /trial/);
  assert.match(discussions["bc-cart-l2"].finding, /wait elsewhere in Canada/);
  assert.match(discussions["on-proton"].finding, /prior approval/);
  assert.match(discussions["bb-valve"].reference, /Expert review/);
  assert.match(discussions["ky-brain"].finding, /One case/);
  assert.match(discussions["pa-ortho"].finding, /does not confirm completed/);
});
