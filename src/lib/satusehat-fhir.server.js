// Penyusunan data order dan resource FHIR R4 untuk SATUSEHAT.
import { bacaPengaturan, daftar, teks } from "@/lib/satusehat-api.server";
import { jenisKode, sistemKode } from "@/lib/loinc";

const SNOMED = "http://snomed.info/sct";
const UCUM = "http://unitsofmeasure.org";

/**
 * Waktu ISO 8601 dengan offset Asia/Jakarta, mis. 2026-11-30T10:19:35+07:00.
 * Nilai tersimpan berupa ISO UTC (…Z) digeser 7 jam lalu diberi offset +07:00.
 */
export function waktuJakarta(nilai) {
  const s = teks(nilai);
  if (!s) return undefined;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return undefined;
  return `${new Date(d.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 19)}+07:00`;
}

function normalisasiJenis(v) {
  return teks(v).toLowerCase().replace(/\s+/g, " ").trim();
}

/** Faktor konversi satuan lokal ke satuan UCUM (kosong = 1). */
export function faktorUcum(t) {
  const f = Number(t?.faktor_ke_ucum);
  return Number.isFinite(f) && f > 0 ? f : 1;
}

function bulatWajar(n) {
  if (!Number.isFinite(n)) return undefined;
  const abs = Math.abs(n);
  const d = abs >= 1000 ? 1 : abs >= 100 ? 2 : abs >= 1 ? 3 : 5;
  return Number(n.toFixed(d));
}

/** Nilai lokal dikonversi ke satuan UCUM; faktor 1 dibiarkan apa adanya. */
function keUcum(angka, t) {
  const n = Number(angka);
  if (!Number.isFinite(n)) return undefined;
  const faktor = faktorUcum(t);
  return faktor === 1 ? n : bulatWajar(n * faktor);
}

function kuantitas(nilai, unit) {
  const n = Number(nilai);
  if (nilai === undefined || nilai === null || !Number.isFinite(n)) return undefined;
  // Satuan UCUM terisi (termasuk yang berkurung seperti {SG}) → unit, system, dan code
  // wajib ada karena SATUSEHAT menolak system kosong. Tes tanpa satuan hanya berisi value.
  const u = teks(unit);
  if (!u) return { value: n };
  return { value: n, unit: u, system: UCUM, code: u };
}

/**
 * Nilai hasil sebagai teks persis seperti tampil di layar: nilai teks bila ada,
 * selain itu angka dengan jumlah desimal master pemeriksaan (mis. "1.015").
 */
function nilaiSebagaiTeks(r, t) {
  const tulis = teks(r.nilai_teks);
  if (tulis) return tulis;
  const n = Number(r.nilai_angka);
  if (!Number.isFinite(n)) return "";
  const d = Number(t?.desimal);
  return Number.isFinite(d) ? n.toFixed(d) : String(n);
}

function rentangRujukan(teksRujukan) {
  const m = /(-?\d+(?:[.,]\d+)?)\s*[-–]\s*(-?\d+(?:[.,]\d+)?)/.exec(teks(teksRujukan));
  if (!m) return null;
  return {
    bawah: Number(m[1].replace(",", ".")),
    atas: Number(m[2].replace(",", ".")),
  };
}

/** Coding SNOMED jenis spesimen dari master tes yang termasuk dalam spesimen itu. */
export function codingSpesimen(s, ctx) {
  const jenis = normalisasiJenis(s.jenis_spesimen);
  const semua = [...(ctx.items || []), ...(ctx.hasil || [])];
  const cocok = jenis
    ? semua.filter((r) => normalisasiJenis(r.jenis_spesimen) === jenis)
    : [];
  const adaJenis = semua.some((r) => normalisasiJenis(r.jenis_spesimen));
  const dasar = cocok.length ? cocok : adaJenis ? [] : semua;
  const peta = new Map();
  dasar.forEach((r) => {
    const t = ctx.petaTes.get(teks(r.test_kode).toUpperCase());
    const code = teks(t?.specimen_snomed_code);
    if (!code || peta.has(code)) return;
    peta.set(code, {
      system: SNOMED,
      code,
      display: teks(t?.specimen_snomed_display) || undefined,
    });
  });
  return [...peta.values()];
}

