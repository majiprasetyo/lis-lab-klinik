// Riwayat pemeriksaan BPJS pasien untuk cek frekuensi klaim non kapitasi.
function barisDari(hasil) {
  return Array.isArray(hasil) ? hasil : hasil?.items || [];
}

/** Item pemeriksaan dari order BPJS pasien yang tidak batal (beserta grup frekuensinya). */
export async function riwayatBpjsPasien(base44, { patient_id }) {
  const svc = base44.asServiceRole;
  const orders = barisDari(
    await svc.entities.Order.filter(
      {
        patient_id,
        penjamin: "bpjs",
        is_deleted: { $ne: true },
        status: { $ne: "batal" },
      },
      { sort: "-tgl_order", limit: 200 }
    )
  );
  if (!orders.length) return [];

  const tanggalOrder = new Map(
    orders.map((o) => [
      o.id,
      o.tgl_order || String(o.tgl_permintaan || "").slice(0, 10),
    ])
  );
  const items = barisDari(
    await svc.entities.OrderItem.filter(
      { order_id: { $in: [...tanggalOrder.keys()] }, is_deleted: { $ne: true } },
      { limit: 500 }
    )
  );
  const tests = barisDari(await svc.entities.Test.filter({}, { limit: 800 }));
  const grup = new Map(tests.map((t) => [t.kode, t.grup_frekuensi_bpjs || ""]));

  return items
    .map((i) => ({
      test_kode: i.test_kode,
      grup: grup.get(i.test_kode) || "",
      tanggal: tanggalOrder.get(i.order_id) || "",
    }))
    .filter((r) => r.tanggal);
}