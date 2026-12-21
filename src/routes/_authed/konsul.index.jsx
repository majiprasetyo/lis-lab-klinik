import { useCallback, useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { daftarAktif } from "@/lib/lab-api";
import { useAuth } from "@/lib/AuthContext";
import { canKonsul } from "@/lib/roles";
import { formatTanggalWaktu } from "@/lib/format";

export const Route = createFileRoute("/_authed/konsul/")({
  component: KonsulPage,
  head: () => ({ meta: [{ title: "Konsultasi Dokter · LIS Labkes Purwakarta" }] }),
});

function KonsulPage() {
  const { user } = useAuth();
  const boleh = canKonsul(user);
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      // Termasuk order lama yang baru dikirim kembali untuk pemeriksaan tambahan.
      const daftar = await daftarAktif(
        "Order",
        { status: "menunggu_konsul" },
        { sort: "tgl_permintaan", limit: 200 }
      );
      setRows(daftar);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  const columns = [
    {
      key: "no_lab",
      header: "No. lab",
      sortable: true,
      sortValue: (r) => r.no_lab,
      render: (r) => (
        <div className="space-y-0.5">
          <p className="tnum font-semibold">{r.no_lab}</p>
          {r.prioritas === "cito" ? <StatusBadge tone="red">CITO</StatusBadge> : null}
        </div>
      ),
    },
    {
      key: "nama_pasien",
      header: "Pasien",
      sortable: true,
      sortValue: (r) => r.nama_pasien,
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate font-semibold">{r.nama_pasien}</p>
          <p className="tnum truncate text-[11px] text-muted-foreground">
            {r.no_rm} · {r.usia_teks || "—"}
          </p>
        </div>
      ),
    },
    {
      key: "tgl_permintaan",
      header: "Waktu daftar",
      sortable: true,
      sortValue: (r) => r.tgl_permintaan,
      render: (r) => <span className="tnum">{formatTanggalWaktu(r.tgl_permintaan)}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: () => <StatusBadge tone="orange">Menunggu konsultasi</StatusBadge>,
    },
  ];

  if (!boleh) {
    return (
      <div>
        <PageHeader title="Konsultasi Dokter" />
        <p className="rounded border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
          Halaman ini hanya untuk dokter dan admin laboratorium.
        </p>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Konsultasi Dokter"
        description="Antrean pasien tanpa surat pengantar · urut waktu daftar (terlama di atas)"
      />

      <DataTable
        title="Antrean konsultasi"
        meta={`${rows.length} order menunggu konsultasi`}
        columns={columns}
        rows={rows}
        loading={loading}
        onRowClick={(r) => navigate({ to: "/konsul/$orderId", params: { orderId: r.id } })}
        exportName="antrean-konsul"
        emptyTitle="Tidak ada antrean konsultasi"
        emptyText="Belum ada order yang menunggu konsultasi dokter."
      />
    </div>
  );
}