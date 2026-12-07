import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Handshake, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/common/Field";
import QuickTextTextarea from "@/components/quicktext/QuickTextTextarea";
import { serahkanHasilFn } from "@/lib/server-fns";
import {
  HUBUNGAN_SERAH,
  IDENTITAS_SERAH,
  LABEL_IDENTITAS,
  MEDIA_SERAH,
} from "@/lib/serah";

/** Form serah hasil — wajib mencocokkan tepat 2 identitas. */
export function SerahDialog({ open, onOpenChange, order, onSaved }) {
  const [nama, setNama] = useState("");
  const [hubungan, setHubungan] = useState("pasien_sendiri");
  const [dicek, setDicek] = useState([]);
  const [media, setMedia] = useState("cetak_langsung");
  const [catatan, setCatatan] = useState("");
  const [busy, setBusy] = useState(false);
  const simpan = useServerFn(serahkanHasilFn);

  useEffect(() => {
    if (!open) return;
    setNama("");
    setHubungan("pasien_sendiri");
    setDicek([]);
    setMedia("cetak_langsung");
    setCatatan("");
  }, [open]);

  function toggle(nilai) {
    setDicek((prev) => {
      if (prev.includes(nilai)) return prev.filter((v) => v !== nilai);
      if (prev.length >= 2) return prev;
      return [...prev, nilai];
    });
  }

  async function kirim() {
    setBusy(true);
    try {
      await simpan({
        data: {
          order_id: order.id,
          diserahkan_ke: nama.trim(),
          hubungan,
          identitas_dicek: dicek,
          media,
          catatan: catatan.trim(),
        },
      });
      toast.success("Hasil diserahkan dan tercatat");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan serah hasil");
    } finally {
      setBusy(false);
    }
  }

  const valid = nama.trim().length > 0 && dicek.length === 2;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Serahkan hasil</DialogTitle>
          <DialogDescription>
            {order?.no_lab} · {order?.nama_pasien}. Cocokkan tepat 2 identitas sebelum hasil
            diserahkan.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2.5">
          <Field label="Diserahkan kepada" required>
            <Input
              value={nama}
              maxLength={160}
              placeholder="Nama penerima hasil"
              onChange={(e) => setNama(e.target.value)}
            />
          </Field>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <Field label="Hubungan" required>
              <Select value={hubungan} onChange={(e) => setHubungan(e.target.value)}>
                {HUBUNGAN_SERAH.map((h) => (
                  <option key={h.value} value={h.value}>
                    {h.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Media penyerahan" required>
              <Select value={media} onChange={(e) => setMedia(e.target.value)}>
                {MEDIA_SERAH.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div>
            <p className="mb-1 text-[12px] font-semibold text-foreground">
              Identitas yang dicocokkan<span className="ml-0.5 text-red-600">*</span>
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {IDENTITAS_SERAH.map((v) => {
                const aktif = dicek.includes(v);
                const penuh = dicek.length >= 2 && !aktif;
                return (
                  <label
                    key={v}
                    className={
                      "flex items-center gap-2 rounded border px-2 py-1.5 text-[12px] " +
                      (aktif
                        ? "border-primary bg-accent font-semibold"
                        : penuh
                        ? "border-border bg-muted/50 text-muted-foreground"
                        : "border-border bg-white")
                    }
                  >
                    <input
                      type="checkbox"
                      checked={aktif}
                      disabled={penuh}
                      onChange={() => toggle(v)}
                    />
                    {LABEL_IDENTITAS[v]}
                  </label>
                );
              })}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {dicek.length}/2 identitas dipilih — tombol Simpan aktif setelah tepat 2.
            </p>
          </div>

          <Field label="Catatan">
            <QuickTextTextarea
              kunci="serah.catatan"
              rows={2}
              maxLength={500}
              value={catatan}
              placeholder="Opsional, misalnya nama kurir atau nomor WhatsApp tujuan"
              onChange={setCatatan}
            />
          </Field>
        </div>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button size="sm" className="gap-1.5" disabled={!valid || busy} onClick={kirim}>
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Handshake className="h-3.5 w-3.5" />
            )}
            Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}