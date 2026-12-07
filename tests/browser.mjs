import { chromium, expect } from '@playwright/test';
import fs from 'node:fs';
const timings={};
const browser = await chromium.launch({ headless: true, args: ['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(60000);
const errors = [], imagery = [], checks = [];
page.on('pageerror', error => errors.push(error.message));
page.on('response', response => { if (response.url().includes('/World_Imagery/MapServer/tile/')) imagery.push({ status: response.status(), url: response.url() }); });
const button = name => page.getByRole('button', { name, exact: true });
const log = name => { checks.push(name); console.log('PASS', name); fs.writeFileSync('tests/verification.log', checks.join('\n')); };
try {
  if(process.env.SCROLL_BENCH) await page.addInitScript(() => {
    window.__uploads={buffers:0,textures:0};
    for(const [method,key] of [['bufferData','buffers'],['texImage2D','textures']]){
      const original=WebGL2RenderingContext.prototype[method];
      WebGL2RenderingContext.prototype[method]=function(...args){window.__uploads[key]++;return original.apply(this,args);};
    }
  });
  await page.goto(process.env.PREVIEW_URL || 'http://localhost:4141', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => /Detailstufe|Grundkarte bereit/.test(document.body.textContent), null, { timeout: 120000 });
  await page.waitForTimeout(5000);
  if(process.env.SCROLL_BENCH){
    await page.getByRole('textbox',{name:'Ort oder Koordinaten suchen'}).fill('52.52, 13.40');await button('Suchen').click();
    await page.locator('.result').first().click();await page.waitForTimeout(1800);await button('Auswahl schließen').click();
    await page.waitForFunction(()=>{const d=document.querySelector('.map-canvas').__mapDiagnostics();return d.tiles.visible>0&&d.tiles.detail===d.tiles.visible;},null,{timeout:90000});
    timings.scroll=await page.evaluate(async()=>{
      const canvas=document.querySelector('.cesium-widget canvas'),rect=canvas.getBoundingClientRect(),phases=[];
      for(const sign of [-1,1]){
        const samples=[],before={...window.__uploads};let meshChangesDuringMotion=0,previousMeshes=document.querySelector('.map-canvas').__mapDiagnostics().tiles.created;let last=performance.now(),sent=0,next=last;const started=last;
        await new Promise(resolve=>{function tick(now){samples.push(now-last);last=now;const d=document.querySelector('.map-canvas').__mapDiagnostics();if(d.tiles.interacting&&d.tiles.created!==previousMeshes)meshChangesDuringMotion++;previousMeshes=d.tiles.created;
          if(now>=next&&sent<42){canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:sign*55,clientX:rect.left+rect.width*.55,clientY:rect.top+rect.height*.5,bubbles:true,cancelable:true}));next=now+70;sent++;}
          if(sent<42||now-next<250)requestAnimationFrame(tick);else resolve();
        }requestAnimationFrame(tick);});
        samples.sort((a,b)=>a-b);phases.push({direction:sign<0?'in':'out',meshChangesDuringMotion,frames:samples.length,ms:performance.now()-started,p50:samples[Math.floor(samples.length*.5)],p95:samples[Math.floor(samples.length*.95)],max:samples.at(-1),over50:samples.filter(x=>x>50).length,buffers:window.__uploads.buffers-before.buffers,textures:window.__uploads.textures-before.textures,diagnostics:document.querySelector('.map-canvas').__mapDiagnostics()});
        await new Promise(r=>setTimeout(r,2500));
      }return phases;
    });
    for(const phase of timings.scroll)if(phase.meshChangesDuringMotion)throw Error('Mesh-Neuaufbau während aktivem Scrollzoom');
    await page.waitForFunction(()=>{const d=document.querySelector('.map-canvas').__mapDiagnostics();return !d.tiles.interacting&&d.tiles.visible>0&&d.tiles.detail===d.tiles.visible;},null,{timeout:90000});
    console.log('SCROLL BENCH',JSON.stringify(timings.scroll));log('Scroll: kein Mesh-Neuaufbau während Bewegung, volle Detailabdeckung nach Stillstand');await page.screenshot({path:'tests/scroll.png'});
  }else{
  await expect(button('AE-Karte')).toHaveAttribute('aria-pressed', 'true');
  const pixels = await page.locator('.cesium-widget canvas').evaluate(canvas => {
    const copy = document.createElement('canvas'); copy.width = canvas.width; copy.height = canvas.height;
    const ctx = copy.getContext('2d'); ctx.drawImage(canvas,0,0); const data=ctx.getImageData(0,0,copy.width,copy.height).data;
    let colored=0; for(let i=0;i<data.length;i+=16) if(Math.abs(data[i]-8)+Math.abs(data[i+1]-14)+Math.abs(data[i+2]-23)>35)colored++;
    return colored/(data.length/16);
  });
  if(pixels<.15)throw Error(`Zu wenig gerenderte Kartenfläche: ${pixels}`);
  await page.screenshot({path:'tests/desktop.png'}); log('AE-WebGL-Karte und reale Bildkacheln');
  await page.mouse.click(780,580);
  await expect(page.getByRole('region',{name:'Ausgewählter Ort',exact:true})).toBeVisible();
  const picked=await page.getByLabel('Kartenkoordinaten',{exact:true}).innerText();
  if(!picked.includes('°'))throw Error('Auswahl ohne Koordinaten: '+picked);
  await button('Auswahl schließen').click();
  if(await page.getByRole('button',{name:'Markierungen verwalten'}).count())throw Error('Markierungsverwaltung noch vorhanden');
  if(await page.getByRole('button',{name:'GeoJSON importieren'}).count())throw Error('GeoJSON-Import noch vorhanden');
  log('Koordinatenidentifikation, Markierungen und GeoJSON entfernt');
  await button('Hineinzoomen').click();await page.waitForTimeout(700);
  await page.mouse.move(720,500);await page.mouse.down();await page.mouse.move(800,540,{steps:8});await page.mouse.up();
  await page.mouse.wheel(0,-150);await page.waitForTimeout(500);
  await button('Weltansicht zurücksetzen').click();await page.waitForTimeout(1600);log('Zoom, Mausrad, Pan und Zurücksetzen');
  await page.getByRole('textbox',{name:'Ort oder Koordinaten suchen'}).fill('Berlin');await button('Suchen').click();
  await page.locator('.result').first().waitFor();
  if(!(await page.locator('.search-results').innerText()).includes('Berlin'))throw Error('Ortssuche lieferte Berlin nicht');
  await page.locator('.result').first().click();await page.waitForTimeout(1300);
  const flight=await page.locator('.map-canvas').evaluate(el=>el.__mapDiagnostics());
  if(flight.camera.z<60||Math.abs(flight.direction.x)>1e-8||Math.abs(flight.direction.y)>1e-8||flight.direction.z>-.999)throw Error('AE-Suchflug kippt Kamera: '+JSON.stringify(flight));
  await button('Auswahl schließen').click();
  await page.mouse.move(680,460);await page.mouse.wheel(0,-1900);await page.waitForTimeout(1000);
  let refinement=Date.now();
  await page.waitForFunction(()=>{const d=document.querySelector('.map-canvas').__mapDiagnostics();return d.tiles.visible>0&&d.tiles.detail===d.tiles.visible;},null,{timeout:90000});
  timings.cityDetailMs=Date.now()-refinement;console.log('CITY DETAIL',timings.cityDetailMs,'ms',await page.locator('.map-canvas').evaluate(el=>el.__mapDiagnostics().tiles));
  await page.mouse.move(850,480);await page.mouse.down();await page.mouse.move(320,680,{steps:18});await page.mouse.up();
  refinement=Date.now();await page.waitForFunction(()=>{const d=document.querySelector('.map-canvas').__mapDiagnostics();return d.tiles.visible>0&&d.tiles.detail===d.tiles.visible;},null,{timeout:90000});
  timings.cityPanDetailMs=Date.now()-refinement;console.log('CITY PAN DETAIL',timings.cityPanDetailMs,'ms',await page.locator('.map-canvas').evaluate(el=>el.__mapDiagnostics().tiles));
  await expect(page.locator('.cesium-credit-logoContainer img')).toHaveCount(0);
  log('Ortssuche, ebener AE-Flug und kein Cesium-ion-Logo');
  await button('Ebenen').click();await button('Grundkarte').click();
  for(const name of ['Koordinatennetz','Städtenamen'])await page.getByRole('checkbox',{name,exact:true}).check();
  await page.getByRole('checkbox',{name:'Satellitenbilder',exact:true}).uncheck();await page.waitForTimeout(800);
  await page.screenshot({path:'tests/vector.png'});
  await page.getByRole('checkbox',{name:'Satellitenbilder',exact:true}).check();
  for(const name of ['Koordinatennetz','Städtenamen'])await page.getByRole('checkbox',{name,exact:true}).uncheck();
  await button('Panel schließen').click();log('Ebenenumschaltung');
  for(const mode of ['3D-Globus','Columbus','AE-Karte']){
    await button(mode).click();await page.waitForTimeout(4500);await expect(button(mode)).toHaveAttribute('aria-pressed','true');
    await page.screenshot({path:`tests/${mode==='3D-Globus'?'globe':mode==='Columbus'?'columbus':'ae-return'}.png`});
    if(errors.length)throw Error(errors.join('\n'));
  }
  log('Ansichtswechsel AE, Globus und Columbus');
  await page.getByRole('textbox',{name:'Ort oder Koordinaten suchen'}).fill('52.52, 13.40');await button('Suchen').click();
  await page.locator('.result').first().click();await page.waitForTimeout(1800);
  await expect(page.locator('.coordinate-value')).toContainText('52.52000°, 13.40000°');
  await button('Auswahl schließen').click();
  for(let i=0;i<23;i++){await button('Hineinzoomen').click();await page.waitForTimeout(180);}
  await page.waitForFunction(()=>document.querySelector('.map-canvas').__mapDiagnostics().tiles.levels.includes(18),null,{timeout:120000});
  const detailStart=Date.now();
  await page.waitForFunction(()=>{const d=document.querySelector('.map-canvas').__mapDiagnostics();return d.tiles.visible>0&&d.tiles.detail===d.tiles.visible;},null,{timeout:90000});
  console.log('DETAIL COVERAGE',Date.now()-detailStart,'ms',await page.locator('.map-canvas').evaluate(el=>el.__mapDiagnostics()));
  if(!imagery.some(tile=>tile.status===200&&tile.url.includes('/tile/18/')))throw Error('Keine echte Detailkachel LOD18');
  await page.mouse.move(760,480);await page.waitForTimeout(300);
  const coordinate=await page.getByLabel('Kartenkoordinaten',{exact:true}).innerText();
  if(!coordinate.includes('52.')||!coordinate.includes('13.'))throw Error('Berlin-Koordinaten fehlerhaft: '+coordinate);
  await page.screenshot({path:'tests/street-berlin.png'});
  await page.mouse.down();await page.mouse.move(980,560,{steps:10});await page.mouse.up();await page.mouse.move(760,480);await page.waitForTimeout(500);
  if(await page.getByLabel('Kartenkoordinaten',{exact:true}).innerText()===coordinate)throw Error('Pan verändert Koordinaten nicht');
  const panStart=Date.now();await page.waitForFunction(()=>{const d=document.querySelector('.map-canvas').__mapDiagnostics();return d.tiles.visible>0&&d.tiles.detail===d.tiles.visible;},null,{timeout:90000});
  console.log('PAN DETAIL COVERAGE',Date.now()-panStart,'ms');
  const beforeZoom=await page.locator('.map-canvas').evaluate(el=>el.__mapDiagnostics());
  for(let i=0;i<6;i++){await page.mouse.wheel(0,i%2?-250:250);await page.waitForTimeout(40);}await page.waitForTimeout(700);
  const afterZoom=await page.locator('.map-canvas').evaluate(el=>el.__mapDiagnostics());
  if(!Number.isFinite(afterZoom.camera.z)||afterZoom.camera.z<60||afterZoom.direction.z>-.999)throw Error('Kamera instabil nach raschem Mausradwechsel');
  console.log('CAMERA STABILITY',JSON.stringify({beforeZoom,afterZoom}));
  log('AE-Detailabdeckung nach Zoom/Pan und stabile Kamera bei raschem Mausradwechsel');
  await button('Weltansicht zurücksetzen').click();await page.waitForTimeout(1500);
  if(await page.locator('input[type=file]').count())throw Error('Datei-Import noch vorhanden');
  await page.setViewportSize({width:390,height:844});await button('Weltansicht zurücksetzen').click();await page.waitForTimeout(1800);
  await page.screenshot({path:'tests/mobile.png'});
  if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Mobiler horizontaler Überlauf');
  await button('Ebenen').click();await expect(page.getByRole('region',{name:'Ebenenverwaltung'})).toBeVisible();await button('Panel schließen').click();log('Mobile Ansicht und Bedienelemente');
  if(errors.length)throw Error(errors.join('\n'));
  if(await page.getByRole('alert').count())throw Error(await page.getByRole('alert').innerText());
  }
} catch(error) {
  console.error('TEST FAILURE',error);console.log(await page.locator('body').innerText());await page.screenshot({path:'tests/failure.png'});process.exitCode=1;
} finally {
  fs.writeFileSync(process.env.SCROLL_BENCH?'tests/scroll-results.json':'tests/browser-results.json',JSON.stringify({passed:!process.exitCode,checks,errors,timings,imageryResponses:imagery.length,lod18:imagery.filter(tile=>tile.url.includes('/tile/18/')).slice(0,5)},null,2));
  await browser.close();
}
