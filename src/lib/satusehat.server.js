// Orkestrasi integrasi SATUSEHAT: pengaturan, koneksi, pencarian IHS,
// pratinjau, pengiriman per order, koreksi, dan ringkasan halaman.
import { tanpaSpesimen } from "@/lib/spesimen";
import { auditedWrite } from "@/lib/lab.server";
import { bolehAutoKirimSatusehat, buatAntreanBerurutan } from "@/lib/bridging-auto";
import { BAWAAN_SATUSEHAT as BAWAAN_URL, LABEL_LINGKUNGAN as LABEL, LABEL_STATUS_KIRIM } from "@/lib/satusehat";
import {
  bacaPengaturan,
  catatKirim,
  catatLog,
  daftar,
  denganUlang,
  fhirGet,
  fhirKirim,
  kredensial,
  mintaToken,
  pesanFhir,
  statusKredensial,
  teks,
  wajibAdmin,
} from "@/lib/satusehat-api.server";
import {
  bentukCondition,
  bentukDiagnosticReport,
  bentukEncounter,
  bentukObservasi,
  bentukServiceRequest,
  bentukSpecimen,
  dataDokterPj,
  hasilBerNilai,
  hitungKekurangan,
  srUntukSpesimen,
  susunContext,
  susunData,
  susunPraktisi,
  tipeDariKunci,
} from "@/lib/satusehat-fhir.server";

export { statusKredensial };

const antreanSatusehat = buatAntreanBerurutan(300);

function tanpaGarisMiring(url) {
  return teks(url).replace(/\/+$/, "");
}

// ————————————————————————— Pengaturan & koneksi —————————————————————————

export async function muatSatusehat(base44) {
  const me = await base44.auth.me();
  wajibAdmin(me);
  const [pengaturan, ringkasan] = await Promise.all([
    bacaPengaturan(base44),
    ringkasanPengiriman(base44),
  ]);
  return { pengaturan, kredensial: statusKredensial(), ringkasan };
}

export async function simpanPengaturanSatusehat(base44, data) {
  const me = await base44.auth.me();
  wajibAdmin(me);

  const lingkungan = data.lingkungan === "production" ? "production" : "sandbox";
  const authUrl = tanpaGarisMiring(data.auth_url) || BAWAAN_URL[lingkungan].auth_url;
  const fhirUrl = tanpaGarisMiring(data.fhir_url) || BAWAAN_URL[lingkungan].fhir_url;
  if (!/^https:\/\/\S+$/.test(authUrl) || !/^https:\/\/\S+$/.test(fhirUrl)) {
    throw new Error("URL auth dan URL FHIR harus diawali https://");
  }

  const izinProduction = data.izin_production === true;
  const autoValidasi =
    data.auto_validasi === true && !(lingkungan === "production" && !izinProduction);

  const payload = {
    kunci: "laboratorium",
    satusehat_lingkungan: lingkungan,
    satusehat_auth_url: authUrl,
    satusehat_fhir_url: fhirUrl,
    satusehat_location_id: teks(data.location_id),
    satusehat_location_nama: teks(data.location_nama),
    satusehat_izin_production: izinProduction,
    satusehat_auto_validasi: autoValidasi,
  };

  const ada = await bacaPengaturan(base44);
  if (ada.record_id) {
    return auditedWrite(base44, {
      tabel: "Setting",
      aksi: "update",
      id: ada.record_id,
      data: payload,
      me,
    });
  }
  return auditedWrite(base44, { tabel: "Setting", aksi: "create", data: payload, me });
}

/** Uji koneksi: minta token lalu baca Organization/{ORG_ID}. Hanya operasi baca. */
export async function cekKoneksi(base44) {
  const me = await base44.auth.me();
  wajibAdmin(me);

  const pengaturan = await bacaPengaturan(base44);
  const mulai = Date.now();
  const hasil = {
    lingkungan: pengaturan.lingkungan,
    lingkungan_label: pengaturan.lingkungan_label,
    token_ok: false,
    organisasi: null,
    organisasi_id: null,
    ms: 0,
    http_status: null,
    pesan: "",
  };

  let kred = null;
  try {
    kred = kredensial(pengaturan.lingkungan);
  } catch (err) {
    hasil.ms = Date.now() - mulai;
    hasil.pesan = err.message;
    await catatLog(base44, me, {
      lingkungan: pengaturan.lingkungan,
      resource: "Organization",
      aksi: "cek",
      status: "gagal",
      pesan_error: err.message,
    });
    return hasil;
  }

  try {
    const { token } = await mintaToken(pengaturan, kred);
    hasil.token_ok = true;
    const r = await fhirGet(pengaturan, token, `Organization/${encodeURIComponent(kred.orgId)}`);
    hasil.ms = Date.now() - mulai;
    hasil.http_status = r.status;
    if (!r.ok) {
      hasil.pesan = pesanFhir(r);
    } else {
      hasil.organisasi = teks(r.data?.name) || "(tanpa nama)";
      hasil.organisasi_id = teks(r.data?.id) || kred.orgId;
    }
  } catch (err) {
    hasil.ms = Date.now() - mulai;
    hasil.http_status = err?.http_status ?? null;
    hasil.pesan = err.message;
  }

  await catatLog(base44, me, {
    lingkungan: pengaturan.lingkungan,
    resource: "Organization",
    aksi: "cek",
    status: hasil.token_ok && !hasil.pesan ? "berhasil" : "gagal",
    http_status: hasil.http_status,
    resource_id_satusehat: hasil.organisasi_id,
    pesan_error: hasil.pesan,
  });

  return hasil;
}

// ————————————————————————— Pencarian ID IHS (baca saja) —————————————————————————

/**
 * Cari ID IHS satu orang berdasarkan NIK. Pencarian (GET) boleh di Production
 * walau saklar izin mati karena tidak mengubah data.
 */
