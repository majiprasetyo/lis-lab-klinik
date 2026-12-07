import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { saranDokterPengirimFn } from "@/lib/server-fns";

/** Chip saran nama dokter yang pernah mengirim dari faskes terpilih. */
export function SaranDokterPengirim({ faskes, onPick }) {
  const ambil = useServerFn(saranDokterPengirimFn);
  const [saran, setSaran] = useState([]);

  useEffect(() => {
    const nama = String(faskes || "").trim();
    if (!nama) {
      setSaran([]);
      return;
    }
    let batal = false;
    const t = setTimeout(async () => {
      try {
        const hasil = await ambil({ data: { faskes: nama } });
        if (!batal) setSaran(Array.isArray(hasil) ? hasil : []);
      } catch {
        if (!batal) setSaran([]);
      }
    }, 300);
    return () => {
      batal = true;
      clearTimeout(t);
    };
  }, [faskes]);

  if (!saran.length) return null;

  return (
    <div className="mt-1 flex flex-wrap items-center gap-1">
      <span className="text-[11px] text-muted-foreground">Pernah mengirim:</span>
      {saran.map((s) => (
        <button
          key={s.nama}
          type="button"
          onClick={() => onPick(s.nama)}
          title={`${s.jumlah} order dari faskes ini`}
          className="rounded-full border border-border bg-white px-2 py-0.5 text-[11px] font-medium text-foreground hover:border-primary/50 hover:text-primary"
        >
          {s.nama}
        </button>
      ))}
    </div>
  );
}