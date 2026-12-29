import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  BellRing,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Megaphone,
  SkipForward,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/common/StatusBadge";
import { TombolSuaraPanggilan } from "@/components/pendaftaran/TombolSuaraPanggilan";
import { LOKET_ANTREAN_STORAGE, ringkasAntreanLoket } from "@/lib/antrean";
import { mulaiPollingTerlihat } from "@/lib/polling";
import { useSuaraPanggilan } from "@/lib/useSuaraPanggilan";
import { daftarAntreanFn, panggilAntreanFn, ubahStatusAntreanFn } from "@/lib/server-fns";

/**
 * Mini-bar pemanggil antrean loket langsung di atas formulir Pendaftaran.
 * Petugas tidak perlu bolak-balik ke halaman /antrean untuk memanggil pasien berikutnya;
 * nomor aktif juga diteruskan ke induk agar otomatis ditandai selesai saat order tersimpan.
 */
export function BilahAntrean({ aktif = true, onAktifChange }) {
  const daftarFn = useServerFn(daftarAntreanFn);
  const panggilFn = useServerFn(panggilAntreanFn);
  const ubahFn = useServerFn(ubahStatusAntreanFn);
  const { aktif: suaraAktif, ubah: ubahSuara, denganSuara } = useSuaraPanggilan();

  const [loket, setLoket] = useState(
    () =>
      (typeof window !== "undefined" && window.localStorage.getItem(LOKET_ANTREAN_STORAGE)) ||
      "Loket 1"
  );
  const [rows, setRows] = useState([]);
  const [siap, setSiap] = useState(false);
  const [busy, setBusy] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined" && loket.trim()) {
      try {
        window.localStorage.setItem(LOKET_ANTREAN_STORAGE, loket.trim());
      } catch {
        /* abaikan */
      }
    }
  }, [loket]);

  const muat = useCallback(async () => {
    try {
      const res = await daftarFn();
      setRows(res?.antrean || []);
    } catch {
      /* abaikan sementara bila offline */
    } finally {
      setSiap(true);
    }
  }, [daftarFn]);

  useEffect(() => {
    if (!aktif) return undefined;
    return mulaiPollingTerlihat(muat, 6000);
  }, [aktif, muat]);

  const ringkas = useMemo(() => ringkasAntreanLoket(rows, loket), [rows, loket]);
  const { dilayani, berikutnya, jumlahMenunggu, jumlahTotal } = ringkas;

  useEffect(() => {
    onAktifChange?.(dilayani || null);
  }, [dilayani, onAktifChange]);

  async function jalankan(kunci, fn, pesan) {
    if (!loket.trim()) {
      toast.error("Isi nama loket dulu, misalnya Loket 1");
      return;
    }
    setBusy(kunci);
    try {
      const r = await fn();
      if (pesan) toast.success(pesan(r));
      await muat();
    } catch (e) {
      toast.error(e?.message || "Gagal memperbarui antrean");
    } finally {
      setBusy("");
    }
  }

  if (!aktif || !siap) return null;

  // Bila hari ini belum ada nomor antrean dari kiosk sama sekali, tampilkan strip super ringkas.
  if (jumlahTotal === 0) {
    return (
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-border bg-muted/30 px-3 py-1.5 text-[12px] text-muted-foreground">
        <Megaphone className="h-3.5 w-3.5 shrink-0" />
        <span>Antrean kiosk hari ini belum ada.</span>
        <Link
          to="/antrean"
          className="ml-auto inline-flex items-center gap-1 font-medium text-primary hover:underline"
        >
          Buka Panggil Antrean
          <ExternalLink className="h-3 w-3" />
        </Link>
      </div>
    );
  }

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 text-[12px]">
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-sky-900">
          <span>Loket:</span>
          <input
            type="text"
            value={loket}
            maxLength={30}
            onChange={(e) => setLoket(e.target.value)}
            placeholder="Loket 1"
            aria-label="Nama loket pendaftaran"
            className="h-7 w-[92px] rounded border border-sky-300 bg-white px-2 text-[12px] font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </label>

        <span className="hidden h-5 w-px bg-sky-200 sm:block" aria-hidden="true" />

        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-sky-900/80">Dilayani:</span>
          <span className="tnum rounded bg-white px-2 py-0.5 font-mono text-[14px] font-black text-sky-950 ring-1 ring-sky-200">
            {dilayani?.nomor || "—"}
          </span>
        </div>

        <StatusBadge tone={jumlahMenunggu > 0 ? "yellow" : "green"}>
          {jumlahMenunggu > 0 ? `${jumlahMenunggu} menunggu` : "Antrean kosong"}
        </StatusBadge>
      </div>

      <div className="ml-auto flex flex-wrap items-center gap-1.5">
        {dilayani ? (
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 gap-1 bg-white px-2 text-[11px]"
              disabled={!!busy}
              onClick={() =>
                jalankan(
                  "ulang",
                  () =>
                    denganSuara(() =>
                      panggilFn({ data: { loket: loket.trim(), id: dilayani.id } })
                    ),
                  (r) => `Memanggil ulang ${r.nomor}`
                )
              }
            >
              {busy === "ulang" ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <BellRing className="h-3 w-3" />
              )}
              Panggil ulang
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 gap-1 bg-white px-2 text-[11px]"
              disabled={!!busy}
              onClick={() =>
                jalankan(
                  "selesai",
                  () => ubahFn({ data: { id: dilayani.id, status: "selesai" } }),
                  () => `Antrean ${dilayani.nomor} ditandai selesai`
                )
              }
              title="Tandai selesai manual (otomatis selesai juga saat order disimpan)"
            >
              <CheckCircle2 className="h-3 w-3" />
              Selesai
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 gap-1 bg-white px-2 text-[11px]"
              disabled={!!busy}
              onClick={() =>
                jalankan(
                  "lewat",
                  () => ubahFn({ data: { id: dilayani.id, status: "lewat" } }),
                  () => `Antrean ${dilayani.nomor} ditandai tidak hadir`
                )
              }
            >
              <SkipForward className="h-3 w-3" />
              Tidak hadir
            </Button>
          </>
        ) : null}

        <Button
          type="button"
          size="sm"
          className="h-7 gap-1.5 px-2.5 text-[12px]"
          disabled={!!busy || !berikutnya}
          onClick={() =>
            jalankan(
              "berikut",
              () => denganSuara(() => panggilFn({ data: { loket: loket.trim() } })),
              (r) => `Memanggil ${r.nomor} ke ${loket.trim()}`
            )
          }
          title={
            berikutnya
              ? `Panggil nomor ${berikutnya.nomor} (nomor aktif otomatis selesai)`
              : "Tidak ada nomor yang menunggu"
          }
        >
          {busy === "berikut" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Megaphone className="h-3.5 w-3.5" />
          )}
          {berikutnya ? `Panggil berikutnya (${berikutnya.nomor})` : "Tidak ada menunggu"}
        </Button>

        <TombolSuaraPanggilan
          aktif={suaraAktif}
          onUbah={ubahSuara}
          className="h-7 px-2 text-[11px]"
        />

        <Button
          asChild
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 px-2 text-[11px] text-sky-900"
          title="Buka halaman daftar antrean lengkap"
        >
          <Link to="/antrean">
            Detail
            <ExternalLink className="ml-1 h-3 w-3" />
          </Link>
        </Button>
      </div>
    </div>
  );
}
