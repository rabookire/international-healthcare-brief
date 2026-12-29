import {
  alpha,
  number,
  fmtDate,
  inPeriod,
  uniq,
  activities,
  short,
  regions,
  keyText,
  searchFor,
  namesOf,
  marketsOf,
  tagsOf,
  marketGroups,
  profileRank,
  narrow,
  slice,
  visibleMarkets,
  routeList,
  sourceList,
  parseDesk,
  makeCSV,
} from "./intelligence.mjs";
import {
  go,
  link,
  marketLink,
  memberLink,
  e,
  icon,
  pill,
  btn,
  heading,
  sectionTitle,
  cites,
  selector,
  download,
  more,
  empty,
  toolbar,
  share,
  kicker,
  gridBar,
  qForm,
  field,
  external,
  publisher,
  timeline,
  recordList,
  detailLink,
  brand,
  help,
  tags,
  activityTitle,
  textOf,
  chips,
  base,
} from "./elements.mjs";
import {
  marketInsight,
  marketPage,
  carePage,
  sourcePage,
  sourcePanel,
  carePanel,
  demandRows,
} from "./briefing.mjs";
import { atlasBox } from "./atlas.mjs";
import { csvExport, parseMarkdown } from "./core.mjs";
import { LENSES } from "./research.mjs";
export const widePages = [
  "compare",
  "care",
  "sources",
  "methodology",
  "coverage",
  "briefs",
];
const sections = [
  ["home", "Explore"],
  ["compare", "Compare"],
  ["care", "Clinical access"],
  ["updates", "Latest"],
];
const rowsByReach = (d, rows, ctx = []) => profileRank(d.members, rows, ctx);
const mainPage = (s) =>
  sections.some(([k]) => k === s.page) ? s.page : "home";
export const picked = (s) =>
  s.country ||
  s.q ||
  s.region ||
  s.institution.length ||
  s.tactic ||
  s.lens ||
  s.from ||
  s.to ||
  s.year;
const statusSet = [
  "Announced",
  "In development",
  "Unknown",
  "Suspended/restructured",
  "Closed/exited",
];
const sectionLinks = (s, menu = false) =>
  sections
    .map(([p, x]) => {
      const current = mainPage(s) === p;
      const params =
        p === "compare"
          ? {
              peer: uniq([...s.peer, ...s.institution]).slice(0, 3),
              country: s.country,
              region: s.region,
              tactic: s.tactic,
              evidence: s.evidence,
            }
          : p === "updates"
            ? {
                institution: s.institution,
                country: s.country,
                tactic: s.tactic,
                region: s.region,
                evidence: s.evidence,
              }
            : p === "care" || p === "sources"
              ? { country: s.country }
              : {};
      return link(
        p,
        params,
        e(x) + (menu ? icon("right", 16) : ""),
        current ? "current" : "",
        current ? 'aria-current="page"' : "",
      );
    })
    .join("");
export const topBar = (s) => `<header class="mast">
 ${link("home", {}, brand + "<span>International Healthcare Brief</span>", "wordmark")}
 <nav aria-label="Primary" class="main-nav">${sectionLinks(s)}</nav>
 <div class="mast-actions">${btn("search", icon("search", 18) + "<span>Search</span><kbd>/</kbd>", "open-search", "Search research")}${btn("nav", icon("menu", 22), "hamburger", "Menu")}</div>
 </header>`;
export const menu = (s) =>
  `<nav class="menu-links" aria-label="Main navigation">${sectionLinks(s, true)}${[
    ["sources", "Sources"],
  ]
    .map(([p, x]) => link(p, {}, x + icon("right", 15)))
    .join("")}</nav>`;
export const footer = (d) =>
  `<footer><span>International Healthcare Brief</span><nav aria-label="Research resources">${[
    ["sources", "Sources"],
    ["coverage", "Coverage"],
    ["methodology", "Methodology"],
    ["briefs", "Archive"],
  ]
    .map(([p, x]) => link(p, {}, x))
    .join(
      "",
    )}</nav><span>Research through ${fmtDate(d.research.checked)}</span></footer>`;
const selectorButton = (
  name,
  symbol,
  key,
  value,
  prompt,
) => `<div class="field-button"><div class="field-label">${icon(symbol, 16)}${name}</div>
 ${btn("pick-" + key, `<span>${e(value || prompt)}</span>${icon("down", 16)}`, "picker" + (value ? " has-value" : ""), name + ", " + (value || prompt))}</div>`;
export const pickedCriteria = (s, d) =>
  [
    ["country", s.country],
    ["region", s.region],
    ["tactic", activities[s.tactic] || s.tactic],
    ["lens", LENSES[s.lens]?.label],
    ["q", s.q],
    ["year", s.year],
    ["from", s.from && "From " + s.from],
    ["to", s.to && "To " + s.to],
    ...s.institution.map((n) => ["institution", n]),
  ].filter((x) => x[1]);
export const clearCriteria = (s, d, compact = false) =>
  `<div class="filter-tags">${pickedCriteria(s, d)
    .map(([k, v]) =>
      go(
        {
          [k]: k === "institution" ? s.institution.filter((n) => n !== v) : "",
        },
        e(short(v)) + icon("close", 13),
        "tag-remove",
        `aria-label="Remove ${e(v)}"`,
      ),
    )
    .join(
      "",
    )}${!compact && picked(s) ? btn("reset", "Clear all", "minor") : ""}</div>`;
const evidenceSwitch = (s) =>
  `<label class="evidence-switch"><input type="checkbox" data-switch="evidence" ${s.evidence ? "checked" : ""}><span class="toggle"></span><span>Include other evidence</span></label>`;
const groupActive = (s, key, value) =>
  key === "institution" ? s.institution.includes(value) : s[key] === value;
