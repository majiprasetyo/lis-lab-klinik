import { metaFlag } from "@/lib/hasil";
import { cn } from "@/lib/utils";

const TONE = {
  green: "bg-emerald-50 text-emerald-700 border-emerald-200",
  yellow: "bg-yellow-100 text-yellow-800 border-yellow-300",
  red: "bg-red-600 text-white border-red-700",
  gray: "bg-slate-100 text-slate-600 border-slate-200",
};

/** Penanda flag hasil — nilai kritis merah tebal. */
export function FlagBadge({ flag, ringkas = false }) {
  const m = metaFlag(flag);
  const kritis = m.tone === "red";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-semibold",
        TONE[m.tone],
        kritis && "font-bold uppercase tracking-wide"
      )}
    >
      {ringkas ? flag || "—" : m.label}
    </span>
  );
}