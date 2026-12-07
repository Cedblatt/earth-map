# Untersuchung und Integration: Shane’s FE Model

## Exaktes Untersuchungsobjekt

Untersucht wurde ausschließlich die ausgelieferte Anwendung **https://adl.place/shanes-fe-model** (Seitentitel „Shane’s Personal Celestial Sphere Model“), nicht ein ursprüngliches Modell auf einer anderen Website.

- HTML und 13 direkt eingebundene gleichursprüngliche JavaScript-Dateien wurden abgerufen, dazu die eigentliche Inline-Modelllogik als `inline-0.js` extrahiert.
- REA (`morluto/rea`, npm `rea-agents` 6.10.1), Skill `.agents/skills/reverse-engineer-anything/SKILL.md`, wurde tatsächlich verwendet. Die installierte Node-Version 22.23.2 wurde vom Werkzeug abgelehnt; eine temporäre Node-22.23.4-Laufzeit führte die Analyse aus, ohne die App-/Systemlaufzeit zu ändern.
- Befehl: `npx -y -p node@22.23.4 -p rea-agents@6.10.1 rea analyze-javascript-application <research/rea/target> --json`.
- Der vollständige Lauf erfasste **14 JavaScript-Dateien**, 626913 Textbytes und 141680 AST-Knoten ohne Parsefehler. Evidence-ID und SHA256-Prüfsummen stehen in `research/rea/manifest.json`, die vollständige Belegdatei in `research/rea/evidence.json.gz`.
- REA-Skill nennt `re-next` als Folgewerkzeug; die verwendete CLI stellt diesen Namen nicht als Unterbefehl bereit. Der entsprechende Aufruf wurde abgewiesen. Die statische Analyse, Quelltextprüfung und tatsächliche Browserinteraktion wurden unabhängig davon abgeschlossen.
- Chromium öffnete genau die Ziel-URL und änderte nachweislich Beobachterbreite, Uhrzeit sowie Sonnen-/Mondbahnschalter. `research/rea/interactions.json` protokolliert vorher/nachher: Breite 0 → 52°, Sonnenazimut/-höhe änderten sich, beide Bahnschalter false → true. Es traten im Ziel-Browser keine JavaScript-Fehler auf.

### Verifizierte Funktionen der Zielanwendung

- Lokaler Beobachter über Breite/Länge, Sonnen- und Mondwinkel (Azimut/Höhe).
- Tag-/Jahreszeitsteuerung und Animation.
- Einblendbare Sonnen- und Mondbahnen, Himmels-/Kartenraster, Sterne, Schatten sowie Sichtstrahlen.
- Frei einstellbare Kuppelhöhe/-größe und Kameraperspektive; Erläuterungs-/Animationsfolgen.
- Browserseitige JavaScript-/Canvas-/Vektormatrix-Architektur, keine für diese Berechnungen notwendige Live-Astronomiequelle.

### Rechenmodell und Grenzen der Untersuchung

Die Inline-Funktionen `DateToSunAngleCelest`, `DateToMoonAngleCelest`, `DateToEarthRotAngle` und Rotationsmatrizen verwenden vereinfachte feste Perioden und Offsetwinkel; beispielsweise `SunEcliptic: 23.44`, `SunAngleOffset: 78.5` und `SunPeriod: 365.256363004`. `DrawSunTrack` zeichnet eine durch Winkelabtastung konstruierte Bahn im Kuppelkoordinatensystem.

Das belegt Funktionen und Implementierung, nicht die wissenschaftliche Gültigkeit aller Aussagen auf der Website. Statische REA-Beziehungen beweisen allein keine Laufzeitausführung. REA meldete insbesondere begrenzte Aliasauflösung und Ressourcenlimits bei semantischen Graphen von `jsg.js`/`wiki.js`; vollständige Aufklärung sämtlicher Bibliotheksinternen wird nicht behauptet. Native/MCP-spezifische Folgewerkzeuge waren nicht vorhanden. Keine Aussage über unerreichbare Serverimplementierungen oder eine unabhängige Bildfreigabe.

## Vergleich und Auswahl

Die vorhandene App besitzt bereits AE, Cesium-3D-Globus und **native Columbus View**, Tag/Nacht mit NOAA/Meeus-Sonnenposition sowie eigenständige Wetter-, Satelliten-, Ozean-, Bevölkerungs- und Flugverkehrsebenen. Kuppelmodell, zusätzliche Kartenengine, redundante Zeitsteuerung und eine Kopie des Oberflächendesigns hätten keinen sinnvollen Mehrwert.

Gewählt wurden:

1. **Beobachterbezogener Sonnenstand**: Kartenort übernehmen oder Koordinaten eingeben; geometrische Sonnenhöhe und Azimut ab Nord im Uhrzeigersinn.
2. **Interaktive UTC-Tageskurve**: numerisch berechnete Sonnenhöhe; anklickbare Kurve und zugänglicher Zeitschieber steuern die bereits vorhandene Solarzeit.
3. **Auf-/Untergang und bürgerliche Dämmerung**: tatsächlich gefundene Horizontdurchgänge, Polartag/-nacht ohne erfundene Ereigniszeiten.
4. **Geografischer Sonnenpunkt und Tagesbahn** als auf das vorhandene Erdmodell angepasste Bahnvisualisierung.
5. **Jahres-Achterschleife (Analemma)** als eigene zusätzliche Auswertung: jeden Tag des gewählten Jahres zur gleichen UTC-Uhrzeit berechneter Sonnenpunkt. Diese Funktion ist eine eigene Weiterentwicklung, kein behaupteter Fund in der Zielseite.

