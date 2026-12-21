import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { FormHasilOrder } from "@/components/hasil/FormHasilOrder";
import { bacaAntreanWorklist, posisiAntreanWorklist } from "@/lib/worklist";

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

      <FormHasilOrder
        orderId={orderId}
        berikutnya={posisi.berikutnya}
        sisaAntrean={posisi.sisa}
        onLanjutBerikutnya={lanjutBerikutnya}
      />
    </div>
  );
}