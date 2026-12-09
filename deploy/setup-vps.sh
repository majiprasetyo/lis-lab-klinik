#!/usr/bin/env bash
# Persiapan VPS Ubuntu 22.04/24.04 baru (jalankan sebagai root, sekali saja):
#   bash deploy/setup-vps.sh
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== Pembaruan sistem & zona waktu"
apt-get update -y && apt-get upgrade -y
timedatectl set-timezone Asia/Jakarta

echo "== Docker"
if ! command -v docker >/dev/null; then curl -fsSL https://get.docker.com | sh; fi

echo "== Firewall (SSH, HTTP, HTTPS saja)"
apt-get install -y ufw fail2ban
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp && ufw --force enable
systemctl enable --now fail2ban

echo "== Swap 2 GB (untuk VPS RAM kecil saat build)"
if ! swapon --show | grep -q .; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "== File .env"
if [ ! -f .env ]; then
  cp .env.example .env
  chmod 600 .env   # berisi password DB & kredensial SATUSEHAT/PCare
  sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 24)/" .env
  sed -i "s/^JWT_SECRET=.*/JWT_SECRET=$(openssl rand -hex 32)/" .env
  echo "   .env dibuat. Isi DOMAIN dan kredensial SATUSEHAT/PCare:  nano .env"
fi
mkdir -p data/files data/import backup
chown -R 1000:1000 data/files data/import

echo "== Backup otomatis harian 23:30"
chmod +x deploy/*.sh
( crontab -l 2>/dev/null | grep -v deploy/backup.sh; echo "30 23 * * * $(pwd)/deploy/backup.sh >> $(pwd)/backup/backup.log 2>&1" ) | crontab -

echo
echo "Selesai. Langkah berikutnya:"
echo "  1. nano .env            (isi DOMAIN & kredensial)"
echo "  2. docker compose up -d --build"
echo "  3. docker compose exec app npm run buat-admin -- email@anda.com"
