import {
  LayoutDashboard,
  UsersRound,
  UserRoundCheck,
  FlaskConical,
  Ban,
  ScrollText,
  ClipboardPlus,
  ClipboardList,
  ClipboardCheck,
  ShieldCheck,
  FileBarChart,
  Users,
  Droplets,
  Barcode,
  PackageCheck,
  Package,
  Handshake,
  Timer,
  Settings,
  Activity,
  LineChart,
  TestTube,
  Wrench,
  Award,
  ArrowLeftRight,
  BadgeCheck,
  Layers,
  Microscope,
  ListChecks,
  Boxes,
  Thermometer,
  Target,
  ShieldAlert,
  MessagesSquare,
  AlertTriangle,
  Siren,
  FileText,
  FolderCheck,
  Plug,
  History,
  Stethoscope,
  FileHeart,
  Wallet,
  ReceiptText,
  Building2,
  Undo2,
  Landmark,
  Zap,
  FileSpreadsheet,
  Send,
  Megaphone,
  MessageCircle,
} from "lucide-react";
import {
  canAksesWorklist,
  canHandleSpecimen,
  canLihatRekapKritis,
  canLihatTat,
  canManageMaster,
  canManageUsers,
  canRegister,
  canSerahHasil,
  canValidasiHasil,
  canViewAudit,
  canLihatMutu,
  canLihatSkm,
  canLihatFasilitas,
  canLihatInsiden,
  canManageSatusehat,
  canKonsul,
  isDokter,
  canLihatKasir,
  canKasir,
  canSetujuiBatal,
  canManagePcare,
  canKirimPcare,
  isAdmin,
} from "@/lib/roles";

export const GRUP_DEFAULT_TERBUKA = ["Pelayanan Lab", "Kasir & Pembayaran"];