function quickRank(d, s, scope) {
  const selected = { ...s, institution: [] };
  const ranking = rowsByReach(d, narrow(d, d.official, selected))
    .map((r) => ({
      ...r,
      reach: uniq(r.rows.flatMap((a) => visibleMarkets(a, selected, d))).length,
    }))
    .sort((a, b) => b.reach - a.reach || b.rows.length - a.rows.length);
  const top = ranking.filter((x) => x.reach).slice(0, 5),
    max = top[0]?.reach;
  const unit = s.country ? "records" : "markets";
  return `<section class="rail-rank"><div class="rail-subhead"><h2>${s.country ? "Institutions" : "Markets served"}</h2>${help("How institutions are ordered", "Ordered by distinct markets with an operational record in this selection. Within one market the bars show operational records. These counts reflect public coverage and cannot establish patient volume.")}</div>
 ${top
   .map((r) => {
     const val = s.country ? r.rows.length : r.reach;
     return go(
       {
         institution: s.institution.includes(r.name) ? [] : [r.name],
         page: "home",
         section: "overview",
         view: "map",
       },
       `<span>${e(short(r.name))}</span><b>${val}</b>${gridBar(val, s.country ? top[0].rows.length : max)}`,
       "rank-line",
       `aria-pressed="${s.institution.includes(r.name)}" aria-label="${e(r.name)}, ${val} ${unit}"`,
     );
   })
   .join("")}
 ${link("institutions", {}, "View all " + d.members.length + " institutions " + icon("arrow", 14), "minor")}</section>`;
}
export function rail(d, s, scope, mobile = false) {
  const market = s.country || s.region,
    inst = s.institution.map(short).join(", ");
  const deeper =
    s.page === "updates" ||
    s.page === "tracker" ||
    (s.page === "markets" && s.country && s.section === "presence");
  return `<div class="filter-stack">
 <div class="rail-head"><h2>Filters</h2>${picked(s) || s.evidence ? btn("reset", "Reset", "minor") : ""}</div>
 ${selectorButton("Market", "globe", "country", market, "All markets")}
 ${selectorButton("Institution", "office", "institution", inst, "All institutions")}
 ${selectorButton("Activity", "layers", "tactic", activities[s.tactic] || LENSES[s.lens]?.label, "All activities")}
 ${
   deeper
     ? `<div class="rail-advanced">${btn("more-filters", "More filters" + icon("right", 14), "bare")}</div>
 <div class="rail-evidence">${evidenceSwitch(s)}${help("What is other evidence?", "Include announced, developing and unconfirmed records in a separate list. The map and all operational counts remain unchanged.")}</div>
 ${s.evidence ? `<p class="sub evidence-desc">Other evidence stays outside operational counts.</p>` : ""}`
     : ""
 }
 ${s.q || s.from || s.to || s.year ? clearCriteria(s, d, true) : ""}
 </div>
 ${mobile ? btn("apply-filters", "Show results " + icon("arrow", 15), "primary full") : quickRank(d, s, scope)}
`;
}
export function advanced(s, d) {
  return `<form id="advanced"><div class="stack">${selector("Region", "region", regions, s.region, "All regions")}
 ${selector(
   "Strategic focus",
   "lens",
   Object.entries(LENSES).map(([k, v]) => [k, v.label]),
   s.lens,
   "All strategies",
 )}
 <label>Keyword<input name="q" type="search" value="${e(s.q)}" placeholder="Partner, city or record ID"></label>
 <fieldset><legend>Documented event date</legend><div class="date-pair"><label>From<input type="date" name="from" value="${e(s.from)}"></label><label>To<input type="date" name="to" value="${e(s.to)}"></label></div></fieldset>
 ${selector(
   "Operational start year",
   "year",
   uniq(d.official.map((r) => r.operational_date?.slice(0, 4)))
     .sort()
     .reverse(),
   s.year,
   "Any year",
 )}
 </div><div class="form-actions">${btn("reset", "Clear all", "minor")}<button class="primary">Apply filters</button></div></form>`;
}
function choiceRow(kind, value, label, stat, pressed = false, attrs = "") {
  return `<button type="button" data-choice="${kind}" data-value="${e(value)}" class="choice-row" aria-pressed="${pressed}" ${attrs}><span>${e(label)}</span><small>${e(stat)}</small>${pressed ? icon("checked", 16) : icon("right", 14)}</button>`;
}
export function pickerContent(d, s, key, q = "", peers = []) {
  const list = [],
    search = (v, detail = "") => searchFor(keyText(v) + " " + detail, q);
  const group = (title, items, limit = 150) =>
    items.length
      ? list.push(kicker(title) + items.slice(0, limit).join(""))
      : null;
  const universe = key === "any";
  if (key === "country" && !q)
    list.push(
      link(
        "markets",
        { ...filteredView(s), country: "", region: "", q: "", view: "map" },
        "Browse all markets" + icon("arrow", 15),
        "choice-row browse-all",
      ),
    );
  if (key === "institution" && !q)
    list.push(
      link(
        "institutions",
        { ...filteredView(s), institution: [], q: "" },
        "Browse all institutions" + icon("arrow", 15),
        "choice-row browse-all",
      ),
    );
  if (key === "tactic" && !q)
    list.push(
      link(
        "activity",
        { ...filteredView(s), tactic: "", q: "" },
        "Browse all activities" + icon("arrow", 15),
        "choice-row browse-all",
      ),
    );
  if (
    !universe &&
    !q &&
    key !== "peer" &&
    (key === "country"
      ? s.country || s.region
      : key === "institution"
        ? s.institution.length
        : s.tactic)
  )
    list.push(
      choiceRow(
        key,
        "",
        {
          country: "All markets",
          institution: "All institutions",
          tactic: "All activities",
        }[key],
        "",
      ),
    );
  if (universe || key === "country") {
    if (!universe)
      group(
        "Regions",
        regions
          .filter((r) => search(r))
          .map((r) => choiceRow("region", r, r, "", s.region === r)),
      );
    const markets = Array.from(d.markets.values()).filter((m) =>
      search(m.name, m.region + " " + m.active.map((x) => x.city).join(" ")),
    );
    markets.sort((a, b) =>
      universe && q
        ? Number(search(b.name)) - Number(search(a.name)) ||
          alpha(a.name, b.name)
        : b.active.length - a.active.length || alpha(a.name, b.name),
    );
    group(
      "Markets",
      markets.map((m) =>
        choiceRow(
          "country",
          m.name,
          m.name,
          m.brief
            ? "Market brief"
            : m.active.length
              ? m.active.length + " active"
              : "Research",
          s.country === m.name,
        ),
      ),
      universe ? 5 : 200,
    );
  }
  if (universe || key === "institution" || key === "peer") {
    const institutions = d.rank.filter((m) =>
      search(m.name, d.byChannel.get(m.name)?.listed),
    );
    const rows = institutions.map((m) =>
      choiceRow(
        key === "peer" ? "peer" : "institution",
        m.name,
        m.name,
        m.reach ? m.reach + " markets" : "Sources",
        key === "peer"
          ? peers.includes(m.name)
          : s.institution.includes(m.name),
        key === "peer" && peers.includes(m.name) ? "disabled" : "",
      ),
    );
    group("Institutions", rows, universe ? 5 : 200);
  }
  if (universe || key === "tactic") {
    group(
      "Activities",
      Object.entries(activities)
        .filter(([t, l]) => search(t, l))
        .map(([t, l]) => choiceRow("tactic", t, l, "", s.tactic === t)),
      universe ? 4 : 150,
    );
  }
  if (universe && q.trim()) {
    group(
      "Clinical services",
      routeList(d, { q }).map((p) =>
        go(
          { pathway: p.id },
          `<span>${e(p.indication)}</span><small>${e(p.market)}</small>${icon("right", 14)}`,
          "choice-row",
        ),
      ),
      5,
    );
    group(
      "Relationships",
      d.official
        .filter((r) => searchFor(r.search, q))
        .map((r) =>
          detailLink(
            r,
            `<span>${e(activityTitle(r, d))}</span><small>${e(r.country)}</small>${icon("right", 14)}`,
            "choice-row",
          ),
        ),
      5,
    );
    group(
      "Sources",
      sourceList(d, { q }).map((c) =>
        go(
          { source: c.id },
          `<span>${e(c.title)}</span><small>${e(c.market)}</small>${icon("right", 14)}`,
          "choice-row",
        ),
      ),
      4,
    );
  }
  return (
    (list.join("") || empty("No matches", "Try a shorter search.", "")) +
    (universe && q
      ? link(
          "tracker",
          { q },
          "Search records for “" + e(q) + "” " + icon("arrow", 15),
          "minor all-results",
        )
      : "")
  );
}
export function picker(d, s, key, peers) {
  const title = {
    country: "Market or region",
    institution: "Institution",
    tactic: "Activity",
    peer: "Choose an institution",
    any: "Search",
  }[key];
  return `<div class="picker-dialog"><div class="picker-search">${icon("search", 19)}<input type="search" aria-label="${e(title)}" placeholder="${key === "any" ? "Market, institution, service or source" : e(title)}" id="picker-input" autocomplete="off"></div><div class="picker-body">${pickerContent(d, s, key, "", peers)}</div></div>`;
}

