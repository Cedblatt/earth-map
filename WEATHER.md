# Wetterebene

## Bedienung und Umfang

Der Knopf **Wetter** öffnet die Steuerung. **Wetter anzeigen** aktiviert den Datenabruf. Es wird jeweils eines von vier Feldern angezeigt: Wind einschließlich animierter Partikel und Geschwindigkeitsfarbe, Temperatur, Niederschlagsrate oder Meeresspiegeldruck mit Isobaren. Das Schließen des Panels schaltet Wetter nicht aus; eine kompakte Legende mit Gültigkeitszeit und Quellenangabe bleibt sichtbar. Der Anzeigeschalter beendet Renderer, Timer und browserseitige Abrufe. Eine bereits serverseitig gestartete NOAA-Anfrage kann zur gemeinsamen Cachebefüllung noch zu Ende laufen.

Wind: UGRD/VGRD bei 10 m, 850, 500 oder 250 hPa. Temperatur: TMP bei 2 m und denselben Druckniveaus. Druck: PRMSL auf Meeresspiegelniveau, nicht Stationsdruck. Niederschlag: momentane PRATE an der Oberfläche, von kg m⁻² s⁻¹ in mm/h umgerechnet; keine akkumulierte Regenmenge und kein Regenradar.

25 Vorhersagezeiten von +0 bis +72 h in 3-h-Schritten. Bei der ersten Aktivierung wird der dem aktuellen Zeitpunkt nächste Vorhersagezeitpunkt gewählt. Vor/zurück, Slider und Wiedergabe sind funktional. Playback wartet auf jedes Feld; das alte Feld bleibt während des Abrufs mit seinem tatsächlichen Zeitstempel sichtbar. Eine fehlgeschlagene Anfrage stoppt Playback. Ein vollständiger neuer Modelllauf wird alle 15 Minuten geprüft. Wetter ist in AE, 3D-Globus und Columbus verfügbar. Die vorhandene Ansichtsumschaltung steuert auch die Wetterprojektion. Die Auswahl bleibt beim Ansichtswechsel erhalten. Kein Persistieren der Wetterbedienung.

## Quelle und Rechte

- NOAA / NCEP GFS, globale pgrb2 **1p00**-Dateien (1°, 360 × 181 Stützpunkte).
- https://nomads.ncep.noaa.gov/pub/data/nccf/com/gfs/prod/
- https://www.nco.ncep.noaa.gov/pmb/products/gfs/
- https://www.weather.gov/disclaimer
- https://www.weather.gov/privacy

Öffentlich verfügbare US-Bundesdaten, kein kostenpflichtiger API-Zugang, keine Registrierung. NOAA wird sichtbar angegeben. Es besteht keine Verfügbarkeits-, Genauigkeits- oder Eignungsgarantie; nicht für sicherheitskritische Navigation, Warnentscheidungen oder lokale Vorhersagen verwenden. Modellfelder sind keine Echtzeitmessungen. Ein 1°-Raster zeigt globale Strömungen, aber keine lokalen Windkanäle/Gewitter oder Straßenniveau-Details. Beim tiefen Zoom wird nur interpoliert, nicht zusätzliche meteorologische Auflösung erfunden. Druckflächen können in hohen Gebirgen unter der Oberfläche liegen und sind dort nicht als reale bodennahe Messung zu interpretieren.

## Datenpipeline

`server/weather.mjs` entdeckt tatsächlich gelistete NOAA-Zyklen, berücksichtigt eine Veröffentlichungsreserve von fünf Stunden und prüft vor Nutzung das Indexfile für +72 h. Wenn der neueste Zyklus noch unvollständig ist, wird ein vorheriger verwendet. Die Angabe ist deshalb ausdrücklich **Modelllauf**, nicht „live“.

Pro Feld wird nur der .idx-Index gelesen. `parseGribIndex` lokalisiert die benötigten Nachrichten; HTTP-Range lädt genau diese Bytebereiche. Eine Antwort ohne HTTP 206 wird abgebrochen, statt unbemerkt die gesamte Modelldatei zu laden. `@mattnucc/gribberish` 1.11 dekodiert serverseitig über ein plattformspezifisches natives Node-Binary (NAPI/Rust). Keine Python-, ecCodes- oder wgrib2-Installation erforderlich. Node 22 verwendet und getestet; bei anderem Zielsystem müssen dessen optionale nativen npm-Pakete mitinstalliert werden. Native Pakete gehören **nicht** in einen Edge-/Browser-Runtime. Der Browser lädt/dekodiert kein GRIB2.

