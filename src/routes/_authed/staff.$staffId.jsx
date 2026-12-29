import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, Loader2, Save } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { PanelPinPetugas } from "@/components/staff/PanelPinPetugas";
import { MasaBerlakuBadge } from "@/components/common/StatusBadge";
import { Field, Textarea } from "@/components/common/Field";
import { BerkasField } from "@/components/staff/BerkasField";
import { RiwayatEditor } from "@/components/staff/RiwayatEditor";
import { RiwayatPelatihan } from "@/components/staff/RiwayatPelatihan";
import { StaffSheet } from "@/components/staff/StaffSheet";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { canManageMaster } from "@/lib/roles";
import { simpanData } from "@/lib/server-fns";

export const Route = createFileRoute("/_authed/staff/$staffId")({
  component: KartuStaffPage,
  head: () => ({ meta: [{ title: "Kartu Pegawai · LIS Labkes Purwakarta" }] }),
});

const PENDIDIKAN = [
  { key: "jenjang", label: "Jenjang", required: true },
  { key: "institusi", label: "Institusi" },
  { key: "tahun_lulus", label: "Tahun lulus" },
  { key: "ijazah", label: "Ijazah", type: "file" },
];

const PEKERJAAN = [
  { key: "instansi", label: "Instansi", required: true },
  { key: "jabatan", label: "Jabatan" },
  { key: "tahun_mulai", label: "Dari tahun" },
  { key: "tahun_selesai", label: "Sampai tahun" },
];

const EVALUASI = [
  { key: "tanggal", label: "Tanggal", type: "date", required: true },
  { key: "nilai", label: "Nilai / predikat" },
  { key: "catatan", label: "Catatan", type: "textarea" },
  { key: "berkas", label: "Berkas", type: "file" },
];

const KESEHATAN = [
  { key: "tanggal", label: "Tanggal", type: "date", required: true },
  { key: "catatan", label: "Catatan", type: "textarea" },
  { key: "berkas", label: "Berkas", type: "file" },
];

function Baris({ label, nilai }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-[12px] font-semibold text-foreground">{nilai || "—"}</p>
    </div>
  );
}

