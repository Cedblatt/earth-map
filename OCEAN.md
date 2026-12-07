# Ozeanebenen

## Bedienung

Unter **Ebenen → Ozean** lassen sich **Meeresströmungen** und **Meeresoberflächentemperatur** unabhängig aktivieren. SST liegt unter Strömungsspuren. Dichte, Darstellungsgeschwindigkeit, Deckkraft und Partikelanimation sind einstellbar. Ein Kartenklick zeigt SST in °C und Strömung in m/s sowie die Fließrichtung (wohin, im Uhrzeigersinn ab Norden), Koordinaten und die jeweiligen Datenzeitpunkte. Ohne Daten erscheint ausdrücklich kein Ersatzwert. Einstellungen und wissenschaftliche Felder bleiben beim Wechsel AE/Globus/native Columbus View erhalten.

## Tatsächlich verwendete Quellen

### Strömung: FNMOC / HYCOM ESPC-D-V02

- https://hycom.org/dataserver/espc-d-v02
- THREDDS-Katalog: https://tds.hycom.org/thredds/catalogs/ESPC-D-V02_uv3z.xml
- OPeNDAP: `https://tds.hycom.org/thredds/dodsC/FMRC_ESPC-D-V02_uv3z/FMRC_ESPC-D-V02_uv3z_best.ncd`
- `water_u` = ostwärts, `water_v` = nordwärts, bereits vom Server skalierte **m/s**. Keine erneute Anwendung von GRIB- oder NetCDF-Packfaktoren.
- Oberfläche 0 m. Ein globales 0,48°-Darstellungsraster wird aus dem nativen 1/12°-Modell per Stride angefordert (355 × 750). Kein Download tieferer Schichten oder ganzer Quelldateien.
- 3-stündliche Modellfelder; täglich aktualisierte Läufe. Aus der aktuellen Kollektion wird der letzte nicht in der Zukunft liegende Zeitschritt gewählt. **Modellanalyse/Modellvorhersage, keine direkte Echtzeitmessung.** Modelllauf und Gültigkeitszeit sind getrennt sichtbar.
- Datenlizenz laut Originalmetadaten: „Approved for public release. Distribution unlimited.“ Nutzung ohne Konto/API-Schlüssel; keine Verfügbarkeitsgarantie.

### SST: NOAA NCEI OISST v2.1, vorläufige Tagesanalyse

- https://coastwatch.pfeg.noaa.gov/erddap/info/ncdcOisst21NrtAgg_LonPM180/index.html
- ERDDAP-Subset von `sst`, letzter verfügbarer Tag, Oberfläche, 0,5°-Darstellungsraster (360 × 720), Ursprung −179,875°/−89,875°. Original 0,25°.
- Täglich aktualisierte optimale Interpolation aus Satelliten-, Schiffs- und Bojenbeobachtungen; Eiszonen können Proxy-SST enthalten. Analyseprodukt (L4), keine lückenlose direkte Beobachtung und kein momentanes Thermometerbild. Üblicherweise etwa ein Tag Verzögerung; genaue Datenzeit wird angezeigt.
- Quelle liefert **degree_C**, keine Kelvinumrechnung. Null/NaN bleiben fehlend; echte Temperaturen von 0 °C werden nicht verworfen.
- NOAA erlaubt freie Nutzung und Weiterverteilung ohne Gewähr. Quellenlink und Attribution im Ebenenpanel.

### Geprüfte Alternativen

