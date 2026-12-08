#!/usr/bin/env bash
# Mengembalikan database (dan opsional berkas unggahan) dari backup.
# Pemakaian: deploy/restore.sh backup/db-YYYYMMDD-HHMM.dump [backup/berkas-YYYYMMDD-HHMM.tar.gz]
set -euo pipefail
cd "$(dirname "$0")/.."
PAKAI="Pemakaian: $0 backup/db-....dump [backup/berkas-....tar.gz]"
[ -f "${1:-}" ] || { echo "$PAKAI"; exit 1; }
[ -z "${2:-}" ] || [ -f "$2" ] || { echo "Berkas $2 tidak ada. $PAKAI"; exit 1; }
read -r -p "Data saat ini akan DITIMPA dengan $1${2:+ dan $2}. Lanjutkan? (ketik YA) " ok
[ "$ok" = "YA" ] || exit 1
docker compose stop app
docker compose exec -T db pg_restore -U lis -d lis --clean --if-exists < "$1"
# Berkas unggahan (surat, tanda tangan, logo) direferensikan database sebagai lisfile://...;
# arsip backup berisi folder files/ yang diekstrak kembali ke data/files.
if [ -n "${2:-}" ]; then
  mkdir -p data
  tar -xzf "$2" -C data
fi
docker compose start app
echo "Selesai."
