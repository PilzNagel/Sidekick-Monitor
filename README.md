# Sidekick Monitor

Sidekick Monitor ist ein anpassbares Dashboard für einen zweiten Bildschirm unter Windows. Es bündelt Systemwerte, Wetter, Audio, Spotify und Spiele in einer übersichtlichen Ansicht – mit einer Bibliothek zum Suchen und Starten erkannter Spiele.

**Aktuelle Version: 1.0.9** · **Windows 10/11** · **Lizenz: MIT**

## Vorschau

![Sidekick Monitor Dashboard mit System-, GPU-, Spotify- und Audio-Karten](assets/screenshot-dashboard.png)

![Einstellungen mit Schnellzugriffen und Wetter-Ort](assets/screenshot-settings.png)

## Download

Die aktuelle Version und den Installer findest du auf der [GitHub-Releases-Seite](https://github.com/PilzNagel/Sidekick-Monitor/releases/latest).

- **Installer:** `Sidekick.Monitor.Setup.x.y.z.exe` – Installationsort wählbar, Startmenü-Eintrag inklusive.

Der Installer ist derzeit nicht code-signiert. Windows kann beim ersten Start deshalb eine SmartScreen-Warnung anzeigen.

## Funktionen

- **Systemübersicht:** CPU, Grafikkarte, Arbeitsspeicher, Datenträger, Netzwerk und weitere Systeminformationen. Temperatur- und VRAM-Werte hängen davon ab, ob Windows und der jeweilige Treiber sie bereitstellen.
- **Individuelle Systemwarnungen:** CPU-Last, GPU-Temperatur, VRAM, RAM und Laufwerksbelegung jeweils separat aktivieren und Grenzwerte selbst festlegen. Hinweise erscheinen direkt im Dashboard, solange der Messwert den Grenzwert erreicht.
- **Uhr, Datum und Wetter:** Wetterdaten für einen einstellbaren Ort, inklusive Temperatur, Wind und Niederschlagswahrscheinlichkeit.
- **Spiele:** Erkennung des aktiven Spiels und eine durchsuchbare, alphabetische Kachel-Bibliothek mit Spielsymbolen. Installationen von Steam und Epic sowie passende Windows-Startmenü-Verknüpfungen unterstützter Launcher werden berücksichtigt.
- **Spiel-Audio:** Lautstärke des aktiven Spiels und allgemeine Windows-Audiosteuerung.
- **Spotify:** Desktop-App öffnen, Titel anzeigen und Wiedergabe, Titelwechsel sowie Lautstärke steuern. Die Steuerung setzt die installierte Spotify-Desktop-App voraus.
- **Schnellzugriffe:** Discord-Verknüpfung und anpassbare Browser-Shortcuts mit automatisch geladenem Website-Symbol, sofern die Website eines anbietet.
- **Anpassbares Dashboard:** Karten aktivieren, sortieren und individuell gestalten; die Ansicht ordnet sich an die verfügbare Fenstergröße an.
- **Einstellungen:** Themes, Farben, Schrift, Sprache, Karten, Windows-Autostart und Sensor-Aktualisierung zwischen 1 und 30 Sekunden.
- **Fenstersteuerung:** Vollbild sowie Minimieren und Schließen direkt im Dashboard.
- **Akku-Karte:** Zeigt Akkustände von Geräten an, sofern Windows sie meldet.
- **Zwischenablage:** Merkt sich kopierte Texte während Sidekick geöffnet ist. Der Verlauf lässt sich pausieren und löschen.
- **Taskmanager-Schnellzugriff:** Öffnet den Windows-Taskmanager direkt aus dem Dashboard.
- **Launcher-Karte:** Listet erkannte Launcher auf und kann sie starten.
- **Temp-Ordner:** Öffnet den Windows-Ordner für temporäre Dateien, damit du ihn selbst leeren kannst.
- **Alles auf Standard setzen:** Setzt die Sidekick-Einstellungen zurück.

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
