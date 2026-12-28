import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/common/Field";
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
    const beda = Number(p.ada.tarif) !== p.jumlah_satuan;
    return (
      <>
        Tidak diubah
        {beda ? `. Jumlah tarif tes sekarang Rp ${rupiah(p.jumlah_satuan)}, ubah manual bila perlu` : ""}
      </>
    );
  }
  return (
    <>
      {p.test_kode.length} parameter · jumlah tarif sekarang Rp {rupiah(p.jumlah_satuan)}
      {p.tanpa_tarif.length ? (
        <span className="block font-semibold text-red-700">
          Belum bertarif: {p.tanpa_tarif.join(", ")}. Isi harga paketnya, atau kosongkan untuk melewati.
        </span>
      ) : null}
    </>
  );
}

/** Pratinjau lalu pasang paket MCU & skrining dari katalog Labkes. */
export function KatalogPaketDialog({ open, onOpenChange, onSaved }) {
  const jalankan = useServerFn(katalogPaketFn);
  const [paket, setPaket] = useState(null);
  const [harga, setHarga] = useState({});
  const [galat, setGalat] = useState("");
  const [menyimpan, setMenyimpan] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    let batal = false;
    setPaket(null);
    setGalat("");
    jalankan({ data: { simpan: false } })
      .then((r) => {
        if (batal) return;
        setPaket(r.paket);
        // Paket dengan isi yang belum bertarif dibiarkan kosong agar tidak terpasang kemurahan.
        setHarga(
          Object.fromEntries(
            r.paket.map((p) => [p.kode, p.tanpa_tarif.length ? "" : String(p.jumlah_satuan)])
          )
        );
      })
      .catch((e) => !batal && setGalat(e?.message || "Katalog gagal dimuat"));
    return () => {
      batal = true;
    };
  }, [open, jalankan]);

  const tarif = Object.fromEntries(
    (paket || [])
      .filter((p) => p.status === "baru" && Number(harga[p.kode]) > 0)
      .map((p) => [p.kode, Math.round(Number(harga[p.kode]))])
  );
  const baru = Object.keys(tarif).length;

  async function pasang() {
    setMenyimpan(true);
    try {
      const r = await jalankan({ data: { simpan: true, tarif } });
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
            Harga dihitung dari tarif yang berlaku sekarang di LIS dan bisa diubah sebelum dipasang. Paket dan tarif tes yang sudah ada tidak diubah.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto rounded border border-border" tabIndex={0}>
          {paket ? (
            <ul className="divide-y divide-border">
              {paket.map((p) => (
                <li key={p.kode} className="px-3 py-2 text-[12px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 text-[13px] font-semibold">{p.nama}</span>
                    {p.status === "baru" ? (
                      <label className="flex items-center gap-1">
                        Rp
                        <Input
                          type="number"
                          min="0"
                          max="100000000"
                          value={harga[p.kode] ?? ""}
                          onChange={(e) => setHarga((h) => ({ ...h, [p.kode]: e.target.value }))}
                          aria-label={`Harga ${p.nama}`}
                          className="w-28 text-right"
                        />
                      </label>
                    ) : p.ada ? (
                      <span className="tnum font-bold">Rp {rupiah(p.ada.tarif || 0)}</span>
                    ) : null}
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
            {baru ? `Pasang ${baru} paket` : "Tidak ada yang dipasang"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
