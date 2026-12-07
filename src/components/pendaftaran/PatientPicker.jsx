import { useMemo, useState } from "react";
import { Search, UserPlus, X } from "lucide-react";
import { Input } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { formatTanggal } from "@/lib/format";
import { usiaTeks } from "@/lib/waktu";
import { labelJk, namaBersapaan } from "@/lib/pasien";

export function PatientPicker({ patients, loading, selected, onSelect, onClear, onNew }) {
  const [q, setQ] = useState("");

  const hasil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    if (!kata) return [];
    return patients
      .filter((p) =>
        [p.nama, p.no_rm, p.nik].some((v) => String(v || "").toLowerCase().includes(kata))
      )
      .slice(0, 6);
  }, [patients, q]);

  if (selected) {
    return (
      <div className="rounded border border-teal-200 bg-teal-50/60 p-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="tnum text-[11px] font-semibold text-teal-800">{selected.no_rm}</p>
            <p className="truncate text-[14px] font-bold text-foreground">
              {namaBersapaan(selected)}
            </p>
            <p className="text-[12px] text-muted-foreground">
              {formatTanggal(selected.tgl_lahir)} · {usiaTeks(selected.tgl_lahir)} ·{" "}
              {labelJk(selected.jenis_kelamin)}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              NIK {selected.nik} · {selected.no_hp || "no. HP —"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClear}
            className="shrink-0 rounded border border-border bg-white px-2 py-1 text-[11px] font-semibold hover:bg-muted"
          >
            <X className="mr-1 inline h-3 w-3" />
            Ganti
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-7"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari nama, NIK, atau no. RM…"
          />
        </label>
        <Button variant="outline" size="sm" className="h-9 shrink-0 gap-1.5 text-[12px]" onClick={onNew}>
          <UserPlus className="h-3.5 w-3.5" />
          Pasien baru
        </Button>
      </div>

      {loading ? (
        <p className="px-1 text-[12px] text-muted-foreground">Memuat data pasien…</p>
      ) : q.trim() && !hasil.length ? (
        <p className="rounded border border-dashed border-border px-2 py-2 text-[12px] text-muted-foreground">
          Tidak ada pasien yang cocok. Daftarkan sebagai pasien baru.
        </p>
      ) : null}

      {hasil.length ? (
        <ul className="divide-y divide-border rounded border border-border bg-card">
          {hasil.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onSelect(p)}
                className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left hover:bg-accent"
              >
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-semibold">
                    {namaBersapaan(p)}
                  </span>
                  <span className="tnum block text-[11px] text-muted-foreground">
                    {p.no_rm} · {formatTanggal(p.tgl_lahir)} · {p.jenis_kelamin}
                  </span>
                </span>
                <span className="shrink-0 text-[11px] font-semibold text-primary">Pilih</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}