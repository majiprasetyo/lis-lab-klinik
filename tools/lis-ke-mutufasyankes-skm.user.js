// ==UserScript==
// @name         LIS Labkes Purwakarta → Mutu Fasyankes (Kepuasan Pasien / SKM)
// @namespace    https://lis.labkespurwakarta.com/
// @version      1.0.0
// @description  Sinkronkan responden SKM (U1–U9) dari LIS Labkes Purwakarta ke form Input Kepuasan Pasien di mutufasyankes.kemkes.go.id tanpa input manual satu per satu.
// @match        https://mutufasyankes.kemkes.go.id/survei_kepuasan/form_survei_kepuasan*
// @match        https://mutufasyankes.kemkes.go.id/index.php/survei_kepuasan/form_survei_kepuasan*
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @connect      lis.labkespurwakarta.com
// @connect      *
// @run-at       document-idle
// ==/UserScript==

/*
 * Cara kerja:
 * 1. Saat petugas membuka halaman Input Kepuasan Pasien di mutufasyankes.kemkes.go.id (sudah login),
 *    panel sinkronisasi LIS muncul di pojok kanan bawah.
 * 2. Script mengambil daftar responden SKM bulan terpilih yang belum tersinkron dari endpoint
 *    `GET <LIS>/api/ekspor-mutufasyankes?bulan=YYYY-MM` (header Authorization: Bearer <kunci>).
 * 3. Script mengisi #bulan, #unit, #nomor, dan #u1..#u9 secara berurutan, menekan tombol SIMPAN
 *    bawaan portal (`simpan(1)`), menunggu respons HTTP 200 dari server Kemenkes, lalu menandai
 *    responden tersebut sudah terkirim di LIS (`POST <LIS>/api/ekspor-mutufasyankes`) agar aman
 *    dijalankan ulang tanpa duplikasi.
 */
