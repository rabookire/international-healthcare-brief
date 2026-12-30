import { marketInsight } from "../assets/briefing.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import {
  model,
  parseDesk,
  slice,
  deskQuery,
  sourceList,
} from "../assets/intelligence.mjs";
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

test("Bermuda comparison cells distinguish a payer agreement from remote support", async () => {
  const { comparePanel } = await import("../assets/workspace.mjs");
  const query =
    "institution=Cleveland+Clinic&institution=Mayo+Clinic&country=Bermuda&filter=activity";
  const view = page("compare", query);
  for (const [tactic, ids] of [
    ["T11", ["IHB-0017"]],
    ["T9", ["IHB-0017", "IHB-0305"]],
  ]) {
    const cell = view.querySelector(`[data-col="0"][data-cell="t|${tactic}"]`);
    assert.ok(cell, tactic);
    const panel = html(
      comparePanel(
        data,
        parseDesk(query, "compare"),
        cell.dataset.cell,
        0,
        cell.dataset.title,
      ),
    );
    assert.deepEqual(
      [...panel.querySelectorAll("[data-id]")].map((x) => x.dataset.id).sort(),
      ids,
    );
  }
  assert.equal(view.querySelector('[data-cell="t|local"]'), null);
});

test("Grouped Bermuda citations distinguish a benefits schedule from a dated report", () => {
  const view = page("markets", "country=Bermuda&section=access");
  const button = [...view.querySelectorAll(".ref-mark")].find(
    (b) => JSON.parse(b.dataset.patch).source === "bm-all,bm-cleve",
  );
  assert.ok(button);
  const refs = html(detailPanel(data, JSON.parse(button.dataset.patch)));
  const [schedule, report] = refs.querySelectorAll(".reference");
  assert.equal(schedule.querySelector("a").href, data.src.get("bm-all").url);
  assert.equal(schedule.querySelector(".sub"), null);
  assert.equal(report.querySelector(".sub").textContent, "Sep 16, 2026");
});

// The corrected Oman denominator excludes domestic cases. Bermuda's U.S.
// share of care is neither a count of people nor a share of reimbursements.
for (const [country, period, label, unit, total, us, source] of [
  [
    "Oman",
    "2024",
    "Treatment abroad",
    "cases",
    1682 - 1113,
    null,
    "om-moh-24-destinations",
  ],
  [
    "Oman",
    "2025",
    "Approved overseas referrals",
    "approvals",
    398,
    1,
    "om-moh-25-destinations",
  ],
  [
    "Bermuda",
    "FY2021/22",
    "Residents treated overseas",
    "people",
    9030,
    null,
    "bm-overseas-22",
  ],
  [
    "Bermuda",
    "FY2021/22",
    "Overseas reimbursements",
    "BMD",
    95710000,
    null,
    "bm-overseas-22",
  ],
  [
    "Canada",
    "2025",
    "Authorized for U.S. services",
    "CAD",
    null,
    24771572,
    "ca-qc-us",
  ],
]) {
  test(`Demand and CSV keep ${country} ${period} ${label} in scope`, async () => {
    const { dataCSV } = await import("../assets/workspace.mjs");
    const query = new URLSearchParams({
      country,
      period,
      section: "demand",
    }).toString();
    const s = parseDesk(query, "markets");
    const name = label + " (" + period + ")";
    const rows = [...page("markets", query).querySelectorAll(".metric")].filter(
      (row) => row.querySelector("strong").textContent === name,
    );
    assert.equal(rows.length, 1, name);
    const [row] = rows;
    const printed = [...row.querySelectorAll("summary .num")].map(
      (n) => n.lastChild.textContent,
    );
    assert.deepEqual(
      printed,
      [total, us].map((n) =>
        n === null
          ? "—"
          : (/^[A-Z]{3}$/.test(unit) ? unit + " " : "") +
            n.toLocaleString("en-US"),
      ),
      name,
    );
    if (total === null || us === null)
      assert.equal(row.querySelector(".share-bar"), null);
    const ids = JSON.parse(
      row.querySelector(".ref-mark").dataset.patch,
    ).source.split(",");
    assert.ok(ids.includes(source), name);
    const lines = dataCSV(data, s, slice(data, s))
      .split("\r\n")
      .filter((line) => line.includes(`"${label}"`));
    assert.equal(lines.length, 1, name);
    assert.ok(
      lines[0].includes(`"${period}","${unit}","${total ?? ""}","${us ?? ""}"`),
      name,
    );
    assert.ok(lines[0].includes(data.src.get(source).url), name);
  });
}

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

