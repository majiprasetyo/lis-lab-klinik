// Alur hasil pemeriksaan: input, verifikasi, validasi, koreksi, dan lapor kritis.
// Semua penulisan lewat auditedWrite (waktu & pelaku diisi server).
import { tanpaSpesimen } from "@/lib/spesimen";
import { auditedWrite } from "@/lib/lab.server";
import { bolehSelesaikan } from "@/lib/selesai.server";
import { cekBlokirQc } from "@/lib/qc.server";
import { sisaHari } from "@/lib/format";
import {
  diLuarLinearitas,
  hitungFlag,
  pilihKritis,
  pilihRujukan,
  teksHasil,
  teksLinearitas,
  teksRujukan,
  usiaHari,
} from "@/lib/hasil";

function daftar(res) {
  return Array.isArray(res) ? res : res?.items || [];
}

function angkaAtauNull(v) {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

async function satu(svc, tabel, query) {
  const rows = daftar(await svc.entities[tabel].filter(query, { limit: 1 }));
  return rows[0] || null;
}

function tolakAkses(pesan) {
  return Object.assign(new Error(pesan), { status: 403 });
}

/** Master pemeriksaan, nilai rujukan, dan nilai kritis untuk kode tertentu. */
async function konfigurasi(svc, kodes) {
  const uniq = [...new Set((kodes || []).filter(Boolean))];
  if (!uniq.length) return { test: {}, ranges: {}, kritis: {} };
  const [tests, ranges, kritis] = await Promise.all([
    daftar(
      await svc.entities.Test.filter(
        { kode: { $in: uniq }, is_deleted: { $ne: true } },
        { limit: 500 }
      )
    ),
    daftar(
      await svc.entities.ReferenceRange.filter(
        { test_kode: { $in: uniq }, is_deleted: { $ne: true } },
        { limit: 500 }
      )
    ),
    daftar(
      await svc.entities.CriticalValue.filter(
        { test_kode: { $in: uniq }, is_deleted: { $ne: true } },
        { limit: 500 }
      )
    ),
  ]);
  const kelompok = (arr, key) => {
    const map = {};
    arr.forEach((x) => {
      const k = x[key];
      if (!map[k]) map[k] = [];
      map[k].push(x);
    });
    return map;
  };
  return {
    test: Object.fromEntries(tests.map((t) => [t.kode, t])),
    ranges: kelompok(ranges, "test_kode"),
    kritis: kelompok(kritis, "test_kode"),
  };
}

/** SIP validator harus masih berlaku pada data Staff miliknya. */
export async function cekSip(svc, email) {
  if (!email) return { ok: false, alasan: "Email pengguna tidak diketahui." };
  const staff = await satu(svc, "Staff", { user_email: email, is_deleted: { $ne: true } });
  if (!staff) {
    return { ok: false, alasan: "Data Staff untuk akun ini belum ada — hubungi admin." };
  }
  if (!staff.no_sip) return { ok: false, alasan: "Nomor SIP belum diisi pada data Staff." };
  const sisa = sisaHari(staff.sip_berlaku);
  if (sisa === null) {
    return { ok: false, alasan: "Masa berlaku SIP belum diisi pada data Staff." };
  }
  if (sisa < 0) {
    return { ok: false, alasan: `SIP kedaluwarsa ${Math.abs(sisa)} hari — perbarui data Staff.` };
  }
  return {
    ok: true,
    no_sip: staff.no_sip,
    sip_berlaku: staff.sip_berlaku,
    sisa,
    nama: staff.nama,
  };
}

function nilaiFinal({ test, rujukan, kritis, angka, teks }) {
  const kualitatif = test?.tipe_hasil === "kualitatif";
  const hasil = hitungFlag({ test, angka, teks, rujukan, kritis });
  return {
    nilai_angka: kualitatif ? null : angka,
    nilai_teks: kualitatif ? String(teks || "").trim() : "",
    flag: hasil.flag,
    is_kritis: hasil.isKritis,
    satuan: test?.satuan || "",
    teks_rujukan_dipakai: teksRujukan(rujukan),
  };
}

function cekLinier(test, angka, catatan, nama) {
  if (!diLuarLinearitas(test, angka)) return;
  if (String(catatan || "").trim()) return;
  throw new Error(
    `Nilai ${nama} (${angka}) di luar batas linearitas ${teksLinearitas(test)} — isi kolom catatan, misalnya pengenceran.`
  );
}

/** Hasil terakhir pasien untuk tes yang sama dari order lain (delta check). */
async function hasilSebelumnya(svc, patientIds, kodes, kecualiOrderIds = []) {
  if (!patientIds.length || !kodes.length) return {};
  const rows = daftar(
    await svc.entities.Result.filter(
      {
        patient_id: { $in: patientIds },
        test_kode: { $in: kodes },
        is_deleted: { $ne: true },
        status: { $ne: "direvisi" },
      },
      { sort: "-waktu_hasil", limit: 2000 }
    )
  );
  const kecuali = new Set(kecualiOrderIds);
  const map = {};
  rows.forEach((h) => {
    if (kecuali.has(h.order_id)) return;
    const k = `${h.patient_id}|${h.test_kode}`;
    if (!map[k]) map[k] = h;
  });
  return map;
}

function rakitItem(order, item, hasil, konf, usia, prevMap) {
  const test = konf.test[item.test_kode] || null;
  const rujukan = pilihRujukan(konf.ranges[item.test_kode] || [], {
    jk: order.jenis_kelamin,
    usiaHari: usia,
  });
  const kritis = pilihKritis(konf.kritis[item.test_kode] || [], usia);
  return {
    ...item,
    test,
    rujukan,
    kritis,
    rujukanTeks: teksRujukan(rujukan),
    hasil: hasil || null,
    sebelumnya: prevMap[`${order.patient_id}|${item.test_kode}`] || null,
  };
}

/** Selaraskan status order: diperiksa selama ada hasil, selesai bila semua valid & kritis dilapor. */
async function selaraskanStatusOrder(base44, me, order) {
  if (!order) return null;
  if (["batal", "perlu_sampel_ulang"].includes(order.status)) return order.status;
  const svc = base44.asServiceRole;
  const items = daftar(
    await svc.entities.OrderItem.filter(
      { order_id: order.id, is_deleted: { $ne: true } },
      { limit: 200 }
    )
  );
  const hasil = daftar(
    await svc.entities.Result.filter(
      { order_id: order.id, is_deleted: { $ne: true }, status: { $ne: "direvisi" } },
      { limit: 300 }
    )
  );
  if (!hasil.length) return order.status;

  const semuaValid =
    items.length > 0 &&
    items.every((it) => hasil.some((h) => h.order_item_id === it.id && h.status === "divalidasi"));
  let target = "diperiksa";
  if (semuaValid) {
    const cek = await bolehSelesaikan(svc, order.id);
    target = cek.ok ? "selesai" : "diperiksa";
  }
  if (order.status === target) return target;
  await auditedWrite(base44, {
    tabel: "Order",
    aksi: "update",
    id: order.id,
    me,
    data: { status: target },
    alur_spesimen: true,
  });
  return target;
}

/** Data satu order untuk halaman input hasil / validasi. */
export async function muatHasilKerja(base44, { order_id }) {
  const me = await base44.auth.me();
  const svc = base44.asServiceRole;
  const order = await svc.entities.Order.get(order_id);
  const [items, semuaHasil, specimens, laporan, sip] = await Promise.all([
    svc.entities.OrderItem.filter(
      { order_id, is_deleted: { $ne: true } },
      { sort: "bagian", limit: 200 }
    ),
    svc.entities.Result.filter(
      { order_id, is_deleted: { $ne: true } },
      { sort: "-versi", limit: 300 }
    ),
    svc.entities.Specimen.filter(
      { order_id, is_deleted: { $ne: true } },
      { limit: 100 }
    ),
    svc.entities.CriticalReport.filter(
      { order_id, is_deleted: { $ne: true } },
      { limit: 200 }
    ),
    cekSip(svc, me?.email),
  ]);

  const daftarItem = daftar(items);
  const daftarHasil = daftar(semuaHasil);
  const aktif = daftarHasil.filter((h) => h.status !== "direvisi");
  const perItem = new Map();
  aktif.forEach((h) => {
    const ada = perItem.get(h.order_item_id);
    if (!ada || (h.versi || 1) > (ada.versi || 1)) perItem.set(h.order_item_id, h);
  });
  const konf = await konfigurasi(svc, daftarItem.map((i) => i.test_kode));
  const usia = usiaHari(order.tgl_lahir);
  const prev = await hasilSebelumnya(
    svc,
    [order.patient_id].filter(Boolean),
    daftarItem.map((i) => i.test_kode),
    [order_id]
  );
  const terima = new Set(
    daftar(specimens)
      .filter((s) => s.status === "diterima" || s.status === "dibuang")
      .map((s) => s.jenis_spesimen)
  );
  const petaLaporan = new Map(daftar(laporan).map((l) => [l.result_id, l]));

  return {
    order,
    me: { email: me?.email, role: me?.role, lab_role: me?.lab_role },
    sip,
    items: daftarItem.map((it) => {
      const hasil = perItem.get(it.id) || null;
      return {
        ...rakitItem(order, it, hasil, konf, usia, prev),
        spesimenDiterima: tanpaSpesimen(it.jenis_spesimen) || terima.has(it.jenis_spesimen),
        laporan: hasil ? petaLaporan.get(hasil.id) || null : null,
        riwayat: daftarHasil
          .filter((h) => h.order_item_id === it.id)
          .sort((a, b) => (b.versi || 1) - (a.versi || 1)),
      };
    }),
  };
}

/** Simpan hasil satu order sekaligus (status: diperiksa). */
export async function simpanHasil(base44, { order_id, hasil }) {
  const me = await base44.auth.me();
  if (!(me?.role === "admin" || me?.lab_role === "analis")) {
    throw tolakAkses("Hanya analis yang dapat mengisi hasil pemeriksaan.");
  }
  const svc = base44.asServiceRole;
  const order = await svc.entities.Order.get(order_id);
  if (order.status === "batal") throw new Error("Order dibatalkan — hasil tidak dapat diisi.");

  const items = daftar(
    await svc.entities.OrderItem.filter(
      { order_id, is_deleted: { $ne: true } },
      { limit: 200 }
    )
  );
  const petaItem = new Map(items.map((i) => [i.id, i]));
  const konf = await konfigurasi(svc, items.map((i) => i.test_kode));
  const usia = usiaHari(order.tgl_lahir);
  const lama = daftar(
    await svc.entities.Result.filter(
      { order_id, is_deleted: { $ne: true }, status: { $ne: "direvisi" } },
      { limit: 300 }
    )
  );
  const petaHasil = new Map(lama.map((h) => [h.order_item_id, h]));

  // Penguncian hasil (PM 1.7): hanya bila pengaturan diaktifkan.
  await cekBlokirQc(svc, {
    tests: konf.test,
    kodes: (hasil || [])
      .map((h) => petaItem.get(h.order_item_id)?.test_kode)
      .filter(Boolean),
  });

  const now = new Date().toISOString();
  let jumlah = 0;

  for (const masuk of hasil || []) {
    const item = petaItem.get(masuk.order_item_id);
    if (!item) continue;
    const test = konf.test[item.test_kode] || null;
    const kualitatif = test?.tipe_hasil === "kualitatif";
    const angka = angkaAtauNull(masuk.nilai_angka);
    const teks = String(masuk.nilai_teks || "").trim();
    if (kualitatif ? !teks : angka === null) continue;

    const ada = petaHasil.get(item.id);
    if (ada && ada.status === "divalidasi") {
      throw new Error(`Hasil ${item.test_nama} sudah divalidasi — gunakan Koreksi.`);
    }
    if (ada && ada.status === "diverifikasi") {
      throw new Error(`Hasil ${item.test_nama} sudah diverifikasi dan tidak dapat diubah.`);
    }
    if (!kualitatif) cekLinier(test, angka, masuk.catatan, item.test_nama);

    const rujukan = pilihRujukan(konf.ranges[item.test_kode] || [], {
      jk: order.jenis_kelamin,
      usiaHari: usia,
    });
    const kritis = pilihKritis(konf.kritis[item.test_kode] || [], usia);
    const nilai = nilaiFinal({ test, rujukan, kritis, angka, teks });
    const data = {
      order_item_id: item.id,
      order_id,
      patient_id: order.patient_id,
      no_lab: order.no_lab,
      test_kode: item.test_kode,
      test_nama: item.test_nama,
      bagian: item.bagian || "",
      ...nilai,
      alat: String(masuk.alat || "").trim(),
      lot_reagen: String(masuk.lot_reagen || "").trim(),
      catatan: String(masuk.catatan || "").trim(),
      pemeriksa_email: me.email,
      waktu_hasil: now,
      status: "diperiksa",
      versi: ada?.versi || 1,
    };

    if (ada) {
      await auditedWrite(base44, { tabel: "Result", aksi: "update", id: ada.id, me, data });
    } else {
      await auditedWrite(base44, { tabel: "Result", aksi: "create", me, data });
    }
    if (item.status !== "diperiksa") {
      await auditedWrite(base44, {
        tabel: "OrderItem",
        aksi: "update",
        id: item.id,
        me,
        data: { status: "diperiksa" },
      });
    }
    jumlah += 1;
  }

  if (!jumlah) throw new Error("Belum ada nilai hasil yang diisi.");
  await selaraskanStatusOrder(base44, me, order);
  return { jumlah };
}

/** Verifikasi seluruh hasil satu order (boleh oleh analis yang sama). */
export async function verifikasiHasil(base44, { order_id }) {
  const me = await base44.auth.me();
  if (!(me?.role === "admin" || me?.lab_role === "analis")) {
    throw tolakAkses("Hanya analis yang dapat memverifikasi hasil.");
  }
  const svc = base44.asServiceRole;
  const order = await svc.entities.Order.get(order_id);
  const items = daftar(
    await svc.entities.OrderItem.filter(
      { order_id, is_deleted: { $ne: true } },
      { limit: 200 }
    )
  );
  const hasil = daftar(
    await svc.entities.Result.filter(
      { order_id, is_deleted: { $ne: true }, status: { $ne: "direvisi" } },
      { limit: 300 }
    )
  );
  const kurang = items.filter((it) => !hasil.some((h) => h.order_item_id === it.id));
  if (kurang.length) {
    throw new Error(`Masih ada ${kurang.length} pemeriksaan yang belum diisi hasilnya.`);
  }
  const target = hasil.filter((h) => h.status === "diperiksa");
  if (!target.length) throw new Error("Tidak ada hasil yang menunggu verifikasi.");

  const now = new Date().toISOString();
  for (const h of target) {
    await auditedWrite(base44, {
      tabel: "Result",
      aksi: "update",
      id: h.id,
      me,
      data: {
        status: "diverifikasi",
        verifikator_email: me.email,
        waktu_verifikasi: now,
      },
    });
    const item = items.find((i) => i.id === h.order_item_id);
    if (item && item.status !== "diverifikasi" && item.status !== "divalidasi") {
      await auditedWrite(base44, {
        tabel: "OrderItem",
        aksi: "update",
        id: item.id,
        me,
        data: { status: "diverifikasi" },
      });
    }
  }
  await selaraskanStatusOrder(base44, me, order);
  return { jumlah: target.length };
}

/** Validasi seluruh hasil order — wajib SIP berlaku pada data Staff validator. */
export async function validasiHasil(base44, { order_id }) {
  const me = await base44.auth.me();
  if (!(me?.role === "admin" || me?.lab_role === "validator")) {
    throw tolakAkses("Hanya validator yang dapat memvalidasi hasil.");
  }
  const svc = base44.asServiceRole;
  const sip = await cekSip(svc, me.email);
  if (!sip.ok) throw tolakAkses(`Validasi tidak dapat dilakukan: ${sip.alasan}`);

  const order = await svc.entities.Order.get(order_id);
  const items = daftar(
    await svc.entities.OrderItem.filter(
      { order_id, is_deleted: { $ne: true } },
      { limit: 200 }
    )
  );
  const semua = daftar(
    await svc.entities.Result.filter(
      { order_id, is_deleted: { $ne: true }, status: { $ne: "direvisi" } },
      { limit: 300 }
    )
  );
  const belum = items.filter(
    (it) => !semua.some((h) => h.order_item_id === it.id && h.status === "divalidasi")
  );
  if (!belum.length) throw new Error("Semua hasil order ini sudah divalidasi.");

  const target = semua.filter((h) => h.status === "diverifikasi");
  if (!target.length) throw new Error("Belum ada hasil yang diverifikasi untuk divalidasi.");

  const now = new Date().toISOString();
  for (const h of target) {
    await auditedWrite(base44, {
      tabel: "Result",
      aksi: "update",
      id: h.id,
      me,
      data: {
        status: "divalidasi",
        validator_email: me.email,
        waktu_validasi: now,
      },
    });
    const item = items.find((i) => i.id === h.order_item_id);
    if (item && item.status !== "divalidasi") {
      await auditedWrite(base44, {
        tabel: "OrderItem",
        aksi: "update",
        id: item.id,
        me,
        data: { status: "divalidasi" },
      });
    }
  }
  const statusOrder = await selaraskanStatusOrder(base44, me, order);

  const laporan = daftar(
    await svc.entities.CriticalReport.filter(
      { order_id, is_deleted: { $ne: true } },
      { limit: 200 }
    )
  );
  const dilapor = new Set(laporan.map((l) => l.result_id));
  const kritis = semua
    .filter((h) => h.is_kritis && (h.status === "divalidasi" || target.some((t) => t.id === h.id)))
    .filter((h) => !dilapor.has(h.id))
    .map((h) => ({
      result_id: h.id,
      test_nama: h.test_nama,
      nilai: teksHasil(h),
      flag: h.flag,
    }));

  return { jumlah: target.length, statusOrder, kritis };
}

/** Koreksi hasil tervalidasi: versi baru + catatan revisi, hasil lama menjadi "direvisi". */
export async function koreksiHasil(base44, { result_id, nilai_angka, nilai_teks, catatan, alasan }) {
  const me = await base44.auth.me();
  if (!(me?.role === "admin" || me?.lab_role === "validator")) {
    throw tolakAkses("Hanya validator yang dapat mengoreksi hasil.");
  }
  if (!String(alasan || "").trim()) throw new Error("Alasan koreksi wajib diisi.");

  const svc = base44.asServiceRole;
  const lama = await svc.entities.Result.get(result_id);
  if (lama.status !== "divalidasi") {
    throw new Error("Hanya hasil yang sudah divalidasi yang dapat dikoreksi.");
  }

  const order = await svc.entities.Order.get(lama.order_id);
  const test = await satu(svc, "Test", { kode: lama.test_kode, is_deleted: { $ne: true } });
  const kualitatif = test?.tipe_hasil === "kualitatif";
  const angka = angkaAtauNull(nilai_angka);
  const teks = String(nilai_teks || "").trim();
  if (kualitatif ? !teks : angka === null) throw new Error("Nilai hasil baru wajib diisi.");
  if (!kualitatif) cekLinier(test, angka, catatan, lama.test_nama);

  const usia = usiaHari(order.tgl_lahir);
  const rujukan = pilihRujukan(
    daftar(
      await svc.entities.ReferenceRange.filter(
        { test_kode: lama.test_kode, is_deleted: { $ne: true } },
        { limit: 200 }
      )
    ),
    { jk: order.jenis_kelamin, usiaHari: usia }
  );
  const kritis = pilihKritis(
    daftar(
      await svc.entities.CriticalValue.filter(
        { test_kode: lama.test_kode, is_deleted: { $ne: true } },
        { limit: 200 }
      )
    ),
    usia
  );

  const nilai = nilaiFinal({ test, rujukan, kritis, angka, teks });
  const now = new Date().toISOString();
  const versiBaru = (lama.versi || 1) + 1;

  const { id: baruId } = await auditedWrite(base44, {
    tabel: "Result",
    aksi: "create",
    me,
    data: {
      order_item_id: lama.order_item_id,
      order_id: lama.order_id,
      patient_id: order.patient_id,
      no_lab: lama.no_lab,
      test_kode: lama.test_kode,
      test_nama: lama.test_nama,
      bagian: lama.bagian || "",
      ...nilai,
      alat: lama.alat || "",
      lot_reagen: lama.lot_reagen || "",
      catatan: String(catatan || "").trim(),
      pemeriksa_email: me.email,
      waktu_hasil: now,
      status: "diperiksa",
      versi: versiBaru,
    },
  });

  await auditedWrite(base44, {
    tabel: "Result",
    aksi: "update",
    id: lama.id,
    me,
    data: { status: "direvisi" },
  });

  await auditedWrite(base44, {
    tabel: "ResultRevision",
    aksi: "create",
    me,
    data: {
      result_id: lama.id,
      result_baru_id: baruId,
      order_id: lama.order_id,
      no_lab: lama.no_lab,
      test_kode: lama.test_kode,
      test_nama: lama.test_nama,
      nilai_lama: teksHasil(lama),
      nilai_baru: teksHasil(nilai),
      flag_lama: lama.flag || "",
      flag_baru: nilai.flag,
      alasan: String(alasan).trim(),
      pelaku_email: me.email,
      waktu: now,
      versi_lama: lama.versi || 1,
      versi_baru: versiBaru,
    },
  });

  await auditedWrite(base44, {
    tabel: "OrderItem",
    aksi: "update",
    id: lama.order_item_id,
    me,
    data: { status: "diperiksa" },
  });
  await selaraskanStatusOrder(base44, me, order);

  return { id: baruId, versi: versiBaru };
}

/** Lapor hasil kritis — konfirmasi baca ulang wajib. */
export async function laporKritis(base44, data) {
  const me = await base44.auth.me();
  if (!(me?.role === "admin" || ["analis", "validator"].includes(me?.lab_role))) {
    throw tolakAkses("Hanya analis atau validator yang dapat melaporkan hasil kritis.");
  }
  if (!data.read_back_ok) {
    throw new Error("Konfirmasi bahwa penerima sudah membaca ulang hasil wajib dicentang.");
  }
  const svc = base44.asServiceRole;
  const result = await svc.entities.Result.get(data.result_id);
  if (!result.is_kritis) throw new Error("Hasil ini tidak ditandai kritis.");
  if (result.status !== "divalidasi") {
    throw new Error("Hasil kritis dilaporkan setelah divalidasi.");
  }
  const sudah = daftar(
    await svc.entities.CriticalReport.filter(
      { result_id: result.id, is_deleted: { $ne: true } },
      { limit: 1 }
    )
  );
  if (sudah.length) throw new Error("Hasil kritis ini sudah dilaporkan.");

  const order = await svc.entities.Order.get(result.order_id);
  const now = new Date().toISOString();

  await auditedWrite(base44, {
    tabel: "CriticalReport",
    aksi: "create",
    me,
    data: {
      result_id: result.id,
      order_id: result.order_id,
      no_lab: result.no_lab,
      test_nama: result.test_nama,
      nilai: teksHasil(result),
      dilaporkan_oleh_email: me.email,
      penerima_nama: String(data.penerima_nama || "").trim(),
      penerima_jabatan: String(data.penerima_jabatan || "").trim(),
      media: data.media,
      waktu_lapor: now,
      read_back_ok: true,
      catatan: String(data.catatan || "").trim(),
    },
  });

  await selaraskanStatusOrder(base44, me, order);
  return { ok: true };
}

/** Daftar order yang menunggu validasi beserta seluruh hasilnya. */
export async function daftarValidasi(base44) {
  const me = await base44.auth.me();
  const svc = base44.asServiceRole;
  const sip = await cekSip(svc, me?.email);

  const menunggu = daftar(
    await svc.entities.Result.filter(
      { status: "diverifikasi", is_deleted: { $ne: true } },
      { sort: "-waktu_hasil", limit: 500 }
    )
  );
  const orderIds = [...new Set(menunggu.map((h) => h.order_id).filter(Boolean))];
  if (!orderIds.length) return { sip, orders: [] };

  const [orders, items, semuaHasil, laporan] = await Promise.all([
    svc.entities.Order.filter(
      { id: { $in: orderIds }, is_deleted: { $ne: true } },
      { limit: 200 }
    ),
    svc.entities.OrderItem.filter(
      { order_id: { $in: orderIds }, is_deleted: { $ne: true } },
      { sort: "bagian", limit: 1000 }
    ),
    svc.entities.Result.filter(
      { order_id: { $in: orderIds }, is_deleted: { $ne: true }, status: { $ne: "direvisi" } },
      { limit: 1000 }
    ),
    svc.entities.CriticalReport.filter(
      { order_id: { $in: orderIds }, is_deleted: { $ne: true } },
      { limit: 500 }
    ),
  ]);

  const daftarOrder = daftar(orders);
  const daftarItem = daftar(items);
  const daftarHasil = daftar(semuaHasil);
  const konf = await konfigurasi(svc, daftarItem.map((i) => i.test_kode));
  const prev = await hasilSebelumnya(
    svc,
    [...new Set(daftarOrder.map((o) => o.patient_id).filter(Boolean))],
    [...new Set(daftarItem.map((i) => i.test_kode))],
    orderIds
  );
  const petaLaporan = new Map(daftar(laporan).map((l) => [l.result_id, l]));

  const paket = daftarOrder
    .map((order) => {
      const usia = usiaHari(order.tgl_lahir);
      const milik = daftarItem.filter((i) => i.order_id === order.id);
      return {
        order,
        items: milik.map((it) => {
          const hasil = daftarHasil.find((h) => h.order_item_id === it.id) || null;
          return {
            ...rakitItem(order, it, hasil, konf, usia, prev),
            laporan: hasil ? petaLaporan.get(hasil.id) || null : null,
          };
        }),
      };
    })
    .sort((a, b) => {
      const ca = a.order.prioritas === "cito" ? 0 : 1;
      const cb = b.order.prioritas === "cito" ? 0 : 1;
      if (ca !== cb) return ca - cb;
      return String(a.order.tgl_permintaan || "").localeCompare(
        String(b.order.tgl_permintaan || "")
      );
    });

  return { sip, orders: paket };
}