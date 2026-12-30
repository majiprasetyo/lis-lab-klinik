# LIS WhatsApp Gateway (`oxidezap/whatsapp-rust`)

Layanan *sidecar* HTTP ringan berbasis Rust (`whatsapp-rust` v0.9 + Axum + SQLite) untuk
mengirim notifikasi dan lampiran **PDF Hasil Laboratorium (A4)** secara otomatis maupun manual
dari LIS Lab Klinik UPTD Labkes Purwakarta.

## Keunggulan
- **Tanpa Chromium / Puppeteer**: penggunaan RAM sangat kecil (±30–60 MB), cocok untuk VPS.
- **Tautan fleksibel**: mendukung **Scan QR** maupun **Kode Pairing 8 karakter (nomor HP)** langsung dari menu **Integrasi → Integrasi WhatsApp** di LIS.
- **Sesi persisten**: tersimpan di `./data/whatsapp/whatsapp.db` sehingga tidak perlu scan ulang saat container di-restart.
- **Aman secara jaringan**: port `8090` hanya hidup di jaringan internal Docker (tidak dipublikasikan ke internet oleh Caddy) dan dilindungi header `Authorization: Bearer <WA_GATEWAY_SECRET>`.

## Cara Pemasangan di VPS

1. Tambahkan kunci rahasia bersama di file `.env` (di root proyek LIS):
   ```bash
   WA_GATEWAY_SECRET=$(openssl rand -hex 32)
   ```
2. Build dan jalankan seluruh layanan (termasuk `wa-gateway`):
   ```bash
   docker compose up -d --build
   ```
   *(Build pertama container Rust membutuhkan beberapa menit untuk mengompilasi `whatsapp-rust`; build selanjutnya jauh lebih cepat dengan layer cache Docker.)*
3. Cek log `wa-gateway`:
   ```bash
   docker compose logs -f wa-gateway
   ```
4. Buka LIS sebagai **Admin** → menu **Integrasi → Integrasi WhatsApp** (`/whatsapp`):
   - Pindai **QR Code** dari WhatsApp HP (*Perangkat Tertaut → Tautkan Perangkat*), **atau** gunakan **Kode Pairing (Nomor HP)**.
   - Lakukan **Uji Kirim Pesan** ke nomor HP Anda untuk memastikan terkirim.
   - Atur **URL Publik LIS** (mis. `https://lis.labkespurwakarta.com`), nyalakan saklar **Aktifkan pengiriman otomatis**, lalu pilih pemicu yang diinginkan:
     - **Kirim otomatis saat hasil selesai divalidasi** (`status` order → `selesai`)
     - **Kirim otomatis saat Serah Hasil** (`status` order → `diserahkan`)
     - **Lampirkan berkas PDF Hasil Lab (A4)** & **Sertakan tautan SKM**.

## Endpoint Internal (`http://wa-gateway:8090`)

| Endpoint | Metode | Keterangan |
|---|---|---|
| `/health` | `GET` | Healthcheck Docker (tanpa auth) |
| `/status` | `GET` | Status koneksi, QR aktif, pair code, dan JID tertaut |
| `/pair-code` | `POST` | Minta kode pairing 8 karakter (`{ "phone_number": "628..." }`) |
| `/logout` | `POST` | Putuskan sesi WhatsApp & muat ulang QR baru |
| `/send-text` | `POST` | Kirim pesan teks (`{ "phone": "628...", "text": "..." }`) |
| `/send-document` | `POST` | Unggah E2EE & kirim dokumen PDF (`{ "phone", "filename", "mimetype", "caption", "data_base64" }`) |

## Dipakai Aplikasi Lain (e-Labkes Lingkungan)

Gateway tetap tertutup dari internet. Aplikasi lain mengirim lewat LIS, di
`POST https://<DOMAIN>/api/wa-eksternal/sessions/elabkes-lingkungan/messages/{send-text|send-document}`
(format OpenWA, header `X-API-Key`). Kunci ini hanya bisa mengirim pesan teks dan PDF (maks. 10 MB) ke nomor pribadi.

1. Isi `WA_EKSTERNAL_KEY` di `.env` (`openssl rand -hex 32`), lalu `docker compose up -d --force-recreate app`.
2. Di Secrets aplikasi e-Labkes Lingkungan isi:
   - `OPENWA_BASE_URL` = `https://<DOMAIN>/api/wa-eksternal`
   - `OPENWA_API_KEY` = nilai `WA_EKSTERNAL_KEY`
   - `OPENWA_SESSION_ID` = `elabkes-lingkungan`

Kiriman diproses satu per satu dengan jeda 2 detik. Yang menunggu lebih dari 20 detik dibatalkan dan dilaporkan gagal.
Riwayatnya tampil di menu Integrasi WhatsApp. Untuk mematikan, kosongkan `WA_EKSTERNAL_KEY`.

> **Catatan**: `oxidezap/whatsapp-rust` adalah klien WhatsApp Web tidak resmi. Gunakan nomor khusus operasional laboratorium dan hindari pengiriman massal beruntun tanpa jeda agar akun tidak dibatasi oleh WhatsApp.
