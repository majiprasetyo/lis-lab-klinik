import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  ArrowLeft,
  Building2,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Upload,
  Users,
} from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Field, Input, Select, Textarea } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SuratCetak } from "@/components/order/SuratCetak";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { canKasir, canRegister, canTerbitkanSurat } from "@/lib/roles";
import { daftarDokter } from "@/lib/dokter";
import { formatTanggal } from "@/lib/format";
import { metaOrder } from "@/lib/order-meta";
import { metaBayar } from "@/lib/kasir";
import { usiaTeks } from "@/lib/waktu";
import { JENIS_SURAT, KEPERLUAN_UMUM } from "@/lib/surat";
import {
  BATAS_PESERTA,
  bacaPeserta,
  CONTOH_PESERTA,
  KOLOM_PESERTA,
  STATUS_SURAT_KOLEKTIF,
} from "@/lib/kolektif";
import { unduhPdfA4Banyak } from "@/lib/cetak-pdf";
import {
  muatKolektifFn,
  tagihkanKolektifFn,
  tambahPesertaKolektifFn,
  terbitkanSuratKolektifFn,
} from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/kolektif/$kolektifId")({
  component: KolektifDetailPage,
  head: () => ({
    meta: [{ title: "Detail MCU Kolektif · LIS Labkes Purwakarta" }],
  }),
});

const JENIS_MASSAL = ["bebas_narkoba", "buta_warna"];
const UKURAN_KIRIM = 10;
const UKURAN_SURAT = 5;

const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));

async function tungguGambar(node) {
  const gambar = [...node.querySelectorAll("img")];
  await Promise.all(
    gambar.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise((res) => {
            img.addEventListener("load", res, { once: true });
            img.addEventListener("error", res, { once: true });
            setTimeout(res, 3000);
          })
    )
  );
}

