# Easy Deploy

Short guide to get the game online. For full details, see [server.md](server.md).

---

## 1. Local test (2 minutes)

```bash
npm install
npm start
```

Open **http://localhost:3000**

---

## 2. Pick one method

| Method | Best for | Online play |
|--------|----------|-------------|
| **Render / Railway** | Easiest, no server skills | ✅ |
| **VPS + Apache + PM2** | You already have a droplet | ✅ |

> Robot & Local modes need only the web files. **Online multiplayer always needs Node.js running.**

---

## Option A — Render (easiest)

1. Push project to **GitHub**
2. Go to [render.com](https://render.com) → **New Web Service** → connect repo
3. Render auto-uses `render.yaml`: build `npm install`, start `npm start`
4. Deploy → open your URL (e.g. `https://tic-tac-toe.onrender.com`)

Done. Share that URL for online games.

---

## Option B — VPS with Apache (DigitalOcean + Laravel server)

### On the server

```bash
# Install Node + PM2 (once)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
sudo npm install -g pm2

# Upload project to /var/www/tic-tac-toe, then:
cd /var/www/tic-tac-toe
npm install --production
pm2 start server/server.js --name tic-tac-toe
pm2 save && pm2 startup
```

### Apache (subdomain: tictactoe.yourdomain.com)

```bash
sudo a2enmod proxy proxy_http proxy_wstunnel rewrite headers ssl
sudo systemctl restart apache2
```

**Ports explained:** `80` = HTTP, `443` = HTTPS. In production users should use **https://** (port **443**). Node still runs on `127.0.0.1:3000` — Apache proxies to it.

**Step 1** — Create `/etc/apache2/sites-available/tic-tac-toe.conf` (HTTP first, for Certbot):

```apache
<VirtualHost *:80>
    ServerName tictactoe.yourdomain.com
    ProxyPreserveHost On
    RewriteEngine On
    RewriteCond %{HTTP:Upgrade} =websocket [NC]
    RewriteRule /(.*) ws://127.0.0.1:3000/$1 [P,L]
    RewriteCond %{HTTP:Upgrade} !=websocket [NC]
    RewriteRule /(.*) http://127.0.0.1:3000/$1 [P,L]
    ProxyPass / http://127.0.0.1:3000/
    ProxyPassReverse / http://127.0.0.1:3000/
</VirtualHost>
```

```bash
sudo a2ensite tic-tac-toe.conf
sudo apache2ctl configtest && sudo systemctl reload apache2
sudo certbot --apache -d tictactoe.yourdomain.com
```

Certbot adds a **`:443`** VirtualHost with SSL. Confirm the **443** block has the same `ProxyPass` / WebSocket rules (Certbot usually copies them). Production URL:

```text
https://tictactoe.yourdomain.com
```

**Optional — HTTPS-only config (after SSL cert exists):**

```apache
<VirtualHost *:443>
    ServerName tictactoe.yourdomain.com

    SSLEngine on
    SSLCertificateFile /etc/letsencrypt/live/tictactoe.yourdomain.com/fullchain.pem
    SSLCertificateKeyFile /etc/letsencrypt/live/tictactoe.yourdomain.com/privkey.pem
    Include /etc/letsencrypt/options-ssl-apache.conf

    ProxyPreserveHost On
    RewriteEngine On
    RewriteCond %{HTTP:Upgrade} =websocket [NC]
    RewriteRule /(.*) ws://127.0.0.1:3000/$1 [P,L]
    RewriteCond %{HTTP:Upgrade} !=websocket [NC]
    RewriteRule /(.*) http://127.0.0.1:3000/$1 [P,L]
    ProxyPass / http://127.0.0.1:3000/
    ProxyPassReverse / http://127.0.0.1:3000/
</VirtualHost>

<VirtualHost *:80>
    ServerName tictactoe.yourdomain.com
    Redirect permanent / https://tictactoe.yourdomain.com/
</VirtualHost>
```

Add DNS **A record**: `tictactoe` → your server IP. Open firewall ports **80** and **443**.

---

## Quick check

- [ ] Site loads
- [ ] `/health` shows `{"status":"ok"}`
- [ ] Online: create game → share link → second device joins

---

## Update later

**Render:** push to GitHub (auto redeploys)

**VPS:**

```bash
cd /var/www/tic-tac-toe && git pull && npm install && pm2 restart tic-tac-toe
```

---

## Something broken?

| Issue | Fix |
|-------|-----|
| Online doesn't work | Backend must run Node; Apache needs `proxy_wstunnel` |
| 502 error | `pm2 restart tic-tac-toe` |
| More help | [server.md](server.md) |
