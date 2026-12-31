// Membaca backup database e-Labkesda dari Infokes (.sql.gz hasil dekripsi, satu berkas per tahun)
// menjadi daftar order berbentuk sama dengan bacaLaporan() di riwayat-lama.js.
// Isi berkas hanya diurai sebagai teks di browser; perintah SQL di dalamnya tidak pernah dijalankan.
import { lahirLama, nikLama, waktuLama } from "@/lib/riwayat-lama";
import { rapikanNama } from "@/lib/pasien";

const TABEL = ["patient_info", "pelayanan_non_ranap", "pemeriksaan_laboratorium"];
const LEPAS = { n: "\n", r: "\r", t: "\t", 0: "\0", b: "\b", Z: "\x1a" };

/** Isi berkas .sql / .sql.gz sebagai teks. */
export async function bacaSql(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return new TextDecoder().decode(bytes);
  const alir = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  try {
    return await new Response(alir).text();
  } catch {
    throw new Error("berkas .gz rusak atau terpotong. Unduh dan dekripsi ulang.");
  }
}

/** Satu nilai SQL mulai posisi i. Teks memakai '...' atau "..." (bila isinya mengandung petik satu). */
function nilai(s, i) {
  const q = s[i];
  if (q !== "'" && q !== '"') {
    let j = i;
    while (j < s.length && s[j] !== "," && s[j] !== ")") j += 1;
    const v = s.slice(i, j).trim();
    return [v.toUpperCase() === "NULL" ? "" : v, j];
  }
  let out = "";
  let j = i + 1;
  for (;;) {
    if (j >= s.length) throw new Error("berkas backup terpotong. Unduh dan dekripsi ulang.");
    const c = s[j];
    if (c === "\\") {
      const k = s[j + 1];
      const hex = k === "x" ? 2 : k === "u" ? 4 : 0;
      const kode = hex ? s.slice(j + 2, j + 2 + hex) : "";
      if (hex && kode.length === hex && /^[0-9a-f]+$/i.test(kode)) {
        out += String.fromCharCode(parseInt(kode, 16));
        j += 2 + hex;
      } else {
        out += LEPAS[k] ?? k ?? "";
        j += 2;
      }
    } else if (c === q) {
      if (s[j + 1] !== q) return [out, j + 1];
      out += q;
      j += 2;
    } else {
      out += c;
      j += 1;
    }
  }
}

/** @returns {Record<string, Record<string,string>[]>} baris per tabel yang dipakai */
export function uraiSql(s) {
  const isi = Object.fromEntries(TABEL.map((t) => [t, []]));
  const kolom = {};
  for (const t of TABEL) {
    const m = new RegExp(`CREATE TABLE IF NOT EXISTS \`?${t}\`? \\((.*?)\\) ENGINE`, "s").exec(s);
    if (!m) throw new Error(`bukan backup e-Labkesda dari Infokes (tabel ${t} tidak ada).`);
    kolom[t] = m[1].split(/,(?![^(]*\))/).map((k) => k.trim().split(/\s+/)[0].replaceAll("`", ""));
  }
  const cari = /^INSERT INTO `?(\w+)`? VALUES\s*/gm;
  for (let m = cari.exec(s); m; m = cari.exec(s)) {
    const t = m[1];
    if (!kolom[t]) continue;
    let i = cari.lastIndex;
    while (s[i] === "(") {
      const baris = [];
      do {
        i += 1;
        while (s[i] === " ") i += 1;
        const [v, j] = nilai(s, i);
        baris.push(v);
        i = j;
        while (s[i] === " ") i += 1;
      } while (s[i] === ",");
      if (s[i] !== ")" || baris.length !== kolom[t].length) {
        throw new Error(`Baris ${isi[t].length + 1} tabel ${t} tidak terbaca utuh.`);
      }
      isi[t].push(Object.fromEntries(kolom[t].map((k, n) => [k, baris[n]])));
      i += 1;
      while (/[\s,]/.test(s[i] || "")) i += 1;
    }
    cari.lastIndex = i;
  }
  return isi;
}