/**
 * ID ServiceRequest SATUSEHAT yang memakai satu jenis spesimen.
 * `idSr` adalah Map: id OrderItem → ID ServiceRequest SATUSEHAT.
 */
export function srUntukSpesimen(s, ctx, idSr) {
  const jenis = normalisasiJenis(s.jenis_spesimen);
  const semua = ctx.items || [];
  const cocok = jenis ? semua.filter((r) => normalisasiJenis(r.jenis_spesimen) === jenis) : [];
  const dasar = cocok.length ? cocok : semua;
  return dasar.map((r) => idSr.get(r.id)).filter(Boolean);
}

export const KATEGORI_LAB = [
  {
    coding: [
      {
        system: "http://terminology.hl7.org/CodeSystem/v2-0074",
        code: "LAB",
        display: "Laboratory",
      },
    ],
  },
];

/** Kategori ServiceRequest laboratorium (Playbook Rawat Jalan: SNOMED 108252007). */
export const KATEGORI_SR = [
  {
    coding: [{ system: SNOMED, code: "108252007", display: "Laboratory procedure" }],
  },
];

const KATEGORI_DIAGNOSIS = [
  {
    coding: [
      {
        system: "http://terminology.hl7.org/CodeSystem/condition-category",
        code: "encounter-diagnosis",
        display: "Encounter Diagnosis",
      },
    ],
  },
];

const ICD10 = "http://hl7.org/fhir/sid/icd-10";

const PETA_TAFSIR = { N: "N", L: "L", H: "H", LL: "LL", HH: "HH" };

function tafsir(r) {
  const f = teks(r.flag).toUpperCase();
  if (PETA_TAFSIR[f]) return PETA_TAFSIR[f];
  if (f !== "KRITIS") return null;
  const m = /(-?\d+(?:[.,]\d+)?)\s*[-–]\s*(-?\d+(?:[.,]\d+)?)/.exec(teks(r.teks_rujukan_dipakai));
  const n = Number(r.nilai_angka);
  if (m && Number.isFinite(n)) {
    const bawah = Number(m[1].replace(",", "."));
    const atas = Number(m[2].replace(",", "."));
    if (n > atas) return "HH";
    if (n < bawah) return "LL";
  }
  return "AA";
}

export function susunPraktisi(hasil, petaStaff) {
  const praktisi = [];
  const petaPraktisi = new Map();
  hasil.forEach((r) => {
    [
      [r.pemeriksa_email, "Pemeriksa"],
      [r.validator_email, "Validator"],
    ].forEach(([email, peran]) => {
      const key = teks(email).toLowerCase();
      if (!key) return;
      if (!petaPraktisi.has(key)) {
        const s = petaStaff.get(key) || null;
        const data = {
          email,
          peran,
          staff_id: s?.id || null,
          nama: s?.nama || "",
          nik: teks(s?.nik),
          ihs_practitioner_id: teks(s?.ihs_practitioner_id),
        };
        petaPraktisi.set(key, data);
        praktisi.push(data);
      }
    });
  });
  return { praktisi, petaPraktisi };
}

/** Data dokter penanggung jawab dari record Staff (null bila belum dipilih). */
export function dataDokterPj(staff) {
  if (!staff || staff.is_deleted) return null;
  return {
    staff_id: staff.id,
    nama: teks(staff.nama),
    nik: teks(staff.nik),
    ihs_practitioner_id: teks(staff.ihs_practitioner_id),
    email: teks(staff.user_email),
  };
}

