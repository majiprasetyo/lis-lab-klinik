import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/common/Field";
import { cn } from "@/lib/utils";

/** Dropdown yang bisa dicari — dipakai untuk pilihan wilayah berjenjang. */
export function ComboboxCari({
  label,
  value,
  nama,
  items = [],
  memuat,
  disabled,
  onPilih,
  placeholder = "Pilih…",
  hint,
  perlu,
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");

  useEffect(() => {
    if (!open) setQ("");
  }, [open]);

  const hasil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    const cocok = kata ? items.filter((i) => i.nama.toLowerCase().includes(kata)) : items;
    return cocok.slice(0, 300);
  }, [items, q]);

  return (
    <div className="block">
      <span className="mb-1 block text-[12px] font-semibold text-foreground">{label}</span>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            className={cn(
              "flex h-9 w-full items-center justify-between gap-2 rounded border px-2 text-left text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:bg-muted disabled:text-muted-foreground",
              perlu && !disabled
                ? "border-yellow-400 bg-yellow-50/50"
                : "border-input bg-white"
            )}
          >
            <span className={cn("truncate", !nama && "text-slate-400")}>
              {nama || (disabled ? "Pilih jenjang di atas" : placeholder)}
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-[320px] p-0" align="start">
          <div className="border-b border-border p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                autoFocus
                className="pl-7"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Cari…"
              />
            </div>
          </div>
          <div className="max-h-64 overflow-y-auto py-1">
            {memuat ? (
              <p className="px-3 py-2 text-[12px] text-muted-foreground">Memuat data wilayah…</p>
            ) : !hasil.length ? (
              <p className="px-3 py-2 text-[12px] text-muted-foreground">
                {items.length ? "Tidak ada yang cocok" : "Belum ada pilihan"}
              </p>
            ) : (
              hasil.map((i) => (
                <button
                  key={i.kode}
                  type="button"
                  onClick={() => {
                    onPilih(i);
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-[13px] hover:bg-accent"
                >
                  <span className="truncate">{i.nama}</span>
                  {i.kode === value ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                  ) : null}
                </button>
              ))
            )}
          </div>
        </PopoverContent>
      </Popover>
      {hint ? <span className="mt-1 block text-[11px] text-muted-foreground">{hint}</span> : null}
    </div>
  );
}