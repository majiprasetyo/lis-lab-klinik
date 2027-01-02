import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  ArrowLeft,
  ChevronDown,
  ClipboardCheck,
  Droplets,
  FileSignature,
  FileText,
  Handshake,
  History,
  Loader2,
  Printer,
  Share2,
  ShieldCheck,
  Stethoscope,
  UserRound,
  Wallet,
} from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { PrintArea } from "@/components/common/PrintArea";
import { StatusBadge } from "@/components/common/StatusBadge";
import { OrderStepper } from "@/components/order/OrderStepper";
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
import { RiwayatLama } from "@/components/pasien/RiwayatLama";
import { HasilPanel } from "@/components/hasil/HasilPanel";
import { ConsentForm } from "@/components/order/ConsentForm";
import { ConsentPrint } from "@/components/order/ConsentPrint";
import { bolehCetakPermintaan, useCetakPermintaan } from "@/components/order/useCetakPermintaan";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { base44 } from "@/api/base44Client";
import { daftarAktif } from "@/lib/lab-api";
import { simpanData, tandaiLabelDicetakFn } from "@/lib/server-fns";
import { useAuth } from "@/lib/AuthContext";
import {
  canHandleSpecimen,
  canInputHasil,
  canKasir,
  canKonsul,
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
import { bacaPengaturanPrinter, cetakRawTeksQz } from "@/lib/qz-tray";
import { buatLabelZpl } from "@/lib/qz-zpl";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/order/$orderId")({
  component: OrderDetail,
  validateSearch: (s) => ({ konsen: s.konsen, label: s.label }),
  head: () => ({ meta: [{ title: "Detail Order · LIS Labkes Purwakarta" }] }),
});

function SkeletonDetailOrder() {
  return (
    <div
      className="space-y-3"
      aria-busy="true"
      aria-label="Memuat detail order"
    >
      <div className="flex items-center justify-between gap-2">
        <Skeleton className="h-5 w-32 rounded-lg" />
        <div className="flex gap-2">
          <Skeleton className="h-8 w-28 rounded-lg" />
          <Skeleton className="h-8 w-32 rounded-lg" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Skeleton className="h-7 w-48 rounded-lg" />
        <Skeleton className="h-4 w-72 rounded-lg" />
      </div>
      <Skeleton className="h-14 w-full rounded-xl" />
      <Skeleton className="h-10 w-full max-w-xl rounded-xl" />
      <Skeleton className="h-56 w-full rounded-xl" />
    </div>
  );
}

function TabBadge({ children, warn = false }) {
  return (
    <span
      className={cn(
        "tnum ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none",
        warn ? "bg-amber-100 text-amber-800" : "bg-slate-200/80 text-slate-700",
      )}
    >
      {children}
    </span>
  );
}