Nicht übernommen: Kuppelgeometrie und deren physikalische Deutung, vereinfachte Sonnen-/Mondperioden, Stern-/Strahlenfülle, reine Präsentationsfolgen und fremder Anwendungscode. Ein präziser Mond-/Finsternisrechner wäre ein eigener fachlicher Umfang; ein vereinfachtes Modell wurde nicht als präzise Astronomie ausgegeben.

## Implementierung und Bedienung

**Ebenen → Tag / Nacht → Tag/Nacht-Beleuchtung → Sonnenbahnen & Beobachter**.

- „Sonnenpunkt & Tagesbahn“ bzw. „Jahres-Achterschleife“ einschalten.
- Einen Ort auf der Karte auswählen und im Solarbereich übernehmen, oder Breite/Länge eingeben.
- Sonnenstand, UTC-Ereignisse und Tageskurve lesen; Regler oder Kurve ändern die vorhandene Solarzeit. Die vorherige Vor-/Rückwärtsanimation funktioniert weiter.
- Beobachter und Bahnschalter bleiben bei Ansichtswechseln erhalten; „Tag/Nacht-Standardwerte“ räumt auch diese Zusätze auf.

Neue Dateien: `src/solar/observer.ts`, `SolarObserverControls.tsx`, `SolarGeometry.tsx`, `observer.test.ts`, `tests/solar-observer-browser.mjs`. Ergänzt: `useSolar.ts`, `SolarControls.tsx`, `solar.css`, `App.tsx` und optionaler Integrationszweig in `tests/ocean-browser.mjs`. Keine neue App-Abhängigkeit, API, Datenbank, Benutzerdatenpersistenz oder Änderung vorhandener Netzwerklimits.

### Architektur und Genauigkeit

- Berechnungen verwenden ausschließlich die vorhandene NOAA/Meeus-Funktion `solarPosition` (1900–2100 UTC). Lokale Ost-/Nordkomponenten liefern den Azimut; im Zenit/Nadir und an geografischen Polen bleibt er ausdrücklich undefiniert.
- Auf-/Untergang: Sonnenzentrum −0,833° für mittlere Refraktion/Sonnenradius bei freiem Meereshorizont, 5-Minuten-Bracketing und Bisektion auf unter eine Sekunde Rechenauflösung. Diese Rechenauflösung ist **keine** Genauigkeitsgarantie. Berge, atmosphärische Bedingungen, Beobachterhöhe und Tangentialkontakte nahe Polartag/-nacht sind nicht modelliert.
- Aufgelistet werden Ereignisse innerhalb des gewählten **UTC-Kalendertags**. Das ist nicht automatisch der lokale Kalendertag. „Über Standardhorizont“ ist die Dauer innerhalb genau dieses UTC-Tags. Kein Ereignis wird für einen anderen Tag erfunden.
- Tageskurve und Tagesbahn verwenden 5-Minuten-Abtastung; Analemma einen Punkt je Kalendertag zur gewählten UTC-Minute (365/366 Punkte). Kurven sind lineare Darstellungsapproximationen.
- AE: dieselbe `ae.forward`-Transformation wie Karte/Objekte. Globus: WGS84-Cesium-Koordinaten, Marker/Linien mit 1600 m reinem Darstellungsabstand zur Oberfläche. Columbus: dieselben geografischen Eingaben, native Cesium-Projektion und explizite Datumsgrenzentrennung. Kein neuer Projektionscode, keine zweite Engine.
- Bahnen werden nur bei Änderung von Ansicht, UTC-Tag oder Jahr/UTC-Minute neu gebaut. Bereits vorhandene Shader, Solar-Rastercaches und Zeittimer bleiben unverändert. Ausgeschaltet werden die zusätzlichen Primitives entfernt. Geometrien unterhalb −88° würden in AE getrennt; Sonnenpunkte erreichen diesen Bereich nicht. Beobachter am AE-Südpol werden nicht irreführend platziert.
- Neue Funktionen laufen nach dem Appstart ohne Netz; Kartenbilder und andere Live-Ebenen behalten ihre bisherigen Netzanforderungen. Kein Service Worker und kein neues globales Offlineversprechen.

## Wiederholbare Prüfungen

- `npm test`: 117 bestandene Tests, davon 11 neue Beobachter-/Bahnprüfungen einschließlich Auf-/Untergang, Dämmerung, Pole, ±180°, Azimutrichtung, Zenit und Schaltjahr.
- `npm run build`: erfolgreich; bekannte Cesium-Chunkwarnung.
- `node tests/solar-observer-browser.mjs`: 15 Prüfgruppen: AE-/Cesium-Positionsreferenzen in allen drei Ansichten, Kurven-/Reglerinteraktion, Zeitraffer beim Ansichtswechsel, Polartag/-nacht, Offline, 390×844/320×640/600×390 und Cleanup; keine JavaScript-Fehler.
- Bestehende `tests/solar-browser.mjs` und `tests/browser.mjs` unverändert erneut ausgeführt.
- Gemeinsamer Ebenentest: `AIRTRAFFIC_INTEGRATION=1 HUMAN_INTEGRATION=1 SOLAR_INTEGRATION=1 SOLAR_OBSERVER_INTEGRATION=1 node tests/ocean-browser.mjs`. Verwendet reale vorhandene Raster-/GP-Felder; OpenSky wird aus einer zuvor tatsächlich abgerufenen, unveränderten Live-Aufnahme als kontrollierte Testquelle bereitgestellt, nicht als App-Fallback.
- Protokolle: `tests/solar-observer-run.log`, `rea-map-regression.log`, `rea-solar-regression.log`, `rea-integration.log`; Ergebnisse `solar-observer-results.json` und vorhandene Ergebnisdateien. Keine physische Android-/60-FPS-Garantie.
