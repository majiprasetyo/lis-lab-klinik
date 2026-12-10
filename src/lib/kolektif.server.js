// Pemeriksaan kolektif / MCU per instansi: satu kegiatan memuat banyak peserta,
// setiap peserta menjadi order biasa (kolektif_id menautkan order ke kegiatannya).
import { auditedWrite } from "@/lib/lab.server";
import { buatOrderLengkap } from "@/lib/order.server";
import { pastikanPasien } from "@/lib/pasien.server";
import { simpanPembayaran } from "@/lib/kasir.server";
import { muatCetak } from "@/lib/cetak.server";
import { terbitkanSurat } from "@/lib/surat.server";
import { teksHasil } from "@/lib/hasil";
import { DAFTAR_JENIS_SURAT, evaluasiSurat, itemDasarSurat } from "@/lib/surat";
import { adaHasilPositif } from "@/lib/surat-narkoba";
import { LOKASI_DEFAULT, LOKASI_SAMPEL_KIRIMAN } from "@/lib/quicktext";
import { canKasir, canRegister } from "@/lib/roles";

const PERAN_BACA = ["pendaftaran", "kasir", "analis", "validator", "mutu", "pimpinan", "dokter"];

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

function tolak(pesan, status = 403) {
  return Object.assign(new Error(pesan), { status });
}

async function pengguna(base44) {
  const me = await base44.auth.me();
  if (!me) throw tolak("Anda harus masuk terlebih dahulu.", 401);
  return me;
}

function bolehBaca(me) {
  return canRegister(me) || PERAN_BACA.includes(me?.lab_role);
}

async function ambilKolektif(svc, id) {
  const k = await svc.entities.Kolektif.get(id).catch(() => null);
  if (!k || k.is_deleted) throw tolak("Kegiatan pemeriksaan kolektif tidak ditemukan.", 404);
  return k;
}

async function orderKolektif(svc, kolektif_id) {
  return daftar(
    await svc.entities.Order.filter(
      { kolektif_id, is_deleted: { $ne: true } },
      { sort: "no_lab", limit: 5000 }
    )
  );
}

/** Buat kegiatan baru (belum ada peserta). */
export async function buatKolektif(base44, data) {
  const me = await pengguna(base44);
  if (!canRegister(me))
    throw tolak("Hanya petugas pendaftaran dan admin yang dapat membuat MCU kolektif.");
  const svc = base44.asServiceRole;

  const instansi = await svc.entities.Instansi.get(data.instansi_id).catch(() => null);
  if (!instansi || instansi.is_deleted) throw tolak("Pilih instansi.", 400);
  if (!data.items?.length) throw tolak("Pilih minimal satu pemeriksaan untuk peserta.", 400);
  if (String(data.lokasi_pengambilan || "").trim() === LOKASI_SAMPEL_KIRIMAN) {
    throw tolak("Pemeriksaan kolektif tidak dapat memakai sampel kiriman.", 400);
  }

  const kodes = new Set();
  const items = data.items.filter((it) => !kodes.has(it.test_kode) && kodes.add(it.test_kode));

  const { id } = await auditedWrite(base44, {
    tabel: "Kolektif",
    aksi: "create",
    me,
    data: {
      nama_kegiatan: data.nama_kegiatan.trim(),
      instansi_id: instansi.id,
      instansi_nama: instansi.nama,
      tanggal: data.tanggal,
      keperluan: String(data.keperluan || "").trim(),
      dokter_pengirim: data.dokter_pengirim.trim(),
      pengirim_telp: data.pengirim_telp.trim(),
      nomor_surat: String(data.nomor_surat || "").trim(),
      lokasi_pengambilan: String(data.lokasi_pengambilan || "").trim() || LOKASI_DEFAULT,
      catatan: String(data.catatan || "").trim(),
      items,
      jumlah_peserta: 0,
      dibuat_oleh_email: me.email,
    },
  });
  return { id };
}

/**
 * Daftarkan sekelompok peserta (dipanggil bertahap dari browser agar progres terlihat).
 * Peserta yang NIK-nya sudah terdaftar pada kegiatan ini dilewati.
 */
