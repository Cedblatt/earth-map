# Satellitenverfolgung

## Bedienung

Werkzeug **Satelliten** öffnen und **Satelliten anzeigen** aktivieren. Standard: Raumstationen. Kategorien lassen sich kombinieren; ein Objekt wird nicht doppelt gezeichnet. Die Suche durchsucht geladene Elemente sofort. Absenden mit numerischer NORAD-ID lädt ein einzelnes Objekt; eine Namenssuche lädt bei Bedarf den Katalog aller aktiven Satelliten. ISS und ZARYA sind Suchaliase für 25544. Nicht aktive Objekte können über ihre NORAD-ID abgerufen werden, sofern CelesTrak GP-Daten anbietet.

Ein Suchtreffer oder Kartenpunkt wählt den Satelliten aus. Die Auswahl bleibt auch ohne passende Kategorie und beim Ansichtswechsel sichtbar. Das Panel zeigt berechnete Koordinaten, WGS84-Höhe, TEME-Geschwindigkeitsbetrag, Inklination, Umlaufzeit, Epoche, Abrufzeit und Abstand zur Simulationsepoche. `Position zentrieren` bewegt die bestehende Kamera, ohne die Ansicht zu wechseln. Bahn und Bodenspur sind getrennt schaltbar; Bodenspuren umfassen je 1, 2 oder 6 Stunden Vergangenheit/Zukunft. Gelb: Bahn; Grau: vergangene Bodenspur; Türkis: zukünftige Bodenspur.

Pause/Fortsetzen, ±10 Minuten, Geschwindigkeit von −60× bis 600×, UTC-Datumsauswahl und `Jetzt` steuern nur Satelliten. Wetterprognosen verwenden weiterhin ihre unabhängige Zeit. Zeitreisen sind auf ±14 Tage um die Rechnerzeit begrenzt; schon deutlich kleinere Abstände zur Elementepoche können ungenau sein. Keine Live-Telemetrie, keine Kollisions-/Sicherheitsnavigation.

## Daten und Betrieb

