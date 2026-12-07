import assert from 'node:assert/strict';
import fs from 'node:fs';
import {getRuns,getFrame} from '../server/weather.mjs';
import {createAppServer} from '../server/start.mjs';
const result={checks:[],fields:[]};
const log=name=>{result.checks.push(name);console.log('PASS',name);};
try{
 const run=await getRuns();assert.ok(run.run);assert.equal(run.hours.length,25);log('NOAA-Inventar: vollständiger Modelllauf und 25 Vorhersagezeiten');
 for(const [layer,level,hour] of [['wind','surface',0],['wind','850',3],['wind','500',3],['wind','250',3],['temperature','surface',0],['temperature','850',3],['temperature','500',3],['temperature','250',3],['precipitation','surface',0],['precipitation','surface',72],['pressure','surface',72]]){
  const started=performance.now();const frame=await getFrame(run.run,hour,layer,level);
  assert.equal(frame.grid.nx*frame.grid.ny,65160);assert.equal(frame.validTime,new Date(Date.parse(frame.runTime)+hour*3600000).toISOString());
  for(const values of Object.values(frame.fields)){assert.equal(values.length,65160);assert.ok(values.some(v=>v!==null&&v!==0));}
  if(layer==='precipitation')assert.ok(frame.fields.value.some(v=>v>0&&v<.001),'Leichter Niederschlag darf nicht wegrunden.');
  const repeat=await getFrame(run.run,hour,layer,level);assert.equal(frame,repeat);
  result.fields.push({layer,level,hour,ms:Math.round(performance.now()-started),validTime:frame.validTime});log(`${layer}, ${level}, +${hour} h: echte NOAA-Werte, Zeitstempel und Cache`);
 }
 await assert.rejects(()=>getFrame('../bad',0,'wind','surface'));await assert.rejects(()=>getFrame(run.run,999,'wind','surface'));log('Ungültige Auswahl vor NOAA-Abruf abgefangen');
 const app=createAppServer();await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
 try{
  const base=`http://127.0.0.1:${app.address().port}`;
  const html=await fetch(base+'/');assert.equal(html.status,200);assert.ok((await html.text()).includes('<div id="root">'));
  const api=await fetch(base+'/api/weather/runs');assert.equal(api.status,200);assert.equal((await api.json()).run,run.run);
  const frame=await fetch(`${base}/api/weather/frame?run=${run.run}&hour=0&layer=wind&level=surface`);assert.equal(frame.status,200);assert.equal((await frame.json()).fields.u.length,65160);
  const invalid=await fetch(`${base}/api/weather/frame?run=nope&hour=0&layer=wind&level=surface`);assert.equal(invalid.status,502);
  log('Node-Produktionsserver: gebautes Frontend, Wetter-API und Fehlerantwort');
 }finally{await new Promise(resolve=>app.close(resolve));}
}finally{fs.writeFileSync('tests/weather-data-results.json',JSON.stringify(result,null,2));}
