import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AlertTriangle, ArrowLeft, ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { FormHasilOrder } from "@/components/hasil/FormHasilOrder";
import { RiwayatLama } from "@/components/pasien/RiwayatLama";
import { bacaAntreanWorklist, posisiAntreanWorklist } from "@/lib/worklist";
import { daftarAktif } from "@/lib/lab-api";

/**
 * Hasil alat bisa masuk lewat bridge sebelum sampling dicatat di LIS. Ingatkan petugas agar
 * sampling tetap dicatat (waktu ambil, pengambil, identitas) sebelum hasil diverifikasi.
 */
function PeringatanBelumSampling({ orderId }) {
  const [tabung, setTabung] = useState([]);
  useEffect(() => {
    let batal = false;
    setTabung([]);
    daftarAktif("Specimen", { order_id: orderId, status: "menunggu_sampling" }, { limit: 50 })
      .then((r) => !batal && setTabung(r))
      .catch(() => {});
    return () => {
      batal = true;
    };
  }, [orderId]);
  if (!tabung.length) return null;
  const jenis = [...new Set(tabung.map((t) => t.jenis_spesimen).filter(Boolean))].join(", ");
  return (
    <div
      role="alert"
      className="mb-3 flex flex-wrap items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-[13px] text-amber-950"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          Sampling belum dicatat: {tabung.length} tabung ({jenis})
        </p>
        <p className="text-[12px]">
          Hasil sudah masuk, tetapi pengambilan sampel belum dicatat di LIS. Catat sampling dulu
          (waktu ambil, pengambil, identitas pasien) sebelum hasil diverifikasi.
        </p>
      </div>
      <Button asChild size="sm" variant="outline" className="h-8 border-amber-400 bg-white">
        <Link to="/sampling">Buka Sampling</Link>
      </Button>
    </div>
  );
}

export const Route = createFileRoute("/_authed/input-hasil/$orderId")({
  component: WorklistOrderPage,
  head: () => ({ meta: [{ title: "Input Hasil · LIS Labkes Purwakarta" }] }),
});

function WorklistOrderPage() {
  const { orderId } = Route.useParams();
  const navigate = useNavigate();
  const [antrean, setAntrean] = useState([]);

  useEffect(() => {
    setAntrean(bacaAntreanWorklist());
  }, [orderId]);

  const posisi = useMemo(() => posisiAntreanWorklist(antrean, orderId), [antrean, orderId]);

  const lanjutBerikutnya = useCallback(
    (target) => {
      if (!target?.id) return;
      navigate({ to: "/input-hasil/$orderId", params: { orderId: target.id } });
    },
    [navigate]
  );

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Link
          to="/worklist"
          className="inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:underline"
        >
          <ArrowLeft className="h-3 w-3" />
          Worklist hasil
        </Link>

        {posisi.total > 0 ? (
          <div className="ml-auto flex flex-wrap items-center gap-1.5 text-[12px]">
            {posisi.index >= 0 ? (
              <span className="tnum text-[11px] text-muted-foreground">
                Order {posisi.index + 1} / {posisi.total}
              </span>
            ) : null}
            {posisi.sebelumnya ? (
              <Button asChild size="sm" variant="outline" className="h-7 gap-1 px-2 text-[11px]">
                <Link
                  to="/input-hasil/$orderId"
                  params={{ orderId: posisi.sebelumnya.id }}
                  title={`Buka ${posisi.sebelumnya.no_lab} (${posisi.sebelumnya.nama_pasien})`}
                >
                  <ArrowLeft className="h-3 w-3" />
                  Sebelumnya
                </Link>
              </Button>
            ) : null}
            {posisi.berikutnya ? (
              <Button asChild size="sm" variant="outline" className="h-7 gap-1 px-2 text-[11px]">
                <Link
                  to="/input-hasil/$orderId"
                  params={{ orderId: posisi.berikutnya.id }}
                  title={`Buka ${posisi.berikutnya.no_lab} (${posisi.berikutnya.nama_pasien})`}
                >
                  Berikutnya: {posisi.berikutnya.no_lab}
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <PageHeader
        title="Input hasil pemeriksaan"
        description="Isi seluruh pemeriksaan order ini dalam satu form, lalu verifikasi (Ctrl+Enter)"
      />

      <PeringatanBelumSampling orderId={orderId} />

      <RiwayatLama orderId={orderId} ringkas className="mb-3" />

      <FormHasilOrder
        orderId={orderId}
        berikutnya={posisi.berikutnya}
        sisaAntrean={posisi.sisa}
        onLanjutBerikutnya={lanjutBerikutnya}
      />
    </div>
  );
}
