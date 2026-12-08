# Panduan Migrasi LIS Lab Klinik: Base44 → VPS Sendiri

Paket ini berisi aplikasi LIS yang sama persis dengan di Base44 (semua halaman, alur, aturan akses per peran),
tetapi berjalan di server sendiri: **Node.js + PostgreSQL**, dengan HTTPS otomatis.

## Ringkasan yang berubah

| Bagian | Di Base44 | Di VPS sendiri |
|---|---|---|
| Database | Base44 (dikelola) | PostgreSQL 16 di VPS |
| Login | Email/password + Google + OTP email | Email/password. Akun dibuat admin; tanpa email/OTP |
| Akun baru | Undangan via email | Admin membuat akun → muncul **password sementara** → pengguna wajib ganti saat login pertama |
| Lupa password | Link reset via email | Admin klik **Reset** di menu *Pengguna & Peran* |
| Berkas (logo, foto alat, berkas staf, dokumen) | Penyimpanan Base44 | Folder `data/files` di VPS |
| Secrets (SATUSEHAT, PCare) | Halaman Secrets | File `.env` |
| Backup | Base44 | Otomatis tiap malam 23:30, simpan 14 hari (`backup/`) |

Aturan akses per peran (admin, pendaftaran, dokter, kasir, analis, validator, mutu, pimpinan) dibaca dari file skema
yang sama (`base44/entities/*.jsonc`), jadi hak akses tidak berubah.

---

## 1. Sewa VPS & domain

**VPS** (contoh: Hostinger KVM 2, IDCloudHost, Biznet Gio, DigitalOcean — pilih lokasi **Indonesia/Singapura**):
- OS: **Ubuntu 24.04 LTS**
- Minimal **2 vCPU, 4 GB RAM, 40 GB SSD** (2 GB RAM masih bisa, tapi build lebih lambat)

**Domain**: beli domain (mis. `labkespwk.id`), lalu di pengelola DNS buat **A record**:
`lis` → `IP VPS` (hasilnya `lis.labkespwk.id`). Tunggu 5–30 menit sampai aktif.

> Catatan: karena aplikasi menyimpan data pasien, pastikan pendaftaran PSE dan aspek pelindungan data pribadi
> (UU PDP) dikonsultasikan dengan Dinkes/Diskominfo, terutama sebelum integrasi SATUSEHAT berjalan dari VPS ini.

## 2. Pasang di VPS

Login ke VPS (`ssh root@IP-VPS`), lalu:

```bash
# unggah file ZIP ini ke VPS (dari komputer:  scp lis-lab-klinik-vps.zip root@IP-VPS:/opt/ )
cd /opt && apt-get install -y unzip && unzip lis-lab-klinik-vps.zip -d lis && cd lis

bash deploy/setup-vps.sh        # Docker, firewall, swap, .env (password acak), backup harian
nano .env                       # isi DOMAIN=lis.labkespwk.id + kredensial SATUSEHAT & PCare
docker compose up -d --build    # build pertama ±5–10 menit
docker compose ps               # db, app, caddy harus "running"/"healthy"
```

Buka `https://lis.labkespwk.id` — halaman login harus muncul dengan gembok HTTPS.

Salin nilai kredensial dari halaman **Secrets** Base44 ke `.env` dengan nama yang sama:
`SATUSEHAT_PROD_ORG_ID`, `SATUSEHAT_PROD_CLIENT_ID`, `SATUSEHAT_PROD_CLIENT_SECRET`,
`SATUSEHAT_STG_*` (jika ada), `PCARE_CONS_ID`, `PCARE_SECRET_KEY`, `PCARE_USER_KEY`, `PCARE_USERNAME`,
`PCARE_PASSWORD`, `PCARE_KD_APLIKASI`, `PCARE_BASE_URL`. Setelah mengubah `.env`: `docker compose up -d`.

## 3. Uji coba dulu (data Base44 tetap jalan)

