# Technische Dokumentation

## Projekt

React 19, TypeScript, Vite 7 und CesiumJS 1.147. Eine Cesium-Viewer-Instanz übernimmt alle drei Ansichten. Keine zweite Kartenengine, keine statische Weltkartenabbildung, kein Google-Dienst. Die Oberfläche enthält ausschließlich Kartenwerkzeuge und Statusinformationen.

## Module

- `src/geo/AzimuthalEquidistant.ts`: sphärische Vorwärts- und Rückprojektion, Cesium-kompatible `ellipsoid`, `project`, `unproject`, Koordinatenprüfung und segmentierte Linien.
- `src/engine/EarthEngine.ts`: Cesium-Szene, Kamerasteuerung, AE-Ebene, Globus, Columbus, geografische Objekte und Lebenszyklus.
- `src/engine/ImagerySources.ts`: Quellen, maximale Detailstufe und Attribution.
- `src/engine/TileSelection.ts`: sichtbarer AE-Quadtree mit analytischen Ringsektor-AABBs und Elternrückfallebenen.
- `src/engine/ImageryTiles.ts`: reprojizierte Kachelmeshes, parallele Requests, Fehlerwiederholung, Abbruch und LRU-Cache.
- `src/data/geojson.ts`: defensive GeoJSON-Normalisierung und Mengenbegrenzung.
- `src/data/search.ts`: explizite Nominatim-Suche, lokale Natural-Earth-Ortssuche, Koordinateneingabe.
- `src/components/MapCanvas.tsx`: React-/Engine-Lebenszyklus.
- `src/App.tsx`, `src/types.ts`, `src/styles.css`: Oberfläche, gemeinsames geografisches Sitzungsmodell, Gestaltung.

## Projektion

Standardzentrum: 90° N, 0°. Kugelradius: IUGG-Mittelradius 6.371.008,8 m. Im Nordpolfall gilt `rho = R * (pi/2 - latitude)`, `x = rho * sin(longitude)`, `y = -rho * cos(longitude)`. Radialer Abstand entspricht exakt dem Großkreisabstand auf dieser Kugel. Dies ist keine ellipsoidisch-geodätische AE-Projektion: Gegenüber WGS84 unterscheiden sich Distanzen abhängig von Richtung und Lage um ungefähr bis zu 0,6 %. Sie ist keine gleichflächige oder winkeltreue Projektion.

Der Südpole ist eine echte Singularität. Alle Randrichtungen des Kreises mit Radius `pi * R` entsprechen demselben geografischen Südpol. Die inverse Funktion liefert dort eine kanonische Länge. Außerhalb des Kreises gibt es keine geografische Position. Dreiecke über dem Pol beziehungsweise an nicht eindeutig abbildbaren Grenzen werden verworfen; Linien werden segmentiert. Sehr große, polumschließende oder über den Antipoden verlaufende Polygone können deshalb ausgesparte Bereiche oder unvollständige Füllungen zeigen. Eine universelle robuste sphärische Polygon-Topologie ist nicht Bestandteil dieses MVP. Kleine und regionale Polygone einschließlich Löchern sowie Linien werden unterstützt.

## Warum nicht nur Cesium MapProjection?

Die installierten Implementierungen von GeographicProjection und GlobeSurfaceTileProvider wurden geprüft. Cesiums native 2D- und Columbus-Oberflächen gehen von projizierten rechteckigen Kacheln beziehungsweise Südwest-/Nordostgrenzen aus. Die nordpolare AE bildet solche Kacheln auf Ringsektoren ab. Nur `mapProjection` auszutauschen korrigiert weder Oberflächenmeshes noch Texturkoordinaten oder Entity-Geometrie.

AE läuft deshalb in einer nach unten gerichteten Cesium-3D-Szene ohne sichtbaren Globus: geografische Positionen werden in eine gemeinsame metrische Ebene projiziert. Die Kamera, WebGL-Primitives, Entity-Verwaltung, Picking und Renderplanung bleiben Cesium. Die Projektionsklasse implementiert zugleich den Cesium-Vertrag, wird aber nicht als Ersatz für die vollständige Oberflächenarchitektur ausgegeben. Die geometrischen Ebenen verwenden kleine positive Z-Werte, um Cesiums interne zusätzliche 2D-Projektion am Nullvektor zu vermeiden.

