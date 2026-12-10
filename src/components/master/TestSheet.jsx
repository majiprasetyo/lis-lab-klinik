import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Search } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea, num } from "@/components/common/Field";
import { PilihAlat } from "@/components/common/PilihAlat";
import { ReferensiTindakanPcare } from "@/components/master/ReferensiTindakanPcare";
import { PilihLoinc, StatusKodeLoinc } from "@/components/master/PilihLoinc";
import { daftarAktif } from "@/lib/lab-api";
import { simpanData } from "@/lib/server-fns";
import { ATURAN_PROLAMIS, ATURAN_SKRINING } from "@/lib/frekuensi-bpjs";
import { useAuth } from "@/lib/AuthContext";
import { isAdmin } from "@/lib/roles";
import { MODE_KIRIM, FIELD_MCU } from "@/lib/pcare-bridging";
import { OPSI_DASAR_SURAT } from "@/lib/surat";
import { JENIS_TANPA_SPESIMEN } from "@/lib/spesimen";

const KOSONG = {
  kode: "",
  nama: "",
  bagian: "",
  metode: "",
  alat: "",
  satuan: "",
  jenis_spesimen: "",
  batas_linearitas_bawah: "",
  batas_linearitas_atas: "",
  target_tat_menit: "",
  persiapan_pasien: "",
  desimal: "",
  tipe_hasil: "numerik",
  loinc_code: "",
  loinc_display: "",
  ucum_unit: "",
  faktor_ke_ucum: "",
  specimen_snomed_code: "",
  specimen_snomed_display: "",
  urutan: "",
  tarif: "",
  tarif_bpjs: "",
  dijamin_bpjs: false,
  grup_frekuensi_bpjs: "",
  frekuensi_prolanis: "",
  frekuensi_skrining: "",
  jarak_min_hari: "",
  kd_tindakan_pcare: "",
  mode_kirim_pcare: "manual",
  field_mcu_pcare: "",
  kode_elabkesda: "",
  opsi_hasil: "",
  nilai_normal_teks: "",
  tes_narkoba: false,
  dasar_surat: [],
};