async function cariSatuIhs(base44, me, pengaturan, kred, { tipe, nik }) {
  const log = {
    lingkungan: pengaturan.lingkungan,
    resource: tipe,
    aksi: "cari",
    status: "gagal",
    http_status: null,
    resource_id_satusehat: null,
    pesan_error: "",
  };

  let r = null;
  try {
    const { token } = await mintaToken(pengaturan, kred);
    const identifier = encodeURIComponent(`https://fhir.kemkes.go.id/id/nik|${nik}`);
    r = await fhirGet(pengaturan, token, `${tipe}?identifier=${identifier}`);
  } catch (err) {
    log.pesan_error = err.message;
    await catatLog(base44, me, log);
    return { ok: false, ihs: null, pesan: err.message };
  }

  const entri = Array.isArray(r.data?.entry) ? r.data.entry : [];
  log.http_status = r.status;

  if (!r.ok) {
    log.pesan_error = pesanFhir(r);
    await catatLog(base44, me, log);
    return { ok: false, ihs: null, pesan: log.pesan_error };
  }
  if (entri.length > 1) {
    log.pesan_error = `Ditemukan ${entri.length} hasil untuk NIK tersebut — ID tidak disimpan, periksa manual.`;
    await catatLog(base44, me, log);
    return { ok: false, ihs: null, pesan: log.pesan_error, ganda: entri.length };
  }
  const ihs = teks(entri[0]?.resource?.id);
  if (!ihs) {
    log.pesan_error = `Tidak ada ${tipe} dengan NIK tersebut di ${LABEL[pengaturan.lingkungan]}.`;
    await catatLog(base44, me, log);
    return { ok: false, ihs: null, pesan: log.pesan_error };
  }

  log.status = "berhasil";
  log.resource_id_satusehat = ihs;
  await catatLog(base44, me, log);
  return { ok: true, ihs, pesan: "" };
}

export async function cariIhs(base44, { jenis, record_id }) {
  const me = await base44.auth.me();
  wajibAdmin(me);

  const pengaturan = await bacaPengaturan(base44);
  const tipe = jenis === "practitioner" ? "Practitioner" : "Patient";
  const tabel = tipe === "Patient" ? "Patient" : "Staff";
  const rec = await base44.asServiceRole.entities[tabel].get(record_id);
  const nik = teks(rec?.nik);
  if (!/^\d{16}$/.test(nik)) {
    throw new Error(`NIK ${tipe === "Patient" ? "pasien" : "praktisi"} belum diisi (16 digit).`);
  }

  let kred;
  try {
    kred = kredensial(pengaturan.lingkungan);
  } catch (err) {
    await catatLog(base44, me, {
      lingkungan: pengaturan.lingkungan,
      resource: tipe,
      aksi: "cari",
      status: "gagal",
      pesan_error: err.message,
    });
    throw err;
  }

  const hasil = await cariSatuIhs(base44, me, pengaturan, kred, { tipe, nik });
  if (hasil.ok) {
    await auditedWrite(base44, {
      tabel,
      aksi: "update",
      id: rec.id,
      data: tipe === "Patient" ? { ihs_patient_id: hasil.ihs } : { ihs_practitioner_id: hasil.ihs },
      me,
    });
  }
  return { ditemukan: hasil.ok, ihs_id: hasil.ihs, pesan: hasil.pesan };
}

/** Pencarian massal — dipanggil bertahap oleh klien, maksimal 10 NIK per panggilan. */
export async function cariIhsMassal(base44, { jenis, ids }) {
  const me = await base44.auth.me();
  wajibAdmin(me);

  const pengaturan = await bacaPengaturan(base44);
  const tipe = jenis === "patient" ? "Patient" : "Practitioner";
  const tabel = tipe === "Patient" ? "Patient" : "Staff";
  const kred = kredensial(pengaturan.lingkungan);

  const daftarId = (Array.isArray(ids) ? ids : []).slice(0, 10);
  const hasil = { diproses: 0, ditemukan: [], tidak_ditemukan: [], ganda: [], gagal: [] };

  for (let i = 0; i < daftarId.length; i += 1) {
    if (i > 0) await new Promise((r) => setTimeout(r, 600));
    const rec = await base44.asServiceRole.entities[tabel].get(daftarId[i]).catch(() => null);
    if (!rec) {
      hasil.gagal.push({ id: daftarId[i], nama: "", pesan: "Data tidak ditemukan" });
      continue;
    }
    const nik = teks(rec.nik);
    if (!/^\d{16}$/.test(nik)) {
      hasil.gagal.push({ id: rec.id, nama: rec.nama, pesan: "NIK belum diisi (16 digit)" });
      continue;
    }
    const satu = await cariSatuIhs(base44, me, pengaturan, kred, { tipe, nik });
    hasil.diproses += 1;
    if (satu.ok) {
      await auditedWrite(base44, {
        tabel,
        aksi: "update",
        id: rec.id,
        data: tipe === "Patient" ? { ihs_patient_id: satu.ihs } : { ihs_practitioner_id: satu.ihs },
        me,
      });
      hasil.ditemukan.push({ id: rec.id, nama: rec.nama, ihs: satu.ihs });
    } else if (satu.ganda) {
      hasil.ganda.push({ id: rec.id, nama: rec.nama, pesan: satu.pesan });
    } else {
      hasil.tidak_ditemukan.push({ id: rec.id, nama: rec.nama, pesan: satu.pesan });
    }
  }

  return hasil;
}

// ————————————————————————— Location (baca saja) —————————————————————————

function petaLocation(res) {
  const jenisFisik = res?.physicalType?.coding?.[0] || {};
  return {
    id: teks(res?.id),
    name: teks(res?.name),
    description: teks(res?.description),
    status: teks(res?.status),
    physical_type:
      teks(jenisFisik.display) || teks(jenisFisik.code) || teks(res?.physicalType?.text),
    part_of: teks(res?.partOf?.display) || teks(res?.partOf?.reference),
    identifier: (Array.isArray(res?.identifier) ? res.identifier : [])
      .map((i) => [teks(i?.value), teks(i?.system)].filter(Boolean).join(" · "))
      .filter(Boolean),
  };
}

/** Cari Location milik organisasi — hanya baca (GET), tidak membuat/mengubah apa pun. */
export async function cariLocation(base44) {
  const me = await base44.auth.me();
  wajibAdmin(me);

  const pengaturan = await bacaPengaturan(base44);

  let kred;
  try {
    kred = kredensial(pengaturan.lingkungan);
  } catch (err) {
    await catatLog(base44, me, {
      lingkungan: pengaturan.lingkungan,
      resource: "Location",
      aksi: "cari",
      status: "gagal",
      pesan_error: err.message,
    });
    throw err;
  }

  let hasil;
  try {
    const { token } = await mintaToken(pengaturan, kred);
    hasil = await fhirGet(
      pengaturan,
      token,
      `Location?organization=${encodeURIComponent(kred.orgId)}`
    );
  } catch (err) {
    await catatLog(base44, me, {
      lingkungan: pengaturan.lingkungan,
      resource: "Location",
      aksi: "cari",
      status: "gagal",
      http_status: err?.http_status ?? null,
      pesan_error: err.message,
    });
    throw err;
  }

  if (!hasil.ok) {
    const pesan = pesanFhir(hasil);
    await catatLog(base44, me, {
      lingkungan: pengaturan.lingkungan,
      resource: "Location",
      aksi: "cari",
      status: "gagal",
      http_status: hasil.status,
      pesan_error: pesan,
    });
    throw new Error(pesan);
  }

  const items = daftar(hasil.data).map(petaLocation).filter((l) => l.id);

  await catatLog(base44, me, {
    lingkungan: pengaturan.lingkungan,
    resource: "Location",
    aksi: "cari",
    status: "berhasil",
    http_status: hasil.status,
    pesan_error: "",
  });

  return { lingkungan: pengaturan.lingkungan, lingkungan_label: LABEL[pengaturan.lingkungan], items };
}

