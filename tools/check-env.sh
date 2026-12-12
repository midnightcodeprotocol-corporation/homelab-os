#!/usr/bin/env bash
# Menampilkan key di .env yang masih kosong (dibandingkan dengan .env.example).
cd "$(dirname "$0")/.." || exit 1
[ -f .env ] || { echo ".env belum ada: cp .env.example .env"; exit 1; }
miss=0
while IFS='=' read -r k _; do
  [[ "$k" =~ ^[A-Z0-9_]+$ ]] || continue
  grep -q "^$k=." .env || { echo "KOSONG : $k"; miss=$((miss+1)); }
done < .env.example
echo "Total key kosong: $miss (widget terkait otomatis OFF)"
