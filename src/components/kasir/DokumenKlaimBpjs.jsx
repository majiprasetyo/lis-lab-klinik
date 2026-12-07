import { SptjmKlaim } from "./dokumen/SptjmKlaim";
import { SuratPernyataanKlaim } from "./dokumen/SuratPernyataanKlaim";
import { KuitansiKlaim } from "./dokumen/KuitansiKlaim";

/** Gabungan dokumen klaim terpilih — satu dokumen per halaman A4. */
export function DokumenKlaimBpjs({ data, logoUrl }) {
  if (!data) return null;
  const { klaim, setting, dokumen } = data;

  const halaman = [];
  if (dokumen?.sptjm) {
    halaman.push({
      kunci: "sptjm",
      isi: <SptjmKlaim klaim={klaim} setting={setting} logoUrl={logoUrl} />,
    });
  }
  if (dokumen?.pernyataan) {
    halaman.push({
      kunci: "pernyataan",
      isi: <SuratPernyataanKlaim klaim={klaim} setting={setting} logoUrl={logoUrl} />,
    });
  }
  if (dokumen?.kuitansi && Number(klaim?.nominal_layak) > 0) {
    halaman.push({
      kunci: "kuitansi",
      isi: <KuitansiKlaim klaim={klaim} setting={setting} logoUrl={logoUrl} />,
    });
  }

  return (
    <div className="bg-white">
      {halaman.map((h, i) => (
        <div key={h.kunci} className={i < halaman.length - 1 ? "break-after-page" : ""}>
          {h.isi}
        </div>
      ))}
    </div>
  );
}