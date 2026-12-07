import { Link } from "@tanstack/react-router";
import { StatusBadge } from "@/components/common/StatusBadge";
import { angka } from "@/lib/format";
import { capaiTarget, labelJenisIndikator } from "@/lib/mutu";

/** Kartu ringkas satu indikator mutu: nilai terakhir vs target. */
export function KartuIndikator({ indikator, nilai = [] }) {
  const terakhir = nilai.length ? nilai[nilai.length - 1] : null;
  const capai = capaiTarget(terakhir?.nilai, indikator.target, indikator.arah);

  return (
    <Link
      to="/indikator-mutu/$indicatorId"
      params={{ indicatorId: indikator.id }}
      className="block rounded border border-border bg-card p-3 transition-colors hover:border-primary/60"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="line-clamp-2 text-[12px] font-bold leading-snug text-foreground">
            {indikator.nama}
          </p>
          <p className="mt-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
            {indikator.kode} · {labelJenisIndikator(indikator.jenis)}
          </p>
        </div>
        {capai === null ? (
          <StatusBadge tone="gray">Belum ada</StatusBadge>
        ) : (
          <StatusBadge tone={capai ? "green" : "red"}>{capai ? "Tercapai" : "Tidak"}</StatusBadge>
        )}
      </div>

      <div className="mt-2 flex items-end justify-between gap-2">
        <p className="tnum text-xl font-bold leading-none text-foreground">
          {terakhir ? angka(terakhir.nilai, 2) : "—"}
          <span className="ml-0.5 text-[11px] font-semibold text-muted-foreground">%</span>
        </p>
        <p className="text-[11px] text-muted-foreground">
          Target {indikator.arah === "rendah_baik" ? "≤" : "≥"} {angka(indikator.target, 2)}%
        </p>
      </div>

      <p className="mt-1 text-[10px] text-muted-foreground">
        {terakhir ? `Periode ${terakhir.periode}` : "Belum ada nilai pada tahun ini"}
      </p>
    </Link>
  );
}