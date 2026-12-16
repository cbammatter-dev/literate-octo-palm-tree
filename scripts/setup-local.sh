#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "==> Levantando MySQL local (Docker)"
docker compose up -d

echo "==> Esperando healthcheck de MySQL"
for i in $(seq 1 40); do
  if docker compose exec -T mysql mysqladmin ping -h 127.0.0.1 -uroot -plocaldev --silent >/dev/null 2>&1; then
    echo "MySQL listo"
    break
  fi
  if [[ "$i" -eq 40 ]]; then
    echo "MySQL no respondió a tiempo" >&2
    exit 1
  fi
  sleep 2
done

if [[ ! -f "$ROOT/.env" ]]; then
  cp "$ROOT/.env.example" "$ROOT/.env"
  echo "Creado .env desde .env.example — completá las keys"
fi

echo "==> Instalando dependencias (monolito)"
npm install

echo "==> Migraciones"
npm run migrate

echo "==> Build frontend → backend/public"
npm run build

echo "==> Tablas creadas"
docker compose exec -T mysql \
  mysql -uroot -plocaldev railway -e "SHOW TABLES;"

echo
echo "Listo (monolito)."
echo "  Dev con hot-reload:  npm run dev"
echo "  Todo-en-uno local:   npm start   → http://localhost:3001"
