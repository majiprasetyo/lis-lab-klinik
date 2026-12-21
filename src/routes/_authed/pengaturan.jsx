import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ImagePlus, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { Field, Input, Textarea, num } from "@/components/common/Field";
import { LOKASI_SUHU_AWAL } from "@/lib/suhu";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { base44 } from "@/api/base44Client";
import { daftarAktif } from "@/lib/lab-api";
import { simpanData } from "@/lib/server-fns";
import { useAuth } from "@/lib/AuthContext";
import { isAdmin } from "@/lib/roles";
import { PcareSettingsCard } from "@/components/pcare/PcareSettingsCard";

export const Route = createFileRoute("/_authed/pengaturan")({
  component: PengaturanPage,
  head: () => ({ meta: [{ title: "Pengaturan · LIS Labkes Purwakarta" }] }),
});

const AWAL = {
  kop_1: "PEMERINTAH KABUPATEN PURWAKARTA",
  kop_2: "DINAS KESEHATAN",
  kop_3: "UPTD LABORATORIUM KESEHATAN KABUPATEN PURWAKARTA",
  kop_en: "",
  alamat: "",
  telepon: "",
  dasar_tarif: "",
  logo: "",
  blokir_hasil_tanpa_qc: false,
  verifikator_beda: false,
  lokasi_suhu: LOKASI_SUHU_AWAL,
  nama_laboratorium: "UPTD Laboratorium Kesehatan Kabupaten Purwakarta",
  kode_faskes_bpjs: "",
  kota_ttd: "Purwakarta",
  nama_pimpinan: "",
  jabatan_pimpinan: "Pimpinan Laboratorium",
  bank_nama: "",
  bank_no_rekening: "",
  bank_atas_nama: "",
  format_nomor_surat: "{urut}/LAB/{bulan_romawi}/{tahun}",
  format_nomor_skbn: "{urut}/SKBN/LAB/{bulan_romawi}/{tahun}",
  format_nomor_sks: "{urut}/SKS/LAB/{bulan_romawi}/{tahun}",
  format_nomor_skbw: "{urut}/SKBW/LAB/{bulan_romawi}/{tahun}",
};

