import { useCallback, useEffect, useMemo, useState } from "react";
import { Field, Input } from "@/components/common/Field";
import { hariIniJakarta } from "@/lib/format";
import { daftarSemua } from "@/lib/lab-api";
import { cn } from "@/lib/utils";

function Stat({ label, nilai, hint, tone }) {
  return (
    <div
      className={cn(
        "rounded border px-3 py-2",
        tone === "green" && "border-emerald-200 bg-emerald-50",
        tone === "red" && "border-red-200 bg-red-50",
        tone === "blue" && "border-sky-200 bg-sky-50"
      )}
    >
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="tnum text-xl font-bold leading-tight text-foreground">{nilai}</p>
      {hint ? <p className="text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** Rekap harian penerimaan & penolakan spesimen (indikator mutu). */
export function RekapSpesimen() {
  const [tgl, setTgl] = useState(() => hariIniJakarta());
  const [terima, setTerima] = useState([]);
  const [tolak, setTolak] = useState([]);
  const [loading, setLoading] = useState(true);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const mulai = new Date(`${tgl}T00:00:00+07:00`).toISOString();
      const selesai = new Date(`${tgl}T23:59:59.999+07:00`).toISOString();
      const [a, b] = await Promise.all([
        daftarSemua("Specimen", { waktu_terima: { $gte: mulai, $lte: selesai } }, { limit: 500 }),
        daftarSemua("Specimen", { waktu_tolak: { $gte: mulai, $lte: selesai } }, { limit: 500 }),
      ]);
      setTerima(a);
      setTolak(b);
    } finally {
      setLoading(false);
    }
  }, [tgl]);

  useEffect(() => {
    muat();
  }, [muat]);

  const perAlasan = useMemo(() => {
    const map = new Map();
    tolak.forEach((s) => {
      const k = s.alasan_tolak || "Tanpa alasan";
      map.set(k, (map.get(k) || 0) + 1);
    });
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [tolak]);

  const total = terima.length + tolak.length;
  const persen = total ? (tolak.length / total) * 100 : 0;

  return (
    <div className="rounded border border-border bg-card">
      <header className="flex flex-wrap items-end justify-between gap-2 border-b border-border px-3 py-2">
        <div>
          <p className="text-[13px] font-bold text-foreground">Rekap harian penerimaan</p>
          <p className="text-[11px] text-muted-foreground">
            Jumlah diterima, ditolak per alasan, dan persentase penolakan
          </p>
        </div>
        <Field label="Tanggal" className="w-[150px]">
          <Input type="date" value={tgl} onChange={(e) => setTgl(e.target.value)} />
        </Field>
      </header>

      <div className="space-y-3 p-3">
        <div className="grid gap-2 sm:grid-cols-3">
          <Stat
            label="Diterima"
            nilai={loading ? "…" : terima.length}
            hint="spesimen diterima"
            tone="green"
          />
          <Stat
            label="Ditolak"
            nilai={loading ? "…" : tolak.length}
            hint="spesimen ditolak"
            tone="red"
          />
          <Stat
            label="Persentase penolakan"
            nilai={loading ? "…" : `${persen.toFixed(1)}%`}
            hint={`dari ${total} spesimen`}
            tone="blue"
          />
        </div>

        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Penolakan per alasan
          </p>
          {perAlasan.length ? (
            <table className="w-full text-[12px]">
              <thead>
                <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="py-1 font-semibold">Alasan</th>
                  <th className="py-1 text-right font-semibold">Jumlah</th>
                  <th className="py-1 text-right font-semibold">%</th>
                </tr>
              </thead>
              <tbody>
                {perAlasan.map(([alasan, jumlah]) => (
                  <tr key={alasan} className="border-b border-border last:border-0">
                    <td className="py-1">{alasan}</td>
                    <td className="tnum py-1 text-right font-semibold">{jumlah}</td>
                    <td className="tnum py-1 text-right text-muted-foreground">
                      {tolak.length ? ((jumlah / tolak.length) * 100).toFixed(0) : 0}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="rounded border border-dashed border-border px-3 py-3 text-center text-[12px] text-muted-foreground">
              {loading ? "Memuat rekap…" : "Tidak ada penolakan pada tanggal ini."}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}