# Nirmal District — Delimitation & Electoral Baseline Dashboard

A client-ready React + TypeScript dashboard for Nirmal District, Telangana, built from the supplied 2011 Census workbook, Form 20 workbook, voter-roll extract, and Telangana district/mandal shapefiles.

The dashboard anchors the district's **19 mandals** and **3 Assembly Constituencies** — Khanapur (ST), Nirmal, and Mudhole — all under the **Adilabad Parliamentary Constituency**. All demographic figures are the **2011 Census baseline used for 2026 delimitation analysis**, not 2026 population projections.

**Live dashboard:** https://vinaygoud0708-ai.github.io/nirmal-delimitation-dashboard/

![Dashboard stack](https://img.shields.io/badge/React-19-0b1220) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-0b1220) ![Vite](https://img.shields.io/badge/Vite-6-0b1220) ![MapLibre](https://img.shields.io/badge/MapLibre-GL-0b1220) ![Tailwind](https://img.shields.io/badge/Tailwind-3-0b1220)

---

## Quick start

```bash
pnpm install
pnpm dev          # http://localhost:5173
pnpm build        # production bundle in dist/
pnpm preview      # serve the production build
```

A prebuilt `dist/` is included for direct review. The basemaps use CARTO's light street tiles and Esri World Imagery — neither requires an API key.

### Environment note

Some Android shared-storage mounts do not allow symlinks, which prevents `node_modules/.bin` creation. If `pnpm install` fails with `EACCES` on a symlink, install and build in an app-private directory and copy `dist/` back to the project. The source tree itself is standard Vite.

---

## What is in the dashboard

- **KPI strip** — total 2011 population, SC population/%, ST population/%, Form 20 total electors, votes polled/turnout, and urban share. Values scope dynamically to the district, selected AC, or multi-mandal sandbox.
- **Interactive MapLibre map** — light street basemap plus satellite toggle, no API keys. Mandal fills and 1.5 px `#1e293b` borders, 3 px AC borders, 4 px district boundary, AC labels at default zoom, all 19 mandal labels on zoom, gold selection highlight.
- **Full-screen map mode** — enter from the map controls or press `Escape` to exit; active selection, filters, basemap, and layer toggles are preserved. Entering full screen frames all selected mandals or villages, and a **Fit selection** control re-frames them at any time.
- **Village boundaries and individual village selection** — switch the selection granularity to Village, then click any village polygon or pick it from the searchable list. 426 Census village/town rows are retained; 443 village-area polygons are drawn (417 matched villages, plus forest, project, urban and other unmatched areas). Selected villages are highlighted in gold exactly like mandals.
- **Hover preview** — mandal or village name, parent constituency/mandal, 2011 population, SC %, ST %, urban share (mandals) or area type (villages).
- **Click-to-inspect** — right-hand inspector with gender, SC, ST, SC+ST, urban/rural, delimitation context, polling-station coverage, Form 20 summary, and explicit natural-coverage notes.
- **Searchable mandal/village checkboxes + map multi-click** — build a combined sandbox and clear it in one action.
- **Probable-constituency profile** — a live sandbox card with SC, ST, urban, and Muslim rings, a mandal-proportional mosaic, district share, and a representative urban/rural classification. It is explicitly a sandbox, not an official constituency.
- **Multi-mandal Form 20 detail** — every selected mandal's Form 20 rows and 2023/2024 shares stay visible side by side, with the parent AC official totals shown separately.
- **Synced filters** — AC filter scopes the map, KPIs, inspector, and both data tables; layer switches hide/show admin layers.
- **Three data tabs**
  1. **Constituency × mandal crosswalk** — all 24 Form 20 units, including 4 cross-district units and the Narsapur_G overlap, retained and flagged.
  2. **Polling-station explorer** — 307 voter-roll parts, 219,763 electors, searchable and paginated, with no invented booth votes.
  3. **Reconciliation & audit log** — 22 checks (14 pass / 8 warnings / 0 fail), 9 methodology flags, field availability, source inventory with SHA-256 hashes, and methodology notes.
- **One-click CSV export** — selected/filtered mandals or villages, Form 20 crosswalk, polling stations, or audit checks. Raw values are exported without Indian digit grouping.

---

## Verified baseline

| Metric | Value | Source |
|---|---:|---|
| District population (2011) | **709,418** | Mandal Censes + 426 Nirmal village rows |
| SC population | **108,085** (15.24%) | Mandal Censes |
| ST population | **80,576** (11.36%) | Mandal Censes |
| SC + ST population | **188,661** (26.59%) | Mandal Censes |
| Muslim population | **99,600** (14.04%) | Muslim Data sheet; district total exact |
| Urban population | **151,682** (21.38%) | Villege Wise data |
| Rural population | **557,736** (78.62%) | Villege Wise data |
| 2023 Form 20 electors (district) | **724,319** | Official ECI 2023 supplement |
| 2023 votes polled | **573,372** (79.16%) | Official ECI 2023 supplement |
| 2024 final electors (district) | **738,388** | CEO Telangana HoP-2024 final roll |
| Polling-station roll extract | **219,763 electors / 307 parts** | Master workbook (8 Nirmal AC mandals) |

### Assembly Constituencies

| AC | Mandals | 2011 population | 2023 electors | Votes polled | Turnout | 2023 winner |
|---|---:|---:|---:|---:|---:|---|
| Khanapur (ST) | 4 | 114,687 | 220,942 | 174,239 | 78.86% | Vedma Bhojju (INC) |
| Nirmal | 8 | 304,014 | 253,551 | 196,931 | 77.67% | Alleti Maheshwar Reddy (BJP) |
| Mudhole | 7 | 290,717 | 249,826 | 202,202 | 80.94% | Ram Rao Pawar (BJP) |

The three AC populations sum exactly to 709,418. The 2023 AC electors and votes polled sum exactly to the district totals.

---

## Data pipeline

`scripts/build-data.py` is the reproducible source of every generated JSON and GeoJSON artifact.

```bash
python3 -m pip install openpyxl pyshp
pnpm data            # rebuild src/data/*
pnpm data:check      # validate the committed bundle without re-reading sources
```

Requirements:

- Python 3.10+ with `openpyxl` and `pyshp`
- `mapshaper` available on `PATH`, in project `node_modules`, or at the documented global fallback

The script:

1. Opens every supplied workbook read-only.
2. Parses the 19-mandal Census master, 426 Nirmal village rows, 3 urban towns, 24 Form 20 units, and the 307-part voter-roll extract.
3. Reconciles Census master totals against village-row totals, SC/ST/SC+ST, urban + rural, AC sums, Form 20 share sums, and voter-roll elector counts.
4. Reprojects the Nirmal mandal and district shapefiles from **WGS 1984 UTM Zone 44N** to **EPSG:4326** with full precision.
5. Dissolves the 19 mandals into 3 AC polygons with mapshaper's topology-aware engine, preserving shared edges.
6. Enforces RFC 7946 ring winding and writes all outputs deterministically.
7. Emits `src/data/reconciliation-report.json` with row counts, totals, checks, flags, unmatched rows, field availability, source hashes, and methodology.

### Generated outputs

```
src/data/
  canonical-mapping.json          # canonical names, aliases, AC hierarchy, flag rules
  nirmal-data.json                # district, ACs, 19 mandals, 426 villages, 24 Form 20 rows, 307 booths, towns
  reconciliation-report.json      # machine-readable audit report
  geo/mandals.geojson             # 19 WGS84 mandal polygons
  geo/constituencies.geojson      # 3 topology-aware dissolved AC polygons
  geo/district.geojson            # 1 district outer boundary
  geo/villages.geojson            # 443 simplified village-area polygons
  geo/forests.geojson             # empty + status "not-supplied"
  geo/rivers.geojson              # empty + status "not-supplied"
```

---

## Data decisions and known gaps

These are deliberately surfaced in the UI and audit log rather than hidden or estimated.

- **2011 is a baseline, not a projection.** No 2026 population figures are inferred.
- **Urban towns are separate reference records.** Bhainsa (M), Nirmal (M), and Thimmapur (CT) are shown separately and are already represented in village totals; they are never added twice.
- **Form 20 absolute totals are supplemented.** The supplied workbook contains vote shares only. Electors, votes polled, turnout, winners, and party vote counts come from the official ECI 2023 detailed results and are labelled in the KPI strip, inspector, and audit.
- **Cross-district Form 20 units.** Inderavelly (Adilabad), Jannaram (Mancherial), Sirikonda (Adilabad), and Utnur (Adilabad) appear in the Khanapur (ST) block. They remain in the crosswalk but are excluded from Nirmal population and AC aggregates.
- **Narsapur_G overlap.** The unit appears in both the Mudhole and Nirmal Form 20 blocks. Both rows are retained and flagged; no synthetic split population is created.
- **Narsapur_G in the Nirmal block is canonical `narsapur-g`.** The duplicate Mudhole row is an overlap, not a second mandal.
- **No mandal-level total male/female.** SC and ST male/female exist for every mandal. District total male/female is supplemented at district level only (346,734 male / 362,684 female), never pushed down to mandals.
- **No booth-level Form 20 votes.** The Master workbook is a voter-roll extract for 8 Nirmal AC mandals. Booth electors are shown; booth votes are not.
- **No forest or river vector data.** Only administrative shapefiles were supplied. The forest and river layers ship empty, their switches are disabled, and spatial coverage is marked unavailable rather than fabricated.
- **2024 workbook column is unlabelled.** The workbook calls the second share block “2024” without specifying Assembly or Parliamentary. The UI keeps the neutral “2024 workbook shares” label.
- **Muslim population is modelled below district level.** The sheet publishes 13 pre-split Census mandals. District total (99,600) is exact; current-mandal values are allocated in proportion to the 2011 population each current mandal contributes to each legacy unit, then flagged `modelled` in the UI, CSV, and audit log.
- **Village boundaries are supplemented, not official survey geometry.** `scripts/sources/telangana-village-boundaries-nirmal.geojson.xz` is derived from [gggodhwani/telangana_boundaries](https://github.com/gggodhwani/telangana_boundaries) (MIT), a community-mapped set of Census 2011 village polygons. 413 rows match exactly, 4 match through explicit spelling aliases (`Nandapahad`, `Manjlapur (R)`, `Venkatapur (R)`, `Potapalle (K)`), 6 rural rows have no polygon, and the 3 urban town rows (Bhainsa M, Nirmal M, Thimmapur CT) have no village polygon. Unmatched rows are listed and disabled; no polygon is invented, split or reassigned. Forest/project/urban polygons are drawn as boundaries but are not selectable villages.
- **Narsapur (G) spans two ACs.** Village rows place 10,802 people in Mudhole AC while the mandal is mapped to Nirmal AC, so mandal-based AC totals differ from village-row AC sums at that boundary (the district total is exact). The audit flags this, and the village inspector keeps the village AC while labelling Form 20 as the parent mandal's published block.
- **Village-level Form 20 and Muslim figures are unavailable.** Both are published at mandal level. Selecting villages shows the parent-mandal Form 20 shares and the parent AC official totals, clearly labelled; Muslim is shown as unavailable for village selections rather than allocated.
- **Share aggregation is blocked.** Form 20 vote shares are shown per selected mandal and are never combined, because mandal-level vote counts are unavailable; averaging shares would be invalid.

Full detail is in `src/data/reconciliation-report.json` and the **Reconciliation & audit** tab.

---

## Project structure

```
nirmal-delimitation-dashboard/
├── index.html
├── package.json
├── vite.config.ts
├── tailwind.config.ts
├── tsconfig*.json
├── public/favicon.svg
├── scripts/
│   ├── build-data.py
│   ├── sources/telangana-village-boundaries-nirmal.geojson.xz
│   ├── canonical-mapping.json
│   └── supplemental-eci.json
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── index.css
│   ├── types.ts
│   ├── components/
│   │   ├── Header.tsx
│   │   ├── KpiStrip.tsx
│   │   ├── FilterPanel.tsx
│   │   ├── MapView.tsx
│   │   ├── Inspector.tsx
│   │   ├── DataTabs.tsx
│   │   ├── ui.tsx
│   │   └── tabs/
│   │       ├── CrosswalkTab.tsx
│   │       ├── BoothTab.tsx
│   │       └── AuditTab.tsx
│   ├── lib/
│   │   ├── aggregate.ts
│   │   ├── csv.ts
│   │   ├── data.ts
│   │   └── format.ts
│   └── data/
│       ├── canonical-mapping.json
│       ├── nirmal-data.json
│       ├── reconciliation-report.json
│       └── geo/*.geojson
└── dist/                        # production build (generated)
```

---

## Map implementation notes

- Basemaps: CARTO light raster (`basemaps.cartocdn.com/light_all`) and Esri World Imagery (`server.arcgisonline.com/.../World_Imagery`), no key required.
- Data layers are added in the required order: forests → rivers → mandal fills → hover/selection → mandal borders → AC borders → district boundary.
- Forest style: `#15803d` at 25% opacity with a dashed border. River/waterbody style: `#0284c7`.
- AC polygons are dissolved from mandals, so shared borders cannot produce gaps or slivers.
- Labels are DOM markers rather than symbol-layer glyphs, avoiding external font/glyph dependencies. Villages are intentionally absent.
- Selection is a multi-select toggle. The inspector shows a single mandal, a combined sandbox, an AC, or the district.

---

## Deployment

The dashboard is deployed to GitHub Pages by `.github/workflows/deploy-pages.yml`. Every push to `main` installs dependencies, rebuilds `dist/`, uploads the artifact, and deploys it.

The production build uses relative asset paths (`base: './'`), so it also works from any static host or a GitHub Pages subpath:

```bash
pnpm build
# upload dist/ (or configure GitHub Pages to publish it)
```

No server-side runtime is required.

---

## Sources

- **Census of India 2011** — Nirmal mandal master, village-wise data, urban towns.
- **Election Commission of India** — 2023 Telangana Legislative Assembly detailed results (official AC electors, votes polled, turnout, winners).
- **Chief Electoral Officer, Telangana** — HoP-2024 final electors summary.
- **Telangana district/mandal shapefiles** — UTM 44N source geometry, reprojected to WGS84.
- **Basemaps** — CARTO and Esri World Imagery.

Source data remains subject to the original government terms. The dashboard is an analytical baseline, not an official delimitation order.
