/**
 * Jalankan polling berkala yang otomatis menjeda saat tab disembunyikan,
 * mencegah permintaan menumpuk bila server lambat, dan langsung menyegarkan
 * saat pengguna kembali membuka tab.
 */
export function mulaiPollingTerlihat(fn, ms, { langsung = true } = {}) {
  let aktif = true;
  let berjalan = false;

  const jalankan = async (paksa = false) => {
    if (!aktif || berjalan) return;
    if (!paksa && typeof document !== "undefined" && document.visibilityState === "hidden") return;
    berjalan = true;
    try {
      await fn();
    } finally {
      berjalan = false;
    }
  };

  if (langsung) jalankan(true);
  const timer = setInterval(() => jalankan(false), ms);
  const saatTerlihat = () => {
    if (document.visibilityState === "visible") jalankan(false);
  };
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", saatTerlihat);
  }

  return () => {
    aktif = false;
    clearInterval(timer);
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", saatTerlihat);
    }
  };
}
