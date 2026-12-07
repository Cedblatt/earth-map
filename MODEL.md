# Nativer interaktiver Modellmodus

## Zugang und Bedienung

**Modell** in der Werkzeugleiste öffnet den Modus und aktiviert die native Modellgeometrie im vorhandenen Cesium-Viewer. Es ist kein iframe nötig. Alle Regler unter **Eigene Karte → Natives Vergleichsmodell** wirken auf dieselbe Kartenfläche.

- AE-Neigung, Drehung, Schräg-/Draufsicht, Ziehen, Wheel-Zoom und Shift+Drag.
- Jahres-/Tageszeitregler, Jahreszeiten, UTC-Datum, Vor-/Rücklauf und vorhandene Sonnenwerkzeuge.
- Kuppelradius und -höhe, Erd-/Kuppelgitter, lokale Himmelskugel mit eigenem Radius.
- Modellsonne und Modellmond; Sonnen-/Mondbahnen in Kuppel und Himmelskugel; grafische Mondphase und numerische Modellwinkel am Beobachter.
- Schematisches Sternraster und Sternbreitenkreise, Einzelstern mit Deklination/Länge.
- Gerade Sichtstrahlen und konstruierte gebogene Kuppelstrahlen, Krümmungsparameter, Sonne/Mond/Sterne als Quellen, Beobachter oder mehrere Kartenorte als Ziele, viele/wenige Strahlen.
- Beobachterkamera mit Azimut/Höhenwinkel; **Weltansicht** stellt Kamera und Zoom wieder her. Diese Kamera ist sinnvoll auf der AE-Ebene und wird außerhalb AE nicht angewendet.
- 42 gesicherte Original-Demonstrationszustände aus Einführung, Sonnen-/Mondausrichtung, Äquinoktium, Tag/Nacht, Pole und Sterne. Auswahl, vorige/nächste Szene und automatische Folge mit regelbarer Dauer; Tabpause und Cleanup.
- **Modellgeometrie anzeigen** entfernt bei Abschaltung die Cesium-Kollektionen vollständig. Panel schließen lässt die gewählte Ebene bestehen, wie bei den anderen Ebenen.

Die Modellzeit ist dieselbe lokale Solarzeit wie die bestehenden Sonnenwerkzeuge. Wetter- und Satellitenzeiten bleiben unabhängig. Die numerischen Voreinstellungen stammen aus den vorliegenden REA-Belegen der exakten Seite, keine Demonstrationskoordinaten werden als echte Messdaten ausgegeben.

## Wissenschaftliche Abgrenzung

Die Originalanwendung verwendet kreisförmige Sonne/Mond-Näherungen, eine frei parametrierbare Kuppel und konstruierte Bézierstrahlen. Das ist ein **schematisches Vergleichsmodell**, kein physikalisch belegtes Weltmodell. Die Oberfläche kennzeichnet das ausdrücklich.

Die bestehende NOAA/Meeus-Beleuchtung und Beobachter-Sonnenrechnung bleiben unverändert wissenschaftlich berechnet. Sie können von den schematischen Modellkörpern abweichen. Die Modell-Mondphase ist aus dem Winkel der beiden Modellrichtungen abgeleitet, keine genaue Mondansicht. Die Szenengruppe Sonnen-/Mondausrichtung ersetzt keine genaue Finsternisberechnung. Keine unwissenschaftlichen Originalerklärungen werden übernommen.

## Quellengeprüfte Formeln

Reimplementiert nach `research/rea/target/inline-0.js` der exakten Zielseite `https://adl.place/shanes-fe-model`:
- Bezugsepoche 2017-01-01 UTC; sidereale Rotation 23.93447 h, Sonnenphase bei 78.5 Tagen, Sonnenperiode 365.256363004 d, Neigung 23.44°.
- Mondphase bei 0.48 d, Periode 27.321661 d, Neigung 5.145°, rückläufiger Knoten mit −6798.383 d.
- Geografischer Kuppelpunkt: bestehende AE-Projektion, Höhe `H * sqrt(1 - (r / (DomeSize * DISC_RADIUS))²)`. Ungültige Kappenbereiche bei kleinen Radien bleiben leer.
- Lokaler Horizont über Ost/Nord/Zenit-Skalarprodukte. Kubische Strahlen verlassen den Beobachter in berechneter Blickrichtung und enden am Kuppelpunkt; Kontrolllänge proportional Entfernung und Krümmungsregler.
- Original verwendet synthetische Sterne; hier ausdrücklich als Raster, nicht als beobachteter Sternkatalog beschriftet.

Kein Originalskript wird ausgeführt. Native Implementierung benötigt keine neue npm-Abhängigkeit, externe Datenquelle oder Benutzerpersistenz.

## Ansichten und Rendering

