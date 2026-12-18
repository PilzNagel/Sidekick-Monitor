# Sidekick Monitor

Sidekick Monitor ist ein anpassbares Dashboard für einen zweiten Bildschirm unter Windows. Es bündelt Systemwerte, Wetter, Audio, Spotify und Spiele in einer übersichtlichen Ansicht – mit einer Bibliothek zum Suchen und Starten erkannter Spiele.

**Aktuelle Version: 1.0.10** · **Windows 10/11** · **Lizenz: MIT**

## Vorschau

![Sidekick Monitor Dashboard mit System-, GPU-, Spotify- und Audio-Karten](assets/screenshot-dashboard.png)

![Einstellungen mit Schnellzugriffen und Wetter-Ort](assets/screenshot-settings.png)

## Download

Die aktuelle Version und den Installer findest du auf der [GitHub-Releases-Seite](https://github.com/PilzNagel/Sidekick-Monitor/releases/latest).

- **Installer:** `Sidekick.Monitor.Setup.x.y.z.exe` – Installationsort wählbar, Startmenü-Eintrag inklusive.

Der Installer ist derzeit nicht code-signiert. Windows kann beim ersten Start deshalb eine SmartScreen-Warnung anzeigen.

## Funktionen

- **Version 1.0.9:** Launcher werden als eindeutige bekannte Einträge erkannt, mit Windows-Programmsymbol angezeigt und bleiben auch während eines laufenden Spiels verfügbar. Die Karte „Aktives Spiel“ ist in zwei Bereiche geteilt: Spiel links, Launcher rechts.
- **Version 1.0.10:** Glass Frost passt Kopfzeile und Wiedergabesteuerung an; die Uhr lässt sich im Kartenmodus verschieben und zentrieren, Änderungen an der Kartenanordnung können gespeichert oder zurückgesetzt werden. SideBot kann aggregierte CPU-, RAM- und GPU-Messwerte samt Warnungen für Leistungstipps verwenden. Zusätzliche API-Anbieter: Claude/Anthropic und NVIDIA NIM.
- **Weitere Änderungen in 1.0.10:** Der feste Schnellzugriff mit Einstellungen, Stilwechsel und Taskmanager wurde entfernt. Die Countdown-Karte und der Mikrofonpegelmesser sind nicht enthalten; die Mikrofonlautstärke bleibt einstellbar. Der Discord-Einladungslink ist im Dashboard und im Menü erreichbar.

- **Systemübersicht:** CPU, Grafikkarte, Arbeitsspeicher, Datenträger, Netzwerk und weitere Systeminformationen. Über CPU, RAM und GPU lässt sich ein Verlauf seit dem App-Start öffnen. CPU-Temperatur erscheint nur, wenn Windows einen Sensorwert liefert. Temperatur- und VRAM-Werte hängen davon ab, ob Windows und der jeweilige Treiber sie bereitstellen.
- **Individuelle Systemwarnungen:** CPU-Last, GPU-Temperatur, VRAM, RAM und Laufwerksbelegung jeweils separat aktivieren und Grenzwerte selbst festlegen. Hinweise erscheinen direkt im Dashboard, solange der Messwert den Grenzwert erreicht.
- **Uhr, Datum und Wetter:** Wetterdaten für einen einstellbaren Ort, inklusive Temperatur, Wind und Niederschlagswahrscheinlichkeit.
- **Spiele:** Erkennung des aktiven Spiels und eine durchsuchbare, alphabetische Kachel-Bibliothek mit Spielsymbolen. Installationen von Steam und Epic sowie passende Windows-Startmenü-Verknüpfungen unterstützter Launcher werden berücksichtigt.
- **Leistung und Spielerkennung (1.0.8):** Teure Hardwareabfragen werden zwischengespeichert und während eines erkannten Spiels pausiert. Das Erfassen des Vordergrundfensters kompiliert keinen Hilfscode mehr bei jedem Durchlauf; Spielpfade gängiger Launcher und Fortnite-Prozesse werden erkannt, ohne das Sidekick-Fenster in den Vordergrund zu zwingen.
- **Spiel-Audio:** Lautstärke des aktiven Spiels und allgemeine Windows-Audiosteuerung.
- **Spotify:** Desktop-App öffnen, Titel anzeigen und Wiedergabe, Titelwechsel sowie Lautstärke steuern. Die Steuerung setzt die installierte Spotify-Desktop-App voraus.
- **Schnellzugriffe:** Discord-Verknüpfung und anpassbare Browser-Shortcuts mit automatisch geladenem Website-Symbol, sofern die Website eines anbietet.
- **Anpassbares Dashboard:** Karten aktivieren, sortieren und individuell gestalten; die Ansicht ordnet sich an die verfügbare Fenstergröße an.
- **Einstellungen:** Themes, Hell-/Dunkelmodus, Classic- oder Modern-Design, Farben, Schrift, Sprache, Karten, Windows-Autostart, den Windows-Temp-Ordner öffnen, Sidekick-Einstellungen zurücksetzen und Sensor-Aktualisierung zwischen 5 und 30 Sekunden.
- **Geräte & Schnellzugriffe:** Task-Manager-Button, erkannte Launcher und eine optionale, lokale Zwischenablage. Akkuwerte für Zubehör erscheinen, wenn Windows sie bereitstellt.
- **Updates:** Sidekick prüft online auf neue Releases. Wenn eine neue Version verfügbar ist, erscheint bei jedem Programmstart ein Popup mit Link zum Release.
- **Erste Schritte:** Nach der Ersteinrichtung erklärt ein überspringbares Tutorial die wichtigsten Bereiche.
- **Unterstützung:** Links zu Instagram, TikTok und Discord sind im Dashboard erreichbar.
- **Fenstersteuerung:** Vollbild sowie Minimieren und Schließen direkt im Dashboard.

Die frühere Nachrichtenkarte und der lokale Benachrichtigungsserver sind nicht Bestandteil dieser Version.

## Installation und erste Schritte

1. Öffne die [Releases](https://github.com/PilzNagel/Sidekick-Monitor/releases/latest) und lade den Installer herunter.
2. Starte die `.exe` und folge dem Installationsassistenten.
3. Öffne Sidekick Monitor über das Windows-Startmenü und passe Karten sowie Darstellung in den Einstellungen an.

Für Wetterdaten und Website-Symbole ist eine Internetverbindung erforderlich. Die Spotify-Steuerung funktioniert nur, wenn die Spotify-Desktop-App installiert ist.

## Datenschutz und Netzwerk

Sidekick Monitor hat keinen Sidekick-Account und keinen eigenen Cloud-Dienst. System- und Audiodaten werden lokal auf dem PC ermittelt. Für folgende Funktionen stellt die App externe Anfragen her:

- Wetter und Ortssuche: [Open-Meteo](https://open-meteo.com/)
- Spotify-Titelbilder: Apple iTunes Search
- Website-Symbole und Browser-Shortcuts: die jeweils eingetragene Website

Beim Öffnen eines Shortcuts wird dessen Ziel in einem externen Browser geöffnet. Es gibt in dieser Version keine Nachrichtenanzeige.

## Fehler melden und Ideen vorschlagen

Fehler, Probleme oder Verbesserungsideen sind willkommen. Erstelle dafür ein GitHub-Issue:

- [Fehler melden](https://github.com/PilzNagel/Sidekick-Monitor/issues/new?template=bug_report.yml)
- [Verbesserung vorschlagen](https://github.com/PilzNagel/Sidekick-Monitor/issues/new?template=feature_request.yml)

Bitte nenne bei Fehlern die Sidekick- und Windows-Version und beschreibe die Schritte, mit denen das Problem auftritt. Poste keine Passwörter oder sonstigen privaten Daten. Solange das Repository privat ist, können nur eingeladene Personen Issues sehen und erstellen.

## Aus dem Quellcode starten

Benötigt werden Node.js und npm. Im Projektordner:

```powershell
npm ci
npm start
```

Windows-Installer und portable Version bauen:

```powershell
npm run build
```

Die Dateien werden im Ordner `dist/` erzeugt. Release-Tags im Format `vX.Y.Z` starten außerdem den GitHub-Actions-Workflow, der die Windows-Version baut und ausschließlich den Installer als Release-Datei veröffentlicht. Die Versionsnummer des Tags muss mit `package.json` übereinstimmen.

## Lizenz

Sidekick Monitor wird unter der [MIT-Lizenz](LICENSE) veröffentlicht.
