# Globaler Flugverkehr

## Bedienung

Ebenen → Flugverkehr → „Flugverkehr anzeigen“. Suche nach Rufzeichen oder ICAO24 in der geladenen globalen Momentaufnahme, Auswahl per Treffer oder Kartenklick. Das Detail zeigt vorhandene Koordinaten, geometrische und barometrische Höhe (m), Bodengeschwindigkeit (km/h), Bodenkurs (°), Vertikalgeschwindigkeit (m/s), Registrierungsstaat und Positionszeit. Keine erfundenen Abflug-/Zielflughäfen, Flugzeugtypen oder Flugnummern. „Flugzeug zentrieren“ funktioniert unabhängig vom Nachführen. „Flugzeug folgen“ zentriert bei einer neuen frischen Positionsmeldung, nicht durch künstliches Fortschreiben. Manuelles Schwenken bleibt möglich; bei der nächsten Meldung wird wieder zentriert. Nachführen ausschalten beendet dies.

Mindest-/Maximalhöhe gelten für verfügbare geometrische Höhe, ersatzweise barometrische Höhe; unbekannte Höhen erfüllen keinen aktiven Höhenfilter. Die Auswahl bleibt trotz Filter sichtbar, solange sie im sichtbaren Kartenausschnitt liegt. Keine Position wird extrapoliert. Grau bedeutet mehr als zwei Minuten alte Positionsmeldung. Mehr als 30 Minuten vor der Quellenmomentaufnahme liegende Positionen werden nicht neu aufgenommen. Nicht mehr gemeldete ausgewählte Flugzeuge bleiben als ausdrücklich alte Auswahl erhalten; Nachführen pausiert bei mehr als zwei Minuten Positionsalter.

## Quelle und Einschränkungen

- OpenSky Network, https://opensky-network.org/api/states/all
- API-Dokumentation: https://openskynetwork.github.io/opensky-api/rest.html
- Nutzungsbedingungen: https://opensky-network.org/about/terms-of-use
- Öffentlich empfangene Zustandsvektoren; regionale ADS-B-/MLAT-Empfangslücken, insbesondere Ozeane. Keine vollständige Radarüberwachung und keine Navigations-/Flugsicherungsanwendung.
- Ein State-Vector enthält den gemeldeten Bodenkurs (true_track), nicht den Rumpf-Kompasskurs. Fehlender Kurs wird als runder Punkt statt eines geratenen Flugzeugs dargestellt.
- Empfangs-/Positionszeit, globale Quellenzeit und Abrufzeit sind getrennt. Neu abgerufen bedeutet nicht automatisch neue Positionsmessung.
- Die technische anonyme Erreichbarkeit ist keine unbegrenzte Lizenz: OpenSky-Bedingungen und Attributionspflicht gelten; kommerzielle Nutzung muss gesondert mit OpenSky geklärt werden. Keine Weiterverteilung historischer Flugarchive implementiert.

### Abrufrhythmus und Kontingente

Zum Implementierungszeitpunkt dokumentiert OpenSky 400 Credits/Tag anonym, 4000 für normale authentifizierte Nutzer, ggf. höhere Kontingente für Mitwirkende. Ein globaler /states/all-Abruf kostet 4 Credits. Dokumentation und die tatsächlich gelieferten Header haben Vorrang.

Anonym mindestens 900 Sekunden (15 Minuten) zwischen Quellanfragen, standardmäßig auch im Browser. Das entspricht höchstens 384 Credits bei 96 Abrufen/24 h. Zusätzlich begrenztes rollierendes Budget von 96 Abrufen. Dies ist ein budgetschonender periodischer Live-Schnappschuss, KEINE sekündliche Echtzeitdarstellung. OAuth mindestens 120 Sekunden und maximal 950 Quellversuche/24 h in dieser Serverinstanz (bis zu 3800 Credits). Wählbar sind je nach Zugang 2/5/15/30/60 Minuten. Eigene manuelle Requests umgehen weder Mindestabstand noch Sperre. Der Server wertet x-rate-limit-remaining und bei HTTP429 x-rate-limit-retry-after-seconds aus. Bei fehlendem Retrywert eine Stunde Pause. HTTP401/403 und Netzfehler bleiben sichtbar. Vorhandene Daten bleiben als alt markiert verfügbar.

Ein Prozess teilt Cache, laufende Anfrage und Kontingentschutz mit allen Browsern. Bei mehreren Node-Instanzen oder anderen Anwendungen derselben IP/desselben Kontos sind Kontingente NICHT global koordiniert. Prozessneustart setzt lokale Zähler zurück; absichtliches Umgehen des Quellenlimits ist nicht zulässig. OpenSkys echte Limits gelten weiter und werden durch Fehler-/Creditheader behandelt. Für hochfrequenten Betrieb oder viele Instanzen ist ein explizit vereinbartes Kontingent samt zentraler Quotierung erforderlich.

