import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  ArrowLeft,
  FileSignature,
  FileText,
  Handshake,
  Loader2,
  Printer,
  Share2,
  ShieldCheck,
} from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { PrintArea } from "@/components/common/PrintArea";
import { StatusBadge } from "@/components/common/StatusBadge";
import { OrderInfoCards } from "@/components/order/OrderInfoCards";
import { namaBersapaan } from "@/lib/pasien";
import { SuratPengantarCard } from "@/components/order/SuratPengantarCard";
import { KlarifikasiPengantarPanel } from "@/components/order/KlarifikasiPengantarPanel";
import { TombolTambahPemeriksaan } from "@/components/order/TombolTambahPemeriksaan";
import { DiagnosisIcdBar } from "@/components/order/DiagnosisIcdBar";
import { OrderItemsTable } from "@/components/order/OrderItemsTable";
import { SpecimenPanel } from "@/components/order/SpecimenPanel";
import { OrderTimeline } from "@/components/order/OrderTimeline";
import { DokterPjBar } from "@/components/order/DokterPjBar";
import { daftarDokter } from "@/lib/dokter";
import { HasilPanel } from "@/components/hasil/HasilPanel";
import { ConsentForm } from "@/components/order/ConsentForm";
import { ConsentPrint } from "@/components/order/ConsentPrint";
import { LabelPrint } from "@/components/order/LabelPrint";
import { CetakHasilDialog } from "@/components/order/CetakHasilDialog";
import { SuratDialog } from "@/components/order/SuratDialog";
import { JENIS_SURAT, jenisSuratTersedia } from "@/lib/surat";
import { SerahDialog } from "@/components/order/SerahDialog";
import { PratinjauDialog } from "@/components/satusehat/PratinjauDialog";
import { TombolSelesaikanKunjungan } from "@/components/satusehat/TombolSelesaikanKunjungan";
import { TombolPerbaruiDr } from "@/components/satusehat/TombolPerbaruiDr";
import { TombolCekDr } from "@/components/satusehat/TombolCekDr";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import { daftarAktif } from "@/lib/lab-api";
import { simpanData } from "@/lib/server-fns";
import { useAuth } from "@/lib/AuthContext";
import {
  canHandleSpecimen,
  canManageSatusehat,
  canRegister,
  canSerahHasil,
  canTerbitkanSurat,
} from "@/lib/roles";
import { formatTanggalWaktu } from "@/lib/format";
import { spesimenBerlabel } from "@/lib/spesimen";
import { ORDER_STATUS, metaOrder } from "@/lib/order-meta";
import { metaBayar } from "@/lib/kasir";
import { metaSumber } from "@/lib/konsul";

export const Route = createFileRoute("/_authed/order/$orderId")({
  component: OrderDetail,
  validateSearch: (s) => ({ konsen: s.konsen }),
  head: () => ({ meta: [{ title: "Detail Order · LIS Labkes Purwakarta" }] }),
});

