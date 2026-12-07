import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, ArrowLeft, Download, Loader2, Lock, Printer } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Field, Select } from "@/components/common/Field";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PrintArea } from "@/components/common/PrintArea";
import { RekapKlaimTabel } from "@/components/kasir/RekapKlaimTabel";
import { RekapKlaimPerTes } from "@/components/kasir/RekapKlaimPerTes";
import { CetakKlaimBpjs } from "@/components/kasir/CetakKlaimBpjs";
import { DaftarKlaimTersimpan } from "@/components/kasir/DaftarKlaimTersimpan";
import { DialogUbahKlaim } from "@/components/kasir/DialogUbahKlaim";
import { DialogCetakDokumen } from "@/components/kasir/DialogCetakDokumen";
import { DokumenKlaimBpjs } from "@/components/kasir/DokumenKlaimBpjs";
import { useAuth } from "@/lib/AuthContext";
import { canKasir } from "@/lib/roles";
import { rekapKlaimBpjsFn, simpanKlaimBpjsFn } from "@/lib/server-fns";
import { formatTanggal, hariIniJakarta, rupiah } from "@/lib/format";
import { LABEL_LAYANAN_BPJS } from "@/lib/frekuensi-bpjs";
import { unduhExcelBagian } from "@/lib/unduh";
import { base44 } from "@/api/base44Client";

export const Route = createFileRoute("/_authed/kasir/klaim-bpjs")({
  component: KlaimBpjsPage,
  head: () => ({ meta: [{ title: "Rekap Klaim BPJS · LIS Labkes Purwakarta" }] }),
});

const BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const JENIS = [
  { value: "prolanis_prb", label: "Prolanis / PRB" },
  { value: "skrining", label: "Skrining" },
  { value: "semua", label: "Semua layanan" },
];

