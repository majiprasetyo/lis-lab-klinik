import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { InstrumentSheet } from "@/components/fasilitas/InstrumentSheet";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { daftarAktif } from "@/lib/lab-api";
import { canInputQc } from "@/lib/roles";
import { formatTanggal, sisaHari } from "@/lib/format";
import { alatBermasalah, jadwalPerAlat, metaStatusAlat, teksJadwal } from "@/lib/alat";

export const Route = createFileRoute("/_authed/alat/")({
  component: DaftarAlatPage,
  head: () => ({ meta: [{ title: "Daftar Alat · LIS Labkes Purwakarta" }] }),
});

function DaftarAlatPage() {
  const { user } = useAuth();
  const boleh = canInputQc(user);
  const [rows, setRows] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const [alat, log] = await Promise.all([
        daftarAktif("Instrument", {}, { sort: "nama_alat", limit: 500 }),
        daftarAktif("InstrumentLog", {}, { sort: "-tanggal", limit: 2000 }),
      ]);
      setRows(alat);
      setLogs(log);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  const jadwal = useMemo(() => jadwalPerAlat(logs), [logs]);

  const perlu = useMemo(
    () => rows.filter((r) => alatBermasalah(r, jadwal.get(r.id)?.jadwal)).length,
    [rows, jadwal]
  );

  const tampil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "perlu" && !alatBermasalah(r, jadwal.get(r.id)?.jadwal)) return false;
      if (filter === "aktif" && r.status !== "aktif") return false;
      if (filter === "rusak" && r.status !== "rusak") return false;
      if (!kata) return true;
      return [r.nama_alat, r.merek, r.tipe, r.no_seri, r.lokasi, r.bagian]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(kata));
    });
  }, [rows, filter, q, jadwal]);

  const columns = [
    {
      key: "nama_alat",
      header: "Alat",
      sortable: true,
      sortValue: (r) => r.nama_alat,
      render: (r) => (
        <div className="min-w-0">
          <Link
            to="/alat/$instrumentId"
            params={{ instrumentId: r.id }}
            className="block truncate font-semibold text-foreground hover:underline"
          >
            {r.nama_alat}
          </Link>
          <p className="truncate text-[11px] text-muted-foreground">
            {[r.merek, r.tipe].filter(Boolean).join(" · ") || "—"}
          </p>
        </div>
      ),
    },
    { key: "no_seri", header: "No. seri", render: (r) => r.no_seri || "—" },
    {
      key: "lokasi",
      header: "Lokasi / bagian",
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate">{r.lokasi || "—"}</p>
          <p className="truncate text-[11px] text-muted-foreground">{r.bagian || "—"}</p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => {
        const m = metaStatusAlat(r.status);
        return <StatusBadge tone={m.tone}>{m.label}</StatusBadge>;
      },
    },
    {
      key: "jadwal",
      header: "Jadwal berikutnya",
      sortable: true,
      sortValue: (r) => jadwal.get(r.id)?.jadwal || "",
      render: (r) => {
        const j = jadwal.get(r.id);
        if (!j) return <span className="text-[11px] text-muted-foreground">—</span>;
        const sisa = sisaHari(j.jadwal);
        const lewat = sisa !== null && sisa < 0;
        return (
          <div className="space-y-0.5">
            <p className="tnum text-[12px]">{formatTanggal(j.jadwal)}</p>
            <span
              className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                lewat
                  ? "border-red-200 bg-red-100 text-red-700"
                  : sisa !== null && sisa <= 30
                    ? "border-yellow-300 bg-yellow-100 text-yellow-800"
                    : "border-slate-200 bg-slate-100 text-slate-600"
              }`}
            >
              {teksJadwal(sisa)}
            </span>
          </div>
        );
      },
    },
  ];

  return (
    <div>
      <PageHeader
        title="Daftar Alat"
        description="Inventaris alat laboratorium, status, dan jadwal kalibrasi/pemeliharaan"
        actions={
          boleh ? (
            <Button
              size="sm"
              className="h-8 gap-1.5 text-[12px]"
              onClick={() => setOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah alat
            </Button>
          ) : null
        }
      />

      <DataTable
        title="Inventaris alat"
        meta={`${rows.length} alat · ${perlu} perlu perhatian`}
        filters={[
          { key: "all", label: "Semua", count: rows.length },
          { key: "aktif", label: "Aktif", count: rows.filter((r) => r.status === "aktif").length },
          { key: "rusak", label: "Rusak", count: rows.filter((r) => r.status === "rusak").length },
          { key: "perlu", label: "Perlu perhatian", count: perlu },
        ]}
        activeFilter={filter}
        onFilterChange={setFilter}
        search={q}
        onSearchChange={setQ}
        searchPlaceholder="Cari nama, merek, seri, lokasi…"
        columns={columns}
        rows={tampil}
        loading={loading}
        rowWarning={(r) => r.status === "kalibrasi" || r.status === "tidak_dipakai"}
        rowDanger={(r) => alatBermasalah(r, jadwal.get(r.id)?.jadwal)}
        exportName="daftar-alat"
        emptyTitle="Belum ada alat"
        emptyText="Tambahkan alat laboratorium beserta identitas, lokasi, dan penanggung jawabnya."
      />

      <InstrumentSheet open={open} onOpenChange={setOpen} alat={null} onSaved={muat} />
    </div>
  );
}