/** Teks bebas (satu opsi per baris atau dipisah koma) → daftar opsi hasil. */
function keOpsi(teks) {
  return String(teks || "")
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const BAGIAN = [
  "Hematologi",
  "Kimia Klinik",
  "Urinalisis",
  "Feses",
  "Imunoserologi",
  "Molekuler",
  "Mikrobiologi",
  "Toksikologi",
  "Pemeriksaan Umum",
];

export function TestSheet({ open, onOpenChange, test, onSaved }) {
  const { user } = useAuth();
  // Pemetaan PCare hanya boleh diubah admin.
  const bolehPcare = isAdmin(user);
  const simpan = useServerFn(simpanData);
  const [form, setForm] = useState(KOSONG);
  const [saving, setSaving] = useState(false);
  const [alatList, setAlatList] = useState([]);
  const [refOpen, setRefOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    daftarAktif("Instrument", { status: "aktif" }, { sort: "nama_alat", limit: 500 })
      .then(setAlatList)
      .catch(() => setAlatList([]));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setForm(
      test
        ? {
            ...KOSONG,
            ...test,
            batas_linearitas_bawah: test.batas_linearitas_bawah ?? "",
            batas_linearitas_atas: test.batas_linearitas_atas ?? "",
            target_tat_menit: test.target_tat_menit ?? "",
            desimal: test.desimal ?? "",
            faktor_ke_ucum: test.faktor_ke_ucum ?? "",
            urutan: test.urutan ?? "",
            tarif: test.tarif ?? "",
            tarif_bpjs: test.tarif_bpjs ?? "",
            dijamin_bpjs: !!test.dijamin_bpjs,
            grup_frekuensi_bpjs: test.grup_frekuensi_bpjs || "",
            frekuensi_prolanis: test.frekuensi_prolanis || "",
            frekuensi_skrining: test.frekuensi_skrining || "",
            jarak_min_hari: test.jarak_min_hari ?? "",
            kd_tindakan_pcare: test.kd_tindakan_pcare || "",
            mode_kirim_pcare: test.mode_kirim_pcare || "manual",
            field_mcu_pcare: test.field_mcu_pcare || "",
            kode_elabkesda: test.kode_elabkesda || "",
            opsi_hasil: Array.isArray(test.opsi_hasil) ? test.opsi_hasil.join("\n") : "",
            nilai_normal_teks: test.nilai_normal_teks || "",
            tes_narkoba: !!test.tes_narkoba,
            dasar_surat: Array.isArray(test.dasar_surat) ? test.dasar_surat : [],
          }
        : KOSONG
    );
  }, [open, test]);

  function set(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function simpanForm() {
    if (!form.kode.trim() || !form.nama.trim() || !form.bagian) {
      toast.error("Kode, nama, dan bagian wajib diisi");
      return;
    }
    setSaving(true);
    try {
      await simpan({
        data: {
          tabel: "Test",
          aksi: test ? "update" : "create",
          id: test?.id,
          data: {
            kode: form.kode.trim(),
            nama: form.nama.trim(),
            bagian: form.bagian,
            metode: form.metode,
            alat: form.alat,
            satuan: form.satuan,
            jenis_spesimen: form.jenis_spesimen,
            batas_linearitas_bawah: num(form.batas_linearitas_bawah),
            batas_linearitas_atas: num(form.batas_linearitas_atas),
            target_tat_menit: num(form.target_tat_menit),
            persiapan_pasien: form.persiapan_pasien,
            desimal: num(form.desimal),
            tipe_hasil: form.tipe_hasil || "numerik",
            loinc_code: (form.loinc_code || "").trim(),
            loinc_display: (form.loinc_display || "").trim(),
            ucum_unit: (form.ucum_unit || "").trim(),
            faktor_ke_ucum: num(form.faktor_ke_ucum),
            specimen_snomed_code: (form.specimen_snomed_code || "").trim(),
            specimen_snomed_display: (form.specimen_snomed_display || "").trim(),
            urutan: num(form.urutan),
            tarif: num(form.tarif),
            tarif_bpjs: num(form.tarif_bpjs),
            dijamin_bpjs: !!form.dijamin_bpjs,
            grup_frekuensi_bpjs: (form.grup_frekuensi_bpjs || "").trim(),
            frekuensi_prolanis: form.frekuensi_prolanis || "",
            frekuensi_skrining: form.frekuensi_skrining || "",
            jarak_min_hari: num(form.jarak_min_hari),
            kd_tindakan_pcare: (form.kd_tindakan_pcare || "").trim(),
            mode_kirim_pcare: form.mode_kirim_pcare || "manual",
            field_mcu_pcare: (form.field_mcu_pcare || "").trim(),
            kode_elabkesda: (form.kode_elabkesda || "").trim(),
            opsi_hasil: keOpsi(form.opsi_hasil),
            nilai_normal_teks: (form.nilai_normal_teks || "").trim(),
            tes_narkoba: !!form.tes_narkoba,
            dasar_surat: form.dasar_surat || [],
          },
        },
      });
      toast.success(test ? "Pemeriksaan diperbarui" : "Pemeriksaan ditambahkan");
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan pemeriksaan");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-[420px]">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="text-[15px]">
            {test ? "Ubah pemeriksaan" : "Tambah pemeriksaan"}
          </SheetTitle>
        </SheetHeader>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Kode" required>
              <Input value={form.kode} onChange={(e) => set("kode", e.target.value)} />
            </Field>
            <Field label="Bagian" required>
              <Select value={form.bagian} onChange={(e) => set("bagian", e.target.value)}>
                <option value="">— Pilih —</option>
                {BAGIAN.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Nama pemeriksaan" required>
            <Input value={form.nama} onChange={(e) => set("nama", e.target.value)} />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Tarif (Rp)" hint="Tarif pemeriksaan satuan.">
              <Input
                type="number"
                min="0"
                value={form.tarif}
                onChange={(e) => set("tarif", e.target.value)}
              />
            </Field>
            <Field label="Kode e-Labkesda" hint="ID pemeriksaan di e-Labkesda.">
              <Input
                value={form.kode_elabkesda}
                maxLength={40}
                onChange={(e) => set("kode_elabkesda", e.target.value)}
              />
            </Field>
          </div>

          <Field
            label="Parameter tes narkoba"
            hint="Bila ya, hasil tes ini menjadi dasar Surat Keterangan Bebas Narkoba (semua parameter narkoba harus Negatif). Sebaiknya bertipe hasil kualitatif dengan opsi Negatif / Positif."
          >
            <Select
              value={form.tes_narkoba ? "ya" : "tidak"}
              onChange={(e) => set("tes_narkoba", e.target.value === "ya")}
            >
              <option value="tidak">Bukan parameter narkoba</option>
              <option value="ya">Ya — parameter tes narkoba (NAPZA)</option>
            </Select>
          </Field>

          <Field
            label="Dasar surat keterangan"
            hint="Hasil tes yang dicentang ikut tercetak di surat tersebut, mis. tinggi/berat badan & tensi untuk surat sehat, tes Ishihara untuk surat buta warna."
          >
            <div className="flex flex-col gap-1.5 pt-1">
              {OPSI_DASAR_SURAT.map(([nilai, label]) => (
                <label key={nilai} className="flex items-center gap-2 text-[12px]">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5"
                    checked={(form.dasar_surat || []).includes(nilai)}
                    onChange={(e) =>
                      set(
                        "dasar_surat",
                        e.target.checked
                          ? [...new Set([...(form.dasar_surat || []), nilai])]
                          : (form.dasar_surat || []).filter((v) => v !== nilai)
                      )
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
          </Field>

          <div className="space-y-2 rounded border border-border bg-muted/40 p-3">
            <div className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              Penjaminan BPJS non kapitasi
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tarif BPJS (Rp)" hint="Tarif klaim non kapitasi.">
                <Input
                  type="number"
                  min="0"
                  value={form.tarif_bpjs}
                  onChange={(e) => set("tarif_bpjs", e.target.value)}
                />
              </Field>
              <Field label="Dijamin BPJS" hint="Peringatan muncul bila tes tidak dijamin.">
                <Select
                  value={form.dijamin_bpjs ? "ya" : "tidak"}
                  onChange={(e) => set("dijamin_bpjs", e.target.value === "ya")}
                >
                  <option value="tidak">Tidak dijamin</option>
                  <option value="ya">Dijamin BPJS</option>
                </Select>
              </Field>
            </div>
            <Field
              label="Grup frekuensi"
              hint="Tes dengan grup sama dihitung bersama, mis. glukosa_puasa."
            >
              <Input
                value={form.grup_frekuensi_bpjs}
                maxLength={60}
                onChange={(e) => set("grup_frekuensi_bpjs", e.target.value)}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Frekuensi Prolanis / PRB">
                <Select
                  value={form.frekuensi_prolanis}
                  onChange={(e) => set("frekuensi_prolanis", e.target.value)}
                >
                  <option value="">— Tanpa aturan —</option>
                  {ATURAN_PROLAMIS.map(([nilai, label]) => (
                    <option key={nilai} value={nilai}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Frekuensi Skrining">
                <Select
                  value={form.frekuensi_skrining}
                  onChange={(e) => set("frekuensi_skrining", e.target.value)}
                >
                  <option value="">— Tanpa aturan —</option>
                  {ATURAN_SKRINING.map(([nilai, label]) => (
                    <option key={nilai} value={nilai}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            {form.frekuensi_prolanis === "jarak_min_hari" ||
            form.frekuensi_skrining === "jarak_min_hari" ? (
              <Field label="Jarak minimal (hari)" hint="mis. 90 untuk HbA1c.">
                <Input
                  type="number"
                  min="1"
                  value={form.jarak_min_hari}
                  onChange={(e) => set("jarak_min_hari", e.target.value)}
                />
              </Field>
            ) : null}
          </div>

          <div className="space-y-2 rounded border border-border bg-muted/40 p-3">
            <div className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              BPJS · Pemetaan PCare
            </div>
            <p className="text-[11px] leading-snug text-muted-foreground">
              {bolehPcare
                ? "Isi dari katalog WS PCare. Mode manual berarti pemeriksaan tidak dikirim lewat WS."
                : "Hanya admin yang dapat mengubah pemetaan PCare."}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Kode tindakan PCare" hint="Katalog tindakan WS PCare.">
                <Input
                  value={form.kd_tindakan_pcare || ""}
                  maxLength={40}
                  disabled={!bolehPcare}
                  onChange={(e) => set("kd_tindakan_pcare", e.target.value)}
                />
              </Field>
              <Field label="Mode kirim" hint="Tindakan / MCU / Manual.">
                <Select
                  value={form.mode_kirim_pcare || "manual"}
                  disabled={!bolehPcare}
                  onChange={(e) => set("mode_kirim_pcare", e.target.value)}
                >
                  {MODE_KIRIM.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 w-full gap-1.5 text-[11px]"
              disabled={!bolehPcare}
              onClick={() => setRefOpen(true)}
            >
              <Search className="h-3.5 w-3.5" />
              Ambil referensi tindakan dari PCare
            </Button>
            {form.mode_kirim_pcare === "mcu" ? (
              <Field
                label="Field MCU PCare"
                hint={`mis. ${FIELD_MCU.slice(0, 4)
                  .map(([v]) => v)
                  .join(", ")}`}
              >
                <Input
                  list="field-mcu-pcare"
                  value={form.field_mcu_pcare || ""}
                  maxLength={60}
                  disabled={!bolehPcare}
                  onChange={(e) => set("field_mcu_pcare", e.target.value)}
                />
                <datalist id="field-mcu-pcare">
                  {FIELD_MCU.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </datalist>
              </Field>
            ) : null}
          </div>

          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Kode LOINC" hint="Untuk SATUSEHAT, mis. 2345-7.">
                <Input
                  value={form.loinc_code || ""}
                  maxLength={20}
                  onChange={(e) => set("loinc_code", e.target.value.trim().toUpperCase())}
                />
                <span className="mt-1 block">
                  <StatusKodeLoinc kode={form.loinc_code} />
                </span>
              </Field>
              <Field label="Nama LOINC" hint="mis. Glucose [Mass/volume] in Serum.">
                <Input
                  value={form.loinc_display || ""}
                  maxLength={160}
                  onChange={(e) => set("loinc_display", e.target.value)}
                />
              </Field>
            </div>
            <PilihLoinc
              namaTes={form.nama}
              spesimen={form.jenis_spesimen}
              satuan={form.satuan}
              onPilih={(r) => {
                set("loinc_code", r.code);
                set("loinc_display", r.display);
              }}
            />
          </div>

          <div className="rounded border border-border bg-muted/40 p-3">
            <div className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              SATUSEHAT
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Satuan UCUM" hint="mis. mg/dL, mmol/L.">
                <Input
                  value={form.ucum_unit || ""}
                  maxLength={40}
                  onChange={(e) => set("ucum_unit", e.target.value)}
                />
              </Field>
              <Field label="Faktor konversi" hint="Nilai lokal × faktor = nilai UCUM.">
                <Input
                  type="number"
                  step="any"
                  value={form.faktor_ke_ucum}
                  onChange={(e) => set("faktor_ke_ucum", e.target.value)}
                />
              </Field>
              <Field label="Kode SNOMED spesimen" hint="mis. 119364003.">
                <Input
                  value={form.specimen_snomed_code || ""}
                  maxLength={40}
                  onChange={(e) => set("specimen_snomed_code", e.target.value)}
                />
              </Field>
              <Field label="Nama SNOMED spesimen" hint="mis. Serum specimen.">
                <Input
                  value={form.specimen_snomed_display || ""}
                  maxLength={160}
                  onChange={(e) => set("specimen_snomed_display", e.target.value)}
                />
              </Field>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Metode">
              <Input value={form.metode} onChange={(e) => set("metode", e.target.value)} />
            </Field>
            <Field label="Alat" hint="Pilih dari inventaris alat aktif.">
              <PilihAlat
                value={form.alat}
                onChange={(v) => set("alat", v)}
                instruments={alatList}
              />
            </Field>
            <Field label="Satuan">
              <Input value={form.satuan} onChange={(e) => set("satuan", e.target.value)} />
            </Field>
            <Field
              label="Jenis spesimen"
              hint="Pilih “Tanpa spesimen” untuk pemeriksaan langsung (TB, BB, tensi, Ishihara): tanpa label & sampling."
            >
              <Input
                list="jenis-spesimen-pilihan"
                value={form.jenis_spesimen}
                onChange={(e) => set("jenis_spesimen", e.target.value)}
              />
              <datalist id="jenis-spesimen-pilihan">
                {[JENIS_TANPA_SPESIMEN, "Darah EDTA", "Serum", "Urine", "Feses", "Sputum"].map((v) => (
                  <option key={v} value={v} />
                ))}
              </datalist>
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Linearitas bawah">
              <Input
                type="number"
                step="any"
                value={form.batas_linearitas_bawah}
                onChange={(e) => set("batas_linearitas_bawah", e.target.value)}
              />
            </Field>
            <Field label="Linearitas atas">
              <Input
                type="number"
                step="any"
                value={form.batas_linearitas_atas}
                onChange={(e) => set("batas_linearitas_atas", e.target.value)}
              />
            </Field>
            <Field label="Target TAT (menit)">
              <Input
                type="number"
                value={form.target_tat_menit}
                onChange={(e) => set("target_tat_menit", e.target.value)}
              />
            </Field>
            <Field label="Jumlah desimal">
              <Input
                type="number"
                value={form.desimal}
                onChange={(e) => set("desimal", e.target.value)}
              />
            </Field>
            <Field label="Tipe hasil">
              <Select value={form.tipe_hasil} onChange={(e) => set("tipe_hasil", e.target.value)}>
                <option value="numerik">Numerik</option>
                <option value="kualitatif">Kualitatif</option>
              </Select>
            </Field>
            <Field label="Urutan tampil">
              <Input
                type="number"
                value={form.urutan}
                onChange={(e) => set("urutan", e.target.value)}
              />
            </Field>
          </div>

          <div className="rounded border border-border bg-muted/40 p-3">
            <div className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              Isian hasil kualitatif
            </div>
            <Field
              label="Opsi isian hasil"
              hint="Satu opsi per baris (boleh juga dipisah koma). Bila diisi, form input hasil menampilkan dropdown opsi ini dan petugas tetap dapat mengetik manual."
            >
              <Textarea
                rows={4}
                value={form.opsi_hasil}
                onChange={(e) => set("opsi_hasil", e.target.value)}
                placeholder={"REAKTIF\nNON REAKTIF"}
              />
            </Field>
            <Field
              label="Nilai normal (teks)"
              className="mt-3"
              hint="mis. NON REAKTIF / Negatif — ditampilkan sebagai acuan pada input hasil."
            >
              <Input
                value={form.nilai_normal_teks}
                maxLength={120}
                onChange={(e) => set("nilai_normal_teks", e.target.value)}
              />
            </Field>
          </div>

          <Field label="Persiapan pasien">
            <Textarea
              rows={3}
              value={form.persiapan_pasien}
              onChange={(e) => set("persiapan_pasien", e.target.value)}
            />
          </Field>
        </div>

        <div className="flex justify-end gap-2 border-t border-border p-3">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button size="sm" onClick={simpanForm} disabled={saving}>
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Simpan
          </Button>
        </div>
      </SheetContent>
      <ReferensiTindakanPcare
        open={refOpen}
        onOpenChange={setRefOpen}
        onPilih={(r) => set("kd_tindakan_pcare", r.kd_tindakan)}
      />
    </Sheet>
  );
}