export function hitungKekurangan({
  order,
  items,
  specimens,
  hasil,
  patient,
  petaTes,
  praktisi,
  dokterPj,
  pengaturan,
}) {
  const kurang = [];
  const tambah = (kode, pesan) => {
    if (!kurang.some((k) => k.kode === kode)) kurang.push({ kode, pesan });
  };

  if (!dokterPj) tambah("dokter_pj", "Dokter penanggung jawab belum dipilih");
  else if (!dokterPj.ihs_practitioner_id) {
    tambah("dokter_pj_ihs", "Dokter PJ belum punya IHS Practitioner ID");
  }

  if (pengaturan?.lingkungan === "production" && !teks(pengaturan?.location_id)) {
    tambah("location", "Location ID SATUSEHAT belum diisi");
  }

  if (!teks(order.diagnosis_icd10_kode)) {
    tambah("diagnosis_icd10", "Diagnosis ICD-10 belum diisi");
  } else if (!teks(order.diagnosis_icd10_display)) {
    tambah("diagnosis_icd10_nama", "Nama diagnosis ICD-10 belum diisi");
  }

  if (!patient) tambah("pasien", "Data pasien tidak ditemukan");
  else {
    if (!/^\d{16}$/.test(teks(patient.nik))) tambah("pasien_nik", "Pasien belum punya NIK (16 digit)");
    if (!teks(patient.ihs_patient_id)) tambah("pasien_ihs", "Pasien belum punya IHS Patient ID");
  }
  if (!["selesai", "diserahkan"].includes(order.status)) {
    tambah("order_status", "Order belum selesai / diserahkan");
  }
  if (!specimens.length) tambah("spesimen", "Belum ada data spesimen");
  if (!hasil.length) tambah("hasil", "Belum ada hasil pemeriksaan");
  if (hasil.some((r) => r.status !== "divalidasi")) {
    tambah("validasi", "Masih ada hasil yang belum divalidasi");
  }
  specimens
    .filter((s) => s.status !== "diterima")
    .forEach((s) =>
      tambah(`spesimen:${s.id}`, `Spesimen ${s.barcode || s.jenis_spesimen} belum diterima`)
    );

  const ctxSpesimen = { items, hasil, petaTes };
  specimens.forEach((s) => {
    if (!codingSpesimen(s, ctxSpesimen).length) {
      tambah(
        `snomed:${s.id}`,
        `Jenis spesimen ${s.jenis_spesimen || "—"} belum punya kode SNOMED`
      );
    }
  });

  [...items, ...hasil].forEach((r) => {
    const t = petaTes.get(teks(r.test_kode).toUpperCase());
    if (!teks(t?.loinc_code)) {
      tambah(`loinc:${r.test_kode}`, `Tes ${r.test_nama || r.test_kode} belum punya kode LOINC`);
    } else if (jenisKode(t.loinc_code) === "salah") {
      tambah(
        `loinc:${r.test_kode}`,
        `Kode LOINC tes ${r.test_nama || r.test_kode} (${teks(t.loinc_code)}) tidak valid`
      );
    }
  });

  praktisi.forEach((p) => {
    if (!p.staff_id) {
      tambah(`staff:${p.email}`, `Data staff untuk ${p.email} tidak ditemukan`);
      return;
    }
    if (!/^\d{16}$/.test(p.nik)) tambah(`nik:${p.email}`, `${p.peran} ${p.nama} belum punya NIK`);
    if (!p.ihs_practitioner_id) {
      tambah(`ihs:${p.email}`, `${p.peran} ${p.nama} belum punya IHS Practitioner ID`);
    }
  });

  return kurang;
}

