import { kunciJalan } from "@/lib/jalan";
import { alamatTinggal, ambilAlamat, domisiliBeda, domisiliKosong, kolomDomisili } from "@/lib/domisili";
import { auditedWrite } from "@/lib/lab.server";
import { gabungAlamat } from "@/lib/wilayah";

// Pencarian kemungkinan duplikat pasien sebelum data baru dibuat.
function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

/** Nama jalan/kampung unik di satu desa, urut paling sering dipakai (maks. 60). */
export async function saranJalanDesa(base44, { desa_kode } = {}) {
  const kode = String(desa_kode || "").trim();
  if (!kode) return [];
  const res = await base44.asServiceRole.entities.Patient.filter(
    { desa_kode: kode, is_deleted: { $ne: true } },
    { sort: "-updated_date", limit: 300 }
  );
  const peta = new Map();
  for (const p of daftar(res)) {
    const teks = String(p.alamat_jalan || "").trim();
    if (teks.length < 2) continue;
    const kunci = kunciJalan(teks);
    if (!kunci) continue;
    const ada = peta.get(kunci);
    if (ada) ada.jumlah += 1;
    else peta.set(kunci, { teks, jumlah: 1 });
  }
  return [...peta.values()]
    .sort((a, b) => b.jumlah - a.jumlah || a.teks.localeCompare(b.teks))
    .slice(0, 60);
}

