---
name: gruppenwerk-analytics
description: Zahlen der Gruppenwerk-Firmen lesen und deuten (Tischlerei Brink, Maler Hantke, Seehafer Elemente, J. Werner Gerüstbau, Werner Bau, Mehlig, Ground Passion, Gruppenwerk) – Besucher, Anfragen, Google-Anzeigen, Keywords, Google-Suche – über den Connector "Gruppenwerk Analytics". Nutzen bei Fragen wie "wie laufen die Anzeigen bei Brink?", "woher kommen die Anfragen?", "Wochenbericht", "was sollten wir ändern?", "welche Keywords lohnen sich?" oder wenn eine dieser Firmen oder ihre Websites genannt werden.
---

# Gruppenwerk Analytics nutzen

Die Daten kommen aus dem MCP-Connector **Gruppenwerk Analytics** (`https://gw-analytics.ksqsebastian.workers.dev/mcp`). Fehlen seine Werkzeuge (`firmen_und_websites` usw.), dem Nutzer sagen, dass der Connector in claude.ai unter Einstellungen → Connectors hinzugefügt und mit dem Dashboard-Login verbunden werden muss. Keine Zahlen raten.

Antworten auf Deutsch, in einfacher Sprache: "Anfragen" statt "Conversions", "Preis pro Klick" statt "CPC", "bei wie viel Prozent der Suchen gezeigt" statt "Impression Share". Erst das Ergebnis in einem Satz, dann die Zahlen, dann was zu tun ist.

## Ablauf

1. **`firmen_und_websites`** zuerst: liefert die Firmen-IDs (`brink`, `hantke`, `seehafer`, `werner`, `wernerbau`, `mehlig`, `groundpassion`, `gruppenwerk`) und Domains. Alle anderen Werkzeuge erwarten `firma` oder `website`.
2. Zeitraum: `tage` (Standard 30) oder `von`/`bis`. Für Vergleiche zwei Abfragen machen oder `ueberblick` nutzen (enthält den Vorzeitraum).
3. Passendes Werkzeug wählen:

| Frage | Werkzeug |
|---|---|
| Wie läuft es insgesamt? | `ueberblick` |
| Woher kommen Anfragen, welche Art? | `anfragen` |
| Welche Seiten, Quellen, Orte, Geräte? | `website_besucher` mit `nach` |
| Was bringen die Anzeigen? Kosten, Keywords, Suchbegriffe | `werbung` (mit `kampagne` eingrenzen) |
| Wie sind Kampagnen eingestellt? Budget, Gebiet, Texte, Ausschlüsse | `kampagnen_einrichtung` (`kurz: true` für den Überblick) |
| Wie gut wird man bei Google normal gefunden? | `google_suche` |
| Was sollte man verbessern? | `chancen` |
| Entwicklung über Monate, Saison | `verlauf` |
| Formulare, Weg zur Anfrage, Klickpfade, Heatmap, Website-Check, Snippet-Status | `abfrage` mit `pfad` |
| Einrichtung zeigt alten Stand | `daten_aktualisieren` mit `art: "einrichtung"` (nur Admin) |

## Zahlen richtig deuten

