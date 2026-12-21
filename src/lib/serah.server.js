// Serah hasil kepada pasien/keluarga/pengirim dengan verifikasi 2 identitas.
import { auditedWrite } from "@/lib/lab.server";
import { IDENTITAS_SERAH } from "@/lib/serah";
import { picuWaOtomatisOrder } from "@/lib/whatsapp.server";

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

function tolakAkses(pesan) {
  return Object.assign(new Error(pesan), { status: 403 });
}

export async function serahkanHasil(base44, data) {
  const me = await base44.auth.me();
  if (!(me?.role === "admin" || me?.lab_role === "pendaftaran")) {
    throw tolakAkses("Hanya petugas pendaftaran yang dapat menyerahkan hasil.");
  }
  const svc = base44.asServiceRole;
  const order = await svc.entities.Order.get(data.order_id);

  if (order.status !== "selesai") {
    throw new Error("Hanya order berstatus selesai yang dapat diserahkan.");
  }
  const dicek = [...new Set(data.identitas_dicek || [])];
  if (dicek.length !== 2) throw new Error("Tepat 2 identitas wajib dicocokkan.");
  if (dicek.some((v) => !IDENTITAS_SERAH.includes(v))) {
    throw new Error("Jenis identitas tidak dikenal.");
  }

  const identitasPenerima =
    data.hubungan === "pasien_sendiri" ? "" : String(data.identitas_penerima || "").trim();
  if (data.hubungan === "keluarga" && !identitasPenerima) {
    throw new Error("No. identitas penerima wajib diisi bila hasil diambil keluarga.");
  }

  const sudah = daftar(
    await svc.entities.Handover.filter(
      { order_id: order.id, is_deleted: { $ne: true } },
      { limit: 1 }
    )
  );
  if (sudah.length) throw new Error("Hasil order ini sudah diserahkan.");

  const now = new Date().toISOString();

  await auditedWrite(base44, {
    tabel: "Handover",
    aksi: "create",
    me,
    data: {
      order_id: order.id,
      no_lab: order.no_lab,
      diserahkan_ke: String(data.diserahkan_ke || "").trim(),
      hubungan: data.hubungan,
      identitas_dicek: dicek,
      media: data.media,
      identitas_penerima: identitasPenerima,
      penyerah_email: me.email,
      waktu_serah: now,
      catatan: String(data.catatan || "").trim(),
    },
  });

  await auditedWrite(base44, {
    tabel: "Order",
    aksi: "update",
    id: order.id,
    me,
    data: { status: "diserahkan" },
    alur_spesimen: true,
  });

  const wa = await picuWaOtomatisOrder(base44, {
    order_id: order.id,
    event: "serah_hasil",
    phone_override: String(data.no_wa_tujuan || "").trim(),
    paksa_kirim: data.kirim_wa_sekarang === true,
  });

  return { ok: true, waktu_serah: now, wa };
}
