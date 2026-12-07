import {chromium,expect} from '@playwright/test';
import fs from 'node:fs';
const browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:1});
page.setDefaultTimeout(90000);
const errors=[],checks=[],requests=[],result={checks,errors};
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(r.url().includes('/api/weather/'))requests.push(r.url());});
const button=name=>page.getByRole('button',{name,exact:true});
const panel=()=>page.getByRole('region',{name:'Wettersteuerung'});
const passed=name=>{checks.push(name);console.log('PASS',name);};
async function ready(layer){await page.waitForFunction(layer=>{const e=document.querySelector('[data-testid="weather-canvas"]');return e?.__weatherDiagnostics?.().layer===layer&&e.__weatherDiagnostics().raster;},layer,{timeout:120000});}
async function pixels(selector){return page.locator(selector).evaluate(c=>{const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let count=0;for(let i=3;i<a.length;i+=4)if(a[i])count++;return count;});}
try{
  await page.goto(process.env.PREVIEW_URL||'http://localhost:4141',{waitUntil:'domcontentloaded',timeout:120000});
  await page.waitForFunction(()=>document.querySelector('.map-canvas')?.__mapDiagnostics?.().camera.z>0,null,{timeout:120000});
  await expect(page.locator('.weather-field')).toHaveCount(0);
  expect(requests.length).toBe(0);passed('Wetter aus: keine NOAA-Anfragen oder Zeichenflächen');
  await button('Wetter').click();await page.getByRole('checkbox',{name:'Wetter anzeigen',exact:true}).check();
  await ready('wind');await expect(page.getByTestId('weather-valid')).toBeVisible();
  await page.waitForFunction(()=>document.querySelector('[data-testid="weather-canvas"]').__weatherDiagnostics().drawn>200);
  expect(await pixels('.weather-field')).toBeGreaterThan(50000);
  await page.waitForTimeout(1000);expect(await pixels('.weather-particles')).toBeGreaterThan(1000);
  const wind=await page.evaluate(()=>document.querySelector('[data-testid="weather-canvas"]').__weatherDiagnostics());result.wind=wind;
  passed('Echte NOAA-GFS-U/V-Felder, globale Farbfläche und geografische Windpartikel');
  result.performance=await page.evaluate(async()=>{const samples=[];for(let i=0;i<40;i++){await new Promise(r=>setTimeout(r,35));samples.push(document.querySelector('[data-testid="weather-canvas"]').__weatherDiagnostics().stepMs);}samples.sort((a,b)=>a-b);return{p50:samples[20],p95:samples[38],max:samples.at(-1)};});
  if(process.env.PERF_STRICT==='1')expect(result.performance.p95).toBeLessThan(35);
  console.log('Wind-CPU',JSON.stringify(result.performance));passed('Windberechnung: CPU-Zeit erfasst; feste Grenze optional mit PERF_STRICT=1');
  await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(500);
  expect(await page.evaluate(()=>document.querySelector('[data-testid="weather-canvas"]').__weatherDiagnostics().animation)).toBe(false);
  await page.emulateMedia({reducedMotion:'no-preference'});passed('Reduzierte Bewegung stoppt die Daueranimation');
  await page.screenshot({path:'tests/weather-wind.png'});
  for(const [layer,label] of [['temperature','Temperatur'],['precipitation','Niederschlag'],['pressure','Luftdruck']]){
    await panel().getByRole('button',{name:label,exact:true}).click();await ready(layer);
    await expect(page.getByTestId('weather-valid')).toBeVisible();
    if(layer!=='precipitation')expect(await pixels('.weather-field')).toBeGreaterThan(50000);
    expect(await page.evaluate(()=>document.querySelector('[data-testid="weather-canvas"]').__weatherDiagnostics().animation)).toBe(false);
    passed('Ebenenwechsel: '+label+' mit tatsächlichen Modelldaten');
  }
  await page.screenshot({path:'tests/weather-pressure.png'});
  await panel().getByRole('button',{name:'Wind',exact:true}).click();await ready('wind');
  await page.getByLabel('Atmosphärisches Niveau',{exact:true}).selectOption('500');await ready('wind');
  await page.waitForFunction(()=>!document.querySelector('.weather-loading')&&document.querySelector('[data-testid="weather-valid"]'));
  expect(requests.some(u=>u.includes('level=500'))).toBe(true);passed('Wind auf 500 hPa abrufbar');
  const old=await page.getByTestId('weather-valid').textContent();await button('Nächster Vorhersagezeitpunkt').click();
  await expect(page.getByTestId('weather-valid')).not.toHaveText(old,{timeout:120000});await ready('wind');
  await button('Vorheriger Vorhersagezeitpunkt').click();await expect(page.getByTestId('weather-valid')).toHaveText(old,{timeout:120000});
  passed('Vorhersage vor/zurück: gültige Modellzeit und Cache');
  await page.getByLabel('Vorhersagegeschwindigkeit',{exact:true}).selectOption('800');
  await button('Vorhersage abspielen').click();await expect(page.getByTestId('weather-valid')).not.toHaveText(old,{timeout:120000});
  await button('Vorhersage pausieren').click();const hour=await page.getByLabel('Vorhersagestunde',{exact:true}).inputValue();await page.waitForTimeout(1500);expect(await page.getByLabel('Vorhersagestunde',{exact:true}).inputValue()).toBe(hour);
  passed('Vorhersageanimation wartet auf Daten und pausiert zuverlässig');
  await page.getByLabel('Windpartikeldichte',{exact:true}).fill('500');await page.getByLabel('Windpartikeldichte',{exact:true}).dispatchEvent('input');
  await page.getByLabel('Windpartikelgeschwindigkeit',{exact:true}).fill('1.8');await page.getByLabel('Wetterdeckkraft',{exact:true}).fill('0.4');
  await page.waitForFunction(()=>document.querySelector('[data-testid="weather-canvas"]').__weatherDiagnostics().particles<=500);
  await expect(page.locator('.weather-particles')).toHaveCSS('opacity','0.4');passed('Dichte, Windgeschwindigkeit und Deckkraft funktional');
  await button('Wetterpanel schließen').click();
  const before=await page.evaluate(()=>document.querySelector('[data-testid="weather-canvas"]').__weatherDiagnostics().view);
  await page.mouse.move(700,500);await page.mouse.wheel(0,-450);await page.waitForTimeout(1300);
  await page.mouse.move(750,500);await page.mouse.down();await page.mouse.move(950,610,{steps:12});await page.mouse.up();await page.waitForTimeout(1000);
  const after=await page.evaluate(()=>{const w=document.querySelector('[data-testid="weather-canvas"]').__weatherDiagnostics();return{weather:w,map:document.querySelector('.map-canvas').__mapDiagnostics()};});
  expect(after.weather.view.left).not.toBe(before.left);expect(after.weather.view.right-after.weather.view.left).toBeLessThan(before.right-before.left);
  const center={x:(after.weather.view.left+after.weather.view.right)/2,y:(after.weather.view.top+after.weather.view.bottom)/2};
  expect(Math.abs(center.x-after.map.camera.x)).toBeLessThan(1);expect(Math.abs(center.y-after.map.camera.y)).toBeLessThan(1);
  passed('Wetter folgt tatsächlicher AE-Kamera nach Scrollzoom und Pan');
  for(const [label,mode] of [['3D-Globus','globe'],['Columbus','columbus']]){
    await button(label).click();
    await page.waitForFunction(mode=>{const d=document.querySelector('[data-testid="weather-canvas"]')?.__weatherDiagnostics?.();return d?.view?.mode===mode&&d.raster;},mode);
    await page.waitForFunction(mode=>{const d=document.querySelector('[data-testid="weather-canvas"]').__weatherDiagnostics();return d.rasterView?.mode===mode&&!d.work;},mode,{timeout:90000});
    expect(await pixels('.weather-field')).toBeGreaterThan(1000);
    await page.waitForFunction(()=>document.querySelector('[data-testid="weather-canvas"]').__weatherDiagnostics().drawn>20);
    if(mode==='globe')expect(await page.locator('.weather-field').evaluate(c=>c.getContext('2d').getImageData(0,0,1,1).data[3])).toBe(0);
    await page.screenshot({path:`tests/weather-${mode}.png`});
    const prior=await page.evaluate(()=>document.querySelector('[data-testid="weather-canvas"]').__weatherDiagnostics().view.key);
    await button('Hineinzoomen').click();await page.waitForTimeout(1600);
    const next=await page.evaluate(()=>document.querySelector('[data-testid="weather-canvas"]').__weatherDiagnostics().view.key);
    expect(next).not.toBe(prior);await page.waitForFunction(()=>{const d=document.querySelector('[data-testid="weather-canvas"]').__weatherDiagnostics();return !d.work;},null,{timeout:90000});expect(await pixels('.weather-field')).toBeGreaterThan(1000);
    passed(label+': Farbfeld, geografischer Wind und Zoom ohne AE-Ersatz');
  }
  await button('AE-Karte').click();await ready('wind');passed('Alle drei Wetteransichten wechseln ohne Datenverlust');
  await button('Wetter').click();await page.getByRole('checkbox',{name:'Wetter anzeigen',exact:true}).uncheck();await expect(page.locator('.weather-field')).toHaveCount(0);
  const stopped=requests.length;await page.waitForTimeout(1500);expect(requests.length).toBe(stopped);passed('Deaktivieren beendet Animation, Canvas und neue Wetterabrufe');
  // Deterministic failure injection only tests error handling, never supplies fake fields.
  await page.route('**/api/weather/runs',route=>route.fulfill({status:502,contentType:'application/json',body:JSON.stringify({error:'NOAA-Testunterbrechung'})}));
  await page.getByRole('checkbox',{name:'Wetter anzeigen',exact:true}).check();await expect(panel().getByRole('alert')).toContainText('NOAA-Testunterbrechung');
  await page.unroute('**/api/weather/runs');await panel().getByRole('button',{name:'Erneut laden',exact:true}).click();await expect(panel().getByRole('alert')).toHaveCount(0);
  passed('Netzwerkfehler sichtbar und erneuter Abruf erfolgreich');
  for(const [width,height] of [[390,844],[320,640],[600,390]]){
    await page.setViewportSize({width,height});await page.waitForTimeout(900);
    const bounds=await panel().boundingBox(),map=await page.locator('.map-surface').boundingBox();
    expect(bounds.x).toBeGreaterThanOrEqual(0);expect(bounds.x+bounds.width).toBeLessThanOrEqual(width+1);
    expect(map.y+map.height).toBeLessThanOrEqual(bounds.y+1);expect(map.height).toBeGreaterThan(110);
    const hit=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.tagName,{x:map.x+map.width/2,y:map.y+map.height/2});expect(hit).toBe('CANVAS');
    const tools=await page.getByLabel('Kartenwerkzeuge',{exact:true}).boundingBox(),navigation=await page.getByLabel('Zoom und Navigation',{exact:true}).boundingBox();
    expect(tools.x+tools.width).toBeLessThanOrEqual(navigation.x);
    await page.screenshot({path:`tests/weather-mobile-${width}.png`});
  }
  await page.setViewportSize({width:390,height:844});
  await button('Wetterpanel schließen').click();await page.waitForTimeout(500);
  const map=await page.locator('.map-surface').boundingBox(),legend=await page.locator('.weather-compact').boundingBox();
  expect(map.y+map.height).toBeLessThanOrEqual(legend.y+1);
  await page.screenshot({path:'tests/weather-mobile.png'});passed('Mobile Kartenmitte frei: Panel, Legende und Werkzeuge getrennt, auch bei 320 px und Querformat');
  expect(errors).toEqual([]);
}finally{result.finalWeather=await page.evaluate(()=>document.querySelector('[data-testid="weather-canvas"]')?.__weatherDiagnostics?.()).catch(()=>null);console.log('Final weather',JSON.stringify(result.finalWeather));result.requests=requests;fs.writeFileSync('tests/weather-results.json',JSON.stringify(result,null,2));await browser.close();}