Globus verwendet WGS84, Columbus Cesiums native geografische Projektion. Der Wechsel erfolgt durch eine kurze Aus-/Einblendung, nicht durch einen behaupteten mathematischen AE-Globus-Morph. Die Auswahl bleibt im gemeinsamen geografischen Zustand erhalten.

## Bilder und Kacheln

Esri World Imagery wird sowohl in AE als auch in den nativen Cesium-Ansichten genutzt; die konfigurierte Obergrenze ist LOD18. Jeder AE-Meshvertex entsteht aus den inversen Web-Mercator-Texturkoordinaten und der anschließenden AE-Projektion. Die Texturen werden nicht unverändert auf rechteckige AE-Kacheln gelegt. Ein feines Dreiecksnetz approximiert die innerhalb der Textur nichtlineare Abbildung; extreme Antipodverzerrung bleibt unvermeidbar.

Pro Auswahl höchstens 160 Blätter und ungefähr 6000 besuchte Knoten. Die Auswahl startet bei jeder Aktualisierung an der Wurzel. Der Sichtbereich erhält einen 35-%-Randpuffer je Halbachse für Pan. Die Bildauflösung wird ab 256 projizierten Bildschirmpixeln verfeinert (zuvor 420). `TileRequests.ts` priorisiert eine Überbrückungsstufe und die sichtbaren Detailbilder vor den Randbildern, statt sämtliche Zwischenstufen anzufordern. Pro Blatt gibt es nur ein Mesh: Der Texturshader verwendet bei fehlenden Details den korrekten UV-Ausschnitt eines vorhandenen Elternbildes. Ein Upgrade ändert nur die Textur, nicht die Geometrie. Keine konkurrierenden überlagerten Esri-LOD-Flächen. Der Loader nutzt zehn gleichzeitige Requests, AbortController, Wiederholungs-Backoff und einen Cache-Zielwert von 512 Kacheln. Aktuell benötigte Kacheln können diesen Zielwert überschreiten. ImageBitmaps bleiben bis zur Cache-Verdrängung erhalten, weil Cesium sie über mehrere Renderframes hochlädt. Keine persistente Tile-Sammlung und kein Service Worker.

Web Mercator deckt nur ungefähr ±85,0511° ab. NASA GIBS Blue Marble Shaded Relief/Bathymetry (2004-01-01, 500-m-Matrix) stellt eine grobe globale und polare Rückfallebene bereit. Sie ist kein aktuelles Satellitenbild und keine gleichwertige Detailauflösung. Wenn alle Bilddienste ausfallen, bleiben geografische Vektoren und Bedienelemente verfügbar; ein Ladefehler wird angezeigt. Straßennahes Zoom bedeutet verfügbare Quellkacheln, nicht garantierte hochauflösende Bilddaten an jedem Ort. Eine eigenständige Straßenvektorebene ist nicht enthalten.

## Scroll- und Kachelübergänge

Mausradimpulse aktualisieren ein gemeinsames Ziel einer zeitbasierten logarithmischen Zoombewegung, statt die Animation pro Impuls neu zu starten. Während dieser Bewegung werden Kachelauswahl und sichtbare Meshes festgehalten. Die Renderauflösung wird vorübergehend auf 70 % einer CSS-Pixel-Auflösung reduziert und nach dem Stillstand auf die ursprüngliche Geräteauflösung (maximal Faktor 1,75) zurückgestellt. Dadurch kann das Bild während der Bewegung etwas weicher sein; Detailauflösung im Stillstand bleibt unverändert. Der WebGL-Zeichenpuffer wird nicht dauerhaft konserviert; zusätzliches Cesium-MSAA ist deaktiviert.

Nach dem Zoom werden höchstens zwei neue Meshes pro Renderframe vorbereitet. Der bisherige Zuschnitt bleibt bis zur vollständigen Renderbereitschaft des neuen erhalten und wird dann gemeinsam ersetzt. Detailtexturen werden innerhalb desselben Meshs über 220 ms überblendet (bei reduced-motion praktisch sofort); bisherige Elternausschnitte dienen soweit möglich als Ausgangsbild. Ein registrierter gemeinsamer Materialtyp erlaubt Shader-Wiederverwendung. Es gibt keine Dauerrenderschleife allein aufgrund fehlender Netzwerkbilder. Während Texturübergängen und Mesh-Vorbereitung geschützte Bildquellen werden nicht verdrängt.