export async function tambahPesertaKolektif(base44, { kolektif_id, peserta }) {
  const me = await pengguna(base44);
  if (!canRegister(me))
    throw tolak("Hanya petugas pendaftaran dan admin yang dapat mendaftarkan peserta.");
  const svc = base44.asServiceRole;
  const k = await ambilKolektif(svc, kolektif_id);

  const orders = await orderKolektif(svc, kolektif_id);
  const sudah = new Set(orders.map((o) => o.patient_id));
  // Peserta tanpa NIK dikenali dari nama + tanggal lahir agar impor ulang tidak menggandakan pasien.
  const kunci = (nama, tgl) =>
    `${String(nama || "")
      .trim()
      .toUpperCase()
      .replace(/\s+/g, " ")}|${tgl}`;
  const sudahNama = new Set(orders.map((o) => kunci(o.nama_pasien, o.tgl_lahir)));
  const hasil = [];

  for (const p of peserta) {
    try {
      if (sudahNama.has(kunci(p.nama, p.tgl_lahir))) {
        hasil.push({
          baris: p.baris,
          ok: false,
          lewat: true,
          pesan: "Sudah terdaftar pada kegiatan ini",
        });
        continue;
      }
      const pasien = await pastikanPasien(base44, {
        me,
        data: {
          nama: p.nama,
          nik: p.nik || "",
          tgl_lahir: p.tgl_lahir,
          jenis_kelamin: p.jenis_kelamin,
          no_hp: p.no_hp || "",
          alamat: p.alamat || "",
        },
      });
      if (sudah.has(pasien.id)) {
        hasil.push({
          baris: p.baris,
          ok: false,
          lewat: true,
          pesan: "Sudah terdaftar pada kegiatan ini",
        });
        continue;
      }
      const res = await buatOrderLengkap(base44, {
        order: {
          patient_id: pasien.id,
          no_rm: pasien.no_rm || "",
          nama_pasien: pasien.nama || "",
          tgl_lahir: pasien.tgl_lahir || "",
          jenis_kelamin: pasien.jenis_kelamin || "",
          status_perkawinan: pasien.status_perkawinan || "",
          sumber_permintaan: "pengantar_luar",
          penjamin: "umum",
          asal_perujuk: "perusahaan_instansi",
          nama_faskes_perujuk: k.instansi_nama,
          dokter_pengirim: k.dokter_pengirim,
          pengirim_nama: k.dokter_pengirim,
          pengirim_telp: k.pengirim_telp,
          nomor_surat: k.nomor_surat || "",
          tanggal_surat: k.tanggal,
          diagnosis_klinis: `Pemeriksaan kesehatan kolektif (MCU) — ${k.nama_kegiatan}`,
          asal_ruang: k.instansi_nama,
          lokasi_pengambilan: k.lokasi_pengambilan || LOKASI_DEFAULT,
          prioritas: "rutin",
          info_tambahan: k.catatan || "",
          kolektif_id: k.id,
          kolektif_nama: k.nama_kegiatan,
        },
        items: (k.items || []).map((it) => ({
          test_kode: it.test_kode,
          test_nama: it.test_nama,
          paket_kode: it.paket_kode || "",
          paket_id: it.paket_id || "",
          paket_nama: it.paket_nama || "",
          bagian: it.bagian || "",
          jenis_spesimen: it.jenis_spesimen || "",
          volume_spesimen: "",
        })),
      });
      sudah.add(pasien.id);
      sudahNama.add(kunci(pasien.nama, pasien.tgl_lahir));
      hasil.push({
        baris: p.baris,
        ok: true,
        order_id: res.id,
        no_lab: res.no_lab,
      });
    } catch (err) {
      hasil.push({
        baris: p.baris,
        ok: false,
        pesan: err?.message || "Gagal mendaftarkan",
      });
    }
  }

  const jumlah = sudah.size;
  if (jumlah !== k.jumlah_peserta) {
    await auditedWrite(base44, {
      tabel: "Kolektif",
      aksi: "update",
      me,
      id: k.id,
      data: { jumlah_peserta: jumlah },
    });
  }
  return { hasil, jumlah_peserta: jumlah };
}

/** Kategori rekap satu hasil: teks hasil kualitatif, atau posisi terhadap nilai rujukan. */
function kategoriHasil(h, nilai) {
  const flag = String(h.flag || "").trim();
  if (flag) return flag === "N" ? "Dalam rujukan" : `Flag ${flag}`;
  if (nilai && Number.isNaN(Number(String(nilai).replace(",", ".")))) return nilai;
  return "Dalam rujukan";
}

