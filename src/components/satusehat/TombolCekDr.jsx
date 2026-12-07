import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogCekDr } from "@/components/satusehat/DialogCekDr";
import { cekDrFn } from "@/lib/server-fns";

/**
 * Tombol "Cek di SATUSEHAT" — hanya GET DiagnosticReport & Encounter, tanpa konfirmasi
 * No. Lab dan tanpa POST/PUT. Hasil cek ditampilkan di dialog dan dicatat di SatusehatLog.
 */
export function TombolCekDr({ order, submission, onSelesai }) {
  const cek = useServerFn(cekDrFn);
  const [open, setOpen] = useState(false);
  const [memuat, setMemuat] = useState(false);
  const [hasil, setHasil] = useState(null);

  if (!submission) return null;

  async function jalankan() {
    setOpen(true);
    setMemuat(true);
    setHasil(null);
    try {
      const r = await cek({ data: { order_id: order.id } });
      setHasil(r);
      if (r?.ok) onSelesai?.();
    } catch (err) {
      setHasil({ ok: false, pesan: err?.message || "Gagal mengecek ke SATUSEHAT" });
    } finally {
      setMemuat(false);
    }
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="h-8 gap-1.5 text-[12px]"
        disabled={memuat}
        title="Baca DiagnosticReport dan Encounter langsung dari SATUSEHAT (tanpa mengubah data)"
        onClick={jalankan}
      >
        <Eye className="h-3.5 w-3.5" />
        Cek di SATUSEHAT
      </Button>

      <DialogCekDr
        open={open}
        onOpenChange={setOpen}
        data={hasil}
        memuat={memuat}
        onUlang={jalankan}
      />
    </>
  );
}