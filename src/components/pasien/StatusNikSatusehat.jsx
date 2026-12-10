import { AlertTriangle, CheckCircle2, CloudOff, Loader2 } from "lucide-react";

const LABEL_LINGKUNGAN = { sandbox: "Sandbox", production: "" };

/** Satu baris status hasil cek NIK ke Master Patient Index SATUSEHAT. */
export function StatusNikSatusehat({ memuat, hasil }) {
  if (memuat) {
    return (
      <p className="flex items-center gap-1.5 rounded border border-border bg-muted/60 px-2 py-1.5 text-[12px] text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Mengecek NIK ke SATUSEHAT…
      </p>
    );
  }
  if (!hasil || hasil.status === "nonaktif") return null;

  const label = LABEL_LINGKUNGAN[hasil.lingkungan]
    ? ` (${LABEL_LINGKUNGAN[hasil.lingkungan]})`
    : "";

  if (hasil.status === "ditemukan") {
    return (
      <div className="flex items-start gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[12px] text-emerald-800">
        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0">
          <b>Terdaftar di SATUSEHAT{label}</b>
          <span className="tnum"> · IHS {hasil.ihs}</span>
          {hasil.nama ? (
            <span className="block break-words text-emerald-700">Nama: {hasil.nama}</span>
          ) : null}
        </span>
      </div>
    );
  }

  if (hasil.status === "tidak_ditemukan" || hasil.status === "ganda") {
    return (
      <div
        role="alert"
        className="flex items-start gap-1.5 rounded border border-amber-300 bg-amber-50 px-2 py-1.5 text-[12px] text-amber-900"
      >
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0">
          <b>
            {hasil.status === "ganda"
              ? `NIK ganda di SATUSEHAT${label}`
              : `NIK tidak ditemukan di SATUSEHAT${label}`}
          </b>
          <span className="block">
            Cocokkan lagi dengan KTP/KK. Data tetap bisa disimpan, tapi hasil lab mungkin gagal
            terkirim.
          </span>
        </span>
      </div>
    );
  }

  return (
    <p className="flex items-start gap-1.5 rounded border border-border bg-muted/60 px-2 py-1.5 text-[11.5px] text-muted-foreground">
      <CloudOff className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span className="min-w-0 break-words">
        SATUSEHAT belum bisa dicek{hasil.pesan ? `: ${hasil.pesan}` : ""}. Pendaftaran tetap bisa
        lanjut.
      </span>
    </p>
  );
}
