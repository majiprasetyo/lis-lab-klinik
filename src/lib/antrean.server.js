// Antrean loket pendaftaran: kiosk ambil nomor (cetak tiket), layar TV ruang tunggu (dengan suara),
// dan pemanggil di meja petugas. Nomor direset tiap hari (WIB): A-001, A-002, ...
//
// Kiosk & layar TV tidak login: mereka memakai kunci perangkat (secret ANTREAN_KUNCI_PERANGKAT) yang
// disimpan di browser perangkat itu. Data antrean tidak berisi identitas pasien, hanya nomor.
import crypto from "node:crypto";
import { secrets } from "base44:runtime";
import { tanggalJakarta } from "@/lib/waktu";
import { canRegister } from "@/lib/roles";

const PREFIX = "A";
const STATUS_PETUGAS = ["selesai", "lewat", "menunggu"];

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

function galat(pesan, status) {
  return Object.assign(new Error(pesan), { status });
}

const sha = (s) => crypto.createHash("sha256").update(String(s)).digest();

/** Kunci perangkat untuk kiosk & layar. Kosong = fitur kiosk/layar belum diaktifkan. */
function cekKunciPerangkat(kunci) {
  const benar = String(secrets.get("ANTREAN_KUNCI_PERANGKAT") || "").trim();
  if (!benar) {
    throw galat("Antrean belum diaktifkan: isi ANTREAN_KUNCI_PERANGKAT di .env server.", 503);
  }
  if (!kunci || !crypto.timingSafeEqual(sha(kunci), sha(benar))) {
    throw galat("Perangkat ini belum diizinkan. Buka alamat kiosk/layar dengan kunci yang benar.", 403);
  }
}

function cekPetugas(user) {
  if (!canRegister(user)) throw galat("Hanya petugas pendaftaran yang dapat memanggil antrean.", 403);
}

// Satu proses Node melayani semua permintaan, jadi rantai janji ini cukup untuk mencegah dua
// tiket mendapat nomor yang sama bila kiosk ditekan bersamaan.
let rantai = Promise.resolve();
function berurutan(fn) {
  const hasil = rantai.then(fn, fn);
  rantai = hasil.catch(() => {});
  return hasil;
}

let terakhirAmbil = 0;

async function antreanHariIni(svc, tanggal = tanggalJakarta()) {
  return daftar(
    await svc.entities.Antrean.filter(
      { tanggal, layanan: "pendaftaran", is_deleted: { $ne: true } },
      { sort: "urut", limit: 2000 }
    )
  );
}

async function kop(svc) {
  const s =
    daftar(
      await svc.entities.Setting.filter(
        { kunci: "laboratorium", is_deleted: { $ne: true } },
        { limit: 1 }
      )
    )[0] || {};
  return {
    kop_1: s.kop_1 || "",
    kop_2: s.kop_2 || "",
    kop_3: s.kop_3 || "",
    alamat: s.alamat || "",
  };
}

const ringkas = (a) => ({
  id: a.id,
  nomor: a.nomor,
  urut: a.urut,
  status: a.status,
  loket: a.loket || "",
  waktu_ambil: a.waktu_ambil || "",
  waktu_panggil: a.waktu_panggil || "",
  jumlah_panggil: a.jumlah_panggil || 0,
  dipanggil_oleh: a.dipanggil_oleh || "",
});

/** Kiosk: ambil nomor baru. */
export async function ambilNomorAntrean(base44, { kunci }) {
  cekKunciPerangkat(kunci);
  const svc = base44.asServiceRole;
  return berurutan(async () => {
    const sekarang = Date.now();
    if (sekarang - terakhirAmbil < 1500) {
      throw galat("Mohon tunggu sebentar, nomor sedang dicetak.", 429);
    }
    terakhirAmbil = sekarang;
    const tanggal = tanggalJakarta();
    const semua = await antreanHariIni(svc, tanggal);
    const urut = (semua.at(-1)?.urut || 0) + 1;
    const nomor = `${PREFIX}-${String(urut).padStart(3, "0")}`;
    const rec = await svc.entities.Antrean.create({
      tanggal,
      layanan: "pendaftaran",
      urut,
      nomor,
      status: "menunggu",
      waktu_ambil: new Date().toISOString(),
      jumlah_panggil: 0,
    });
    return {
      ...ringkas(rec),
      tanggal,
      menunggu_di_depan: semua.filter((a) => a.status === "menunggu").length,
      kop: await kop(svc),
    };
  });
}