export const NAV_ITEMS = [
  { to: "/", label: "Beranda", icon: LayoutDashboard },

  // Pelayanan Lab (operasional harian)
  {
    to: "/antrean",
    label: "Panggil Antrean",
    icon: Megaphone,
    visible: canRegister,
    grup: "Pelayanan Lab",
  },
  {
    to: "/pendaftaran",
    label: "Pendaftaran Pasien",
    icon: ClipboardPlus,
    visible: canRegister,
    grup: "Pelayanan Lab",
  },
  {
    to: "/kolektif",
    label: "MCU & Kolektif Instansi",
    icon: UsersRound,
    visible: (u) =>
      canRegister(u) ||
      canLihatKasir(u) ||
      ["analis", "validator", "pimpinan", "dokter"].includes(u?.lab_role),
    grup: "Pelayanan Lab",
  },
  {
    to: "/konsul",
    label: "Konsultasi Dokter",
    icon: Stethoscope,
    visible: canKonsul,
    grup: "Pelayanan Lab",
  },
  {
    to: "/sampling",
    label: "Sampling",
    icon: Droplets,
    visible: canHandleSpecimen,
    grup: "Pelayanan Lab",
  },
  {
    to: "/penerimaan",
    label: "Penerimaan Spesimen",
    icon: PackageCheck,
    visible: canHandleSpecimen,
    grup: "Pelayanan Lab",
  },
  {
    to: "/worklist",
    label: "Worklist Hasil",
    icon: ClipboardCheck,
    visible: canAksesWorklist,
    grup: "Pelayanan Lab",
  },
  {
    to: "/validasi",
    label: "Validasi Hasil",
    icon: ShieldCheck,
    visible: canValidasiHasil,
    grup: "Pelayanan Lab",
  },
  {
    to: "/order",
    label: "Daftar Kunjungan",
    icon: ClipboardList,
    visible: (u) => !isDokter(u),
    grup: "Pelayanan Lab",
  },
  {
    to: "/serah-hasil",
    label: "Serah Hasil",
    icon: Handshake,
    visible: canSerahHasil,
    grup: "Pelayanan Lab",
  },

  // Kasir & Pembayaran
  {
    to: "/kasir",
    label: "Kasir",
    icon: Wallet,
    visible: canLihatKasir,
    grup: "Kasir & Pembayaran",
  },
  {
    to: "/kasir/rekap",
    label: "Rekap & Setoran",
    icon: ReceiptText,
    visible: canLihatKasir,
    grup: "Kasir & Pembayaran",
  },
  {
    to: "/tagihan-instansi",
    label: "Tagihan Instansi",
    icon: Building2,
    visible: canLihatKasir,
    grup: "Kasir & Pembayaran",
  },
  {
    to: "/kasir/klaim-bpjs",
    label: "Rekap Klaim BPJS",
    icon: FileSpreadsheet,
    visible: canKasir,
    grup: "Kasir & Pembayaran",
  },
  {
    to: "/pcare-antrian",
    label: "Antrean Kirim PCare",
    icon: Send,
    visible: canKirimPcare,
    grup: "Kasir & Pembayaran",
  },
  {
    to: "/kasir/pembatalan",
    label: "Pembatalan Bayar",
    icon: Undo2,
    visible: canSetujuiBatal,
    grup: "Kasir & Pembayaran",
  },
  {
    to: "/kasir/master",
    label: "Pengaturan Kasir",
    icon: Landmark,
    visible: isAdmin,
    grup: "Kasir & Pembayaran",
  },

  // Laporan & Kritis
  {
    to: "/rekap-nilai-kritis",
    label: "Rekap Nilai Kritis",
    icon: FileBarChart,
    visible: canLihatRekapKritis,
    grup: "Laporan & Kritis",
  },
  {
    to: "/laporan-tat",
    label: "Laporan TAT",
    icon: Timer,
    visible: canLihatTat,
    grup: "Laporan & Kritis",
  },

  // Pemantapan Mutu
  {
    to: "/qc",
    label: "Input QC Harian",
    icon: Activity,
    visible: canLihatMutu,
    grup: "Pemantapan Mutu",
  },
  {
    to: "/bahan-qc",
    label: "Bahan Kontrol QC",
    icon: Layers,
    visible: canLihatMutu,
    grup: "Pemantapan Mutu",
  },
  {
    to: "/grafik-qc",
    label: "Grafik Levey-Jennings",
    icon: LineChart,
    visible: canLihatMutu,
    grup: "Pemantapan Mutu",
  },
  {
    to: "/kualitatif-qc",
    label: "QC Kualitatif",
    icon: TestTube,
    visible: canLihatMutu,
    grup: "Pemantapan Mutu",
  },
  {
    to: "/tindakan-perbaikan",
    label: "Tindakan Perbaikan",
    icon: Wrench,
    visible: canLihatMutu,
    grup: "Pemantapan Mutu",
  },
  {
    to: "/pme",
    label: "PME / Uji Profisiensi",
    icon: Award,
    visible: canLihatMutu,
    grup: "Pemantapan Mutu",
  },
  {
    to: "/uji-banding",
    label: "Uji Banding Alat",
    icon: ArrowLeftRight,
    visible: canLihatMutu,
    grup: "Pemantapan Mutu",
  },
  {
    to: "/verifikasi-metode",
    label: "Verifikasi Metode",
    icon: BadgeCheck,
    visible: canLihatMutu,
    grup: "Pemantapan Mutu",
  },
  {
    to: "/rekap-pmi",
    label: "Rekap PMI Bulanan",
    icon: FileBarChart,
    visible: canLihatMutu,
    grup: "Pemantapan Mutu",
  },

  // Mutu & Keselamatan
  {
    to: "/dasbor-mutu",
    label: "Dasbor Mutu",
    icon: Target,
    visible: canLihatMutu,
    grup: "Mutu & Keselamatan",
  },
  {
    to: "/register-risiko",
    label: "Register Risiko",
    icon: ShieldAlert,
    visible: canLihatMutu,
    grup: "Mutu & Keselamatan",
  },
  {
    to: "/keluhan",
    label: "Keluhan Pelanggan",
    icon: MessagesSquare,
    visible: canLihatMutu,
    grup: "Mutu & Keselamatan",
  },
  {
    to: "/skm-rekap",
    label: "Survei Kepuasan (SKM)",
    icon: ClipboardCheck,
    visible: canLihatSkm,
    grup: "Mutu & Keselamatan",
  },
  {
    to: "/insiden",
    label: "Daftar Insiden",
    icon: AlertTriangle,
    visible: canLihatInsiden,
    grup: "Mutu & Keselamatan",
  },
  {
    to: "/lapor-insiden",
    label: "Lapor Insiden",
    icon: Siren,
    grup: "Mutu & Keselamatan",
  },
  {
    to: "/dokumen",
    label: "Dokumen Mutu",
    icon: FileText,
    grup: "Mutu & Keselamatan",
  },
  {
    to: "/tinjauan-manajemen",
    label: "Tinjauan Manajemen",
    icon: ClipboardList,
    visible: canLihatInsiden,
    grup: "Mutu & Keselamatan",
  },
  {
    to: "/bukti-akreditasi",
    label: "Bukti Akreditasi",
    icon: FolderCheck,
    visible: canLihatMutu,
    grup: "Mutu & Keselamatan",
  },

  // Fasilitas & SDM
  {
    to: "/alat",
    label: "Daftar Alat",
    icon: Microscope,
    visible: canLihatFasilitas,
    grup: "Fasilitas & SDM",
  },
  {
    to: "/log-alat",
    label: "Log Harian Alat",
    icon: ListChecks,
    visible: canLihatFasilitas,
    grup: "Fasilitas & SDM",
  },
  {
    to: "/reagen",
    label: "Reagen & Bahan",
    icon: Boxes,
    visible: canLihatFasilitas,
    grup: "Fasilitas & SDM",
  },
  {
    to: "/log-suhu",
    label: "Log Suhu",
    icon: Thermometer,
    visible: canLihatFasilitas,
    grup: "Fasilitas & SDM",
  },
  {
    to: "/staff",
    label: "Data Pegawai",
    icon: UserRoundCheck,
    visible: canLihatFasilitas,
    grup: "Fasilitas & SDM",
  },

  // Data & Master
  {
    to: "/pasien",
    label: "Data Pasien",
    icon: Users,
    grup: "Data & Master",
  },
  {
    to: "/master-pemeriksaan",
    label: "Master Pemeriksaan",
    icon: FlaskConical,
    visible: (u) => !isDokter(u),
    grup: "Data & Master",
  },
  {
    to: "/paket",
    label: "Paket Pemeriksaan",
    icon: Package,
    grup: "Data & Master",
  },
  {
    to: "/alasan-penolakan",
    label: "Alasan Penolakan",
    icon: Ban,
    visible: (u) => !isDokter(u),
    grup: "Data & Master",
  },
  {
    to: "/quick-text",
    label: "Teks Cepat",
    icon: Zap,
    visible: isAdmin,
    grup: "Data & Master",
  },
  {
    to: "/surat-sehat",
    label: "Pengaturan Surat Sehat",
    icon: FileHeart,
    visible: (u) => canKonsul(u) || canManageMaster(u),
    grup: "Data & Master",
  },
  {
    to: "/pengaturan-barcode",
    label: "Pengaturan Barcode Label",
    icon: Barcode,
    visible: canHandleSpecimen,
    grup: "Data & Master",
  },

  // Integrasi
  {
    to: "/whatsapp",
    label: "Integrasi WhatsApp",
    icon: MessageCircle,
    visible: isAdmin,
    grup: "Integrasi",
  },
  {
    to: "/satusehat",
    label: "Integrasi SATUSEHAT",
    icon: Plug,
    visible: canManageSatusehat,
    grup: "Integrasi",
  },
  {
    to: "/satusehat-log",
    label: "Log SATUSEHAT",
    icon: History,
    visible: canManageSatusehat,
    grup: "Integrasi",
  },
  {
    to: "/pcare-log",
    label: "Log PCare",
    icon: History,
    visible: canManagePcare,
    grup: "Integrasi",
  },

  // Administrasi & Sistem
  {
    to: "/pengguna",
    label: "Pengguna & Peran",
    icon: UsersRound,
    visible: canManageUsers,
    grup: "Administrasi & Sistem",
  },
  {
    to: "/audit-log",
    label: "Log Audit",
    icon: ScrollText,
    visible: canViewAudit,
    grup: "Administrasi & Sistem",
  },
  {
    to: "/pengaturan",
    label: "Pengaturan",
    icon: Settings,
    visible: canManageMaster,
    grup: "Administrasi & Sistem",
  },
];

