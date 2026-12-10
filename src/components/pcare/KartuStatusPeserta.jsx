import { AlertCircle } from "lucide-react";
import { StatusBadge } from "@/components/common/StatusBadge";
import { formatTanggal } from "@/lib/format";
import { tampilPcare } from "@/lib/pcare";
import { labelProgram, programProlanis } from "@/lib/prolanis";

/** Kartu status peserta hasil cek PCare — dipakai di pendaftaran & pencarian NIK. */
export function KartuStatusPeserta({ status, hasil, dariCache = false }) {
  if (status === "aktif") {
    const program = programProlanis(hasil);
    return (
      <div className="rounded border border-emerald-300 bg-emerald-50/70 p-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[13px] font-bold text-emerald-900">{hasil?.nama || "—"}</p>
            <p className="text-[11px] text-emerald-800">
              {hasil?.tgl_lahir ? formatTanggal(hasil.tgl_lahir) : "tgl lahir —"} ·{" "}
              {tampilPcare("jenis_kelamin", hasil?.jenis_kelamin) || "JK —"}
              {hasil?.nik ? ` · NIK ${hasil.nik}` : ""}
            </p>
          </div>
          <StatusBadge tone="green">Aktif</StatusBadge>
        </div>
        <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-emerald-900">
          <p>
            <span className="text-emerald-700">Jenis peserta: </span>
            {hasil?.jenis_peserta || "—"}
          </p>
          <p>
            <span className="text-emerald-700">Kelas: </span>
            {hasil?.kelas || "—"}
          </p>
          <p className="col-span-2">
            <span className="text-emerald-700">FKTP terdaftar: </span>
            {hasil?.faskes_terdaftar || "—"}
          </p>
          {program.ikut ? (
            <p className="col-span-2 font-semibold">
              <span className="font-normal text-emerald-700">Program: </span>
              {labelProgram(program)}
            </p>
          ) : null}
        </div>
        {dariCache ? (
          <p className="mt-1 text-[10px] text-emerald-700">
            Hasil cek tersimpan hari ini — tidak memanggil PCare ulang.
          </p>
        ) : null}
      </div>
    );
  }

  if (status === "tidak_aktif") {
    return (
      <div className="rounded border border-red-300 bg-red-50 px-2.5 py-2 text-[12px] text-red-800">
        <p className="flex items-start gap-1.5 font-bold">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Peserta tidak aktif — {hasil?.ket_aktif || "status tidak aktif"}. Pertimbangkan penjamin
          Umum.
        </p>
        <p className="mt-1 text-[11px]">
          {hasil?.nama || "—"}
          {hasil?.tgl_lahir ? ` · ${formatTanggal(hasil.tgl_lahir)}` : ""}
          {hasil?.faskes_terdaftar ? ` · FKTP ${hasil.faskes_terdaftar}` : ""}
        </p>
        <p className="mt-0.5 text-[11px] text-red-700">
          Informasi saja — order tetap dapat disimpan dengan penjamin BPJS.
        </p>
      </div>
    );
  }

  return null;
}