Der optionale Scrollbenchmark ist über `SCROLL_BENCH=1` im bestehenden `tests/browser.mjs` verfügbar. Er protokolliert Frame-Abstände und WebGL-Uploads und prüft, dass während aktiver Zoombewegung keine neuen Meshes entstehen sowie nach Stillstand vollständige Detailabdeckung zurückkehrt. Ergebnisse: `tests/scroll-results.json`, Vergleichsprotokolle `tests/scroll-before.log` und `tests/scroll-after.log`. Im automatisierten Chromium-Test sank der mediane Frame-Abstand von ungefähr 333/367 ms (hinein/heraus) auf jeweils 133 ms; Buffer-Uploads während des Messfensters von 8793/9793 auf 0/14. Das sind vergleichende Messungen dieser Testumgebung, keine 60-FPS-Freigabe oder garantierte Bildrate auf dem Endgerät. Erstmaliges Laden neuer Gebiete bleibt vom Bilddienst und der Renderhardware abhängig.

## Bedienung und Daten

AE: Ziehen zum Verschieben, Mausrad und Tasten zum geglätteten Zoomen; Mauszeiger-Anker soweit geometrisch möglich. Zweifinger-Pinch und Drag werden behandelt. Ortsflüge in AE interpolieren ausschließlich in der Kartenebene; Cesiums ECEF-/Globus-Flugbahn wird hierfür nicht verwendet. Zoom und Drag unterbrechen diese Fahrt. Während des kurzen Ortsflugs werden keine neuen Zwischengebiete angefordert; am Ziel startet die Detailauswahl. Minimale Kamerahöhe 60 m. Klick identifiziert Koordinaten und zeigt die Messwerte der aktiven Ozean- und Bevölkerungsdaten. Auf der AE-Karte beschriftet ein Längengradring am Eisrand `0°`, `30° O` … `180°` … `30° W`; ein kleines `N` markiert den Nordpol im Projektionszentrum, der Eisrand ist Süden. Der Ring dreht mit der Karte.

Suche wird nur nach Absenden ausgelöst, nicht als Autocomplete. Online-Aufrufe werden auf höchstens einen pro Sekunde begrenzt. Koordinatenformat: `Breitengrad, Längengrad` in Grad. Bei Ausfall des Online-Dienstes dienen die mitgelieferten realen Natural-Earth-Orte als begrenzter Fallback; sie enthalten nicht alle Adressen oder Sehenswürdigkeiten.

Es gibt keine Konten, Datenbank, dauerhafte Speicherung, Telemetrie oder Offline-Warteschlange.

## Terrain und Konfiguration

Ohne Schlüssel nutzbar: Satellitenbilder, AE, Globus auf Ellipsoid, Columbus, Suche, Vektorebenen. Optional kann `.env.example` als Vorlage für `.env` dienen: `VITE_CESIUM_ION_TOKEN` aktiviert Cesium World Terrain außerhalb AE. Ohne Token ist der Schalter deaktiviert. Terrain benötigt einen eigenen Cesium-ion-Zugang und dessen Nutzungsbedingungen. `VITE_*`-Variablen sind öffentlich im Browserbundle: ausschließlich einen eingeschränkten öffentlichen Zugriffstoken, niemals einen privaten Schlüssel eintragen. Gelände konnte ohne eingerichteten Token nicht gegen den echten Terrain-Dienst getestet werden.

## Quellen und Rechte

- Esri World Imagery: © Esri, Vantor, Earthstar Geographics und GIS User Community. Dienst: https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer . Die Attribution bleibt eingeblendet. Öffentliche technische Erreichbarkeit ist keine pauschale Lizenz für jede kommerzielle Nutzung: Vor Veröffentlichung passende ArcGIS-Dienstbedingungen, Nutzungsrechte und gegebenenfalls eigenes Konto/Token prüfen: https://www.esri.com/en-us/legal/terms/full-master-agreement . Kein Massendownload oder Offline-Prefetch.
- NASA GIBS / Blue Marble: https://www.earthdata.nasa.gov/engage/open-data-services-and-software/earthdata-developer-portal/gibs-api . NASA EOSDIS/Blue Marble wird in der Karte genannt.
- Natural Earth, Länder-/Küsten- und Ortsdaten: https://www.naturalearthdata.com/about/terms-of-use/ , Public Domain. Grenzen sind kartografische Daten, keine politische Anerkennungserklärung.
- Nominatim / OpenStreetMap Contributors: https://operations.osmfoundation.org/policies/nominatim/ . Öffentliche Instanz nur für geringe Last, maximal 1 Request/s, kein Autocomplete; Suchtext und IP werden an den Dienst übertragen. Für öffentliche Anwendungen mit höherer Last einen eigenen beziehungsweise vertraglichen Geocoder einsetzen. Referrer nicht unterdrücken, Attribution erhalten.
- CesiumJS: Apache-2.0; weitere Drittanbieterhinweise liegen in Cesiums gebündelten Dateien. Das Standard-Cesium-ion-Logo ist über die öffentliche `CreditDisplay.cesiumCredit`-API deaktiviert. Quellen-Credits werden nicht per CSS versteckt oder entfernt; ein optional aktivierter ion-Terrainprovider behält seine eigenen Credits.

