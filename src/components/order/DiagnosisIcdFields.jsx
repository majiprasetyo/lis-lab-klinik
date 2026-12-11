import { Field, Input } from "@/components/common/Field";

/**
 * Isian diagnosis ICD-10 order — kode dan nama diagnosis.
 * Order baru di pendaftaran terisi bawaan Z01.7 (pemeriksaan laboratorium).
 */
export function DiagnosisIcdFields({ nilai, onUbah }) {
  const kode = nilai.diagnosis_icd10_kode || "";

  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Field
        label="Kode ICD-10"
        required
        hint="Bawaan Z01.7 — ganti bila pengantar menyebut diagnosis lain"
      >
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
