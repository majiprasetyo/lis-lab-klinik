// Syarat order boleh ditandai selesai: semua hasil divalidasi dan
// semua hasil kritis sudah dilaporkan ke penerima.

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

export async function bolehSelesaikan(svc, order_id) {
  const hasil = daftar(
    await svc.entities.Result.filter(
      { order_id, is_deleted: { $ne: true }, status: { $ne: "direvisi" } },
      { limit: 300 }
    )
  );
  const items = daftar(
    await svc.entities.OrderItem.filter(
      { order_id, is_deleted: { $ne: true } },
      { limit: 300 }
    )
  );

  const belum = items.filter(
    (it) => !hasil.some((h) => h.order_item_id === it.id && h.status === "divalidasi")
  );
  if (belum.length) {
    return {
      ok: false,
      alasan: `${belum.length} pemeriksaan belum divalidasi.`,
      kritisBelumLapor: [],
    };
  }

  const kritis = hasil.filter((h) => h.is_kritis && h.status === "divalidasi");
  if (!kritis.length) return { ok: true, alasan: "", kritisBelumLapor: [] };

  const laporan = daftar(
    await svc.entities.CriticalReport.filter(
      { order_id, is_deleted: { $ne: true } },
      { limit: 300 }
    )
  );
  const dilapor = new Set(laporan.map((l) => l.result_id));
  const kurang = kritis.filter((h) => !dilapor.has(h.id));
  if (kurang.length) {
    return {
      ok: false,
      alasan: `${kurang.length} hasil kritis belum dilaporkan.`,
      kritisBelumLapor: kurang,
    };
  }
  return { ok: true, alasan: "", kritisBelumLapor: [] };
}