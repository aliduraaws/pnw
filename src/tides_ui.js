// View modes: "minus" = every minus low, "day" = minus lows in daylight, "all" = every high and low by day.
if (!["minus", "day", "all"].includes(C.mode)) C.mode = localStorage.getItem("clamMode") || "minus";

function dayEvents(dayStart) {
  const t1 = dayStart + 86400e3;
  return (C.tides || []).filter(e => e.d.getTime() >= dayStart && e.d.getTime() < t1);
}

function clamHTML() {
  if (!C.tides && !C.err) {
    if (!C.loading) loadTides().then(() => { if (S.main === "tides" && !S.detail) renderListOnly(); });
    return `<div class="empty"><div class="spinner" style="margin:auto"></div></div>`;
  }
  if (C.err) return `<div class="card err">${esc(C.err)}<br><button id="tideRetry">Try again</button></div>`;

  const minus = minusTides();
  const minusList = C.mode === "day" ? minus.filter(t => !t.dark) : minus;
  const open = minus.filter(t => !t.closed);
  const next = open[0] || minus[0];
  const best = open.reduce((a, t) => !a || t.v < a.v ? t : a, null);
  const dl = d => dfmt(d, { weekday: "short", month: "short", day: "numeric" });

  // Days shown in the list, and which one is selected.
  let rows = "", keys = [];
  if (C.mode === "all") {
    const start = tzMidnight(new Date());
    for (let i = 0; i < 30; i++) {
      const ds = tzMidnight(new Date(start + i * 86400e3 + 12 * 3600e3)), evs = dayEvents(ds);
      if (!evs.length) continue;
      const k = dayKey(new Date(ds + 12 * 3600e3)); keys.push(k);
      const low = evs.filter(e => e.type === "L").reduce((a, e) => !a || e.v < a.v ? e : a, null);
      const d = new Date(ds + 12 * 3600e3);
      rows += `<div class="tide ${k === C.sel ? "on" : ""}" data-day="${k}">
        <div class="dt"><div class="wd">${dfmt(d, { weekday: "short" })}</div><div class="dn rounded">${tzParts(d).day}</div><div class="mo">${dfmt(d, { month: "short" })}</div></div>
        <div class="evs">${evs.map(e => `<span class="ev ${e.type === "H" ? "hi" : "lo"} ${e.type === "L" && e.v <= 0 ? "minus" : ""}">
          <i>${e.type === "H" ? "▲" : "▼"}</i>${tfmt(e.d).replace(" AM", "a").replace(" PM", "p")} <b class="rounded">${ft(e.v)}</b></span>`).join("")}</div>
        ${low && low.v <= 0 ? `<span class="tag" style="color:var(--normal);background:color-mix(in srgb, var(--normal) 16%, transparent)">Minus</span>` : ""}</div>`;
    }
  } else {
    keys = minusList.map(t => dayKey(t.d));
    rows = minusList.map(t => {
      const r = t.closed ? ["Closed season", "var(--moderate)"] : rating(t.v);
      return `<div class="tide ${dayKey(t.d) === C.sel ? "on" : ""}" data-day="${dayKey(t.d)}">
        <div class="dt"><div class="wd">${dfmt(t.d, { weekday: "short" })}</div><div class="dn rounded">${tzParts(t.d).day}</div><div class="mo">${dfmt(t.d, { month: "short" })}</div></div>
        <div class="mid"><div class="tm">${tfmt(t.d)} <span title="${t.dark ? "After dark" : "Daylight"}">${t.dark ? "🌙" : "☀️"}</span></div>
          <div class="win">Dig ${tfmt(t.start)} to ${tfmt(t.end)}${t.dark ? " · bring a lantern" : ""}</div></div>
        <div class="ht"><b class="rounded">${ft(t.v)}</b> <span>ft</span><br>
          <span class="tag" style="color:${r[1]};background:color-mix(in srgb, ${r[1]} 16%, transparent)">${r[0]}</span></div></div>`;
    }).join("");
  }
  if (!keys.includes(C.sel)) C.sel = keys[0] || null;

  // Selected day card.
  let dayCard = "";
  if (C.sel) {
    const [y, m, d] = C.sel.split("-").map(Number);
    const ds = tzMidnight(new Date(Date.UTC(y, m - 1, d, 20)));
    const mid = new Date(ds + 12 * 3600e3), sun = sunTimes(mid);
    const lowM = minus.find(t => dayKey(t.d) === C.sel);
    const evs = dayEvents(ds);
    const summary = lowM
      ? `Low ${ft(lowM.v)} ft at ${tfmt(lowM.d)} · Dig ${tfmt(lowM.start)} to ${tfmt(lowM.end)}`
      : evs.map(e => `${e.type === "H" ? "High" : "Low"} ${ft(e.v)} ft ${tfmt(e.d)}`).join(" · ");
    dayCard = `<div class="card daycard"><h3>${dfmt(mid, { weekday: "long", month: "long", day: "numeric" })}</h3>
      <div class="dsub">${summary}<br>Sunrise ${tfmt(sun.rise)} · Sunset ${tfmt(sun.sunset)}</div>
      <div class="tidebox" id="tidebox"></div></div>`;
  }
  const none = C.mode === "day" ? "No daylight minus tides in the next 60 days." : "No minus tides in the next 60 days.";

  return `<div class="fade">
    <div class="card hero">
      <div class="eyebrow">Razor clam tides</div>
      <h2>Seaside, Oregon</h2>
      <div class="sub">Clatsop beaches · NOAA predictions, Columbia River entrance (N. Jetty)</div>
      ${next ? `<div class="next"><div><div class="sub" style="margin-bottom:6px">Next minus tide</div>
        <div class="h rounded">${ft(next.v)}<small>ft</small></div></div>
        <div class="w"><b>${dl(next.d)} · ${tfmt(next.d)}</b><br>Dig ${tfmt(next.start)} to ${tfmt(next.end)}<br>
        ${best && best !== next ? `Lowest in 60 days: ${ft(best.v)} ft on ${dfmt(best.d, { month: "short", day: "numeric" })}` : ""}</div></div>`
        : `<div class="sub" style="margin-top:12px">No minus tides in the next 60 days.</div>`}
    </div>
    ${conservationClosed(new Date()) ? `<div class="banner stop"><span class="ic">⛔</span><div><b>Clatsop beaches are closed July 15 to September 30</b> every year for razor clam conservation.</div></div>` : ""}
    <div class="banner warn"><span class="ic">⚠️</span><div><b>Check toxin closures before you dig.</b> Domoic acid closures change often, and these tide times do not reflect them.
      <a href="${ODA_URL}" target="_blank" rel="noopener">ODA closures</a> · Hotline <a href="tel:18004482474">1-800-448-2474</a></div></div>
    <div class="seg small" id="clamFilter">
      ${[["minus", "Minus tides"], ["day", "Daylight minus"], ["all", "All tides"]].map(([k, l]) =>
        `<button data-f="${k}" class="${C.mode === k ? "on" : ""}">${l}</button>`).join("")}
    </div>
    ${dayCard}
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
    const v = e.target.dataset && e.target.dataset.f; if (!v) return;
    C.mode = v; localStorage.setItem("clamMode", v); C.sel = null; renderListOnly();
  };
  document.querySelectorAll(".tide").forEach(el => el.onclick = () => { C.sel = el.dataset.day; renderListOnly(); });
  const r = document.getElementById("tideRetry"); if (r) r.onclick = () => { C.err = null; renderListOnly(); };
  const box = document.getElementById("tidebox");
  if (box && C.sel) {
    const [y, m, d] = C.sel.split("-").map(Number);
    drawTide(box, tzMidnight(new Date(Date.UTC(y, m - 1, d, 20))), minusTides().find(t => dayKey(t.d) === C.sel));
  }
}

// Tide curve for one day: cosine interpolation between NOAA high and low predictions.
function drawTide(box, t0, low) {
  const W = box.clientWidth, H = box.clientHeight, padL = 4, padR = 36, padT = 16, padB = 22;
  const t1 = t0 + 86400e3;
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
  const pad = (hi - lo) * 0.14; lo -= pad; hi += pad;
  const x = t => padL + (t - t0) / (t1 - t0) * (W - padL - padR);
  const y = v => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
  const path = pts.map((p, i) => (i ? "L" : "M") + x(p.t).toFixed(1) + "," + y(p.v).toFixed(1)).join("");
  const sun = sunTimes(new Date(t0 + 12 * 3600e3));
  const plotH = H - padT - padB;
  let svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="tg" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#54dbe0" stop-opacity=".32"/><stop offset="1" stop-color="#54dbe0" stop-opacity="0"/></linearGradient></defs>
    <rect x="${x(t0)}" y="${padT}" width="${Math.max(0, x(sun.rise.getTime()) - x(t0))}" height="${plotH}" fill="rgba(0,0,20,.35)"/>
    <rect x="${x(sun.sunset.getTime())}" y="${padT}" width="${Math.max(0, x(t1) - x(sun.sunset.getTime()))}" height="${plotH}" fill="rgba(0,0,20,.35)"/>`;
  if (low) {
    const ws = x(low.start.getTime()), we = x(low.end.getTime());
    svg += `<rect x="${ws}" y="${padT}" width="${Math.max(0, we - ws)}" height="${plotH}" fill="rgba(77,217,140,.14)"/>
      <text x="${(ws + we) / 2}" y="${padT + 12}" fill="#4dd98c" font-size="10" font-weight="600" text-anchor="middle">Dig window</text>`;
  }
  svg += `<line x1="${padL}" x2="${W - padR}" y1="${y(0)}" y2="${y(0)}" stroke="rgba(255,255,255,.25)" stroke-dasharray="3 4"/>
    <text x="${W - padR + 6}" y="${y(0) + 4}" fill="rgba(235,245,250,.55)" font-size="11">0 ft</text>
    <text x="${W - padR + 6}" y="${y(top) + 4}" fill="rgba(235,245,250,.55)" font-size="11">${top.toFixed(0)} ft</text>
    <path d="${path}L${x(t1)},${y(lo)}L${x(t0)},${y(lo)}Z" fill="url(#tg)"/>
    <path d="${path}" fill="none" stroke="#54dbe0" stroke-width="2.5" stroke-linejoin="round"/>`;
  // Mark every high and low on this day.
  for (const e of dayEvents(t0)) {
    const ex = x(e.d.getTime()), ey = y(e.v), isLow = e.type === "L";
    const anchor = ex < 30 ? "start" : ex > W - padR - 30 ? "end" : "middle";
    svg += `<circle cx="${ex}" cy="${ey}" r="${isLow && e.v <= 0 ? 5 : 4}" fill="${isLow && e.v <= 0 ? "#fff" : "#54dbe0"}"/>
      <text x="${ex}" y="${isLow ? Math.min(H - padB - 2, ey + 16) : Math.max(11, ey - 8)}" fill="#fff" font-size="10.5" font-weight="600" text-anchor="${anchor}">${ft(e.v)}</text>`;
  }
  ["12a", "6a", "12p", "6p", "12a"].forEach((lab, i) => {
    svg += `<text x="${x(t0 + i * 6 * 3600e3)}" y="${H - 6}" fill="rgba(235,245,250,.55)" font-size="11" text-anchor="${i === 0 ? "start" : i === 4 ? "end" : "middle"}">${lab}</text>`;
  });
  box.innerHTML = svg + "</svg>";
}
