import { useCallback, useEffect, useState } from "react";
import { alamatTinggal } from "@/lib/domisili";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { PatientSheet } from "@/components/pasien/PatientSheet";
import { SeragamkanDialog } from "@/components/pasien/SeragamkanDialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { canRegister, isAdmin } from "@/lib/roles";
import { daftarAktif } from "@/lib/lab-api";
import { formatTanggal } from "@/lib/format";
import { usiaTeks } from "@/lib/waktu";
import { labelJk, namaBersapaan } from "@/lib/pasien";

export const Route = createFileRoute("/_authed/pasien/")({
  component: PasienPage,
  head: () => ({ meta: [{ title: "Data Pasien · LIS Labkes Purwakarta" }] }),
});

function PasienPage() {
  const { user } = useAuth();
  const boleh = canRegister(user);
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [sheet, setSheet] = useState(false);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await daftarAktif("Patient", {}, { sort: "nama", limit: 500 }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  const columns = [
    {
      key: "no_rm",
      header: "No. RM",
      sortable: true,
      sortValue: (r) => r.no_rm,
      render: (r) => <span className="tnum font-semibold">{r.no_rm || "—"}</span>,
    },
    {
      key: "nama",
      header: "Pasien",
      sortable: true,
      sortValue: (r) => r.nama,
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-foreground">{namaBersapaan(r)}</p>
          <p className="tnum truncate text-[11px] text-muted-foreground">NIK {r.nik || "—"}</p>
        </div>
      ),
    },
    {
      key: "tgl_lahir",
      header: "Lahir / usia",
      sortable: true,
      sortValue: (r) => r.tgl_lahir,
      render: (r) => (
        <div>
          <p className="tnum">{formatTanggal(r.tgl_lahir)}</p>
          <p className="text-[11px] text-muted-foreground">{usiaTeks(r.tgl_lahir)}</p>
        </div>
      ),
    },
    {
      key: "jenis_kelamin",
      header: "JK",
      width: 70,
      render: (r) => labelJk(r.jenis_kelamin),
    },
    { key: "no_hp", header: "No. HP", render: (r) => <span className="tnum">{r.no_hp || "—"}</span> },
    {
      key: "alamat",
      header: "Alamat",
      render: (r) => <span className="block max-w-[260px] truncate">{alamatTinggal(r) || "—"}</span>,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Data Pasien"
        description="Rekam medis pasien laboratorium · nomor RM dibuat otomatis"
        actions={
          boleh || isAdmin(user) ? (
            <div className="flex items-center gap-2">
              {isAdmin(user) ? <SeragamkanDialog onDone={muat} /> : null}
              {boleh ? (
                <Button
                  size="sm"
                  className="h-8 gap-1.5 text-[12px]"
                  onClick={() => setSheet(true)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah pasien
                </Button>
              ) : null}
            </div>
          ) : null
        }
      />

      <DataTable
        title="Daftar pasien"
        meta={`${rows.length} pasien terdaftar`}
        search={q}
        onSearchChange={setQ}
        searchPlaceholder="Cari nama, NIK, no. RM…"
        columns={columns}
        rows={rows}
        loading={loading}
        onRowClick={(r) => navigate({ to: "/pasien/$patientId", params: { patientId: r.id } })}
        exportName="data-pasien"
        emptyTitle="Belum ada pasien"
        emptyText="Daftarkan pasien melalui pendaftaran atau tombol tambah pasien."
      />

      <PatientSheet
        open={sheet}
        onOpenChange={setSheet}
        patient={null}
        onSaved={() => muat()}
        onPick={(p) => navigate({ to: "/pasien/$patientId", params: { patientId: p.id } })}
      />
    </div>
  );
}