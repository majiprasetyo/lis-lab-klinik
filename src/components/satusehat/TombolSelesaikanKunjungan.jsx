import { useCallback, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogSelesaikanKunjungan } from "@/components/satusehat/DialogSelesaikanKunjungan";
import { pratinjauSelesaiKunjunganFn, selesaikanKunjunganFn } from "@/lib/server-fns";
import { formatTanggalWaktu } from "@/lib/format";

/**
 * Tombol "Selesaikan kunjungan" — hanya bila Encounter sudah dikirim dan belum finished.
 * Kesiapan (semua hasil tervalidasi & tiga waktu asli tersedia) diperiksa saat tombol
 * ditekan, bukan otomatis saat halaman order dibuka.
 */
export function TombolSelesaikanKunjungan({ order, submission, onSelesai }) {
  const pratinjau = useServerFn(pratinjauSelesaiKunjunganFn);
  const selesai = useServerFn(selesaikanKunjunganFn);
  const [data, setData] = useState(null);
  const [memuat, setMemuat] = useState(false);
  const [open, setOpen] = useState(false);

  const encId = submission?.encounter_id;
  const finished = submission?.encounter_status === "finished";

  const muat = useCallback(async () => {
    if (!encId || finished) {
      setData(null);
      return null;
    }
    setMemuat(true);
    try {
      const d = await pratinjau({ data: { order_id: order.id } });
      setData(d);
      return d;
    } catch {
      setData(null);
      return null;
    } finally {
      setMemuat(false);
    }
  }, [encId, finished, order.id, pratinjau]);

  async function buka() {
    if (data) {
      setOpen(true);
      return;
    }
    const d = await muat();
    if (d) setOpen(true);
    else toast.error("Kesiapan penyelesaian belum dapat diperiksa");
  }

  async function kirim(konfirmasi) {
    try {
      const hasil = await selesai({ data: { order_id: order.id, konfirmasi } });
      toast.success(hasil.pesan || "Kunjungan diselesaikan");
      setOpen(false);
      await muat();
      onSelesai?.();
    } catch (err) {
      toast.error(err?.message || "Gagal menyelesaikan kunjungan");
      await muat();
    }
  }

  const aktif = !!encId && !finished;
  const alasan = !encId
    ? "Encounter belum dikirim ke SATUSEHAT"
    : finished
      ? `Encounter sudah finished${
          submission.encounter_finished_waktu
            ? ` · ${formatTanggalWaktu(submission.encounter_finished_waktu)}`
            : ""
        }`
      : data?.kurang?.length
        ? data.kurang.map((k) => k.pesan).join(" · ")
        : memuat
          ? "Memeriksa kesiapan…"
          : "Kesiapan penyelesaian diperiksa saat tombol ditekan";

  return (
    <>
      <span title={alasan}>
        <Button
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 text-[12px]"
          disabled={!aktif || memuat}
          onClick={buka}
        >
          <LogOut className="h-3.5 w-3.5" />
          {finished ? "Kunjungan selesai" : "Selesaikan kunjungan"}
        </Button>
      </span>

      <DialogSelesaikanKunjungan
        open={open}
        onOpenChange={setOpen}
        data={data}
        onConfirm={kirim}
      />
    </>
  );
}