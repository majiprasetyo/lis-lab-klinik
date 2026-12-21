# Sinkronisasi Kepuasan Pasien (SKM) ke Mutu Fasyankes Kemenkes

Responden Survei Kepuasan Masyarakat (`SkmResponse`, 9 unsur U1–U9 sesuai Permenpan RB No. 14 Tahun 2017)
yang masuk melalui LIS (`/skm`, WhatsApp Serah Hasil, QR loket, atau mode kiosk) dapat disinkronkan
langsung ke portal **Mutu Fasyankes Kemenkes** (`https://mutufasyankes.kemkes.go.id/survei_kepuasan/form_survei_kepuasan`)
tanpa input manual satu per satu.

## Mengapa menggunakan userscript?

Portal `mutufasyankes.kemkes.go.id` (Labkes Non-RS) **tidak menyediakan API publik maupun impor Excel**
untuk Kepuasan Pasien, dan kolom **Capaian % Kepuasan Pengguna Layanan** pada halaman `Kirim Laporan INM`
bersifat *read-only* (dihitung otomatis dari baris responden di `form_survei_kepuasan`).
Dengan userscript Tampermonkey yang berjalan di browser petugas (memakai sesi login RegFasyankes/DFO resmi):

1. Userscript mengambil responden bulan terpilih yang **belum terkirim** dari `GET /api/ekspor-mutufasyankes`.
2. Userscript membaca nomor responden terakhir di tabel Mutu Fasyankes agar penomoran melanjutkan otomatis.
3. Setiap responden diisikan ke `#bulan`, `#unit`, `#nomor`, dan `#u1`–`#u9`, lalu disimpan melalui tombol
   `SIMPAN` bawaan portal dengan jeda aman (~1 detik/responden).
4. Setelah server Kemenkes mengembalikan HTTP 200, userscript menandai responden tersebut di LIS
   (`POST /api/ekspor-mutufasyankes`) sehingga **tidak pernah terkirim ganda** meskipun dihentikan di tengah jalan.

## Pemasangan di server LIS

1. Buat akun LIS khusus (atau gunakan akun Mutu/Admin yang sudah ada), mis. `sinkron-mutu@labkespurwakarta.com`
   dengan peran **Mutu** atau **Admin** di menu **Pengguna & Peran**.
2. Tambahkan dua baris berikut di `.env` server:
   ```bash
   MUTUFASYANKES_SYNC_KEY=<hasil: openssl rand -hex 32>
   MUTUFASYANKES_SYNC_EMAIL=sinkron-mutu@labkespurwakarta.com
   ```
3. Perbarui dan jalankan ulang LIS (`deploy/update.sh` atau `docker compose up -d --force-recreate app`).
4. Uji koneksi dari terminal:
   ```bash
   curl -H "Authorization: Bearer <kunci>" "https://lis.labkespurwakarta.com/api/ekspor-mutufasyankes?cek=1"
   ```
   Respons sukses: `{"ok":true,"akun":"sinkron-mutu@labkespurwakarta.com"}`.

## Pemasangan di PC petugas mutu

1. Pasang ekstensi **Tampermonkey** di Chrome/Edge.
2. Buka file `tools/lis-ke-mutufasyankes-skm.user.js` → klik **Install** di Tampermonkey.
3. Login ke `https://mutufasyankes.kemkes.go.id/` (**Log In Non RS**) dan buka menu:
   **Indikator Nasional Mutu (INM) → Kepuasan Pasien → Input Kepuasan pasien**.
4. Klik ikon Tampermonkey → **Atur kunci sinkron LIS (MUTUFASYANKES_SYNC_KEY)** → tempel kunci dari `.env`.
   *(Bila domain LIS berbeda dari bawaan, atur juga menu **Atur URL server LIS**).*
5. Di panel **LIS → Mutu Fasyankes (SKM)** pojok kanan bawah:
   - Pastikan **Bulan (`YYYY-MM`)**, **Unit/Ruangan**, dan **No. Awal** sesuai.
   - Klik **Cek Antrean**, lalu klik **Sinkronkan**.
   - Anda dapat menekan **Berhenti** kapan saja; responden yang sudah masuk akan tetap tercatat di LIS.

## Catatan tambahan

- **Dasbor Mutu LIS**: Indikator mutu kini juga mendukung sumber otomatis **`Kepuasan pasien / SKM (otomatis)`** (`sumber_otomatis: "skm"`), sehingga capaian INM Kepuasan Pengguna Layanan (target ≥ 76,61%) terhitung otomatis dari `SkmResponse`.
- **Sinkron manual / reset**: Di halaman **Survei Kepuasan (SKM)** (`/skm-rekap`), tombol **Mutu Fasyankes** menampilkan jumlah responden yang sudah/belum dikirim, menyediakan ekspor Excel berformat Mutu Fasyankes, serta opsi menandai sudah masuk atau mereset status sinkron untuk peran Admin/Mutu.
