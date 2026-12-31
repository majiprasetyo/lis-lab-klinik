import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CheckCircle2, FileUp, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { angka, formatTanggal } from "@/lib/format";
import { imporRiwayatLamaFn } from "@/lib/server-fns";

const PER_KIRIM = 40;
const AKHIRAN_BACKUP = /\.sql(\.gz)?$/i;
const KOSONG = { langkah: "pilih", pasien: [], dilewati: [], kembar: [], asal: "laporan", info: null, hasil: [], maju: 0 };

function ringkas(hasil) {
  const jml = (k) => hasil.reduce((n, h) => n + h[k], 0);
  const status = (...s) => hasil.filter((h) => s.includes(h.status)).length;
  return {
    cocok: status("cocok_nik", "cocok_nama", "tertaut"),
    pasienBaru: status("baru"),
    periksa: hasil.filter((h) => h.status === "periksa"),
    catatan: hasil.filter((h) => h.status !== "periksa" && h.keterangan),
    baru: jml("baru"),
    diperbarui: jml("diperbarui"),
    sama: jml("sama"),
    diLis: jml("sudah_di_lis"),
    ganda: jml("mungkin_ganda"),
  };
}

function Baris({ label, nilai, tebal }) {
  return (
    <div className="flex justify-between gap-3 border-b border-border py-1 last:border-0">
      <span className={tebal ? "font-semibold" : "text-muted-foreground"}>{label}</span>
      <span className="tnum font-semibold">{angka(nilai)}</span>
    </div>
  );
}

function DaftarNama({ judul, items }) {
  if (!items.length) return null;
  return (
    <details className="rounded border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-amber-950">
      <summary className="cursor-pointer font-semibold">
        {judul} ({items.length})
      </summary>
      <ul className="mt-1 max-h-[160px] space-y-1 overflow-y-auto text-[11px]">
        {items.map((h, i) => (
          <li key={i}>
            <b>{h.nama || "Tanpa nama"}</b> · eRM {h.no_erm || "—"}: {h.keterangan || h.alasan}
          </li>
        ))}
      </ul>
    </details>
  );
}

async function bacaBerkasLaporan(files) {
  const [{ bacaXlsx }, { bacaLaporan }] = await Promise.all([
    import("@/lib/xlsx-baca"),
    import("@/lib/riwayat-lama"),
  ]);
  const orders = [];
  for (const f of files) {
    try {
      orders.push(...bacaLaporan(await bacaXlsx(await f.arrayBuffer())));
    } catch (err) {
      throw new Error(`${f.name}: ${err?.message || "gagal dibaca"}`);
    }
  }
  return { orders, dilewati: [] };
}

async function bacaBerkasBackup(files) {
  const { bacaSql, uraiSql, bacaBackup } = await import("@/lib/epus-backup");
  const isi = [];
  for (const f of files) {
    try {
      isi.push(uraiSql(await bacaSql(await f.arrayBuffer())));
    } catch (err) {
      throw new Error(`${f.name}: ${err?.message || "gagal dibaca"}`);
    }
  }
  return bacaBackup(isi);
}

