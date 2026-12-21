import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock,
  FileText,
  FlaskConical,
  Home,
  Info,
  Loader2,
  Printer,
  Undo2,
  User,
} from "lucide-react";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/common/Field";
import QuickTextTextarea from "@/components/quicktext/QuickTextTextarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormBayar } from "@/components/kasir/FormBayar";
import { CetakKwitansi } from "@/components/kasir/CetakKwitansi";
import { cetakOtomatisQrisAktif } from "@/components/kasir/PemberitahuanQris";
import { useAuth } from "@/lib/AuthContext";
import { canKasir, canLihatKasir } from "@/lib/roles";
import { ajukanPembatalanFn, muatKasirFn, simpanPembayaranFn } from "@/lib/server-fns";
import { segarkanQris } from "@/lib/useQrisMasuk";
import { formatTanggalWaktu, rupiah } from "@/lib/format";
import { metaOrder } from "@/lib/order-meta";
import {
  harusCetakOtomatisPembayaran,
  labelJenis,
  labelMetode,
  metaBayar,
} from "@/lib/kasir";
import { LABEL_PENJAMIN } from "@/lib/fktp-mitra";

export const Route = createFileRoute("/_authed/kasir/$orderId")({
  component: KasirDetailPage,
  head: () => ({ meta: [{ title: "Tagihan Order · LIS Labkes Purwakarta" }] }),
});