function PengaturanPage() {
  const { user } = useAuth();
  const [record, setRecord] = useState(null);
  const [form, setForm] = useState(AWAL);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [logoUrl, setLogoUrl] = useState("");
  const simpan = useServerFn(simpanData);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await daftarAktif("Setting", { kunci: "laboratorium" }, { limit: 1 });
      const rec = rows[0] || null;
      setRecord(rec);
      setForm({
        ...AWAL,
        ...(rec || {}),
        lokasi_suhu:
          Array.isArray(rec?.lokasi_suhu) && rec.lokasi_suhu.length
            ? rec.lokasi_suhu
            : LOKASI_SUHU_AWAL,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muat();
  }, [muat]);

  useEffect(() => {
    if (!form.logo) {
      setLogoUrl("");
      return;
    }
    let alive = true;
    base44.integrations.Core.CreateFileSignedUrl({ file_uri: form.logo })
      .then((r) => {
        if (alive) setLogoUrl(r.signed_url);
      })
      .catch(() => {
        if (alive) setLogoUrl("");
      });
    return () => {
      alive = false;
    };
  }, [form.logo]);

  function ubah(kunci, nilai) {
    setForm((prev) => ({ ...prev, [kunci]: nilai }));
  }

  function ubahLokasi(i, kunci, nilai) {
    setForm((prev) => {
      const list = [...(prev.lokasi_suhu || [])];
      list[i] = { ...list[i], [kunci]: nilai };
      return { ...prev, lokasi_suhu: list };
    });
  }

  function tambahLokasi() {
    setForm((prev) => ({
      ...prev,
      lokasi_suhu: [
        ...(prev.lokasi_suhu || []),
        { nama: "", suhu_min: "", suhu_max: "", kelembaban_min: "", kelembaban_max: "" },
      ],
    }));
  }

  function hapusLokasi(i) {
    setForm((prev) => ({
      ...prev,
      lokasi_suhu: (prev.lokasi_suhu || []).filter((_, j) => j !== i),
    }));
  }

  async function unggahLogo(file) {
    if (!file) return;
    setUploading(true);
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      ubah("logo", file_uri);
      toast.success("Logo diunggah");
    } catch {
      toast.error("Gagal mengunggah logo");
    } finally {
      setUploading(false);
    }
  }

  async function kirim() {
    setSaving(true);
    try {
      const data = {
        kunci: "laboratorium",
        kop_1: form.kop_1.trim(),
        kop_2: form.kop_2.trim(),
        kop_3: form.kop_3.trim(),
        kop_en: (form.kop_en || "").trim(),
        alamat: form.alamat.trim(),
        telepon: form.telepon.trim(),
        dasar_tarif: (form.dasar_tarif || "").trim(),
        logo: form.logo || "",
        nama_laboratorium: (form.nama_laboratorium || "").trim(),
        kode_faskes_bpjs: (form.kode_faskes_bpjs || "").trim(),
        kota_ttd: (form.kota_ttd || "").trim(),
        nama_pimpinan: (form.nama_pimpinan || "").trim(),
        jabatan_pimpinan: (form.jabatan_pimpinan || "").trim(),
        bank_nama: (form.bank_nama || "").trim(),
        bank_no_rekening: (form.bank_no_rekening || "").trim(),
        bank_atas_nama: (form.bank_atas_nama || "").trim(),
        format_nomor_surat: (form.format_nomor_surat || "").trim(),
        format_nomor_skbn: (form.format_nomor_skbn || "").trim(),
        format_nomor_sks: (form.format_nomor_sks || "").trim(),
        format_nomor_skbw: (form.format_nomor_skbw || "").trim(),
        blokir_hasil_tanpa_qc: !!form.blokir_hasil_tanpa_qc,
        verifikator_beda: !!form.verifikator_beda,
        lokasi_suhu: (form.lokasi_suhu || [])
          .map((l) => ({
            nama: String(l.nama || "").trim(),
            suhu_min: num(l.suhu_min),
            suhu_max: num(l.suhu_max),
            kelembaban_min: num(l.kelembaban_min),
            kelembaban_max: num(l.kelembaban_max),
          }))
          .filter((l) => l.nama),
      };
      if (record) {
        await simpan({ data: { tabel: "Setting", aksi: "update", id: record.id, data } });
      } else {
        await simpan({ data: { tabel: "Setting", aksi: "create", data } });
      }
      toast.success("Pengaturan laboratorium disimpan");
      muat();
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan pengaturan");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="text-[13px] text-muted-foreground">Memuat pengaturan…</p>;
  }

  return (
    <div>
      <PageHeader
        title="Pengaturan Laboratorium"
        description="Kop surat, alamat, telepon, dan logo pada lembar hasil pemeriksaan"
        actions={
          <Button size="sm" className="h-8 gap-1.5 text-[12px]" disabled={saving} onClick={kirim}>
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            Simpan
          </Button>
        }
      />

      <div className="grid gap-3 lg:grid-cols-[1.15fr_1fr]">
        <Panel title="Kop lembar hasil" description="Tiga baris teks kop, alamat, dan kontak">
          <div className="space-y-2.5">
            <Field label="Baris 1" required>
              <Input
                value={form.kop_1}
                maxLength={120}
                onChange={(e) => ubah("kop_1", e.target.value)}
              />
            </Field>
            <Field label="Baris 2" required>
              <Input
                value={form.kop_2}
                maxLength={120}
                onChange={(e) => ubah("kop_2", e.target.value)}
              />
            </Field>
            <Field label="Baris 3" required>
              <Input
                value={form.kop_3}
                maxLength={160}
                onChange={(e) => ubah("kop_3", e.target.value)}
              />
            </Field>
            <Field
              label="Terjemahan kop (English)"
              hint="Tampil di bawah kop pada hasil versi English / dua bahasa"
            >
              <Input
                value={form.kop_en || ""}
                maxLength={160}
                placeholder="Purwakarta Regency Public Health Laboratory"
                onChange={(e) => ubah("kop_en", e.target.value)}
              />
            </Field>
            <Field label="Alamat" hint="Tampil di bawah kop, satu baris">
              <Textarea
                rows={2}
                maxLength={220}
                value={form.alamat}
                placeholder="Jl. … No. …, Purwakarta, Jawa Barat"
                onChange={(e) => ubah("alamat", e.target.value)}
              />
            </Field>
            <Field label="Telepon / email">
              <Input
                value={form.telepon}
                maxLength={120}
                placeholder="(0264) … · labkes@…"
                onChange={(e) => ubah("telepon", e.target.value)}
              />
            </Field>
            <Field
              label="Dasar tarif (dicetak di kuitansi)"
              hint="Opsional. Pegangan bila pasien menanyakan harga."
            >
              <Input
                value={form.dasar_tarif || ""}
                maxLength={200}
                placeholder="Tarif sesuai Peraturan Bupati Purwakarta No. … Tahun …"
                onChange={(e) => ubah("dasar_tarif", e.target.value)}
              />
            </Field>
          </div>
        </Panel>

        <Panel
          title="Logo"
          description="Tampil di kiri kop lembar hasil (PNG/JPG, disarankan latar transparan)"
        >
          <div className="space-y-2">
            <div className="flex items-center justify-center rounded border border-dashed border-border bg-white p-4">
              {uploading ? (
                <span className="flex items-center gap-2 text-[12px] text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Mengunggah…
                </span>
              ) : logoUrl ? (
                <img src={logoUrl} alt="Logo laboratorium" className="h-24 object-contain" />
              ) : (
                <span className="text-[12px] text-muted-foreground">Belum ada logo</span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded border border-input bg-white px-3 text-[12px] font-medium hover:bg-accent">
                <ImagePlus className="h-3.5 w-3.5" />
                Pilih berkas
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  disabled={uploading}
                  onChange={(e) => unggahLogo(e.target.files?.[0])}
                />
              </label>
              {form.logo ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 text-[12px]"
                  onClick={() => ubah("logo", "")}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus logo
                </Button>
              ) : null}
            </div>
            <p className="text-[11px] leading-snug text-muted-foreground">
              Berkas disimpan privat di dalam aplikasi; hanya ditampilkan pada lembar hasil.
            </p>
          </div>
        </Panel>
      </div>

      <div className="mt-3">
        <Panel title="Pratinjau kop">
          <div className="rounded border border-border bg-white p-4">
            <div className="flex items-center gap-4">
              {logoUrl ? (
                <img src={logoUrl} alt="Logo" className="h-16 w-16 object-contain" />
              ) : null}
              <div className="flex-1 text-center leading-tight">
                <p className="text-[13px] font-bold tracking-wide">{form.kop_1 || "—"}</p>
                <p className="text-[15px] font-bold tracking-wider">{form.kop_2 || "—"}</p>
                <p className="text-[13px] font-bold">{form.kop_3 || "—"}</p>
                {form.alamat ? <p className="text-[10px]">{form.alamat}</p> : null}
                {form.telepon ? <p className="text-[10px]">{form.telepon}</p> : null}
              </div>
            </div>
            <div className="mt-3 border-t-2 border-slate-800" />
          </div>
        </Panel>
      </div>

      <div className="mt-3">
        <Panel
          title="Dokumen klaim BPJS"
          description="Identitas penanda tangan, kode faskes, rekening, dan penomoran surat klaim non kapitasi"
        >
          <div className="grid gap-2.5 sm:grid-cols-2">
            <Field label="Nama laboratorium" hint="Tampil sebagai nama fasilitas kesehatan">
              <Input
                value={form.nama_laboratorium || ""}
                maxLength={160}
                onChange={(e) => ubah("nama_laboratorium", e.target.value)}
              />
            </Field>
            <Field label="Kode faskes BPJS">
              <Input
                value={form.kode_faskes_bpjs || ""}
                maxLength={40}
                onChange={(e) => ubah("kode_faskes_bpjs", e.target.value)}
              />
            </Field>
            <Field label="Nama pimpinan">
              <Input
                value={form.nama_pimpinan || ""}
                maxLength={160}
                onChange={(e) => ubah("nama_pimpinan", e.target.value)}
              />
            </Field>
            <Field label="Jabatan pimpinan">
              <Input
                value={form.jabatan_pimpinan || ""}
                maxLength={120}
                onChange={(e) => ubah("jabatan_pimpinan", e.target.value)}
              />
            </Field>
            <Field label="Kota tanda tangan">
              <Input
                value={form.kota_ttd || ""}
                maxLength={80}
                onChange={(e) => ubah("kota_ttd", e.target.value)}
              />
            </Field>
            <Field label="Format nomor surat" hint="Penanda: {urut}, {bulan_romawi}, {tahun}">
              <Input
                value={form.format_nomor_surat || ""}
                maxLength={120}
                onChange={(e) => ubah("format_nomor_surat", e.target.value)}
              />
            </Field>
            <Field
              label="Format nomor surat bebas narkoba"
              hint="Penanda: {urut} (direset tiap tahun), {bulan_romawi}, {tahun}"
            >
              <Input
                value={form.format_nomor_skbn || ""}
                maxLength={120}
                onChange={(e) => ubah("format_nomor_skbn", e.target.value)}
              />
            </Field>
            <Field label="Format nomor surat sehat" hint="Penanda: {urut}, {bulan_romawi}, {tahun}">
              <Input
                value={form.format_nomor_sks || ""}
                maxLength={120}
                onChange={(e) => ubah("format_nomor_sks", e.target.value)}
              />
            </Field>
            <Field
              label="Format nomor surat buta warna"
              hint="Penanda: {urut}, {bulan_romawi}, {tahun}"
            >
              <Input
                value={form.format_nomor_skbw || ""}
                maxLength={120}
                onChange={(e) => ubah("format_nomor_skbw", e.target.value)}
              />
            </Field>
            <Field label="Nama bank">
              <Input
                value={form.bank_nama || ""}
                maxLength={120}
                onChange={(e) => ubah("bank_nama", e.target.value)}
              />
            </Field>
            <Field label="Nomor rekening">
              <Input
                value={form.bank_no_rekening || ""}
                maxLength={60}
                onChange={(e) => ubah("bank_no_rekening", e.target.value)}
              />
            </Field>
            <Field label="Rekening atas nama" className="sm:col-span-2">
              <Input
                value={form.bank_atas_nama || ""}
                maxLength={160}
                onChange={(e) => ubah("bank_atas_nama", e.target.value)}
              />
            </Field>
          </div>
          <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
            Nomor kuitansi dibuat otomatis dari format nomor surat saat dokumen klaim dicetak, dan
            masih dapat diedit per rekap.
          </p>
        </Panel>
      </div>

      {isAdmin(user) ? (
        <div className="mt-3">
          <PcareSettingsCard />
        </div>
      ) : null}

      <div className="mt-3">
        <Panel
          title="Penguncian hasil pasien"
          description="PM 1.7 — hasil numerik hanya dapat disimpan bila QC alat tersebut diterima"
        >
          <div className="flex items-start gap-2.5">
            <Switch
              checked={!!form.blokir_hasil_tanpa_qc}
              onCheckedChange={(v) => ubah("blokir_hasil_tanpa_qc", v)}
            />
            <div className="min-w-0">
              <p className="text-[12px] font-semibold text-foreground">
                Blokir input hasil bila QC belum diterima
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                Bila aktif, hasil pemeriksaan numerik tidak dapat disimpan untuk alat dan tes yang
                belum memiliki QC diterima hari ini, atau QC terakhirnya ditolak tanpa tindakan
                perbaikan yang selesai. Bawaan: mati.
              </p>
            </div>
          </div>
          <div className="mt-3 flex items-start gap-2.5 border-t border-border pt-3">
            <Switch
              checked={!!form.verifikator_beda}
              onCheckedChange={(v) => ubah("verifikator_beda", v)}
            />
            <div className="min-w-0">
              <p className="text-[12px] font-semibold text-foreground">
                Verifikasi harus oleh ATLM lain (bukan pemeriksa)
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                Bila aktif, ATLM yang mengisi hasil tidak dapat memverifikasi hasilnya sendiri
                (pemeriksaan ganda / double check). Aktifkan bila jumlah ATLM per shift mencukupi.
                Bawaan: mati.
              </p>
            </div>
          </div>
        </Panel>
      </div>

      <div className="mt-3">
        <Panel
          title="Lokasi & batas suhu"
          description="MFK 4.4 — batas suhu dan kelembapan tiap lokasi pemantauan"
          actions={
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1 text-[11px]"
              onClick={tambahLokasi}
            >
              <Plus className="h-3 w-3" />
              Tambah lokasi
            </Button>
          }
        >
          <div className="space-y-2">
            {(form.lokasi_suhu || []).map((l, i) => (
              <div
                key={i}
                className="grid grid-cols-2 gap-2 rounded border border-border p-2 sm:grid-cols-6"
              >
                <Field label="Nama lokasi" className="sm:col-span-2">
                  <Input
                    value={l.nama || ""}
                    placeholder="Contoh: Kulkas Reagen 1"
                    onChange={(e) => ubahLokasi(i, "nama", e.target.value)}
                  />
                </Field>
                <Field label="Suhu min">
                  <Input
                    type="number"
                    step="any"
                    value={l.suhu_min ?? ""}
                    onChange={(e) => ubahLokasi(i, "suhu_min", e.target.value)}
                  />
                </Field>
                <Field label="Suhu max">
                  <Input
                    type="number"
                    step="any"
                    value={l.suhu_max ?? ""}
                    onChange={(e) => ubahLokasi(i, "suhu_max", e.target.value)}
                  />
                </Field>
                <Field label="Kel. min">
                  <Input
                    type="number"
                    step="any"
                    value={l.kelembaban_min ?? ""}
                    onChange={(e) => ubahLokasi(i, "kelembaban_min", e.target.value)}
                  />
                </Field>
                <Field label="Kel. max">
                  <div className="flex gap-1">
                    <Input
                      type="number"
                      step="any"
                      value={l.kelembaban_max ?? ""}
                      onChange={(e) => ubahLokasi(i, "kelembaban_max", e.target.value)}
                    />
                    <button
                      type="button"
                      title="Hapus lokasi"
                      onClick={() => hapusLokasi(i)}
                      className="shrink-0 rounded border border-input px-1.5 text-[12px] font-semibold text-red-600 hover:bg-muted"
                    >
                      ×
                    </button>
                  </div>
                </Field>
              </div>
            ))}
            {!(form.lokasi_suhu || []).length ? (
              <p className="text-[12px] text-muted-foreground">
                Belum ada lokasi. Tambahkan lokasi pemantauan suhu.
              </p>
            ) : null}
            <p className="text-[11px] leading-snug text-muted-foreground">
              Kosongkan batas kelembapan bila tidak dipantau. Lokasi ini muncul pada halaman Log
              Suhu.
            </p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
