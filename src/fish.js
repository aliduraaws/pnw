// ---------- Alaska fish counts (ADF&G) ----------
// ADF&G's Fish Counts site (adfg.alaska.gov/sf/FishCounts) does not let other web pages read its data,
// so FISHDATA is a snapshot of its JSON export, embedded at build time. Each entry:
// [latestYear, priorYear, firstDayOfYear, latestDaily[], priorDaily[], tenYearAvgDaily[], avgYears, totalsByYear{}]
// Day index 0 = Jan 1 (non-leap calendar).
const FISHDATA = __FISHDATA__;
const FISH_URL = "https://www.adfg.alaska.gov/sf/FishCounts/";
const SPECIES = {
  Sockeye: "#ff6b5e", Chinook: "#a99bff", Coho: "#c9d6df",
};
const F = (id, river, run, species, region, method, goal) => ({ id: "fish-" + id, key: id, river, run, species, region, method, goal });
// Order follows the user's top 20 recent searches.
const FISH = [
  F("kenai-late-sockeye", "Kenai River", "Late-run sockeye", "Sockeye", "Kenai Peninsula", "Sonar", ["Sustainable escapement goal", 750000, 1300000]),
  F("kenai-chinook-early", "Kenai River", "Early-run Chinook", "Chinook", "Kenai Peninsula", "Sonar", ["Optimal escapement goal", 3900, 6600]),
  F("kasilof-sockeye", "Kasilof River", "Sockeye", "Sockeye", "Kenai Peninsula", "Sonar", ["Optimal escapement goal", 140000, 370000]),
  F("copper-sockeye", "Copper River", "Sockeye at Miles Lake", "Sockeye", "Prince William Sound", "Sonar", ["Sustainable escapement goal", 360000, 750000]),
  F("auke-coho", "Auke Creek", "Coho", "Coho", "Southeast", "Weir", null),
  F("situk-sockeye", "Situk River", "Sockeye", "Sockeye", "Southeast", "Weir", ["Biological escapement goal", 30000, 70000]),
  F("redoubt-sockeye", "Redoubt Lake", "Sockeye", "Sockeye", "Southeast", "Weir", ["Optimal escapement goal", 7000, 25000]),
  F("klag-sockeye", "Klag", "Sockeye", "Sockeye", "Southeast", "Weir", null),
  F("kenai-chinook-late", "Kenai River", "Late-run Chinook", "Chinook", "Kenai Peninsula", "Sonar", ["Optimal escapement goal", 15000, 30000]),
  F("russian-sockeye-late", "Russian River", "Late-run sockeye", "Sockeye", "Kenai Peninsula", "Weir", ["Sustainable escapement goal", 44000, 85000]),
  F("russian-sockeye-early", "Russian River", "Early-run sockeye", "Sockeye", "Kenai Peninsula", "Weir", ["Biological escapement goal", 22000, 42000]),
  F("crooked-chinook", "Crooked Creek", "Chinook", "Chinook", "Kenai Peninsula", "Weir", ["Sustainable escapement goal", 700, 1400]),
  F("anchor-chinook", "Anchor River", "Chinook", "Chinook", "Kenai Peninsula", "Sonar and weir", ["Sustainable escapement goal", 3200, 6400]),
  F("saltery-sockeye", "Saltery Creek", "Sockeye", "Sockeye", "Kodiak", "Weir", ["Biological escapement goal", 15000, 35000]),
  F("coghill-sockeye", "Coghill River", "Sockeye", "Sockeye", "Prince William Sound", "Weir", ["Sustainable escapement goal", 20000, 75000]),
  F("fish-creek-sockeye", "Fish Creek", "Sockeye", "Sockeye", "Mat-Su", "Weir", ["Sustainable escapement goal", 15000, 45000]),
  F("russian-coho", "Russian River", "Coho", "Coho", "Kenai Peninsula", "Weir", null),
  F("buskin-sockeye", "Buskin River", "Sockeye", "Sockeye", "Kodiak", "Weir", ["Biological escapement goal", 5000, 8000]),
  F("ninilchik-chinook", "Ninilchik River", "Chinook", "Chinook", "Kenai Peninsula", "Weir", ["Sustainable escapement goal", 900, 1600]),
  F("deshka-chinook", "Deshka River", "Chinook", "Chinook", "Mat-Su", "Weir", ["Sustainable escapement goal", 9000, 18000]),
];
const fishById = Object.fromEntries(FISH.map(f => [f.id, f]));
const FS = { species: localStorage.getItem("fishSpecies") || "All" };