/** Layar TV: nomor yang sedang dipanggil, riwayat panggilan, dan jumlah yang menunggu. */
export async function layarAntrean(base44, { kunci }) {
  cekKunciPerangkat(kunci);
  const svc = base44.asServiceRole;
  const tanggal = tanggalJakarta();
  const semua = await antreanHariIni(svc, tanggal);
  const dipanggil = semua
    .filter((a) => a.waktu_panggil && a.status !== "menunggu")
    .sort((a, b) => String(b.waktu_panggil).localeCompare(String(a.waktu_panggil)));
  return {
    tanggal,
    sekarang: new Date().toISOString(),
    terkini: dipanggil[0] ? ringkas(dipanggil[0]) : null,
    riwayat: dipanggil.slice(1, 6).map(ringkas),
    menunggu: semua.filter((a) => a.status === "menunggu").length,
    kop: await kop(svc),
  };
}

/** Petugas: daftar antrean hari ini. */
export async function daftarAntreanHariIni(base44, user) {
  cekPetugas(user);
  const svc = base44.asServiceRole;
  const tanggal = tanggalJakarta();
  return { tanggal, antrean: (await antreanHariIni(svc, tanggal)).map(ringkas) };
}

/**
 * Petugas: panggil. Tanpa `id` = panggil nomor menunggu berikutnya (nomor yang sedang dilayani di
 * loket yang sama otomatis ditandai selesai). Dengan `id` = panggil ulang / panggil nomor tertentu.
 */
export async function panggilAntrean(base44, user, { loket, id }) {
  cekPetugas(user);
  const svc = base44.asServiceRole;
  return berurutan(async () => {
    const tanggal = tanggalJakarta();
    const semua = await antreanHariIni(svc, tanggal);
    const now = new Date().toISOString();

    let target;
    if (id) {
      target = semua.find((a) => a.id === id);
      if (!target) throw galat("Nomor antrean tidak ditemukan (hanya antrean hari ini).", 404);
    } else {
      target = semua.find((a) => a.status === "menunggu");
      if (!target) throw galat("Tidak ada antrean yang menunggu.", 409);
      for (const a of semua) {
        if (a.status === "dipanggil" && a.loket === loket && a.id !== target.id) {
          await svc.entities.Antrean.update(a.id, { status: "selesai", waktu_selesai: now });
        }
      }
    }

    const rec = await svc.entities.Antrean.update(target.id, {
      status: "dipanggil",
      loket,
      waktu_panggil: now,
      jumlah_panggil: (target.jumlah_panggil || 0) + 1,
      dipanggil_oleh: user.email,
    });
    return ringkas(rec);
  });
}

/** Petugas: tandai selesai, lewati (tidak hadir), atau kembalikan ke antrean. */
export async function ubahStatusAntrean(base44, user, { id, status }) {
  cekPetugas(user);
  if (!STATUS_PETUGAS.includes(status)) throw galat("Status tidak dikenal.", 400);
  const svc = base44.asServiceRole;
  return berurutan(async () => {
    const a = await svc.entities.Antrean.get(id).catch(() => null);
    if (!a || a.is_deleted || a.tanggal !== tanggalJakarta()) {
      throw galat("Nomor antrean tidak ditemukan (hanya antrean hari ini).", 404);
    }
    const data =
      status === "menunggu"
        ? { status, waktu_selesai: "" }
        : { status, waktu_selesai: new Date().toISOString() };
    return ringkas(await svc.entities.Antrean.update(id, data));
  });
}
