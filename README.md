# UNO · Meja Kartu

Game kartu UNO multiplayer (hingga 10 pemain) & melawan bot (Easy / Medium / Mahir) berbasis Node.js zero-dependency dengan front-end Nginx di Docker.

## Menjalankan Secara Lokal

### Tanpa Docker
```bash
node server.cjs
# Buka http://localhost:3883
```

### Dengan Docker Compose (Lokal)
```bash
docker compose up -d --build
# Buka http://localhost:3883
```

## Deployment Produksi (Docker + Nginx + Caddy)

Struktur produksi mengikuti standar server `/opt/projects`:
- **Container**: `uno-app` (Node.js port internal `3883`) + `uno-web` (Nginx port `80` -> `127.0.0.1:8104`)
- **Network**: `uno_net` (internal) + `web-proxy` (eksternal, alias `uno-web` untuk Caddy)
- **Domain**: `uno.muhilman.com` (via `/opt/projects/reverse-proxy/sites/uno.muhilman.com.caddy`)

```bash
cp .env.example .env
docker compose -f compose.prod.yml up -d --build
```
