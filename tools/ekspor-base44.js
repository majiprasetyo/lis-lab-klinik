// ════════════════════════════════════════════════════════════════════════════
// EKSPOR DATA LIS DARI BASE44 (sekali jalan, saat pindah ke VPS)
//
// Cara pakai:
//   1. Buka aplikasi LIS di Base44 (alamat aplikasi yang biasa dipakai), login sebagai ADMIN.
//   2. Tekan F12 → tab "Console".
//   3. Salin SELURUH isi file ini, tempel di Console, tekan Enter.
//      (Jika Chrome menolak tempel, ketik dulu:  allow pasting  lalu Enter.)
//   4. Tunggu sampai muncul "SELESAI". Browser mengunduh file lis-export-YYYY-MM-DD.json.
//   5. Unggah file itu ke VPS lalu jalankan:  docker compose run --rm app npm run import-data -- /data/lis-export-....json
//
// Skrip ini hanya MEMBACA data dari Base44; tidak ada yang diubah atau dihapus.
// ════════════════════════════════════════════════════════════════════════════
(async () => {
  const APP_ID = "6b0ce9fc5451317d3ec83bb2";
  const ENTITAS = [
    "User", "Setting", "Staff", "Instansi", "KontakFaskes", "AlasanPembebasan", "RejectionReason",
    "Test", "Paket", "ReferenceRange", "CriticalValue", "QuickText", "QuickTextField",
    "Instrument", "InstrumentLog", "Reagent", "QcMaterial", "QcRun", "QcQualitativeRun", "TemperatureLog",
    "Patient", "Order", "OrderItem", "Specimen", "Result", "ResultRevision", "CriticalReport", "Consent",
    "Payment", "SetoranHarian", "TagihanInstansi", "KlaimBpjs", "PrintLog", "Handover",
    "PcareCache", "PcareLog", "SatusehatLog", "SatusehatSubmission",
    "QualityIndicator", "IndicatorValue", "CorrectiveAction", "Incident", "Complaint", "Risk",
    "ControlledDocument", "DocumentAcknowledgement", "EqaCycle", "ComparisonStudy", "MethodVerification",
    "ManagementReview", "Training", "AuditLog",
  ];
  // Nama kolom yang menyimpan rujukan berkas privat (dicari juga di dalam objek/array bersarang).
  const KOLOM_BERKAS = new Set(["logo", "foto", "berkas", "berkas_laporan", "uraian_tugas_berkas", "tanda_tangan", "file_uri", "lampiran"]);

  const token = localStorage.getItem("base44_access_token") || localStorage.getItem("token");
  if (!token) return console.error("❌ Token tidak ditemukan. Pastikan sudah login di aplikasi LIS ini.");
  const H = { Authorization: `Bearer ${token}`, "X-App-Id": APP_ID };
  const api = (p) => `/api/apps/${APP_ID}${p}`;

  async function ambilSemua(nama) {
    const semua = [];
    for (let skip = 0; ; skip += 1000) {
      const r = await fetch(api(`/entities/${nama}?limit=1000&skip=${skip}&sort=created_date`), { headers: H });
      if (r.status === 404) return { data: [], catatan: "tidak ada" };
      if (!r.ok) throw new Error(`${nama}: HTTP ${r.status} ${await r.text()}`);
      const rows = await r.json();
      const list = Array.isArray(rows) ? rows : rows.items || [];
      semua.push(...list);
      if (list.length < 1000) break;
    }
    return { data: semua };
  }

  const hasil = { format: "lis-export-v1", app_id: APP_ID, diekspor: new Date().toISOString(), entitas: {}, berkas: {}, galat: [] };

  for (const nama of ENTITAS) {
    try {
      const { data } = await ambilSemua(nama);
      hasil.entitas[nama] = data;
      console.log(`✔ ${nama}: ${data.length} baris`);
    } catch (e) {
      hasil.galat.push(String(e.message || e));
      console.warn(`⚠ ${nama}:`, e.message || e);
    }
  }

  // Kumpulkan rujukan berkas.
  const rujukan = new Set();
  const jelajah = (v, kunci) => {
    if (typeof v === "string") {
      if (KOLOM_BERKAS.has(kunci) && v && !v.startsWith("data:")) rujukan.add(v);
    } else if (Array.isArray(v)) v.forEach((x) => jelajah(x, kunci));
    else if (v && typeof v === "object") Object.entries(v).forEach(([k, x]) => jelajah(x, k));
  };
  Object.values(hasil.entitas).forEach((rows) => rows.forEach((r) => jelajah(r, "")));
  console.log(`Berkas yang dirujuk: ${rujukan.size}`);

  const keBase64 = (blob) =>
    new Promise((ok, gagal) => {
      const fr = new FileReader();
      fr.onload = () => ok(String(fr.result).split(",")[1]);
      fr.onerror = gagal;
      fr.readAsDataURL(blob);
    });

  for (const uri of rujukan) {
    try {
      let url = uri;
      if (!/^https?:\/\//.test(uri)) {
        const r = await fetch(api(`/integration-endpoints/Core/CreateFileSignedUrl`), {
          method: "POST",
          headers: { ...H, "Content-Type": "application/json" },
          body: JSON.stringify({ file_uri: uri, expires_in: 600 }),
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        url = (await r.json()).signed_url;
      }
      const f = await fetch(url);
      if (!f.ok) throw new Error(`unduh HTTP ${f.status}`);
      const blob = await f.blob();
      const nama = decodeURIComponent(new URL(url, location.href).pathname.split("/").pop() || "berkas");
      hasil.berkas[uri] = { nama, mime: blob.type, base64: await keBase64(blob) };
      console.log(`✔ berkas ${nama} (${Math.round(blob.size / 1024)} KB)`);
    } catch (e) {
      hasil.galat.push(`berkas ${uri}: ${e.message || e}`);
      console.warn(`⚠ berkas ${uri}:`, e.message || e);
    }
  }

  const blob = new Blob([JSON.stringify(hasil)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `lis-export-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  const total = Object.values(hasil.entitas).reduce((n, r) => n + r.length, 0);
  console.log(`%cSELESAI — ${total} baris, ${Object.keys(hasil.berkas).length} berkas, ${hasil.galat.length} galat`, "font-weight:bold;color:green");
  if (hasil.galat.length) console.table(hasil.galat);
})();
