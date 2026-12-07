import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, PhoneCall } from "lucide-react";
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
import QuickTextInput from "@/components/quicktext/QuickTextInput";
import QuickTextTextarea from "@/components/quicktext/QuickTextTextarea";
import { MEDIA_LAPOR, teksHasil } from "@/lib/hasil";
import { laporKritisFn } from "@/lib/server-fns";

export function LaporKritisDialog({ open, onOpenChange, item, order, onSaved }) {
  const lapor = useServerFn(laporKritisFn);
  const [nama, setNama] = useState("");
  const [jabatan, setJabatan] = useState("");
  const [media, setMedia] = useState("telepon");
  const [catatan, setCatatan] = useState("");
  const [bacaUlang, setBacaUlang] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setNama(order?.pengirim_nama || "");
    setJabatan("");
    setMedia("telepon");
    setCatatan("");
    setBacaUlang(false);
  }, [open, order?.pengirim_nama]);

  async function simpan() {
    if (!nama.trim()) {
      toast.error("Nama penerima wajib diisi");
      return;
    }
    if (!bacaUlang) {
      toast.error("Konfirmasi baca ulang wajib dicentang");
      return;
    }
    setSaving(true);
    try {
      await lapor({
        data: {
          result_id: item.hasil.id,
          penerima_nama: nama.trim(),
          penerima_jabatan: jabatan.trim(),
          media,
          read_back_ok: bacaUlang,
          catatan: catatan.trim(),
        },
      });
      toast.success("Laporan hasil kritis tersimpan");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan laporan");
    } finally {
      setSaving(false);
    }
  }

  const hasil = item?.hasil;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-1.5 text-[15px] text-red-700">
            <PhoneCall className="h-4 w-4" />
            Lapor hasil kritis
          </DialogTitle>
          <DialogDescription className="text-[12px]">
            <span className="font-semibold">{item?.test_nama}</span> · nilai{" "}
            <span className="font-bold text-red-700">
              {teksHasil(hasil)}
              {hasil?.satuan ? ` ${hasil.satuan}` : ""}
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="rounded border border-border bg-muted/40 px-2.5 py-1.5 text-[11px]">
            <p className="font-semibold text-foreground">Kontak pengirim order</p>
            <p className="text-muted-foreground">
              {order?.pengirim_nama || "—"}
              {order?.pengirim_telp ? ` · ${order.pengirim_telp}` : ""}
              {order?.asal_ruang ? ` · ${order.asal_ruang}` : ""}
            </p>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <Field label="Nama penerima" required>
              <Input value={nama} onChange={(e) => setNama(e.target.value)} />
            </Field>
            <Field label="Jabatan penerima">
              <QuickTextInput
                kunci="kritis.penerima_jabatan"
                value={jabatan}
                onChange={setJabatan}
                placeholder="Dokter / perawat / petugas"
              />
            </Field>
          </div>

          <Field label="Media pelaporan" required>
            <Select value={media} onChange={(e) => setMedia(e.target.value)}>
              {MEDIA_LAPOR.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Catatan">
            <QuickTextTextarea
              kunci="kritis.catatan"
              rows={2}
              value={catatan}
              onChange={setCatatan}
              placeholder="Contoh: instruksi segera ke IGD, hasil dibacakan ulang."
            />
          </Field>

          <label className="flex items-start gap-2 rounded border border-red-200 bg-red-50 px-2.5 py-2">
            <input
              type="checkbox"
              checked={bacaUlang}
              onChange={(e) => setBacaUlang(e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5"
            />
            <span className="text-[12px] font-semibold text-red-800">
              Penerima sudah membaca ulang hasil dan sudah dikonfirmasi
            </span>
          </label>
        </div>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button variant="destructive" size="sm" disabled={saving} onClick={simpan}>
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Simpan laporan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}