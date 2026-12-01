# 9MM international expansion – export gates dashboard

Website for the KEDGE BC1 9MM case (Group 3): Spain, Italy and Singapore launch in July 2027 behind three gates; the plan pays back in month 36 inside the €500k envelope.

- `index.html` – monthly dashboard for the export manager: accounts vs plan against the gate lines, cash vs the envelope, marketing release per market, production run timing, gate calendar
- `lineage.html` – decision chart: every input traced to the per-country verdict, coloured by how far the group has checked it
- `data/` – `dashboard.json` and `lineage.json`, exported from the master workbook; `lineage_nodes.json` holds the chart structure
- `tools/export_from_workbook.py` – rebuilds the data files from the v9 workbook (`pip install openpyxl`)
- `model/` – optional home for the workbook; pushing it there refreshes the data automatically (see model/README.md)
- `downloads/` – report, deck and workbook for download

Live update: both pages read `data/*.json` on load, and each has an **Update from the v9 workbook** button that reads a local copy of the workbook in the browser.

Hosted with GitHub Pages: Settings > Pages > Deploy from a branch > `main` / root.

Team: Luis Daniel Casas Colmenares, Matthieu Roubaud, Srikar Silveru, Peter Storey.
