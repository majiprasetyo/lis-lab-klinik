// Operasi spesimen: pembuatan otomatis, sampling, penerimaan/penolakan,
// ambil ulang, penyimpanan, dan pemusnahan. Semua penulisan lewat auditedWrite.
import { auditedWrite } from "@/lib/lab.server";
import { rencanaSpesimen, statusOrderDariSpesimen } from "@/lib/spesimen";
import { LOKASI_DEFAULT } from "@/lib/quicktext";

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

async function spesimenOrder(svc, order_id) {
  return daftar(
    await svc.entities.Specimen.filter(
      { order_id, is_deleted: { $ne: true } },
      { sort: "created_date", limit: 200 }
    )
  );
}

/** Selaraskan status order dengan kondisi spesimen terbaru. */
async function selaraskanOrder(base44, me, order_id) {
  const svc = base44.asServiceRole;
  const status = statusOrderDariSpesimen(await spesimenOrder(svc, order_id));
  if (!status) return null;
  const order = await svc.entities.Order.get(order_id);
  if (order.status === status) return status;
  // Order yang sudah berisi hasil (mis. pemeriksaan langsung tanpa spesimen sudah diisi)
  // tidak diturunkan kembali ke "diterima" saat spesimen lain menyusul diterima.
  if (status === "diterima" && ["diperiksa", "selesai", "diserahkan"].includes(order.status)) {
    return order.status;
  }
  await auditedWrite(base44, {
    tabel: "Order",
    aksi: "update",
    id: order_id,
    me,
    data: { status },
    alur_spesimen: true,
  });
  return status;
}

async function ambilSpesimen(svc, id) {
  const sp = await svc.entities.Specimen.get(id).catch(() => null);
  if (!sp) throw Object.assign(new Error("Spesimen tidak ditemukan"), { status: 404 });
  return sp;
}

function harusSudahDiambil(sp) {
  if (sp.status === "menunggu_sampling") {
    throw new Error("Spesimen belum diambil. Lakukan sampling terlebih dahulu.");
  }
  if (sp.status !== "sudah_diambil") {
    throw new Error(`Spesimen sudah diproses (${sp.status}).`);
  }
}

/** Buat satu spesimen per jenis spesimen saat order disimpan. */
export async function buatSpesimenOrder(base44, { me, order, items, sampel_luar }) {
  const rencana = rencanaSpesimen(order.no_lab, items);
  for (const r of rencana) {
    await auditedWrite(base44, {
      tabel: "Specimen",
      aksi: "create",
      me,
      data: {
        order_id: order.id,
        no_lab: order.no_lab,
        barcode: r.barcode,
        jenis_spesimen: r.jenis_spesimen,
        volume: r.volume || "",
        lokasi_ambil: order.lokasi_pengambilan || LOKASI_DEFAULT,
        // Sampel diambil di faskes perujuk: waktu & pengambil dicatat sejak order dibuat.
        waktu_ambil: sampel_luar?.waktu_ambil || "",
        pengambil_nama: sampel_luar?.pengambil_nama || "",
        status: "menunggu_sampling",
      },
    });
  }
  return rencana;
}

/** Simpan sampling: tepat 2 identitas dicocokkan, waktu & petugas diisi server. */
export async function simpanSampling(base44, { order_id, identitas_dicek, lokasi_ambil, volume }) {
  const me = await base44.auth.me();
  const svc = base44.asServiceRole;
  const order = await svc.entities.Order.get(order_id);

  // Order tanpa identitas peminta atau keterangan klinis belum boleh dilanjutkan.
  if (!String(order.pengirim_nama || "").trim()) {
    throw new Error(
      "Identitas peminta (nama dokter/pengirim) belum diisi — lengkapi lewat konsul dokter jaga."
    );
  }
  if (!String(order.diagnosis_klinis || "").trim()) {
    throw new Error(
      "Keterangan klinis/diagnosis belum diisi — lengkapi lewat konsul dokter jaga."
    );
  }
  if (order.pengantar_klarifikasi && !String(order.klarifikasi_hasil || "").trim()) {
    throw new Error(
      "Pengantar masih perlu klarifikasi — isi hasil klarifikasi pada detail order sebelum sampling."
    );
  }

  const semua = await spesimenOrder(svc, order_id);
  const tunggu = semua.filter((s) => s.status === "menunggu_sampling");
  if (!tunggu.length) {
    throw new Error("Tidak ada spesimen yang menunggu sampling pada order ini.");
  }

  const now = new Date().toISOString();
  for (const sp of tunggu) {
    await auditedWrite(base44, {
      tabel: "Specimen",
      aksi: "update",
      id: sp.id,
      me,
      data: {
        status: "sudah_diambil",
        // Waktu pengambilan di faskes perujuk (sampel kiriman) tidak ditimpa.
        waktu_ambil: sp.waktu_ambil || now,
        pengambil_email: me.email,
        lokasi_ambil: String(lokasi_ambil || order.lokasi_pengambilan || ""),
        volume: String(volume?.[sp.id] ?? sp.volume ?? ""),
        identitas_dicek,
      },
    });
  }

  if (["terdaftar", "perlu_sampel_ulang"].includes(order.status)) {
    await auditedWrite(base44, {
      tabel: "Order",
      aksi: "update",
      id: order_id,
      me,
      data: { status: "sampling" },
      alur_spesimen: true,
    });
  }

  return { jumlah: tunggu.length };
}