- **Anfragen** sind echte Kontaktaufnahmen über die Website: Formular abgeschickt, Anruf-, WhatsApp- oder E-Mail-Tipp. Ein Tipp, der sofort abgebrochen wird, zählt nicht: Anruf erst nach mindestens 10 Sekunden außerhalb der Seite, die anderen nach 8. Anruf und E-Mail werden nur auf Handy und Tablet so geprüft. **Google-Conversions** zählt Google selbst. Beide Zahlen können abweichen; Website-Anfragen sind die verlässlichere Zahl.
- **`tracking_since` / `messung_seit`**: Ab diesem Tag misst die Website. Kosten davor stehen keinen Anfragen gegenüber; Preis pro Anfrage nur über die gemessenen Tage rechnen (`spend_tracked`).
- **Google-Suche** (Search Console) kommt 2 bis 3 Tage verzögert. Neue Domains haben anfangs keine Daten.
- **Werbedaten** kommen alle 6 Stunden. Die Zahlen von heute sind ein Zwischenstand.
- **Altes und neues Konto**: Brink, Hantke, Seehafer und J. Werner haben ein früheres und ein neues Google-Ads-Konto. Die Ergebnisse zählen beide zusammen. Die Einrichtung (`kampagnen_einrichtung`) zeigt nur das neue Konto; Kampagnen des alten Kontos heißen z. B. "BRINK / conversion".
- **Anteil der Einblendungen**: "verpasst: Budget" heißt, das Tagesbudget war zu früh leer, also mehr Budget oder weniger Keywords. "verpasst: Rang" heißt, Gebot oder Anzeige waren zu schwach.
- **Wenige Daten**: Unter etwa 30 Klicks pro Keyword keine harten Urteile. Das sagen statt raten.
- Ein Keyword "passt schlecht", wenn es Geld kostet, aber Suchbegriffe anzieht, die nicht zum Angebot passen. Die echten Suchbegriffe in `werbung` → `suchbegriffe` prüfen.

## Typische Aufgaben

**Kampagnen-Check einer Firma:** `werbung` (30 Tage) und `kampagnen_einrichtung` (`kurz: true`). Je Kampagne: Kosten, Klicks, Anfragen, Preis pro Anfrage, verpasste Einblendungen. Dazu Suchbegriffe ohne Bezug zum Angebot als mögliche Ausschlüsse und Keywords ohne Klicks. Mit `chancen` abgleichen. Am Ende höchstens fünf konkrete Vorschläge mit Begründung.

**Wochenbericht:** Für jede Firma mit Anzeigen `ueberblick` mit `tage: 7`: Anfragen (und Veränderung), Werbekosten, Preis pro Anfrage, Auffälligkeiten. Kurz halten, Firmen ohne Bewegung in einer Zeile.

**Woher kommen Anfragen?** `anfragen`, dann `website_besucher` mit `nach: "source"` und `nach: "page"`. Anfragen pro Quelle ins Verhältnis zu Besuchern setzen.

## Änderungen

Der Connector liest nur. Google-Ads-Änderungen laufen über den Windsor-Connector und **nur nach ausdrücklicher Zustimmung des Nutzers zu genau dieser Änderung**. Erhöhungen von Budget oder Gebot und das Aktivieren von Kampagnen brauchen die Freigabe der Vorschau. Immer nacheinander, nie mehrere gleichzeitig.

Feste Regeln:
- **Ground Passion** niemals aktivieren.
- **Seehafer macht keine Fenster.** Fenster gehören zu Brink. Keine Fenster-Keywords für Seehafer.
- In neuen Konten nichts aktivieren, was der Nutzer nicht ausdrücklich will.
- Keine personenbezogenen Daten aus Anfragen weitergeben oder speichern.

## Stand (Dezember 2026, vor Entscheidungen mit den Daten prüfen)

- **Brink**: neues Konto seit Anfang Dezember live. Hamburg 4,90 €/Tag, Stormarn, Brink Dichtungen (eigene Domain dichtungen-brink.de) laufen; Marke und Notdienst pausiert. Formulare auf tischlerei-brink.de wurden Anfang Dezember vereinfacht (zweistufig).
- **Hantke**: neues Konto live seit 4. Dezember. Maler, Bautrocknung (eigene Domain), Leckortung (eigene Domain, Mo–So 7–20 Uhr) und Marke aktiv, Wasserschaden pausiert. Anfangs keine Einblendungen: bei anhaltend null Abrechnung und Richtlinien in Google Ads prüfen lassen.
- **Werner Bau**: seit Ende November auf werner-bau.eu. Besucher zwischen etwa 26. November und dem Umzug im Dashboard fehlen.
- **J. Werner Gerüstbau**: zuletzt keine Klicks in beiden Konten. Beobachten.
- **Seehafer**: die onepage.me-Testseiten sind absichtlich nicht indexiert.
