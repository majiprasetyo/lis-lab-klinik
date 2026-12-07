import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, RotateCcw, Send, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/common/StatusBadge";
import { DialogKirim } from "@/components/satusehat/DialogKirim";
import { DialogKoreksi } from "@/components/satusehat/DialogKoreksi";
import {
  kirimKoreksiSatusehatFn,
  kirimSatusehatFn,
  tandaiSalahKirimFn,
} from "@/lib/server-fns";
import { formatTanggalWaktu } from "@/lib/format";
import { WARNA_STATUS_KIRIM } from "@/lib/satusehat";

/** Tombol pengiriman, kirim ulang, koreksi hasil, dan tandai salah kirim. */
export function AksiPengiriman({ data, onChanged, onSelesai }) {
  const kirim = useServerFn(kirimSatusehatFn);
  const kirimKoreksi = useServerFn(kirimKoreksiSatusehatFn);
  const salahKirim = useServerFn(tandaiSalahKirimFn);
  const [mode, setMode] = useState("");
  const [koreksiOpen, setKoreksiOpen] = useState(false);
  const [progres, setProgres] = useState(null);

  const p = data.pengiriman;
  const sudah = p.ada && !["sebagian", "gagal"].includes(p.status);
  const kurang = data.kekurangan || [];

  /** Satu batch; diulang dengan jeda bila kena batas laju agar langkah terakhir tidak terlewat. */
  async function kirimBatch(payload) {
    for (let coba = 0; ; coba += 1) {
      try {
        return await kirim({ data: payload });
      } catch (err) {
        const kena = /rate limit|too many requests|\b429\b/i.test(err?.message || "");
        if (!kena || coba >= 2) throw err;
        await new Promise((r) => setTimeout(r, 1500 * (coba + 1)));
      }
    }
  }

  async function jalankanKirim(konfirmasi) {
    if (mode === "koreksi") {
      try {
        const hasil = await kirimKoreksi({ data: { order_id: data.order.id, konfirmasi } });
        if (hasil.gagal) toast.warning(hasil.pesan);
        else toast.success(hasil.pesan);
        setMode("");
        await onChanged?.();
        onSelesai?.();
      } catch (err) {
        toast.error(err?.message || "Pengiriman gagal");
      }
      return;
    }

    // Pengiriman per batch 10 resource: ulangi panggilan sampai sisa = 0 atau ada kegagalan.
    setProgres({ jalan: true, selesai: 0, total: 0 });
    try {
      let batch = false;
      let putaran = 0;
      let akhir = null;
      while (putaran < 40) {
        putaran += 1;
        akhir = await kirimBatch({
          order_id: data.order.id,
          konfirmasi,
          lanjutkan_gagal: mode === "ulang",
          batch,
        });
        batch = true;
        setProgres({ jalan: true, selesai: akhir.selesai, total: akhir.total });
        if (akhir.gagal > 0 || !akhir.sisa) break;
      }
      if (akhir?.status === "terkirim") toast.success(akhir.pesan);
      else if (akhir?.sisa)
        toast.warning("Pengiriman berhenti sebelum selesai. Ulangi untuk melanjutkan.");
      else toast.warning(akhir?.pesan || "Pengiriman belum lengkap");
      setMode("");
      await onChanged?.();
      onSelesai?.();
    } catch (err) {
      toast.error(err?.message || "Pengiriman gagal");
      await onChanged?.();
    } finally {
      setProgres(null);
    }
  }

  async function jalankanKoreksi({ alasan, konfirmasi }) {
    try {
      const hasil = await salahKirim({
        data: { order_id: data.order.id, alasan, konfirmasi },
      });
      if (hasil.gagal) toast.warning(hasil.pesan);
      else toast.success(hasil.pesan);
      setKoreksiOpen(false);
      await onChanged?.();
      onSelesai?.();
    } catch (err) {
      toast.error(err?.message || "Gagal menandai salah kirim");
    }
  }

  const catatan = !data.boleh_kirim
    ? data.lingkungan === "production" && !data.izin_production
      ? "Nonaktif: saklar izin kirim data pasien ke Production masih mati."
      : `Nonaktif: ${kurang.length} kekurangan belum lengkap.`
    : sudah
      ? p.perlu_koreksi
        ? "Hasil lab dikoreksi setelah pengiriman — kirim versi baru memakai ID yang sama."
        : "Order sudah terkirim. Pengiriman penuh tidak dapat diulang."
      : p.status === "sebagian"
        ? "Sebagian resource belum terkirim. Kirim ulang melanjutkan tanpa membuat duplikat."
        : "Seluruh syarat terpenuhi. Pengiriman hanya atas perintah manual.";

  return (
    <div className="space-y-2 border-t border-border pt-2.5">
      {p.ada ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge tone={WARNA_STATUS_KIRIM[p.status] || "gray"}>{p.status_label}</StatusBadge>
          <span className="text-[11px] text-muted-foreground">
            {formatTanggalWaktu(p.waktu)}
            {p.versi ? ` · versi ${p.versi}` : ""}
            {p.encounter_id ? ` · Encounter ${p.encounter_id}` : ""}
          </span>
        </div>
      ) : null}

      {p.ada && p.gagal?.length ? (
        <p className="flex items-start gap-1.5 rounded border border-yellow-300 bg-yellow-50 px-2.5 py-1.5 text-[11px] leading-snug text-yellow-800">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {p.gagal.length} resource belum berhasil dikirim. Gunakan "Kirim ulang yang gagal".
        </p>
      ) : null}

      {p.perlu_koreksi ? (
        <p className="flex items-start gap-1.5 rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] leading-snug text-red-700">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Perlu kirim koreksi — {p.jumlah_revisi} hasil dikoreksi setelah pengiriman terakhir.
        </p>
      ) : null}

      {p.alasan_koreksi ? (
        <p className="rounded border border-border bg-muted/40 px-2.5 py-1.5 text-[11px] leading-snug text-muted-foreground">
          Ditandai salah kirim {formatTanggalWaktu(p.waktu_koreksi)}: {p.alasan_koreksi}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-[58%] text-[11px] leading-snug text-muted-foreground">{catatan}</p>
        <div className="flex flex-wrap gap-1.5">
          {!sudah ? (
            <Button
              size="sm"
              className="h-8 gap-1.5 text-[12px]"
              disabled={!data.bisa_kirim}
              onClick={() => setMode(p.status === "sebagian" ? "ulang" : "kirim")}
            >
              {p.status === "sebagian" ? (
                <RotateCcw className="h-3.5 w-3.5" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              {p.status === "sebagian" ? "Kirim ulang yang gagal" : "Kirim ke SATUSEHAT"}
            </Button>
          ) : (
            <>
              {p.perlu_koreksi ? (
                <Button
                  size="sm"
                  className="h-8 gap-1.5 text-[12px]"
                  onClick={() => setMode("koreksi")}
                >
                  <Send className="h-3.5 w-3.5" />
                  Kirim koreksi hasil
                </Button>
              ) : null}
              {p.status === "terkirim" ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 text-[12px]"
                  onClick={() => setKoreksiOpen(true)}
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Tandai salah kirim
                </Button>
              ) : null}
            </>
          )}
        </div>
      </div>

      <DialogKirim
        open={!!mode}
        onOpenChange={(v) => {
          if (!v) setMode("");
        }}
        data={data}
        mode={mode || "kirim"}
        progres={progres}
        onConfirm={jalankanKirim}
      />

      <DialogKoreksi
        open={koreksiOpen}
        onOpenChange={setKoreksiOpen}
        data={data}
        onConfirm={jalankanKoreksi}
      />
    </div>
  );
}