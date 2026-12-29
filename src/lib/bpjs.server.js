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
/** Data klinis order terakhir pasien (diagnosis & obat) untuk mengisi awal order Prolanis. */
export async function klinisTerakhirPasien(base44, { patient_id }) {
  const me = await base44.auth.me();
  const boleh = me?.role === "admin" || ["admin", "pendaftaran"].includes(me?.lab_role);
  if (!boleh) throw Object.assign(new Error("Tidak berwenang."), { status: 403 });
  const orders = barisDari(
    await base44.asServiceRole.entities.Order.filter(
      { patient_id, is_deleted: { $ne: true }, status: { $ne: "batal" } },
      { sort: "-tgl_permintaan", limit: 20 }
    )
  );
  const o = orders.find(
    (r) => String(r.obat_dikonsumsi || "").trim() || String(r.diagnosis_klinis || "").trim()
  );
  if (!o) return null;
  return {
    tgl_order: o.tgl_order || "",
    no_lab: o.no_lab || "",
    diagnosis_klinis: o.diagnosis_klinis || "",
    diagnosis_icd10_kode: o.diagnosis_icd10_kode || "",
    diagnosis_icd10_display: o.diagnosis_icd10_display || "",
    // "Tidak ada" pada tes narkoba bukan daftar obat rutin.
    obat_dikonsumsi: /^tidak ada$/i.test(o.obat_dikonsumsi || "") ? "" : o.obat_dikonsumsi || "",
    lama_konsumsi_obat: o.lama_konsumsi_obat || "",
  };
}
