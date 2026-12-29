# River Levels

One-page site: Oregon and Washington river levels, Seaside razor clam tides,
Alaska fish counts and ODFW recreation reports. Hosted on GitHub Pages.

## Data sources

| Tab | Source | How it updates |
|---|---|---|
| Rivers | NOAA NWPS, USGS Water Services | Live, read by the browser on every visit |
| Tides | NOAA CO-OPS, station 9440574 | Live, read by the browser on every visit |
| Reports | myodfw.com recreation reports and regulation updates | GitHub Action every 3 hours (`odfw_fetch.py`), then redeploy |
| Fish Counts | ADF&G Fish Counts | Snapshot in `data/adfg_fishcounts_compact.json`, refresh by hand |

ODFW and ADF&G pages cannot be read from a browser on another site, so ODFW is
fetched by the Action. ADF&G also blocks automated requests, so its snapshot is
refreshed manually once a season.

## Setup (one time)

1. Create a **public** repo on GitHub, for example `river-levels`.
2. Push this folder:
   ```
   cd river-levels-site
   git init -b main
   git add .
   git commit -m "River Levels site"
   git remote add origin https://github.com/<you>/river-levels.git
   git push -u origin main
   ```
3. **Settings > Pages**: under *Build and deployment*, set Source = **GitHub Actions**.
4. **Settings > Actions > General > Workflow permissions**: choose *Read and write permissions*. Save.
5. **Actions** tab: open *Refresh and deploy* and click *Run workflow*. When it turns green,
   the job summary shows the site URL.

The site is then at `https://<you>.github.io/river-levels/`. On an iPhone, open it in
Safari, tap Share, then *Add to Home Screen* to use it like an app.

## Editing

Edit files in `src/`, then run `python3 build.py` (or just push; the Action rebuilds).
`index.html` is generated, so don't edit it by hand.

- Rivers: `GAUGES` list in `src/base.html`
- Tides: `src/clams.js` (data) and `src/tides_ui.js` (screen)
- Fish counts: `src/fish.js`
- ODFW reports: `odfw_fetch.py` (fetch) and `src/reports.js` (screen)

## Notes

- GitHub pauses scheduled workflows in public repos after 60 days without repo
  activity. The Action's own commits normally keep it active; if it is ever paused,
  re-enable it in the Actions tab.
- All data is provisional. Check ODA shellfish closures before clamming or crabbing.
