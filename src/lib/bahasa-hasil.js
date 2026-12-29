// Bahasa lembar hasil laboratorium: Indonesia, English, atau dua bahasa (bilingual).
// Versi English adalah terjemahan dokumen yang sama (No. Lab, validator, QR sama) — bukan hasil baru.

export const BAHASA_HASIL = [
  ["id", "Indonesia"],
  ["en", "English"],
  ["dua", "Dua bahasa"],
];

const LABEL = {
  judul: ["HASIL PEMERIKSAAN LABORATORIUM", "LABORATORY TEST RESULT"],
  judul_sementara: ["HASIL SEMENTARA PEMERIKSAAN LABORATORIUM", "INTERIM LABORATORY REPORT"],
  banner_sementara: [
    "HASIL SEMENTARA — sebagian pemeriksaan masih dalam proses. Hasil akhir akan diterbitkan setelah seluruh pemeriksaan divalidasi.",
    "INTERIM REPORT — some tests are still in progress. The final report will be issued once all tests are validated.",
  ],
  dalam_proses: ["Dalam proses", "In progress"],
  menggantikan: [
    "Hasil akhir ini menggantikan hasil sementara tanggal",
    "This final report supersedes the interim report dated",
  ],
  no_laboratorium: ["No. Laboratorium", "Laboratory No."],
  cetak_ke: ["Cetak ke-", "Print no. "],
  nama_pasien: ["Nama pasien", "Patient name"],
  no_lab: ["No. Lab", "Lab No."],
  no_rm: ["No. RM", "Medical record no."],
  tgl_lahir: ["Tgl lahir / usia", "Date of birth / age"],
  nik: ["NIK", "National ID (NIK)"],
  jenis_kelamin: ["Jenis kelamin", "Sex"],
  alamat: ["Alamat", "Address"],
  permintaan: ["Permintaan", "Requested by"],
  dokter_pengirim: ["Dokter pengirim", "Referring physician"],
  asal_instansi: ["Asal instansi", "Referring institution"],
  pemeriksaan: ["Pemeriksaan", "Test"],
  hasil: ["Hasil", "Result"],
  satuan: ["Satuan", "Unit"],
  flag: ["Flag", "Flag"],
  rujukan: ["Nilai rujukan", "Reference range"],
  metode: ["Metode", "Method"],
  revisi: ["Revisi ke-", "Revision "],
  spesimen: ["Spesimen", "Specimen"],
  diambil: ["Diambil", "Collected"],
  kondisi: ["Kondisi", "Condition"],
  baik: ["Baik", "Good"],
  tidak_baik: ["Tidak baik", "Not good"],
  divalidasi: ["Hasil divalidasi", "Validated"],
  lab_pemeriksa: ["Laboratorium pemeriksa", "Testing laboratory"],
  lab_rujukan: ["Laboratorium rujukan", "Referral laboratory"],
  catatan: ["Catatan", "Note"],
  pemeriksa: ["Pemeriksa", "Examiner"],
  verifikator: ["Verifikator", "Verifier"],
  validator: ["Validator", "Validator"],
  sah: [
    "Dokumen ini sah bila terverifikasi di sistem.",
    "This document is valid when verified in the system.",
  ],
  pindai: ["Pindai QR atau buka", "Scan the QR code or open"],
  kode: ["Kode", "Code"],
  dicetak_oleh: ["Dicetak oleh", "Printed by"],
  qr: ["QR verifikasi", "Verification QR"],
  versi_en: ["", "English version of the original laboratory report"],
  laki: ["Laki-laki", "Male"],
  perempuan: ["Perempuan", "Female"],
  lain: ["Lain-lain", "Others"],
  catatan_aps: [
    "",
    "Self-requested examination (no physician's referral). Please consult the results with a physician.",
  ],
};

/** Teks label sesuai bahasa: "dua" → "Indonesia / English". */
export function teks(kunci, bahasa = "id") {
  const [id, en] = LABEL[kunci] || [kunci, kunci];
  if (bahasa === "en") return en || id;
  if (bahasa === "dua") return en && en !== id ? (id ? `${id} / ${en}` : en) : id;
  return id;
}

/** Pasangan [Indonesia, English] sebuah label. */
export function pasangan(kunci) {
  return LABEL[kunci] || [kunci, kunci];
}

/** Gabung teks Indonesia & English untuk mode dua bahasa (tanpa duplikat). */
export function gabungDua(id, en, bahasa) {
  if (bahasa === "en") return en || id;
  if (bahasa === "dua") return en && en !== id ? `${id} / ${en}` : id;
  return id;
}

const rapi = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

