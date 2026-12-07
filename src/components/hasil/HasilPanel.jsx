import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, History, PencilLine, PhoneCall } from "lucide-react";
import { Panel } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { TabelHasil } from "@/components/hasil/TabelHasil";
import { LaporKritisDialog } from "@/components/hasil/LaporKritisDialog";
import { KoreksiDialog } from "@/components/hasil/KoreksiDialog";
import { daftarAktif } from "@/lib/lab-api";
import { canInputHasil, canValidasiHasil } from "@/lib/roles";
import { useAuth } from "@/lib/AuthContext";
import { formatTanggalWaktu } from "@/lib/format";
import { muatHasilKerjaFn } from "@/lib/server-fns";

const MEDIA_LABEL = { telepon: "telepon", langsung: "langsung", whatsapp: "WhatsApp" };

export function HasilPanel({ orderId, onChanged }) {
  const { user } = useAuth();
  const muat = useServerFn(muatHasilKerjaFn);
  const bolehKoreksi = canValidasiHasil(user);
  const bolehLapor = canInputHasil(user) || canValidasiHasil(user);

  const [data, setData] = useState(null);
  const [revisi, setRevisi] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogLapor, setDialogLapor] = useState(null);
  const [dialogKoreksi, setDialogKoreksi] = useState(null);

  const isi = useCallback(async () => {
    setLoading(true);
    try {
      const res = await muat({ data: { order_id: orderId } });
      setData(res);
      setRevisi(
        await daftarAktif(
          "ResultRevision",
          { order_id: orderId },
          { sort: "-waktu", limit: 100 }
        ).catch(() => [])
      );
    } catch (err) {
      toast.error(err?.message || "Gagal memuat hasil pemeriksaan");
    } finally {
      setLoading(false);
    }
  }, [muat, orderId]);

  useEffect(() => {
    isi();
  }, [isi]);

  const berhasil = useCallback(() => {
    isi();
    onChanged?.();
  }, [isi, onChanged]);

  const items = data?.items || [];
  const denganHasil = items.filter((i) => i.hasil);
  const belumLapor = denganHasil.filter(
    (i) => i.hasil.is_kritis && i.hasil.status === "divalidasi" && !i.laporan
  );

  return (
    <Panel
      title="Hasil pemeriksaan"
      description={
        loading
          ? "Memuat hasil…"
          : `${denganHasil.length} dari ${items.length} pemeriksaan memiliki hasil`
      }
      actions={
        belumLapor.length ? (
          <StatusBadge tone="red">{belumLapor.length} kritis belum dilapor</StatusBadge>
        ) : null
      }
    >
      {loading ? (
        <p className="text-[12px] text-muted-foreground">Memuat hasil pemeriksaan…</p>
      ) : (
        <div className="space-y-2">
          {belumLapor.length ? (
            <div className="flex items-start gap-2 rounded border border-red-300 bg-red-50 px-2.5 py-2 text-[12px] font-semibold text-red-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {belumLapor.length} hasil kritis sudah divalidasi tetapi belum dilaporkan — order
                tidak dapat ditandai selesai sebelum dilaporkan.
              </span>
            </div>
          ) : null}

          <TabelHasil
            items={denganHasil}
            aksi={(it) => {
              const h = it.hasil;
              const tombol = [];
              if (h.is_kritis && h.status === "divalidasi" && !it.laporan && bolehLapor) {
                tombol.push(
                  <Button
                    key="lapor"
                    variant="destructive"
                    size="sm"
                    className="h-7 gap-1 px-2 text-[11px]"
                    onClick={() => setDialogLapor(it)}
                  >
                    <PhoneCall className="h-3 w-3" />
                    Lapor kritis
                  </Button>
                );
              }
              if (h.status === "divalidasi" && bolehKoreksi) {
                tombol.push(
                  <Button
                    key="koreksi"
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1 px-2 text-[11px]"
                    onClick={() => setDialogKoreksi(it)}
                  >
                    <PencilLine className="h-3 w-3" />
                    Koreksi
                  </Button>
                );
              }
              if (it.laporan) {
                tombol.push(
                  <p key="laporan" className="text-[10px] leading-snug text-emerald-700">
                    Dilaporkan {formatTanggalWaktu(it.laporan.waktu_lapor)} ke{" "}
                    {it.laporan.penerima_nama} ({MEDIA_LABEL[it.laporan.media] || it.laporan.media})
                  </p>
                );
              }
              return tombol.length ? <div className="space-y-1">{tombol}</div> : null;
            }}
          />

          {revisi.length ? (
            <div className="rounded border border-border bg-muted/30 px-2.5 py-2">
              <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                <History className="h-3 w-3" />
                Riwayat koreksi
              </p>
              <ul className="mt-1 space-y-1">
                {revisi.map((r) => (
                  <li key={r.id} className="text-[11px] text-muted-foreground">
                    <span className="font-semibold text-foreground">{r.test_nama}</span>:{" "}
                    <span className="tnum">{r.nilai_lama}</span> →{" "}
                    <span className="tnum font-semibold">{r.nilai_baru}</span> · {r.alasan} ·{" "}
                    {r.pelaku_email} · {formatTanggalWaktu(r.waktu)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      )}

      <LaporKritisDialog
        open={!!dialogLapor}
        onOpenChange={(v) => !v && setDialogLapor(null)}
        item={dialogLapor}
        order={data?.order}
        onSaved={berhasil}
      />
      <KoreksiDialog
        open={!!dialogKoreksi}
        onOpenChange={(v) => !v && setDialogKoreksi(null)}
        item={dialogKoreksi}
        onSaved={berhasil}
      />
    </Panel>
  );
}