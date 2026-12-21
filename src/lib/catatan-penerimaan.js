// Helper murni penyusun baris Catatan Penerimaan Sampel untuk order yang sudah diperiksa
// atau hasilnya sudah keluar (diperiksa, selesai, diserahkan).

export const STATUS_ORDER_CATATAN = ["diperiksa", "selesai", "diserahkan"];

export const STATUS_SPESIMEN_TERCATAT = ["diterima", "dibuang", "sudah_diambil"];

export function labelKondisiSpesimen(kondisi) {
  if (kondisi === "tidak_baik") return "Tidak baik";
  return "Baik";
}

function namaPetugas(sp, staffByEmail) {
  const emailPenerima = String(sp.penerima_email || "").trim();
  const emailPengambil = String(sp.pengambil_email || "").trim();
  const stPenerima = emailPenerima ? staffByEmail.get(emailPenerima) : null;
  const stPengambil = emailPengambil ? staffByEmail.get(emailPengambil) : null;
  const nama =
    String(stPenerima?.nama || "").trim() ||
    String(stPengambil?.nama || "").trim() ||
    String(sp.pengambil_nama || "").trim();
  if (nama) return nama;
  return emailPenerima || emailPengambil || "";
}

/**
 * Susun daftar baris catatan penerimaan sampel dari spesimen + order + item + hasil + staff.
 * Hanya menyertakan order berstatus diperiksa / selesai / diserahkan dan spesimen yang sah.
 */
export function susunCatatanPenerimaan({
  specimens = [],
  orders = [],
  items = [],
  results = [],
  staffByEmail = new Map(),
}) {
  const petaOrder = new Map(
    orders
      .filter((o) => o?.id && STATUS_ORDER_CATATAN.includes(o.status))
      .map((o) => [o.id, o])
  );

  // Kelompokkan nama pemeriksaan per order dan per jenis spesimen.
  const itemPerOrder = new Map();
  for (const it of items) {
    if (!it?.order_id) continue;
    if (!itemPerOrder.has(it.order_id)) itemPerOrder.set(it.order_id, []);
    itemPerOrder.get(it.order_id).push(it);
  }

  // Waktu hasil terbaru per order (prioritas waktu_validasi, fallback waktu_input).
  const waktuHasilOrder = new Map();
  for (const r of results) {
    if (!r?.order_id || r.status === "direvisi") continue;
    const t = r.waktu_validasi || r.waktu_input || "";
    if (!t) continue;
    const ada = waktuHasilOrder.get(r.order_id);
    if (!ada || String(t) > String(ada)) waktuHasilOrder.set(r.order_id, t);
  }

  const rows = [];
  for (const sp of specimens) {
    if (!sp?.id || !STATUS_SPESIMEN_TERCATAT.includes(sp.status)) continue;
    const order = petaOrder.get(sp.order_id);
    if (!order) continue;

    const waktuTerima = sp.waktu_terima || sp.waktu_ambil || "";
    if (!waktuTerima) continue;

    const daftarItem = itemPerOrder.get(order.id) || [];
    const cocokJenis = sp.jenis_spesimen
      ? daftarItem.filter((i) => i.jenis_spesimen === sp.jenis_spesimen)
      : [];
    const sumberItem = cocokJenis.length ? cocokJenis : daftarItem;
    const pemeriksaan = [...new Set(sumberItem.map((i) => i.test_nama).filter(Boolean))].join(", ");

    rows.push({
      id: sp.id,
      order_id: order.id,
      no_lab: order.no_lab || sp.no_lab || "",
      no_rm: order.no_rm || "",
      nama_pasien: order.nama_pasien || "",
      pengirim: order.pengirim_nama || "",
      status_order: order.status,
      barcode: sp.barcode || "",
      jenis_spesimen: sp.jenis_spesimen || "",
      volume: sp.volume || "",
      lokasi_ambil: sp.lokasi_ambil || order.lokasi_pengambilan || "",
      waktu_ambil: sp.waktu_ambil || "",
      waktu_terima: waktuTerima,
      kondisi: sp.kondisi || "baik",
      catatan_kondisi: sp.catatan_kondisi || "",
      identitas_dicek: Array.isArray(sp.identitas_dicek) ? sp.identitas_dicek : [],
      petugas: namaPetugas(sp, staffByEmail),
      pemeriksaan,
      waktu_hasil: waktuHasilOrder.get(order.id) || "",
      terima_otomatis: !!sp.terima_otomatis,
    });
  }

  rows.sort((a, b) => String(b.waktu_terima).localeCompare(String(a.waktu_terima)));
  return rows;
}
