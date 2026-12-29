// Alur konsultasi dokter: validasi order tanpa surat pengantar, penambahan
// pemeriksaan di luar pengantar, dan pembatalan konsul. Semua penulisan lewat auditedWrite.
import { auditedWrite } from "@/lib/lab.server";
import { denganTransaksi } from "@/lib/nomor.server";
import { canRegister } from "@/lib/roles";
import { buatSpesimenOrder } from "@/lib/spesimen.server";
import { statusSetelahTerdaftar } from "@/lib/order-status";

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

async function satu(svc, tabel, query) {
  const rows = daftar(await svc.entities[tabel].filter(query, { limit: 1 }));
  return rows[0] || null;
}

async function pastikanDokter(base44) {
  const me = await base44.auth.me();
  if (!(me?.role === "admin" || me?.lab_role === "dokter")) {
    throw Object.assign(new Error("Hanya dokter atau admin yang dapat melakukan konsultasi"), {
      status: 403,
    });
  }
  return me;
}

/** Nama dokter diambil dari data Staff milik akun yang login. */
async function namaDokter(svc, me) {
  const staff = await satu(svc, "Staff", { user_email: me.email, is_deleted: { $ne: true } });
  return staff?.nama || me.full_name || me.email;
}

/**
 * Validasi & kirim konsul ke pendaftaran: isi anamnesis/diagnosis, tambah
 * pemeriksaan (item lama tidak dihapus), lalu status order menjadi terdaftar.
 */
export function simpanKonsul(base44, data) {
  return denganTransaksi([`Konsul:${data.order_id}`], () => prosesKonsul(base44, data));
}

async function prosesKonsul(base44, data) {
  const me = await pastikanDokter(base44);
  const svc = base44.asServiceRole;

  const order = await svc.entities.Order.get(data.order_id);
  if (order.status !== "menunggu_konsul") {
    throw new Error("Order ini tidak sedang menunggu konsultasi dokter.");
  }
  if (!String(data.diagnosis_klinis || "").trim()) {
    throw new Error("Keterangan klinis/diagnosis wajib diisi sebelum dikirim ke pendaftaran.");
  }

  const nama = await namaDokter(svc, me);
  const setting = await satu(svc, "Setting", {
    kunci: "laboratorium",
    is_deleted: { $ne: true },
  });

  const lama = daftar(
    await svc.entities.OrderItem.filter(
      { order_id: order.id, is_deleted: { $ne: true } },
      { limit: 300 }
    )
  );
  const kodeLama = new Set(lama.map((i) => i.test_kode));
  const baru = (data.items || []).filter((i) => !kodeLama.has(i.test_kode));
  if (!lama.length && !baru.length) {
    throw new Error("Pilih minimal satu pemeriksaan sebelum validasi.");
  }

  const jenisLama = new Set(
    daftar(
      await svc.entities.Specimen.filter(
        { order_id: order.id, is_deleted: { $ne: true } },
        { limit: 200 }
      )
    ).map((s) => s.jenis_spesimen)
  );
  const perluSpesimen = baru.filter((i) => !jenisLama.has(i.jenis_spesimen || "Lainnya"));

  for (const item of baru) {
    await auditedWrite(base44, {
      tabel: "OrderItem",
      aksi: "create",
      me,
      data: {
        order_id: order.id,
        no_lab: order.no_lab,
        test_kode: item.test_kode,
        test_nama: item.test_nama,
        paket_kode: item.paket_kode || "",
        paket_id: item.paket_id || "",
        paket_nama: item.paket_nama || "",
        bagian: item.bagian || "",
        jenis_spesimen: item.jenis_spesimen || "",
        volume_spesimen: item.volume_spesimen || "",
        status: "menunggu",
      },
    });
  }

  const semua = [...lama, ...baru];
  const bagian = [...new Set(semua.map((i) => i.bagian).filter(Boolean))].join(", ");

  await auditedWrite(base44, {
    tabel: "Order",
    aksi: "update",
    id: order.id,
    me,
    data: {
      anamnesis: String(data.anamnesis || "").trim(),
      diagnosis_klinis: String(data.diagnosis_klinis).trim(),
      diagnosis_icd10_kode: String(data.diagnosis_icd10_kode || "").trim(),
      diagnosis_icd10_display: String(data.diagnosis_icd10_display || "").trim(),
      diagnosis_disetujui_oleh: nama,
      dokter_jaga_email: me.email,
      waktu_konsul: new Date().toISOString(),
      pengirim_nama: nama,
      pengirim_telp: setting?.telepon || order.pengirim_telp || "",
      asal_ruang: "Dokter Jaga Labkes",
      lokasi_pengambilan: order.lokasi_pengambilan || "Ruang Sampling Labkes",
      status: statusSetelahTerdaftar({
        ...order,
        pengirim_nama: nama,
        diagnosis_klinis: data.diagnosis_klinis,
      }),
      bagian,
      jumlah_tes: semua.length,
      // Pendaftaran mencetak label & formulir permintaan otomatis saat membuka order ini.
      permintaan_perlu_cetak: true,
      ...(perluSpesimen.length ? { label_perlu_cetak: true } : {}),
    },
  });

  if (perluSpesimen.length) {
    await buatSpesimenOrder(base44, { me, order, items: perluSpesimen });
  }

  return { id: order.id, no_lab: order.no_lab, ditambah: baru.length, total: semua.length };
}