(function () {
  "use strict";

  const DEFAULT_LIS = "https://lis.labkespurwakarta.com";
  const JEDA_ANTAR_ITEM_MS = 950;
  const TIMEOUT_SIMPAN_MS = 15000;

  const getLisUrl = () => String(GM_getValue("mf_lis_url", DEFAULT_LIS) || DEFAULT_LIS).replace(/\/+$/, "");
  const getKey = () => String(GM_getValue("mf_sync_key", "") || "").trim();

  // ── Menu Tampermonkey ────────────────────────────────────────────────────
  GM_registerMenuCommand("Atur kunci sinkron LIS (MUTUFASYANKES_SYNC_KEY)", () => {
    const k = prompt("Tempel MUTUFASYANKES_SYNC_KEY dari file .env server LIS:", getKey());
    if (k !== null) {
      GM_setValue("mf_sync_key", k.trim());
      muatAntrean();
    }
  });

  GM_registerMenuCommand("Atur URL server LIS", () => {
    const u = prompt("Alamat server LIS (tanpa garis miring akhir):", getLisUrl());
    if (u !== null && u.trim()) {
      GM_setValue("mf_lis_url", u.trim().replace(/\/+$/, ""));
      muatAntrean();
    }
  });

  GM_registerMenuCommand("Uji koneksi ke LIS", async () => {
    const r = await reqLis("GET", "/api/ekspor-mutufasyankes?cek=1");
    if (r.status === 200 && r.j?.ok) {
      alert(`Koneksi LIS berhasil!\nServer: ${getLisUrl()}\nAkun sinkron: ${r.j.akun}`);
    } else {
      alert(`Koneksi gagal (HTTP ${r.status}): ${r.j?.detail || "Periksa URL dan kunci di menu Tampermonkey."}`);
    }
  });

  // ── Helper HTTP ke LIS ───────────────────────────────────────────────────
  function reqLis(method, path, body = null) {
    return new Promise((resolve) => {
      const headers = { Authorization: `Bearer ${getKey()}` };
      if (body !== null) headers["Content-Type"] = "application/json";
      GM_xmlhttpRequest({
        method,
        url: `${getLisUrl()}${path}`,
        headers,
        data: body !== null ? JSON.stringify(body) : undefined,
        timeout: 30000,
        onload: (r) => {
          let j = {};
          try {
            j = JSON.parse(r.responseText || "{}");
          } catch {
            /* respons bukan JSON */
          }
          resolve({ status: r.status, j });
        },
        onerror: () => resolve({ status: 0, j: { detail: "Server LIS tidak dapat dihubungi" } }),
        ontimeout: () => resolve({ status: 0, j: { detail: "Server LIS timeout" } }),
      });
    });
  }

  const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));

  function bulanHalaman() {
    const el = document.getElementById("bulan");
    const v = String(el?.value || "").trim();
    if (/^\d{4}-\d{2}$/.test(v)) return v;
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  }

  function daftarUnitHalaman() {
    const sel = document.getElementById("unit");
    if (!sel) return ["LABORATORIUM KLINIK"];
    return Array.from(sel.options)
      .map((o) => String(o.value || "").trim())
      .filter(Boolean);
  }

  // Ambil nomor responden tertinggi untuk bulan (YYYY-MM) di portal Mutu Fasyankes
  // agar penomoran otomatis melanjutkan urutan yang sudah ada.
  async function cariNomorTerakhir(bulanYm) {
    const [tahun, bln] = String(bulanYm || "").split("-");
    const blnInt = String(Number(bln || 0));
    let maks = 0;

    // 1) Cek baris yang sedang tampil di tabel #example
    document.querySelectorAll("#example tbody tr").forEach((tr) => {
      const tds = tr.querySelectorAll("td");
      if (tds.length < 6) return;
      const b = String(tds[2]?.textContent || "").trim();
      const t = String(tds[3]?.textContent || "").trim();
      const no = parseInt(String(tds[5]?.textContent || "").trim(), 10);
      if ((b === bln || b === blnInt) && t === tahun && Number.isFinite(no) && no > maks) {
        maks = no;
      }
    });

    // 2) Coba ambil 200 baris terbaru lewat endpoint DataTables bawaan portal
    try {
      const form = new URLSearchParams({
        draw: "1",
        start: "0",
        length: "200",
        "search[value]": "",
        "search[regex]": "false",
      });
      const r = await fetch("/index.php/survei_kepuasan/get_data", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          "X-Requested-With": "XMLHttpRequest",
          Accept: "application/json, text/javascript, */*; q=0.01",
        },
        body: form.toString(),
      });
      if (r.ok) {
        const j = await r.json();
        for (const row of j?.data || []) {
          const b = String(row?.[2] || "").trim();
          const t = String(row?.[3] || "").trim();
          const no = parseInt(String(row?.[5] || "").trim(), 10);
          if ((b === bln || b === blnInt) && t === tahun && Number.isFinite(no) && no > maks) {
            maks = no;
          }
        }
      }
    } catch {
      /* fallback ke angka tabel DOM saja */
    }

    return maks;
  }

  function aturNilaiInput(id, nilai) {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Elemen #${id} tidak ditemukan di halaman`);
    el.value = String(nilai);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function tutupDialogKonfirmasi() {
    const selectors = [
      ".swal-button--confirm",
      ".sweet-alert button.confirm",
      ".swal2-confirm",
      ".ajs-button.ajs-ok",
    ];
    for (const s of selectors) {
      const btn = document.querySelector(s);
      if (btn && btn.offsetParent !== null) {
        btn.click();
        return true;
      }
    }
    return false;
  }

  /**
   * Mengisi form bawaan Mutu Fasyankes lalu memicu `simpan(1)` dan menunggu
   * respons XHR simpan yang bukan `get_data` / `konten_survei_kepuasan`.
   */
  function kirimSatuKePortal({ bulan, unit, nomor, u1, u2, u3, u4, u5, u6, u7, u8, u9 }) {
    return new Promise((resolve, reject) => {
      const btnSimpan = document.querySelector('button[onclick*="simpan"]');
      if (!btnSimpan && typeof unsafeWindow.simpan !== "function") {
        reject(new Error("Tombol SIMPAN tidak ditemukan di halaman."));
        return;
      }

      const unitTersedia = daftarUnitHalaman();
      const unitPakai = unitTersedia.includes(unit)
        ? unit
        : unitTersedia.includes("LABORATORIUM KLINIK")
          ? "LABORATORIUM KLINIK"
          : unitTersedia[0] || "";
      if (!unitPakai) {
        reject(new Error("Pilihan Unit/Ruangan di halaman kosong."));
        return;
      }

      try {
        aturNilaiInput("bulan", bulan);
        aturNilaiInput("unit", unitPakai);
        aturNilaiInput("nomor", nomor);
        aturNilaiInput("u1", u1);
        aturNilaiInput("u2", u2);
        aturNilaiInput("u3", u3);
        aturNilaiInput("u4", u4);
        aturNilaiInput("u5", u5);
        aturNilaiInput("u6", u6);
        aturNilaiInput("u7", u7);
        aturNilaiInput("u8", u8);
        aturNilaiInput("u9", u9);
      } catch (e) {
        reject(e);
        return;
      }

      let selesai = false;
      const win = unsafeWindow;
      const origOpen = win.XMLHttpRequest.prototype.open;
      const origSend = win.XMLHttpRequest.prototype.send;

      const bersihkan = () => {
        win.XMLHttpRequest.prototype.open = origOpen;
        win.XMLHttpRequest.prototype.send = origSend;
        clearTimeout(timer);
      };

      const timer = setTimeout(() => {
        if (selesai) return;
        selesai = true;
        bersihkan();
        reject(new Error("Timeout menunggu respons simpan dari portal Kemenkes."));
      }, TIMEOUT_SIMPAN_MS);

      win.XMLHttpRequest.prototype.open = function (method, url, ...rest) {
        this.__mfMethod = String(method || "").toUpperCase();
        this.__mfUrl = String(url || "");
        return origOpen.call(this, method, url, ...rest);
      };

      win.XMLHttpRequest.prototype.send = function (body) {
        const url = this.__mfUrl || "";
        const method = this.__mfMethod || "";
        const bukanSimpan =
          /get_data|konten_survei_kepuasan/i.test(url) || method !== "POST";

        if (!bukanSimpan) {
          this.addEventListener("loadend", () => {
            if (selesai) return;
            selesai = true;
            bersihkan();
            const status = this.status;
            const teks = String(this.responseText || "");
            if (status >= 200 && status < 300) {
              if (/login|sign.?in|unauthorized/i.test(teks) && /<form/i.test(teks)) {
                reject(new Error("Sesi login Mutu Fasyankes kedaluwarsa. Silakan login ulang."));
                return;
              }
              setTimeout(tutupDialogKonfirmasi, 250);
              resolve({ status, unitPakai });
            } else {
              reject(new Error(`Portal Kemenkes menolak simpan (HTTP ${status}).`));
            }
          });
        }
        return origSend.call(this, body);
      };

      try {
        if (btnSimpan) btnSimpan.click();
        else unsafeWindow.simpan(1);
      } catch (e) {
        if (!selesai) {
          selesai = true;
          bersihkan();
          reject(e);
        }
      }
    });
  }

  // ── Panel Kontrol Mengambang ─────────────────────────────────────────────
  const panel = document.createElement("div");
  panel.id = "lis-mf-sync-panel";
  panel.style.cssText =
    "position:fixed;right:14px;bottom:14px;z-index:99999;width:320px;" +
    "font:12px/1.45 system-ui,-apple-system,sans-serif;background:#ffffff;color:#0f172a;" +
    "border:1px solid #cbd5e1;border-radius:12px;box-shadow:0 10px 25px rgba(15,23,42,.18);overflow:hidden;";

  panel.innerHTML = `
    <div id="lis-mf-head" style="background:#0f766e;color:#fff;padding:8px 12px;display:flex;align-items:center;justify-content:space-between;cursor:pointer;">
      <div>
        <div style="font-weight:700;font-size:12.5px;">LIS → Mutu Fasyankes (SKM)</div>
        <div id="lis-mf-sub" style="font-size:10.5px;opacity:.9;">Siap memeriksa antrean…</div>
      </div>
      <span id="lis-mf-toggle" style="font-size:14px;font-weight:700;">−</span>
    </div>
    <div id="lis-mf-body" style="padding:10px 12px;display:flex;flex-direction:column;gap:8px;">
      <div style="display:grid;grid-template-columns:1fr 90px;gap:6px;">
        <label style="display:flex;flex-direction:column;gap:2px;font-size:11px;font-weight:600;color:#334155;">
          Bulan (YYYY-MM)
          <input id="lis-mf-bulan" type="text" value="${bulanHalaman()}" style="height:28px;border:1px solid #cbd5e1;border-radius:6px;padding:0 8px;font-size:12px;" />
        </label>
        <label style="display:flex;flex-direction:column;gap:2px;font-size:11px;font-weight:600;color:#334155;">
          No. Awal
          <input id="lis-mf-noawal" type="number" min="1" value="1" style="height:28px;border:1px solid #cbd5e1;border-radius:6px;padding:0 8px;font-size:12px;" />
        </label>
      </div>
      <label style="display:flex;flex-direction:column;gap:2px;font-size:11px;font-weight:600;color:#334155;">
        Unit/Ruangan tujuan
        <select id="lis-mf-unit" style="height:28px;border:1px solid #cbd5e1;border-radius:6px;padding:0 6px;font-size:11.5px;background:#fff;"></select>
      </label>
      <div id="lis-mf-info" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:7px 9px;font-size:11.5px;color:#334155;">
        Memuat status antrean LIS…
      </div>
      <div id="lis-mf-prog-wrap" style="display:none;height:6px;background:#e2e8f0;border-radius:999px;overflow:hidden;">
        <div id="lis-mf-prog" style="height:100%;width:0%;background:#0f766e;transition:width .2s;"></div>
      </div>
      <div style="display:flex;gap:6px;">
        <button id="lis-mf-cek" type="button" style="flex:1;height:30px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;border-radius:7px;font-weight:600;cursor:pointer;">
          Cek Antrean
        </button>
        <button id="lis-mf-mulai" type="button" style="flex:1.4;height:30px;border:0;background:#0f766e;color:#fff;border-radius:7px;font-weight:700;cursor:pointer;">
          Sinkronkan
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(panel);

  const elHead = panel.querySelector("#lis-mf-head");
  const elBody = panel.querySelector("#lis-mf-body");
  const elToggle = panel.querySelector("#lis-mf-toggle");
  const elSub = panel.querySelector("#lis-mf-sub");
  const elBulan = panel.querySelector("#lis-mf-bulan");
  const elNoAwal = panel.querySelector("#lis-mf-noawal");
  const elUnit = panel.querySelector("#lis-mf-unit");
  const elInfo = panel.querySelector("#lis-mf-info");
  const elProgWrap = panel.querySelector("#lis-mf-prog-wrap");
  const elProg = panel.querySelector("#lis-mf-prog");
  const btnCek = panel.querySelector("#lis-mf-cek");
  const btnMulai = panel.querySelector("#lis-mf-mulai");

  elHead.onclick = () => {
    const tertutup = elBody.style.display === "none";
    elBody.style.display = tertutup ? "flex" : "none";
    elToggle.textContent = tertutup ? "−" : "+";
  };

  function isiOpsiUnit() {
    const units = daftarUnitHalaman();
    elUnit.innerHTML = "";
    const autoOpt = document.createElement("option");
    autoOpt.value = "__AUTO__";
    autoOpt.textContent = "Otomatis dari jenis layanan LIS";
    elUnit.appendChild(autoOpt);
    for (const u of units) {
      const opt = document.createElement("option");
      opt.value = u;
      opt.textContent = u;
      elUnit.appendChild(opt);
    }
    elUnit.value = units.includes("LABORATORIUM KLINIK") ? "LABORATORIUM KLINIK" : "__AUTO__";
  }

  let antrean = [];
  let sedangJalan = false;
  let mintaBerhenti = false;

  async function muatAntrean() {
    if (sedangJalan) return;
    if (!getKey()) {
      elSub.textContent = "Kunci belum diatur";
      elInfo.innerHTML =
        'Belum ada kunci API.<br>Buka ikon <b>Tampermonkey</b> → <i>Atur kunci sinkron LIS</i>.';
      btnMulai.disabled = true;
      return;
    }

    const bulan = String(elBulan.value || "").trim() || bulanHalaman();
    elSub.textContent = `Memeriksa ${bulan}…`;
    elInfo.textContent = "Mengambil responden SKM dari server LIS…";
    btnCek.disabled = true;
    btnMulai.disabled = true;

    const [{ status, j }, nomorAkhir] = await Promise.all([
      reqLis("GET", `/api/ekspor-mutufasyankes?bulan=${encodeURIComponent(bulan)}`),
      cariNomorTerakhir(bulan),
    ]);

    btnCek.disabled = false;
    elNoAwal.value = String(nomorAkhir + 1);

    if (status !== 200 || !j?.ok) {
      elSub.textContent = "Gagal terhubung ke LIS";
      elInfo.innerHTML = `<span style="color:#b91c1c;font-weight:600;">Galat (${status}):</span> ${j?.detail || "Tidak bisa mengambil data LIS"}`;
      return;
    }

    antrean = Array.isArray(j.items) ? j.items : [];
    elSub.textContent = `${bulan} · ${j.belum_kirim} belum dikirim`;
    elInfo.innerHTML =
      `Total LIS bulan <b>${bulan}</b>: <b>${j.total}</b> responden (IKM <b>${Number(j.ikm || 0).toFixed(2)}</b>)<br>` +
      `Sudah terkirim: <b style="color:#15803d;">${j.sudah_kirim}</b> · Belum dikirim: <b style="color:#b45309;">${j.belum_kirim}</b><br>` +
      `<span style="color:#64748b;font-size:10.5px;">No. Responden terakhir di portal: ${nomorAkhir} → mulai dari ${nomorAkhir + 1}</span>`;
    btnMulai.disabled = antrean.length === 0;
  }

  async function mulaiSinkron() {
    if (sedangJalan) {
      mintaBerhenti = true;
      btnMulai.textContent = "Menghentikan…";
      return;
    }
    if (!antrean.length) return;

    const bulan = String(elBulan.value || "").trim() || bulanHalaman();
    let nomor = Math.max(1, parseInt(elNoAwal.value, 10) || 1);
    const pilihanUnit = elUnit.value;

    if (
      !confirm(
        `Kirim ${antrean.length} responden SKM bulan ${bulan} ke Mutu Fasyankes?\n` +
          `Unit: ${pilihanUnit === "__AUTO__" ? "Otomatis dari LIS" : pilihanUnit}\n` +
          `No. Responden dimulai dari: ${nomor}`
      )
    ) {
      return;
    }

    sedangJalan = true;
    mintaBerhenti = false;
    btnCek.disabled = true;
    btnMulai.style.background = "#b91c1c";
    btnMulai.textContent = "Berhenti";
    elProgWrap.style.display = "block";
    elProg.style.width = "0%";

    let berhasil = 0;
    let gagal = 0;
    const total = antrean.length;

    for (let i = 0; i < total; i += 1) {
      if (mintaBerhenti) break;
      const r = antrean[i];
      const unitTarget = pilihanUnit === "__AUTO__" ? r.unit_default : pilihanUnit;
      const noResponden = String(nomor);

      elSub.textContent = `Mengirim ${i + 1}/${total}…`;
      elInfo.innerHTML =
        `Mengirim responden <b>#${noResponden}</b> (${unitTarget})…<br>` +
        `<span style="color:#64748b;font-size:10.5px;">U1–U9: ${r.u1},${r.u2},${r.u3},${r.u4},${r.u5},${r.u6},${r.u7},${r.u8},${r.u9}</span>`;

      try {
        const resPortal = await kirimSatuKePortal({
          bulan: r.bulan || bulan,
          unit: unitTarget,
          nomor: noResponden,
          u1: r.u1,
          u2: r.u2,
          u3: r.u3,
          u4: r.u4,
          u5: r.u5,
          u6: r.u6,
          u7: r.u7,
          u8: r.u8,
          u9: r.u9,
        });

        const tandai = await reqLis("POST", "/api/ekspor-mutufasyankes", {
          aksi: "tandai_terkirim",
          items: [
            {
              id: r.id,
              bulan: r.bulan || bulan,
              unit: resPortal.unitPakai,
              no_responden: noResponden,
            },
          ],
        });

        if (tandai.status !== 200) {
          console.warn("[LIS→MutuFasyankes] Gagal menandai di LIS:", tandai);
        }

        berhasil += 1;
        nomor += 1;
        elNoAwal.value = String(nomor);
      } catch (e) {
        gagal += 1;
        elInfo.innerHTML = `<span style="color:#b91c1c;font-weight:700;">Berhenti karena galat:</span> ${e.message}`;
        break;
      }

      elProg.style.width = `${Math.round(((i + 1) / total) * 100)}%`;
      if (i + 1 < total && !mintaBerhenti) {
        await tunggu(JEDA_ANTAR_ITEM_MS);
      }
    }

    sedangJalan = false;
    btnCek.disabled = false;
    btnMulai.style.background = "#0f766e";
    btnMulai.textContent = "Sinkronkan";

    if (!gagal) {
      elSub.textContent = mintaBerhenti
        ? `Dihentikan (${berhasil}/${total} terkirim)`
        : `Selesai (${berhasil} terkirim)`;
      await muatAntrean();
    } else {
      elSub.textContent = `Terkirim ${berhasil}, gagal ${gagal}`;
    }
  }

  btnCek.onclick = muatAntrean;
  btnMulai.onclick = mulaiSinkron;

  isiOpsiUnit();
  setTimeout(muatAntrean, 1500);
})();
