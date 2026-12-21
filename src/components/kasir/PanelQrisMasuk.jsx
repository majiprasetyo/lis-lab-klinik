import { useState } from "react";
import { Printer, QrCode, Volume2, VolumeX } from "lucide-react";
import { toast } from "sonner";
import { Panel } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { rupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { segarkanQris, useQrisMasuk } from "@/lib/useQrisMasuk";
import { simpanKalimatQrisFn } from "@/lib/server-fns";
import {
  KALIMAT_QRIS_BAWAAN,
  kalimatQris,
  setCetakOtomatisQris,
  setSuaraQris,
  tesSuaraQris,
  useCetakOtomatisQris,
  useSuaraQris,
} from "@/components/kasir/PemberitahuanQris";

/** Admin: atur kalimat yang diucapkan saat QRIS masuk (berlaku di semua komputer kasir). */
function AturKalimat({ kalimat }) {
  const [buka, setBuka] = useState(false);
  const [teks, setTeks] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const mulai = () => {
    setTeks(kalimat || KALIMAT_QRIS_BAWAAN);
    setBuka(true);
  };

  const simpan = async () => {
    setSibuk(true);
    try {
      const pakai = teks.trim() === KALIMAT_QRIS_BAWAAN ? "" : teks;
      await simpanKalimatQrisFn({ data: { kalimat: pakai } });
      await segarkanQris();
      toast.success("Kalimat suara QRIS disimpan.");
      setBuka(false);
    } catch (e) {
      toast.error(e?.message || "Gagal menyimpan kalimat.");
    } finally {
      setSibuk(false);
    }
  };

  if (!buka) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
        <span>
          Kalimat suara: <q className="text-foreground">{kalimatQris(55000, kalimat)}</q>
        </span>
        <Button type="button" size="sm" variant="ghost" className="h-7 px-2" onClick={mulai}>
          Ubah kalimat
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
      <label className="block text-[12px] font-medium" htmlFor="kalimat-qris">
        Kalimat suara saat QRIS masuk
      </label>
      <Input
        id="kalimat-qris"
        value={teks}
        maxLength={200}
        onChange={(e) => setTeks(e.target.value)}
        placeholder={KALIMAT_QRIS_BAWAAN}
      />
      <p className="text-[11px] text-muted-foreground">
        Tulis <code className="rounded bg-muted px-1">{"{nominal}"}</code> di tempat nominal
        diucapkan, mis. “Terima kasih, QRIS sebesar {"{nominal}"} sudah masuk.” Contoh:{" "}
        <q>{kalimatQris(55000, teks)}</q>
      </p>
      <div className="flex flex-wrap gap-1.5">
        <Button type="button" size="sm" variant="outline" onClick={() => tesSuaraQris(teks)}>
          Dengarkan
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setTeks(KALIMAT_QRIS_BAWAAN)}
        >
          Kembalikan bawaan
        </Button>
        <span className="ml-auto flex gap-1.5">
          <Button type="button" size="sm" variant="ghost" onClick={() => setBuka(false)}>
            Batal
          </Button>
          <Button type="button" size="sm" onClick={simpan} disabled={sibuk || !teks.trim()}>
            {sibuk ? "Menyimpan…" : "Simpan"}
          </Button>
        </span>
      </div>
    </div>
  );
}

