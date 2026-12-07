import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { FormVerifikasi } from "@/components/verifikasi/FormVerifikasi";
import { useAuth } from "@/lib/AuthContext";
import { canInputQc } from "@/lib/roles";
import { daftarAktif } from "@/lib/lab-api";
import { formatTanggal } from "@/lib/format";

export const Route = createFileRoute("/_authed/verifikasi-metode")({
  component: VerifikasiPage,
  head: () => ({ meta: [{ title: "Verifikasi Metode · LIS Labkes Purwakarta" }] }),
});

function VerifikasiPage() {
  const { user } = useAuth();
  const boleh = canInputQc(user);

  const [rows, setRows] = useState([]);
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const [v, t] = await Promise.all([
        daftarAktif("MethodVerification", {}, { sort: "-tanggal", limit: 300 }),
        daftarAktif("Test", {}, { limit: 500 }),
      ]);
      setRows(v);
      setTests(t);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  const petaTest = useMemo(() => new Map(tests.map((t) => [t.kode, t])), [tests]);

  const tampil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter !== "all" && r.kesimpulan !== filter) return false;
      if (!kata) return true;
      return [r.alat, r.test_kode, petaTest.get(r.test_kode)?.nama]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(kata));
    });
  }, [rows, filter, q, petaTest]);

  const filters = [
    { key: "all", label: "Semua", count: rows.length },
    { key: "lulus", label: "Lulus", count: rows.filter((r) => r.kesimpulan === "lulus").length },
    {
      key: "tidak_lulus",
      label: "Tidak lulus",
      count: rows.filter((r) => r.kesimpulan === "tidak_lulus").length,
    },
  ];

  const columns = [
    {
      key: "tanggal",
      header: "Tanggal",
      sortable: true,
      width: 100,
      render: (r) => <span className="tnum">{formatTanggal(r.tanggal)}</span>,
    },
    {
      key: "test_kode",
      header: "Pemeriksaan",
      sortable: true,
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium">{petaTest.get(r.test_kode)?.nama || r.test_kode}</p>
          <p className="truncate text-[11px] text-muted-foreground">{r.alat || "—"}</p>
        </div>
      ),
    },
    {
      key: "cv_hasil",
      header: "CV %",
      align: "right",
      numeric: true,
      sortable: true,
      render: (r) => (
        <span className={r.cv_hasil > r.cv_target ? "font-bold text-red-700" : ""}>
          {r.cv_hasil ?? "—"} / {r.cv_target ?? "—"}
        </span>
      ),
    },
    {
      key: "bias_hasil",
      header: "Bias %",
      align: "right",
      numeric: true,
      sortable: true,
      render: (r) => (
        <span className={Math.abs(r.bias_hasil) > r.bias_target ? "font-bold text-red-700" : ""}>
          {r.bias_hasil ?? "—"} / {r.bias_target ?? "—"}
        </span>
      ),
    },
    {
      key: "rentang_terverifikasi",
      header: "Rentang",
      render: (r) => r.rentang_terverifikasi || "—",
    },
    {
      key: "kesimpulan",
      header: "Kesimpulan",
      sortable: true,
      render: (r) => (
        <StatusBadge tone={r.kesimpulan === "lulus" ? "green" : "red"}>
          {r.kesimpulan === "lulus" ? "Lulus" : "Tidak lulus"}
        </StatusBadge>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Verifikasi Metode"
        description="PM 1.3 — CV% presisi dan bias% akurasi dihitung otomatis dari data mentah"
        actions={
          boleh ? (
            <Button size="sm" className="h-8 gap-1.5 text-[12px]" onClick={() => setOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Tambah verifikasi
            </Button>
          ) : null
        }
      />

      <DataTable
        title="Daftar verifikasi metode"
        meta={`${rows.length} catatan · ${rows.filter((r) => r.kesimpulan === "lulus").length} lulus`}
        filters={filters}
        activeFilter={filter}
        onFilterChange={setFilter}
        search={q}
        onSearchChange={setQ}
        searchPlaceholder="Cari pemeriksaan atau alat…"
        columns={columns}
        rows={tampil}
        loading={loading}
        exportName="verifikasi-metode"
        emptyTitle="Belum ada verifikasi metode"
        emptyText="Verifikasi diperlukan sebelum metode baru dipakai untuk pemeriksaan pasien."
      />

      <FormVerifikasi
        open={open}
        onOpenChange={setOpen}
        tests={tests.filter((t) => t.tipe_hasil !== "kualitatif")}
        onSaved={muat}
      />
    </div>
  );
}