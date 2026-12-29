import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  FileSignature,
  Loader2,
  Printer,
  ScanLine,
  Wallet,
} from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { StatusBadge } from "@/components/common/StatusBadge";
import { PrintArea } from "@/components/common/PrintArea";
import { LabelPrint } from "@/components/order/LabelPrint";
import { IdentitasPasien } from "@/components/specimen/IdentitasPasien";
import { RingkasOrder } from "@/components/specimen/RingkasOrder";
import { DaftarMenungguSampling, sudahBayar } from "@/components/specimen/DaftarMenungguSampling";
import { ConsentForm } from "@/components/order/ConsentForm";
import { ConsentPrint } from "@/components/order/ConsentPrint";
import { base44 } from "@/api/base44Client";
import { persetujuanWajib } from "@/lib/persetujuan";
import { daftarAktif } from "@/lib/lab-api";
import { formatJamMenit, formatTanggalWaktu } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/common/Field";
import { useAuth } from "@/lib/AuthContext";
import { canHandleSpecimen } from "@/lib/roles";
import { ALASAN_TABUNG, STATUS_TABUNG, metaSpesimen } from "@/lib/spesimen";
import { infoTabung, perluPuasa, urutOrderOfDraw } from "@/lib/order-of-draw";
import { cariOrderDariKode } from "@/lib/spesimen-scan";
import { simpanSamplingFn } from "@/lib/server-fns";
import { LOKASI_DEFAULT } from "@/lib/quicktext";
import { cn } from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

/** Pilihan cepat lama puasa (jam); selain ini diketik. */
const JAM_PUASA_CEPAT = [8, 10, 12, 14];

export const Route = createFileRoute("/_authed/sampling")({
  component: SamplingPage,
  head: () => ({ meta: [{ title: "Sampling Spesimen · LIS Labkes Purwakarta" }] }),
});

/** Langkah kerja di lapangan; tercentang satu per satu. */
function Langkah({ no, judul, selesai, aktif, children, keterangan }) {
  return (
    <section
      className={cn(
        "rounded border bg-card",
        aktif ? "border-primary/60 shadow-sm" : "border-border"
      )}
    >
      <header className="flex items-center gap-2 border-b border-border px-3 py-2">
        <span
          className={cn(
            "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold",
            selesai
              ? "bg-emerald-600 text-white"
              : aktif
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground"
          )}
        >
          {selesai ? <Check className="h-3.5 w-3.5" /> : no}
        </span>
        <div className="min-w-0">
          <h3 className="text-[13px] font-bold">{judul}</h3>
          {keterangan ? <p className="text-[11px] text-muted-foreground">{keterangan}</p> : null}
        </div>
      </header>
      <div className="p-3">{children}</div>
    </section>
  );
}

function ChipTutup({ jenis, tes }) {
  const t = infoTabung(jenis, tes);
  if (!t.hex) {
    return (
      <span className="rounded border border-border px-1.5 py-0.5 text-[10.5px] text-muted-foreground">
        Wadah
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1 rounded border border-border bg-white px-1.5 py-0.5 text-[10.5px] font-semibold"
      title={`Tutup ${t.warna} · ${t.label}`}
    >
      <span
        className="h-3 w-3 rounded-full ring-1 ring-black/20"
        style={{ backgroundColor: t.hex }}
      />
      {t.warna}
    </span>
  );
}

/** Pasien umum yang belum lunas: sampel semestinya menunggu pembayaran (CITO, BPJS, FKTP mitra dikecualikan). */
function perluBayarDulu(order) {
  return (
    !sudahBayar(order) &&
    order.prioritas !== "cito" &&
    !["bpjs", "fktp_mitra"].includes(order.penjamin)
  );
}

/** Banner status bayar: arahkan ke kasir, atau jelaskan pengecualiannya. */
function BannerBayar({ order }) {
  if (sudahBayar(order)) return null;
  let teks = "";
  let nada = "red";
  if (order.prioritas === "cito") {
    teks = "CITO. Sampel boleh diambil dulu, pembayaran menyusul di kasir.";
    nada = "amber";
  } else if (order.penjamin === "bpjs") {
    teks = "Penjamin BPJS. Pastikan bagian yang dibayar pasien (bila ada) sudah lunas di kasir.";
    nada = "amber";
  } else if (order.penjamin === "fktp_mitra") {
    teks = "FKTP mitra. Tes yang ditanggung ditagihkan ke FKTP, sisanya dibayar pasien di kasir.";
    nada = "amber";
  } else {
    teks = "Belum bayar. Arahkan pasien ke kasir sebelum sampel diambil.";
  }
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2 rounded border px-3 py-2 text-[13px]",
        nada === "red"
          ? "border-red-300 bg-red-50 text-red-800"
          : "border-amber-300 bg-amber-50 text-amber-900"
      )}
    >
      <AlertTriangle className="h-4 w-4 shrink-0" />
      <p className="min-w-0 flex-1 font-semibold">{teks}</p>
      <Button asChild size="sm" variant="outline" className="gap-1.5 bg-white">
        <Link to="/kasir/$orderId" params={{ orderId: order.id }}>
          <Wallet className="h-3.5 w-3.5" /> Buka kasir
        </Link>
      </Button>
    </div>
  );
}