/** Semua data satu order yang dibutuhkan untuk pratinjau, pengiriman, dan koreksi. */
export async function susunData(base44, order_id) {
  const svc = base44.asServiceRole;
  const aktif = { is_deleted: { $ne: true } };

  let order = null;
  try {
    order = await svc.entities.Order.get(order_id);
  } catch (err) {
    if (err?.status === 404) order = null;
    else throw err;
  }

  const pengaturan = await bacaPengaturan(base44);
  if (!order) return { order: null, pengaturan };

  const [itemsRes, specRes, hasilRes, patient, subRes, revRes] = await Promise.all([
    svc.entities.OrderItem.filter({ order_id, ...aktif }, { sort: "bagian", limit: 300 }),
    svc.entities.Specimen.filter({ order_id, ...aktif }, { sort: "created_date", limit: 50 }),
    svc.entities.Result.filter({ order_id, ...aktif }, { sort: "test_kode", limit: 300 }),
    order.patient_id
      ? svc.entities.Patient.get(order.patient_id).catch(() => null)
      : Promise.resolve(null),
    svc.entities.SatusehatSubmission.filter({ order_id, ...aktif }, { limit: 1 }),
    svc.entities.ResultRevision.filter({ order_id, ...aktif }, { sort: "-waktu", limit: 100 }),
  ]);

  const items = daftar(itemsRes);
  const specimens = daftar(specRes);
  const hasil = daftar(hasilRes);
  const submission = daftar(subRes)[0] || null;
  const revisi = daftar(revRes);

  const kodeTes = [...new Set([...items, ...hasil].map((r) => teks(r.test_kode)).filter(Boolean))];
  const tests = kodeTes.length
    ? daftar(await svc.entities.Test.filter({ kode: { $in: kodeTes }, ...aktif }, { limit: 300 }))
    : [];
  const petaTes = new Map(tests.map((t) => [teks(t.kode).toUpperCase(), t]));

  const emails = [
    ...new Set(
      hasil.flatMap((r) => [teks(r.pemeriksa_email), teks(r.validator_email)]).filter(Boolean)
    ),
  ];
  const staff = emails.length
    ? daftar(
        await svc.entities.Staff.filter({ user_email: { $in: emails }, ...aktif }, { limit: 100 })
      )
    : [];
  const petaStaff = new Map(staff.map((s) => [teks(s.user_email).toLowerCase(), s]));
  const { praktisi, petaPraktisi } = susunPraktisi(hasil, petaStaff);

  const dokterStaff = order.dokter_pj_staff_id
    ? await svc.entities.Staff.get(order.dokter_pj_staff_id).catch(() => null)
    : null;
  const dokterPj = dataDokterPj(dokterStaff);

  const kurang = hitungKekurangan({
    order,
    items,
    specimens,
    hasil,
    patient,
    petaTes,
    praktisi,
    dokterPj,
    pengaturan,
  });

  const waktuValidasi = hasil.map((r) => r.waktu_validasi).filter(Boolean).sort().pop() || null;
  const dasarRevisi = teks(submission?.waktu_koreksi_hasil) || teks(submission?.waktu);
  const revisiBaru = dasarRevisi ? revisi.filter((r) => teks(r.waktu) > dasarRevisi) : [];

  return {
    order,
    items,
    specimens,
    hasil,
    patient,
    petaTes,
    praktisi,
    petaPraktisi,
    dokterPj,
    pengaturan,
    kurang,
    submission,
    revisiBaru,
    waktuValidasi,
    perluKoreksi: submission?.status === "terkirim" && revisiBaru.length > 0,
  };
}

export function sistemId(resource, orgId) {
  return `http://sys-ids.kemkes.go.id/${resource}/${orgId}`;
}

export function susunContext(d, pengaturan, kred, encId) {
  return {
    order: d.order,
    items: d.items,
    specimens: d.specimens,
    hasil: d.hasil,
    patient: d.patient,
    petaTes: d.petaTes,
    praktisi: d.praktisi,
    petaPraktisi: d.petaPraktisi,
    dokterPj: d.dokterPj,
    waktuValidasi: d.waktuValidasi,
    pengaturan,
    orgId: kred.orgId,
    locationId: pengaturan.location_id,
    encId,
    namaLocation: pengaturan.location_nama,
  };
}

/** Diagnosis ICD-10 order sebagai Condition tersendiri (POST terpisah). */
export function bentukCondition(ctx, refEncounter) {
  const kode = teks(ctx.order.diagnosis_icd10_kode).toUpperCase();
  const display = teks(ctx.order.diagnosis_icd10_display);
  return {
    resourceType: "Condition",
    clinicalStatus: {
      coding: [
        {
          system: "http://terminology.hl7.org/CodeSystem/condition-clinical",
          code: "active",
          display: "Active",
        },
      ],
    },
    category: KATEGORI_DIAGNOSIS,
    code: {
      coding: kode
        ? [{ system: ICD10, code: kode, ...(display ? { display } : {}) }]
        : [],
      text: display || kode || "—",
    },
    subject: {
      reference: refPasien(ctx),
      display: ctx.patient?.nama || ctx.order.nama_pasien || undefined,
    },
    ...(refEncounter ? { encounter: { reference: refEncounter } } : {}),
  };
}