const num = v => v == null ? "–" : Math.round(v).toLocaleString();
const short = v => v >= 1e6 ? (v / 1e6).toFixed(v >= 1e7 ? 1 : 2) + "M" : v >= 1e4 ? Math.round(v / 1e3) + "k" : Math.round(v).toLocaleString();
const doyDate = d => new Date(2001, 0, 1 + d);
const doyLabel = (d, o = { month: "short", day: "numeric" }) => doyDate(d).toLocaleDateString([], o);

function fishStats(f) {
  const [L, P, start, dl, dp, da, avgN, tot] = FISHDATA[f.key];
  const total = tot[L], prior = P ? tot[P] : null;
  const past = Object.keys(tot).map(Number).filter(y => y < L).sort((a, b) => b - a).slice(0, 10);
  const avg = past.length ? past.reduce((s, y) => s + tot[y], 0) / past.length : null;
  let peak = null;
  dl.forEach((c, i) => { if (c != null && (!peak || c > peak.c)) peak = { c, d: start + i }; });
  const counted = dl.map((c, i) => c ? start + i : null).filter(v => v != null);
  let status = null;
  if (f.goal) {
    const [, lo, hi] = f.goal;
    status = total < lo ? ["Below goal", "var(--minor)"] : total > hi ? ["Above goal", "var(--falling)"] : ["Within goal", "var(--normal)"];
  }
  return { L, P, start, dl, dp, da, avgN, tot, total, prior, avg, past, peak, first: counted[0], last: counted[counted.length - 1], status };
}
const pct = (a, b) => a == null || !b ? null : (a - b) / b * 100;
const pctHTML = (v, label) => v == null ? "" :
  `<span style="color:${v >= 0 ? "var(--normal)" : "var(--minor)"}">${v >= 0 ? "▲" : "▼"} ${Math.abs(v).toFixed(0)}%</span> ${label}`;

function fishRowHTML(f) {
  const s = fishStats(f), fav = S.favs.has(f.id), vs = pct(s.total, s.avg);
  return `<a class="row" href="#/fish/${encodeURIComponent(f.id)}">
    <div class="stripe" style="background:${SPECIES[f.species]}"></div>
    <div class="names"><div class="river">${esc(f.river)}${fav ? '<span class="star-inline">★</span>' : ""}</div>
      <div class="place">${esc(f.run)} · ${esc(f.region)}</div></div>
    <div class="val"><div class="main"><span class="num rounded">${short(s.total)}</span><span class="unit">${s.L}</span></div>
      <div class="sub">${s.L < 2020 ? "Latest data" : vs == null ? "" : pctHTML(vs, "vs avg")}</div></div>
    <span class="chev">›</span></a>`;
}

function fishListHTML() {
  const q = S.q.trim().toLowerCase();
  let list = FISH.filter(f => FS.species === "All" || f.species === FS.species);
  if (q) list = list.filter(f => (f.river + " " + f.run + " " + f.species + " " + f.region).toLowerCase().includes(q));
  setTimeout(bindFish);
  return `<div class="seg small" id="species">${["All", "Sockeye", "Chinook", "Coho"].map(k =>
      `<button data-s="${k}" class="${FS.species === k ? "on" : ""}">${k}</button>`).join("")}</div>
    ${list.length ? list.map(fishRowHTML).join("") : emptyHTML("⌕", "No matching counts", "")}`;
}
function bindFish() {
  const el = document.getElementById("species"); if (!el) return;
  el.onclick = e => { const k = e.target.dataset?.s; if (!k) return; FS.species = k; localStorage.setItem("fishSpecies", k); renderListOnly(true); };
}