Rasterform, Achsenorientierung, Variable, fehlende Werte, Modell- und Vorhersagezeit werden validiert. JSON enthält bis zu sieben signifikante Stellen (keine Rundung kleiner Regenraten auf Null). Herkunft und drei Zeitangaben werden weitergegeben: runTime (Initialisierung), validTime (Gültigkeit), retrievedAt (Abruf, auch bei Cachetreffer unverändert). Fehlende Werte sind null, nicht Nullwind.

Server: höchstens 36 Cache-Einträge einschließlich Indexdateien; wieder abrufbare Modelldaten nur im begrenzten Prozessspeicher. Neustart leert diesen Beschleunigungscache ohne Benutzerdatenverlust, die Felder werden erneut von NOAA bezogen. Client: höchstens zwölf Felder. Gleiche laufende Anfragen werden geteilt; Upstream-Arbeit erfolgt seriell, maximal acht unterschiedliche wartende Abrufe. Kein Vorladen aller 25 Zeitpunkte oder aller Höhenstufen. Fetch-Zeitlimits 25/30 s. Browser-Abbruch und veraltete Antworten werden behandelt, Fehler mit erneutem Abruf angezeigt. Bei vielen gleichzeitigen Nutzern ist ein gemeinsamer externer Modellcache/Background-Processor sinnvoll; dieser MVP verspricht keine unbegrenzte öffentliche Last.

`WeatherClient` kapselt die Quelle hinter `runs()` und `frame()`; alternative Datenanbieter können das normalisierte `WeatherFrame`-Format bedienen. U/V sind m/s im geografischen Ost-/Nord-Tangentialraum, nicht aus Windrichtung rekonstruiert.

## Projektion und Rendering

`EarthEngine.weatherViewport()` liest in AE die tatsächlichen Cesium-Kamera-/Ebenenschnittpunkte. Der AE-Renderer verwendet weiterhin `ae.forward()` und `ae.inverse()` aus `AzimuthalEquidistant.ts`. In Globus und Columbus liefern `EarthEngine.weatherGeographic()` über Cesium `Camera.pickEllipsoid()` und `weatherScreen()` über `SceneTransforms.worldToWindowCoordinates()` die geografische Zuordnung. Auf dem Globus verwirft ein Ellipsoid-Occluder Partikel an der verdeckten Rückseite. Keine zweite Projektion oder Kartenengine. Bezug ist das WGS84-Ellipsoid, nicht die optionale Geländeoberfläche; perspektivische Abweichungen über hoch aufragendem Terrain sind daher möglich.

Partikel leben geografisch in Lon/Lat. U und V werden bilinear interpoliert, globaler Längengrad-Wrap berücksichtigt. Ein sphärischer Tangential-/Großkreisschritt und Midpoint-Integration vermeiden die 1/cos(phi)-Singularität der üblichen Pol-Advektion. Erst danach werden beide Endpunkte durch die bestehende AE-Projektion beziehungsweise die aktive Cesium-Kamera auf den Bildschirm abgebildet. Unterschiedliche Projektionsverzerrung ergibt sich aus den Endpunkten, nicht aus einer Bildschirm-Windrichtung. Partikel werden am Antipoden-/Polrand, bei fehlenden Daten, unplausibel langen Bildschirmsegmenten, außerhalb des Viewports oder nach Ablauf ihres Lebens erneuert. Exakte Polregionen ab 89,6° werden für Partikel ausgespart. Die Hintergrundfelder decken den offenen AE-Kreis ab; der antipodale Rand bleibt singulär.

Die Partikelgeschwindigkeit ist zur Sichtbarkeit maßstabsabhängig zeitbeschleunigt, keine Echtzeit-Flugzeit. Relative Windgeschwindigkeiten werden nicht auf Einheitsvektoren normiert. Nutzerregler verändert diesen Darstellungszeitfaktor. Dichte ist eine Obergrenze, zusätzlich bildflächenbegrenzt; Globus und Columbus begrenzen die aktiven Partikel wegen zusätzlicher Kamera- und Horizontberechnungen auf 700. Canvas 2D zeichnet einen gebündelten Pfad und ausblendende Spuren, maximal etwa 30 Zeichenupdates/s. Das Cesium-Rendering wird dadurch nicht dauerhaft erzwungen. Bei verstecktem Dokument pausiert Wind; bei `prefers-reduced-motion` wird nur eine statische Darstellung aktualisiert.