function refPasien(ctx) {
  const ihs = teks(ctx.patient?.ihs_patient_id);
  return ihs ? `Patient/${ihs}` : "Patient/<belum ada IHS>";
}

export function refPraktisi(ctx, email) {
  const p = ctx.petaPraktisi.get(teks(email).toLowerCase());
  if (p?.ihs_practitioner_id) return `Practitioner/${p.ihs_practitioner_id}`;
  return `Practitioner/<belum ada IHS${p?.nama ? `: ${p.nama}` : ""}>`;
}

/** Referensi Practitioner dokter penanggung jawab order. */
export function refDokterPj(ctx) {
  const d = ctx.dokterPj;
  if (d?.ihs_practitioner_id) return `Practitioner/${d.ihs_practitioner_id}`;
  return `Practitioner/<belum ada IHS${d?.nama ? `: ${d.nama}` : ""}>`;
}

function waktuMulai(ctx) {
  return (
    teks(ctx.order.tgl_permintaan) ||
    teks(ctx.specimens[0]?.waktu_ambil) ||
    teks(ctx.order.created_date) ||
    new Date().toISOString()
  );
}

/** ISO 8601 waktu Jakarta dengan offset +07:00 (format period SATUSEHAT). */
export function waktuWib(nilai) {
  const t = new Date(nilai);
  const d = Number.isNaN(t.getTime()) ? new Date() : t;
  const geser = new Date(d.getTime() + 7 * 3600 * 1000);
  const dua = (n) => String(n).padStart(2, "0");
  return (
    `${geser.getUTCFullYear()}-${dua(geser.getUTCMonth() + 1)}-${dua(geser.getUTCDate())}` +
    `T${dua(geser.getUTCHours())}:${dua(geser.getUTCMinutes())}:${dua(geser.getUTCSeconds())}+07:00`
  );
}

/**
 * Encounter rawat jalan sesuai Postman Kemenkes "01. Pelayanan - Rawat Jalan":
 * status arrived, kelas AMB, tanpa diagnosis. Diagnosis dikirim sebagai Condition terpisah.
 */
/** Bagian Encounter yang sama untuk POST (arrived) maupun PUT (finished). */
function kerangkaEncounter(ctx) {
  const { order, patient, orgId, locationId } = ctx;
  return {
    resourceType: "Encounter",
    identifier: [{ system: sistemId("encounter", orgId), value: teks(order.no_lab) }],
    class: {
      system: "http://terminology.hl7.org/CodeSystem/v3-ActCode",
      code: "AMB",
      display: "ambulatory",
    },
    subject: { reference: refPasien(ctx), display: patient?.nama || order.nama_pasien },
    participant: [
      {
        type: [
          {
            coding: [
              {
                system: "http://terminology.hl7.org/CodeSystem/v3-ParticipationType",
                code: "ATND",
                display: "attender",
              },
            ],
          },
        ],
        individual: {
          reference: refDokterPj(ctx),
          display: ctx.dokterPj?.nama || undefined,
        },
      },
    ],
    serviceProvider: { reference: `Organization/${orgId}` },
    ...(locationId
      ? {
          location: [
            {
              location: {
                reference: `Location/${locationId}`,
                display: ctx.namaLocation || undefined,
              },
            },
          ],
        }
      : {}),
  };
}

export function bentukEncounter(ctx) {
  const mulai = waktuWib(waktuMulai(ctx));
  return {
    ...kerangkaEncounter(ctx),
    status: "arrived",
    period: { start: mulai },
    statusHistory: [{ status: "arrived", period: { start: mulai } }],
  };
}

/**
 * Encounter finished sesuai Postman Kemenkes "01. Pelayanan - Rawat Jalan":
 * PUT /Encounter/{id} dengan resource lengkap, period dari waktu asli order,
 * diagnosis menunjuk Condition, dan statusHistory arrived → in-progress → finished.
 */
