
// ---------- Razor clam tides (Seaside, Oregon) ----------
// NOAA CO-OPS predictions for Columbia River entrance (N. Jetty), station 9440574. This is the station
// seasideor.com/tide-tables uses (its values match exactly). Local time, feet above MLLW.
const TIDE_STATION = "9440574";
const SEASIDE = { lat: 45.9932, lon: -123.9226 };
const ODA_URL = "https://www.oregon.gov/oda/food-safety/shellfish/pages/shellfish-closures.aspx";
const ODFW_URL = "https://myodfw.com/articles/how-razor-clam";
const C = { tides: null, err: null, loading: false, daylight: localStorage.getItem("clamDaylight") === "1", sel: null };

// All clam times are shown in Seaside's time zone, whatever the viewer's device is set to.
const TZ = "America/Los_Angeles";
const tzParts = d => Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" })
  .formatToParts(d).filter(p => p.type !== "literal").map(p => [p.type, +p.value]));
const tzOffset = d => { const p = tzParts(d); return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute) - Math.floor(d.getTime() / 60000) * 60000; };
const tzMidnight = d => { const p = tzParts(d), guess = Date.UTC(p.year, p.month - 1, p.day); return guess - tzOffset(new Date(guess + 12 * 3600e3)); };
const ymdUTC = d => d.getUTCFullYear() + String(d.getUTCMonth() + 1).padStart(2, "0") + String(d.getUTCDate()).padStart(2, "0");
const dayKey = d => { const p = tzParts(d); return p.year + "-" + p.month + "-" + p.day; };
const parseGMT = t => new Date(t.replace(" ", "T") + ":00Z");
const tfmt = d => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", timeZone: TZ });
const dfmt = (d, o) => d.toLocaleDateString([], { ...o, timeZone: TZ });
const ft = v => v.toFixed(2).replace("-", "−");

// Sunrise and sunset at Seaside (standard solar equations, accurate to a minute or two).
function sunTimes(date) {
  const rad = Math.PI / 180, { lat, lon } = SEASIDE;
  const p = tzParts(date);
  const jd = Date.UTC(p.year, p.month - 1, p.day, 0) / 86400000 + 2440587.5;
  const n = Math.ceil(jd - 2451545 + 0.0008), jstar = n - lon / 360;
  const M = (357.5291 + 0.98560028 * jstar) % 360;
  const Cc = 1.9148 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 0.0003 * Math.sin(3 * M * rad);
  const L = (M + Cc + 180 + 102.9372) % 360;
  const jt = 2451545 + jstar + 0.0053 * Math.sin(M * rad) - 0.0069 * Math.sin(2 * L * rad);
  const dec = Math.asin(Math.sin(L * rad) * Math.sin(23.4397 * rad));
  const w = Math.acos((Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(dec)) / (Math.cos(lat * rad) * Math.cos(dec))) / rad;
  const toDate = j => new Date((j - 2440587.5) * 86400000);
  return { rise: toDate(jt - w / 360), sunset: toDate(jt + w / 360) };
}
function rating(v) {
  if (v <= -1) return ["Excellent", "var(--normal)"];
  if (v <= -0.5) return ["Good", "var(--accent)"];
  return ["Fair", "var(--action)"];
}
// Clatsop beaches close July 15 through September 30 every year (ODFW).
function conservationClosed(d) { const { month: m, day } = tzParts(d); return (m === 7 && day >= 15) || m === 8 || m === 9; }

async function loadTides() {
  const today = new Date(tzMidnight(new Date()));
  const cached = JSON.parse(localStorage.getItem("tides.v2") || "null");
  if (cached && cached.day === dayKey(today)) { C.tides = cached.data.map(x => ({ ...x, d: new Date(x.d) })); return; }
  C.loading = true; C.err = null;
  const end = new Date(today.getTime() + 60 * 86400e3);
  const url = "https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=predictions&application=river_levels_web"
    + "&datum=MLLW&time_zone=gmt&units=english&interval=hilo&format=json&station=" + TIDE_STATION
    + "&begin_date=" + ymdUTC(new Date(today.getTime() - 86400e3)) + "&end_date=" + ymdUTC(end);
  try {
    const j = await getJSON(url);
    if (!j.predictions) throw new Error((j.error && j.error.message) || "No tide predictions returned.");
    C.tides = j.predictions.map(p => ({ d: parseGMT(p.t), v: parseFloat(p.v), type: p.type }));
    localStorage.setItem("tides.v2", JSON.stringify({ day: dayKey(today), data: C.tides }));
  } catch (e) { C.err = e.message || "Could not load tides."; }
  C.loading = false;
}

function minusTides() {
  const now = Date.now();
  return (C.tides || []).filter(t => t.type === "L" && t.v <= 0 && t.d.getTime() > now - 2 * 3600e3).map(t => {
    const sun = sunTimes(t.d);
    const start = new Date(t.d.getTime() - 2 * 3600e3), end = new Date(t.d.getTime() + 3600e3);
    const dark = t.d < sun.rise || t.d > sun.sunset;
    return { ...t, sun, start, end, dark, closed: conservationClosed(t.d) };
  });
}

