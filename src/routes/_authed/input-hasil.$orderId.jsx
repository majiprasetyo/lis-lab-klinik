import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { FormHasilOrder } from "@/components/hasil/FormHasilOrder";

export const Route = createFileRoute("/_authed/input-hasil/$orderId")({
  component: WorklistOrderPage,
  head: () => ({ meta: [{ title: "Input Hasil · LIS Labkes Purwakarta" }] }),
});

function WorklistOrderPage() {
  const { orderId } = Route.useParams();

  return (
    <div>
      <Link
        to="/worklist"
        className="mb-2 inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:underline"
      >
        <ArrowLeft className="h-3 w-3" />
        Worklist hasil
      </Link>

      <PageHeader
        title="Input hasil pemeriksaan"
        description="Isi seluruh pemeriksaan order ini dalam satu form, lalu verifikasi"
      />

      <FormHasilOrder orderId={orderId} />
    </div>
  );
}