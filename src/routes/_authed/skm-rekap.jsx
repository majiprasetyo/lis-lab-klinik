import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  CheckCircle2,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Printer,
  QrCode,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Field, Input, Select } from "@/components/common/Field";
import { PrintArea } from "@/components/common/PrintArea";
import { QrVerifikasi } from "@/components/common/QrVerifikasi";
import { PosterIkm } from "@/components/skm/PosterIkm";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/lib/AuthContext";
import { canLihatSkm, canManageMaster } from "@/lib/roles";
import { rekapSkmFn, tandaiSkmMutuFasyankesFn } from "@/lib/server-fns";
import {
  PEKERJAAN_SKM,
  PENDIDIKAN_SKM,
  SUMBER_SKM,
  UNIT_MUTUFASYANKES,
  UNSUR_SKM,
  hitungSkm,
  petakanUnitMutuFasyankes,
  ringkasSinkronMutuFasyankes,
} from "@/lib/skm";
import { formatTanggal, formatTanggalWaktu, hariIniJakarta } from "@/lib/format";
import { unduhExcel, unduhExcelBagian } from "@/lib/unduh";
import { unduhTabelPdf } from "@/lib/mutu-pdf";

export const Route = createFileRoute("/_authed/skm-rekap")({
  component: SkmRekapPage,
  head: () => ({ meta: [{ title: "Survei Kepuasan (SKM) · LIS Labkes Purwakarta" }] }),
});

function awalBulan() {
  return `${hariIniJakarta().slice(0, 7)}-01`;
}

function awalTriwulan() {
  const h = hariIniJakarta();
  const tahun = h.slice(0, 4);
  const bulan = Number(h.slice(5, 7));
  const awal = Math.floor((bulan - 1) / 3) * 3 + 1;
  return `${tahun}-${String(awal).padStart(2, "0")}-01`;
}

function awalTahun() {
  return `${hariIniJakarta().slice(0, 4)}-01-01`;
}

const fmtDesimal = (n, d = 2) =>
  Number.isFinite(Number(n)) ? Number(n).toFixed(d).replace(".", ",") : "—";