/** Detail kegiatan: peserta, status order/bayar, status surat per jenis, dan rekap hasil. */
export async function muatKolektif(base44, { id }) {
  const me = await pengguna(base44);
  if (!bolehBaca(me)) throw tolak("Peran Anda tidak dapat melihat pemeriksaan kolektif.");
  const svc = base44.asServiceRole;
  const kolektif = await ambilKolektif(svc, id);
  const orders = await orderKolektif(svc, id);
  const ids = orders.map((o) => o.id);

  const [items, hasilSemua, suratSemua] = ids.length
    ? await Promise.all([
        svc.entities.OrderItem.filter(
          { order_id: { $in: ids }, is_deleted: { $ne: true } },
          { limit: 10000 }
        ),
        svc.entities.Result.filter(
          { order_id: { $in: ids }, is_deleted: { $ne: true } },
          { limit: 10000 }
        ),
        svc.entities.SuratKeterangan.filter(
          { order_id: { $in: ids }, is_deleted: { $ne: true } },
          { sort: "-waktu_terbit", limit: 10000 }
        ),
      ]).then((r) => r.map(daftar))
    : [[], [], []];

  const kodes = [...new Set(items.map((i) => i.test_kode).filter(Boolean))];
  const tests = kodes.length
    ? daftar(
        await svc.entities.Test.filter(
          { kode: { $in: kodes }, is_deleted: { $ne: true } },
          { limit: 1000 }
        )
      )
    : [];
  const petaTest = new Map(tests.map((t) => [t.kode, t]));

  const hasilPerItem = new Map();
  hasilSemua
    .filter((h) => h.status !== "direvisi")
    .forEach((h) => {
      const ada = hasilPerItem.get(h.order_item_id);
      if (!ada || (h.versi || 1) > (ada.versi || 1)) hasilPerItem.set(h.order_item_id, h);
    });

  const itemPerOrder = new Map();
  items.forEach((it) => {
    const t = petaTest.get(it.test_kode);
    const h = hasilPerItem.get(it.id);
    const baris = {
      test_kode: it.test_kode,
      test_nama: it.test_nama,
      tes_narkoba: !!t?.tes_narkoba,
      dasar_surat: Array.isArray(t?.dasar_surat) ? t.dasar_surat : [],
      hasil: h
        ? {
            status: h.status || "",
            nilai: teksHasil(h),
            flag: h.flag || "",
            waktu_validasi: h.waktu_validasi || "",
          }
        : null,
    };
    if (!itemPerOrder.has(it.order_id)) itemPerOrder.set(it.order_id, []);
    itemPerOrder.get(it.order_id).push(baris);
  });

  const suratPerOrder = new Map();
  suratSemua.forEach((s) => {
    const kunci = `${s.order_id}|${s.jenis}`;
    if (!suratPerOrder.has(kunci)) suratPerOrder.set(kunci, s);
  });

  const jenisAda = DAFTAR_JENIS_SURAT.filter((j) =>
    items.some((it) => {
      const t = petaTest.get(it.test_kode);
      return t && itemDasarSurat({ tes_narkoba: t.tes_narkoba, dasar_surat: t.dasar_surat }, j);
    })
  );

  const rekapTes = new Map();
  const rekapSurat = Object.fromEntries(
    jenisAda.map((j) => [j, { terbit: 0, layak: 0, tidak_layak: 0, menunggu: 0 }])
  );

  const peserta = orders.map((o) => {
    const its = itemPerOrder.get(o.id) || [];
    const data = { order: o, items: its };
    const surat = {};
    jenisAda.forEach((j) => {
      const panel = its.filter((it) => itemDasarSurat(it, j));
      if (!panel.length) return;
      const terbit = suratPerOrder.get(`${o.id}|${j}`);
      let status;
      if (terbit) status = "terbit";
      else if (evaluasiSurat(data, j).layak) status = "layak";
      else if (j === "bebas_narkoba" && adaHasilPositif(panel)) status = "tidak_layak";
      else status = "menunggu";
      surat[j] = {
        status,
        nomor_surat: terbit?.nomor_surat || "",
        kesimpulan: terbit?.kesimpulan || "",
      };
      rekapSurat[j][status] += 1;
    });

    its.forEach((it) => {
      if (!rekapTes.has(it.test_kode)) {
        rekapTes.set(it.test_kode, {
          test_kode: it.test_kode,
          test_nama: it.test_nama,
          total: 0,
          tervalidasi: 0,
          kategori: {},
        });
      }
      const r = rekapTes.get(it.test_kode);
      r.total += 1;
      if (it.hasil?.status === "divalidasi") {
        r.tervalidasi += 1;
        const kat = kategoriHasil(it.hasil, it.hasil.nilai);
        r.kategori[kat] = (r.kategori[kat] || 0) + 1;
      }
    });

    return {
      order_id: o.id,
      no_lab: o.no_lab,
      patient_id: o.patient_id,
      nama_pasien: o.nama_pasien,
      tgl_lahir: o.tgl_lahir,
      jenis_kelamin: o.jenis_kelamin,
      status: o.status,
      status_bayar: o.status_bayar || "belum_bayar",
      jumlah_tes: its.length,
      tervalidasi: its.filter((it) => it.hasil?.status === "divalidasi").length,
      hasil: its.map((it) => ({
        test_kode: it.test_kode,
        nilai: it.hasil?.status === "divalidasi" ? it.hasil.nilai : "",
      })),
      surat,
    };
  });

  return {
    kolektif,
    peserta,
    jenisSurat: jenisAda,
    rekapSurat,
    rekapTes: [...rekapTes.values()],
  };
}