const countLine = (s, scope) =>
  `<div class="facts-line"><span><b>${scope.markets.length}</b> ${scope.markets.length === 1 ? "market" : "markets"}</span><span><b>${scope.names.length}</b> ${scope.names.length === 1 ? "institution" : "institutions"}</span>${s.page === "tracker" ? `<span><b>${scope.active.length}</b> operational ${scope.active.length === 1 ? "record" : "records"}</span>` : ""}</div>`;
export function sortedRecords(scope, s) {
  const key = s.sort || "recent",
    operating = scope.active.slice();
  return operating.sort((a, b) =>
    key === "market"
      ? alpha(a.country, b.country) || alpha(a.institution, b.institution)
      : key === "institution"
        ? alpha(a.institution, b.institution) || alpha(a.country, b.country)
        : key === "verified"
          ? b.last_verified.localeCompare(a.last_verified)
          : key === "activity"
            ? alpha(activities[a.tactic_primary], activities[b.tactic_primary])
            : (b.latest_event_date || b.latest_event_month || "").localeCompare(
                a.latest_event_date || a.latest_event_month || "",
              ) ||
              alpha(a.institution, b.institution) ||
              alpha(a.country, b.country),
  );
}
function evidenceTable(d, s, scope) {
  if (!s.evidence) return "";
  return `<section class="topic evidence-table">${sectionTitle("Other evidence", selector("Status", "status", statusSet, s.status, "All statuses", "inline-select"), "Excluded from operational counts.")}${scope.evidence.length ? recordList(scope.evidence, d, s) : empty("No additional evidence in this selection", "", go({ evidence: false, status: "" }, "Operational only", "minor"))}</section>`;
}
function filteredView(s) {
  return {
    country: s.country,
    tactic: s.tactic,
    region: s.region,
    institution: s.institution,
    lens: s.lens,
    evidence: s.evidence,
    q: s.q,
    from: s.from,
    to: s.to,
    year: s.year,
  };
}
function recordsPage(d, s, scope) {
  const rows = sortedRecords(scope, s);
  const title =
    s.page === "tracker" ? "Activity tracker" : "Operational records";
  return `<section class="records-panel">${s.page === "tracker" ? heading(title, countLine(s, scope), toolbar(share(), download())) : ""}
 <div class="list-controls">${qForm(s, "Search relationships")}${selector(
   "Sort by",
   "sort",
   [
     ["recent", "Event date"],
     ["market", "Market"],
     ["institution", "Institution"],
     ["verified", "Last checked"],
     ["activity", "Activity"],
   ],
   s.sort || "recent",
   null,
   "inline-select",
 )}${s.page === "tracker" ? "" : download()}</div>
 ${evidenceTable(d, s, scope)}
 ${rows.length ? `<div class="record-head"><span>Institution &amp; market</span><span>Operational relationship</span><span>Checked</span><span></span></div>${recordList(rows.slice(0, s.limit), d, s)}${more(s, rows.length, "records")}` : empty("No operational records match", "A market may still have clinical, payer or historical evidence.")}
 ${
   scope.context.length
     ? `<section class="topic">${sectionTitle("Other documented activity", link("updates", filteredView(s), "View timeline " + icon("arrow", 15), "minor"))}${timeline(
         scope.latest.filter((ev) => ev.rel.markets),
         d,
         { brief: true, limit: 6 },
       )}</section>`
     : ""
 }</section>`;
}
function groupTable(d, s, scope, all = false) {
  const groups = marketGroups(scope.active, s, d),
    other = new Set(scope.context.flatMap((r) => visibleMarkets(r, s, d)));
  const seen = new Set(groups.map((g) => g.name));
  for (const m of d.markets.values()) {
    if (
      seen.has(m.name) ||
      !d.regionMatchesMarket(m.name, s.region) ||
      (s.country && m.name !== s.country)
    )
      continue;
    if (
      other.has(m.name) ||
      (all &&
        !s.institution.length &&
        !s.tactic &&
        !s.lens &&
        !s.from &&
        !s.to &&
        !s.year &&
        searchFor(keyText(m.name) + " " + m.region, s.q))
    )
      groups.push({ name: m.name, rows: [], names: [] });
  }
  if (s.sort === "market") groups.sort((a, b) => alpha(a.name, b.name));
  if (s.filter === "brief")
    groups.splice(
      0,
      groups.length,
      ...groups.filter((g) => d.briefs.has(g.name)),
    );
  return `<section class="group-table">${all ? heading("Markets", `${groups.length} markets · ${groups.filter((g) => d.briefs.has(g.name)).length} research briefs`, share()) : ""}
 <div class="list-controls">${chips(
   [
     ["", "All markets"],
     ["brief", "With briefs"],
   ],
   "filter",
   s.filter,
   "Research coverage",
 )}${selector(
   "Order",
   "sort",
   [
     ["reach", "Most institutions"],
     ["market", "A–Z"],
   ],
   s.sort || "reach",
   null,
   "inline-select",
 )}</div>
 ${
   groups.length
     ? `<div class="group-head"><span>Market</span><span>Institution activity</span><span>Institutions</span><span></span></div>
 ${groups
   .slice(0, s.limit)
   .map((g) =>
     marketLink(
       g.name,
       `<span class="cell-title"><b>${e(g.name)}</b><small>${e(d.areas(g.name))}</small></span><span class="cell-names">${e(g.names.slice(0, 4).map(short).join(", "))}${g.names.length > 4 ? ` and ${g.names.length - 4} more` : ""}${d.briefs.has(g.name) ? pill("Brief") : ""}</span><span class="group-value">${gridBar(g.names.length, Math.max(...groups.map((x) => x.names.length)))}<b>${g.names.length || "—"}</b></span>${icon("right", 15)}`,
       "group-row",
       { ...filteredView(s), q: "", country: g.name },
     ),
   )
   .join("")}${more(s, groups.length, "markets")}`
     : empty("No matching markets")
 }</section>`;
}
function summaryStrip(d, s, scope) {
  const focus = s.institution[0];
  const viewScope = scope.active;
  const t6 = viewScope.filter((r) => tagsOf(r).includes("T6"));
  const coverage = uniq(t6.flatMap((r) => visibleMarkets(r, s, d)));
  const headline =
    s.tactic === "T6"
      ? "Representative coverage"
      : s.tactic
        ? "Institutions by reach"
        : focus
          ? "Documented strategies"
          : "";
  if (!headline) return "";
  const entries =
    focus && !s.tactic
      ? Object.entries(activities)
          .map(([t, v]) => [
            v,
            viewScope.filter((r) => tagsOf(r).includes(t)).length,
            { tactic: t },
          ])
          .filter((x) => x[1])
          .sort((a, b) => b[1] - a[1])
      : rowsByReach(d, viewScope)
          .filter((r) => r.rows.length)
          .map((r) => [
            short(r.name),
            uniq(r.rows.flatMap((a) => visibleMarkets(a, s, d))).length,
            { institution: [r.name] },
          ]);
  return `<div class="strat-panel">${sectionTitle(headline, "", s.tactic === "T6" ? `${coverage.length} markets · ${t6.length} listings. Offices and remotely served markets are labeled separately.` : focus && !s.tactic ? "Operational records by activity. A record can support multiple strategies." : "Markets with operational records.")}<div class="strat-bars">${entries
    .slice(0, 8)
    .map(([name, count, patch]) =>
      go(
        patch,
        `<span>${e(name)}</span>${gridBar(count, entries[0][1])}<strong>${count}</strong>`,
        "strat-row",
      ),
    )
    .join("")}</div></div>`;
}
function institutionDirectory(d, s, scope) {
  const rank = rowsByReach(d, scope.active, scope.context).filter(
    (x) => !s.q || searchFor(keyText(x.name), s.q),
  );
  if (s.sort === "az") rank.sort((a, b) => alpha(a.name, b.name));
  const max = Math.max(...rank.map((x) => x.reach));
  return (
    heading(
      "Institutions",
      `${d.members.length} institutions in scope · Ranked by documented operational reach.`,
      link("compare", {}, "Compare " + icon("compare", 16), "secondary"),
    ) +
    `<div class="list-controls">${qForm(s, "Search institutions")}${selector(
      "Order",
      "sort",
      [
        ["reach", "Most markets"],
        ["az", "A–Z"],
      ],
      s.sort || "reach",
      null,
      "inline-select",
    )}</div>
 <div class="group-head"><span>Institution</span><span>Selected markets</span><span>Markets</span><span></span></div>
 ${rank
   .slice(0, s.limit)
   .map((r) =>
     memberLink(
       r.name,
       `<span class="cell-title"><b>${e(r.name)}</b></span><span class="cell-names">${e(
         uniq(r.rows.flatMap((x) => visibleMarkets(x, s, d)))
           .slice(0, 4)
           .join(", ") ||
           (r.context ? "Dated work documented" : "Source directory"),
       )}</span><span class="group-value">${gridBar(r.reach, max)}<b>${r.reach || "—"}</b></span>${icon("right", 15)}`,
       "group-row",
       { ...filteredView(s), q: "", institution: [r.name] },
     ),
   )
   .join(
     "",
   )}${!rank.length ? empty("No matching institution") : ""}${more(s, rank.length, "institutions")}`
  );
}
function activityDirectory(d, s, scope) {
  return (
    heading(
      "Activity types",
      "Primary and secondary activities count once per record in each row.",
    ) +
    `<div class="activity-types">${Object.entries(activities)
      .map(([id, title]) => {
        const current = scope.active.filter(
          (r) => tagsOf(r).includes(id) || (id === "txn" && r.transaction),
        );
        const events = scope.context.filter(
          (r) => tagsOf(r).includes(id) || (id === "txn" && r.transaction),
        );
        return link(
          "activity",
          { ...filteredView(s), tactic: id },
          `<strong>${e(title)}</strong><span>${current.length} operational · ${events.length} related histories</span>${icon("arrow", 16)}`,
          "activity-type",
        );
      })
      .join("")}</div>`
  );
}
function explorer(d, s, scope) {
  if (s.page === "markets")
    return s.country ? marketPage(d, s, scope) : groupTable(d, s, scope, true);
  if (s.page === "tracker") return recordsPage(d, s, scope);
  if (s.page === "activity" && !s.tactic) return activityDirectory(d, s, scope);
  if (s.page === "institutions" && !s.institution.length)
    return institutionDirectory(d, s, scope);
  const institution = s.institution.length === 1 ? s.institution[0] : "",
    profile = institution && d.members.includes(institution);
  const title =
    (institution && short(institution)) ||
    s.country ||
    activities[s.tactic] ||
    s.region ||
    "Global footprint";
  const representatives =
    profile && !s.tactic
      ? scope.active.filter((r) => tagsOf(r).includes("T6"))
      : [];
  const otherLinks = profile
    ? `<div class="profile-tools">${representatives.length ? go({ tactic: "T6", view: "map" }, `Representatives · ${uniq(representatives.flatMap((r) => visibleMarkets(r, s, d))).length} markets` + icon("arrow", 14), "minor") : ""}${link("compare", { peer: uniq([institution, ...s.peer]).slice(0, 3), country: s.country, region: s.region, tactic: s.tactic }, icon("compare", 15) + "Compare", "minor")}${link("sources", { institution: [institution] }, "Official sources " + icon("external", 14), "bare")}${share()}</div>`
    : "";
  const head = heading(
    title,
    countLine(s, scope),
    "",
    s.page === "institutions"
      ? link("institutions", {}, icon("prev", 14) + "Institutions", "back")
      : "",
  );
  const context = scope.latest.filter(
    (ev) => ev.rel.markets || ev.rel.status === "Operational",
  );
  const pastExits =
    s.tactic === "txn" &&
    scope.evidence.some(
      (r) =>
        r.status === "Closed/exited" &&
        r.events.some((ev) => inPeriod(ev.date, s)),
    );
  const hasMap =
    scope.active.length ||
    (!s.tactic && !profile && !s.q && !scope.context.length);
  const home = !(profile || s.tactic || s.country || s.region || s.q || s.lens);
  const primary = `${hasMap ? atlasBox(scope.markets) : ""}
 ${s.country ? marketLink(s.country, "Open " + e(s.country) + " brief " + icon("arrow", 15), "side-link") : ""}

 ${pastExits ? link("updates", { ...filteredView(s), evidence: true, kind: "Closed/exited" }, "View past exits " + icon("arrow", 15), "side-link") : ""}
 ${!hasMap && !profile && !context.length && !pastExits && !s.evidence ? empty("No matching activity", "Try a different market or institution.") : ""}
 ${
   scope.active.length && s.tactic === "T6" && profile
     ? `<section class="topic">${sectionTitle("Representative coverage", download(), "Markets served, including remote and shared representation.")}
 ${recordList(
   scope.active
     .slice()
     .sort((a, b) => alpha(a.country, b.country))
     .slice(0, s.limit),
   d,
   s,
 )}${more(s, scope.active.length, "listings")}</section>`
     : ""
 }
 ${!scope.active.length && !context.length && !pastExits && profile ? empty("No matching activity", "Search the member’s international program and newsroom for other evidence.", link("sources", { institution: [institution] }, "Institution sources " + icon("arrow", 14), "minor")) : ""}
 ${!home && (!profile || s.tactic !== "T6") && scope.active.length ? summaryStrip(d, s, scope) : ""}
  ${context.length || home ? `<div class="after-map ${home ? "has-insight" : ""}"><section>${sectionTitle("What changed", link("updates", filteredView(s), "All updates " + icon("arrow", 15), "minor"))}${timeline(context, d, { limit: home ? 4 : 6, brief: true, digest: home })}</section>${home ? marketInsight(d) : ""}</div>` : ""}
 `;
  return head + otherLinks + primary;
}
export function updatesPage(d, s, scope) {
  const events = scope.latest;
  return (
    heading(
      "What changed",
      `${events.length} dated ${events.length === 1 ? "update" : "updates"}`,
      toolbar(share(), download()),
    ) +
    `<div class="list-controls">${qForm(s, "Search updates")}${selector(
      "Evidence",
      "kind",
      uniq(d.latest.map((ev) => ev.status))
        .filter(
          (x) =>
            s.evidence ||
            ["Delivered", "Signed", "Update", "Listed", "Referral"].includes(x),
        )
        .sort(alpha),
      s.kind,
      "All updates",
      "inline-select",
    )}</div>
 ${events.length ? timeline(events, d, { limit: s.limit }) + more(s, events.length, "updates") : empty("No dated activity matches", "Directory review dates are excluded from the timeline.")}`
  );
}

