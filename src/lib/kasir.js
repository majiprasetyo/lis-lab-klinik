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
/**
 * Nominal cepat uang tunai: uang pas + pembulatan ke atas (50 rb, 100 rb, lalu pecahan besar).
 * Contoh total 220.000 → [220.000, 250.000, 300.000, 500.000].
 */
export function nominalCepat(total) {
  const t = Math.max(0, Math.round(Number(total) || 0));
  if (!t) return [];
  const naik = (n, kelipatan) => Math.ceil(n / kelipatan) * kelipatan;
  const kandidat = [
    naik(t, 10000),
    naik(t, 50000),
    naik(t, 100000),
    naik(t, 500000),
    naik(t, 1000000),
  ];
  const hasil = [t];
  for (const n of kandidat) {
    if (n > t && !hasil.includes(n)) hasil.push(n);
    if (hasil.length >= 4) break;
  }
  return hasil;
}

/**
 * Nomor referensi non-tunai (RRN QRIS 12 digit / no. referensi transfer) dianggap sah bila
 * memuat minimal 6 huruf/angka — mencegah isian asal seperti "-" atau "0".
 */
export function referensiValid(v) {
  return String(v || "").replace(/[^A-Za-z0-9]/g, "").length >= 6;
}

/** Nama kasir yang layak dicetak: jangan pernah mencetak alamat email. */
export function namaKasirCetak(p) {
  const nama = String(p?.kasir_nama || "").trim();
  return nama && !nama.includes("@") ? nama : "";
}

/** Label tahap salinan kwitansi: cetakan pertama asli, berikutnya "SALINAN ke-n". */
export function labelSalinan(ke) {
  const n = Number(ke) || 1;
  return n >= 2 ? `SALINAN ke-${n}` : "";
}

/**
 * Cari transaksi QRIS baru (belum pernah terlihat, belum dipakai) yang nominalnya
 * sama persis dengan total tagihan. Bila lebih dari satu tiba bersamaan, ambil yang paling awal.
 */
export function cariQrisBaruCocok(items, terlihat, total) {
  const target = Number(total) || 0;
  if (target <= 0 || !Array.isArray(items) || !(terlihat instanceof Set)) return null;
  const baru = items.filter((q) => q?.id && !terlihat.has(q.id)).reverse();
  return baru.find((q) => !q.dipakai && Number(q.nominal) === target && q.rrn) || null;
}

/**
 * Tentukan apakah kwitansi harus dicetak otomatis setelah pembayaran tersimpan.
 * Berlaku untuk seluruh pembayaran langsung (Tunai, QRIS, Transfer) saat saklar aktif.
 */
export function harusCetakOtomatisPembayaran(payload, preferensiAktif, paksaOtomatis = false) {
  if (paksaOtomatis) return true;
  return Boolean(preferensiAktif && payload?.jenis_bayar === "bayar_langsung");
}

/**
 * Pilih order antrean kasir berikutnya (selain order saat ini).
 * Prioritas CITO lebih dahulu, lalu permintaan paling awal (FIFO).
 */
export function pilihAntreanKasirBerikutnya(orders = [], currentOrderId = "") {
  const kandidat = (orders || [])
    .filter((o) => o && o.id && o.id !== currentOrderId && o.status === "menunggu_bayar")
    .sort((a, b) => {
      const ca = a.prioritas === "cito" ? 0 : 1;
      const cb = b.prioritas === "cito" ? 0 : 1;
      if (ca !== cb) return ca - cb;
      return String(a.tgl_permintaan || "").localeCompare(String(b.tgl_permintaan || ""));
    });
  const pertama = kandidat[0] || null;
  return {
    berikutnya: pertama
      ? {
          id: pertama.id,
          no_lab: pertama.no_lab || "",
          nama_pasien: pertama.nama_pasien || "",
          prioritas: pertama.prioritas || "rutin",
        }
      : null,
    jumlahMenunggu: kandidat.length,
  };
}

