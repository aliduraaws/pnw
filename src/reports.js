// ---------- ODFW recreation reports and regulation updates ----------
// ODFW sends no CORS headers, so odfw_fetch.py pulls the pages on the dev desktop into data/odfw.json.
// The build embeds the latest copy; when the site is served over http it also re-reads data/odfw.json.
// Report HTML is whitelisted by odfw_fetch.py (p, ul, li, strong, em, h3, a with http(s) links only).
let ODFW = __ODFWDATA__;
const ZONE_NAMES = { northwest: "Northwest", southwest: "Southwest", willamette: "Willamette", central: "Central",
  southeast: "Southeast", northeast: "Northeast", snake: "Snake", columbia: "Columbia", marine: "Marine" };
const R = { view: LS.getItem("repView") || "fishing", open: new Set(JSON.parse(LS.getItem("repOpen") || '["northwest","marine"]')), loaded: false };

async function refreshODFW() {
  if (R.loaded || location.protocol === "file:") return;
  R.loaded = true;
  try {
    const r = await fetch("data/odfw.json", { cache: "no-store" });
    if (!r.ok) return;
    const j = await r.json();
    if (j.fetched && (!ODFW || j.fetched > ODFW.fetched)) { ODFW = j; if (S.main === "reports" && !S.detail) renderListOnly(); }
  } catch { /* keep the embedded copy */ }
}

function ageText(iso) {
  if (!iso) return "";
  const h = (Date.now() - Date.parse(iso)) / 3600e3;
  return h < 1 ? "less than an hour ago" : h < 48 ? Math.round(h) + " hr ago" : Math.round(h / 24) + " days ago";
}

function zoneCard(key, r, body, sub) {
  const open = R.open.has(R.view + ":" + key) || R.open.has(key);
  return `<details class="card rep" data-z="${R.view}:${key}" ${open ? "open" : ""}>
    <summary><div class="rz"><div class="rzn">${ZONE_NAMES[key] || esc(key)} Zone</div>
      <div class="rzs">${sub}</div></div><span class="chev rot">›</span></summary>
    <div class="rbody">${body}</div>
    ${r && r.url ? `<a class="rlink" href="${esc(r.url)}" target="_blank" rel="noopener">Open on myodfw.com ↗</a>` : ""}
  </details>`;
}

function reportsHTML() {
  refreshODFW();
  if (!ODFW) return emptyHTML("⚠️", "No ODFW data yet", "Run odfw_fetch.py on the dev desktop, then rebuild.");
  const views = [["fishing", "Fishing"], ["crab", "Crab & Clam"], ["regs", "Regulations"]];
  let body = "";
  if (R.view === "fishing" || R.view === "crab") {
    const list = ODFW[R.view] || [];
    if (R.view === "crab") body += `<div class="banner warn"><span class="ic">⚠️</span><div>ODFW publishes one crabbing and clamming report, for the Marine Zone, covering the whole coast. Check
      <a href="https://www.oregon.gov/oda/food-safety/shellfish/pages/shellfish-closures.aspx" target="_blank" rel="noopener">ODA shellfish closures</a> before you go.</div></div>`;
    body += list.map(r => zoneCard(r.zone, r,
      r.html + (r.regs ? `<div class="rregs"><h3>Regulation updates</h3>${r.regs}</div>` : ""),
      `${r.date ? "Report " + esc(r.date) + " · " : ""}${esc(r.summary.replace(/^[A-Za-z ]*Zone\s*[-–]\s*/, "")).slice(0, 120)}…`)).join("");
  } else {
    const g = ODFW.regs;
    if (!g) body = emptyHTML("⚠️", "Regulation updates unavailable", "");
    else {
      body += `<div class="card hero"><div class="eyebrow">Fishing regulation updates</div>
        <div class="sub" style="margin-top:4px">Updated ${esc(g.date || "")}. These temporary rules supersede the printed 2026 regulations.
        <a href="${esc(g.url)}" target="_blank" rel="noopener" style="color:var(--accent)">Full page ↗</a> ·
        <a href="https://www.eregulations.com/oregon/fishing" target="_blank" rel="noopener" style="color:var(--accent)">e-regulations ↗</a></div></div>`;
      body += g.zones.map(z => zoneCard(z.zone, null, z.html || "<p>No in-season changes listed.</p>",
        z.sections.length ? `${z.sections.length} update${z.sections.length > 1 ? "s" : ""} · ${esc(z.sections.slice(0, 3).join(", "))}${z.sections.length > 3 ? "…" : ""}` : "No waterbody changes listed")).join("");
      const crabRegs = (ODFW.crab || []).find(c => c.regs);
      if (crabRegs) body += zoneCard("shellfish", crabRegs, crabRegs.regs, "Crabbing and clamming regulation updates").replace("Shellfish Zone", "Crab & Clam");
    }
  }
  setTimeout(bindReports);
  return `<div class="seg small" id="repView">${views.map(([k, l]) => `<button data-v="${k}" class="${R.view === k ? "on" : ""}">${l}</button>`).join("")}</div>
    <div class="repmeta">Pulled from ODFW ${ageText(ODFW.fetched)}${ODFW.errors && ODFW.errors.length ? " · some zones failed to load" : ""}</div>
    ${body}`;
}

function bindReports() {
  const v = document.getElementById("repView");
  if (v) v.onclick = e => { const k = e.target.dataset?.v; if (!k) return; R.view = k; LS.setItem("repView", k); renderListOnly(true); };
  document.querySelectorAll("details.rep").forEach(d => d.ontoggle = () => {
    const k = d.dataset.z; d.open ? R.open.add(k) : (R.open.delete(k), R.open.delete(k.split(":")[1]));
    LS.setItem("repOpen", JSON.stringify([...R.open]));
  });
}