## Sichere optionale OAuth-Konfiguration

Anonymer Betrieb benötigt keine Zugangsdaten. Optional einen OpenSky-API-Client im eigenen OpenSky-Konto erstellen. Clientdaten ausschließlich als Serverumgebungsvariablen konfigurieren:

```
OPENSKY_CLIENT_ID=
OPENSKY_CLIENT_SECRET=
```

Alternativ lokal im Projektordner earth-map/.env.local; Vorlage .env.example. Beide Namen haben absichtlich KEIN VITE_-Präfix. .env und .env.local sind gitignoriert. Nicht in Frontendcode, Repository oder Chat eintragen. Der Node-Adapter lädt lokale Umgebungsdateien über Node process.loadEnvFile (Node22+); bereits gesetzte Prozessvariablen haben Vorrang. Ohne diese Node-Funktion Umgebungsvariablen direkt am Host konfigurieren. Nach Konfigurationsänderung verwaltete Vorschau neu starten. Auth-Endpunkt ist der dokumentierte OpenSky-Keycloak-OAuth2-Client-Credentials-Endpunkt. Token bleibt ausschließlich im Node-Speicher; Browserantworten enthalten nur den Zugangsmodus, niemals Token oder Clientsecret.

Beim eigenen Hosting Servervariablen im Host eintragen; lokale .env.local allein konfiguriert den entfernten Host nicht. Node-Produktionsserver npm start und vorhandene Vite-/Preview-API unterstützen denselben Adapter. Statisches Hosting allein unterstützt diese API nicht.

## Architektur und Projektionen

- server/airtraffic.mjs: OpenSky/OAuth, Validierung, Deduplizierung, Cache, Sperrfristen.
- src/airtraffic/data.ts: Zustandsvektoren, Suche/Filter, Alter und Kursgeometrie.
- useAirTraffic.ts: gemeinsamer Zustand, periodische Updates, Tabpause, Requests nur bei aktivierter Ebene; keine Kopien pro Ansicht.
- AirTrafficLayer.tsx: wiederverwendete Cesium-Billboards/Label, Horizon-Culling, Bildschirmzellenausdünnung (30px Desktop/38px mobil), maximal 1600/500 sichtbare Marker. Ausgedünnte Flugzeuge bleiben durchsuchbar. Auswahl wird zuerst gezeichnet.
- AirTrafficControls.tsx / airtraffic.css: Integration im bisherigen Ebenenpanel. Keine zusätzliche Toolbar oder mobile schwebende Legende.
- EarthEngine: eigener Auswahlhook mit Priorität vor Ortsauswahl; Positions- und Followadapter. Andere Ebenen bleiben unverändert.

AE verwendet exakt bestehendes ae.forward mit Nordpolzentrum und zeigt den Untersatelliten-analogen Bodenpunkt des Flugzeugs auf der Karte, mit kleinem Darstellungsabstand. Exakter südlicher Antipodenrand wird ausgelassen. Globus verwendet WGS84 und verfügbare geometrische Höhe; fallback barometrische Höhe ist KEINE garantierte ellipsoidische Höhe. Columbus ist die tatsächliche native Cesium Columbus View und zeigt die Oberflächenprojektion auf 1200m Darstellungsabstand (keine Höhenaussage).

Symbolrotation wird aus aktuellem geografischem Punkt und einem 5km entlang des gemeldeten Bodenkurses versetzten Hilfspunkt über die bestehende Projektion und Cesium SceneTransforms.worldToWindowCoordinates bestimmt. Damit berücksichtigt sie AE-Verzerrung und Globusperspektive statt den Kurswinkel unverändert auf den Bildschirm zu setzen. An nativen Datumsgrenzensprüngen/unsichtbarem Hilfspunkt wird keine falsche Richtung gezeichnet. Nicht sichtbare Globusrückseite wird mittels EllipsoidalOccluder ausgeblendet. Keine Spur über Datumsgrenzen, da keine künstlichen Flugrouten erzeugt werden.

Kursupdates bei Navigation maximal etwa alle160ms plus abschließende Aktualisierung bei Camera.moveEnd. Außerhalb von Navigation/Updates keine Daueranimationsschleife; alle30s ein angeforderter Frame zur Altersfarbe. Ausgeschaltet Kollektionen/Listener/Timer entfernt, keine neuen API-Anfragen. Bereits vom Server gestarteter geteilter Abruf kann fertiglaufen. Flugverkehrszeit unabhängig von Solar-, Wetter- und Satellitensimulation.

## Offline und Datenschutz

Nur eine aktuelle öffentliche OpenSky-Momentaufnahme im Node-Arbeitsspeicher; keine Datenbank, keine Benutzerdatenpersistenz, kein Service Worker, kein Flugarchiv. Während einer Netzwerkstörung vorhandene Momentaufnahme alt markiert weiter nutzbar. Nach Node-Neustart oder für neue Messungen Internet nötig. Cache ist bewusst nicht auf Festplatte als Livequelle gespeichert.

