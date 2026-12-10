// FKTP mitra BPJS: klinik/FKTP tanpa laboratorium yang merujuk pasiennya ke Labkes.
// Tes yang ditanggung FKTP (mis. darah rutin) ditagihkan ke FKTP per bulan dengan
// tarif umum; tes lain dibayar pasien. Dipakai di browser (pratinjau) dan server (kasir).

export const LABEL_PENJAMIN = {
  umum: "Umum",
  bpjs: "BPJS",
  fktp_mitra: "FKTP mitra",
};

export const LABEL_JENIS_INSTANSI = {
  umum: "Instansi / perusahaan",
  fktp_mitra: "FKTP mitra BPJS",
};

/** Himpunan kode tes/paket yang ditanggung satu FKTP mitra. */
export function kodeDicover(instansi) {
  return new Set(
    (Array.isArray(instansi?.tes_dicover) ? instansi.tes_dicover : [])
      .map((k) => String(k || "").trim())
      .filter(Boolean)
  );
}

/**
 * Pisahkan baris tagihan ({kode, tarif, ...}) menjadi bagian FKTP dan bagian pasien.
 * Paket hanya ditanggung bila kode paketnya sendiri ada di daftar (tarif paket tidak dipecah).
 */
export function pisahCakupan(baris, dicover) {
  const fktp = [];
  const pasien = [];
  for (const b of baris || []) (dicover?.has(b.kode) ? fktp : pasien).push(b);
  const jumlah = (rows) => rows.reduce((n, r) => n + (Number(r.tarif) || 0), 0);
  return { fktp, pasien, totalFktp: jumlah(fktp), totalPasien: jumlah(pasien) };
}
