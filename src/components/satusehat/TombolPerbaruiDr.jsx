import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogPerbaruiDr } from "@/components/satusehat/DialogPerbaruiDr";
import { perbaruiDrFn, pratinjauPerbaruiDrFn } from "@/lib/server-fns";

/**
 * Tombol "Perbarui DiagnosticReport" — hanya PUT ke DiagnosticReport yang sudah ada
 * agar result mencakup seluruh Observation tersimpan (mis. setelah kirim ulang yang gagal).
 * Pratinjau dimuat saat tombol ditekan, bukan otomatis, agar halaman order tidak
 * membanjiri permintaan data.
 */
export function TombolPerbaruiDr({ order, submission, onSelesai }) {
  const pratinjau = useServerFn(pratinjauPerbaruiDrFn);
  const perbarui = useServerFn(perbaruiDrFn);
  const [data, setData] = useState(null);
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState("");
  const [hasil, setHasil] = useState(null);
  const [open, setOpen] = useState(false);

  const drId = submission?.diagnosticreport_id;
  const penanda = submission?.updated_date;

  const muat = useCallback(async () => {
    if (!drId) return;
    setMemuat(true);
    try {
      const d = await pratinjau({ data: { order_id: order.id } });
      setData(d);
      setGalat("");
    } catch (err) {
      // Pratinjau lama dipertahankan agar dialog tidak hilang.
      setGalat(err?.message || "Gagal memuat pratinjau DiagnosticReport");
    } finally {
      setMemuat(false);
    }
  }, [drId, order.id, pratinjau]);

  // Submission berubah (mis. setelah Cek di SATUSEHAT) — pratinjau dimuat ulang saat dibuka.
  useEffect(() => {
    setData(null);
    setGalat("");
  }, [penanda, drId]);

  async function buka() {
    setHasil(null);
    setOpen(true);
    if (!data && !memuat) await muat();
  }

  async function kirim(konfirmasi) {
    setHasil(null);
    try {
      const r = await perbarui({ data: { order_id: order.id, konfirmasi } });
      setHasil(r);
      await muat();
      onSelesai?.();
    } catch (err) {
      setHasil({ ok: false, pesan: err?.message || "Gagal memperbarui DiagnosticReport" });
      await muat();
    }
  }

  if (!drId) return null;

  const alasan = galat
    ? galat
    : data?.pesan
      ? data.pesan
      : data
        ? `${data.jumlah_observation || 0} Observation tersimpan, ${
            data.jumlah_tercatat || 0
          } tercatat di DiagnosticReport`
        : "Muat pratinjau dan perbarui DiagnosticReport";

  return (
    <>
      <span title={alasan}>
        <Button
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 text-[12px]"
          disabled={memuat}
          onClick={buka}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${memuat ? "animate-spin" : ""}`} />
          Perbarui DiagnosticReport
        </Button>
      </span>

      <DialogPerbaruiDr
        open={open}
        onOpenChange={setOpen}
        data={data}
        galat={galat}
        hasil={hasil}
        onConfirm={kirim}
      />
    </>
  );
}