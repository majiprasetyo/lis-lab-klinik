// Bridging PCare tahap 2 — pengiriman pelayanan laboratorium BPJS ke PCare.
// Semua panggilan memakai pcareRequest (tahap 1) sehingga tercatat di PcareLog.
// Mendukung pengiriman manual maupun pengiriman otomatis latar belakang setelah validasi (opt-in).
import { ambilSemua } from "@/lib/ambil-semua.server";
import { pcareRequest } from "@/lib/pcare.server";
import { auditedWrite } from "@/lib/lab.server";
import { canKirimPcare, canRegister } from "@/lib/roles";
import { bolehAutoKirimPcare, buatAntreanBerurutan } from "@/lib/bridging-auto";

const antreanPcare = buatAntreanBerurutan(350);

const daftar = (res) => (Array.isArray(res) ? res : res?.items || []);
const teks = (v) => (v === null || v === undefined ? "" : String(v).trim());
const angka = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// TODO: cocokkan dengan katalog WS PCare v4
const ENDPOINT = {
  pendaftaran: "/pendaftaran",
  kunjungan: "/kunjungan",
  tindakan: "/tindakan",
  mcu: "/mcu",
};

const KUNJUNGAN_SEHAT = ["prolanis_prb", "skrining"];

function wajibKirim(me) {
  if (canKirimPcare(me)) return;
  throw Object.assign(
    new Error("Hanya admin dan kasir yang dapat mengirim pelayanan ke PCare."),
    { status: 403 }
  );
}

/** Tanggal PCare: dd-MM-yyyy. */
export function tanggalPcare(tgl) {
  const t = teks(tgl);
  if (!t) return "";
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(t);
  if (m) return `${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}-${m[3]}`;
  return "";
}

/** Prolanis/PRB dan skrining dicatat sebagai kunjungan sehat. */
function kunjunganSakit(order) {
  return !KUNJUNGAN_SEHAT.includes(teks(order.jenis_layanan_bpjs));
}

function nilaiHasil(hasil) {
  if (!hasil) return "";
  if (hasil.nilai_angka !== null && hasil.nilai_angka !== undefined) return String(hasil.nilai_angka);
  return teks(hasil.nilai_teks);
}

async function muatSetting(svc) {
  const rows = daftar(await svc.entities.Setting.filter({}, { limit: 5 }));
  return rows.find((s) => s.kunci === "laboratorium") || rows[0] || {};
}

// ——— Builder payload per langkah (mudah disesuaikan dengan katalog WS) ———

/** a. POST /pendaftaran — TODO: cocokkan nama field dengan katalog WS PCare v4. */
export function payloadPendaftaran(order, setting) {
  return {
    noKartu: teks(order.no_kartu_bpjs),
    tglDaftar: tanggalPcare(order.tgl_order),
    kdPoli: teks(setting.kd_poli_pcare),
    noUrut: "",
    kdTkp: teks(setting.kd_tkp_pcare) || "10",
    keluhan: "Pemeriksaan laboratorium",
    kunjSakit: kunjunganSakit(order),
  };
}

/** b. POST /kunjungan — TODO: cocokkan nama field dengan katalog WS PCare v4. */
export function payloadKunjungan(order, setting, noKunjungan) {
  return {
    noKunjungan,
    tglKunjungan: tanggalPcare(order.tgl_order),
    kdPoli: teks(setting.kd_poli_pcare),
    kdDokter: teks(setting.kd_dokter_pcare),
    keluhan: "Pemeriksaan laboratorium",
    kunjSakit: kunjunganSakit(order),
    noKartu: teks(order.no_kartu_bpjs),
    kdTkp: teks(setting.kd_tkp_pcare) || "10",
  };
}

/** c. POST /tindakan — TODO: cocokkan nama field dengan katalog WS PCare v4. */
export function payloadTindakan({ order, setting, noKunjungan, kd_tindakan, biaya, hasil }) {
  return {
    noKunjungan,
    kdTindakan: teks(kd_tindakan),
    biaya: angka(biaya),
    hasil: teks(hasil),
    keterangan: "Pemeriksaan laboratorium",
    kdDokter: teks(setting.kd_dokter_pcare),
    tglTindakan: tanggalPcare(order.tgl_order),
  };
}

