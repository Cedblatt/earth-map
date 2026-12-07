# Offlinebetrieb und Modellbedienung

## Bedienung

Unter **Modell → Eigene Karte** steht **1 · Beobachter** direkt oben. Breite und Länge lassen sich über Schieberegler oder genaue Zahlenwerte einstellen. **Beobachter auf Karte setzen** aktiviert einen einmaligen Kartenklick; ein anderer Werkzeugbereich oder Schließen bricht diesen Modus ab. Eine bereits aktive Beobachterkamera wird bei Koordinatenänderungen an den neuen Ort versetzt. Blickrichtung und Blickhöhe sind im selben Bereich aufklappbar. Danach folgen **2 · Zeit** und **3 · Ansicht & Navigation**. Weitere Modellfunktionen bleiben vorhanden.

Die zentralen Beobachterkoordinaten und die bisherigen Sonnenwerkzeuge verwenden denselben Zustand. Wetter- und Satellitenzeiten bleiben unabhängig. Keine automatische Standortfreigabe und keine Speicherung persönlicher Positionen.

## Was lokal verfügbar ist

- Eigenes Modell einschließlich Kuppeln, Sonne, Mond, Sterne, Strahlen, Szenen und Beobachterkamera.
- NOAA/Meeus-Sonnenrechnung und Tag/Nacht-Zeitsteuerung.
- **Vollständiges Original**: lokal gebündelte Modell-/Steueransicht von https://adl.place/shanes-fe-model, mit Quellen-/Lizenzhinweis. Kein `/api/original-model` und kein Node-Server mehr für die Anzeige nötig.
- Grobe Natural-Earth-Umrisskarte für AE, Globus und Columbus. Die Auflösung ist ausdrücklich nicht mit Online-Satellitenbildern vergleichbar.
- Bereits lokal gebündelte Länder-/Orts-/GHSL-Stadtdaten und Oberflächencode.

Das Originalpaket enthält Skripte, Styles und benötigte Bilder lokal. Es wird als eigenständiges HTML über `srcDoc` in einen Frame mit `sandbox="allow-scripts allow-popups"` gegeben. `allow-same-origin` bleibt ausgeschlossen. Die CSP des Modelldokuments sperrt Netzwerkzugriffe; Bilder sind eingebettet. Damit funktioniert die Datei auch in einem isolierten Frame ohne eigenen Service-Worker-Zugriff. Ein Hilfs-IMG ohne `src` ist im aktuellen Original normal; die Weltkarte der aktuellen Quellversion wird als Vektorgrafik gezeichnet.

## Webversion: optionaler Download

**Modell → Offline & Downloads → Offlinepaket herunterladen** speichert im Produktionsbuild App, Modell und öffentliche lokale Dateien. Der Bedarf wird vor dem Download angezeigt (zum Implementierungszeitpunkt ca. 18 MB, abhängig vom Build). Fortschritt und Fehler werden angezeigt. Vier parallele Abrufe, maximal drei Versuche je Datei. Ein unvollständiger Download ersetzt nicht vorzeitig eine vorhandene vollständige Offlinekopie. Entfernen ist über denselben Bereich möglich.

Service Worker erfordert HTTPS oder localhost. Eine unverschlüsselte LAN-IP reicht normalerweise nicht. Der Entwicklungsmodus bietet keinen vollständigen Appdownload; die lokale Originalseite und Grundkarte sind dort dennoch verfügbar, solange der Entwicklungsserver läuft.

Browser dürfen Daten bei Speichermangel oder durch Benutzeraktion löschen. Persistenter Speicher wird angefragt, ist aber nicht garantiert. Der Browserdownload ist daher kein uneingeschränktes dauerhaftes Speicherversprechen. Neue Versionen lassen sich über **Offlinepaket aktualisieren** laden; während eine heruntergeladene Version benutzt wird, wird sie bewusst vollständig und konsistent aus dem Cache bedient.

## Android

Die Dateien liegen unter `public/` und gelangen bei einem neuen Produktions-/Android-Build automatisch in dessen lokale Webassets. Im nativen Capacitor-Wrapper ist kein Service Worker oder optionaler Download für diese eingebauten Dateien erforderlich. Bereits installierte APK-Dateien verändern sich durch Änderungen am Quellprojekt nicht. Ein neues Installationspaket ist dafür nötig. Im Rahmen dieser Änderung wurde **keine neue APK gebaut** und kein physisches Android-Gerät geprüft.

Mobile Werkzeuge verwenden eine feste eigene Fläche; Statuszeile, Panels und Kartenfläche liegen getrennt darüber. Geprüfte Browsergrößen: 390×844, 320×640 und 600×390. Kein Nachweis für jede Android-Systemschriftgröße oder jedes WebView-/Gerätemodell.

## Was weiterhin Internet braucht

- Neue Esri/NASA-Satellitenbilder und optionale Höhenreliefs.
- Neue Wetter-, Satellitenbahn-, Ozean-, Flugverkehrs- und Bevölkerungskacheldaten; diese benötigen zusätzlich die dokumentierten Serverrouten, sofern sie über Proxy bezogen werden.
- Neue Nominatim-Ergebnisse.

Der Offline-Downloader speichert keine `/api/`-Antworten, keine Tokens und keine globalen externen Rasterarchive. Vorhandene Layerfunktionen werden nicht entfernt; eine nicht erreichbare Quelle bleibt als solche erkennbar und wird niemals mit erfundenen Messwerten ersetzt. Öffentliche Node-Datencaches früherer Funktionen sind serverseitig und werden nicht automatisch zu einem Offlinearchiv auf dem Smartphone.

## Reproduktion und Tests

- `node tests/prepare-offline-model.mjs`: lädt die konkrete Originalversion samt Ressourcen und erzeugt ein eigenständiges Dokument. Defekte unbenutzte Dekorationsreferenzen des Originals werden als solche protokolliert. Quellen-/Lizenzhinweis bleibt erhalten.
- `node tests/prepare-offline-map.mjs`: erzeugt lokale PNG-Grundkarten aus den bereits vorhandenen Natural-Earth-Ländergeometrien (Public Domain).
- `npm run build`: erzeugt `dist/offline-manifest.json` mit Inhaltsversion, Dateiliste und Größen; reproduzierbar keine Live-API-Daten.
- `tests/model-offline-browser.mjs`: zentrale Koordinaten, Kartenwahl, aktive Kameraaktualisierung, drei Smartphonegrößen und sichtbar gezeichnetes Original bei blockiertem externem Netzwerk.
- `tests/offline-production.mjs`: vollständiger Download im Produktionsserver, neues Browserfenster mit vollständig abgeschaltetem Netzwerk, Appstart, Original-Canvas/Steuerung und drei Offlinekartenansichten. Protokolliert keine JS-Fehler.

Ergebnisse unter `tests/model-offline-results.json` und `tests/offline-production-results.json`. Physische Android-Installation und FPS-Garantien sind nicht Bestandteil der Browserprüfungen.
