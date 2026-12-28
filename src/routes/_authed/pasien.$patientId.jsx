import { useCallback, useEffect, useState } from "react";
import { alamatTinggal, domisiliBeda } from "@/lib/domisili";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, FolderHeart, Loader2, Pencil, Search } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { PatientSheet } from "@/components/pasien/PatientSheet";
import { RiwayatOrder } from "@/components/pasien/RiwayatOrder";
import { RiwayatLama } from "@/components/pasien/RiwayatLama";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import { daftarAktif } from "@/lib/lab-api";
import { useAuth } from "@/lib/AuthContext";
import { canLihatRekamMedis, canManageSatusehat, canRegister } from "@/lib/roles";
import { cariIhsFn } from "@/lib/server-fns";
import { formatTanggal } from "@/lib/format";
import { usiaTeks } from "@/lib/waktu";
import { labelJk, namaBersapaan } from "@/lib/pasien";

export const Route = createFileRoute("/_authed/pasien/$patientId")({
  component: PasienDetail,
  head: () => ({ meta: [{ title: "Detail Pasien · LIS Labkes Purwakarta" }] }),
});

function Baris({ label, value }) {
  return (
    <div className="flex gap-2 border-b border-border py-1 last:border-0">
      <span className="w-[92px] shrink-0 text-[11px] uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <span className="min-w-0 flex-1 text-[13px] font-medium">{value || "—"}</span>
    </div>
  );
}

function PasienDetail() {
  const { patientId } = Route.useParams();
  const { user } = useAuth();
  const boleh = canRegister(user);
  const bolehSatusehat = canManageSatusehat(user);
  const cariIhs = useServerFn(cariIhsFn);
  const [pasien, setPasien] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sheet, setSheet] = useState(false);
  const [cariBusy, setCariBusy] = useState(false);

  async function cariIdSatusehat() {
    setCariBusy(true);
    try {
      const hasil = await cariIhs({ data: { jenis: "patient", record_id: pasien.id } });
      if (hasil.ditemukan) {
        toast.success(`ID IHS ditemukan: ${hasil.ihs_id}`);
        muat();
      } else {
        toast.error(hasil.pesan || "ID IHS pasien tidak ditemukan");
      }
    } catch (err) {
      toast.error(err?.message || "Pencarian ID IHS gagal");
    } finally {
      setCariBusy(false);
    }
  }

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const p = await base44.entities.Patient.get(patientId).catch(() => null);
      setPasien(p);
      if (p) {
        setOrders(
          await daftarAktif(
            "Order",
            { patient_id: patientId },
            { sort: "-tgl_permintaan", limit: 100 }
          )
        );
      }
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    muat();
  }, [muat]);

  if (loading) {
    return <p className="text-[13px] text-muted-foreground">Memuat data pasien…</p>;
  }

  if (!pasien) {
    return (
      <div>
        <Link to="/pasien" className="text-[12px] text-muted-foreground hover:underline">
          ← Data pasien
        </Link>
        <p className="mt-3 rounded border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
          Data pasien tidak ditemukan atau sudah ditandai terhapus.
        </p>
      </div>
    );
  }

  return (
    <div>
      <Link
        to="/pasien"
        className="mb-2 inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:underline"
      >
        <ArrowLeft className="h-3 w-3" />
        Data pasien
      </Link>

      <PageHeader
        title={namaBersapaan(pasien)}
        description={`${pasien.no_rm} · ${usiaTeks(pasien.tgl_lahir)} · ${labelJk(
          pasien.jenis_kelamin
        )}`}
        actions={
          <div className="flex items-center gap-2">
            {canLihatRekamMedis(user) ? (
              <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 text-[12px]">
                <Link to="/rekam-medis/$patientId" params={{ patientId }}>
                  <FolderHeart className="h-3.5 w-3.5" />
                  Rekam medis
                </Link>
              </Button>
            ) : null}
            {boleh ? (
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 text-[12px]"
                onClick={() => setSheet(true)}
              >
                <Pencil className="h-3.5 w-3.5" />
                Ubah data
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="grid gap-3 lg:grid-cols-[320px_1fr]">
        <div className="rounded border border-border bg-card px-3 py-2">
          <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
            Identitas
          </p>
          <Baris label="No. RM" value={<span className="tnum">{pasien.no_rm}</span>} />
          <Baris label="NIK" value={<span className="tnum">{pasien.nik}</span>} />
          <Baris label="Lahir" value={formatTanggal(pasien.tgl_lahir)} />
          <Baris label="Usia" value={usiaTeks(pasien.tgl_lahir)} />
          <Baris label="Kelamin" value={labelJk(pasien.jenis_kelamin)} />
          <Baris label="No. HP" value={<span className="tnum">{pasien.no_hp}</span>} />
          <Baris label={domisiliBeda(pasien) ? "Alamat KTP" : "Alamat"} value={pasien.alamat} />
          {domisiliBeda(pasien) ? (
            <Baris label="Domisili" value={alamatTinggal(pasien)} />
          ) : null}
          {bolehSatusehat ? (
            <div className="mt-2 border-t border-border pt-2">
              <p className="mb-1 text-[11px] uppercase tracking-wide text-muted-foreground">
                ID SATUSEHAT
              </p>
              {pasien.ihs_patient_id ? (
                <StatusBadge tone="green">IHS {pasien.ihs_patient_id}</StatusBadge>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1 text-[11px]"
                  disabled={cariBusy}
                  onClick={cariIdSatusehat}
                >
                  {cariBusy ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Search className="h-3 w-3" />
                  )}
                  Cari ID SATUSEHAT pasien
                </Button>
              )}
            </div>
          ) : null}
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[13px] font-bold">Riwayat order</p>
            <span className="text-[11px] text-muted-foreground">{orders.length} order</span>
          </div>
          <RiwayatOrder orders={orders} loading={false} />
          <RiwayatLama patientId={pasien.id} className="mt-4" />
        </div>
      </div>

      <PatientSheet
        open={sheet}
        onOpenChange={setSheet}
        patient={pasien}
        onSaved={() => muat()}
      />
    </div>
  );
}