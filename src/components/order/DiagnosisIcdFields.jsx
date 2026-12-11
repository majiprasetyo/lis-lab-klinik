import { Field, Input, Select } from "@/components/common/Field";
import { PILIHAN_CEPAT_ICD10 } from "@/lib/icd10";

/**
 * Isian diagnosis ICD-10 order — kode dan nama diagnosis.
 * Order baru di pendaftaran terisi bawaan Z01.7 (pemeriksaan laboratorium).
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
      <Field label="Kode ICD-10" required hint="Bawaan Z01.7 — ganti bila pengantar menyebut diagnosis lain">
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
    </div>
  );
}