/** Syarat order boleh masuk antrean kasir. */
export function lolosSyaratKlinis(order) {
  const pengirim = String(order?.pengirim_nama || "").trim();
  const diagnosis = String(order?.diagnosis_klinis || "").trim();
  const klarifikasi =
    !order?.pengantar_klarifikasi || !!String(order?.klarifikasi_hasil || "").trim();
  return !!pengirim && !!diagnosis && klarifikasi;
}

/** Status setelah order terdaftar: antrean kasir bila syarat terpenuhi. */
export function statusSetelahTerdaftar(order) {
  return lolosSyaratKlinis(order) ? "menunggu_bayar" : "terdaftar";
}