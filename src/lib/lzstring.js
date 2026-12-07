// Dekompresi LZString (format EncodedURIComponent) — dipakai respons PCare.
// Implementasi mandiri tanpa dependensi agar berjalan di server (Workers).

const KEY_URI_SAFE = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+-$";
const PETA = {};

function nilaiDasar(alphabet, karakter) {
  if (!PETA[alphabet]) {
    const peta = {};
    for (let i = 0; i < alphabet.length; i += 1) peta[alphabet.charAt(i)] = i;
    PETA[alphabet] = peta;
  }
  const hasil = PETA[alphabet][karakter];
  return hasil === undefined ? NaN : hasil;
}

function bacaBits(data, resetValue, getNextValue, jumlah) {
  let bits = 0;
  let power = 1;
  const maxpower = Math.pow(2, jumlah);
  while (power !== maxpower) {
    const resb = data.val & data.position;
    data.position >>= 1;
    if (data.position === 0) {
      data.position = resetValue;
      data.val = getNextValue(data.index);
      data.index += 1;
    }
    bits |= (resb > 0 ? 1 : 0) * power;
    power <<= 1;
  }
  return bits;
}

function dekompresi(panjang, resetValue, getNextValue) {
  const kamus = [];
  let enlargeIn = 4;
  let dictSize = 4;
  let numBits = 3;
  let entry = "";
  const hasil = [];
  let w;
  let c;
  const data = { val: getNextValue(0), position: resetValue, index: 1 };
  if (typeof data.val !== "number" || Number.isNaN(data.val)) return null;

  for (let i = 0; i < 3; i += 1) kamus[i] = i;

  const awal = bacaBits(data, resetValue, getNextValue, 2);
  if (awal === 0) {
    c = String.fromCharCode(bacaBits(data, resetValue, getNextValue, 8));
  } else if (awal === 1) {
    c = String.fromCharCode(bacaBits(data, resetValue, getNextValue, 16));
  } else if (awal === 2) {
    return "";
  } else {
    return null;
  }

  kamus[3] = c;
  w = c;
  hasil.push(c);

  for (;;) {
    if (data.index > panjang) return "";
    c = bacaBits(data, resetValue, getNextValue, numBits);

    if (c === 0) {
      kamus[dictSize] = String.fromCharCode(bacaBits(data, resetValue, getNextValue, 8));
      dictSize += 1;
      c = dictSize - 1;
      enlargeIn -= 1;
    } else if (c === 1) {
      kamus[dictSize] = String.fromCharCode(bacaBits(data, resetValue, getNextValue, 16));
      dictSize += 1;
      c = dictSize - 1;
      enlargeIn -= 1;
    } else if (c === 2) {
      return hasil.join("");
    }

    if (enlargeIn === 0) {
      enlargeIn = Math.pow(2, numBits);
      numBits += 1;
    }

    if (kamus[c]) {
      entry = kamus[c];
    } else if (c === dictSize) {
      entry = w + w.charAt(0);
    } else {
      return null;
    }
    hasil.push(entry);

    kamus[dictSize] = w + entry.charAt(0);
    dictSize += 1;
    enlargeIn -= 1;

    w = entry;

    if (enlargeIn === 0) {
      enlargeIn = Math.pow(2, numBits);
      numBits += 1;
    }
  }
}

export function decompressFromEncodedURIComponent(input) {
  if (input === null || input === undefined) return "";
  if (input === "") return null;
  const teks = String(input).replace(/ /g, "+");
  return dekompresi(teks.length, 32, (index) =>
    nilaiDasar(KEY_URI_SAFE, teks.charAt(index))
  );
}