export const STATUS_BAYAR = {
  belum_bayar: { label: "Belum bayar", tone: "gray" },
  lunas: { label: "Lunas", tone: "green" },
  dibebaskan: { label: "Dibebaskan", tone: "blue" },
  ditagihkan: { label: "Ditagihkan instansi", tone: "purple" },
  dibatalkan: { label: "Dibatalkan", tone: "red" },
};

export function metaBayar(status) {
  return STATUS_BAYAR[status] || STATUS_BAYAR.belum_bayar;
}

export const JENIS_BAYAR = [
  { value: "bayar_langsung", label: "Bayar langsung" },
  { value: "dibebaskan", label: "Dibebaskan / gratis" },
  { value: "tagihan_instansi", label: "Tagihan instansi" },
];

export const METODE_BAYAR = [
  { value: "tunai", label: "Tunai" },
  { value: "qris", label: "QRIS" },
  { value: "transfer", label: "Transfer" },
];

export function labelJenis(v) {
  return JENIS_BAYAR.find((j) => j.value === v)?.label || "—";
}

export function labelMetode(v) {
  return METODE_BAYAR.find((m) => m.value === v)?.label || "—";
}

const SATUAN = [
  "",
  "satu",
  "dua",
  "tiga",
  "empat",
  "lima",
  "enam",
  "tujuh",
  "delapan",
  "sembilan",
  "sepuluh",
  "sebelas",
];

function ucap(n) {
  if (n < 12) return SATUAN[n];
  if (n < 20) return `${ucap(n - 10)} belas`;
  if (n < 100) {
    const sisa = n % 10;
    return `${ucap(Math.floor(n / 10))} puluh${sisa ? ` ${ucap(sisa)}` : ""}`;
  }
  if (n < 200) return `seratus${n > 100 ? ` ${ucap(n - 100)}` : ""}`;
  if (n < 1000) {
    const sisa = n % 100;
    return `${ucap(Math.floor(n / 100))} ratus${sisa ? ` ${ucap(sisa)}` : ""}`;
  }
  if (n < 2000) return `seribu${n > 1000 ? ` ${ucap(n - 1000)}` : ""}`;
  if (n < 1000000) {
    const sisa = n % 1000;
    return `${ucap(Math.floor(n / 1000))} ribu${sisa ? ` ${ucap(sisa)}` : ""}`;
  }
  if (n < 1000000000) {
    const sisa = n % 1000000;
    return `${ucap(Math.floor(n / 1000000))} juta${sisa ? ` ${ucap(sisa)}` : ""}`;
  }
  const sisa = n % 1000000000;
  return `${ucap(Math.floor(n / 1000000000))} miliar${sisa ? ` ${ucap(sisa)}` : ""}`;
}

/** Terbilang rupiah untuk kwitansi. */
export function terbilang(nilai) {
  const n = Math.floor(Math.abs(Number(nilai) || 0));
  if (n === 0) return "nol rupiah";
  return `${ucap(n).trim()} rupiah`;
}