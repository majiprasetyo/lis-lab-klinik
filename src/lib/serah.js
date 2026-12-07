// Konstanta serah hasil — dipakai klien maupun server.
export const IDENTITAS_SERAH = ["nama", "tgl_lahir", "no_registrasi", "nik"];

export const LABEL_IDENTITAS = {
  nama: "Nama pasien",
  tgl_lahir: "Tanggal lahir",
  no_registrasi: "No. registrasi / No. Lab",
  nik: "NIK",
};

export const HUBUNGAN_SERAH = [
  { value: "pasien_sendiri", label: "Pasien sendiri" },
  { value: "keluarga", label: "Keluarga" },
  { value: "pengirim", label: "Pengirim" },
  { value: "instansi", label: "Instansi" },
];

export const MEDIA_SERAH = [
  { value: "cetak_langsung", label: "Cetak langsung" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "Email" },
  { value: "kurir", label: "Kurir" },
];

export function labelHubungan(v) {
  return HUBUNGAN_SERAH.find((h) => h.value === v)?.label || "—";
}

export function labelMediaSerah(v) {
  return MEDIA_SERAH.find((m) => m.value === v)?.label || "—";
}