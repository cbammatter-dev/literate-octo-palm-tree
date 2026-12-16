# WhatsApp Gateway (Evolution API) — monolito

Un solo servicio: **API + UI + Socket.io**. Evolution API sigue aparte (Railway con su Postgres/Redis).

```
Browser  ──►  WhatsApp Gateway (Express sirve React + /api + sockets)
                      │
                      ├── MySQL (datos del gateway)
                      └── Evolution API (WhatsApp)
```

## Template Railway (stack completo)

Infraestructura como código en [`.railway/railway.ts`](.railway/railway.ts) — levanta **todo** el canvas:

- Evolution API + Postgres + Redis + volumen `/evolution/instances`
- WhatsApp Gateway (este repo) + MySQL
- Secrets con `${{secret()}}`, red privada entre servicios, healthcheck `/health`

Guía: [`template/TEMPLATE.md`](template/TEMPLATE.md) · Marketplace: [`template/marketplace.md`](template/marketplace.md)

```bash
railway link
railway config plan
railway config apply
# Generá dominio público en evolution-api y whatsapp-gateway → redeploy
# Login: admin + DEFAULT_ADMIN_PASSWORD (Variables del gateway)
# Opcional: GEMINI_API_KEY / GROQ_API_KEY / OPENAI_API_KEY / ANTHROPIC_API_KEY

# Publicar en el marketplace (cuenta verificada):
railway templates create
railway templates publish <id> --category Bots \
  --description "Evolution API + WhatsApp Gateway con bots multi-LLM" \
  --readme-file template/marketplace.md
```

Compose de referencia local del stack: [`docker-compose.stack.yml`](docker-compose.stack.yml)

## Variables de entorno

Un solo `.env` en la raíz (o variables del servicio en Railway):

| Variable | Descripción |
|---|---|
| `EVOLUTION_API_URL` | URL pública de Evolution API |
| `EVOLUTION_API_KEY` | Apikey global (**nunca** al browser) |
| `WEBHOOK_BASE_URL` | URL pública de **este** monolito (**no** `localhost` en producción) |
| `GEMINI_API_KEY` | Opcional: seedea Gemini en `llm_models` al migrar |
| `OPENAI_API_KEY` | Opcional: seedea OpenAI |
| `ANTHROPIC_API_KEY` | Opcional: seedea Claude |
| `GROQ_API_KEY` | Opcional: seedea Groq en `llm_models` al migrar |
| `DEFAULT_ADMIN_USER` | Usuario inicial (default `admin`) |
| `DEFAULT_ADMIN_PASSWORD` | Password inicial (en template Railway se genera con `${{secret()}}`) |
| `DATABASE_URL` | MySQL (`mysql://...`) |
| `PORT` | Puerto HTTP (Railway lo inyecta) |
| `CORS_ORIGIN` | En monolito podés usar `*` |

No hace falta `VITE_API_URL` / `VITE_SOCKET_URL` en producción: el frontend usa el mismo origen.

### Si queda en `QR_PENDING` después de escanear

Causa típica: `WEBHOOK_BASE_URL` apunta a `localhost` o a una URL incorrecta. Evolution no puede notificar `CONNECTION_UPDATE`, y la UI no se actualiza sola.

1. En Railway, seteá `WEBHOOK_BASE_URL=https://evolution-api-profesia-production.up.railway.app` (tu dominio público).
2. Redeploy.
3. En la pantalla de vinculación, tocá **Sincronizar estado** (también corre al abrir la pestaña). Eso consulta `connectionState` en Evolution, reconfigura el webhook y actualiza la UI.

## Desarrollo local

```bash
./scripts/setup-local.sh
# o:
docker compose up -d
cp .env.example .env   # completar keys
npm install
npm run migrate
npm run build
npm start              # http://localhost:3001  (API + UI)
```

Recarga en caliente (API + Vite):

```bash
npm run dev
# API  → :3001
# Vite → :5173 (proxy a la API)
```

Webhooks locales: túnel (ngrok) → `WEBHOOK_BASE_URL=https://xxxx.ngrok-free.app`

## Deploy en Railway (1 servicio)

1. **MySQL** en el proyecto (si no lo tenés).
2. **New Service → GitHub** → este repo.
3. Root Directory (directorio raíz): **vacío / `.`**.
4. Variables:

```env
EVOLUTION_API_URL=https://evolution-api-production-aeff.up.railway.app
EVOLUTION_API_KEY=tu-apikey
DATABASE_URL=${{MySQL.MYSQL_URL}}
GEMINI_API_KEY=tu-gemini-key
CORS_ORIGIN=*
```

5. Generate Domain (generá el dominio) → copiá la URL HTTPS.
6. Agregá y redeploy:

```env
WEBHOOK_BASE_URL=https://TU-DOMINIO.up.railway.app
```

Build/start ya están en `railway.json`:

- build: `npm install && npm run build` (React → `backend/public`)
- start: `npm start` (= migrate + Express sirviendo UI)

### Checklist

- [ ] `DATABASE_URL` = MySQL del gateway (no Postgres de Evolution)
- [ ] `WEBHOOK_BASE_URL` = dominio público de **este** servicio
- [ ] `/health` responde ok
- [ ] Abrís el dominio y ves la UI

## Modelo de datos (MySQL)

`instances`, `messages`, `whitelist`, `blacklist`, `llm_models`, `bot_config`, `paused_chats`, `bot_events`

Los modelos LLM (Gemini/Groq + API key) se gestionan en **Modelos LLM** y se eligen por instancia en **Bot & listas**.

El tab **Registro bot** muestra diagnóstico + log detallado (mensaje recibido, omitido, LLM, respuesta o error).

## Seguridad

- `EVOLUTION_API_KEY` solo en el servidor
- Sin Manager/dashboard de Evolution expuesto
- Estado por webhook + Socket.io, con **Sincronizar estado** como fallback si el webhook no llegó
