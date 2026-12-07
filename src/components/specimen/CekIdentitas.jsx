import { StatusBadge } from "@/components/common/StatusBadge";
import { IDENTITAS_DICEK } from "@/lib/spesimen";
import { cn } from "@/lib/utils";

/**
 * Petugas wajib mencentang tepat 2 identitas yang sudah dicocokkan
 * langsung dengan pasien sebelum sampling disimpan.
 */
export function CekIdentitas({ value = [], onChange }) {
  const penuh = value.length >= 2;

  function toggle(v) {
    if (value.includes(v)) onChange(value.filter((x) => x !== v));
    else if (!penuh) onChange([...value, v]);
  }

  return (
    <div className="rounded border border-border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] font-semibold text-foreground">
          Identitas yang dicocokkan dengan pasien
        </p>
        <StatusBadge tone={penuh ? "green" : "yellow"}>{value.length}/2</StatusBadge>
      </div>
      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
        {IDENTITAS_DICEK.map((i) => {
          const aktif = value.includes(i.value);
          return (
            <label
              key={i.value}
              className={cn(
                "flex items-center gap-2 rounded border px-2 py-1.5 text-[12px]",
                aktif ? "border-primary bg-accent font-semibold" : "border-border",
                !aktif && penuh ? "cursor-not-allowed opacity-50" : "cursor-pointer"
              )}
            >
              <input
                type="checkbox"
                checked={aktif}
                disabled={!aktif && penuh}
                onChange={() => toggle(i.value)}
                className="accent-teal-600"
              />
              {i.label}
            </label>
          );
        })}
      </div>
      <p className="mt-1.5 text-[11px] text-muted-foreground">
        Centang tepat 2 identitas yang sudah dicocokkan langsung dengan pasien.
      </p>
    </div>
  );
}