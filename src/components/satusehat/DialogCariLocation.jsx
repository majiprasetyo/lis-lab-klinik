import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, MapPin, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { StatusBadge } from "@/components/common/StatusBadge";
import { cariLocationFn } from "@/lib/server-fns";

/** Daftar Location organisasi (baca saja) untuk mengisi Location ID. */
export function DialogCariLocation({ open, onOpenChange, onPilih }) {
  const cari = useServerFn(cariLocationFn);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [pesan, setPesan] = useState("");
  const [dipilih, setDipilih] = useState("");

  useEffect(() => {
    if (!open) return;
    setDipilih("");
    muat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function muat() {
    setLoading(true);
    setPesan("");
    try {
      setData(await cari());
    } catch (err) {
      setData(null);
      setPesan(err?.message || "Gagal mencari Location");
    } finally {
      setLoading(false);
    }
  }

  const items = data?.items || [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[15px]">
            <MapPin className="h-4 w-4 text-primary" />
            Cari Location SATUSEHAT
          </DialogTitle>
          <DialogDescription className="text-[12px]">
            Hanya membaca daftar Location milik organisasi pada lingkungan{" "}
            {data?.lingkungan_label || "aktif"}. Tidak ada data yang dibuat atau diubah.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between">
          <p className="text-[11px] text-muted-foreground">
            {loading ? "Mencari…" : `${items.length} Location ditemukan`}
          </p>
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 text-[11px]"
            disabled={loading}
            onClick={muat}
          >
            <RefreshCw className="h-3 w-3" />
            Muat ulang
          </Button>
        </div>

        {pesan ? (
          <p className="rounded border border-red-200 bg-red-50 px-2.5 py-2 text-[12px] text-red-700">
            {pesan}
          </p>
        ) : null}

        {loading ? (
          <div className="flex items-center gap-2 py-6 text-[12px] text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Memuat daftar Location…
          </div>
        ) : items.length === 0 ? (
          !pesan && (
            <p className="rounded border border-border bg-muted/40 px-2.5 py-3 text-[12px] text-muted-foreground">
              Belum ada Location terdaftar untuk organisasi ini
            </p>
          )
        ) : (
          <div className="overflow-x-auto rounded border border-border">
            <table className="w-full text-[11.5px]">
              <thead className="bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="w-8 px-2 py-1.5" />
                  <th className="px-2 py-1.5">ID</th>
                  <th className="px-2 py-1.5">Nama</th>
                  <th className="px-2 py-1.5">Deskripsi</th>
                  <th className="px-2 py-1.5">Status</th>
                  <th className="px-2 py-1.5">Physical type</th>
                  <th className="px-2 py-1.5">Part of</th>
                  <th className="px-2 py-1.5">Identifier</th>
                </tr>
              </thead>
              <tbody>
                {items.map((l) => (
                  <tr
                    key={l.id}
                    onClick={() => setDipilih(l.id)}
                    className={`cursor-pointer border-t border-border align-top ${
                      dipilih === l.id ? "bg-primary/5" : "hover:bg-muted/40"
                    }`}
                  >
                    <td className="px-2 py-1.5">
                      <input
                        type="radio"
                        name="location"
                        className="h-3.5 w-3.5 accent-primary"
                        checked={dipilih === l.id}
                        onChange={() => setDipilih(l.id)}
                      />
                    </td>
                    <td className="px-2 py-1.5 font-mono text-[11px]">{l.id}</td>
                    <td className="px-2 py-1.5 font-semibold text-foreground">{l.name || "—"}</td>
                    <td className="px-2 py-1.5 text-muted-foreground">{l.description || "—"}</td>
                    <td className="px-2 py-1.5">
                      {l.status ? (
                        <StatusBadge tone={l.status === "active" ? "green" : "gray"}>
                          {l.status}
                        </StatusBadge>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-2 py-1.5 text-muted-foreground">{l.physical_type || "—"}</td>
                    <td className="px-2 py-1.5 text-muted-foreground">{l.part_of || "—"}</td>
                    <td className="px-2 py-1.5 text-muted-foreground">
                      {l.identifier.length ? l.identifier.join("; ") : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button
            size="sm"
            disabled={!dipilih}
            onClick={() => {
              const l = items.find((x) => x.id === dipilih);
              onPilih(dipilih, l?.name || "");
              onOpenChange(false);
            }}
          >
            Pakai Location ini
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}