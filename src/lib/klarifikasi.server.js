// Klarifikasi surat pengantar: petugas mengisi hasil konfirmasi ke perujuk
// dan memperbarui keterangan klinis sebelum order boleh masuk sampling.
import { auditedWrite } from "@/lib/lab.server";
import { statusSetelahTerdaftar } from "@/lib/order-status";

async function orderPengantar(svc, order_id) {
  const order = await svc.entities.Order.get(order_id).catch(() => null);
  if (!order) throw Object.assign(new Error("Order tidak ditemukan"), { status: 404 });
  if (order.sumber_permintaan !== "pengantar_luar") {
    throw new Error("Klarifikasi pengantar hanya untuk order jalur bawa surat pengantar.");
  }
  return order;
}

/** Simpan hasil klarifikasi + keterangan klinis yang benar. */
export async function simpanKlarifikasi(base44, data) {
  const me = await base44.auth.me();
  const svc = base44.asServiceRole;
  const order = await orderPengantar(svc, data.order_id);

  const hasil = String(data.klarifikasi_hasil || "").trim();
  const diagnosis = String(data.diagnosis_klinis || "").trim();
  if (!hasil) throw new Error("Hasil klarifikasi wajib diisi.");
  if (!diagnosis) throw new Error("Keterangan klinis/diagnosis yang benar wajib diisi.");

  await auditedWrite(base44, {
    tabel: "Order",
    aksi: "update",
    id: order.id,
    me,
    data: {
      klarifikasi_hasil: hasil,
      klarifikasi_oleh_email: me.email,
      klarifikasi_waktu: new Date().toISOString(),
      diagnosis_klinis: diagnosis,
      ...(order.status === "terdaftar"
        ? {
            status: statusSetelahTerdaftar({
              ...order,
              klarifikasi_hasil: hasil,
              diagnosis_klinis: diagnosis,
            }),
          }
        : {}),
    },
  });

  return { id: order.id, klarifikasi_waktu: new Date().toISOString() };
}

/** Arahkan order ke dokter jaga bila klarifikasi tidak dapat diselesaikan petugas. */
export async function arahkanKeKonsul(base44, { order_id }) {
  const me = await base44.auth.me();
  const svc = base44.asServiceRole;
  const order = await orderPengantar(svc, order_id);
  if (order.status === "menunggu_konsul") {
    throw new Error("Order sudah berada di antrean konsul dokter jaga.");
  }

  await auditedWrite(base44, {
    tabel: "Order",
    aksi: "update",
    id: order.id,
    me,
    data: { status: "menunggu_konsul" },
  });

  return { id: order.id, status: "menunggu_konsul" };
}