/** c. POST /mcu — satu panggilan berisi seluruh field MCU. TODO: cocokkan katalog WS. */
export function payloadMcu({ order, setting, noKunjungan, isian }) {
  return {
    noKunjungan,
    kdDokter: teks(setting.kd_dokter_pcare),
    tglMcu: tanggalPcare(order.tgl_order),
    ...isian,
  };
}

// ——— Pratinjau & pengiriman ———

function progresAwal(order) {
  return order.pcare_progres && typeof order.pcare_progres === "object"
    ? { ...order.pcare_progres }
    : {};
}

/**
 * Kirim pelayanan order BPJS ke PCare.
 * dryRun=true hanya menyusun payload (tanpa memanggil PCare).
 */
export async function kirimOrderPcare(
  base44,
  { order_id, dryRun, otomatis = false, me: meOverride = null }
) {
  const me = meOverride || (await base44.auth.me());
  if (!otomatis) wajibKirim(me);
  const svc = base44.asServiceRole;

  const order = await svc.entities.Order.get(order_id);
  if (!order || order.is_deleted) {
    throw Object.assign(new Error("Order tidak ditemukan."), { status: 404 });
  }
  if (order.penjamin !== "bpjs") {
    throw new Error("Order ini bukan penjamin BPJS — tidak ada pelayanan yang dikirim ke PCare.");
  }
  if (order.status === "batal") {
    throw new Error("Order batal tidak dapat dikirim ke PCare.");
  }
  if (!teks(order.no_kartu_bpjs)) {
    throw new Error("Nomor kartu BPJS belum diisi pada order ini.");
  }
  if (!teks(order.jenis_layanan_bpjs)) {
    throw new Error("Jenis layanan BPJS belum dipilih pada order ini.");
  }

  const items = daftar(
    await svc.entities.OrderItem.filter(
      { order_id, is_deleted: { $ne: true } },
      { limit: 200 }
    )
  );
  if (!items.length) throw new Error("Order belum memiliki pemeriksaan.");

  const belumValidasi = items.filter((i) => i.status !== "divalidasi");
  if (belumValidasi.length) {
    throw Object.assign(
      new Error(
        `Masih ada ${belumValidasi.length} pemeriksaan yang belum divalidasi — seluruh hasil wajib divalidasi sebelum dikirim ke PCare.`
      ),
      { status: 400 }
    );
  }

  const [results, tests, setting] = await Promise.all([
    svc.entities.Result
      .filter({ order_id, is_deleted: { $ne: true } }, { limit: 300 })
      .then(daftar),
    svc.entities.Test.filter({}, { limit: 900 }).then(daftar),
    muatSetting(svc),
  ]);

  const resultMap = new Map(results.map((r) => [r.order_item_id, r]));
  const testMap = new Map(tests.map((t) => [t.kode, t]));

  const barisItem = items.map((i) => {
    const t = testMap.get(i.test_kode) || {};
    const mode = ["tindakan", "mcu"].includes(t.mode_kirim_pcare) ? t.mode_kirim_pcare : "manual";
    const r = resultMap.get(i.id) || null;
    return {
      id: i.id,
      test_kode: i.test_kode,
      test_nama: i.test_nama,
      mode,
      kd_tindakan: teks(t.kd_tindakan_pcare),
      field_mcu: teks(t.field_mcu_pcare),
      tarif: angka(t.tarif_bpjs),
      nilai: nilaiHasil(r),
      item_status: i.pcare_item_status || "belum",
    };
  });

  const peringatan = [];
  barisItem.forEach((b) => {
    if (b.mode === "manual") {
      peringatan.push(`${b.test_nama}: mode manual — tidak dikirim lewat WS PCare.`);
    } else if (b.mode === "tindakan" && !b.kd_tindakan) {
      peringatan.push(`${b.test_nama}: kode tindakan PCare belum diisi pada master pemeriksaan.`);
    } else if (b.mode === "mcu" && !b.field_mcu) {
      peringatan.push(`${b.test_nama}: field MCU PCare belum diisi pada master pemeriksaan.`);
    }
  });

  const progres = progresAwal(order);
  const noKunjunganTersimpan = teks(order.pcare_no_kunjungan);
  const noKunjunganLabel = noKunjunganTersimpan || "<noKunjungan dari langkah pendaftaran>";

  const mcuIsian = {};
  barisItem
    .filter((b) => b.mode === "mcu" && b.field_mcu)
    .forEach((b) => {
      mcuIsian[b.field_mcu] = b.nilai;
    });

  const rencana = [
    {
      kunci: "pendaftaran",
      label: "Pendaftaran",
      method: "POST",
      endpoint: ENDPOINT.pendaftaran,
      payload: payloadPendaftaran(order, setting),
      sudah: progres.pendaftaran?.ok === true,
    },
    {
      kunci: "kunjungan",
      label: "Kunjungan",
      method: "POST",
      endpoint: ENDPOINT.kunjungan,
      payload: payloadKunjungan(order, setting, noKunjunganLabel),
      sudah: progres.kunjungan?.ok === true,
    },
    ...barisItem
      .filter((b) => b.mode === "tindakan")
      .map((b) => ({
        kunci: `tindakan:${b.id}`,
        label: `Tindakan · ${b.test_nama}`,
        method: "POST",
        endpoint: ENDPOINT.tindakan,
        payload: payloadTindakan({
          order,
          setting,
          noKunjungan: noKunjunganLabel,
          kd_tindakan: b.kd_tindakan,
          biaya: b.tarif,
          hasil: b.nilai,
        }),
        sudah: progres.items?.[b.id]?.ok === true,
      })),
    ...(Object.keys(mcuIsian).length
      ? [
          {
            kunci: "mcu",
            label: "MCU",
            method: "POST",
            endpoint: ENDPOINT.mcu,
            payload: payloadMcu({
              order,
              setting,
              noKunjungan: noKunjunganLabel,
              isian: mcuIsian,
            }),
            sudah: progres.mcu?.ok === true,
          },
        ]
      : []),
  ];

  if (dryRun) {
    return {
      dryRun: true,
      order: {
        id: order.id,
        no_lab: order.no_lab,
        nama_pasien: order.nama_pasien,
        no_kartu_bpjs: order.no_kartu_bpjs,
        tgl_order: order.tgl_order,
        jenis_layanan_bpjs: order.jenis_layanan_bpjs,
        pcare_status: order.pcare_status || "belum_dikirim",
        pcare_no_kunjungan: noKunjunganTersimpan,
        pcare_pesan_error: order.pcare_pesan_error || "",
      },
      item: barisItem,
      langkah: rencana.map(({ kunci, label, method, endpoint, payload, sudah }) => ({
        kunci,
        label,
        method,
        endpoint,
        payload,
        sudah,
      })),
      peringatan,
    };
  }

  // ——— Pengiriman sungguhan: simpan progres per langkah, lewati yang sudah ok ———

  const hasil = [];
  const progresBaru = { ...progres };
  let pesanError = "";
  let noKunjungan = noKunjunganTersimpan;
  const waktu = () => new Date().toISOString();

  const simpanProgres = async (patch) => {
    await svc.entities.Order.update(order.id, { pcare_progres: progresBaru, ...patch });
  };

  // a. Pendaftaran
  if (progresBaru.pendaftaran?.ok) {
    hasil.push({
      kunci: "pendaftaran",
      label: "Pendaftaran",
      ok: true,
      dilewati: true,
      pesan: progresBaru.pendaftaran.no_urut
        ? `Sudah terdaftar — no. urut ${progresBaru.pendaftaran.no_urut}`
        : "Sudah terdaftar — dilewati.",
    });
  } else {
    const res = await pcareRequest(base44, {
      endpoint: ENDPOINT.pendaftaran,
      method: "POST",
      body: payloadPendaftaran(order, setting),
      no_kartu: order.no_kartu_bpjs,
      ref: "pendaftaran",
      petugas: me.email || "",
    });
    if (!res.ok) {
      progresBaru.pendaftaran = { ok: false, pesan: res.message, waktu: waktu() };
      await simpanProgres({ pcare_status: "gagal", pcare_pesan_error: teks(res.message).slice(0, 500) });
      hasil.push({ kunci: "pendaftaran", label: "Pendaftaran", ok: false, pesan: res.message });
      return {
        dryRun: false,
        status: "gagal",
        langkah: hasil,
        pesan: res.message,
        order_id: order.id,
      };
    }
    const data = res.data || {};
    const noUrut = teks(data.noUrut || data.no_urut || "");
    noKunjungan = teks(data.noKunjungan || data.no_kunjungan) || noKunjungan;
    progresBaru.pendaftaran = { ok: true, pesan: teks(res.message), no_urut: noUrut, waktu: waktu() };
    await simpanProgres({
      pcare_no_urut: noUrut,
      ...(noKunjungan ? { pcare_no_kunjungan: noKunjungan } : {}),
    });
    hasil.push({
      kunci: "pendaftaran",
      label: "Pendaftaran",
      ok: true,
      pesan: noUrut ? `No. urut ${noUrut}` : "Terdaftar.",
    });
  }

  // b. Kunjungan
  if (progresBaru.kunjungan?.ok) {
    hasil.push({
      kunci: "kunjungan",
      label: "Kunjungan",
      ok: true,
      dilewati: true,
      pesan: noKunjungan ? `Sudah ada — ${noKunjungan}` : "Sudah dibuat — dilewati.",
    });
  } else if (!noKunjungan) {
    const pesan = "No. kunjungan tidak ditemukan dari respons pendaftaran PCare.";
    progresBaru.kunjungan = { ok: false, pesan, waktu: waktu() };
    await simpanProgres({ pcare_status: "gagal", pcare_pesan_error: pesan });
    hasil.push({ kunci: "kunjungan", label: "Kunjungan", ok: false, pesan });
    return { dryRun: false, status: "gagal", langkah: hasil, pesan, order_id: order.id };
  } else {
    const res = await pcareRequest(base44, {
      endpoint: ENDPOINT.kunjungan,
      method: "POST",
      body: payloadKunjungan(order, setting, noKunjungan),
      no_kartu: order.no_kartu_bpjs,
      ref: "kunjungan",
      petugas: me.email || "",
    });
    if (!res.ok) {
      progresBaru.kunjungan = { ok: false, pesan: res.message, waktu: waktu() };
      await simpanProgres({ pcare_status: "gagal", pcare_pesan_error: teks(res.message).slice(0, 500) });
      hasil.push({ kunci: "kunjungan", label: "Kunjungan", ok: false, pesan: res.message });
      return {
        dryRun: false,
        status: "gagal",
        langkah: hasil,
        pesan: res.message,
        order_id: order.id,
      };
    }
    const data = res.data || {};
    noKunjungan = teks(data.noKunjungan || data.no_kunjungan) || noKunjungan;
    progresBaru.kunjungan = { ok: true, pesan: teks(res.message), no_kunjungan: noKunjungan, waktu: waktu() };
    await simpanProgres({ pcare_no_kunjungan: noKunjungan });
    hasil.push({
      kunci: "kunjungan",
      label: "Kunjungan",
      ok: true,
      pesan: noKunjungan ? `No. kunjungan ${noKunjungan}` : "Kunjungan dibuat.",
    });
  }

  // c. Per item: tindakan & manual
  progresBaru.items = { ...(progresBaru.items || {}) };

  for (const b of barisItem) {
    if (b.mode === "manual") {
      await svc.entities.OrderItem.update(b.id, { pcare_item_status: "manual" });
      progresBaru.items[b.id] = { ok: false, manual: true, pesan: "Mode manual", waktu: waktu() };
      hasil.push({
        kunci: `tindakan:${b.id}`,
        label: b.test_nama,
        ok: false,
        manual: true,
        pesan: "Mode manual — dilewati.",
      });
      continue;
    }

    if (b.mode !== "tindakan") continue;

    if (progresBaru.items[b.id]?.ok) {
      hasil.push({
        kunci: `tindakan:${b.id}`,
        label: b.test_nama,
        ok: true,
        dilewati: true,
        pesan: "Sudah terkirim — dilewati.",
      });
      continue;
    }

    if (!b.kd_tindakan) {
      await svc.entities.OrderItem.update(b.id, { pcare_item_status: "gagal" });
      progresBaru.items[b.id] = {
        ok: false,
        pesan: "Kode tindakan PCare belum diisi",
        waktu: waktu(),
      };
      if (!pesanError) pesanError = `${b.test_nama}: kode tindakan PCare belum diisi.`;
      hasil.push({
        kunci: `tindakan:${b.id}`,
        label: b.test_nama,
        ok: false,
        pesan: "Kode tindakan PCare belum diisi.",
      });
      continue;
    }

    const res = await pcareRequest(base44, {
      endpoint: ENDPOINT.tindakan,
      method: "POST",
      body: payloadTindakan({
        order,
        setting,
        noKunjungan,
        kd_tindakan: b.kd_tindakan,
        biaya: b.tarif,
        hasil: b.nilai,
      }),
      no_kartu: order.no_kartu_bpjs,
      ref: "tindakan",
      petugas: me.email || "",
    });

    const idTindakan = teks(res.data?.id || res.data?.kdTindakanSk || res.data?.kdTindakan || "");
    await svc.entities.OrderItem.update(b.id, {
      pcare_item_status: res.ok ? "ok" : "gagal",
      ...(idTindakan ? { pcare_kd_tindakan_sk: idTindakan } : {}),
    });
    progresBaru.items[b.id] = {
      ok: res.ok,
      pesan: teks(res.message),
      ...(idTindakan ? { id: idTindakan } : {}),
      waktu: waktu(),
    };
    if (!res.ok && !pesanError) pesanError = `${b.test_nama}: ${res.message}`;
    hasil.push({
      kunci: `tindakan:${b.id}`,
      label: b.test_nama,
      ok: res.ok,
      pesan: res.message,
    });
  }

  // c. MCU — satu panggilan berisi seluruh field
  const mcuItems = barisItem.filter((b) => b.mode === "mcu" && b.field_mcu);
  if (mcuItems.length) {
    if (progresBaru.mcu?.ok) {
      hasil.push({
        kunci: "mcu",
        label: "MCU",
        ok: true,
        dilewati: true,
        pesan: "Sudah terkirim — dilewati.",
      });
    } else {
      const isian = {};
      mcuItems.forEach((b) => {
        isian[b.field_mcu] = b.nilai;
      });
      const res = await pcareRequest(base44, {
        endpoint: ENDPOINT.mcu,
        method: "POST",
        body: payloadMcu({ order, setting, noKunjungan, isian }),
        no_kartu: order.no_kartu_bpjs,
        ref: "mcu",
        petugas: me.email || "",
      });
      for (const b of mcuItems) {
        await svc.entities.OrderItem.update(b.id, {
          pcare_item_status: res.ok ? "ok" : "gagal",
        });
        progresBaru.items[b.id] = { ok: res.ok, pesan: teks(res.message), waktu: waktu() };
      }
      progresBaru.mcu = { ok: res.ok, pesan: teks(res.message), waktu: waktu() };
      if (!res.ok && !pesanError) pesanError = `MCU: ${res.message}`;
      hasil.push({ kunci: "mcu", label: "MCU", ok: res.ok, pesan: res.message });
    }
  }

  // Status akhir
  const adaItemWs = barisItem.some(
    (b) => b.mode === "tindakan" || (b.mode === "mcu" && !!b.field_mcu)
  );
  const adaGagal = hasil.some((h) => h.ok === false && !h.manual);
  const adaManual = barisItem.some((b) => b.mode === "manual");

  let status = "terkirim";
  if (!adaItemWs) status = "manual";
  else if (adaGagal || adaManual) status = "sebagian";

  await auditedWrite(base44, {
    tabel: "Order",
    aksi: "update",
    id: order.id,
    me,
    data: {
      pcare_status: status,
      pcare_tgl_kirim: waktu(),
      pcare_dikirim_oleh: me.email || "",
      pcare_pesan_error: teks(pesanError).slice(0, 500),
      pcare_progres: progresBaru,
    },
  });

  return {
    dryRun: false,
    status,
    langkah: hasil,
    pesan: pesanError,
    order_id: order.id,
  };
}