## Prüfungen

- src/airtraffic/data.test.ts: 11 numerische Tests zu Validierung, fehlenden Werten, realem Stateformat, Filtern/Suche, Nord/Ost-Kurs, Datumsgrenze, Polnähe, Billboard-Vorzeichen und Datenalter.
- tests/airtraffic-data.mjs: 7 Serverprüfgruppen: Cache/Dedupe, Refreshgrenze, HTTP429, Quellausfall mit Datenerhalt, ungültige Daten, OAuth-Vertraulichkeit/Tokenwiederverwendung und echter OpenSky-Abruf über Node-Produktionsroute. Kontrollierte Fehler-/OAuthantworten nur im Test; ein echtes OAuthkonto wurde nicht bereitgestellt und daher nicht live getestet.
- tests/airtraffic-browser.mjs: echte zuvor über den Datenadapter abgerufene unveränderte OpenSky-Momentaufnahme, alle3Ansichten, WGS84-/AE-Koordinaten, unabhängiger AE-Bildschirmkurs, Suche/Auswahl/Kartenklick, Filter, Limitzustand, Smartphone390/320/Querformat, deaktivierter Lifecycle. Zwei zeitlich getrennt tatsächlich abgerufene Momentaufnahmen prüfen Markerupdate und Nachführen; nur Browserzeit und Freigabezeit des Testproxys werden kontrolliert, nicht Flugkoordinaten.
- Rohantworten unter tests/airtraffic-live*.json sind ausschließlich lokal erzeugte Prüfartefakte, keine App-Fallbackquelle und werden nicht ins Repository aufgenommen. Vor erneutem Browserlauf aktuelle echte Aufnahmen erzeugen; keine Live-Kontingente durch häufige Testwiederholung verbrauchen.
- Software-WebGL-Browsertests sind keine Garantie für native Android-Geräte oder60FPS.

### Abschließender Prüfstand
106 Modultests bestanden; 17 Flugverkehr-Browserprüfgruppen und 7 Serverprüfgruppen bestanden. Gemeinsamer Ebenenlauf 25 Prüfgruppen mit Flugverkehr, Bevölkerung/Nachtlicht, Solar, Wetter, Satelliten und beiden Ozeanebenen erfolgreich. Vorhandene browser.mjs (10), satellites-browser.mjs (19), human-browser.mjs (17), weather-browser.mjs (18) und solar-browser.mjs (20) erneut bestanden. Ergebnisdateien und airtraffic-*-regression.log dokumentieren die Läufe. Build erfolgreich mit bekannter Cesium-Chunkwarnung; Browserbundle enthält weder OPENSKY_CLIENT_ID/SECRET noch OAuth-Endpunkt. Separate OpenSky-Terms-/FAQ-Seiten beim abschließenden Direktabruf HTTP403; API-Dokumentation und echte Stateabrufe erreichbar. Deshalb keine vollständige Lizenzfreigabe oder uneingeschränkte kommerzielle Nutzbarkeit behauptet.

## Prüfung von Start- und Zielflughäfen

Entscheidung: vorerst keine Integration, da die geprüften frei erreichbaren Quellen keinen verlässlich datierten Bezug zum aktuell dargestellten Flug nachweisen. Anwendungscode und Bedienung bleiben unverändert.

- OpenSky-Dokumentation https://openskynetwork.github.io/opensky-api/rest.html: Flights by Aircraft wird nachts verarbeitet und enthält nur Flüge vom Vortag oder früher. Damit keine gesicherte Start-/Zielauskunft laufender Flüge. Der experimentelle Track-Endpunkt liefert Wege, aber keine verlässliche geplante Destination.
- adsbdb: vier einzelne Rufzeichen erfolgreich abgefragt (DLH400, UAL1211, DLH431, DLH510). Antworten enthalten Start-/Zielflughafen, jedoch keinen Flugtag oder Aktualitätszeitpunkt der Zuordnung. Stichproben belegen Erreichbarkeit, nicht aktuelle Flugrichtigkeit oder globale Abdeckung. README https://github.com/mrjackwills/adsbdb nennt zudem ausdrückliche Beschränkungen für Kopieren, Veröffentlichen und Datenbankübernahme der Routendaten; die MIT-Softwarelizenz ist keine pauschale Freigabe dieser Daten.
- adsb.lol: /api/0/route/DLH400 erfolgreich, ebenfalls Rufzeichenroute ohne belegten aktuellen Flugtag. Daraus keine unabhängige bestätigte Live-Flugplanauskunft ableitbar; Herkunft und Nutzungsfreigabe nicht abschließend verifiziert.

Eine spätere Integration sollte eine ausdrücklich nutzbare Flugplandatenquelle mit datiertem Flugbezug verwenden. Keine Zielschätzung aus Kurs, nächstem Flughafen oder früherem Flug desselben Flugzeugs implementiert.
