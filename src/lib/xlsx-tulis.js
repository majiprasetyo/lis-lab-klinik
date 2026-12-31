// Penulis .xlsx ringan (satu lembar, semua sel teks kecuali angka) tanpa pustaka tambahan.
// Sel teks menjaga nomor HP tetap utuh, tidak berubah menjadi 6,28E+12 seperti pada CSV/.xls HTML.

const enc = new TextEncoder();

const TABEL_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let i = 0; i < 8; i += 1) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  return c >>> 0;
});

function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = TABEL_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** ZIP tanpa kompresi. */
function zip(berkas) {
  const bagian = [];
  const pusat = [];
  let posisi = 0;
  for (const [nama, teks] of berkas) {
    const n = enc.encode(nama);
    const isi = enc.encode(teks);
    const umum = new DataView(new ArrayBuffer(26));
    umum.setUint16(0, 20, true); // versi
    umum.setUint16(2, 0x0800, true); // nama UTF-8
    umum.setUint16(8, 0x21, true); // tanggal 1980-01-01
    umum.setUint32(10, crc32(isi), true);
    umum.setUint32(14, isi.length, true);
    umum.setUint32(18, isi.length, true);
    umum.setUint16(22, n.length, true);
    const u = new Uint8Array(umum.buffer);
    bagian.push(new Uint8Array([0x50, 0x4b, 3, 4]), u, n, isi);

    const ekor = new DataView(new ArrayBuffer(14));
    ekor.setUint32(10, posisi, true);
    pusat.push(new Uint8Array([0x50, 0x4b, 1, 2, 20, 0]), u, new Uint8Array(ekor.buffer), n);
    posisi += 30 + n.length + isi.length;
  }
  const ukuranPusat = pusat.reduce((s, b) => s + b.length, 0);
  const akhir = new DataView(new ArrayBuffer(22));
  akhir.setUint32(0, 0x06054b50, true);
  akhir.setUint16(8, berkas.length, true);
  akhir.setUint16(10, berkas.length, true);
  akhir.setUint32(12, ukuranPusat, true);
  akhir.setUint32(16, posisi, true);
  return [...bagian, ...pusat, new Uint8Array(akhir.buffer)];
}

const esc = (v) =>
  String(v ?? "")
    // Karakter kendali tidak sah di XML dan membuat Excel menolak berkasnya.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = "http://schemas.openxmlformats.org";

/**
 * @param {string} lembar nama lembar (maks. 31 karakter)
 * @param {{label: string, lebar?: number}[]} kolom maks. 26 kolom
 * @param {(string|number)[][]} baris
 * @returns {Blob}
 */
export function buatXlsx(lembar, kolom, baris) {
  const sel = (v, k, r, gaya = "") => {
    const ref = `${String.fromCharCode(65 + k)}${r}`;
    return typeof v === "number"
      ? `<c r="${ref}"${gaya}><v>${v}</v></c>`
      : `<c r="${ref}"${gaya} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  };
  const kepala = `<row r="1">${kolom.map((c, k) => sel(c.label, k, 1, ' s="1"')).join("")}</row>`;
  const isi = baris
    .map((b, i) => `<row r="${i + 2}">${b.map((v, k) => sel(v, k, i + 2)).join("")}</row>`)
    .join("");
  const lebar = kolom
    .map((c, k) => `<col min="${k + 1}" max="${k + 1}" width="${c.lebar || 16}" customWidth="1"/>`)
    .join("");

  const potongan = zip([
    [
      "[Content_Types].xml",
      `${XML}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    ],
    [
      "_rels/.rels",
      `${XML}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      "xl/workbook.xml",
      `${XML}<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets><sheet name="${esc(lembar)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ],
    [
      "xl/_rels/workbook.xml.rels",
      `${XML}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${NS}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    ],
    [
      "xl/styles.xml",
      `${XML}<styleSheet xmlns="${NS}/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    ],
    [
      "xl/worksheets/sheet1.xml",
      `${XML}<worksheet xmlns="${NS}/spreadsheetml/2006/main"><cols>${lebar}</cols><sheetData>${kepala}${isi}</sheetData></worksheet>`,
    ],
  ]);
  return new Blob(potongan, {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

export function unduhXlsx(namaFile, lembar, kolom, baris) {
  const url = URL.createObjectURL(buatXlsx(lembar, kolom, baris));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${namaFile}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