Sebelum pindah betulan, lakukan ekspor-impor percobaan (langkah 4) dan cek:
login, buka order lama, cetak hasil, kasir, logo di kop, master pemeriksaan, nilai rujukan & kritis.
Selama uji coba, petugas tetap bekerja di Base44.

## 4. Hari pindah (cut-over)

Pilih waktu di luar jam layanan (mis. sore setelah tutup).

1. **Hentikan input di Base44** (umumkan ke petugas).
2. **Ekspor data**: buka aplikasi LIS di Base44, login sebagai admin → tekan **F12** → tab **Console** →
   tempel seluruh isi `tools/ekspor-base44.js` → Enter. (Jika Chrome menolak, ketik `allow pasting` dulu.)
   Tunggu tulisan **SELESAI**; file `lis-export-YYYY-MM-DD.json` terunduh.
3. **Unggah & impor** ke VPS:
   ```bash
   # dari komputer:
   scp lis-export-2026-12-10.json root@IP-VPS:/opt/lis/data/import/
   # di VPS:
   cd /opt/lis
   docker compose exec app npm run import-data -- /data/import/lis-export-2026-12-10.json --hapus-dulu
   ```
   `--hapus-dulu` mengosongkan sisa data uji coba. Di akhir, layar menampilkan **tabel password sementara**
   untuk setiap akun — catat dan bagikan ke masing-masing petugas (wajib diganti saat login pertama).
4. **Cek cepat**: jumlah order/pasien sama dengan di Base44, order terakhir terbuka, logo tampil.
5. Umumkan alamat baru ke petugas. Simpan file ekspor di tempat aman (berisi data pasien), lalu hapus dari VPS:
   `rm data/import/*.json`.
6. Biarkan app Base44 tetap ada (tanpa dipakai) 1–2 minggu sebagai cadangan, baru kemudian dihentikan.

Jika belum ada akun admin (mis. instalasi kosong): `docker compose exec app npm run buat-admin -- email@anda.com`

## 5. Operasional sehari-hari

```bash
cd /opt/lis
docker compose ps                 # status
docker compose logs -f app        # log aplikasi (Ctrl+C untuk keluar)
docker compose restart app        # restart aplikasi
deploy/backup.sh                  # backup manual
deploy/restore.sh backup/db-20261210-2330.dump   # kembalikan database
deploy/restore.sh backup/db-20261210-2330.dump backup/berkas-20261210-2330.tar.gz   # database + berkas unggahan
```

**Backup**: tersimpan di `backup/` di VPS yang sama. Salin rutin ke tempat lain (mis. mingguan ke Google Drive
atau hard disk kantor): `scp -r root@IP-VPS:/opt/lis/backup ./backup-lis`. Backup yang hanya ada di satu server
bukan backup.

**Pembaruan kode** (setelah ada perubahan fitur): kode di `/opt/lis` adalah hasil `git clone` dari repo GitHub
privat. Setelah perubahan di-push ke GitHub, di VPS jalankan:

```bash
cd /opt/lis && deploy/update.sh   # git pull + docker compose up -d --build + cek /healthz
```

`.env`, `data/` dan `backup/` tidak dilacak git, jadi tidak tersentuh. Jangan mengedit kode langsung di VPS;
`update.sh` menolak berjalan bila ada file kode yang diubah di server.

## 5a. Bridge alat (lis-bridge-patklin)

Bridge di PC Patologi Klinik mengirim hasil alat ke LIS lewat `https://DOMAIN/api/entities/...`
(bentuk REST yang sama dengan Base44, jadi kode bridge tidak perlu diubah). Endpoint ini mati
sampai dua isian `.env` diisi.

1. Di aplikasi, menu **Pengguna & Peran**: buat akun khusus bridge (mis. `bridge@labkespurwakarta.com`)
   dengan peran **Analis**. Hasil yang masuk tercatat atas nama akun ini.
2. Di VPS, buat kunci acak dan tambahkan ke `/opt/lis/.env`:
   ```bash
   openssl rand -hex 32
   # lalu di .env:
   BRIDGE_API_KEY=<hasil perintah di atas>
   BRIDGE_USER_EMAIL=bridge@labkespurwakarta.com
   ```
