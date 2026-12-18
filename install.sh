#!/usr/bin/env bash
set +x
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
umask 077

fail() { printf '%s\n' "$*" >&2; exit 1; }
ask() {
  local variable="$1" label="$2" default="${3:-}" answer
  if [[ -n $default ]]; then label="$label [$default]"; fi
  IFS= read -r -p "$label: " answer
  printf -v "$variable" '%s' "${answer:-$default}"
}
secret() {
  IFS= read -r -s -p "$2: " "$1"
  printf '\n'
}
valid_host() {
  [[ $1 =~ ^[a-zA-Z0-9]([a-zA-Z0-9.-]*[a-zA-Z0-9])?$ && $1 == *.* && $1 != *..* ]]
}
valid_mail() {
  local pattern='^[A-Za-z0-9._+%-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'
  [[ $1 =~ $pattern ]]
}

[[ -t 0 ]] || fail 'Starte den Installer in einer SSH-Sitzung mit Terminal.'
[[ $# -le 1 && ( $# -eq 0 || ${1:-} == --resume ) ]] || fail 'Aufruf: bash install.sh [--resume]'
docker compose version >/dev/null || fail 'Installiere zuerst Docker mit dem Compose-Plugin.'
docker info >/dev/null || fail 'Dieser Benutzer braucht Zugriff auf den Docker-Dienst.'

if [[ ${1:-} == --resume ]]; then
  [[ -f .env && -f .jufo-secrets/msmtprc && -f .jufo-secrets/smtp-password ]] || fail 'Die Dateien für eine unterbrochene Installation fehlen.'
else
  [[ ! -e .env && ! -e .jufo-secrets ]] || fail 'Die Installation ist bereits konfiguriert. Zum Fortsetzen: bash install.sh --resume'
  ask site 'JuFo-Subdomain ohne https://'
  valid_host "$site" || fail 'Gib einen gültigen Domainnamen wie jufo.example.org ein.'
  ask proxy 'Webserver auf dem VPS: nginx oder caddy' nginx
  [[ $proxy == nginx || $proxy == caddy ]] || fail 'Wähle nginx oder caddy.'
  ask admin_user 'Admin-Benutzername (a–z, 0–9, Punkt, Unterstrich oder Bindestrich)' admin
  [[ $admin_user =~ ^[a-z0-9][a-z0-9._-]{2,63}$ ]] || fail 'Der Admin-Benutzername ist ungültig.'
  ask recovery_email 'Wiederherstellungs-E-Mail für den Admin'
  valid_mail "$recovery_email" || fail 'Die Wiederherstellungs-E-Mail ist ungültig.'
  ask smtp_host 'SMTP-Server deines E-Mail-Anbieters' smtp.ionos.de
  valid_host "$smtp_host" || fail 'Der SMTP-Servername ist ungültig.'
  ask smtp_port 'SMTP-Port (465 für TLS, 587 für STARTTLS)' 465
  case "$smtp_port" in
    465) starttls=off ;;
    587) starttls=on ;;
    *) fail 'Wähle Port 465 oder 587.' ;;
  esac
  ask mail_from 'E-Mail-Adresse des SMTP-Postfachs (Absender)'
  valid_mail "$mail_from" || fail 'Die Absenderadresse ist ungültig.'
  secret mail_password 'Passwort des SMTP-Postfachs'
  [[ -n $mail_password ]] || fail 'Das SMTP-Passwort wird benötigt.'
fi

secret admin_password 'Neues JuFo-Admin-Passwort (mindestens 12 Zeichen)'
secret confirmation 'Admin-Passwort wiederholen'
[[ $admin_password == "$confirmation" ]] || fail 'Die beiden Passwörter stimmen nicht überein.'
[[ ${#admin_password} -ge 12 && ${#admin_password} -le 200 ]] || fail 'Das Admin-Passwort muss 12 bis 200 Zeichen lang sein.'
unset confirmation

if [[ ${1:-} != --resume ]]; then
  mkdir -m 700 .jufo-secrets
  printf '%s\n' "$mail_password" > .jufo-secrets/smtp-password
  unset mail_password
  cat > .jufo-secrets/msmtprc <<CONFIG
defaults
auth on
tls on
tls_starttls $starttls
tls_trust_file /etc/ssl/certs/ca-certificates.crt
timeout 12

account default
host $smtp_host
port $smtp_port
from $mail_from
user $mail_from
passwordeval /bin/cat /run/secrets/jufo-smtp-password
CONFIG
  # The private host directory guards the two read-only files mounted for the container user.
  chmod 444 .jufo-secrets/msmtprc .jufo-secrets/smtp-password
  {
    printf 'SITE_ADDRESS=%s\nADMIN_USERNAME=%s\nADMIN_RECOVERY_EMAIL=%s\nMAIL_FROM=%s\n' "$site" "$admin_user" "$recovery_email" "$mail_from"
    printf 'BACKUP_INTERVAL_HOURS=24\n'
    if [[ $proxy == nginx ]]; then
      printf 'COMPOSE_FILE=compose.yaml:compose.nginx.yaml\n'
    else
      printf 'COMPOSE_PROFILES=caddy\n'
    fi
  } > .env
fi

docker compose build workspace
printf '%s' "$admin_password" | docker compose run --rm -T --no-deps workspace node server/index.mjs --setup-admin
unset admin_password
docker compose up -d
docker compose ps
printf '\nWeiter mit HTTPS und Mailtest in ANLEITUNG_VSERVER.md.\n'
