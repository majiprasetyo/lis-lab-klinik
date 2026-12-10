import { useMemo } from "react";

// Tabel pola Code128 (11 modul per simbol, kecuali stop 13 modul).
const POLA = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312",
  "132212", "221213", "221312", "231212", "112232", "122132", "122231", "113222",
  "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131",
  "311222", "321122", "321221", "312212", "322112", "322211", "212123", "212321",
  "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121",
  "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321",
  "331121", "312113", "312311", "332111", "314111", "221411", "431111", "111224",
  "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114",
  "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112",
  "421211", "212141", "214121", "412121", "111143", "111341", "131141", "114113",
  "114311", "411113", "411311", "113141", "114131", "311141", "411131", "211412",
  "211214", "211232", "2331112",
];

const START_B = 104;
const START_C = 105;
const KE_B = 100;
const KE_C = 99;
const STOP = 106;

/** Panjang deret angka mulai posisi i. */
function deretAngka(teks, i) {
  let n = 0;
  while (i + n < teks.length && teks[i + n] >= "0" && teks[i + n] <= "9") n += 1;
  return n;
}

/**
 * Nilai simbol Code128: subset C (dua angka per simbol) untuk deret angka panjang,
 * subset B untuk sisanya. Barcode jadi lebih pendek sehingga garisnya lebih lebar.
 */
export function simbolCode128(teksMentah) {
  const teks = String(teksMentah || "")
    .split("")
    .filter((c) => c.charCodeAt(0) >= 32 && c.charCodeAt(0) <= 127)
    .join("");
  const kode = [];
  let subset = "";
  let i = 0;
  while (i < teks.length) {
    const angka = deretAngka(teks, i);
    const awal = i === 0;
    const akhir = i + angka === teks.length;
    const cukup = angka >= (awal || akhir ? 4 : 6) || (awal && akhir && angka >= 2);
    if (subset === "C" ? angka >= 2 : cukup) {
      if (subset !== "C") kode.push(awal ? START_C : KE_C);
      subset = "C";
      const pasang = angka - (angka % 2);
      for (let j = 0; j < pasang; j += 2) kode.push(Number(teks.slice(i + j, i + j + 2)));
      i += pasang;
      continue;
    }
    if (subset !== "B") kode.push(i === 0 ? START_B : KE_B);
    subset = "B";
    kode.push(teks.charCodeAt(i) - 32);
    i += 1;
  }
  if (!kode.length) kode.push(START_B);
  const cek = kode.reduce((n, v, idx) => n + v * (idx === 0 ? 1 : idx), 0) % 103;
  kode.push(cek, STOP);
  return kode;
}

/** Lebar bar/space bergantian. */
function lebarModul(teks) {
  const lebar = [];
  simbolCode128(teks).forEach((k) => {
    for (const ch of POLA[k]) lebar.push(Number(ch));
  });
  lebar.push(2);
  return lebar;
}

/** Zona sepi (putih) di kiri-kanan barcode, dalam modul; scanner perlu minimal 10. */
const ZONA_SEPI = 10;

export function Code128({ value, height = 38, className = "" }) {
  const { bar, total } = useMemo(() => {
    const lebar = lebarModul(value || "");
    const hasil = [];
    let x = ZONA_SEPI;
    lebar.forEach((w, i) => {
      if (i % 2 === 0) hasil.push({ x, w });
      x += w;
    });
    return { bar: hasil, total: x + ZONA_SEPI };
  }, [value]);

  return (
    <svg
      viewBox={`0 0 ${total} ${height}`}
      preserveAspectRatio="none"
      className={className}
      role="img"
      aria-label={`Barcode ${value}`}
      shapeRendering="crispEdges"
    >
      <rect x={0} y={0} width={total} height={height} fill="#ffffff" />
      {bar.map((b, i) => (
        <rect key={i} x={b.x} y={0} width={b.w} height={height} fill="#000000" />
      ))}
    </svg>
  );
}