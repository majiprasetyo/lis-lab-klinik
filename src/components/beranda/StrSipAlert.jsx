import { Link } from "@tanstack/react-router";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import { formatTanggal } from "@/lib/format";

export function StrSipAlert({ warnings = [] }) {
  if (!warnings.length) {
    return (
      <div className="flex items-center gap-2 rounded border border-emerald-200 bg-emerald-50 px-3 py-2">
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
        <p className="text-[13px] font-medium text-emerald-800">
          Tidak ada STR/SIP yang kedaluwarsa atau akan berakhir dalam 60 hari.
        </p>
      </div>
    );
  }

  return (
    <section className="rounded border border-red-200 bg-red-50">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-200 px-3 py-2">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-red-600" />
          <p className="text-[13px] font-semibold text-red-700">
            Peringatan STR/SIP · {warnings.length} staf perlu perhatian
          </p>
        </div>
        <Link
          to="/staff"
          className="text-[12px] font-semibold text-red-700 underline underline-offset-2 hover:text-red-800"
        >
          Kelola data staff
        </Link>
      </div>
      <ul className="divide-y divide-red-200/70 px-3">
        {warnings.map((w) => (
          <li
            key={w.id}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5 text-[13px]"
          >
            <span className="font-semibold text-slate-900">{w.nama}</span>
            <span className="rounded bg-red-600 px-1.5 py-0.5 text-[11px] font-semibold text-white">
              {w.jenis} {w.sisa < 0 ? "kedaluwarsa" : `${w.sisa} hari lagi`}
            </span>
            <span className="tnum text-[12px] text-slate-600">{formatTanggal(w.tanggal)}</span>
            <Link
              to="/staff"
              className="ml-auto text-[12px] font-semibold text-red-700 hover:underline"
            >
              Perbarui
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}