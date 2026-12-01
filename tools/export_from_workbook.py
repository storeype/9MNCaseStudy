"""Export the site's data from the master workbook (v9).

Usage:  python tools/export_from_workbook.py path/to/9MM_Project_Outline_and_Tracker_v9.xlsm
Writes: data/dashboard.json (Step 12 engine, months 1-36, and headline results)
        data/lineage.json   (decision chart: nodes + register check marks + country verdicts)
Reads cached values, so save the workbook in Excel (recalculated) before exporting.
The 7-Eleven toggle data (key "l711": Singapore deltas for listing months 7/13/19/25 at 20/30 cans a store)
comes from variant runs of Step 12 Inputs E71-E74 and is carried over unchanged; rerun it if the base changes.
"""
import json, sys, os, datetime
import openpyxl

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEYS = {"New accounts": "new", "Active accounts": "act", "Volume Q (cans)": "vol", "Contribution (€)": "con",
        "HR (€)": "hr", "Marketing (€)": "mkt", "Account opening N×a (€)": "open", "One-offs (€)": "oneoff",
        "Risk charge (€)": "risk", "Other recurring (€)": "other", "Δ Working capital (€)": "dwc", "Net cash flow (€)": "cf"}
BLOCKS = {"es": 1, "it": 28, "sg": 55}          # first column of each market block on 'Step 12 - Engine' (A, AB, BC)
MONTHS = 36

def num(v):
    try: return round(float(v), 1)
    except (TypeError, ValueError): return 0.0

def export(path):
    wb = openpyxl.load_workbook(path, data_only=True, read_only=False)
    eng = wb["Step 12 - Engine"]
    hdr = {c: eng.cell(3, c).value for c in range(1, eng.max_column + 1)}
    out = {}
    for mk, c0 in BLOCKS.items():
        cols = {KEYS[hdr[c]]: c for c in range(c0, c0 + 26) if hdr.get(c) in KEYS}
        missing = set(KEYS.values()) - set(cols)
        if missing: raise SystemExit(f"{mk}: columns not found on Step 12 - Engine: {sorted(missing)}")
        out[mk] = {k: [num(eng.cell(5 + t, c).value) for t in range(MONTHS)] for k, c in cols.items()}
    pc = next(c for c, h in hdr.items() if h == "Cumulative (€)")
    out["port"] = [round(num(eng.cell(5 + t, pc).value)) for t in range(MONTHS)]
    s = wb["Step 12 - Summary"]
    g = lambda a: s[a].value
    out["summary"] = {
        "payback": [g(f"{c}35") for c in "CDEF"], "roi": [g(f"{c}39") for c in "CDEF"],
        "peak": g("F31"), "capital": g("C62"), "reserve": g("C64"),
        "c12": g("F32"), "c36": g("F34"), "npv10": g("F41")}
    stamp = os.path.basename(path) + " (exported " + datetime.datetime.now().strftime("%d %b %Y %H:%M") + ")"
    out["source"] = stamp
    # keep the 7-Eleven listing scenarios (Singapore deltas from workbook variant runs; not recomputed here)
    try: out["l711"] = json.load(open(os.path.join(ROOT, "data", "dashboard.json"))).get("l711")
    except Exception: pass
    json.dump(out, open(os.path.join(ROOT, "data", "dashboard.json"), "w"), separators=(",", ":"))

    # decision chart: group check marks from the register tabs, verdict lines from the summary
    lin = json.load(open(os.path.join(ROOT, "data", "lineage_nodes.json")))
    def tab(name, keys):
        ws = wb[name]; rows = list(ws.iter_rows(values_only=True)); h = [str(x or "").lower() for x in rows[0]]
        ix = [next(i for i, x in enumerate(h) if x.startswith(k)) for k in keys]
        return {str(r[0]).strip(): [r[i] for i in ix] for r in rows[1:] if r[0]}
    S = tab("Sources", ["checked by", "checker notes"])
    A = {k: v[0] for k, v in tab("Assumptions", ["confirmed"]).items()}
    lin["V"] = {"S": {k: v for k, v in S.items() if v[0] or v[1]}, "A": {k: v for k, v in A.items() if v}}
    lin["VSRC"] = stamp
    pb, roi = out["summary"]["payback"], out["summary"]["roi"]
    fmt = lambda r, p: f"Return {round(r*100)}% · payback {p} mo"
    lin["COUNTRY"]["ES"][2] = fmt(roi[0], pb[0]); lin["COUNTRY"]["IT"][2] = fmt(roi[1], pb[1]); lin["COUNTRY"]["SG"][2] = fmt(roi[2], pb[2])
    lin["ROOT"] = f"Portfolio: return {round(roi[3]*100)}% · payback {pb[3]} mo"
    json.dump(lin, open(os.path.join(ROOT, "data", "lineage.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    print("wrote data/dashboard.json and data/lineage.json from", stamp)

if __name__ == "__main__":
    p = sys.argv[1] if len(sys.argv) > 1 else next((os.path.join(ROOT, "model", f) for f in os.listdir(os.path.join(ROOT, "model")) if f.endswith((".xlsm", ".xlsx"))), None)
    if not p: raise SystemExit("Give the workbook path, or put it in model/")
    export(p)
