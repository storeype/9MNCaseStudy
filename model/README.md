# model/

Put the master workbook here (`9MM_Project_Outline_and_Tracker_v9.xlsm`) to have GitHub refresh the site automatically:
pushing a new copy runs `.github/workflows/update-data.yml`, which reads the workbook and rewrites `data/dashboard.json` and `data/lineage.json`.

Save the workbook in Excel first (so its values are recalculated). If the repository is public, the workbook becomes public too —
in that case run `python tools/export_from_workbook.py <path to workbook>` on your own machine and commit only the two JSON files,
or use the "Update from the v9 workbook" buttons on the pages, which read a local copy in the browser and upload nothing.