export function compareScope(d, s) {
  const peers = s.peer.filter((n) => d.members.includes(n)).slice(0, 3);
  return {
    peers,
    cols: peers.map((n) => ({
      name: n,
      ...slice(d, { ...s, institution: [n] }),
    })),
  };
}
function comparePage(d, s) {
  const { peers, cols } = compareScope(d, s);
  const filters = `<div class="compare-scope">${selector("Region", "region", regions, s.region, "Worldwide")}${selector("Market", "country", d.allMarkets, s.country, "All markets")}${selector("Activity", "tactic", Object.entries(activities), s.tactic, "All activities")}${evidenceSwitch(s)}</div>`;
  const head = heading(
    "Compare institutions",
    "Choose two or three. Select a cell for its supporting records.",
    toolbar(
      share(),
      btn("print", icon("print", 16) + "Print", "bare"),
      peers.length > 1 ? download() : "",
    ),
  );
  const choices = `<div class="compare-choices">${[0, 1, 2]
    .map((i) => {
      const n = peers[i];
      return `<div class="peer-slot ${n ? "selected-peer" : ""}">${btn("peer-" + i, `${icon(n ? "office" : "plus", 17)} <span>${e(n ? short(n) : i === 2 ? "Add a third" : "Select institution")}</span>${n ? icon("down", 15) : ""}`, "peer-choose", n ? "Change " + n : i === 2 ? "Add a third institution" : "Select institution " + (i + 1))}${n ? go({ peer: peers.filter((x) => x !== n) }, icon("close", 16), "small-icon", `aria-label="Remove ${e(n)}"`) : ""}</div>`;
    })
    .join("")}</div>`;
  if (peers.length < 2)
    return (
      head +
      choices +
      filters +
      `<section class="topic">${sectionTitle("Compare documented reach")}<div class="presets">${[
        [
          "Mayo Clinic",
          "Cleveland Clinic",
          "Johns Hopkins Medicine International",
        ],
        ["Houston Methodist", "Mass General Brigham"],
        [
          "Children’s National Hospital",
          "Children's Hospital of Philadelphia",
          "Boston Children's Hospital",
        ],
      ]
        .map((group) =>
          go(
            { peer: group },
            group.map(short).map(e).join(" · ") + icon("arrow", 15),
            "preset",
          ),
        )
        .join("")}</div></section>`
    );
  const markets = uniq(cols.flatMap((x) => x.markets)).sort(alpha);
  const overlap = markets.filter((m) =>
    cols.every((c) => c.markets.includes(m)),
  );
  const displayed = uniq(cols.flatMap((x) => x.active.map((r) => r.id)));
  const regionsInScope = uniq(markets.map((m) => d.areas(m))).sort(alpha);
  const typeList = Object.entries(activities).filter(([t]) =>
    cols.some((c) => c.active.some((r) => tagsOf(r).includes(t))),
  );
  const names = cols
    .map((c) => `<th scope="col">${memberLink(c.name, e(short(c.name)))}</th>`)
    .join("");
  const cells = (key, label, fn, desc) => {
    const values = cols.map((c) => fn(c)),
      max = Math.max(...values.map((x) => x.length));
    return `<tr><th scope="row">${e(label)}</th>${values
      .map((items, i) => {
        if (!items.length)
          return '<td><span class="dash" aria-label="No matching record">—</span></td>';
        return `<td>${btn("comparison-details", `<strong>${items.length}</strong>${gridBar(items.length, max)}`, "matrix-btn", `${short(cols[i].name)}, ${label}, ${items.length} ${desc}`, `data-col="${i}" data-cell="${e(key)}" data-title="${e(label)}"`)}</td>`;
      })
      .join("")}</tr>`;
  };
  const section = (label, rows) =>
    rows.length
      ? `<tbody><tr class="matrix-group"><th colspan="${cols.length + 1}" scope="rowgroup">${e(label)}</th></tr>${rows.join("")}</tbody>`
      : "";
  return (
    head +
    choices +
    filters +
    `<div class="facts-line summary-line"><span><b>${displayed.length}</b> unique operational records</span><span><b>${markets.length}</b> markets</span><span><b>${overlap.length}</b> shared by all</span></div>
 ${!markets.length ? empty("No matching operations", "Change the scope or review dated work below.", go({ country: "", region: "", tactic: "", lens: "", q: "", year: "", from: "", to: "" }, "Clear scope", "secondary")) : ""}
 <div class="matrix-shell" tabindex="0" role="region" aria-label="Comparison table"><table class="matrix"><caption class="sr-only">Selected institution evidence</caption><thead><tr><th scope="col">Coverage</th>${names}</tr></thead>
 <tbody>${cells("markets", "Markets served", (c) => c.markets, "markets")}${cells("all", "Operational records", (c) => c.active, "records")}${cells("touch", "Related histories", (c) => c.context, "histories")}${s.evidence ? cells("other", "Other evidence", (c) => c.evidence, "records") : ""}</tbody>
 ${section(
   "Regions · markets served",
   regionsInScope.map((r) =>
     cells(
       "r|" + r,
       r,
       (c) => c.markets.filter((m) => d.areas(m) === r),
       "markets",
     ),
   ),
 )}
 ${section(
   "Activities · operational records",
   typeList.map(([id, label]) =>
     cells(
       "t|" + id,
       label,
       (c) => c.active.filter((r) => tagsOf(r).includes(id)),
       "records",
     ),
   ),
 )}
 ${section(
   "Markets · operational records",
   markets.map((m) =>
     cells(
       "m|" + m,
       m,
       (c) => c.active.filter((r) => marketsOf(r).includes(m)),
       "records",
     ),
   ),
 )}
 </table></div><p class="sub matrix-note">Bars compare each row. A dash means no matching record. Shared agreements appear in each partner’s column and count once in the total. Activities may overlap.</p>`
  );
}