function escapeRegex(teks) {
  return String(teks || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function syaratCariPasien(kata) {
  const pola = escapeRegex(kata);
  const angka = kata.replace(/\D/g, "");
  const or = [
    { nama: { $regex: pola, $options: "i" } },
    { no_rm: { $regex: pola, $options: "i" } },
    { nik: { $regex: pola, $options: "i" } },
    { no_hp: { $regex: pola, $options: "i" } },
    { no_kartu_bpjs: { $regex: pola, $options: "i" } },
  ];
  if (angka.length >= 4 && angka !== kata) {
    or.push(
      { nik: { $regex: angka, $options: "i" } },
      { no_hp: { $regex: angka, $options: "i" } },
      { no_kartu_bpjs: { $regex: angka, $options: "i" } }
    );
  }
  return { $or: or, is_deleted: { $ne: true } };
}

/**
 * Daftar/cari pasien langsung di database (menjangkau seluruh pasien walau > 500).
 * Mengembalikan `{ items, total }` dengan `total` adalah jumlah seluruh pasien aktif.
 * `ringkas: true` hanya mengirim kolom yang tampil di halaman Data Pasien.
 */
export async function cariPasien(base44, { q = "", limit = 200, ringkas = false } = {}) {
  const svc = base44.asServiceRole;
  const kata = String(q || "").trim();
  const lim = Math.min(Math.max(Number(limit) || 200, 1), 500);
  const query = kata ? syaratCariPasien(kata) : { is_deleted: { $ne: true } };

  const [res, total] = await Promise.all([
    svc.entities.Patient.filter(query, { sort: "nama", limit: lim }),
    svc.entities.Patient.count({ is_deleted: { $ne: true } }),
  ]);

  return { items: daftar(res).map(ringkas ? ringkasPasien : lengkapPasien), total: Number(total) || 0 };
}

/** Cari pasien lama untuk menyalin alamat & no. HP (pasien satu keluarga). */
export async function cariPasienKontak(base44, { q } = {}) {
  const kata = String(q || "").trim();
  if (kata.length < 2) return [];
  const res = await base44.asServiceRole.entities.Patient.filter(syaratCariPasien(kata), {
    sort: "nama",
    limit: 10,
  });
  return daftar(res).map((p) => ({
    id: p.id,
    no_rm: p.no_rm,
    nik: p.nik,
    nama: p.nama,
    tgl_lahir: p.tgl_lahir,
    jenis_kelamin: p.jenis_kelamin,
    alamat: p.alamat || "",
    ...kolomDomisili(p),
    alamat_jalan: p.alamat_jalan || "",
    rt: p.rt || "",
    rw: p.rw || "",
    provinsi_kode: p.provinsi_kode || "",
    provinsi: p.provinsi || "",
    kabupaten_kode: p.kabupaten_kode || "",
    kabupaten: p.kabupaten || "",
    kecamatan_kode: p.kecamatan_kode || "",
    kecamatan: p.kecamatan || "",
    desa_kode: p.desa_kode || "",
    desa: p.desa || "",
    no_hp: p.no_hp || "",
  }));
}

export async function cariPasienMirip(base44, { nama, nik, no_rm, tgl_lahir } = {}) {
  const svc = base44.asServiceRole;
  const kata = String(nama || "").trim();
  const nk = String(nik || "").trim();
  const rm = String(no_rm || "").trim();
  const tgl = String(tgl_lahir || "").trim();

  const or = [];
  if (nk) or.push({ nik: nk });
  if (rm) or.push({ no_rm: { $regex: `^${escapeRegex(rm)}$`, $options: "i" } });
  if (kata.length >= 2) or.push({ nama: { $regex: escapeRegex(kata), $options: "i" } });
  if (!or.length) return [];

  const res = await svc.entities.Patient.filter(
    { $or: or, is_deleted: { $ne: true } },
    { sort: "nama", limit: 25 }
  );

  return daftar(res)
    .sort((a, b) => Number(b.tgl_lahir === tgl) - Number(a.tgl_lahir === tgl))
    .slice(0, 5)
    .map((p) => ({
      id: p.id,
      no_rm: p.no_rm,
      nik: p.nik,
      nama: p.nama,
      tgl_lahir: p.tgl_lahir,
      jenis_kelamin: p.jenis_kelamin,
    }));
}

/**
 * Pasien lama berdasarkan NIK persis 16 digit (pasien terhapus diabaikan),
 * lengkap dengan kunjungan terakhir untuk ditampilkan di form pasien baru.
 */
export async function cariPasienNik(base44, { nik } = {}) {
  const nk = String(nik || "").replace(/\D/g, "");
  if (nk.length !== 16) return null;
  const svc = base44.asServiceRole;
  const res = await svc.entities.Patient.filter(
    { nik: nk, is_deleted: { $ne: true } },
    { sort: "-updated_date", limit: 5 }
  );
  const p = daftar(res)[0];
  if (!p) return null;

  const order = await svc.entities.Order.filter(
    { patient_id: p.id, is_deleted: { $ne: true } },
    { sort: "-created_date", limit: 1 }
  );
  const terakhir = daftar(order)[0];

  return {
    id: p.id,
    no_rm: p.no_rm || "",
    nik: p.nik || "",
    nama: p.nama || "",
    tgl_lahir: p.tgl_lahir || "",
    jenis_kelamin: p.jenis_kelamin || "",
    status_perkawinan: p.status_perkawinan || "",
    alamat: p.alamat || "",
    ...kolomDomisili(p),
    alamat_jalan: p.alamat_jalan || "",
    rt: p.rt || "",
    rw: p.rw || "",
    provinsi_kode: p.provinsi_kode || "",
    provinsi: p.provinsi || "",
    kabupaten_kode: p.kabupaten_kode || "",
    kabupaten: p.kabupaten || "",
    kecamatan_kode: p.kecamatan_kode || "",
    kecamatan: p.kecamatan || "",
    desa_kode: p.desa_kode || "",
    desa: p.desa || "",
    no_hp: p.no_hp || "",
    kunjungan_terakhir: terakhir?.tgl_order || terakhir?.created_date || "",
  };
}

/** Kolom untuk tabel Data Pasien saja; domisili cukup alamat gabungannya. */
function ringkasPasien(p) {
  return {
    id: p.id,
    no_rm: p.no_rm || "",
    nik: p.nik || "",
    nama: p.nama || "",
    tgl_lahir: p.tgl_lahir || "",
    jenis_kelamin: p.jenis_kelamin || "",
    status_perkawinan: p.status_perkawinan || "",
    no_hp: p.no_hp || "",
    alamat: p.alamat || "",
    ...(domisiliBeda(p) ? { domisili_sama: false, domisili_alamat: alamatTinggal(p) } : {}),
  };
}

function lengkapPasien(p) {
  return {
    id: p.id,
    no_rm: p.no_rm || "",
    nik: p.nik || "",
    no_kartu_bpjs: p.no_kartu_bpjs || "",
    nama: p.nama || "",
    tgl_lahir: p.tgl_lahir || "",
    jenis_kelamin: p.jenis_kelamin || "",
    status_perkawinan: p.status_perkawinan || "",
    alamat: p.alamat || "",
    ...kolomDomisili(p),
    alamat_jalan: p.alamat_jalan || "",
    rt: p.rt || "",
    rw: p.rw || "",
    provinsi_kode: p.provinsi_kode || "",
    provinsi: p.provinsi || "",
    kabupaten_kode: p.kabupaten_kode || "",
    kabupaten: p.kabupaten || "",
    kecamatan_kode: p.kecamatan_kode || "",
    kecamatan: p.kecamatan || "",
    desa_kode: p.desa_kode || "",
    desa: p.desa || "",
    no_hp: p.no_hp || "",
  };
}

/**
 * Cari pasien lama dari NIK (16 digit) atau No. Kartu BPJS (13 digit).
 * Dipakai kolom pencarian di form pendaftaran.
 */
export async function cariPasienKunci(base44, { kunci } = {}) {
  const angka = String(kunci || "").replace(/\D/g, "");
  if (angka.length !== 16 && angka.length !== 13) {
    return {
      ok: false,
      message: "Masukkan 16 digit NIK atau 13 digit No. Kartu BPJS.",
      jenis: "",
      pasien: [],
    };
  }

  const jenis = angka.length === 16 ? "nik" : "kartu";
  const query =
    jenis === "nik"
      ? { nik: angka, is_deleted: { $ne: true } }
      : { no_kartu_bpjs: angka, is_deleted: { $ne: true } };

  const res = await base44.asServiceRole.entities.Patient.filter(query, {
    sort: "-updated_date",
    limit: 5,
  });

  return { ok: true, jenis, pasien: daftar(res).map(lengkapPasien) };
}

/** 3 kunjungan terakhir pasien: tanggal, nomor lab, dan nama pemeriksaan. */
export async function kunjunganTerakhir(base44, { patient_id } = {}) {
  const id = String(patient_id || "").trim();
  if (!id) return [];
  const svc = base44.asServiceRole;

  const res = await svc.entities.Order.filter(
    { patient_id: id, is_deleted: { $ne: true } },
    { sort: "-created_date", limit: 3 }
  );
  const orders = daftar(res);
  if (!orders.length) return [];

  const itemRes = await svc.entities.OrderItem.filter(
    { order_id: { $in: orders.map((o) => o.id) }, is_deleted: { $ne: true } },
    { limit: 300 }
  );
  const items = daftar(itemRes);

  return orders.map((o) => {
    const milik = items.filter((i) => i.order_id === o.id);
    const paket = [];
    milik.forEach((i) => {
      const kode = i.paket_kode || "";
      if (kode && !paket.some((p) => p.kode === kode)) {
        paket.push({ kode, nama: i.paket_nama || kode });
      }
    });
    return {
      id: o.id,
      no_lab: o.no_lab || "",
      tanggal: o.tgl_order || o.created_date || "",
      status: o.status || "",
      tes: milik.map((i) => i.test_nama),
      paket,
      satuan: milik
        .filter((i) => !i.paket_kode)
        .map((i) => ({ kode: i.test_kode, nama: i.test_nama })),
      kode_tes: milik.map((i) => i.test_kode).filter(Boolean),
    };
  });
}

/**
 * Pasien untuk order baru: pakai yang sudah terdaftar dengan NIK sama,
 * selain itu buat pasien baru (no. RM & pemeriksaan NIK ganda diaudit di auditedWrite).
 */
export async function pastikanPasien(base44, { me, data } = {}) {
  const svc = base44.asServiceRole;
  const nik = String(data?.nik || "").replace(/\D/g, "");
  const nama = String(data?.nama || "").trim();
  const tgl = String(data?.tgl_lahir || "").trim();
  if (!nama) throw new Error("Nama pasien baru wajib diisi.");
  if (!tgl) throw new Error("Tanggal lahir pasien baru wajib diisi.");

  if (nik.length === 16) {
    const ada = daftar(
      await svc.entities.Patient.filter({ nik, is_deleted: { $ne: true } }, { limit: 1 })
    )[0];
    if (ada) return ada;
  }

  const isi = {
    ...data,
    nama,
    tgl_lahir: tgl,
    nik: nik.length === 16 ? nik : "",
    no_kartu_bpjs: String(data?.no_kartu_bpjs || "")
      .replace(/\D/g, "")
      .slice(0, 13),
    alamat: gabungAlamat(data) || String(data?.alamat || "").trim(),
    ...(data?.domisili_sama === false
      ? {
          domisili_sama: false,
          domisili_alamat:
            gabungAlamat(ambilAlamat(data, "domisili_")) ||
            String(data?.domisili_alamat || "").trim(),
        }
      : domisiliKosong()),
  };

  const { id } = await auditedWrite(base44, {
    tabel: "Patient",
    aksi: "create",
    me,
    data: isi,
  });
  return svc.entities.Patient.get(id);
}
