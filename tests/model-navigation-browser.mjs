import assert from'node:assert/strict';import fs from'node:fs/promises';import{chromium}from'@playwright/test';
const b=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:1280,height:900}});const errors=[],checks=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().split('\n')[0]);});const ok=n=>{checks.push(n);console.log('OK',n)};
try{
 await p.goto(process.env.PREVIEW_URL||'http://localhost:4142');await p.getByRole('button',{name:'Modell öffnen',exact:true}).click();
 const toggle=p.getByRole('checkbox',{name:'Modell auf der Karte anzeigen',exact:true});await toggle.check();await p.waitForFunction(()=>!!document.querySelector('.native-model-diagnostics')?.__nativeModel?.());ok('Modell einschaltbar');
 await toggle.uncheck();await p.waitForFunction(()=>!document.querySelector('.native-model-diagnostics'));await p.getByRole('button',{name:'Modell öffnen',exact:true}).click();await p.getByRole('button',{name:'Modell öffnen',exact:true}).click();assert.equal(await toggle.isChecked(),false);ok('Ausblendung bleibt nach erneutem Panelöffnen erhalten');

 assert.equal(await p.locator('.model-nav-tabs').count(),0);assert.equal(await p.locator('.model-slider input[type=range]').count(),7);const hud=await p.evaluate(()=>[...document.querySelectorAll('.model-slider input[type=range]')].map(e=>e.getAttribute('aria-label')));for(const name of ['Himmelskugelradius','Modell Beobachter Breite','Modell Beobachter Länge'])assert.ok(hud.includes(name),`Regler fehlt: ${name}`);ok('Alle sieben Hauptregler ohne Reiter gleichzeitig vorhanden');
 assert.equal(await p.getByRole('button',{name:'Beobachter auf Karte wählen',exact:true}).count(),1);ok('Beobachter direkt aus den Hauptreglern auf der Karte wählbar');
 assert.equal(await p.locator('.model-more').evaluate(e=>e.open),false);ok('Seltene Schalter standardmäßig eingeklappt');
 await p.locator('.model-more>summary').click();
 await p.locator('.model-group>summary').filter({hasText:'Beobachter: Blick'}).click();
 await p.getByRole('button',{name:'Schrägansicht',exact:true}).click();let d=await p.evaluate(()=>document.querySelector('.map-canvas').__mapDiagnostics());assert.ok(d.direction.z<-.5&&d.direction.z>-.9);ok('Schrägansicht erreichbar');

 const look=p.getByRole('slider',{name:'Beobachter Blickrichtung',exact:true});await look.waitFor({state:'visible'});await p.getByRole('button',{name:'Vom Beobachter schauen',exact:true}).click();assert.ok(await p.evaluate(()=>!!document.querySelector('.map-canvas').__mapDiagnostics().observer));ok('Beobachterkamera über weitere Einstellungen erreichbar');

 for(const [width,height]of[[390,844],[320,640],[600,390]]){await p.setViewportSize({width,height});await p.evaluate(()=>document.querySelector('.model-panel-body').scrollTo(0,0));await p.waitForTimeout(300);const d=await p.evaluate(()=>{const m=document.querySelector('.map-canvas').getBoundingClientRect(),panel=document.querySelector('.model-panel').getBoundingClientRect();return{mh:m.height,mb:m.bottom,pt:panel.top,ph:panel.height,scroll:document.documentElement.scrollWidth,width:innerWidth};});assert.ok(d.mh>100,`Karte zu klein: ${d.mh}`);assert.ok(Math.abs(d.mb-d.pt)<=1,`Karte überlappt Panel: ${d.mb} / ${d.pt}`);assert.ok(d.ph<=height*.56,`Panel zu hoch: ${d.ph} bei ${height}`);assert.ok(d.scroll<=d.width+1);ok(`Karte und Reglerdock getrennt mobil ${width}x${height}`);}
 assert.deepEqual(errors,[]);await fs.writeFile('tests/model-navigation-results.json',JSON.stringify({checks,errors},null,2));
}catch(e){console.error(e);process.exitCode=1;}finally{await b.close();}
