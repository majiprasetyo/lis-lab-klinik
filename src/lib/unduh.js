/** Unduh beberapa tabel dalam satu berkas Excel (satu bagian per tabel). */
export function unduhExcelBagian(namaFile, judul, bagian = []) {
  const esc = (v) =>
    String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

  const isi = bagian
    .map((b) => {
      const kolom = b.kolom || [];
      const kepala = kolom.map((k) => `<th>${esc(k.label)}</th>`).join("");
      const baris = (b.baris || [])
        .map(
          (r) =>
            `<tr>${kolom.map((k) => `<td>${esc(r[k.key])}</td>`).join("")}</tr>`
        )
        .join("");
      const kosong = baris
        ? ""
        : `<tr><td colspan="${kolom.length}">Tidak ada data</td></tr>`;
      return `<tr><th colspan="${kolom.length}" style="text-align:left;background:#eef2f5">${esc(
        b.judul
      )}</th></tr><tr>${kepala}</tr>${baris}${kosong}<tr><td colspan="${kolom.length}"></td></tr>`;
    })
    .join("");

  const html = `<html><head><meta charset="utf-8"></head><body>
    <table border="1">
      <thead>
        <tr><th colspan="8">${esc(judul)}</th></tr>
      </thead>
      <tbody>${isi}</tbody>
    </table>
  </body></html>`;

  const blob = new Blob(["\ufeff", html], {
    type: "application/vnd.ms-excel;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = namaFile.endsWith(".xls") ? namaFile : `${namaFile}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function unduhExcel(namaFile, judul, kolom, baris) {
  const esc = (v) =>
    String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  const kepala = kolom.map((k) => `<th>${esc(k)}</th>`).join("");
  const isi = baris
    .map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`)
    .join("");
  const html = `<html><head><meta charset="utf-8"></head><body>
    <table border="1">
      <thead>
        <tr><th colspan="${kolom.length}">${esc(judul)}</th></tr>
        <tr>${kepala}</tr>
      </thead>
      <tbody>${isi}</tbody>
    </table>
  </body></html>`;

  const blob = new Blob(["\ufeff", html], {
    type: "application/vnd.ms-excel;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = namaFile.endsWith(".xls") ? namaFile : `${namaFile}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}