import json
import os
import sys
import zipfile
import xml.etree.ElementTree as ET
from collections import defaultdict

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
TOP_JOBS = 12


def read_sheet(path, sheet):
    z = zipfile.ZipFile(path)
    shared = [
        "".join(t.text or "" for t in si.iter(NS + "t"))
        for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall(NS + "si")
    ]
    header = None
    for _, el in ET.iterparse(z.open(sheet)):
        if el.tag != NS + "row":
            continue
        values = []
        for c in el.findall(NS + "c"):
            v = c.find(NS + "v")
            val = v.text if v is not None else None
            if c.get("t") == "s" and val is not None:
                val = shared[int(val)]
            values.append(val)
        el.clear()
        if header is None:
            header = values
            continue
        yield dict(zip(header, values))


def number(v):
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return None


def new_area():
    return {"name": "", "jobs": defaultdict(lambda: [0, 0, 0]), "total": [0, 0, 0], "masked": 0}


def add(area, job, values):
    for i, v in enumerate(values):
        n = number(v)
        if n is None:
            if i == 0:
                area["masked"] += 1
            continue
        area["jobs"][job][i] += n
        area["total"][i] += n


def export(area, labels):
    jobs = sorted(area["jobs"].items(), key=lambda kv: -kv[1][0])[:TOP_JOBS]
    return {
        "name": area["name"],
        "projects": area["total"][0],
        "difficult": area["total"][1],
        "seasonal": area["total"][2],
        "masked": area["masked"],
        "jobs": [{"label": labels[j], "projects": v[0], "difficult": v[1], "seasonal": v[2]} for j, v in jobs if v[0] > 0],
    }


def main(bmo_path, bassins_path, out_dir, year):
    bassin_col = f"BE{str(year)[2:]}"
    bassins = defaultdict(new_area)
    depts = defaultdict(new_area)
    labels = {}
    for row in read_sheet(bmo_path, "xl/worksheets/sheet2.xml"):
        dept = (row.get("Dept") or "").strip()
        code = (row.get(bassin_col) or "").strip()
        if not dept or not code:
            continue
        job = row["Code métier BMO"]
        labels[job] = row["Nom métier BMO"].strip()
        values = [row.get("met"), row.get("xmet"), row.get("smet")]
        bassins[code]["name"] = (row.get(f"NOM{bassin_col}") or "").strip()
        depts[dept]["name"] = (row.get("NomDept") or "").strip()
        add(bassins[code], job, values)
        add(depts[dept], job, values)

    communes = defaultdict(dict)
    for row in read_sheet(bassins_path, "xl/worksheets/sheet1.xml"):
        commune = (row.get("code_commune") or "").strip()
        bassin = (row.get(f"code_bassin_{year}") or "").strip()
        if commune and bassin in bassins:
            dept = commune[:3] if commune.startswith("97") else commune[:2]
            communes[dept][commune] = bassin

    os.makedirs(out_dir, exist_ok=True)
    for dept, area in depts.items():
        used = sorted(set(communes[dept].values()))
        payload = {
            "year": year,
            "department": {"code": dept, **export(area, labels)},
            "bassins": {b: export(bassins[b], labels) for b in used},
            "communes": communes[dept],
        }
        with open(os.path.join(out_dir, f"{dept}.json"), "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    mapped = sum(len(c) for c in communes.values())
    masked = sum(b["masked"] for b in bassins.values())
    print(f"{len(depts)} départements, {len(bassins)} bassins, {mapped} communes, {masked} métiers masqués -> {out_dir}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]))
