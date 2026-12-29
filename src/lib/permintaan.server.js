// Formulir permintaan pemeriksaan: kode QR verifikasi dan data pelengkap cetakan.
import { samarkanNama } from "@/lib/cetak.server";
import { KATALOG_NAPZA, cariTesNapza } from "@/lib/katalog-napza";
import { denganKunci } from "@/lib/nomor.server";

const daftar = (res) => (Array.isArray(res) ? res : res?.items || []);

async function namaDariEmail(svc, email) {
  if (!email) return "";
  const staf = daftar(
    await svc.entities.Staff.filter({ user_email: email, is_deleted: { $ne: true } }, { limit: 1 })
  )[0];
  return staf?.nama || email;
}

/** Order lama belum menyimpan pendaftar_nama. */
const namaPendaftar = async (svc, order) =>
  order.pendaftar_nama || order.aps_pernyataan_oleh || (await namaDariEmail(svc, order.created_by));

/** Kode QR tetap sama pada cetak ulang. */
function tokenPermintaan(svc, orderId) {
  return denganKunci(`Order:token:${orderId}`, async () => {
    const order = await svc.entities.Order.get(orderId);
    if (order.token_permintaan) return order.token_permintaan;
    const token = crypto.randomUUID().replace(/-/g, "");
    await svc.entities.Order.update(orderId, { token_permintaan: token });
    return token;
  });
}

/** Data cetak formulir permintaan di luar isi order: QR, petugas, penerimaan spesimen, urutan tes. */
export async function siapkanPermintaan(base44, { order_id }) {
  // Lewat akun pemakai: aturan akses Order tetap berlaku.
  const order = await base44.entities.Order.get(order_id);
  if (!order || order.is_deleted) throw new Error("Order tidak ditemukan.");
  const svc = base44.asServiceRole;
  const [token, petugas, specimens, items] = await Promise.all([
    tokenPermintaan(svc, order_id),
    namaPendaftar(svc, order),
    svc.entities.Specimen.filter({ order_id, is_deleted: { $ne: true } }, { limit: 100 }),
    svc.entities.OrderItem.filter({ order_id, is_deleted: { $ne: true } }, { limit: 200 }),
  ]);

  const kode = [...new Set(daftar(items).map((i) => i.test_kode))];
  const tests = kode.length
    ? daftar(
        await svc.entities.Test.filter(
          { kode: { $in: kode }, is_deleted: { $ne: true } },
          { limit: 500 }
        )
      )
    : [];
  const urutan = {};
  tests.forEach((t) => {
    // Urutan master diutamakan; tes NAPZA tanpa urutan memakai urutan panel e-Labkesda.
    const napza = t.tes_narkoba ? KATALOG_NAPZA.findIndex((d) => cariTesNapza([t], d)) : -1;
    urutan[t.kode] = t.urutan ?? (napza >= 0 ? 800 + napza : null);
  });

  // Baru dianggap diterima bila seluruh spesimen order sudah diterima.
  const sp = daftar(specimens);
  let terima = null;
  if (sp.length && sp.every((s) => s.waktu_terima)) {
    const akhir = [...sp].sort((a, b) => (a.waktu_terima < b.waktu_terima ? 1 : -1))[0];
    terima = {
      waktu: akhir.waktu_terima,
      oleh: await namaDariEmail(svc, akhir.penerima_email),
    };
  }

  return {
    token,
    petugas,
    terima,
    urutan,
    tanyaObat: tests.some((t) => t.tes_narkoba),
  };
}

/** Email petugas tidak ditampilkan di halaman publik. */
const namaPublik = (nama) => (nama && !nama.includes("@") ? nama : "petugas laboratorium");

/** Halaman publik: keaslian formulir permintaan. Jenis pemeriksaan sengaja tidak ditampilkan. */
export async function verifikasiPermintaan(svc, kode) {
  const order = daftar(
    await svc.entities.Order.filter(
      { token_permintaan: kode, is_deleted: { $ne: true } },
      { limit: 1 }
    )
  )[0];
  if (!order) return null;
  return {
    jenis: "permintaan",
    status: order.status === "batal" ? "batal" : "asli",
    no_lab: order.no_lab,
    nama_samaran: samarkanNama(order.nama_pasien),
    waktu_permintaan: order.tgl_permintaan || "",
    jumlah_tes: order.jumlah_tes || 0,
    petugas: namaPublik(await namaPendaftar(svc, order)),
    pernyataan: !!order.aps_pernyataan,
    pernyataan_waktu: order.aps_pernyataan_waktu || "",
    pernyataan_oleh: namaPublik(order.aps_pernyataan_oleh),
  };
}
