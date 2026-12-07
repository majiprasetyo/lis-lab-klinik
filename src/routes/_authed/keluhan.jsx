import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { FormKeluhan } from "@/components/mutu/FormKeluhan";
import { daftarAktif } from "@/lib/lab-api";
import { useAuth } from "@/lib/AuthContext";
import { canManageMaster } from "@/lib/roles";
import { SALURAN_KELUHAN, STATUS_KELUHAN, SUMBER_KELUHAN, labelDari } from "@/lib/mutu";
import { formatTanggal } from "@/lib/format";

export const Route = createFileRoute("/_authed/keluhan")({
  component: KeluhanPage,
  head: () => ({ meta: [{ title: "Keluhan Pelanggan · LIS Labkes Purwakarta" }] }),
});

const TONE = { baru: "red", diproses: "yellow", selesai: "green" };

function KeluhanPage() {
  const { user } = useAuth();
  const boleh = canManageMaster(user);

  const [rows, setRows] = useState([]);
  const [tindakan, setTindakan] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(null);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const [keluhan, tindakanRows] = await Promise.all([
        daftarAktif("Complaint", {}, { sort: "-tanggal", limit: 500 }),
        daftarAktif("CorrectiveAction", {}, { sort: "-tanggal", limit: 300 }),
      ]);
      setRows(keluhan);
      setTindakan(tindakanRows);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  const tampil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter !== "all" && r.status !== filter) return false;
      if (!kata) return true;
      return [r.isi_keluhan, r.kategori, r.tindak_lanjut, r.ditangani_oleh]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(kata));
    });
  }, [rows, filter, q]);

  const columns = [
    {
      key: "tanggal",
      header: "Tanggal",
      sortable: true,
      width: 100,
      render: (r) => <span className="tnum">{formatTanggal(r.tanggal)}</span>,
    },
    {
      key: "sumber",
      header: "Sumber / saluran",
      sortable: true,
      width: 130,
      render: (r) => (
        <div className="min-w-0">
          <p className="text-[11px] font-semibold">{labelDari(SUMBER_KELUHAN, r.sumber)}</p>
          <p className="text-[11px] text-muted-foreground">
            {labelDari(SALURAN_KELUHAN, r.saluran)}
          </p>
        </div>
      ),
    },
    {
      key: "isi_keluhan",
      header: "Keluhan & tindak lanjut",
      render: (r) => (
        <div className="min-w-0">
          <p className="line-clamp-2 font-medium text-foreground">{r.isi_keluhan || "—"}</p>
          <p className="line-clamp-1 text-[11px] text-muted-foreground">
            {r.tindak_lanjut || "Belum ada tindak lanjut"}
          </p>
        </div>
      ),
    },
    {
      key: "kategori",
      header: "Kategori",
      render: (r) => <span className="text-[11px]">{r.kategori || "—"}</span>,
    },
    {
      key: "corrective_action_judul",
      header: "Tindakan perbaikan",
      render: (r) => (
        <span className="line-clamp-2 text-[11px] text-muted-foreground">
          {r.corrective_action_judul || "—"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      width: 100,
      render: (r) => (
        <StatusBadge tone={TONE[r.status] || "gray"}>
          {labelDari(STATUS_KELUHAN, r.status)}
        </StatusBadge>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Keluhan Pelanggan"
        description="Pencatatan keluhan pasien, pengirim, dan instansi beserta tindak lanjutnya (TKK 3.1)"
        actions={
          boleh ? (
            <Button
              size="sm"
              className="h-8 gap-1.5 text-[12px]"
              onClick={() => {
                setEdit(null);
                setOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Catat keluhan
            </Button>
          ) : null
        }
      />

      <DataTable
        title="Daftar keluhan"
        meta={`${rows.length} keluhan · ${rows.filter((r) => r.status !== "selesai").length} belum selesai`}
        filters={[
          { key: "all", label: "Semua", count: rows.length },
          { key: "baru", label: "Baru", count: rows.filter((r) => r.status === "baru").length },
          {
            key: "diproses",
            label: "Diproses",
            count: rows.filter((r) => r.status === "diproses").length,
          },
          {
            key: "selesai",
            label: "Selesai",
            count: rows.filter((r) => r.status === "selesai").length,
          },
        ]}
        activeFilter={filter}
        onFilterChange={setFilter}
        search={q}
        onSearchChange={setQ}
        searchPlaceholder="Cari isi keluhan atau tindak lanjut…"
        columns={columns}
        rows={tampil}
        loading={loading}
        rowDanger={(r) => r.status === "baru"}
        onRowClick={(row) => {
          if (!boleh) return;
          setEdit(row);
          setOpen(true);
        }}
        exportName="keluhan-pelanggan"
        emptyTitle="Belum ada keluhan tercatat"
        emptyText="Catat keluhan yang diterima melalui loket, telepon, WhatsApp, kotak saran, atau SKM."
      />

      <FormKeluhan
        open={open}
        onOpenChange={setOpen}
        keluhan={edit}
        tindakan={tindakan}
        onSaved={muat}
      />
    </div>
  );
}