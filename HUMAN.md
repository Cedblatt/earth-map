# Bevölkerung, Siedlung und Nachtlicht

## Bedienung
Ebenen → Bevölkerung & Siedlung. Vier unabhängige Schalter: Bevölkerungsdichte, Bebaute Flächen, Nachtlichter, Megastädte & Stadtgrenzen. Drei Raster haben eigene Deckkraftregler. GHSL-Städte sind durchsuchbar und auf der Karte auswählbar. Kartenklick zeigt die verfügbaren wissenschaftlichen Klassen/Intensitäten im vorhandenen Ortsfach. Auswahl und Einstellungen bleiben beim Wechsel zwischen AE, 3D-Globus und nativer Columbus View erhalten.

## Daten und Grenzen
| Ebene | Quelle | Datenstand | Auflösung / Bedeutung |
|---|---|---|---|
| Dichte | CIESIN SEDAC GPWv4 Revision 11, NASA GIBS GPW_Population_Density_2020 | Schätzung 2020 | 30 Bogensekunden, ca. 1 km am Äquator. Einwohner/km², zugänglicher Bilddienst enthält 37 Farbklassen. |
| Bebaute Flächen | NASA MODIS MCD12Q1 IGBP Klasse 13, GIBS MODIS_Combined_L3_IGBP_Land_Cover_Type_Annual | 2024 | 500-m-Landbedeckungsklassifikation, keine Gebäudegrundrisse. Nur rote Klasse 13 wird dargestellt. |
| Urbane Zentren | JRC GHSL UCDB R2024A, offizieller HDC2024_wid-Auszug | Bevölkerung P25 für 2025 | 524 urbane Zentren ≥1 Mio., darunter 34 ≥10 Mio. Einwohner. Grenzen vereinfachter GHSL-Zentren; weder administrative Stadt noch beliebig definierte Metropolregion. |
| Nachtlicht | NASA VIIRS Black Marble über GIBS VIIRS_Night_Lights | Mehrbeobachtungskomposit 2016 | 500 m, dargestellte relative RGB-Bildintensität. Kein aktueller Zustand, keine kalibrierte Radiance-Abfrage. |

GPW-Dichte wird logarithmisch mit kontinuierlich wirkender Farbskala dargestellt; numerische Ortsabfragen melden ausschließlich das tatsächliche Quellenintervall. Oberste Klasse ≥1000 Einwohner/km² wird nicht als genaue Zahl ausgegeben. Fehlende, transparente und nicht klassierbare Pixel sind keine Nullen. Ozeanprobe im Pazifik liefert keine Dichteklasse.

Nachtlicht ist nicht Bevölkerungsdichte: Beleuchtung kann Industrie, Verkehr, Fischerei und andere Quellen enthalten. Das Bildkomposit ist radiometrisch aufbereitet; die angezeigte 0–1-Bildintensität darf nicht in nW/cm²/sr umgedeutet werden. Die Ebene verdunkelt den Hintergrund und zeigt zurückhaltende helle Töne. Keine Echtzeitdaten, keine jährliche automatische Umstellung der versionierten Datenquellen.

WorldPop-Website war erreichbar, der geprüfte öffentliche Rasterdienst jedoch nicht. Der offizielle GHSL-WMS-Proxy der Visualisierung lieferte HTTP 500 / application error. Original-GHSL-Raster umfassen mehrere hundert MB. Statt defekter Proxybilder oder unkontrollierter Komplettdownloads wurden NASA GPW/MODIS gewählt. GHSL-Stadtkatalog wurde direkt vom offiziellen JRC-Dienst erfolgreich bezogen. EOG-Produkte wurden geprüft; integrierter Nachtlichtzugriff benötigt dank NASA-GIBS-Alternative kein EOG-Konto/Token.

## Wissenschaftliche Zugänge / Attribution
- https://www.worldpop.org/ — geprüfte bevorzugte Quelle, nicht eingebaut.
- https://human-settlement.emergency.copernicus.eu/visualisation.php
- https://human-settlement.emergency.copernicus.eu/data/ucdb2024/HDC2024_wid.geojson
- https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/1.0.0/WMTSCapabilities.xml
- https://gibs.earthdata.nasa.gov/colormaps/v1.3/GPW_Population_Density_2020.xml
- https://gibs.earthdata.nasa.gov/colormaps/v1.3/MODIS_IGBP_Land_Cover_Type.xml
- https://www.earthdata.nasa.gov/topics/human-dimensions/nighttime-lights
- https://sedac.ciesin.columbia.edu/data/set/gpw-v4-population-density-rev11
- https://eogdata.mines.edu/products/vnl/

NASA Earthdata/GIBS-Daten sind offen wissenschaftlich zugänglich; Herkunft und Jahrgänge werden im Ebenenpanel und bei aktiven Ebenen zusätzlich über Cesiums normale Quellencredits angegeben. GPWv4: CIESIN, Columbia University, CC BY 4.0; GHSL: Europäische Kommission/JRC, offene Wiederverwendung mit Quellenangabe gemäß Datenangebot. MODIS und NASA Black Marble als offene NASA-Daten unter Beibehaltung der Produktattribution. Keine Google-Daten oder privaten Schlüssel.

