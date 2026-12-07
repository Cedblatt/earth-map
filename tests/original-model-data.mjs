import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {modelOnlyDocument} from '../server/original-model.mjs';
import {createAppServer} from '../server/start.mjs';
const source=fs.readFileSync('research/rea/current-target.html','utf8');
const html=modelOnlyDocument(source);
assert.ok(html.includes('<base href="https://adl.place/shanes-fe-model">'));
assert.ok(html.includes('CreateFeGraph'));
assert.ok(html.includes('js/EarthMap.js'));
assert.ok(!html.includes('H_Purpose_of_the_Model'));
assert.ok(!html.includes('MathJax.js'));
assert.ok(html.includes('model-credit'));
const current=modelOnlyDocument(fs.readFileSync('research/rea/original-current-check.html','utf8'));
assert.ok(current.includes('DomeDemoTabs'));
assert.ok(!current.includes('H_Important_Note'));
assert.ok(current.indexOf('<base ')<current.indexOf('<script'));
assert.throws(()=>modelOnlyDocument('<html>Changed upstream</html>'));
console.log('OK Modellblock, Originalskripte, Quellenhinweis und Abbruch bei geändertem DOM');
const fetchOriginal=globalThis.fetch;let requests=0;
globalThis.fetch=async(url,options)=>{if(String(url)==='https://adl.place/shanes-fe-model'){requests++;return new Response(source);}return fetchOriginal(url,options);};
const server=createAppServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{const url=`http://127.0.0.1:${server.address().port}/api/original-model`;for(let i=0;i<2;i++){const r=await fetchOriginal(url);assert.equal(r.status,200);assert.ok(r.headers.get('content-security-policy').includes('sandbox allow-scripts allow-popups;'));assert.ok(!r.headers.get('content-security-policy').includes('allow-same-origin'));assert.ok((await r.text()).includes('CreateFeGraph'));}assert.equal(requests,1);console.log('OK Produktionsroute, Quellcache und isolierte Sandbox');}finally{globalThis.fetch=fetchOriginal;await new Promise(r=>server.close(r));}
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'earth-original-'));const previous=process.env.ORIGINAL_MODEL_CACHE_DIR;
try{process.env.ORIGINAL_MODEL_CACHE_DIR=temp;fs.writeFileSync(path.join(temp,'model-v2.html'),current);globalThis.fetch=async()=>{throw Error('Controlled offline');};const fresh=await import('../server/original-model.mjs?offline-test='+Date.now());assert.equal(await fresh.originalModelHtml(),current);console.log('OK Aktuelle Quellstruktur und öffentlicher Diskcache nach Neustart bei Quellausfall');}finally{globalThis.fetch=fetchOriginal;if(previous===undefined)delete process.env.ORIGINAL_MODEL_CACHE_DIR;else process.env.ORIGINAL_MODEL_CACHE_DIR=previous;fs.rmSync(temp,{recursive:true,force:true});}