function KartuStaffPage() {
  const { staffId } = useParams({ from: "/_authed/staff/$staffId" });
  const { user } = useAuth();
  const boleh = canManageMaster(user);
  const simpan = useServerFn(simpanData);

  const [staff, setStaff] = useState(null);
  const [loading, setLoading] = useState(true);
  const [openSheet, setOpenSheet] = useState(false);
  const [uraian, setUraian] = useState("");
  const [berkasUraian, setBerkasUraian] = useState({ berkas: "", nama: "" });
  const [savingUraian, setSavingUraian] = useState(false);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const rec = await base44.entities.Staff.get(staffId).catch(() => null);
      setStaff(rec);
      setUraian(rec?.uraian_tugas || "");
      setBerkasUraian({
        berkas: rec?.uraian_tugas_berkas || "",
        nama: rec?.uraian_tugas_nama || "",
      });
    } finally {
      setLoading(false);
    }
  }, [staffId]);

  useEffect(() => {
    muat();
  }, [muat]);

  async function simpanBidang(patch, pesan) {
    try {
      await simpan({ data: { tabel: "Staff", aksi: "update", id: staff.id, data: patch } });
      toast.success(pesan || "Data diperbarui");
      await muat();
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan data");
    }
  }

  async function simpanUraian() {
    setSavingUraian(true);
    try {
      await simpanBidang(
        {
          uraian_tugas: uraian,
          uraian_tugas_berkas: berkasUraian.berkas,
          uraian_tugas_nama: berkasUraian.nama,
        },
        "Uraian tugas disimpan"
      );
    } finally {
      setSavingUraian(false);
    }
  }

  if (loading) return <p className="text-[13px] text-muted-foreground">Memuat kartu staff…</p>;
  if (!staff) {
    return (
      <div>
        <Link
          to="/staff"
          className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Data staff
        </Link>
        <p className="mt-3 rounded border border-dashed border-border px-3 py-6 text-center text-[13px] text-muted-foreground">
          Data staff tidak ditemukan atau sudah ditandai terhapus.
        </p>
      </div>
    );
  }

  return (
    <div>
      <Link
        to="/staff"
        className="mb-2 inline-flex items-center gap-1 text-[12px] font-semibold text-primary hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Data staff
      </Link>

      <PageHeader
        title={staff.nama}
        description={[staff.jabatan, staff.profesi].filter(Boolean).join(" · ") || "Kartu staff"}
        actions={
          boleh ? (
            <Button size="sm" className="h-8 text-[12px]" onClick={() => setOpenSheet(true)}>
              Ubah data pokok
            </Button>
          ) : null
        }
      />

      <Panel title="Identitas & kredensial" description="Kualifikasi dan kewenangan staf">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Baris label="Jabatan" nilai={staff.jabatan} />
          <Baris label="Profesi" nilai={staff.profesi} />
          <Baris label="Email" nilai={staff.user_email} />
          <div>
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">STR</p>
            <p className="tnum text-[12px] font-semibold text-foreground">{staff.no_str || "—"}</p>
            <MasaBerlakuBadge tanggal={staff.str_berlaku} />
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">SIP</p>
            <p className="tnum text-[12px] font-semibold text-foreground">{staff.no_sip || "—"}</p>
            <MasaBerlakuBadge tanggal={staff.sip_berlaku} />
          </div>
        </div>
        {staff.kewenangan ? (
          <p className="mt-2 whitespace-pre-wrap text-[12px] text-muted-foreground">
            {staff.kewenangan}
          </p>
        ) : null}
      </Panel>

      {boleh ? (
        <div className="mt-3">
          <PanelPinPetugas staff={staff} />
        </div>
      ) : null}

      <div className="mt-3">
        <Panel
          title="Uraian tugas"
          description="Uraian tugas dan tanggung jawab"
          actions={
            boleh ? (
              <Button
                size="sm"
                className="h-7 gap-1 text-[11px]"
                onClick={simpanUraian}
                disabled={savingUraian}
              >
                {savingUraian ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Save className="h-3 w-3" />
                )}
                Simpan
              </Button>
            ) : null
          }
        >
          <div className="space-y-2.5">
            <Field label="Uraian tugas">
              <Textarea
                rows={3}
                value={uraian}
                disabled={!boleh}
                placeholder="Tugas pokok, wewenang, dan tanggung jawab…"
                onChange={(e) => setUraian(e.target.value)}
              />
            </Field>
            <BerkasField
              label="Berkas uraian tugas"
              value={berkasUraian.berkas}
              nama={berkasUraian.nama}
              bolehUbah={boleh}
              hint="Disimpan privat — hanya admin dan petugas mutu yang dapat membuka."
              onChange={({ berkas, nama }) => setBerkasUraian({ berkas, nama })}
            />
          </div>
        </Panel>
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-2">
        <RiwayatEditor
          judul="Riwayat pendidikan"
          deskripsi="Ijazah tersimpan privat"
          rows={staff.pendidikan || []}
          fields={PENDIDIKAN}
          boleh={boleh}
          bolehBerkas={boleh}
          kosongTeks="Belum ada riwayat pendidikan"
          onChange={(rows) => simpanBidang({ pendidikan: rows }, "Riwayat pendidikan diperbarui")}
        />
        <RiwayatEditor
          judul="Riwayat pekerjaan"
          rows={staff.pekerjaan || []}
          fields={PEKERJAAN}
          boleh={boleh}
          kosongTeks="Belum ada riwayat pekerjaan"
          onChange={(rows) => simpanBidang({ pekerjaan: rows }, "Riwayat pekerjaan diperbarui")}
        />
        <RiwayatEditor
          judul="Evaluasi kinerja tahunan"
          rows={staff.evaluasi_kinerja || []}
          fields={EVALUASI}
          boleh={boleh}
          bolehBerkas={boleh}
          kosongTeks="Belum ada evaluasi kinerja"
          onChange={(rows) =>
            simpanBidang({ evaluasi_kinerja: rows }, "Evaluasi kinerja diperbarui")
          }
        />
        <RiwayatEditor
          judul="Pemeriksaan kesehatan berkala"
          deskripsi="Tanggal dan berkas saja, tanpa detail diagnosis"
          rows={staff.kesehatan || []}
          fields={KESEHATAN}
          boleh={boleh}
          bolehBerkas={boleh}
          kosongTeks="Belum ada catatan pemeriksaan kesehatan"
          onChange={(rows) => simpanBidang({ kesehatan: rows }, "Catatan kesehatan diperbarui")}
        />
      </div>

      <div className="mt-3">
        <RiwayatPelatihan staff={staff} boleh={boleh} bolehBerkas={boleh} />
      </div>

      <StaffSheet open={openSheet} onOpenChange={setOpenSheet} staff={staff} onSaved={muat} />
    </div>
  );
}
