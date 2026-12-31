// Membaca "Laporan Harian - Pelayanan Laboratorium" (ekspor .xlsx e-Labkesda) menjadi
// daftar pasien beserta order & hasilnya. Satu order = satu baris bernomor, diikuti baris
// pemeriksaan bertingkat di kolom Pemeriksaan ("    ↳ DARAH RUTIN", "        ↳ Hemoglobin").
import { hpValid, normalisasiHp, rapikanNama, tanggalValid } from "@/lib/pasien";

const KOLOM = {
  tanggal: "Tanggal Order",
  nama: "Nama Pasien",
  lahir: "Tempat & Tgl Lahir",
  nik: "ID KTP/Paspor",
  alamat: "Alamat",
  kelurahan: "Kelurahan",
  erm: "No. eRM",
  jk: "Jenis Kelamin",
  umur: "Umur",
  hp: "No Telp/HP",
  ruangan: "Ruangan Pengirim",
  asuransi: "Asuransi",
  pj: "Penanggung Jawab",
  pemeriksa: "Pemeriksa",
  pemeriksaan: "Pemeriksaan",
  hasil: "Hasil",
  selesai: "Tanggal Selesai",
};

/** "02-01-2026 07:40:07" (WIB) → ISO UTC; "" bila tidak valid. */
export function waktuLama(v) {
  const m = /^(\d{2})-(\d{2})-(\d{4})\s+(\d{2}:\d{2}:\d{2})$/.exec(String(v || "").trim());
  if (!m) return "";
  const d = new Date(`${m[3]}-${m[2]}-${m[1]}T${m[4]}+07:00`);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

/** "PURWAKARTA, 17-01-1980" → "1980-01-17"; "" bila tidak ada tanggal yang sah. */
export function lahirLama(v) {
  const m = /(\d{2})-(\d{2})-(\d{4})\s*$/.exec(String(v || ""));
  const iso = m ? `${m[3]}-${m[2]}-${m[1]}` : "";
  return iso && Number(m[3]) >= 1900 && tanggalValid(iso) ? iso : "";
}

/** NIK 16 digit yang wajar; isian tersamar/asal seperti 3214000000000000 dianggap kosong. */
export function nikLama(v) {
  const d = String(v || "").replace(/\D/g, "");
  return d.length === 16 && !d.endsWith("000000") && !/^(\d)\1+$/.test(d) ? d : "";
}

export function kunciNama(v) {
  return rapikanNama(v)
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

function strip(v) {
  const s = String(v || "").trim();
  return s === "-" ? "" : s;
}

/** @param {string[][]} baris  isi lembar laporan */
export function bacaLaporan(baris) {
  const kepala = baris.findIndex((r) => r[0] === "No." && r.includes(KOLOM.pemeriksaan));
  if (kepala < 0) {
    throw new Error("Bukan Laporan Harian Pelayanan Laboratorium e-Labkesda (judul kolom tidak ditemukan).");
  }
  const idx = {};
  for (const [k, judul] of Object.entries(KOLOM)) {
    idx[k] = baris[kepala].indexOf(judul);
    if (idx[k] < 0) throw new Error(`Kolom "${judul}" tidak ada di berkas.`);
  }

  const orders = [];
  let order = null;
  let jalur = [];
  for (const r of baris.slice(kepala + 1)) {
    const s = (k) => String(r[idx[k]] ?? "");
    const teks = s("pemeriksaan");
    if (String(r[0] || "").trim()) {
      order = {
        no_erm: s("erm").trim(),
        nama: rapikanNama(s("nama")).trim(),
        nik: nikLama(s("nik")),
        tgl_lahir: lahirLama(s("lahir")),
        jenis_kelamin: { l: "L", p: "P" }[s("jk").trim().toLowerCase()[0]] || "",
        alamat: s("alamat").trim(),
        kelurahan: s("kelurahan").trim(),
        no_hp: s("hp"),
        tgl_order: waktuLama(s("tanggal")),
        tgl_selesai: waktuLama(s("selesai")),
        umur: s("umur").trim(),
        ruangan: strip(s("ruangan")),
        penjamin: strip(s("asuransi")),
        penanggung_jawab: strip(s("pj")),
        pemeriksa: strip(s("pemeriksa")),
        bagian: [],
        hasil: [],
      };
      orders.push(order);
    }
    if (!order || !teks.trim()) continue;
    const tingkat = Math.floor((teks.length - teks.trimStart().length) / 4);
    const nama = teks.replace("↳", "").trim();
    jalur = [...jalur.slice(0, tingkat), nama];
    if (tingkat === 0 && !order.bagian.includes(nama)) order.bagian.push(nama);
    const nilai = s("hasil").trim();
    if (nilai) {
      order.hasil.push({
        bagian: jalur[0],
        kelompok: jalur.slice(1, -1).join(" › "),
        nama,
        nilai,
        // e-Labkesda menandai hasil di luar rujukan dengan bintang.
        abnormal: nilai.includes("*"),
      });
    }
  }
  return orders;
}

/** Kelompokkan order (dari satu atau beberapa berkas) per pasien; identitas dari order terbaru. */
export function kelompokkanPasien(orders) {
  const peta = new Map();
  const dilewati = [];
  for (const o of [...orders].sort((a, b) => a.tgl_order.localeCompare(b.tgl_order))) {
    if (!o.no_erm || !o.tgl_order) {
      dilewati.push({ no_erm: o.no_erm, nama: o.nama, alasan: "No. eRM atau tanggal order kosong" });
      continue;
    }
    const p = peta.get(o.no_erm) || { no_erm: o.no_erm, orders: new Map() };
    const hp = normalisasiHp(o.no_hp);
    const alamat =
      o.kelurahan && !o.alamat.toUpperCase().includes(o.kelurahan.toUpperCase())
        ? [o.alamat, o.kelurahan].filter(Boolean).join(", ")
        : o.alamat;
    const isi = {
      nama: o.nama,
      nik: o.nik,
      tgl_lahir: o.tgl_lahir,
      jenis_kelamin: o.jenis_kelamin,
      alamat,
      no_hp: hpValid(hp) && !/0{6}/.test(hp) ? hp : "",
    };
    for (const [k, v] of Object.entries(isi)) if (v || !(k in p)) p[k] = v;
    // Order yang sama di dua berkas (periode tumpang tindih) cukup sekali.
    p.orders.set(o.tgl_order, {
      tgl_order: o.tgl_order,
      tgl_selesai: o.tgl_selesai,
      umur: o.umur,
      ruangan: o.ruangan,
      penjamin: o.penjamin,
      penanggung_jawab: o.penanggung_jawab,
      pemeriksa: o.pemeriksa,
      bagian: o.bagian,
      hasil: o.hasil,
      ...(o.lab_id ? { lab_id: o.lab_id } : {}),
    });
    peta.set(o.no_erm, p);
  }
  // Pasien ber-NIK lebih dulu, agar data tanpa NIK dengan nama & tanggal lahir sama bergabung ke sana.
  const pasien = [...peta.values()]
    .map((p) => ({ ...p, orders: [...p.orders.values()] }))
    .sort((a, b) => Number(!a.nik) - Number(!b.nik) || a.no_erm.localeCompare(b.no_erm));

  // Nama, tanggal lahir & kelamin sama tetapi No. eRM berbeda (aturan server: cocokkanPasien).
  const kembar = [];
  const pertama = new Map();
  for (const p of pasien) {
    if (!p.nama || !p.tgl_lahir) continue;
    const k = `${kunciNama(p.nama)}|${p.tgl_lahir}|${p.jenis_kelamin}`;
    const a = pertama.get(k);
    if (!a) pertama.set(k, p);
    else {
      kembar.push({
        no_erm: p.no_erm,
        nama: p.nama,
        keterangan:
          a.nik && p.nik
            ? `kembar dengan eRM ${a.no_erm}, NIK berbeda → didaftarkan terpisah`
            : `kembar dengan eRM ${a.no_erm} → riwayat digabung ke satu pasien`,
      });
    }
  }
  return { pasien, dilewati, kembar };
}
