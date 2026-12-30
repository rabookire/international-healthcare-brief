import {
  linesFor,
  discussions,
  discussionLines,
  isDiscussion,
  destination,
} from "./clinical.mjs";
// All counts on the reader pass through this module. Event history, market research,
// directory reach and registered operating relationships remain separate universes.
import {
  countriesOf,
  institutionsOf,
  isCurrentRecord,
  readState,
  csvCell,
} from "./core.mjs";
import { activityTags, LENSES, regionMatches } from "./research.mjs";
export const activities = {
  local: "In-country representatives",
  T6: "Representatives",
  T9: "International patient services",
  T11: "Payer agreements",
  T7: "Virtual care",
  T4: "Advisory",
  T3: "Management",
  T5: "Clinical partnerships",
  T12: "Local clinical services",
  T8: "Education and training",
  T10: "Research",
  T1: "Facilities",
  T2: "Joint ventures",
  cons: "Conferences",
  dipl: "Embassy relations",
  hire: "Hiring & appointments",
  txn: "Transactions",
};
// Preserve historical codes in records and bookmarked queries. Only these
// dimensions are choices. A T6 listing alone does not establish location.
export const facets = Object.fromEntries(
  ["local", "T9", "T11", "T7", "T4", "T3", "T5", "T8", "T10", "T2", "txn"].map(
    (k) => [k, activities[k]],
  ),
);
export function hasActivity(d, r, key) {
  const tags = tagsOf(r);
  if (key === "local")
    return (
      tags.includes("T6") &&
      ["Office", "Local liaison"].includes(d.offices.get(r.id)?.model)
    );
  return tags.includes(key) || (key === "txn" && !!r.transaction);
}
export const regions = [
  "GCC",
  "Caribbean",
  "Latin America",
  "Americas",
  "Asia Pacific",
  "Europe",
  "Middle East (non-GCC)",
  "Africa",
];
export const labels = {
  "United Arab Emirates": "UAE",
  "Saudi Arabia": "Saudi Arabia",
  "Dominican Republic": "Dominican Rep.",
  "Johns Hopkins Medicine International": "Johns Hopkins",
  "Memorial Sloan Kettering": "Memorial Sloan Kettering",
  "Children's Hospital of Philadelphia": "CHOP",
  "MD Anderson Cancer Center": "MD Anderson",
  "Dana-Farber Cancer Institute": "Dana-Farber",
  "Children’s National Hospital": "Children’s National",
  "Memorial Hermann–Texas Medical Center & TIRR Memorial Hermann":
    "Memorial Hermann",
  "Ann & Robert H. Lurie Children’s Hospital of Chicago": "Lurie Children’s",
  "University of California, San Francisco (UCSF) Health": "UCSF Health",
  "University of California, San Diego (UCSD) Health": "UC San Diego Health",
  "The James Cancer Hospital at The Ohio State University":
    "Ohio State The James",
  "Shriners Hospitals for Children": "Shriners Children’s",
};
export const short = (x) => labels[x] || x;
export const aliases = {
  "United Arab Emirates": "UAE Dubai Abu Dhabi Sharjah",
  "Saudi Arabia": "KSA Riyadh Jeddah Kingdom",
  "Mass General Brigham":
    "MGB Partners MGH Massachusetts General Brigham Women's",
  "Dominican Republic": "DR República Dominicana Santo Domingo",
  "Johns Hopkins Medicine International": "JHMI JHM Johns Hopkins Hospital",
  "Children's Hospital of Philadelphia": "CHOP",
  "Memorial Sloan Kettering": "MSK MSKCC",
  "Boston Children's Hospital": "BCH",
  "Children’s National Hospital": "CNH CNMC",
  China: "PRC Shanghai",
  Canada: "Ontario British Columbia Quebec Alberta OHIP",
  "United Kingdom": "UK London",
  "Cleveland Clinic": "CCF",
  "Mayo Clinic": "Mayo Clinic International",
  T6: "liaisons representative offices reps patient advocates",
  T7: "telemedicine remote second opinions consultations econsult",
  T9: "inbound international patient programs referrals",
  T10: "clinical trials",
  T8: "observerships fellows education capacity building exchange alumni",
  T11: "insurance insurers covered contracts sponsorship",
  T1: "operator building open hospital operations",
  T4: "consulting management advisory development",
  cons: "Exhibition event summit conferences",
  dipl: "embassy diplomacy missions Washington",
  txn: "merger acquisition clinical venture investment facility",
};
export const uniq = (a) => Array.from(new Set(a.filter(Boolean)));
const collator = new Intl.Collator("en", {
  sensitivity: "base",
  numeric: true,
});
export const alpha = (a, b) => collator.compare(String(a), String(b));
export const norm = (s) =>
  String(s || "")
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9\p{L}]+/gu, " ")
    .trim();
