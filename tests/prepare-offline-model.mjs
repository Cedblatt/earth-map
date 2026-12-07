import{hardenLocalModel}from'../server/local-model-document.mjs';
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {chromium} from '@playwright/test';import {originalModelHtml,sandboxHistoryDocument} from '../server/original-model.mjs';
const root=path.resolve('public/offline-model');fs.mkdirSync(root,{recursive:true});const target='https://adl.place/shanes-fe-model';
let html=await originalModelHtml();const assets=new Map();const browser=await chromium.launch({headless:true});const page=await browser.newPage();const requests=new Set();
page.on('request',r=>{if(r.url().startsWith('https://adl.place/'))requests.add(r.url());});
await page.goto(target,{waitUntil:'domcontentloaded',timeout:90000});await page.waitForTimeout(7000);
const urls=await page.evaluate(()=>Array.from(document.querySelectorAll('img,link[rel=stylesheet]')).map(e=>e.src||e.href));await browser.close();
for(const u of urls)requests.add(u);
// Also catch lazy images named inside the actual application, not only initial requests.
for(const m of html.matchAll(/["'`]([^"'`\s<>]+\.(?:png|jpe?g|gif|webp|svg|ico)(?:\?[^"'`\s<>]*)?)["'`]/gi))try{requests.add(new URL(m[1],target).href);}catch{}
async function download(url){
 if(assets.has(url))return assets.get(url);const parsed=new URL(url);if(parsed.origin!=='https://adl.place')throw Error('Unexpected external asset '+url);
 const ext=path.extname(parsed.pathname)||'.bin',name=crypto.createHash('sha256').update(url).digest('hex').slice(0,16)+ext;
 assets.set(url,name);const response=await fetch(url,{signal:AbortSignal.timeout(45000)});if(!response.ok){if(response.status===404){const placeholder='missing-icon.svg';fs.writeFileSync(path.join(root,placeholder),'<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');assets.set(url,placeholder);console.warn('Original missing decorative icon:',url);return placeholder;}throw Error(`${response.status} ${url}`);}let bytes=Buffer.from(await response.arrayBuffer());
 if(ext==='.css'){let css=bytes.toString();for(const match of [...css.matchAll(/url\(\s*["']?([^)'"\s]+)["']?\s*\)/g)]){if(match[1].startsWith('data:'))continue;const local=await download(new URL(match[1],url).href);css=css.replaceAll(match[1],local);}bytes=Buffer.from(css);}
 fs.writeFileSync(path.join(root,name),bytes);console.log(name,bytes.length,url);return name;
}
for(const url of requests){if(/\.(?:png|jpe?g|gif|webp|svg|ico|css)(?:\?|$)/i.test(url))await download(url);}
for(const [url,name]of assets){const u=new URL(url);html=html.replaceAll(url,name).replaceAll(u.pathname,name);const rel=path.posix.relative('/',u.pathname);html=html.replaceAll('"'+rel+'"','"'+name+'"').replaceAll("'"+rel+"'","'"+name+"'");}
// One standalone document also works inside an opaque sandbox offline: no
// subresource needs a service-worker controller inside the isolated frame.
for(const [url,name]of assets){const file=path.join(root,name);if(!fs.existsSync(file))continue;const ext=path.extname(name);if(ext==='.css'){const css=fs.readFileSync(file,'utf8');html=html.replace(new RegExp('<link[^>]*href=[\\\"\\\']'+name.replaceAll('.','\\\\.')+'[\\\"\\\'][^>]*>','g'),()=>'<style>'+css+'</style>');}else{const mime={'.png':'image/png','.gif':'image/gif','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon','.webp':'image/webp'}[ext]||'application/octet-stream';html=html.replaceAll(name,'data:'+mime+';base64,'+fs.readFileSync(file).toString('base64'));}}
html=html.replace(/<base\b[^>]*>/gi,'');
// External JS was already inlined by originalModelHtml. Disallow any network in
// this bundled document: a missed asset must be discovered by the offline test.
html=html.replace('<head>','<head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' \'unsafe-eval\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data: blob:; font-src \'self\' data:; connect-src \'none\'; base-uri \'self\'">');
html=sandboxHistoryDocument(html);
html=html.replace(/<head\b[^>]*>/i,h=>h+`<script id="model-local-navigation">document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a');if(a&&a.getAttribute('href')&&!a.getAttribute('href').startsWith('#'))e.preventDefault();},true);</script>`);
fs.writeFileSync(path.join(root,'index.html'),html);const files=fs.readdirSync(root).filter(n=>n!=='manifest.json').map(name=>({url:'/offline-model/'+name,bytes:fs.statSync(path.join(root,name)).size}));
fs.writeFileSync(path.join(root,'manifest.json'),JSON.stringify({source:target,preparedAt:new Date().toISOString(),license:'https://adl.place/license',files},null,2));console.log('Offline original prepared',files.length,'files',files.reduce((s,f)=>s+f.bytes,0),'bytes');
