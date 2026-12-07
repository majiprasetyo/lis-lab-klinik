// Penyelesaian kunjungan: PUT Encounter (finished) sesuai Postman Kemenkes
// "01. Pelayanan - Rawat Jalan". Hanya manual, tanpa pengiriman otomatis.
import { auditedWrite } from "@/lib/lab.server";
import { LABEL_LINGKUNGAN } from "@/lib/satusehat";
import {
  catatKirim,
  fhirKirim,
  kredensial,
  mintaToken,
  pesanFhir,
  teks,
  wajibAdmin,
} from "@/lib/satusehat-api.server";
import {
  bentukEncounterSelesai,
  susunContext,
  susunData,
  waktuJakarta,
} from "@/lib/satusehat-fhir.server";

/**
 * Ringkasan kesiapan penyelesaian kunjungan. Semua waktu diambil dari data asli:
 * datang = waktu pendaftaran order, mulai = pengambilan spesimen paling awal,
 * selesai = waktu validasi hasil paling akhir.
 */
export function susunKunjungan(d) {
  const { order, specimens, hasil, submission } = d;
  const encId = teks(submission?.encounter_id);
  const condId = teks(submission?.condition_id);
  const sudah = teks(submission?.encounter_status) === "finished";

  const datang = teks(order?.tgl_permintaan) || teks(order?.created_date) || null;
  const mulai = specimens.map((s) => teks(s.waktu_ambil)).filter(Boolean).sort()[0] || null;
  const selesai = hasil.map((r) => teks(r.waktu_validasi)).filter(Boolean).sort().pop() || null;
  const belumValidasi = hasil.filter((r) => r.status !== "divalidasi").length;

  const kurang = [];
  const tambah = (kode, pesan) => kurang.push({ kode, pesan });
  if (!encId) tambah("encounter", "Encounter belum dikirim ke SATUSEHAT");
  if (!condId) tambah("condition", "Condition diagnosis belum terkirim ke SATUSEHAT");
  if (!datang) tambah("waktu_datang", "Waktu datang (pendaftaran order) tidak ditemukan");
  if (!mulai) tambah("waktu_mulai", "Waktu pengambilan spesimen belum ada");
  if (!selesai) tambah("waktu_selesai", "Waktu validasi hasil belum ada");
  if (belumValidasi) tambah("validasi", `${belumValidasi} hasil belum divalidasi`);
  if (sudah) tambah("finished", "Encounter sudah berstatus finished");

  return {
    encounter_id: encId || null,
    condition_id: condId || null,
    status: teks(submission?.encounter_status) || (encId ? "arrived" : ""),
    sudah_finished: sudah,
    waktu: { datang, mulai, selesai },
    waktu_wib: {
      datang: waktuJakarta(datang) || null,
      mulai: waktuJakarta(mulai) || null,
      selesai: waktuJakarta(selesai) || null,
    },
    kurang,
    boleh: kurang.length === 0,
  };
}

function orgIdPengaturan(pengaturan) {
  try {
    return kredensial(pengaturan.lingkungan).orgId;
  } catch {
    return "";
  }
}

function susunResource(d, k) {
  const ctx = susunContext(
    d,
    d.pengaturan,
    { orgId: orgIdPengaturan(d.pengaturan) || "ORG_ID" },
    k.encounter_id
  );
  return bentukEncounterSelesai(ctx, {
    encId: k.encounter_id,
    conditionId: k.condition_id,
    datang: k.waktu.datang,
    mulai: k.waktu.mulai,
    selesai: k.waktu.selesai,
  });
}

/** Pratinjau JSON Encounter finished beserta kesiapan dan ketiga waktunya. */
export async function pratinjauSelesaiKunjungan(base44, { order_id }) {
  const me = await base44.auth.me();
  wajibAdmin(me);

  const d = await susunData(base44, order_id);
  if (!d.order) throw new Error("Order tidak ditemukan");

  const k = susunKunjungan(d);
  const adaWaktu = k.waktu.datang && k.waktu.mulai && k.waktu.selesai;

  return {
    order: {
      id: d.order.id,
      no_lab: d.order.no_lab,
      nama_pasien: d.order.nama_pasien,
      status: d.order.status,
    },
    diagnosis: {
      kode: teks(d.order.diagnosis_icd10_kode),
      display: teks(d.order.diagnosis_icd10_display),
    },
    lingkungan: d.pengaturan.lingkungan,
    lingkungan_label: LABEL_LINGKUNGAN[d.pengaturan.lingkungan],
    izin_production: d.pengaturan.izin_production,
    ...k,
    resource: k.encounter_id && adaWaktu ? susunResource(d, k) : null,
  };
}

/** PUT /Encounter/{id} berstatus finished, lalu simpan status & waktunya. */
export async function selesaikanKunjungan(base44, { order_id, konfirmasi }) {
  const me = await base44.auth.me();
  wajibAdmin(me);

  const d = await susunData(base44, order_id);
  if (!d.order) throw new Error("Order tidak ditemukan");
  const { order, pengaturan, submission } = d;

  const k = susunKunjungan(d);
  if (teks(konfirmasi) !== teks(order.no_lab)) {
    throw new Error(`Konfirmasi salah. Ketik ${order.no_lab} untuk melanjutkan.`);
  }
  if (!k.boleh) {
    throw new Error(`Belum dapat diselesaikan: ${k.kurang.map((x) => x.pesan).join("; ")}`);
  }
  if (pengaturan.lingkungan === "production" && !pengaturan.izin_production) {
    throw new Error(
      "Perubahan data di Production diblokir: saklar izin kirim data pasien ke Production masih mati."
    );
  }

  const kred = kredensial(pengaturan.lingkungan);
  const { token } = await mintaToken(pengaturan, kred);
  const resource = susunResource(d, k);

  let r;
  try {
    r = await fhirKirim(pengaturan, token, "Encounter", resource, k.encounter_id);
  } catch (err) {
    r = { ok: false, status: 0, data: null, teks: err.message };
  }
  await catatKirim(base44, me, {
    pengaturan,
    order,
    resourceType: "Encounter",
    hasil: r,
    id: k.encounter_id,
  });

  if (!r.ok) throw new Error(pesanFhir(r));

  await auditedWrite(base44, {
    tabel: "SatusehatSubmission",
    aksi: "update",
    id: submission.id,
    data: {
      encounter_status: "finished",
      encounter_waktu_datang: k.waktu.datang,
      encounter_waktu_mulai: k.waktu.mulai,
      encounter_waktu_selesai: k.waktu.selesai,
      encounter_finished_waktu: new Date().toISOString(),
      versi: (submission.versi || 0) + 1,
    },
    me,
  });

  return {
    ok: true,
    encounter_id: k.encounter_id,
    pesan: "Encounter ditandai finished — kunjungan selesai.",
  };
}