/** Tagihkan semua order peserta yang belum dibayar ke instansi kegiatan (peran kasir). */
export async function tagihkanKolektif(base44, { kolektif_id }) {
  const me = await pengguna(base44);
  if (!canKasir(me)) throw tolak("Hanya kasir dan admin yang dapat menagihkan ke instansi.");
  const svc = base44.asServiceRole;
  const k = await ambilKolektif(svc, kolektif_id);
  const orders = (await orderKolektif(svc, kolektif_id)).filter(
    (o) =>
      ["terdaftar", "menunggu_bayar"].includes(o.status) &&
      !["lunas", "ditagihkan", "dibebaskan"].includes(o.status_bayar)
  );

  let berhasil = 0;
  const gagal = [];
  for (const o of orders) {
    try {
      await simpanPembayaran(base44, {
        order_id: o.id,
        jenis_bayar: "tagihan_instansi",
        instansi_id: k.instansi_id,
      });
      berhasil += 1;
    } catch (err) {
      gagal.push({
        no_lab: o.no_lab,
        nama_pasien: o.nama_pasien,
        pesan: err?.message || "Gagal",
      });
    }
  }
  return { berhasil, gagal, instansi_nama: k.instansi_nama };
}

/**
 * Terbitkan surat untuk sekelompok peserta (dipanggil bertahap dari browser) dan kembalikan
 * data lembarnya untuk digabung menjadi satu PDF. Surat sehat jasmani tidak dapat massal
 * karena kesimpulannya ditetapkan dokter per peserta.
 */
export async function terbitkanSuratKolektif(
  base44,
  { kolektif_id, order_ids, jenis, keperluan, penandatangan_staff_id }
) {
  await pengguna(base44);
  if (jenis === "sehat_jasmani") {
    throw tolak("Surat sehat jasmani diterbitkan dokter per peserta dari halaman order.", 400);
  }
  const svc = base44.asServiceRole;
  await ambilKolektif(svc, kolektif_id);
  const milik = new Set((await orderKolektif(svc, kolektif_id)).map((o) => o.id));

  const hasil = [];
  for (const order_id of order_ids) {
    if (!milik.has(order_id)) {
      hasil.push({
        order_id,
        ok: false,
        pesan: "Order bukan peserta kegiatan ini",
      });
      continue;
    }
    try {
      const surat = await terbitkanSurat(base44, {
        order_id,
        jenis,
        keperluan,
        penandatangan_staff_id,
      });
      const data = await muatCetak(base44, { order_id });
      hasil.push({
        order_id,
        ok: true,
        surat,
        data: {
          order: data.order,
          patient: data.patient,
          setting: data.setting,
          items: data.items,
          specimens: data.specimens,
        },
      });
    } catch (err) {
      // Penolakan peran berlaku untuk semua peserta: hentikan saja.
      if (err?.status === 403) throw err;
      hasil.push({
        order_id,
        ok: false,
        pesan: err?.message || "Gagal menerbitkan",
      });
    }
  }
  return { hasil };
}
