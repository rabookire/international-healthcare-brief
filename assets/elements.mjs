import { accessFor } from "./source-access.mjs";
import { escapeHTML as e, safeURL } from "./core.mjs";
import {
  deskQuery,
  parseDesk,
  paths,
  fmtDate,
  short,
  activities,
  uniq,
  number,
  namesOf,
  marketsOf,
  tagsOf,
  alpha,
  figure,
} from "./intelligence.mjs";
export { e };
const pathsD = {
  search: '<circle cx="10" cy="10" r="6.7"/><path d="m15.5 15.5 5 5"/>',
  globe:
    '<circle cx="12" cy="12" r="9.2"/><ellipse cx="12" cy="12" rx="4.4" ry="9.2"/><path d="M3 12h18M5 6.4q7 3.1 14 0M5 17.6q7-3.1 14 0"/>',
  map: '<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16"/>',
  office:
    '<path d="M5 21V4h14v17M2 21h20M10 21v-5h4v5M9 8h6m-3-3v6M8 13h1m6 0h1"/>',
  layers: '<path d="m3 8 9-5 9 5-9 5-9-5zm0 4 9 5 9-5M3 16l9 5 9-5"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  prev: '<path d="M20 12H4m6-6-6 6 6 6"/>',
  external: '<path d="M7 17 19 5M8 5h11v11"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  down: '<path d="m5 9 7 7 7-7"/>',
  close: '<path d="m5 5 14 14M19 5 5 19"/>',
  menu: '<path d="M3 5h18M3 12h18M3 19h18"/>',
  filter:
    '<path d="M3 7h3m4 0h11M3 17h11m4 0h3"/><circle cx="8" cy="7" r="2.4"/><circle cx="16" cy="17" r="2.4"/>',
  list: '<path d="M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11"/>',
  compare: '<path d="M3 4h7v16H3zM14 4h7v16h-7zM3 9h7m4 0h7"/>',
  plus: '<path d="M5 12h14m-7-7v14"/>',
  minus: '<path d="M5 12h14"/>',
  expand: '<path d="M3 9V3h6m6 0h6v6M9 21H3v-6m18 0v6h-6"/>',
  reset: '<path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.4"/>',
  checked: '<path d="m4 12 5 5L20 6"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V3H4v13h1"/>',
  link: '<path d="m14 7 2-2a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0M10 17l-2 2a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0M8 16l8-8"/>',
  book: '<path d="M4 3h16v18H4zm4 0v18m3-13h6m-6 4h6"/>',
  calendar: '<path d="M3 5h18v16H3zM7 3v4m10-4v4M3 10h18m-14 5h2m4 0h2"/>',
  shield: '<path d="m12 2 8 3v6q0 6-8 11-8-5-8-11V5zm-4 9 3 3 5-5"/>',
  pin: '<path d="M12 22s7-8 7-13a7 7 0 1 0-14 0c0 5 7 13 7 13z"/><circle cx="12" cy="9" r="2.4"/>',
  print: '<path d="M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zm11-3h1"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
};
export const icon = (name, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="ic">${pathsD[name] || ""}</svg>`;
export const brand = `<svg class="mark" aria-hidden="true" viewBox="0 0 40 40" fill="currentColor"><path d="M2.6 13.1a18.8 18.8 0 0 1 34.8.1Q20 11.9 2.6 13.1Zm-1 4.4q16.7-2.1 36.8-.4a18.9 18.9 0 0 1 .1 5.4q-18 .8-37 .7a18 18 0 0 1 .1-5.7Zm.9 10q16.7-.1 34.9-1.2a18.7 18.7 0 0 1-34.9 1.2Z"/></svg>`;
export const btn = (name, content, css = "", label = "", attr = "") =>
  `<button type="button" data-do="${e(name)}" class="${e(css)}" ${label ? `aria-label="${e(label)}" title="${e(label)}"` : ""} ${attr}>${content}</button>`;
export const go = (patch, html, cls = "", attr = "") =>
  `<button type="button" data-patch="${e(JSON.stringify(patch))}" class="${e(cls)}" ${attr}>${html}</button>`;
export const resetDialog = { record: "", item: "", source: "", pathway: "" };
export const next = (s, p) => ({ ...s, ...resetDialog, limit: 20, ...p });
export const base = (page, params = {}) => ({
  ...parseDesk("", page),
  ...params,
});
export function href(state) {
  const single = typeof window !== "undefined" && !!window.IHB_DATA;
  const query = deskQuery(state, single);
  if (single) return "#!" + query;
  const file = new URL(
    paths[state.page] || "./",
    new URL(document.body.dataset.root, location.href),
  );
  return file.pathname + (query ? "?" + query : "");
}
export function link(page, params, label, css = "", attr = "") {
  const state = base(page, params);
  return `<a data-route="${e(page)}" href="${e(href(state))}" class="${e(css)}" ${attr}>${label}</a>`;
}
export const marketLink = (name, html, css = "", params = {}) =>
  link("markets", { country: name, ...params }, html || e(name), css);
export const memberLink = (name, html, css = "", params = {}) =>
  link(
    "institutions",
    { institution: [name], ...params },
    html || e(short(name)),
    css,
  );
const anchor = (url, label, css) =>
  `<a class="${e(css)}" href="${e(safeURL(url))}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${e(label)}${icon("external", 14)}</a>`;
export function external(url, label, css = "out") {
  const alt = accessFor(url);
  if (!alt) return anchor(url, label, css);
  // Keep compact source-index rows narrow. The title still opens the full card.
  if (label === "Open")
    return alt.href
      ? anchor(alt.href, "Alternate", css)
      : anchor(url, "Retry", css);
  const original = anchor(url, "Retry original", "minor");
  const name = label === "Open original" ? "" : label;
  if (!alt.href)
    return anchor(
      url,
      [name, "Original may be unavailable"].filter(Boolean).join(" · "),
      "minor",
    );
  return `<span class="source-alternative">${name ? `<span>${e(name)}</span>` : ""}${anchor(alt.href, alt.label, css)}${original}</span>`;
}
export const publisher = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Source";
  }
};
export const pill = (title, cls = "") =>
  `<span class="pill ${e(cls)}">${e(title)}</span>`;