export function comparePanel(d, s, key, i, title) {
  const { cols } = compareScope(d, s);
  const c = cols[i];
  if (!c) return "";
  const label = `${kicker(short(c.name))}<h2 id="dialog-title">${e(title)}</h2>`;
  if (key === "touch")
    return (
      label +
      c.context
        .map((r) =>
          detailLink(
            r,
            `<strong>${e(r.partner)}</strong><small>${e(r.summary)}</small>${icon("right", 15)}`,
            "history-detail",
          ),
        )
        .join("")
    );
  const [dim, val] = key.split("|");
  if (dim === "r" || key === "markets")
    return (
      label +
      c.markets
        .filter((m) => dim !== "r" || d.areas(m) === val)
        .sort(alpha)
        .map((m) =>
          marketLink(m, e(m) + icon("arrow", 16), "side-link", {
            institution: [c.name],
            tactic: s.tactic,
            section: "presence",
          }),
        )
        .join("")
    );
  const rows =
    key === "other"
      ? c.evidence
      : c.active.filter((r) =>
          dim === "t"
            ? tagsOf(r).includes(val)
            : dim === "m"
              ? marketsOf(r).includes(val)
              : true,
        );
  return (
    label +
    recordList(rows, d, { ...s, institution: [c.name] }, { simple: true })
  );
}
const detailHead = (r, d) =>
  `${kicker(marketsOf(r).join(" · "))}<h2 id="dialog-title">${e(activityTitle(r, d))}</h2><div class="inst-strip">${namesOf(
    r,
  )
    .map((n) => memberLink(n, e(n), "inst-label"))
    .join("")}</div>`;
