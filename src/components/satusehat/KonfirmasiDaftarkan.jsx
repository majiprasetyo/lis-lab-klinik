import { useEffect, useState } from "react";
import { Loader2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/common/Field";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const KATA = "DAFTARKAN";

/** Konfirmasi pendaftaran: wajib mengetik kata DAFTARKAN. */
export function KonfirmasiDaftarkan({ open, onOpenChange, onKonfirmasi, mengirim, lingkunganLabel }) {
  const [kata, setKata] = useState("");

  useEffect(() => {
    if (open) setKata("");
  }, [open]);

  const cocok = kata.trim().toUpperCase() === KATA;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[15px]">
            <ShieldAlert className="h-4 w-4 text-red-600" />
            Daftarkan Location ke SATUSEHAT?
          </DialogTitle>
          <DialogDescription className="text-[12px]">
            Satu permintaan POST /Location dikirim ke lingkungan {lingkunganLabel || "aktif"}. Bila
            berhasil, ID Location yang dikembalikan langsung disimpan pada pengaturan. Tindakan ini
            tidak mengirim data pasien.
          </DialogDescription>
        </DialogHeader>

        <Field
          label={`Ketik ${KATA} untuk melanjutkan`}
          required
          hint="Huruf besar/kecil tidak dibedakan."
        >
          <Input
            value={kata}
            autoFocus
            maxLength={20}
            onChange={(e) => setKata(e.target.value)}
            placeholder={KATA}
          />
        </Field>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={mengirim}>
            Batal
          </Button>
          <Button
            size="sm"
            className="gap-1.5 bg-red-600 text-white hover:bg-red-700"
            disabled={!cocok || mengirim}
            onClick={() => onKonfirmasi(kata.trim())}
          >
            {mengirim ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Daftarkan sekarang
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}