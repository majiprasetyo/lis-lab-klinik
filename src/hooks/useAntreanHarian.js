import { useCallback, useEffect, useRef, useState } from "react";
import { daftarAktif } from "@/lib/lab-api";
import { hariIniJakarta } from "@/lib/format";
import { STATUS_TERBUKA, hitungAntrean } from "@/lib/beranda-operasional";

const SEGARKAN_MS = 60_000;

/** Ambil data; kegagalan satu tabel (mis. izin peran) tidak menggagalkan seluruh dasbor. */
const aman = (p) => p.catch(() => []);

/**
 * Angka antrean harian untuk dasbor Beranda.
 * Disegarkan otomatis tiap 60 detik dan saat tab peramban kembali aktif.
 */
export function useAntreanHarian() {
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
            { sort: "-created_date", limit: 1000 },
          ),
        ),
        aman(
          daftarAktif(
            "Order",
            { tgl_order: hariIni, status: { $ne: "batal" } },
            { sort: "-created_date", limit: 1000 },
          ),
        ),
        aman(daftarAktif("Order", { status: "selesai" }, { limit: 500 })),
        aman(
          daftarAktif("Result", { status: "diverifikasi" }, { limit: 1000 }),
        ),
        aman(
          daftarAktif(
            "Antrean",
            { tanggal: hariIni, status: { $in: ["menunggu", "dipanggil"] } },
            { limit: 500 },
          ),
        ),
      ]);
      const idSampling = ordersTerbuka.map((o) => o.id);
      const spesimenMenunggu = idSampling.length
        ? await aman(
            daftarAktif(
              "Specimen",
              { order_id: { $in: idSampling }, status: "menunggu_sampling" },
              { limit: 2000 },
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