function SkmRekapPage() {
  const { user } = useAuth();
  const boleh = canLihatSkm(user);
  const bolehKelolaSinkron = canManageMaster(user);

  const [from, setFrom] = useState(awalBulan);
  const [to, setTo] = useState(hariIniJakarta);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [bukaQr, setBukaQr] = useState(false);
  const [bukaPoster, setBukaPoster] = useState(false);
  const [bukaMutuFasyankes, setBukaMutuFasyankes] = useState(false);
  const [unitMutu, setUnitMutu] = useState("LABORATORIUM KLINIK");
  const [nomorAwalMutu, setNomorAwalMutu] = useState("1");
  const [sinkronBusy, setSinkronBusy] = useState(false);
  const [cetakPoster, setCetakPoster] = useState(false);
  const [cetakStandee, setCetakStandee] = useState(false);

  const muatFn = useServerFn(rekapSkmFn);
  const tandaiMutuFn = useServerFn(tandaiSkmMutuFasyankesFn);

  const ambil = useCallback(async () => {
    if (!boleh) return;
    setLoading(true);
    try {
      const res = await muatFn({ data: { from, to } });
      setData(res);
    } catch (err) {
      toast.error(err?.message || "Gagal memuat rekap SKM");
    } finally {
      setLoading(false);
    }
  }, [boleh, from, to, muatFn]);

  useEffect(() => {
    ambil();
  }, [ambil]);

  const rows = useMemo(() => data?.rows || [], [data]);
  const hasil = useMemo(() => hitungSkm(rows), [rows]);
  const populasi = data?.populasi || 0;
  const target = data?.target_sampel || 0;
  const persenTarget = target ? Math.min(100, Math.round((hasil.jumlah / target) * 100)) : 0;
  const terendah = hasil.prioritas[0] || null;
  const tertinggi = hasil.prioritas[hasil.prioritas.length - 1] || null;
  const daftarSaran = useMemo(() => rows.filter((r) => String(r.saran || "").trim()), [rows]);
  const sinkronMutu = useMemo(() => ringkasSinkronMutuFasyankes(rows), [rows]);

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const urlUmum = origin ? `${origin}/skm` : "/skm";
  const urlKiosk = origin ? `${origin}/skm?mode=kiosk` : "/skm?mode=kiosk";
  const urlApiMutu = origin ? `${origin}/api/ekspor-mutufasyankes` : "/api/ekspor-mutufasyankes";
  const urlPortalMutu = "https://mutufasyankes.kemkes.go.id/survei_kepuasan/form_survei_kepuasan";

  function eksporFormatMutuFasyankes() {
    const startNo = Math.max(1, parseInt(nomorAwalMutu, 10) || 1);
    const urut = [...rows].sort((a, b) =>
      String(a.waktu_survei || "").localeCompare(String(b.waktu_survei || ""))
    );
    const kolom = [
      "Bulan",
      "Unit",
      "No.Responden",
      "U1",
      "U2",
      "U3",
      "U4",
      "U5",
      "U6",
      "U7",
      "U8",
      "U9",
      "Tanggal Survei",
      "Status Mutu Fasyankes",
    ];
    const baris = urut.map((r, i) => [
      String(r.tanggal || from).slice(0, 7),
      r.mutufasyankes_unit || unitMutu || petakanUnitMutuFasyankes(r.jenis_layanan),
      r.mutufasyankes_no_responden || String(startNo + i),
      r.u1,
      r.u2,
      r.u3,
      r.u4,
      r.u5,
      r.u6,
      r.u7,
      r.u8,
      r.u9,
      formatTanggalWaktu(r.waktu_survei),
      r.mutufasyankes_synced_at
        ? `Terkirim (${formatTanggalWaktu(r.mutufasyankes_synced_at)})`
        : "Belum dikirim",
    ]);
    unduhExcel(
      `mutufasyankes-kepuasan-pasien_${from}_${to}`,
      `Format Kepuasan Pasien Mutu Fasyankes Kemenkes (${formatTanggal(from)} – ${formatTanggal(to)})`,
      kolom,
      baris
    );
  }

  async function ubahStatusSinkronMutu(reset) {
    if (!bolehKelolaSinkron || sinkronBusy) return;
    const targetRows = reset
      ? rows.filter((r) => Boolean(r.mutufasyankes_synced_at))
      : rows.filter((r) => !r.mutufasyankes_synced_at);
    if (!targetRows.length) {
      toast.info(
        reset
          ? "Belum ada responden bertanda terkirim pada periode ini."
          : "Semua responden pada periode ini sudah bertanda terkirim."
      );
      return;
    }
    const pesan = reset
      ? `Reset status sinkron ${targetRows.length} responden pada periode ini agar dapat dikirim ulang ke Mutu Fasyankes?`
      : `Tandai ${targetRows.length} responden belum terkirim sebagai sudah masuk di Mutu Fasyankes (unit: ${unitMutu})?`;
    if (typeof window !== "undefined" && !window.confirm(pesan)) return;

    setSinkronBusy(true);
    try {
      const startNo = Math.max(1, parseInt(nomorAwalMutu, 10) || 1);
      const urut = [...targetRows].sort((a, b) =>
        String(a.waktu_survei || "").localeCompare(String(b.waktu_survei || ""))
      );
      let totalDiperbarui = 0;
      for (let i = 0; i < urut.length; i += 500) {
        const batch = urut.slice(i, i + 500).map((r, idx) => ({
          id: r.id,
          bulan: String(r.tanggal || from).slice(0, 7),
          unit: unitMutu || petakanUnitMutuFasyankes(r.jenis_layanan),
          no_responden: r.mutufasyankes_no_responden || String(startNo + i + idx),
        }));
        const res = await tandaiMutuFn({ data: { reset, items: batch } });
        totalDiperbarui += Number(res?.diperbarui || 0);
      }
      toast.success(
        reset
          ? `${totalDiperbarui} responden direset dan siap dikirim ulang.`
          : `${totalDiperbarui} responden ditandai sudah terkirim ke Mutu Fasyankes.`
      );
      await ambil();
    } catch (err) {
      toast.error(err?.message || "Gagal memperbarui status sinkron Mutu Fasyankes.");
    } finally {
      setSinkronBusy(false);
    }
  }

  async function salin(teks, label) {
    try {
      await navigator.clipboard.writeText(teks);
      toast.success(`${label} disalin.`);
    } catch {
      toast.error("Gagal menyalin tautan.");
    }
  }

  function eksporExcel() {
    unduhExcelBagian(
      `rekap-skm-ikm_${from}_${to}`,
      `Laporan Survei Kepuasan Masyarakat (Permenpan RB No. 14/2017) · ${formatTanggal(from)} – ${formatTanggal(to)}`,
      [
        {
          judul: `Ringkasan IKM — Nilai IKM: ${fmtDesimal(hasil.nilaiIkm)} (Mutu ${hasil.mutu.mutu} · ${hasil.mutu.kinerja}) · Responden: ${hasil.jumlah} / Target Morgan-Krejcie: ${target} (Populasi: ${populasi})`,
          kolom: [
            { key: "kode", label: "Kode" },
            { key: "nama", label: "Unsur Pelayanan" },
            { key: "total", label: "Jumlah Nilai" },
            { key: "nrr", label: "NRR Unsur" },
            { key: "tertimbang", label: "NRR Tertimbang (×0,111)" },
            { key: "konversi", label: "Konversi (×25)" },
            { key: "mutu", label: "Mutu" },
          ],
          baris: hasil.unsur.map((u) => ({
            kode: u.kode,
            nama: u.nama,
            total: u.totalNilai,
            nrr: fmtDesimal(u.nrr, 3),
            tertimbang: fmtDesimal(u.nrrTertimbang, 3),
            konversi: fmtDesimal(u.konversi, 2),
            mutu: `${u.mutu.mutu} (${u.mutu.kinerja})`,
          })),
        },
        {
          judul: "Tabulasi Responden per Unsur (Lampiran III)",
          kolom: [
            { key: "no", label: "No" },
            { key: "waktu", label: "Waktu" },
            { key: "jk", label: "JK" },
            { key: "usia", label: "Usia" },
            { key: "pendidikan", label: "Pendidikan" },
            { key: "pekerjaan", label: "Pekerjaan" },
            { key: "layanan", label: "Jenis Layanan" },
            { key: "sumber", label: "Kanal" },
            ...UNSUR_SKM.map((u) => ({ key: u.key, label: u.kode })),
            { key: "mutufasyankes", label: "Mutu Fasyankes" },
            { key: "saran", label: "Saran & Masukan" },
          ],
          baris: rows.map((r, i) => ({
            no: i + 1,
            waktu: formatTanggalWaktu(r.waktu_survei),
            jk: r.jenis_kelamin || "—",
            usia: r.usia ?? "—",
            pendidikan: r.pendidikan || "—",
            pekerjaan:
              r.pekerjaan === "LAINNYA" && r.pekerjaan_lainnya
                ? `Lainnya (${r.pekerjaan_lainnya})`
                : r.pekerjaan || "—",
            layanan: r.jenis_layanan || "—",
            sumber: SUMBER_SKM[r.sumber] || r.sumber || "—",
            u1: r.u1,
            u2: r.u2,
            u3: r.u3,
            u4: r.u4,
            u5: r.u5,
            u6: r.u6,
            u7: r.u7,
            u8: r.u8,
            u9: r.u9,
            mutufasyankes: r.mutufasyankes_synced_at
              ? `Terkirim (${r.mutufasyankes_unit || "—"} #${r.mutufasyankes_no_responden || "—"})`
              : "Belum",
            saran: r.saran || "",
          })),
        },
      ]
    );
  }

  function eksporPdf() {
    unduhTabelPdf({
      kop: data?.setting,
      judul: "Laporan Survei Kepuasan Masyarakat (SKM)",
      subjudul: `Permenpan RB No. 14/2017 · Periode ${formatTanggal(from)} s/d ${formatTanggal(to)} · IKM ${fmtDesimal(hasil.nilaiIkm)} (${hasil.mutu.mutu} - ${hasil.mutu.kinerja})`,
      file: `laporan-skm-${from}_${to}`,
      bagian: [
        {
          judul: `Nilai Per Unsur Pelayanan (Responden: ${hasil.jumlah} · Target Morgan & Krejcie: ${target} dari ${populasi} kunjungan)`,
          kolom: [
            { key: "kode", label: "Kode" },
            { key: "nama", label: "Unsur Pelayanan" },
            { key: "nrr", label: "NRR" },
            { key: "tertimbang", label: "NRR Tertimbang" },
            { key: "konversi", label: "Nilai IKM" },
            { key: "mutu", label: "Mutu" },
          ],
          lebar: [14, 74, 20, 28, 22, 24],
          baris: hasil.unsur.map((u) => ({
            kode: u.kode,
            nama: u.nama,
            nrr: fmtDesimal(u.nrr, 3),
            tertimbang: fmtDesimal(u.nrrTertimbang, 3),
            konversi: fmtDesimal(u.konversi, 2),
            mutu: `${u.mutu.mutu} (${u.mutu.kinerja})`,
          })),
        },
        {
          judul: "Prioritas Perbaikan (Urutan Unsur Terendah)",
          kolom: [
            { key: "peringkat", label: "No" },
            { key: "kode", label: "Unsur" },
            { key: "nama", label: "Uraian Unsur" },
            { key: "nrr", label: "NRR" },
            { key: "konversi", label: "Konversi" },
          ],
          lebar: [12, 18, 96, 26, 30],
          baris: hasil.prioritas.slice(0, 3).map((u, i) => ({
            peringkat: i + 1,
            kode: u.kode,
            nama: u.nama,
            nrr: fmtDesimal(u.nrr, 3),
            konversi: fmtDesimal(u.konversi, 2),
          })),
        },
        {
          judul: `Saran & Masukan Responden (${daftarSaran.length})`,
          kolom: [
            { key: "waktu", label: "Tanggal" },
            { key: "layanan", label: "Layanan" },
            { key: "saran", label: "Saran / Masukan" },
          ],
          lebar: [32, 46, 104],
          baris: daftarSaran.slice(0, 30).map((r) => ({
            waktu: formatTanggal(r.tanggal),
            layanan: r.jenis_layanan || "Lab Klinik",
            saran: r.saran,
          })),
        },
      ],
    });
  }

  if (!boleh) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-border bg-card p-6 text-center">
        <p className="font-semibold">
          Rekap Survei Kepuasan Masyarakat tidak tersedia untuk peran Anda.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Survei Kepuasan Masyarakat (SKM)"
        description="Pengolahan IKM, target sampel Morgan & Krejcie, dan poster publikasi resmi Permenpan RB No. 14 Tahun 2017"
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              variant="default"
              className="h-8 gap-1.5 text-[12px]"
              onClick={() => setBukaQr(true)}
            >
              <QrCode className="h-3.5 w-3.5" />
              QR & Link Survei
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 text-[12px]"
              onClick={() => setBukaMutuFasyankes(true)}
            >
              <CloudUpload className="h-3.5 w-3.5" />
              Mutu Fasyankes
              {sinkronMutu.belum > 0 ? (
                <span className="tnum rounded-full bg-amber-100 px-1.5 py-0.2 text-[10.5px] font-bold text-amber-900">
                  {sinkronMutu.belum}
                </span>
              ) : null}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 text-[12px]"
              disabled={!hasil.jumlah}
              onClick={() => setBukaPoster(true)}
            >
              <Printer className="h-3.5 w-3.5" />
              Poster IKM (Lamp. IV)
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 text-[12px]"
              disabled={!hasil.jumlah}
              onClick={eksporExcel}
            >
              <Download className="h-3.5 w-3.5" />
              Excel
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 text-[12px]"
              disabled={!hasil.jumlah}
              onClick={eksporPdf}
            >
              <FileText className="h-3.5 w-3.5" />
              PDF berkop
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-end gap-2 rounded border border-border bg-card p-2.5">
        <Field label="Dari tanggal" className="w-[140px]">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="Sampai" className="w-[140px]">
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 text-[11.5px]"
            onClick={() => {
              setFrom(awalBulan());
              setTo(hariIniJakarta());
            }}
          >
            Bulan ini
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 text-[11.5px]"
            onClick={() => {
              setFrom(awalTriwulan());
              setTo(hariIniJakarta());
            }}
          >
            Triwulan ini
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 text-[11.5px]"
            onClick={() => {
              setFrom(awalTahun());
              setTo(hariIniJakarta());
            }}
          >
            Tahun ini
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 gap-1 text-[11.5px]"
            disabled={loading}
            onClick={ambil}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Segarkan
          </Button>
        </div>
      </div>

      {loading ? (
        <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Menghitung Indeks Kepuasan Masyarakat…
        </p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Nilai IKM (Konversi)
              </p>
              <div className="mt-2 flex items-baseline gap-2">
                <p className="tnum text-3xl font-extrabold text-foreground">
                  {hasil.jumlah ? fmtDesimal(hasil.nilaiIkm) : "—"}
                </p>
                <StatusBadge tone={hasil.mutu.tone}>
                  Mutu {hasil.mutu.mutu} · {hasil.mutu.kinerja}
                </StatusBadge>
              </div>
              <p className="tnum mt-1 text-[11px] text-muted-foreground">
                Indeks rata-rata tertimbang: {hasil.jumlah ? fmtDesimal(hasil.nilaiIndeks, 3) : "—"} /
                4,00
              </p>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Responden vs Target Morgan-Krejcie
              </p>
              <p className="tnum mt-2 text-3xl font-extrabold text-foreground">
                {hasil.jumlah}
                <span className="text-[15px] font-semibold text-muted-foreground">
                  {" "}
                  / {target}
                </span>
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full transition-all ${
                    persenTarget >= 100 ? "bg-emerald-600" : "bg-sky-600"
                  }`}
                  style={{ width: `${persenTarget}%` }}
                />
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Populasi {populasi} kunjungan ·{" "}
                {target
                  ? hasil.jumlah >= target
                    ? "Target sampel terpenuhi"
                    : `Kurang ${target - hasil.jumlah} responden (${persenTarget}%)`
                  : "Belum ada kunjungan"}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Unsur Tertinggi
              </p>
              {tertinggi ? (
                <>
                  <p className="tnum mt-2 text-2xl font-extrabold text-emerald-700">
                    {tertinggi.kode} · {fmtDesimal(tertinggi.konversi)}
                  </p>
                  <p className="mt-1 text-[12px] font-semibold text-foreground">{tertinggi.nama}</p>
                  <p className="tnum text-[11px] text-muted-foreground">
                    NRR {fmtDesimal(tertinggi.nrr, 3)} · pertahankan kinerja
                  </p>
                </>
              ) : (
                <p className="mt-2 text-[13px] text-muted-foreground">Belum ada data</p>
              )}
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 shadow-sm">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-900">
                Prioritas Perbaikan (Terendah)
              </p>
              {terendah ? (
                <>
                  <p className="tnum mt-2 text-2xl font-extrabold text-amber-900">
                    {terendah.kode} · {fmtDesimal(terendah.konversi)}
                  </p>
                  <p className="mt-1 text-[12px] font-semibold text-amber-950">{terendah.nama}</p>
                  <p className="tnum text-[11px] text-amber-900/80">
                    NRR {fmtDesimal(terendah.nrr, 3)} · prioritaskan di RTL SKM
                  </p>
                </>
              ) : (
                <p className="mt-2 text-[13px] text-muted-foreground">Belum ada data</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-2.5 shadow-sm">
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <CloudUpload className="h-4 w-4 text-sky-700" />
              <span className="font-bold text-foreground">
                Sinkronisasi Mutu Fasyankes Kemenkes:
              </span>
              <StatusBadge tone={sinkronMutu.belum === 0 && sinkronMutu.total > 0 ? "green" : "blue"}>
                {sinkronMutu.sudah}/{sinkronMutu.total} terkirim
              </StatusBadge>
              {sinkronMutu.belum > 0 ? (
                <StatusBadge tone="yellow">{sinkronMutu.belum} belum dikirim</StatusBadge>
              ) : null}
              {sinkronMutu.terakhir ? (
                <span className="text-[11px] text-muted-foreground">
                  Terakhir: {formatTanggalWaktu(sinkronMutu.terakhir)}
                </span>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                className="h-7 gap-1 text-[11.5px]"
                onClick={() => setBukaMutuFasyankes(true)}
              >
                Kelola & Sinkronkan
              </Button>
              <Button asChild size="sm" variant="ghost" className="h-7 gap-1 text-[11.5px]">
                <a href={urlPortalMutu} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-3 w-3" />
                  Buka Portal Kemenkes
                </a>
              </Button>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card shadow-sm">
            <header className="border-b border-border px-4 py-2.5">
              <h2 className="text-[14px] font-bold text-foreground">
                Nilai Rata-Rata (NRR) & Indeks per 9 Unsur Pelayanan
              </h2>
              <p className="text-[11.5px] text-muted-foreground">
                Bobot masing-masing unsur = 1/9 (0,111) · Nilai IKM = Σ NRR Tertimbang × 25
                (Permenpan RB No. 14 Tahun 2017)
              </p>
            </header>
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr className="border-b border-border bg-muted/60 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                    <th className="w-16 px-3 py-2 font-semibold">Kode</th>
                    <th className="px-3 py-2 font-semibold">Unsur Pelayanan</th>
                    <th className="px-3 py-2 text-right font-semibold">Σ Nilai</th>
                    <th className="px-3 py-2 text-right font-semibold">NRR Unsur</th>
                    <th className="px-3 py-2 text-right font-semibold">NRR Tertimbang</th>
                    <th className="px-3 py-2 text-right font-semibold">Konversi (×25)</th>
                    <th className="px-3 py-2 font-semibold">Mutu</th>
                  </tr>
                </thead>
                <tbody>
                  {hasil.unsur.map((u) => {
                    const isLowest = terendah && u.kode === terendah.kode && hasil.jumlah > 0;
                    return (
                      <tr
                        key={u.key}
                        className={`border-b border-border last:border-0 ${
                          isLowest ? "bg-amber-50/60" : ""
                        }`}
                      >
                        <td className="tnum px-3 py-2 font-bold">{u.kode}</td>
                        <td className="px-3 py-2">
                          <span className="font-semibold">{u.nama}</span>
                          {isLowest ? (
                            <span className="ml-2 rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-950">
                              Prioritas 1
                            </span>
                          ) : null}
                        </td>
                        <td className="tnum px-3 py-2 text-right">{u.totalNilai}</td>
                        <td className="tnum px-3 py-2 text-right font-semibold">
                          {u.terisi ? fmtDesimal(u.nrr, 3) : "—"}
                        </td>
                        <td className="tnum px-3 py-2 text-right">
                          {u.terisi ? fmtDesimal(u.nrrTertimbang, 3) : "—"}
                        </td>
                        <td className="tnum px-3 py-2 text-right font-bold">
                          {u.terisi ? fmtDesimal(u.konversi) : "—"}
                        </td>
                        <td className="px-3 py-2">
                          <StatusBadge tone={u.mutu.tone}>
                            {u.mutu.mutu} · {u.mutu.kinerja}
                          </StatusBadge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-border bg-sky-50/70 font-bold">
                    <td colSpan={4} className="px-3 py-2.5 text-right">
                      Nilai Indeks (X) / Nilai IKM Unit Pelayanan
                    </td>
                    <td className="tnum px-3 py-2.5 text-right">
                      {hasil.jumlah ? fmtDesimal(hasil.nilaiIndeks, 3) : "—"}
                    </td>
                    <td className="tnum px-3 py-2.5 text-right text-[15px] text-primary">
                      {hasil.jumlah ? fmtDesimal(hasil.nilaiIkm) : "—"}
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusBadge tone={hasil.mutu.tone}>
                        {hasil.mutu.mutu} · {hasil.mutu.kinerja}
                      </StatusBadge>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
              <h2 className="text-[14px] font-bold text-foreground">Profil Responden</h2>
              <p className="text-[11.5px] text-muted-foreground">
                Kompilasi demografi untuk pengujian kualitas data (Bab VI.3)
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-border p-3 text-[12px]">
                  <p className="mb-1.5 font-bold text-foreground">Jenis Kelamin</p>
                  <p className="tnum flex justify-between py-0.5">
                    <span>Laki-laki (L)</span>
                    <b>{hasil.profil.kelamin.L}</b>
                  </p>
                  <p className="tnum flex justify-between py-0.5">
                    <span>Perempuan (P)</span>
                    <b>{hasil.profil.kelamin.P}</b>
                  </p>
                </div>

                <div className="rounded-lg border border-border p-3 text-[12px]">
                  <p className="mb-1.5 font-bold text-foreground">Kanal Pengisian</p>
                  {Object.entries(SUMBER_SKM).map(([k, label]) => (
                    <p key={k} className="tnum flex justify-between py-0.5">
                      <span>{label}</span>
                      <b>{hasil.profil.sumber[k] || 0}</b>
                    </p>
                  ))}
                </div>

                <div className="rounded-lg border border-border p-3 text-[12px]">
                  <p className="mb-1.5 font-bold text-foreground">Pendidikan</p>
                  {PENDIDIKAN_SKM.map((p) => (
                    <p key={p} className="tnum flex justify-between py-0.5">
                      <span>{p}</span>
                      <b>{hasil.profil.pendidikan[p] || 0}</b>
                    </p>
                  ))}
                </div>

                <div className="rounded-lg border border-border p-3 text-[12px]">
                  <p className="mb-1.5 font-bold text-foreground">Pekerjaan</p>
                  {PEKERJAAN_SKM.map((p) => (
                    <p key={p.value} className="tnum flex justify-between py-0.5">
                      <span>{p.label}</span>
                      <b>{hasil.profil.pekerjaan[p.value] || 0}</b>
                    </p>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
              <h2 className="text-[14px] font-bold text-foreground">
                Saran, Kritik & Apresiasi ({daftarSaran.length})
              </h2>
              <p className="text-[11.5px] text-muted-foreground">
                Masukan kualitatif responden sebagai bahan evaluasi & tindak lanjut
              </p>
              {daftarSaran.length === 0 ? (
                <p className="mt-4 rounded border border-dashed border-border p-6 text-center text-[12px] text-muted-foreground">
                  Belum ada saran tertulis pada periode ini.
                </p>
              ) : (
                <ul className="mt-3 max-h-[360px] divide-y divide-border overflow-y-auto">
                  {daftarSaran.slice(0, 50).map((r) => (
                    <li key={r.id} className="py-2.5">
                      <p className="text-[12.5px] leading-snug text-foreground">“{r.saran}”</p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {formatTanggalWaktu(r.waktu_survei)} · {r.jenis_layanan || "Lab Klinik"}
                        {r.no_lab ? ` · ${r.no_lab}` : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}

      <Dialog open={bukaQr} onOpenChange={setBukaQr}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>QR & Tautan Survei Kepuasan (SKM)</DialogTitle>
            <DialogDescription>
              Pasang QR di meja kasir/loket atau buka mode Kiosk di tablet ruang serah hasil agar
              lebih banyak pasien mengisi.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex flex-col items-center rounded-xl border border-border bg-slate-50 p-4 text-center">
              <QrVerifikasi teks={urlUmum} className="h-44 w-44 rounded bg-white p-2 shadow-sm" />
              <p className="mt-2 font-mono text-[12px] font-semibold text-foreground">{urlUmum}</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => salin(urlUmum, "Tautan SKM")}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Salin link
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => setCetakStandee(true)}
                >
                  <Printer className="h-3.5 w-3.5" />
                  Cetak QR Standee
                </Button>
                <Button asChild size="sm" variant="outline" className="gap-1.5">
                  <a href={urlUmum} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-3.5 w-3.5" />
                    Buka survei
                  </a>
                </Button>
              </div>
            </div>

            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-[12px]">
              <p className="font-bold text-sky-950">Mode Tablet / Kiosk Loket</p>
              <p className="mt-0.5 text-sky-900/80">
                Setelah pasien menekan Kirim, layar otomatis reset dalam 4 detik sehingga siap
                untuk pasien berikutnya.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button asChild size="sm" className="gap-1.5">
                  <a href={urlKiosk} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-3.5 w-3.5" />
                    Buka Mode Kiosk
                  </a>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 bg-white"
                  onClick={() => salin(urlKiosk, "Tautan Kiosk SKM")}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Salin link kiosk
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={bukaMutuFasyankes} onOpenChange={setBukaMutuFasyankes}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Sinkronisasi Kepuasan Pasien → Mutu Fasyankes Kemenkes</DialogTitle>
            <DialogDescription>
              Portal Mutu Fasyankes menghitung INM Kepuasan Pengguna Layanan (target ≥ 76,61)
              secara otomatis dari responden U1–U9 yang masuk di halaman{" "}
              <code className="text-[11px]">form_survei_kepuasan</code>.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-[12.5px]">
            <div className="grid gap-2 rounded-xl border border-border bg-slate-50 p-3 sm:grid-cols-3">
              <div>
                <p className="text-[10.5px] font-bold uppercase text-muted-foreground">
                  Periode dipilih
                </p>
                <p className="tnum mt-0.5 font-bold text-foreground">
                  {formatTanggal(from)} – {formatTanggal(to)}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] font-bold uppercase text-muted-foreground">
                  Sudah terkirim
                </p>
                <p className="tnum mt-0.5 font-extrabold text-emerald-700">
                  {sinkronMutu.sudah} / {sinkronMutu.total}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] font-bold uppercase text-muted-foreground">
                  Belum dikirim
                </p>
                <p className="tnum mt-0.5 font-extrabold text-amber-700">{sinkronMutu.belum}</p>
              </div>
            </div>

            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3">
              <p className="font-bold text-sky-950">
                1. Kirim otomatis lewat Userscript Tampermonkey (disarankan)
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-sky-900/90">
                Pasang skrip <code className="font-mono">tools/lis-ke-mutufasyankes-skm.user.js</code>{" "}
                di Chrome (Tampermonkey), atur kunci <code className="font-mono">MUTUFASYANKES_SYNC_KEY</code>,
                lalu buka halaman Input Kepuasan Pasien di portal Kemenkes. Tombol{" "}
                <b>Sinkronkan dari LIS</b> akan mengisikan U1–U9 satu per satu dan menandai tiap
                responden agar tidak pernah dobel.
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <Button asChild size="sm" className="gap-1.5">
                  <a href={urlPortalMutu} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-3.5 w-3.5" />
                    Buka Form Kepuasan Pasien Kemenkes
                  </a>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 bg-white"
                  onClick={() => salin(urlApiMutu, "URL Endpoint Sinkron Mutu Fasyankes")}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Salin URL API LIS
                </Button>
              </div>
            </div>

            <div className="space-y-2.5 rounded-xl border border-border p-3">
              <p className="font-bold text-foreground">
                2. Ekspor arsip & kelola status sinkron manual
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label="Unit/Ruangan Mutu Fasyankes">
                  <Select value={unitMutu} onChange={(e) => setUnitMutu(e.target.value)}>
                    {UNIT_MUTUFASYANKES.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="No. Responden awal">
                  <Input
                    type="number"
                    min={1}
                    value={nomorAwalMutu}
                    onChange={(e) => setNomorAwalMutu(e.target.value)}
                  />
                </Field>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  disabled={!rows.length}
                  onClick={eksporFormatMutuFasyankes}
                >
                  <Download className="h-3.5 w-3.5" />
                  Unduh Excel Format Mutu Fasyankes
                </Button>
                {bolehKelolaSinkron ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5"
                      disabled={!sinkronMutu.belum || sinkronBusy}
                      onClick={() => ubahStatusSinkronMutu(false)}
                    >
                      {sinkronBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                      )}
                      Tandai {sinkronMutu.belum} sudah masuk
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="gap-1.5 text-muted-foreground"
                      disabled={!sinkronMutu.sudah || sinkronBusy}
                      onClick={() => ubahStatusSinkronMutu(true)}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset status ({sinkronMutu.sudah})
                    </Button>
                  </>
                ) : null}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={bukaPoster} onOpenChange={setBukaPoster}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Poster Publikasi IKM (Lampiran IV Permenpan RB No. 14/2017)</DialogTitle>
            <DialogDescription>
              Wajib dipublikasikan di ruang layanan / media informasi unit pelayanan.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end">
            <Button size="sm" className="gap-1.5" onClick={() => setCetakPoster(true)}>
              <Printer className="h-4 w-4" />
              Cetak Poster (A4)
            </Button>
          </div>
          <div className="max-h-[65vh] overflow-auto rounded border border-border bg-slate-100 p-4">
            <PosterIkm setting={data?.setting} hasil={hasil} from={from} to={to} />
          </div>
        </DialogContent>
      </Dialog>

      <PrintArea aktif={cetakPoster} onSelesai={() => setCetakPoster(false)} page="A4">
        <PosterIkm setting={data?.setting} hasil={hasil} from={from} to={to} />
      </PrintArea>

      <PrintArea aktif={cetakStandee} onSelesai={() => setCetakStandee(false)} page="A5">
        <div className="mx-auto flex w-[132mm] flex-col items-center border-2 border-black bg-white p-8 text-center text-black">
          <p className="text-[12px] font-bold uppercase tracking-wider">
            {data?.setting?.kop_1 || "PEMERINTAH KABUPATEN PURWAKARTA"}
          </p>
          <p className="text-[14px] font-extrabold uppercase">
            {data?.setting?.kop_3 || "UPTD LABORATORIUM KESEHATAN"}
          </p>
          <h1 className="mt-5 text-[20px] font-black uppercase leading-tight">
            Survei Kepuasan Masyarakat
          </h1>
          <p className="mt-1.5 text-[12px]">
            Bantu kami meningkatkan mutu pelayanan — cukup ±30 detik!
          </p>
          <div className="my-6 rounded-xl border-2 border-black p-4">
            <QrVerifikasi teks={urlUmum} className="h-[62mm] w-[62mm]" />
          </div>
          <p className="text-[13px] font-bold">Pindai QR dengan kamera HP Anda</p>
          <p className="mt-1 font-mono text-[10.5px]">{urlUmum}</p>
          <p className="mt-4 text-[10px] text-slate-600">
            Mengacu pada Permenpan RB Nomor 14 Tahun 2017
          </p>
        </div>
      </PrintArea>
    </div>
  );
}