// ————————————————————————— Pratinjau —————————————————————————

/** Pratinjau FHIR R4 — tanpa mengirim apa pun. */
export async function pratinjauFhir(base44, { order_id }) {
  const me = await base44.auth.me();
  wajibAdmin(me);

  const d = await susunData(base44, order_id);
  if (!d.order) throw new Error("Order tidak ditemukan");

  const { pengaturan, submission, kurang } = d;
  let orgId = "";
  try {
    orgId = kredensial(pengaturan.lingkungan).orgId;
  } catch {
    orgId = "";
  }

  const encId = teks(submission?.encounter_id) || null;
  const petaKirim = petaDariSubmission(submission, d.order);
  const ctx = susunContext(d, pengaturan, { orgId: orgId || "ORG_ID" }, encId);
  const encRef = encId || "<belum dikirim>";

  const baris = (kunci, tipe, resource) => ({
    kunci,
    tipe,
    method: "POST",
    sudah_ada: petaKirim.has(kunci),
    resource,
  });

  const idSrPerItem = new Map(
    d.items.map((i) => [i.id, petaKirim.get(`sr-${i.id}`) || `<sr-${i.id}>`])
  );
  const idObs = new Map(
    hasilBerNilai(d.hasil).map((r) => [r.id, petaKirim.get(`obs-${r.id}`) || `<obs-${r.id}>`])
  );
  const idSpec = new Map(
    d.specimens.map((s) => [s.id, petaKirim.get(`spec-${s.id}`) || `<spec-${s.id}>`])
  );

  const serviceRequests = d.items.map((i) => ({
    kunci: `sr-${i.id}`,
    resource: bentukServiceRequest(i, ctx, encRef),
  }));
  const specimens = d.specimens.map((s) => ({
    kunci: `spec-${s.id}`,
    resource: bentukSpecimen(s, ctx, srUntukSpesimen(s, ctx, idSrPerItem)),
  }));
  const observations = hasilBerNilai(d.hasil).map((r) => ({
    kunci: `obs-${r.id}`,
    resource: bentukObservasi(r, ctx, encRef, {
      srRef: `ServiceRequest/${srUntukHasil(r, d, petaKirim) || `<sr-${r.id}>`}`,
      specimenRef: `Specimen/${specUntukHasil(r, d, petaKirim) || `<spec-${r.id}>`}`,
    }),
  }));

  // Resource persis seperti yang dikirim: POST terpisah per resource, bukan Bundle.
  const resources = [
    baris(`enc-${d.order.id}`, "Encounter", bentukEncounter(ctx)),
    baris(`cond-${d.order.id}`, "Condition", bentukCondition(ctx, `Encounter/${encRef}`)),
    ...serviceRequests.map((s) => baris(s.kunci, "ServiceRequest", s.resource)),
    ...specimens.map((s) => baris(s.kunci, "Specimen", s.resource)),
    ...observations.map((o) => baris(o.kunci, "Observation", o.resource)),
    baris(
      `dr-${d.order.id}`,
      "DiagnosticReport",
      bentukDiagnosticReport(ctx, encRef, {
        status: "final",
        srRefs: d.items.map((i) => ({ reference: `ServiceRequest/${idSrPerItem.get(i.id)}` })),
        obsRefs: hasilBerNilai(d.hasil).map((r) => ({
          reference: `Observation/${idObs.get(r.id)}`,
        })),
        specRefs: d.specimens.map((s) => ({ reference: `Specimen/${idSpec.get(s.id)}` })),
      })
    ),
  ];

  const bolehKirim =
    kurang.length === 0 && (pengaturan.lingkungan === "sandbox" || pengaturan.izin_production);
  const sudahKirim = submission && !["sebagian", "gagal"].includes(submission.status);

  return {
    order: {
      id: d.order.id,
      no_lab: d.order.no_lab,
      nama_pasien: d.order.nama_pasien,
      status: d.order.status,
    },
    patient_id: d.order.patient_id || null,
    pasien: d.patient
      ? {
          id: d.patient.id,
          nama: d.patient.nama,
          nik: teks(d.patient.nik),
          ihs: teks(d.patient.ihs_patient_id),
        }
      : null,
    praktisi: d.praktisi,
    dokter_pj: d.dokterPj,
    lingkungan: pengaturan.lingkungan,
    lingkungan_label: pengaturan.lingkungan_label,
    izin_production: pengaturan.izin_production,
    location_id: pengaturan.location_id,
    boleh_kirim: bolehKirim,
    bisa_kirim: bolehKirim && !sudahKirim,
    kekurangan: kurang,
    ringkasan: {
      condition: 1,
      encounter: 1,
      service_request: serviceRequests.length,
      specimen: specimens.length,
      observation: observations.length,
      diagnostic_report: 1,
    },
    pengiriman: {
      ada: !!submission,
      status: submission?.status || null,
      status_label: submission ? LABEL_STATUS_KIRIM[submission.status] || submission.status : null,
      waktu: submission?.waktu || null,
      waktu_koreksi: submission?.waktu_koreksi || null,
      waktu_koreksi_hasil: submission?.waktu_koreksi_hasil || null,
      lingkungan: submission?.lingkungan || null,
      versi: submission?.versi || 0,
      encounter_id: teks(submission?.encounter_id),
      condition_id: teks(submission?.condition_id),
      diagnosticreport_id: teks(submission?.diagnosticreport_id),
      servicerequest: (submission?.servicerequest_ids || []).length,
      observation: (submission?.observation_ids || []).length,
      gagal: submission?.gagal_resources || [],
      alasan_koreksi: teks(submission?.alasan_koreksi),
      perlu_koreksi: !!d.perluKoreksi,
      jumlah_revisi: d.revisiBaru.length,
    },
    resources,
  };
}

// ————————————————————————— Pengiriman —————————————————————————

export async function tulisSubmission(base44, me, lama, isi) {
  const data = { ...isi, petugas_email: me?.email || "" };
  if (lama?.id) {
    return denganUlang(() =>
      auditedWrite(base44, {
        tabel: "SatusehatSubmission",
        aksi: "update",
        id: lama.id,
        data,
        me,
      })
    );
  }
  return denganUlang(() =>
    auditedWrite(base44, { tabel: "SatusehatSubmission", aksi: "create", data, me })
  );
}

