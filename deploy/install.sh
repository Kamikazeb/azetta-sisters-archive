#!/usr/bin/env bash
# One-step installer for the Tarakna Sisters shop on a fresh Ubuntu 22.04/24.04 server.
#
#   As root, after cloning the repository to /var/www/tarakna:
#     bash /var/www/tarakna/deploy/install.sh
#
# Installs Node.js, PostgreSQL, Redis, nginx and PM2, creates the database,
# writes both settings files, loads the catalog, creates the admin login,
# builds and starts the website and the backend, and turns on HTTPS.
#
# It asks a few questions (admin login, PayPal keys, email password). PayPal and
# email can be left empty and added later by running this script again: it keeps
# everything already set up and only asks for what is still missing.
# Every answer can also be given as an environment variable of the same name.
set -euo pipefail

ROOT="${TARAKNA_ROOT:-/var/www/tarakna}"
APP_USER="${APP_USER:-tarakna}"
DB_NAME="${DB_NAME:-tarakna}"
DB_USER="${DB_USER:-tarakna}"
LOG="/var/log/tarakna-install.log"

bold() { printf '\n\033[1m▸ %s\033[0m\n' "$*"; }
note() { printf '  %s\n' "$*"; }
warn() { printf '\033[33m  ! %s\033[0m\n' "$*"; }
die() { printf '\033[31m✗ %s\033[0m\n' "$*" >&2; exit 1; }
as_app() { sudo -u "$APP_USER" -H bash -c "cd '$ROOT' && $*"; }
svc() { # start + enable a system service (works with or without systemd)
  if pidof systemd >/dev/null 2>&1; then systemctl enable --now "$1" >/dev/null 2>&1 || systemctl restart "$1";
  else service "$1" start >/dev/null 2>&1 || true; fi
}

# Read KEY from an env file ("" if missing).
env_get() { [ -f "$1" ] && grep -E "^$2=" "$1" | tail -1 | cut -d= -f2- | sed -e "s/^[\"']//" -e "s/[\"']\$//" || true; }
# Quote a secret for a .env file so characters like # or spaces survive.
q() { case "$1" in *"'"*) printf '"%s"' "$1" ;; *) printf "'%s'" "$1" ;; esac; }
# Set KEY=VALUE in an env file (replacing an existing line).
env_set() {
  local file="$1" key="$2" val="$3"
  touch "$file"
  if grep -qE "^$key=" "$file"; then
    KEY="$key" VAL="$val" python3 - "$file" <<'PY'
import os, sys
p = sys.argv[1]; k = os.environ["KEY"]; v = os.environ["VAL"]
lines = open(p).read().splitlines()
lines = [f"{k}={v}" if l.startswith(k + "=") else l for l in lines]
open(p, "w").write("\n".join(lines) + "\n")
PY
  else
    printf '%s=%s\n' "$key" "$val" >>"$file"
  fi
}
# ask VAR "Question" [default] [secret]
ask() {
  local var="$1" q="$2" def="${3:-}" secret="${4:-}" ans=""
  if [ -n "${!var:-}" ]; then return; fi
  if [ ! -t 0 ]; then printf -v "$var" '%s' "$def"; return; fi
  if [ -n "$secret" ]; then read -r -s -p "  $q: " ans; echo; else read -r -p "  $q${def:+ [$def]}: " ans; fi
  printf -v "$var" '%s' "${ans:-$def}"
}

[ "$(id -u)" = 0 ] || die "Run as root (log in as root, or use: sudo bash $0)."
[ -f "$ROOT/backend/package.json" ] || die "Repository not found in $ROOT. Clone it there first (see docs/DEPLOY.md)."
# Commands run as the app user, who cannot enter root's folders (such as /root).
cd /
. /etc/os-release
[ "${ID:-}" = ubuntu ] || warn "Tested on Ubuntu; this is ${PRETTY_NAME:-unknown}."
exec > >(tee -a "$LOG") 2>&1
echo "=== $(date -Is) install.sh ==="

BENV="$ROOT/backend/.env"
FENV="$ROOT/.env.local"
FIRST_RUN=1; [ -f "$BENV" ] && FIRST_RUN=0