function clamHTML() {
  if (!C.tides && !C.err) {
    if (!C.loading) loadTides().then(() => { if (S.tab === "CLAM" && !S.detail) renderListOnly(); });
    return `<div class="empty"><div class="spinner" style="margin:auto"></div></div>`;
  }
  if (C.err) return `<div class="card err">${esc(C.err)}<br><button id="tideRetry">Try again</button></div>`;
  const all = minusTides(), list = C.daylight ? all.filter(t => !t.dark) : all;
  const open = list.filter(t => !t.closed);
  const next = open[0] || list[0];
  const best = open.reduce((a, t) => !a || t.v < a.v ? t : a, null);
  if (!C.sel || !list.some(t => dayKey(t.d) === C.sel)) C.sel = next ? dayKey(next.d) : null;
  const sel = list.find(t => dayKey(t.d) === C.sel);
  const dl = d => dfmt(d, { weekday: "short", month: "short", day: "numeric" });
  const none = `No ${C.daylight ? "daylight " : ""}minus tides in the next 60 days.`;

  const rows = list.map(t => {
    const r = t.closed ? ["Closed season", "var(--moderate)"] : rating(t.v);
    return `<div class="tide ${dayKey(t.d) === C.sel ? "on" : ""}" data-day="${dayKey(t.d)}">
      <div class="dt"><div class="wd">${dfmt(t.d, { weekday: "short" })}</div><div class="dn rounded">${tzParts(t.d).day}</div><div class="mo">${dfmt(t.d, { month: "short" })}</div></div>
      <div class="mid"><div class="tm">${tfmt(t.d)} <span title="${t.dark ? "After dark" : "Daylight"}">${t.dark ? "🌙" : "☀️"}</span></div>
        <div class="win">Dig ${tfmt(t.start)} to ${tfmt(t.end)}${t.dark ? " · bring a lantern" : ""}</div></div>
      <div class="ht"><b class="rounded">${ft(t.v)}</b> <span>ft</span><br>
        <span class="tag" style="color:${r[1]};background:color-mix(in srgb, ${r[1]} 16%, transparent)">${r[0]}</span></div></div>`;
  }).join("");

  return `<div class="fade">
    <div class="card hero">
      <div class="eyebrow">Razor clam tides</div>
      <h2>Seaside, Oregon</h2>
      <div class="sub">Clatsop beaches · NOAA predictions, Columbia River entrance (N. Jetty)</div>
      ${next ? `<div class="next"><div><div class="sub" style="margin-bottom:6px">Next minus tide</div>
        <div class="h rounded">${ft(next.v)}<small>ft</small></div></div>
        <div class="w"><b>${dl(next.d)} · ${tfmt(next.d)}</b><br>Dig ${tfmt(next.start)} to ${tfmt(next.end)}<br>
        ${best && best !== next ? `Lowest in 60 days: ${ft(best.v)} ft on ${dfmt(best.d, { month: "short", day: "numeric" })}` : ""}</div></div>`
        : `<div class="sub" style="margin-top:12px">${none}</div>`}
    </div>
    ${conservationClosed(new Date()) ? `<div class="banner stop"><span class="ic">⛔</span><div><b>Clatsop beaches are closed July 15 to September 30</b> every year for razor clam conservation.</div></div>` : ""}
    <div class="banner warn"><span class="ic">⚠️</span><div><b>Check toxin closures before you dig.</b> Domoic acid closures change often, and these tide times do not reflect them.
      <a href="${ODA_URL}" target="_blank" rel="noopener">ODA closures</a> · Hotline <a href="tel:18004482474">1-800-448-2474</a></div></div>
    <div class="seg small" id="clamFilter">
      <button data-f="0" class="${C.daylight ? "" : "on"}">All minus tides</button><button data-f="1" class="${C.daylight ? "on" : ""}">Daylight only</button>
    </div>
    ${sel ? `<div class="card daycard"><h3>${dfmt(sel.d, { weekday: "long", month: "long", day: "numeric" })}</h3>
      <div class="dsub">Low ${ft(sel.v)} ft at ${tfmt(sel.d)} · Sunrise ${tfmt(sel.sun.rise)} · Sunset ${tfmt(sel.sun.sunset)}</div>
      <div class="tidebox" id="tidebox"></div></div>` : ""}
    <div class="list">${rows || `<div class="empty">${none}</div>`}</div>
    <div class="regs">Minus tides are best. ODFW suggests arriving 2 hours before low tide, and calm surf helps.<br>
      Limit is the first 15 clams dug. A shellfish license is required for ages 12 and up.
      <a href="${ODFW_URL}" target="_blank" rel="noopener">ODFW razor clam guide</a><br>
      Same NOAA station as the <a href="https://www.seasideor.com/tide-tables/" target="_blank" rel="noopener">Seaside tide tables</a>.</div>
  </div>`;
}

