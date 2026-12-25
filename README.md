# Bonsai

Ein ruhiges Bonsai-Spiel in Pixelgrafik für Arch Linux, Ubuntu und Mac. Ein Tag im Spiel dauert einen echten Tag: säen, gießen, schneiden, drahten, umtopfen und den fertigen Baum ausstellen. Alles läuft auf dem eigenen Rechner, ohne Konto und ohne Internet.

Die fertigen Dateien liegen unter [Releases](https://github.com/Hirschi347/bonsai/releases/latest). Selbst übersetzen ist nicht nötig.

## Installieren (auch für Agenten)

### Arch Linux (x86_64)

```bash
mkdir -p ~/Downloads/bonsai && cd ~/Downloads/bonsai
curl -fLO https://github.com/Hirschi347/bonsai/releases/latest/download/bonsai-arch.pkg.tar.zst
curl -fLO https://github.com/Hirschi347/bonsai/releases/latest/download/SHA256SUMS
sha256sum -c --ignore-missing SHA256SUMS
sudo pacman -U ./bonsai-arch.pkg.tar.zst
```

- `sudo` fragt nach dem Passwort. Ein Agent, der es nicht eingeben kann, bittet die Person, den Befehl selbst auszuführen, und fragt nicht nach dem Passwort.
- pacman holt fehlende Pakete selbst nach. Meldet es dabei „404“, ist die Paketliste veraltet. Dann hilft ein vollständiges Update mit `sudo pacman -Syu`. **Vorher fragen**, das betrifft das ganze System. Kein `pacman -Sy` ohne `u`.
- Starten: „Bonsai“ im Startmenü oder `papas-bonsai` im Terminal.
- Bleibt das Fenster leer (kommt bei NVIDIA vor): `WEBKIT_DISABLE_DMABUF_RENDERER=1 papas-bonsai`
- Unter GNOME braucht das Symbol in der Leiste die Erweiterung „AppIndicator“. Das Spiel läuft auch ohne.

### Mac (Apple Silicon und Intel, ab macOS 11)

```bash
mkdir -p ~/Downloads/bonsai && cd ~/Downloads/bonsai
curl -fLO https://github.com/Hirschi347/bonsai/releases/latest/download/Bonsai-Mac.dmg
curl -fLO https://github.com/Hirschi347/bonsai/releases/latest/download/SHA256SUMS
grep Bonsai-Mac.dmg SHA256SUMS | shasum -a 256 -c
hdiutil attach -nobrowse -mountpoint /tmp/bonsai-dmg ./Bonsai-Mac.dmg
cp -R /tmp/bonsai-dmg/Bonsai.app /Applications/
hdiutil detach /tmp/bonsai-dmg
open /Applications/Bonsai.app
```

Die App ist nicht bei Apple angemeldet. Warnt der Mac beim ersten Start, kann die Person sie unter **Systemeinstellungen > Datenschutz & Sicherheit** mit „Dennoch öffnen“ selbst erlauben. Bitte keine Sicherheitsfunktionen des Systems abschalten.

### Ubuntu (x86_64, ausprobiert mit 26.04)

```bash
mkdir -p ~/Downloads/bonsai && cd ~/Downloads/bonsai
curl -fLO https://github.com/Hirschi347/bonsai/releases/latest/download/bonsai-ubuntu.deb
sudo apt install ./bonsai-ubuntu.deb
```

## Neue Version

Dieselben Schritte noch einmal. Der Spielstand bleibt erhalten. Diese Ordner nie löschen:

- Linux: `~/.local/share/de.papasbonsai.spiel/`
- Mac: `~/Library/Application Support/de.papasbonsai.spiel/`

## Entfernen

- Arch: `sudo pacman -R papas-bonsai`
- Ubuntu: `sudo apt remove bonsai`
- Mac: Bonsai aus „Programme“ in den Papierkorb legen

Quellen für Klänge und Schrift stehen in [CREDITS.md](CREDITS.md).
