import { Field, Input, Select } from "@/components/common/Field";
import { PILIHAN_CEPAT_ICD10 } from "@/lib/icd10";

/**
 * Isian diagnosis ICD-10 order — kode, nama diagnosis, dan dokter yang menyetujui.
 * Tanpa nilai bawaan: kode harus dipilih/diisi pengguna (boleh lewat pilihan cepat).
 */
export function DiagnosisIcdFields({ nilai, onUbah }) {
  const kode = nilai.diagnosis_icd10_kode || "";

  function pilihCepat(e) {
    const p = PILIHAN_CEPAT_ICD10.find((x) => x.kode === e.target.value);
    if (!p) return;
    onUbah("diagnosis_icd10_kode", p.kode);
    onUbah("diagnosis_icd10_display", p.display);
  }

  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Field
        label="Pilihan cepat ICD-10"
        hint="Memilih salah satu akan mengisi kode dan nama diagnosis di bawah"
        className="md:col-span-2"
      >
        <Select value="" onChange={pilihCepat}>
          <option value="">— Pilih diagnosis cepat —</option>
          {PILIHAN_CEPAT_ICD10.map((p) => (
            <option key={p.kode} value={p.kode}>
              {p.kode} — {p.display}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Kode ICD-10" required hint="Contoh: Z01.7">
        <Input
          value={kode}
          onChange={(e) => onUbah("diagnosis_icd10_kode", e.target.value.toUpperCase())}
          placeholder="Z01.7"
        />
      </Field>
      <Field label="Nama diagnosis ICD-10" required>
        <Input
          value={nilai.diagnosis_icd10_display || ""}
          onChange={(e) => onUbah("diagnosis_icd10_display", e.target.value)}
          placeholder="Laboratory examination"
        />
      </Field>
      <Field
        label="Diagnosis disetujui oleh"
        hint="Nama dokter yang menyetujui diagnosis"
        className="md:col-span-2"
      >
        <Input
          value={nilai.diagnosis_disetujui_oleh || ""}
          onChange={(e) => onUbah("diagnosis_disetujui_oleh", e.target.value)}
          placeholder="mis. dr. Nama Dokter, Sp.PK"
        />
      </Field>
    </div>
  );
}