3. Jalankan `deploy/update.sh` (atau `docker compose up -d`) agar kontainer membaca `.env` baru.
4. Di PC bridge, `config/instruments.json`: `base44ApiBaseUrl` = `https://DOMAIN/api/entities`,
   `apiKey` = kunci tadi. `lisCode` di `config/test-mappings.json` harus sama dengan **kode** di Master Tes.

Bridge bekerja dengan hak akun Analis (aturan akses tetap berlaku). Satu pengecualian sempit: bridge boleh
mengubah status order menjadi `diperiksa`, hanya bila order masih terdaftar/sampling/diterima dan sudah
punya hasil. Kunci salah ditolak (401) dan dibatasi seperti percobaan login. **Mencabut akses**: kosongkan
`BRIDGE_API_KEY` lalu `docker compose up -d`, atau nonaktifkan akun bridge di Pengguna & Peran.
Flag H/L dari bridge berasal dari alat, bukan dari nilai rujukan LIS.

## 5b. Antrean loket pendaftaran (kiosk + layar TV)

Tiga bagian: **kiosk** ambil nomor (cetak tiket thermal), **layar TV** ruang tunggu (nomor + suara
"Nomor antrean, A, dua belas. Silakan menuju loket satu."), dan menu **Panggil Antrean** untuk petugas
pendaftaran. Nomor dimulai lagi dari A-001 setiap hari. Antrean tidak menyimpan data pasien.

1. Di VPS, buat kunci perangkat dan tambahkan ke `.env`, lalu terapkan:
   ```bash
   echo "ANTREAN_KUNCI_PERANGKAT=$(openssl rand -hex 16)" | sudo tee -a /opt/lis/.env
   cd /opt/lis && sudo docker compose up -d
   ```
2. **Kiosk** (PC/layar sentuh + printer thermal sebagai printer bawaan Windows): buka sekali
   `https://DOMAIN/kiosk-antrean?kunci=<kunci>&kertas=80` (atau `kertas=58`). Kunci tersimpan di browser
   dan hilang dari alamat. Agar tiket langsung tercetak tanpa dialog, jalankan Chrome dengan
   `chrome.exe --kiosk --kiosk-printing https://DOMAIN/kiosk-antrean` (buat pintasan di Startup).
3. **Layar TV** (PC mini/Smart TV dengan Chrome): buka sekali `https://DOMAIN/layar-antrean?kunci=<kunci>`,
   tekan F11, lalu **klik layar sekali** untuk mengaktifkan suara (aturan browser; ulangi tiap kali
   browser dibuka ulang). Pakai Chrome agar suara bahasa Indonesia ("Google Bahasa Indonesia") tersedia.
4. Petugas: menu **Panggil Antrean** → isi nama loket (mis. Loket 1) → **Panggil berikutnya**.
   Nomor yang sedang dilayani otomatis selesai saat memanggil berikutnya; ada juga Panggil ulang,
   Tidak hadir, dan Kembalikan.

Mencabut perangkat: ganti `ANTREAN_KUNCI_PERANGKAT` lalu `docker compose up -d`; perangkat lama ditolak
dan harus dibuka ulang dengan kunci baru.

## 6. Mengembangkan fitur selanjutnya

Kode tetap bisa dikembangkan dengan Claude Code / editor biasa. Karena tidak lagi di Base44, builder AI Base44
tidak bisa dipakai untuk versi ini. Lihat `CLAUDE.md` untuk peta kode.

## Batasan yang perlu diketahui

- Tidak ada login Google, OTP email, MFA, maupun email otomatis (reset password lewat admin).
- Fitur realtime Base44 tidak dipakai aplikasi ini, jadi tidak ada yang hilang. Halaman diperbarui saat dibuka/di-refresh seperti biasa.
- Waktu `created_date` kini selalu disimpan sebagai UTC dengan penanda `Z`. Jam di layar ditampilkan dalam WIB.
