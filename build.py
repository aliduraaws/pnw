"""Builds index.html from the river base page plus the tides and fish-count modules."""
import json
import pathlib

here = pathlib.Path(__file__).parent
src = here / "src"
s = (src / "base.html").read_text()


def rep(old, new):
    global s
    assert old in s, "missing anchor: " + old[:70]
    s = s.replace(old, new, 1)


def between(start, end, new):
    global s
    i, j = s.index(start), s.index(end)
    s = s[:i] + new + s[j:]


# CSS
rep("  text { font-family:", (src / "clams.css").read_text() + (src / "extra.css").read_text() + "  text { font-family:")

# State: main section plus legacy tab values
rep('  tab: localStorage.getItem("tab") || "OR",',
    '  tab: ["OR", "WA"].includes(localStorage.getItem("tab")) ? localStorage.getItem("tab") : "OR",\n'
    '  main: localStorage.getItem("main") || ({ FAV: "favs", CLAM: "tides" }[localStorage.getItem("tab")] || "rivers"),')

# River refresh should only repaint river lists
s = s.replace("    if (!S.detail) renderListOnly();\n  }));", '    if (!S.detail && (S.main === "rivers" || S.main === "favs")) renderListOnly();\n  }));', 1)
s = s.replace("  localStorage.setItem(\"updated\", S.updated);\n  if (!S.detail) renderListOnly();",
              "  localStorage.setItem(\"updated\", S.updated);\n  if (!S.detail && S.main !== \"tides\") renderListOnly();", 1)

# List view and navigation
between("function visibleGauges() {", "// ---------- Detail view ----------", (src / "nav.js").read_text())

# Tides and fish modules
clams = (src / "clams.js").read_text()
clams_core = clams[:clams.index("function clamHTML()")]
data = json.loads((here / "data" / "adfg_fishcounts_compact.json").read_text())
fish = (src / "fish.js").read_text().replace("__FISHDATA__", json.dumps(data, separators=(",", ":")))
odfw_path = here / "data" / "odfw.json"
odfw = odfw_path.read_text() if odfw_path.exists() else "null"
reports = (src / "reports.js").read_text().replace("__ODFWDATA__", odfw.replace("</", "<\\/"))
modules = clams_core + (src / "tides_ui.js").read_text() + "\n" + fish + "\n" + reports + "\n"

router = r'''// ---------- Router ----------
// Detail pages keep the tab bar, like an iOS tab app.
const _renderDetail = renderDetail, _renderFish = renderFish;
renderDetail = function () { _renderDetail(); app.insertAdjacentHTML("afterbegin", topnavHTML()); app.insertAdjacentHTML("beforeend", tabbarHTML()); bindTabbar(); };
renderFish = function () { _renderFish(); app.insertAdjacentHTML("afterbegin", topnavHTML()); app.insertAdjacentHTML("beforeend", tabbarHTML()); bindTabbar(); };
function render() { S.detail ? (S.detail.fish ? renderFish() : renderDetail()) : renderList(); }
function route() {
  const r = location.hash.match(/^#\/river\/(.+)$/), f = location.hash.match(/^#\/fish\/(.+)$/);
  if (r) openDetail(decodeURIComponent(r[1]));
  else if (f) openFish(decodeURIComponent(f[1]));
  else { S.detail = null; renderList(); }
}
window.addEventListener("hashchange", route);
let rz; window.addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => {
  if (S.detail?.fish) renderFish(); else if (S.detail?.series) renderDetail(); else if (S.main === "tides") renderListOnly();
}, 150); });
'''
between("// ---------- Router ----------", 'document.addEventListener("visibilitychange"', modules + router)

rep("<title>River Levels</title>", '<title>River Levels</title>\n<link rel="manifest" href="manifest.webmanifest">\n<link rel="apple-touch-icon" href="icon.png">\n<link rel="icon" href="icon.png">')

# Always open on Rivers instead of the last section used.
rep('  main: localStorage.getItem("main") || ({ FAV: "favs", CLAM: "tides" }[localStorage.getItem("tab")] || "rivers"),',
    '  main: "rivers",')

# Storage that still works where the browser blocks localStorage (file previews, sandboxed viewers).
s = s.replace("localStorage.", "LS.")
rep('"use strict";', '''"use strict";
const LS = (() => {
  try { localStorage.setItem("__t", "1"); localStorage.removeItem("__t"); return localStorage; }
  catch { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; }
})();
// Embedded in another page (a preview pane): show the section menu at the top, where it stays visible.
const EMBEDDED = (() => { try { return window.self !== window.top; } catch { return true; } })();
if (EMBEDDED) document.documentElement.classList.add("embedded");''')

(here / "index.html").write_text(s)
print("built", len(s), "bytes")