AE zeigt räumliche Modellgeometrie über derselben Karte. Globus und Columbus nutzen dieselben geografisch aus den AE-Modellpunkten abgeleiteten Positionen, mit schematischen Höhen. Eine flache Kuppel kann nicht dieselbe geometrische Bedeutung auf einem Globus haben; diese Übertragung wird in der Bedienung benannt. Ungültige Punkte und Columbus-Datumsgrenzensprünge werden getrennt, nicht quer verbunden. Die exakte Antipodenumgebung wird in nativen Ansichten ausgelassen.

`NativeModelLayer` verwendet wiederverwendete `PolylineCollection`-/`PointPrimitiveCollection`-Objekte und keine eigene Render-Schleife. Aktualisierung nur bei Zustands-/Solarzeitänderung. Modelldaten bleiben bei Panel-/Ansichtswechseln im Appzustand. Stern-/Strahlenzahlen sind begrenzt. Keine garantierte 60-FPS-/physische Android-Zusage.

Perspektivische AE-Raster verwenden `weatherViewport` mit `perspective-ae` und die echten Ebenensichtstrahlen. Planare Draufsicht behält die schnelle AE-Nachführung. Kachelauswahl nutzt Kamera-Footprint auf der Ebene; bei Horizontüberschreitung konservative Weltgrenzen.

## Original als optionaler Quellenvergleich

**Vollständiges Original** lädt über `server/original-model.mjs` ausschließlich den Modell-/Steuerblock der exakten Seite, ohne Begleitaufsätze. Quellen-/Lizenzhinweis bleiben erhalten. Der Frame ist durch iframe-Sandbox und CSP ohne allow-same-origin vom Appzustand isoliert. Originalskripte und Stile werden weiterhin vom Anbieter geladen; der Adapter hält das HTML eine Stunde im Speicher und prüft die Struktur. Sie ist nicht mehr Voraussetzung für die nativen Funktionen. Originalzeit und Modellannahmen bleiben unabhängig, sie benötigt Netz und Verfügbarkeit/Einbettungsfreigabe des Anbieters; ihr Code wird nicht als eigene Implementierung ausgegeben. Keine vollständige visuelle 1:1-Kopie: animierte Original-Begleittexte, Pfeilkommentare und pixelidentische Kamera-/Szenenübergänge sind nicht übernommen. Stattdessen direkte deutsche Regler, Parameterzustände und Szenenfolge. Offline läuft das native Modell nach dem Appstart vollständig lokal; ungecachte Kartenbilder brauchen weiterhin Netz.

## Dateien und Tests

- `modelMath.ts`, `modelMath.test.ts`: Formeln und Referenztests.
- `modelScenes.json`: numerische REA-Szenenzustände ohne Original-Behauptungstexte.
- `NativeModelLayer.tsx`, `NativeModelControls.tsx`: native Darstellung/Bedienung.
- `ModelPanel.tsx`, `model.css`, App-/Engine-Anbindung.
- `tests/native-model-browser.mjs`: eigene native Tests, keine iframe-Abhängigkeit; Ergebnisdatei `native-model-results.json`.
- `NATIVE_MODEL_INTEGRATION=1` im vorhandenen `tests/ocean-browser.mjs`: gemeinsamer Ebenenbetrieb; weitere Flags schalten bisherige wissenschaftliche Ebenen dazu.

Die Ergebnisse der tatsächlich ausgeführten finalen Prüfungen werden in den zugehörigen `tests/native-model-*.log` und Ergebnisdateien festgehalten.


## Vereinfachte Bedienung
Ansicht und UTC-Zeit sind direkt erreichbar, einschließlich ±1 Stunde, Jetzt und Wiedergabe. Sechs Themenkacheln laden die vorhandenen Szenen. Sichtbare Elemente, Kuppel-/Strahlenparameter, Beobachterperspektive, Szenenfolge und wissenschaftlicher Sonnenvergleich sind separat aufklappbar. Keine Modellfunktion wurde entfernt. Bewusst kein Quiz aus unbelegten Originalaussagen.

Verifikation dieser Überarbeitung: 128 Modultests, Produktionsbuild, 15 Modell-Browserprüfgruppen und 23 native Modell-Browserprüfgruppen bestanden, jeweils ohne JS-Fehler. Original-Canvas mit 18 Eingaben sowie Abwesenheit der Begleitaufsätze nachgewiesen. `tests/original-model-data.mjs` prüft Extraktion, Fehler bei geändertem DOM, Produktionsroute, Cache und Sandbox. Keine physische Android- oder unabhängige visuelle Freigabe.

## Sichtbarkeit und Originalinitialisierung
- Start ohne Sonnen-/Mondbahnen, große Kuppel und Erdgitter; persönliche Himmelskuppel hervorgehoben. Direkte Schalter unter Anzeigen, Nur Himmelskuppel, Alle Bahnen & Strahlen aus und Himmelskuppel ansehen.
- Modellstart aktiviert keine zusätzliche wissenschaftliche Tagesbahn mehr.
- Originalskripte werden serverseitig vorgeladen und unverändert eingesetzt. Frame meldet Bereitschaft erst nach gezeichnetem Canvasinhalt. Ladefehler mit erneutem Versuch sichtbar; Sandbox bleibt ohne allow-same-origin.
- Verifiziert: 128 Modultests, Modell-/native Browserprüfungen inklusive direkter Bahnschalter und Fehler/Wiederherstellung, Originalproduktionsroute, Kartenregression und Produktionsbuild bestanden.

