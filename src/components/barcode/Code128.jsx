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

/** Lebar bar/space bergantian untuk teks Code128-B. */
function lebarModul(teks) {
  const nilai = String(teks)
    .split("")
    .map((c) => c.charCodeAt(0) - 32)
    .filter((v) => v >= 0 && v <= 95);

  const kode = [104, ...nilai];
  let jumlah = 104;
  nilai.forEach((v, i) => {
    jumlah += v * (i + 1);
  });
  kode.push(jumlah % 103, 106);

  const lebar = [];
  kode.forEach((k) => {
    for (const ch of POLA[k]) lebar.push(Number(ch));
  });
  lebar.push(2);
  return lebar;
}

export function Code128({ value, height = 38, className = "" }) {
  const { bar, total } = useMemo(() => {
    const lebar = lebarModul(value || "");
    const hasil = [];
    let x = 0;
    lebar.forEach((w, i) => {
      if (i % 2 === 0) hasil.push({ x, w });
      x += w;
    });
    return { bar: hasil, total: x };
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
      {bar.map((b, i) => (
        <rect key={i} x={b.x} y={0} width={b.w} height={height} fill="#000000" />
      ))}
    </svg>
  );
}