function SamplingPage() {
  const { user } = useAuth();
  const boleh = canHandleSpecimen(user);
  const kirimSampling = useServerFn(simpanSamplingFn);

  const [kode, setKode] = useState("");
  const [cari, setCari] = useState(false);
  const [pesan, setPesan] = useState("");
  const [hasil, setHasil] = useState(null);
  const [tesOrder, setTesOrder] = useState([]);
  const [menitLalu, setMenitLalu] = useState(0);
  const [lokasi, setLokasi] = useState("");
  const [volume, setVolume] = useState({});
  const [tabung, setTabung] = useState({});
  const [puasa, setPuasa] = useState({ status: "", jam: "" });
  const [saving, setSaving] = useState(false);
  const [konfirmBayar, setKonfirmBayar] = useState(false);
  const [segarkan, setSegarkan] = useState(0);
  const [consent, setConsent] = useState(null);
  const [sheetKonsen, setSheetKonsen] = useState(false);
  const [cetak, setCetak] = useState(null);
  const [cetakKonsen, setCetakKonsen] = useState(null);
  const [terakhir, setTerakhir] = useState(null);
  const [antre, setAntre] = useState([]);

  async function muatConsent(orderId) {
    const c = await daftarAktif("Consent", { order_id: orderId }, { limit: 1 }).catch(() => []);
    setConsent(c[0] || null);
  }

  async function muatTes(orderId) {
    const items = await daftarAktif("OrderItem", { order_id: orderId }, { limit: 200 }).catch(
      () => []
    );
    setTesOrder(items);
  }

  function terapkan(res) {
    setHasil(res);
    setTerakhir(null);
    setConsent(null);
    setTesOrder([]);
    muatConsent(res.order.id);
    muatTes(res.order.id);
    setMenitLalu(0);
    setPuasa({ status: "", jam: "" });
    setLokasi(res.order.lokasi_pengambilan || LOKASI_DEFAULT);
    setVolume(Object.fromEntries(res.specimens.map((s) => [s.id, s.volume || ""])));
    setTabung(
      Object.fromEntries(
        res.specimens
          .filter((s) => s.status === "menunggu_sampling")
          .map((s) => [s.id, { status: "terambil", alasan: "" }])
      )
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function buka(teks, gagal) {
    setCari(true);
    setPesan("");
    try {
      const res = await cariOrderDariKode(teks);
      if (!res) {
        if (gagal) gagal();
        return;
      }
      terapkan(res);
    } catch (err) {
      toast.error(err?.message || "Gagal membuka order");
    } finally {
      setCari(false);
    }
  }

  function cariKode(e) {
    e.preventDefault();
    if (!kode.trim()) return;
    buka(kode, () => {
      setHasil(null);
      setPesan(`Barcode / no. lab "${kode.trim()}" tidak ditemukan.`);
    });
  }

  function kembali() {
    setHasil(null);
    setKode("");
    setSegarkan((n) => n + 1);
  }

  // Tabung hasil pindai disorot & digulir ke tengah layar.
  useEffect(() => {
    if (!hasil?.fokus?.id) return;
    const t = setTimeout(() => {
      document
        .getElementById(`tabung-${hasil.fokus.id}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 300);
    return () => clearTimeout(t);
  }, [hasil]);

  const urut = useMemo(() => (hasil ? [...hasil.specimens].sort(urutOrderOfDraw) : []), [hasil]);
  const menunggu = urut.filter((s) => s.status === "menunggu_sampling");
  const butuhPuasa = perluPuasa(tesOrder.map((t) => t.test_nama));

  const consentWajib = persetujuanWajib(menunggu);
  const consentMenolak = consent?.status === "menolak";
  const consentOk = consentMenolak ? false : !!consent || !consentWajib;
  const kurangAlasan = menunggu.filter(
    (s) =>
      tabung[s.id]?.status !== "terambil" && String(tabung[s.id]?.alasan || "").trim().length < 3
  );
  const jumlahAmbil = menunggu.filter((s) => tabung[s.id]?.status === "terambil").length;
  const puasaOk =
    !butuhPuasa || puasa.status === "tidak" || (puasa.status === "ya" && puasa.jam !== "");
  const sampelOk = menunggu.length > 0 && !kurangAlasan.length && puasaOk;

  const syarat = [
    !consentOk && (consentMenolak ? "pasien menolak tindakan" : "persetujuan tindakan"),
    kurangAlasan.length && "alasan tabung gagal/ditunda",
    !puasaOk && "status puasa",
  ].filter(Boolean);

  function ubahTabung(id, patch) {
    setTabung((t) => ({ ...t, [id]: { ...(t[id] || {}), ...patch } }));
  }

  async function simpan(lanjutBelumBayar = false) {
    if (syarat.length) {
      toast.error(`Lengkapi: ${syarat.join(", ")}`);
      return;
    }
    if (perluBayarDulu(hasil.order) && !lanjutBelumBayar) {
      setKonfirmBayar(true);
      return;
    }
    setKonfirmBayar(false);
    setSaving(true);
    try {
      const res = await kirimSampling({
        data: {
          order_id: hasil.order.id,
          // Identitas dicocokkan lisan (pasien menyebut nama & tgl lahir vs label tabung);
          // tombol Selesai = konfirmasi petugas.
          identitas_dicek: ["nama", "tgl_lahir"],
          menit_lalu: menitLalu,
          lokasi_ambil: lokasi,
          volume,
          tabung,
          puasa: butuhPuasa
            ? { status: puasa.status, jam: puasa.status === "ya" ? Number(puasa.jam) : null }
            : undefined,
        },
      });
      setTerakhir({
        nama: hasil.order.nama_pasien || "",
        jumlah: res.jumlah,
        kendala: res.kendala || 0,
      });
      toast.success(
        `Sampling tersimpan: ${res.jumlah} tabung${res.kendala ? ` · ${res.kendala} gagal/ditunda` : ""}${res.jumlah ? " · langsung masuk Worklist" : ""}`
      );
      setHasil(null);
      setKode("");
      setSegarkan((n) => n + 1);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan sampling");
    } finally {
      setSaving(false);
    }
  }

  /** Pasien berikutnya: yang sudah siap (lunas / cito) paling atas di antrean. */
  function pasienBerikutnya() {
    const pertama =
      antre.find((b) => sudahBayar(b.order) || b.order.prioritas === "cito") || antre[0];
    if (!pertama) {
      toast.info("Antrean sampling kosong.");
      return;
    }
    buka(pertama.order.no_lab, () => toast.error("Order tidak ditemukan. Segarkan daftar."));
  }

  return (
    <div>
      <PageHeader
        title="Sampling Spesimen"
        description="Klik nama pasien → cocokkan identitas & jelaskan tindakan → pasien tanda tangan → ambil sampel → Selesai"
      />

      <form
        onSubmit={cariKode}
        className="mb-3 flex flex-wrap items-end gap-2 rounded border border-border bg-card p-2"
      >
        <Field label="No. lab atau barcode" className="min-w-[240px] flex-1">
          <Input
            value={kode}
            onChange={(e) => setKode(e.target.value)}
            placeholder="Ketik no. lab atau pindai label, atau klik pasien di bawah"
            className="h-9 font-mono text-[13px] uppercase placeholder:font-sans placeholder:normal-case"
          />
        </Field>
        <Button type="submit" variant="outline" className="h-9 gap-1.5" disabled={cari}>
          {cari ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanLine className="h-4 w-4" />}
          Cari order
        </Button>
      </form>

      {pesan ? (
        <p className="mb-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-700">
          {pesan}
        </p>
      ) : null}

      {!hasil && terakhir ? (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded border border-emerald-300 bg-emerald-50 px-3 py-2">
          <CheckCircle2 className="h-5 w-5 text-emerald-700" />
          <p className="min-w-0 flex-1 text-[13px] text-emerald-900">
            <b>Sampling {terakhir.nama} tersimpan.</b> {terakhir.jumlah} tabung terambil
            {terakhir.kendala ? `, ${terakhir.kendala} gagal/ditunda (tetap di antrean)` : ""}.
          </p>
          <Button autoFocus onClick={pasienBerikutnya} disabled={cari} className="gap-1.5">
            {cari ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Panggil pasien berikutnya →
          </Button>
        </div>
      ) : null}

      {!hasil ? (
        <DaftarMenungguSampling
          onPilih={(o) =>
            buka(o.no_lab, () => toast.error("Order tidak ditemukan. Segarkan daftar."))
          }
          segarkanKunci={segarkan}
          onDimuat={setAntre}
        />
      ) : null}

      {hasil ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" className="gap-1.5" onClick={kembali}>
              <ArrowLeft className="h-3.5 w-3.5" />
              Kembali ke daftar menunggu
            </Button>
            {/* Indikator langkah ringkas */}
            <ol className="ml-auto flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
              {/* Persetujuan tercentang setelah ditandatangani; sampel baru "siap disimpan"
                  (centang hijau hanya untuk yang benar-benar selesai). */}
              {[
                ["1", "Persetujuan", consentOk ? "selesai" : ""],
                ["2", "Sampel", sampelOk ? "siap" : ""],
              ].map(([no, label, st]) => (
                <li
                  key={no}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5",
                    st === "selesai"
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                      : st === "siap"
                        ? "border-sky-300 bg-sky-50 text-sky-900"
                        : "border-border bg-card text-muted-foreground"
                  )}
                >
                  {st === "selesai" ? <Check className="h-3 w-3" /> : `${no}.`} {label}
                  {st === "siap" ? " · siap disimpan" : ""}
                </li>
              ))}
            </ol>
          </div>

          <BannerBayar order={hasil.order} />
          <IdentitasPasien order={hasil.order} patient={hasil.patient} />
          <RingkasOrder order={hasil.order} />

          {!boleh ? (
            <p className="rounded border border-border bg-muted px-3 py-2 text-[12px] text-muted-foreground">
              Peran Anda tidak berwenang menyimpan sampling.
            </p>
          ) : (
            <>
              <p className="rounded border border-sky-200 bg-sky-50 px-3 py-2 text-[13px] text-sky-950">
                <b>Identifikasi:</b> minta pasien{" "}
                <b>menyebutkan sendiri nama lengkap & tanggal lahir</b>, cocokkan dengan kartu di
                atas dan <b>label tabung</b>. Jangan membacakan data lalu meminta pasien mengiyakan.
                Tempel label di depan pasien.
              </p>

              <Langkah
                no="1"
                judul="Jelaskan tindakan & minta persetujuan"
                keterangan="Arahkan layar ke pasien. Tanda tangan dengan touchpad atau mouse."
                selesai={consentOk}
                aktif={!consentOk}
              >
                <div
                  className={cn(
                    "flex flex-wrap items-center gap-2 rounded border px-3 py-2",
                    consentMenolak
                      ? "border-red-300 bg-red-50 text-red-900"
                      : consent
                        ? "border-green-300 bg-green-50 text-green-900"
                        : consentWajib
                          ? "border-amber-300 bg-amber-50 text-amber-900"
                          : "border-border bg-muted/50"
                  )}
                >
                  {consent && !consentMenolak ? (
                    <CheckCircle2 className="h-4 w-4 text-green-700" />
                  ) : (
                    <FileSignature className="h-4 w-4" />
                  )}
                  <div className="min-w-[14rem] flex-1 text-[12px]">
                    <p className="font-semibold">
                      {consentMenolak
                        ? `Pasien menolak tindakan · ${formatJamMenit(consent.waktu)}`
                        : consent
                          ? `Persetujuan ditandatangani ${formatJamMenit(consent.waktu)} oleh ${consent.nama_penandatangan}`
                          : consentWajib
                            ? "Persetujuan tindakan belum diisi"
                            : "Persetujuan tertulis tidak wajib"}
                    </p>
                    <p className="opacity-80">
                      {consentMenolak
                        ? `Alasan: ${consent.alasan_menolak || "—"}. Order keluar dari antrean sampling.`
                        : consent
                          ? `${consent.hubungan_dengan_pasien} · ${consent.jenis_tindakan}${
                              consent.petugas_nama
                                ? ` · dijelaskan oleh ${consent.petugas_nama}`
                                : ""
                            }${consent.sumber_consent_id ? " · memakai persetujuan kunjungan ini" : ""}`
                          : consentWajib
                            ? "Jelaskan tindakan ke pasien, lalu minta tanda tangan sebelum sampel diambil."
                            : "Semua spesimen ditampung sendiri oleh pasien (urine/feses)."}
                    </p>
                  </div>
                  {consent ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5 bg-white"
                      onClick={async () => {
                        let url = "";
                        try {
                          url = (
                            await base44.integrations.Core.CreateFileSignedUrl({
                              file_uri: consent.tanda_tangan,
                            })
                          ).signed_url;
                        } catch {
                          url = "";
                        }
                        setCetakKonsen({ url });
                      }}
                    >
                      <Printer className="h-3.5 w-3.5" /> Cetak / PDF
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant={consent ? "outline" : "default"}
                    className={cn("gap-1.5", consent && "bg-white")}
                    onClick={() => setSheetKonsen(true)}
                  >
                    <FileSignature className="h-3.5 w-3.5" />
                    {consent ? "Ubah" : "Isi persetujuan"}
                  </Button>
                </div>
              </Langkah>

              <Langkah
                no="2"
                judul="Ambil sampel"
                keterangan="Ambil sesuai urutan di bawah (CLSI). Tandai Gagal atau Ditunda hanya bila ada kendala."
                selesai={sampelOk && consentOk}
                aktif={consentOk}
              >
                {!urut.length ? (
                  <p className="text-[12px] text-muted-foreground">
                    Order ini belum memiliki spesimen.
                  </p>
                ) : (
                  <ol className="space-y-1.5">
                    {urut.map((sp, i) => {
                      const m = metaSpesimen(sp.status);
                      const fokus = hasil.fokus?.id === sp.id;
                      const tunggu = sp.status === "menunggu_sampling";
                      const st = tabung[sp.id]?.status || "terambil";
                      return (
                        <li
                          key={sp.id}
                          id={`tabung-${sp.id}`}
                          className={cn(
                            "rounded border px-2 py-1.5",
                            fokus
                              ? "border-primary bg-accent/40 ring-2 ring-primary/40"
                              : "border-border"
                          )}
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="tnum flex h-5 w-5 items-center justify-center rounded bg-muted text-[11px] font-bold">
                              {i + 1}
                            </span>
                            <ChipTutup jenis={sp.jenis_spesimen} tes={tesOrder} />
                            <span className="text-[13px] font-semibold">{sp.jenis_spesimen}</span>
                            <span className="tnum text-[11px] text-muted-foreground">
                              {sp.barcode}
                            </span>
                            {tunggu ? null : <StatusBadge tone={m.tone}>{m.label}</StatusBadge>}
                            {sp.sampling_kendala ? (
                              <StatusBadge tone="orange">
                                Sebelumnya {sp.sampling_kendala}: {sp.sampling_kendala_alasan}
                              </StatusBadge>
                            ) : null}
                            {sp.waktu_ambil && !tunggu ? (
                              <span className="text-[11px] text-muted-foreground">
                                {formatTanggalWaktu(sp.waktu_ambil)} ·{" "}
                                {sp.pengambil_nama || sp.pengambil_email || "—"}
                              </span>
                            ) : null}
                            {tunggu ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="ml-auto h-7 gap-1 px-2 text-[11px] text-muted-foreground"
                                title="Cetak ulang bila label rusak/hilang"
                                onClick={() => setCetak([sp])}
                              >
                                <Printer className="h-3 w-3" /> Cetak ulang label
                              </Button>
                            ) : null}
                          </div>
                          {tunggu ? (
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 pl-7">
                              <div
                                role="radiogroup"
                                aria-label={`Status ${sp.barcode}`}
                                className="flex gap-1"
                              >
                                {STATUS_TABUNG.map((o) => (
                                  <button
                                    key={o.value}
                                    type="button"
                                    role="radio"
                                    aria-checked={st === o.value}
                                    onClick={() => ubahTabung(sp.id, { status: o.value })}
                                    className={cn(
                                      "rounded border px-2 py-0.5 text-[11.5px] font-semibold",
                                      st === o.value
                                        ? o.value === "terambil"
                                          ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                                          : "border-orange-400 bg-orange-50 text-orange-800"
                                        : "border-border bg-white hover:bg-muted"
                                    )}
                                  >
                                    {o.label}
                                  </button>
                                ))}
                              </div>
                              {st === "terambil" ? null : (
                                <div className="flex min-w-[220px] flex-1 flex-wrap items-center gap-1">
                                  <Input
                                    className="h-7 min-w-[180px] flex-1 text-[12px]"
                                    value={tabung[sp.id]?.alasan || ""}
                                    onChange={(e) => ubahTabung(sp.id, { alasan: e.target.value })}
                                    placeholder="Alasan (wajib)"
                                  />
                                  {ALASAN_TABUNG.map((a) => (
                                    <button
                                      key={a}
                                      type="button"
                                      onClick={() => ubahTabung(sp.id, { alasan: a })}
                                      className="rounded-full border border-border bg-white px-1.5 py-0.5 text-[10.5px] hover:bg-muted"
                                    >
                                      {a}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          ) : null}
                        </li>
                      );
                    })}
                  </ol>
                )}

                {butuhPuasa && menunggu.length ? (
                  <div className="mt-3 rounded border border-amber-200 bg-amber-50/60 p-2.5">
                    <p className="text-[12px] font-semibold text-amber-900">
                      Status puasa <span className="text-red-600">*</span>
                      <span className="ml-1 font-normal">
                        (ada pemeriksaan yang butuh puasa: glukosa puasa / lipid)
                      </span>
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      {[
                        ["ya", "Puasa"],
                        ["tidak", "Tidak puasa"],
                      ].map(([v, l]) => (
                        <button
                          key={v}
                          type="button"
                          role="radio"
                          aria-checked={puasa.status === v}
                          onClick={() => setPuasa((p) => ({ ...p, status: v }))}
                          className={cn(
                            "rounded border px-2.5 py-1 text-[12px] font-semibold",
                            puasa.status === v
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-border bg-white hover:bg-muted"
                          )}
                        >
                          {l}
                        </button>
                      ))}
                      {/* Satu ketukan: langsung puasa + lama jamnya. */}
                      {puasa.status !== "tidak"
                        ? JAM_PUASA_CEPAT.map((j) => {
                            const dipilih = puasa.status === "ya" && Number(puasa.jam) === j;
                            return (
                              <button
                                key={j}
                                type="button"
                                aria-pressed={dipilih}
                                onClick={() => setPuasa({ status: "ya", jam: String(j) })}
                                className={cn(
                                  "rounded border px-2.5 py-1 text-[12px] font-semibold",
                                  dipilih
                                    ? "border-primary bg-primary/10 text-primary"
                                    : "border-border bg-white hover:bg-muted"
                                )}
                              >
                                {j} jam
                              </button>
                            );
                          })
                        : null}
                      {puasa.status === "ya" ? (
                        <label className="flex items-center gap-1.5 text-[12px]">
                          atau
                          <Input
                            className="h-8 w-[70px]"
                            inputMode="numeric"
                            value={puasa.jam}
                            onChange={(e) =>
                              setPuasa((p) => ({
                                ...p,
                                jam: e.target.value.replace(/\D/g, "").slice(0, 2),
                              }))
                            }
                            placeholder="…"
                            aria-label="Lama puasa (jam)"
                          />
                          jam
                        </label>
                      ) : null}
                      {puasa.status === "ya" && puasa.jam !== "" && Number(puasa.jam) < 8 ? (
                        <span className="text-[11px] font-semibold text-red-700">
                          Kurang dari 8 jam. Hasil glukosa puasa/lipid bisa tidak valid. Beri tahu
                          ATLM/dokter atau tunda sampel.
                        </span>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </Langkah>

              <div className="flex flex-wrap items-center gap-2 rounded border border-border bg-card p-3">
                <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
                  <span className="text-muted-foreground">Jam ambil:</span>
                  {[
                    [0, "Barusan"],
                    [5, "5 mnt lalu"],
                    [10, "10 mnt lalu"],
                    [15, "15 mnt lalu"],
                  ].map(([m, l]) => (
                    <button
                      key={m}
                      type="button"
                      role="radio"
                      aria-checked={menitLalu === m}
                      onClick={() => setMenitLalu(m)}
                      className={cn(
                        "rounded border px-2 py-0.5 text-[11.5px] font-semibold",
                        menitLalu === m
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-white hover:bg-muted"
                      )}
                    >
                      {l}
                    </button>
                  ))}
                  <span className="text-[11px] text-muted-foreground">
                    · Petugas: <b>{user?.full_name || user?.email}</b>
                  </span>
                </div>
                <Button
                  size="lg"
                  className="ml-auto h-auto min-h-12 w-full gap-2 whitespace-normal px-5 py-2 text-[14px] sm:w-auto"
                  disabled={saving || syarat.length > 0 || !menunggu.length}
                  onClick={() => simpan()}
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-5 w-5" />
                  )}
                  Selesai, identitas sudah dicocokkan
                  {menunggu.length ? ` (${jumlahAmbil} tabung)` : ""}
                </Button>
                {syarat.length ? (
                  <p className="w-full text-[11px] text-muted-foreground">
                    Belum bisa disimpan: {syarat.join(", ")}.
                  </p>
                ) : null}
              </div>
            </>
          )}
        </div>
      ) : null}

      <AlertDialog open={konfirmBayar} onOpenChange={setKonfirmBayar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Pasien belum bayar</AlertDialogTitle>
            <AlertDialogDescription>
              {hasil?.order?.nama_pasien || "Pasien ini"} belum melunasi tagihan. Sebaiknya arahkan
              ke kasir dulu. Tetap simpan sampling sekarang?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal, ke kasir dulu</AlertDialogCancel>
            <AlertDialogAction onClick={() => simpan(true)}>Tetap simpan</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {hasil ? (
        <ConsentForm
          open={sheetKonsen}
          onOpenChange={setSheetKonsen}
          order={hasil.order}
          consent={consent}
          specimens={menunggu.length ? menunggu : hasil.specimens}
          onSaved={() => muatConsent(hasil.order.id)}
        />
      ) : null}

      {hasil && consent ? (
        <PrintArea aktif={!!cetakKonsen} page="A4" onSelesai={() => setCetakKonsen(null)}>
          <ConsentPrint order={hasil.order} consent={consent} ttdUrl={cetakKonsen?.url || ""} />
        </PrintArea>
      ) : null}

      {hasil ? (
        <PrintArea aktif={!!cetak} page="50mm 25mm" onSelesai={() => setCetak(null)}>
          <LabelPrint order={hasil.order} specimens={cetak || []} semua={hasil.specimens} />
        </PrintArea>
      ) : null}
    </div>
  );
}
