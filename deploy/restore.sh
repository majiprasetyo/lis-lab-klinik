#!/usr/bin/env bash
# Mengembalikan database dari file backup.  Pemakaian: deploy/restore.sh backup/db-YYYYMMDD-HHMM.dump
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f "${1:-}" ] || { echo "Pemakaian: $0 backup/db-....dump"; exit 1; }
read -r -p "Data saat ini akan DITIMPA dengan $1. Lanjutkan? (ketik YA) " ok
[ "$ok" = "YA" ] || exit 1
docker compose stop app
docker compose exec -T db pg_restore -U lis -d lis --clean --if-exists < "$1"
docker compose start app
echo "Selesai."
