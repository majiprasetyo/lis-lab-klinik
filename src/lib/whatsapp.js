// Konstanta, normalisasi nomor, dan template pesan WhatsApp Gateway (oxidezap/whatsapp-rust).

export const TEMPLATE_WA_VALIDASI_DEFAULT = [
  "Yth. Bapak/Ibu {nama},",
  "",
  "Hasil pemeriksaan laboratorium Anda (No. Lab: *{no_lab}*) di {nama_lab} telah *selesai divalidasi*.",
  "Terlampir lembar hasil pemeriksaan dalam format PDF.",
  "{baris_verifikasi}",
  "{baris_skm}",
  "",
  "Terima kasih telah mempercayakan pemeriksaan kesehatan Anda kepada kami.",
].join("\n");

export const TEMPLATE_WA_SERAH_DEFAULT = [
  "Yth. Bapak/Ibu {nama},",
  "",
  "Berikut kami sampaikan lembar hasil pemeriksaan laboratorium Anda (No. Lab: *{no_lab}*) dari {nama_lab}.",
  "{baris_verifikasi}",
  "{baris_skm}",
  "",
  "Terima kasih atas kunjungan Anda.",
].join("\n");

export const STATUS_GATEWAY_WA = {
  connected: { label: "Terhubung", tone: "green" },
  qr_ready: { label: "Menunggu scan QR", tone: "yellow" },
  starting: { label: "Memulai…", tone: "blue" },
  logged_out: { label: "Logout / perlu taut ulang", tone: "red" },
  disconnected: { label: "Terputus", tone: "red" },
  offline: { label: "Gateway tidak terjangkau", tone: "red" },
  belum_konfigurasi: { label: "Belum dikonfigurasi", tone: "gray" },
};

export const LABEL_JENIS_WA = {
  hasil_valid: "Hasil valid",
  serah_hasil: "Serah hasil",
  manual: "Kirim manual",
  tes: "Uji kirim",
  eksternal: "Aplikasi lain",
};

/** Normalisasi nomor HP Indonesia ke format internasional digit murni (mis. 62812xxx). */
export function normalisasiNomorWa(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length < 9 || digits.length > 16) return "";
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

/** Samarkan nomor HP untuk log audit: "628123456789" -> "62812****789". */
export function samarkanNomorWa(raw) {
  const d = normalisasiNomorWa(raw) || String(raw || "").replace(/\D/g, "");
  if (!d) return "—";
  if (d.length <= 6) return `${d.slice(0, 2)}****`;
  return `${d.slice(0, 5)}****${d.slice(-3)}`;
}

/** Ganti placeholder `{kunci}` pada template pesan WhatsApp lalu rapikan baris kosong berlebih. */
export function renderTemplateWa(template, vars = {}) {
  const teks = String(template || "").replace(/\{([a-z0-9_]+)\}/gi, (_, k) =>
    vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : ""
  );
  return teks.replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Susun pesan WA dari template; bila `baris_skm` aktif tetapi template lama belum memuat
 * `{baris_skm}` atau `{url_skm}`, sisipkan otomatis di bagian bawah agar tautan SKM tetap terkirim.
 */
export function susunPesanWa(template, vars = {}) {
  const dasar = renderTemplateWa(template, vars);
  const barisSkm = String(vars?.baris_skm || "").trim();
  if (!barisSkm) return dasar;
  const punyaPlaceholder = /\{(baris_skm|url_skm)\}/i.test(String(template || ""));
  if (punyaPlaceholder) return dasar;
  return dasar ? `${dasar}\n\n${barisSkm}` : barisSkm;
}

/**
 * Syarat aman untuk otomatis menandai order berstatus `diserahkan` (media WhatsApp)
 * setelah PDF hasil selesai divalidasi berhasil terkirim ke WhatsApp pasien.
 */
export function bolehAutoSerahWa({ jenis, cfg, lampiranPdf, order } = {}) {
  if (jenis !== "hasil_valid") return false;
  if (cfg?.wa_auto_tandai_serah !== true) return false;
  if (!lampiranPdf) return false;
  if (order?.status !== "selesai") return false;
  if ((order?.status_bayar || "belum_bayar") === "belum_bayar") return false;
  return true;
}
