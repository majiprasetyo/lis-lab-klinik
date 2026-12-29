import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Loader2, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OPSI_KERTAS_ESCP } from "@/lib/qz-escp";
import { aktifkanKuitansiRaw, statusDanPrinterQz, tebakPrinterDotMatrix } from "@/lib/qz-tray";

/** Status & aktivasi cetak kuitansi RAW ke printer dot matrix di komputer ini. */
export function CetakCepatRaw({ aktif, printer, kertas, onKertas, onAktif }) {
  const [busy, setBusy] = useState(false);
  const [daftar, setDaftar] = useState(null);
  const [gagal, setGagal] = useState(false);

  function pasang(nama) {
    aktifkanKuitansiRaw(nama);
    setDaftar(null);
    toast.success(`Cetak cepat aktif di komputer ini: ${nama}`);
    onAktif();
  }

  async function aktifkan() {
    setBusy(true);
    setGagal(false);
    try {
      const { printers } = await statusDanPrinterQz();
      const nama = tebakPrinterDotMatrix(printers);
      if (nama) pasang(nama);
      else setDaftar(printers);
    } catch {
      setGagal(true);
    } finally {
      setBusy(false);
    }
  }

  const tautan = (teks) => (
    <Link to="/pengaturan-printer" className="font-semibold text-primary underline">
      {teks}
    </Link>
  );

  if (aktif) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-[12px]">
        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
          <Zap className="h-3.5 w-3.5" /> Cetak cepat dot matrix → {printer}
        </span>
        <select
          aria-label="Ukuran kertas dot matrix"
          value={kertas}
          onChange={(e) => onKertas(e.target.value)}
          className="h-8 rounded border border-input bg-white px-2"
        >
          {OPSI_KERTAS_ESCP.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
        </select>
        {tautan("Ubah printer")}
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded border border-sky-200 bg-sky-50 px-2.5 py-2 text-[12px] text-sky-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          <b>Pakai printer dot matrix?</b> Kirim sebagai teks langsung (RAW), jauh lebih cepat
          daripada PDF.
        </span>
        <Button size="sm" variant="outline" className="h-8" onClick={aktifkan} disabled={busy}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
          Aktifkan cetak cepat
        </Button>
      </div>
      {gagal ? (
        <p className="font-semibold text-red-700">
          Aplikasi QZ Tray belum berjalan di komputer ini. Pasang dan buka QZ Tray dulu, lalu klik
          lagi. Langkahnya ada di {tautan("Pengaturan Printer")}.
        </p>
      ) : null}
      {daftar ? (
        daftar.length ? (
          <label className="flex flex-wrap items-center gap-2">
            Pilih printer dot matrix:
            <select
              value=""
              onChange={(e) => e.target.value && pasang(e.target.value)}
              className="h-8 rounded border border-input bg-white px-2 text-foreground"
            >
              <option value="">— pilih —</option>
              {daftar.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="font-semibold text-red-700">Tidak ada printer terpasang di Windows.</p>
        )
      ) : null}
    </div>
  );
}
