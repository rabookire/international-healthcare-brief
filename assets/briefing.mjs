import {
  alpha,
  number,
  figure,
  short,
  fmtDate,
  uniq,
  routeList,
  sourceList,
  namesOf,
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
  displayFact,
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
  timeline,
  detailLink,
} from "./elements.mjs";
const compareDates = (a, b) =>
  numericPeriod(b.period) - numericPeriod(a.period) ||
  Number(b.us != null) - Number(a.us != null) ||
  alpha(a.label, b.label);
export const numericPeriod = (str) => {
  const yr = str.match(/(?:19|20)\d{2}/g)?.at(-1) || "0000";
  const mon = "jan feb mar apr may jun jul aug sep oct nov dec"
    .split(" ")
    .findIndex((m) => str.toLowerCase().includes(m));
  return +yr * 100 + mon + 1;
};
export function currentSeries(metrics) {
  const seen = new Set();
  return [...metrics].sort(compareDates).filter((x) => {
    const key = [x.scope, x.label, x.unit, x.group].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
const shareBar = (us, all) => {
  const share =
    Number.isFinite(us) && Number.isFinite(all) && all > 0 && us <= all
      ? (100 * us) / all
      : null;
  return share === null
    ? ""
    : `<span class="share-bar">${gridBar(share, 100)}<b>${number(Number(share.toFixed(1)))}%</b></span>`;
};
function detailBreakdown(p) {
  const quarters = p.parts.every((item) => /^Q[1-4]$/.test(item.label));
  const max = Math.max(1, ...p.parts.flatMap((a) => [a.all || 0, a.us || 0]));
  return `<div class="breakdown"><div class="break-row break-head"><span>Reported category</span><span>All</span><span>U.S.</span><span>Scale</span></div>${[
    ...p.parts,
  ]
    .sort((a, b) =>
      quarters ? alpha(a.label, b.label) : (b.us ?? b.all) - (a.us ?? a.all),
    )
    .map(
      (a) =>
        `<div class="break-row"><span>${e(a.label)}</span><b>${e(number(a.all))}</b><b>${e(number(a.us))}</b><span class="pair" aria-hidden="true">${gridBar(a.all, max)}${gridBar(a.us, max)}</span></div>`,
    )
    .join("")}</div>`;
}
export function metricRow(p, d) {
  const suffix = p.group === "Volume" ? " · " + p.unit : "";
  return `<details class="metric">
 <summary><span class="metric-main"><strong>${e(p.label)} (${e(p.period)})</strong><small>${e(p.scope + suffix)}</small></span>
 <span class="num"><span>All destinations</span>${e(figure(p.all, p.unit))}</span>
 <span class="num burgundy"><span>U.S.</span>${e(figure(p.us, p.unit))}</span>
 <span class="ratio">${shareBar(p.us, p.all)}</span>${icon("down", 15)}</summary>
 <div class="metric-detail"><p>${e(p.detail)}</p>${p.parts.length ? detailBreakdown(p) : ""}<p class="sub">${e(p.where)}</p>${cites(d, [p.source, p.method])}</div></details>`;
}
function seriesTable(metrics, d) {
  return `<div class="metric-table"><div class="metric-head"><span>Measure &amp; scope</span><span>All destinations</span><span>U.S.</span><span>U.S. share</span><span></span></div>${metrics.map((p) => metricRow(p, d)).join("")}</div>`;
}
export function marketInsight(d) {
  const pick = d.research.spotlight;
  if (!pick?.metrics?.length) return "";
  const metrics = pick.metrics.map((id) =>
    d.research.metrics.find((x) => x.id === id),
  );
  if (metrics.some((x) => !x)) return "";
  const { market, period, scope } = metrics[0];
  const route = { section: "demand", period };
  return `<article class="insight">
 <div class="eyeline">${kicker(pick.title)}<span>${e(period)}</span></div>
 <h3>${e(pick.headline)}</h3>
 <div class="summary-chart">${metrics.map((p) => marketLink(market, `<span>${e(p.label)}</span>${shareBar(p.us, p.all)}`, "chart-row", route)).join("")}</div>
 <div class="insight-foot"><span>${e(scope)}${cites(
   d,
   metrics.flatMap((p) => [p.source, p.method]),
 )}</span>${marketLink(market, "View data " + icon("arrow", 15), "minor", route)}</div></article>`;
}
const metricGroups = {
  Volume: "Patients, referrals & decisions",
  Spending: "Reported spending",
  Budget: "Budget allocations",
  Travel: "Medical travel measures",
  Remote: "Remote medical services",
};
export function demandRows(m, s) {
  return s.period === "all"
    ? m.numbers
    : s.period
      ? m.numbers.filter((p) => p.period === s.period)
      : currentSeries(m.numbers);
}
export function demandPage(m, d, s) {
  const metrics = m.numbers,
    rows = demandRows(m, s);
  const periods = uniq([...metrics].sort(compareDates).map((x) => x.period));
  return `<section class="topic">${sectionTitle("Outbound care", metrics.length ? toolbar(selector("Period", "period", [["all", "All periods"], ...periods], s.period, "Latest per measure", "inline-select"), download()) : "")}
 ${m.brief?.gap ? `<p class="caveat">${e(m.brief.gap)}</p>` : ""}
 ${
   metrics.length
     ? `<div class="definition">All destinations includes the U.S. A dash means the source gives no figure. Select a row for its definition.</div>
 ${Object.entries(metricGroups)
   .map(([group, title]) => {
     const selected = rows.filter((x) => x.group === group).sort(compareDates);
     if (!selected.length) return "";
     return `<article class="metric-group"><h3>${e(title)}</h3>${seriesTable(selected, d)}</article>`;
   })
   .join("")}
 ${!rows.length ? empty("No measure for this period", "", go({ period: "" }, "Show latest measures", "secondary")) : ""}`
     : empty(
         "No verified outbound figures",
         "The available sources do not establish U.S. patient volume or total spending.",
         link("sources", { country: m.name }, "Review sources", "minor"),
       )
 }</section>
 ${timeSeries(m, d)}
 ${scenarioForm()}`;
}
function timeSeries(m, d) {
  const groups = new Map();
  for (const p of m.numbers) {
    if (
      p.provisional ||
      p.id.startsWith("ky-usa") ||
      p.id.startsWith("sa-ref-") ||
      /to date/i.test(p.label)
    )
      continue;
    const key = [p.label, p.scope, p.unit].join("/");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  const series = Array.from(groups.values()).filter((a) => a.length >= 2);
  if (!series.length) return "";
  return `<section class="topic">${sectionTitle("Change over time")}${series
    .map((group, i) => {
      const x = group[0],
        max = Math.max(1, ...group.flatMap((p) => [p.all || 0, p.us || 0]));
      return `<details class="trend" ${i === 0 ? "open" : ""}><summary>${e(x.label)} · ${e(x.scope)}${icon("down", 15)}</summary>
 <div class="trend-caption"><span>${e(x.unit)}</span><span class="series-all">All destinations</span><span class="series-us">U.S.</span></div>
 ${group
   .sort(compareDates)
   .map((p) =>
     go(
       { period: p.period },
       `<span>${e(p.period)}</span><span class="pair">${gridBar(p.all, max)}${gridBar(p.us, max)}</span><span>${number(p.all)}</span><span>${number(p.us)}</span>`,
       "trend-row",
       `aria-label="${e(p.period)}. All destinations ${e(figure(p.all, p.unit))}. U.S. ${e(figure(p.us, p.unit))}. Show definition."`,
     ),
   )
   .join("")}
 ${cites(
   d,
   group.map((p) => p.source),
 )}</details>`;
    })
    .join("")}</section>`;
}
function scenarioForm() {
  return `<details class="scenario"><summary><span>${icon("shield", 17)} Private scenario</span>${icon("down", 15)}</summary>
 <p>Estimate annual U.S. cases from your own assumptions. Inputs stay in this tab and clear when you leave this view.</p>
 <form id="scenario" autocomplete="off"><div class="scenario-grid">${["Annual cases in scope", "Need overseas care (%)", "Choose the U.S. (%)", "Reach your institution (%)"].map((label, i) => `<label>${label}<input type="number" name="rate${i}" inputmode="${i ? "decimal" : "numeric"}" step="${i ? "any" : "1"}" min="0" ${i ? 'max="100"' : ""} autocomplete="off" required></label>`).join("")}</div>
 <div class="scenario-out"><output id="estimate" aria-live="polite">Enter all four assumptions.</output><button class="minor" type="reset">Clear</button></div></form>
 </details>`;
}

export function clinicalRows(paths, s, { market = false } = {}) {
  if (!paths.length)
    return empty(
      "No clinical pathways match",
      "A missing service does not establish ineligibility.",
      market
        ? link("care", {}, "All clinical pathways", "minor")
        : btn("reset", "Clear filters", "secondary"),
    );
  return `<div class="clinical-table ${market ? "single" : ""}"><div class="clinical-head">${market ? "" : "<span>Market</span>"}<span>Clinical service</span><span>Payer &amp; evidence</span><span>Destination</span><span></span></div>
 ${paths
   .slice(0, s.limit)
   .map((p) =>
     go(
       { pathway: p.id },
       `${market ? "" : `<span class="cell-market">${e(p.market)}</span>`}<span class="cell-title"><b>${e(p.indication)}</b><small>${e(p.service)}</small></span><span class="cell-payer"><b>${e(p.payer)}</b><small>${e(p.basis)}</small></span><span class="cell-status">${e(p.channel)}${p.destinations && /^Named U\.S\./.test(p.channel) ? `<small>${e(p.destinations)}</small>` : ""}</span>${icon("right", 15)}`,
       "clinical-row",
     ),
   )
   .join("")}</div>${more(s, paths.length, "pathways")}`;
}
export function carePage(d, s) {
  const all = d.research.pathways,
    rows = routeList(d, s);
  const priority = [
    "Cell and gene therapy",
    "Proton therapy",
    "Transplant",
    "Pediatric specialties",
  ];
  const services = uniq([...priority, ...all.map((p) => p.service)]);
  const scope = routeList(d, { ...s, service: "" });
  const sorted = [...rows].sort(
    (a, b) =>
      alpha(a.market, b.market) ||
      alpha(a.service, b.service) ||
      alpha(a.indication, b.indication),
  );
  const title = s.service || "Clinical access";
  return (
    heading(
      title,
      `${rows.length} pathways across ${uniq(rows.map((p) => p.market)).length} markets · Select a service to see who decides, local capability and destinations.`,
      toolbar(share(), download()),
    ) +
    `<div class="service-focus">${priority
      .map((name) => {
        const matches = scope.filter((x) => x.service === name),
          num = uniq(matches.map((x) => x.market)).length;
        return go(
          { service: s.service === name ? "" : name },
          `<b>${e(name)}</b><span>${num} ${num === 1 ? "market" : "markets"}${icon("arrow", 16)}</span>`,
          "focus-option",
          `aria-pressed="${name === s.service}"`,
        );
      })
      .join("")}</div>
 <div class="tools">${qForm(s, "Indication, payer or hospital")}</div>
 <div class="tools">${selector("Market", "country", uniq(all.map((p) => p.market)).sort(alpha), s.country, "All markets")}${selector("Service", "service", services, s.service, "All services")}${selector("Evidence", "kind", uniq(all.map((p) => p.basis)).sort(alpha), s.kind, "All evidence")}${selector("Destination", "channel", uniq(all.map((p) => p.channel)).sort(alpha), s.channel, "All destinations")}</div>
 ${clinicalRows(sorted, s)}`
  );
}
export function carePanel(p, d) {
  const dates = [...p.events].sort((a, b) => b.date.localeCompare(a.date));
  return `<div class="detail-path">${kicker(p.market + " · " + p.service)}
 <h2 id="dialog-title">${e(p.indication)}</h2><div class="flags">${pill(p.basis)}${pill(p.channel, "note")}</div>
 <h3>${e(p.payer)}</h3><p class="lead">${e(p.rule)}</p>
 <dl class="fields">${field("Decision authority", p.authority)}${field("Referral process", p.process)}${field("Where care can go", p.destinations || p.channel)}</dl>
 <p class="caveat">${e(p.limit)}</p>
 ${cites(d, p.sources)}
 ${dates.length ? `<h3>What changed</h3><div class="care-dates">${dates.map((x) => `<article><div><time>${e(fmtDate(x.date))}</time>${pill(x.kind, x.kind === "Local care" ? "warm" : "")}</div><p>${e(x.text)}</p>${cites(d, x.sources)}</article>`).join("")}</div>` : ""}
 <div class="detail-footer">${marketLink(p.market, "Market brief " + icon("arrow", 15), "minor")}${link("care", { service: p.service }, "Compare markets " + icon("arrow", 15), "minor")}</div></div>`;
}
export function sourcePage(d, s) {
  const list = sourceList(d, s),
    channels = d.research.channels;
  const sorted = [...list].sort(
    (a, b) => alpha(a.publisher, b.publisher) || alpha(a.title, b.title),
  );
  return (
    heading(
      "Source index",
      `${number(list.length)} source pages · Reviewed through ${fmtDate(d.research.checked)}`,
      toolbar(
        link(
          "tracker",
          { institution: s.institution, country: s.country, view: "list" },
          "Evidence records" + icon("arrow", 15),
          "minor",
        ),
        share(),
        download(),
      ),
    ) +
    `
 <div class="tools">${qForm(s, "Publisher, program, hospital or topic")}</div>
 <div class="tools">${selector("Market", "country", uniq(channels.flatMap((c) => [c.market, ...(c.markets || [])])).sort(alpha), s.country, "All markets")}${selector("Source type", "kind", uniq(channels.map((c) => c.kind)).sort(alpha), s.kind, "All types")}${selector("Institution", "institution", d.members.slice().sort(alpha), s.institution[0], "All institutions")}${selector("Language", "channel", uniq(channels.map((c) => c.language)).sort(alpha), s.channel, "All languages")}</div>
 ${
   !list.length
     ? empty(
         "No sources match",
         "Try another publisher, market or source type.",
       )
     : `<div class="source-list">${sorted
         .slice(0, s.limit)
         .map(
           (c) =>
             `<article class="source-row"><span><strong>${e(c.publisher)}</strong><small>${e(c.market)} · ${e(c.language)}</small></span>${go({ source: c.id }, `<strong>${e(c.title)}</strong><small>${e(c.use)}</small>`, "source-name")}${pill(c.kind)}${external(c.url, "Open", "minor")}</article>`,
         )
         .join("")}</div>${more(s, sorted.length, "sources")}`
 }`
  );
}
// Use exact citations. A shared publisher or market is insufficient.
function sourceActivities(c, d) {
  const ids = new Set(c.record_ids || []);
  for (const r of d.records) {
    if (
      r.source_url === c.url ||
      r.sources.some((ref) => ref.url === c.url) ||
      r.events.some((ev) => ev.source_url === c.url) ||
      d.offices.get(r.id)?.urls.includes(c.url)
    )
      ids.add(r.id);
  }
  for (const r of d.relationships) {
    if (r.events.some((ev) => ev.source === c.url)) ids.add(r.id);
  }
  const activities = [...ids]
    .map((id) => d.links.get(id) || d.history.get(id))
    .filter(Boolean);
  const links = activities
    .map((r) =>
      detailLink(
        r,
        e((r.country || r.market) + " · " + r.partner) +
          " " +
          icon("arrow", 15),
        "side-link",
      ),
    )
    .join("");
  return activities.length > 3
    ? `<details class="notes"><summary>${activities.length} linked records ${icon("down", 15)}</summary>${links}</details>`
    : links;
}

export function sourcePanel(c, d) {
  const paths = d.research.pathways.filter(
    (p) =>
      p.sources.includes(c.id) ||
      p.events.some((x) => x.sources.includes(c.id)),
  );
  const metrics = d.research.metrics.filter((m) =>
    [m.source, m.method].includes(c.id),
  );
  const facts = d.research.briefs.filter(
    (m) =>
      m.headlineSources?.includes(c.id) ||
      m.facts.some((f) => f.sources.includes(c.id)),
  );
  const payers = d.research.routes.filter((r) => r.sources.includes(c.id));
  return `${kicker(c.kind + " · " + c.market)}<h2 id="dialog-title">${e(c.title)}</h2><p class="lead">${e(c.publisher)}</p>
 <div class="flags">${pill(c.language)}${pill("Checked " + fmtDate(c.checked))}</div><p>${e(c.use)}</p>
 ${c.limit ? `<p class="caveat">${e(c.limit)}</p>` : ""}${external(c.url, "Open original", "primary")}
 <div class="used-in">${uniq([c.institution, ...(c.institutions || [])])
   .map((n) => memberLink(n, e(n) + " " + icon("arrow", 15), "side-link"))
   .join("")}
 ${sourceActivities(c, d)}
 ${facts.map((m) => marketLink(m.market, e(m.market) + " brief " + icon("arrow", 15), "side-link")).join("")}
 ${uniq(payers.map((p) => p.market))
   .map((m) =>
     marketLink(m, e(m) + " payer rules " + icon("arrow", 15), "side-link", {
       section: "access",
     }),
   )
   .join("")}
 ${uniq(metrics.map((p) => p.market))
   .map((m) =>
     marketLink(m, e(m) + " figures " + icon("arrow", 15), "side-link", {
       section: "demand",
       period: "all",
     }),
   )
   .join("")}
 ${paths.map((p) => go({ pathway: p.id }, e(p.market + " · " + p.indication) + " " + icon("arrow", 15), "side-link")).join("")}</div>`;
}

function payerRows(m, d, s) {
  const visible = m.payers.filter((p) => !s.kind || p.kind === s.kind);
  return `<section class="topic">${sectionTitle("Who pays", toolbar(selector("Payer type", "kind", uniq(m.payers.map((p) => p.kind)).sort(alpha), s.kind, "All payers", "inline-select"), download()))}
 ${!visible.length ? empty("No payer rules for this view", "Self-pay share and insurance prevalence require a separate source.", s.kind ? go({ kind: "" }, "All payers", "minor") : link("sources", { country: m.name }, "Market sources", "minor")) : ""}
 <div class="payer-list">${visible.map((p, i) => `<details class="payer" ${i === 0 ? "open" : ""}><summary><span>${pill(p.kind)}<strong>${e(p.payer)}</strong></span><span>${e(p.us)}</span>${icon("down", 16)}</summary><div class="payer-detail"><dl class="fields">${field("Who qualifies", p.eligibility)}${field("Who decides", p.approval)}${field("Where care can go", p.destinations)}${field("Limits", p.limits)}</dl>${cites(d, p.sources)}</div></details>`).join("")}</div></section>`;
}
const accessFilter =
  /coordination|Washington|follow-up agreements|embassy|flight|nonstop|liaison|travel access|connectivity|air access|sponsor|access route/i;
const prefFilter =
  /preference|reputation|family|search visibility|choice of hospital|decision factors/i;
function approach(m, d) {
  const b = m.brief;
  const preferences = b?.facts.filter((a) => prefFilter.test(a.label)) || [];
  if (!b) return "";
  return `<section class="topic">${sectionTitle("Market approach", pill("Analysis"))}
 <div class="approach">${[
   ["access", "Payers & hospitals"],
   ["referral", "Physician referrals"],
   ["outreach", "Patient outreach"],
 ]
   .map(
     ([key, title]) =>
       `<article><h3>${title}</h3><p>${e(b.tactics[key])}</p></article>`,
   )
   .join("")}</div>
 <details class="notes"><summary>Destination preferences ${icon("down", 15)}</summary>${preferences.length ? preferences.map((f) => displayFact(d, f)).join("") : '<p class="sub">No market-specific evidence here ranks family ties, reputation, search results or physician preferences.</p>'}</details></section>`;
}
function accessSummary(m, d) {
  const facts = m.brief?.facts.filter((f) => accessFilter.test(f.label)) || [];
  return facts.length
    ? `<div class="topic">${sectionTitle("Access to U.S. care")}${facts.map((f) => displayFact(d, f)).join("")}</div>`
    : "";
}
function presence(m, d, s, slice) {
  const named = uniq([
    ...slice.names,
    ...slice.context.flatMap(namesOf),
    ...(s.evidence ? slice.evidence.flatMap(namesOf) : []),
  ]);
  const compatible = s.peer.filter((n) => named.includes(n));
  const list = named
    .map((n) => {
      const op = slice.active.filter((r) => namesOf(r).includes(n)),
        ev = slice.evidence.filter((r) => namesOf(r).includes(n));
      const touch = slice.context.filter((r) => namesOf(r).includes(n));
      return { n, op, ev, touch };
    })
    .sort(
      (a, b) =>
        b.op.length - a.op.length ||
        b.touch.length - a.touch.length ||
        alpha(a.n, b.n),
    );
  return `<section class="topic">${sectionTitle("Institution activity", named.length > 1 ? toolbar(link("compare", { peer: compatible, country: m.name, tactic: s.tactic, evidence: s.evidence }, "Compare" + (compatible.length ? ` (${compatible.length})` : "") + " " + icon("arrow", 15), "secondary"), download()) : "")}
 ${!named.length ? empty("No matching institution activity", "This market may still have payer and clinical research.", s.institution.length || s.tactic ? go({ institution: [], tactic: "", q: "", lens: "", region: "" }, "Remove restrictions", "secondary") : go({ section: "access" }, "Review access", "minor")) : ""}
 ${list
   .map(({ n, op, ev, touch }) => {
     const checked = compatible.includes(n);
     return `<article class="presence"><div class="presence-header"><h3>${memberLink(n, e(n) + icon("arrow", 15))}</h3>${named.length > 1 ? `<label class="pick-peer"><input type="checkbox" data-local-peer="${e(n)}" ${checked ? "checked" : ""} ${!checked && compatible.length >= 3 ? "disabled" : ""}>Compare</label>` : ""}</div>
 ${op.map((r) => detailLink(r, `<span class="pres-status">${pill("Operational", "confirmed")}</span><span class="pres-text"><b>${e(r.tactic_primary === "T6" ? d.offices.get(r.id)?.model || "Patient liaison" : r.partner)}</b><span>${e(d.offices.get(r.id)?.summary || r.headline)}</span></span>${icon("right", 15)}`, "pres-row")).join("")}
 ${touch
   .map((r) => {
     const v = [...r.events]
       .filter(
         (x) =>
           !x.corroboration &&
           (s.evidence || !["Announced", "Unknown"].includes(x.status)),
       )
       .sort((a, b) => b.date.localeCompare(a.date))[0];
     return v
       ? detailLink(
           r,
           `<span class="pres-status">${pill(v.status)}<small>${v.dateKind === "report" ? "Reported " : ""}${e(fmtDate(v.date))}</small></span><span class="pres-text"><b>${e(r.partner)}</b><span>${e(r.summary)}</span>${r.referral ? pill("Verified referral link", "confirmed") : ""}</span>${icon("right", 15)}`,
           "pres-row",
         )
       : "";
   })
   .join("")}
 ${s.evidence ? ev.map((r) => detailLink(r, `<span class="pres-status">${pill(r.status, "note")}</span><span class="pres-text"><b>${e(r.partner)}</b><span>${e(r.headline)}</span></span>${icon("right", 15)}`, "pres-row")).join("") : ""}</article>`;
   })
   .join("")}</section>`;
}

export function marketPage(d, s, scope) {
  const m = d.markets.get(s.country);
  if (!m)
    return (
      heading(s.country || "Markets") +
      empty(
        "No market brief found",
        "",
        link("markets", {}, "Browse markets", "secondary"),
      )
    );
  const b = m.brief,
    hasResearch = !!(b || m.numbers.length || m.care.length || m.payers.length);
  const section = hasResearch ? s.section : "presence";
  const active = scope.names.length;
  const stats = [
    active
      ? `<span><b>${active}</b> ${active === 1 ? "institution" : "institutions"} with active records</span>`
      : "<span>No matching operational records</span>",
    m.payers.length
      ? `<span><b>${m.payers.length}</b> payer ${m.payers.length === 1 ? "route" : "routes"}</span>`
      : "",
  ].join("");
  const tabs = [
    ["overview", "Overview"],
    ["presence", "Activity"],
    ["access", "Payers"],
    ["clinical", "Clinical"],
    ["demand", "Demand"],
  ];
  const head = heading(
    m.name,
    `<div class="facts-line">${stats}</div>`,
    toolbar(share()),
    link("home", {}, icon("prev", 14) + "Explore", "back"),
  );
  const nav = hasResearch
    ? `<div class="tabs" role="group" aria-label="Market brief">${tabs.map(([key, label]) => go({ section: key, kind: "", period: "", service: "" }, label, "tab", `aria-pressed="${section === key}"`)).join("")}</div>`
    : "";
  let body = "";
  if (section === "presence") body = presence(m, d, s, scope);
  else if (section === "access")
    body = payerRows(m, d, s) + accessSummary(m, d) + approach(m, d);
  else if (section === "clinical")
    body = `<section class="topic">${sectionTitle("Clinical services", link("care", {}, "Compare across markets " + icon("arrow", 14), "minor"))}${clinicalRows(m.care, s, { market: true })}</section>`;
  else if (section === "demand") body = demandPage(m, d, s);
  else {
    const facts = (b?.facts || []).filter(
      (f) => !prefFilter.test(f.label) && !accessFilter.test(f.label),
    );
    const signals = facts.slice(0, 3);
    const metrics = currentSeries(m.numbers).slice(0, 3);
    const sourceRefs = uniq([
      ...signals.slice(0, 2).flatMap((f) => f.sources),
      ...metrics.map((x) => x.source),
    ]);
    const focus = scope.latest.filter((ev) => ev.rel.markets).slice(0, 3);
    const institutionStrip = scope.names
      .map((n) => memberLink(n, e(short(n)), "inst-label", { country: m.name }))
      .join("");
    body = `${b ? `<article class="market-lede">${kicker("Market brief")}<h2>${e(b.headline)}${cites(d, b.headlineSources || sourceRefs.slice(0, 3))}</h2></article>` : ""}
 ${institutionStrip ? `<section class="topic compact-topic">${sectionTitle("Operational presence", go({ section: "presence" }, "All activity " + icon("arrow", 15), "minor"))}<div class="inst-strip">${institutionStrip}</div></section>` : ""}
 ${focus.length ? `<section class="topic">${sectionTitle("Recent activity", go({ section: "presence" }, "View activity " + icon("arrow", 15), "minor"))}${timeline(focus, d, { brief: true })}</section>` : ""}
 ${
   facts.length
     ? `<section class="topic">${sectionTitle("Market signals")}${signals.map((f) => displayFact(d, f)).join("")}
 ${
   facts.length > 3
     ? `<details class="notes"><summary>${facts.length - 3} more findings ${icon("down", 15)}</summary>${facts
         .slice(3)
         .map((f) => displayFact(d, f))
         .join("")}</details>`
     : ""
 }</section>`
     : ""
 }
 ${metrics.length ? `<section class="topic">${sectionTitle("Outbound care", go({ section: "demand" }, "View demand " + icon("arrow", 15), "minor"))}${seriesTable(metrics, d)}<p class="sub">A dash means no figure was reported. Select a row for scope and sources.</p></section>` : ""}
 ${
   m.payers.length
     ? `<section class="topic">${sectionTitle("How care is funded", go({ section: "access" }, "All payers " + icon("arrow", 15), "minor"))}<div class="payer-peek">${m.payers
         .slice(0, 3)
         .map((p) =>
           go(
             { section: "access", kind: p.kind },
             `<b>${e(p.payer)}</b><span>${e(p.us)}</span>${icon("right", 15)}`,
             "payer-preview",
           ),
         )
         .join("")}</div></section>`
     : ""
 }
 ${accessSummary(m, d)}
 ${m.care.length ? `<section class="topic">${sectionTitle("Clinical services", go({ section: "clinical" }, "View all " + icon("arrow", 15), "minor"))}${clinicalRows(m.care.slice(0, 3), s, { market: true })}</section>` : ""}
 ${approach(m, d)}`;
  }
  return head + nav + body;
}
