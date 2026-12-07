# Sonne und Mond

## Bedienung

Unter **Ebenen → Sonne & Mond** oder **Modell → Eigene Karte → Sonne & Mond** sind Sonnenpunkt, Mondpunkt und beide Bodenspuren unabhängig schaltbar. Die große Himmelskuppel des nativen Modells ist wieder standardmäßig aktiv und direkt unter **Himmel & Bahnen → Große Himmelskuppel** schaltbar, getrennt von der persönlichen Himmelskuppel.

Die bestehenden UTC-Zeitregler, Jetzt, ±1 h und Vor-/Rückanimation steuern die neue Darstellung und die bestehende NOAA-Tag/Nacht-Ebene gemeinsam. Wetter- und Satellitenzeit bleiben unabhängig. Ein Antippen der beschrifteten Kartenmarker öffnet die Daten im bestehenden Panel. Einstellungen und Auswahl bleiben über AE, Globus und native Columbus View erhalten.

Spuren: nächste oder vorige 24 Stunden, 3, 7 oder 30 Tage. 10-Minuten-Stützstellen, höchstens 4321 Punkte pro Körper. Das Zeitfenster ist an die volle UTC-Stunde gekoppelt, damit eine laufende Animation nicht bei jedem Bild tausende Positionen neu berechnet. Zeitfenster und Richtung sind angezeigt. Linien sind geografische Bodenspuren und **keine räumlichen Umlaufbahnen**.

## Berechnung und Quelle

- Sonne: bestehendes `astronomy.ts`, NOAA/Meeus-Verfahren. Marker und Terminator benutzen exakt denselben geografischen Sonnenpunkt. Sonnendeklination und Greenwich-Stundenwinkel stammen aus dieser Rechnung.
- Mond: `astronomy-engine` **2.1.19**, MIT-Lizenz, https://github.com/cosinekitty/astronomy . Lokal gebündelte analytische Ephemeriden; keine API, Schlüssel oder Datenabrufe. Algorithmus und Genauigkeitsangaben siehe Bibliotheksdokumentation; keine JPL-Horizons-Abfrage zur Laufzeit.
- Geozentrischer Mondvektor (mit Lichtlaufzeit), Rotation vom J2000-Äquatorsystem in das wahre Äquatorsystem des Datums. Rektaszension minus scheinbare Greenwich-Sternzeit ergibt geographische Länge; Deklination ergibt sphärische geozentrische Breite. UTC und astronomische Zeitskalen/Delta-T werden von der Bibliothek behandelt.
- Gezeigter Mondpunkt bezeichnet die geozentrische Richtung auf dem Referenzglobus, keine hochpräzise ellipsoidnormale Lotfußbestimmung. Die numerische Breite entspricht der Monddeklination. Keine topozentrische Parallaxe, atmosphärische Refraktion, lokalen Auf-/Untergangszeiten oder Geländeabschattung behauptet.
- Entfernung ist der Abstand zwischen Erd- und Mondmittelpunkt in km, nicht die Kartenhöhe des Markers.
- `Illumination(Moon)` liefert den beleuchteten Bruchteil; `MoonPhase` die ekliptische Elongation 0..360° für Neu-/Vollmond und zunehmend/abnehmend. Die nächste Folge der vier Hauptphasen wird lokal gesucht. Die Liste wird pro UTC-Tag gecacht; die Auswahl springt auf die gemeinsame Uhrzeit.
- Die Phasengrafik zeichnet einen geometrischen Terminator entsprechend dem berechneten beleuchteten Anteil. Es ist eine nordorientierte Grafik, nicht die für den lokalen Horizont gedrehte Mondansicht; Libration/Oberflächenrelief fehlen.
- Unterstützte Oberfläche: UTC 1900–2100, gleiche Grenzen wie die bisherige Sonnensteuerung. Keine Präzisions-Finsternisvorhersage oder Teleskopsteuerung.

Die vorhandenen vereinfachten Körper des nativen Vergleichsmodells werden **nicht** durch astronomische Ephemeriden ersetzt. Deren Modellannahmen sind separat in MODEL.md dokumentiert. Die neuen Sonnen-/Mondpunkte liefern die reale astronomische Referenz auf der Karte.