// ——— Antrian bridging ———

/** Daftar order BPJS satu bulan pelayanan beserta status kirim & ringkasannya. */
// ——— Pendaftaran + kunjungan otomatis saat order BPJS disimpan ———

/**
 * Kirim pendaftaran & kunjungan PCare begitu order BPJS tersimpan.
 * Hanya dua langkah ini (tindakan/MCU tetap lewat antrean) dan tidak
 * mewajibkan hasil tervalidasi. Tidak pernah melempar error: kegagalan
 * dicatat pada order agar penyimpanan order tetap berhasil.
 */
export async function kirimPendaftaranKunjungan(base44, { order_id, me }) {
  const gagal = (pesan, dilewati = false) => ({ ok: false, dilewati, pesan: teks(pesan) });
  const svc = base44.asServiceRole;
  try {
    if (!(canRegister(me) || canKirimPcare(me))) {
      return gagal("Peran petugas tidak berhak mengirim pelayanan ke PCare.", true);
    }
    const order = await svc.entities.Order.get(order_id);
    if (!order || order.is_deleted) return gagal("Order tidak ditemukan.", true);
    if (
      order.penjamin !== "bpjs" ||
      !teks(order.no_kartu_bpjs) ||
      !teks(order.jenis_layanan_bpjs)
    ) {
      return { ok: false, dilewati: true, pesan: "" };
    }
    if (order.status === "batal") return gagal("Order batal tidak dikirim ke PCare.", true);

    const progres = progresAwal(order);
    const setting = await muatSetting(svc);
    const waktu = () => new Date().toISOString();
    const simpan = (patch) => svc.entities.Order.update(order.id, patch);

    let noUrut = teks(order.pcare_no_urut);
    let noKunjungan = teks(order.pcare_no_kunjungan);

    // a. Pendaftaran
    if (!progres.pendaftaran?.ok) {
      const res = await pcareRequest(base44, {
        endpoint: ENDPOINT.pendaftaran,
        method: "POST",
        body: payloadPendaftaran(order, setting),
        no_kartu: order.no_kartu_bpjs,
        ref: "pendaftaran",
        petugas: me?.email || "",
      });
      // Konfigurasi belum lengkap: order tetap tersimpan, status PCare tidak diubah.
      if (!res.ok && res.code === "config") {
        return gagal(`PCare belum dikonfigurasi — ${teks(res.message)}`);
      }
      if (!res.ok) {
        progres.pendaftaran = { ok: false, pesan: res.message, waktu: waktu() };
        await simpan({
          pcare_progres: progres,
          pcare_status: "gagal",
          pcare_pesan_error: teks(res.message).slice(0, 500),
        });
        return gagal(res.message || "Pendaftaran PCare gagal.");
      }
      const data = res.data || {};
      noUrut = teks(data.noUrut || data.no_urut || "") || noUrut;
      noKunjungan = teks(data.noKunjungan || data.no_kunjungan) || noKunjungan;
      progres.pendaftaran = {
        ok: true,
        pesan: teks(res.message),
        no_urut: noUrut,
        waktu: waktu(),
      };
      await simpan({
        pcare_progres: progres,
        pcare_no_urut: noUrut,
        ...(noKunjungan ? { pcare_no_kunjungan: noKunjungan } : {}),
      });
    } else {
      noUrut = teks(progres.pendaftaran.no_urut) || noUrut;
    }

    // b. Kunjungan
    if (!progres.kunjungan?.ok) {
      if (!noKunjungan) {
        const pesan = "No. kunjungan tidak ditemukan dari respons pendaftaran PCare.";
        progres.kunjungan = { ok: false, pesan, waktu: waktu() };
        await simpan({ pcare_progres: progres, pcare_status: "gagal", pcare_pesan_error: pesan });
        return gagal(pesan);
      }
      const res = await pcareRequest(base44, {
        endpoint: ENDPOINT.kunjungan,
        method: "POST",
        body: payloadKunjungan(order, setting, noKunjungan),
        no_kartu: order.no_kartu_bpjs,
        ref: "kunjungan",
        petugas: me?.email || "",
      });
      if (!res.ok && res.code === "config") {
        return gagal(`PCare belum dikonfigurasi — ${teks(res.message)}`);
      }
      if (!res.ok) {
        progres.kunjungan = { ok: false, pesan: res.message, waktu: waktu() };
        await simpan({
          pcare_progres: progres,
          pcare_status: "gagal",
          pcare_pesan_error: teks(res.message).slice(0, 500),
        });
        return gagal(res.message || "Kunjungan PCare gagal.");
      }
      const data = res.data || {};
      noKunjungan = teks(data.noKunjungan || data.no_kunjungan) || noKunjungan;
      progres.kunjungan = {
        ok: true,
        pesan: teks(res.message),
        no_kunjungan: noKunjungan,
        waktu: waktu(),
      };
      await simpan({ pcare_progres: progres, pcare_no_kunjungan: noKunjungan });
    } else {
      noKunjungan = teks(progres.kunjungan.no_kunjungan) || noKunjungan;
    }

    await simpan({
      pcare_status: "sebagian",
      pcare_tgl_kirim: waktu(),
      pcare_dikirim_oleh: me?.email || "",
      pcare_pesan_error: "",
    });

    return {
      ok: true,
      dilewati: false,
      no_urut: noUrut,
      no_kunjungan: noKunjungan,
      pesan: noKunjungan
        ? `Pendaftaran & kunjungan PCare dibuat (no. kunjungan ${noKunjungan}).`
        : "Pendaftaran & kunjungan PCare dibuat.",
    };
  } catch (err) {
    return gagal(err?.message || "Gagal mengirim ke PCare.");
  }
}

