// Utilitas klien untuk antrean: kunci perangkat (kiosk/layar), suara panggilan, dan teks nomor.

const KUNCI_STORAGE = "lis-antrean-kunci";
export const LOKET_ANTREAN_STORAGE = "lis-antrean-loket";

/** Ringkasan antrean hari ini untuk satu loket tertentu. */
export function ringkasAntreanLoket(rows = [], loket = "") {
  const daftar = Array.isArray(rows) ? rows : [];
  const namaLoket = String(loket || "").trim();
  const menunggu = daftar.filter((r) => r?.status === "menunggu");
  const dilayani =
    daftar
      .filter((r) => r?.status === "dipanggil" && r?.loket === namaLoket)
      .sort((a, b) => String(b.waktu_panggil || "").localeCompare(String(a.waktu_panggil || "")))[0] ||
    null;
  return {
    menunggu,
    berikutnya: menunggu[0] || null,
    dilayani,
    jumlahMenunggu: menunggu.length,
    jumlahTotal: daftar.length,
  };
}

/**
 * Kunci perangkat diberikan sekali lewat alamat (?kunci=...), lalu disimpan di browser perangkat
 * dan dihapus dari bilah alamat supaya tidak ikut terlihat/terbagikan.
 */
export function kunciPerangkat() {
  if (typeof window === "undefined") return "";
  const url = new URL(window.location.href);
  const dariUrl = url.searchParams.get("kunci");
  if (dariUrl) {
    window.localStorage.setItem(KUNCI_STORAGE, dariUrl.trim());
    url.searchParams.delete("kunci");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }
  return window.localStorage.getItem(KUNCI_STORAGE) || "";
}

export function lupakanKunciPerangkat() {
  if (typeof window !== "undefined") window.localStorage.removeItem(KUNCI_STORAGE);
}

const SATUAN = [
  "",
  "satu",
  "dua",
  "tiga",
  "empat",
  "lima",
  "enam",
  "tujuh",
  "delapan",
  "sembilan",
  "sepuluh",
  "sebelas",
];

/** Angka → kata bahasa Indonesia (0–9999), untuk suara panggilan. */
export function terbilang(n) {
  n = Math.floor(Number(n) || 0);
  if (n < 12) return n === 0 ? "nol" : SATUAN[n];
  if (n < 20) return `${SATUAN[n - 10]} belas`;
  if (n < 100) return `${SATUAN[Math.floor(n / 10)]} puluh ${n % 10 ? SATUAN[n % 10] : ""}`.trim();
  if (n < 200) return `seratus ${n % 100 ? terbilang(n % 100) : ""}`.trim();
  if (n < 1000)
    return `${SATUAN[Math.floor(n / 100)]} ratus ${n % 100 ? terbilang(n % 100) : ""}`.trim();
  if (n < 2000) return `seribu ${n % 1000 ? terbilang(n % 1000) : ""}`.trim();
  if (n < 10000)
    return `${SATUAN[Math.floor(n / 1000)]} ribu ${n % 1000 ? terbilang(n % 1000) : ""}`.trim();
  return String(n);
}

/** "A-012" + "Loket 1" → "Nomor antrean, A, dua belas. Silakan menuju loket satu." */
export function kalimatPanggilan(nomor, loket) {
  const [huruf, angka] = String(nomor || "").split("-");
  const loketTeks = String(loket || "loket pendaftaran").replace(/\d+/g, (d) => terbilang(d));
  return `Nomor antrean, ${huruf}, ${terbilang(angka)}. Silakan menuju ${loketTeks.toLowerCase()}.`;
}

function suaraIndonesia() {
  const daftar = window.speechSynthesis?.getVoices?.() || [];
  return (
    daftar.find((v) => /^id([-_]|$)/i.test(v.lang) && /google/i.test(v.name)) ||
    daftar.find((v) => /^id([-_]|$)/i.test(v.lang)) ||
    null
  );
}

/** Bunyi "ding-dong" sebelum panggilan. */
function bunyiBel(ctx) {
  if (!ctx) return Promise.resolve();
  const nada = (frek, mulai, lama) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = frek;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime + mulai);
    gain.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + mulai + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + mulai + lama);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + mulai);
    osc.stop(ctx.currentTime + mulai + lama + 0.05);
  };
  nada(880, 0, 0.6);
  nada(660, 0.55, 0.9);
  return new Promise((r) => setTimeout(r, 1500));
}

/** Bunyi peringatan tegas: dua rangkaian tiga bip tinggi (alarm hasil kritis). */
function bunyiDarurat(ctx) {
  if (!ctx) return Promise.resolve();
  const bip = (mulai) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.value = 1180;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime + mulai);
    gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + mulai + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + mulai + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + mulai);
    osc.stop(ctx.currentTime + mulai + 0.2);
  };
  [0, 0.25, 0.5, 1.1, 1.35, 1.6].forEach(bip);
  return new Promise((r) => setTimeout(r, 2100));
}

/** Membuat pemutar suara. Harus dibuat setelah ada klik/sentuhan (aturan autoplay browser). */
export function buatPengumum() {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = AC ? new AC() : null;
  window.speechSynthesis?.getVoices?.();
  let antre = Promise.resolve();

  function ucap(teks) {
    return new Promise((selesai) => {
      if (!window.speechSynthesis) return selesai();
      const u = new SpeechSynthesisUtterance(teks);
      const v = suaraIndonesia();
      if (v) u.voice = v;
      u.lang = v?.lang || "id-ID";
      u.rate = 0.9;
      u.onend = () => selesai();
      u.onerror = () => selesai();
      window.speechSynthesis.speak(u);
      setTimeout(selesai, 15000);
    });
  }

  return {
    adaSuaraIndonesia: () => !!suaraIndonesia(),
    /** Ucapan singkat saat suara diaktifkan (sekaligus membuka izin suara browser). */
    sapa(teks) {
      antre = antre.then(async () => {
        await ctx?.resume?.();
        await ucap(teks);
      });
      return antre;
    },
    /** Bunyi darurat lalu ucapan (alarm hasil kritis). */
    alarm(teks) {
      antre = antre.then(async () => {
        await ctx?.resume?.();
        await bunyiDarurat(ctx);
        await ucap(teks);
      });
      return antre;
    },
    /** Bel lalu ucapan bebas (mis. notifikasi QRIS masuk). */
    umumkanTeks(teks) {
      antre = antre.then(async () => {
        await ctx?.resume?.();
        await bunyiBel(ctx);
        await ucap(teks);
      });
      return antre;
    },
    umumkan(nomor, loket) {
      const teks = kalimatPanggilan(nomor, loket);
      antre = antre.then(async () => {
        await ctx?.resume?.();
        await bunyiBel(ctx);
        await ucap(teks);
      });
      return antre;
    },
  };
}
