import { GribMessage, parseGribIndex } from '@mattnucc/gribberish';
const ROOT = 'https://nomads.ncep.noaa.gov/pub/data/nccf/com/gfs/prod/';
const cache = new Map(), pending = new Map();
let inventory, serial = Promise.resolve();
const HOURS = Array.from({ length: 25 }, (_, i) => i * 3);
async function text(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(25000) });
  if (!r.ok) throw Error(`NOAA antwortet mit HTTP ${r.status}`);
  return r.text();
}
function remember(key, value) {
  cache.delete(key); cache.set(key, value);
  while (cache.size > 36) cache.delete(cache.keys().next().value);
  return value;
}
export function runISO(run) { return `${run.slice(0,4)}-${run.slice(4,6)}-${run.slice(6,8)}T${run.slice(8,10)}:00:00.000Z`; }
function fileURL(run, hour) {
  return `${ROOT}gfs.${run.slice(0,8)}/${run.slice(8)}/atmos/gfs.t${run.slice(8)}z.pgrb2.1p00.f${String(hour).padStart(3,'0')}`;
}
export async function getRuns() {
  if (inventory && Date.now() - inventory.checked < 15 * 60000) return inventory.value;
  const listing = await text(ROOT);
  const dates = [...new Set([...listing.matchAll(/href="gfs\.(\d{8})\//g)].map(m => m[1]))].sort().reverse().slice(0, 2);
  const runs = [];
  for (const day of dates) {
    const page = await text(`${ROOT}gfs.${day}/`);
    for (const m of page.matchAll(/href="(00|06|12|18)\//g)) runs.push(day + m[1]);
  }
  const cutoff = Date.now() - 5 * 3600000;
  const candidates = [...new Set(runs)].sort().reverse().filter(run => Date.parse(runISO(run)) <= cutoff);
  for (const run of candidates) {
    try {
      await text(fileURL(run, 72) + '.idx');
      const value = { run, runTime: runISO(run), hours: HOURS, source: 'NOAA / NCEP GFS · 1°', checkedAt: new Date().toISOString() };
      inventory = { checked: Date.now(), value }; return value;
    } catch { /* Try previous complete cycle. */ }
  }
  throw Error('Kein vollständiger GFS-Modelllauf bei NOAA erreichbar.');
}
function fieldsFor(layer, level) {
  if (layer === 'wind') return [['u','UGRD',level === 'surface' ? '10 m above ground' : `${level} mb`],['v','VGRD',level === 'surface' ? '10 m above ground' : `${level} mb`]];
  if (layer === 'temperature') return [['value','TMP',level === 'surface' ? '2 m above ground' : `${level} mb`]];
  if (layer === 'precipitation') return [['value','PRATE','surface']];
  return [['value','PRMSL','mean sea level']];
}
export async function getFrame(run, hour, layer, level) {
  if (!/^\d{8}(00|06|12|18)$/.test(run) || !Number.isFinite(Date.parse(runISO(run))) || !HOURS.includes(hour) || !['wind','temperature','precipitation','pressure'].includes(layer) || !['surface','850','500','250'].includes(level)) throw Error('Ungültige Wetterauswahl.');
  const effectiveLevel = ['pressure','precipitation'].includes(layer) ? 'surface' : level;
  const key = `${run}/${hour}/${layer}/${effectiveLevel}`;
  if (cache.has(key)) return cache.get(key);
  if (pending.has(key)) return pending.get(key);
  if (pending.size >= 8) throw Error('Zu viele Wetterabrufe. Bitte den laufenden Abruf abwarten.');
  const work = async () => {
    if (cache.has(key)) return cache.get(key);
    const url = fileURL(run, hour), indexKey = `${run}/${hour}/index`;
    const entries = cache.get(indexKey) ?? remember(indexKey, parseGribIndex(await text(url + '.idx')));
    const fields = {};
    let grid, reference, valid;
    for (const [name, variable, lev] of fieldsFor(layer, effectiveLevel)) {
      const entry = entries.find(e => e.var === variable && e.level === lev && !/ave|acc/.test(e.forecastTime ?? ''));
      if (!entry?.length) throw Error(`GFS-Feld ${variable} (${lev}) fehlt.`);
      const response = await fetch(url, { headers: { Range: `bytes=${entry.offset}-${entry.offset + entry.length - 1}` }, signal: AbortSignal.timeout(30000) });
      if (response.status !== 206) { await response.body?.cancel(); throw Error(`NOAA-Teilabruf fehlgeschlagen (HTTP ${response.status}).`); }
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length !== entry.length || bytes.length > 2000000) throw Error('Unvollständiges GRIB2-Feld.');
      const message = GribMessage.parseFromBuffer(bytes, 0);
      if (message.varAbbrev !== variable || !message.isRegularGrid) throw Error('Unerwartetes GFS-Raster.');
      const { rows, cols } = message.gridShape;
      const coordinates = message.latlng;
      if (rows !== 181 || cols !== 360 || coordinates.latitude[0] !== 90 || coordinates.latitude[1] !== 89 || coordinates.longitude[0] !== 0 || coordinates.longitude[1] !== 1) throw Error('Nicht unterstützte GFS-Rasterorientierung.');
      grid = { nx: cols, ny: rows, lon0: 0, lat0: 90, dx: 1, dy: -1 };
      reference = message.referenceDate.toISOString(); valid = message.forecastDate.toISOString();
      fields[name] = message.data.map(v => Number.isFinite(v) && Math.abs(v) < 1e10 ? Number(v.toPrecision(7)) : null);
    }
    if (reference !== runISO(run) || Date.parse(valid) !== Date.parse(reference) + hour * 3600000) throw Error('Abweichende GFS-Zeitstempel.');
    return remember(key, { grid, fields, layer, level: effectiveLevel, hour, run, runTime: reference, validTime: valid, retrievedAt: new Date().toISOString(), source: 'NOAA / NCEP GFS · 1°', units: layer === 'wind' ? 'm/s' : layer === 'temperature' ? 'K' : layer === 'pressure' ? 'Pa' : 'kg m⁻² s⁻¹' });
  };
  const job = serial.then(work); serial = job.catch(() => {}); pending.set(key, job);
  try { return await job; } finally { pending.delete(key); }
}
export async function weatherHandler(req, res, next) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (!url.pathname.startsWith('/api/weather/')) return next?.();
  res.setHeader('Content-Type','application/json; charset=utf-8');
  try {
    let data;
    if (url.pathname === '/api/weather/runs') data = await getRuns();
    else if (url.pathname === '/api/weather/frame') data = await getFrame(url.searchParams.get('run') ?? '', Number(url.searchParams.get('hour')), url.searchParams.get('layer') ?? '', url.searchParams.get('level') ?? 'surface');
    else { res.statusCode = 404; res.end(JSON.stringify({ error: 'Unbekannter Wetter-Endpunkt.' })); return; }
    res.setHeader('Cache-Control','public, max-age=300'); res.end(JSON.stringify(data));
  } catch (e) { res.statusCode = 502; res.setHeader('Cache-Control','no-store'); res.end(JSON.stringify({ error: e instanceof Error ? e.message : 'Wetterabruf fehlgeschlagen.' })); }
}
export function weatherPlugin() {
  return { name: 'noaa-gfs-weather', configureServer(server) { server.middlewares.use(weatherHandler); }, configurePreviewServer(server) { server.middlewares.use(weatherHandler); } };
}