Quelle: [CelesTrak GP Data Formats](https://celestrak.org/NORAD/documentation/gp-data-formats.php), JSON/OMM-Kernfelder unter `https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=json`, bzw. `CATNR=25544`. Verfügbare Gruppen werden über eine Freigabeliste auf `active`, `stations`, `starlink`, `gps-ops`, `weather`, `resource`, `geo`, `amateur` begrenzt. ISS ist ein Filter auf NORAD 25544, keine erfundene Datenquelle. Kategorien können überlappen und sind durch CelesTraks Gruppenzuordnung definiert; `Alle aktiven` enthält nicht den gesamten historischen/debris-Katalog.

Kein API-Key. `server/satellites.mjs` ergänzt den vorhandenen Node-Server und das Vite-Plugin; kein neuer unabhängiger Server notwendig. Produktion weiterhin `npm run build` und `npm start`, wie beim Wetterbackend. Rein statisches Hosting reicht für diese Proxy-Route nicht. CelesTrak-Verfügbarkeit und Zugangsbeschränkungen können sich ändern; keine Garantie des Datenlieferanten behauptet. Quellenlink im Panel nicht entfernen.

Manche Hosting-Anbieter werden von CelesTrak auf Netzwerkebene blockiert (Render antwortet mit `fetch failed`). Für diesen Fall lädt der Server dieselben GP-JSON-Felder aus dem öffentlichen GitHub-Spiegel `satvisorcom/satvisor-data` (alle angebotenen Gruppen plus `active` für NORAD-Einzelabrufe) und kennzeichnet die Antwort mit `source: "CelesTrak GP (GitHub-Spiegel)"`. Der Spiegel wird alle paar Stunden aktualisiert; schlägt auch er fehl, gilt weiterhin der Stale-/Fehlerpfad ohne erfundene Daten.

Identische Abrufe werden zusammengefasst, Quellenabrufe seriell mit kurzem Abstand verarbeitet. Frische Daten werden höchstens nach zwei Stunden neu angefordert. Maximal 48 Datensätze im Server-RAM; bis 50.000 Einträge pro Quelldatensatz. Gespeichert werden ausschließlich erneut abrufbare öffentliche Bahnelemente, keine Benutzerdaten. Cache ist nach Serverneustart leer. Bei Quellfehlern werden vorhandene Elemente mit `stale` weitergegeben; Fehlversuche werden eine Minute gebremst. Ohne zuvor geladene Daten erscheint ein Fehler statt erfundener Satelliten. Client behält geladene Kataloge in der Sitzung; Auswahl/Simulation werden nicht persistent gespeichert.

## Architektur und Koordinaten

- `src/satellites/orbits.ts`: Typen, OMM-Einlesen, SGP4/SDP4, zeitabhängige Pfade, Suche, Filter und Projektionsunterbrechungen.
- `propagation.worker.ts`: berechnet ausschließlich sichtbare IDs plus Auswahl mit `satellite.js` **6.0.2**; diese reine JS-Version ist mit dem vorhandenen Vite-Worker kompatibel, während Version 7 zusätzliche hier unnötige WASM-Thread-Exports mitbringt.
- `useSatellites.ts`: gemeinsamer Katalog/Filter/Auswahl, Zwei-Stunden-Clientcache, Simulationsuhr und Worker-Lebenszyklus.
- `SatelliteLayer.tsx`: ein Cesium-Adapter mit wiederverwendeten `PointPrimitiveCollection`-Markern, `LabelCollection` und `PolylineCollection`.
- `SatellitePanel.tsx`: bestehendes Panel-/Mobile-Layout und deutsche Bedienelemente.
- Kleine Ergänzungen in `EarthEngine.ts`: aktueller Modus, Koordinatenadapter und priorisierte `drillPick`-Satellitenauswahl vor Ortsauswahl.

SGP4/SDP4 propagiert die GP-Elemente auf den UTC-Simulationszeitpunkt zu TEME-Position/Geschwindigkeit. Greenwich-Sternzeit (`gstime`) und `eciToGeodetic` liefern geodätische WGS84-Breite/Länge/Höhe. Globuspositionen entstehen mit Cesiums `Cartesian3.fromDegrees` im erdfesten System; TEME-Koordinaten werden niemals unmittelbar als Cesium-ECEF benutzt. Geschwindigkeiten sind TEME-Geschwindigkeitsbeträge, keine Bodengeschwindigkeiten.

**AE**: exakt die bestehende sphärische `ae.forward`-Projektion, ohne neue Projektionsmathematik. Markierungen und Bahn zeigen den Untersatellitenpunkt auf der Kartenebene, keine physikalisch irreführende Höhe. **Globus**: tatsächliche berechnete Höhe, dreidimensionale Bahn und niedrig über dem Ellipsoid liegende Bodenspur. **Columbus**: tatsächlich vorhandene native `SCENE COLUMBUS_VIEW`, geografische Darstellung durch Cesiums eigenes Primitives-/Projektionssystem, Oberfläche mit kleinem Sichtbarkeitsversatz. Kein Umbau der Columbus-Kamera. Die Korrektheit bezieht sich auf das Ellipsoid, nicht auf Terrainkontakt.

Eine Umlaufbahn wird um die aktuelle Zeit über eine mittlere Umlaufperiode in 241 Punkten propagiert. Das ist eine erdfeste Bahnkurve über die jeweilige Zeit, kein statischer Kepler-Ellipsen-Dekor. Bodenspuren ebenfalls mit 241 Punkten je Richtung. Pfade werden alle 15 simulierten Sekunden bzw. nach Änderung von Auswahl/Zeitraum neu berechnet. Native flache Pfade werden an ±180° getrennt; AE-Pfade nahe dem antipodalen Südpol unterbrochen (unter −88° keine Verbindung), statt durch die Karte zu schneiden. Die Ortung selbst bleibt berechnet; am AE-Antipoden gibt es grundsätzlich keine eindeutige Punktdarstellung. Das verbleibende südliche Kartenrandsegment wird bewusst nicht durch eine falsche Verbindung ersetzt.

## Leistung und Grenzen

Positionen werden maximal viermal pro Sekunde im Worker berechnet; keine neue Punktgeometrie für unveränderte IDs. Ein ausstehender Berechnungsauftrag blockiert neue Aufträge statt einer wachsenden Warteschlange. Im Hintergrundtab werden keine neuen Ticks gesendet. Ausgeschaltet werden Worker und Cesium-Sammlungen vollständig entfernt. Ein bereits gestarteter öffentlicher Datensatzabruf darf den Cache fertigstellen.

Standardmarkergrenze 1.500; wählbar 300/1.500/5.000, plus ein ausgewähltes Objekt. Bei mehr Treffern erfolgt eine deterministische NORAD-Sortierung, keine stillschweigende Behauptung alle Objekte seien sichtbar. Beschriftungen nur für Auswahl, optional weitere maximal 35. Bahnen nur für den ausgewählten Satelliten. Performance hängt insbesondere mit Wetter/Software-WebGL von der Hardware ab; keine FPS-Garantie.

Propagationsfehler, verfallene oder negative Höhen werden nicht dargestellt. Ab drei Tagen Abstand zwischen Simulation und Elementepoche erscheint eine Warnung; diese Schwelle ist nur ein Hinweis, keine Genauigkeitszusage. Manöver, atmosphärischer Widerstand und veraltete Elemente können bereits vorher größere Abweichungen verursachen. Rechnerzeit muss korrekt sein. Auswahl und UI-Zustand gelten nur für diese Sitzung.

## Reproduzierbare Prüfungen

- `npm test`: Projektions-/Karten-/Wettertests und Satellitentests einschließlich Vallado-SGP4-Referenz, TLE/OMM-Vergleich (Millisekunden-Zeitauflösung berücksichtigen), Positionsbewegung, Pfadzeiten, Filter und Datumsgrenzen.
- `node tests/satellites-data.mjs`: echte CelesTrak-Gruppen, NORAD-Abruf, Cache ohne Folgeabruf, Request-Deduplizierung, kontrollierter Ausfall mit Stale-Fallback und produktive Node-Route.
- `node tests/satellites-browser.mjs`: Chromium/WebGL mit tatsächlichen GP-Daten; drei Ansichten, geografische Koordinaten, Höhen, Klickauswahl, Bahnen/Bodenspuren, Zeitsteuerung, Filter, Such-/Fehlerfälle, Markerbegrenzung, gemeinsame Wetteraktivierung und mobile Kartenmitte.
- Bestehende `tests/browser.mjs` und `tests/weather-browser.mjs` prüfen die ursprünglichen Karten- und Wetterfunktionen.
- `npm run build`: TypeScript und Produktionsbundle einschließlich Worker.

Ergebnisse liegen unter `tests/satellites-{results,data-results}.json`, Protokolle und Screenshots unter `tests/satellites-*`. Automatisierte Pixel-/Geometrie-/Interaktionstests ersetzen keine physikalische Telemetrievalidierung oder unabhängige visuelle Freigabe auf jedem Endgerät.

## Ergebnis des Implementierungslaufs

57 Modultests, 19 Satelliten-Browserprüfgruppen, acht Daten-/Cache-/Produktionsserverprüfungen, 18 bestehende Wetter- und zehn Kartenprüfgruppen bestanden. Produktionsbuild erfolgreich (bekannte Cesium-Chunkwarnung). Der kontrollierte 1.700-Objekte-Lasttest begrenzt auf 1.500 Marker plus Auswahl; Workerarbeit im einzelnen Messfenster ca. 22,4 ms, keine FPS-Garantie. Der Lastkatalog ist ausschließlich ein gekennzeichnetes Testfixture, nicht die Datenquelle der Anwendung. Die übrigen grundlegenden Browserprüfungen verwenden tatsächlich abgerufene Stations-GP-Elemente. Alle acht angebotenen realen Gruppen und der echte NORAD-Einzelabruf wurden separat erfolgreich geprüft.

Nach wiederholten Live-Prüfungen verweigerte CelesTrak einen zusätzlichen Aktivkatalogabruf mit HTTP 403. Dies ist eine externe Zugriffsgrenze, keine Zusage permanenter Verfügbarkeit. Die Anwendung meldet sie, behält vorhandene Elemente und pausiert weitere Quellenabrufe fünf Minuten quellenweit (offline getestet). Ein vorher nicht geladener Katalog steht während dieser Sperre nicht zur Verfügung. Kein Umgehen der Zugangsbeschränkung. Die abgeschlossenen Live-Ergebnisse bleiben in satellites-data-results.json erhalten; Fehler- und Lasttests sind ausdrücklich kontrolliert.

Eine unabhängige visuelle Freigabe per Bildschirmfreigabe war nicht möglich, da keine Freigabe aktiv war. Screenshots und lokale Geometrie-/Interaktionstests wurden erstellt bzw. durchgeführt.

## Dauerhafte Spur / Zeitraummuster
Nach Auswahl unter „Spur sammeln“: 6 Stunden, 1 Tag, 1 Woche, 30 Tage oder 1 Jahr; „Spur ab Simulationszeit berechnen“. Ein eigener Worker berechnet eine begrenzte Bodenspur (maximal ca.180000 Punkte). Die separate Wiedergabe zeichnet die violette Linie schrittweise, die weiße Spitze zeigt ihren Fortschritt. Pause, Wiedergabedauer, Zeitleiste, „Gesamtes Muster“ und „Spur löschen“. Die Spur bleibt beim Panel- und Projektionswechsel erhalten; neue Satellitenauswahl löscht sie. Nach Ebenendeaktivierung pausiert sie und wird ausgeblendet. Keine Persistenz persönlicher Spuren.
- Start ist die gewählte Satelliten-Simulationszeit; die normale Uhr mit ±14 Tagen wird nicht erweitert. Die Spurwiedergabe ist eine separate Zeitachse, die anderen Satellitenmarker bleiben an der normalen Simulationszeit.
- SGP4/SDP4 aus dem aktuellen Elementsatz, keine archivierten Bahnelemente und keine beobachtete Jahreshistorie. Nach Tagen zunehmend ungenau, ein Jahr nur qualitative Langzeit-Hochrechnung. Manöver, Bahnänderungen und zukünftiger Zerfall fehlen. Ungültige Segmente ausgelassen.
- Stichprobenabstand max.10s-Untergrenze, etwa1/32 Umlaufperiode und zusätzlich Punktlimit für lange Zeiträume; Metadaten zeigen tatsächlichen Abstand. Kein Vollauflösungs-/FPS-Versprechen. Datumsgrenze in Columbus und AE-Singularität trennen; Globus-Bodenspur über WGS84.
- Cesium-Linien besitzen eigene Materialien, da PolylineCollection Materialien selbst zerstört. Kein gemeinsam mehrfach freizugebendes Material bei Projektionswechseln.