export function bentukEncounterSelesai(ctx, { encId, conditionId, datang, mulai, selesai }) {
  const kode = teks(ctx.order.diagnosis_icd10_kode).toUpperCase();
  const display = teks(ctx.order.diagnosis_icd10_display);
  const mulaiWib = waktuWib(mulai);
  const selesaiWib = waktuWib(selesai);
  return {
    ...kerangkaEncounter(ctx),
    id: encId,
    status: "finished",
    period: { start: waktuWib(datang), end: selesaiWib },
    diagnosis: conditionId
      ? [
          {
            condition: {
              reference: `Condition/${conditionId}`,
              display: display || kode || undefined,
            },
            use: {
              coding: [
                {
                  system: "http://terminology.hl7.org/CodeSystem/diagnosis-role",
                  code: "DD",
                  display: "Discharge diagnosis",
                },
              ],
            },
            rank: 1,
          },
        ]
      : undefined,
    statusHistory: [
      { status: "arrived", period: { start: waktuWib(datang), end: mulaiWib } },
      { status: "in-progress", period: { start: mulaiWib, end: selesaiWib } },
      { status: "finished", period: { start: selesaiWib, end: selesaiWib } },
    ],
  };
}

export function bentukServiceRequest(item, ctx, encId) {
  const t = ctx.petaTes.get(teks(item.test_kode).toUpperCase());
  const loinc = teks(t?.loinc_code);
  return {
    resourceType: "ServiceRequest",
    identifier: [{ system: sistemId("servicerequest", ctx.orgId), value: `sr-${item.id}` }],
    status: "active",
    intent: "order",
    category: KATEGORI_SR,
    code: {
      coding: loinc
        ? [
            {
              system: sistemKode(loinc),
              code: loinc,
              display: teks(t?.loinc_display) || item.test_nama,
            },
          ]
        : [],
      text: item.test_nama || item.test_kode,
    },
    subject: { reference: refPasien(ctx), display: ctx.patient?.nama || undefined },
    encounter: encId ? { reference: `Encounter/${encId}` } : undefined,
    requester: { reference: refDokterPj(ctx), display: ctx.dokterPj?.nama || undefined },
    performer: [
      { reference: refDokterPj(ctx), display: ctx.dokterPj?.nama || undefined },
    ],
    occurrenceDateTime: teks(ctx.order.tgl_permintaan) || undefined,
    note: ctx.order.diagnosis_klinis
      ? [{ text: `Diagnosis klinis: ${ctx.order.diagnosis_klinis}` }]
      : undefined,
  };
}

export function bentukSpecimen(s, ctx, idServiceRequest = []) {
  const coding = codingSpesimen(s, ctx);
  return {
    resourceType: "Specimen",
    identifier: [{ system: sistemId("specimen", ctx.orgId), value: `spec-${s.id}` }],
    status: "available",
    request: (idServiceRequest || []).map((id) => ({ reference: `ServiceRequest/${id}` })),
    type: coding.length
      ? { coding, text: s.jenis_spesimen }
      : { text: s.jenis_spesimen || "—" },
    subject: { reference: refPasien(ctx), display: ctx.patient?.nama || undefined },
    receivedTime: s.waktu_terima || undefined,
    collection: { collectedDateTime: s.waktu_ambil || undefined },
  };
}

