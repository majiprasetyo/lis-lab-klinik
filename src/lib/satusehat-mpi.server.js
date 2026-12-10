// Cek NIK pasien ke Master Patient Index (MPI) SATUSEHAT saat pendaftaran.
// Hanya membaca (GET Patient?identifier=…nik|…) sehingga aman di Production.
import {
  bacaPengaturan,
  fhirGet,
  kredensial,
  mintaToken,
  pesanFhir,
  teks,
} from "@/lib/satusehat-api.server";

const PERAN_BOLEH = ["admin", "pendaftaran"];
const UMUR_CACHE = 10 * 60 * 1000;
const cache = new Map();

/** Nama resmi dari resource Patient (MPI bisa menyamarkan sebagian huruf). */
function namaPatient(res) {
  const daftarNama = Array.isArray(res?.name) ? res.name : [];
  const n = daftarNama.find((x) => x?.use === "official") || daftarNama[0] || {};
  return (
    teks(n.text) ||
    []
      .concat(n.given || [], n.family || [])
      .map(teks)
      .join(" ")
      .trim()
  );
}

/**
 * Hasil: { status, ihs, nama, lingkungan, pesan }
 * status: ditemukan | tidak_ditemukan | ganda | gagal | nonaktif
 */
export async function cekNikSatusehat(base44, { nik } = {}) {
  const me = await base44.auth.me();
  if (!(me?.role === "admin" || PERAN_BOLEH.includes(me?.lab_role))) {
    throw Object.assign(new Error("Tidak berwenang mengecek NIK ke SATUSEHAT"), { status: 403 });
  }
  const angka = String(nik || "").replace(/\D/g, "");
  if (angka.length !== 16) throw new Error("NIK harus 16 digit.");

  const pengaturan = await bacaPengaturan(base44);
  const lingkungan = pengaturan.lingkungan;
  const dasar = { ihs: "", nama: "", lingkungan, pesan: "" };

  let kred;
  try {
    kred = kredensial(lingkungan);
  } catch {
    return { ...dasar, status: "nonaktif", pesan: "Integrasi SATUSEHAT belum diatur." };
  }

  const kunci = `${lingkungan}|${angka}`;
  const ada = cache.get(kunci);
  if (ada && ada.sampai > Date.now()) return ada.hasil;

  let r;
  try {
    const { token } = await mintaToken(pengaturan, kred);
    const identifier = encodeURIComponent(`https://fhir.kemkes.go.id/id/nik|${angka}`);
    r = await fhirGet(pengaturan, token, `Patient?identifier=${identifier}`);
  } catch (err) {
    return { ...dasar, status: "gagal", pesan: teks(err?.message) || "SATUSEHAT tidak merespons." };
  }
  if (!r.ok) return { ...dasar, status: "gagal", pesan: pesanFhir(r) };

  const entri = Array.isArray(r.data?.entry) ? r.data.entry : [];
  let hasil;
  if (!entri.length) hasil = { ...dasar, status: "tidak_ditemukan" };
  else if (entri.length > 1) {
    hasil = {
      ...dasar,
      status: "ganda",
      pesan: `Ditemukan ${entri.length} data untuk NIK ini di SATUSEHAT.`,
    };
  } else {
    const res = entri[0]?.resource || {};
    hasil = { ...dasar, status: "ditemukan", ihs: teks(res.id), nama: namaPatient(res) };
  }
  cache.set(kunci, { hasil, sampai: Date.now() + UMUR_CACHE });
  return hasil;
}