function selCsv(v) {
  const s = String(v ?? "");
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function unduhCsv(namaFile, baris) {
  const isi = "﻿" + baris.map((b) => b.map(selCsv).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([isi], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = namaFile;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function KolektifDetailPage() {
  const { kolektifId } = Route.useParams();
  const { user } = useAuth();
  const bolehDaftar = canRegister(user);
  const bolehTagih = canKasir(user);

  const muat = useServerFn(muatKolektifFn);
  const tambah = useServerFn(tambahPesertaKolektifFn);
  const tagihkan = useServerFn(tagihkanKolektifFn);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [imporBuka, setImporBuka] = useState(false);
  const [tagihBuka, setTagihBuka] = useState(false);
  const [tagihBusy, setTagihBusy] = useState(false);
  const [jenisMassal, setJenisMassal] = useState("");
  const [dokter, setDokter] = useState([]);

  const segarkan = useCallback(async () => {
    try {
      setData(await muat({ data: { id: kolektifId } }));
    } catch (err) {
      toast.error(err?.message || "Gagal memuat kegiatan");
    } finally {
      setLoading(false);
    }
  }, [kolektifId, muat]);

  useEffect(() => {
    segarkan();
  }, [segarkan]);

  useEffect(() => {
    daftarDokter()
      .then(setDokter)
      .catch(() => setDokter([]));
  }, []);

  const k = data?.kolektif;
  const peserta = data?.peserta || [];
  const belumDitagih = peserta.filter(
    (p) =>
      ["terdaftar", "menunggu_bayar"].includes(p.status) &&
      !["lunas", "ditagihkan", "dibebaskan"].includes(p.status_bayar)
  ).length;

  async function jalankanTagih() {
    setTagihBusy(true);
    try {
      const res = await tagihkan({ data: { kolektif_id: kolektifId } });
      if (res.berhasil) toast.success(`${res.berhasil} order ditagihkan ke ${res.instansi_nama}`);
      if (res.gagal.length) {
        toast.error(
          `${res.gagal.length} order gagal: ${res.gagal
            .slice(0, 3)
            .map((g) => `${g.no_lab} (${g.pesan})`)
            .join("; ")}`
        );
      }
      setTagihBuka(false);
      await segarkan();
    } catch (err) {
      toast.error(err?.message || "Gagal menagihkan");
    } finally {
      setTagihBusy(false);
    }
  }

  function unduhRekap() {
    const tes = data.rekapTes;
    const judul = [
      "No",
      "No lab",
      "Nama",
      "L/P",
      "Tgl lahir",
      "Status order",
      "Pembayaran",
      ...tes.map((t) => t.test_nama),
      ...data.jenisSurat.map((j) => JENIS_SURAT[j].singkat),
    ];
    const baris = peserta.map((p, i) => {
      const nilai = new Map(p.hasil.map((h) => [h.test_kode, h.nilai]));
      return [
        i + 1,
        p.no_lab,
        p.nama_pasien,
        p.jenis_kelamin,
        p.tgl_lahir,
        metaOrder(p.status).label,
        metaBayar(p.status_bayar).label,
        ...tes.map((t) => nilai.get(t.test_kode) || ""),
        ...data.jenisSurat.map((j) => {
          const s = p.surat[j];
          if (!s) return "";
          return s.status === "terbit"
            ? `${s.nomor_surat} (${s.kesimpulan})`
            : STATUS_SURAT_KOLEKTIF[s.status][0];
        }),
      ];
    });
    const nama = String(k.nama_kegiatan || "mcu")
      .replace(/[^\w-]+/g, "-")
      .toLowerCase();
    unduhCsv(`rekap-${nama}.csv`, [judul, ...baris]);
  }

  if (loading) {
    return (
      <p className="flex items-center gap-2 py-10 text-[13px] text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Memuat kegiatan…
      </p>
    );
  }
  if (!k) {
    return (
      <div>
        <PageHeader title="MCU / Pemeriksaan Kolektif" />
        <p className="text-[13px] text-muted-foreground">Kegiatan tidak ditemukan.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Link
        to="/kolektif"
        className="inline-flex items-center gap-1 text-[12px] text-primary hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Semua kegiatan
      </Link>
      <PageHeader
        title={k.nama_kegiatan}
        description={`${k.instansi_nama} · ${formatTanggal(k.tanggal)} · penanggung jawab ${k.dokter_pengirim}`}
        actions={
          <div className="flex flex-wrap gap-2">
            {bolehDaftar ? (
              <Button
                onClick={() => setImporBuka((v) => !v)}
                variant={imporBuka ? "outline" : "default"}
              >
                <Upload className="h-4 w-4" />
                Impor peserta
              </Button>
            ) : null}
            {bolehTagih ? (
              <Button variant="outline" onClick={() => setTagihBuka(true)} disabled={!belumDitagih}>
                <Building2 className="h-4 w-4" />
                Tagihkan ke instansi ({belumDitagih})
              </Button>
            ) : null}
            <Button variant="outline" onClick={unduhRekap} disabled={!peserta.length}>
              <FileSpreadsheet className="h-4 w-4" />
              Unduh rekap (Excel/CSV)
            </Button>
          </div>
        }
      />

      {imporBuka ? (
        <ImporPeserta
          kolektif={k}
          tambah={tambah}
          onSelesai={async () => {
            await segarkan();
          }}
        />
      ) : null}

      <div className="grid gap-3 lg:grid-cols-3">
        <div className="rounded border border-border bg-card p-3 text-[12.5px]">
          <p className="mb-1 flex items-center gap-1 font-semibold">
            <Users className="h-4 w-4" /> {peserta.length} peserta
          </p>
          <p className="text-muted-foreground">
            Selesai: {peserta.filter((p) => ["selesai", "diserahkan"].includes(p.status)).length} ·
            Belum ditagih: {belumDitagih}
          </p>
          <p className="mt-1 text-muted-foreground">
            Pemeriksaan: {(k.items || []).map((it) => it.test_nama).join(", ")}
          </p>
        </div>

        {data.jenisSurat.map((j) => {
          const r = data.rekapSurat[j];
          const massal = JENIS_MASSAL.includes(j) && canTerbitkanSurat(user, j);
          return (
            <div key={j} className="rounded border border-border bg-card p-3 text-[12.5px]">
              <p className="mb-1 font-semibold">{JENIS_SURAT[j].label}</p>
              <div className="mb-2 flex flex-wrap gap-1">
                {Object.entries(STATUS_SURAT_KOLEKTIF).map(([s, [label, tone]]) =>
                  r[s] ? (
                    <StatusBadge key={s} tone={tone}>
                      {label}: {r[s]}
                    </StatusBadge>
                  ) : null
                )}
              </div>
              {massal ? (
                <Button
                  size="sm"
                  onClick={() => setJenisMassal(j)}
                  disabled={!r.layak && !r.terbit}
                >
                  <FileText className="h-4 w-4" />
                  Terbitkan & unduh semua (1 PDF)
                </Button>
              ) : j === "sehat_jasmani" ? (
                <p className="text-[11.5px] text-muted-foreground">
                  Diterbitkan dokter per peserta dari halaman order (kesimpulan ditetapkan dokter).
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      {data.rekapTes.length ? (
        <Panel title="Rekap hasil per pemeriksaan" description="Hanya hasil yang sudah divalidasi.">
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {data.rekapTes.map((t) => (
              <div key={t.test_kode} className="rounded border border-border px-3 py-2 text-[12px]">
                <p className="font-semibold">
                  {t.test_nama}{" "}
                  <span className="font-normal text-muted-foreground">
                    ({t.tervalidasi}/{t.total} tervalidasi)
                  </span>
                </p>
                <ul className="mt-1 space-y-0.5">
                  {Object.entries(t.kategori)
                    .sort((a, b) => b[1] - a[1])
                    .map(([kat, n]) => (
                      <li key={kat} className="flex justify-between gap-2">
                        <span>{kat}</span>
                        <b>{n}</b>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      <div className="overflow-x-auto rounded border border-border bg-card">
        <table className="w-full text-[12.5px]">
          <thead className="bg-muted/60 text-left text-[11.5px] uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2">No</th>
              <th className="px-3 py-2">No lab</th>
              <th className="px-3 py-2">Nama</th>
              <th className="px-3 py-2">L/P · usia</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Hasil</th>
              {data.jenisSurat.map((j) => (
                <th key={j} className="px-3 py-2">
                  {JENIS_SURAT[j].singkat}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {!peserta.length ? (
              <tr>
                <td
                  colSpan={6 + data.jenisSurat.length}
                  className="px-3 py-6 text-center text-muted-foreground"
                >
                  Belum ada peserta.{" "}
                  {bolehDaftar ? "Klik “Impor peserta” untuk menempelkan daftar dari Excel." : ""}
                </td>
              </tr>
            ) : (
              peserta.map((p, i) => (
                <tr key={p.order_id} className="border-t border-border">
                  <td className="px-3 py-1.5">{i + 1}</td>
                  <td className="px-3 py-1.5 whitespace-nowrap">
                    <Link
                      to="/order/$orderId"
                      params={{ orderId: p.order_id }}
                      className="font-mono text-primary hover:underline"
                    >
                      {p.no_lab}
                    </Link>
                  </td>
                  <td className="px-3 py-1.5">{p.nama_pasien}</td>
                  <td className="px-3 py-1.5 whitespace-nowrap">
                    {p.jenis_kelamin} · {usiaTeks(p.tgl_lahir)}
                  </td>
                  <td className="px-3 py-1.5">
                    <div className="flex flex-wrap gap-1">
                      <StatusBadge tone={metaOrder(p.status).tone}>
                        {metaOrder(p.status).label}
                      </StatusBadge>
                      <StatusBadge tone={metaBayar(p.status_bayar).tone}>
                        {metaBayar(p.status_bayar).label}
                      </StatusBadge>
                    </div>
                  </td>
                  <td className="px-3 py-1.5 whitespace-nowrap">
                    {p.tervalidasi}/{p.jumlah_tes}
                  </td>
                  {data.jenisSurat.map((j) => {
                    const s = p.surat[j];
                    if (!s)
                      return (
                        <td key={j} className="px-3 py-1.5 text-muted-foreground">
                          —
                        </td>
                      );
                    const [label, tone] = STATUS_SURAT_KOLEKTIF[s.status];
                    return (
                      <td key={j} className="px-3 py-1.5">
                        <StatusBadge tone={tone}>
                          {s.status === "terbit" ? s.nomor_surat : label}
                        </StatusBadge>
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={tagihBuka} onOpenChange={(v) => !tagihBusy && setTagihBuka(v)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tagihkan ke instansi</DialogTitle>
            <DialogDescription>
              {belumDitagih} order peserta yang belum dibayar akan dicatat sebagai tagihan ke{" "}
              <b>{k.instansi_nama}</b> dan langsung masuk tahap sampling. Tagihan bulanan dibuat
              dari menu Tagihan Instansi.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTagihBuka(false)} disabled={tagihBusy}>
              Batal
            </Button>
            <Button onClick={jalankanTagih} disabled={tagihBusy}>
              {tagihBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Tagihkan {belumDitagih} order
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {jenisMassal ? (
        <SuratMassalDialog
          jenis={jenisMassal}
          kolektif={k}
          peserta={peserta}
          dokter={dokter}
          onClose={async (berubah) => {
            setJenisMassal("");
            if (berubah) await segarkan();
          }}
        />
      ) : null}
    </div>
  );
}

/** Tempel daftar peserta dari Excel / unggah CSV → pratinjau → daftarkan bertahap. */
function ImporPeserta({ kolektif, tambah, onSelesai }) {
  const [teks, setTeks] = useState("");
  const [busy, setBusy] = useState(false);
  const [progres, setProgres] = useState(null);
  const [laporan, setLaporan] = useState(null);

  const { peserta } = useMemo(() => bacaPeserta(teks), [teks]);
  const sah = peserta.filter((p) => !p.galat.length);
  const salah = peserta.filter((p) => p.galat.length);

  async function bacaBerkas(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (/\.xlsx?$/i.test(f.name)) {
      toast.error("Simpan dulu sebagai CSV dari Excel, atau salin-tempel tabelnya ke kotak teks.");
      return;
    }
    setTeks(await f.text());
  }

  async function daftarkan() {
    if (!sah.length || busy) return;
    if (sah.length > BATAS_PESERTA) {
      toast.error(`Maksimal ${BATAS_PESERTA} peserta sekali impor.`);
      return;
    }
    setBusy(true);
    setLaporan(null);
    const semua = [];
    try {
      for (let i = 0; i < sah.length; i += UKURAN_KIRIM) {
        setProgres({ selesai: i, total: sah.length });
        const potong = sah.slice(i, i + UKURAN_KIRIM).map(({ galat: _galat, ...p }) => p);
        const res = await tambah({
          data: { kolektif_id: kolektif.id, peserta: potong },
        });
        semua.push(...res.hasil);
      }
      setProgres({ selesai: sah.length, total: sah.length });
      const ok = semua.filter((h) => h.ok).length;
      const lewat = semua.filter((h) => h.lewat).length;
      const gagal = semua.filter((h) => !h.ok && !h.lewat);
      setLaporan({ ok, lewat, gagal });
      if (ok) toast.success(`${ok} peserta terdaftar, order dibuat otomatis`);
      if (!gagal.length) setTeks("");
    } catch (err) {
      toast.error(err?.message || "Gagal mendaftarkan peserta");
      setLaporan({
        ok: semua.filter((h) => h.ok).length,
        lewat: semua.filter((h) => h.lewat).length,
        gagal: semua.filter((h) => !h.ok && !h.lewat),
      });
    } finally {
      setBusy(false);
      await onSelesai();
    }
  }

  return (
    <Panel
      title="Impor daftar peserta"
      description="Salin tabel peserta dari Excel lalu tempel di sini (atau unggah berkas CSV). Baris judul boleh ada; tanpa judul, urutan kolomnya: Nama, NIK, Tgl lahir, L/P, No HP, Alamat."
    >
      <div className="grid gap-3 lg:grid-cols-[1fr_auto]">
        <Field label="Daftar peserta">
          <Textarea
            rows={6}
            value={teks}
            onChange={(e) => setTeks(e.target.value)}
            placeholder={CONTOH_PESERTA}
            className="font-mono text-[12px]"
            disabled={busy}
          />
        </Field>
        <div className="flex flex-col gap-2 pt-5">
          <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-border px-3 py-1.5 text-[12.5px] hover:bg-muted">
            <Upload className="h-4 w-4" /> Unggah CSV
            <input
              type="file"
              accept=".csv,.txt,.tsv,.xls,.xlsx"
              className="hidden"
              onChange={bacaBerkas}
            />
          </label>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              unduhCsv("format-peserta-mcu.csv", [
                KOLOM_PESERTA.map(([, l]) => l),
                [
                  "Budi Santoso",
                  "'3214010101900001",
                  "01/01/1990",
                  "L",
                  "081234567890",
                  "Jl. Veteran 1",
                ],
              ])
            }
          >
            <Download className="h-4 w-4" /> Format CSV
          </Button>
        </div>
      </div>

      {peserta.length ? (
        <div className="mt-3">
          <p className="mb-1 text-[12px]">
            <b>{sah.length}</b> baris siap didaftarkan
            {salah.length ? (
              <span className="text-red-700">
                {" "}
                · <b>{salah.length}</b> baris bermasalah (dilewati — perbaiki lalu impor ulang)
              </span>
            ) : null}
          </p>
          <div className="max-h-72 overflow-auto rounded border border-border">
            <table className="w-full text-[12px]">
              <thead className="sticky top-0 bg-muted text-left">
                <tr>
                  <th className="px-2 py-1">Baris</th>
                  <th className="px-2 py-1">Nama</th>
                  <th className="px-2 py-1">NIK</th>
                  <th className="px-2 py-1">Tgl lahir</th>
                  <th className="px-2 py-1">L/P</th>
                  <th className="px-2 py-1">No HP</th>
                  <th className="px-2 py-1">Keterangan</th>
                </tr>
              </thead>
              <tbody>
                {peserta.map((p) => (
                  <tr
                    key={p.baris}
                    className={p.galat.length ? "bg-red-50" : "border-t border-border"}
                  >
                    <td className="px-2 py-1">{p.baris}</td>
                    <td className="px-2 py-1">{p.nama}</td>
                    <td className="px-2 py-1 font-mono">{p.nik}</td>
                    <td className="px-2 py-1">{p.tgl_lahir ? formatTanggal(p.tgl_lahir) : ""}</td>
                    <td className="px-2 py-1">{p.jenis_kelamin}</td>
                    <td className="px-2 py-1">{p.no_hp}</td>
                    <td className="px-2 py-1 text-red-700">{p.galat.join("; ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {progres ? (
        <div className="mt-3">
          <div className="h-2 overflow-hidden rounded bg-muted">
            <div
              className="h-full bg-primary transition-all"
              style={{
                width: `${Math.round((progres.selesai / Math.max(progres.total, 1)) * 100)}%`,
              }}
            />
          </div>
          <p className="mt-1 text-[11.5px] text-muted-foreground">
            {progres.selesai}/{progres.total} peserta diproses
          </p>
        </div>
      ) : null}

      {laporan ? (
        <div className="mt-2 rounded border border-border px-3 py-2 text-[12px]">
          <p>
            Terdaftar <b>{laporan.ok}</b> · sudah ada sebelumnya <b>{laporan.lewat}</b> · gagal{" "}
            <b className={laporan.gagal.length ? "text-red-700" : ""}>{laporan.gagal.length}</b>
          </p>
          {laporan.gagal.length ? (
            <ul className="ml-5 mt-1 list-disc text-red-700">
              {laporan.gagal.map((g) => (
                <li key={g.baris}>
                  Baris {g.baris}: {g.pesan}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <div className="mt-3 flex justify-end">
        <Button onClick={daftarkan} disabled={!sah.length || busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Users className="h-4 w-4" />}
          Daftarkan {sah.length} peserta
        </Button>
      </div>
    </Panel>
  );
}

/** Terbitkan surat semua peserta yang memenuhi syarat dan gabungkan menjadi satu PDF. */
function SuratMassalDialog({ jenis, kolektif, peserta, dokter, onClose }) {
  const terbitkan = useServerFn(terbitkanSuratKolektifFn);
  const konf = JENIS_SURAT[jenis];
  const [keperluan, setKeperluan] = useState(kolektif.keperluan || "");
  const [ttdId, setTtdId] = useState("");
  const [termasukUlang, setTermasukUlang] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progres, setProgres] = useState("");
  const [lembar, setLembar] = useState([]);
  const [logoUrl, setLogoUrl] = useState("");
  const [berubah, setBerubah] = useState(false);
  const wadahRef = useRef(null);

  const target = peserta.filter((p) => {
    const s = p.surat[jenis]?.status;
    return s === "layak" || (termasukUlang && s === "terbit");
  });
  const tidakLayak = peserta.filter((p) => p.surat[jenis]?.status === "tidak_layak").length;
  const menunggu = peserta.filter((p) => p.surat[jenis]?.status === "menunggu").length;

  async function jalankan() {
    if (busy || !target.length) return;
    if (keperluan.trim().length < 3) return toast.error("Isi keperluan surat");
    setBusy(true);
    const hasil = [];
    const gagal = [];
    try {
      for (let i = 0; i < target.length; i += UKURAN_SURAT) {
        setProgres(
          `Menerbitkan surat ${i + 1}–${Math.min(i + UKURAN_SURAT, target.length)} dari ${target.length}…`
        );
        const res = await terbitkan({
          data: {
            kolektif_id: kolektif.id,
            order_ids: target.slice(i, i + UKURAN_SURAT).map((p) => p.order_id),
            jenis,
            keperluan: keperluan.trim(),
            penandatangan_staff_id: ttdId || undefined,
          },
        });
        res.hasil.forEach((h) => (h.ok ? hasil.push(h) : gagal.push(h)));
        setBerubah(true);
      }
      if (gagal.length) toast.error(`${gagal.length} surat gagal: ${gagal[0].pesan}`);
      if (!hasil.length) return;

      // Logo kop surat (sekali untuk semua lembar).
      const logo = hasil[0].data.setting?.logo;
      if (logo && !logoUrl) {
        const r = await base44.integrations.Core.CreateFileSignedUrl({
          file_uri: logo,
        }).catch(() => null);
        if (r?.signed_url) setLogoUrl(r.signed_url);
      }
      setLembar(hasil);
      setProgres("Menyusun PDF…");
      await tunggu(400);
      const nodes = [...(wadahRef.current?.querySelectorAll("[data-lembar]") || [])];
      for (const n of nodes) await tungguGambar(n);
      const nama = String(kolektif.nama_kegiatan || "mcu")
        .replace(/[^\w-]+/g, "-")
        .toLowerCase();
      await unduhPdfA4Banyak(nodes, `${konf.singkat.toLowerCase()}-${nama}.pdf`, (n, total) =>
        setProgres(`Menyusun PDF… ${n}/${total} lembar`)
      );
      toast.success(`${hasil.length} surat diterbitkan dalam satu PDF`);
      onClose(true);
    } catch (err) {
      toast.error(err?.message || "Gagal menerbitkan surat");
    } finally {
      setBusy(false);
      setProgres("");
    }
  }

  return (
    <>
      <Dialog open onOpenChange={(v) => !v && !busy && onClose(berubah)}>
        <DialogContent className="max-w-[560px]">
          <DialogHeader>
            <DialogTitle className="capitalize">{konf.judul.toLowerCase()} — massal</DialogTitle>
            <DialogDescription>
              Surat diterbitkan untuk peserta yang memenuhi syarat ({target.length}). Tidak
              memenuhi: {tidakLayak}, menunggu hasil: {menunggu}. Setiap peserta mendapat nomor
              sendiri; semua lembar diunduh dalam satu PDF.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <Field label="Keperluan" required>
              <Input
                value={keperluan}
                onChange={(e) => setKeperluan(e.target.value)}
                list="keperluan-massal"
              />
              <datalist id="keperluan-massal">
                {KEPERLUAN_UMUM.map((x) => (
                  <option key={x} value={x} />
                ))}
              </datalist>
            </Field>
            <Field label="Penandatangan">
              <Select value={ttdId} onChange={(e) => setTtdId(e.target.value)}>
                <option value="">Pimpinan laboratorium (dari Pengaturan)</option>
                {dokter.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nama}
                  </option>
                ))}
              </Select>
            </Field>
            <label className="flex items-center gap-2 text-[12.5px]">
              <input
                type="checkbox"
                checked={termasukUlang}
                onChange={(e) => setTermasukUlang(e.target.checked)}
              />
              Sertakan surat yang sudah terbit (cetak ulang, nomor tetap)
            </label>
            {progres ? (
              <p className="flex items-center gap-2 text-[12px] text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> {progres}
              </p>
            ) : null}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => onClose(berubah)} disabled={busy}>
              Tutup
            </Button>
            <Button onClick={jalankan} disabled={busy || !target.length}>
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Terbitkan & unduh {target.length} surat
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Lembar surat untuk PDF (di luar layar). */}
      <div
        ref={wadahRef}
        aria-hidden="true"
        style={{ position: "fixed", left: -10000, top: 0, width: 794 }}
      >
        {lembar.map((h) => (
          <div key={h.order_id} data-lembar style={{ width: 794, background: "#fff" }}>
            <SuratCetak data={{ ...h.data, logoUrl }} jenis={jenis} surat={h.surat} />
          </div>
        ))}
      </div>
    </>
  );
}