export async function siapkanToken(base44, me, pengaturan, order) {
  try {
    const kred = kredensial(pengaturan.lingkungan);
    const { token } = await mintaToken(pengaturan, kred);
    return { kred, token };
  } catch (err) {
    await catatLog(base44, me, {
      order_id: order?.id || "",
      no_lab: order?.no_lab || "",
      lingkungan: pengaturan.lingkungan,
      resource: "Token",
      aksi: "kirim",
      status: "gagal",
      http_status: err?.http_status ?? null,
      pesan_error: err.message,
    });
    throw err;
  }
}

const JEDA_KIRIM_MS = 350;
const jedaKirim = () => new Promise((r) => setTimeout(r, JEDA_KIRIM_MS));

/** Semua kunci resource yang harus punya ID SATUSEHAT untuk satu order. */
export function kunciResource(d) {
  return [
    `enc-${d.order.id}`,
    `cond-${d.order.id}`,
    ...d.items.map((i) => `sr-${i.id}`),
    ...d.specimens.map((s) => `spec-${s.id}`),
    ...hasilBerNilai(d.hasil).map((r) => `obs-${r.id}`),
    `dr-${d.order.id}`,
  ];
}

/**
 * Status pengiriman dihitung ulang dari data tersimpan, bukan dari hasil satu batch:
 * "terkirim" hanya bila Encounter, Condition, semua ServiceRequest, Specimen, dan
 * Observation punya ID, serta DiagnosticReport mencakup seluruh Observation itu.
 */
export function hitungStatusPengiriman({ semuaKunci, peta, obsIds, drObsIds }) {
  const belum = semuaKunci.filter((k) => !peta.has(k));
  const daftarObs = (obsIds || []).map(teks).filter(Boolean);
  const tercatat = (drObsIds || []).map(teks).filter(Boolean);
  const drMencakup = daftarObs.length > 0 && daftarObs.every((id) => tercatat.includes(id));
  const terkirim = belum.length === 0 && drMencakup;
  return {
    belum,
    drMencakup,
    status: terkirim ? "terkirim" : peta.size ? "sebagian" : "gagal",
  };
}

/** Peta kunci resource → ID SATUSEHAT, dibangun ulang dari submission tersimpan. */
export function petaDariSubmission(submission, order) {
  const peta = new Map((submission?.peta || []).map((p) => [p.kunci, p.id]));
  if (!order) return peta;
  if (teks(submission?.encounter_id)) peta.set(`enc-${order.id}`, teks(submission.encounter_id));
  if (teks(submission?.condition_id)) peta.set(`cond-${order.id}`, teks(submission.condition_id));
  (submission?.servicerequest_peta || []).forEach((p) => {
    const id = teks(p?.id);
    if (id && teks(p?.order_item_id)) peta.set(`sr-${p.order_item_id}`, id);
  });
  (submission?.specimen_peta || []).forEach((p) => {
    const id = teks(p?.id);
    if (id && teks(p?.specimen_id)) peta.set(`spec-${p.specimen_id}`, id);
  });
  (submission?.observation_peta || []).forEach((p) => {
    const id = teks(p?.id);
    if (id && teks(p?.result_id)) peta.set(`obs-${p.result_id}`, id);
  });
  if (teks(submission?.diagnosticreport_id)) {
    peta.set(`dr-${order.id}`, teks(submission.diagnosticreport_id));
  }
  return peta;
}

/** ID ServiceRequest SATUSEHAT untuk satu hasil (lewat item pemeriksaan / kode tes). */
function srUntukHasil(r, d, peta) {
  const idItem = teks(r.order_item_id);
  if (idItem && peta.get(`sr-${idItem}`)) return peta.get(`sr-${idItem}`);
  const kode = teks(r.test_kode).toUpperCase();
  const item = d.items.find((i) => teks(i.test_kode).toUpperCase() === kode);
  return item ? peta.get(`sr-${item.id}`) || null : null;
}

/** ID Specimen SATUSEHAT yang sesuai jenis spesimen item hasil. */
function specUntukHasil(r, d, peta) {
  const item =
    d.items.find((i) => i.id === r.order_item_id) ||
    d.items.find((i) => teks(i.test_kode).toUpperCase() === teks(r.test_kode).toUpperCase());
  // Pemeriksaan langsung tidak punya spesimen: jangan ditautkan ke spesimen lain.
  if (tanpaSpesimen(item?.jenis_spesimen)) return null;
  const jenis = teks(item?.jenis_spesimen).toLowerCase();
  const cocok = jenis
    ? d.specimens.find((s) => teks(s.jenis_spesimen).toLowerCase() === jenis)
    : null;
  const rec = cocok || d.specimens[0];
  return rec ? peta.get(`spec-${rec.id}`) || null : null;
}

/** Maksimum resource yang dikirim per satu panggilan server function. */
export const MAKS_PER_BATCH = 10;

/**
 * Kirim satu order per batch: Encounter → Condition → ServiceRequest → Specimen →
 * Observation → DiagnosticReport. Idempoten: resource yang sudah punya ID SATUSEHAT
 * dilewati, setiap ID yang berhasil langsung disimpan ke SatusehatSubmission, dan
 * paling banyak MAKS_PER_BATCH resource dikirim per panggilan (lanjutkan dengan
 * `batch: true` sampai `sisa` = 0).
 */