/** Dokter membatalkan konsul dengan alasan — order menjadi batal. */
export async function batalkanKonsul(base44, { order_id, alasan }) {
  const me = await pastikanDokter(base44);
  const svc = base44.asServiceRole;
  const order = await svc.entities.Order.get(order_id);
  if (order.status !== "menunggu_konsul") {
    throw new Error("Hanya order yang menunggu konsultasi yang dapat dibatalkan.");
  }
  await auditedWrite(base44, {
    tabel: "Order",
    aksi: "update",
    id: order.id,
    me,
    data: {
      status: "batal",
      alasan_batal: String(alasan).trim(),
      dokter_jaga_email: me.email,
      waktu_konsul: new Date().toISOString(),
    },
  });
  return { ok: true };
}

/**
 * Petugas pendaftaran mengirim order jalur pengantar kembali ke konsul dokter
 * jaga untuk pemeriksaan tambahan (item lama tetap).
 */
export async function kembalikanKeKonsul(base44, { order_id }) {
  const me = await base44.auth.me();
  if (!(me?.role === "admin" || me?.lab_role === "pendaftaran")) {
    throw Object.assign(new Error("Hanya petugas pendaftaran atau admin"), { status: 403 });
  }
  const svc = base44.asServiceRole;
  const order = await svc.entities.Order.get(order_id);
  if (order.sumber_permintaan !== "pengantar_luar") {
    throw new Error("Hanya order dengan surat pengantar yang dapat ditambah pemeriksaannya.");
  }
  if (!["terdaftar", "menunggu_bayar"].includes(order.status)) {
    throw new Error("Pemeriksaan tambahan hanya dapat diajukan sebelum sampling.");
  }
  await auditedWrite(base44, {
    tabel: "Order",
    aksi: "update",
    id: order.id,
    me,
    data: { status: "menunggu_konsul" },
  });
  return { ok: true };
}
/** Label & permintaan hasil konsultasi sudah dicetak pendaftaran — tanda dihapus (bukan data klinis). */
export async function tandaiLabelDicetak(base44, { order_id }) {
  const me = await base44.auth.me();
  if (!canRegister(me)) {
    throw Object.assign(new Error("Hanya pendaftaran atau admin"), { status: 403 });
  }
  const svc = base44.asServiceRole;
  const order = await svc.entities.Order.get(order_id).catch(() => null);
  if (!order?.label_perlu_cetak && !order?.permintaan_perlu_cetak) return { ok: true };
  await svc.entities.Order.update(order_id, {
    label_perlu_cetak: false,
    permintaan_perlu_cetak: false,
  });
  return { ok: true };
}
