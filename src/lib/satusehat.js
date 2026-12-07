/** Konstanta bersama integrasi SATUSEHAT (aman dipakai di browser). */
export const BAWAAN_SATUSEHAT = {
  sandbox: {
    auth_url: "https://api-satusehat-stg.dto.kemkes.go.id/oauth2/v1",
    fhir_url: "https://api-satusehat-stg.dto.kemkes.go.id/fhir-r4/v1",
  },
  production: {
    auth_url: "https://api-satusehat.kemkes.go.id/oauth2/v1",
    fhir_url: "https://api-satusehat.kemkes.go.id/fhir-r4/v1",
  },
};

export const LABEL_LINGKUNGAN = { sandbox: "Sandbox", production: "Production" };

export const LABEL_AKSI = { cek: "Cek", cari: "Cari", kirim: "Kirim", perbarui: "Perbarui" };

export const LABEL_STATUS_KIRIM = {
  terkirim: "Terkirim",
  sebagian: "Sebagian",
  gagal: "Gagal",
  dikoreksi: "Dikoreksi",
};

export const WARNA_STATUS_KIRIM = {
  terkirim: "green",
  sebagian: "yellow",
  gagal: "red",
  dikoreksi: "gray",
};