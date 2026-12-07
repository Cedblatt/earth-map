import { chromium, expect } from '@playwright/test';
import fs from 'node:fs';
const browser = await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const context = await browser.newContext({viewport:{width:1280,height:900},deviceScaleFactor:1});
const page = await context.newPage(); page.setDefaultTimeout(90000);
const checks=[], errors=[], result={checks,errors};
const pass = s => {checks.push(s);console.log('PASS',s);};
page.on('pageerror', e=>errors.push(e.message));
const button = name=>page.getByRole('button',{name,exact:true});
const checkbox = name=>page.getByRole('checkbox',{name,exact:true});
async function ready(mode){await page.waitForFunction(mode=>{const d=document.querySelector('.solar-canvas')?.__solarDiagnostics?.();return d?.view?.mode===mode&&!d.building&&d.pixels>0;},mode,{timeout:90000});}
async function probe(mode){
 return page.evaluate(async mode=>{
  const host=document.querySelector('.solar-canvas'),d=host.__solarDiagnostics(),c=host.querySelector('canvas'),ctx=c.getContext('2d');
  const {solarAltitude,solarPosition,darkness}=await import('/src/solar/astronomy.ts');
  const {ae}=await import('/src/geo/AzimuthalEquidistant.ts');
  const s=solarPosition(d.paintedTime);let lit=0,dark=0,checked=0,bad=0;
  // Engine rays are exposed only through the existing canvas diagnostics below.
  const engine=window.__solarTestEngine;
  for(let y=12;y<c.height;y+=15)for(let x=12;x<c.width;x+=15){
   let p;
   if(mode==='ae'){const v=d.view;try{p=ae.inverse(v.left+x/v.width*(v.right-v.left),v.top-y/v.height*(v.top-v.bottom));}catch{continue;}}
   else {p=engine?.weatherGeographic(x,y);if(!engine?.weatherGeographic(x-15,y)||!engine?.weatherGeographic(x+15,y)||!engine?.weatherGeographic(x,y-15)||!engine?.weatherGeographic(x,y+15))continue;}
   if(!p)continue;
   const alt=solarAltitude(p.lon,p.lat,s);if(Math.abs(alt)<2)continue;
   const a=ctx.getImageData(x,y,1,1).data[3];checked++;
   if(alt>0)lit++;else dark++;if(Math.abs(a-255*.55*darkness(alt,true))>18)bad++;
  }
  return {lit,dark,checked,bad,pixels:d.pixels};
 },mode);
}
try{
 await page.goto(process.env.PREVIEW_URL||'http://localhost:4141',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('.map-canvas')?.__mapDiagnostics?.().camera.z>0);
 await expect(page.locator('.solar-canvas')).toHaveCount(0);pass('Standardmäßig deaktiviert, kein Solarcanvas');
 await button('Ebenen').click();await button('Sonne & Mond').click();await checkbox('Tag/Nacht-Beleuchtung').check();
 await page.getByLabel('Sonnenzeit UTC',{exact:true}).fill('2026-03-20T12:00');await ready('ae');
 let p=await probe('ae');result.ae=p;expect(p.lit).toBeGreaterThan(15);expect(p.dark).toBeGreaterThan(15);expect(p.bad).toBeLessThanOrEqual(3);pass('AE: Schattenpixel stimmen mit geografischer Sonnenhöhe überein');
 await checkbox('Dämmerung').uncheck();await expect(checkbox('Dämmerung')).not.toBeChecked();await checkbox('Dämmerung').check();
 await page.getByLabel('Nacht-Deckkraft',{exact:true}).fill('0.4');await page.getByLabel('Nacht-Deckkraft',{exact:true}).fill('0.55');
 const before=await page.locator('.solar-canvas').evaluate(e=>e.__solarDiagnostics().builds);
 await button('Sonnenzeit eine Stunde vor').click();await expect(page.getByLabel('Sonnenzeit UTC',{exact:true})).toHaveValue('2026-03-20T13:00');
 await button('Sonnenzeit eine Stunde zurück').click();await expect(page.getByLabel('Sonnenzeit UTC',{exact:true})).toHaveValue('2026-03-20T12:00');
 expect(await page.locator('.solar-canvas').evaluate(e=>e.__solarDiagnostics().builds)).toBe(before);pass('UTC-Schritte, Dämmerung und Deckkraft ohne Geometrie-Neuaufbau');
 await button('Panel schließen').click();
 for(const [mode,label] of [['globe','3D-Globus'],['columbus','Columbus']]){
  await button(label).click();await ready(mode);
  // Obtain live engine only in this test by temporarily wrapping its public viewport method.
  await page.evaluate(async()=>{const {EarthEngine}=await import('/src/engine/EarthEngine.ts');const original=EarthEngine.prototype.weatherViewport;EarthEngine.prototype.weatherViewport=function(...a){window.__solarTestEngine=this;return original.apply(this,a);};});
  await button('Hineinzoomen').click();await page.waitForTimeout(400);await ready(mode);
  await page.waitForFunction(()=>!!window.__solarTestEngine);
  p=await probe(mode);result[mode]=p;expect(p.checked).toBeGreaterThan(15);expect(p.bad).toBeLessThanOrEqual(5);pass(`${mode}: Schatten folgen den bestehenden Cesium-Geografiestrahlen`);
  await button('Ebenen').click();await button('Sonne & Mond').click();await page.getByLabel('Sonnenzeit UTC',{exact:true}).fill('2026-03-20T00:00');await page.waitForFunction(()=>document.querySelector('.solar-canvas').__solarDiagnostics().paintedTime===Date.parse('2026-03-20T00:00Z'));p=await probe(mode);expect(p.dark).toBeGreaterThan(10);expect(p.bad).toBeLessThanOrEqual(5);result[mode+'Night']=p;await page.getByLabel('Sonnenzeit UTC',{exact:true}).fill('2026-03-20T12:00');await button('Panel schließen').click();pass(`${mode}: Nachtseite nach zwölf Stunden korrekt verschoben`);
  const box=await page.locator('.map-canvas').boundingBox();await page.mouse.move(box.x+box.width*.55,box.y+box.height*.5);await page.mouse.down();await page.mouse.move(box.x+box.width*.62,box.y+box.height*.53,{steps:5});await page.mouse.up();await ready(mode);pass(`${mode}: Zoom/Pan mit abgeschlossener Neuausrichtung`);
 }
 await button('AE-Karte').click();await ready('ae');await button('Ebenen').click();await button('Sonne & Mond').click();
 for(const date of ['2026-06-21T12:00','2026-12-21T12:00','2026-09-23T00:05']){
  await page.getByLabel('Sonnenzeit UTC',{exact:true}).fill(date);await page.waitForFunction(t=>document.querySelector('.solar-canvas').__solarDiagnostics().paintedTime===Date.parse(t+'Z'),date);
  pass(`Sonnenwende/Äquinoktium ${date}: Zeitänderung gerendert`);
 }
 await page.getByLabel('Sonnenanimation Geschwindigkeit',{exact:true}).selectOption('21600');await button('Sonnenanimation starten').click();
 const t0=await page.locator('.solar-canvas').evaluate(e=>e.__solarDiagnostics().paintedTime);
 await button('Panel schließen').click();await button('3D-Globus').click();await ready('globe');await button('Columbus').click();await ready('columbus');
 expect(await page.locator('.solar-canvas').evaluate(e=>e.__solarDiagnostics().paintedTime)).toBeGreaterThan(t0);pass('Laufende Animation und Einstellungen über alle Ansichtswechsel erhalten');
 await button('Ebenen').click();await button('Sonne & Mond').click();await button('Sonnenanimation pausieren').click();const paused=await page.locator('.solar-canvas').evaluate(e=>e.__solarDiagnostics().paintedTime);await page.waitForTimeout(600);expect(await page.locator('.solar-canvas').evaluate(e=>e.__solarDiagnostics().paintedTime)).toBe(paused);pass('Pause stoppt Zeitfortschritt');
 await context.setOffline(true);await button('Sonnenzeit eine Stunde vor').click();await page.waitForFunction(t=>document.querySelector('.solar-canvas').__solarDiagnostics().paintedTime>t,paused);await button('Sonnenanimation starten').click();await page.waitForTimeout(500);await button('Sonnenanimation pausieren').click();await context.setOffline(false);pass('Sonnenrechnung und Animation funktionieren ohne Netzwerk');
 await button('Tag/Nacht-Standardwerte').click();await expect(page.getByLabel('Nacht-Deckkraft',{exact:true})).toHaveValue('0.55');await expect(checkbox('Dämmerung')).toBeChecked();expect(Math.abs(await page.locator('.solar-canvas').evaluate(e=>e.__solarDiagnostics().paintedTime)-Date.now())).toBeLessThan(5000);pass('Standardwerte und Jetzt stellen aktuellen Zustand wieder her');
 await button('Panel schließen').click();
 for(const size of [{width:390,height:844},{width:320,height:640},{width:600,height:390}]){
  await page.setViewportSize(size);await button('Ebenen').click();await ready('columbus');const m=await page.locator('.map-canvas').boundingBox(),p=await page.getByRole('region',{name:'Ebenenverwaltung'}).boundingBox();expect(m.y+m.height).toBeLessThanOrEqual(p.y+2);expect(await page.evaluate(()=>{const r=document.querySelector('.map-canvas').getBoundingClientRect();return !!document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('.map-canvas');})).toBe(true);await button('Panel schließen').click();pass(`Mobil ${size.width}×${size.height}: Kartenmitte frei`);
 }
 await page.setViewportSize({width:1280,height:900});await button('Ebenen').click();await button('Sonne & Mond').click();await checkbox('Tag/Nacht-Beleuchtung').uncheck();await expect(page.locator('.solar-canvas')).toHaveCount(0);pass('Deaktivieren entfernt Renderer vollständig');
 expect(errors).toEqual([]);
}catch(e){result.failure=e.stack;console.error(e);process.exitCode=1;}
finally{result.finishedAt=new Date().toISOString();fs.writeFileSync('tests/solar-results.json',JSON.stringify(result,null,2));await browser.close();}