export async function kirimOrder(
  base44,
  { order_id, konfirmasi, lanjutkan_gagal, batch, otomatis = false, me: meOverride = null }
) {
  const me = meOverride || (await base44.auth.me());
  if (!otomatis) wajibAdmin(me);

  const d = await susunData(base44, order_id);
  if (!d.order) throw new Error("Order tidak ditemukan");
  const { order, pengaturan, submission } = d;

  if (otomatis && !pengaturan.auto_validasi) {
    throw new Error("Pengiriman otomatis SATUSEHAT tidak aktif.");
  }
  if (pengaturan.lingkungan === "production" && !pengaturan.izin_production) {
    throw new Error(
      "Pengiriman ke Production diblokir: saklar izin kirim data pasien ke Production masih mati."
    );
  }
  if (teks(konfirmasi) !== teks(order.no_lab)) {
    throw new Error(`Konfirmasi salah. Ketik ${order.no_lab} untuk melanjutkan.`);
  }
  if (submission && !["sebagian", "gagal"].includes(submission.status)) {
    throw new Error("Order ini sudah terkirim. Gunakan tombol koreksi bila ada perbaikan.");
  }
  if (!batch && submission?.status === "sebagian" && !lanjutkan_gagal) {
    throw new Error("Pengiriman sebelumnya belum lengkap. Gunakan tombol Kirim ulang yang gagal.");
  }
  if (d.kurang.length) {
    throw new Error(`Belum dapat dikirim: ${d.kurang.map((k) => k.pesan).join("; ")}`);
  }

  const { kred, token } = await siapkanToken(base44, me, pengaturan, order);

  let sub = submission;
  const peta = petaDariSubmission(submission, order);
  const gagal = [];
  let terkirim = 0;
  let terpotong = false;
  // Observation yang sudah tercakup di DiagnosticReport terakhir (tersimpan di submission).
  let drObsIds = (submission?.diagnosticreport_obs_ids || []).map(teks).filter(Boolean);
  const adaKuota = () => terkirim < MAKS_PER_BATCH;

  const kunciEnc = `enc-${order.id}`;
  const kunciCond = `cond-${order.id}`;
  const kunciDr = `dr-${order.id}`;

  /** Ringkasan ID tersimpan per resource — dipakai untuk menyimpan progres. */
  const ringkasId = () => {
    const sr = d.items
      .map((i) => ({
        order_item_id: i.id,
        test_kode: i.test_kode,
        test_nama: i.test_nama,
        id: peta.get(`sr-${i.id}`) || "",
      }))
      .filter((x) => x.id);
    const spec = d.specimens
      .map((s) => ({
        specimen_id: s.id,
        jenis_spesimen: s.jenis_spesimen || "",
        id: peta.get(`spec-${s.id}`) || "",
      }))
      .filter((x) => x.id);
    const obs = hasilBerNilai(d.hasil)
      .map((r) => ({
        result_id: r.id,
        test_kode: r.test_kode,
        id: peta.get(`obs-${r.id}`) || "",
      }))
      .filter((x) => x.id);
    return {
      order_id: order.id,
      no_lab: order.no_lab,
      lingkungan: pengaturan.lingkungan,
      status: "sebagian",
      encounter_id: peta.get(kunciEnc) || "",
      encounter_status: teks(sub?.encounter_status) || (peta.get(kunciEnc) ? "arrived" : undefined),
      condition_id: peta.get(kunciCond) || "",
      servicerequest_ids: sr.map((x) => x.id),
      servicerequest_peta: sr,
      specimen_id: spec[0]?.id || "",
      specimen_ids: spec.map((x) => x.id),
      specimen_peta: spec,
      observation_ids: obs.map((x) => x.id),
      observation_peta: obs,
      diagnosticreport_id: peta.get(kunciDr) || "",
      diagnosticreport_obs_ids: drObsIds,
      peta: [...peta].map(([kunci, id]) => ({ kunci, tipe: tipeDariKunci(kunci), id })),
    };
  };

  /** Setiap resource yang berhasil langsung disimpan agar tidak dikirim ulang. */
  const simpanProgres = async () => {
    const hasil = await tulisSubmission(base44, me, sub, {
      ...ringkasId(),
      versi: (sub?.versi || 0) + 1,
      waktu: teks(sub?.waktu) || new Date().toISOString(),
    });
    sub = hasil?.record || sub;
  };

  const kirim = async (resourceType, kunci, resource) => {
    terkirim += 1;
    await jedaKirim();
    let r;
    try {
      r = await fhirKirim(pengaturan, token, resourceType, resource, null);
    } catch (err) {
      r = { ok: false, status: 0, data: null, teks: err.message };
    }
    await catatKirim(base44, me, { pengaturan, order, resourceType, hasil: r, id: null });
    if (r.ok) {
      const id = teks(r.data?.id);
      if (id) peta.set(kunci, id);
      await simpanProgres();
      return { ok: true, id, pesan: "" };
    }
    gagal.push(kunci);
    return { ok: false, id: null, pesan: pesanFhir(r) };
  };

  /** PUT resource yang sudah punya ID SATUSEHAT — memperbarui, tidak membuat duplikat. */
  const ubah = async (resourceType, kunci, resource, idSatusehat) => {
    terkirim += 1;
    await jedaKirim();
    let r;
    try {
      r = await fhirKirim(
        pengaturan,
        token,
        resourceType,
        { ...resource, id: idSatusehat },
        idSatusehat
      );
    } catch (err) {
      r = { ok: false, status: 0, data: null, teks: err.message };
    }
    await catatKirim(base44, me, { pengaturan, order, resourceType, hasil: r, id: idSatusehat });
    if (r.ok) {
      peta.set(kunci, idSatusehat);
      await simpanProgres();
      return { ok: true, id: idSatusehat, pesan: "" };
    }
    gagal.push(kunci);
    return { ok: false, id: null, pesan: pesanFhir(r) };
  };

  // 1. Encounter — POST sekali; dilewati bila ID-nya sudah tersimpan.
  let encId = peta.get(kunciEnc) || null;

  const gagalEncounter = async (pesan) => {
    await tulisSubmission(base44, me, sub, {
      ...ringkasId(),
      status: "gagal",
      gagal_resources: gagal,
      pesan_error: pesan,
      versi: (sub?.versi || 0) + 1,
      waktu: new Date().toISOString(),
    });
    throw new Error(pesan);
  };

  if (!encId) {
    const hasil = await kirim(
      "Encounter",
      kunciEnc,
      bentukEncounter(susunContext(d, pengaturan, kred, null))
    );
    if (!hasil.ok) await gagalEncounter(`Encounter gagal dibuat: ${hasil.pesan}`);
    if (!hasil.id) await gagalEncounter("SATUSEHAT tidak mengembalikan ID Encounter");
    encId = hasil.id;
  }

  // 2. Condition — POST terpisah memakai ID Encounter; bila gagal dicatat, pengiriman lanjut.
  if (!peta.has(kunciCond)) {
    await kirim(
      "Condition",
      kunciCond,
      bentukCondition(susunContext(d, pengaturan, kred, encId), `Encounter/${encId}`)
    );
  }

  const ctx = susunContext(d, pengaturan, kred, encId);

  // 3. ServiceRequest per pemeriksaan.
  for (const item of d.items) {
    const kunci = `sr-${item.id}`;
    if (peta.has(kunci)) continue;
    if (!adaKuota()) {
      terpotong = true;
      break;
    }
    await kirim("ServiceRequest", kunci, bentukServiceRequest(item, ctx, encId));
  }

  // 4. Specimen — hanya bila sudah ada ServiceRequest berhasil untuk jenis spesimen itu.
  const idSrPerItem = new Map(d.items.map((i) => [i.id, peta.get(`sr-${i.id}`)]));
  for (const s of d.specimens) {
    if (terpotong) break;
    const kunci = `spec-${s.id}`;
    if (peta.has(kunci)) continue;
    const idSr = srUntukSpesimen(s, ctx, idSrPerItem);
    if (!idSr.length) {
      gagal.push(kunci);
      continue;
    }
    if (!adaKuota()) {
      terpotong = true;
      break;
    }
    await kirim("Specimen", kunci, bentukSpecimen(s, ctx, idSr));
  }

  // 5. Observation per hasil — butuh ServiceRequest dan Specimen yang sudah tersimpan.
  const observations = hasilBerNilai(d.hasil);
  for (const r of observations) {
    if (terpotong) break;
    const kunci = `obs-${r.id}`;
    if (peta.has(kunci)) continue;
    const srId = srUntukHasil(r, d, peta);
    const specId = specUntukHasil(r, d, peta);
    if (!srId || !specId) {
      gagal.push(kunci);
      continue;
    }
    if (!adaKuota()) {
      terpotong = true;
      break;
    }
    await kirim(
      "Observation",
      kunci,
      bentukObservasi(r, ctx, encId, {
        srRef: `ServiceRequest/${srId}`,
        specimenRef: `Specimen/${specId}`,
      })
    );
  }

  // 6. DiagnosticReport — ditulis setelah semua Observation punya ID, lalu diperbarui
  //    dengan PUT bila laporan yang ada belum mencakup seluruh Observation.
  const semuaSrId = d.items.map((i) => peta.get(`sr-${i.id}`));
  const semuaSpecId = d.specimens.map((s) => peta.get(`spec-${s.id}`));
  const obsSemuaId = observations.map((r) => peta.get(`obs-${r.id}`)).filter(Boolean);
  // DiagnosticReport baru ditulis setelah seluruh ServiceRequest, Specimen, dan Observation
  // punya ID, agar laporan tidak pernah berisi daftar result yang belum lengkap.
  const lengkap =
    semuaSrId.length > 0 &&
    semuaSrId.every(Boolean) &&
    observations.length > 0 &&
    obsSemuaId.length === observations.length &&
    semuaSpecId.length > 0 &&
    semuaSpecId.every(Boolean);

  const drLama = peta.get(kunciDr) || null;
  const drMencakup =
    !!drLama && obsSemuaId.length > 0 && obsSemuaId.every((id) => drObsIds.includes(id));
  // Kirim/ubah DiagnosticReport bila belum ada atau belum mencakup seluruh Observation —
  // termasuk saat seluruh Observation sudah punya ID (kirim ulang tanpa Observation baru).
  if (!terpotong && !drMencakup) {
    if (!lengkap) {
      gagal.push(kunciDr);
    } else if (!adaKuota()) {
      terpotong = true;
    } else {
      const laporan = bentukDiagnosticReport(ctx, encId, {
        status: "final",
        srRefs: semuaSrId.map((id) => ({ reference: `ServiceRequest/${id}` })),
        obsRefs: obsSemuaId.map((id) => ({ reference: `Observation/${id}` })),
        specRefs: semuaSpecId.map((id) => ({ reference: `Specimen/${id}` })),
      });
      // DiagnosticReport yang sudah ada diperbarui lewat PUT dengan id yang sama agar
      // result mencakup seluruh Observation yang berhasil — bukan POST baru.
      const hasilDr = drLama
        ? await ubah("DiagnosticReport", kunciDr, laporan, drLama)
        : await kirim("DiagnosticReport", kunciDr, laporan);
      if (hasilDr.ok) {
        drObsIds = obsSemuaId;
        await simpanProgres();
      }
    }
  }

  const semuaKunci = kunciResource(d);
  const hasilStatus = hitungStatusPengiriman({
    semuaKunci,
    peta,
    obsIds: obsSemuaId,
    drObsIds,
  });
  const belum = hasilStatus.belum;
  const sisa = belum.length;
  const dasar = {
    terkirim,
    total: semuaKunci.length,
    selesai: semuaKunci.length - sisa,
    sisa,
    gagal: gagal.length,
  };

  // Batch terpotong batas 10 resource: progres sudah tersimpan, panggil lagi untuk melanjutkan.
  if (terpotong) {
    return {
      ...dasar,
      status: "sebagian",
      status_label: LABEL_STATUS_KIRIM.sebagian,
      pesan: `${terkirim} resource terkirim, ${sisa} tersisa.`,
    };
  }

  const status = hasilStatus.status;
  const sekarang = new Date().toISOString();
  const pesanError = belum.length
    ? `${belum.length} resource belum berhasil dikirim: ${belum.slice(0, 6).join(", ")}`
    : !hasilStatus.drMencakup
      ? "DiagnosticReport belum mencakup seluruh Observation — gunakan tombol Perbarui DiagnosticReport."
      : "";

  await tulisSubmission(base44, me, sub, {
    ...ringkasId(),
    status,
    gagal_resources: belum,
    pesan_error: pesanError,
    versi: (sub?.versi || 0) + 1,
    waktu: status === "terkirim" ? sekarang : teks(sub?.waktu) || sekarang,
  });

  return {
    ...dasar,
    status,
    status_label: LABEL_STATUS_KIRIM[status],
    pesan:
      status === "terkirim"
        ? "Seluruh resource berhasil dikirim ke SATUSEHAT."
        : pesanError || `${sisa} resource belum berhasil dikirim.`,
  };
}

