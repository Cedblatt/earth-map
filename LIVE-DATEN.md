# Live-Daten: Server bereitstellen und Adresse einbauen

Die APK und die Web-App sind statische Oberflächen. Wetter, Temperatur, Ozean,
Flugverkehr, Satelliten und Bevölkerungsraster kommen von Diensten, die entweder
Zugangsdaten benötigen, CORS blockieren oder zu groß für einen direkten
WebView-Abruf sind. Deshalb läuft dafür ein schlanker Node-Server
(`server/start.mjs`) mit Cache.

Damit Nutzer der APK **nichts einstellen müssen**, wird die Serveradresse beim
Bauen fest eingebaut (`VITE_API_BASE`). Die App liest sie über
`src/network/api.ts` und lädt alle Live-Ebenen automatisch von dort.

## 1. Server öffentlich bereitstellen

Wichtig für jeden Anbieter:

- Node 22 oder neuer (der `Dockerfile` erledigt das)
- öffentliche **HTTPS**-Adresse (Android erlaubt sonst keine zuverlässigen Abrufe)
- 1 GB RAM empfohlen; 512 MB funktionieren, sind beim GRIB-Parsing aber knapp
- ein einzelner Instanz-Container; die Caches liegen lokal auf der Platte
- optional `OPENSKY_CLIENT_ID` und `OPENSKY_CLIENT_SECRET` für stabile
  Flugverkehrsdaten (ohne Zugang gelten die strengen OpenSky-Gastlimits)

Der Container liest `PORT` automatisch und lauscht auf `0.0.0.0`. Ein
persistentes Volume auf `/app/.cache` ist optional, aber empfohlen: Ohne Volume
werden Ozean-, Raster- und Originalmodell-Cache nach jedem Deploy neu geladen.
Der Server funktioniert auch mit einem schreibgeschützten Dateisystem.

### Variante A: Render (bereits eingerichtet)

Der Dienst läuft unter **https://earth-map.onrender.com**, Region Frankfurt,
Plan `free`, Health-Check `/api/health`. `render.yaml` beschreibt denselben
Dienst als Blueprint.

Der kostenlose Plan bietet 512 MB RAM und schläft nach 15 Minuten ohne Zugriff
ein (erster Aufruf danach braucht etwa eine Minute). Für dauerhaft schnelle
Antworten lässt sich der Dienst im Dashboard auf einen bezahlten Plan
umstellen; dafür muss dort eine Zahlungsmethode hinterlegt sein.

1. Projekt liegt unter https://github.com/Cedblatt/earth-map (öffentlich, damit
   Render ohne zusätzliche GitHub-App bauen kann).
2. Ein Push auf `main` löst nur mit installierter Render-GitHub-App automatisch
   einen Deploy aus. Ohne App im Dashboard *Manual Deploy → Deploy latest
   commit* wählen.
3. `OPENSKY_CLIENT_ID` und `OPENSKY_CLIENT_SECRET` können im Dashboard unter
   *Environment* eingetragen werden (oder leer bleiben).

### Variante B: Fly.io (ohne Git-Repository)

```powershell
# flyctl installieren, falls nötig
iwr https://fly.io/install.ps1 -useb | iex

flyctl auth login
```

Danach in `fly.toml` den App-Namen `earth-map-live` auf einen global freien
Namen ändern und deployen:

```powershell
flyctl apps create earth-map-DEIN-NAME
flyctl volumes create earth_map_cache --size 1 --region fra
flyctl secrets set OPENSKY_CLIENT_ID=... OPENSKY_CLIENT_SECRET=...
flyctl deploy
```

Der Volume-Name muss zum Eintrag `earth_map_cache` in `fly.toml` passen.

### Variante C: Railway

```powershell
npm install -g @railway/cli
railway login
railway init
railway up
```

`railway.json` verwendet den vorhandenen `Dockerfile` und den Health-Check
`/api/health`. Im Railway-Dashboard anschließend:

- ein Volume mit Mount-Pfad `/app/.cache` anlegen
- `OPENSKY_CLIENT_ID` und `OPENSKY_CLIENT_SECRET` als Variablen setzen
- sicherstellen, dass die Instanz mindestens 1 GB RAM hat

### Variante D: eigener VPS oder Docker

```powershell
docker build -t earth-map-live .
docker run -p 3000:3000 -e OPENSKY_CLIENT_ID=... -e OPENSKY_CLIENT_SECRET=... earth-map-live
```

## 2. Adresse prüfen

Nach dem Deploy muss die Health-Adresse ungefähr Folgendes liefern:

```text
https://deine-adresse.example/api/health
{"ok":true,"service":"earth-map","time":"..."}
```

Erst wenn das funktioniert, ist der Server bereit für App und APK.

## 3. APK mit eingebauter Adresse bauen

```powershell
$env:API_BASE='https://deine-adresse.example'
npm run apk
```

Das Skript macht alles in einem Schritt:

1. `npm run build` mit `VITE_API_BASE`
2. prüft, ob die Adresse wirklich im gebauten App-Bundle steht
3. Capacitor-Sync nach `android-test/android`
4. Gradle `assembleDebug`
5. Kopie als `Weltkarte.apk` im Projektordner

Die fertige APK lädt danach Wetter/Temperatur und die übrigen Live-Ebenen ohne
jede Eingabe. Wer die APK installiert, muss weder eine Serveradresse noch einen
Schlüssel eintragen. In der App steht unter „Live-Daten & Server“ dann
„Diese APK ist bereits auf … voreingestellt“ statt einer Warnung.

## 4. Web-App auf dem Server

Wird die vom Node-Server ausgelieferte Adresse direkt im Browser geöffnet,
braucht nichts eingestellt zu werden: App und API liegen auf derselben Origin.
Nur bei getrenntem Frontend und API trägt man die Serveradresse in der App unter
„Live-Daten & Server“ ein. Der Server erlaubt CORS bereits für alle Antworten.

## 5. Was ohne Server weiterhin lokal funktioniert

Grundkarte, Grenzen, Städte, Sonne/Mond, Tag/Nacht, Modell, Himmelskugel und
Offline-Paket bleiben unabhängig vom Server nutzbar. Nur die Live-Ebenen brauchen
die eingebaute Adresse.

## 6. Alternative für Tests im WLAN

Für Entwicklung reicht weiterhin:

```powershell
npm start
```

Die angezeigte WLAN-Adresse kann in der App unter „Live-Daten & Server“
eingetragen werden. Für eine weitergegebene APK ist die eingebaute
`API_BASE`-Adresse die saubere Lösung, weil Endnutzer nichts konfigurieren.

## 7. Prüfliste nach dem Deploy

- `/api/health` antwortet mit `ok: true`
- Wetterebene lädt einen GFS-Lauf und mehrere Stunden
- Ozean-Ebene lädt Strömung oder SST
- Satelliten-Ebene lädt eine Gruppe
- Flugverkehr zeigt Daten; mit OpenSky-Zugang steht `authenticated: true`
- Bevölkerungsraster lädt Kacheln
- APK startet ohne Server-Eingabe und lädt Live-Ebenen