function KlaimBpjsPage() {
  const { user } = useAuth();
  const boleh = canKasir(user);
  const rekapFn = useServerFn(rekapKlaimBpjsFn);
  const simpanFn = useServerFn(simpanKlaimBpjsFn);

  const hariIni = hariIniJakarta();
  const tahunIni = Number(hariIni.slice(0, 4));
  const opsiTahun = useMemo(() => [tahunIni, tahunIni - 1, tahunIni - 2], [tahunIni]);

  const [bulan, setBulan] = useState(Number(hariIni.slice(5, 7)));
  const [tahun, setTahun] = useState(tahunIni);
  const [jenis, setJenis] = useState("prolanis_prb");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tersimpan, setTersimpan] = useState([]);
  const [logoUrl, setLogoUrl] = useState("");
  const [dialogCetak, setDialogCetak] = useState(false);
  const [cetak, setCetak] = useState(false);
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ubah, setUbah] = useState(null);
  const [dokumen, setDokumen] = useState(null);
  const [cetakDok, setCetakDok] = useState(null);

  const periode = `${tahun}-${String(bulan).padStart(2, "0")}`;
  const labelPeriode = `${BULAN[bulan - 1]} ${tahun}`;
  const ringkas = data?.ringkasan || {};

  const urutKuitansi = useMemo(() => {
    const tahunKlaim = String(dokumen?.periode || "").slice(0, 4);
    if (!tahunKlaim) return 1;
    return tersimpan.filter((k) => String(k.periode || "").startsWith(tahunKlaim)).length + 1;
  }, [tersimpan, dokumen]);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      setData(await rekapFn({ data: { periode, jenis_layanan: jenis } }));
    } catch (err) {
      toast.error(err?.message || "Gagal memuat rekap klaim BPJS.");
    } finally {
      setLoading(false);
    }
  }, [rekapFn, periode, jenis]);

  const muatTersimpan = useCallback(async () => {
    try {
      const res = await base44.entities.KlaimBpjs.filter(
        { is_deleted: { $ne: true } },
        { sort: "-created_date", limit: 60 }
      );
      setTersimpan(Array.isArray(res) ? res : res?.items || []);
    } catch (err) {
      toast.error(err?.message || "Gagal memuat rekap klaim tersimpan.");
    }
  }, []);

  useEffect(() => {
    if (boleh) muat();
  }, [boleh, muat]);

  useEffect(() => {
    if (boleh) muatTersimpan();
  }, [boleh, muatTersimpan]);

  useEffect(() => {
    let hidup = true;
    if (!data?.setting?.logo) {
      setLogoUrl("");
      return () => {
        hidup = false;
      };
    }
    base44.integrations.Core.CreateFileSignedUrl({ file_uri: data.setting.logo })
      .then((r) => hidup && setLogoUrl(r.signed_url))
      .catch(() => hidup && setLogoUrl(""));
    return () => {
      hidup = false;
    };
  }, [data?.setting?.logo]);

  function unduh() {
    if (!data) return;
    unduhExcelBagian(
      `klaim-bpjs-${periode}-${jenis}`,
      `Rekap Klaim BPJS Non Kapitasi ${labelPeriode}`,
      [
        {
          judul: "Rincian Pemeriksaan",
          kolom: [
            { key: "no", label: "No" },
            { key: "tanggal", label: "Tanggal" },
            { key: "no_lab", label: "No. lab" },
            { key: "nama_pasien", label: "Nama pasien" },
            { key: "no_kartu_bpjs", label: "No. kartu BPJS" },
            { key: "nik", label: "NIK" },
            { key: "jenis_layanan", label: "Jenis layanan" },
            { key: "test_nama", label: "Nama tes" },
            { key: "tarif", label: "Tarif BPJS" },
            { key: "status_frekuensi", label: "Status frekuensi" },
          ],
          baris: data.baris.map((b) => ({
            no: b.no,
            tanggal: formatTanggal(b.tanggal),
            no_lab: b.no_lab,
            nama_pasien: b.nama_pasien,
            no_kartu_bpjs: b.no_kartu_bpjs,
            nik: b.nik,
            jenis_layanan: LABEL_LAYANAN_BPJS[b.jenis_layanan] || "—",
            test_nama: b.test_nama,
            tarif: b.tarif,
            status_frekuensi:
              b.status_frekuensi === "lebih" ? "Melebihi frekuensi" : "OK",
          })),
        },
        {
          judul: "Rekap per Tes",
          kolom: [
            { key: "test_nama", label: "Nama tes" },
            { key: "jumlah", label: "Jumlah" },
            { key: "tarif", label: "Tarif" },
            { key: "subtotal", label: "Subtotal" },
          ],
          baris: [
            ...data.rekap.map((r) => ({
              test_nama: r.test_nama,
              jumlah: r.jumlah,
              tarif: r.tarif,
              subtotal: r.subtotal,
            })),
            {
              test_nama: "TOTAL KLAIM",
              jumlah: ringkas.pemeriksaan || 0,
              tarif: "",
              subtotal: ringkas.total || 0,
            },
          ],
        },
      ]
    );
  }

  async function kunci() {
    if (!data) return;
    setBusy(true);
    try {
      await simpanFn({
        data: {
          periode,
          jenis_layanan: jenis,
          jumlah_pasien: ringkas.pasien || 0,
          jumlah_pemeriksaan: ringkas.pemeriksaan || 0,
          total: ringkas.total || 0,
          rincian: data.baris,
          rekap: data.rekap,
        },
      });
      toast.success("Rekap klaim disimpan sebagai draf.");
      setKonfirmasi(false);
      await muatTersimpan();
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan rekap klaim.");
    } finally {
      setBusy(false);
    }
  }

  if (!boleh) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-border bg-card p-6 text-center">
        <p className="font-semibold">Rekap klaim BPJS hanya tersedia untuk admin dan kasir.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Rekap Klaim BPJS"
        description="Klaim non kapitasi laboratorium yang diajukan langsung ke BPJS Kesehatan KC Karawang."
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link to="/kasir">
                <ArrowLeft className="h-4 w-4" /> Kasir
              </Link>
            </Button>
            <Button size="sm" variant="outline" onClick={unduh} disabled={!data}>
              <Download className="h-3.5 w-3.5" /> Unduh Excel
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setDialogCetak(true)}
              disabled={!data}
            >
              <Printer className="h-3.5 w-3.5" /> Cetak
            </Button>
            <Button
              size="sm"
              onClick={() => setKonfirmasi(true)}
              disabled={loading || !data || (data.baris || []).length === 0}
            >
              <Lock className="h-3.5 w-3.5" /> Kunci rekap bulan ini
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-end gap-2">
        <Field label="Bulan pelayanan">
          <Select value={bulan} onChange={(e) => setBulan(Number(e.target.value))}>
            {BULAN.map((b, i) => (
              <option key={b} value={i + 1}>
                {b}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Tahun">
          <Select value={tahun} onChange={(e) => setTahun(Number(e.target.value))}>
            {opsiTahun.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Jenis layanan">
          <Select value={jenis} onChange={(e) => setJenis(e.target.value)}>
            {JENIS.map((j) => (
              <option key={j.value} value={j.value}>
                {j.label}
              </option>
            ))}
          </Select>
        </Field>
        <p className="pb-2 text-[11px] text-muted-foreground">
          Periode {labelPeriode} · dasar tanggal pelayanan (tgl_order)
        </p>
      </div>

      {ringkas.pcare_belum ? (
        <div className="flex items-start gap-2 rounded border border-yellow-300 bg-yellow-50 px-3 py-2 text-[12px] font-semibold text-yellow-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {ringkas.pcare_belum} order belum tercatat di PCare — tidak akan muncul di FPK.{" "}
            <Link
              to="/pcare-antrian"
              search={{ bulan, tahun }}
              className="underline underline-offset-2"
            >
              Buka Antrian Bridging PCare
            </Link>
          </span>
        </div>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-border bg-card px-3 py-2">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
            Jumlah pasien unik
          </p>
          <p className="tnum text-[15px] font-semibold">{ringkas.pasien || 0}</p>
        </div>
        <div className="rounded-lg border border-border bg-card px-3 py-2">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
            Jumlah pemeriksaan
          </p>
          <p className="tnum text-[15px] font-semibold">{ringkas.pemeriksaan || 0}</p>
        </div>
        <div className="rounded-lg border border-primary/40 bg-accent px-3 py-2">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Total klaim</p>
          <p className="tnum text-[15px] font-bold">Rp {rupiah(ringkas.total || 0)}</p>
        </div>
        <div className="rounded-lg border border-yellow-300 bg-yellow-50 px-3 py-2">
          <p className="text-[11px] uppercase tracking-wide text-yellow-800">
            Dikecualikan (melebihi frekuensi)
          </p>
          <p className="tnum text-[15px] font-semibold text-yellow-900">
            {ringkas.dikecualikan || 0} baris
          </p>
          <p className="tnum text-[10px] text-yellow-800">
            Rp {rupiah(ringkas.nilai_dikecualikan || 0)}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-lg border border-border bg-card py-10 text-[13px] text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Memuat rincian klaim…
        </div>
      ) : (
        <Tabs defaultValue="rincian">
          <TabsList>
            <TabsTrigger value="rincian">Rincian</TabsTrigger>
            <TabsTrigger value="rekap">Rekap per tes</TabsTrigger>
          </TabsList>
          <TabsContent value="rincian" className="mt-3">
            <RekapKlaimTabel baris={data?.baris || []} />
            <p className="mt-1.5 text-[11px] text-muted-foreground">
              Baris berwarna kuning melebihi frekuensi klaim — tetap ditampilkan, tidak dijumlahkan
              ke total.
            </p>
          </TabsContent>
          <TabsContent value="rekap" className="mt-3">
            <RekapKlaimPerTes
              rekap={data?.rekap || []}
              total={ringkas.total || 0}
              pemeriksaan={ringkas.pemeriksaan || 0}
            />
          </TabsContent>
        </Tabs>
      )}

      <div>
        <h2 className="mb-2 text-[13px] font-bold uppercase tracking-wide text-muted-foreground">
          Rekap tersimpan
        </h2>
        <DaftarKlaimTersimpan daftar={tersimpan} onUbah={setUbah} onCetak={setDokumen} />
      </div>

      <DialogUbahKlaim
        klaim={ubah}
        onOpenChange={(o) => !o && setUbah(null)}
        onSaved={muatTersimpan}
      />

      <DialogCetakDokumen
        klaim={dokumen}
        setting={data?.setting || {}}
        urut={urutKuitansi}
        onOpenChange={(o) => !o && setDokumen(null)}
        onSaved={muatTersimpan}
        onCetak={setCetakDok}
      />

      <PrintArea aktif={Boolean(cetakDok)} onSelesai={() => setCetakDok(null)} page="A4">
        <DokumenKlaimBpjs data={cetakDok} logoUrl={logoUrl} />
      </PrintArea>

      <Dialog open={konfirmasi} onOpenChange={setKonfirmasi}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Kunci rekap {labelPeriode}</DialogTitle>
            <DialogDescription>
              Rincian {ringkas.pemeriksaan || 0} pemeriksaan dengan total Rp{" "}
              {rupiah(ringkas.total || 0)} disimpan sebagai snapshot draf. Draf periode & jenis yang
              sama akan diperbarui.
            </DialogDescription>
          </DialogHeader>
          {ringkas.pcare_belum ? (
            <p className="rounded border border-yellow-300 bg-yellow-50 px-2.5 py-2 text-[11px] text-yellow-900">
              {ringkas.pcare_belum} order pada periode ini belum tercatat di PCare — rekap tetap
              boleh disimpan, tetapi order tersebut tidak akan muncul di FPK.
            </p>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setKonfirmasi(false)}>
              Batal
            </Button>
            <Button onClick={kunci} disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
              Simpan rekap
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialogCetak} onOpenChange={setDialogCetak}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Cetak rekap klaim {labelPeriode}</DialogTitle>
            <DialogDescription>
              Pratinjau A4 dengan kop laboratorium dari Pengaturan.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => setCetak(true)} disabled={!data}>
              <Printer className="h-4 w-4" /> Cetak
            </Button>
          </div>
          <div className="max-h-[65vh] overflow-auto rounded border border-border bg-slate-100 p-3">
            <div className="mx-auto w-fit bg-white shadow">
              <CetakKlaimBpjs
                data={data}
                labelPeriode={labelPeriode}
                logoUrl={logoUrl}
                setting={data?.setting}
              />
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <PrintArea aktif={cetak} onSelesai={() => setCetak(false)} page="A4">
        <CetakKlaimBpjs
          data={data}
          labelPeriode={labelPeriode}
          logoUrl={logoUrl}
          setting={data?.setting}
        />
      </PrintArea>
    </div>
  );
}