## Architektur und Ressourcen
- server/human.mjs: ausschließlich drei freigegebene versionierte NASA-Kachelquellen, PNG-Signatur/512px-Validierung, sechs Quellabrufe parallel, begrenzte Warteschlange, Deduplizierung, 25s Timeout. Keine beliebigen Proxyziele.
- src/human/data.ts, tiles.ts: Kachelschema 288°/2^z, 512px; GPW z0–6, MODIS/VIIRS z0–7; Farbklassen, Originalpixel und eigene zurückhaltende Darstellung. Vier Browserdownloads parallel; maximal 64 dekodierte Kacheln (ca. 128 MiB für Original plus Darstellung, zuzüglich temporärer Canvas-Daten).
- HumanRenderer.ts: shared geographic raster using exact EarthEngine.weatherGeographic / weatherViewport. AE reuses existing inverse AE. Globe/Columbus use Cesium pickEllipsoid through the existing engine. No second map/projection. Raster max.110000 samples, max640px AE/320px native width; 4ms row chunks after 160ms rest. Max18 source tiles/layer/viewport; larger views use a coarser pyramid level. Detail loaded on demand, not entire global high-res products. During native camera movement outdated raster hidden, AE old image follows plane.
- HumanLayer.tsx: existing Cesium primitive APIs; GHSL source EPSG:3857 converted explicitly to EPSG:4326. World overview only ≥10M labels; closer views ≥3M/≥1M markers. Boundaries only selected / visible nearby centres, with discontinuity splitting. Selected state shared over all views. Projection reference is WGS84 ellipsoid, not terrain heights.
- HumanControls.tsx, useHuman.ts: existing panel, no new toolbar button or centre overlay. Mobile reserves existing lower panel area.
- No new npm dependencies, database, account, service worker or persisted user settings.

## Local cache and offline
Bundled public/data/human/cities.json and population-palette.json work after initial app load without external services. Regenerate explicitly with node tests/prepare-human-data.mjs; it verifies the official declared CRS before conversion.

Raster PNGs persist under .cache/human-v1 (gitignored by existing cache rule). Optional HUMAN_CACHE_DIR sets a persistent host volume. Atomic writes, lazy pruning after writes to ≤1200 files / ≤128 MiB; at most one pruning interval temporary excess, no permanent promise that all visited detail survives eviction. Cache stores publicly re-downloadable raster data, not user data. Versioned responses use normal HTTP caching; there is no offline write queue/service worker. Browser decoded cache is transient. Status distinguishes local server cache returns from newly requested source tiles, not from all possible browser HTTP cache mechanisms.

Node server must still be running to serve app and local tile cache. Cached tiles survive local Node restart, uncached locations require Internet. A static-only deployment cannot run /api/human. Ephemeral hosting loses disk cache unless a persistent volume is mounted. No claim of global offline high-resolution availability.

## Verification
npm test; npm run build; node tests/human-data.mjs; node tests/human-browser.mjs. Integration: HUMAN_INTEGRATION=1 SOLAR_INTEGRATION=1 node tests/ocean-browser.mjs (set env with platform-appropriate syntax, agent runs commands).

Tests cover real NASA PNGs, direct GPW pixel/color comparisons, dense centres Delhi/New York/Lagos/São Paulo/Tokyo, Pacific no-data, MODIS urban class, real GHSL names/population/CRS, all three render modes, selection persistence/map clicking, independent layers, opacity, pan/zoom, mobile 390x844/320x640/600x390, no work when disabled, source/cache failures, production route and cache reload in a separate offline Node process. Existing layer integration includes actual weather/satellite/ocean/day-night operation.

Software-WebGL browser timing varies substantially; no Android-device or 60FPS guarantee. Navigation can wait on cold detail tiles; high-zoom native rendering intentionally uses fewer screen samples than original data pixels. Pixel/geometric checks are not an independent human screenshot review.

### Abschließender Teststand
95 Modultests, 17 Human-Browserprüfgruppen, acht echte Daten-/Cache-/Produktionsgruppen bestanden. Bestehende Karte (10), Solar (20), Wetter (18), Satelliten (19) erneut bestanden; Human+Solar+Ozean-Integration einschließlich Wetter/Satelliten erfolgreich. Alle Browserergebnisdateien ohne JS-Fehler. Finaler Produktionsbuild erfolgreich, bekannte Cesium-Chunkwarnung.

Im letzten Software-WebGL-Lauf benötigte die anfängliche Dichtefläche etwa 10s, GHSL-Stadtanflug einschließlich Basiskarten-/Rasterdetail etwa 51s und Zoom/Pan bis vollständigem Rasterabschluss etwa 47s. Dies sind komplette automatisierte Warteabschnitte, keine isolierten Renderzeiten. Keine Behauptung ruckelfreier Android-Leistung oder garantierter Netzwerklatenz. Neuaufbau wird gedrosselt; bei nativem Kameraschwenk bleibt eine kurze Ausblendung systembedingt möglich.
