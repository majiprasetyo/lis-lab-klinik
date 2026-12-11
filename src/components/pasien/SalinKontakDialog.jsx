import { useEffect, useState } from "react";
import { alamatTinggal } from "@/lib/domisili";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Search } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/common/Field";
import { cariPasienKontakFn } from "@/lib/server-fns";
import { formatTanggal } from "@/lib/format";

export function SalinKontakDialog({ open, onOpenChange, onPick }) {
  const cari = useServerFn(cariPasienKontakFn);
  const [q, setQ] = useState("");
  const [hasil, setHasil] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQ("");
    setHasil([]);
  }, [open]);

  useEffect(() => {
    const kata = q.trim();
    if (kata.length < 2) {
      setHasil([]);
      setLoading(false);
      return;
    }
    let batal = false;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const r = await cari({ data: { q: kata } });
        if (!batal) setHasil(r || []);
      } catch {
        if (!batal) setHasil([]);
      } finally {
        if (!batal) setLoading(false);
      }
    }, 300);
    return () => {
      batal = true;
      clearTimeout(t);
    };
  }, [q, cari]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle className="text-[15px]">Salin dari keluarga</DialogTitle>
        </DialogHeader>
        <p className="text-[12px] text-muted-foreground">
          Cari pasien lama, lalu alamat dan No. HP-nya disalin ke formulir ini (masih bisa diubah).
        </p>

        <label className="relative block">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            autoFocus
            className="pl-7"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari nama, No. RM, NIK, atau No. HP…"
          />
        </label>

        {loading ? (
          <p className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Mencari pasien…
          </p>
        ) : q.trim().length >= 2 && !hasil.length ? (
          <p className="rounded border border-dashed border-border px-2 py-2 text-[12px] text-muted-foreground">
            Tidak ada pasien yang cocok.
          </p>
        ) : null}

        {hasil.length ? (
          <ul className="max-h-[280px] divide-y divide-border overflow-y-auto rounded border border-border">
            {hasil.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => {
                    onPick?.(p);
                    onOpenChange(false);
                  }}
                  className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left hover:bg-accent"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-semibold">{p.nama}</span>
                    <span className="tnum block text-[11px] text-muted-foreground">
                      {p.no_rm} · {formatTanggal(p.tgl_lahir)} · {p.jenis_kelamin} ·{" "}
                      {p.no_hp || "no. HP —"}
                    </span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {alamatTinggal(p) || "alamat —"}
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] font-semibold text-primary">Salin</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}