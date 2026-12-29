// Sinkronisasi data Kepuasan Pasien (SKM) dari LIS ke portal Mutu Fasyankes Kemenkes
// (https://mutufasyankes.kemkes.go.id/survei_kepuasan/form_survei_kepuasan).
// Portal Kemenkes tidak menyediakan API publik/impor Excel, sehingga userscript
// `tools/lis-ke-mutufasyankes-skm.user.js` menarik responden belum terkirim dari
// `/api/ekspor-mutufasyankes`, menginputkan ke form resmi memakai sesi login petugas,
// lalu menandai responden sudah tersinkron di sini agar tidak pernah terkirim ganda.
import { ambilSemua } from "@/lib/ambil-semua.server";
import { auditedWrite } from "@/lib/lab.server";
import { isAdmin } from "@/lib/roles";
import {
  UNIT_MUTUFASYANKES,
  hitungSkm,
  petakanUnitMutuFasyankes,
} from "@/lib/skm";
import { tanggalJakarta } from "@/lib/waktu";

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

function wajibKelolaSinkron(me) {
  if (isAdmin(me) || me?.lab_role === "mutu") return;
  throw Object.assign(
    new Error("Hanya peran Admin atau Mutu yang boleh menyinkronkan SKM ke Mutu Fasyankes."),
    { status: 403 }
  );
}

export function rentangBulanSkm(bulanInput) {
  const bulan = String(bulanInput || "").trim() || tanggalJakarta(new Date()).slice(0, 7);
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(bulan);
  if (!m) {
    throw Object.assign(new Error("Format bulan harus YYYY-MM (mis. 2026-12)."), { status: 400 });
  }
  const tahun = Number(m[1]);
  const bln = Number(m[2]);
  const akhir = new Date(Date.UTC(tahun, bln, 0)).getUTCDate();
  return {
    bulan,
    from: `${bulan}-01`,
    to: `${bulan}-${String(akhir).padStart(2, "0")}`,
  };
}

function skorSah(v) {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 4;
}

/**
 * Ambil daftar responden SKM pada satu bulan (`YYYY-MM`) untuk disinkronkan ke Mutu Fasyankes.
 * Secara bawaan hanya mengembalikan responden yang belum memiliki `mutufasyankes_synced_at`.
 */
export async function ambilAntreanSkmMutuFasyankes(base44, { bulan, semua = false } = {}) {
  const me = await base44.auth.me();
  wajibKelolaSinkron(me);

  const { bulan: periode, from, to } = rentangBulanSkm(bulan);
  const svc = base44.asServiceRole;

  const semuaRows = (
    await ambilSemua(
      svc.entities.SkmResponse,
      { tanggal: { $gte: from, $lte: to }, is_deleted: { $ne: true } },
      { sort: "waktu_survei" }
    )
  ).filter(
    (r) =>
      skorSah(r.u1) &&
      skorSah(r.u2) &&
      skorSah(r.u3) &&
      skorSah(r.u4) &&
      skorSah(r.u5) &&
      skorSah(r.u6) &&
      skorSah(r.u7) &&
      skorSah(r.u8) &&
      skorSah(r.u9)
  );

  const hasil = hitungSkm(semuaRows);
  const sudah = semuaRows.filter((r) => Boolean(r.mutufasyankes_synced_at));
  const belum = semuaRows.filter((r) => !r.mutufasyankes_synced_at);
  const sumberList = semua ? semuaRows : belum;

  return {
    ok: true,
    bulan: periode,
    from,
    to,
    total: semuaRows.length,
    sudah_kirim: sudah.length,
    belum_kirim: belum.length,
    ikm: Math.round(hasil.nilaiIkm * 100) / 100,
    mutu: hasil.mutu,
    unit_tersedia: UNIT_MUTUFASYANKES,
    items: sumberList.map((r) => ({
      id: r.id,
      tanggal: r.tanggal,
      waktu_survei: r.waktu_survei,
      bulan: String(r.tanggal || periode).slice(0, 7),
      unit_default: petakanUnitMutuFasyankes(r.jenis_layanan),
      jenis_layanan: r.jenis_layanan || "Pemeriksaan Laboratorium Klinik",
      no_lab: r.no_lab || "",
      u1: Number(r.u1),
      u2: Number(r.u2),
      u3: Number(r.u3),
      u4: Number(r.u4),
      u5: Number(r.u5),
      u6: Number(r.u6),
      u7: Number(r.u7),
      u8: Number(r.u8),
      u9: Number(r.u9),
      synced: Boolean(r.mutufasyankes_synced_at),
      mutufasyankes_synced_at: r.mutufasyankes_synced_at || "",
      mutufasyankes_bulan: r.mutufasyankes_bulan || "",
      mutufasyankes_unit: r.mutufasyankes_unit || "",
      mutufasyankes_no_responden: r.mutufasyankes_no_responden || "",
    })),
  };
}

/**
 * Tandai satu atau banyak responden SKM sebagai sudah tersinkron ke Mutu Fasyankes
 * (atau reset status sinkronnya agar dapat dikirim ulang bila data di portal dihapus).
 */
export async function tandaiSkmMutuFasyankes(base44, { items = [], reset = false } = {}) {
  const me = await base44.auth.me();
  wajibKelolaSinkron(me);

  if (!Array.isArray(items) || !items.length) {
    throw Object.assign(new Error("Daftar responden (items) wajib diisi."), { status: 400 });
  }
  if (items.length > 500) {
    throw Object.assign(new Error("Maksimal 500 responden per permintaan."), { status: 400 });
  }

  const svc = base44.asServiceRole;
  const now = new Date().toISOString();
  let diperbarui = 0;
  let dilewati = 0;

  for (const item of items) {
    const id = String(typeof item === "string" ? item : item?.id || "").trim();
    if (!id) {
      dilewati += 1;
      continue;
    }
    const existing = await svc.entities.SkmResponse.get(id).catch(() => null);
    if (!existing || existing.is_deleted) {
      dilewati += 1;
      continue;
    }

    const patch = reset
      ? {
          mutufasyankes_synced_at: "",
          mutufasyankes_bulan: "",
          mutufasyankes_unit: "",
          mutufasyankes_no_responden: "",
          mutufasyankes_synced_by: "",
        }
      : {
          mutufasyankes_synced_at: now,
          mutufasyankes_bulan:
            String(item?.bulan || existing.tanggal || "").trim().slice(0, 7) || "",
          mutufasyankes_unit:
            String(item?.unit || "").trim() ||
            petakanUnitMutuFasyankes(existing.jenis_layanan),
          mutufasyankes_no_responden: String(item?.no_responden || "").trim(),
          mutufasyankes_synced_by: me.email || "",
        };

    await auditedWrite(base44, {
      tabel: "SkmResponse",
      aksi: "update",
      id: existing.id,
      data: patch,
      me,
    });
    diperbarui += 1;
  }

  return { ok: true, reset, diperbarui, dilewati };
}
