import { Link } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import { Panel } from "@/components/common/Panel";
import { metaJenisLog, teksJadwal } from "@/lib/alat";

/** Pengingat kalibrasi/pemeliharaan alat yang jatuh tempo ≤ 30 hari atau sudah lewat. */
export function InstrumentAlert({ items = [] }) {
  if (!items.length) return null;

  return (
    <Panel
      title="Alat perlu perhatian"
      description="Kalibrasi/pemeliharaan jatuh tempo ≤ 30 hari atau sudah lewat"
      actions={
        <Link to="/alat" className="text-[11px] font-semibold text-primary hover:underline">
          Daftar alat
        </Link>
      }
    >
      <ul className="divide-y divide-border">
        {items.slice(0, 6).map((it) => {
          const lewat = it.sisa < 0;
          return (
            <li key={`${it.id}-${it.jadwal}`} className="flex items-center gap-2 py-1.5">
              <AlertTriangle
                className={`h-3.5 w-3.5 shrink-0 ${lewat ? "text-red-600" : "text-yellow-600"}`}
              />
              <div className="min-w-0 flex-1">
                <Link
                  to="/alat/$instrumentId"
                  params={{ instrumentId: it.id }}
                  className="block truncate text-[12px] font-semibold text-foreground hover:underline"
                >
                  {it.nama_alat}
                </Link>
                <p className="truncate text-[11px] text-muted-foreground">
                  {metaJenisLog(it.jenis).label} · jadwal {it.jadwal}
                </p>
              </div>
              <span
                className={`shrink-0 rounded border px-1.5 py-0.5 text-[11px] font-semibold ${
                  lewat
                    ? "border-red-200 bg-red-100 text-red-700"
                    : "border-yellow-300 bg-yellow-100 text-yellow-800"
                }`}
              >
                {teksJadwal(it.sisa)}
              </span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}