const jamDari = (iso) =>
  iso
    ? new Date(iso).toLocaleTimeString("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

function StatusPembaca({ pembaca, admin }) {
  if (!pembaca?.aktif) {
    return (
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-900">
        Pembaca email QRIS belum diaktifkan.{" "}
        {admin
          ? "Isi QRIS_GMAIL_USER dan QRIS_GMAIL_APP_PASSWORD (IMAP) atau token Gmail API (QRIS_GMAIL_CLIENT_ID/SECRET/REFRESH_TOKEN) di file .env di VPS, lalu jalankan update."
          : "Hubungi admin."}
      </p>
    );
  }
  const ok = pembaca.terhubung && !pembaca.galat;
  return (
    <div className="space-y-1">
      <p className="flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
        <StatusBadge tone={ok ? "green" : "red"}>{ok ? "Terhubung" : "Terputus"}</StatusBadge>
        <span>Gmail {pembaca.akun}</span>
        <span>· dicek {jamDari(pembaca.terakhir_cek)}</span>
      </p>
      {pembaca.galat ? <p className="text-[12px] text-red-700">{pembaca.galat}</p> : null}
      {admin && pembaca.ditolak?.length ? (
        <details className="text-[11px] text-muted-foreground">
          <summary className="cursor-pointer">Email diabaikan ({pembaca.ditolak.length})</summary>
          <ul className="mt-1 space-y-0.5">
            {pembaca.ditolak.map((d, i) => (
              <li key={i}>
                {jamDari(d.waktu)} · {d.pengirim || "?"} — {d.alasan}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

/** Daftar QRIS masuk hari ini (dari email bank) + pengaturan suara "soundbox". */
export function PanelQrisMasuk({ admin = false }) {
  const { items, pembaca, siap, kalimat } = useQrisMasuk(true);
  const suara = useSuaraQris();
  const cetakOtomatis = useCetakOtomatisQris();
  const belum = items.filter((q) => !q.dipakai);

  return (
    <Panel
      title="QRIS masuk hari ini"
      description="Dibaca otomatis dari email notifikasi bank. Pilih transaksinya saat mencatat pembayaran QRIS."
      actions={
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant={cetakOtomatis ? "default" : "outline"}
            onClick={() => setCetakOtomatisQris(!cetakOtomatis)}
            aria-pressed={cetakOtomatis}
            title="Otomatis cetak kwitansi setelah pembayaran Tunai, QRIS, atau Transfer disimpan (untuk QRIS juga otomatis simpan saat notifikasi masuk)"
          >
            <Printer className="h-4 w-4" />
            {cetakOtomatis ? "Cetak otomatis aktif" : "Cetak otomatis mati"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={suara ? "default" : "outline"}
            onClick={() => setSuaraQris(!suara)}
            aria-pressed={suara}
          >
            {suara ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            {suara ? "Suara aktif" : "Suara mati"}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => tesSuaraQris(kalimat)}>
            Tes suara
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        {siap ? <StatusPembaca pembaca={pembaca} admin={admin} /> : null}
        {siap && admin ? <AturKalimat kalimat={kalimat} /> : null}
        {!items.length ? (
          <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <QrCode className="h-4 w-4" />
            {siap ? "Belum ada QRIS masuk hari ini." : "Memuat…"}
          </p>
        ) : (
          <>
            <p className="text-[12px] text-muted-foreground">
              {items.length} transaksi · {belum.length} belum dipakai · total Rp{" "}
              {rupiah(items.reduce((n, q) => n + (Number(q.nominal) || 0), 0))}
            </p>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {items.map((q) => (
                <li
                  key={q.id}
                  className={cn(
                    "flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 text-[13px]",
                    q.dipakai && "bg-muted/40 text-muted-foreground"
                  )}
                >
                  <span className="tnum w-12 font-semibold">{jamDari(q.waktu_transaksi)}</span>
                  <span className="tnum w-28 text-[15px] font-bold">Rp {rupiah(q.nominal)}</span>
                  <span className="tnum text-[12px]">RRN {q.rrn}</span>
                  <span className="ml-auto">
                    {q.dipakai ? (
                      <StatusBadge tone="gray">
                        Dipakai {q.dipakai_no_lab || ""} {q.dipakai_no_kwitansi || ""}
                      </StatusBadge>
                    ) : (
                      <StatusBadge tone="green">Belum dipakai</StatusBadge>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Panel>
  );
}

/** Pilihan QRIS masuk di form bayar: klik → RRN terisi. Hanya yang nominalnya sama yang bisa dipilih. */
export function PilihQrisMasuk({ total, nilai, onPilih }) {
  const { items, pembaca, siap } = useQrisMasuk(true);
  if (!siap || (!pembaca?.aktif && !items.length)) return null;
  const belum = items.filter((q) => !q.dipakai);
  const urut = [...belum].sort(
    (a, b) => (Number(b.nominal) === total) - (Number(a.nominal) === total)
  );
  return (
    <div className="space-y-1.5">
      <p className="text-[12px] font-semibold text-foreground">
        QRIS masuk hari ini — klik untuk mengisi RRN
      </p>
      {!urut.length ? (
        <p className="text-[12px] text-muted-foreground">
          Belum ada QRIS masuk yang belum dipakai. Tunggu notifikasi, atau isi RRN manual dari
          struk/notifikasi.
        </p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {urut.slice(0, 12).map((q) => {
            const cocok = Number(q.nominal) === total;
            const dipilih = nilai.replace(/\s/g, "") === q.rrn;
            return (
              <button
                key={q.id}
                type="button"
                disabled={!cocok}
                onClick={() => onPilih(q.rrn)}
                title={cocok ? `Pakai RRN ${q.rrn}` : "Nominal tidak sama dengan tagihan"}
                className={cn(
                  "rounded-lg border px-2.5 py-1.5 text-left text-[12px] transition-colors",
                  dipilih
                    ? "border-emerald-500 bg-emerald-50 ring-2 ring-emerald-300"
                    : cocok
                      ? "border-emerald-300 bg-white hover:bg-emerald-50"
                      : "cursor-not-allowed border-border bg-muted/40 text-muted-foreground"
                )}
              >
                <span className="tnum block font-bold">Rp {rupiah(q.nominal)}</span>
                <span className="tnum block text-[11px]">
                  {jamDari(q.waktu_transaksi)} · RRN …{q.rrn.slice(-4)}
                  {q.customer_pan_akhir ? ` · kartu …${q.customer_pan_akhir}` : ""}
                </span>
                {!cocok ? (
                  <span className="block text-[11px] font-semibold text-amber-700">
                    Nominal beda dengan tagihan
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
