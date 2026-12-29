import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { BellRing, CheckCircle2, Loader2, Megaphone, RotateCcw, SkipForward } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { StatusBadge } from "@/components/common/StatusBadge";
import { TombolSuaraPanggilan } from "@/components/pendaftaran/TombolSuaraPanggilan";
import { Field, Input } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { canRegister } from "@/lib/roles";
import { formatJam } from "@/lib/format";
import { LOKET_ANTREAN_STORAGE, ringkasAntreanLoket } from "@/lib/antrean";
import { mulaiPollingTerlihat } from "@/lib/polling";
import { useSuaraPanggilan } from "@/lib/useSuaraPanggilan";
import { daftarAntreanFn, panggilAntreanFn, ubahStatusAntreanFn } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/antrean")({
  component: AntreanPage,
  head: () => ({
    meta: [{ title: "Panggil Antrean · LIS Labkes Purwakarta" }],
  }),
});

const META = {
  menunggu: { label: "Menunggu", tone: "yellow" },
  dipanggil: { label: "Dipanggil", tone: "blue" },
  selesai: { label: "Selesai", tone: "green" },
  lewat: { label: "Dilewati", tone: "gray" },
};

function AntreanPage() {
  const { user } = useAuth();
  const boleh = canRegister(user);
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
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");

  const muat = useCallback(async () => {
    try {
      const res = await daftarFn();
      setRows(res.antrean || []);
    } catch (e) {
      toast.error(e?.message || "Gagal memuat antrean");
    } finally {
      setLoading(false);
    }
  }, [daftarFn]);

  useEffect(() => {
    if (!boleh) return undefined;
    return mulaiPollingTerlihat(muat, 5000);
  }, [boleh, muat]);

  useEffect(() => {
    if (loket.trim()) window.localStorage.setItem(LOKET_ANTREAN_STORAGE, loket.trim());
  }, [loket]);

  const { menunggu, dilayani } = useMemo(() => ringkasAntreanLoket(rows, loket), [rows, loket]);

  async function jalankan(kunci, fn, sukses) {
    if (!loket.trim()) {
      toast.error("Isi nama loket dulu, misalnya Loket 1");
      return;
    }
    setBusy(kunci);
    try {
      const r = await fn();
      if (sukses) toast.success(sukses(r));
      await muat();
    } catch (e) {
      toast.error(e?.message || "Gagal");
    } finally {
      setBusy("");
    }
  }

  const panggilBerikut = () =>
    jalankan(
      "berikut",
      () => denganSuara(() => panggilFn({ data: { loket: loket.trim() } })),
      (r) => `Memanggil ${r.nomor}`
    );
  const panggil = (a) =>
    jalankan(
      `p-${a.id}`,
      () => denganSuara(() => panggilFn({ data: { loket: loket.trim(), id: a.id } })),
      (r) => `Memanggil ${r.nomor}`
    );
  const ubah = (a, status) =>
    jalankan(`${status}-${a.id}`, () => ubahFn({ data: { id: a.id, status } }), null);

  if (!boleh) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-border bg-card p-6 text-center">
        <p className="font-semibold">Pemanggil antrean hanya untuk petugas pendaftaran.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Panggil Antrean"
        description="Antrean loket pendaftaran hari ini. Nomor diambil pasien di kiosk dan dipanggil ke layar ruang tunggu."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link to="/pendaftaran">Buka Pendaftaran</Link>
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
        <div className="space-y-4 rounded-lg border border-border bg-card p-4">
          <Field
            label="Loket Anda"
            hint="Tampil di layar: “Silakan ke …”. Tersimpan di komputer ini."
          >
            <Input
              value={loket}
              maxLength={30}
              onChange={(e) => setLoket(e.target.value)}
              placeholder="Loket 1"
            />
          </Field>

          <div className="flex items-center justify-between gap-3">
            <p className="text-[12px] text-muted-foreground">
              Suara panggilan dari komputer ini, di samping suara layar TV.
            </p>
            <TombolSuaraPanggilan aktif={suaraAktif} onUbah={ubahSuara} className="shrink-0" />
          </div>

          <div className="rounded-lg border border-border bg-muted/40 p-4 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Sedang dilayani di {loket.trim() || "loket ini"}
            </p>
            <p className="my-1 font-mono text-5xl font-black">{dilayani?.nomor || "—"}</p>
            {dilayani ? (
              <p className="text-[12px] text-muted-foreground">
                Dipanggil {formatJam(dilayani.waktu_panggil)} · {dilayani.jumlah_panggil}×
              </p>
            ) : null}
            {dilayani ? (
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!!busy}
                  onClick={() => panggil(dilayani)}
                >
                  <BellRing className="mr-1 h-4 w-4" /> Panggil ulang
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!!busy}
                  onClick={() => ubah(dilayani, "selesai")}
                >
                  <CheckCircle2 className="mr-1 h-4 w-4" /> Selesai
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!!busy}
                  onClick={() => ubah(dilayani, "lewat")}
                >
                  <SkipForward className="mr-1 h-4 w-4" /> Tidak hadir
                </Button>
              </div>
            ) : null}
          </div>

          <Button
            className="h-14 w-full text-lg"
            disabled={!!busy || !menunggu.length}
            onClick={panggilBerikut}
          >
            {busy === "berikut" ? (
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            ) : (
              <Megaphone className="mr-2 h-5 w-5" />
            )}
            {menunggu.length
              ? `Panggil berikutnya (${menunggu[0].nomor})`
              : "Tidak ada yang menunggu"}
          </Button>
          <p className="text-center text-[12px] text-muted-foreground">
            {menunggu.length} orang menunggu. Nomor yang sedang dilayani otomatis ditandai selesai.
          </p>
        </div>

        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <table className="w-full text-[12px]">
            <thead className="bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Nomor</th>
                <th className="px-3 py-2">Ambil</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Loket</th>
                <th className="px-3 py-2">Dipanggil</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">
                    Memuat antrean…
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">
                    Belum ada nomor antrean hari ini.
                  </td>
                </tr>
              ) : (
                rows.map((a) => {
                  const m = META[a.status] || META.menunggu;
                  return (
                    <tr key={a.id} className="border-t border-border">
                      <td className="px-3 py-2 font-mono text-[14px] font-bold">{a.nomor}</td>
                      <td className="px-3 py-2">{formatJam(a.waktu_ambil)}</td>
                      <td className="px-3 py-2">
                        <StatusBadge tone={m.tone}>{m.label}</StatusBadge>
                      </td>
                      <td className="px-3 py-2">{a.loket || "—"}</td>
                      <td className="px-3 py-2">
                        {a.waktu_panggil
                          ? `${formatJam(a.waktu_panggil)} · ${a.jumlah_panggil}×`
                          : "—"}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {a.status === "menunggu" || a.status === "lewat" ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={!!busy}
                            onClick={() => panggil(a)}
                          >
                            <BellRing className="mr-1 h-3.5 w-3.5" /> Panggil
                          </Button>
                        ) : null}
                        {a.status === "lewat" ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={!!busy}
                            onClick={() => ubah(a, "menunggu")}
                          >
                            <RotateCcw className="mr-1 h-3.5 w-3.5" /> Kembalikan
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
