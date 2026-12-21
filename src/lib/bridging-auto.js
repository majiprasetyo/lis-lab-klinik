// Helper bersama untuk otomatisasi pengiriman latar belakang ke PCare BPJS & SATUSEHAT
// setelah seluruh hasil order selesai divalidasi (opt-in dari pengaturan admin).

/** Syarat aman agar order BPJS otomatis dikirim ke PCare saat selesai divalidasi. */
export function bolehAutoKirimPcare({ order, setting } = {}) {
  if (setting?.pcare_auto_validasi !== true) return false;
  if (!order || order.is_deleted) return false;
  if (order.penjamin !== "bpjs") return false;
  if (order.status !== "selesai") return false;
  if (!String(order.no_kartu_bpjs || "").trim()) return false;
  if (!String(order.jenis_layanan_bpjs || "").trim()) return false;
  if (["terkirim", "manual"].includes(order.pcare_status)) return false;
  return true;
}

/** Syarat aman agar order otomatis dikirim ke SATUSEHAT saat selesai divalidasi. */
export function bolehAutoKirimSatusehat({ order, pengaturan, submission, kurang = [] } = {}) {
  if (pengaturan?.auto_validasi !== true) return false;
  if (!order || order.is_deleted) return false;
  if (order.status !== "selesai") return false;
  if (pengaturan?.lingkungan === "production" && !pengaturan?.izin_production) return false;
  if (Array.isArray(kurang) && kurang.length > 0) return false;
  if (submission && !["sebagian", "gagal"].includes(submission.status)) return false;
  return true;
}

/**
 * Antrean berurutan dalam satu proses Node dengan deduplikasi per kunci (mis. order_id)
 * dan jeda antar pekerjaan agar validasi massal tidak membanjiri API eksternal (rate-limit).
 */
export function buatAntreanBerurutan(jedaMs = 300) {
  let rantai = Promise.resolve();
  const aktif = new Set();

  return function jalankan(kunci, tugas) {
    const id = String(kunci || "");
    if (id && aktif.has(id)) return Promise.resolve({ dilewati: true, alasan: "sedang_antre" });
    if (id) aktif.add(id);

    const hasil = rantai.then(async () => {
      try {
        return await tugas();
      } finally {
        if (id) aktif.delete(id);
        if (jedaMs > 0) {
          await new Promise((r) => setTimeout(r, jedaMs));
        }
      }
    });
    rantai = hasil.catch(() => {});
    return hasil;
  };
}
