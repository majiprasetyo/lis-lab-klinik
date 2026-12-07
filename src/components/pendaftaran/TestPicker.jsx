import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/common/Field";

/** Pilih pemeriksaan dari master Test, dikelompokkan per bagian. */
export function TestPicker({ tests, loading, selected, dariPaket, onToggle }) {
  const [q, setQ] = useState("");

  const grup = useMemo(() => {
    const kata = q.trim().toLowerCase();
    const map = new Map();
    tests.forEach((t) => {
      if (
        kata &&
        ![t.kode, t.nama, t.bagian, t.jenis_spesimen].some((v) =>
          String(v || "").toLowerCase().includes(kata)
        )
      ) {
        return;
      }
      const bagian = t.bagian || "Lainnya";
      if (!map.has(bagian)) map.set(bagian, []);
      map.get(bagian).push(t);
    });
    return [...map.entries()];
  }, [tests, q]);

  const terpilih = useMemo(() => {
    const set = new Set(Object.keys(selected));
    dariPaket?.forEach?.((_, kode) => set.add(kode));
    return set.size;
  }, [selected, dariPaket]);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-7"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari pemeriksaan, kode, atau spesimen…"
          />
        </label>
        <span className="shrink-0 rounded border border-teal-200 bg-teal-50 px-2 py-1 text-[11px] font-semibold text-teal-800">
          {terpilih} dipilih
        </span>
      </div>

      {loading ? (
        <p className="px-1 text-[12px] text-muted-foreground">Memuat master pemeriksaan…</p>
      ) : !tests.length ? (
        <p className="rounded border border-dashed border-border px-2 py-2 text-[12px] text-muted-foreground">
          Master pemeriksaan masih kosong. Isi terlebih dahulu di menu Master Pemeriksaan.
        </p>
      ) : null}

      <div className="max-h-[360px] space-y-2 overflow-y-auto rounded border border-border bg-card p-1.5">
        {grup.map(([bagian, daftar]) => (
          <div key={bagian}>
            <p className="sticky top-0 z-10 bg-card px-1 py-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              {bagian} · {daftar.length}
            </p>
            {daftar.map((t) => {
              const namaPaket = dariPaket?.get?.(t.kode) || [];
              const dariPaketAktif = namaPaket.length > 0;
              const aktif = dariPaketAktif || !!selected[t.kode];
              return (
                <label
                  key={t.kode}
                  className={`flex items-start gap-2 rounded px-2 py-1.5 ${
                    aktif ? "bg-accent" : "hover:bg-muted/70"
                  } ${dariPaketAktif ? "cursor-default" : "cursor-pointer"}`}
                >
                  <input
                    type="checkbox"
                    checked={aktif}
                    disabled={dariPaketAktif}
                    onChange={() => onToggle(t)}
                    className="mt-0.5 h-3.5 w-3.5 accent-teal-600"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-foreground">
                      {t.nama}
                    </span>
                    <span className="tnum block text-[11px] text-muted-foreground">
                      {t.kode} · {t.jenis_spesimen || "spesimen —"}
                      {t.target_tat_menit ? ` · TAT ${t.target_tat_menit} mnt` : ""}
                    </span>
                    {dariPaketAktif ? (
                      <span className="mt-0.5 block text-[10px] font-semibold text-sky-800">
                        Dari paket: {namaPaket.join(", ")}
                      </span>
                    ) : null}
                    {aktif && t.persiapan_pasien ? (
                      <span className="mt-1 block rounded border border-yellow-300 bg-yellow-50 px-1.5 py-0.5 text-[11px] text-yellow-900">
                        Persiapan pasien: {t.persiapan_pasien}
                      </span>
                    ) : null}
                  </span>
                </label>
              );
            })}
          </div>
        ))}
        {grup.length === 0 && tests.length ? (
          <p className="px-2 py-2 text-[12px] text-muted-foreground">Tidak ada pemeriksaan yang cocok.</p>
        ) : null}
      </div>
    </div>
  );
}