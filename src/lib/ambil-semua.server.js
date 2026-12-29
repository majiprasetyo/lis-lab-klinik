// Ambil seluruh data untuk laporan & rekap. `filter(..., { limit })` biasa diam-diam membuang sisanya
// bila data melebihi batas, sehingga angka laporan terlihat wajar padahal tidak lengkap.

const PER_HALAMAN = 2000;
const PER_KUNCI = 50;

/** Semua baris yang cocok, berapa pun jumlahnya. */
export async function ambilSemua(entitas, query, opsi = {}) {
  const hasil = [];
  let cursor;
  do {
    const hal = await entitas.filter(query, {
      ...opsi,
      limit: PER_HALAMAN,
      cursor,
    });
    hasil.push(...hal.items);
    cursor = hal.has_more ? hal.next_cursor : null;
  } while (cursor);
  return hasil;
}

/** Semua baris yang `kolom`-nya ada di `nilai` (dipecah per kelompok agar kueri tidak terlalu panjang). */
export async function ambilSemuaPerKunci(entitas, kolom, nilai, query = {}, opsi = {}) {
  const unik = [...new Set((nilai || []).filter(Boolean))];
  const hasil = [];
  for (let i = 0; i < unik.length; i += PER_KUNCI) {
    const bagian = unik.slice(i, i + PER_KUNCI);
    hasil.push(...(await ambilSemua(entitas, { ...query, [kolom]: { $in: bagian } }, opsi)));
  }
  return hasil;
}
