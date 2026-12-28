import {
  Activity,
  Bug,
  ClipboardList,
  Droplet,
  Droplets,
  FlaskConical,
  Microscope,
  MoreHorizontal,
  Pill,
  Shield,
  Stethoscope,
  TestTube,
} from "lucide-react";

/** Ikon untuk nama bagian/kategori pemeriksaan (cocok sebagian, tanpa peka huruf). */
export function ikonBagian(nama) {
  const n = String(nama || "").toLowerCase();
  if (/^(mcu|skrining)/.test(n)) return Stethoscope;
  if (/hemato|darah/.test(n)) return Droplet;
  if (/kimia/.test(n)) return FlaskConical;
  if (/imuno|sero/.test(n)) return Shield;
  if (/mikro|parasit|bakteri/.test(n)) return Microscope;
  if (/urin/.test(n)) return TestTube;
  if (/feses|tinja/.test(n)) return Bug;
  if (/toksik|napza|narko/.test(n)) return Pill;
  if (/fisik|umum|dokter/.test(n)) return Stethoscope;
  if (/ekg|jantung/.test(n)) return Activity;
  if (/cair|lain/.test(n)) return n.includes("lain") ? MoreHorizontal : Droplets;
  return ClipboardList;
}
