# Deployment Guide

Complete guide for hosting the Tic Tac Toe game in development and production.

> **Want a shorter version?** See [EasyDeploy.md](EasyDeploy.md).

**Quick links**

- [Before you deploy](#before-you-deploy)
- [Local development](#local-development)
- [Choose a hosting method](#choose-a-hosting-method)
- [Render (full stack)](#render-full-stack)
- [Railway (full stack)](#railway-full-stack)
- [Split deployment (Vercel / Netlify)](#split-deployment-vercel--netlify)
- [VPS / DigitalOcean](#vps--digitalocean)
- [Apache reverse proxy](#apache-reverse-proxy)
- [Nginx reverse proxy](#nginx-reverse-proxy)
- [Environment variables](#environment-variables)
- [SSL and DNS](#ssl-and-dns)
- [Post-deploy checklist](#post-deploy-checklist)
- [Updating a live server](#updating-a-live-server)
- [Troubleshooting](#troubleshooting)
- [Capacity and limits](#capacity-and-limits)

---

## Before you deploy

### What this app needs

| Feature | Needs Node.js server? |
|---------|------------------------|
| Robot mode | No (runs in browser) — but server serves the files |
| Local two player | No (runs in browser) |
| **Online multiplayer** | **Yes — Socket.IO must run 24/7** |

The server (`server/server.js`) does three jobs:

1. Serves static files (`index.html`, `style.css`, `script.js`)
2. Handles WebSocket connections (Socket.IO)
3. Validates and syncs online game state

### Requirements

- **Node.js** 18 or higher
- **npm** (comes with Node)
- For production: **HTTPS** recommended (required for some mobile browsers / Share API)

### Project commands

```bash
npm install          # install dependencies
npm start            # start server (default port 3000)
```

Health check endpoint: `GET /health` → `{"status":"ok","timestamp":...}`

### What **not** to do

| Mistake | Result |
|---------|--------|
| Upload only HTML/CSS/JS to static hosting with no backend | Robot/Local work; **online broken** |
| Put files only in Laravel `public/` without Node | **Online broken** |
| Expose port 3000 publicly without a reverse proxy | Security risk; use Apache/Nginx on 443 |
| Forget WebSocket proxy headers | Site loads; **online play fails** |

---

## Local development

```bash
git clone <your-repo-url>
cd tic-tac-toe
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000).

Test online mode locally: open the game link in two browser tabs or one normal + one incognito window.

---

## Choose a hosting method

| Method | Best for | Online multiplayer | Difficulty |
|--------|----------|--------------------|------------|
| **Render / Railway** (full stack) | Quick deploy, no server admin | ✅ | Easy |
| **VPS + Apache/Nginx + PM2** | Existing droplet with Laravel/sites | ✅ | Medium |
| **Vercel / Netlify only** | Static frontend only | ❌ | — |
| **Split** (Vercel frontend + Render backend) | Separate CDN + API | ✅ | Hard |

**Recommendation:** full stack on **Render**, **Railway**, or your **VPS with PM2 + Apache**.

---

## Render (full stack)

Best for a simple one-click deploy with frontend + backend together.

### Steps

1. Push the project to **GitHub**
2. Sign up at [render.com](https://render.com)
3. **New → Web Service** → connect your repo
4. Render reads [`render.yaml`](render.yaml) automatically:

   | Setting | Value |
   |---------|--------|
   | Build | `npm install` |
   | Start | `npm start` |
   | Health check | `/health` |

5. Deploy and copy your URL, e.g. `https://tic-tac-toe-xxxx.onrender.com`

### Environment variables (Render dashboard)

| Variable | Value |
|----------|--------|
| `NODE_ENV` | `production` |
| `PORT` | Set by Render automatically (do not hardcode in production if platform assigns it) |

### Free tier notes

- Service may **sleep** after inactivity; first visit can be slow
- Active games are lost when the instance restarts (in-memory rooms)

---

## Railway (full stack)

1. Sign up at [railway.app](https://railway.app)
2. **New Project → Deploy from GitHub repo**
3. Railway detects Node.js
4. Set start command: `npm start`
5. Railway assigns `PORT` automatically — the app uses `process.env.PORT`

No extra config file required. Add a custom domain in Railway settings if needed.

---

## Split deployment (Vercel / Netlify)

Use only if you want the **frontend on a CDN** and the **backend elsewhere**.

### Backend (Render or Railway)

Deploy the full project (or at minimum `server/`, `package.json`, and static files). Note the backend URL:

```text
https://your-backend.onrender.com
```

### Frontend (Vercel or Netlify)

Deploy the project root. Config files included:

- [`vercel.json`](vercel.json)
- [`netlify.toml`](netlify.toml)

### Connect frontend to backend

In `index.html`, **before** `script.js`, set the socket URL and load Socket.IO from the backend:

```html
<script>
  window.TTT_SOCKET_URL = 'https://your-backend.onrender.com';
</script>
<script src="https://your-backend.onrender.com/socket.io/socket.io.js"></script>
<script src="script.js"></script>
```

Or set `CONFIG.SOCKET_URL` in [`script.js`](script.js).

> **Important:** Socket.IO client must come from the **backend URL**, not the Vercel/Netlify domain.

### Limitations of split setup

- CORS and cookie issues if misconfigured
- Two deployments to maintain
- Full stack on one host is simpler

---

## VPS / DigitalOcean

Use when you already have a droplet (e.g. running Laravel on Apache).

### Architecture

```text
Internet → Apache/Nginx (443) → Node.js (127.0.0.1:3000) via PM2
```

| Layer | Role |
|-------|------|
| **Apache or Nginx** | Public HTTPS, reverse proxy, WebSocket upgrade |
| **PM2** | Keeps Node running after SSH logout / reboot |
| **Node** | Game server + Socket.IO |
| **Laravel / other sites** | Unchanged on their own VirtualHosts |

**Use a subdomain:** `tictactoe.yourdomain.com` — do not mix with Laravel routes.

### 1. Install Node.js and PM2

```bash
ssh user@your-server-ip
node -v   # needs 18+
```

If missing (Ubuntu/Debian):

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
sudo npm install -g pm2
```

### 2. Upload the project

```bash
sudo mkdir -p /var/www/tic-tac-toe
sudo chown $USER:$USER /var/www/tic-tac-toe
cd /var/www/tic-tac-toe
git clone <your-repo-url> .    # or upload via SFTP
npm install --production
```

Required files at project root:

```text
index.html  style.css  script.js  package.json  server/server.js
```

### 3. Test on the server

```bash
PORT=3000 npm start
curl http://127.0.0.1:3000/health
```

Stop with `Ctrl+C`, then use PM2.

### 4. Run with PM2

```bash
cd /var/www/tic-tac-toe
pm2 start server/server.js --name tic-tac-toe
pm2 save
pm2 startup
# Run the sudo command PM2 prints
```

Commands:

```bash
pm2 status
pm2 logs tic-tac-toe
pm2 restart tic-tac-toe
pm2 stop tic-tac-toe
```

With environment variables:

```bash
PORT=3000 NODE_ENV=production pm2 start server/server.js --name tic-tac-toe
```

### 5. Configure reverse proxy

Continue with [Apache](#apache-reverse-proxy) or [Nginx](#nginx-reverse-proxy) below.

---

## Apache reverse proxy

For servers where **Apache** already hosts Laravel or other PHP sites.

### Enable modules

```bash
sudo a2enmod proxy
sudo a2enmod proxy_http
sudo a2enmod proxy_wstunnel
sudo a2enmod rewrite
sudo a2enmod headers
sudo systemctl restart apache2
```

`proxy_wstunnel` is **required** for Socket.IO.

### VirtualHost

Create `/etc/apache2/sites-available/tic-tac-toe.conf`:

```apache
<VirtualHost *:80>
    ServerName tictactoe.yourdomain.com

    ProxyPreserveHost On
    ProxyRequests Off

    RewriteEngine On
    RewriteCond %{HTTP:Upgrade} =websocket [NC]
    RewriteRule /(.*) ws://127.0.0.1:3000/$1 [P,L]
    RewriteCond %{HTTP:Upgrade} !=websocket [NC]
    RewriteRule /(.*) http://127.0.0.1:3000/$1 [P,L]

    ProxyPass / http://127.0.0.1:3000/
    ProxyPassReverse / http://127.0.0.1:3000/

    ErrorLog ${APACHE_LOG_DIR}/tic-tac-toe-error.log
    CustomLog ${APACHE_LOG_DIR}/tic-tac-toe-access.log combined
</VirtualHost>
```

Enable:

```bash
sudo a2ensite tic-tac-toe.conf
sudo apache2ctl configtest
sudo systemctl reload apache2
```

### Apache logs

```bash
sudo tail -f /var/log/apache2/tic-tac-toe-error.log
sudo tail -f /var/log/apache2/tic-tac-toe-access.log
```

---

## Nginx reverse proxy

Create `/etc/nginx/sites-available/tic-tac-toe`:

```nginx
server {
    listen 80;
    server_name tictactoe.yourdomain.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Enable:

```bash
sudo ln -s /etc/nginx/sites-available/tic-tac-toe /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

PM2 setup is the same as in the [VPS section](#vps--digitalocean).

---

## Environment variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | Port Node listens on |
| `NODE_ENV` | — | Set to `production` on live servers |

The server reads the port here:

```javascript
const PORT = process.env.PORT || 3000;
```

On VPS with Apache/Nginx, Node runs on `127.0.0.1:3000` — the proxy target must match.

---

## SSL and DNS

### DNS

Add an **A record** pointing your subdomain to the server IP:

| Type | Name | Value |
|------|------|--------|
| A | `tictactoe` | `your.droplet.ip` |

### SSL (HTTPS)

**Apache:**

```bash
sudo certbot --apache -d tictactoe.yourdomain.com
```

**Nginx:**

```bash
sudo certbot --nginx -d tictactoe.yourdomain.com
```

**Render / Railway:** enable custom domain in the dashboard; platform handles SSL.

Use `https://` in shared game links after SSL is active.

### Firewall (VPS)

```bash
sudo ufw allow 80
sudo ufw allow 443
sudo ufw enable
sudo ufw status
```

Port **3000** should **not** be public — only Apache/Nginx faces the internet.

---

## Post-deploy checklist

Run through this after every new deployment:

- [ ] Home page loads at your URL
- [ ] `/health` returns `{"status":"ok",...}`
- [ ] **Robot** mode works
- [ ] **Local two player** works
- [ ] **Online:** create game on device A
- [ ] Copy link / QR — open on device B
- [ ] Both players can move; turns sync correctly
- [ ] Win/draw popup appears on both screens
- [ ] **Play Again** rematch works
- [ ] HTTPS works (no mixed-content warnings in browser console)

---

## Updating a live server

### VPS (PM2)

```bash
cd /var/www/tic-tac-toe
git pull
npm install --production
pm2 restart tic-tac-toe
pm2 logs tic-tac-toe --lines 50
```

### Render / Railway

Push to GitHub — platform auto-redeploys (if connected).

Or trigger manual redeploy from the dashboard.

> **Note:** restarting the server clears all active online games (rooms are in memory).

---

## Troubleshooting

### General

| Problem | Cause | Fix |
|---------|-------|-----|
| `npm start` fails | Missing Node 18+ or deps | `node -v`, run `npm install` |
| Page blank | Wrong document root | Full stack must run `npm start`, not static-only hosting |
| Online button does nothing | Socket.IO not connected | Check browser console; verify backend is running |

### Online multiplayer

| Problem | Cause | Fix |
|---------|-------|-----|
| Site loads, online fails | WebSocket blocked | Enable Apache `proxy_wstunnel` or Nginx `Upgrade` headers |
| "Unable to connect to server" | Backend down or wrong URL | Check `pm2 status` or cloud dashboard |
| "Game does not exist" | Room expired or server restarted | Create a new game |
| "Room is already full" | Third player joined | Only 2 players per room |
| Moves not syncing | Proxy misconfiguration | Verify WebSocket proxy; check server logs |

### VPS / Apache

| Problem | Cause | Fix |
|---------|-------|-----|
| 502 Bad Gateway | Node not running | `pm2 restart tic-tac-toe` |
| Connection refused | Wrong port | App must listen on same port as proxy (`3000`) |
| Laravel site broken | Config conflict | Separate subdomain + VirtualHost |

### Logs

```bash
# Node (VPS)
pm2 logs tic-tac-toe

# Apache
sudo tail -f /var/log/apache2/tic-tac-toe-error.log

# Nginx
sudo tail -f /var/log/nginx/error.log
```

---

## Capacity and limits

| Topic | Detail |
|-------|--------|
| Players per game | **2** (X and O) |
| Max concurrent games | No hard code limit — depends on RAM and WebSocket connections |
| Room storage | In-memory (`Map`) — lost on server restart |
| Room cleanup | Removed after 30 min idle or when both players leave |
| Reconnect window | 60 seconds after disconnect |

Tic-tac-toe is lightweight; a small VPS can handle many simultaneous two-player games.

---

## Production checklist

Before going live:

- [ ] Node 18+ on server
- [ ] `npm install --production` completed
- [ ] PM2 (VPS) or platform start command configured
- [ ] Reverse proxy with **WebSocket** support (VPS)
- [ ] HTTPS enabled
- [ ] Subdomain DNS propagated
- [ ] Firewall: only 80/443 public (VPS)
- [ ] `/health` monitored (optional — Render uses this automatically)
- [ ] Post-deploy checklist passed

---

## Related files

| File | Purpose |
|------|---------|
| [`server/server.js`](server/server.js) | Express + Socket.IO backend |
| [`package.json`](package.json) | Scripts and dependencies |
| [`render.yaml`](render.yaml) | Render deployment config |
| [`vercel.json`](vercel.json) | Vercel static config |
| [`netlify.toml`](netlify.toml) | Netlify static config |
| [`README.md`](README.md) | Project overview and quick start |
