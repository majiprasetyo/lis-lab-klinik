// Saran isian "Asal ruang / instansi": master instansi aktif + nama faskes perujuk
// yang paling sering dipakai pada order sebelumnya.
function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

export async function saranAsalRuang(base44) {
  const svc = base44.asServiceRole;

  const [instansiRes, agregat] = await Promise.all([
    svc.entities.Instansi
      .filter({ is_deleted: { $ne: true }, aktif: { $ne: false } }, { sort: "nama", limit: 200 })
      .catch(() => []),
    svc.entities.Order
      .aggregate({
        query: { is_deleted: { $ne: true } },
        groupBy: "nama_faskes_perujuk",
      })
      .catch(() => ({ rows: [] })),
  ]);

  const instansi = daftar(instansiRes)
    .map((r) => String(r.nama || "").trim())
    .filter(Boolean);

  const faskes = (agregat?.rows || [])
    .map((r) => ({
      nama: String(r.nama_faskes_perujuk || "").trim(),
      jumlah: Number(r.count) || 0,
    }))
    .filter((r) => r.nama)
    .sort((a, b) => b.jumlah - a.jumlah)
    .slice(0, 15)
    .map((r) => r.nama);

  return { instansi, faskes };
}