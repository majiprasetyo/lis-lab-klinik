import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { rupiah } from "@/lib/format";
import { katalogPaketFn } from "@/lib/server-fns";

const STATUS = {
  baru: { label: "Akan dibuat", tone: "green" },
  ada: { label: "Sudah ada", tone: "gray" },
  kurang: { label: "Dilewati", tone: "red" },
};

function Keterangan({ p }) {
  if (p.status === "kurang") return <>Belum ada di master: {p.kurang.join(", ")}</>;
  if (p.status === "ada") {
    const beda = Number(p.ada.tarif) !== p.tarif;
    return (
      <>
        Tidak diubah{beda ? `. Tarif di LIS Rp ${rupiah(p.ada.tarif || 0)}, ubah manual bila perlu` : ""}
      </>
    );
  }
  const selisih = p.tarif - p.jumlah_satuan;
  return (
    <>
      {p.test_kode.length} parameter
      {selisih ? ` · jumlah tarif satuan Rp ${rupiah(p.jumlah_satuan)}` : ""}
      {p.buat_tes.length ? " · Rontgen & EKG ikut ditambahkan ke master" : ""}
    </>
  );
}

/** Pratinjau lalu pasang paket MCU & skrining dari katalog Labkes. */
export function KatalogPaketDialog({ open, onOpenChange, onSaved }) {
  const jalankan = useServerFn(katalogPaketFn);
  const [paket, setPaket] = useState(null);
  const [galat, setGalat] = useState("");
  const [menyimpan, setMenyimpan] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    let batal = false;
    setPaket(null);
    setGalat("");
    jalankan({ data: { simpan: false } })
      .then((r) => !batal && setPaket(r.paket))
      .catch((e) => !batal && setGalat(e?.message || "Katalog gagal dimuat"));
    return () => {
      batal = true;
    };
  }, [open, jalankan]);

  const baru = (paket || []).filter((p) => p.status === "baru").length;

  async function pasang() {
    setMenyimpan(true);
    try {
      const r = await jalankan({ data: { simpan: true } });
      toast.success(`${r.dibuat} paket katalog ditambahkan`);
      onSaved?.();
      onOpenChange(false);
    } catch (e) {
      toast.error(e?.message || "Gagal memasang katalog");
      onSaved?.();
    } finally {
      setMenyimpan(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !menyimpan && onOpenChange(v)}>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-[720px]">
        <DialogHeader>
          <DialogTitle>Paket katalog Labkes</DialogTitle>
          <DialogDescription>
            Periksa isi dan tarifnya sebelum dipasang. Paket dan tarif tes yang sudah ada tidak diubah.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto rounded border border-border" tabIndex={0}>
          {paket ? (
            <ul className="divide-y divide-border">
              {paket.map((p) => (
                <li key={p.kode} className="px-3 py-2 text-[12px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 text-[13px] font-semibold">{p.nama}</span>
                    <span className="tnum font-bold">Rp {rupiah(p.tarif)}</span>
                    <StatusBadge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</StatusBadge>
                  </div>
                  <p>{p.isi.join(", ")}</p>
                  <p className="tnum text-[11px] text-muted-foreground">
                    <Keterangan p={p} />
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-3 py-8 text-center text-[12px] text-muted-foreground">
              {galat || "Memeriksa master pemeriksaan…"}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" size="sm" disabled={menyimpan} onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button size="sm" disabled={!baru || menyimpan} onClick={pasang}>
            {menyimpan ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {baru ? `Pasang ${baru} paket` : "Tidak ada yang baru"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