export async function daftarAntrianPcare(base44, { periode, jenis_layanan, status }) {
  const me = await base44.auth.me();
  wajibKirim(me);
  const svc = base44.asServiceRole;

  const orders = (
    await ambilSemua(
      svc.entities.Order,
      {
        penjamin: "bpjs",
        tgl_order: { $gte: `${periode}-01`, $lte: `${periode}-31` },
        status: { $ne: "batal" },
        is_deleted: { $ne: true },
      },
      { sort: "tgl_order" }
    )
  ).filter((o) => jenis_layanan === "semua" || o.jenis_layanan_bpjs === jenis_layanan);

  const ringkasan = { total: 0, terkirim: 0, sebagian: 0, belum: 0, gagal: 0, manual: 0 };
  if (!orders.length) return { periode, jenis_layanan, rows: [], ringkasan };

  const ids = orders.map((o) => o.id);
  const items = [];
  for (let i = 0; i < ids.length; i += 100) {
    items.push(
      ...(await ambilSemua(svc.entities.OrderItem, {
        order_id: { $in: ids.slice(i, i + 100) },
        is_deleted: { $ne: true },
      }))
    );
  }
  const tests = daftar(await svc.entities.Test.filter({}, { limit: 900 }));
  const testMap = new Map(tests.map((t) => [t.kode, t]));

  const itemPerOrder = new Map();
  items.forEach((i) => {
    if (!itemPerOrder.has(i.order_id)) itemPerOrder.set(i.order_id, []);
    itemPerOrder.get(i.order_id).push(i);
  });

  const rows = orders.map((o) => {
    const isi = itemPerOrder.get(o.id) || [];
    const total = isi.reduce((n, i) => n + angka(testMap.get(i.test_kode)?.tarif_bpjs), 0);
    const tervalidasi = isi.length > 0 && isi.every((i) => i.status === "divalidasi");
    const statusPcare = o.pcare_status || "belum_dikirim";

    ringkasan.total += 1;
    if (statusPcare === "terkirim") ringkasan.terkirim += 1;
    else if (statusPcare === "sebagian") ringkasan.sebagian += 1;
    else if (statusPcare === "gagal") ringkasan.gagal += 1;
    else if (statusPcare === "manual") ringkasan.manual += 1;
    else ringkasan.belum += 1;

    return {
      id: o.id,
      tgl_order: o.tgl_order,
      no_lab: o.no_lab || "",
      nama_pasien: o.nama_pasien || "",
      no_kartu_bpjs: o.no_kartu_bpjs || "",
      jenis_layanan_bpjs: o.jenis_layanan_bpjs || "",
      jumlah_tes: isi.length,
      total,
      status: statusPcare,
      no_kunjungan: o.pcare_no_kunjungan || "",
      pesan_error: o.pcare_pesan_error || "",
      pcare_progres: o.pcare_progres || null,
      pcare_tgl_kirim: o.pcare_tgl_kirim || "",
      pcare_dikirim_oleh: o.pcare_dikirim_oleh || "",
      tervalidasi,
    };
  });

  const tersaring =
    status && status !== "all"
      ? rows.filter((r) =>
          status === "belum"
            ? ["belum_dikirim", "tidak_perlu"].includes(r.status)
            : r.status === status
        )
      : rows;

  return { periode, jenis_layanan, rows: tersaring, ringkasan };
}

