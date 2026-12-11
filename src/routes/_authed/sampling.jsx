import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, FileSignature, Loader2, ScanLine } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { IdentitasPasien } from "@/components/specimen/IdentitasPasien";
import { RingkasOrder } from "@/components/specimen/RingkasOrder";
import { CekIdentitas } from "@/components/specimen/CekIdentitas";
import { DaftarMenungguSampling } from "@/components/specimen/DaftarMenungguSampling";
import { ConsentForm } from "@/components/order/ConsentForm";
import { daftarAktif } from "@/lib/lab-api";
import { formatTanggalWaktu } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/common/Field";
import { useAuth } from "@/lib/AuthContext";
import { canHandleSpecimen } from "@/lib/roles";
import { metaSpesimen } from "@/lib/spesimen";
import { cariOrderDariKode } from "@/lib/spesimen-scan";
import { simpanSamplingFn } from "@/lib/server-fns";
import { LOKASI_DEFAULT } from "@/lib/quicktext";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/sampling")({
  component: SamplingPage,
  head: () => ({ meta: [{ title: "Sampling Spesimen · LIS Labkes Purwakarta" }] }),
});

function SamplingPage() {
  const { user } = useAuth();
  const boleh = canHandleSpecimen(user);
  const kirimSampling = useServerFn(simpanSamplingFn);

  const [kode, setKode] = useState("");
  const [cari, setCari] = useState(false);
  const [pesan, setPesan] = useState("");
  const [hasil, setHasil] = useState(null);
  const [identitas, setIdentitas] = useState([]);
  const [lokasi, setLokasi] = useState("");
  const [volume, setVolume] = useState({});
  const [saving, setSaving] = useState(false);
  const [segarkan, setSegarkan] = useState(0);
  const [consent, setConsent] = useState(null);
  const [sheetKonsen, setSheetKonsen] = useState(false);

  async function muatConsent(orderId) {
    const c = await daftarAktif("Consent", { order_id: orderId }, { limit: 1 }).catch(() => []);
    setConsent(c[0] || null);
  }

  function terapkan(res) {
    setHasil(res);
    setConsent(null);
    muatConsent(res.order.id);
    setIdentitas([]);
    setLokasi(res.order.lokasi_pengambilan || LOKASI_DEFAULT);
    setVolume(Object.fromEntries(res.specimens.map((s) => [s.id, s.volume || ""])));
  }

  async function cariKode(e) {
    e.preventDefault();
    if (!kode.trim()) return;
    setCari(true);
    setPesan("");
    try {
      const res = await cariOrderDariKode(kode);
      if (!res) {
        setHasil(null);
        setPesan(`Barcode / no. lab "${kode.trim()}" tidak ditemukan.`);
        return;
      }
      terapkan(res);
    } catch (err) {
      toast.error(err?.message || "Gagal mencari order");
    } finally {
      setCari(false);
    }
  }

  async function pilihDariDaftar(order) {
    setCari(true);
    setPesan("");
    try {
      const res = await cariOrderDariKode(order.no_lab);
      if (!res) {
        toast.error("Order tidak ditemukan — segarkan daftar");
        return;
      }
      terapkan(res);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      toast.error(err?.message || "Gagal membuka order");
    } finally {
      setCari(false);
    }
  }

  function kembali() {
    setHasil(null);
    setKode("");
    setSegarkan((n) => n + 1);
  }

  const menunggu = hasil ? hasil.specimens.filter((s) => s.status === "menunggu_sampling") : [];

  async function simpan() {
    if (!consent) {
      toast.error("Isi persetujuan tindakan dulu sebelum sampling");
      return;
    }
    if (identitas.length !== 2) {
      toast.error("Centang tepat 2 identitas yang sudah dicocokkan dengan pasien");
      return;
    }
    setSaving(true);
    try {
      const res = await kirimSampling({
        data: {
          order_id: hasil.order.id,
          identitas_dicek: identitas,
          lokasi_ambil: lokasi,
          volume,
        },
      });
      toast.success(
        `Sampling tersimpan untuk ${res.jumlah} spesimen — ${hasil.order.nama_pasien || ""}`
      );
      // Lanjut ke pasien berikutnya.
      kembali();
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan sampling");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Sampling Spesimen"
        description="Pindai barcode spesimen atau ketik no. lab, cocokkan identitas, lalu simpan sampling"
      />

      <form
        onSubmit={cariKode}
        className="mb-3 flex flex-wrap items-end gap-2 rounded border border-border bg-card p-2"
      >
        <Field label="Barcode / no. lab" className="min-w-[240px] flex-1">
          <Input
            autoFocus
            value={kode}
            onChange={(e) => setKode(e.target.value)}
            placeholder="Pindai atau ketik LK-261130-0001-DAR"
            className="h-11 font-mono text-[15px] uppercase"
          />
        </Field>
        <Button type="submit" className="h-11 gap-1.5" disabled={cari}>
          {cari ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanLine className="h-4 w-4" />}
          Cari order
        </Button>
      </form>

      {pesan ? (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-700">
          {pesan}
        </p>
      ) : null}

      {!hasil ? (
        <DaftarMenungguSampling onPilih={pilihDariDaftar} segarkanKunci={segarkan} />
      ) : null}

      {hasil ? (
        <div className="space-y-3">
          <Button variant="outline" size="sm" className="gap-1.5" onClick={kembali}>
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke daftar menunggu
          </Button>
          <IdentitasPasien order={hasil.order} patient={hasil.patient} />
          <RingkasOrder order={hasil.order} />

          <Panel
            title={`Spesimen order · ${hasil.specimens.length}`}
            description={
              menunggu.length
                ? `${menunggu.length} spesimen menunggu sampling`
                : "Semua spesimen order ini sudah diambil"
            }
          >
            {!hasil.specimens.length ? (
              <p className="text-[12px] text-muted-foreground">
                Order ini belum memiliki spesimen.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {hasil.specimens.map((sp) => {
                  const m = metaSpesimen(sp.status);
                  const fokus = hasil.fokus?.id === sp.id;
                  return (
                    <li
                      key={sp.id}
                      className={cn(
                        "flex flex-wrap items-center gap-2 rounded border px-2 py-1.5",
                        fokus ? "border-primary bg-accent/40" : "border-border"
                      )}
                    >
                      <span className="tnum text-[12px] font-semibold">{sp.barcode}</span>
                      <span className="text-[12px]">{sp.jenis_spesimen}</span>
                      <StatusBadge tone={m.tone}>{m.label}</StatusBadge>
                      {sp.waktu_ambil ? (
                        <span className="text-[11px] text-muted-foreground">
                          diambil oleh {sp.pengambil_email || "—"}
                        </span>
                      ) : null}
                      {boleh && sp.status === "menunggu_sampling" ? (
                        <label className="ml-auto flex items-center gap-1.5">
                          <span className="text-[11px] text-muted-foreground">Volume</span>
                          <Input
                            className="h-7 w-[110px] text-[12px]"
                            value={volume[sp.id] ?? ""}
                            onChange={(e) => setVolume((v) => ({ ...v, [sp.id]: e.target.value }))}
                            placeholder="3 mL"
                          />
                        </label>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          {boleh ? (
            <>
              <div
                className={
                  consent
                    ? "flex flex-wrap items-center gap-2 rounded border border-green-200 bg-green-50 px-3 py-2"
                    : "flex flex-wrap items-center gap-2 rounded border border-amber-300 bg-amber-50 px-3 py-2"
                }
              >
                {consent ? (
                  <CheckCircle2 className="h-4 w-4 text-green-700" />
                ) : (
                  <FileSignature className="h-4 w-4 text-amber-700" />
                )}
                <div className="min-w-0 flex-1 text-[12px]">
                  <p className="font-semibold">
                    {consent
                      ? "Persetujuan tindakan sudah ditandatangani"
                      : "Persetujuan tindakan belum diisi"}
                  </p>
                  <p className="text-muted-foreground">
                    {consent
                      ? `${consent.nama_penandatangan} (${consent.hubungan_dengan_pasien}) · ${formatTanggalWaktu(consent.waktu)}`
                      : "Jelaskan tindakan ke pasien, lalu minta tanda tangan sebelum sampel diambil."}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={consent ? "outline" : "default"}
                  className="gap-1.5"
                  onClick={() => setSheetKonsen(true)}
                >
                  <FileSignature className="h-3.5 w-3.5" />
                  {consent ? "Ubah" : "Isi persetujuan"}
                </Button>
              </div>

              <CekIdentitas value={identitas} onChange={setIdentitas} />

              <div className="flex flex-wrap items-end gap-2 rounded border border-border bg-card p-3">
                <Field label="Lokasi pengambilan" className="w-[240px]">
                  <Input
                    value={lokasi}
                    onChange={(e) => setLokasi(e.target.value)}
                    placeholder="Ruang sampling / poli"
                  />
                </Field>
                <Button
                  className="ml-auto gap-1.5"
                  disabled={saving || !consent || identitas.length !== 2 || !menunggu.length}
                  onClick={simpan}
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Simpan sampling
                </Button>
                {!consent || identitas.length !== 2 ? (
                  <p className="w-full text-[11px] text-muted-foreground">
                    Tombol aktif setelah persetujuan tindakan ditandatangani dan tepat 2 identitas
                    dicentang.
                  </p>
                ) : null}
              </div>
            </>
          ) : (
            <p className="rounded border border-border bg-muted px-3 py-2 text-[12px] text-muted-foreground">
              Peran Anda tidak berwenang menyimpan sampling.
            </p>
          )}
        </div>
      ) : null}

      {hasil ? (
        <ConsentForm
          open={sheetKonsen}
          onOpenChange={setSheetKonsen}
          order={hasil.order}
          consent={consent}
          onSaved={() => muatConsent(hasil.order.id)}
        />
      ) : null}
    </div>
  );
}
