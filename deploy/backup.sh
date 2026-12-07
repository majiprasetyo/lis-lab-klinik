#!/usr/bin/env bash
# Backup harian: database (pg_dump) + berkas unggahan. Simpan 14 hari terakhir.
# Dipasang otomatis oleh setup-vps.sh sebagai cron pukul 23:30 WIB.
set -euo pipefail
cd "$(dirname "$0")/.."
TGL=$(date +%Y%m%d-%H%M)
mkdir -p backup
docker compose exec -T db pg_dump -U lis -d lis --format=custom > "backup/db-$TGL.dump"
tar -czf "backup/berkas-$TGL.tar.gz" -C data files
find backup -type f -mtime +14 -delete
echo "Backup selesai: backup/db-$TGL.dump, backup/berkas-$TGL.tar.gz"