test("Quebec U.S. care uses the correct scope without a trend or percentage", () => {
  const view = page("markets", "country=Canada&section=demand&period=all");
  const matches = Array.from(view.querySelectorAll(".metric")).filter((row) =>
    row.textContent.includes("RAMQ · provisional"),
  );
  assert.equal(matches.length, 4);
  assert.ok(matches.every((row) => !row.querySelector(".share-bar")));
  assert.match(view.textContent, /8,337/);
  assert.match(view.textContent, /24,771,572/);
  for (const trend of view.querySelectorAll(".trend"))
    assert.doesNotMatch(trend.textContent, /RAMQ · provisional/);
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
    ["2026-12-23", "2026-12-14", "2024-12-11"],
  );
  const drawer = html(
    detailPanel(data, parseDesk("record=IHB-0003", "sources")),
  );
  const date = drawer.querySelector('.milestone time[datetime="2026-12-14"]');
  assert.equal(date.textContent, "Dec 14, 2026");
  assert.equal(date.nextElementSibling.textContent, "Report date");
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

test("Virtual care cells cite the telestroke milestone, with other evidence in history", async () => {
  const { comparePanel } = await import("../assets/workspace.mjs");
  const base =
    "institution=Cleveland+Clinic&institution=Mayo+Clinic&country=United+Arab+Emirates";
  const proof = (filters, cell) => {
    const query = base + filters;
    const button = page("compare", query).querySelector(
      `[data-col="0"][data-cell="${cell}"]`,
    );
    assert.ok(button, cell);
    const { title, col } = button.dataset;
    const panel = html(
      comparePanel(data, parseDesk(query, "compare"), cell, +col, title),
    );
    const rows = panel.querySelectorAll('[data-id="IHB-0003"]');
    assert.equal(rows.length, 1);
    return rows[0];
  };
  const market = "m|United Arab Emirates";
  for (const row of [
    proof("&filter=activity", "t|T7"),
    proof("&tactic=T7", market),
    proof("&tactic=T7&filter=activity", "t|T7"),
  ]) {
    assert.match(row.textContent, /NMC Royal/);
    assert.doesNotMatch(row.textContent, /robotic|oncology/i);
    assert.deepEqual(
      [...row.querySelectorAll("a")].map((a) => a.href).sort(),
      [
        data.src.get("ae-ccad-nmc").url,
        "https://www.wam.ae/en/article/c3qxjd1-cleveland-clinic-abu-dhabi-nmc-royal-hospital",
      ].sort(),
    );
    const history = html(
      detailPanel(
        data,
        JSON.parse(row.querySelector("button[data-patch]").dataset.patch),
      ),
    );
    assert.ok(history.querySelector("a[href*=robotic]"));
  }
  const all = proof("", market);
  assert.ok(all.querySelector("a[href*=robotic]"));
  assert.ok(all.querySelector("a[href*=telestroke]"));
});

test("Training evidence distinguishes a tagged signing from a record-level citation", async () => {
  const { comparePanel } = await import("../assets/workspace.mjs");
  const state = parseDesk(
    "institution=Cleveland+Clinic&institution=Mayo+Clinic&filter=activity",
    "compare",
  );
  const panel = html(
    comparePanel(data, state, "t|T8", 0, "Education and training"),
  );
  const links = (id) =>
    [...panel.querySelectorAll(`[data-id="${id}"] a`)].map((a) => a.href);
  // The Zagreb profile cites training access even though the milestone is tagged T4/T5.
  assert.ok(links("IHB-0109").includes(data.links.get("IHB-0109").source_url));
  // Tashkent's training agreement and its later construction update have distinct evidence.
  assert.deepEqual(links("IHB-0110"), [data.links.get("IHB-0110").source_url]);
  assert.match(
    panel.querySelector('[data-id="IHB-0110"]').textContent,
    /signed.*workforce training/,
  );
});

test("Filtered Activity uses only matching supplemental milestones and keeps full history", () => {
  const query = "section=presence&from=2025-01-01&to=2025-12-31&country=";
  const rows = (market) => [
    ...page("markets", query + market).querySelectorAll(".pres-row"),
  ];
  assert.ok(!rows("Ukraine").some((r) => r.dataset.patch.includes("ua-brody")));
  const history = html(detailPanel(data, { item: "ua-brody" })).textContent;
  assert.match(history, /Jan 17, 2025/);
  assert.match(history, /May 24, 2026/);
  const guyana = rows("Guyana").find((r) =>
    r.dataset.patch.includes("gy-mount-sinai"),
  );
  assert.match(guyana.textContent, /Mar 25, 2025/);
  assert.doesNotMatch(guyana.textContent, /2026/);
  const filtered = rows("Ukraine&evidence=1").find((r) =>
    r.dataset.patch.includes("ua-brody"),
  );
  assert.match(filtered.textContent, /Announced.*2025.*plans to build/);
  assert.doesNotMatch(filtered.textContent, /2026|Delivered/);
});

test("Tracker CSV replays expanded scope including status and default operations", async () => {
  const { dataCSV } = await import("../assets/workspace.mjs");
  for (const query of [
    "",
    "evidence=1",
    "evidence=1&status=Unknown",
    "country=China&evidence=1",
  ]) {
    const s = parseDesk(query, "tracker");
    const scope = slice(data, s);
    const csv = dataCSV(data, s, scope);
    const filters = csv.match(/,"([^"]*)"$/)?.[1];
    assert.ok(filters && filters !== "view_filters");
    const replay = parseDesk(filters, "tracker");
    assert.equal(replay.evidence, s.evidence);
    assert.equal(replay.status, s.status);
    assert.deepEqual(
      slice(data, replay).shown.map((r) => r.id),
      scope.shown.map((r) => r.id),
    );
  }
});

