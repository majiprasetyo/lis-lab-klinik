// Pembaca .xlsx ringan (lembar pertama saja, nilai sel sebagai teks) tanpa pustaka tambahan.
// .xlsx = ZIP berisi XML; pemekaran memakai DecompressionStream bawaan browser / Node 22.

const ENTITAS = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function lepasEntitas(s) {
  if (!s.includes("&")) return s;
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (asli, k) => {
    if (k[0] !== "#") return ENTITAS[k] ?? asli;
    return String.fromCodePoint(/^#x/i.test(k) ? parseInt(k.slice(2), 16) : Number(k.slice(1)));
  });
}

function teksT(xml) {
  let out = "";
  for (const m of xml.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)) out += m[1];
  return lepasEntitas(out);
}

function daftarBerkas(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let akhir = bytes.length - 22;
  while (akhir >= 0 && dv.getUint32(akhir, true) !== 0x06054b50) akhir -= 1;
  if (akhir < 0) throw new Error("Berkas bukan .xlsx yang valid.");
  const jumlah = dv.getUint16(akhir + 10, true);
  let p = dv.getUint32(akhir + 16, true);
  const peta = new Map();
  for (let i = 0; i < jumlah; i += 1) {
    const panjangNama = dv.getUint16(p + 28, true);
    const nama = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + panjangNama));
    peta.set(nama, {
      metode: dv.getUint16(p + 10, true),
      ukuran: dv.getUint32(p + 20, true),
      lokal: dv.getUint32(p + 42, true),
    });
    p += 46 + panjangNama + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
  }
  return {
    ada: (nama) => peta.has(nama),
    async teks(nama) {
      const f = peta.get(nama);
      const mulai =
        f.lokal + 30 + dv.getUint16(f.lokal + 26, true) + dv.getUint16(f.lokal + 28, true);
      const isi = bytes.subarray(mulai, mulai + f.ukuran);
      if (f.metode === 0) return new TextDecoder().decode(isi);
      if (f.metode !== 8) throw new Error("Kompresi berkas .xlsx tidak didukung.");
      const alir = new Blob([isi]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return new Response(alir).text();
    },
  };
}

function nomorKolom(ref) {
  let n = 0;
  for (const c of ref) {
    if (c < "A" || c > "Z") break;
    n = n * 26 + c.charCodeAt(0) - 64;
  }
  return n - 1;
}

/** @param {ArrayBuffer|Uint8Array} data  @returns {Promise<string[][]>} baris → sel (teks, "" bila kosong) */
export async function bacaXlsx(data) {
  const zip = daftarBerkas(data instanceof Uint8Array ? data : new Uint8Array(data));
  const lembar = "xl/worksheets/sheet1.xml";
  if (!zip.ada(lembar)) throw new Error("Lembar data tidak ditemukan di berkas .xlsx.");

  const bersama = [];
  if (zip.ada("xl/sharedStrings.xml")) {
    const xml = await zip.teks("xl/sharedStrings.xml");
    for (const m of xml.matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)) bersama.push(teksT(m[1] || ""));
  }

  const xml = await zip.teks(lembar);
  const baris = [];
  for (const r of xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const sel = [];
    for (const c of (r[1] || "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const isi = c[2];
      if (!isi) continue;
      const kolom = nomorKolom(/\br="([A-Z]+)/.exec(c[1])?.[1] || "");
      const tipe = /\bt="(\w+)"/.exec(c[1])?.[1];
      const v = /<v(?:\s[^>]*)?>([^<]*)<\/v>/.exec(isi)?.[1];
      let nilai = "";
      if (tipe === "s") nilai = bersama[Number(v)] ?? "";
      else if (tipe === "inlineStr") nilai = teksT(isi);
      else nilai = lepasEntitas(v ?? "");
      if (kolom >= 0) sel[kolom] = nilai;
    }
    baris.push(Array.from(sel, (x) => x ?? ""));
  }
  return baris;
}
