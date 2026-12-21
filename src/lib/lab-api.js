import { base44 } from "@/api/base44Client";

const OPSI = { sort: "urutan", limit: 500 };

function keArray(res) {
  if (Array.isArray(res)) return res;
  return res?.items || [];
}

/** Daftar record aktif (belum ditandai terhapus). */
export async function daftarAktif(tabel, query = {}, opsi = OPSI) {
  const res = await base44.entities[tabel].filter(
    { is_deleted: { $ne: true }, ...query },
    opsi
  );
  return keArray(res);
}

/** Ambil seluruh record aktif lintas halaman cursor agar tidak terpotong batas limit. */
export async function daftarAktifSemua(tabel, query = {}, opsi = {}, maksHalaman = 20) {
  const filter = { is_deleted: { $ne: true }, ...query };
  const limit = Math.min(Math.max(Number(opsi?.limit) || 2000, 1), 5000);
  const hasil = [];
  let cursor = null;

  for (let hal = 0; hal < maksHalaman; hal += 1) {
    const reqOpsi = cursor ? { ...opsi, limit, cursor } : { ...opsi, limit };
    const res = await base44.entities[tabel].filter(filter, reqOpsi);
    const items = keArray(res);
    hasil.push(...items);
    if (!res?.has_more || !res?.next_cursor || !items.length) break;
    cursor = res.next_cursor;
  }

  return hasil;
}

/** Ambil record aktif berdasarkan daftar nilai `$in` yang dipecah per batch & dipaginasi penuh. */
export async function daftarAktifPerBatch(
  tabel,
  field,
  nilaiList = [],
  opsi = {},
  ukuranBatch = 150
) {
  const unik = [...new Set(nilaiList.filter(Boolean))];
  if (!unik.length) return [];

  const potongan = [];
  for (let i = 0; i < unik.length; i += ukuranBatch) {
    potongan.push(unik.slice(i, i + ukuranBatch));
  }

  const hasilBatch = await Promise.all(
    potongan.map((batch) => daftarAktifSemua(tabel, { [field]: { $in: batch } }, opsi))
  );
  return hasilBatch.flat();
}

export async function daftarSemua(tabel, query = {}, opsi = { sort: "-created_date", limit: 500 }) {
  const res = await base44.entities[tabel].filter(query, opsi);
  return keArray(res);
}

export async function satuRecord(tabel, query) {
  const list = await daftarAktif(tabel, query, { limit: 1 });
  return list[0] || null;
}