// Tes satuan & paket yang paling sering dipakai 90 hari terakhir — dasar chip cepat pendaftaran.
// Order lama tanpa penanda paket dideteksi dari cakupan tes paket (≥80%).
// Hasil di-cache 1 jam di memori modul agar form tetap cepat.

const TTL_MS = 60 * 60 * 1000;
const AMBANG_CAKUPAN = 0.8;
const CADANGAN = ["GDS", "GDP", "Kolesterol Total", "Asam Urat", "HbA1c", "Hemoglobin"];

let simpanan = { waktu: 0, hasil: null };

/** Ambil seluruh baris (dengan cursor) sampai batas aman. */
async function semua(entitas, query, maks = 4000) {
  const baris = [];
  let cursor;
  do {
    const opsi = { limit: 500, sort: "-created_date" };
    if (cursor) opsi.cursor = cursor;
    const page = await entitas.filter(query, opsi);
    baris.push(...(page?.items || []));
    cursor = page?.has_more ? page.next_cursor : null;
  } while (cursor && baris.length < maks);
  return baris;
}

export async function seringDipakai(base44, { hari = 90, batasTes = 10, batasPaket = 6 } = {}) {
  const sekarang = Date.now();
  if (simpanan.hasil && sekarang - simpanan.waktu < TTL_MS) return simpanan.hasil;

  const svc = base44.asServiceRole;
  const sejak = new Date(sekarang - hari * 86400000).toISOString();

  const [items, paketMaster, tesMaster, batal] = await Promise.all([
    semua(svc.entities.OrderItem, { is_deleted: { $ne: true }, created_date: { $gte: sejak } }),
    semua(svc.entities.Paket, { is_deleted: { $ne: true } }, 500),
    semua(svc.entities.Test, { is_deleted: { $ne: true } }, 2000),
    semua(svc.entities.Order, { status: "batal", created_date: { $gte: sejak } }, 2000),
  ]);

  const paketAktif = paketMaster.filter(
    (p) => p.aktif !== false && Array.isArray(p.test_kode) && p.test_kode.length >= 2
  );
  const paketPerId = new Map(paketMaster.map((p) => [p.id, p]));
  const paketPerKode = new Map(paketMaster.filter((p) => p.kode).map((p) => [p.kode, p]));
  const kunciPaket = (p) => p.kode || p.id;
  const kodePerNama = new Map(tesMaster.map((t) => [String(t.nama || "").toLowerCase(), t.kode]));

  const dibatalkan = new Set(batal.map((o) => o.id));

  // Kelompokkan item per order (order batal diabaikan).
  const perOrder = new Map();
  items.forEach((it) => {
    if (!it.order_id || !it.test_kode || dibatalkan.has(it.order_id)) return;
    if (!perOrder.has(it.order_id)) perOrder.set(it.order_id, []);
    perOrder.get(it.order_id).push(it);
  });

  const hitungTes = new Map();
  const hitungPaket = new Map();
  const tambah = (map, kunci) => map.set(kunci, (map.get(kunci) || 0) + 1);

  perOrder.forEach((daftar) => {
    const kode = new Set();
    const ditandai = new Set();
    const terpakai = new Set();

    // 1. Item dengan penanda paket langsung diklaim paketnya.
    daftar.forEach((it) => {
      kode.add(it.test_kode);
      const penanda = it.paket_id || it.paket_kode;
      if (!penanda) return;
      ditandai.add(penanda);
      terpakai.add(it.test_kode);
    });

    ditandai.forEach((penanda) => {
      const p = paketPerId.get(penanda) || paketPerKode.get(penanda);
      tambah(hitungPaket, p ? kunciPaket(p) : penanda);
    });

    // 2. Order tanpa penanda: deteksi paket dari cakupan tes ≥ 80%.
    const sisa = [...kode].filter((k) => !terpakai.has(k));
    const kandidat = [];
    if (sisa.length) {
      paketAktif.forEach((p) => {
        const ada = p.test_kode.filter((k) => sisa.includes(k)).length;
        if (!ada) return;
        const cakupan = ada / p.test_kode.length;
        if (cakupan >= AMBANG_CAKUPAN) {
          kandidat.push({ p, cakupan, jumlah: p.test_kode.length });
        }
      });
    }
    kandidat.sort((a, b) => b.cakupan - a.cakupan || b.jumlah - a.jumlah);

    kandidat.forEach(({ p }) => {
      const bebas = p.test_kode.filter((k) => !terpakai.has(k));
      if (bebas.length / p.test_kode.length < AMBANG_CAKUPAN) return;
      bebas.forEach((k) => terpakai.add(k));
      tambah(hitungPaket, kunciPaket(p));
    });

    // 3. Sisa tes yang tidak diklaim paket = pemesanan satuan.
    kode.forEach((k) => {
      if (!terpakai.has(k)) tambah(hitungTes, k);
    });
  });

  const paket = [...hitungPaket.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, batasPaket)
    .map(([paket_kode, jumlah]) => ({ paket_kode, jumlah }));

  const tes = [...hitungTes.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, batasTes)
    .map(([test_kode, jumlah]) => ({ test_kode, jumlah }));

  // Lengkapi chip "Sering dipilih" bila pemesanan satuan masih sedikit.
  if (tes.length < 5) {
    const sudah = new Set(tes.map((t) => t.test_kode));
    CADANGAN.forEach((nama) => {
      if (tes.length >= 5) return;
      const kode = kodePerNama.get(nama.toLowerCase());
      if (kode && !sudah.has(kode)) {
        tes.push({ test_kode: kode, jumlah: 0 });
        sudah.add(kode);
      }
    });
  }

  const hasil = { tes, paket };
  simpanan = { waktu: sekarang, hasil };
  return hasil;
}