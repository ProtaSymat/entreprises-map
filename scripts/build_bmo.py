import json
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
        return 0


def main(src, dst, year):
    depts = defaultdict(lambda: {"name": "", "jobs": defaultdict(lambda: [0, 0, 0]), "total": [0, 0, 0], "masked": 0})
    labels = {}
    for row in read_sheet(src, "xl/worksheets/sheet2.xml"):
        code = (row.get("Dept") or "").strip()
        if not code:
            continue
        d = depts[code]
        d["name"] = (row.get("NomDept") or "").strip()
        job = row["Code métier BMO"]
        labels[job] = row["Nom métier BMO"].strip()
        values = [row.get("met"), row.get("xmet"), row.get("smet")]
        if any(v is not None and not str(v).replace(".", "").isdigit() for v in values):
            d["masked"] += 1
        for i, v in enumerate(values):
            n = number(v)
            d["jobs"][job][i] += n
            d["total"][i] += n
    out = {"year": year, "source": "France Travail, enquête Besoins en main-d'œuvre", "departments": {}}
    for code, d in sorted(depts.items()):
        jobs = sorted(d["jobs"].items(), key=lambda kv: -kv[1][0])[:TOP_JOBS]
        out["departments"][code] = {
            "name": d["name"],
            "projects": d["total"][0],
            "difficult": d["total"][1],
            "seasonal": d["total"][2],
            "jobs": [{"label": labels[j], "projects": v[0], "difficult": v[1], "seasonal": v[2]} for j, v in jobs if v[0] > 0],
        }
    with open(dst, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    masked = sum(d["masked"] for d in depts.values())
    print(f"{len(depts)} départements, {masked} lignes avec valeurs masquées -> {dst}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], int(sys.argv[3]))