## Reparatur von Beobachter, Themen und Originalzugang
- Beobachterkamera: horizontales Ziehen dreht den Azimut, vertikales Ziehen die Blickhöhe; Mausrad/Pinch ändern den Blickwinkel. Weltansicht beendet den Modus und stellt das normale Sichtfeld wieder her.
- Themen öffnen charakteristische statt identischer Intro-Szenen. Aktiver Schritt und Weiter/Zurück sind direkt sichtbar; erneuter Themenklick schaltet innerhalb der Gruppe weiter.
- Originaladapter unterstützt alte und aktuelle Quellstruktur (App-Anker/DomeDemoTabs), lädt Skripte parallel mit gemeinsamem 18s-Limit und hält die letzte erfolgreiche HTML-Seite in .cache/original-model/model-v2.html. ORIGINAL_MODEL_CACHE_DIR optional. Nur öffentliche Inhalte, keine Benutzerdaten. Externe Bilder benötigen weiterhin Netz.
- Frame wird nicht mehr unsichtbar auf eine potenziell gesperrte Canvas-Pixelrücklesung wartend gehalten. Bereitschaft berücksichtigt Regler; bei SecurityError wird erfolgreiches Zeichnen geprüft. Fehler/Retry und Originalzugang bleiben erreichbar.
- Verifikation: 128 Modultests, 26 native Browsergruppen, 17 Modell-/Originalgruppen und 10 Kartengruppen ohne JS-Fehler; Produktionsroute, beide HTML-Strukturen und Diskcache-Neustart bei Quellausfall geprüft; Produktionsbuild erfolgreich.


## Zentrale Beobachtersteuerung und Offlinepaket
Beobachterposition, präzise Koordinaten und Kartenwahl stehen direkt oben im Modellpanel, Blickrichtung/Blickhöhe im selben Bereich. Zeit und Kartenansicht folgen geordnet. Das Original ist nun lokal als isoliertes, eigenständiges Dokument enthalten; es benötigt für die Darstellung keine Node-Route. Offline-Download im Produktionsbrowser und APK-Unterschiede siehe [OFFLINE.md](OFFLINE.md). Bereits installierte APKs müssen separat aktualisiert werden.

## Übersichtliche Steuerung und lokales Original
- Modell: Standort & Perspektive (eine zentrale Koordinaten-/Blicksteuerung), Zeit & Bewegung, Kartenansicht und Himmel & Bahnen. Sterne, persönliche Himmelskuppel sowie Sonnen-/Mondbahn direkt; zusätzliche Gitter/Strahlen, Szenenbibliothek und Messwerte eingeklappt. Alle bisherigen Regler bleiben verfügbar, doppelte Beobachtersteuerung entfernt. Offlineverwaltung am Ende.
- Das lokale Original enthält jetzt ebenfalls den Sandbox-History-Schutz. Seine URL-Aktualisierungen verursachen keine SecurityError mehr. Kein externer Weiterleitungs-/Ausweichlink in der Modelloberfläche; fremde Navigation bleibt blockiert. Generatorskript erhält den Schutz reproduzierbar.
- Bereits installierte APKs enthalten diese Änderungen nicht automatisch. In diesem Auftrag wurde keine neue APK erstellt oder auf einem physischen Android-Gerät geprüft.

## Zentrale Navigation und explizite Modellsichtbarkeit
Modellpanel öffnen aktiviert keine Geometrie mehr automatisch. Der zentrale Schalter Modell auf der Karte anzeigen entfernt beim Ausschalten die native Modellschicht und verlässt die Beobachterkamera; andere Datenebenen bleiben erhalten. Standort/Blick/Zeit/Karte sind direkte Navigationsreiter. Gerade und gebogene Beobachterstrahlen sind standardmäßig aus. Original-HTML wird über Vite raw direkt im App-Bundle ausgeliefert, ohne separaten Dateiaufruf. Ein Startmonitor prüft echte Bildfarben, passt die Zeichenfläche an und übermittelt konkrete Fehler; die Sandbox bleibt allow-scripts ohne same-origin.
Verifiziert: tests/model-navigation-browser.mjs acht Prüfgruppen ohne JS-Fehler inkl. Mobilgrößen und Original mit gesperrtem externen Netzwerk/gesperrtem separatem HTML-Abruf; tests/offline-production.mjs acht Gruppen; tests/browser.mjs zehn Gruppen; 144 Modultests und Produktionsbuild erfolgreich. Kein physischer Androidtest und keine neue APK in diesem Auftrag.
