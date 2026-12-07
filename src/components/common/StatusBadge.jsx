import { statusMasaBerlaku } from "@/lib/format";
import { cn } from "@/lib/utils";

const TONE = {
  kedaluwarsa: "bg-red-100 text-red-700 border-red-200",
  segera: "bg-red-50 text-red-700 border-red-200",
  aman: "bg-emerald-50 text-emerald-700 border-emerald-200",
  kosong: "bg-slate-100 text-slate-600 border-slate-200",
};

export function MasaBerlakuBadge({ tanggal, label = "" }) {
  const s = statusMasaBerlaku(tanggal);
  const kritis = s.level === "kedaluwarsa" || s.level === "segera";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-semibold",
        TONE[s.level],
        kritis && "border-red-300"
      )}
    >
      {label ? <span className="opacity-70">{label}</span> : null}
      {s.label}
    </span>
  );
}

export function StatusBadge({ tone = "gray", children }) {
  const map = {
    green: "bg-emerald-50 text-emerald-700 border-emerald-200",
    yellow: "bg-yellow-100 text-yellow-800 border-yellow-300",
    orange: "bg-orange-100 text-orange-800 border-orange-300",
    red: "bg-red-100 text-red-700 border-red-200",
    blue: "bg-sky-50 text-sky-700 border-sky-200",
    teal: "bg-teal-50 text-teal-700 border-teal-200",
    purple: "bg-purple-50 text-purple-700 border-purple-200",
    gray: "bg-slate-100 text-slate-600 border-slate-200",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-semibold",
        map[tone] || map.gray
      )}
    >
      {children}
    </span>
  );
}