export const searchFor = (hay, q) => {
  if (!q) return true;
  const h = norm(hay);
  return norm(q)
    .split(" ")
    .every((w) => h.includes(w));
};
export const keyText = (v) =>
  [v, labels[v], aliases[v], activities[v]].filter(Boolean).join(" ");
export const fmtDate = (v, year = true) => {
  if (!v) return "Date unavailable";
  if (/^\d{4}$/.test(v)) return v;
  if (!/^\d{4}-\d\d(-\d\d)?$/.test(v)) return v;
  return new Date(
    v + (v.length === 7 ? "-01" : "") + "T12:00:00Z",
  ).toLocaleDateString("en-US", {
    month: "short",
    day: v.length === 10 ? "numeric" : undefined,
    year: year || v.length === 7 ? "numeric" : undefined,
    timeZone: "UTC",
  });
};
export const number = (x) =>
  typeof x === "number"
    ? x.toLocaleString("en-US", { maximumFractionDigits: 6 })
    : "—";
export function figure(x, unit, brief = false) {
  if (!Number.isFinite(x)) return "—";
  const money = /^[A-Z]{3}$/.test(unit);
  const n =
    brief && x >= 1e6
      ? number(Number((x / 1e6).toPrecision(4))) + "m"
      : number(x);
  return money ? unit + " " + n : unit === "%" ? n + "%" : n;
}
export const marketsOf = (r) => r.markets || countriesOf(r);
export const namesOf = (r) => r.institutions || institutionsOf(r);
export const tagsOf = (r) => r.activity || activityTags(r);
export const countNames = (rows) => uniq(rows.flatMap(namesOf));
export const countMarkets = (rows) => uniq(rows.flatMap(marketsOf));
export const index = (arr, f) => new Map(arr.map((item) => [f(item), item]));
const select = (v, opts, fallback = "") => (opts.includes(v) ? v : fallback);
export const pageKeys = [
  "home",
  "map",
  "markets",
  "institutions",
  "activity",
  "updates",
  "compare",
  "care",
  "sources",
  "tracker",
  "methodology",
  "coverage",
  "briefs",
];
export const paths = Object.fromEntries(
  pageKeys.map((k) => [
    k,
    k === "home" ? "" : k === "tracker" ? "data/" : k + "/",
  ]),
);
export const tabs = [
  "overview",
  "presence",
  "access",
  "clinical",
  "demand",
  "approach",
];
export function parseDesk(query, page = "home") {
  const p = new URLSearchParams(query),
    state = readState(query, {
      defaultView: page === "tracker" ? "list" : "map",
    });
  const view = select(p.get("view"), ["map", "list", "markets"], state.view);
  const optIn = p.get("evidence") === "1";
  const peers = uniq([
    ...p.getAll("peer"),
    ...p.getAll("compare"),
    ...(page === "compare" ? state.institution : []),
  ]).slice(0, 3);
  return {
    ...state,
    page: select(page, pageKeys, "home"),
    evidence: optIn,
    peer: peers,
    institution: page === "compare" ? [] : state.institution,
    footprint: "all",
    status: optIn ? state.status : "",
    view,
    section: select(p.get("section"), tabs, "overview"),
    service: p.get("service") || "",
    news:
      page === "updates"
        ? select(p.get("news"), Object.keys(newsTypes), "")
        : "",
    kind: p.get("kind") || "",
    channel: p.get("channel") || "",
    period: p.get("period") || "",
    sort: p.get("sort") || "",
    item: p.get("item") || "",
    source: p.get("source") || "",
    pathway: p.get("pathway") || "",
    filter: p.get("filter") || "",
    limit: Math.max(20, Math.min(2000, parseInt(p.get("limit"), 10) || 20)),
  };
}
export function deskQuery(s, standalone = false) {
  const p = new URLSearchParams();
  if (standalone && s.page !== "home") p.set("page", s.page);
  for (const name of (s.page === "compare" ? s.peer : s.institution) || [])
    p.append("institution", name);
  if (s.page !== "compare")
    for (const name of s.peer || []) p.append("peer", name);
  for (const key of [
    "country",
    "tactic",
    "region",
    "lens",
    "q",
    "year",
    "from",
    "to",
    "service",
    "kind",
    "channel",
    "period",
    "sort",
    "filter",
    "record",
    "item",
    "pathway",
    "source",
  ])
    if (s[key]) p.set(key, s[key]);
  if (s.page === "updates" && s.news) p.set("news", s.news);
  if (s.evidence) {
    p.set("evidence", "1");
    if (s.status) p.set("status", s.status);
  }
  if (s.view && s.view !== (s.page === "tracker" ? "list" : "map"))
    p.set("view", s.view);
  if (s.section && s.section !== "overview") p.set("section", s.section);
  if (s.limit > 20) p.set("limit", String(s.limit));
  return p.toString();
}
export function model({
  tracker,
  roster,
  research,
  access = [],
  relationships = [],
  world,
  places,
}) {
  const records = tracker.records,
    official = records.filter(isCurrentRecord);
  const members = roster.members.map((x) => x.name),
    markets = new Map(),
    geo = new Map();
  for (const c of research.channels)
    if (
      c.market !== "Global" &&
      c.market !== "United States" &&
      (c.area !== "Americas" || !geo.has(c.market))
    )
      geo.set(c.market, c.area);
  for (const r of records)
    for (const m of countriesOf(r)) if (!geo.has(m)) geo.set(m, r.region);
  const areas = (market) => geo.get(market) || "Other";
  const links = index(records, (r) => r.id),
    offices = new Map();
  for (const a of access) if (a.related) offices.set(a.related, a);
  const src = index(research.channels, (c) => c.id),
    history = index(relationships, (r) => r.id);
  const timeline = [];
  // Exact URL only. Do not borrow a date from another page by the publisher.
  const dated = new Map();
  for (const r of records)
    for (const source of r.sources || []) {
      if (!source.date) continue;
      if (!dated.has(source.url)) dated.set(source.url, new Set());
      dated.get(source.url).add(source.date);
    }
  function sourceDate(url) {
    // The ministry explicitly distinguishes publication from subsequent edits.
    if (
      url ===
      "https://www.ontario.ca/page/out-country-ohip-covered-services-physicians"
    )
      return "Published Jan 31, 2024 · Updated Nov 30, 2026";
    const dates = dated.get(url);
    if (dates?.size === 1) return fmtDate([...dates][0]);
    if (dates?.size) return "";
    const reports = uniq(
      timeline
        .filter((ev) => ev.source === url && ev.dateKind === "report")
        .map((ev) => ev.date),
    );
    return reports.length === 1 ? "Reported " + fmtDate(reports[0]) : "";
  }
  const decorate = (r) => {
    const office = offices.get(r.id);
    const search = [
      r.id,
      ...namesOf(r),
      r.program_name,
      ...marketsOf(r),
      ...tagsOf(r),
      r.partner,
      r.city,
      r.summary,
      r.headline,
      r.analysis,
      office?.model,
      office?.location,
      office?.summary,
      r.status,
      ...(r.events || []).map((x) => x.summary),
    ];
    r.search = search.filter(Boolean).map(keyText).join(" ");
  };
  for (const r of records) decorate(r);
  for (const r of relationships) {
    r.markets = r.markets || [r.market];
    r.institutions = r.institutions || [r.institution];
    const program = links.get(r.related)?.program_name;
    if (program) r.program_name = program;
    // A dated appointment may name one base within a regional service area.
    if (r.localAppointment && r.activity.includes("T6"))
      offices.set(r.id, { model: "Local liaison", location: r.market });
    decorate(r);
    for (const [i, ev] of r.events.entries())
      if (!ev.corroboration)
        timeline.push({ ...ev, key: r.id + "." + i, rel: r });
  }
  const related = new Set(relationships.map((r) => r.related).filter(Boolean));
  for (const r of records) {
    for (const [i, ev] of (r.events || []).entries()) {
      if (
        related.has(r.id) &&
        relationships.some(
          (x) =>
            x.related === r.id &&
            x.events.some(
              (e) => e.source === ev.source_url || e.date === ev.date,
            ),
        )
      )
        continue;
      timeline.push({
        key: r.id + "." + i,
        date: ev.date,
        dateKind: ev.date_kind || "report",
        tactics: ev.tactics,
        status: ev.status || (r.status === "Operational" ? "Update" : r.status),
        summary: ev.summary.replace(/^\d{4}-\d\d-\d\d:\s*/, ""),
        source: ev.source_url,
        publisher: r.institution,
        rel: r,
      });
    }
  }
  const briefs = index(research.briefs, (m) => m.market);
  const regionMatchesMarket = (m, region) => {
    const area = areas(m);
    return (
      !region ||
      area === region ||
      (region === "Americas" &&
        [
          "Latin America",
          "Caribbean",
          "Bermuda",
          "Canada",
          "Americas",
        ].includes(area)) ||
      regionMatches(area, region)
    );
  };
  const allMarkets = uniq([
    ...countMarkets(records),
    ...relationships.flatMap(marketsOf),
    ...briefs.keys(),
    ...research.metrics.map((a) => a.market),
    ...research.pathways.map((a) => a.market),
    ...research.routes.map((a) => a.market),
  ]).sort(alpha);
  for (const name of allMarkets) {
    const active = official.filter((r) => marketsOf(r).includes(name)),
      brief = briefs.get(name);
    markets.set(name, {
      name,
      active,
      brief,
      region: areas(name),
      numbers: research.metrics.filter((x) => x.market === name),
      care: research.pathways.filter((x) => x.market === name),
      payers: research.routes.filter((x) => x.market === name),
    });
  }
  const rank = profileRank(members, official, relationships);
  const latest = timeline.sort(
    (a, b) => b.date.localeCompare(a.date) || alpha(a.key, b.key),
  );
  const byChannel = index(roster.members, (x) => x.name);
  return {
    tracker,
    sourceDate,
    records,
    official,
    members,
    roster,
    byChannel,
    access,
    relationships,
    links,
    src,
    history,
    offices,
    rank,
    markets,
    allMarkets,
    briefs,
    research,
    areas,
    regionMatchesMarket,
    latest,
    world,
    places,
  };
}
export function profileRank(members, current, supplemental = []) {
  return members
    .map((name) => {
      const rows = current.filter((r) => namesOf(r).includes(name));
      const hist = supplemental.filter((r) => namesOf(r).includes(name));
      return {
        name,
        rows,
        reach: countMarkets(rows).length,
        context: hist.length,
        events:
          hist
            .flatMap((r) => r.events)
            .map((ev) => ev.date)
            .sort()
            .at(-1) || "",
      };
    })
    .sort(
      (a, b) =>
        b.reach - a.reach ||
        b.rows.length - a.rows.length ||
        b.context - a.context ||
        alpha(a.name, b.name),
    );
}
export function visibleMarkets(r, state, d) {
  return marketsOf(r).filter(
    (m) =>
      (!state.country || state.country === m) &&
      d.regionMatchesMarket(m, state.region),
  );
}
export function narrow(d, rows, state) {
  const s = state;
  return rows.filter((r) => {
    const tags = tagsOf(r);
    if (
      s.institution?.length &&
      !s.institution.some((n) => namesOf(r).includes(n))
    )
      return false;
    if (s.tactic && !hasActivity(d, r, s.tactic)) return false;
    if (s.lens && !LENSES[s.lens]?.tactics.some((t) => tags.includes(t)))
      return false;
    if (!visibleMarkets(r, s, d).length || !searchFor(r.search, s.q))
      return false;
    if (s.year && !r.operational_date?.startsWith(s.year)) return false;
    if (s.from || s.to) {
      const dates = uniq([
        ...(r.events || []).map((x) => x.date),
        r.latest_event_date,
        r.latest_event_month,
        r.operational_date,
        r.announcement_date,
      ]);
      if (!dates.some((date) => inPeriod(date, s))) return false;
    }
    return true;
  });
}
export function inPeriod(date, s) {
  if (!date) return !(s.from || s.to);
  return (
    (!s.from || date >= s.from.slice(0, date.length)) && (!s.to || date <= s.to)
  );
}
// A reviewed facility plan is news while the opening remains unverified.
export const isDocumented = (ev) =>
  (ev.status === "Announced" && ev.facilityPlan === true) ||
  [
    "Signed",
    "Delivered",
    "Listed",
    "Update",
    "Referral",
    "Rule",
    "Statistics",
  ].includes(ev.status);
