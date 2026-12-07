import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/common/Field";
import { Panel } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { formatTanggalWaktu } from "@/lib/format";
import { arahkanKonsulFn, simpanKlarifikasiFn } from "@/lib/server-fns";

/** Panel klarifikasi surat pengantar pada detail order jalur pengantar_luar. */
export function KlarifikasiPengantarPanel({ order, boleh, onSaved }) {
  const [hasil, setHasil] = useState(order.klarifikasi_hasil || "");
  const [diagnosis, setDiagnosis] = useState(order.diagnosis_klinis || "");
  const [ubah, setUbah] = useState(false);
  const [proses, setProses] = useState("");
  const simpanKlarifikasi = useServerFn(simpanKlarifikasiFn);
  const arahkan = useServerFn(arahkanKonsulFn);

  if (order.sumber_permintaan !== "pengantar_luar") return null;
  if (!order.pengantar_klarifikasi && !order.klarifikasi_hasil) return null;

  const sudah = !!order.klarifikasi_hasil && !ubah;

  async function simpan() {
    if (!hasil.trim()) {
      toast.error("Hasil klarifikasi wajib diisi");
      return;
    }
    if (!diagnosis.trim()) {
      toast.error("Keterangan klinis/diagnosis yang benar wajib diisi");
      return;
    }
    setProses("simpan");
    try {
      await simpanKlarifikasi({
        data: {
          order_id: order.id,
          klarifikasi_hasil: hasil.trim(),
          diagnosis_klinis: diagnosis.trim(),
        },
      });
      setUbah(false);
      toast.success("Klarifikasi pengantar disimpan");
      onSaved?.();
    } catch (err) {
      toast.error(err?.message || "Gagal menyimpan klarifikasi");
    } finally {
      setProses("");
    }
  }

  async function keKonsul() {
    setProses("konsul");
    try {
      await arahkan({ data: { order_id: order.id } });
      toast.success("Order diarahkan ke dokter jaga");
      onSaved?.();
    } catch (err) {
      toast.error(err?.message || "Gagal mengarahkan ke dokter jaga");
    } finally {
      setProses("");
    }
  }

  return (
    <Panel
      title="Klarifikasi pengantar"
      description="Pengantar perlu dikonfirmasi sebelum order dilanjutkan ke sampling"
      actions={
        sudah ? (
          <StatusBadge tone="green">Sudah diklarifikasi</StatusBadge>
        ) : (
          <StatusBadge tone="yellow">Menunggu klarifikasi</StatusBadge>
        )
      }
    >
      {sudah ? (
        <div className="space-y-2 text-[12px]">
          <div>
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
              Hasil klarifikasi
            </p>
            <p className="font-semibold text-foreground">{order.klarifikasi_hasil}</p>
          </div>
          <p className="text-[11px] text-muted-foreground">
            {order.klarifikasi_oleh_email || "—"} · {formatTanggalWaktu(order.klarifikasi_waktu)}
          </p>
          {boleh ? (
            <Button variant="outline" size="sm" onClick={() => setUbah(true)}>
              Ubah klarifikasi
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          <Field
            label="Hasil klarifikasi"
            required
            hint="mis. dikonfirmasi via telepon ke dokter perujuk — diagnosis demam tifoid"
          >
            <Textarea
              rows={2}
              value={hasil}
              onChange={(e) => setHasil(e.target.value)}
              placeholder="Hasil konfirmasi ke dokter/faskes perujuk"
              disabled={!boleh || proses !== ""}
            />
          </Field>
          <Field label="Keterangan klinis/diagnosis yang benar" required>
            <Input
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="Perbarui diagnosis sesuai hasil klarifikasi"
              disabled={!boleh || proses !== ""}
            />
          </Field>
          {boleh ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={simpan} disabled={proses !== ""}>
                {proses === "simpan" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Simpan klarifikasi
              </Button>
              {order.status !== "menunggu_konsul" ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={keKonsul}
                  disabled={proses !== ""}
                >
                  {proses === "konsul" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  Arahkan ke dokter jaga
                </Button>
              ) : null}
            </div>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              Hanya petugas pendaftaran, dokter, dan admin yang dapat mengisi klarifikasi.
            </p>
          )}
        </div>
      )}
    </Panel>
  );
}