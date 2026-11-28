# JuFo Workspace auf dem IONOS-V-Server

Diese Anleitung geht von Ubuntu, einem privaten GitHub-Repository und einer eigenen Subdomain aus. Beispiel: `jufo.deinedomain.de`. Bei einem Server mit bestehendem Nginx wähle im Installer **nginx**. Auf einem freien Server kann **caddy** HTTPS übernehmen.

## 1. Das Paket bei GitHub hochladen

Entpacke die ZIP-Datei. Erstelle auf GitHub ein leeres, privates Repository namens `jufo-workspace`. GitHub soll es leer anlegen, weil die Dateien aus dem Paket kommen. Führe auf deinem Rechner im entpackten Ordner aus:

```bash
cd jufo-workspace
git init -b main
git add .
git diff --cached --name-only
git commit -m "JuFo Workspace für den V-Server"
git remote add origin git@github.com:DEIN-GITHUB-NAME/jufo-workspace.git
git push -u origin main
```

Diese Befehle setzen einen in deinem GitHub-Konto hinterlegten SSH-Schlüssel voraus. Die Ausschlussliste des Projekts hält lokale Konfiguration, SMTP-Geheimnisse, Datenbank und Build-Dateien aus dem Repository. `.env.example` ist die leere Vorlage.

## 2. Domain und Server vorbereiten

