// Catatan Penerimaan Sampel: arsip otomatis penerimaan spesimen untuk order yang
// sudah diperiksa atau hasilnya sudah keluar (diperiksa, selesai, diserahkan).
import { canLihatCatatanPenerimaan } from "@/lib/roles";
import {
  STATUS_ORDER_CATATAN,
  STATUS_SPESIMEN_TERCATAT,
  susunCatatanPenerimaan,
} from "@/lib/catatan-penerimaan";

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

async function ambilPerBatch(svc, tabel, field, nilai, filterTambahan = {}, limit = 1000) {
  const uniq = [...new Set((nilai || []).filter(Boolean))];
  if (!uniq.length) return [];
  const hasil = [];
  const ukuran = 250;
  for (let i = 0; i < uniq.length; i += ukuran) {
    const bagian = uniq.slice(i, i + ukuran);
    const rows = daftar(
      await svc.entities[tabel].filter(
        { [field]: { $in: bagian }, is_deleted: { $ne: true }, ...filterTambahan },
        { limit }
      )
    );
    hasil.push(...rows);
  }
  return hasil;
}

export async function catatanPenerimaanSampel(base44, { from, to }) {
  const me = await base44.auth.me();
  if (!canLihatCatatanPenerimaan(me)) {
    throw Object.assign(new Error("Anda tidak berwenang melihat catatan penerimaan sampel."), {
      status: 403,
    });
  }

  const svc = base44.asServiceRole;
  const mulai = new Date(`${from}T00:00:00+07:00`).toISOString();
  const selesai = new Date(`${to}T23:59:59.999+07:00`).toISOString();

  const specimens = daftar(
    await svc.entities.Specimen.filter(
      {
        status: { $in: STATUS_SPESIMEN_TERCATAT },
        is_deleted: { $ne: true },
        $or: [
          { waktu_terima: { $gte: mulai, $lte: selesai } },
          { waktu_ambil: { $gte: mulai, $lte: selesai } },
        ],
      },
      { sort: "-waktu_terima", limit: 2000 }
    )
  );
  if (!specimens.length) return { rows: [] };

  const orderIds = [...new Set(specimens.map((s) => s.order_id).filter(Boolean))];
  const orders = await ambilPerBatch(
    svc,
    "Order",
    "id",
    orderIds,
    { status: { $in: STATUS_ORDER_CATATAN } },
    500
  );
  if (!orders.length) return { rows: [] };

  const orderIdSah = orders.map((o) => o.id);
  const emails = [
    ...new Set(specimens.flatMap((s) => [s.penerima_email, s.pengambil_email]).filter(Boolean)),
  ];

  const [items, results, staffs] = await Promise.all([
    ambilPerBatch(svc, "OrderItem", "order_id", orderIdSah, {}, 2000),
    ambilPerBatch(svc, "Result", "order_id", orderIdSah, {}, 2000),
    ambilPerBatch(svc, "Staff", "user_email", emails, {}, 300),
  ]);

  const staffByEmail = new Map(staffs.map((s) => [s.user_email, s]));
  const rows = susunCatatanPenerimaan({ specimens, orders, items, results, staffByEmail });
  return { rows };
}