const teks = (v) => (String(v || "").trim() === "-" ? "" : String(v || "").trim());
/** "2026-01-02 07:40:07" (WIB) → ISO UTC lewat aturan yang sama dengan laporan .xlsx. */
const waktu = (v) => waktuLama(String(v).replace(/^(\d{4})-(\d{2})-(\d{2})/, "$3-$2-$1"));
const lahir = (v) => lahirLama(String(v).slice(0, 10).replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3-$2-$1"));

const HITUNG_JENIS = /^h?itung jenis/i;
const SUB_JUDUL = /^(h?itung jenis|makroskopis|mikroskopis)/i;
const ISI_HITUNG_JENIS = /^(basofil|eosinofil|neutrofil|netrofil|limfosit|monosit)/i;
// Pemeriksaan bertarif 0 yang berdiri sendiri, bukan bagian dari pemeriksaan sebelumnya.
const MANDIRI = /^(dengue igg|chikungunya|cross check malaria|mikro albumin|radiologi)/i;

const indukSendiri = (r) => Number(r.Tarif) > 0 || MANDIRI.test(r.Nama_Pemeriksaan);

/**
 * Backup tidak menyimpan induk pemeriksaan, tetapi barisnya berurutan: induk (bertarif) lalu isinya
 * (tarif 0). Induk tersering per kode dipakai bila baris induknya hilang dari suatu order.
 */
function indukTersering(perOrder) {
  const hitung = new Map();
  for (const baris of perOrder.values()) {
    let induk = "";
    for (const r of baris) {
      if (indukSendiri(r)) induk = r.Nama_Pemeriksaan;
      else {
        const h = hitung.get(r.Kode_Pemeriksaan) || hitung.set(r.Kode_Pemeriksaan, new Map()).get(r.Kode_Pemeriksaan);
        h.set(induk, (h.get(induk) || 0) + 1);
      }
    }
  }
  const hasil = new Map();
  for (const [kode, h] of hitung) {
    const total = [...h.values()].reduce((a, b) => a + b, 0);
    const [nama, n] = [...h].sort((a, b) => b[1] - a[1])[0];
    if (nama && total >= 20 && n / total >= 0.95) hasil.set(kode, nama);
  }
  return hasil;
}

function susunHasil(baris, tersering) {
  const bagian = [];
  const hasil = [];
  let induk = "";
  let sub = "";
  for (const r of baris) {
    const nama = r.Nama_Pemeriksaan;
    if (indukSendiri(r)) {
      induk = nama;
      sub = "";
    } else {
      induk = tersering.get(r.Kode_Pemeriksaan) || induk || nama;
      if (SUB_JUDUL.test(nama)) sub = nama;
      else if (HITUNG_JENIS.test(sub) && !ISI_HITUNG_JENIS.test(nama)) sub = "";
    }
    if (!bagian.includes(induk)) bagian.push(induk);
    const nilaiHasil = r.Diagnostic_Report.trim();
    if (!nilaiHasil) continue;
    hasil.push({
      bagian: induk,
      kelompok: sub,
      nama,
      nilai: nilaiHasil,
      abnormal: nilaiHasil.includes("*"),
      satuan: teks(r.Satuan),
      rujukan: teks(r.Nilai_Normal).replace(/\s*\n\s*/g, "; "),
    });
  }
  return { bagian, hasil };
}

/**
 * @param {ReturnType<typeof uraiSql>[]} berkas  semua tahun sekaligus: data pasien hanya ada di
 *   berkas tahun pertama kali pasien terdaftar.
 * @returns {{ orders: object[], dilewati: object[] }}
 */
export function bacaBackup(berkas) {
  const semua = (t) => berkas.flatMap((b) => b[t]);
  const pasien = new Map(semua("patient_info").map((p) => [p.EMR_No, p]));
  const kunjungan = new Map(semua("pelayanan_non_ranap").map((k) => [k.ID_Pendaftaran, k]));

  const perOrder = new Map();
  const terlihat = new Set();
  for (const r of semua("pemeriksaan_laboratorium")) {
    if (!r.Nama_Pemeriksaan) continue;
    // Beberapa baris tercatat dua kali persis sama; berkas yang sama juga bisa terpilih dua kali.
    const sidik = [r.ID_Pendaftaran, r.ID_Pemeriksaan_Laboratorium, r.Kode_Pemeriksaan, r.Diagnostic_Report].join("|");
    if (terlihat.has(sidik)) continue;
    terlihat.add(sidik);
    const kunci = `${r.ID_Pendaftaran}|${r.ID_Pemeriksaan_Laboratorium}`;
    if (!perOrder.has(kunci)) perOrder.set(kunci, []);
    perOrder.get(kunci).push(r);
  }

  const tersering = indukTersering(perOrder);
  const orders = new Map();
  const dilewati = new Map();
  for (const baris of perOrder.values()) {
    const { ID_Pendaftaran, EMR_No, Nama_Pasien, ID_Pemeriksaan_Laboratorium } = baris[0];
    const p = pasien.get(EMR_No);
    const k = kunjungan.get(ID_Pendaftaran);
    const alasan = !p
      ? "Data pasien ada di backup tahun lain; pilih berkas semua tahun sekaligus"
      : !k
        ? "Data kunjungan tidak ada di backup"
        : /^TES(T|TING)?\b/i.test(p.Patient_Name.trim())
          ? "Pasien uji coba"
          : "";
    if (alasan) {
      dilewati.set(EMR_No, { no_erm: EMR_No, nama: Nama_Pasien, alasan });
      continue;
    }
    const isi = susunHasil(baris, tersering);
    const tgl_order = waktu(k.Encounter_Date);
    const kunci = `${EMR_No}|${tgl_order}`;
    const ada = orders.get(kunci);
    if (ada) {
      ada.bagian = [...new Set([...ada.bagian, ...isi.bagian])];
      ada.hasil.push(...isi.hasil);
      continue;
    }
    orders.set(kunci, {
      no_erm: EMR_No,
      nama: rapikanNama(p.Patient_Name).trim(),
      nik: nikLama(p.NIK),
      tgl_lahir: lahir(p.Birth_Date),
      jenis_kelamin: ["L", "P"].includes(p.Gender) ? p.Gender : "",
      alamat: p.Address.trim(),
      kelurahan: p.Nama_Kelurahan.trim(),
      no_hp: p.No_HP,
      tgl_order,
      tgl_selesai: waktu(k.Period_End),
      umur: k.Umur_Tahun ? `${k.Umur_Tahun} th ${k.Umur_Bulan || 0} bl` : "",
      ruangan: teks(k.Nama_Location),
      penjamin: teks(k.Payment_Type),
      penanggung_jawab: teks(baris[0].Nama_Practitioner),
      pemeriksa: "",
      lab_id: ID_Pemeriksaan_Laboratorium.replace(/\D/g, ""),
      ...isi,
    });
  }
  return { orders: [...orders.values()], dilewati: [...dilewati.values()] };
}