/** Tandai order sebagai entri manual (sudah diinput langsung di PCare). */
export async function tandaiManualPcare(base44, { order_id, no_kunjungan, catatan }) {
  const me = await base44.auth.me();
  wajibKirim(me);
  const svc = base44.asServiceRole;

  const order = await svc.entities.Order.get(order_id);
  if (!order || order.is_deleted) {
    throw Object.assign(new Error("Order tidak ditemukan."), { status: 404 });
  }

  const progres =
    order.pcare_progres && typeof order.pcare_progres === "object"
      ? { ...order.pcare_progres }
      : {};
  progres.manual = {
    ok: true,
    pesan: teks(catatan),
    no_kunjungan: teks(no_kunjungan),
    waktu: new Date().toISOString(),
  };

  await auditedWrite(base44, {
    tabel: "Order",
    aksi: "update",
    id: order.id,
    me,
    data: {
      pcare_status: "manual",
      pcare_no_kunjungan: teks(no_kunjungan),
      pcare_dikirim_oleh: me.email || "",
      pcare_tgl_kirim: new Date().toISOString(),
      pcare_progres: progres,
    },
  });

  return { ok: true, order_id: order.id };
}

/**
 * Pemicu aman pengiriman otomatis ke PCare di latar belakang saat seluruh hasil order BPJS
 * selesai divalidasi (`status === "selesai"`). Tidak pernah melempar galat ke proses validasi.
 */
export async function picuPcareOtomatisOrder(base44, { order_id, me = null } = {}) {
  if (!order_id) return { dikirim: false, alasan: "order_id_kosong" };
  return antreanPcare(order_id, async () => {
    try {
      const svc = base44.asServiceRole;
      const [order, setting] = await Promise.all([
        svc.entities.Order.get(order_id).catch(() => null),
        muatSetting(svc),
      ]);
      if (!bolehAutoKirimPcare({ order, setting })) {
        return { dikirim: false, alasan: "tidak_memenuhi_syarat" };
      }
      const res = await kirimOrderPcare(base44, {
        order_id,
        dryRun: false,
        otomatis: true,
        me,
      });
      return { dikirim: true, status: res?.status || "" };
    } catch (e) {
      return { dikirim: false, alasan: "gagal", pesan: e?.message || "Gagal auto-kirim PCare" };
    }
  });
}