## Darstellung und Leistung

Ein bestehender Cesium-Viewer, LabelCollection für zwei auswählbare beschriftete Marker, PolylineCollection für optionale Spuren. Exakt bestehender `satellitePosition(...,true)`-Adapter: AE über vorhandene AE-Transformation, Globus WGS84-Oberfläche plus grafischer Abstand, Columbus vorhandene native Oberflächenprojektion. Keine tatsächliche Sonnen-/Mondentfernung im Kartenraum. Globusrückseite wird durch die Erde verdeckt; Columbus-Linien werden an ±180° getrennt, AE hat bei diesen niemals polnahen Himmelskörpern keine Antipodensingularität. Pro Liniensegment eigenes Material (Cesium besitzt und zerstört es).

Monatsberechnung in persistenten, bei Abschaltung entfernten Workers; Auftragsnummern verwerfen veraltete Resultate. Maximal eine laufende und eine neueste vorgemerkte Berechnung; schnelle Zeit-/Parameteränderungen erzeugen keine unbeschränkte Workerwarteschlange. Keine neue rAF-Schleife, keine erzwungene Dauerrenderschleife. Rendering wird für Zeit/Parameteränderungen angefordert; bestehende Renderereignisse aktualisieren die Kameradiagnose. Deaktiviert keine Mondpositions-/Spurarbeit; bei geöffneten Astronomiedaten nur notwendige Rechenarbeit.

## Offline und Android

Ephemeriden, Worker und UI sind Bestandteil des Produktionsbundles und der bestehenden optionalen Offline-Dateiliste. Nach vollständigem Offline-Download auch frischer Appstart und erstmaliges Aktivieren einer Mond-Monatsspur ohne Netzwerk. Keine externen Daten. Ungecachte Kartenbilder und die bisherigen Live-Ebenen bleiben netzabhängig. Eine bereits installierte APK aktualisiert sich nicht automatisch; in dieser Änderung keine APK neu gebaut oder physisches Androidgerät geprüft. Mobile Layouts per Chromium-Viewport geprüft, keine FPS-Garantie.

## Prüfungen

- `src/solar/celestial.test.ts`: Meeus-Mondbeispiel 1992, Referenz-Neumond 2024-04-08, Vollmond 2024-03-25, Viertelphasen/Beleuchtung, Phasentermine, NOAA-Sonnenpunktgleichheit, Datenbereich 1900–2100, 24h-/Monatsspuren, Datumsgrenze, Phasengrafik.
- `tests/celestial-browser.mjs`: echte Markerwahl, AE-/WGS84-Positionsvergleich, alle drei Ansichten, Monatslinien, Animation während Umschaltung, bestehende Abschattung, Offline-Rechenbetrieb, Mobile 390/320/Querformat und Cleanup.
- `CELESTIAL_INTEGRATION=1` im vorhandenen `tests/ocean-browser.mjs`: gemeinsame Darstellung mit allen bisherigen Datenebenen; Resultate `tests/ocean-results.json`, Log `tests/celestial-integration-final.log`.
- `tests/offline-production.mjs`: echter netzfreier Neustart nach explizitem Download einschließlich neu geladenem Mondspur-Worker und Vollmondgrafik.
- Browserresultate prüfen lokale Geometrie und tatsächliche Interaktionen; keine unabhängige visuelle Screenshotfreigabe oder physische Android-Messung behauptet.

### Abschluss dieses Standes
143 Modultests lastfrei bestanden; 17 neue Celestial-Browserprüfgruppen, native Modellregression 26, Solarregression 20, Kartenregression 10 und Satellitenregression 19 bestanden. Gemeinsamer Ebenentest mit allen Flags: 28 Prüfgruppen ohne JS-Fehler. Echter Produktions-Offlinetest: 8 Prüfgruppen inkl. neu gestartetem Monatsspur-Worker bestanden. Finaler Produktionsbuild erfolgreich, bekannte Cesium-Chunkwarnung. Ein gleichzeitig unter WebGL-Last gestarteter Modultestlauf hatte zwei Zeitüberschreitungen (auch unveränderter Kartentest); lastfreie Wiederholung vollständig erfolgreich. Keine neue APK gebaut.