/** Terima spesimen: hanya yang sudah diambil. */
export async function terimaSpesimen(base44, { id, kondisi, catatan_kondisi }) {
  const me = await base44.auth.me();
  const svc = base44.asServiceRole;
  const sp = await ambilSpesimen(svc, id);
  harusSudahDiambil(sp);

  await auditedWrite(base44, {
    tabel: "Specimen",
    aksi: "update",
    id,
    me,
    data: {
      status: "diterima",
      waktu_terima: new Date().toISOString(),
      penerima_email: me.email,
      kondisi: kondisi || "baik",
      catatan_kondisi: catatan_kondisi || "",
    },
  });

  const statusOrder = await selaraskanOrder(base44, me, sp.order_id);
  return { statusOrder };
}

/** Tolak spesimen: alasan dari master + catatan wajib. */
export async function tolakSpesimen(base44, { id, alasan_tolak, catatan_tolak }) {
  const me = await base44.auth.me();
  const svc = base44.asServiceRole;
  const sp = await ambilSpesimen(svc, id);
  harusSudahDiambil(sp);

  await auditedWrite(base44, {
    tabel: "Specimen",
    aksi: "update",
    id,
    me,
    data: {
      status: "ditolak",
      waktu_tolak: new Date().toISOString(),
      alasan_tolak,
      catatan_tolak,
    },
  });

  const statusOrder = await selaraskanOrder(base44, me, sp.order_id);
  return { statusOrder };
}

/** Ambil ulang: spesimen baru untuk order yang sama, riwayat lama tetap tersimpan. */
export async function ambilUlangSpesimen(base44, { id }) {
  const me = await base44.auth.me();
  const svc = base44.asServiceRole;
  const sp = await ambilSpesimen(svc, id);
  if (sp.status !== "ditolak") {
    throw new Error("Ambil ulang hanya untuk spesimen yang ditolak.");
  }

  const semua = await spesimenOrder(svc, sp.order_id);
  const dasar = String(sp.barcode || "").replace(/-R\d+$/, "");
  const urut = semua.filter((s) => String(s.barcode || "").startsWith(dasar)).length + 1;
  const barcode = `${dasar}-R${urut}`;

  const { id: baru } = await auditedWrite(base44, {
    tabel: "Specimen",
    aksi: "create",
    me,
    data: {
      order_id: sp.order_id,
      no_lab: sp.no_lab,
      barcode,
      jenis_spesimen: sp.jenis_spesimen,
      volume: sp.volume || "",
      lokasi_ambil: sp.lokasi_ambil || "",
      status: "menunggu_sampling",
    },
  });

  return { id: baru, barcode };
}

/** Lokasi simpan & rencana buang setelah spesimen selesai diperiksa. */
export async function simpanPenyimpanan(base44, { id, lokasi_simpan, rencana_buang }) {
  const me = await base44.auth.me();
  const svc = base44.asServiceRole;
  const sp = await ambilSpesimen(svc, id);
  if (sp.status !== "diterima") {
    throw new Error("Penyimpanan diisi untuk spesimen yang sudah diterima.");
  }

  await auditedWrite(base44, {
    tabel: "Specimen",
    aksi: "update",
    id,
    me,
    data: { lokasi_simpan, rencana_buang },
  });
  return { ok: true };
}

/** Tandai dibuang — petugas dan waktu tercatat. */
export async function tandaiDibuang(base44, { id }) {
  const me = await base44.auth.me();
  const svc = base44.asServiceRole;
  const sp = await ambilSpesimen(svc, id);
  if (sp.status !== "diterima") {
    throw new Error("Hanya spesimen yang diterima dapat ditandai dibuang.");
  }

  await auditedWrite(base44, {
    tabel: "Specimen",
    aksi: "update",
    id,
    me,
    data: {
      status: "dibuang",
      waktu_buang: new Date().toISOString(),
      pembuang_email: me.email,
    },
  });

  await selaraskanOrder(base44, me, sp.order_id);
  return { ok: true };
}