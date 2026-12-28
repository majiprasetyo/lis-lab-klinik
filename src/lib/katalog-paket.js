// Paket MCU & skrining dari Katalog Labkes Purwakarta (lihat katalog-paket.server.js).
// `isi` menunjuk paket (PK-…) atau tes yang sudah ada di master; nama dipakai bila kodenya berbeda.

export const GRUP_KATALOG = "MCU & Skrining";

const paket = (kode, nama) => ({ paket: kode, nama });
const tes = (kode, ...nama) => ({ tes: kode, nama });

const DARAH_LENGKAP = paket("PK-DL", "Darah Lengkap");
const URIN = paket("PK-UL", "Urin Lengkap");
const HIV = paket("PK-HIV", "Anti-HIV (R1/R2/R3)");
const GOLDA = tes("GOLDA", "Golongan Darah + Rh", "Golongan Darah");
const GDP = tes("GDP", "Glukosa Puasa", "Gula Darah Puasa");
const HBA1C = tes("HBA1C", "HbA1c");
const HBSAG = tes("HBSAG", "HBsAg");
const SIFILIS = tes("SIFILIS", "Syphilis Rapid", "Sifilis");
const LEMAK = [
  tes("CHOL", "Kolesterol Total"),
  tes("TG", "Trigliserida"),
  tes("HDL", "HDL"),
  tes("LDL", "LDL"),
];
const GINJAL = [
  tes("UREUM", "Ureum"),
  tes("KREA", "Kreatinin"),
  tes("AU", "Asam Urat"),
];
const HATI = [tes("SGOT", "SGOT/AST", "SGOT"), tes("SGPT", "SGPT/ALT", "SGPT")];

export const KATALOG_PAKET = [
  {
    kode: "MCU-DASAR",
    nama: "MCU Dasar",
    tarif: 197500,
    isi: [
      paket("PK-DR", "Darah Rutin"),
      GOLDA,
      tes("GDS", "Glukosa Sewaktu", "Gula Darah Sewaktu"),
      GINJAL[2],
      ...HATI,
      URIN,
    ],
  },
  {
    kode: "MCU-STANDAR",
    nama: "MCU Standar",
    tarif: 387500,
    isi: [DARAH_LENGKAP, GDP, ...LEMAK, ...GINJAL, ...HATI, URIN],
  },
  {
    kode: "MCU-LENGKAP",
    nama: "MCU Lengkap",
    tarif: 845000,
    isi: [
      DARAH_LENGKAP,
      GOLDA,
      GDP,
      HBA1C,
      ...LEMAK,
      tes("RO-THORAX", "Rontgen thorax", "Foto thorax"),
      tes("EKG", "EKG", "Elektrokardiogram"),
      ...GINJAL,
      ...HATI,
      URIN,
      HBSAG,
      HIV,
      SIFILIS,
    ],
  },
  {
    kode: "SKR-DBD",
    nama: "Skrining Demam Berdarah",
    tarif: 230500,
    isi: [DARAH_LENGKAP, paket("PK-DEN", "Anti-Dengue IgG/IgM/NS1")],
  },
  {
    kode: "SKR-TIFOID",
    nama: "Skrining Tifoid/Tipes",
    tarif: 110000,
    isi: [DARAH_LENGKAP, paket("PK-WIDAL", "Widal")],
  },
  {
    kode: "SKR-GINJAL",
    nama: "Skrining Ginjal Sehat",
    tarif: 135000,
    isi: [...GINJAL, URIN, tes("EGFR", "eGFR")],
  },
  { kode: "SKR-HEPAR", nama: "Skrining Hepar Sehat", tarif: 55000, isi: HATI },
  {
    kode: "SKR-ART",
    nama: "Skrining Asisten Rumah Tangga (ART)",
    tarif: 112000,
    isi: [HBSAG, tes("HCG", "Tes Kehamilan (HCG urin)", "Tes Kehamilan"), URIN],
  },
  { kode: "SKR-LEMAK", nama: "Skrining Lemak Darah", tarif: 125000, isi: LEMAK },
  {
    kode: "SKR-GULA",
    nama: "Skrining Penyakit Gula",
    tarif: 180000,
    isi: [GDP, tes("G2PP", "Glukosa 2 JPP", "Gula Darah 2 JPP"), HBA1C],
  },
  {
    kode: "SKR-BUMIL",
    nama: "Skrining Bumil",
    tarif: 290000,
    isi: [DARAH_LENGKAP, URIN, HBSAG, HIV, SIFILIS],
  },
];

/** Penunjang di MCU Lengkap yang bukan tes lab: dibuat bila belum ada, hanya dipesan lewat paket. */
export const TES_PENUNJANG = { "RO-THORAX": "Rontgen thorax", EKG: "EKG" };