export function bentukObservasi(r, ctx, encId, { srRef, specimenRef } = {}) {
  const t = ctx.petaTes.get(teks(r.test_kode).toUpperCase());
  const loinc = teks(t?.loinc_code);
  const kode = tafsir(r);
  const numerik = r.nilai_angka !== null && r.nilai_angka !== undefined;
  // Satuan UCUM terisi → valueQuantity & referenceRange memakai unit/system/code lengkap.
  // Tanpa satuan UCUM (mis. berat jenis urin) → valueString apa adanya dan referenceRange
  // hanya berisi text, karena SATUSEHAT menolak satuan "1"/"{SG}" maupun system kosong.
  const unit = teks(t?.ucum_unit) || undefined;
  const pakaiKuantitas = numerik && !!unit;
  const rentang = pakaiKuantitas ? rentangRujukan(r.teks_rujukan_dipakai) : null;
  const kuantitasNilai = pakaiKuantitas ? kuantitas(keUcum(r.nilai_angka, t), unit) : null;
  return {
    resourceType: "Observation",
    identifier: [{ system: sistemId("observation", ctx.orgId), value: `obs-${r.id}` }],
    status: "final",
    category: [
      {
        coding: [
          {
            system: "http://terminology.hl7.org/CodeSystem/observation-category",
            code: "laboratory",
            display: "Laboratory",
          },
        ],
      },
    ],
    code: {
      coding: loinc
        ? [
            {
              system: sistemKode(loinc),
              code: loinc,
              display: teks(t?.loinc_display) || r.test_nama,
            },
          ]
        : [],
      text: r.test_nama || r.test_kode,
    },
    subject: { reference: refPasien(ctx), display: ctx.patient?.nama || undefined },
    encounter: encId ? { reference: `Encounter/${encId}` } : undefined,
    basedOn: srRef ? [{ reference: srRef }] : undefined,
    specimen: specimenRef ? { reference: specimenRef } : undefined,
    effectiveDateTime: waktuJakarta(r.waktu_hasil) || waktuJakarta(r.waktu_validasi),
    issued: waktuJakarta(r.waktu_validasi),
    performer: [
      { reference: refDokterPj(ctx), display: ctx.dokterPj?.nama || undefined },
      { reference: `Organization/${ctx.orgId}` },
    ],
    ...(kuantitasNilai
      ? { valueQuantity: kuantitasNilai }
      : { valueString: nilaiSebagaiTeks(r, t) || undefined }),
    interpretation: kode
      ? [
          {
            coding: [
              {
                system: "http://terminology.hl7.org/CodeSystem/v3-ObservationInterpretation",
                code: kode,
              },
            ],
          },
        ]
      : undefined,
    referenceRange: teks(r.teks_rujukan_dipakai)
      ? [
          {
            ...(rentang
              ? {
                  low: kuantitas(keUcum(rentang.bawah, t), unit),
                  high: kuantitas(keUcum(rentang.atas, t), unit),
                }
              : {}),
            text: teks(r.teks_rujukan_dipakai),
          },
        ]
      : undefined,
    note: teks(r.catatan) ? [{ text: teks(r.catatan) }] : undefined,
  };
}

export function bentukDiagnosticReport(ctx, encId, { status, srRefs, obsRefs, specRefs }) {
  const waktuHasil = ctx.hasil.map((r) => r.waktu_hasil).filter(Boolean).sort().pop();
  const waktuValidasi = ctx.waktuValidasi || waktuHasil;
  return {
    resourceType: "DiagnosticReport",
    identifier: [
      { system: `${sistemId("diagnostic", ctx.orgId)}/lab`, value: `dr-${ctx.order.id}` },
    ],
    status: status || "final",
    category: KATEGORI_LAB,
    code: {
      coding: [{ system: "http://loinc.org", code: "11502-2", display: "Laboratory report" }],
      text: `Laporan hasil ${ctx.order.no_lab}`,
    },
    subject: { reference: refPasien(ctx), display: ctx.patient?.nama || undefined },
    encounter: encId ? { reference: `Encounter/${encId}` } : undefined,
    effectiveDateTime: waktuJakarta(waktuHasil) || waktuJakarta(waktuValidasi),
    issued: waktuJakarta(waktuValidasi) || waktuJakarta(new Date().toISOString()),
    performer: [
      { reference: refDokterPj(ctx), display: ctx.dokterPj?.nama || undefined },
      { reference: `Organization/${ctx.orgId}` },
    ],
    specimen: specRefs,
    basedOn: srRefs,
    result: obsRefs,
  };
}

export function tipeDariKunci(kunci) {
  if (kunci.startsWith("cond-")) return "Condition";
  if (kunci.startsWith("enc-")) return "Encounter";
  if (kunci.startsWith("sr-")) return "ServiceRequest";
  if (kunci.startsWith("spec-")) return "Specimen";
  if (kunci.startsWith("obs-")) return "Observation";
  return "DiagnosticReport";
}

export function hasilBerNilai(hasil) {
  return hasil.filter(
    (r) => (r.nilai_angka !== null && r.nilai_angka !== undefined) || teks(r.nilai_teks)
  );
}