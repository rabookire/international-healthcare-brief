import {
  HOME,
  fitPoints,
  panBy,
  zoomAt,
  clusterPoints,
} from "./map-camera.mjs";
import { marketGroups, short, alpha, uniq } from "./intelligence.mjs";
import { icon, e, btn, marketLink, go, help } from "./elements.mjs";
const deg = Math.PI / 180;
export function project([lon, lat]) {
  // Natural Earth 1, centered slightly north of the equator.
  const phi = lat * deg,
    y2 = phi * phi,
    y4 = y2 * y2;
  const x =
    lon *
    deg *
    (0.8707 -
      0.131979 * y2 +
      y4 * (-0.013791 + y4 * (0.003971 * y2 - 0.001529 * y4)));
  const y =
    phi *
    (1.007226 +
      y2 * (0.015085 + y4 * (-0.044475 + 0.028874 * y2 - 0.005916 * y4)));
  return [500 + 181.4 * x, 259 - 181.4 * y];
}
const path = (ring) =>
  ring
    .map(
      (coord, i) =>
        (i ? "L" : "M") +
        project(coord)
          .map((x) => x.toFixed(2))
          .join(","),
    )
    .join("");
const geo = new WeakMap();
const longitudes = Array.from({ length: 121 }, (_, i) => -180 + i * 3),
  latitudes = Array.from({ length: 52 }, (_, i) => -66 + i * 3);
const grid = [
  ...longitudes
    .filter((x) => x % 30 === 0)
    .map((x) => path(latitudes.map((y) => [x, y]))),
  ...latitudes
    .filter((y) => y % 30 === 0)
    .map((y) => path(longitudes.map((x) => [x, y]))),
].join("");
const extra = {
  Aruba: [-69.99, 12.52],
  Bahrain: [50.55, 26.12],
  "Turks and Caicos Islands": [-71.8, 21.73],
  Curaçao: [-68.95, 12.15],
  Barbados: [-59.5, 13.17],
  Oman: [56.73, 21.5],
  "Sint Maarten": [-63.06, 18.03],
  Jamaica: [-77.25, 18.12],
  Haiti: [-72.6, 19],
  Chile: [-70.8, -32.8],
  Kuwait: [47.66, 29.32],
  Singapore: [103.84, 1.34],
  Dominica: [-61.34, 15.4],
  "Saint Lucia": [-60.97, 13.91],
  "Antigua and Barbuda": [-61.8, 17.05],
  "British Virgin Islands": [-64.6, 18.42],
};
export function xyFor(d, m) {
  const c = d.places.countries[m] || extra[m];
  if (c) return project(c);
  const p = d.world.features.find((x) => x.properties.name === m)?.properties;
  return p ? project([p.lon, p.lat]) : null;
}

export function groupMarkets(entries, radius) {
  const groups = clusterPoints(entries, 1, radius);
  // The mean of a curved group can land on a different marker. Re-test the
  // projected centers until every displayed control has a distinct target.
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i],
      other = groups.findIndex(
        (x, j) =>
          j !== i && Math.hypot(x.xy[0] - g.xy[0], x.xy[1] - g.xy[1]) < radius,
      );
    if (other < 0) continue;
    g.members = g.members.concat(groups[other].members);
    g.xy = [0, 1].map(
      (axis) =>
        g.members.reduce((s, x) => s + x.xy[axis], 0) / g.members.length,
    );
    groups.splice(other, 1);
    i = -1;
  }
  return groups;
}
function layer(d, group) {
  const byName = new Map(group.map((g) => [g.name, g]));
  return d.world.features
    .map((feature) => {
      const { properties: p, geometry: g } = feature;
      const name = p.name === "Türkiye" ? "Turkey" : p.name;
      if (!geo.has(g))
        geo.set(
          g,
          (g.type === "Polygon" ? [g.coordinates] : g.coordinates)
            .flatMap((poly) => poly.map((ring) => path(ring) + "Z"))
            .join(""),
        );
      const market = byName.get(name);
      const n = market?.names.length || 0;
      const code = n >= 6 ? 4 : n >= 4 ? 3 : n > 1 ? 2 : n === 1 ? 1 : 0;
      return `<path class="territory tone${code}" d="${geo.get(g)}" fill-rule="evenodd" vector-effect="non-scaling-stroke" ${market ? `data-land="${e(name)}"` : ""}/>`;
    })
    .join("");
}
const marker = (name, sym) =>
  btn(
    "cam-" + name,
    icon(sym, 17),
    "map-ctrl",
    {
      up: "Zoom in",
      down: "Zoom out",
      home: "Reset map",
      expand: "Expand map",
    }[name],
  );