function OrderDetail() {
  const { orderId } = Route.useParams();
  const { konsen, label } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { user } = useAuth();
  const boleh = canRegister(user);
  const canSpecimen = canHandleSpecimen(user);
  const bolehSerah = canSerahHasil(user);
  const bolehSatusehat = canManageSatusehat(user);
  const simpan = useServerFn(simpanData);
  const tandaiLabel = useServerFn(tandaiLabelDicetakFn);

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
  const [tabAktif, setTabAktif] = useState("pemeriksaan");
  const sudahBuka = useRef(false);
  const permintaan = useCetakPermintaan(orderId);

  useEffect(() => {
    daftarDokter()
      .then(setDokter)
      .catch(() => setDokter([]));
    // Pemeriksaan yang menjadi dasar surat keterangan (narkoba, sehat jasmani, buta warna).
    daftarAktif(
      "Test",
      { $or: [{ tes_narkoba: true }, { dasar_surat: { $exists: true } }] },
      { limit: 500 },
    )
      .then((rows) => setTestSurat(new Map(rows.map((t) => [t.kode, t]))))
      .catch(() => setTestSurat(new Map()));
  }, []);

  const muatKirim = useCallback(async () => {
    if (!bolehSatusehat) return;
    const rows = await daftarAktif(
      "SatusehatSubmission",
      { order_id: orderId },
      { limit: 1 },
    ).catch(() => []);
    setSubmission(rows[0] || null);
  }, [bolehSatusehat, orderId]);

  useEffect(() => {
    muatKirim();
  }, [muatKirim]);

  const muat = useCallback(
    async (senyap) => {
      if (!senyap) setLoading(true);
      try {
        const o = await base44.entities.Order.get(orderId).catch(() => null);
        setOrder(o);
        if (o) {
          setStatus(o.status);
          const [it, c, sp, pl, hv] = await Promise.all([
            daftarAktif(
              "OrderItem",
              { order_id: orderId },
              { sort: "bagian", limit: 200 },
            ),
            daftarAktif("Consent", { order_id: orderId }, { limit: 1 }),
            daftarAktif(
              "Specimen",
              { order_id: orderId },
              { sort: "created_date", limit: 100 },
            ),
            daftarAktif(
              "PrintLog",
              { order_id: orderId },
              { sort: "waktu_cetak", limit: 100 },
            ),
            daftarAktif(
              "Handover",
              { order_id: orderId },
              { sort: "waktu_serah", limit: 20 },
            ),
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
    },
    [orderId],
  );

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
    base44.integrations.Core.CreateFileSignedUrl({
      file_uri: consent.tanda_tangan,
    })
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

  // Baru disimpan dari pendaftaran: label lalu formulir permintaan langsung dicetak sekali
  // tanpa klik tambahan.
  const sudahCetakOtomatis = useRef(false);
  const [antrePermintaan, setAntrePermintaan] = useState(false);
  useEffect(() => {
    // Hasil konsultasi dokter: pendaftaran yang membuka order langsung mencetaknya.
    const dariKonsul =
      boleh &&
      order?.status !== "menunggu_konsul" &&
      !!(order?.label_perlu_cetak || order?.permintaan_perlu_cetak);
    if (
      (!label && !dariKonsul) ||
      sudahCetakOtomatis.current ||
      loading ||
      !order
    )
      return;
    // Konsultasi yang hanya menambah tes pada tabung lama tidak mencetak ulang labelnya.
    const daftar =
      label || order.label_perlu_cetak ? spesimenBerlabel(specimens) : [];
    const adaPermintaan = bolehCetakPermintaan(order, items);
    if (!daftar.length && !adaPermintaan) return;
    sudahCetakOtomatis.current = true;
    if (daftar.length) setCetakLabel(daftar);
    setAntrePermintaan(adaPermintaan);
    // Hapus tanda dari URL agar muat ulang halaman tidak mencetak lagi.
    if (label)
      navigate({ search: (p) => ({ ...p, label: undefined }), replace: true });
    if (dariKonsul)
      tandaiLabel({ data: { order_id: order.id } }).catch(() => {});
  }, [label, loading, order, items, specimens, navigate, boleh, tandaiLabel]);

  // Satu dokumen dalam satu waktu: permintaan menunggu cetak label selesai.
  const cetakPermintaan = permintaan.cetak;
  useEffect(() => {
    if (!antrePermintaan || cetakLabel) return;
    setAntrePermintaan(false);
    cetakPermintaan();
  }, [antrePermintaan, cetakLabel, cetakPermintaan]);

  useEffect(() => {
    if (konsen && order && !sudahBuka.current) {
      sudahBuka.current = true;
      setTabAktif("spesimen");
      setSheetKonsen(true);
    }
  }, [konsen, order]);

  async function ubahStatus(nilai) {
    setSavingStatus(true);
    try {
      await simpan({
        data: {
          tabel: "Order",
          aksi: "update",
          id: order.id,
          data: { status: nilai },
        },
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
    return <SkeletonDetailOrder />;
  }

  if (!order) {
    return (
      <div>
        <Link
          to="/order"
          className="text-[12px] text-muted-foreground hover:underline"
        >
          ← Daftar kunjungan
        </Link>
        <p className="mt-3 rounded-xl border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
          Order tidak ditemukan atau sudah ditandai terhapus.
        </p>
      </div>
    );
  }

  const m = metaOrder(order.status);
  const bolehCetak = ["selesai", "diserahkan"].includes(order.status);
  // Sebagian hasil sudah divalidasi → hasil sementara boleh dicetak (mis. kimia selesai dulu).
  const bolehSementara = !bolehCetak && !!order.hasil_sebagian;
  const jenisSurat = jenisSuratTersedia(items, testSurat);
  const daftarLabel = spesimenBerlabel(specimens);
  const bisaPermintaan = bolehCetakPermintaan(order, items);
  const sudahTerkirim =
    submission && !["sebagian", "gagal"].includes(submission.status);
  const labelKirim = sudahTerkirim
    ? `Sudah terkirim · ${formatTanggalWaktu(submission.waktu)}`
    : submission?.status === "sebagian"
      ? "Kirim ulang yang gagal"
      : "Kirim ke SATUSEHAT";

  /** 1 tombol aksi utama yang paling relevan sesuai status order & peran petugas. */
  function renderAksiUtama() {
    if (order.status === "menunggu_bayar" && canKasir(user)) {
      return (
        <Button
          asChild
          size="sm"
          className="h-8 gap-1.5 rounded-lg text-[12px]"
        >
          <Link to="/kasir/$orderId" params={{ orderId: order.id }}>
            <Wallet className="h-3.5 w-3.5" />
            Proses pembayaran
          </Link>
        </Button>
      );
    }
    if (order.status === "menunggu_konsul" && canKonsul(user)) {
      return (
        <Button
          asChild
          size="sm"
          className="h-8 gap-1.5 rounded-lg text-[12px]"
        >
          <Link to="/konsul/$orderId" params={{ orderId: order.id }}>
            <Stethoscope className="h-3.5 w-3.5" />
            Buka konsultasi
          </Link>
        </Button>
      );
    }
    if (
      ["terdaftar", "sampling", "perlu_sampel_ulang"].includes(order.status) &&
      canSpecimen
    ) {
      return (
        <Button
          asChild
          size="sm"
          className="h-8 gap-1.5 rounded-lg text-[12px]"
        >
          <Link to="/sampling">
            <Droplets className="h-3.5 w-3.5" />
            Buka sampling
          </Link>
        </Button>
      );
    }
    if (
      ["diterima", "diperiksa"].includes(order.status) &&
      canInputHasil(user)
    ) {
      return (
        <Button
          asChild
          size="sm"
          className="h-8 gap-1.5 rounded-lg text-[12px]"
        >
          <Link to="/input-hasil/$orderId" params={{ orderId: order.id }}>
            <ClipboardCheck className="h-3.5 w-3.5" />
            Input hasil
          </Link>
        </Button>
      );
    }
    if (bolehCetak || bolehSementara) {
      return (
        <Button
          size="sm"
          className="h-8 gap-1.5 rounded-lg text-[12px]"
          variant={bolehSementara ? "outline" : "default"}
          onClick={() => setCetakOpen(true)}
        >
          <FileText className="h-3.5 w-3.5" />
          {bolehSementara ? "Cetak hasil sementara" : "Cetak hasil"}
        </Button>
      );
    }
    return null;
  }

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/order"
          className="inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Daftar kunjungan
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {renderAksiUtama()}

          {bisaPermintaan &&
          ["terdaftar", "menunggu_bayar", "sampling"].includes(order.status) ? (
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 rounded-lg border-sky-300 bg-sky-50/70 text-[12px] font-semibold text-sky-800 hover:bg-sky-100"
              disabled={permintaan.sibuk || !!cetakLabel}
              onClick={permintaan.cetak}
            >
              <Printer className="h-3.5 w-3.5" />
              Cetak permintaan
            </Button>
          ) : null}

          {bolehSerah && order.status === "selesai" ? (
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 rounded-lg border-emerald-300 bg-emerald-50/70 text-[12px] font-semibold text-emerald-800 hover:bg-emerald-100"
              onClick={() => setSerahOpen(true)}
            >
              <Handshake className="h-3.5 w-3.5" />
              Serahkan hasil
            </Button>
          ) : null}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 rounded-lg text-[12px]"
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak &amp; Surat
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 rounded-xl p-1">
              <DropdownMenuLabel className="px-2 py-1 text-[11px] text-muted-foreground">
                Dokumen Order
              </DropdownMenuLabel>
              <DropdownMenuItem
                disabled={!bisaPermintaan || permintaan.sibuk || !!cetakLabel}
                className="cursor-pointer rounded-lg text-[12.5px]"
                onSelect={() => permintaan.cetak()}
              >
                <FileText className="mr-2 h-3.5 w-3.5 text-slate-500" />
                Cetak permintaan pemeriksaan
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!bolehCetak && !bolehSementara}
                className="cursor-pointer rounded-lg text-[12.5px]"
                onSelect={() => setCetakOpen(true)}
              >
                <FileText className="mr-2 h-3.5 w-3.5 text-sky-600" />
                {bolehSementara
                  ? "Cetak hasil sementara"
                  : "Cetak lembar hasil"}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!daftarLabel.length}
                className="cursor-pointer rounded-lg text-[12.5px]"
                onSelect={() => setCetakLabel(daftarLabel)}
              >
                <Printer className="mr-2 h-3.5 w-3.5 text-slate-500" />
                Cetak label spesimen ({daftarLabel.length})
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!consent}
                className="cursor-pointer rounded-lg text-[12.5px]"
                onSelect={() => setCetakKonsen(true)}
              >
                <FileSignature className="mr-2 h-3.5 w-3.5 text-slate-500" />
                Cetak persetujuan tindakan
              </DropdownMenuItem>
              {jenisSurat.length > 0 ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="px-2 py-1 text-[11px] text-muted-foreground">
                    Surat Keterangan
                  </DropdownMenuLabel>
                  {jenisSurat.map((jenis) => (
                    <DropdownMenuItem
                      key={jenis}
                      disabled={!bolehCetak}
                      className="cursor-pointer rounded-lg text-[12.5px] text-emerald-800"
                      onSelect={() => setSuratJenis(jenis)}
                    >
                      <ShieldCheck className="mr-2 h-3.5 w-3.5 text-emerald-600" />
                      {JENIS_SURAT[jenis].label}
                    </DropdownMenuItem>
                  ))}
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>

          {bolehSatusehat && bolehCetak ? (
            <Button
              variant="outline"
              size="sm"
              className={cn(
                "h-8 gap-1.5 rounded-lg text-[12px]",
                sudahTerkirim &&
                  "border-emerald-200 bg-emerald-50/70 text-emerald-800",
              )}
              onClick={() => setTabAktif("riwayat")}
              title="Lihat dan kelola pengiriman SATUSEHAT di tab Riwayat & SATUSEHAT"
            >
              <Share2 className="h-3.5 w-3.5" />
              {sudahTerkirim
                ? "SATUSEHAT ✓"
                : submission?.status === "sebagian"
                  ? "SATUSEHAT · Sebagian"
                  : "SATUSEHAT"}
            </Button>
          ) : null}
        </div>
      </div>

      <PageHeader
        title={<span className="tnum">{order.no_lab}</span>}
        description={
          <span>
            {order.patient_id ? (
              <Link
                to="/pasien/$patientId"
                params={{ patientId: order.patient_id }}
                className="font-semibold text-foreground hover:text-sky-700 hover:underline"
              >
                {namaBersapaan(order)}
              </Link>
            ) : (
              <span className="font-semibold text-foreground">
                {namaBersapaan(order)}
              </span>
            )}
            {` · ${order.no_rm} · ${formatTanggalWaktu(order.tgl_permintaan)}`}
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            {order.prioritas === "cito" ? (
              <StatusBadge tone="red">CITO</StatusBadge>
            ) : null}
            {order.sumber_permintaan ? (
              <StatusBadge tone={metaSumber(order.sumber_permintaan).tone}>
                {metaSumber(order.sumber_permintaan).label}
              </StatusBadge>
            ) : null}
            <StatusBadge tone={m.tone}>{m.label}</StatusBadge>
            {order.hasil_sebagian ? (
              <StatusBadge tone="yellow">Sebagian selesai</StatusBadge>
            ) : null}
            <StatusBadge tone={metaBayar(order.status_bayar).tone}>
              {metaBayar(order.status_bayar).label}
            </StatusBadge>
          </div>
        }
      />

      <OrderStepper order={order} />

      {order.status === "menunggu_bayar" ? (
        <div className="mb-3 rounded-xl border border-yellow-300 bg-yellow-50 px-3.5 py-2 text-[12px] font-semibold text-yellow-900">
          Menunggu pembayaran di kasir — sampel baru dapat diambil setelah
          tagihan lunas, dibebaskan, atau ditagihkan ke instansi.
        </div>
      ) : null}

      {order.status === "menunggu_konsul" ? (
        <div className="mb-3 rounded-xl border border-orange-300 bg-orange-50 px-3.5 py-2 text-[12px] font-semibold text-orange-900">
          Menunggu konsultasi dokter — anamnesis, diagnosis, dan pemeriksaan
          diisi pada halaman Konsultasi Dokter.
        </div>
      ) : null}

      <Tabs value={tabAktif} onValueChange={setTabAktif} className="space-y-3">
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1">
          <TabsTrigger
            value="pemeriksaan"
            className="gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold"
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            Pemeriksaan &amp; Hasil
            <TabBadge>{items.length}</TabBadge>
          </TabsTrigger>
          <TabsTrigger
            value="klinis"
            className="gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold"
          >
            <UserRound className="h-3.5 w-3.5" />
            Pasien &amp; Klinis
            {!order.diagnosis_icd10_kode ? <TabBadge warn>!</TabBadge> : null}
          </TabsTrigger>
          <TabsTrigger
            value="spesimen"
            className="gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold"
          >
            <Droplets className="h-3.5 w-3.5" />
            Spesimen &amp; Persetujuan
            <TabBadge warn={!consent}>{specimens.length}</TabBadge>
          </TabsTrigger>
          <TabsTrigger
            value="riwayat"
            className="gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold"
          >
            <History className="h-3.5 w-3.5" />
            Riwayat{bolehSatusehat ? " & SATUSEHAT" : ""}
            <TabBadge>{printLogs.length + handovers.length}</TabBadge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pemeriksaan" className="mt-0 space-y-3">
          <Panel
            title={`Pemeriksaan · ${items.length} tes`}
            description={order.bagian || undefined}
            actions={
              boleh &&
              order.sumber_permintaan === "pengantar_luar" &&
              ["terdaftar", "menunggu_bayar"].includes(order.status) ? (
                <TombolTambahPemeriksaan
                  order={order}
                  onSelesai={() => muat(true)}
                />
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
          <RiwayatLama patientId={order.patient_id} ringkas />
        </TabsContent>

        <TabsContent value="klinis" className="mt-0 space-y-3">
          <OrderInfoCards order={order} />

          <DokterPjBar
            order={order}
            dokter={dokter}
            boleh={boleh}
            onSaved={() => muat(true)}
          />

          <DiagnosisIcdBar
            order={order}
            boleh={boleh}
            onSaved={() => muat(true)}
          />

          <SuratPengantarCard order={order} />

          <KlarifikasiPengantarPanel
            order={order}
            boleh={boleh}
            onSaved={() => muat(true)}
          />

          {boleh ? (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card px-3.5 py-2.5 shadow-sm">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Ubah status manual
              </span>
              <select
                className="h-8 rounded-lg border border-input bg-white px-2 text-[12px] focus:outline-none focus:ring-2 focus:ring-primary/40"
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
              {savingStatus ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
              ) : null}
            </div>
          ) : null}
        </TabsContent>

        <TabsContent value="spesimen" className="mt-0 space-y-3">
          <SpecimenPanel
            specimens={specimens}
            canWrite={canSpecimen}
            onChanged={muat}
            onPrint={(daftar) => setCetakLabel(daftar)}
          />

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
                    Keputusan pasien
                  </p>
                  {consent.status === "menolak" ? (
                    <>
                      <StatusBadge tone="red">Menolak tindakan</StatusBadge>
                      <p className="mt-0.5 text-[11px] text-red-800">
                        Alasan: {consent.alasan_menolak || "—"}
                      </p>
                    </>
                  ) : (
                    <StatusBadge tone="green">Setuju</StatusBadge>
                  )}
                  {consent.sumber_consent_id ? (
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Memakai persetujuan order lain hari yang sama
                    </p>
                  ) : null}
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    Saksi
                  </p>
                  <p className="font-semibold">{consent.saksi || "—"}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    Waktu
                  </p>
                  <p className="tnum font-semibold">
                    {formatTanggalWaktu(consent.waktu)}
                  </p>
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
                  ) : consent.metode_persetujuan === "klik" ? (
                    <p className="font-semibold">Klik di layar (tanpa TTD)</p>
                  ) : (
                    <p className="text-[11px] text-muted-foreground">
                      Memuat tanda tangan…
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-[12px] text-muted-foreground">
                Persetujuan tindakan belum diisi untuk order ini.
              </p>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="riwayat" className="mt-0 space-y-3">
          {bolehSatusehat ? (
            <Panel
              title="Integrasi SATUSEHAT"
              description={
                bolehCetak
                  ? "Pratinjau FHIR R4, pengiriman manual, dan pemeriksaan status DiagnosticReport / Encounter"
                  : "Aktif setelah order berstatus selesai atau diserahkan"
              }
            >
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant={sudahTerkirim ? "outline" : "default"}
                  size="sm"
                  className="h-8 gap-1.5 text-[12px]"
                  disabled={!bolehCetak}
                  onClick={() => setSatusehatOpen(true)}
                >
                  <Share2 className="h-3.5 w-3.5" />
                  {labelKirim}
                </Button>
                <TombolCekDr
                  order={order}
                  submission={submission}
                  onSelesai={() => {
                    muat(true);
                    muatKirim();
                  }}
                />
                <TombolPerbaruiDr
                  order={order}
                  submission={submission}
                  onSelesai={() => {
                    muat(true);
                    muatKirim();
                  }}
                />
                <TombolSelesaikanKunjungan
                  order={order}
                  submission={submission}
                  onSelesai={() => {
                    muat(true);
                    muatKirim();
                  }}
                />
              </div>
            </Panel>
          ) : null}

          <OrderTimeline
            order={order}
            specimens={specimens}
            printLogs={printLogs}
            handovers={handovers}
          />
        </TabsContent>
      </Tabs>

      <ConsentForm
        open={sheetKonsen}
        onOpenChange={setSheetKonsen}
        order={order}
        consent={consent}
        specimens={specimens}
        onSaved={muat}
      />

      <PrintArea
        aktif={!!cetakLabel}
        page="50mm 25mm"
        jenis="label"
        cetakQz={async (printer) => {
          const cfg = bacaPengaturanPrinter();
          if (cfg.modeLabel !== "zpl") return false;
          const zpl = buatLabelZpl({
            order,
            specimens: cetakLabel || [],
            semua: specimens,
          });
          await cetakRawTeksQz(printer, zpl);
          return true;
        }}
        onSelesai={() => setCetakLabel(null)}
      >
        <LabelPrint
          order={order}
          specimens={cetakLabel || []}
          semua={specimens}
        />
      </PrintArea>

      {permintaan.area}

      <PrintArea
        aktif={cetakKonsen}
        page="A4"
        jenis="dokumen"
        onSelesai={() => setCetakKonsen(false)}
      >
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