test("Ordinary News navigation clears other evidence and retains explicit exit access", async () => {
  const { menu } = await import("../assets/workspace.mjs");
  const state = parseDesk("evidence=1&country=Ukraine", "tracker");
  for (const nav of [topBar, menu]) {
    const target = html(nav(state)).querySelector("a[data-route=updates]");
    const url = new URL(target.getAttribute("href"), location.href);
    const s = parseDesk(url.search, "updates");
    assert.equal(s.country, "Ukraine");
    assert.equal(s.evidence, false);
  }
  const exit = page(
    "activity",
    "country=United+Arab+Emirates&tactic=txn",
  ).querySelector("a.side-link[data-route=updates]");
  const q = new URL(exit.getAttribute("href"), location.href).search;
  assert.deepEqual(
    slice(data, parseDesk(q, "updates")).latest.map((ev) => ev.rel.id),
    ["IHB-0262"],
  );
});

test("Search previews the first four matching sources without limiting the index", () => {
  const state = parseDesk("", "home");
  for (const q of ["hospital", "Mayo Clinic", "UAE", "xzzmissing"]) {
    const all = sourceList(data, { q });
    if (q === "hospital") assert.ok(all.length > 4);
    const picker = html(pickerContent(data, state, "any", q));
    const ids = [...picker.querySelectorAll("[data-patch]")]
      .map((button) => JSON.parse(button.dataset.patch).source)
      .filter(Boolean);
    assert.deepEqual(
      ids,
      all.slice(0, 4).map((c) => c.id),
    );
  }
  assert.deepEqual(sourceList(data, { q: "" }), data.research.channels);
});

test("Compare CSV replays operational IDs even after an expanded Tracker view", async () => {
  const { dataCSV } = await import("../assets/workspace.mjs");
  const s = parseDesk(
    "institution=Cleveland+Clinic&institution=Mayo+Clinic&evidence=1",
    "compare",
  );
  const csv = dataCSV(data, s, slice(data, s));
  const query = csv.match(/,"([^"]*)"$/)[1];
  const replay = parseDesk(query, "tracker");
  const ids = [...csv.matchAll(/^"(IHB-\d+)",/gm)].map((m) => m[1]).sort();
  assert.ok(ids.length);
  assert.deepEqual(
    slice(data, replay)
      .shown.map((r) => r.id)
      .sort(),
    ids,
  );
  assert.equal(replay.evidence, false);
});

test("Dated operational Activity uses the in-period milestone when available", () => {
  const view = page(
    "markets",
    "country=United+Arab+Emirates&section=presence&from=2024-01-01&to=2024-12-31",
  );
  const row = view.querySelector('.pres-row[data-patch*="IHB-0003"]');
  assert.match(row.textContent, /oncology/);
  assert.doesNotMatch(row.textContent, /2026|robotic/i);
});

test("Clinical CSV keeps each reader context flag, including remote consultation", async () => {
  const { dataCSV } = await import("../assets/workspace.mjs");
  const view = page("care", "limit=2000");
  const expected = new Map(
    [...view.querySelectorAll(".clinical-row")].map((row) => [
      JSON.parse(row.dataset.patch).pathway,
      !!row.closest(".local-notes"),
    ]),
  );
  assert.equal(expected.get("id-virtual"), true);
  assert.equal(expected.get("on-proton"), false);
  const [header, ...rows] = dataCSV(data, parseDesk("", "care")).split("\r\n");
  assert.ok(header.endsWith(',"context_only"'));
  assert.equal(rows.length, expected.size);
  for (const row of rows) {
    const id = row.match(/^"([^"]+)",/)[1];
    assert.ok(expected.has(id), id);
    assert.ok(row.endsWith(`,"${expected.get(id)}"`), id);
    expected.delete(id);
  }
  assert.doesNotMatch(
    dataCSV(data, parseDesk("filter=self-pay", "care")),
    /"context_only"/,
  );
});