export function recordPanel(r, d, s) {
  const office = d.offices.get(r.id),
    sources = uniq([
      r.source_url,
      ...r.sources.map((x) => x.url),
      ...(office?.urls || []),
      office?.url,
    ]);
  const related = d.relationships.filter((x) => x.related === r.id);
  const status = r.status === "Operational";
  const caveat = uniq([
    office?.limit,
    r.representative_location_note,
    r.status_note,
    r.scope_note,
  ]).filter(
    (x) =>
      x &&
      x !== r.source_note &&
      !(office && x === r.representative_location_note),
  );
  return `${detailHead(r, d)}
 <div class="flags">${pill(r.status, status ? "confirmed" : "note")}${tags(r, d, true)}</div>
 ${status ? "" : '<p class="caveat">Excluded from the operational map and counts.</p>'}
 <p class="lead">${e(textOf(r, d))}</p>
 <dl class="fields">${field("Markets served", marketsOf(r).join(", "))}${field(office ? "Contact location" : "Location", office?.location || r.city)}${field(r.status === "Closed/exited" ? "Original agreement announced" : "Announced", r.announcement_date && fmtDate(r.announcement_date))}${field("Operational since", r.operational_date && fmtDate(r.operational_date))}${field("Last checked", fmtDate(r.last_verified))}${field("Evidence", r.source_type + " · " + r.id)}</dl>
 ${caveat.length ? `<p class="caveat">${e(caveat.join(" "))}</p>` : ""}
 ${r.events.length ? `<h3>Dated activity</h3>${r.events.map((x) => `<p>${external(x.source_url, (x.date_kind === "report" ? "Reported " : "") + fmtDate(x.date))} ${e(x.summary)}</p>`).join("")}` : ""}
 ${related.length ? `<h3>Related work</h3>${related.map((x) => detailLink(x, e(x.summary) + " " + icon("right", 15), "side-link")).join("")}` : ""}
 ${!caveat.includes(r.analysis.replace(/^Analysis:\s*/, "")) ? `<h3>Analysis</h3><p>${e(r.analysis.replace(/^Analysis:\s*/, ""))}</p>` : ""}
 <h3>Sources</h3>
 ${sources.map((url) => external(url, publisher(url) + (r.sources.find((x) => x.url === url)?.date ? " · " + fmtDate(r.sources.find((x) => x.url === url).date) : ""), "source-link")).join("")}
 ${r.source_note && r.source_note !== textOf(r, d) ? `<details class="notes"><summary>Scope &amp; verification ${icon("down", 15)}</summary><p>${e(r.source_note)}</p></details>` : ""}
 <div class="detail-footer">${marketsOf(r)
   .map((m) => marketLink(m, e(m) + " " + icon("arrow", 15), "minor"))
   .join("")}${share()}</div>`;
}
function historyPanel(r, d) {
  return `${detailHead(r, d)}<div class="flags">${tags(r, d, true)}</div><p class="lead">${e(r.summary)}</p><p class="caveat">${e(r.limit)}</p>
 ${r.access_note ? `<p class="sub">${e(r.access_note)}</p>` : ""}<div class="care-dates">${[
   ...r.events,
 ]
   .sort((a, b) => b.date.localeCompare(a.date))
   .map(
     (ev) =>
       `<article><div><time>${ev.dateKind === "report" ? "Reported " : ""}${e(fmtDate(ev.date))}</time>${pill(ev.corroboration ? "Supporting source" : ev.status)}</div><p>${e(ev.summary)}</p>${external(ev.source, ev.publisher)}</article>`,
   )
   .join("")}</div>
 ${r.related && d.links.has(r.related) ? detailLink(d.links.get(r.related), e("Related record " + r.related) + " " + icon("arrow", 15), "side-link") : ""}
 <div class="detail-footer">${marketsOf(r)
   .map((m) => marketLink(m, e(m) + " " + icon("arrow", 15), "minor"))
   .join("")}${share()}</div>`;
}
export function detailPanel(d, s) {
  if (s.record && d.links.has(s.record))
    return recordPanel(d.links.get(s.record), d, s);
  if (s.item && d.history.has(s.item))
    return historyPanel(d.history.get(s.item), d);
  if (s.source?.includes(",")) {
    const refs = uniq(s.source.split(","))
      .map((id) => d.src.get(id))
      .filter(Boolean);
    if (refs.length)
      return `<h2 id="dialog-title">Sources</h2>${refs.map((c) => `<article class="reference"><h3>${e(c.publisher)}</h3><p>${e(c.title)}</p><p class="sub">Checked ${e(fmtDate(c.checked))}</p>${external(c.url, "Open original", "minor")}</article>`).join("")}`;
  }
  if (s.source && d.src.has(s.source))
    return sourcePanel(d.src.get(s.source), d);
  const path = d.research.pathways.find((x) => x.id === s.pathway);
  if (path) return carePanel(path, d);
  return (
    '<h2 id="dialog-title">Evidence unavailable</h2><p>This identifier does not match the current release.</p>' +
    link("sources", {}, "Search the index", "minor")
  );
}