// Nama pemeriksaan umum. Kunci = nama Indonesia dirapikan (huruf/angka saja).
const KAMUS_TES = Object.fromEntries(
  [
    ["Hemoglobin", "Hemoglobin"],
    ["Leukosit", "Leukocytes (WBC)"],
    ["Eritrosit", "Erythrocytes (RBC)"],
    ["Hematokrit", "Hematocrit"],
    ["Trombosit", "Platelets"],
    ["Laju endap darah", "Erythrocyte sedimentation rate"],
    ["LED", "Erythrocyte sedimentation rate"],
    ["Hitung jenis", "Differential count"],
    ["Basofil", "Basophils"],
    ["Eosinofil", "Eosinophils"],
    ["Neutrofil batang", "Band neutrophils"],
    ["Neutrofil segmen", "Segmented neutrophils"],
    ["Neutrofil", "Neutrophils"],
    ["Limfosit", "Lymphocytes"],
    ["Monosit", "Monocytes"],
    ["Darah rutin", "Complete blood count"],
    ["Darah lengkap", "Complete blood count"],
    ["Golongan darah", "Blood group"],
    ["Golongan darah ABO", "ABO blood group"],
    ["Rhesus", "Rhesus factor"],
    ["Masa perdarahan", "Bleeding time"],
    ["Masa pembekuan", "Clotting time"],
    ["Glukosa sewaktu", "Random blood glucose"],
    ["Gula darah sewaktu", "Random blood glucose"],
    ["Glukosa puasa", "Fasting blood glucose"],
    ["Gula darah puasa", "Fasting blood glucose"],
    ["Glukosa 2 jam PP", "2-hour postprandial glucose"],
    ["Glukosa 2 jam post prandial", "2-hour postprandial glucose"],
    ["Gula darah 2 jam PP", "2-hour postprandial glucose"],
    ["HbA1c", "HbA1c"],
    ["Kolesterol total", "Total cholesterol"],
    ["Kolesterol HDL", "HDL cholesterol"],
    ["Kolesterol LDL", "LDL cholesterol"],
    ["HDL", "HDL cholesterol"],
    ["LDL", "LDL cholesterol"],
    ["Trigliserida", "Triglycerides"],
    ["Asam urat", "Uric acid"],
    ["Ureum", "Urea"],
    ["Kreatinin", "Creatinine"],
    ["SGOT", "AST (SGOT)"],
    ["SGPT", "ALT (SGPT)"],
    ["Bilirubin total", "Total bilirubin"],
    ["Bilirubin direk", "Direct bilirubin"],
    ["Albumin", "Albumin"],
    ["Protein total", "Total protein"],
    ["Urin rutin", "Urinalysis"],
    ["Urinalisis", "Urinalysis"],
    ["Warna", "Color"],
    ["Kejernihan", "Clarity"],
    ["Berat jenis", "Specific gravity"],
    ["pH", "pH"],
    ["Protein", "Protein"],
    ["Glukosa", "Glucose"],
    ["Keton", "Ketones"],
    ["Bilirubin", "Bilirubin"],
    ["Urobilinogen", "Urobilinogen"],
    ["Nitrit", "Nitrite"],
    ["Darah", "Blood"],
    ["Leukosit esterase", "Leukocyte esterase"],
    ["Sedimen", "Sediment"],
    ["Silinder", "Casts"],
    ["Kristal", "Crystals"],
    ["Epitel", "Epithelial cells"],
    ["Bakteri", "Bacteria"],
    ["Jamur", "Yeast"],
    ["Tes kehamilan", "Pregnancy test"],
    ["Plano test", "Pregnancy test"],
    ["Feses rutin", "Stool examination"],
    ["HBsAg", "HBsAg"],
    ["Anti HIV", "Anti-HIV"],
    ["Anti-HIV", "Anti-HIV"],
    ["Sifilis", "Syphilis"],
    ["Widal", "Widal test"],
    ["BTA", "Acid-fast bacilli (AFB)"],
    ["BTA sputum", "Sputum acid-fast bacilli (AFB)"],
    ["Malaria", "Malaria"],
    ["NS1", "Dengue NS1 antigen"],
    ["Amfetamin", "Amphetamine"],
    ["Metamfetamin", "Methamphetamine"],
    ["Morfin", "Morphine"],
    ["Ganja", "Cannabis (THC)"],
    ["Ganja / THC", "Cannabis (THC)"],
    ["Ganja (THC)", "Cannabis (THC)"],
    ["Morfin (MOP)", "Morphine (MOP)"],
    ["Amfetamin (AMP)", "Amphetamine (AMP)"],
    ["Metamfetamin (MET)", "Methamphetamine (MET)"],
    ["Kokain", "Cocaine"],
    ["Benzodiazepin", "Benzodiazepines"],
    ["Tinggi badan", "Height"],
    ["Berat badan", "Weight"],
    ["Tekanan darah", "Blood pressure"],
    ["Nadi", "Pulse"],
    ["Suhu tubuh", "Body temperature"],
    ["Pemeriksaan fisik umum", "General physical examination"],
    ["Visus mata kanan", "Visual acuity, right eye"],
    ["Visus mata kiri", "Visual acuity, left eye"],
    ["Tes pendengaran", "Hearing test"],
    ["Pemeriksaan THT", "ENT examination"],
    ["Pemeriksaan gigi & mulut", "Dental & oral examination"],
    ["Tes buta warna", "Color vision test"],
  ].map(([id, en]) => [rapi(id), en])
);

