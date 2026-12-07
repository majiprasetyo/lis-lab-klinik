import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Search } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/common/Field";
import { rupiah } from "@/lib/format";
import { referensiTindakanPcareFn } from "@/lib/server-fns";

/** Pilih kode tindakan dari katalog WS PCare (GET /tindakan/kdTkp/...). */
export function ReferensiTindakanPcare({ open, onOpenChange, onPilih }) {
  const ambil = useServerFn(referensiTindakanPcareFn);
  const [loading, setLoading] = useState(false);
  const [hasil, setHasil] = useState(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    if (!open) return;
    let hidup = true;
    setLoading(true);
    setHasil(null);
    setQ("");
    ambil({ data: { start: 0, limit: 100 } })
      .then((res) => {
        if (hidup) setHasil(res);
      })
      .catch((err) => {
        if (hidup) {
          setHasil({ ok: false, message: err?.message || "Gagal mengambil referensi tindakan." });
        }
      })
      .finally(() => {
        if (hidup) setLoading(false);
      });
    return () => {
      hidup = false;
    };
  }, [open, ambil]);

  const daftar = useMemo(() => {
    const kata = q.trim().toLowerCase();
    const rows = hasil?.daftar || [];
    if (!kata) return rows;
    return rows.filter((r) => `${r.kd_tindakan} ${r.nama}`.toLowerCase().includes(kata));
  }, [hasil, q]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-[15px]">Referensi tindakan PCare</DialogTitle>
          <DialogDescription className="text-[12px]">
            Katalog tindakan faskes dari WS PCare (kdTkp {hasil?.kd_tkp || "—"}). Pilih satu untuk
            mengisi kode tindakan.
          </DialogDescription>
        </DialogHeader>

        <label className="relative block">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-7"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari kode atau nama tindakan…"
            autoComplete="off"
          />
        </label>

        {loading ? (
          <p className="flex items-center gap-1.5 py-6 text-[12px] text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Mengambil dari PCare…
          </p>
        ) : !hasil?.ok ? (
          <p className="rounded border border-red-300 bg-red-50 px-2.5 py-2 text-[12px] text-red-800">
            {hasil?.message || "Tidak ada data dari PCare."}
          </p>
        ) : !daftar.length ? (
          <p className="rounded border border-dashed border-border px-2.5 py-4 text-center text-[12px] text-muted-foreground">
            {q ? "Tidak ada tindakan yang cocok." : "Katalog tindakan kosong untuk kdTkp ini."}
          </p>
        ) : (
          <div className="max-h-[320px] space-y-1 overflow-y-auto">
            {daftar.map((r) => (
              <button
                key={r.kd_tindakan}
                type="button"
                onClick={() => {
                  onPilih?.(r);
                  onOpenChange(false);
                }}
                className="flex w-full items-center gap-2 rounded border border-border px-2 py-1.5 text-left text-[12px] transition hover:bg-muted"
              >
                <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                  {r.kd_tindakan}
                </span>
                <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                  {r.nama || "—"}
                </span>
                {r.tarif ? (
                  <span className="tnum shrink-0 text-[11px] text-muted-foreground">
                    Rp {rupiah(r.tarif)}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        )}

        <div className="flex justify-end">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Tutup
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}