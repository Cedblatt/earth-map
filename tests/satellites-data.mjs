import assert from 'node:assert/strict';
import fs from 'node:fs';
import {getSatellites,GROUPS} from '../server/satellites.mjs';
import {createAppServer} from '../server/start.mjs';
const checks=[],counts={};const log=x=>{checks.push(x);console.log('PASS',x);};let server;
try{
 const data=await getSatellites('stations');assert(data.records.some(r=>Number(r.NORAD_CAT_ID)===25544));assert(Number.isFinite(Date.parse(data.retrievedAt)));log('CelesTrak stations: aktuelle GP-JSON-Elemente einschließlich ISS');
 const cached=await getSatellites('stations',()=>{throw Error('Cache wurde nicht verwendet');});assert(cached.cached);assert.equal(cached.retrievedAt,data.retrievedAt);log('Zwei-Stunden-Cache ohne erneuten Quellenabruf');
 for(const group of GROUPS){const value=await getSatellites(group);counts[group]=value.records.length;assert(value.records.length>0);assert(value.records.every(r=>r.MEAN_MOTION>0&&r.NORAD_CAT_ID));}log('Alle angebotenen tatsächlichen CelesTrak-Gruppen abrufbar');
 const individual=await getSatellites('id:25544');assert.equal(Number(individual.records[0].NORAD_CAT_ID),25544);log('NORAD-Einzelabruf');
 await assert.rejects(getSatellites('unbekannt'));log('Unzulässige Quellenparameter abgewiesen');
 const realNow=Date.now;let calls=0;
 const mock=async()=>{calls++;await new Promise(r=>setTimeout(r,20));return{ok:true,text:async()=>JSON.stringify(data.records.slice(0,1))};};
 try{const both=await Promise.all([getSatellites('id:99999991',mock),getSatellites('id:99999991',mock)]);assert.equal(calls,1);assert.equal(both[0].retrievedAt,both[1].retrievedAt);log('Gleichzeitige identische Anfragen zusammengefasst');
 Date.now=()=>realNow()+3*3600000;const stale=await getSatellites('id:99999991',async()=>{throw Error('Test-Netzausfall');});assert(stale.stale);assert(stale.records.length);log('Bei Ausfall gekennzeichneter Rückfall auf vorhandene Bahnelemente');}finally{Date.now=realNow;}
 server=createAppServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
 const response=await fetch(base+'/api/satellites?group=stations');assert.equal(response.status,200);assert((await response.json()).records.some(r=>Number(r.NORAD_CAT_ID)===25544));assert.equal((await fetch(base+'/api/satellites?group=invalid')).status,400);assert.equal((await fetch(base+'/')).status,200);log('Node-Produktionsserver: Satelliten-API, Eingabevalidierung und dist');
}catch(e){console.error(e);process.exitCode=1;checks.push('FEHLER: '+e.message);}finally{if(server)await new Promise(resolve=>server.close(resolve));fs.writeFileSync('tests/satellites-data-results.json',JSON.stringify({checks,counts},null,2));}