/** Ganti kata Indonesia umum di dalam nama tes, mis. "Glukosa (urin)" → "Glucose (urine)". */
const KATA_TES = [
  [/\burin\b/gi, "urine"],
  [/\bdarah\b/gi, "blood"],
  [/\bserum\b/gi, "serum"],
  [/\bfeses\b/gi, "stool"],
  [/\bdahak\b/gi, "sputum"],
  [/\bplat\b/gi, "plates"],
  [/\bkanan\b/gi, "right"],
  [/\bkiri\b/gi, "left"],
];

/** Nama pemeriksaan English: master → kamus → LOINC → nama Indonesia. */
export function namaTesEn(it) {
  if (String(it?.nama_en || "").trim()) return it.nama_en.trim();
  const nama = String(it?.test_nama || "");
  const kataTes = (t) => KATA_TES.reduce((x, [pola, ganti]) => x.replace(pola, ganti), t);
  if (KAMUS_TES[rapi(nama)]) return KAMUS_TES[rapi(nama)];
  // Nama dengan keterangan di kurung/kode di belakang: terjemahkan bagian depan, sisanya
  // dipertahankan (kata umum ikut diterjemahkan), mis. "Glukosa (urin)" → "Glucose (urine)".
  const m = /^(.*?)(\s*[([].*|\s+R\d+.*)$/.exec(nama);
  if (m && KAMUS_TES[rapi(m[1])]) return `${KAMUS_TES[rapi(m[1])]}${kataTes(m[2])}`;
  if (String(it?.loinc_display || "").trim()) return it.loinc_display.trim();
  return kataTes(nama);
}

const BAGIAN_EN = {
  Hematologi: "Hematology",
  "Kimia Klinik": "Clinical Chemistry",
  Urinalisis: "Urinalysis",
  Urinalisa: "Urinalysis",
  Feses: "Stool",
  Imunoserologi: "Immunoserology",
  Imunologi: "Immunology",
  Molekuler: "Molecular",
  Mikrobiologi: "Microbiology",
  Toksikologi: "Toxicology",
  "Pemeriksaan Umum": "General Examination",
  "Lain-lain": "Others",
};

export function bagianEn(nama) {
  return BAGIAN_EN[nama] || nama;
}

// Kata/frasa hasil & rujukan kualitatif. Urutan penting: frasa panjang lebih dulu.
const KATA_HASIL = [
  [/\bnon[\s-]?reaktif\b/gi, "non-reactive"],
  [/\breaktif\b/gi, "reactive"],
  [/\btidak\s+ditemukan\b/gi, "not found"],
  [/\bditemukan\b/gi, "found"],
  [/\btidak\s+terdeteksi\b/gi, "not detected"],
  [/\bterdeteksi\b/gi, "detected"],
  [/\bnegatif\b/gi, "negative"],
  [/\bpositif\b/gi, "positive"],
  [/\bdalam\s+batas\s+normal\b/gi, "within normal limits"],
  [/\btidak\s+normal\b/gi, "abnormal"],
  [/\btidak\s+buta\s+warna\b/gi, "not color blind"],
  [/\bbuta\s+warna\s+parsial\b/gi, "partial color blindness"],
  [/\bbuta\s+warna\s+total\b/gi, "total color blindness"],
  [/\bbuta\s+warna\b/gi, "color blind"],
  [/\bgangguan\s+telinga\s+kanan\b/gi, "impaired, right ear"],
  [/\bgangguan\s+telinga\s+kiri\b/gi, "impaired, left ear"],
  [/\bgangguan\s+kedua\s+telinga\b/gi, "impaired, both ears"],
  [/\bkaries\b/gi, "dental caries"],
  [/\bkuning\s+muda\b/gi, "light yellow"],
  [/\bkuning\s+tua\b/gi, "dark yellow"],
  [/\bkuning\b/gi, "yellow"],
  [/\bmerah\b/gi, "red"],
  [/\bcoklat\b/gi, "brown"],
  [/\bjernih\b/gi, "clear"],
  [/\bagak\s+keruh\b/gi, "slightly cloudy"],
  [/\bkeruh\b/gi, "cloudy"],
  [/\blembek\b/gi, "soft"],
  [/\bcair\b/gi, "liquid"],
  [/\bkeras\b/gi, "hard"],
  [/\blaki-laki\b/gi, "male"],
  [/\bperempuan\b/gi, "female"],
  [/\bdewasa\b/gi, "adult"],
  [/\banak\b/gi, "child"],
  [/\bbayi\b/gi, "infant"],
  [/\btahun\b/gi, "years"],
  [/\bbulan\b/gi, "months"],
  [/\bhari\b/gi, "days"],
  [/\bsampai\b/gi, "to"],
  [/\bdan\b/gi, "and"],
  [/\batau\b/gi, "or"],
  [/^normal$/i, "normal"],
  [/\b(\d+),(\d+)\b/g, "$1.$2"],
];

/** Terjemahkan teks hasil/rujukan kualitatif; angka dan satuan dibiarkan. */
export function teksEn(nilai) {
  const s = String(nilai ?? "");
  if (!s || s === "—") return s;
  const hasil = KATA_HASIL.reduce((t, [pola, ganti]) => t.replace(pola, ganti), s);
  if (hasil === s) return s;
  // Ikuti gaya huruf aslinya: "NEGATIF" → "NEGATIVE", "Negatif" → "Negative".
  if (/[A-Z]/.test(s) && s === s.toUpperCase()) return hasil.toUpperCase();
  return /^[A-Z]/.test(s) ? hasil.charAt(0).toUpperCase() + hasil.slice(1) : hasil;
}

/** Nilai sesuai bahasa: "dua" → "Negatif / Negative" (bila berbeda). */
export function nilaiBahasa(nilai, bahasa) {
  if (bahasa === "id" || !nilai) return nilai;
  return gabungDua(nilai, teksEn(nilai), bahasa);
}

const SPESIMEN_EN = [
  [/darah\s+vena/gi, "Venous blood"],
  [/darah\s+kapiler/gi, "Capillary blood"],
  [/darah\s+edta/gi, "EDTA blood"],
  [/darah/gi, "Blood"],
  [/urin/gi, "Urine"],
  [/feses/gi, "Stool"],
  [/dahak|sputum/gi, "Sputum"],
  [/apus|usap/gi, "Swab"],
  [/kerokan\s+kulit/gi, "Skin scraping"],
  [/tanpa\s+spesimen\s*\(pemeriksaan\s+langsung\)/gi, "No specimen (direct examination)"],
  [/pemeriksaan\s+langsung/gi, "Direct examination"],
];

export function spesimenEn(jenis) {
  return SPESIMEN_EN.reduce((t, [pola, ganti]) => t.replace(pola, ganti), String(jenis || ""));
}

/** "26 th 9 bl 3 hr" → "26 y 9 m 3 d". */
export function usiaEn(usia) {
  return String(usia || "")
    .replace(/\bth\b|\btahun\b/g, "y")
    .replace(/\bbl\b|\bbulan\b/g, "m")
    .replace(/\bhr\b|\bhari\b/g, "d");
}

const METODE_EN = [
  [/imunokromatografi/gi, "immunochromatography"],
  [/spektrofotometri/gi, "spectrophotometry"],
  [/fotometri/gi, "photometry"],
  [/mikroskopis/gi, "microscopy"],
  [/makroskopis/gi, "macroscopic"],
  [/aglutinasi/gi, "agglutination"],
  [/carik\s+celup/gi, "dipstick"],
  [/hitung\s+otomatis/gi, "automated count"],
  [/enzimatik/gi, "enzymatic"],
  [/elektroda/gi, "electrode"],
  [/kolorimetri/gi, "colorimetry"],
  [/pewarnaan/gi, "staining"],
  [/tes\s+cepat/gi, "rapid test"],
  [/tes\s+bisik/gi, "whisper test"],
  [/garpu\s+tala/gi, "tuning fork"],
];

/** Nama metode English, mis. "Imunokromatografi (rapid test)" → "Immunochromatography (rapid test)". */
export function metodeEn(metode) {
  const s = String(metode || "");
  const t = METODE_EN.reduce((x, [pola, ganti]) => x.replace(pola, ganti), s);
  return t === s ? s : t.charAt(0).toUpperCase() + t.slice(1);
}

const MEDIA_EN = { telepon: "telephone", langsung: "in person", whatsapp: "WhatsApp" };

export function mediaEn(v) {
  return MEDIA_EN[v] || v || "—";
}
