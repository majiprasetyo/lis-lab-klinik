#!/usr/bin/env bash
# Memperbarui aplikasi ke versi terbaru di GitHub, lalu build ulang dan cek kesehatan.
# Pemakaian (di VPS):  cd /opt/lis && deploy/update.sh
# .env, data/ dan backup/ tidak disentuh (tidak dilacak git).
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== Cek perubahan lokal"
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "Ada file kode yang diubah langsung di server ini:"
  git status --short --untracked-files=no
  echo "Pindahkan perubahan itu ke repo (commit dari komputer), atau buang dengan:"
  echo "  git checkout -- <nama-file>"
  echo "lalu jalankan ulang skrip ini. Tidak ada yang diubah."
  exit 1
fi

echo "== Ambil kode terbaru"
SEBELUM=$(git rev-parse --short HEAD)
git pull --ff-only
SESUDAH=$(git rev-parse --short HEAD)
if [ "$SEBELUM" = "$SESUDAH" ]; then
  echo "   Kode sudah versi terbaru ($SESUDAH). Tetap build ulang untuk memastikan container sesuai kode."
else
  echo "   $SEBELUM -> $SESUDAH:"
  git log --oneline "$SEBELUM..$SESUDAH" | sed 's/^/     /'
fi

echo "== Build & jalankan ulang (bisa beberapa menit)"
docker compose up -d --build

echo "== Cek /healthz"
CEK="fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
for i in $(seq 1 40); do
  if docker compose exec -T app node -e "$CEK" >/dev/null 2>&1; then
    echo "   Aplikasi sehat (cek dari dalam container)."
    DOMAIN=$(grep -E '^DOMAIN=' .env | cut -d= -f2- | tr -d "\"' \r")
    if [ -n "$DOMAIN" ]; then
      KODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "https://$DOMAIN/healthz" || true)
      echo "   https://$DOMAIN/healthz -> HTTP $KODE"
      [ "$KODE" = "200" ] || echo "   PERINGATAN: lewat domain belum 200; cek Caddy:  docker compose logs --tail=50 caddy"
    fi
    docker image prune -f >/dev/null 2>&1 || true
    echo "Selesai. Versi berjalan: $SESUDAH"
    exit 0
  fi
  sleep 3
done

echo "GAGAL: /healthz tidak merespons dalam 2 menit. Status & log terakhir:"
docker compose ps
docker compose logs --tail=60 app
echo "Untuk kembali ke versi sebelumnya:  git checkout $SEBELUM && docker compose up -d --build"
exit 1
