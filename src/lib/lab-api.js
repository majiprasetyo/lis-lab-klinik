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

export async function daftarSemua(tabel, query = {}, opsi = { sort: "-created_date", limit: 500 }) {
  const res = await base44.entities[tabel].filter(query, opsi);
  return keArray(res);
}

export async function satuRecord(tabel, query) {
  const list = await daftarAktif(tabel, query, { limit: 1 });
  return list[0] || null;
}