/**
 * Pemicu aman pengiriman otomatis ke SATUSEHAT di latar belakang saat seluruh hasil order
 * selesai divalidasi (`status === "selesai"`). Menghormati saklar izin Production, kelengkapan
 * syarat FHIR (IHS/LOINC/Location), dan antrean berurutan; tidak pernah menggagalkan validasi.
 */
export async function picuSatusehatOtomatisOrder(base44, { order_id, me = null } = {}) {
  if (!order_id) return { dikirim: false, alasan: "order_id_kosong" };
  return antreanSatusehat(order_id, async () => {
    try {
      const d = await susunData(base44, order_id);
      if (
        !bolehAutoKirimSatusehat({
          order: d?.order,
          pengaturan: d?.pengaturan,
          submission: d?.submission,
          kurang: d?.kurang,
        })
      ) {
        return { dikirim: false, alasan: "tidak_memenuhi_syarat" };
      }

      let terakhir = null;
      for (let i = 0; i < 10; i++) {
        terakhir = await kirimOrder(base44, {
          order_id,
          konfirmasi: d.order.no_lab,
          lanjutkan_gagal: true,
          batch: i > 0,
          otomatis: true,
          me,
        });
        if (!terakhir || terakhir.sisa === 0 || terakhir.gagal > 0 || terakhir.status === "terkirim") {
          break;
        }
      }
      return { dikirim: true, status: terakhir?.status || "" };
    } catch (e) {
      return {
        dikirim: false,
        alasan: "gagal",
        pesan: e?.message || "Gagal auto-kirim SATUSEHAT",
      };
    }
  });
}