test("A signed-only memorandum remains in News and outside operational views and exports", async () => {
  const { compareScope, dataCSV } = await import("../assets/workspace.mjs");
  const q = "country=Kazakhstan&institution=Cleveland+Clinic";
  const news = slice(data, parseDesk(q, "updates"));
  const signed = news.latest.find((ev) => ev.rel.id === "kz-cleveland-umc");
  assert.equal(signed.status, "Signed");
  const story = page("updates", q).querySelector(".story");
  assert.match(story.textContent, /signed memorandum/);
  assert.equal(
    data.src.get(JSON.parse(story.dataset.patch).source).url,
    signed.source,
  );
  for (const name of ["home", "tracker"]) {
    const s = parseDesk(q, name);
    const scope = slice(data, s);
    assert.deepEqual(scope.active, []);
    assert.deepEqual(scope.markets, []);
    assert.deepEqual(scope.names, []);
    assert.equal(dataCSV(data, s, scope), "");
  }
  const comparison = parseDesk(q + "&institution=Mayo+Clinic", "compare");
  const cols = compareScope(data, comparison).cols;
  assert.equal(cols.length, 2);
  assert.deepEqual(cols[0].active, []);
  assert.equal(dataCSV(data, comparison, slice(data, comparison)), "");
});

test("The Bermuda alliance has one tracker row with both partners and a direct BCHC citation", async () => {
  const { dataCSV } = await import("../assets/workspace.mjs");
  const article = data.records.find((r) => r.id === "IHB-0083").source_url;
  assert.match(article, /^https:\/\/www.cancer.bm\/the-hub\/centre-news\//);
  for (const institution of [
    "Dana-Farber Cancer Institute",
    "Mass General Brigham",
    "",
  ]) {
    const q = new URLSearchParams({
      country: "Bermuda",
      institution,
      tactic: "T5",
    });
    const tracker = page("tracker", q);
    const rows = tracker.querySelectorAll(".shared-record");
    assert.equal(rows.length, 1);
    const [row] = rows;
    assert.equal(
      row.querySelector(".row-id strong").textContent,
      "Dana-Farber Brigham Cancer Center",
    );
    assert.equal(
      row.querySelector("b").textContent,
      "Bermuda Cancer and Health Centre",
    );
    assert.equal(row.querySelector("a").href, article);
    assert.equal(row.querySelector("button a"), null);
    assert.equal(
      JSON.parse(row.querySelector("button").dataset.patch).record,
      "IHB-0083",
    );
    const counts = tracker.querySelector(".facts-line").textContent;
    if (institution) assert.doesNotMatch(counts, /institution/);
    else {
      // Johns Hopkins also matches Bermuda through its secondary T5 activity.
      assert.match(counts, /3 institutions/);
      assert.match(counts, /2 operational records/);
    }
    const s = parseDesk(q, "tracker");
    assert.equal(
      dataCSV(data, s, slice(data, s))
        .split("\r\n")
        .filter((line) => line.includes("IHB-0083")).length,
      1,
    );
  }
  const df = page("tracker", "institution=Dana-Farber+Cancer+Institute");
  assert.match(
    df.querySelector(".shared-record .row-id").textContent,
    /Bermuda/,
  );
  assert.equal(df.querySelectorAll(".record").length, 2);
});

test("Bermuda's joint program is searchable without creating another institution", () => {
  const program = "Dana-Farber Brigham Cancer Center";
  const partners = ["Dana-Farber Cancer Institute", "Mass General Brigham"];
  assert.ok(!data.members.includes(program));
  const record = data.links.get("IHB-0083");
  assert.deepEqual(record.institutions, partners);
  for (const institution of partners) {
    assert.ok(data.members.includes(institution));
    const query = new URLSearchParams({
      institution,
      country: "Bermuda",
      q: program,
    });
    assert.deepEqual(
      slice(data, parseDesk(query, "tracker")).active.map((r) => r.id),
      ["IHB-0083"],
    );
    const news = page("updates", query);
    assert.equal(
      news.querySelector(".row-label").textContent,
      "Bermuda · " + program,
    );
    assert.equal(news.querySelector(".story").href, record.source_url);
    const byName = slice(
      data,
      parseDesk(new URLSearchParams({ q: institution }), "tracker"),
    );
    assert.ok(byName.active.includes(record));
  }
  const detail = html(
    detailPanel(data, parseDesk("record=IHB-0083", "tracker")),
  );
  assert.deepEqual(
    [...detail.querySelectorAll(".inst-strip a")].map((a) => a.textContent),
    partners,
  );
  assert.equal(data.links.get("IHB-0081").program_name, undefined);
});
