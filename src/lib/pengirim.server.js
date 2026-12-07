// Saran nama dokter pengirim berdasarkan riwayat order dari faskes perujuk yang sama.
function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

function norm(v) {
  return String(v || "").trim().toLowerCase().replace(/\s+/g, " ");
}

export async function saranDokterPengirim(base44, { faskes }) {
  const cari = norm(faskes);
  if (!cari) return [];
  const svc = base44.asServiceRole;

  let rows = daftar(
    await svc.entities.Order
      .filter(
        { nama_faskes_perujuk: String(faskes).trim(), is_deleted: { $ne: true } },
        { sort: "-created_date", limit: 200 }
      )
      .catch(() => [])
  );

  // Nama faskes bisa tertulis beda kapital/spasi — cocokkan ulang dari order terbaru.
  if (!rows.length) {
    rows = daftar(
      await svc.entities.Order
        .filter({ is_deleted: { $ne: true } }, { sort: "-created_date", limit: 200 })
        .catch(() => [])
    ).filter((r) => norm(r.nama_faskes_perujuk) === cari);
  }

  const peta = new Map();
  rows.forEach((r, i) => {
    const nama = String(r.dokter_pengirim || "").trim();
    if (!nama) return;
    const kunci = norm(nama);
    const waktu = r.tgl_permintaan || r.tgl_order || r.created_date || "";
    const ada = peta.get(kunci);
    if (ada) {
      ada.jumlah += 1;
      if (String(waktu) > String(ada.terakhir)) ada.terakhir = waktu;
    } else {
      // i kecil = order lebih baru (sudah urut terbaru).
      peta.set(kunci, { nama, jumlah: 1, terakhir: waktu, urut: i });
    }
  });

  return Array.from(peta.values())
    .sort((a, b) => b.jumlah - a.jumlah || a.urut - b.urut)
    .slice(0, 5)
    .map(({ nama, jumlah }) => ({ nama, jumlah }));
}