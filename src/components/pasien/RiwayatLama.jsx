import { useEffect, useMemo, useState } from "react";
import { ChevronRight, History } from "lucide-react";
import { StatusBadge } from "@/components/common/StatusBadge";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { daftarAktif } from "@/lib/lab-api";
import { canLihatRiwayatLama } from "@/lib/roles";
import { formatTanggalWaktu } from "@/lib/format";

function kelompokkan(hasil) {
  const grup = [];
  for (const h of hasil) {
    const judul = [h.bagian, h.kelompok].filter(Boolean).join(" › ");
    if (grup.at(-1)?.judul !== judul) grup.push({ judul, isi: [] });
    grup.at(-1).isi.push(h);
  }
  return grup;
}

function Kunjungan({ r, terbuka }) {
  const hasil = r.hasil || [];
  const kosong = (r.bagian || []).filter((b) => !hasil.some((h) => h.bagian === b));
  const abnormal = hasil.filter((h) => h.abnormal).length;
  const info = [
    r.ruangan,
    r.penjamin,
    r.pemeriksa ? `Pemeriksa: ${r.pemeriksa}` : "",
    r.penanggung_jawab ? `PJ: ${r.penanggung_jawab}` : "",
    r.tgl_selesai ? `Selesai: ${formatTanggalWaktu(r.tgl_selesai)}` : "",
  ].filter(Boolean);

  return (
    <details open={terbuka} className="group border-b border-border last:border-0">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-[12px] hover:bg-accent/60 [&::-webkit-details-marker]:hidden">
        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
        <span className="tnum shrink-0 font-semibold">{formatTanggalWaktu(r.tgl_order)}</span>
        <span className="min-w-0 flex-1 truncate text-muted-foreground">
          {(r.bagian || []).join(", ")}
        </span>
        {abnormal ? <StatusBadge tone="red">{abnormal} bertanda *</StatusBadge> : null}
        <span className="tnum shrink-0 text-[11px] text-muted-foreground">
          {hasil.length ? `${hasil.length} hasil` : "tanpa hasil"}
        </span>
      </summary>
      <div className="space-y-2 px-3 pb-3 pl-8">
        <p className="text-[11px] text-muted-foreground">{info.join(" · ")}</p>
        {kelompokkan(hasil).map((g, i) => (
          <div key={i}>
            <p className="text-[11px] font-bold text-muted-foreground">{g.judul}</p>
            <table className="w-full max-w-[560px] text-[12px]">
              <tbody>
                {g.isi.map((h, j) => (
                  <tr key={j} className="border-b border-border/60 last:border-0">
                    <td className="w-1/2 py-0.5 pr-3 align-top">{h.nama}</td>
                    <td
                      className={`tnum break-words py-0.5 align-top font-semibold ${
                        h.abnormal ? "text-red-700" : ""
                      }`}
                    >
                      {h.nilai}
                      {h.satuan ? (
                        <span className="font-normal text-muted-foreground"> {h.satuan}</span>
                      ) : null}
                      {h.rujukan ? (
                        <span className="block text-[11px] font-normal text-muted-foreground">
                          Rujukan: {h.rujukan}
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
        {kosong.length ? (
          <p className="text-[11px] text-muted-foreground">
            Hasil tidak tercatat di e-Labkesda: {kosong.join(", ")}
          </p>
        ) : null}
      </div>
    </details>
  );
}

/**
 * Riwayat pemeriksaan dari aplikasi sebelumnya (hanya dibaca).
 * `ringkas`: tertutup & tidak tampil sama sekali bila pasien tidak punya riwayat lama.
 */
export function RiwayatLama({ patientId, orderId, ringkas = false, className = "" }) {
  const { user } = useAuth();
  const boleh = canLihatRiwayatLama(user);
  const [data, setData] = useState({ kunci: "", rows: [], gagal: false });
  const [cari, setCari] = useState("");
  const kunci = `${patientId || ""}|${orderId || ""}`;

  useEffect(() => {
    if (!boleh || (!patientId && !orderId)) return undefined;
    let batal = false;
    (async () => {
      const id = patientId || (await base44.entities.Order.get(orderId))?.patient_id;
      return id
        ? daftarAktif("RiwayatLama", { patient_id: id }, { sort: "-tgl_order", limit: 500 })
        : [];
    })()
      .then((rows) => !batal && setData({ kunci, rows, gagal: false }))
      .catch(() => !batal && setData({ kunci, rows: [], gagal: true }));
    return () => {
      batal = true;
    };
  }, [boleh, patientId, orderId, kunci]);

  // Hasil pasien sebelumnya tidak boleh tampil sesaat ketika berpindah pasien.
  const siap = data.kunci === kunci;
  const tampil = useMemo(() => {
    const q = cari.trim().toLowerCase();
    if (!siap || !q) return siap ? data.rows : [];
    return data.rows
      .map((r) => ({
        ...r,
        bagian: [],
        hasil: (r.hasil || []).filter((h) =>
          `${h.bagian} ${h.kelompok} ${h.nama}`.toLowerCase().includes(q)
        ),
      }))
      .filter((r) => r.hasil.length);
  }, [data.rows, cari, siap]);

  if (!boleh) return null;
  if (ringkas && siap && !data.gagal && !data.rows.length) return null;
  if (ringkas && !siap) return null;

  const isi = !siap ? (
    <p className="px-3 py-3 text-[12px] text-muted-foreground">Memuat riwayat lama…</p>
  ) : data.gagal ? (
    <p className="px-3 py-3 text-[12px] text-red-700">Riwayat lama gagal dimuat. Muat ulang halaman.</p>
  ) : !data.rows.length ? (
    <p className="px-3 py-4 text-center text-[12px] text-muted-foreground">
      Tidak ada riwayat dari aplikasi sebelumnya.
    </p>
  ) : (
    <>
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-1.5">
        <p className="min-w-0 flex-1 text-[11px] text-muted-foreground">
          Nilai ditampilkan apa adanya dari e-Labkesda. Tanda * = ditandai di e-Labkesda.
          Satuan & rujukan hanya ada pada data dari backup.
        </p>
        <input
          value={cari}
          onChange={(e) => setCari(e.target.value)}
          placeholder="Cari tes, mis. HbA1c"
          aria-label="Cari pemeriksaan di riwayat lama"
          className="h-7 w-[170px] rounded border border-border bg-white px-2 text-[12px]"
        />
      </div>
      <div className={ringkas ? "max-h-[420px] overflow-y-auto" : ""}>
        {tampil.length ? (
          tampil.map((r, i) => (
            <Kunjungan
              key={`${r.id}-${cari ? "cari" : "semua"}`}
              r={r}
              terbuka={!!cari.trim() || i === 0}
            />
          ))
        ) : (
          <p className="px-3 py-3 text-[12px] text-muted-foreground">Tes tidak ditemukan.</p>
        )}
      </div>
    </>
  );

  if (!ringkas) {
    return (
      <div className={className}>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[13px] font-bold">Riwayat pemeriksaan sebelumnya (e-Labkesda)</p>
          <span className="text-[11px] text-muted-foreground">
            {siap ? `${data.rows.length} kunjungan` : ""}
          </span>
        </div>
        <div className="rounded border border-border bg-card">{isi}</div>
      </div>
    );
  }

  return (
    <details className={`group/luar rounded border border-border bg-card ${className}`}>
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-[12px] font-semibold [&::-webkit-details-marker]:hidden">
        <History className="h-3.5 w-3.5 text-primary" />
        Riwayat pemeriksaan sebelumnya (e-Labkesda)
        {data.gagal ? null : <StatusBadge tone="gray">{data.rows.length} kunjungan</StatusBadge>}
        <ChevronRight className="ml-auto h-3.5 w-3.5 text-muted-foreground transition-transform group-open/luar:rotate-90" />
      </summary>
      <div className="border-t border-border">{isi}</div>
    </details>
  );
}