export function navUntuk(user, { terimaOtomatis = false } = {}) {
  return NAV_ITEMS.filter((item) => (item.visible ? item.visible(user) : true)).map((item) =>
    // Penerimaan dicatat di buku ekspedisi: halaman tinggal untuk tolak, rekap & pemusnahan.
    terimaOtomatis && item.to === "/penerimaan" ? { ...item, label: "Penolakan Spesimen" } : item
  );
}

/**
 * Mengelompokkan item navigasi sambil mempertahankan urutan kemunculannya:
 * mengembalikan array `{ grup: string | null, items: NavItem[] }`.
 */
export function kelompokkanNav(items) {
  const hasil = [];
  const indeksGrup = new Map();
  for (const item of items) {
    const kunci = item.grup ?? null;
    if (indeksGrup.has(kunci)) {
      hasil[indeksGrup.get(kunci)].items.push(item);
    } else {
      indeksGrup.set(kunci, hasil.length);
      hasil.push({ grup: kunci, items: [item] });
    }
  }
  return hasil;
}

/**
 * Menentukan `item.to` yang paling spesifik cocok dengan `pathname` saat ini
 * (menghindari `/pengaturan` ikut menyala saat berada di `/pengaturan-barcode`
 * atau `/kasir` ikut menyala di `/kasir/rekap`).
 */
export function ruteAktifUntuk(items, pathname) {
  let terbaik = null;
  for (const item of items) {
    const cocok =
      item.to === "/"
        ? pathname === "/"
        : pathname === item.to || pathname.startsWith(`${item.to}/`);
    if (cocok && (!terbaik || item.to.length > terbaik.length)) {
      terbaik = item.to;
    }
  }
  return terbaik;
}
