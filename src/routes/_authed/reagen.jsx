import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { PackageOpen, Plus } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { FormReagen, JENIS_BAHAN } from "@/components/fasilitas/FormReagen";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { daftarAktif } from "@/lib/lab-api";
import { canInputQc } from "@/lib/roles";
import { formatTanggal, sisaHari } from "@/lib/format";
import { bukaReagenFn } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/reagen")({
  component: ReagenPage,
  head: () => ({ meta: [{ title: "Reagen & Bahan · LIS Labkes Purwakarta" }] }),
});

function EdBadge({ tanggal }) {
  const sisa = sisaHari(tanggal);
  if (sisa === null) return <span className="text-[11px] text-muted-foreground">—</span>;
  const lewat = sisa < 0;
  const dekat = !lewat && sisa <= 30;
  return (
    <div className="space-y-0.5">
      <p className="tnum text-[12px]">{formatTanggal(tanggal)}</p>
      <span
        className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
          lewat
            ? "border-red-200 bg-red-100 text-red-700"
            : dekat
              ? "border-yellow-300 bg-yellow-100 text-yellow-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-700"
        }`}
      >
        {lewat ? `Kedaluwarsa ${Math.abs(sisa)} hari` : `${sisa} hari lagi`}
      </span>
    </div>
  );
}

function ReagenPage() {
  const { user } = useAuth();
  const boleh = canInputQc(user);
  const buka = useServerFn(bukaReagenFn);

  const [rows, setRows] = useState([]);
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [jenis, setJenis] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(null);
  const [membuka, setMembuka] = useState("");

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const [r, t] = await Promise.all([
        daftarAktif("Reagent", {}, { sort: "nama", limit: 500 }),
        daftarAktif("Test", {}, { sort: "urutan", limit: 500 }),
      ]);
      setRows(r);
      setTests(t);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  const petaTest = useMemo(() => new Map(tests.map((t) => [t.kode, t.nama])), [tests]);

  const kedaluwarsa = useMemo(
    () => rows.filter((r) => (sisaHari(r.tgl_kedaluwarsa) ?? 1) < 0).length,
    [rows]
  );

  const tampil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (jenis !== "all" && r.jenis !== jenis) return false;
      if (filter === "tersedia" && r.status !== "tersedia") return false;
      if (filter === "habis" && r.status !== "habis") return false;
      if (filter === "kedaluwarsa" && r.status !== "kedaluwarsa") return false;
      if (!kata) return true;
      return [r.nama, r.produsen, r.no_lot, ...(r.test_kode || [])]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(kata));
    });
  }, [rows, filter, jenis, q]);

  async function lakukanBuka(r) {
    setMembuka(r.id);
    try {
      await buka({ data: { id: r.id } });
      toast.success(`${r.nama} ditandai dibuka`);
      muat();
    } catch (err) {
      toast.error(err?.message || "Gagal mencatat pembukaan");
    } finally {
      setMembuka("");
    }
  }

  const columns = [
    {
      key: "nama",
      header: "Bahan",
      sortable: true,
      sortValue: (r) => r.nama,
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-foreground">{r.nama}</p>
          <p className="truncate text-[11px] text-muted-foreground">
            {r.produsen || "—"}
            {r.kadar ? ` · ${r.kadar}` : ""}
          </p>
        </div>
      ),
    },
    {
      key: "jenis",
      header: "Jenis",
      render: (r) => JENIS_BAHAN.find((j) => j.value === r.jenis)?.label || "—",
    },
    {
      key: "no_lot",
      header: "Lot",
      render: (r) => (
        <div className="space-y-0.5">
          <p className="tnum text-[12px]">{r.no_lot || "—"}</p>
          {r.tgl_buka ? (
            <p className="text-[10px] text-muted-foreground">
              Dibuka {formatTanggal(r.tgl_buka)}
            </p>
          ) : (
            <p className="text-[10px] text-muted-foreground">Belum dibuka</p>
          )}
        </div>
      ),
    },
    {
      key: "test_kode",
      header: "Pemeriksaan",
      render: (r) => {
        const kode = Array.isArray(r.test_kode) ? r.test_kode : [];
        if (!kode.length) return <span className="text-[11px] text-muted-foreground">—</span>;
        return (
          <div className="max-w-[180px]">
            <p className="truncate text-[11px]">{kode.join(", ")}</p>
            <p className="truncate text-[10px] text-muted-foreground">
              {kode.map((k) => petaTest.get(k)).filter(Boolean).slice(0, 2).join(", ")}
            </p>
          </div>
        );
      },
    },
    { key: "tgl_kedaluwarsa", header: "Kedaluwarsa", render: (r) => <EdBadge tanggal={r.tgl_kedaluwarsa} /> },
    {
      key: "stok",
      header: "Stok",
      render: (r) => (
        <p className="tnum text-[12px]">
          {r.stok ?? "—"} {r.satuan_stok || ""}
        </p>
      ),
    },
    {
      key: "verifikasi_lot",
      header: "Verifikasi",
      render: (r) => (
        <StatusBadge
          tone={r.verifikasi_lot === "lulus" ? "green" : r.verifikasi_lot === "gagal" ? "red" : "gray"}
        >
          {r.verifikasi_lot === "lulus"
            ? "Lulus"
            : r.verifikasi_lot === "gagal"
              ? "Gagal"
              : "Belum"}
        </StatusBadge>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <StatusBadge
          tone={r.status === "tersedia" ? "green" : r.status === "habis" ? "yellow" : "red"}
        >
          {r.status === "tersedia" ? "Tersedia" : r.status === "habis" ? "Habis" : "Kedaluwarsa"}
        </StatusBadge>
      ),
    },
  ];

  if (boleh) {
    columns.push({
      key: "aksi",
      header: "",
      width: 150,
      render: (r) => (
        <div className="flex gap-1">
          {!r.tgl_buka ? (
            <button
              type="button"
              disabled={membuka === r.id}
              onClick={() => lakukanBuka(r)}
              className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 text-[10px] font-semibold hover:bg-muted disabled:opacity-50"
            >
              <PackageOpen className="h-3 w-3" />
              Buka
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setEdit(r);
              setOpen(true);
            }}
            className="rounded border border-border px-1.5 py-0.5 text-[10px] font-semibold hover:bg-muted"
          >
            Ubah
          </button>
        </div>
      ),
    });
  }

  return (
    <div>
      <PageHeader
        title="Reagen & Bahan"
        description="Reagen, kontrol, kalibrator, kit, dan larutan · MFK 4.3"
        actions={
          <>
            <select
              value={jenis}
              onChange={(e) => setJenis(e.target.value)}
              className="h-8 rounded border border-input bg-white px-2 text-[12px]"
            >
              <option value="all">Semua jenis</option>
              {JENIS_BAHAN.map((j) => (
                <option key={j.value} value={j.value}>
                  {j.label}
                </option>
              ))}
            </select>
            {boleh ? (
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
            ) : null}
          </>
        }
      />

      <DataTable
        title="Daftar reagen & bahan"
        meta={`${rows.length} bahan · ${kedaluwarsa} kedaluwarsa`}
        filters={[
          { key: "all", label: "Semua", count: rows.length },
          {
            key: "tersedia",
            label: "Tersedia",
            count: rows.filter((r) => r.status === "tersedia").length,
          },
          { key: "habis", label: "Habis", count: rows.filter((r) => r.status === "habis").length },
          {
            key: "kedaluwarsa",
            label: "Kedaluwarsa",
            count: rows.filter((r) => r.status === "kedaluwarsa").length,
          },
        ]}
        activeFilter={filter}
        onFilterChange={setFilter}
        search={q}
        onSearchChange={setQ}
        searchPlaceholder="Cari nama, lot, produsen…"
        columns={columns}
        rows={tampil}
        loading={loading}
        rowWarning={(r) => {
          const s = sisaHari(r.tgl_kedaluwarsa);
          return s !== null && s >= 0 && s <= 30;
        }}
        rowDanger={(r) => (sisaHari(r.tgl_kedaluwarsa) ?? 1) < 0}
        exportName="reagen-bahan"
        emptyTitle="Belum ada reagen"
        emptyText="Catat reagen, kontrol, kalibrator, dan larutan beserta lot dan masa berlakunya."
      />

      <FormReagen
        open={open}
        onOpenChange={setOpen}
        reagen={edit}
        tests={tests}
        onSaved={muat}
      />
    </div>
  );
}