function KasirDetailPage() {
  const { orderId } = Route.useParams();
  const { user } = useAuth();
  const boleh = canLihatKasir(user);
  const transaksi = canKasir(user);

  const muatFn = useServerFn(muatKasirFn);
  const simpanFn = useServerFn(simpanPembayaranFn);
  const batalFn = useServerFn(ajukanPembatalanFn);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [cetakId, setCetakId] = useState("");
  const [autoCetakId, setAutoCetakId] = useState("");
  const [batal, setBatal] = useState(null);
  const [alasan, setAlasan] = useState("");
  const [refund, setRefund] = useState("");
  /** Hasil simpan terakhir: tampilkan kuitansi & langkah berikutnya. */
  const [selesai, setSelesai] = useState(null);
  const [bukaPaket, setBukaPaket] = useState(() => new Set());

  const muat = useCallback(async () => {
    try {
      const res = await muatFn({ data: { order_id: orderId } });
      setData(res);
      return res;
    } catch (err) {
      toast.error(err?.message || "Gagal memuat tagihan.");
      return null;
    } finally {
      setLoading(false);
    }
  }, [muatFn, orderId]);

  useEffect(() => {
    setSelesai(null);
    setCetakId("");
    setAutoCetakId("");
    if (boleh) {
      setLoading(true);
      muat();
    }
  }, [boleh, muat]);

  const kwitansi = useMemo(
    () => (data?.pembayaran || []).find((p) => p.id === (cetakId || autoCetakId)) || null,
    [data, cetakId, autoCetakId]
  );

  async function simpan(payload, opsi = {}) {
    setBusy(true);
    try {
      const res = await simpanFn({ data: { order_id: orderId, ...payload } });
      const harusAutoCetak = harusCetakOtomatisPembayaran(
        payload,
        cetakOtomatisQrisAktif(),
        Boolean(opsi.cetakOtomatis)
      );
      const labelM = payload.metode ? ` ${labelMetode(payload.metode)}` : "";
      toast.success(
        harusAutoCetak
          ? `Pembayaran${labelM} tersimpan · ${res.no_kwitansi} — mencetak kwitansi…`
          : `Pembayaran tersimpan · ${res.no_kwitansi}`
      );
      setSelesai(res);
      if (payload.metode === "qris") segarkanQris();
      const dataBaru = await muat();
      if (harusAutoCetak && dataBaru?.pembayaran?.some((p) => p.id === res.id)) {
        setAutoCetakId(res.id);
      }
      return true;
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan pembayaran.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function kirimBatal() {
    if (!batal) return;
    setBusy(true);
    try {
      await batalFn({
        data: { payment_id: batal.id, alasan, refund: Number(refund) || 0 },
      });
      toast.success("Pengajuan pembatalan dikirim untuk persetujuan admin/pimpinan.");
      setBatal(null);
      setAlasan("");
      setRefund("");
      await muat();
    } catch (err) {
      toast.error(err?.message || "Gagal mengajukan pembatalan.");
    } finally {
      setBusy(false);
    }
  }

  if (!boleh) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-border bg-card p-6 text-center">
        <p className="font-semibold">Modul kasir tidak tersedia untuk peran Anda.</p>
      </div>
    );
  }

  if (loading || !data) {
    return (
      <div className="flex items-center gap-2 p-6 text-[13px] text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Memuat tagihan…
      </div>
    );
  }

  const {
    order,
    rincian,
    total,
    jumlahItemBaru,
    pembayaran,
    alasan: masterAlasan,
    instansi,
    setting,
  } = data;
  const fktp = data.fktp || null;
  const kodeFktp = new Set((fktp?.rincian || []).map((r) => r.kode));
  const totalPasien = fktp ? Number(data.totalPasien) || 0 : total;
  const st = metaOrder(order.status);
  const bayar = metaBayar(order.status_bayar);
  const kembalianSelesai =
    Number((pembayaran || []).find((p) => p.id === selesai?.id)?.kembalian) || 0;
  const bisaBayar = transaksi && jumlahItemBaru > 0 && order.status !== "batal";
  // Setelah lunas: tampilkan rincian dari pembayaran aktif (bukan tabel "belum ditagihkan" kosong).
  const pembayaranAktif = (pembayaran || []).filter((p) => p.status !== "dibatalkan");
  const sudahDitagih = jumlahItemBaru === 0 && pembayaranAktif.length > 0;
  const rincianTagihan = sudahDitagih
    ? pembayaranAktif.flatMap((p) =>
        (Array.isArray(p.rincian) ? p.rincian : []).map((r) => ({ ...r, kwitansi: p.no_kwitansi }))
      )
    : [];
  const totalTagihan = rincianTagihan.reduce((n, r) => n + (Number(r.tarif) || 0), 0);
  // Status tagihan dibaca dari kwitansi aktif (sumber kebenaran pembayaran).
  const metaTagihan = metaBayar(pembayaranAktif[0]?.status || order.status_bayar);

  return (
    <div className="space-y-4">
      <nav className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
        <Link to="/" aria-label="Beranda" className="hover:text-primary">
          <Home className="h-3.5 w-3.5" />
        </Link>
        <span>/</span>
        <Link to="/kasir" className="hover:text-primary">
          Kasir
        </Link>
        <span>/</span>
        <span className="text-foreground">Tagihan Order</span>
      </nav>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <FileText className="h-7 w-7 text-primary" />
          <h1 className="text-[24px] font-bold leading-tight text-foreground">Tagihan Order</h1>
          <span className="tnum rounded-md border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[20px] font-bold text-primary">
            {order.no_lab}
          </span>
        </div>
        <Button asChild variant="outline" className="h-10">
          <Link to="/kasir">
            <ArrowLeft className="h-4 w-4" /> Kembali ke antrean
          </Link>
        </Button>
      </div>

      <div className="grid gap-4 rounded-xl border border-border bg-card px-5 py-4 shadow-sm sm:grid-cols-2 xl:grid-cols-[1.3fr_1fr_1.2fr_1fr] xl:divide-x xl:divide-border">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-sky-100 text-primary">
            <User className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[17px] font-bold uppercase text-foreground">
              {order.nama_pasien}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px]">
              <span className="tnum text-muted-foreground">
                {/^RM/i.test(String(order.no_rm || "")) ? order.no_rm : `RM ${order.no_rm || "—"}`}
              </span>
              <span className="rounded-md bg-sky-100 px-2 py-0.5 font-semibold text-sky-800">
                Pasien {LABEL_PENJAMIN[order.penjamin] || "Umum"}
              </span>
              {order.prioritas === "cito" ? <StatusBadge tone="red">Cito</StatusBadge> : null}
            </div>
          </div>
        </div>
        <InfoStrip ikon={CalendarDays} label="Tgl Permintaan">
          <span className="tnum">{formatTanggalWaktu(order.tgl_permintaan)}</span>
        </InfoStrip>
        <InfoStrip ikon={FlaskConical} label="Dokter/Pengirim">
          {order.pengirim_nama || "—"}
        </InfoStrip>
        <InfoStrip ikon={Clock} label="Status Pembayaran">
          <span className="flex flex-wrap items-center gap-1.5">
            {sudahDitagih ? (
              <StatusBadge tone={metaTagihan.tone}>{metaTagihan.label}</StatusBadge>
            ) : order.status_bayar && order.status_bayar !== "belum_bayar" ? (
              <StatusBadge tone={bayar.tone}>{bayar.label}</StatusBadge>
            ) : jumlahItemBaru > 0 && order.status !== "batal" ? (
              <StatusBadge tone="yellow">Menunggu bayar</StatusBadge>
            ) : (
              <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
            )}
          </span>
        </InfoStrip>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-4">
          <Kartu
            ikon={ClipboardList}
            judul={sudahDitagih ? "Rincian Tagihan" : "Rincian Pemeriksaan"}
          >
            {sudahDitagih ? (
              <table className="w-full text-[13px]">
                <thead className="bg-muted/70 text-left text-[12px] font-semibold text-foreground">
                  <tr>
                    <th className="w-12 rounded-l-md px-3 py-2">No</th>
                    <th className="px-2 py-2">Pemeriksaan</th>
                    <th className="px-2 py-2">Kwitansi</th>
                    <th className="rounded-r-md px-3 py-2 text-right">Tarif (Rp)</th>
                  </tr>
                </thead>
                <tbody>
                  {rincianTagihan.map((r, i) => (
                    <tr
                      key={`${r.kode}-${i}`}
                      className="border-b border-border/60 align-top last:border-0"
                    >
                      <td className="tnum px-3 py-2.5">{i + 1}</td>
                      <td className="px-2 py-2.5">{r.nama}</td>
                      <td className="tnum px-2 py-2.5 text-[12px] text-muted-foreground">
                        {r.kwitansi}
                      </td>
                      <td className="tnum px-3 py-2.5 text-right font-semibold">
                        {rupiah(r.tarif)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={4} className="pt-3">
                      <div className="flex items-center justify-between rounded-lg bg-sky-100/80 px-4 py-3">
                        <span className="text-[15px] font-bold text-foreground">Total Tagihan</span>
                        <span className="tnum text-[20px] font-bold text-foreground">
                          Rp {rupiah(totalTagihan)}
                        </span>
                      </div>
                    </td>
                  </tr>
                </tfoot>
              </table>
            ) : jumlahItemBaru === 0 ? (
              <p className="text-[13px] text-muted-foreground">
                {order.status === "batal"
                  ? "Order dibatalkan — tidak ada tagihan."
                  : "Belum ada pemeriksaan pada order ini."}
              </p>
            ) : (
              <table className="w-full text-[13px]">
                <thead className="bg-muted/70 text-left text-[12px] font-semibold text-foreground">
                  <tr>
                    <th className="w-12 rounded-l-md px-3 py-2">No</th>
                    <th className="px-2 py-2">Pemeriksaan</th>
                    <th className="rounded-r-md px-3 py-2 text-right">Tarif (Rp)</th>
                  </tr>
                </thead>
                <tbody>
                  {rincian.map((r, i) => {
                    const adaIsi = Array.isArray(r.isi) && r.isi.length > 0;
                    const terbuka = bukaPaket.has(r.kode);
                    return (
                      <tr
                        key={`${r.kode}-${i}`}
                        className="border-b border-border/60 align-top last:border-0"
                      >
                        <td className="tnum px-3 py-2.5">{i + 1}</td>
                        <td className="px-2 py-2.5">
                          {adaIsi ? (
                            <button
                              type="button"
                              className="inline-flex items-center gap-1.5 text-left font-semibold hover:text-primary"
                              aria-expanded={terbuka}
                              onClick={() =>
                                setBukaPaket((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(r.kode)) next.delete(r.kode);
                                  else next.add(r.kode);
                                  return next;
                                })
                              }
                            >
                              {terbuka ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                              {r.nama}
                              <span className="text-[12px] font-normal text-muted-foreground">
                                ({r.isi.length} tes)
                              </span>
                            </button>
                          ) : (
                            r.nama
                          )}
                          {adaIsi && terbuka ? (
                            <ul className="mt-2 list-disc space-y-1 rounded-md bg-muted/50 py-2 pl-9 pr-3 text-[13px] text-foreground">
                              {r.isi.map((n, j) => (
                                <li key={`${n}-${j}`}>{n}</li>
                              ))}
                            </ul>
                          ) : null}
                          {fktp && kodeFktp.has(r.kode) ? (
                            <span className="ml-1.5 rounded bg-orange-100 px-1 py-0.5 text-[10px] font-semibold text-orange-900">
                              FKTP
                            </span>
                          ) : null}
                        </td>
                        <td className="tnum px-3 py-2.5 text-right font-semibold">
                          {rupiah(r.tarif)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3} className="pt-3">
                      <div className="flex items-center justify-between rounded-lg bg-sky-100/80 px-4 py-3">
                        <span className="text-[15px] font-bold text-foreground">Total Tagihan</span>
                        <span className="tnum text-[20px] font-bold text-foreground">
                          Rp {rupiah(total)}
                        </span>
                      </div>
                    </td>
                  </tr>
                  {fktp ? (
                    <>
                      <tr className="text-muted-foreground">
                        <td colSpan={2} className="px-3 pt-2">
                          Ditagihkan ke {fktp.nama}
                        </td>
                        <td className="tnum px-3 pt-2 text-right">{rupiah(fktp.total)}</td>
                      </tr>
                      <tr className="font-semibold">
                        <td colSpan={2} className="px-3 py-1">
                          Dibayar pasien
                        </td>
                        <td className="tnum px-3 py-1 text-right">{rupiah(totalPasien)}</td>
                      </tr>
                    </>
                  ) : null}
                </tfoot>
              </table>
            )}
          </Kartu>

          <Kartu ikon={Info} judul="Informasi Order">
            <dl className="grid grid-cols-[140px_12px_1fr] gap-y-2 text-[13px]">
              <dt className="text-muted-foreground">Penjamin</dt>
              <dd className="text-muted-foreground">:</dd>
              <dd>{LABEL_PENJAMIN[order.penjamin] || "Umum"}</dd>
              <dt className="text-muted-foreground">Prioritas</dt>
              <dd className="text-muted-foreground">:</dd>
              <dd className={order.prioritas === "cito" ? "font-bold text-red-700" : ""}>
                {order.prioritas === "cito" ? "CITO" : "Rutin"}
              </dd>
              <dt className="text-muted-foreground">Faskes Perujuk</dt>
              <dd className="text-muted-foreground">:</dd>
              <dd>{order.nama_faskes_perujuk || "—"}</dd>
              <dt className="text-muted-foreground">Dokter/Pengirim</dt>
              <dd className="text-muted-foreground">:</dd>
              <dd>{order.pengirim_nama || "—"}</dd>
              <dt className="text-muted-foreground">Tahap alur</dt>
              <dd className="text-muted-foreground">:</dd>
              <dd>
                <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
              </dd>
            </dl>
          </Kartu>
        </div>

        <div className="h-fit rounded-xl border border-border bg-card p-4 shadow-sm">
          {selesai ? (
            <div className="space-y-3 rounded border border-emerald-300 bg-emerald-50 p-3">
              <p className="flex items-center gap-1.5 text-[14px] font-bold text-emerald-800">
                <CheckCircle2 className="h-5 w-5" /> Pembayaran tersimpan
              </p>
              <dl className="tnum grid grid-cols-2 gap-y-0.5 text-[13px]">
                <dt className="text-muted-foreground">No. kuitansi</dt>
                <dd className="text-right font-semibold">{selesai.no_kwitansi}</dd>
                <dt className="text-muted-foreground">Total</dt>
                <dd className="text-right">Rp {rupiah(selesai.total)}</dd>
                {kembalianSelesai > 0 ? (
                  <>
                    <dt className="text-muted-foreground">Kembalian</dt>
                    <dd className="text-right text-[16px] font-bold text-emerald-700">
                      Rp {rupiah(kembalianSelesai)}
                    </dd>
                  </>
                ) : null}
              </dl>
              <div className="flex flex-wrap gap-2">
                <Button
                  autoFocus={!data?.antreanBerikutnya}
                  disabled={autoCetakId === selesai.id}
                  variant={data?.antreanBerikutnya ? "outline" : "default"}
                  onClick={() => setCetakId(selesai.id)}
                >
                  {autoCetakId === selesai.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Printer className="h-4 w-4" />
                  )}
                  {autoCetakId === selesai.id ? "Mencetak kuitansi…" : "Cetak kuitansi"}
                </Button>
                {data?.antreanBerikutnya ? (
                  <>
                    <Button asChild autoFocus>
                      <Link
                        to="/kasir/$orderId"
                        params={{ orderId: data.antreanBerikutnya.id }}
                        title={`Lanjut langsung ke tagihan ${data.antreanBerikutnya.nama_pasien}`}
                      >
                        Pasien berikutnya: {data.antreanBerikutnya.nama_pasien} (
                        {data.antreanBerikutnya.no_lab}) →
                      </Link>
                    </Button>
                    <Button asChild variant="outline">
                      <Link to="/kasir">Daftar kasir ({data.jumlahMenunggu || 0})</Link>
                    </Button>
                  </>
                ) : (
                  <Button asChild variant="outline">
                    <Link to="/kasir">Kembali ke daftar kasir</Link>
                  </Button>
                )}
              </div>
              {!data?.antreanBerikutnya ? (
                <p className="text-[12px] text-emerald-900/80">
                  Tidak ada pasien lain yang menunggu pembayaran.
                </p>
              ) : null}
            </div>
          ) : !transaksi ? (
            <p className="text-[13px] text-muted-foreground">
              Anda hanya dapat melihat data pembayaran.
            </p>
          ) : bisaBayar ? (
            <div className="space-y-3">
              {fktp && fktp.rincian.length ? (
                <p className="rounded border border-orange-300 bg-orange-50 px-2.5 py-2 text-[12px] text-orange-900">
                  Rp {rupiah(fktp.total)} otomatis ditagihkan ke <strong>{fktp.nama}</strong> (masuk
                  tagihan instansi bulanan).
                  {order.no_rujukan ? ` No. rujukan ${order.no_rujukan}.` : ""}
                </p>
              ) : null}
              {fktp && !fktp.rincian.length ? (
                <p className="rounded border border-border bg-muted/50 px-2.5 py-2 text-[12px] text-muted-foreground">
                  Tidak ada tes yang ditanggung {fktp.nama} — seluruhnya dibayar pasien.
                </p>
              ) : null}
              {totalPasien > 0 || !fktp ? (
                <FormBayar
                  key={order.id}
                  data={{ total: totalPasien, alasan: masterAlasan, instansi }}
                  kasirNama={user?.full_name || user?.email || ""}
                  busy={busy}
                  onSimpan={simpan}
                />
              ) : (
                <Button onClick={() => simpan({ jenis_bayar: "tagihan_instansi" })} disabled={busy}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Catat tagihan ke FKTP
                </Button>
              )}
            </div>
          ) : (
            <p className="text-[13px] text-muted-foreground">
              {order.status === "batal"
                ? "Order dibatalkan — tidak ada tagihan."
                : sudahDitagih
                  ? `Tagihan order ini sudah ${metaTagihan.label.toLowerCase()}. Cetak ulang kwitansi lewat tombol Kwitansi di Riwayat pembayaran.`
                  : "Tidak ada pemeriksaan yang perlu dibayar."}
            </p>
          )}
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card">
        <p className="border-b border-border px-4 py-2 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
          Riwayat pembayaran
        </p>
        {pembayaran.length === 0 ? (
          <p className="px-4 py-4 text-[13px] text-muted-foreground">Belum ada pembayaran.</p>
        ) : (
          <div className="divide-y divide-border">
            {pembayaran.map((p) => {
              const mb = metaBayar(p.status);
              return (
                <div
                  key={p.id}
                  className="flex flex-wrap items-start justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="tnum font-semibold">{p.no_kwitansi}</p>
                      <StatusBadge tone={mb.tone}>{mb.label}</StatusBadge>
                      {p.batal_status === "diajukan" ? (
                        <StatusBadge tone="yellow">Menunggu persetujuan batal</StatusBadge>
                      ) : null}
                      {p.batal_status === "ditolak" ? (
                        <StatusBadge tone="gray">Pengajuan batal ditolak</StatusBadge>
                      ) : null}
                      {Number(p.cetak_ke) > 0 ? (
                        <span className="text-[11px] text-muted-foreground">
                          Dicetak {p.cetak_ke}×
                        </span>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {formatTanggalWaktu(p.waktu_bayar)} · {labelJenis(p.jenis_bayar)}
                      {p.metode ? ` · ${labelMetode(p.metode)}` : ""} · Rp {rupiah(p.total)}
                    </p>
                    {p.batal_alasan ? (
                      <p className="text-[11px] text-red-700">
                        Alasan batal: {p.batal_alasan}
                        {p.batal_diajukan_oleh
                          ? ` · diajukan ${p.batal_diajukan_oleh}, ${formatTanggalWaktu(
                              p.batal_diajukan_waktu
                            )}`
                          : ""}
                        {p.batal_disetujui_oleh && p.batal_status !== "diajukan"
                          ? ` · ${p.batal_status === "ditolak" ? "ditolak" : "disetujui"} ${
                              p.batal_disetujui_oleh
                            }`
                          : ""}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setCetakId(p.id)}>
                      <Printer className="h-3.5 w-3.5" /> Kwitansi
                    </Button>
                    {transaksi && p.status !== "dibatalkan" && p.batal_status !== "diajukan" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setBatal(p);
                          setRefund(String(p.total || 0));
                        }}
                      >
                        <Undo2 className="h-3.5 w-3.5" /> Ajukan batal
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <CetakKwitansi
        open={Boolean(cetakId && kwitansi)}
        onOpenChange={(v) => !v && setCetakId("")}
        autoCetak={Boolean(autoCetakId && kwitansi && kwitansi.id === autoCetakId)}
        onAutoCetakSelesai={() => setAutoCetakId("")}
        payment={kwitansi}
        order={order}
        setting={setting}
        onDicetak={muat}
      />

      <Dialog open={!!batal} onOpenChange={(v) => !v && setBatal(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Ajukan pembatalan {batal?.no_kwitansi}</DialogTitle>
            <DialogDescription>
              Pembatalan baru berlaku setelah disetujui admin atau pimpinan (bila sampel sudah
              diambil: hanya admin). Selama menunggu, status di riwayat tertulis “Menunggu
              persetujuan batal”. Setelah disetujui, kwitansi ditandai BATAL.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field
              label="Alasan pembatalan"
              required
              hint="Minimal 10 karakter, mis. salah input pemeriksaan, pasien batal periksa."
            >
              <QuickTextTextarea
                kunci="kasir.alasan_batal"
                rows={3}
                value={alasan}
                onChange={setAlasan}
              />
            </Field>
            <Field label="Jumlah refund (Rp)">
              <Input
                type="number"
                min="0"
                value={refund}
                onChange={(e) => setRefund(e.target.value)}
              />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBatal(null)}>
              Batal
            </Button>
            <Button onClick={kirimBatal} disabled={busy || alasan.trim().length < 10}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Ajukan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Kartu({ ikon: Ikon, judul, children }) {
  return (
    <section className="rounded-xl border border-border bg-card shadow-sm">
      <header className="flex items-center gap-2.5 border-b border-border px-4 py-3">
        <Ikon className="h-5 w-5 text-primary" />
        <h2 className="text-[16px] font-bold text-foreground">{judul}</h2>
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}

function InfoStrip({ ikon: Ikon, label, children }) {
  return (
    <div className="flex items-center gap-3 xl:pl-5">
      <Ikon className="h-5 w-5 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <p className="text-[11px] text-muted-foreground">{label}</p>
        <div className="text-[14px] font-medium text-foreground">{children}</div>
      </div>
    </div>
  );
}
