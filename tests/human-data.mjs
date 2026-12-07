import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {getHumanTile,tileAddress} from '../server/human.mjs';
import {createAppServer} from '../server/start.mjs';
const results=[];async function test(name,fn){await fn();results.push(name);console.log('PASS',name);}
let server;
try{
 await test('Whitelist rejects invalid source and out-of-range tiles',async()=>{for(const v of [['fake',0,0,0],['population',7,0,0],['urban',1,9,0],['lights',-1,0,0]])assert.throws(()=>tileAddress(...v));});
 for(const kind of ['population','urban','lights'])await test(`Real NASA ${kind} 512px PNG and persistent cache`,async()=>{const t=await getHumanTile(kind,0,0,0);assert.equal(t.data.readUInt32BE(16),512);const old=globalThis.fetch;globalThis.fetch=async()=>{throw Error('offline test');};try{const cached=await getHumanTile(kind,0,0,0,{offline:true});assert.equal(cached.cache,'disk');assert.deepEqual(cached.data,t.data);}finally{globalThis.fetch=old;}});
 await test('Disk cache survives a separate Node process without network',async()=>{const r=spawnSync(process.execPath,['--input-type=module','-e',"import {getHumanTile} from './server/human.mjs';globalThis.fetch=async()=>{throw Error('offline')};const t=await getHumanTile('population',0,0,0,{offline:true});if(t.cache!=='disk')process.exit(2);"],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);});
 await test('Missing offline data fails explicitly instead of returning fake raster',async()=>{await assert.rejects(getHumanTile('population',6,79,39,{offline:true}),/lokal/);});
 await test('GHSL source attribution and WGS84 bounds',async()=>{const j=JSON.parse(await fs.readFile('public/data/human/cities.json','utf8'));assert.equal(j.year,2025);assert.equal(j.cities.length,524);assert(j.cities.some(c=>/Tokyo|Tokyo|Tōkyō/i.test(c.name)));const continents=[j.cities.some(c=>c.lon>120&&c.lat>20),j.cities.some(c=>c.lon< -60&&c.lat>20),j.cities.some(c=>c.lon>0&&c.lon<50&&c.lat<0),j.cities.some(c=>c.lon< -30&&c.lat<0)];assert(continents.every(Boolean));});
 await test('Production server delivers real PNG, provenance and errors',async()=>{server=createAppServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;const r=await fetch(base+'/api/human/tile/population/0/0/0.png');assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'image/png');assert.equal(r.headers.get('x-human-cache'),'disk');assert.equal((await r.arrayBuffer()).byteLength>1000,true);assert.equal((await fetch(base+'/api/human/tile/fake/0/0/0.png')).status,400);});
}finally{if(server)await new Promise(r=>server.close(r));await fs.writeFile('tests/human-data-results.json',JSON.stringify({results,date:new Date().toISOString()},null,2));}