function bindClams() {
  const f = document.getElementById("clamFilter");
  if (f) f.onclick = e => {
    const v = e.target.dataset && e.target.dataset.f; if (v == null) return;
    C.daylight = v === "1"; localStorage.setItem("clamDaylight", v); C.sel = null; renderListOnly();
  };
  document.querySelectorAll(".tide").forEach(el => el.onclick = () => { C.sel = el.dataset.day; renderListOnly(); });
  const r = document.getElementById("tideRetry"); if (r) r.onclick = () => { C.err = null; renderListOnly(); };
  const box = document.getElementById("tidebox");
  const sel = minusTides().find(t => dayKey(t.d) === C.sel);
  if (box && sel) drawTide(box, sel);
}

// Tide curve for one day: cosine interpolation between NOAA high and low predictions.
function drawTide(box, low) {
  const W = box.clientWidth, H = box.clientHeight, padL = 4, padR = 36, padT = 14, padB = 22;
  const t0 = tzMidnight(low.d), t1 = t0 + 86400e3;
  const ev = C.tides.filter(e => e.d.getTime() >= t0 - 14 * 3600e3 && e.d.getTime() <= t1 + 14 * 3600e3);
  const pts = [];
  for (let t = t0; t <= t1; t += 10 * 60e3) {
    const i = ev.findIndex(e => e.d.getTime() > t); if (i <= 0) continue;
    const a = ev[i - 1], b = ev[i], f = (t - a.d.getTime()) / (b.d.getTime() - a.d.getTime());
    pts.push({ t, v: a.v + (b.v - a.v) * (1 - Math.cos(Math.PI * f)) / 2 });
  }
  if (pts.length < 2) { box.innerHTML = ""; return; }
  const top = Math.max(...pts.map(p => p.v));
  let lo = Math.min(...pts.map(p => p.v), 0), hi = top;
  const pad = (hi - lo) * 0.12; lo -= pad; hi += pad;
  const x = t => padL + (t - t0) / (t1 - t0) * (W - padL - padR);
  const y = v => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
  const path = pts.map((p, i) => (i ? "L" : "M") + x(p.t).toFixed(1) + "," + y(p.v).toFixed(1)).join("");
  const rise = low.sun.rise.getTime(), sunset = low.sun.sunset.getTime();
  const ws = x(low.start.getTime()), we = x(low.end.getTime()), plotH = H - padT - padB;
  let svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="tg" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#54dbe0" stop-opacity=".32"/><stop offset="1" stop-color="#54dbe0" stop-opacity="0"/></linearGradient></defs>
    <rect x="${x(t0)}" y="${padT}" width="${Math.max(0, x(rise) - x(t0))}" height="${plotH}" fill="rgba(0,0,20,.35)"/>
    <rect x="${x(sunset)}" y="${padT}" width="${Math.max(0, x(t1) - x(sunset))}" height="${plotH}" fill="rgba(0,0,20,.35)"/>
    <rect x="${ws}" y="${padT}" width="${Math.max(0, we - ws)}" height="${plotH}" fill="rgba(77,217,140,.14)"/>
    <text x="${(ws + we) / 2}" y="${padT + 12}" fill="#4dd98c" font-size="10" font-weight="600" text-anchor="middle">Dig window</text>
    <line x1="${padL}" x2="${W - padR}" y1="${y(0)}" y2="${y(0)}" stroke="rgba(255,255,255,.25)" stroke-dasharray="3 4"/>
    <text x="${W - padR + 6}" y="${y(0) + 4}" fill="rgba(235,245,250,.55)" font-size="11">0 ft</text>
    <text x="${W - padR + 6}" y="${y(top) + 4}" fill="rgba(235,245,250,.55)" font-size="11">${top.toFixed(0)} ft</text>
    <path d="${path}L${x(t1)},${y(lo)}L${x(t0)},${y(lo)}Z" fill="url(#tg)"/>
    <path d="${path}" fill="none" stroke="#54dbe0" stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="${x(low.d.getTime())}" cy="${y(low.v)}" r="5" fill="#fff"/>
    <text x="${x(low.d.getTime())}" y="${Math.min(H - padB - 2, y(low.v) + 18)}" fill="#fff" font-size="11" font-weight="600" text-anchor="middle">${ft(low.v)} ft</text>`;
  [0, 6, 12, 18, 24].forEach((h, i) => {
    const labels = ["12a", "6a", "12p", "6p", "12a"];
    svg += `<text x="${x(t0 + h * 3600e3)}" y="${H - 6}" fill="rgba(235,245,250,.55)" font-size="11" text-anchor="${i === 0 ? "start" : i === 4 ? "end" : "middle"}">${labels[i]}</text>`;
  });
  box.innerHTML = svg + "</svg>";
}
