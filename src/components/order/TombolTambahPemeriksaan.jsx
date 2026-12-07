import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, PlusCircle } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { kembalikanKonsulFn } from "@/lib/server-fns";

/** Kirim order jalur pengantar ke konsul dokter jaga untuk pemeriksaan tambahan. */
export function TombolTambahPemeriksaan({ order, onSelesai }) {
  const kirim = useServerFn(kembalikanKonsulFn);
  const [saving, setSaving] = useState(false);

  async function jalankan() {
    setSaving(true);
    try {
      await kirim({ data: { order_id: order.id } });
      toast.success("Order dikirim ke konsul dokter jaga");
      onSelesai?.();
    } catch (err) {
      toast.error(err?.message || "Gagal mengirim ke konsul");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" size="sm" className="h-7 gap-1.5 text-[11px]" disabled={saving}>
          {saving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <PlusCircle className="h-3.5 w-3.5" />
          )}
          Tambah pemeriksaan di luar pengantar
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Kirim ke konsul dokter jaga?</AlertDialogTitle>
          <AlertDialogDescription>
            Order kembali berstatus <strong>Menunggu konsul</strong> agar dokter jaga menambahkan
            pemeriksaan di luar surat pengantar. Pemeriksaan yang sudah ada tetap tersimpan dan
            tidak dapat dihapus.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Batal</AlertDialogCancel>
          <AlertDialogAction onClick={jalankan}>Ya, kirim ke konsul</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}