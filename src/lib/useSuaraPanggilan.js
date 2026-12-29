import { useCallback, useState } from "react";
import { toast } from "sonner";
import { buatPengumum } from "@/lib/antrean";

const SUARA_STORAGE = "lis-antrean-suara";

// Satu pemutar untuk seluruh aplikasi supaya panggilan beruntun antre, tidak saling tumpang tindih.
let pengumum = null;
const ambilPengumum = () => (pengumum ||= buatPengumum());

function awal() {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(SUARA_STORAGE) === "1";
  } catch {
    return false;
  }
}

/**
 * Suara panggilan antrean dari komputer petugas (di samping suara layar TV). Hanya mengumumkan
 * panggilan yang ditekan di komputer ini; pilihannya tersimpan per komputer.
 */
export function useSuaraPanggilan() {
  const [aktif, setAktif] = useState(awal);

  const ubah = useCallback(async () => {
    const baru = !aktif;
    setAktif(baru);
    try {
      window.localStorage.setItem(SUARA_STORAGE, baru ? "1" : "0");
    } catch {
      /* abaikan */
    }
    if (!baru) return;
    const p = ambilPengumum();
    await p.sapa("Suara panggilan aktif di komputer ini.").catch(() => {});
    if (!p.adaSuaraIndonesia()) {
      toast.warning(
        "Suara bahasa Indonesia tidak ditemukan di komputer ini, jadi ucapannya bisa terdengar asing. Coba pakai Google Chrome.",
        { duration: 9000 }
      );
    }
  }, [aktif]);

  /** Jalankan panggilan, lalu umumkan nomornya. Pemutar dibuat saat klik (aturan suara browser). */
  const denganSuara = useCallback(
    async (panggil) => {
      const p = aktif ? ambilPengumum() : null;
      const r = await panggil();
      p?.umumkan(r.nomor, r.loket).catch(() => {});
      return r;
    },
    [aktif]
  );

  return { aktif, ubah, denganSuara };
}