function methodology(d, s) {
  if (s.page === "coverage")
    return (
      heading(
        "Coverage",
        `Research through ${fmtDate(d.research.checked)}. Each record carries its own review date.`,
      ) +
      `<div class="method">
 <h2>Institutions</h2><p>${d.members.length} U.S. institutions have source profiles. A profile can exist without documented overseas operations. This selection does not include every organization on the USCIPP membership page.</p>${cites(d, [d.roster.source])}
 ${link("institutions", {}, "Institution directory " + icon("arrow", 16), "minor")}
 <h2>Market coverage</h2><p>${d.briefs.size} research briefs, ${d.research.routes.length} payer routes and ${d.research.pathways.length} clinical pathways. Public evidence varies by market. A gap means the review found no qualifying evidence.</p>
 ${link("markets", { filter: "brief" }, "Browse briefs " + icon("arrow", 16), "minor")}
 <h2>Evidence</h2><p>${d.official.length} operational records out of ${d.records.length} registered relationships. Historical milestones and supplementary evidence do not add operating locations. Editors review sources periodically.</p>${link("sources", {}, "Source index " + icon("arrow", 16), "minor")}</div>`
    );
  if (s.page === "briefs")
    return (
      heading("Brief archive") +
      `<div class="method">${d.editions?.length ? d.editions.map((ed) => `<article><h2>${e(ed.title || ed.date)}</h2><p>${e(ed.summary || "")}</p></article>`).join("") : empty("No published editions", "Browse the dated evidence in Latest.", link("updates", {}, "What changed " + icon("arrow", 15), "primary"))}</div>`
    );
  return (
    heading("Methodology", "How to interpret the evidence.") +
    `<div class="method">
 <h2>Operational reach</h2><p>The map counts distinct U.S. institutions per market with at least one supported operating relationship or listed current patient service. Remote service counts as market reach. A physical office requires separate evidence.</p>
 <h2>Milestones</h2><p>One agreement retains one ID across signings and later developments. Shared agreements appear in each partner’s profile. A delivered service proves work at that time. It does not establish a continuing contract. Agreements, announced projects and unknown status do not add operating locations.</p>
 <h2>Referral evidence</h2><p>A verified referral link requires an explicit documented pathway. A payer directory, training program, flight or hospital partnership alone cannot establish a referral, funded case or patient volume. A new local capability does not close a route without payer evidence.</p>
 <h2>Demand</h2><p>Applications, referrals, patients and completed treatments differ. Spending, allocations and medical travel are separate series. U.S. shares use matched measures, periods and coverage. A dash marks an unavailable figure. Scenarios use only the reader’s inputs and are omitted from links and exports.</p>
 <h2>Sources and dates</h2><p>Each fact links to its publisher. Checked dates record editorial review. A report date marks when the source described the activity. Primary documents take precedence over search results or social posts. Official organization posts can establish announcements after review. Posts by individuals require independent corroboration and stay out of the index.</p>
 <h2>Geography</h2><p>Natural Earth boundaries and approximate market locations are for orientation. Nearby markers group markets. Listings can span countries. Country totals are not additive.</p>
 ${link("coverage", {}, "Coverage " + icon("arrow", 15), "minor")}
 ${typeof window !== "undefined" && !window.IHB_DATA ? `<div><a class="source-link" href="${e(document.body.dataset.root)}METHODOLOGY.md">Full research protocol ${icon("external", 15)}</a></div>` : ""}</div>`
  );
}
export function canvas(d, s, scope) {
  const wide = widePages.includes(s.page);
  let html;
  switch (s.page) {
    case "care":
      html = carePage(d, s);
      break;
    case "sources":
      html = sourcePage(d, s);
      break;
    case "compare":
      html = comparePage(d, s);
      break;
    case "updates":
      html = updatesPage(d, s, scope);
      break;
    case "methodology":
    case "coverage":
    case "briefs":
      html = methodology(d, s);
      break;
    default:
      html = explorer(d, s, scope);
  }
  const n = pickedCriteria(s, d).length;
  const focused =
    (s.page === "markets" && s.country) ||
    (s.page === "institutions" && s.institution.length === 1);
  const primaryMobile = ["home", "map", "activity", "institutions"].includes(
    s.page,
  );
  const mobile = primaryMobile
    ? `<div class="quick-filters">${[
        ["country", "Market"],
        ["institution", "Institution"],
        ["tactic", "Activity"],
      ]
        .map(([key, label]) =>
          btn(
            "pick-" + key,
            label + icon("down", 13),
            "quick-choice" +
              ((
                key === "country"
                  ? s.country || s.region
                  : key === "institution"
                    ? s.institution.length
                    : s.tactic
              )
                ? " is-set"
                : ""),
          ),
        )
        .join(
          "",
        )}</div>${n ? `<div class="mobile-tags">${clearCriteria(s, d, false)}</div>` : ""}`
    : `<div class="mobile-bar">${btn("filters", icon("filter", 16) + "Filters" + (n ? " (" + n + ")" : ""), "secondary mobile-filter")}${focused ? link("home", {}, icon("prev", 14) + "Explore", "minor") : n ? btn("reset", "Clear", "minor") : ""}</div>${n && (!focused || n > 1) ? `<div class="mobile-tags">${clearCriteria(s, d, true)}</div>` : ""}`;
  const sidebar = `<aside class="rail" aria-label="Explore filters">${rail(d, s, scope)}</aside>`;
  return `<div class="layout ${wide ? "centered" : ""}">${wide ? "" : sidebar}<div class="content page-${e(s.page)}">${wide ? "" : mobile}${html}</div></div>`;
}

