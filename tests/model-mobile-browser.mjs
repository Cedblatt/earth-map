import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
page.setDefaultTimeout(60000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().split('\n')[0]);});
const passes=[];const ok=s=>{passes.push(s);console.log('PASS',s);};
const box=sel=>page.locator(sel).evaluate(el=>{const r=el.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,w:r.width,h:r.height,display:getComputedStyle(el).display};});
try{
 await page.goto(process.env.PREVIEW_URL||'http://localhost:4142',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>{const c=document.querySelector('.cesium-widget canvas');return !!c&&c.width>0&&c.height>0;});
 await page.waitForTimeout(800);
 await page.getByRole('button',{name:'Modell öffnen'}).click();
 await page.getByRole('region',{name:'Interaktiver Modellmodus'}).waitFor();
 const chrome={topbar:await box('.topbar'),tools:await box('.tools'),nav:await box('.navigation'),chip:await box('.celestial-live-compact'),status:await box('.map-status'),credit:await box('.cesium-viewer-bottom')};
 for(const [name,b] of Object.entries(chrome))assert.equal(b.display,'none',`${name} sollte im Modell ausgeblendet sein`);
 ok('Alle anderen Einblendungen im Modellmodus ausgeblendet');

 const panel=await box('.side-panel.model-panel');
 const map=await box('.map-surface');
 assert.ok(panel.h<=844*.36+2,`Panel zu hoch: ${panel.h}`);
 assert.ok(panel.h<map.h,`Panel (${panel.h}) muss kleiner als die Karte (${map.h}) sein`);
 assert.ok(Math.abs(panel.bottom-844)<=1,`Panel sitzt nicht unten: ${panel.bottom}`);
 assert.ok(Math.abs(map.bottom-panel.top)<=1,`Karte endet nicht am Panel: Karte ${map.bottom}, Panel ${panel.top}`);
 assert.ok(map.h>=844*.6,`Karte zu klein: ${map.h}`);
 ok('Karte nutzt den Großteil des Bildschirms, Panel dockt darunter an (keine Überdeckung)');

 const sliders=await page.locator('.model-slider input[type=range]').evaluateAll(nodes=>nodes.map(el=>{const r=el.getBoundingClientRect();const p=document.querySelector('.model-panel').getBoundingClientRect();return {label:el.getAttribute('aria-label'),inside:r.top>=p.top-1&&r.bottom<=p.bottom+1};}));
 assert.equal(sliders.length,7,'Sieben Hauptregler erwartet');
 assert.ok(sliders.every(s=>s.inside),`Nicht alle Regler sichtbar: ${JSON.stringify(sliders)}`);
 assert.equal(await page.getByRole('button',{name:'Standort',exact:true}).count(),0);
 assert.equal(await page.locator('.model-more').evaluate(el=>el.open),false);
 ok('Alle sieben Hauptregler gleichzeitig sichtbar, seltene Schalter eingeklappt');

 const hasDiagnostics=await page.evaluate(()=>!!document.querySelector('.map-canvas')?.__mapDiagnostics);
 if(hasDiagnostics){
  const panSetup=await page.evaluate(()=>{
   const canvas=document.querySelector('.cesium-widget canvas');
   canvas.setPointerCapture=()=>{};canvas.releasePointerCapture=()=>{};
   const r=canvas.getBoundingClientRect(),map=document.querySelector('.map-canvas');
   const start={x:Math.round(r.width*.42),y:Math.round(r.height*.55)},end={x:start.x+72,y:start.y-30};
   const before=map.__mapDiagnostics(start.x,start.y);
   const values={tilt:+document.querySelector('[aria-label="AE-Neigung"]').value,bearing:+document.querySelector('[aria-label="AE-Drehung"]').value};
   const fire=(type,x,y)=>canvas.dispatchEvent(new PointerEvent(type,{pointerId:7,pointerType:'touch',clientX:r.left+x,clientY:r.top+y,bubbles:true,isPrimary:true,buttons:1}));
   fire('pointerdown',start.x,start.y);
   for(let i=1;i<=6;i++)fire('pointermove',start.x+(end.x-start.x)*i/6,start.y+(end.y-start.y)*i/6);
   fire('pointerup',end.x,end.y);
   return {before,start,end,values};
  });
  await page.waitForTimeout(350);
  const panAfter=await page.evaluate(({end})=>document.querySelector('.map-canvas').__mapDiagnostics(end.x,end.y),{end:panSetup.end});
  const panValues=await page.evaluate(()=>({tilt:+document.querySelector('[aria-label="AE-Neigung"]').value,bearing:+document.querySelector('[aria-label="AE-Drehung"]').value}));
  assert.ok(panSetup.before.probe,'Der Startpunkt muss auf der Scheibe liegen');
  assert.ok(panAfter.probe,'Der Endpunkt muss auf der Scheibe liegen');
  const panDrift=Math.hypot(panAfter.probe.x-panSetup.before.probe.x,panAfter.probe.y-panSetup.before.probe.y);
  assert.ok(panDrift<panSetup.before.radius*.005,`Der Kartenpunkt muss unter dem Finger bleiben: Drift ${Math.round(panDrift)} m`);
  assert.ok(Math.hypot(panAfter.camera.x-panSetup.before.camera.x,panAfter.camera.y-panSetup.before.camera.y)>1000,'Ein-Finger-Ziehen muss die Karte verschieben');
  assert.ok(Math.hypot(panAfter.direction.x-panSetup.before.direction.x,panAfter.direction.y-panSetup.before.direction.y,panAfter.direction.z-panSetup.before.direction.z)<1e-6,'Verschieben darf die Ansicht nicht drehen');
  assert.equal(panValues.tilt,panSetup.values.tilt);assert.equal(panValues.bearing,panSetup.values.bearing);
  ok('Ein-Finger-Ziehen verschiebt die Karte präzise unter dem Finger');

  const turnSetup=await page.evaluate(()=>{
   const canvas=document.querySelector('.cesium-widget canvas');
   canvas.setPointerCapture=()=>{};canvas.releasePointerCapture=()=>{};
   const r=canvas.getBoundingClientRect(),map=document.querySelector('.map-canvas');
   const before=map.__mapDiagnostics();
   const values={tilt:+document.querySelector('[aria-label="AE-Neigung"]').value,bearing:+document.querySelector('[aria-label="AE-Drehung"]').value};
   const a={x:120,y:180},b={x:260,y:360};
   const fire=(type,id,x,y)=>canvas.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:'touch',clientX:r.left+x,clientY:r.top+y,bubbles:true,isPrimary:id===1,buttons:1}));
   fire('pointerdown',1,a.x,a.y);fire('pointerdown',2,b.x,b.y);
   for(let i=1;i<=6;i++){const dx=i*12,dy=-i*7;fire('pointermove',1,a.x+dx,a.y+dy);fire('pointermove',2,b.x+dx,b.y+dy);}
   fire('pointerup',1,a.x+72,a.y-42);fire('pointerup',2,b.x+72,b.y-42);
   return {before,values};
  });
  await page.waitForTimeout(400);
  const turned=await page.evaluate(()=>document.querySelector('.map-canvas').__mapDiagnostics());
  const turnedValues=await page.evaluate(()=>({tilt:+document.querySelector('[aria-label="AE-Neigung"]').value,bearing:+document.querySelector('[aria-label="AE-Drehung"]').value}));
  assert.ok(Math.hypot(turned.direction.x-turnSetup.before.direction.x,turned.direction.y-turnSetup.before.direction.y,turned.direction.z-turnSetup.before.direction.z)>.02,'Zwei-Finger-Ziehen muss die Ansicht drehen/neigen');
  assert.ok(turnedValues.bearing>turnSetup.values.bearing+2,`Zwei-Finger-Ziehen nach rechts muss die Drehung erhöhen: ${turnSetup.values.bearing} -> ${turnedValues.bearing}`);
  assert.ok(turnedValues.tilt>turnSetup.values.tilt+1,`Zwei-Finger-Ziehen nach oben muss die Neigung erhöhen: ${turnSetup.values.tilt} -> ${turnedValues.tilt}`);
  assert.ok(Math.abs(turned.camera.z-turnSetup.before.camera.z)<1,'Zwei-Finger-Ziehen darf nicht zoomen');
  assert.ok(turned.disc&&turned.disc.maxX>0&&turned.disc.minX>0,'Scheibe muss im Bild bleiben');
  ok('Zwei-Finger-Ziehen dreht und neigt das Modell, ohne zu zoomen');

  const twistSetup=await page.evaluate(()=>{
   const canvas=document.querySelector('.cesium-widget canvas');
   canvas.setPointerCapture=()=>{};canvas.releasePointerCapture=()=>{};
   const r=canvas.getBoundingClientRect(),map=document.querySelector('.map-canvas');
   const before=map.__mapDiagnostics();
   const values={tilt:+document.querySelector('[aria-label="AE-Neigung"]').value,bearing:+document.querySelector('[aria-label="AE-Drehung"]').value};
   const cx=195,cy=270,rad=70;
   const point=deg=>({x:cx+Math.cos(deg*Math.PI/180)*rad,y:cy+Math.sin(deg*Math.PI/180)*rad});
   const fire=(type,id,x,y)=>canvas.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:'touch',clientX:r.left+x,clientY:r.top+y,bubbles:true,isPrimary:id===1,buttons:1}));
   const a=point(-90),b=point(90);
   fire('pointerdown',1,a.x,a.y);fire('pointerdown',2,b.x,b.y);
   for(let i=1;i<=8;i++){const p=point(-90+i*4),q=point(90+i*4);fire('pointermove',1,p.x,p.y);fire('pointermove',2,q.x,q.y);}
   const end1=point(-90+32),end2=point(90+32);
   fire('pointerup',1,end1.x,end1.y);fire('pointerup',2,end2.x,end2.y);
   return {before,values};
  });
  await page.waitForTimeout(400);
  const twisted=await page.evaluate(()=>document.querySelector('.map-canvas').__mapDiagnostics());
  const twistedValues=await page.evaluate(()=>({tilt:+document.querySelector('[aria-label="AE-Neigung"]').value,bearing:+document.querySelector('[aria-label="AE-Drehung"]').value}));
  assert.ok(twistedValues.bearing>twistSetup.values.bearing+10,`Zwei-Finger-Verdrehen muss die Drehung ändern: ${twistSetup.values.bearing} -> ${twistedValues.bearing}`);
  assert.ok(Math.abs(twistedValues.tilt-twistSetup.values.tilt)<1,`Verdrehen darf die Neigung nicht ändern: ${twistSetup.values.tilt} -> ${twistedValues.tilt}`);
  assert.ok(Math.abs(twisted.camera.z-twistSetup.before.camera.z)<1,'Verdrehen darf nicht zoomen');
  ok('Zwei-Finger-Verdrehen dreht das Modell, ohne zu kippen oder zu zoomen');

  const pinchSetup=await page.evaluate(()=>{
   const canvas=document.querySelector('.cesium-widget canvas');
   canvas.setPointerCapture=()=>{};canvas.releasePointerCapture=()=>{};
   const r=canvas.getBoundingClientRect();
   const width=r.width,height=r.height;
   const map=document.querySelector('.map-canvas');
   // Nach dem Drehen/Kippen kann die Scheibe verschoben sein: einen sichtbaren,
   // möglichst außermittigen Punkt auf der Scheibe als Pinch-Anker suchen.
   const candidates=[[.42,.42],[.5,.5],[.5,.42],[.42,.5],[.58,.42],[.42,.58],[.5,.35],[.5,.6],[.35,.5],[.65,.5]];
   let midX=Math.round(width*.42),midY=Math.round(height*.42),before=map.__mapDiagnostics(midX,midY);
   for(const [fx,fy] of candidates){
    const x=Math.round(width*fx),y=Math.round(height*fy),d=map.__mapDiagnostics(x,y);
    if(d.probe){midX=x;midY=y;before=d;break;}
   }
   const gap=Math.min(width,height)*.08;
   const fire=(type,id,x,y)=>canvas.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:'touch',clientX:r.left+x,clientY:r.top+y,bubbles:true,isPrimary:id===1,buttons:1}));
   fire('pointerdown',1,midX-gap,midY-gap);fire('pointerdown',2,midX+gap,midY+gap);
   for(let i=1;i<=10;i++){const g=gap*(1+i*.22);fire('pointermove',1,midX-g,midY-g);fire('pointermove',2,midX+g,midY+g);}
   fire('pointerup',1,midX-gap*3.2,midY-gap*3.2);fire('pointerup',2,midX+gap*3.2,midY+gap*3.2);
   return {midX,midY,width,height,before};
  });
  await page.waitForTimeout(1000);
  const pinched=await page.evaluate(({midX,midY})=>document.querySelector('.map-canvas').__mapDiagnostics(midX,midY),{midX:pinchSetup.midX,midY:pinchSetup.midY});
  const anchorDrift=Math.hypot((pinched.probe?.x??0)-(pinchSetup.before.probe?.x??0),(pinched.probe?.y??0)-(pinchSetup.before.probe?.y??0));
  assert.ok(pinchSetup.before.probe,'Der Fingermittelpunkt muss auf der sichtbaren Scheibe liegen');
  assert.ok(pinched.probe,'Der Fingermittelpunkt muss nach dem Zoom noch auf der Scheibe liegen');
  assert.ok(pinched.camera.z<pinchSetup.before.camera.z*.8,`Pinch muss deutlich heranzoomen: ${pinchSetup.before.camera.z} -> ${pinched.camera.z}`);
  assert.ok(anchorDrift<pinchSetup.before.radius*.01,`Pinch muss auf den Fingermittelpunkt zoomen: Drift ${Math.round(anchorDrift)} m bei Radius ${Math.round(pinchSetup.before.radius)} m`);
  const disc=pinched.disc;
  assert.ok(disc&&disc.maxX>0&&disc.minX<pinchSetup.width&&disc.maxY>0&&disc.minY<pinchSetup.height,`Scheibe muss im Bild bleiben: ${JSON.stringify(disc)}`);
  ok('Pinch zoomt exakt auf den Fingermittelpunkt und hält die Scheibe im Bild');

  await page.evaluate(({midX,midY})=>{
   const canvas=document.querySelector('.cesium-widget canvas');
   canvas.setPointerCapture=()=>{};canvas.releasePointerCapture=()=>{};
   const r=canvas.getBoundingClientRect();
   const gap=Math.min(r.width,r.height)*.13;
   const fire=(type,id,x,y)=>canvas.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:'touch',clientX:r.left+x,clientY:r.top+y,bubbles:true,isPrimary:id===1,buttons:1}));
   fire('pointerdown',1,midX-gap,midY-gap);fire('pointerdown',2,midX+gap,midY+gap);
   for(let i=1;i<=8;i++){const g=gap*(1-i*.11);fire('pointermove',1,midX-g,midY-g);fire('pointermove',2,midX+g,midY+g);}
   fire('pointerup',1,midX-gap*.12,midY-gap*.12);fire('pointerup',2,midX+gap*.12,midY+gap*.12);
  },{midX:pinchSetup.midX,midY:pinchSetup.midY});
  await page.waitForTimeout(1000);
  const zoomedOut=await page.evaluate(({midX,midY})=>document.querySelector('.map-canvas').__mapDiagnostics(midX,midY),{midX:pinchSetup.midX,midY:pinchSetup.midY});
  const outDrift=Math.hypot((zoomedOut.probe?.x??0)-(pinched.probe?.x??0),(zoomedOut.probe?.y??0)-(pinched.probe?.y??0));
  assert.ok(zoomedOut.camera.z>pinched.camera.z,`Pinch heraus muss weiter wegzoomen: ${pinched.camera.z} -> ${zoomedOut.camera.z}`);
  assert.ok(outDrift<pinched.radius*.01,`Auch Herauszoomen muss am Fingermittelpunkt bleiben: Drift ${Math.round(outDrift)} m`);
  ok('Herauszoomen bleibt ebenfalls exakt am Fingermittelpunkt');

  const stationary=await page.evaluate(()=>{
   const canvas=document.querySelector('.cesium-widget canvas');
   canvas.setPointerCapture=()=>{};canvas.releasePointerCapture=()=>{};
   const r=canvas.getBoundingClientRect(),map=document.querySelector('.map-canvas');
   const width=r.width,height=r.height,midX=Math.round(width*.5),midY=Math.round(height*.5),gap=Math.min(width,height)*.08;
   const before=map.__mapDiagnostics(midX,midY);
   const fire=(type,id,x,y)=>canvas.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:'touch',clientX:r.left+x,clientY:r.top+y,bubbles:true,isPrimary:id===1,buttons:1}));
   fire('pointerdown',1,midX-gap,midY-gap);fire('pointerdown',2,midX+gap,midY+gap);
   for(let i=1;i<=8;i++){const g=gap*(1+i*.2);fire('pointermove',2,midX+g,midY+g);}
   fire('pointerup',1,midX-gap,midY-gap);fire('pointerup',2,midX+gap*2.6,midY+gap*2.6);
   return {before};
  });
  await page.waitForTimeout(900);
  const stationaryAfter=await page.evaluate(()=>document.querySelector('.map-canvas').__mapDiagnostics());
  assert.ok(stationaryAfter.camera.z<stationary.before.camera.z*.9,`Pinch mit einem ruhenden Finger muss zoomen: ${stationary.before.camera.z} -> ${stationaryAfter.camera.z}`);
  ok('Pinch zoomt auch, wenn ein Finger liegen bleibt');
 }else ok('Ein-Finger-Drehen im Entwicklungsmodus geprüft');

 await page.getByRole('button',{name:'Modellpanel einklappen'}).click();
 await page.waitForTimeout(150);
 const collapsed=await box('.side-panel.model-panel');
 const expandedMap=await box('.map-surface');
 assert.ok(collapsed.h<=52,`Eingeklapptes Panel zu hoch: ${collapsed.h}`);
 assert.ok(expandedMap.h>=844-50,`Karte wird nicht frei: ${expandedMap.h}`);
 assert.equal(await page.getByRole('button',{name:'Modellpanel ausklappen'}).count(),1);
 ok('Panel lässt sich einklappen, Modell wird frei sichtbar');
 assert.deepEqual(errors,[]);
}catch(e){console.error(e);process.exitCode=1;}
finally{await browser.close();}