export const kicker = (label) => `<div class="kicker">${e(label)}</div>`;
export const help = (label, txt) =>
  btn("help", icon("info", 15), "inline-help", label, `data-note="${e(txt)}"`);
export const sectionTitle = (label, actions = "", subtitle = "") =>
  `<div class="section-title"><div><h2>${e(label)}</h2>${subtitle ? `<p class="sub">${e(subtitle)}</p>` : ""}</div>${actions}</div>`;
export const more = (s, count, how = "results") =>
  count > s.limit
    ? go(
        { limit: s.limit + 30 },
        `Show ${Math.min(count - s.limit, 30)} more ${e(how)} ${icon("down", 15)}`,
        "secondary load-more",
      )
    : "";
export const empty = (
  title,
  detail = "",
  action = btn("reset", "Clear filters", "secondary"),
) =>
  `<div class="empty"><h3>${e(title)}</h3>${detail ? `<p>${e(detail)}</p>` : ""}${action}</div>`;
export const selector = (
  label,
  key,
  options,
  value = "",
  prompt = "All",
  css = "",
) =>
  `<label class="sel ${e(css)}"><span>${e(label)}</span><span class="selectbox"><select aria-label="${e(label)}" data-change="${e(key)}">${prompt !== null ? `<option value="">${e(prompt)}</option>` : ""}${options
    .map((o) => {
      let [v, l] = Array.isArray(o) ? o : [o, o];
      return `<option value="${e(v)}" ${v === value ? "selected" : ""}>${e(l)}</option>`;
    })
    .join("")}</select>${icon("down", 14)}</span></label>`;
export const qForm = (s, placeholder) =>
  `<form data-search class="query" role="search">${icon("search")}<input type="search" name="q" aria-label="${e(placeholder)}" placeholder="${e(placeholder)}" autocomplete="off" value="${e(s.q)}">${s.q ? go({ q: "" }, icon("close", 16), "small-icon", 'aria-label="Clear search"') : ""}<button type="submit" class="minor">Search</button></form>`;
