# Wiederherstellung aus der Android-APK

## Ergebnis
- Die angehängte APK `1795951106859-Weltkarte-Test.apk` wurde in `apk-webroot-recovered/public/` vollständig extrahiert: 367 Webdateien, inklusive App-/Cesium-Bundles, Workers, Offlinekarte und lokalem Originalmodell. SHA-256-Vergleich zwischen APK-Extraktion und Sicherung war erfolgreich.
- `rea-agents analyze-javascript-application` wurde auf die APK-Assets ausgeführt. Sourcemaps waren nicht vorhanden; die gebündelte JavaScriptdatei wurde zunächst wegen Parser-/Speichergrenzen ausgelassen.
- `rea-agents recover-javascript-sources` bestätigte, dass für den REA-Recovery-Adapter Linux x64/Wakaru erforderlich ist. Der Adapter war auf Windows ohne WSL nicht direkt ausführbar.
- Die offizielle Wakaru-CLI (`@wakaru/cli@1.14.0`) wurde daraufhin separat auf `index-D1gcCgtR.js` angewandt. Ergebnis: 10 syntaktisch gültige, provenance-markierte JavaScriptmodule; Bundle-Einstieg nach JSX-Transformation erfolgreich baubar.
- Der rekonstruiert-transpilierte React-Einstieg rendert noch leer und wird nicht als fertige Quellwiederherstellung ausgegeben.
- Das unveränderte APK-Webroot läuft über einen separaten Vite-Host als App: UI, AE-/Globus-/Columbus-Auswahl und Cesium-Canvas sichtbar; null JavaScriptfehler und keine fehlgeschlagenen lokalen Ressourcen im Browser-Smoke-Test.

## Verifizierung
`apk-webroot-recovered` ist eine lauffähige Kopie der APK-Webdateien. Sie ist kein wiederhergestellter TypeScript-Quellbaum. Der normale Quellbuild im Projekt-Root bleibt wegen fehlender/inkonsistenter Module in `src/` fehlerhaft.

## Grenzen
- Minifizierter APK-Code enthält keine ursprünglichen TS/TSX-Strukturen, Typen oder Kommentare. Wakaru liefert abgeleitete JavaScript-Rekonstruktion, nicht Originalquellen.
- Die REA-Analyse liefert Evidence über die Bundle-Struktur, keine Garantie für funktionell identische, editierbare Quellmodule.
- Live-API-Dienste sind weiterhin an das Backend gebunden; die APK-Webdateien selbst liefern keinen Node-Server.
- Kein vorhandener APK-Build wurde überschrieben.
