import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { FormBahanQc } from "@/components/qc/FormBahanQc";
import { useAuth } from "@/lib/AuthContext";
import { canInputQc, canManageMaster } from "@/lib/roles";
import { daftarAktif } from "@/lib/lab-api";
import { formatTanggal, statusMasaBerlaku } from "@/lib/format";
import { STATUS_LOT, metaLot } from "@/lib/qc";

export const Route = createFileRoute("/_authed/bahan-qc")({
  component: BahanQcPage,
  head: () => ({ meta: [{ title: "Bahan Kontrol QC · LIS Labkes Purwakarta" }] }),
});

function BahanQcPage() {
  const { user } = useAuth();
  const boleh = canInputQc(user);
  const bolehKunci = canManageMaster(user);

  const [bahan, setBahan] = useState([]);
  const [tests, setTests] = useState([]);
  const [runs, setRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(null);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const [b, t, r] = await Promise.all([
        daftarAktif("QcMaterial", {}, { sort: "test_kode", limit: 500 }),
        daftarAktif("Test", {}, { limit: 500 }),
        daftarAktif("QcRun", {}, { sort: "-waktu", limit: 2000 }),
      ]);
      setBahan(b);
      setTests(t);
      setRuns(r);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  const petaTest = useMemo(() => new Map(tests.map((t) => [t.kode, t])), [tests]);

  const jumlahRun = useMemo(() => {
    const m = new Map();
    runs.forEach((r) => m.set(r.qc_material_id, (m.get(r.qc_material_id) || 0) + 1));
    return m;
  }, [runs]);

  const tampil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    return bahan.filter((b) => {
      if (filter !== "all" && b.status_lot !== filter) return false;
      if (!kata) return true;
      return [b.nama_bahan, b.lot, b.alat, b.test_kode, petaTest.get(b.test_kode)?.nama]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(kata));
    });
  }, [bahan, filter, q, petaTest]);

  const kedaluwarsa = useCallback(
    (b) => ["kedaluwarsa", "segera"].includes(statusMasaBerlaku(b.tgl_kedaluwarsa).level),
    []
  );

  const filters = [
    { key: "all", label: "Semua", count: bahan.length },
    ...STATUS_LOT.map((s) => ({
      key: s.value,
      label: s.label,
      count: bahan.filter((b) => b.status_lot === s.value).length,
    })),
  ];

  const columns = [
    {
      key: "nama_bahan",
      header: "Bahan kontrol",
      sortable: true,
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-foreground">{r.nama_bahan}</p>
          <p className="truncate text-[11px] text-muted-foreground">
            {r.produsen || "—"} · lot {r.lot}
          </p>
        </div>
      ),
    },
    {
      key: "test_kode",
      header: "Pemeriksaan",
      sortable: true,
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate">{petaTest.get(r.test_kode)?.nama || r.test_kode}</p>
          <p className="truncate text-[11px] text-muted-foreground">{r.alat || "—"}</p>
        </div>
      ),
    },
    {
      key: "level",
      header: "Level",
      align: "center",
      render: (r) => <StatusBadge tone="blue">L{r.level}</StatusBadge>,
    },
    {
      key: "tgl_kedaluwarsa",
      header: "ED",
      sortable: true,
      render: (r) => (r.tgl_kedaluwarsa ? formatTanggal(r.tgl_kedaluwarsa) : "—"),
    },
    {
      key: "mean_target",
      header: "Target",
      align: "right",
      numeric: true,
      render: (r) => `${r.mean_target ?? "—"} ± ${r.sd_target ?? "—"}`,
    },
    {
      key: "mean_lab",
      header: "Lab",
      align: "right",
      numeric: true,
      render: (r) =>
        r.mean_lab !== null && r.mean_lab !== undefined
          ? `${r.mean_lab} ± ${r.sd_lab ?? "—"}`
          : "—",
    },
    {
      key: "run",
      header: "Run",
      align: "right",
      numeric: true,
      sortValue: (r) => jumlahRun.get(r.id) || 0,
      sortable: true,
      render: (r) => {
        const n = jumlahRun.get(r.id) || 0;
        if (r.status_lot !== "baseline") return <span className="tnum">{n}</span>;
        return (
          <span className={n >= 20 ? "tnum font-bold text-emerald-700" : "tnum"}>{n}/20</span>
        );
      },
    },
    {
      key: "status_lot",
      header: "Status",
      sortable: true,
      render: (r) => {
        const meta = metaLot(r.status_lot);
        return <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>;
      },
    },
  ];

  return (
    <div>
      <PageHeader
        title="Bahan Kontrol QC"
        description="Lot baru berstatus baseline; setelah 20 run dapat dikunci menjadi aktif oleh peran mutu"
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
              Tambah bahan
            </Button>
          ) : null
        }
      />

      <DataTable
        title="Daftar bahan kontrol"
        meta={`${bahan.length} bahan · ${bahan.filter((b) => b.status_lot === "baseline").length} baseline`}
        filters={filters}
        activeFilter={filter}
        onFilterChange={setFilter}
        search={q}
        onSearchChange={setQ}
        searchPlaceholder="Cari bahan, lot, alat…"
        columns={columns}
        rows={tampil}
        loading={loading}
        rowWarning={kedaluwarsa}
        onRowClick={
          boleh
            ? (row) => {
                setEdit(row);
                setOpen(true);
              }
            : undefined
        }
        exportName="bahan-kontrol-qc"
        emptyTitle="Belum ada bahan kontrol"
        emptyText="Tambahkan bahan kontrol beserta mean/SD target dari insert."
      />

      <FormBahanQc
        open={open}
        onOpenChange={setOpen}
        bahan={edit}
        tests={tests.filter((t) => t.tipe_hasil !== "kualitatif")}
        jumlahRun={edit ? jumlahRun.get(edit.id) || 0 : 0}
        bolehKunci={bolehKunci}
        onSaved={muat}
      />
    </div>
  );
}