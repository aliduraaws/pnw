function visibleGauges() {
  let list = GAUGES.filter(g => g.state === S.tab);
  const q = S.q.trim().toLowerCase();
  if (q) list = list.filter(g => (g.river + " " + g.place).toLowerCase().includes(q));
  return list;
}

// ---------- Navigation (bottom tab bar, like iOS) ----------
const ICONS = {
  rivers: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M3 8c2-1.6 4-1.6 6 0s4 1.6 6 0 4-1.6 6 0"/><path d="M3 13c2-1.6 4-1.6 6 0s4 1.6 6 0 4-1.6 6 0"/><path d="M3 18c2-1.6 4-1.6 6 0s4 1.6 6 0 4-1.6 6 0"/></svg>`,
  fish: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M2.5 12c3-4.5 8-6 12.5-3.5L21 5v14l-6-3.5C10.5 18 5.5 16.5 2.5 12z"/><circle cx="8" cy="11" r="1" fill="currentColor"/></svg>`,
  tides: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M2 15c2.5-3 5-3 7.5 0s5 3 7.5 0 3.5-3 5 0"/><path d="M12 3v7m0 0-3-3m3 3 3-3"/><path d="M2 20h20"/></svg>`,
  reports: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h7M9 8h3"/></svg>`,
  favs: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/></svg>`,
};
const MAIN = [["rivers", "Rivers"], ["fish", "Fish Counts"], ["tides", "Tides"], ["reports", "Reports"], ["favs", "Favorites"]];
const TITLES = { rivers: "River Levels", fish: "Alaska Fish Counts", tides: "Seaside Tides", reports: "ODFW Reports", favs: "Favorites" };
if (!TITLES[S.main]) S.main = "rivers";

function navButtons() {
  return MAIN.map(([k, l]) => `<button data-main="${k}" class="${S.main === k ? "on" : ""}" aria-label="${l}">${ICONS[k]}<span>${l}</span></button>`).join("");
}
// Bottom tab bar on phones; the same menu sits at the top on wide screens and inside preview panes.
function tabbarHTML() { return `<nav class="tabbar" id="tabbar">${navButtons()}</nav>`; }
function topnavHTML() { return `<nav class="topnav" id="topnav">${navButtons()}</nav>`; }
function bindTabbar() {
  ["tabbar", "topnav"].forEach(id => { const bar = document.getElementById(id); if (bar) bar.onclick = onNav; });
}
function onNav(e) {
  {
    const b = e.target.closest("button"); if (!b) return;
    const k = b.dataset.main;
    if (location.hash) { S.main = k; localStorage.setItem("main", k); location.hash = ""; return; }
    if (k === S.main) { window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    S.main = k; S.q = ""; localStorage.setItem("main", k);
    renderList(); window.scrollTo(0, 0);
  }
}

function emptyHTML(icon, title, body) {
  return `<div class="empty fade"><div class="big">${icon}</div><h3>${title}</h3>${body ? `<div>${body}</div>` : ""}</div>`;
}
function favsHTML() {
  const rivers = GAUGES.filter(g => S.favs.has(g.id)), fish = FISH.filter(f => S.favs.has(f.id));
  if (!rivers.length && !fish.length) return emptyHTML("☆", "No favorites yet", "Tap the star on any river or fish count to pin it here.");
  return (rivers.length ? `<div class="sect">Rivers</div>` + rivers.map(rowHTML).join("") : "")
    + (fish.length ? `<div class="sect">Fish counts</div>` + fish.map(fishRowHTML).join("") : "");
}
function listBodyHTML() {
  if (S.main === "tides") return clamHTML();
  if (S.main === "fish") return fishListHTML();
  if (S.main === "reports") return reportsHTML();
  if (S.main === "favs") return favsHTML();
  const list = visibleGauges();
  if (!list.length) return emptyHTML("⌕", "No matching rivers", "");
  return list.map(rowHTML).join("");
}
function footerHTML() {
  if (S.main === "fish") return `Counts from the Alaska Department of Fish and Game, through the 2026 season.`;
  if (S.main === "tides") return "";
  if (S.main === "reports") return `Oregon Department of Fish and Wildlife recreation reports and regulation updates.`;
  if (S.main === "favs" && !GAUGES.some(g => S.favs.has(g.id))) return "";
  return `${S.updated ? "Updated " + ago(S.updated) + " · " : ""}<button id="refresh">${S.loading ? "Refreshing…" : "Refresh"}</button><br>
    Provisional data from NOAA and USGS.`;
}
function renderList() {
  document.title = TITLES[S.main];
  const searchable = S.main === "rivers" || S.main === "fish";
  app.innerHTML = `
    ${topnavHTML()}
    <h1>${TITLES[S.main]}</h1>
    ${searchable ? `<label class="search"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input id="q" placeholder="${S.main === "fish" ? "Search rivers or species" : "Search rivers"}" value="${esc(S.q)}" autocomplete="off"></label>` : ""}
    ${S.main === "rivers" ? `<div class="seg" id="tabs">${[["OR", "Oregon"], ["WA", "Washington"]].map(([k, l]) =>
      `<button data-k="${k}" class="${S.tab === k ? "on" : ""}">${l}</button>`).join("")}</div>` : ""}
    <div class="list" id="list">${listBodyHTML()}</div>
    <div class="footer" id="footer">${footerHTML()}</div>
    ${tabbarHTML()}`;
  const q = document.getElementById("q");
  if (q) q.oninput = () => { S.q = q.value; renderListOnly(); };
  const tabs = document.getElementById("tabs");
  if (tabs) tabs.onclick = e => {
    const k = e.target.dataset?.k; if (!k) return;
    S.tab = k; localStorage.setItem("tab", k);
    tabs.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.k === k));
    renderListOnly(true);
  };
  bindTabbar();
  bindFooter();
  if (S.main === "tides") bindClams();
}
function renderListOnly(animate) {
  const el = document.getElementById("list"); if (!el) return;
  el.innerHTML = listBodyHTML();
  if (animate) { el.classList.remove("fade"); void el.offsetWidth; el.classList.add("fade"); }
  if (S.main === "tides") bindClams();
  const f = document.getElementById("footer"); if (f) { f.innerHTML = footerHTML(); bindFooter(); }
}
function bindFooter() { const b = document.getElementById("refresh"); if (b) b.onclick = () => refresh(); }

