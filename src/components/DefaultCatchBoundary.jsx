import { useRouter } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

export function DefaultCatchBoundary({ error }) {
  const router = useRouter();

  return (
    <div role="alert" className="mx-auto flex max-w-xl flex-col items-center gap-3 px-6 py-24 text-center">
      <h1 className="text-[18px] font-bold">Halaman gagal dibuka</h1>
      <p className="break-words text-[13px] text-muted-foreground">
        {error?.message || "Terjadi kesalahan yang tidak dikenal."}
      </p>
      <div className="flex gap-2">
        <Button onClick={() => router.invalidate()}>Coba lagi</Button>
        <Button variant="outline" asChild>
          <a href="/">Ke Beranda</a>
        </Button>
      </div>
    </div>
  );
}
