/* Explicit app/model download only. Never cache credentials or live API responses. */
const PREFIX='earth-offline-v1-';
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('message',event=>{const port=event.ports[0];if(!port)return;
 event.waitUntil((async()=>{try{
 if(event.data.type==='status'){const names=(await caches.keys()).filter(n=>n.startsWith(PREFIX)&&!n.endsWith('-partial'));port.postMessage({type:'status',ready:names.length>0});return;}
 if(event.data.type==='remove'){for(const n of await caches.keys())if(n.startsWith(PREFIX))await caches.delete(n);port.postMessage({type:'removed'});return;}
 if(event.data.type!=='download')return;
 const response=await fetch('/offline-manifest.json',{cache:'no-store'});if(!response.ok)throw Error('Offline-Download ist nur im Produktionsbuild verfügbar.');const m=await response.json();
 const name=PREFIX+m.version,staging=name+'-partial';await caches.delete(staging);const cache=await caches.open(staging);let done=0,bytes=0;
 const queue=[...m.files];let failure;await Promise.all(Array.from({length:4},async()=>{while(queue.length&&!failure){const f=queue.shift();try{const url=new URL(f.url,self.location.origin);if(url.origin!==self.location.origin||url.pathname.startsWith('/api/'))throw Error('Ungültiger Offlinepfad');let r;for(let attempt=0;attempt<3;attempt++){try{r=await fetch(url.href,{cache:'reload'});if(!r.ok)throw Error('HTTP '+r.status);break;}catch(error){if(attempt===2)throw error;}}await cache.put(url.href,r);done++;bytes+=f.bytes;port.postMessage({type:'progress',done,total:m.files.length,bytes,totalBytes:m.bytes});}catch(e){failure=e;}}}));if(failure)throw failure;
 // Cache names become committed only after the complete download succeeds.
 await caches.delete(name);const committed=await caches.open(name);for(const r of await cache.keys())await committed.put(r,await cache.match(r));await caches.delete(staging);
 for(const old of await caches.keys())if(old.startsWith(PREFIX)&&old!==name)await caches.delete(old);
 port.postMessage({type:'complete',bytes:m.bytes});
 }catch(e){port.postMessage({type:'error',message:e.message||String(e)});}})());
});
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/')||url.pathname.startsWith('/@')||url.pathname==='/sw.js'||url.pathname==='/offline-manifest.json')return;
 event.respondWith((async()=>{const names=(await caches.keys()).filter(n=>n.startsWith(PREFIX)&&!n.endsWith('-partial'));if(names.length){const cache=await caches.open(names[names.length-1]);const key=new URL(url);key.search='';if(event.request.mode==='navigate'&&!key.pathname.startsWith('/offline-model/'))key.pathname='/index.html';const hit=await cache.match(key.href);if(key.pathname==='/offline-model/index.html'){try{const fresh=await fetch(event.request,{cache:'no-store',signal:AbortSignal.timeout(5000)});if(fresh.ok){await cache.put(key.href,fresh.clone());return fresh;}}catch{}if(hit)return hit;}if(hit)return hit;}return fetch(event.request);})());
});
