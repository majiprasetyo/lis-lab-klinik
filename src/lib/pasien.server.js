import { kunciJalan } from "@/lib/jalan";
import { ambilAlamat, domisiliKosong, kolomDomisili } from "@/lib/domisili";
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

/** Cari pasien lama untuk menyalin alamat & no. HP (pasien satu keluarga). */
export async function cariPasienKontak(base44, { q } = {}) {
  const kata = String(q || "").trim().toLowerCase();
  if (kata.length < 2) return [];
  const res = await base44.asServiceRole.entities.Patient.filter(
    { is_deleted: { $ne: true } },
    { sort: "nama", limit: 500 }
  );
  return daftar(res)
    .filter((p) =>
      [p.nama, p.no_rm, p.nik, p.no_hp].some((v) => String(v || "").toLowerCase().includes(kata))
    )
    .slice(0, 10)
    .map((p) => ({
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
  const res = await svc.entities.Patient.filter(
    { is_deleted: { $ne: true } },
    { sort: "nama", limit: 500 }
  );
  const kata = String(nama || "").trim().toLowerCase();
  const nk = String(nik || "").trim();
  const rm = String(no_rm || "").trim().toLowerCase();
  const tgl = String(tgl_lahir || "").trim();

  return daftar(res)
    .filter((p) => {
      if (nk && String(p.nik || "").trim() === nk) return true;
      if (rm && String(p.no_rm || "").toLowerCase() === rm) return true;
      if (kata && String(p.nama || "").toLowerCase().includes(kata)) return true;
      return false;
    })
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

  return orders.map((o) => ({
    id: o.id,
    no_lab: o.no_lab || "",
    tanggal: o.tgl_order || o.created_date || "",
    status: o.status || "",
    tes: items.filter((i) => i.order_id === o.id).map((i) => i.test_nama),
  }));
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
    no_kartu_bpjs: String(data?.no_kartu_bpjs || "").replace(/\D/g, "").slice(0, 13),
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