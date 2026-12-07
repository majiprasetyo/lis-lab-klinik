import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, Pencil, Plus } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { StatusBadge } from "@/components/common/StatusBadge";
import { TestSheet } from "@/components/master/TestSheet";
import { ReferenceRangeList } from "@/components/master/ReferenceRangeList";
import { CriticalValueList } from "@/components/master/CriticalValueList";
import { ReferenceRangeSheet } from "@/components/master/ReferenceRangeSheet";
import { CriticalValueSheet } from "@/components/master/CriticalValueSheet";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { canManageMaster } from "@/lib/roles";
import { daftarAktif, satuRecord } from "@/lib/lab-api";
import { simpanData } from "@/lib/server-fns";
import { angka, rupiah } from "@/lib/format";

export const Route = createFileRoute("/_authed/master-pemeriksaan/$kode")({
  component: DetailTestPage,
  head: () => ({ meta: [{ title: "Detail Pemeriksaan · LIS Labkes Purwakarta" }] }),
});

function Info({ label, value }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-0.5 truncate text-[13px] text-foreground">
        {value === null || value === undefined || value === "" ? "—" : value}
      </p>
    </div>
  );
}

function DetailTestPage() {
  const { kode } = Route.useParams();
  const { user } = useAuth();
  const boleh = canManageMaster(user);
  const simpan = useServerFn(simpanData);

  const [test, setTest] = useState(null);
  const [ranges, setRanges] = useState([]);
  const [criticals, setCriticals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [testOpen, setTestOpen] = useState(false);
  const [rangeSheet, setRangeSheet] = useState({ open: false, nilai: null });
  const [critSheet, setCritSheet] = useState({ open: false, nilai: null });

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const t = await satuRecord("Test", { kode });
      setTest(t);
      if (t) {
        const [rr, cv] = await Promise.all([
          daftarAktif("ReferenceRange", { test_kode: t.kode }, { limit: 200 }),
          daftarAktif("CriticalValue", { test_kode: t.kode }, { limit: 200 }),
        ]);
        setRanges(rr);
        setCriticals(cv);
      } else {
        setRanges([]);
        setCriticals([]);
      }
    } finally {
      setLoading(false);
    }
  }, [kode]);

  useEffect(() => {
    muat();
  }, [muat]);

  async function hapus(tabel, row) {
    try {
      await simpan({ data: { tabel, aksi: "delete", id: row.id } });
      toast.success("Data ditandai terhapus");
      muat();
    } catch (err) {
      toast.error(err?.message || "Gagal menghapus data");
    }
  }

  if (loading) {
    return (
      <div className="space-y-3">
        <div className="h-8 w-40 animate-pulse rounded bg-muted" />
        <div className="h-28 animate-pulse rounded border border-border bg-card" />
        <div className="h-40 animate-pulse rounded border border-border bg-card" />
      </div>
    );
  }

  if (!test) {
    return (
      <div className="rounded border border-border bg-card px-4 py-10 text-center">
        <p className="text-[14px] font-semibold text-foreground">
          Pemeriksaan dengan kode {kode} tidak ditemukan
        </p>
        <Link
          to="/master-pemeriksaan"
          className="mt-2 inline-block text-[12px] font-semibold text-primary hover:underline"
        >
          Kembali ke master pemeriksaan
        </Link>
      </div>
    );
  }

  const linearitas =
    test.batas_linearitas_bawah !== null && test.batas_linearitas_bawah !== undefined
      ? `${angka(test.batas_linearitas_bawah)} – ${angka(test.batas_linearitas_atas)} ${test.satuan || ""}`
      : "";

  return (
    <div>
      <Link
        to="/master-pemeriksaan"
        className="mb-2 inline-flex items-center gap-1 text-[12px] font-semibold text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Master pemeriksaan
      </Link>

      <PageHeader
        title={`${test.kode} · ${test.nama}`}
        description={test.bagian || ""}
        actions={
          boleh ? (
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 text-[12px]"
              onClick={() => setTestOpen(true)}
            >
              <Pencil className="h-3.5 w-3.5" />
              Ubah data pemeriksaan
            </Button>
          ) : null
        }
      />

      <section className="mb-3 rounded border border-border bg-card">
        <div className="flex flex-wrap items-center gap-1.5 border-b border-border px-3 py-2">
          <StatusBadge tone="teal">{test.bagian || "Tanpa bagian"}</StatusBadge>
          <StatusBadge tone="blue">{test.tipe_hasil || "numerik"}</StatusBadge>
          {test.target_tat_menit ? (
            <StatusBadge tone="gray">TAT {test.target_tat_menit} menit</StatusBadge>
          ) : null}
        </div>
        <div className="grid gap-3 px-3 py-3 sm:grid-cols-2 lg:grid-cols-4">
          <Info label="Metode" value={test.metode} />
          <Info label="Alat" value={test.alat} />
          <Info label="Satuan" value={test.satuan} />
          <Info label="Jenis spesimen" value={test.jenis_spesimen} />
          <Info label="Linearitas" value={linearitas} />
          <Info label="Jumlah desimal" value={test.desimal ?? ""} />
          <Info label="Urutan" value={test.urutan ?? ""} />
          <Info
            label="Tarif"
            value={
              test.tarif === null || test.tarif === undefined || test.tarif === ""
                ? ""
                : `Rp ${rupiah(test.tarif)}`
            }
          />
          <Info label="Kode e-Labkesda" value={test.kode_elabkesda} />
          <Info label="Nilai normal (teks)" value={test.nilai_normal_teks} />
          <Info
            label="Opsi isian hasil"
            value={Array.isArray(test.opsi_hasil) ? test.opsi_hasil.join(" · ") : ""}
          />
          <Info label="Persiapan pasien" value={test.persiapan_pasien} />
        </div>
      </section>

      <div className="space-y-3">
        <ReferenceRangeList
          rows={ranges}
          bolehUbah={boleh}
          onTambah={() => setRangeSheet({ open: true, nilai: null })}
          onEdit={(r) => setRangeSheet({ open: true, nilai: r })}
          onHapus={(r) => hapus("ReferenceRange", r)}
        />
        <CriticalValueList
          rows={criticals}
          bolehUbah={boleh}
          onTambah={() => setCritSheet({ open: true, nilai: null })}
          onEdit={(r) => setCritSheet({ open: true, nilai: r })}
          onHapus={(r) => hapus("CriticalValue", r)}
        />
      </div>

      <TestSheet open={testOpen} onOpenChange={setTestOpen} test={test} onSaved={muat} />

      <ReferenceRangeSheet
        open={rangeSheet.open}
        onOpenChange={(v) => setRangeSheet((s) => ({ ...s, open: v }))}
        test={test}
        nilai={rangeSheet.nilai}
        onSaved={muat}
      />

      <CriticalValueSheet
        open={critSheet.open}
        onOpenChange={(v) => setCritSheet((s) => ({ ...s, open: v }))}
        test={test}
        nilai={critSheet.nilai}
        onSaved={muat}
      />
    </div>
  );
}