export function atlasBox(groups) {
  return `<div class="atlas" id="atlas">
 <div class="mapstage" tabindex="0" role="region" aria-label="Map of documented activity" aria-describedby="atlas-help">
 <svg class="earth" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"></svg>
 <div class="pins"></div>
 </div>
 <div class="cam">${marker("up", "plus")}${marker("down", "minus")}${marker("home", "reset")}${marker("expand", "expand")}</div>
 <div class="map-hover" hidden></div><div class="cluster-panel" hidden></div>
 <div class="legend"><span>Institutions per market</span><div class="steps">${["1", "2–3", "4–5", "6+"].map((label, i) => `<span><i class="tone${i + 1}"></i>${label}</span>`).join("")}</div><span class="group-key"><b>2</b> Grouped markets</span>${help("How to read this map", "Shading shows institutions with documented activity, including remote support. Numbers group nearby markets. Unshaded areas have no matching activity in this dataset.")}</div>
 <span class="sr-only" id="atlas-help">Use arrow keys to pan, plus and minus to zoom, and Home to reset. Use Tab for markets. Open a group to select any of its markets. For a list, open Market and choose Browse all markets.</span>
 ${groups.length ? "" : `<div class="map-zero"><strong>No matching operations</strong>${btn("reset", "Clear filters", "secondary")}</div>`}
 </div>`;
}
export function mountAtlas(node, d, s, scope) {
  const groups = marketGroups(scope.active, s, d);
  const entries = groups
    .map((g) => ({ ...g, xy: xyFor(d, g.name) }))
    .filter((g) => g.xy);
  const surface = node.querySelector(".mapstage"),
    svg = node.querySelector(".earth"),
    pins = node.querySelector(".pins"),
    popover = node.querySelector(".cluster-panel"),
    tip = node.querySelector(".map-hover");
  const ctrl = new AbortController(),
    on = (el, type, cb, options = {}) =>
      el.addEventListener(type, cb, { ...options, signal: ctrl.signal });
  svg.innerHTML = `<path class="meridians" d="${grid}" vector-effect="non-scaling-stroke"/>${layer(d, groups)}`;
  let camera = { ...HOME },
    panelKey = null,
    oldFocus,
    sections = [],
    locked = [],
    viewport,
    custom = false,
    refreshFrame = 0;
  const clusterKey = (c) =>
    c.members
      .map((m) => m.name)
      .sort(alpha)
      .join("|");
  const activeFocus = () =>
    document.activeElement?.closest("[data-pin]")?.dataset.pin?.split("|")[0];
  function focusMarket(market) {
    const pin = Array.from(pins.children).find((b) =>
      b.dataset.pin.split("|").includes(market),
    );
    (pin || surface).focus({ preventScroll: true });
  }
  function dismiss(restore = false) {
    popover.hidden = true;
    tip.hidden = true;
    if (restore && panelKey) focusMarket(panelKey.split("|")[0]);
    panelKey = null;
  }
  function positionPopup(el, p) {
    const w = surface.clientWidth,
      h = surface.clientHeight;
    el.style.left =
      Math.max(9, Math.min(p.x - el.offsetWidth / 2, w - el.offsetWidth - 9)) +
      "px";
    el.style.top =
      Math.max(
        8,
        Math.min(
          p.y > el.offsetHeight + 30 ? p.y - el.offsetHeight - 18 : p.y + 20,
          h - el.offsetHeight - 8,
        ),
      ) + "px";
  }
  const marketParams = () => ({
    institution: s.institution,
    tactic: s.tactic,
    lens: s.lens,
    q: s.q,
    evidence: s.evidence,
    from: s.from,
    to: s.to,
    peer: s.peer,
  });
  const openSingle = (name) => {
    const a = document.createElement("div");
    a.innerHTML = marketLink(name, "Open", "", marketParams());
    node.append(a);
    a.firstChild.click();
    a.remove();
  };
  function openGroup(sector) {
    dismiss();
    if (sector.members.length === 1) {
      openSingle(sector.members[0].name);
      return;
    }
    panelKey = clusterKey(sector);
    popover.innerHTML = `<div class="pop-top"><strong>${sector.members.length} markets</strong>${btn("map-close", icon("close", 16), "small-icon", "Close nearby markets")}</div><div class="cluster-items">${sector.members.map((m) => marketLink(m.name, `<span>${e(m.name)}</span><b>${m.names.length}</b>`, "cluster-item", marketParams())).join("")}</div>${btn("map-fit", "Zoom to group " + icon("expand", 14), "minor")}`;
    popover.hidden = false;
    positionPopup(popover, sector);
    popover.querySelector("a")?.focus({ preventScroll: true });
  }
  function showTip(sector) {
    if (!popover.hidden) return;
    tip.innerHTML =
      sector.members
        .slice(0, 7)
        .map(
          (m) =>
            `<div><strong>${e(m.name)}</strong><span>${m.names.length} ${m.names.length === 1 ? "institution" : "institutions"}</span></div>`,
        )
        .join("") +
      (sector.members.length > 7
        ? `<div>+${sector.members.length - 7} more markets</div>`
        : "");
    tip.hidden = false;
    positionPopup(tip, sector);
  }
  function render(preserve) {
    const was = preserve || activeFocus();
    dismiss();
    const w = surface.clientWidth,
      h = surface.clientHeight;
    if (!w || !h) return;
    const aspect = w / h;
    if (
      !custom &&
      (s.region || s.country || s.institution?.length || s.tactic) &&
      entries.length
    )
      camera = fitPoints(
        entries.map((p) => p.xy),
        aspect,
      );
    const startSpan = Math.max(1000, 440 * aspect),
      width = startSpan / camera.zoom,
      height = width / aspect;
    const minX = camera.x - width / 2,
      minY = camera.y - height / 2,
      unit = width / w;
    viewport = { minX, minY, unit, w, h };
    svg.setAttribute("viewBox", [minX, minY, width, height].join(" "));
    const inner = entries
      .map((p) => ({
        ...p,
        xy: [(p.xy[0] - minX) / unit, (p.xy[1] - minY) / unit],
      }))
      .filter(
        (p) => p.xy[0] >= 0 && p.xy[0] <= w && p.xy[1] >= 0 && p.xy[1] <= h,
      );
    const size = w >= 660 ? 28 : 30;
    sections = groupMarkets(inner, size).map((c) => ({
      ...c,
      x: c.xy[0],
      y: c.xy[1],
    }));
    // Keep high-coverage market labels legible without moving any geography.
    const rects = sections.map((c) => [c.x - 13, c.y - 13, c.x + 13, c.y + 13]);
    rects.push([w - 64, 0, w, 172], [0, h - 70, 470, h]);
    const collides = (a, b) =>
      a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    const candidates = sections.filter((c) => c.members.length === 1);
    const emphasis = [
      "Bermuda",
      "United Arab Emirates",
      "Mexico",
      "Saudi Arabia",
      "China",
      "Canada",
      "United Kingdom",
      "India",
      "Brazil",
      "Colombia",
      "Australia",
      "Nigeria",
      "Chile",
      "Ireland",
    ];
    const priority = (c) =>
      c.members[0].names.length * 10 +
      (emphasis.length - emphasis.indexOf(c.members[0].name)) *
        (emphasis.includes(c.members[0].name) ? 2 : 0);
    candidates.sort((a, b) => priority(b) - priority(a));
    let used = 0;
    for (const c of candidates) {
      if (used >= (w < 570 ? 3 : w < 850 ? 6 : 10)) break;
      const title = short(c.members[0].name);
      // Measure the opaque label plate, including its padding and a collision margin.
      const tw = Math.ceil(title.length * (w < 570 ? 7.5 : 8)) + 18;
      const places = ["right", "left", "top", "bottom"];
      const coords = [
        [14, -13],
        [-14 - tw, -13],
        [-tw / 2, -40],
        [-tw / 2, 14],
      ];
      for (let i = 0; i < 4; i++) {
        const x = c.x + coords[i][0],
          y = c.y + coords[i][1],
          box = [x, y, x + tw, y + 26];
        if (
          x < 7 ||
          y < 8 ||
          box[2] > w - 7 ||
          box[3] > h - 9 ||
          rects.some((r) => collides(r, box))
        )
          continue;
        c.label = `<span class="pin-caption label-${places[i]}">${e(title)}</span>`;
        rects.push(box);
        used++;
        break;
      }
    }
    pins.innerHTML = sections
      .map((c) => {
        const key = clusterKey(c),
          first = c.members[0],
          multi = c.members.length > 1;
        const description = multi
          ? `${c.members.length} nearby markets, ${c.members.map((x) => x.name).join(", ")}. Choose a market.`
          : `${first.name}, ${first.names.length} ${first.names.length === 1 ? "institution" : "institutions"}. Open market.`;
        return `<button type="button" class="pin ${multi ? "cluster" : "solo"}" data-pin="${e(key)}" aria-label="${e(description)}" style="left:${c.x}px;top:${c.y}px" ${multi ? 'aria-haspopup="true"' : ""}>${multi ? `<span class="cluster-count">${c.members.length}</span>` : '<span class="pin-point"></span>'}${c.label || ""}</button>`;
      })
      .join("");
    node
      .querySelector('[data-do="cam-up"]')
      .setAttribute("aria-disabled", String(camera.zoom >= 12));
    node
      .querySelector('[data-do="cam-down"]')
      .setAttribute("aria-disabled", String(camera.zoom <= 1));
    if (was) focusMarket(was);
  }
  const frame = () => {
    cancelAnimationFrame(refreshFrame);
    refreshFrame = requestAnimationFrame(() => render());
  };
  const point = (ev) => {
    const r = surface.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  };
  const unmap = (p) => ({
    x: viewport.minX + p.x * viewport.unit,
    y: viewport.minY + p.y * viewport.unit,
  });
  function zoom(z, p) {
    custom = true;
    camera = zoomAt(camera, z, p && unmap(p));
    render();
  }
  function home() {
    custom = true;
    camera = { ...HOME };
    render();
  }
  function expand() {
    const isFull = node.classList.toggle("maximized");
    const expandBtn = node.querySelector('[data-do="cam-expand"]');
    expandBtn.setAttribute(
      "aria-label",
      isFull ? "Exit expanded map" : "Expand map",
    );
    expandBtn.setAttribute("aria-pressed", String(isFull));
    expandBtn.title = expandBtn.getAttribute("aria-label");
    if (isFull) {
      oldFocus = document.activeElement;
      for (let el = node; el && el !== document.body; el = el.parentElement) {
        for (const other of el.parentElement.children)
          if (
            other !== el &&
            other.tagName !== "DIALOG" &&
            !other.inert &&
            other.id !== "toast"
          ) {
            other.inert = true;
            locked.push(other);
          }
      }
      document.body.classList.add("map-open");
      surface.focus();
    } else {
      unlock();
      oldFocus?.focus({ preventScroll: true });
    }
    render();
  }
  function unlock() {
    locked.forEach((x) => (x.inert = false));
    locked = [];
    document.body.classList.remove("map-open");
  }
  const getSector = (el) =>
    sections.find(
      (x) => clusterKey(x) === el?.closest("[data-pin]")?.dataset.pin,
    );
  let moved = false;
  on(node, "click", (ev) => {
    const control = ev.target.closest("[data-do]")?.dataset.do;
    const group = getSector(ev.target),
      land = ev.target.dataset.land;
    if (moved && surface.contains(ev.target)) {
      moved = false;
      return;
    }
    if (group) {
      openGroup(group);
      return;
    }
    if (land) {
      openSingle(land);
      return;
    }
    if (control === "cam-expand") expand();
    if (control === "cam-up") zoom(1.65);
    if (control === "cam-down") zoom(1 / 1.65);
    if (control === "cam-home") home();
    if (control === "map-close") dismiss(true);
    if (control === "map-fit") {
      const group = sections.find((g) => clusterKey(g) === panelKey),
        target = group?.members[0].name;
      if (group) {
        custom = true;
        camera = fitPoints(
          group.members.map((m) => xyFor(d, m.name)),
          viewport.w / viewport.h,
        );
        camera.zoom = Math.min(12, Math.max(camera.zoom, 4));
        render(target);
      }
    }
    if (surface.contains(ev.target)) dismiss();
  });
  on(node, "keydown", (ev) => {
    if (ev.key === "Escape") {
      if (!popover.hidden) {
        ev.preventDefault();
        ev.stopPropagation();
        dismiss(true);
      } else if (node.classList.contains("maximized")) {
        ev.preventDefault();
        expand();
      }
      return;
    }
    if (!surface.contains(ev.target)) return;
    const shifts = {
      ArrowUp: [0, -48],
      ArrowDown: [0, 48],
      ArrowLeft: [-48, 0],
      ArrowRight: [48, 0],
    };
    if (Object.hasOwn(shifts, ev.key)) {
      custom = true;
      camera = panBy(camera, ...shifts[ev.key].map((v) => v * viewport.unit));
      render();
    } else if (["+", "=", "-", "_"].includes(ev.key))
      zoom(["+", "="].includes(ev.key) ? 1.5 : 1 / 1.5);
    else if (ev.key === "Home") home();
    else return;
    ev.preventDefault();
  });
  const hover = (ev) => {
    const group = getSector(ev.target),
      land = ev.target.dataset.land;
    if (group) showTip(group);
    else if (land) {
      const p = point(ev);
      showTip({ members: [groups.find((x) => x.name === land)], ...p });
    } else tip.hidden = true;
  };
  on(surface, "pointerover", (ev) => {
    if (ev.pointerType !== "touch") hover(ev);
  });
  on(surface, "focusin", hover);
  on(surface, "pointerleave", () => (tip.hidden = true));
  on(surface, "focusout", () => (tip.hidden = true));
  on(document, "pointerdown", (ev) => {
    if (!node.contains(ev.target)) dismiss();
  });
  on(
    surface,
    "wheel",
    (ev) => {
      if (!ev.ctrlKey && !ev.metaKey && !node.classList.contains("maximized"))
        return;
      ev.preventDefault();
      zoom(Math.exp(-ev.deltaY * 0.003), point(ev));
    },
    { passive: false },
  );
  const points = new Map();
  const distance = () => {
    const [a, b] = points.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  on(surface, "pointerdown", (ev) => {
    if (ev.button !== 0) return;
    if (!points.size) moved = false;
    points.set(ev.pointerId, point(ev));
  });
  on(surface, "pointermove", (ev) => {
    if (!points.has(ev.pointerId)) return;
    const from = points.get(ev.pointerId),
      p = point(ev);
    if (!moved && Math.hypot(from.x - p.x, from.y - p.y) < 5) return;
    moved = true;
    custom = true;
    surface.setPointerCapture(ev.pointerId);
    const before = points.size === 2 ? distance() : 0;
    points.set(ev.pointerId, p);
    if (points.size === 2 && before) {
      const [a, b] = points.values(),
        mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      camera = zoomAt(camera, distance() / before, unmap(mid));
    } else
      camera = panBy(
        camera,
        (from.x - p.x) * viewport.unit,
        (from.y - p.y) * viewport.unit,
      );
    frame();
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    on(surface, type, (ev) => points.delete(ev.pointerId));
  const ro = new ResizeObserver(frame);
  ro.observe(node);
  render();
  return () => {
    unlock();
    cancelAnimationFrame(refreshFrame);
    ro.disconnect();
    ctrl.abort();
  };
}