function OrderDetail() {
  const { orderId } = Route.useParams();
  const { konsen } = Route.useSearch();
  const { user } = useAuth();
  const boleh = canRegister(user);
  const canSpecimen = canHandleSpecimen(user);
  const bolehSerah = canSerahHasil(user);
  const bolehSatusehat = canManageSatusehat(user);
  const simpan = useServerFn(simpanData);

  const [order, setOrder] = useState(null);
  const [items, setItems] = useState([]);
  const [specimens, setSpecimens] = useState([]);
  const [consent, setConsent] = useState(null);
  const [ttdUrl, setTtdUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [cetakLabel, setCetakLabel] = useState(null);
  const [cetakKonsen, setCetakKonsen] = useState(false);
  const [sheetKonsen, setSheetKonsen] = useState(false);
  const [status, setStatus] = useState("");
  const [savingStatus, setSavingStatus] = useState(false);
  const [printLogs, setPrintLogs] = useState([]);
  const [handovers, setHandovers] = useState([]);
  const [cetakOpen, setCetakOpen] = useState(false);
  const [suratJenis, setSuratJenis] = useState(null);
  const [testSurat, setTestSurat] = useState(() => new Map());
  const [serahOpen, setSerahOpen] = useState(false);
  const [satusehatOpen, setSatusehatOpen] = useState(false);
  const [submission, setSubmission] = useState(null);
  const [dokter, setDokter] = useState([]);
  const sudahBuka = useRef(false);

  useEffect(() => {
    daftarDokter()
      .then(setDokter)
      .catch(() => setDokter([]));
    // Pemeriksaan yang menjadi dasar surat keterangan (narkoba, sehat jasmani, buta warna).
    daftarAktif(
      "Test",
      { $or: [{ tes_narkoba: true }, { dasar_surat: { $exists: true } }] },
      { limit: 500 }
    )
      .then((rows) => setTestSurat(new Map(rows.map((t) => [t.kode, t]))))
      .catch(() => setTestSurat(new Map()));
  }, []);

  const muatKirim = useCallback(async () => {
    if (!bolehSatusehat) return;
    const rows = await daftarAktif("SatusehatSubmission", { order_id: orderId }, { limit: 1 }).catch(
      () => []
    );
    setSubmission(rows[0] || null);
  }, [bolehSatusehat, orderId]);

  useEffect(() => {
    muatKirim();
  }, [muatKirim]);

  const muat = useCallback(async (senyap) => {
    if (!senyap) setLoading(true);
    try {
      const o = await base44.entities.Order.get(orderId).catch(() => null);
      setOrder(o);
      if (o) {
        setStatus(o.status);
        const [it, c, sp, pl, hv] = await Promise.all([
          daftarAktif("OrderItem", { order_id: orderId }, { sort: "bagian", limit: 200 }),
          daftarAktif("Consent", { order_id: orderId }, { limit: 1 }),
          daftarAktif("Specimen", { order_id: orderId }, { sort: "created_date", limit: 100 }),
          daftarAktif("PrintLog", { order_id: orderId }, { sort: "waktu_cetak", limit: 100 }),
          daftarAktif("Handover", { order_id: orderId }, { sort: "waktu_serah", limit: 20 }),
        ]);
        setItems(it);
        setConsent(c[0] || null);
        setSpecimens(sp);
        setPrintLogs(pl);
        setHandovers(hv);
      }
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    muat();
  }, [muat]);

  useEffect(() => {
    let alive = true;
    if (!consent?.tanda_tangan) {
      setTtdUrl("");
      return () => {
        alive = false;
      };
    }
    base44.integrations.Core.CreateFileSignedUrl({ file_uri: consent.tanda_tangan })
      .then((r) => {
        if (alive) setTtdUrl(r.signed_url);
      })
      .catch(() => {
        if (alive) setTtdUrl("");
      });
    return () => {
      alive = false;
    };
  }, [consent?.tanda_tangan]);

  useEffect(() => {
    if (konsen && order && !sudahBuka.current) {
      sudahBuka.current = true;
      setSheetKonsen(true);
    }
  }, [konsen, order]);

  async function ubahStatus(nilai) {
    setSavingStatus(true);
    try {
      await simpan({
        data: { tabel: "Order", aksi: "update", id: order.id, data: { status: nilai } },
      });
      setStatus(nilai);
      toast.success("Status order diperbarui");
      muat();
    } catch (err) {
      toast.error(err?.message || "Gagal mengubah status");
      setStatus(order.status);
    } finally {
      setSavingStatus(false);
    }
  }

  async function ubahRujukan(item, nilai) {
    const baru = String(nilai || "").trim();
    if (baru === (item.lab_rujukan || "")) return;
    try {
      await simpan({
        data: {
          tabel: "OrderItem",
          aksi: "update",
          id: item.id,
          data: { lab_rujukan: baru },
        },
      });
      toast.success("Laboratorium rujukan disimpan");
      muat();
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan laboratorium rujukan");
    }
  }

  if (loading) {
    return <p className="text-[13px] text-muted-foreground">Memuat detail order…</p>;
  }

  if (!order) {
    return (
      <div>
        <Link to="/order" className="text-[12px] text-muted-foreground hover:underline">
          ← Daftar order
        </Link>
        <p className="mt-3 rounded border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
          Order tidak ditemukan atau sudah ditandai terhapus.
        </p>
      </div>
    );
  }

  const m = metaOrder(order.status);
  const bolehCetak = ["selesai", "diserahkan"].includes(order.status);
  const jenisSurat = jenisSuratTersedia(items, testSurat);
  const sudahTerkirim = submission && !["sebagian", "gagal"].includes(submission.status);
  const labelKirim = sudahTerkirim
    ? `Sudah terkirim · ${formatTanggalWaktu(submission.waktu)}`
    : submission?.status === "sebagian"
      ? "Kirim ulang yang gagal"
      : "Kirim ke SATUSEHAT";

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/order"
          className="inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:underline"
        >
          <ArrowLeft className="h-3 w-3" />
          Daftar order
        </Link>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-[12px]"
            disabled={!spesimenBerlabel(specimens).length}
            onClick={() => setCetakLabel(spesimenBerlabel(specimens))}
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak label ({spesimenBerlabel(specimens).length})
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-[12px]"
            disabled={!consent}
            onClick={() => setCetakKonsen(true)}
          >
            <FileSignature className="h-3.5 w-3.5" />
            Cetak persetujuan
          </Button>
          <Button
            size="sm"
            className="h-8 gap-1.5 text-[12px]"
            disabled={!bolehCetak}
            title={
              bolehCetak
                ? "Cetak lembar hasil A4"
                : "Aktif setelah order selesai (semua hasil divalidasi & kritis dilaporkan)"
            }
            onClick={() => setCetakOpen(true)}
          >
            <FileText className="h-3.5 w-3.5" />
            Cetak hasil
          </Button>
          {jenisSurat.map((jenis) => (
            <Button
              key={jenis}
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 border-emerald-300 text-[12px] text-emerald-800"
              disabled={!bolehCetak}
              title={bolehCetak ? JENIS_SURAT[jenis].judul : "Aktif setelah order selesai divalidasi"}
              onClick={() => setSuratJenis(jenis)}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {JENIS_SURAT[jenis].label}
            </Button>
          ))}
          {bolehSatusehat ? (
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-[12px]"
              disabled={!["selesai", "diserahkan"].includes(order.status)}
              title={
                ["selesai", "diserahkan"].includes(order.status)
                  ? "Pratinjau FHIR R4 dan pengiriman manual ke SATUSEHAT"
                  : "Aktif setelah order selesai"
              }
              onClick={() => setSatusehatOpen(true)}
            >
              <Share2 className="h-3.5 w-3.5" />
              {labelKirim}
            </Button>
          ) : null}
          {bolehSatusehat ? (
            <TombolCekDr
              order={order}
              submission={submission}
              onSelesai={() => {
                muat(true);
                muatKirim();
              }}
            />
          ) : null}
          {bolehSatusehat ? (
            <TombolPerbaruiDr
              order={order}
              submission={submission}
              onSelesai={() => {
                muat(true);
                muatKirim();
              }}
            />
          ) : null}
          {bolehSatusehat ? (
            <TombolSelesaikanKunjungan
              order={order}
              submission={submission}
              onSelesai={() => {
                muat(true);
                muatKirim();
              }}
            />
          ) : null}
          {bolehSerah ? (
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-[12px]"
              disabled={order.status !== "selesai"}
              title={
                order.status === "selesai"
                  ? "Catat serah hasil kepada pasien/pengirim"
                  : "Hanya order selesai yang dapat diserahkan"
              }
              onClick={() => setSerahOpen(true)}
            >
              <Handshake className="h-3.5 w-3.5" />
              Serahkan hasil
            </Button>
          ) : null}
        </div>
      </div>

      <PageHeader
        title={<span className="tnum">{order.no_lab}</span>}
        description={`${namaBersapaan(order)} · ${order.no_rm} · ${formatTanggalWaktu(
          order.tgl_permintaan
        )}`}
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            {order.prioritas === "cito" ? <StatusBadge tone="red">Cito</StatusBadge> : null}
            {order.sumber_permintaan ? (
              <StatusBadge tone={metaSumber(order.sumber_permintaan).tone}>
                {metaSumber(order.sumber_permintaan).label}
              </StatusBadge>
            ) : null}
            <StatusBadge tone={m.tone}>{m.label}</StatusBadge>
            <StatusBadge tone={metaBayar(order.status_bayar).tone}>
              {metaBayar(order.status_bayar).label}
            </StatusBadge>
          </div>
        }
      />

      {order.status === "menunggu_bayar" ? (
        <div className="mb-3 rounded border border-yellow-300 bg-yellow-50 px-3 py-2 text-[12px] font-semibold text-yellow-900">
          Menunggu pembayaran di kasir — sampel baru dapat diambil setelah tagihan lunas, dibebaskan,
          atau ditagihkan ke instansi.
        </div>
      ) : null}

      {order.status === "menunggu_konsul" ? (
        <div className="mb-3 rounded border border-orange-300 bg-orange-50 px-3 py-2 text-[12px] font-semibold text-orange-900">
          Menunggu konsul dokter jaga — anamnesis, diagnosis, dan pemeriksaan diisi pada halaman
          Konsul Dokter Jaga.
        </div>
      ) : null}

      {boleh ? (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded border border-border bg-card px-3 py-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Ubah status
          </span>
          <select
            className="h-8 rounded border border-input bg-white px-2 text-[12px] focus:outline-none focus:ring-2 focus:ring-primary/40"
            value={status}
            disabled={savingStatus}
            onChange={(e) => ubahStatus(e.target.value)}
          >
            {ORDER_STATUS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          {savingStatus ? <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" /> : null}
        </div>
      ) : null}

      <DokterPjBar order={order} dokter={dokter} boleh={boleh} onSaved={() => muat(true)} />

      <DiagnosisIcdBar order={order} boleh={boleh} onSaved={() => muat(true)} />

      <OrderInfoCards order={order} />

      <SuratPengantarCard order={order} />

      <div className="mt-3">
        <KlarifikasiPengantarPanel order={order} boleh={boleh} onSaved={() => muat(true)} />
      </div>

      <div className="mt-3 space-y-3">
        <Panel
          title={`Pemeriksaan · ${items.length} tes`}
          description={order.bagian || undefined}
          actions={
            boleh &&
            order.sumber_permintaan === "pengantar_luar" &&
            ["terdaftar", "menunggu_bayar"].includes(order.status) ? (
              <TombolTambahPemeriksaan order={order} onSelesai={() => muat(true)} />
            ) : null
          }
        >
          <OrderItemsTable
            items={items}
            loading={false}
            onUbahRujukan={boleh ? ubahRujukan : undefined}
          />
        </Panel>

        <HasilPanel orderId={order.id} onChanged={muat} />

        <Panel
          title="Persetujuan tindakan"
          description="Diisi di ruang sampling sebelum pengambilan sampel — dapat dicetak"
          actions={
            boleh || canSpecimen ? (
              <Button
                variant={consent ? "outline" : "default"}
                size="sm"
                className="h-7 gap-1.5 text-[11px]"
                onClick={() => setSheetKonsen(true)}
              >
                <FileSignature className="h-3.5 w-3.5" />
                {consent ? "Ubah" : "Isi persetujuan"}
              </Button>
            ) : null
          }
        >
          {consent ? (
            <div className="grid gap-2 text-[12px] sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Jenis tindakan
                </p>
                <p className="font-semibold">{consent.jenis_tindakan}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Penandatangan
                </p>
                <p className="font-semibold">{consent.nama_penandatangan}</p>
                <p className="text-[11px] text-muted-foreground">
                  {consent.hubungan_dengan_pasien}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Penjelasan
                </p>
                <StatusBadge tone={consent.penjelasan_diberikan === "ya" ? "green" : "red"}>
                  {consent.penjelasan_diberikan === "ya" ? "Sudah dijelaskan" : "Belum dijelaskan"}
                </StatusBadge>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Saksi</p>
                <p className="font-semibold">{consent.saksi || "—"}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Waktu</p>
                <p className="tnum font-semibold">{formatTanggalWaktu(consent.waktu)}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  Tanda tangan
                </p>
                {ttdUrl ? (
                  <img
                    src={ttdUrl}
                    alt="Tanda tangan penandatangan"
                    className="h-12 rounded border border-border bg-white object-contain"
                  />
                ) : (
                  <p className="text-[11px] text-muted-foreground">Memuat tanda tangan…</p>
                )}
              </div>
            </div>
          ) : (
            <p className="rounded border border-dashed border-border px-3 py-4 text-center text-[12px] text-muted-foreground">
              Persetujuan tindakan belum diisi untuk order ini.
            </p>
          )}
        </Panel>

        <SpecimenPanel
          specimens={specimens}
          canWrite={canSpecimen}
          onChanged={muat}
          onPrint={(daftar) => setCetakLabel(daftar)}
        />

        <OrderTimeline
          order={order}
          specimens={specimens}
          printLogs={printLogs}
          handovers={handovers}
        />
      </div>

      <ConsentForm
        open={sheetKonsen}
        onOpenChange={setSheetKonsen}
        order={order}
        consent={consent}
        onSaved={muat}
      />

      <PrintArea aktif={!!cetakLabel} page="50mm 25mm" onSelesai={() => setCetakLabel(null)}>
        <LabelPrint order={order} specimens={cetakLabel || []} />
      </PrintArea>

      <PrintArea aktif={cetakKonsen} page="A4" onSelesai={() => setCetakKonsen(false)}>
        <ConsentPrint order={order} consent={consent} ttdUrl={ttdUrl} />
      </PrintArea>

      <CetakHasilDialog
        open={cetakOpen}
        onOpenChange={setCetakOpen}
        orderId={order.id}
        onPrinted={() => muat(true)}
      />

      <SuratDialog
        open={!!suratJenis}
        onOpenChange={(v) => !v && setSuratJenis(null)}
        orderId={order.id}
        jenis={suratJenis || "bebas_narkoba"}
        dokter={dokter}
        boleh={canTerbitkanSurat(user, suratJenis)}
      />

      <SerahDialog
        open={serahOpen}
        onOpenChange={setSerahOpen}
        order={order}
        onSaved={() => muat(true)}
      />

      <PratinjauDialog
        open={satusehatOpen}
        onOpenChange={setSatusehatOpen}
        orderId={order.id}
        onSent={() => {
          muat(true);
          muatKirim();
        }}
      />
    </div>
  );
}