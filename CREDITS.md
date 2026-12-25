# Quellen

## Eigene Arbeit

- **Programm, Bilder, Icon und Texte:** eigens für dieses Spiel gemacht. Alle Bäume, Räume, Gegenstände, Deko-Teile und Buchbilder zeichnet der Code selbst. Es gibt keine fremden Bilder.
- **Musik:** „Im Laden von Herrn Tanuma“ und „Stille in der Nische“ sind eigens geschrieben (`src/audio/musik.ts`). Das Spiel setzt sie beim Spielen aus einzelnen aufgenommenen Tönen zusammen (siehe unten, VCSL).
- **Wind, Regen, Zikaden und Vögel:** werden beim Spielen im Programm erzeugt (`src/audio/sound.ts`).

## Aufnahmen

Alle Aufnahmen stehen unter **CC0 1.0** (frei, ohne Bedingungen). Ich habe sie gekürzt, gefiltert und auf gleiche Lautstärke gebracht (`scripts/toene-bauen.cjs`).

| Im Spiel | Aufnahme | Von | Quelle |
| --- | --- | --- | --- |
| `giessen_trocken` | Can_watering.wav | 16F_Panska_Veltrusky_David | freesound.org, Nr. 498503 |
| `giessen_nass` | Watering #1 | Joseph SARDIN | bigsoundbank.com, Nr. 1302 |
| `tropfen` | Watering Plants | Ultra-Edward | freesound.org, Nr. 839096 |
| `finger_trocken`, `erde` | digging sand with hands | schneidi67 | freesound.org, Nr. 662864 |
| `finger_feucht` | Digging Into Soft Soil with Small Trowell | dhallcomposer | freesound.org, Nr. 696531 |
| `finger_nass` | squelching | tiddles451 | freesound.org, Nr. 547446 |
| `schere`, `draht` | Pruning shears | Sadiquecat | freesound.org, Nr. 789033 |
| `knack` | Twigs snapping, Sharp snaps | LizzBitzz | freesound.org, Nr. 766038 |
| `bruch` | Twig Snap 05 | Glitchedtones | freesound.org, Nr. 322416 |
| `papier` | Turning pages | Suspirias | freesound.org, Nr. 795507 |
| `tuer` | wooden sliding door | Diramus | freesound.org, Nr. 346776 |

Die Instrumente stammen aus der **Versilian Community Sample Library (VCSL)** von Versilian Studios, ebenfalls CC0, github.com/sgossner/VCSL:

| Im Spiel | Instrument |
| --- | --- |
| `koto`, `kotovib` | Dan Tranh (Wölbbrettzither) |
| `shami` | Strumstick |
| `floete` | Tenorblockflöte |
| `trommel` | Rahmentrommel |
| `rassel` | kleiner Shaker |
| `holz` | Woodblock |
| `bambus` | Schlitztrommel |
| `glocke` | nepalesische Handglocken |

## Schrift und Technik

- **Schriften:** Zen Maru Gothic (The Zen Maru Gothic Project Authors) und Klee One (The Klee Project Authors), beide SIL Open Font License 1.1, eingebunden über `@fontsource`.
- **Technik:** Tauri (MIT oder Apache 2.0), gtk-rs (MIT), libloading (ISC). Entwickelt mit TypeScript, Vite, Vitest, ESLint und Playwright.
- **Wird vom System benutzt, falls vorhanden:** WebKitGTK, GTK 3, gtk-layer-shell, libayatana-appindicator.
