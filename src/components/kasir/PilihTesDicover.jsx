import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { Input } from "@/components/common/Field";

/** Pilih kode tes/paket yang ditanggung FKTP mitra (sisanya dibayar pasien). */
export function PilihTesDicover({ nilai = [], onChange, tests = [], paket = [] }) {
  const [q, setQ] = useState("");

  const semua = useMemo(
    () =>
      [
        ...paket.map((p) => ({ kode: p.kode, nama: `Paket ${p.nama}`, paket: true })),
        ...tests.map((t) => ({ kode: t.kode, nama: t.nama, paket: false })),
      ].filter((r) => r.kode),
    [tests, paket]
  );
  const petaNama = useMemo(() => new Map(semua.map((r) => [r.kode, r.nama])), [semua]);
  const dipilih = new Set(nilai);

  const hasil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    if (!kata) return [];
    return semua.filter((r) => `${r.kode} ${r.nama}`.toLowerCase().includes(kata)).slice(0, 20);
  }, [q, semua]);

  function ubah(kode) {
    onChange(dipilih.has(kode) ? nilai.filter((k) => k !== kode) : [...nilai, kode]);
  }

  return (
    <div className="space-y-2">
      {nilai.length ? (
        <div className="flex flex-wrap gap-1.5">
          {nilai.map((k) => (
            <span
              key={k}
              className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-foreground"
            >
              {petaNama.get(k) || k}
              <button
                type="button"
                aria-label={`Hapus ${petaNama.get(k) || k}`}
                onClick={() => ubah(k)}
                className="rounded-full hover:bg-white/60"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <p className="text-[11px] text-muted-foreground">Belum ada tes yang ditanggung.</p>
      )}
      <Input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Cari tes/paket, mis. darah rutin"
      />
      {hasil.length ? (
        <div className="max-h-48 divide-y divide-border overflow-y-auto rounded border border-border">
          {hasil.map((r) => (
            <label
              key={r.kode}
              className="flex cursor-pointer items-center gap-2 px-2 py-1.5 text-[12px] hover:bg-muted/50"
            >
              <input type="checkbox" checked={dipilih.has(r.kode)} onChange={() => ubah(r.kode)} />
              <span className="min-w-0 flex-1 truncate">{r.nama}</span>
              <span className="tnum text-[11px] text-muted-foreground">{r.kode}</span>
            </label>
          ))}
        </div>
      ) : null}
    </div>
  );
}