/** Tandai salah kirim: PUT entered-in-error pada DiagnosticReport, Observation, dan ServiceRequest. */
export async function tandaiSalahKirim(base44, { order_id, alasan, konfirmasi }) {
  const me = await base44.auth.me();
  wajibAdmin(me);

  const d = await susunData(base44, order_id);
  if (!d.order) throw new Error("Order tidak ditemukan");
  const { order, pengaturan, submission } = d;

  if (!submission || !["terkirim", "sebagian"].includes(submission.status)) {
    throw new Error("Order ini belum pernah dikirim ke SATUSEHAT.");
  }
  if (teks(konfirmasi) !== teks(order.no_lab)) {
    throw new Error(`Konfirmasi salah. Ketik ${order.no_lab} untuk melanjutkan.`);
  }
  if (teks(alasan).length < 5) {
    throw new Error("Alasan salah kirim wajib diisi (minimal 5 karakter).");
  }
  if (pengaturan.lingkungan === "production" && !pengaturan.izin_production) {
    throw new Error(
      "Perubahan data di Production diblokir: saklar izin kirim data pasien ke Production masih mati."
    );
  }

  const { kred, token } = await siapkanToken(base44, me, pengaturan, order);
  const peta = petaDariSubmission(submission, order);
  const encId = teks(submission.encounter_id) || null;
  const ctx = susunContext(d, pengaturan, kred, encId);

  const ubah = async (resourceType, kunci, resource) => {
    const id = peta.get(kunci);
    if (!id) return { ok: true, dilewati: true };
    let r;
    try {
      r = await fhirKirim(pengaturan, token, resourceType, { ...resource, id }, id);
    } catch (err) {
      r = { ok: false, status: 0, data: null, teks: err.message };
    }
    await catatKirim(base44, me, { pengaturan, order, resourceType, hasil: r, id });
    return { ok: r.ok, pesan: r.ok ? "" : pesanFhir(r) };
  };

  const gagal = [];
  let drOk = false;

  if (teks(submission.diagnosticreport_id)) {
    const hasil = await ubah(
      "DiagnosticReport",
      `dr-${order.id}`,
      bentukDiagnosticReport(ctx, encId, {
        status: "entered-in-error",
        srRefs: (submission.servicerequest_ids || []).map((id) => ({
          reference: `ServiceRequest/${id}`,
        })),
        obsRefs: (submission.observation_ids || []).map((id) => ({
          reference: `Observation/${id}`,
        })),
        specRefs: (submission.specimen_ids?.length
          ? submission.specimen_ids
          : [submission.specimen_id]
        )
          .filter((id) => teks(id))
          .map((id) => ({ reference: `Specimen/${id}` })),
      })
    );
    drOk = hasil.ok;
    if (!hasil.ok) gagal.push(`dr-${order.id}`);
  }

  for (const r of d.hasil) {
    const kunci = `obs-${r.id}`;
    if (!peta.has(kunci)) continue;
    const srId = srUntukHasil(r, d, peta);
    const specId = specUntukHasil(r, d, peta);
    const hasil = await ubah("Observation", kunci, {
      ...bentukObservasi(r, ctx, encId, {
        srRef: srId ? `ServiceRequest/${srId}` : undefined,
        specimenRef: specId ? `Specimen/${specId}` : undefined,
      }),
      status: "entered-in-error",
    });
    if (!hasil.ok) gagal.push(kunci);
  }

  for (const item of d.items) {
    const kunci = `sr-${item.id}`;
    if (!peta.has(kunci)) continue;
    const hasil = await ubah("ServiceRequest", kunci, {
      ...bentukServiceRequest(item, ctx, encId),
      status: "entered-in-error",
    });
    if (!hasil.ok) gagal.push(kunci);
  }

  await tulisSubmission(base44, me, submission, {
    status: drOk ? "dikoreksi" : submission.status,
    alasan_koreksi: teks(alasan),
    waktu_koreksi: new Date().toISOString(),
    gagal_resources: gagal,
    pesan_error: gagal.length ? `${gagal.length} resource gagal ditandai salah kirim` : "",
    versi: (submission.versi || 0) + 1,
  });

  return {
    status: drOk ? "dikoreksi" : submission.status,
    berhasil: drOk && gagal.length === 0,
    gagal: gagal.length,
    pesan: drOk
      ? gagal.length
        ? `DiagnosticReport ditandai salah kirim, ${gagal.length} resource lain gagal.`
        : "DiagnosticReport, Observation, dan ServiceRequest ditandai entered-in-error."
      : "DiagnosticReport gagal ditandai salah kirim.",
  };
}

/** Kirim koreksi hasil (PUT amended) memakai ID SATUSEHAT yang sama. */
export async function kirimKoreksiHasil(base44, { order_id, konfirmasi }) {
  const me = await base44.auth.me();
  wajibAdmin(me);

  const d = await susunData(base44, order_id);
  if (!d.order) throw new Error("Order tidak ditemukan");
  const { order, pengaturan, submission } = d;

  if (!submission || submission.status !== "terkirim") {
    throw new Error("Order ini belum terkirim penuh, koreksi tidak diperlukan.");
  }
  if (teks(konfirmasi) !== teks(order.no_lab)) {
    throw new Error(`Konfirmasi salah. Ketik ${order.no_lab} untuk melanjutkan.`);
  }
  if (!d.revisiBaru.length) throw new Error("Tidak ada koreksi hasil baru untuk dikirim.");
  if (pengaturan.lingkungan === "production" && !pengaturan.izin_production) {
    throw new Error(
      "Perubahan data di Production diblokir: saklar izin kirim data pasien ke Production masih mati."
    );
  }

  const { kred, token } = await siapkanToken(base44, me, pengaturan, order);
  const peta = petaDariSubmission(submission, order);
  const encId = teks(submission.encounter_id) || null;
  const ctx = susunContext(d, pengaturan, kred, encId);
  const gagal = [];

  const ubah = async (resourceType, kunci, resource) => {
    const id = peta.get(kunci);
    if (!id) return { ok: true, dilewati: true };
    let r;
    try {
      r = await fhirKirim(pengaturan, token, resourceType, { ...resource, id }, id);
    } catch (err) {
      r = { ok: false, status: 0, data: null, teks: err.message };
    }
    await catatKirim(base44, me, { pengaturan, order, resourceType, hasil: r, id });
    return { ok: r.ok, pesan: r.ok ? "" : pesanFhir(r) };
  };

  const daftarKoreksi = [];
  for (const rev of d.revisiBaru) {
    const kunci = `obs-${rev.result_id}`;
    if (!peta.has(kunci)) continue;
    const baru = await base44.asServiceRole.entities.Result.get(rev.result_baru_id).catch(
      () => null
    );
    if (!baru) continue;
    if (baru.status !== "divalidasi") {
      throw new Error(
        `Hasil koreksi ${baru.test_nama || baru.test_kode} belum divalidasi — validasi dulu sebelum mengirim koreksi.`
      );
    }
    daftarKoreksi.push({ kunci, baru });
  }

  let jumlah = 0;
  for (const { kunci, baru } of daftarKoreksi) {
    const srId = srUntukHasil(baru, d, peta);
    const specId = specUntukHasil(baru, d, peta);
    const hasil = await ubah("Observation", kunci, {
      ...bentukObservasi(baru, ctx, encId, {
        srRef: srId ? `ServiceRequest/${srId}` : undefined,
        specimenRef: specId ? `Specimen/${specId}` : undefined,
      }),
      status: "amended",
    });
    if (hasil.ok) jumlah += 1;
    else gagal.push(kunci);
  }

  if (teks(submission.diagnosticreport_id)) {
    const hasil = await ubah(
      "DiagnosticReport",
      `dr-${order.id}`,
      bentukDiagnosticReport(ctx, encId, {
        status: "corrected",
        srRefs: (submission.servicerequest_ids || []).map((id) => ({
          reference: `ServiceRequest/${id}`,
        })),
        obsRefs: (submission.observation_ids || []).map((id) => ({
          reference: `Observation/${id}`,
        })),
        specRefs: (submission.specimen_ids?.length
          ? submission.specimen_ids
          : [submission.specimen_id]
        )
          .filter((id) => teks(id))
          .map((id) => ({ reference: `Specimen/${id}` })),
      })
    );
    if (!hasil.ok) gagal.push(`dr-${order.id}`);
  }

  await tulisSubmission(base44, me, submission, {
    waktu_koreksi_hasil: new Date().toISOString(),
    gagal_resources: gagal,
    pesan_error: gagal.length ? `${gagal.length} resource koreksi gagal dikirim` : "",
    versi: (submission.versi || 0) + 1,
  });

  return {
    berhasil: gagal.length === 0,
    jumlah,
    gagal: gagal.length,
    pesan: gagal.length
      ? `${gagal.length} resource koreksi gagal dikirim.`
      : `Koreksi ${jumlah} hasil terkirim (amended) beserta DiagnosticReport.`,
  };
}

