import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Printer } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { PrintArea } from "@/components/common/PrintArea";
import { muatLogo } from "@/components/order/useCetakPermintaan";
import { KunjunganRm } from "@/components/rekam-medis/KunjunganRm";
import { RekamMedisCetak } from "@/components/rekam-medis/RekamMedisCetak";
import { TrenTes } from "@/components/rekam-medis/TrenTes";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/lib/AuthContext";
import { alamatTinggal } from "@/lib/domisili";
import { formatTanggal } from "@/lib/format";
import { daftarAktif } from "@/lib/lab-api";
import { labelJk, namaBersapaan } from "@/lib/pasien";
import { canLihatRekamMedis, isDokter } from "@/lib/roles";
import { rekamMedisFn } from "@/lib/server-fns";
import { tanggalJakarta, usiaTeks } from "@/lib/waktu";

export const Route = createFileRoute("/_authed/rekam-medis/$patientId")({
  component: HalamanRekamMedis,
  head: () => ({ meta: [{ title: "Rekam Medis · LIS Labkes Purwakarta" }] }),
});

const tahunDari = (k) => (k.waktu ? tanggalJakarta(new Date(k.waktu)).slice(0, 4) : "");

function HalamanRekamMedis() {
  const { patientId } = Route.useParams();
  // key: data & filter pasien sebelumnya tidak terbawa saat berpindah pasien.
  return <IsiRekamMedis key={patientId} patientId={patientId} />;
}

function IsiRekamMedis({ patientId }) {
  const { user } = useAuth();
  const boleh = canLihatRekamMedis(user);
  const muat = useServerFn(rekamMedisFn);
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState("");
  const [tahun, setTahun] = useState("");
  const [cetak, setCetak] = useState(null);
  const [siapkan, setSiapkan] = useState(false);

  useEffect(() => {
    if (!boleh) return undefined;
    let batal = false;
    muat({ data: { patient_id: patientId } })
      .then((r) => !batal && setData(r))
      .catch((err) => !batal && setGalat(err?.message || "Rekam medis gagal dimuat"));
    return () => {
      batal = true;
    };
  }, [boleh, muat, patientId]);

  const semua = data?.kunjungan;
  const tahunAda = useMemo(
    () => [...new Set((semua || []).map(tahunDari).filter(Boolean))],
    [semua]
  );
  const kunjungan = useMemo(
    () => (semua || []).filter((k) => !tahun || tahunDari(k) === tahun),
    [semua, tahun]
  );

  async function mulaiCetak() {
    setSiapkan(true);
    try {
      const [setting] = await daftarAktif("Setting", { kunci: "laboratorium" }, { limit: 1 }).catch(
        () => []
      );
      setCetak({
        pasien: data.pasien,
        kunjungan,
        periode: tahun || "semua",
        setting: setting || null,
        logoUrl: await muatLogo(setting?.logo),
        oleh: user?.petugas?.nama || user?.full_name || user?.email || "",
        waktu: new Date().toISOString(),
      });
    } finally {
      setSiapkan(false);
    }
  }

  const kembali = (
    <Link
      to="/rekam-medis"
      className="mb-2 inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:underline"
    >
      <ArrowLeft className="h-3 w-3" />
      Cari pasien lain
    </Link>
  );

  if (!boleh || galat || !data) {
    return (
      <div>
        {kembali}
        <p className="rounded border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
          {!boleh
            ? "Akun Anda tidak memiliki akses ke rekam medis."
            : galat || "Memuat rekam medis…"}
        </p>
      </div>
    );
  }

  const p = data.pasien;
  return (
    <div>
      {kembali}
      <PageHeader
        title={namaBersapaan(p)}
        description={[
          p.no_rm,
          `${formatTanggal(p.tgl_lahir)} (${usiaTeks(p.tgl_lahir)})`,
          labelJk(p.jenis_kelamin),
          alamatTinggal(p),
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm" className="h-8 text-[12px]">
              <Link to="/pasien/$patientId" params={{ patientId }}>
                Data pasien
              </Link>
            </Button>
            <Button
              size="sm"
              className="h-8 gap-1.5 text-[12px]"
              disabled={!kunjungan.length || siapkan || !!cetak}
              onClick={mulaiCetak}
            >
              <Printer className="h-3.5 w-3.5" />
              Cetak / PDF
            </Button>
          </div>
        }
      />

      <Tabs defaultValue="kunjungan">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <TabsList>
            <TabsTrigger value="kunjungan">Kunjungan ({kunjungan.length})</TabsTrigger>
            <TabsTrigger value="tren">Perkembangan tes</TabsTrigger>
          </TabsList>
          {tahunAda.length > 1 ? (
            <select
              value={tahun}
              onChange={(e) => setTahun(e.target.value)}
              aria-label="Tahun kunjungan"
              className="ml-auto h-8 rounded border border-border bg-white px-2 text-[12px]"
            >
              <option value="">Semua tahun</option>
              {tahunAda.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          ) : null}
        </div>

        <TabsContent value="kunjungan" className="mt-0 space-y-2">
          {kunjungan.length ? (
            kunjungan.map((k, i) => (
              <KunjunganRm key={k.id} k={k} terbuka={i < 3} bolehBukaOrder={!isDokter(user)} />
            ))
          ) : (
            <p className="rounded border border-dashed border-border px-3 py-6 text-center text-[12px] text-muted-foreground">
              Pasien ini belum punya kunjungan.
            </p>
          )}
        </TabsContent>
        <TabsContent value="tren" className="mt-0">
          <TrenTes kunjungan={kunjungan} />
        </TabsContent>
      </Tabs>

      <PrintArea aktif={!!cetak} page="A4" jenis="dokumen" onSelesai={() => setCetak(null)}>
        <RekamMedisCetak data={cetak} />
      </PrintArea>
    </div>
  );
}