// Missing milestone tags retain record-level evidence. Location and
// transaction eligibility are already established on the relationship.
export function matchesEventActivity(ev, tactic) {
  return (
    !ev.tactics ||
    !tactic ||
    tactic === "txn" ||
    ev.tactics.includes(tactic === "local" ? "T6" : tactic)
  );
}
export const newsTypes = {
  business: "Business moves",
  upcoming: "Upcoming events",
  past: "Past events",
  people: "People moves",
};

function moveType(d, ev) {
  const reviewed = d.research.newsMoves?.[ev.rel.id]?.[ev.date];
  if (reviewed) return reviewed;
  if (ev.facilityPlan || ["Signed", "Closed/exited"].includes(ev.status))
    return "business";
}

// Scheduled roles never enter d.latest, relationships or operational counts.
// Filter the roster before building the grouped story and its CSV row.
export function listings(d, s, now = new Date()) {
  if (
    s.year ||
    s.tactic ||
    s.lens ||
    s.status ||
    (s.kind && s.kind !== "Listed")
  )
    return [];
  const result = [];
  for (const event of d.research.newsEvents || []) {
    const source = d.src.get(event.source);
    const market = source.market;
    if (
      (s.country && market !== s.country) ||
      !d.regionMatchesMarket(market, s.region) ||
      (s.from && event.end < s.from) ||
      (s.to && event.start > s.to)
    )
      continue;
    const today = new Intl.DateTimeFormat("sv-SE", {
      timeZone: event.zone,
    }).format(now);
    const upcoming = event.end >= today;
    if (upcoming !== (s.news === "upcoming")) continue;
    const roles = event.roles.filter(
      ({ institution, role }) =>
        (!s.institution.length || s.institution.includes(institution)) &&
        searchFor(
          [market, event.title, institution, role, source.publisher, "cons"]
            .map(keyText)
            .join(" "),
          s.q,
        ),
    );
    if (!roles.length) continue;
    const reports = upcoming
      ? []
      : roles.flatMap(
          ({ history }) =>
            d.history
              .get(history)
              ?.events.filter(
                (e) =>
                  !e.corroboration &&
                  e.status === "Delivered" &&
                  event.start.startsWith(e.date),
              ) || [],
        );
    const citations = uniq(roles.map((r) => r.citation || event.source)).map(
      (id) => d.src.get(id),
    );
    result.push({
      citations,
      reports,
      key: event.id,
      date: event.start,
      end: event.end,
      dateKind: "event",
      status: "Listed",
      source: citations[0].url,
      publisher: citations[0].publisher,
      dates: d.src.get(event.dates).url,
      roles,
      summary:
        event.title +
        " · Listed roles · " +
        roles.map((r) => r.institution + " — " + r.role).join(" | "),
      rel: {
        id: event.id,
        markets: [market],
        institutions: roles.map((r) => r.institution),
        partner: event.title,
        limit: source.limit,
      },
    });
  }
  return result;
}