## Verifikation

- `npm test`: 138 Tests für Projektion, inverse Projektion, 1000 verteilte Roundtrips, Mittelpunktdistanzen, Singularitäten, Datumsgrenzen-Densifizierung und Kachelauswahl einschließlich Pan-/Zoom-Regressionen.
- `npm run build`: TypeScript und Vite erfolgreich. Der große Cesium-Chunk löst eine Größenwarnung aus, keinen Buildfehler.
- `node tests/browser.mjs`: echte Chromium/WebGL-Prüfung gegen die verwaltete Vorschau (Standard http://localhost:4141, alternativ PREVIEW_URL). Acht Prüfgruppen: Kartenpixel und Bildantworten, Koordinatenauswahl, Pan/Zoom/Home, Suche, Ebenen, alle drei Ansichten, LOD18 in Berlin und mobile Ansicht. Keine unbehandelten Browserfehler im letzten Lauf.
- Ergebnisse und echte Screenshots: `tests/browser-results.json`, `tests/verification.log`, `tests/*.png`. Die Bildfläche wird aus dem gerenderten WebGL-Canvas geprüft. Die unabhängige automatische Bildbeurteilung war wegen nicht aktiver Bildschirmfreigabe und externer API-Limits nicht verfügbar; eine darüber hinausgehende visuelle Freigabe wird nicht behauptet.

Die Vorschau wird ausschließlich von Friday verwaltet. Keine Nebenserver oder Service Worker.

## NOAA-Wetterintegration

Die bestehende Cesium-/AE-Karte wurde um ein getrenntes Wettermodul erweitert. Datenquelle, GRIB2-Adapter, Projektion, Grenzen, Node-Produktionsbetrieb und echte Wettertests sind in [WEATHER.md](WEATHER.md) dokumentiert. Kein Wetter-API-Key erforderlich.

## Satellitenverfolgung

Die gemeinsame Satellitenebene verwendet CelesTrak GP und satellite.js im Web Worker für AE, Globus und die native Columbus View. Datenfluss, Koordinaten, Bedienung und Grenzen: [SATELLITES.md](SATELLITES.md). Keine Änderung der Wetterzeitsteuerung.

## Ozean

Globale Strömungen (HYCOM ESPC-D-V02) und SST (NOAA OISST v2.1) verwenden die vorhandenen drei Kartenansichten und den erweiterten Wetterrenderer. Siehe [OCEAN.md](OCEAN.md) für Quellen, Masken, Cache, Genauigkeit und reproduzierbare Prüfungen.

## Tag/Nacht

Lokale Sonnenrechnung und gemeinsame Schattenebene für AE, Globus und native Columbus View: siehe [SOLAR.md](./SOLAR.md). Keine externe API oder Änderung bestehender Wetter-/Satellitenzeiten.

## Bevölkerung, Siedlung und Nachtlicht
Modulare gemeinsame Raster-/GHSL-Ebene für AE, Globus und Columbus. Quellen, Jahrgänge, Klassenabfragen, NASA-Kachelcache und Offlinegrenzen: [HUMAN.md](HUMAN.md).

## Flugverkehr
OpenSky-Zustandsvektoren, sichere optionale OAuth-Konfiguration, Quoten, Projektion und Prüfungen: siehe [AIRTRAFFIC.md](AIRTRAFFIC.md).


Offline-App/Modellpaket, zentrale Beobachtersteuerung und mobile Dockaufteilung: [OFFLINE.md](OFFLINE.md).

## Astronomische Sonnen-/Mondverfolgung
Siehe [CELESTIAL.md](CELESTIAL.md): lokale Ephemeriden, gemeinsame Solarzeit, Marker/Bodenspuren und Offline-/Genauigkeitsgrenzen.