// ---------- Fish detail ----------
function openFish(id) {
  const f = fishById[id]; if (!f) { location.hash = ""; return; }
  S.detail = { fish: f, mode: "cum" };
  renderFish();
}
function renderFish() {
  const D = S.detail, f = D.fish, s = fishStats(f), fav = S.favs.has(f.id);
  document.title = f.river + " " + f.run + " · Fish Counts";
  const vsP = pct(s.total, s.prior), vsA = pct(s.total, s.avg);
  const years = Object.keys(s.tot).map(Number).sort((a, b) => a - b);
  const maxTot = Math.max(...years.map(y => s.tot[y]), f.goal ? f.goal[2] : 0);
  const old = s.L < 2020;

  app.innerHTML = `
    <div class="nav"><a href="#">‹ Fish Counts</a><span class="title">${esc(f.river)}</span>
      <button class="fav" id="fav" aria-label="${fav ? "Remove from" : "Add to"} favorites">${fav ? "★" : "☆"}</button></div>
    <div class="hdr fade">
      <div class="placet"><span class="dot" style="background:${SPECIES[f.species]}"></span>${esc(f.run)} · ${esc(f.region)}</div>
      <div class="bigrow"><span class="bignum rounded" id="bignum">${num(s.total)}</span><span class="bigunit">fish</span></div>
      <div class="meta" id="meta">
        ${s.status ? `<span class="pill" style="color:${s.status[1]};background:color-mix(in srgb, ${s.status[1]} 16%, transparent)">${s.status[0]}</span>` : ""}
        <span>${s.L} season total</span>
        <span class="ago">${old ? "" : vsA == null ? "" : pctHTML(vsA, "vs 10-yr avg")}</span>
      </div>
    </div>
    ${old ? `<div class="banner warn"><span class="ic">ℹ️</span><div>ADF&G's most recent ${esc(f.species.toLowerCase())} count at ${esc(f.river)} is from ${s.L}.</div></div>` : ""}
    <div class="card">
      <div class="seg small" id="fmode">${[["cum", "Cumulative"], ["daily", "Daily"]].map(([k, l]) =>
        `<button data-m="${k}" class="${D.mode === k ? "on" : ""}">${l}</button>`).join("")}</div>
      <div class="chartbox" id="fchart"></div>
      <div class="legend" style="flex-wrap:wrap">
        <span><i style="border-color:var(--accent)"></i>${s.L}</span>
        ${s.P ? `<span><i style="border-color:rgba(235,245,250,.45)"></i>${s.P}</span>` : ""}
        ${s.avgN ? `<span><i style="border-color:var(--forecast);border-top-style:dashed"></i>${s.avgN}-yr average</span>` : ""}
        ${f.goal && D.mode === "cum" ? `<span><i style="border-color:var(--normal);border-top-width:6px;opacity:.5"></i>Goal range</span>` : ""}
      </div>
    </div>
    <div class="grid">
      ${tile(s.P ? s.P + " total" : "Prior year", "📅", s.prior != null ? short(s.prior) : "–", "", vsP == null ? "" : (vsP >= 0 ? "+" : "−") + Math.abs(vsP).toFixed(0) + "% this year")}
      ${tile("10-yr average", "📊", s.avg != null ? short(s.avg) : "–", "", s.past.length ? s.past[s.past.length - 1] + " to " + s.past[0] : "")}
      ${tile("Peak day", "📈", s.peak ? short(s.peak.c) : "–", "", s.peak ? doyLabel(s.peak.d, { month: "short", day: "numeric" }) : "", "var(--forecast)")}
      ${tile("Counting season", "🗓", s.first != null ? doyLabel(s.first) : "–", "", s.last != null ? "to " + doyLabel(s.last) + " · " + f.method.toLowerCase() : "")}
    </div>
    ${f.goal ? `<div class="card flood"><h3>Escapement goal</h3>
      <div class="frow"><span class="dot" style="background:var(--normal)"></span>${f.goal[0]}<span class="gap"></span><span class="fv rounded" style="min-width:auto">${num(f.goal[1])} to ${num(f.goal[2])}</span></div>
      <div class="frow" style="color:var(--muted);font-size:12px">The ${s.L} count was ${s.total < f.goal[1] ? num(f.goal[1] - s.total) + " below the bottom of the range" : s.total > f.goal[2] ? num(s.total - f.goal[2]) + " above the top of the range" : "inside the range"}. ADF&G judges goals on escapement, which can differ from the raw count.</div>
    </div>` : ""}
    <div class="card flood"><h3>Season totals</h3>
      <div class="bars">${years.map(y => `<div class="bar ${y === s.L ? "cur" : ""}" title="${y}: ${num(s.tot[y])}">
        <div class="bv rounded">${short(s.tot[y])}</div>
        <div class="bf" style="height:${Math.max(3, s.tot[y] / maxTot * 100)}%"></div><div class="by">'${String(y).slice(2)}</div></div>`).join("")}
      </div></div>
    <a class="card src" href="${FISH_URL}" target="_blank" rel="noopener">
      <div><div class="n">Alaska Department of Fish and Game</div><div class="s">Fish Counts · snapshot through the ${s.L} season</div></div>
      <span class="go">↗</span></a>`;

  document.getElementById("fav").onclick = e => { toggleFav(f.id); e.currentTarget.textContent = S.favs.has(f.id) ? "★" : "☆"; };
  document.getElementById("fmode").onclick = e => { const m = e.target.dataset?.m; if (m) { D.mode = m; renderFish(); } };
  drawFish(D, s, f);
  window.scrollTo(0, 0);
}

function drawFish(D, s, f) {
  const box = document.getElementById("fchart");
  const W = box.clientWidth, H = box.clientHeight, padL = 4, padR = 48, padT = 14, padB = 24;
  const cum = D.mode === "cum";
  const toSeries = arr => { let run = 0; return arr.map((c, i) => c == null ? (cum && run ? { d: s.start + i, v: run } : null) : { d: s.start + i, v: cum ? (run += c) : c }).filter(Boolean); };
  const series = [
    { pts: toSeries(s.da), color: "#ffa852", dash: "5 5", w: 2, name: s.avgN + "-yr avg" },
    { pts: toSeries(s.dp), color: "rgba(235,245,250,.45)", w: 2, name: String(s.P) },
    { pts: toSeries(s.dl), color: "#54dbe0", w: 2.6, name: String(s.L), main: true },
  ].filter(x => x.pts.length);
  const all = series.flatMap(x => x.pts);
  if (!all.length) { box.innerHTML = `<div class="err">No counts</div>`; return; }
  let d0 = Math.min(...all.map(p => p.d)), d1 = Math.max(...all.map(p => p.d));
  let hi = Math.max(...all.map(p => p.v), 1);
  const goal = cum && f.goal ? f.goal : null;
  if (goal && goal[1] <= hi * 1.6) hi = Math.max(hi, goal[1]);
  const lo = Math.min(0, ...all.map(p => p.v));
  hi *= 1.08;
  const x = d => padL + (d - d0) / Math.max(1, d1 - d0) * (W - padL - padR);
  const y = v => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
  const line = pts => pts.map((p, i) => (i ? "L" : "M") + x(p.d).toFixed(1) + "," + y(p.v).toFixed(1)).join("");

  let svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="fg" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#54dbe0" stop-opacity=".30"/><stop offset="1" stop-color="#54dbe0" stop-opacity="0"/></linearGradient></defs>`;
  for (let i = 0; i <= 3; i++) {
    const v = lo + (hi - lo) * i / 3, yy = y(v);
    svg += `<line x1="${padL}" x2="${W - padR}" y1="${yy}" y2="${yy}" stroke="rgba(255,255,255,.06)"/>
      <text x="${W - padR + 6}" y="${yy + 4}" fill="rgba(235,245,250,.55)" font-size="11">${short(Math.max(0, v))}</text>`;
  }
  for (let i = 0; i <= 4; i++) {
    const d = d0 + (d1 - d0) * i / 4, xx = x(d);
    svg += `<text x="${xx}" y="${H - 6}" fill="rgba(235,245,250,.55)" font-size="11" text-anchor="${i === 0 ? "start" : i === 4 ? "end" : "middle"}">${doyLabel(Math.round(d))}</text>`;
  }
  if (goal) {
    const top = y(Math.min(goal[2], hi)), bot = y(goal[1]);
    if (bot > padT) svg += `<rect x="${padL}" y="${top}" width="${W - padL - padR}" height="${Math.max(0, bot - top)}" fill="rgba(77,217,140,.12)"/>
      <line x1="${padL}" x2="${W - padR}" y1="${bot}" y2="${bot}" stroke="#4dd98c" stroke-opacity=".6" stroke-dasharray="3 4"/>
      <text x="${padL + 4}" y="${bot - 4}" fill="#4dd98c" font-size="10" font-weight="600">Goal ${short(goal[1])}${goal[2] <= hi ? " to " + short(goal[2]) : "+"}</text>`;
  }
  for (const sr of series) {
    if (sr.main) svg += `<path d="${line(sr.pts)}L${x(sr.pts[sr.pts.length - 1].d)},${y(lo)}L${x(sr.pts[0].d)},${y(lo)}Z" fill="url(#fg)"/>`;
    svg += `<path d="${line(sr.pts)}" fill="none" stroke="${sr.color}" stroke-width="${sr.w}" ${sr.dash ? `stroke-dasharray="${sr.dash}"` : ""} stroke-linejoin="round" stroke-linecap="round"/>`;
  }
  svg += `<g id="fsel" style="display:none"><line id="fselL" y1="${padT}" y2="${H - padB}" stroke="rgba(255,255,255,.45)"/>${series.map((sr, i) =>
    `<circle id="fselC${i}" r="4" fill="${sr.main ? "#fff" : sr.color}"/>`).join("")}</g></svg>`;
  box.innerHTML = svg;

  const big = document.getElementById("bignum"), meta = document.getElementById("meta"), metaHTML = meta.innerHTML;
  const selG = box.querySelector("#fsel"), selL = box.querySelector("#fselL");
  const show = clientX => {
    const r = box.getBoundingClientRect(), px = (clientX - r.left) * (W / r.width);
    const d = Math.round(d0 + (px - padL) / (W - padL - padR) * (d1 - d0));
    selG.style.display = ""; selL.setAttribute("x1", x(d)); selL.setAttribute("x2", x(d));
    const vals = series.map((sr, i) => {
      const p = sr.pts.reduce((a, q) => Math.abs(q.d - d) < Math.abs(a.d - d) ? q : a, sr.pts[0]);
      const c = box.querySelector("#fselC" + i);
      if (Math.abs(p.d - d) <= 1) { c.setAttribute("cx", x(p.d)); c.setAttribute("cy", y(p.v)); c.style.display = ""; return [sr, p.v]; }
      c.style.display = "none"; return [sr, null];
    });
    const mainV = vals.find(v => v[0].main);
    big.textContent = mainV && mainV[1] != null ? num(mainV[1]) : "–";
    meta.innerHTML = `<span style="color:var(--accent)">${doyLabel(d, { month: "long", day: "numeric" })} · ${cum ? "to date" : "that day"}</span>
      <span class="ago">${vals.filter(v => !v[0].main && v[1] != null).map(v => `${v[0].name} ${short(v[1])}`).join(" · ")}</span>`;
  };
  const hide = () => { selG.style.display = "none"; big.textContent = num(s.total); meta.innerHTML = metaHTML; };
  box.onpointermove = e => show(e.clientX);
  box.onpointerdown = e => show(e.clientX);
  box.onpointerleave = hide;
  box.onpointerup = e => { if (e.pointerType !== "mouse") hide(); };
}
