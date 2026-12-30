import {
  model,
  parseDesk,
  deskQuery,
  slice,
  paths,
  number,
  scenario,
  uniq,
} from "./intelligence.mjs";
import {
  e,
  icon,
  btn,
  next,
  base,
  href,
  resetDialog,
  link,
} from "./elements.mjs";
import {
  canvas,
  topBar,
  menu,
  footer,
  rail,
  advanced,
  picker,
  pickerContent,
  detailPanel,
  comparePanel,
  dataCSV,
} from "./workspace.mjs";
import { mountAtlas } from "./atlas.mjs";

const $ = (s, root = document) => root.querySelector(s);
const embedded = !!window.IHB_DATA;
const main = $("#main"),
  header = $("#header"),
  dialog = $("#record-dialog"),
  toast = $("#toast");
const root = embedded
  ? null
  : new URL(document.body.dataset.root, location.href);
if (root) document.body.dataset.root = root.href;
let d,
  s,
  scope,
  clearMap = () => {},
  timer,
  lastFocus,
  extras = [],
  currentPicker = "",
  slot = 0,
  previousURL = "";
const dataPaths = {
  tracker: "data/tracker.json",
  roster: "data/member-directory.json",
  research: "data/market-research.json",
  access: "data/access.json",
  relationships: "data/relationships.json",
  places: "assets/places.json",
  world: "assets/world.geojson",
  archive: "data/briefs.json",
};
async function load() {
  if (embedded) return window.IHB_DATA;
  return Object.fromEntries(
    await Promise.all(
      Object.entries(dataPaths).map(async ([key, path]) => {
        const res = await fetch(new URL(path, root));
        if (!res.ok) throw new Error(path + " unavailable");
        return [key, await res.json()];
      }),
    ),
  );
}
function legacyView(state) {
  if (["map", "home", "institutions", "activity"].includes(state.page)) {
    if (state.view === "list") return { ...state, page: "tracker" };
    if (state.view === "markets")
      return { ...state, view: "map", page: "markets" };
    state.evidence = false;
    state.status = "";
  }
  return state;
}
function fromURL() {
  if (embedded) {
    const p = new URLSearchParams(location.hash.replace(/^#!/, ""));
    return legacyView(parseDesk(p, p.get("page") || "home"));
  }
  const path = location.pathname.replace(/index\.html$/, "");
  const page =
    Object.keys(paths).find(
      (k) => new URL(paths[k] || "./", root).pathname === path,
    ) || document.body.dataset.page;
  return legacyView(parseDesk(location.search, page));
}
function notice(text) {
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (toast.hidden = true), 3500);
}
const deep = (state) =>
  state.record || state.item || state.pathway || state.source;
function move(state, { replace = false, scroll = true, focus = true } = {}) {
  const url = href(state);
  if (url !== location.pathname + location.search || embedded) {
    if (!replace)
      history.replaceState(
        { ...history.state, pos: scrollY },
        "",
        location.href,
      );
    history[replace ? "replaceState" : "pushState"](
      {
        detail: !!deep(state),
        parent: deep(s) || "",
        pos: scroll ? 0 : scrollY,
      },
      "",
      url,
    );
  }
  previousURL = location.href;
  const same =
    deskQuery({ ...s, ...resetDialog }) ===
      deskQuery({ ...state, ...resetDialog }) && state.page === s.page;
  s = state;
  if (!same || !deep(state)) paint({ scroll, focus });
  if (deep(s)) showDetail();
}
function update(patch, opts) {
  let fresh = next(s, patch);
  if (
    Object.hasOwn(patch, "country") &&
    patch.country &&
    !Object.hasOwn(patch, "region") &&
    !(s.page === "compare" && d.regionMatchesMarket(patch.country, s.region))
  )
    fresh.region = "";
  if (
    Object.hasOwn(patch, "region") &&
    patch.region &&
    !Object.hasOwn(patch, "country") &&
    s.country &&
    !d.regionMatchesMarket(s.country, patch.region)
  )
    fresh.country = "";
  if (s.page === "markets" && s.country && !fresh.country && !patch.page)
    fresh.section = "overview";
  if (patch.page && patch.page !== s.page) {
    fresh.section = patch.section || "overview";
    fresh.kind = "";
    fresh.sort = "";
    fresh.period = "";
  }
  if (patch.evidence === false) {
    fresh.status = "";
    if (s.page === "updates") fresh.kind = "";
  }
  if (
    s.page === "markets" &&
    s.country &&
    Object.keys(patch).some((x) =>
      ["institution", "tactic", "country", "region", "q", "lens"].includes(x),
    )
  ) {
    const v = slice(d, fresh);
    const names = uniq([
      ...v.names,
      ...v.context.flatMap((r) => r.institutions),
    ]);
    fresh.peer = fresh.peer.filter((n) => names.includes(n));
  }
  move(fresh, opts);
}
function paint({ scroll = true, focus = true } = {}) {
  clearMap();
  clearMap = () => {};
  if (dialog.open) hide(false);
  scope = slice(d, s);
  document.body.dataset.view = s.page;
  header.innerHTML = topBar(s);
  main.innerHTML = canvas(d, s, scope);
  $("#footer").innerHTML = footer(d);
  const title = $("h1", main)?.textContent || "Explore";
  document.title = title + " · International Healthcare Brief";
  const atlas = $("#atlas");
  if (atlas) clearMap = mountAtlas(atlas, d, s, scope);
  if (focus) main.focus({ preventScroll: true });
  if (scroll) window.scrollTo({ top: 0, behavior: "instant" });
}
function show(html, kind = "drawer", title = "", back = false) {
  if (!dialog.open) lastFocus = document.activeElement;
  dialog.className = "modal " + kind;
  const id = title ? '<h2 id="dialog-title">' + e(title) + "</h2>" : "";
  dialog.innerHTML = `<div class="modal-top">${back ? btn("back-panel", icon("prev", 17) + "Back", "bare") : id || "<span></span>"}${btn("close", icon("close", 20), "small-icon", "Close")}</div><div class="modal-content">${back ? id : ""}${html}</div>`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  const focus = $("#picker-input", dialog) || $('[data-do="close"]', dialog);
  focus.focus({ preventScroll: true });
}
function hide(restore = true) {
  if (dialog.open) dialog.close();
  dialog.innerHTML = "";
  currentPicker = "";
  extras = [];
  if (restore && lastFocus?.isConnected)
    lastFocus.focus({ preventScroll: true });
}
function showDetail() {
  currentPicker = "";
  show(
    detailPanel(d, s),
    "drawer",
    "",
    !!history.state?.parent || !!extras.length,
  );
}
function closePanel() {
  if (deep(s)) {
    if (history.state?.detail && !history.state.parent) {
      history.back();
      return;
    }
    history.replaceState({ pos: scrollY }, "", href({ ...s, ...resetDialog }));
    previousURL = location.href;
    s = { ...s, ...resetDialog };
  }
  hide();
}
function pick(key) {
  currentPicker = key;
  const titles = {
    any: "Search",
    country: "Market or region",
    institution: "Institution",
    tactic: "Activity type",
    peer: "Select an institution",
  };
  show(picker(d, s, key, s.peer), "picker-modal", titles[key]);
}
function choose(key, value) {
  if (key === "peer") {
    const peers = [...s.peer];
    if (!d.members.includes(value) || peers.includes(value)) return;
    peers[Math.min(slot, peers.length)] = value;
    update({ peer: peers });
    return;
  }
  if (currentPicker === "any") {
    const page = {
      country: "markets",
      region: "home",
      institution: "institutions",
      tactic: "activity",
    }[key];
    move(base(page, { [key]: key === "institution" ? [value] : value }));
    return;
  }
  if (key === "country" && value && !["updates", "tracker"].includes(s.page)) {
    update({
      country: value,
      region: "",
      page: "markets",
      section: "overview",
      period: "",
      kind: "",
      view: "map",
    });
  } else if (key === "region")
    update({
      country: "",
      region: value,
      page: s.page === "markets" ? "home" : s.page,
      view: "map",
    });
  else if (key === "country")
    update({ country: value, region: "", section: "overview" });
  else if (key === "institution") {
    const page =
      s.page === "markets" && s.country
        ? s.page
        : ["updates", "tracker"].includes(s.page)
          ? s.page
          : value
            ? "institutions"
            : "home";
    update({ institution: value ? [value] : [], page, view: s.view });
  } else if (key === "tactic")
    update({
      tactic: value,
      lens: "",
      page:
        s.page === "markets" && s.country
          ? s.page
          : ["updates", "tracker"].includes(s.page)
            ? s.page
            : "home",
      section: s.country ? "presence" : "overview",
    });
}
function goBack() {
  const old = s;
  s = fromURL();
  previousURL = location.href;
  const same =
    deskQuery({ ...s, ...resetDialog }) ===
      deskQuery({ ...old, ...resetDialog }) && s.page === old.page;
  if (!same) paint({ scroll: false, focus: true });
  if (deep(s)) showDetail();
  else if (dialog.open) {
    hide();
    if (!same) main.focus({ preventScroll: true });
  }
  if (!same)
    window.scrollTo({ top: history.state?.pos || 0, behavior: "instant" });
}
function exportCSV() {
  const csv = dataCSV(d, s, scope);
  if (!csv) {
    notice("No matching rows to export.");
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  a.download = "IHB-" + s.page + "-" + d.research.checked + ".csv";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1200);
}

async function share() {
  if (embedded) {
    show(
      '<p>Local copies keep their own links. Save this view by copying the fragment into the same preview.</p><input readonly aria-label="View fragment" value="' +
        e(href(s)) +
        '">',
      "picker-modal",
      "Private preview",
    );
    return;
  }
  try {
    await navigator.clipboard.writeText(location.href);
    notice("Link copied.");
  } catch {
    show(
      '<input aria-label="Shareable link" value="' +
        e(location.href) +
        '" readonly>',
      "picker-modal",
      "Copy link",
    );
    $("input", dialog)?.select();
  }
}
function command(cmd, target) {
  if (cmd === "close") return closePanel();
  if (cmd === "back-panel") {
    if (history.state?.parent) history.back();
    else if (extras.length) extras.pop()();
    else closePanel();
    return;
  }
  if (cmd === "reset") {
    const page = ["markets", "activity", "institutions", "map"].includes(s.page)
      ? "home"
      : s.page;
    move(
      base(page, {
        peer: s.page === "compare" ? s.peer : [],
        view: s.page === "tracker" ? "list" : s.view,
      }),
    );
  }
  if (cmd === "search") pick("any");
  if (cmd === "nav") show(menu(s), "picker-modal", "Menu");
  if (cmd === "filters")
    show(rail(d, s, scope, true), "picker-modal filter-mobile", "Explore");
  if (cmd === "apply-filters") closePanel();
  if (cmd === "more-filters")
    show(advanced(s, d), "picker-modal", "More filters");
  if (cmd.startsWith("pick-")) pick(cmd.slice(5));
  if (cmd.startsWith("peer-")) {
    slot = Number(cmd.slice(5));
    pick("peer");
  }
  if (cmd === "help")
    show(
      "<p>" + e(target.dataset.note) + "</p>",
      "picker-modal",
      target.getAttribute("aria-label"),
    );
  if (cmd === "comparison-details") {
    const { col, cell, title } = target.dataset;
    const panel = () => {
      s = { ...s, ...resetDialog };
      history.replaceState({ pos: scrollY }, "", href(s));
      previousURL = location.href;
      show(comparePanel(d, s, cell, +col, title));
    };
    extras = [panel];
    panel();
  }
  if (cmd === "copy") share();
  if (cmd === "download") exportCSV();
  if (cmd === "print") window.print();
}
function events() {
  history.scrollRestoration = "manual";
  window.addEventListener("popstate", goBack);
  window.addEventListener("hashchange", () => {
    if (
      embedded &&
      location.href !== previousURL &&
      location.hash.startsWith("#!")
    )
      goBack();
  });
  dialog.addEventListener("cancel", (ev) => {
    ev.preventDefault();
    closePanel();
  });
  document.addEventListener("click", (ev) => {
    if (
      ev.defaultPrevented ||
      ev.ctrlKey ||
      ev.metaKey ||
      ev.shiftKey ||
      ev.altKey
    )
      return;
    const el = ev.target.closest(
      "[data-route],[data-patch],[data-choice],[data-do]",
    );
    if (!el) {
      if (ev.target === dialog) {
        const r = dialog.getBoundingClientRect();
        if (
          ev.clientX < r.left ||
          ev.clientX > r.right ||
          ev.clientY < r.top ||
          ev.clientY > r.bottom
        )
          closePanel();
      }
      return;
    }
    if (el.matches(":disabled")) return;
    ev.preventDefault();
    const a = el.dataset;
    if (a.route) {
      const query = embedded
        ? el.getAttribute("href").slice(2)
        : new URL(el.href).search;
      move(parseDesk(query, a.route));
      return;
    }
    if (a.choice) {
      choose(a.choice, a.value);
      return;
    }
    if (a.patch) {
      const p = JSON.parse(a.patch);
      if (deep(p)) {
        if (currentPicker) extras = [];
        move({ ...s, ...resetDialog, ...p }, { scroll: false, focus: false });
      } else {
        const keep = !!p.limit;
        const oldCount = scope.active.length;
        const previousY = scrollY;
        update(p, { scroll: !keep, focus: !keep });
        if (keep) {
          const nextCandidate = [
            ...document.querySelectorAll(
              "main button.record, main .shared-record button, main .news-row .story, main .source-row button, main .clinical-row, main .group-row, main .pres-row",
            ),
          ].find((r) => r.getBoundingClientRect().top > ev.clientY - 5);
          window.scrollTo({ top: previousY, behavior: "instant" });
          (nextCandidate || main).focus({ preventScroll: true });
        }
      }
      return;
    }
    if (a.do) command(a.do, el);
  });
  document.addEventListener("change", (ev) => {
    const field = ev.target,
      { change, localPeer } = field.dataset;
    if (field.matches("[data-switch]")) {
      const mobile = dialog.open;
      update({ evidence: field.checked }, { scroll: false, focus: false });
      if (mobile) command("filters");
      else $("[data-switch]", main)?.focus({ preventScroll: true });
    } else if (change && field.closest("#advanced") === null) {
      const key = change,
        val =
          key === "institution"
            ? field.value
              ? [field.value]
              : []
            : field.value;
      update({ [key]: val }, { scroll: false, focus: false });
      $('[data-change="' + key + '"]', main)?.focus({ preventScroll: true });
    } else if (localPeer) {
      const peer = field.checked
        ? uniq([...s.peer, localPeer]).slice(0, 3)
        : s.peer.filter((n) => n !== localPeer);
      update({ peer }, { scroll: false, focus: false });
      Array.from(main.querySelectorAll("[data-local-peer]"))
        .find((a) => a.dataset.localPeer === localPeer)
        ?.focus({ preventScroll: true });
    }
  });
  document.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const form = ev.target;
    if (form.matches("[data-search]"))
      update({ q: form.elements.q.value.trim() });
    if (form.id === "advanced") {
      const p = Object.fromEntries(new FormData(form));
      for (const sel of form.querySelectorAll("select"))
        p[sel.dataset.change] = sel.value;
      if (p.from && p.to && p.from > p.to) {
        form.elements.to.setCustomValidity(
          "Use an end date on or after the start date.",
        );
        form.elements.to.reportValidity();
        return;
      }
      update(p);
    }
  });
  document.addEventListener("input", (ev) => {
    const field = ev.target;
    if (field.id === "picker-input")
      $(".picker-body", dialog).innerHTML = pickerContent(
        d,
        s,
        currentPicker,
        field.value,
        s.peer,
      );
    if (field.closest("#advanced"))
      field.form.elements.to.setCustomValidity("");
    if (field.closest("#scenario")) {
      const values = Array.from(field.form.querySelectorAll("input")).map(
        (i) => i.value,
      );
      const result = scenario(values);
      $("#estimate").textContent =
        result === null
          ? "Enter four valid assumptions."
          : "Your scenario · " +
            number(Math.round(result * 10) / 10) +
            " cases per year";
    }
  });
  document.addEventListener("reset", (ev) => {
    if (ev.target.id === "scenario")
      $("#estimate").textContent = "Enter all four assumptions.";
  });
  document.addEventListener("keydown", (ev) => {
    if (
      dialog.open &&
      currentPicker &&
      ["ArrowDown", "ArrowUp", "Enter"].includes(ev.key)
    ) {
      const focusables = Array.from(
        dialog.querySelectorAll(
          ".picker-body button:not(:disabled),.picker-body a",
        ),
      );
      if (ev.key === "Enter" && ev.target.id === "picker-input") {
        ev.preventDefault();
        focusables[0]?.click();
        return;
      }
      if (ev.key === "Enter" || !focusables.length) return;
      ev.preventDefault();
      const n =
        focusables.indexOf(ev.target) + (ev.key === "ArrowDown" ? 1 : -1);
      if (n < 0) $("#picker-input").focus();
      else focusables[Math.min(n, focusables.length - 1)].focus();
      return;
    }
    if (
      ev.target.matches("input,textarea,select,[contenteditable]") ||
      dialog.open
    )
      return;
    if (
      (ev.key === "/" ||
        ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "k")) &&
      !ev.altKey
    ) {
      ev.preventDefault();
      pick("any");
    }
  });
}
async function start() {
  try {
    const data = await load();
    d = model(data);
    d.editions = data.archive.editions;
    s = fromURL();
    previousURL = location.href;
    paint({ scroll: false, focus: false });
    if (deep(s)) showDetail();
    events();
    document.documentElement.dataset.ready = "true";
  } catch (err) {
    console.error(err);
    main.innerHTML =
      '<section class="load-failure"><h1>Research unavailable</h1><p>Some data files did not load. Counts are hidden until the full workspace is available.</p><button class="primary" id="retry">Retry</button></section>';
    $("#retry").addEventListener(
      "click",
      () => {
        main.innerHTML = '<p class="loading">Loading research…</p>';
        start();
      },
      { once: true },
    );
  }
}
start();