1. Lege bei STRATO in der **Domainverwaltung** deine JuFo-Subdomain an. Setze dort den **A-Record** auf die öffentliche IPv4 des IONOS-Servers. Ein **AAAA-Record** ist nur erforderlich, wenn du erreichbares IPv6 für JuFo betreibst.
2. Prüfe im IONOS Cloud Panel und in einer etwaigen lokalen Firewall die Freigabe von TCP **80 und 443**. JuFo verwendet mit Nginx den Host-Port **8091** nur auf `127.0.0.1`.
3. Melde dich per SSH auf dem V-Server an. Installiere Git, falls es fehlt (`sudo apt install git`). Prüfe Docker mit `docker compose version` und `docker info`. Für eine Neuinstallation siehe [Docker Engine für Ubuntu](https://docs.docker.com/engine/install/ubuntu/). Der SSH-Benutzer muss den Docker-Dienst bedienen können.
4. Lege auf dem VPS einen eigenen SSH-Schlüssel für JuFo an. Falls der gewählte Dateiname bereits existiert, lass den vorhandenen Schlüssel bestehen und wähle einen freien Namen.

```bash
ssh-keygen -t ed25519 -f ~/.ssh/jufo_github -C "JuFo VPS"
cat ~/.ssh/jufo_github.pub
```

Füge den angezeigten öffentlichen Schlüssel in GitHub unter **Settings → Deploy keys → Add deploy key** hinzu. Lass die Schreibfreigabe aus. Ergänze in `~/.ssh/config` auf dem VPS diesen Block und setze die Dateirechte mit `chmod 600 ~/.ssh/config`.

```sshconfig
Host github-jufo
    HostName github.com
    User git
    IdentityFile ~/.ssh/jufo_github
    IdentitiesOnly yes
```

```bash
git clone git@github-jufo:DEIN-GITHUB-NAME/jufo-workspace.git
cd jufo-workspace
bash install.sh
```

## 3. Angaben im Installer

| Abfrage | Eingabe |
| --- | --- |
| JuFo-Subdomain | Deine Subdomain ohne `https://` |
| Webserver | `nginx` bei bestehendem Nginx, sonst `caddy` bei freien Ports 80 und 443 |
| Admin-Benutzername | Standard `admin` |
| Wiederherstellungs-E-Mail | Adresse, an die JuFo den Rücksetzlink schicken soll |
| SMTP-Server und Port | Die Daten deines Mailanbieters. Für ein IONOS-Mailpostfach `smtp.ionos.de` mit Port `465` (TLS) oder `587` (STARTTLS) |
| Absender und SMTP-Passwort | E-Mail-Adresse und Passwort eines echten Versandpostfachs. Falls der Anbieter ein App-Passwort verlangt, verwende dieses hier |
| JuFo-Admin-Passwort | Eigenes Passwort mit mindestens 12 Zeichen. Die Eingabe bleibt im Terminal verdeckt |

SMTP-Passwort und Rücksetzadresse können zu verschiedenen Postfächern gehören. PHP versendet aus dem Workspace-Container über das konfigurierte SMTP-Postfach. Das JuFo-Admin-Passwort wird beim Einrichten über die Standardeingabe übergeben und als Passwort-Hash in SQLite gespeichert. SMTP-Zugangsdaten liegen im geschützten Ordner `.jufo-secrets/`.

## 4. HTTPS aktivieren

### Mit vorhandenem Nginx

Kopiere die mitgelieferte Konfiguration als eigenen virtuellen Host. Ersetze `jufo.example.org` überall in den folgenden Befehlen durch deine echte Subdomain.

```bash
sudo install -m 644 deploy/nginx-jufo.conf /etc/nginx/sites-available/jufo
sudoedit /etc/nginx/sites-available/jufo
sudo ln -s /etc/nginx/sites-available/jufo /etc/nginx/sites-enabled/jufo
sudo nginx -t && sudo systemctl reload nginx
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d jufo.example.org --redirect
```

Die Beispielkonfiguration verwendet die Ubuntu-Verzeichnisse für Nginx. Falls du Nginx anders verwaltest, füge den virtuellen Host dort ein. Der Nginx-Proxy leitet auch die Live-Aktualisierungen weiter.

### Mit Caddy

Der Installer startet den Zertifikatsdienst im Container. Wenn DNS und Ports stimmen, stellt Caddy das Zertifikat aus. Prüfe bei Bedarf `docker compose logs --tail=50 https`.

## 5. Anmelden und den Rücksetzlink testen

1. Öffne deine Subdomain über **HTTPS** und melde dich mit dem gerade eingerichteten Admin-Konto an.
2. Melde dich ab, wähle **Passwort vergessen?** und gib die hinterlegte Wiederherstellungsadresse ein.
3. Öffne die E-Mail und setze ein neues Passwort. Der Link gilt 30 Minuten und kann einmal verwendet werden. JuFo meldet bestehende Sitzungen des Administrationskontos ab. Melde dich mit dem neu gesetzten Passwort erneut an.
4. Unter **Administration → + Konto** kannst du ein Lehrkraftkonto anlegen. Schülerkonten registrieren sich über eine im Projekt erzeugte Einladung.

Wenn die E-Mail fehlt, prüfe den Spam-Ordner und `docker compose logs --tail=50 workspace`. Prüfe SMTP-Host, Port, Absender und Passwort. Bei Bedarf zeigt folgender Verbindungstest SMTP-Fehler an, ohne einen Rücksetzlink zu schicken:

```bash
docker compose exec -T workspace msmtp --file=/run/secrets/jufo-msmtprc --serverinfo
```

Wenn der Installer beim Build unterbrochen wurde, starte ihn im selben Ordner mit `bash install.sh --resume`. Existiert das Administrationskonto bereits, behält es sein gesetztes Passwort.

## 6. Updates über Git

```bash
cd ~/jufo-workspace
git pull --ff-only
docker compose up -d --build
docker compose ps
```

Die Projekte und Anhänge liegen im Docker-Volume `workspace-data`. Bei einem gewöhnlichen Update bleibt dieses Volume bestehen. Sichere es regelmäßig und verwende für Updates niemals `docker compose down -v`. Details zu Daten und Wiederherstellung stehen in der [README](README.md).

Weitere Informationen findest du in der [GitHub-Anleitung zu Deploy Keys](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/managing-deploy-keys), der [STRATO DNS-Verwaltung](https://www.strato.de/faq/domains/wie-kann-ich-bei-strato-meine-dns-eintraege-verwalten/), [IONOS SMTP](https://www.ionos.de/hilfe/index.php?id=2490), [IONOS Firewall](https://www.ionos.de/hilfe/index.php?id=5334), [Nginx Proxy-Modul](https://nginx.org/en/docs/http/ngx_http_proxy_module.html) und [PHP-Mailversand](https://www.php.net/manual/en/function.mail.php).