Copernicus Marine `MULTIOBS_GLO_PHY_MYNRT_015_003` und `SST_GLO_PHY_L3S_NRT_010_039` besitzen öffentliche Katalogseiten; der dokumentierte Toolbox-Datenabruf verlangt jedoch ein kostenloses Konto (https://help.marine.copernicus.eu/en/articles/8185007-copernicus-marine-toolbox-credentials-configuration). Es wurden weder Zugangsdaten verlangt noch im Frontend eingebaut. L3-Überflugprodukte haben zudem Wolken-/Abdeckungslücken. Für diesen ohne Anmeldung nutzbaren MVP werden deshalb die oben genannten offenen Alternativen eingesetzt. Keine Behauptung, sämtliche Copernicus-Zugangswege seien grundsätzlich gesperrt.

Der geprüfte NOAA-CoastWatch-Spiegel `jplOscar` endet 2014 und wurde **nicht** als aktueller Datensatz eingebaut. Andere geprüfte OSCAR-Spiegel waren nicht zuverlässig erreichbar. Kein stiller Rückfall auf das alte Archiv, keine künstlichen Strömungswerte.

## Architektur und Genauigkeit

- `server/ocean.mjs`: aktueller Zeitindex, effiziente ASCII-OPeNDAP-/ERDDAP-Subsets, U/V-/SST-Validierung, Fehler und Metadaten. HYCOM-Achsen werden aus dem Subset gelesen; Werte nicht neu skaliert. Begrenzte zwei Dataset-Einträge im Speicher, eine Anfrage pro Ebene gleichzeitig.
- `src/ocean/fields.ts`: gemeinsame geographische Raster und konservative bilineare Interpolation. Alle vier Nachbarn müssen gültig sein. U/V-Geschwindigkeit `hypot(u,v)`. Kugelbasierte Midpoint-Advektion verwendet vorhandene Wetter-Mathematik und denselben Erdradius wie die AE-Projektion.
- `mask.ts`: zusätzliche räumlich indizierte Landpolygone aus den vorhandenen Natural-Earth-Ländergeometrien; Datenfehlwerte und Landmasken werden gemeinsam angewendet. Partikel prüfen mehrere Zwischenpunkte; Schritte über 12 km werden verworfen, Renderer begrenzt auf 10 km. Datumsgrenzen werden geographisch umgebrochen; große projizierte Bildsprünge werden nicht verbunden.
- `OceanCanvas.tsx`: wiederverwendet `WeatherRenderer` über optionale Feld-/Farb-/Advektionsfunktionen. Wetter behält unveränderte Defaultfunktionen. Keine zweite Kartenengine oder Kopie der Projektion.
- AE: bestehende `ae.forward/inverse`; Globus/Columbus: bestehende Cesium-Sichtstrahlen/Bildschirmtransformationen und Horizonttest. Vektoren werden nicht als Bildschirmrichtungen interpretiert. Planare AE-Nachführung beim Navigieren; native Raster während Kamerabewegung ausblenden und nach Ruhe neu aufbauen. Bezug Ellipsoid, nicht Höhenrelief.
- `useOcean.ts`, `OceanControls.tsx`, `ocean.css`: getrennte Schalter, Zeitangaben, Legenden und Wertabfrage im vorhandenen Ebenenpanel. Keine neue Werkzeugtaste. Mobil bleibt die Kartenmitte außerhalb der Panels/Legenden.

**Grenzen:** Die Darstellung ist ein globaler Überblick, keine Hafen-/Küstennavigationshilfe. Stride-Unterabtastung ist keine flächenerhaltende Mittelung. Küsten sind konservativ ausgespart, schmale Strömungen können verschwinden. Natural-Earth-Polygone und etwa 0,5°-Raster erfassen kleine Inseln, Buchten oder enge Passagen nicht zuverlässig; absolute Landfreiheit unterhalb dieser Auflösung wird nicht behauptet. Polarbereiche außerhalb des HYCOM-Rasters bleiben leer. Keine künstliche Extrapolation. SST ist eine geophysikalische Oberflächenanalyse, keine Wassertemperatur in Badetiefe.

Partikel sind maßstabsabhängig stark zeitbeschleunigt; der Geschwindigkeitsregler verändert nur die Darstellung, niemals die ausgelesenen m/s. Maximal 900 aktive Ozeanpartikel bei Desktop-Mount, 350 bei Smartphone-Mount, zusätzlich flächenabhängig begrenzt; weniger in kleinen sichtbaren Ozeanregionen. Canvas-Raster werden zeitlich gestückelt berechnet. Ausgeschaltet: keine Canvas, Animation oder neuen Abrufe. Bereits gestartete Serverarbeit darf ihren gemeinsamen Cache abschließen. Reduced motion und versteckte Tabs nutzen vorhandenes Renderer-Lifecycle-Verhalten. Keine FPS-Garantie.

## Cache und Betrieb

Drei Stunden Quellcache im Server; zwei öffentliche Felder unter `.cache/ocean/{currents,sst}.json`, atomar geschrieben, `.cache/` gitignoriert. Keine Benutzerdaten. Speicher-/Diskcache behalten den Originalabrufzeitpunkt. Nach Quellausfall kann ein altes Feld mit `stale`, Warnung und Originalzeit zurückkommen. Ohne Cache sichtbarer HTTP-Fehler, keine erfundenen Daten. Read-only-Dateisysteme unterstützen nur den begrenzten Speichercache. `OCEAN_CACHE_DIR` kann auf ein persistentes Hostvolume zeigen. Auf ephemeren Hosts überlebt der Diskcache keinen Containerwechsel; keine Offline-Garantie. Im Browser nur begrenzter Speicher, kein Service Worker/Offlinequeue. Neustartfester Cache liegt bewusst serverseitig.

Aktive Ebenen prüfen halbstündlich auf Aktualisierung; Daten werden durch den Servercache nicht ständig neu geladen. Manuelle Prüfung im Panel. Datenälter als drei Tage und fehlgeschlagene Aktualisierungen werden markiert. Keine historische Zeitleiste implementiert: Der Adapter liefert genau den aktuellen verfügbaren Zeitpunkt je Dataset, unabhängig von Wetter-/Satellitenzeit.

Keine neuen npm-Abhängigkeiten. Bestehender Node-Produktionsserver (`npm run build`, `npm start`) liefert API und App; rein statisches Hosting reicht nicht. Keine Schlüssel, Konten oder Datenbank nötig.

## Verifikation

- `npm test`: 71 Tests einschließlich 14 Ozean-Tests für Richtung, Betrag, Maskierung, Datumsgrenze, SST, Farbskala und Feldadapter.
- `node tests/ocean-data.mjs`: echte globale HYCOM-/NOAA-Raster, direkte HYCOM-Stichprobe gegen Quelldienst, Zeit-/Einheiten-/Fehlwertprüfung, Speicher-/Diskcache, Neustartzustand, kontrollierter Ausfall ohne erfundene Werte, Node-Produktionsroute. Ergebnis `tests/ocean-data-results.json`.
- `node tests/ocean-browser.mjs`: tatsächliche farbige Raster/Partikel in AE, Globus, Columbus, Zoom/Pan, Einstellungen, Kartenklickwerte, individuelle Schalter, Abschalten, drei Smartphone-Formate, gemeinsamer Wetter-/Satellitenbetrieb und UI-Fehler. Ergebnis `tests/ocean-results.json`.
- Bestehende `tests/browser.mjs`, `tests/weather-browser.mjs`, `tests/satellites-browser.mjs` erneut ausführen; keine Behauptung von Tests ohne die zugehörigen Ergebnisdateien.
- Pixel-/Zustands-/Hit-Test-Kontrolle im realen Chromium mit Software-WebGL. Optionale Screenshotaufnahmen blockierten auf diesem Rechner und wurden aus dem Ozeanlauf entfernt; keine unabhängige visuelle Bildanalyse behauptet.