// ————————————————————————— Ringkasan halaman integrasi —————————————————————————

async function ringkasanPengiriman(base44) {
  const svc = base44.asServiceRole;
  const aktif = { is_deleted: { $ne: true } };
  const pengaturan = await bacaPengaturan(base44);

  const [ordersRes, subsRes] = await Promise.all([
    svc.entities.Order.filter(
      { status: { $in: ["selesai", "diserahkan"] }, ...aktif },
      { sort: "-tgl_permintaan", limit: 120 }
    ),
    svc.entities.SatusehatSubmission.filter({ ...aktif }, { limit: 300 }),
  ]);

  const orders = daftar(ordersRes);
  const subs = daftar(subsRes);
  const petaSub = new Map(subs.map((s) => [s.order_id, s]));

  const kandidat = orders
    .filter((o) => {
      const s = petaSub.get(o.id);
      return !s || ["sebagian", "gagal"].includes(s.status);
    })
    .slice(0, 60);

  const orderIds = kandidat.map((o) => o.id);
  let hasil = [];
  let specimens = [];
  let items = [];
  let petaTes = new Map();
  let petaStaff = new Map();
  let petaStaffId = new Map();
  let petaPasien = new Map();

  if (orderIds.length) {
    const [h, sp, it, te, st, pa] = await Promise.all([
      svc.entities.Result.filter({ order_id: { $in: orderIds }, ...aktif }, { limit: 500 }),
      svc.entities.Specimen.filter({ order_id: { $in: orderIds }, ...aktif }, { limit: 300 }),
      svc.entities.OrderItem.filter({ order_id: { $in: orderIds }, ...aktif }, { limit: 500 }),
      svc.entities.Test.filter({ ...aktif }, { limit: 500 }),
      svc.entities.Staff.filter({ ...aktif }, { limit: 500 }),
      svc.entities.Patient.filter({ ...aktif }, { limit: 500 }),
    ]);
    hasil = daftar(h);
    specimens = daftar(sp);
    items = daftar(it);
    petaTes = new Map(daftar(te).map((t) => [teks(t.kode).toUpperCase(), t]));
    petaStaff = new Map(daftar(st).map((s) => [teks(s.user_email).toLowerCase(), s]));
    petaStaffId = new Map(daftar(st).map((s) => [s.id, s]));
    petaPasien = new Map(daftar(pa).map((p) => [p.id, p]));
  }

  const siap = [];
  kandidat.forEach((order) => {
    const h = hasil.filter((r) => r.order_id === order.id);
    const sp = specimens.filter((s) => s.order_id === order.id);
    const it = items.filter((i) => i.order_id === order.id);
    const { praktisi } = susunPraktisi(h, petaStaff);
    const kurang = hitungKekurangan({
      order,
      items: it,
      specimens: sp,
      hasil: h,
      patient: petaPasien.get(order.patient_id) || null,
      petaTes,
      praktisi,
      dokterPj: dataDokterPj(petaStaffId.get(order.dokter_pj_staff_id)),
      pengaturan,
    });
    if (kurang.length === 0) {
      siap.push({
        id: order.id,
        no_lab: order.no_lab,
        nama_pasien: order.nama_pasien,
        tgl_permintaan: order.tgl_permintaan,
        status: order.status,
        jumlah_tes: it.length,
      });
    }
  });

  const terkirim = subs.filter((s) => s.status === "terkirim");
  let revisi = [];
  if (terkirim.length) {
    revisi = daftar(
      await svc.entities.ResultRevision.filter(
        { order_id: { $in: terkirim.map((s) => s.order_id) }, ...aktif },
        { limit: 500 }
      )
    );
  }
  const perluKoreksi = terkirim.filter((s) => {
    const dasar = teks(s.waktu_koreksi_hasil) || teks(s.waktu);
    return revisi.some((r) => r.order_id === s.order_id && teks(r.waktu) > dasar);
  });

  return {
    hitung: {
      siap: siap.length,
      terkirim: terkirim.length,
      gagal: subs.filter((s) => ["sebagian", "gagal"].includes(s.status)).length,
      perlu_koreksi: perluKoreksi.length,
      dikoreksi: subs.filter((s) => s.status === "dikoreksi").length,
    },
    daftar: siap.slice(0, 25),
    terakhir: subs
      .slice()
      .sort((a, b) => teks(b.waktu).localeCompare(teks(a.waktu)))
      .slice(0, 8)
      .map((s) => ({
        id: s.id,
        order_id: s.order_id,
        no_lab: s.no_lab,
        status: s.status,
        status_label: LABEL_STATUS_KIRIM[s.status] || s.status,
        waktu: s.waktu,
        lingkungan: s.lingkungan,
      })),
  };
}