# ---------------------------------------------------------------- questions
bold "A few questions"
CUR_DOMAIN="$(env_get "$BENV" STOREFRONT_URL | sed -E 's#https?://(www\.)?##')"
ask DOMAIN "Website domain (without www)" "${CUR_DOMAIN:-taraknasisters.com}"
DOMAIN="${DOMAIN#www.}"
ask CERT_EMAIL "Email for HTTPS certificate notices" "info@$DOMAIN"
if [ "$FIRST_RUN" = 1 ] || [ -n "${ADMIN_PASSWORD:-}" ]; then
  ask ADMIN_EMAIL "Admin login email" "info@$DOMAIN"
  while [ -z "${ADMIN_PASSWORD:-}" ]; do
    ask ADMIN_PASSWORD "Admin login password (8+ characters)" "" secret
    if [ -t 0 ] && [ -n "$ADMIN_PASSWORD" ]; then
      ask ADMIN_PASSWORD2 "Same password again" "" secret
      [ "$ADMIN_PASSWORD" = "$ADMIN_PASSWORD2" ] || { warn "Passwords differ, try again."; ADMIN_PASSWORD=""; unset ADMIN_PASSWORD2; }
    fi
    [ ${#ADMIN_PASSWORD} -ge 8 ] || { [ -t 0 ] || die "ADMIN_PASSWORD must have 8+ characters."; warn "At least 8 characters."; ADMIN_PASSWORD=""; unset ADMIN_PASSWORD2; }
  done
fi
if [ -z "$(env_get "$BENV" PAYPAL_CLIENT_ID)" ]; then
  note "PayPal keys: developer.paypal.com → Apps & Credentials. Press Enter to skip for now."
  ask PAYPAL_CLIENT_ID "PayPal Client ID" ""
  if [ -n "${PAYPAL_CLIENT_ID:-}" ]; then
    ask PAYPAL_CLIENT_SECRET "PayPal Secret" "" secret
    ask PAYPAL_ENVIRONMENT "sandbox (test money) or live" "sandbox"
  fi
fi
if [ -z "$(env_get "$BENV" SMTP_PASS)" ]; then
  note "Password of the mailbox info@$DOMAIN (hPanel → Emails), for order emails. Enter to skip."
  ask SMTP_PASS "Mailbox password" "" secret
fi

# ---------------------------------------------------------------- system packages
bold "Installing system software (a few minutes)"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq git curl ca-certificates gnupg build-essential python3 nginx postgresql redis-server certbot python3-certbot-nginx ufw sudo dnsutils >/dev/null
NODE_MAJOR="$(node -v 2>/dev/null | sed -E 's/^v([0-9]+).*/\1/' || echo 0)"
if [ "${NODE_MAJOR:-0}" -lt 20 ]; then
  note "Installing Node.js 22"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null
  apt-get install -y -qq nodejs >/dev/null
fi
command -v pm2 >/dev/null || npm install -g pm2 --silent >/dev/null
note "Node $(node -v), npm $(npm -v), PM2 $(pm2 -v 2>/dev/null | tail -1)"
svc postgresql; svc redis-server; svc nginx

if command -v ufw >/dev/null && pidof systemd >/dev/null 2>&1; then
  ufw allow OpenSSH >/dev/null; ufw allow 'Nginx Full' >/dev/null; ufw --force enable >/dev/null || warn "Firewall not enabled"
fi

# ---------------------------------------------------------------- app user + files
bold "App user and files"
id "$APP_USER" >/dev/null 2>&1 || adduser --disabled-password --gecos "" "$APP_USER" >/dev/null
# Let the app user pull updates with the same GitHub login as root.
if [ -f /root/.git-credentials ] && [ ! -f "/home/$APP_USER/.git-credentials" ]; then
  install -m 600 -o "$APP_USER" -g "$APP_USER" /root/.git-credentials "/home/$APP_USER/.git-credentials"
fi
sudo -u "$APP_USER" -H git config --global credential.helper store
sudo -u "$APP_USER" -H git config --global --add safe.directory "$ROOT"
chown -R "$APP_USER:$APP_USER" "$ROOT"

# ---------------------------------------------------------------- database
bold "Database"
DB_PASS="$(env_get "$BENV" DATABASE_URL | sed -nE 's#^postgres://[^:]+:([^@]+)@.*#\1#p')"
[ -n "$DB_PASS" ] || DB_PASS="$(openssl rand -hex 16)"
if sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='$DB_USER'" | grep -q 1; then
  sudo -u postgres psql -qc "ALTER USER $DB_USER WITH PASSWORD '$DB_PASS';"
else
  sudo -u postgres psql -qc "CREATE USER $DB_USER WITH PASSWORD '$DB_PASS';"
fi
sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='$DB_NAME'" | grep -q 1 ||
  sudo -u postgres psql -qc "CREATE DATABASE $DB_NAME OWNER $DB_USER;"
note "Database $DB_NAME ready"

# ---------------------------------------------------------------- settings files
bold "Settings"
[ -f "$BENV" ] || install -m 600 -o "$APP_USER" -g "$APP_USER" "$ROOT/backend/.env.example" "$BENV"
[ -f "$FENV" ] || install -m 600 -o "$APP_USER" -g "$APP_USER" "$ROOT/.env.example" "$FENV"
secret() { local v; v="$(env_get "$BENV" "$1")"; if [ -z "$v" ] || [ "$v" = CHANGE_ME ]; then openssl rand -hex 32; else echo "$v"; fi; }
REVALIDATE_SECRET="$(secret REVALIDATE_SECRET)"
env_set "$BENV" DATABASE_URL "postgres://$DB_USER:$DB_PASS@localhost:5432/$DB_NAME"
env_set "$BENV" REDIS_URL "redis://localhost:6379"
env_set "$BENV" MEDUSA_BACKEND_URL "https://api.$DOMAIN"
env_set "$BENV" STOREFRONT_URL "https://www.$DOMAIN"
env_set "$BENV" STORE_CORS "https://www.$DOMAIN,https://$DOMAIN"
env_set "$BENV" ADMIN_CORS "https://api.$DOMAIN"
env_set "$BENV" AUTH_CORS "https://www.$DOMAIN,https://$DOMAIN,https://api.$DOMAIN"
env_set "$BENV" JWT_SECRET "$(secret JWT_SECRET)"
env_set "$BENV" COOKIE_SECRET "$(secret COOKIE_SECRET)"
env_set "$BENV" REVALIDATE_SECRET "$REVALIDATE_SECRET"
env_set "$BENV" SMTP_USER "info@$DOMAIN"
env_set "$BENV" SMTP_FROM "\"Tarakna Sisters <info@$DOMAIN>\""
env_set "$BENV" STORE_EMAIL "info@$DOMAIN"
if [ -n "${SMTP_PASS:-}" ]; then
  env_set "$BENV" SMTP_HOST "smtp.hostinger.com"
  env_set "$BENV" SMTP_PORT "465"
  env_set "$BENV" SMTP_PASS "$(q "$SMTP_PASS")"
fi
if [ -n "${PAYPAL_CLIENT_ID:-}" ]; then
  env_set "$BENV" PAYPAL_CLIENT_ID "$PAYPAL_CLIENT_ID"
  env_set "$BENV" PAYPAL_CLIENT_SECRET "$(q "${PAYPAL_CLIENT_SECRET:-}")"
  env_set "$BENV" PAYPAL_ENVIRONMENT "${PAYPAL_ENVIRONMENT:-sandbox}"
  env_set "$FENV" NEXT_PUBLIC_PAYPAL_CLIENT_ID "$PAYPAL_CLIENT_ID"
fi
env_set "$FENV" SITE_URL "https://www.$DOMAIN"
env_set "$FENV" MEDUSA_BACKEND_URL "http://127.0.0.1:9000"
env_set "$FENV" NEXT_PUBLIC_MEDUSA_BACKEND_URL "https://api.$DOMAIN"
env_set "$FENV" REVALIDATE_SECRET "$REVALIDATE_SECRET"
chown "$APP_USER:$APP_USER" "$BENV" "$FENV"; chmod 600 "$BENV" "$FENV"
note "backend/.env and .env.local written"

# ---------------------------------------------------------------- backend: install, migrate, seed, admin
bold "Shop backend: install and database tables"
as_app "cd backend && npm ci --no-audit --no-fund --loglevel=error && npx medusa db:migrate" >/dev/null
note "Tables ready"

bold "Loading the catalog (about 5 minutes the first time)"
SEED_OUT="$(as_app "cd backend && npm run seed 2>&1")" || { echo "$SEED_OUT" | tail -30; die "Catalog import failed."; }
PK="$(echo "$SEED_OUT" | grep -oE 'pk_[0-9a-f]{20,}' | tail -1)"
[ -n "$PK" ] || { echo "$SEED_OUT" | tail -30; die "Catalog loaded but no publishable key was printed."; }
env_set "$FENV" NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY "$PK"
note "270 products loaded; storefront key saved"

if [ -n "${ADMIN_EMAIL:-}" ] && [ -n "${ADMIN_PASSWORD:-}" ]; then
  bold "Admin login"
  if sudo -u "$APP_USER" -H env E="$ADMIN_EMAIL" P="$ADMIN_PASSWORD" bash -c 'cd "$0/backend" && npx medusa user -e "$E" -p "$P"' "$ROOT" >/dev/null 2>&1; then
    note "Created $ADMIN_EMAIL"
  else
    warn "Could not create $ADMIN_EMAIL (it may exist already). To add another: cd $ROOT/backend && npx medusa user -e EMAIL -p PASSWORD"
  fi
fi

# ---------------------------------------------------------------- build + start
bold "Building and starting the website and backend (5–10 minutes)"
as_app "SKIP_PULL=1 TARAKNA_ROOT='$ROOT' bash deploy/deploy.sh"
if pidof systemd >/dev/null 2>&1; then
  env PATH="$PATH" pm2 startup systemd -u "$APP_USER" --hp "/home/$APP_USER" >/dev/null && note "Starts automatically after a reboot"
else
  warn "No systemd: PM2 will not restart the apps after a reboot"
fi

# ---------------------------------------------------------------- nginx + https
bold "Web server"
sed "s/taraknasisters\.com/$DOMAIN/g" "$ROOT/deploy/nginx.conf" >/etc/nginx/sites-available/tarakna
ln -sfn ../sites-available/tarakna /etc/nginx/sites-enabled/tarakna
rm -f /etc/nginx/sites-enabled/default
nginx -t >/dev/null 2>&1 || { nginx -t; die "nginx configuration error"; }
if pidof systemd >/dev/null 2>&1; then systemctl reload nginx; else nginx -s reload 2>/dev/null || nginx; fi

SERVER_IP="$(curl -fs4 --max-time 10 https://api.ipify.org || true)"
[ -n "$SERVER_IP" ] || SERVER_IP="$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<NF;i++) if($i=="src") print $(i+1)}')"
dns_ok=1
for h in "$DOMAIN" "www.$DOMAIN" "api.$DOMAIN"; do
  ip="$(dig +short A "$h" | tail -1)"
  if [ -z "$SERVER_IP" ] || [ "$ip" != "$SERVER_IP" ]; then dns_ok=0; warn "$h points to '${ip:-nothing}', this server is ${SERVER_IP:-unknown}"; fi
done
HTTPS=0
if [ "$dns_ok" = 1 ]; then
  bold "HTTPS certificate"
  if certbot --nginx --non-interactive --agree-tos --redirect -m "$CERT_EMAIL" -d "$DOMAIN" -d "www.$DOMAIN" -d "api.$DOMAIN"; then HTTPS=1; else warn "Certificate request failed (see above)."; fi
else
  warn "DNS does not point here yet, so HTTPS is not set up."
fi

# ---------------------------------------------------------------- summary
PAYPAL_SET="$(env_get "$BENV" PAYPAL_CLIENT_ID)"; SMTP_SET="$(env_get "$BENV" SMTP_PASS)"
printf '\n\033[1;32m✓ Tarakna Sisters is installed\033[0m\n\n'
echo "  Website:  https://www.$DOMAIN"
echo "  Admin:    https://api.$DOMAIN/app   (login: ${ADMIN_EMAIL:-the admin email you chose})"
echo
[ "$HTTPS" = 1 ] || {
  echo "  • HTTPS is not on yet. Point the DNS A records @, www and api to ${SERVER_IP:-this server},"
  echo "    wait until they work, then run this script again (it only finishes what is missing)."; }
[ -n "$PAYPAL_SET" ] || echo "  • PayPal is not set up: customers cannot pay yet. Run this script again to add the keys."
[ -n "$SMTP_SET" ] || echo "  • Email is not set up: order emails are not sent. Run this script again to add the password."
echo "  • In the admin, set shipping prices (Settings → Locations & Shipping) and VAT (Settings → Tax Regions)."
echo "  • To update the site after changes are pushed to GitHub: sudo -u $APP_USER bash $ROOT/deploy/deploy.sh"
echo
echo "  Full log: $LOG"
