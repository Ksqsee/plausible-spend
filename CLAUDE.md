# CLAUDE.md – Gruppenwerk Analytics

Dashboard und Tracking für die Websites der Gruppenwerk-Firmen (Handwerksbetriebe in Hamburg). Cloudflare Worker + D1, live unter https://gw-analytics.ksqsebastian.workers.dev. Technischer Überblick: README.md.

## Mit dem Nutzer

- Antworten auf Deutsch, in einfacher Sprache, ohne Werbe-Fachjargon (Dashboard-Texte ebenso).
- Für den Nutzer „they/them“ bzw. neutrale Formulierungen.
- Tokens, Passwörter, API-Schlüssel nie im Chat wiederholen, nie committen. E-Mail-Adresse des Nutzers ist privat.

## Daten lesen, ohne Cloudflare-Zugang

Anleitung zur Nutzung: Skill `.claude/skills/gruppenwerk-analytics/SKILL.md`. Der Worker hat einen MCP-Endpunkt: `https://gw-analytics.ksqsebastian.workers.dev/mcp` (OAuth, Anmeldung mit einem Dashboard-Login; Admin sieht alles, Firmen-Login nur die eigene Firma; nur lesend). Als Connector in claude.ai eingetragen, haben ihn alle Sitzungen. Werkzeuge: `firmen_und_websites`, `ueberblick`, `anfragen`, `website_besucher`, `werbung`, `kampagnen_einrichtung`, `google_suche`, `chancen`, `verlauf`, `abfrage`, `daten_aktualisieren` (nur Admin, ruft Google neu ab). Code: `src/mcp.js` (ruft dieselbe `api()` wie das Dashboard auf), Anmeldung: `authorize()` in `src/index.js`.

## Entwickeln und ausliefern

- Branch `gw-analytics` im Repo `Ksqsee/plausible-spend`; pushen mit `git push origin HEAD:gw-analytics`.
- Deploy: `npx wrangler deploy`. D1: `npx wrangler d1 execute gw-analytics --remote --command "…"`. Schema-Änderungen als neue Datei in `migrations/` (fortlaufende Nummer), dann `--file` remote ausführen und committen.
- Cloudflare-Token: als Umgebungs-Geheimnis für `api.cloudflare.com` hinterlegt (sonst den Nutzer fragen). Fehlercode 971 = Drosselung, kurz warten und wiederholen.
- Lokal testen: `.dev.vars` mit `DASHBOARD_PASSWORD=…` (gitignored), `npx wrangler dev --local`; Login `admin` mit diesem Passwort. Lokale D1 enthält keine echten Besucherdaten.
- Dashboard ist eine Datei (`src/dashboard.html`, Vanilla JS). Vor dem Commit Skript-Teile mit `node --check` prüfen und auf Handy-Breite (390 px) ansehen: kein seitliches Scrollen.
- Tracker-Änderungen (`src/tracker.client.js`) wirken auf allen Kunden-Websites sofort: vorsichtig.

## Firmen und Google-Ads-Konten

| Firma (ID) | Websites | Google Ads |
|---|---|---|
| Gruppenwerk (`gruppenwerk`) | gruppenwerk.de | 652-388-9784 |
| Seehafer Elemente (`seehafer`) | seehafer-elemente.de (+ Onepage-Testseiten) | alt 344-127-4121, neu 129-654-6325 |
| Maler Hantke (`hantke`) | maler-hantke.de, bautrocknung-hantke.de, leckortung-hantke.de | alt 913-818-3446, neu 493-713-5791 |
| Tischlerei Brink (`brink`) | tischlerei-brink.de, dichtungen-brink.de | alt 570-032-2907, neu 418-312-7833 |
| J. Werner Gerüstbau (`werner`) | j-werner-geruestbau.de | alt 660-719-2807, neu 223-074-5219 |
| Ground Passion (`groundpassion`) | groundpassion.de | 537-881-1021 |
| Mehlig (`mehlig`) | mehlig-gmbh.de | 226-969-0107 |
| Werner Bau (`wernerbau`) | werner-bau.eu | 868-493-5535 |

Mehrere Konten stehen kommagetrennt in `sites.ads_account` der Hauptseite (nur dort, sonst doppelt gezählt). Die Einrichtung der Kampagnen (`ad_setup`) liest das Konto aus `companies.ads_account`, alle 6 Stunden.

## Feste Regeln

- Google-Ads-Änderungen (über den Windsor-Connector) nur nach ausdrücklicher Zustimmung des Nutzers zu genau dieser Änderung; Budget-/Gebotserhöhungen und Aktivierungen brauchen die Freigabe der Vorschau. Nacheinander, nicht parallel.
- Ground Passion niemals aktivieren. In neuen Konten nichts aktivieren, was der Nutzer nicht ausdrücklich will (Brink und Hantke laufen auf Wunsch des Nutzers).
- Seehafer macht keine Fenster – Fenster macht Brink.
- Onepage-Seiten nur auf Anfrage ändern; vorher eine Version sichern. Keine echten Formulare absenden. Keine personenbezogenen Anfragedaten speichern.
- Testdaten nur über exakte IDs löschen.

## Commits

Kurze, sachliche Commit-Nachrichten (erste Zeile Deutsch oder Englisch), Migrationen mit „(applied)“ markieren, wenn sie remote ausgeführt wurden.