/** Alat admin: impor Laporan Harian (.xlsx) atau backup database (.sql.gz) e-Labkesda sebagai riwayat pemeriksaan pasien. */
export function ImporRiwayatDialog({ onDone }) {
  const kirim = useServerFn(imporRiwayatLamaFn);
  const [open, setOpen] = useState(false);
  const [s, setS] = useState(KOSONG);
  const sibuk = ["baca", "cek", "simpan"].includes(s.langkah);
  const set = (patch) => setS((x) => ({ ...x, ...patch }));

  async function proses(pasien, simpan, asal) {
    const hasil = [];
    for (let i = 0; i < pasien.length; i += PER_KIRIM) {
      const bagian = pasien.slice(i, i + PER_KIRIM);
      hasil.push(...(await kirim({ data: { simpan, asal, pasien: bagian } })));
      set({ maju: Math.round((Math.min(i + PER_KIRIM, pasien.length) / pasien.length) * 100) });
    }
    return hasil;
  }

  async function pilih(e) {
    const files = [...(e.target.files || [])];
    e.target.value = "";
    if (!files.length) return;
    setS({ ...KOSONG, langkah: "baca" });
    try {
      if (files.some((f) => /\.gpg$/i.test(f.name))) {
        throw new Error("Berkas .gpg masih terenkripsi. Dekripsi dulu dengan PGPTool, lalu pilih hasilnya (.sql.gz).");
      }
      const jumlahBackup = files.filter((f) => AKHIRAN_BACKUP.test(f.name)).length;
      if (jumlahBackup && jumlahBackup !== files.length) {
        throw new Error("Pilih berkas .xlsx atau .sql.gz saja, jangan dicampur.");
      }
      const asal = jumlahBackup ? "backup" : "laporan";
      const { kelompokkanPasien } = await import("@/lib/riwayat-lama");
      const terbaca = await (jumlahBackup ? bacaBerkasBackup(files) : bacaBerkasLaporan(files));
      const { orders } = terbaca;
      const { pasien, dilewati, kembar } = kelompokkanPasien(orders);
      if (!pasien.length) throw new Error("Tidak ada order di berkas ini.");
      const tgl = orders.map((o) => o.tgl_order).filter(Boolean).sort();
      const info = { berkas: files.length, order: orders.length, dari: tgl[0], sampai: tgl.at(-1) };
      set({ langkah: "cek", asal, pasien, dilewati: [...terbaca.dilewati, ...dilewati], kembar, info });
      set({ langkah: "tinjau", hasil: await proses(pasien, false, asal) });
    } catch (err) {
      setS(KOSONG);
      toast.error(err?.message || "Berkas gagal diperiksa");
    }
  }

  async function simpan() {
    set({ langkah: "simpan", maju: 0 });
    try {
      const hasil = await proses(s.pasien, true, s.asal);
      set({ langkah: "selesai", hasil });
      toast.success("Riwayat pemeriksaan lama tersimpan");
    } catch (err) {
      set({ langkah: "tinjau" });
      toast.error(
        `${err?.message || "Impor terhenti"}. Data yang sudah masuk aman; tekan Simpan lagi untuk melanjutkan.`
      );
    }
    onDone?.();
  }

  const r = ringkas(s.hasil);
  const selesai = s.langkah === "selesai";

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="h-8 gap-1.5 text-[12px]"
        onClick={() => {
          setS(KOSONG);
          setOpen(true);
        }}
      >
        <FileUp className="h-3.5 w-3.5" />
        Impor riwayat lama
      </Button>

      <Dialog open={open} onOpenChange={(v) => (sibuk ? null : setOpen(v))}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="text-[15px]">Impor riwayat pemeriksaan lama</DialogTitle>
            <DialogDescription className="text-[12px]">
              Berkas: Laporan Harian Pelayanan Laboratorium dari e-Labkesda (.xlsx) atau backup
              database dari Infokes (.sql.gz hasil dekripsi). Pilih semua tahun backup sekaligus. Data diperiksa dulu; belum ada yang disimpan sebelum Anda menekan Simpan.
            </DialogDescription>
          </DialogHeader>

          {s.langkah === "pilih" ? (
            <label className="flex cursor-pointer flex-col items-center gap-1 rounded border border-dashed border-border bg-muted/50 px-3 py-6 text-[12px] font-semibold focus-within:ring-2 focus-within:ring-ring hover:border-primary/50">
              <FileUp className="h-5 w-5 text-primary" />
              Pilih berkas .xlsx atau .sql.gz
              <input type="file" accept=".xlsx,.sql,.gz,.gpg" multiple className="sr-only" onChange={pilih} />
            </label>
          ) : null}

          {sibuk ? (
            <div className="space-y-2 py-3 text-[12px]" role="status">
              <p className="flex items-center gap-2 font-semibold">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {s.langkah === "baca"
                  ? "Membaca berkas…"
                  : `${s.langkah === "cek" ? "Mencocokkan pasien" : "Menyimpan"}… ${s.maju}%`}
              </p>
              <div className="h-1.5 overflow-hidden rounded bg-muted">
                <div className="h-full bg-primary transition-all" style={{ width: `${s.maju}%` }} />
              </div>
              <p className="text-[11px] text-muted-foreground">Jangan menutup halaman ini.</p>
            </div>
          ) : null}

          {s.langkah === "tinjau" || selesai ? (
            <div className="space-y-2 text-[12px]">
              {selesai ? (
                <p className="flex items-center gap-1.5 font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4" />
                  Impor selesai
                </p>
              ) : null}
              <p className="text-muted-foreground">
                {s.info.berkas} berkas · {angka(s.info.order)} order · {formatTanggal(s.info.dari)}{" "}
                s.d. {formatTanggal(s.info.sampai)}
              </p>
              <div className="rounded border border-border px-2.5 py-1">
                <Baris
                  tebal
                  label={selesai ? "Kunjungan ditambahkan" : "Kunjungan akan ditambahkan"}
                  nilai={r.baru}
                />
                {r.diperbarui ? <Baris label="Kunjungan diperbarui" nilai={r.diperbarui} /> : null}
                {r.sama ? <Baris label="Sudah pernah diimpor" nilai={r.sama} /> : null}
                {r.diLis ? <Baris label="Dilewati: ordernya sudah ada di LIS" nilai={r.diLis} /> : null}
                <Baris label="Pasien sudah terdaftar di LIS" nilai={r.cocok} />
                <Baris
                  label={selesai ? "Pasien baru didaftarkan" : "Pasien baru akan didaftarkan"}
                  nilai={r.pasienBaru}
                />
              </div>
              {r.ganda ? (
                <p className="text-[11px] text-muted-foreground">
                  {r.ganda} kunjungan jatuh di hari yang sama dengan order lain pasien itu di LIS.
                  Tetap disimpan sebagai riwayat, jadi mungkin tampak dua kali.
                </p>
              ) : null}
              <DaftarNama judul="Tidak disimpan, perlu dicek" items={[...r.periksa, ...s.dilewati]} />
              <DaftarNama judul="Nama & tanggal lahir sama di berkas" items={s.kembar} />
              <DaftarNama judul="Mungkin ganda dengan pasien di LIS" items={selesai ? [] : r.catatan} />
            </div>
          ) : null}

          <DialogFooter>
            <Button variant="outline" size="sm" disabled={sibuk} onClick={() => setOpen(false)}>
              {selesai ? "Tutup" : "Batal"}
            </Button>
            {s.langkah === "tinjau" ? (
              <Button size="sm" disabled={!r.baru && !r.diperbarui} onClick={simpan}>
                Simpan riwayat
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
