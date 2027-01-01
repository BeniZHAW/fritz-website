# FRITZ Webseite

Neue Webseite für FRITZ, das Allrounder-Paprikagewürz aus Muri AG.
Stand: Prototyp auf localhost. Die bestehende Seite pommes-fritz.ch bleibt bis zum Livegang unverändert.

Konzept (Struktur, Bilder, Fahrplan): https://claude.ai/artifact/54zTqqKPmNmFFQY7RQC19R

## Stack

- [Astro](https://astro.build) 7 + TypeScript, statische Seiten
- [GSAP](https://gsap.com) ScrollTrigger für die Scroll-Animationen
- Bilder über `astro:assets` (automatisch AVIF/WebP in mehreren Grössen)

## Lokal starten

```bash
npm install
npm run dev        # http://localhost:4321
npm run build      # Typprüfung + Build nach dist/
npm run preview    # Build lokal ansehen
```

## Vorschau

Jeder Push auf `main` baut die Vorschau automatisch und stellt sie auf GitHub Pages:
https://benizhaw.github.io/fritz-website/

Die Vorschau ist öffentlich, aber für Suchmaschinen gesperrt (`noindex`). Bestellungen werden dort nicht gesendet.
Lokal nachbauen: `PUBLIC_PREVIEW=true npm run build && npm run preview`.

## Mitarbeiten

1. Repo klonen, `npm install`, `npm run dev`. Wer mit Claude Code arbeitet: Die Regeln stehen in `CLAUDE.md`.
2. Nie direkt auf `main` arbeiten: eigenen Branch erstellen und einen Pull Request öffnen.
3. Beni prüft den Pull Request und führt ihn zusammen. Erst dann geht die Änderung in die Vorschau.

## Aufbau

```text
src/
  config/shop.ts        Produkte, Preise, Versandregel (einzige Quelle)
  config/site.ts        Navigation, Kontakt
  styles/tokens.css     Design-Tokens (Farben, Schrift, Abstände)
  layouts/              Grundlayout mit Header, Footer, Bestell-Leiste
  components/           Header, Footer, Toast, Seitentitel
  components/home/      Abschnitte der Startseite
  scripts/cart.ts       Warenkorb (localStorage + Events)
  scripts/order-api.ts  Übergabe der Bestellung ans ERP
  scripts/order-confirmation.ts  reicht die Bestellung an die Seite /merci weiter
  scripts/address.ts    PLZ/Ort und Strassenvorschläge im Formular (suggest.ts = Vorschlagsliste)
  data/plz.json         amtliches Ortschaftenverzeichnis (swisstopo, Stand Oktober 2026)
  scripts/home-animations.ts  Scroll-Animationen
  scripts/can-spinner.ts  Dose drehen (3D-Etikette mit Three.js auf dem Foto)
  pages/                Startseite, Unsere Geschichte, Rezepte, Verkaufsstellen, Kontakt, Q&A, Impressum, Merci (nach der Bestellung)
scripts/prepare-images.ps1  erzeugt Arbeitsbilder aus den Originalen (ruft prepare-images.mjs auf)
scripts/prepare-videos.py   verkleinert die Porträt-Videos
```

## Bilder

Alle Originale (bis 50 MB) liegen in `assets-src/` und sind **nicht** im Repo:
`2025/` Fotos der alten Webseite, `produktion/` Shooting Dezember 2026, `portraits/` Videos der Gründer
(`private use/` nicht verwenden), `font/` Schrift Rushcaps mit Lizenz, `dose-3d/` 3D-Dose mit Anleitung.


`npm run images` schneidet daraus die Arbeitsbilder in `src/assets/images/` zu.
Neue Porträt-Videos: Dateien in `assets-src/portraits/` ersetzen und `npm run videos` ausführen (braucht [uv](https://docs.astral.sh/uv)).
Bilder mit dem Hinweis "Platzhalter" werden durch das Shooting ersetzt (Liste im Konzept).

## Bestellungen

Ohne `PUBLIC_ORDER_API_URL` (siehe `.env.example`) läuft der Prototyp-Modus:
Der Ablauf sieht aus wie für Kunden, es wird aber nichts gesendet. **Auf der Seite steht kein Hinweis darauf:** Vor dem Livegang muss die Adresse gesetzt sein, sonst gehen Bestellungen verloren.
Später sendet das Formular an eine öffentliche Schnittstelle im FRITZ ERP, die Preise und Versand selbst nachrechnet,
Kunde und Bestellung anlegt und die Bestätigung mit TWINT-Link verschickt.
Das Feld `newsletter` (Häkchen, freiwillig) muss das ERP speichern und per Mail bestätigen lassen (Double-Opt-in).