export function dataCSV(d, s, scope) {
  const urls = (ids) => uniq(ids.map((id) => d.src.get(id)?.url)).join(" | ");
  if (s.page === "sources") return makeCSV(sourceList(d, s));
  if (s.page === "care")
    return makeCSV(
      routeList(d, s).map((x) => ({
        ...x,
        sources: urls(x.sources),
        events: JSON.stringify(
          x.events.map((v) => ({ ...v, sources: urls(v.sources) })),
        ),
      })),
    );
  if (s.page === "updates")
    return makeCSV(
      scope.latest.map(({ rel, ...ev }) => ({
        id: rel.id,
        institutions: namesOf(rel).join(" | "),
        markets: marketsOf(rel).join(" | "),
        partner: rel.partner,
        date: ev.date,
        precision: ev.dateKind,
        status: ev.status,
        summary: ev.summary,
        source: ev.source,
        scope: rel.limit || rel.scope_note,
      })),
    );
  if (s.page === "markets") {
    const m = d.markets.get(s.country);
    if (m && s.section === "demand")
      return makeCSV(
        demandRows(m, s).map((p) => ({
          market: m.name,
          scope: p.scope,
          label: p.label,
          group: p.group,
          period: p.period,
          unit: p.unit,
          all: p.all,
          us: p.us,
          definition: p.detail,
          where: p.where,
          parts: JSON.stringify(p.parts),
          sources: urls([p.source, p.method]),
        })),
      );
    if (m && s.section === "access")
      return makeCSV(
        m.payers
          .filter((p) => !s.kind || p.kind === s.kind)
          .map((p) => ({ ...p, sources: urls(p.sources) })),
      );
  }
  const context =
    s.page === "compare" ? slice(d, { ...s, institution: s.peer }) : scope;
  const rows = sortedRecords(context, s);
  return rows.length || (s.evidence && context.evidence.length)
    ? csvExport([...rows, ...(s.evidence ? context.evidence : [])], {
        ...d.tracker,
        inventory_as_of: d.tracker.generated_as_of,
        filters: s.page === "compare" ? { ...s, institution: s.peer } : s,
      })
    : "";
}
