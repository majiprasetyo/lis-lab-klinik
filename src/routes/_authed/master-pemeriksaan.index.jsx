import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ListChecks, Pill, Plus, Stethoscope, Tags } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable } from "@/components/data/DataTable";
import { StatusBadge } from "@/components/common/StatusBadge";
import { TestSheet } from "@/components/master/TestSheet";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { canManageMaster } from "@/lib/roles";
import { daftarAktif } from "@/lib/lab-api";
import { BAGIAN_LIST } from "@/hooks/useBerandaData";
import { rupiah } from "@/lib/format";
import { pasangKatalogNapzaFn, pasangKatalogSksFn } from "@/lib/server-fns";
import { PAKET_SKS } from "@/lib/katalog-sks";
import { KATALOG_NAPZA, PAKET_NAPZA, bacaTarif } from "@/lib/katalog-napza";

export const Route = createFileRoute("/_authed/master-pemeriksaan/")({
  validateSearch: (search) => ({
    bagian: typeof search.bagian === "string" ? search.bagian : undefined,
  }),
  component: MasterPage,
  head: () => ({ meta: [{ title: "Master Pemeriksaan · LIS Labkes Purwakarta" }] }),
});

function MasterPage() {
  const { user } = useAuth();
  const boleh = canManageMaster(user);
  const navigate = useNavigate();
  const { bagian } = Route.useSearch();

  const [tests, setTests] = useState([]);
  const [ranges, setRanges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState(bagian || "all");
  const [q, setQ] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const pasangSks = useServerFn(pasangKatalogSksFn);
  const [memasangSks, setMemasangSks] = useState(false);
  const pasangNapza = useServerFn(pasangKatalogNapzaFn);
  const [memasangNapza, setMemasangNapza] = useState(false);

  async function katalogSks() {
    const ok = window.confirm(
      `Tambahkan katalog pemeriksaan fisik Surat Keterangan Sehat?\n\n` +
        `• Paket "${PAKET_SKS.nama}" Rp ${PAKET_SKS.tarif.toLocaleString("id-ID")}: tinggi & berat badan, tekanan darah, nadi, fisik umum.\n` +
        `• Item tambahan bertarif Rp 0: suhu, visus kanan/kiri, pendengaran, THT, gigi & mulut.\n\n` +
        `Pemeriksaan yang sudah ada tidak ditimpa: hanya ditandai dasar surat sehat dan isian yang masih kosong dilengkapi.`
    );
    if (!ok) return;
    setMemasangSks(true);
    try {
      const r = await pasangSks();
      toast.success(
        `Katalog SKS: ${r.dibuat.length} dibuat, ${r.ditandai.length} dilengkapi, ${r.sudahAda.length} sudah ada. ${r.paket}`,
        { duration: 8000 }
      );
      if (r.bertarif.length) {
        toast.warning(
          `Item tambahan ini masih bertarif, ubah ke Rp 0 bila harga SKS ingin tetap: ${r.bertarif.join(", ")}`,
          { duration: 12000 }
        );
      }
      muat();
    } catch (err) {
      toast.error(err?.message || "Gagal memasang katalog SKS");
    } finally {
      setMemasangSks(false);
    }
  }

  async function katalogNapza() {
    const isi = window.prompt(
      `Tambahkan paket "${PAKET_NAPZA.nama}"?\n\n` +
        `Parameter: ${KATALOG_NAPZA.map((d) => d.nama).join(", ")}.\n` +
        `Pemeriksaan dan paket yang sudah ada tidak ditimpa.\n\n` +
        `Isi tarif paket (Rp), mis. 150.000:`
    );
    if (isi === null) return;
    const tarif = bacaTarif(isi);
    if (tarif === null) {
      toast.error("Tarif paket belum benar. Isi angka saja, mis. 150.000.");
      return;
    }
    setMemasangNapza(true);
    try {
      const r = await pasangNapza({ data: { tarif } });
      toast.success(
        `Tes NAPZA: ${r.dibuat.length} dibuat, ${r.ditandai.length} dilengkapi, ${r.sudahAda.length} sudah ada. ${r.paket}`,
        { duration: 8000 }
      );
      muat();
    } catch (err) {
      toast.error(err?.message || "Gagal memasang tes NAPZA");
    } finally {
      setMemasangNapza(false);
    }
  }

  useEffect(() => {
    if (bagian) setFilter(bagian);
  }, [bagian]);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const [t, r] = await Promise.all([
        daftarAktif("Test", {}, { sort: "urutan", limit: 500 }),
        daftarAktif("ReferenceRange", {}, { limit: 500 }),
      ]);
      setTests(t);
      setRanges(r);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  const belumKode = useMemo(() => {
    const set = new Set();
    ranges.forEach((r) => {
      if (
        String(r.teks_rujukan || "")
          .toLowerCase()
          .includes("(belum ditetapkan)")
      ) {
        set.add(r.test_kode);
      }
    });
    return set;
  }, [ranges]);

  const punyaRujukan = useMemo(() => new Set(ranges.map((r) => r.test_kode)), [ranges]);

  const perluLengkapi = useCallback(
    (t) => belumKode.has(t.kode) || !punyaRujukan.has(t.kode),
    [belumKode, punyaRujukan]
  );

  const tampil = useMemo(() => {
    const kata = q.trim().toLowerCase();
    return tests.filter((t) => {
      if (filter !== "all" && t.bagian !== filter) return false;
      if (!kata) return true;
      return [t.kode, t.nama, t.metode, t.alat, t.satuan, t.kode_elabkesda]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(kata));
    });
  }, [tests, filter, q]);

  const filters = [
    { key: "all", label: "Semua", count: tests.length },
    ...BAGIAN_LIST.map((b) => ({
      key: b,
      label: b,
      count: tests.filter((t) => t.bagian === b).length,
    })),
  ];

  const columns = [
    {
      key: "kode",
      header: "Kode",
      sortable: true,
      width: 120,
      render: (r) => (
        <div className="min-w-0">
          <span className="tnum font-semibold">{r.kode || "—"}</span>
          {r.kode_elabkesda ? (
            <p className="truncate text-[10px] text-muted-foreground">
              e-Labkesda: {r.kode_elabkesda}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "nama",
      header: "Pemeriksaan",
      sortable: true,
      render: (r) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-foreground">
            {r.nama || "—"}
            {r.dapat_dipesan === false ? (
              <span className="ml-1.5 rounded bg-slate-100 px-1 text-[10px] font-semibold text-slate-600">
                parameter hasil
              </span>
            ) : null}
          </p>
          <p className="truncate text-[11px] text-muted-foreground">{r.jenis_spesimen || "—"}</p>
        </div>
      ),
    },
    { key: "bagian", header: "Bagian", sortable: true },
    { key: "metode", header: "Metode", render: (r) => r.metode || "—" },
    { key: "satuan", header: "Satuan", render: (r) => r.satuan || "—" },
    {
      key: "opsi_hasil",
      header: "Opsi hasil",
      render: (r) => {
        const opsi = Array.isArray(r.opsi_hasil) ? r.opsi_hasil : [];
        if (!opsi.length) {
          return (
            <span className="text-[11px] text-muted-foreground">{r.nilai_normal_teks || "—"}</span>
          );
        }
        return (
          <div className="min-w-0">
            <p className="truncate text-[11px] text-foreground">{opsi.join(" · ")}</p>
            {r.nilai_normal_teks ? (
              <p className="truncate text-[10px] text-muted-foreground">
                Normal: {r.nilai_normal_teks}
              </p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "tarif",
      header: "Tarif",
      align: "right",
      numeric: true,
      sortable: true,
      render: (r) =>
        r.tarif === null || r.tarif === undefined || r.tarif === "" ? "—" : `Rp ${rupiah(r.tarif)}`,
    },
    {
      key: "target_tat_menit",
      header: "TAT",
      align: "right",
      numeric: true,
      sortable: true,
      render: (r) => (r.target_tat_menit ? `${r.target_tat_menit} mnt` : "—"),
    },
    {
      key: "kelengkapan",
      header: "Rujukan",
      sortValue: (r) => (perluLengkapi(r) ? 0 : 1),
      sortable: true,
      render: (r) =>
        perluLengkapi(r) ? (
          <StatusBadge tone="yellow">Belum ditetapkan</StatusBadge>
        ) : (
          <StatusBadge tone="green">Lengkap</StatusBadge>
        ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Master Pemeriksaan"
        description="Daftar pemeriksaan per bagian; klik baris untuk nilai rujukan dan nilai kritis"
        actions={
          boleh ? (
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline" className="h-8 gap-1.5 text-[12px]">
                <Link to="/master-pemeriksaan/daftar-order">
                  <ListChecks className="h-3.5 w-3.5" />
                  Rapikan daftar order
                </Link>
              </Button>
              <Button asChild size="sm" variant="outline" className="h-8 gap-1.5 text-[12px]">
                <Link to="/master-pemeriksaan/loinc">
                  <Tags className="h-3.5 w-3.5" />
                  Pemetaan LOINC
                </Link>
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 gap-1.5 text-[12px]"
                disabled={memasangSks}
                onClick={katalogSks}
              >
                <Stethoscope className="h-3.5 w-3.5" />
                Katalog Surat Sehat
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 gap-1.5 text-[12px]"
                disabled={memasangNapza}
                onClick={katalogNapza}
              >
                <Pill className="h-3.5 w-3.5" />
                Tes NAPZA
              </Button>
              <Button
                size="sm"
                className="h-8 gap-1.5 text-[12px]"
                onClick={() => setSheetOpen(true)}
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah pemeriksaan
              </Button>
            </div>
          ) : null
        }
      />

      <DataTable
        title="Daftar pemeriksaan"
        meta={`${tests.length} pemeriksaan · ${tests.filter(perluLengkapi).length} perlu dilengkapi`}
        filters={filters}
        activeFilter={filter}
        onFilterChange={setFilter}
        search={q}
        onSearchChange={setQ}
        searchPlaceholder="Cari kode, nama, metode…"
        columns={columns}
        rows={tampil}
        loading={loading}
        rowWarning={perluLengkapi}
        onRowClick={(row) =>
          navigate({ to: "/master-pemeriksaan/$kode", params: { kode: row.kode } })
        }
        exportName="master-pemeriksaan"
        emptyTitle="Belum ada pemeriksaan"
        emptyText="Data pemeriksaan akan diisi dari SK Kepala Dinas Kesehatan."
      />

      <TestSheet open={sheetOpen} onOpenChange={setSheetOpen} test={null} onSaved={muat} />
    </div>
  );
}
