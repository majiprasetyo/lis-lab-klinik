import { Code128 } from "@/components/barcode/Code128";
import { formatTanggal } from "@/lib/format";
import { namaBersapaan } from "@/lib/pasien";
import "./label.css";

/** Satu label barcode 50 × 25 mm per spesimen (barcode = no. lab + kode jenis). */
export function LabelPrint({ order, specimens = [] }) {
  return (
    <div className="label-sheet">
      {specimens.map((s) => (
        <div className="lbl" key={s.id || s.barcode}>
          <div className="lbl-head">
            <span className="lbl-no">{order.no_lab}</span>
            {order.prioritas === "cito" ? <span className="lbl-cito">CITO</span> : null}
          </div>
          <Code128 value={s.barcode} height={30} className="lbl-bc" />
          <p className="lbl-nama">{namaBersapaan(order)}</p>
          <p className="lbl-meta">
            {formatTanggal(order.tgl_lahir)} · {order.jenis_kelamin} · {s.jenis_spesimen}
          </p>
        </div>
      ))}
    </div>
  );
}