export function cites(d, sources = [], cls = "") {
  const ids = uniq(sources).filter((id) => d.src.has(id));
  if (!ids.length) return "";
  const label =
    ids.length === 1
      ? "Source · " + d.src.get(ids[0]).publisher
      : "View " + ids.length + " sources";
  return go(
    { source: ids.join(",") },
    icon("book", 14),
    "ref-mark " + cls,
    `aria-label="${e(label)}" title="${e(label)}"`,
  );
}
export const chips = (choices, key, active, label) =>
  `<div class="choices" role="group" aria-label="${e(label)}">${choices.map(([v, l]) => go({ [key]: v }, e(l), "choice", `aria-pressed="${v === active}"`)).join("")}</div>`;
export const field = (title, value) =>
  value ? `<div><dt>${e(title)}</dt><dd>${e(value)}</dd></div>` : "";
export const share = () =>
  btn("copy", icon("link", 16) + "Copy link", "bare link-copy");
export const download = () =>
  btn(
    "download",
    icon("download", 16) + "CSV",
    "bare",
    "Download filtered CSV",
  );
export const toolbar = (...items) =>
  `<div class="actions">${items.join("")}</div>`;
export const gridBar = (v, max) =>
  `<span class="bar"><i style="width:${max ? Math.min(100, 100 * Math.max(0, v / max)) : 0}%"></i></span>`;
export const statusLabel = (r) =>
  r.status === "Unknown" ? "Unconfirmed" : r.status;
export const detailLink = (r, html, cls = "") =>
  go(r.id.startsWith("IHB-") ? { record: r.id } : { item: r.id }, html, cls);
export function textOf(r, d) {
  const office = d.offices.get(r.id);
  return office?.summary || r.summary || r.headline;
}
export function activityTitle(r, d) {
  const office = d.offices.get(r.id);
  if (office)
    return [office.model, office.location].filter(Boolean).join(" · ");
  return r.partner || activities[tagsOf(r)[0]];
}
export function tags(r, d, secondary = false) {
  return [
    r.referral ? pill("Verified referral link", "confirmed") : "",
    r.facility_status === "Planned" ? pill("Facility planned", "note") : "",
    r.facility_status === "Under construction"
      ? pill("Under construction", "note")
      : "",
    r.transaction ? pill("Transaction") : "",
    ...tagsOf(r)
      .slice(0, secondary ? 8 : 1)
      .map((t) => pill(activities[t] || t)),
  ].join("");
}
const programLabel = (r) => r.program_name || namesOf(r).map(short).join(" + ");
export function recordList(
  rows,
  d,
  s,
  { simple = false, scope = "records" } = {},
) {
  if (!rows.length) return "";
  return `<div class="records ${simple ? "compact" : ""}" data-group="${e(scope)}">${rows
    .map((r) => {
      const office = d.offices.get(r.id),
        markets = marketsOf(r),
        name = programLabel(r);
      const secondary = (r.tactic_secondary || []).includes(s.tactic);
      const shared = namesOf(r).length > 1;
      const marketOnly = !shared && !s.country && s.institution?.length === 1;
      const market = markets.join(" · ");
      const supporting = s.country || marketOnly ? "" : market;
      const identity = `<span class="row-id"><strong>${e(marketOnly ? market : name)}</strong>${supporting ? `<span>${e(supporting)}</span>` : ""}</span>`;
      const summary = `<b>${e(activityTitle(r, d))}</b>${simple ? "" : `<span>${e(textOf(r, d))}</span>`}<span class="flags">${tags(r, d, true)}${secondary ? pill("Secondary match", "note") : ""}${office?.remote ? pill("Served remotely") : ""}</span>`;
      const date = d.sourceDate(r.source_url);
      const arrow = icon("right", 16);
      // Keep the source and details independently reachable by keyboard.
      if (shared && r.status === "Operational" && r.source_url)
        return `<div class="record shared-record">${identity}${detailLink(r, summary, "row-summary")}<span class="row-meta">${external(r.source_url, date || "Source")}</span>${arrow}</div>`;
      return detailLink(
        r,
        `${identity}<span class="row-summary">${summary}</span><span class="row-meta">${r.status === "Operational" ? e(date) : pill(statusLabel(r), "note")}</span>${arrow}`,
        "record",
      );
    })
    .join("")}</div>`;
}
export const heading = (title, description = "", actions = "", eyebrow = "") =>
  `<div class="heading"><div>${eyebrow}<h1>${e(title)}</h1>${description ? `<div class="subtitle">${description}</div>` : ""}</div>${actions}</div>`;
