import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Printer } from "lucide-react";
import { daftarAktif } from "@/lib/lab-api";
import { mulaiPollingTerlihat } from "@/lib/polling";

/**
 * Order hasil konsultasi dokter yang label/permintaannya belum dicetak. Membuka order
 * langsung mencetak label lalu formulir permintaan (halaman order), lalu order hilang dari daftar ini.
 */
export function SiapCetakLabel() {
  const [rows, setRows] = useState([]);

  useEffect(() => {
    let batal = false;
    async function muat() {
      const r = await daftarAktif(
        "Order",
        { $or: [{ label_perlu_cetak: true }, { permintaan_perlu_cetak: true }] },
        { sort: "-updated_date", limit: 20 }
      ).catch(() => []);
      if (!batal) setRows(r.filter((o) => o.status !== "batal"));
    }
    const berhenti = mulaiPollingTerlihat(muat, 20000);
    return () => {
      batal = true;
      berhenti();
    };
  }, []);

  if (!rows.length) return null;
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded border border-violet-300 bg-violet-50 px-3 py-2">
      <Printer className="h-4 w-4 text-violet-700" />
      <span className="text-[13px] font-semibold text-violet-900">
        Konsultasi dokter selesai — klik untuk cetak label & permintaan:
      </span>
      {rows.map((o) => (
        <Link
          key={o.id}
          to="/order/$orderId"
          params={{ orderId: o.id }}
          className="rounded-full border border-violet-300 bg-white px-2.5 py-0.5 text-[12px] font-semibold text-violet-900 hover:bg-violet-100"
        >
          <span className="tnum">{o.no_lab}</span> · {o.nama_pasien}
        </Link>
      ))}
    </div>
  );
}