Skalarbilder werden in maximal ca. 75.000 Samples und Arbeitspaketen mit ca. 4 ms Budget berechnet. Bilineare Felder und Canvas-Filterung glätten die Darstellung; keine diskreten bunten Modellkästchen. Bei Pan/Zoom wird das bisherige Bild im projizierten Koordinatenraum verschoben/skaliert, während ein neuer Ausschnitt erst nach 140 ms Ruhephase berechnet wird. In Globus/Columbus ist das Raster zusätzlich auf höchstens 22.000 Samples und 180 Pixel Breite begrenzt. Beim Bewegen wird ein nicht mehr passendes Raster ausgeblendet statt falsch planar nachgeführt; nach Kameraruhe erfolgt der Neuaufbau. Native Windspuren warten auf diesen Abschluss. Numerische Toleranzen im Kameramatrixvergleich verhindern Neustarts durch bloßes Gleitkomma-Rauschen. Trails werden bei Kamerabewegung gelöscht, statt falsch ortsfest im Bildschirm zu bleiben. Druckkonturen verwenden Marching-Squares-Intersektionen alle 4 hPa. Mehrdeutige Sattelzellen werden ausgelassen; Linien sind eine geglättete Ansicht des 1°-Modells, kein hochgenaues synoptisches Analyseprodukt.

## Betrieb

Vite-Plugin `weatherPlugin()` bindet `/api/weather/runs` und `/api/weather/frame` sowohl in der Friday-Entwicklung als auch in Vites Build-Vorschau ein. Die Friday-Vorschau bleibt der einzige Entwicklungsserver.

Für produktiven Betrieb wird nach `npm run build` ein Node-Host benötigt; `npm start` startet `server/start.mjs`, liefert `dist/` und dieselben API-Endpunkte aus. Port aus `PORT`, Standard 3000. Keine Wetter-Schlüssel/Umgebungsgeheimnisse erforderlich. Dies ist **kein rein statischer Build**: Wer nur `dist/` auf statisches Hosting kopiert, erhält keine Wetter-API. Ein Node-fähiger Host mit nativen npm-Abhängigkeiten ist notwendig; ein späteres Vercel-/Serverless-Deployment benötigt die entsprechende Node-API-Packaging-Anbindung und wird nicht durch einen erfolgreichen Frontend-Build behauptet.

## Prüfungen

- `npm test`: 46 Tests einschließlich 15 Wettertests für bilineare Interpolation, Datumsgrenze, fehlende Daten, Pole, physikalische Advektion, Einheiten und genaue Ausrichtung nach Pan/Zoom.
- `node tests/weather-data.mjs`: echte NOAA-Daten aller vier Felder, Wind/Temperatur auf allen vier Niveaus, f000 und f072, Zeitstempel, Cache, leichter Niederschlag, fehlerhafte Auswahl und kurzlebiger Produktionsserver-Integrationstest. Kein dauerhaft gestarteter Nebenserver. Ergebnis `tests/weather-data-results.json`.
- `node tests/weather-browser.mjs`: 18 echte Chromium-Prüfgruppen einschließlich farbiger Canvas-Pixel und Windspuren aus tatsächlichen GFS-Vektoren, Overlaywechsel, Druckniveau, Playback, sämtliche Regler, Kameraausrichtung, Ansichtswechsel, Deaktivierung, simuliertem Netzwerkfehler und Wiederholung, Reduced Motion und Mobilpanel. Fehler-Injektion liefert nur einen absichtlichen 502, niemals erfundene Wetterfelder. Ergebnis `tests/weather-results.json`, echte Screenshots `tests/weather-*.png`.
- Erweiterte Browserprüfungen: Farbfeld, Wind und Zoom in Globus/Columbus, transparente Globus-Ecken sowie freie Kartenmitte und getrennte Werkzeuge bei 390×844, 320×640 und 600×390. Echte Screenshots `weather-globe.png`, `weather-columbus.png`, `weather-mobile-*.png`. Alle 18 Gruppen ohne unbehandelte Browserfehler bestanden.
- Laufzeitmessungen bleiben in `weather-results.json`; feste CPU-Zeitgrenze optional mit `PERF_STRICT=1`. Die Standardprüfung garantiert keine FPS: Messungen unter Software-WebGL schwanken stark, einschließlich einzelner hoher Ausreißer. Keine unabhängige visuelle Freigabe behauptet.

## Mobile Oberfläche

Unter 650 px Breite bekommt die Karte einen eigenen Bereich zwischen Suche/Ansichtswahl und unteren Werkzeugen. Offene Panels, Suchergebnisse und Ortsdetails liegen in einem gesonderten unteren Fach (maximal 34 % Bildschirmhöhe); die Karte wird entsprechend verkleinert und Cesium per vorhandenem ResizeObserver angepasst. Panels und Ortsdetails überlagern sich mobil nicht. Geschlossene Wettersteuerung zeigt eine kompakte Legende unterhalb der Karte. Die Kartenmitte bleibt damit bedienbar, statt von schwebenden Panels überdeckt zu sein.
- `node tests/browser.mjs`: bisherige acht Kartenprüfgruppen nach Integration erneut bestanden; Karte, Suche und Kacheldetails bleiben erhalten.
