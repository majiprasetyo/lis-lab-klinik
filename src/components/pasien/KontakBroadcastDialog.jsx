import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Download, Loader2, MessageCircle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { kontakBroadcastFn } from "@/lib/server-fns";
import { formatTanggal, hariIniJakarta } from "@/lib/format";
import { unduhXlsx } from "@/lib/xlsx-tulis";

const KOLOM = [
  { label: "No", lebar: 6 },
  { label: "Nama", lebar: 34 },
  { label: "Nomor WhatsApp", lebar: 20 },
  { label: "Jumlah Kunjungan", lebar: 18 },
  { label: "Kunjungan Terakhir", lebar: 19 },
  { label: "Setuju Kirim Hasil via WA", lebar: 25 },
];

const PILIHAN = {
  bulan: [3, 6, 12, 24].map((n) => [n, `${n} bulan terakhir`]),
  min_kunjungan: [1, 2, 3, 4, 5, 10].map((n) => [n, `Minimal ${n} kali`]),
  // 256 = batas penerima per daftar siaran di aplikasi WhatsApp Business.
  maks: [50, 100, 256, 500, 1000].map((n) => [n, `${n} teratas`]),
};

function Pilih({ label, nilai, opsi, onChange, disabled }) {
  return (
    <label className="block text-[11.5px] font-semibold text-foreground">
      {label}
      <select
        className="mt-1 h-8 w-full rounded-md border border-border bg-white px-2 text-[12px] font-normal"
        value={nilai}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
      >
        {opsi.map(([v, teks]) => (
          <option key={v} value={v}>
            {teks}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Admin: ekspor kontak pelanggan aktif & sering berkunjung untuk broadcast WhatsApp Business. */
export function KontakBroadcastDialog() {
  const ambil = useServerFn(kontakBroadcastFn);
  const [open, setOpen] = useState(false);
  const [saring, setSaring] = useState({
    bulan: 12,
    min_kunjungan: 2,
    maks: 256,
    hanya_setuju: false,
    tanpa_biotek: true,
  });
  const [info, setInfo] = useState(null);
  const [galat, setGalat] = useState("");
  const [sibuk, setSibuk] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    let batal = false;
    setInfo(null);
    setGalat("");
    ambil({ data: { ...saring, ekspor: false } })
      .then((res) => !batal && setInfo(res))
      .catch((err) => !batal && setGalat(err?.message || "Gagal memuat daftar kontak"));
    return () => {
      batal = true;
    };
  }, [open, saring, ambil]);

  const ubah = (kunci) => (nilai) => setSaring((s) => ({ ...s, [kunci]: nilai }));

  async function unduh() {
    setSibuk(true);
    try {
      const { kontak } = await ambil({ data: { ...saring, ekspor: true } });
      unduhXlsx(
        `kontak-broadcast-wa-${hariIniJakarta()}`,
        "Kontak",
        KOLOM,
        kontak.map((k, i) => [
          i + 1,
          k.nama,
          k.nomor,
          k.kunjungan,
          formatTanggal(k.terakhir),
          k.setuju ? "Ya" : "Belum",
        ])
      );
      toast.success(`${kontak.length} kontak diunduh`);
      setOpen(false);
    } catch (err) {
      toast.error(err?.message || "Gagal mengunduh kontak");
    } finally {
      setSibuk(false);
    }
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="h-8 gap-1.5 text-[12px]"
        onClick={() => setOpen(true)}
      >
        <MessageCircle className="h-3.5 w-3.5" />
        Kontak broadcast WA
      </Button>

      <Dialog open={open} onOpenChange={(v) => (sibuk ? null : setOpen(v))}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle className="text-[15px]">Kontak broadcast WhatsApp</DialogTitle>
            <DialogDescription className="text-[12px]">
              Pelanggan yang paling sering datang, siap diunduh ke Excel. Nomor ganda, kosong, dan
              tidak valid dibuang otomatis.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2 sm:grid-cols-3">
            <Pilih
              label="Periode kunjungan"
              nilai={saring.bulan}
              opsi={PILIHAN.bulan}
              onChange={ubah("bulan")}
              disabled={sibuk}
            />
            <Pilih
              label="Frekuensi"
              nilai={saring.min_kunjungan}
              opsi={PILIHAN.min_kunjungan}
              onChange={ubah("min_kunjungan")}
              disabled={sibuk}
            />
            <Pilih
              label="Batas kontak"
              nilai={saring.maks}
              opsi={PILIHAN.maks}
              onChange={ubah("maks")}
              disabled={sibuk}
            />
          </div>

          <label className="flex cursor-pointer items-start gap-2 text-[12px]">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 accent-primary"
              checked={saring.hanya_setuju}
              disabled={sibuk}
              onChange={(e) => ubah("hanya_setuju")(e.target.checked)}
            />
            <span>
              Hanya pasien yang sudah setuju hasil dikirim via WhatsApp
              <span className="block text-[11px] text-muted-foreground">
                Persetujuan ini belum mencakup pesan promosi atau pengumuman.
              </span>
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-2 text-[12px]">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 accent-primary"
              checked={saring.tanpa_biotek}
              disabled={sibuk}
              onChange={(e) => ubah("tanpa_biotek")(e.target.checked)}
            />
            <span>
              Kecualikan pasien program Biotek (HbA1c gratis)
              <span className="block text-[11px] text-muted-foreground">
                Pasien yang pernah menjalani tes berlabel Biotek, termasuk bila ia juga periksa lain.
              </span>
            </span>
          </label>

          <div className="min-h-[150px] rounded border border-border p-2.5 text-[12px]" aria-live="polite">
            {galat ? (
              <p className="text-red-700">{galat}</p>
            ) : !info ? (
              <p className="flex items-center gap-1.5 text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Menghitung kontak…
              </p>
            ) : (
              <>
                <p>
                  <b>{info.jumlah}</b> kontak akan diunduh dari {info.cocok} yang cocok (
                  {info.setuju} setuju kirim hasil via WA).
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Kunjungan sejak {formatTanggal(info.sejak)} · {info.tanpa_nomor} pasien dilewati
                  karena nomor HP kosong atau tidak valid
                  {info.biotek ? ` · ${info.biotek} pasien Biotek dikecualikan` : ""}
                </p>
                {info.contoh.length ? (
                  <table className="mt-2 w-full text-[11.5px]">
                    <tbody>
                      {info.contoh.map((k) => (
                        <tr key={`${k.nomor}-${k.nama}`} className="border-t border-border">
                          <td className="max-w-[200px] truncate py-1 pr-2">{k.nama}</td>
                          <td className="tnum py-1 pr-2">{k.nomor}</td>
                          <td className="tnum py-1 text-right">{k.kunjungan} kali</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : null}
              </>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" disabled={sibuk} onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button size="sm" disabled={sibuk || !info?.jumlah} onClick={unduh}>
              {sibuk ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              Unduh Excel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
