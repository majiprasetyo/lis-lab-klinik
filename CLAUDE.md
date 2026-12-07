# LIS Lab Klinik Labkes PWK — catatan untuk asisten AI / developer

Aplikasi ini **tidak lagi berjalan di Base44**. Berjalan di VPS sendiri: Node.js + PostgreSQL (Docker Compose).

- Frontend & fungsi server: TanStack Start (React 19, JavaScript) di `src/`. Halaman di `src/routes/`,
  fungsi server di `src/lib/server-fns.js`, kode khusus server di `*.server.js`.
- Kode aplikasi masih memanggil API bergaya Base44 (`base44.entities.X.filter(...)`, `context.getBase44()`,
  `asServiceRole`, `integrations.Core.UploadPrivateFile`). Import `@base44/sdk` dan `base44:runtime`
  dialihkan (alias di `vite.config.js`) ke paket lokal **`platform/`** (`lis-platform`) yang mengimplementasikannya:
  - `platform/core.js` — tabel per entitas (`e_<Nama>`: `id text`, `data jsonb`), aturan akses dari `rls`
    di `base44/entities/*.jsonc`, login (scrypt + JWT), berkas privat di `DATA_DIR/files`.
  - `platform/query.js` — filter gaya MongoDB → SQL ($eq $ne $in $nin $gt $gte $lt $lte $regex $exists $or $and).
  - `platform/http.js` — endpoint `/api/_platform/*` dan `/api/apps/:id/auth/login` untuk browser.
  - `platform/sdk-browser.js` / `sdk-server.js` — klien untuk browser / server.
- Skema data: `base44/entities/*.jsonc` (tetap sumber kebenaran; menambah entitas = menambah file di sini,
  tabel dibuat otomatis saat start).
- Secrets: `process.env` lewat `secrets.get("NAMA")` → isi di `.env`.
- Server produksi: `server/index.mjs`. Dev lokal: `npm run dev` (butuh PostgreSQL & `.env`).
- `asServiceRole` melewati aturan akses: pakai hanya setelah `requireUser` dan cek peran.
