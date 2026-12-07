import { chipTerpilih } from "@/lib/quicktext";
import { cn } from "@/lib/utils";

/** Deretan chip teks cepat di bawah isian. Tidak tampil bila belum ada chip. */
export default function ChipBaris({ chips = [], value = "", multiline = false, onPick }) {
  if (!chips.length) return null;
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
      <span className="text-[11px] font-semibold text-muted-foreground">Teks cepat:</span>
      {chips.map((c) => (
        <button
          key={c}
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onPick?.(c)}
          className={cn(
            "rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors",
            chipTerpilih(value, c, multiline)
              ? "border-primary bg-primary/10 text-primary"
              : "border-border bg-white text-muted-foreground hover:border-primary/50 hover:text-foreground"
          )}
        >
          {c}
        </button>
      ))}
    </div>
  );
}