export function slice(d, s, now = new Date()) {
  const news = s.page === "updates" && s.news;
  const rows = narrow(d, d.records, s),
    active = rows.filter(isCurrentRecord),
    evidence = rows.filter(
      (r) => !isCurrentRecord(r) && (!s.status || r.status === s.status),
    );
  const context = narrow(d, d.relationships, s).filter(
    (r) => s.evidence || r.events.some(isDocumented),
  );
  let latest = d.latest.filter((ev) => {
    if (news && moveType(d, ev) !== news) return false;
    // A match in another milestone on this agreement must not surface a hire.
    if (
      news &&
      s.q &&
      !searchFor(
        [
          ev.rel.id,
          ...namesOf(ev.rel),
          ev.rel.program_name || "",
          ...marketsOf(ev.rel),
          ev.rel.partner,
          ev.rel.city,
          ...tagsOf(ev.rel),
          ev.summary,
          news === "past" ? ev.rel.summary : "",
        ]
          .map(keyText)
          .join(" "),
        s.q,
      )
    )
      return false;
    if (!inPeriod(ev.date, s)) return false;
    if (!matchesEventActivity(ev, s.tactic)) return false;
    if (
      ev.tactics &&
      s.lens &&
      !LENSES[s.lens]?.tactics.some((t) => ev.tactics.includes(t))
    )
      return false;
    if (!isDocumented(ev) && !s.evidence) return false;
    if (s.kind && s.page === "updates" && ev.status !== s.kind) return false;
    return ev.rel.markets ? context.includes(ev.rel) : rows.includes(ev.rel);
  });
  if (news === "upcoming" || news === "past") {
    // For participation use the documented role, not a generic recap title.
    if (news === "past")
      latest = latest.map((ev) => ({ ...ev, summary: ev.rel.summary }));
    latest.push(...listings(d, s, now));
    latest.sort(
      (a, b) => (news === "past" ? -1 : 1) * a.date.localeCompare(b.date),
    );
  }
  const shown = s.evidence ? [...active, ...evidence] : active;
  const markets = uniq(active.flatMap((r) => visibleMarkets(r, s, d)));
  return {
    active,
    evidence,
    shown,
    context,
    latest,
    markets,
    names: countNames(active),
  };
}
export function marketGroups(rows, s, d) {
  const groups = new Map();
  for (const row of rows)
    for (const market of visibleMarkets(row, s, d)) {
      if (!groups.has(market)) groups.set(market, []);
      groups.get(market).push(row);
    }
  return Array.from(groups, ([name, items]) => ({
    name,
    rows: items,
    names: countNames(items),
  })).sort(
    (a, b) =>
      b.names.length - a.names.length ||
      b.rows.length - a.rows.length ||
      alpha(a.name, b.name),
  );
}
export function routeList(d, s) {
  if (isDiscussion(s))
    return d.research.pathways.filter((p) => {
      const x = discussions[p.id];
      return (
        x &&
        (!s.country || s.country === p.market) &&
        (!s.service || discussionLines(x).includes(s.service)) &&
        searchFor(
          [
            p.market,
            ...discussionLines(x),
            x.title,
            x.finding,
            x.comparator,
            x.question,
            x.reference,
          ].join(" "),
          s.q,
        )
      );
    });
  return d.research.pathways.filter(
    (p) =>
      (!s.country || p.market === s.country) &&
      d.regionMatchesMarket(p.market, s.region) &&
      (!s.service ||
        s.service === p.service ||
        linesFor(p).includes(s.service)) &&
      (!s.channel || s.channel === p.channel || s.channel === destination(p)) &&
      (!s.kind || s.kind === p.basis) &&
      searchFor(
        [
          keyText(p.market),
          p.service,
          ...linesFor(p),
          p.indication,
          p.payer,
          p.basis,
          p.rule,
          p.authority,
          p.process,
          p.destinations,
          p.channel,
          p.limit,
          ...p.events.map((e) => e.text),
        ].join(" "),
        s.q,
      ),
  );
}
// Only the global picker needs a prefix. The index and CSV need every match.
export function sourceList(d, s, maxResults = Infinity) {
  const related = new Set();
  if (s.country) {
    const m = d.markets.get(s.country);
    for (const id of m?.brief?.headlineSources || []) related.add(id);
    for (const r of [
      ...(m?.care || []),
      ...(m?.payers || []),
      ...(m?.brief?.facts || []),
      ...(m?.numbers || []),
    ])
      for (const id of [...(r.sources || []), r.source, r.method])
        if (id) related.add(id);
  }
  const matches = [];
  for (const c of d.research.channels) {
    if (matches.length >= maxResults) break;
    if (
      (!s.country ||
        c.market === s.country ||
        c.markets?.includes(s.country) ||
        related.has(c.id)) &&
      [c.market, ...(c.markets || [])].some((m) =>
        d.regionMatchesMarket(m, s.region),
      ) &&
      (!s.institution?.length ||
        s.institution.some(
          (v) => c.institution === v || c.institutions?.includes(v),
        )) &&
      (!s.kind || c.kind === s.kind) &&
      (!s.channel || c.language === s.channel) &&
      (!s.q ||
        searchFor(
          [
            keyText(c.market),
            keyText(c.institution),
            ...(c.markets || []).map(keyText),
            ...(c.institutions || []).map(keyText),
            ...(c.record_ids || []),
            c.publisher,
            c.kind,
            c.language,
            c.title,
            c.use,
            c.limit,
            new URL(c.url).hostname,
          ].join(" "),
          s.q,
        ))
    )
      matches.push(c);
  }
  return matches;
}
export function makeCSV(rows) {
  if (!rows.length) return "";
  const fields = uniq(rows.flatMap((x) => Object.keys(x)));
  return [
    fields,
    ...rows.map((x) =>
      fields.map((k) => (Array.isArray(x[k]) ? x[k].join(" | ") : x[k])),
    ),
  ]
    .map((row) =>
      row
        .map((x) =>
          csvCell(
            typeof x === "string" && /^[\s\u0000-\u001F]*[=+@-]/.test(x)
              ? "'" + x
              : (x ?? ""),
          ),
        )
        .join(","),
    )
    .join("\r\n");
}
export function scenario(values) {
  if (
    values.length !== 4 ||
    values.some(
      (x) =>
        x == null || String(x).trim() === "" || !Number.isFinite(Number(x)),
    )
  )
    return null;
  const [total, ...rates] = values.map(Number);
  if (
    total < 0 ||
    !Number.isSafeInteger(total) ||
    rates.some((x) => x < 0 || x > 100)
  )
    return null;
  return rates.reduce((n, v) => (n * v) / 100, total);
}
