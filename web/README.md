# VibeASO

Deutsche Web-Portierung von [OpenASO](https://github.com/hubab1/OpenASO), Copyright © 2026 OpenASO contributors, unter der [MIT-Lizenz](../LICENSE). Der Swift-Client bleibt eigenständig. Die Web-App nutzt Next.js App Router, Tailwind CSS 4, shadcn Base Nova, Geist, Lucide und SQLite.

## Arbeitsablauf

1. Store (App Store oder Google Play), Land und App hinzufügen. Die Suche akzeptiert einen Namen oder die App-ID, im App Store eine Zahl, bei Google Play den Paketnamen wie `com.beispiel.app`. Dieselbe App lässt sich für mehrere Länder und in beiden Stores speichern und über das Auswahlfeld wechseln.
2. Unter **Keywords** einzelne Begriffe oder Listen mit Kommas, Semikolons oder Zeilenumbrüchen einfügen. CSV-Dateien benötigen eine Spalte `Keyword`. Optionale Spalten `App Id` und `Country` müssen zur Auswahl passen. Pro Import sind 100 Begriffe und pro App und Land 200 Keywords möglich. Vorschläge verwenden Wörter aus dem eigenen Titel und den ersten zehn Treffern der letzten Messungen.
3. **Aktualisieren** ruft Bewertungen, Suchergebnisse und Rezensionen ab. Die tägliche Option ist anfangs aus. Jeder Start setzt den nächsten fälligen Lauf bei aktivem Zeitplan auf 24 Stunden später. Ein laufender Node-Prozess verarbeitet fällige Aufträge auch ohne geöffneten Browser. SQLite speichert Warteschlange und Zeitplan. Bei Unterbrechung wird der Auftrag nach Ablauf der zweiminütigen Sperre erneut versucht.
4. Eine Keyword-Zeile öffnet die letzten 90 Messungen. Eine Messung zeigt ihre damaligen Treffer. Der Trend vergleicht die letzten beiden verfügbaren Ränge. Steht die eigene App nicht in der Trefferliste, nennt die Anzeige die Trefferzahl dieser Messung, etwa „Nicht unter den ersten 30“. **Bewertungen** zeigt die letzten 90 Messungen und bis zu 150 zuletzt erfasste Rezensionen. Die CSV-Exporte enthalten die aktuellen Keywords bzw. den gesamten gespeicherten Rang- oder Bewertungsverlauf. Zeitstempel im Export sind UTC, die Oberfläche verwendet Berliner Zeit.
5. **Quellen** zeigt separat importierte Tageswerte pro App-ID. Alle Länder derselben App teilen diese Daten.

## Daten und Grenzen

Nur öffentliche Lesezugriffe auf iTunes Search und Lookup für iPhone-Apps, Apple Reviews RSS und die Webseiten von Google Play. Bei der Suche erhält der jeweilige Store den Suchbegriff, das Land oder die App-ID, Google Play zusätzlich die Sprache. Die App sendet keine importierten Kennzahlen an die Stores. Keine Store- oder Google-Konten, OAuth, Werbung, Tracking-Skripte oder extern geladenen Schriften.

### App Store

Die Rangfolge entspricht dem iTunes-Fallback von OpenASO. Die erste Position ist 1. Wie in `RankingMatcher.swift` hat die Store-ID Vorrang vor der Bundle-ID. Bis zu 100 Ergebnisse werden gespeichert. Die App-Store-Oberfläche kann anders sortieren. Lookup liefert Durchschnitt und Anzahl. RSS verwendet den Länderpfad, lädt maximal drei Seiten mit je bis zu 50 Rezensionen und dedupliziert nach ID. Die Anzeige ist ein Ausschnitt. Die Liste der Storefront-Codes stammt aus OpenASO.

### Google Play

Der Abruf nutzt [google-play-scraper](https://github.com/facundoolano/google-play-scraper) (MIT). Den Store bestimmt allein die App-ID: Paketnamen enthalten immer einen Punkt, App-Store-IDs sind Zahlen. Das Datenbankschema ist deshalb unverändert.

- **Tiefe:** Eine Suche liefert meist rund 30 Treffer, bei Markennamen weniger. Für einzelne Begriffe liefert Google Play weitere Seiten, dann speichert VibeASO bis zu 100. Maßgeblich ist die Trefferzahl der jeweiligen Messung.
- **Sprache:** Sie folgt aus dem Land über `Intl.Locale("und-<Land>").maximize().language`, zum Beispiel `de` für DE, AT und CH, `en` für US, GB und CA, `nl` für BE und `hi` für IN. Für CN, HK, MO und TW wird `zh-<Land>` gesendet. Kennt Google Play eine Sprache nicht, wählt es selbst eine andere.
- **Bewertungen:** Durchschnitt und Anzahl fehlen, solange Google Play für die App in diesem Land keine zeigt. Bis zu 150 neueste Rezensionen in der verwendeten Sprache, ohne Titel, da Google Play keine Titel kennt.
- **Leere Antworten:** Null Treffer gelten nur, wenn Google Play ausdrücklich „Keine Ergebnisse“ meldet. Jede andere leere oder unlesbare Antwort ist ein Abruffehler und wird nicht als Messung gespeichert.

### Für beide Stores

Ein fehlender Treffer ist kein Rang. Abruffehler sind gesondert sichtbar, vorhandene Messungen bleiben erhalten. Weder vollständige historische Store-Daten noch Suchvolumen, bezahlte Kennzahlen oder Antworten auf Rezensionen sind verfügbar.

## Lokaler JSON-Import

Im Bereich **Quellen** eine UTF-8-Datei auswählen oder innerhalb einer gültigen Sitzung `POST /api/metrics/import` verwenden. Der Browser sendet das Sitzungscookie. Erforderlich sind die Header `Content-Type: application/json`, `X-VibeASO: 1` und `Origin` exakt wie `VIBEASO_ORIGIN`. Der gesamte Request-Body darf maximal **1 MiB (1.048.576 Bytes)** groß sein. Pro Datei sind 1 bis 5.000 Zeilen einer Quelle und eine bereits erfasste App-ID (Zahl oder Paketname) zulässig.

Beispiel für `ga4-app` (für `ga4-web` nur den Quellnamen ändern)

```json
{"version":1,"appId":"123456789","source":"ga4-app","rows":[{"date":"2026-12-01","activeUsers":12,"sessions":15}]}
```

Beispiel für `gsc`

```json
{"version":1,"appId":"123456789","source":"gsc","rows":[{"date":"2026-12-01","clicks":8,"impressions":120,"position":4.25}]}
```

Nur diese Felder sind zulässig. Keine Nutzer-, Konto- oder Ereignisdaten. Datum im Format YYYY-MM-DD, Zählwerte als nichtnegative ganze Zahlen und durchschnittliche Position als positive Zahl. Identische Zeilen zählen einmal. Widersprüche innerhalb einer Datei verwerfen den gesamten Import. Eine spätere Datei ersetzt geänderte Tageswerte pro App, Quelle und Datum. Die Antwort enthält `days` und `changed`. Aktive Nutzer werden nie über Tage summiert.

## Lesezugriff als JSON

Innerhalb einer gültigen Sitzung liefert `GET /api/apps` alle erfassten Apps und `GET /api/dashboard?id=<id>` die Daten einer App: Keywords mit den letzten 90 Messungen, Bewertungen, Rezensionen, Tageswerte und Vorschläge. `<id>` ist das Feld `id` aus der App-Liste.

## CLI

[`scripts/vibeaso.mjs`](scripts/vibeaso.mjs) ist eine einzelne Datei und läuft mit Node.js 24 ohne `npm install`.

```sh
node scripts/vibeaso.mjs apps
node scripts/vibeaso.mjs search "golf schwung" --store google --country DE
node scripts/vibeaso.mjs add to.vibelabs.golf --country DE
node scripts/vibeaso.mjs keywords add 2 "golfschwung, golf training"
node scripts/vibeaso.mjs refresh 2 --wait
node scripts/vibeaso.mjs show 2 --json
node scripts/vibeaso.mjs competitors 2 golfschwung
node scripts/vibeaso.mjs export 2 history > verlauf.csv
```

Dazu kommen `keywords remove <id> <begriff>` (löscht auch den Verlauf) und `daily <id> on|off`. `--json` gibt es bei jedem Befehl, `--help` zeigt alle Optionen. Fehler stehen auf stderr, der Exitcode ist dann ungleich 0. Das gilt auch, wenn `refresh --wait` mit Abruffehlern endet oder die Höchstdauer überschreitet (300 Sekunden plus 10 je Keyword, änderbar mit `--timeout`). In `show --json` bedeutet `rank: null` mit gesetztem `at`, dass die App nicht unter den `total` Treffern war. Ohne `at` gibt es noch keine Messung.

Das Passwort kommt aus `VIBEASO_PASSWORD`, sonst aus der gleichnamigen Zeile in `~/.config/vibeaso/production.env`. Die Adresse kommt aus `VIBEASO_ORIGIN`, sonst gilt `https://vibeaso.vibelabs.to`. Die Sitzung liegt je Adresse mit Dateirechten 0600 in `~/.cache/vibeaso/`. Jeder Aufruf meldet sich höchstens einmal an, damit die gemeinsame Login-Sperre nicht greift.

## Container

Im Repository-Root mit dem Dockerfile bauen. Eine Instanz mit persistentem, für UID 1000 beschreibbarem Volume unter `/data` betreiben. Der Prozess läuft als `node` auf Port 3000. Die MIT-Lizenz liegt im Image unter `/app/LICENSE`. `GET /healthz` antwortet unabhängig von der Konfiguration mit HTTP 200 und leerem Body. Der Endpunkt prüft nur die Erreichbarkeit.

Falls der Hoster den Docker-Healthcheck überschreibt, als Healthcheck-Typ **CMD** wählen und `node /app/healthcheck.mjs` eintragen. Das Slim-Image benötigt dafür weder curl noch wget. Das Skript prüft `http://127.0.0.1:3000/healthz` ohne Weiterleitungen und ohne Ausgabe. Nur HTTP 200 ergibt Exitcode 0. Bei anderen Statuscodes, Verbindungsfehlern oder nach drei Sekunden Wartezeit endet es mit Exitcode 1. Das Timeout beim Hoster auf mindestens fünf Sekunden setzen.

Zur Laufzeit ein starkes zufälliges `VIBEASO_PASSWORD` (mindestens 20 Zeichen) und `VIBEASO_ORIGIN` (exakter öffentlicher HTTPS-Origin ohne Pfad oder abschließenden Schrägstrich) setzen. TLS am Reverse Proxy terminieren und den Origin-Header erhalten. Bei fehlender oder ungültiger Konfiguration bleiben Nutzdaten gesperrt. Kein Passwort als Build-Argument übergeben. Sitzungen laufen nach zwölf Stunden ab. Passwortwechsel entwertet vorhandene Sitzungen. Nach zehn fehlgeschlagenen Logins in fünf Minuten greift eine gemeinsame Sperre im gleitenden Zeitfenster. SQLite enthält die Nutzdaten im Klartext. Volume schützen und genügend Speicher für wachsende Ergebnislisten einplanen.

## Entwicklung und Prüfung

Im Verzeichnis `web` Node.js 24.14 oder neuer verwenden. Für die Entwicklung über `http://localhost:3000` den entsprechenden Origin, ein eigenes Zufallspasswort und optional `VIBEASO_DATA_DIR` für ein beschreibbares lokales Datenverzeichnis setzen. HTTP ist ausschließlich für localhost vorgesehen. Die npm-Skripte und das Image deaktivieren die Next-Telemetrie.

```sh
npm ci
npm run dev
```

Prüfungen mit isolierten temporären Datenbanken

```sh
npm test
npm run lint
npm run typecheck
npm run build
npx playwright install chromium
npm run test:browser
```

Der Browserlauf startet den gebauten Standalone-Server, prüft Zugriffsgrenzen und die [Arbeitsseiten](../docs/feature-map.md) mit gefüllter Datenbank. Mit `LIVE_SEARCH` als öffentlichem App-Namen und optional `LIVE_TERMS` als Begriffsliste verwendet er die öffentlichen Apple-Endpunkte. Google Play ist im Browserlauf nicht enthalten. `PROOF_DIR` aktiviert lokale Screenshots und Video ohne Passworteingabe.
