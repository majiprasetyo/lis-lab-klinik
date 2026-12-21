import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/common/Field";
import QuickTextInput from "@/components/quicktext/QuickTextInput";
import QuickTextTextarea from "@/components/quicktext/QuickTextTextarea";
import { teksHasil } from "@/lib/hasil";
import { koreksiHasilFn } from "@/lib/server-fns";

export function KoreksiDialog({ open, onOpenChange, item, onSaved }) {
  const koreksi = useServerFn(koreksiHasilFn);
  const kualitatif = item?.test?.tipe_hasil === "kualitatif";
  const [angka, setAngka] = useState("");
  const [teks, setTeks] = useState("");
  const [catatan, setCatatan] = useState("");
  const [alasan, setAlasan] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !item?.hasil) return;
    setAngka(item.hasil.nilai_angka ?? "");
    setTeks(item.hasil.nilai_teks ?? "");
    setCatatan(item.hasil.catatan ?? "");
    setAlasan("");
  }, [open, item]);

  async function simpan() {
    if (!alasan.trim()) {
      toast.error("Alasan koreksi wajib diisi");
      return;
    }
    const nilaiKosong = kualitatif ? !teks.trim() : !String(angka).trim();
    if (nilaiKosong) {
      toast.error("Nilai hasil baru wajib diisi");
      return;
    }
    setSaving(true);
    try {
      const res = await koreksi({
        data: {
          result_id: item.hasil.id,
          nilai_angka: kualitatif ? null : angka,
          nilai_teks: kualitatif ? teks.trim() : "",
          catatan: catatan.trim(),
          alasan: alasan.trim(),
        },
      });
      toast.success(`Hasil dikoreksi · versi ${res.versi} menunggu validasi ulang`);
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal mengoreksi hasil");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[440px]">
        <DialogHeader>
          <DialogTitle className="text-[15px]">Koreksi hasil tervalidasi</DialogTitle>
          <DialogDescription className="text-[12px]">
            <span className="font-semibold">{item?.test_nama}</span> · nilai lama{" "}
            <span className="tnum font-semibold">{teksHasil(item?.hasil)}</span>
            {item?.hasil?.versi ? ` · versi ${item.hasil.versi}` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <Field label="Nilai baru" required>
            {kualitatif ? (
              <Input value={teks} onChange={(e) => setTeks(e.target.value)} />
            ) : (
              <Input
                type="number"
                step="any"
                value={angka}
                onChange={(e) => setAngka(e.target.value)}
                className="tnum"
              />
            )}
          </Field>
          <Field label="Catatan hasil" hint="Misalnya pengenceran atau kondisi spesimen.">
            <QuickTextInput
              kunci="hasil.catatan"
              value={catatan}
              onChange={setCatatan}
              placeholder="Contoh: Diencerkan 1:2"
            />
          </Field>
          <Field
            label="Alasan koreksi"
            required
            hint="Tersimpan bersama nilai lama dan baru di riwayat revisi."
          >
            <QuickTextTextarea
              kunci="hasil.alasan_koreksi"
              rows={3}
              value={alasan}
              onChange={setAlasan}
              placeholder="Contoh: kesalahan input desimal, hasil ulang alat…"
            />
          </Field>
          <p className="rounded border border-yellow-300 bg-yellow-50 px-2.5 py-1.5 text-[11px] font-semibold text-yellow-800">
            Hasil lama berstatus direvisi; versi baru harus diverifikasi dan divalidasi ulang.
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button size="sm" disabled={saving} onClick={simpan}>
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Simpan koreksi
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}