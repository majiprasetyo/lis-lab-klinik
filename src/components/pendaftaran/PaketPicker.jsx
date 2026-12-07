import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/common/Field";
import { rupiah } from "@/lib/format";

/** Pilih paket pemeriksaan; seluruh tes di dalam paket ikut ditambahkan ke order. */
export function PaketPicker({ paket = [], loading, selected, onToggle }) {
  const [q, setQ] = useState("");

  const daftar = useMemo(() => {
    const kata = q.trim().toLowerCase();
    return paket.filter(
      (p) =>
        !kata ||
        [p.kode, p.nama, p.bagian, p.kode_elabkesda].some((v) =>
          String(v || "").toLowerCase().includes(kata)
        )
    );
  }, [paket, q]);

  const terpilih = Object.keys(selected).length;

  if (!loading && !paket.length) {
    return (
      <p className="rounded border border-dashed border-border px-2 py-2 text-[12px] text-muted-foreground">
        Belum ada paket aktif. Tambahkan paket di menu Paket Pemeriksaan.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-7"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari paket pemeriksaan…"
          />
        </label>
        <span className="shrink-0 rounded border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-800">
          {terpilih} paket
        </span>
      </div>

      <div className="max-h-[220px] space-y-1 overflow-y-auto rounded border border-border bg-card p-1.5">
        {daftar.map((p) => {
          const kunci = p.kode || p.id;
          const aktif = !!selected[kunci];
          const isi = Array.isArray(p.test_kode) ? p.test_kode.length : 0;
          return (
            <label
              key={p.id || kunci}
              className={`flex cursor-pointer items-start gap-2 rounded px-2 py-1.5 ${
                aktif ? "bg-accent" : "hover:bg-muted/70"
              }`}
            >
              <input
                type="checkbox"
                checked={aktif}
                onChange={() => onToggle(p)}
                className="mt-0.5 h-3.5 w-3.5 accent-teal-600"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium text-foreground">
                  {p.nama}
                </span>
                <span className="tnum block text-[11px] text-muted-foreground">
                  {p.kode} · {isi} tes
                  {p.tarif === null || p.tarif === undefined || p.tarif === ""
                    ? ""
                    : ` · Rp ${rupiah(p.tarif)}`}
                </span>
              </span>
            </label>
          );
        })}
        {daftar.length === 0 ? (
          <p className="px-2 py-2 text-[12px] text-muted-foreground">
            Tidak ada paket yang cocok.
          </p>
        ) : null}
      </div>
    </div>
  );
}