// Never add a day to month-only evidence. Only organizer listings span dates.
export function newsDate({ date, end, dateKind }) {
  let label = fmtDate(date);
  if (end && end !== date) {
    if (date.slice(0, 7) === end.slice(0, 7)) {
      label =
        fmtDate(date, false) +
        "–" +
        Number(end.slice(-2)) +
        ", " +
        end.slice(0, 4);
    } else {
      label =
        fmtDate(date, date.slice(0, 4) !== end.slice(0, 4)) +
        " – " +
        fmtDate(end);
    }
  }
  const basis =
    dateKind === "report"
      ? "Report date"
      : end && end !== date
        ? "Event dates"
        : "Event date";
  return `<time class="when" datetime="${e(date)}" title="${basis}" aria-label="${basis}, ${e(label)}">${e(label)}</time>`;
}

function listingRow(ev) {
  const sources = ev.citations.map((c) =>
    external(
      c.url,
      c.linkLabel ||
        c.publisher + (c.url === ev.dates ? " agenda" : " directory"),
      "story",
    ),
  );
  if (ev.source !== ev.dates)
    sources.push(external(ev.dates, "Event dates", "story"));
  return `<div class="news-row listing">${newsDate(ev)}<div class="news-copy"><span class="row-label">${e(short(ev.rel.markets[0]))} · Listed roles</span><strong>${e(ev.rel.partner)}</strong>
 <ul class="event-roles">${ev.roles.map((r) => `<li><span>${e(r.institution)}</span><b>${e(r.role)}</b></li>`).join("")}</ul>
 ${ev.reports.map((report) => `<p>${external(report.source, report.summary, "story")}</p>`).join("")}
 <div class="event-sources">${sources.join("")}</div></div></div>`;
}

export function timeline(
  events,
  d,
  { limit = 20, brief = false, small = false, digest = false } = {},
) {
  return `<div class="timeline ${brief ? "news-brief" : ""} ${small ? "small" : ""}">${events
    .slice(0, limit)
    .map((ev) => {
      if (ev.roles) return listingRow(ev);
      const r = ev.rel;
      const names = programLabel(r);
      const loc = marketsOf(r).map(short).join(" · ");
      const when = newsDate(ev);
      const title = e(digest ? ev.headline || ev.summary : ev.summary);
      // Direct event links avoid sending different milestones to one generic record.
      const alt = accessFor(ev.source);
      // Retain the publisher’s milestone date. Separately dated reporting
      // belongs in the source card alongside the original citation.
      const ref = alt?.source && d.src.get(alt.source);
      const summary = `<strong>${title}</strong>&nbsp;${icon("book", 14)}<span class="sr-only"> Source details</span>`;
      const article =
        ref && ref.url === ev.source
          ? go({ source: ref.id }, summary, "story")
          : alt
            ? detailLink(r, summary, "story")
            : `<a href="${e(safeURL(ev.source))}" target="_blank" rel="noopener noreferrer" class="story"><strong>${title}</strong>&nbsp;${icon("external", 13)}</a>`;
      if (digest)
        return `<div class="digest-item">${when}<span class="digest-market">${e(loc)}</span>${article}</div>`;
      return `<div class="news-row">${when}<span class="news-copy"><span class="row-label">${e(loc)} · ${e(names)}</span>${article}</span>${detailLink(r, `<span class="sr-only">History for ${title}</span>${icon("right", 16)}`, "story-history")}</div>`;
    })
    .join("")}</div>`;
}
export function displayFact(d, f) {
  return `<div class="finding"><h3>${e(f.label)}</h3><div><p>${e(f.text)}${cites(d, f.sources)}</p></div></div>`;
}

export function activityNames(d, r, selected = "") {
  const model = d.offices.get(r.id)?.model;
  const labels = selected
    ? [selected]
    : [...tagsOf(r), ...(r.transaction ? ["txn"] : [])];
  return labels
    .filter((k) => !(k === "T9" && !selected && tagsOf(r).includes("T6")))
    .map((k) => {
      if (k === "T6" || k === "local")
        return model === "Office"
          ? "Representative office"
          : model || activities.T6;
      if (k === "T1" && r.facility_status && r.facility_status !== "Open")
        return "Facility · " + r.facility_status;
      return activities[k] || k;
    });
}
