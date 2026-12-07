# Tag/Nacht und Sonnen-Terminator

## Bedienung

**Ebenen → Tag / Nacht → Tag/Nacht-Beleuchtung**. Unabhängig schaltbare Dämmerung, Nachtdeckkraft 10–85 %, UTC-Datum 1900–2100, ±1 Stunde, Jetzt, Pause/Wiedergabe, Vor- und Rücklauf sowie Standardwerte. Zeit und Einstellungen bleiben in AE, 3D-Globus und nativer Columbus View erhalten. Sitzungszustand, keine Speicherung, keine API und keine neue Abhängigkeit.

Die Solarzeit ist absichtlich von Wettervorhersage und Satellitensimulation unabhängig: Es gibt in dieser Anwendung keinen gemeinsamen Zeitdienst. Eine Änderung der Solarzeit verändert daher weder NOAA-Vorhersage noch SGP4-Zeit.

## Astronomie

`src/solar/astronomy.ts` implementiert die NOAA-Solar-Calculator/Meeus-Formeln: julianischer Tag und Jahrhundert, mittlere Sonnenlänge und Anomalie, Exzentrizität, Mittelpunktsgleichung, scheinbare Sonnenlänge, korrigierte Ekliptikschiefe, Deklination und Zeitgleichung. UTC-Tagesminute und Zeitgleichung ergeben den Greenwich-Stundenwinkel und den Subsolarpunkt. Bezug: [NOAA Solar Calculation Details](https://gml.noaa.gov/grad/solcalc/calcdetails.html), Meeus, Astronomical Algorithms. Kein Netzabruf dieser Seite zur Laufzeit.

Für jeden geografischen Punkt wird das Skalarprodukt seines geodätischen lokalen Zenitvektors mit der erdfesten Sonnenrichtung berechnet. Der Arkussinus ergibt die geometrische Sonnenhöhe. Der Terminator liegt exakt bei 0° Sonnenhöhe, ohne die bei sichtbarem Sonnenaufgang übliche Refraktions-/Sonnenradiuskorrektur. Polartag, Polarnacht und Datumsgrenze benötigen keine Sonderpolygone. Numerische Tests prüfen außerdem einen vollständig abgetasteten Terminator-Großkreis.

Optionale Dämmerung interpoliert monoton zwischen 0°, −6° (bürgerlich), −12° (nautisch), −18° (astronomisch); keine atmosphärische Streulichtsimulation. Ohne Dämmerung gibt es nur eine schmale Antialiasingkante um 0°. Die gezeigte Transparenz ist eine veränderbare Kartendarstellung, keine photometrische Helligkeitsmessung.

UTC ersetzt UT1; Delta-T/Präzession höherer Ordnung, atmosphärische Refraktion, Sonnenparallaxe und lokaler Geländehorizont werden nicht modelliert. Ausreichend für globale Erdvisualisierung, nicht für astronomische Navigation oder präzise lokale Sonnenaufgangszeiten. Referenztest gegen NOAA/SPA-Beispielfall 2003-10-17, Colorado; kein unabhängiger flächendeckender Ephemeridenvergleich über 1900–2100.

## Drei Ansichten und Rendering

Ein transparenter Canvas über dem vorhandenen Cesium-Viewer, unter den Wetter-/Ozeancanvases. Kein zweiter Kartenrenderer und keine Änderung an Cesiums Uhr oder nativer Beleuchtung.

- AE: echte bestehende inverse AE-Transformation über `EarthEngine.weatherGeographic`. Bestehender Schatten wird bei Kamerabewegung planar verschoben/skaliert; nach 100 ms Ruhe neues Raster.
- Globus: Cesium `camera.pickEllipsoid` liefert die sichtbare WGS84-Oberfläche; Weltraum und Erdrückseite haben keine gültigen Pixel. Sonnenhöhe folgt der geografischen Kugel-/Ellipsoidgeometrie, keine Bildschirmhälften oder künstliche Polygonfüllung.
- Columbus: dieselbe Cesium-Abfrage verwendet die tatsächliche native Kartenprojektion (hier GeographicProjection), nicht AE oder eine nachgebaute Mercatorprojektion. Gültige Breiten-/Längengrenzen werden von Cesium geprüft.

Rasterpositionen werden pro Kamerastand einmal als geografische Einheitsvektoren zwischengespeichert. Höchstens etwa 90.000 Samples (AE max. 480 Pixel Breite, native Ansichten max. 260); durch Aufrundung geringfügig mehr möglich. Neuaufbau in ~4-ms-Arbeitspaketen pro Zeile und Frame. Native Ansichten blenden veraltete Raster während Kamerabewegung aus, bis das neue Raster fertig ist. Zeitänderung färbt vorhandene Punkte ohne neue Sichtstrahlen um. Bilineare Canvas-Glättung; am Globusrand schmale rasterbedingte Antialiasingzone. Keine 60-FPS-/Android-Hardwaregarantie, nur emulierte Smartphone-Layouts getestet.

Livezeit wird sekündlich, Animation maximal zehnmal pro Sekunde aktualisiert. In inaktiven Tabs keine Zeitschritte; Wiedereinstieg der Liveansicht korrigiert auf die aktuelle Rechnerzeit. Ausgeschaltet kein Canvas, kein Timer und keine Solar-Renderarbeit. Callback und ResizeObserver werden beim Ausschalten entfernt.

## Offline

Die vollständige Sonnenrechnung, Zeitsteuerung und Schattenberechnung benötigt nach Laden der App keinerlei Netzwerk und wurde mit offline geschaltetem Browser geprüft. Vorhandene App-/Basiskartenressourcen müssen bereits geladen oder lokal vom App-Server bereitgestellt sein. Ein erstmaliger Besuch bzw. ein Neu-Laden der gesamten Website ohne erreichbaren App-Server und neue Satellitenbilder funktionieren dadurch nicht automatisch offline. Kein Service Worker und kein zusätzlicher Offlinecache wurden eingeführt. Terrainrelief und tatsächliche Gebäude-/Bergschatten sind nicht Bestandteil dieser Ebene.

## Verifikation

- `npm test`: 15 neue Sonnenprüfungen einschließlich NOAA-Referenz, Äquinoktien, Sonnenwenden, 0°-Großkreis, Datumsgrenze, Polargebiete, Zeitzonen und Dämmerungsmonotonie.
- `node tests/solar-browser.mjs`: echte Chromium/WebGL-Pixelprüfungen aller drei Ansichten einschließlich Nachtseite, UTC-Steuerung, Animation über Ansichtswechsel, Pause, Offlinebetrieb, Neuaufbau nach Navigation und Smartphonegrößen 390×844, 320×640, 600×390. Randpixel der geglätteten Globussilhouette sind beim numerischen Vergleich ausgenommen.
- `SOLAR_INTEGRATION=1` für `tests/ocean-browser.mjs`: bestehende Ozeanregression mit aktiver Solarfläche einschließlich gleichzeitigem Wetter-/Satellitenbetrieb.
- Resultate und Logs: `tests/solar-results.json`, `tests/solar-run.log`, `tests/solar-integration.log`.
