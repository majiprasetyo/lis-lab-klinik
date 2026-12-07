// Label & pemetaan UI untuk bridging PCare tahap 2 (tanpa logika server).

export const STATUS_PCARE = [
  { value: "belum_dikirim", label: "Belum dikirim", tone: "gray" },
  { value: "sebagian", label: "Sebagian", tone: "yellow" },
  { value: "terkirim", label: "Terkirim", tone: "green" },
  { value: "gagal", label: "Gagal", tone: "red" },
  { value: "manual", label: "Manual", tone: "purple" },
  { value: "tidak_perlu", label: "Tidak perlu", tone: "gray" },
];

const STATUS_MAP = new Map(STATUS_PCARE.map((s) => [s.value, s]));

export function metaStatusPcare(status) {
  return STATUS_MAP.get(status) || STATUS_MAP.get("belum_dikirim");
}

export const MODE_KIRIM = [
  { value: "tindakan", label: "Tindakan" },
  { value: "mcu", label: "MCU" },
  { value: "manual", label: "Manual" },
];

export function labelModeKirim(mode) {
  return MODE_KIRIM.find((m) => m.value === mode)?.label || "Manual";
}

/** Field MCU PCare yang dikenal (bebas diketik pada master pemeriksaan). */
export const FIELD_MCU = [
  ["gulaDarahPuasa", "Gula darah puasa"],
  ["gulaDarahPostPrandial", "Gula darah post prandial"],
  ["kolesterolTotal", "Kolesterol total"],
  ["kolesterolLDL", "Kolesterol LDL"],
  ["kolesterolHDL", "Kolesterol HDL"],
  ["trigliserida", "Trigliserida"],
  ["ureum", "Ureum"],
  ["kreatinin", "Kreatinin"],
  ["hba1c", "HbA1c"],
];

export function labelFieldMcu(field) {
  return FIELD_MCU.find(([v]) => v === field)?.[1] || field || "—";
}