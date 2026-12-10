import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/common/Field";
import { cariLoincFn } from "@/lib/server-fns";
import { jenisKode } from "@/lib/loinc";

const LABEL_PH = {
  "Permintaan & Hasil": "Permintaan & hasil",
  Permintaan: "Hanya permintaan",
  Hasil: "Hanya hasil",
};

/** Status singkat kode yang sedang terisi. */
export function StatusKodeLoinc({ kode }) {
  const jenis = jenisKode(kode);
  if (!jenis) return null;
  const gaya = {
    loinc: "border-emerald-200 bg-emerald-50 text-emerald-700",
    kemkes: "border-sky-200 bg-sky-50 text-sky-700",
    salah: "border-red-300 bg-red-50 text-red-700",
  }[jenis];
  const teks = {
    loinc: "Kode LOINC valid",
    kemkes: "Kode nasional Kemenkes",
    salah: "Kode tidak valid — pilih dari daftar",
  }[jenis];
  return (
    <span className={`inline-block rounded border px-1.5 py-0.5 text-[11px] font-semibold ${gaya}`}>
      {teks}
    </span>
  );
}

/**
 * Cari kode dari daftar LOINC Laboratorium Kemenkes (SATUSEHAT) lalu isi kode & nama LOINC tes.
 */
export function PilihLoinc({ namaTes, spesimen, satuan, onPilih }) {
  const cari = useServerFn(cariLoincFn);
  const [buka, setBuka] = useState(false);
  const [q, setQ] = useState("");
  const [memuat, setMemuat] = useState(false);
  const [hasil, setHasil] = useState({ hasil: [], total: 0 });

  useEffect(() => {
    if (!buka) return undefined;
    const kata = q.trim();
    if (kata.length < 2) {
      setHasil({ hasil: [], total: 0 });
      return undefined;
    }
    let hidup = true;
    setMemuat(true);
    const t = setTimeout(() => {
      cari({ data: { q: kata, spesimen: spesimen || "", satuan: satuan || "" } })
        .then((r) => hidup && setHasil(r || { hasil: [], total: 0 }))
        .catch(() => hidup && setHasil({ hasil: [], total: 0 }))
        .finally(() => hidup && setMemuat(false));
    }, 250);
    return () => {
      hidup = false;
      clearTimeout(t);
    };
  }, [buka, q, spesimen, satuan, cari]);

  if (!buka) {
    return (
      <Button
        type="button"
        variant="outline"
        className="h-9 gap-1.5 text-[12.5px]"
        onClick={() => {
          setQ(namaTes || "");
          setBuka(true);
        }}
      >
        <Search className="h-3.5 w-3.5" />
        Cari di daftar LOINC Kemenkes
      </Button>
    );
  }

  return (
    <div className="space-y-2 rounded border border-border bg-card p-2.5">
      <div className="flex items-center gap-2">
        <span className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            autoFocus
            value={q}
            className="pl-8"
            placeholder="Nama tes, mis. glukosa, hemoglobin"
            onChange={(e) => setQ(e.target.value)}
          />
        </span>
        <button
          type="button"
          aria-label="Tutup pencarian LOINC"
          onClick={() => setBuka(false)}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded border border-border hover:bg-muted"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="text-[11px] text-muted-foreground">
        {memuat ? (
          <span className="inline-flex items-center gap-1">
            <Loader2 className="h-3 w-3 animate-spin" /> Mencari…
          </span>
        ) : q.trim().length < 2 ? (
          "Ketik minimal 2 huruf."
        ) : hasil.total ? (
          `${hasil.total} cocok${hasil.total > hasil.hasil.length ? `, ditampilkan ${hasil.hasil.length} teratas` : ""} — urutan teratas paling mirip spesimen & satuan tes ini.`
        ) : (
          "Tidak ditemukan. Coba kata lain (bisa bahasa Inggris), mis. glucose, cholesterol."
        )}
      </p>

      {hasil.hasil.length ? (
        <ul className="max-h-80 divide-y divide-border overflow-y-auto rounded border border-border">
          {hasil.hasil.map((r, i) => (
            <li key={`${r.code}-${i}`}>
              <button
                type="button"
                onClick={() => {
                  onPilih?.(r);
                  setBuka(false);
                }}
                className="w-full px-2.5 py-2 text-left hover:bg-accent"
              >
                <span className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <span className="text-[13px] font-semibold">{r.nama}</span>
                  <span className="tnum text-[12px] font-bold text-primary">{r.code}</span>
                </span>
                <span className="block break-words text-[11.5px] text-foreground/80">
                  {r.display}
                </span>
                <span className="mt-0.5 flex flex-wrap gap-1 text-[10.5px]">
                  {[r.spesimen, r.satuan, r.metode, r.kategori].filter(Boolean).map((x, j) => (
                    <span key={j} className="rounded bg-muted px-1 py-px text-muted-foreground">
                      {x}
                    </span>
                  ))}
                  {r.ph && r.ph !== "Permintaan & Hasil" ? (
                    <span className="rounded bg-amber-100 px-1 py-px font-semibold text-amber-800">
                      {LABEL_PH[r.ph] || r.ph}
                    </span>
                  ) : null}
                  {r.jenis === "kemkes" ? (
                    <span className="rounded bg-sky-100 px-1 py-px font-semibold text-sky-800">
                      Kode Kemenkes
                    </span>
                  ) : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <p className="text-[10px] leading-snug text-muted-foreground">
        Sumber: LOINC Laboratorium SATUSEHAT Kemenkes (v1.2). Berisi konten dari LOINC® (loinc.org),
        © Regenstrief Institute, Inc., lisensi loinc.org/license.
      </p>
    </div>
  );
}
