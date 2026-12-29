import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { daftarAktif } from "@/lib/lab-api";
import { hariIniJakarta } from "@/lib/format";
import { STATUS_TERBUKA, hitungAntrean } from "@/lib/beranda-operasional";

const SEGARKAN_MS = 60_000;

// Data ini diambil ulang tiap menit di semua halaman, jadi cukup kolom yang dibaca hitungAntrean().
// Hitungan baru yang memakai kolom lain? Tambahkan kolomnya di sini, kalau tidak angkanya salah.
const KOLOM_TERBUKA = ["id", "status", "status_bayar", "prioritas", "sampling_ditolak"];

/** Ambil data; kegagalan satu tabel (mis. izin peran) tidak menggagalkan seluruh dasbor. */
const aman = (p) => p.catch(() => []);

const AntreanCtx = createContext(null);

function useAntreanState() {
  const [angka, setAngka] = useState(null);
  const [memuat, setMemuat] = useState(true);
  const [diperbarui, setDiperbarui] = useState(null);
  const sedang = useRef(false);

  const muat = useCallback(async () => {
    if (sedang.current) return;
    sedang.current = true;
    try {
      const hariIni = hariIniJakarta();
      const [
        ordersTerbuka,
        ordersHariIni,
        ordersSelesai,
        hasilDiverifikasi,
        antreanLoket,
      ] = await Promise.all([
        aman(
          daftarAktif(
            "Order",
            { status: { $in: STATUS_TERBUKA } },
            { sort: "-created_date", limit: 1000, fields: KOLOM_TERBUKA },
          ),
        ),
        aman(
          daftarAktif(
            "Order",
            { tgl_order: hariIni, status: { $ne: "batal" } },
            { sort: "-created_date", limit: 1000, fields: ["status"] },
          ),
        ),
        aman(
          daftarAktif("Order", { status: "selesai" }, { limit: 5000, fields: ["id"] }),
        ),
        aman(
          daftarAktif(
            "Result",
            { status: "diverifikasi" },
            { limit: 1000, fields: ["order_id"] },
          ),
        ),
        aman(
          daftarAktif(
            "Antrean",
            { tanggal: hariIni, status: { $in: ["menunggu", "dipanggil"] } },
            { limit: 500, fields: ["status"] },
          ),
        ),
      ]);
      const idSampling = ordersTerbuka.map((o) => o.id);
      const spesimenMenunggu = idSampling.length
        ? await aman(
            daftarAktif(
              "Specimen",
              { order_id: { $in: idSampling }, status: "menunggu_sampling" },
              { limit: 2000, fields: ["order_id"] },
            ),
          )
        : [];
      setAngka(
        hitungAntrean({
          ordersTerbuka,
          ordersHariIni,
          ordersSelesai,
          spesimenMenunggu,
          hasilDiverifikasi,
          antreanLoket,
        }),
      );
      setDiperbarui(new Date());
    } finally {
      sedang.current = false;
      setMemuat(false);
    }
  }, []);

  useEffect(() => {
    muat();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") muat();
    }, SEGARKAN_MS);
    const saatTampil = () => {
      if (document.visibilityState === "visible") muat();
    };
    document.addEventListener("visibilitychange", saatTampil);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", saatTampil);
    };
  }, [muat]);

  return { angka, memuat, diperbarui, segarkan: muat };
}

/** Provider bersama di AppShell agar Sidebar & Beranda berbagi 1 polling antrean. */
export function AntreanHarianProvider({ children }) {
  const nilai = useAntreanState();
  return createElement(AntreanCtx.Provider, { value: nilai }, children);
}

/**
 * Angka antrean harian untuk Sidebar & Beranda.
 * Memakai context bersama bila di dalam AntreanHarianProvider.
 */
export function useAntreanHarian() {
  const ctx = useContext(AntreanCtx);
  if (ctx) return ctx;
  return { angka: null, memuat: false, diperbarui: null, segarkan: () => {} };
}
