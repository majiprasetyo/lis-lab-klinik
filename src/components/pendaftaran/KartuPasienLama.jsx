import { StatusBadge } from "@/components/common/StatusBadge";
import { formatTanggal } from "@/lib/format";
import { labelJk } from "@/lib/pasien";

/** Ringkasan pasien lama yang ditemukan lewat NIK / no. kartu BPJS. */
export function KartuPasienLama({ patient, kunjungan = [] }) {
  return (
    <div className="rounded border border-sky-200 bg-sky-50/60 p-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wide text-sky-700">Pasien lama</p>
          <p className="truncate text-[13px] font-bold text-foreground">{patient.nama}</p>
          <p className="tnum text-[11px] text-muted-foreground">
            {patient.no_rm || "tanpa RM"} · {formatTanggal(patient.tgl_lahir)} ·{" "}
            {labelJk(patient.jenis_kelamin)}
          </p>
          <p className="tnum text-[11px] text-muted-foreground">
            NIK {patient.nik || "—"} · Kartu {patient.no_kartu_bpjs || "—"} · HP{" "}
            {patient.no_hp || "—"}
          </p>
        </div>
        <StatusBadge tone="blue">Terdaftar</StatusBadge>
      </div>

      <div className="mt-1.5 border-t border-sky-200 pt-1.5">
        <p className="text-[10px] font-bold uppercase tracking-wide text-sky-700">
          3 kunjungan terakhir
        </p>
        {kunjungan.length ? (
          <ul className="mt-0.5 space-y-0.5">
            {kunjungan.map((k) => (
              <li key={k.id} className="text-[11px]">
                <span className="tnum font-semibold">{formatTanggal(k.tanggal)}</span>
                <span className="tnum text-muted-foreground"> · {k.no_lab}</span>
                <span className="block truncate text-muted-foreground">
                  {k.tes.join(", ") || "—"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[11px] text-muted-foreground">Belum ada kunjungan.</p>
        )}
      </div>
    </div>
  );
}