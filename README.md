# LIS Lab Klinik — UPTD Laboratorium Kesehatan Kabupaten Purwakarta

Sistem Informasi Laboratorium (lab klinik), versi server sendiri (dipindahkan dari Base44).

- Panduan pindah & pasang di VPS: **[MIGRASI.md](MIGRASI.md)**
- Catatan teknis: [CLAUDE.md](CLAUDE.md)

```bash
docker compose up -d --build          # menjalankan aplikasi + database + HTTPS
docker compose logs -f app            # melihat log
docker compose exec app npm run buat-admin -- email@contoh.com
deploy/backup.sh                      # backup manual (otomatis tiap 23:30)
```
