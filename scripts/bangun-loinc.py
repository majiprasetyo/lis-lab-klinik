# Bangun src/data/loinc-lab.json dari lampiran LOINC Laboratorium SATUSEHAT (Kemenkes).
# Unduh 4 berkas xlsx dari https://satusehat.kemkes.go.id/platform/docs/id/terminology/loinc/laboratory/
# (Patologi Klinik bagian 2, Mikrobiologi Klinik, Parasitologi Klinik, Patologi Anatomi) ke satu folder:
#   python3 scripts/bangun-loinc.py <folder-xlsx> src/data/loinc-lab.json
import sys, json, re, datetime, openpyxl, collections

def cek(c):
    """Cek digit LOINC (Mod 10)."""
    m = re.match(r"^(\d{1,7})-(\d)$", c)
    if not m: return None
    s = m.group(1)[::-1]
    odd = s[0::2][::-1]; even = s[1::2][::-1]
    n = str(int(odd) * 2) + even
    tot = sum(int(x) for x in n)
    return (10 - tot % 10) % 10 == int(m.group(2))
d = sys.argv[1]
def kode(v):
    if isinstance(v, datetime.datetime): return f"{v.year}-{v.month}"
    s = str(v or "").strip()
    m = re.match(r"^(\d{4})-(\d{2})-01 00:00:00$", s)
    if m: return f"{int(m.group(1))}-{int(m.group(2))}"
    return s
def t(v):
    if v is None: return ""
    return re.sub(r"\s+", " ", str(v)).strip()
SUMBER = [
  ("lampiran-patologi-klinik-bag-2.xlsx", "Example LOINC Terminology (User", "Patologi Klinik"),
  ("lampiran-mikrobiologi-klinik.xlsx", "Example LOINC Terminology User", "Mikrobiologi Klinik"),
  ("lampiran-parasitologi-klinik.xlsx", "LOINC Terminology", "Parasitologi Klinik"),
  ("lampiran-patologi-anatomi.xlsx", "Example LOINC Terminology User", "Patologi Anatomi"),
]
out, lihat, pola = [], set(), collections.Counter()
for f, prefix, bidang in SUMBER:
    wb = openpyxl.load_workbook(f"{d}/{f}", read_only=True, data_only=True)
    ws = next(w for w in wb.worksheets if w.title.strip().startswith(prefix.strip()))
    rows = list(ws.iter_rows(values_only=True))
    head = [t(h).lower() for h in rows[0]]
    for r in rows[1:]:
        r = list(r) + [None]*20
        if bidang == "Patologi Anatomi":
            rec = dict(kategori=t(r[1]), spesimen=t(r[2]), nama=t(r[3]), ph=t(r[4]), tipe=t(r[5]), satuan="", metode="", code=kode(r[6]), display=t(r[7]))
        else:
            rec = dict(kategori=t(r[1]), nama=t(r[2]), ph=t(r[3]), spesimen=t(r[4]), tipe=t(r[5]), satuan=t(r[6]), metode=t(r[7]), code=kode(r[8]), display=t(r[9]))
        if not rec["code"] or not rec["nama"] or rec["code"] in ("-",): continue
        if re.match(r"^\d+-\d+$", rec["code"]) and not cek(rec["code"]): continue  # kode rusak (Excel)
        if rec["ph"] == "Pemeriksaan & Hasil": rec["ph"] = "Permintaan & Hasil"
        rec["bidang"] = bidang
        k = tuple(rec.values())
        if k in lihat: continue
        lihat.add(k)
        pola[re.sub(r"\d", "9", rec["code"])] += 1
        out.append(rec)
print(len(out), file=sys.stderr)
print(pola.most_common(25), file=sys.stderr)
json.dump(out, open(sys.argv[2], "w"), ensure_ascii=False, separators=(",", ":"))
