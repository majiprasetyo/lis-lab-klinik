// Laporan waktu tunggu (TAT): menit dari penerimaan spesimen ke validasi hasil,
// dibandingkan target TAT pada master pemeriksaan.
function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

export async function laporanTat(base44, { from, to }) {
  const svc = base44.asServiceRole;
  const mulai = new Date(`${from}T00:00:00+07:00`).toISOString();
  const selesai = new Date(`${to}T23:59:59.999+07:00`).toISOString();

  const hasil = daftar(
    await svc.entities.Result.filter(
      {
        status: "divalidasi",
        is_deleted: { $ne: true },
        waktu_validasi: { $gte: mulai, $lte: selesai },
      },
      { sort: "-waktu_validasi", limit: 2000 }
    )
  );
  if (!hasil.length) return { rows: [] };

  const orderIds = [...new Set(hasil.map((h) => h.order_id).filter(Boolean))];
  const [orders, specimens, tests] = await Promise.all([
    svc.entities.Order.filter({ id: { $in: orderIds }, is_deleted: { $ne: true } }, { limit: 500 }),
    svc.entities.Specimen.filter(
      { order_id: { $in: orderIds }, is_deleted: { $ne: true } },
      { limit: 1000 }
    ),
    svc.entities.Test.filter(
      { kode: { $in: [...new Set(hasil.map((h) => h.test_kode).filter(Boolean))] }, is_deleted: { $ne: true } },
      { limit: 500 }
    ),
  ]);

  const petaOrder = new Map(daftar(orders).map((o) => [o.id, o]));
  const petaTest = Object.fromEntries(daftar(tests).map((t) => [t.kode, t]));

  // Waktu mulai TAT paling awal per order (waktu sampling / terima spesimen).
  const terima = new Map();
  daftar(specimens).forEach((s) => {
    const mulai = s.waktu_terima || s.waktu_ambil;
    if (!mulai) return;
    if (s.status === "ditolak") return;
    const ada = terima.get(s.order_id);
    if (!ada || String(mulai) < String(ada)) terima.set(s.order_id, mulai);
  });

  const rows = hasil
    .map((h) => {
      const order = petaOrder.get(h.order_id);
      if (!order) return null;
      const test = petaTest[h.test_kode] || null;
      const mulaiTat = terima.get(h.order_id);
      const menit =
        mulaiTat && h.waktu_validasi
          ? Math.round((new Date(h.waktu_validasi) - new Date(mulaiTat)) / 60000)
          : null;
      const target = test?.target_tat_menit ? Number(test.target_tat_menit) : null;
      return {
        order_id: order.id,
        no_lab: order.no_lab,
        nama_pasien: order.nama_pasien,
        bagian: h.bagian || order.bagian || "Lain-lain",
        test_nama: h.test_nama,
        waktu_terima: mulaiTat || "",
        waktu_validasi: h.waktu_validasi || "",
        menit,
        target,
        memenuhi: menit === null || !target ? null : menit <= target,
      };
    })
    .filter(Boolean);

  return { rows };
}