import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
const SOURCE='https://adl.place/shanes-fe-model';
const CACHE=resolve(process.env.ORIGINAL_MODEL_CACHE_DIR||'.cache/original-model','model-v2.html');
let cache=null,pending=null;
// The external model stores sharing URLs in history. Opaque sandbox origins cannot
// navigate history to that URL; retain state locally without weakening the sandbox.
export function sandboxHistoryDocument(html){
 if(html.includes('id="model-history-guard"'))return html;
 const guard=`<script id="model-history-guard">(function(){['pushState','replaceState'].forEach(function(name){var original=history[name];history[name]=function(state,title,url){try{return original.apply(history,arguments);}catch(error){if(error.name!=='SecurityError')throw error;return original.call(history,state,title);}};});})();</script>`;
 return html.replace(/<head\b[^>]*>/i,head=>head+guard);
}
const bridge=String.raw`<script>(function(){var done=false,checking=false;function send(status){if(done)return;done=true;parent.postMessage({type:'original-model',status:status},'*');}window.addEventListener('error',function(e){if(e.message)send('error');});window.addEventListener('unhandledrejection',function(){send('error');});var started=Date.now();var timer=setInterval(function(){if(done){clearInterval(timer);return;}if(Date.now()-started>18000){send('error');clearInterval(timer);return;}var c=document.querySelector('canvas');if(!c||c.width<100||c.height<100||document.querySelectorAll('input').length<10)return;try{var ctx=c.getContext('2d');if(!ctx)return;var d=ctx.getImageData(0,0,c.width,c.height).data,base=-1,n=0;for(var i=0;i<d.length;i+=Math.max(4,Math.floor(d.length/16000/4)*4)){if(!d[i+3])continue;var rgb=(d[i]<<16)|(d[i+1]<<8)|d[i+2];if(base<0)base=rgb;if(rgb!==base&&++n>20){send('ready');break;}}}catch(e){if(e.name==='SecurityError'&&!checking){checking=true;try{if(typeof FeDomeApp!=='undefined'&&FeDomeApp.GraphObject){FeDomeApp.Draw(FeDomeApp.GraphObject);send('ready');}}catch(drawError){send('error');}checking=false;}}},250);})();</script>`;
export function modelOnlyDocument(html){
 const legacy=html.indexOf('<div class="app"');
 const anchor=html.search(/<a\b[^>]*id=["']App["'][^>]*>/i);
 const start=legacy>=0?legacy:anchor>=0?html.indexOf('<script',anchor):-1;
 const control=html.indexOf('create control panels',start);
 const marker=control>=0?control:-1,scriptEnd=html.indexOf('</script>',marker);
 if(start<0||marker<0||scriptEnd<0||!html.includes('FeDomeApp'))throw Error('Die Struktur der Originalseite hat sich geändert.');
 const head=html.slice(0,html.indexOf('</head>')).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,tag=>/MathJax|text\/x-mathjax-config/i.test(tag)?'':tag).replace(/<head>/i,'<head><base href="'+SOURCE+'">').replace(/<script\b[^>]*>\s*if\(\s*window\.top[\s\S]*?<\/script>/gi,'');
 return head+'<style>html,body{margin:0!important;padding:0!important;background:#fff!important;color:#111!important}body{width:auto!important;max-width:none!important}.app{max-width:1180px!important;width:100%!important;margin:0 auto!important}.original-credit{font:11px system-ui;padding:8px;clear:both}#FeGraph{width:100%!important}.noprint,nav{display:none!important}</style>'+bridge+'</head><body>'+html.slice(start,scriptEnd+9)+'</div><footer id="model-credit" class="original-credit">Modell: Shane · Code: Walter Bislin <a target="_blank" rel="noopener" href="'+SOURCE+'">Quelle</a> · <a target="_blank" rel="noopener" href="https://creativecommons.org/licenses/by/4.0/">Lizenz</a></footer></body></html>';
}
export async function originalModelHtml(){
 if(cache&&Date.now()-cache.time<3600000)return cache.html;
 if(pending)return pending;
 pending=(async()=>{
  const signal=AbortSignal.timeout(18000);
  try{
   const r=await fetch(SOURCE,{signal,headers:{'User-Agent':'EarthMap-Model-Viewer/1.0'}});if(!r.ok)throw Error('Original HTTP '+r.status);
   let html=modelOnlyDocument(await r.text());
   const tags=[...html.matchAll(/<script\b[^>]*src=["']([^"']+)["'][^>]*>\s*<\/script>/gi)];
   const scripts=await Promise.all(tags.map(async match=>{const url=new URL(match[1],SOURCE);if(url.origin!=='https://adl.place'||!url.pathname.startsWith('/js/'))throw Error('Nicht unterstützte Originalabhängigkeit');const response=await fetch(url,{signal});if(!response.ok)throw Error('Originalskript HTTP '+response.status);return [match[0],'<script>\n'+(await response.text()).replace(/<\/script/gi,'<\\/script')+'\n</script>'];}));
   for(const [tag,script]of scripts)html=html.replace(tag,()=>script);
   cache={time:Date.now(),html};
   try{await mkdir(dirname(CACHE),{recursive:true});const temp=CACHE+'.tmp';await writeFile(temp,html);await rename(temp,CACHE);}catch{/* The public cache is optional. */}
   return html;
  }catch(error){if(cache)return cache.html;try{const html=await readFile(CACHE,'utf8');if(html.includes('original-model')&&html.includes('FeDomeApp')){cache={html,time:0};return html;}}catch{/* No previous public document. */}throw error;}
 })().finally(()=>{pending=null;});return pending;
}
export async function handleOriginalModel(req,res){if(!req.url?.startsWith('/api/original-model'))return false;res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Content-Security-Policy',"sandbox allow-scripts allow-popups;");try{res.end(sandboxHistoryDocument(await originalModelHtml()));}catch{res.statusCode=502;res.end('<!doctype html><html lang="de"><meta charset="utf-8"><body style="font:16px system-ui;padding:24px">Das Originalmodell ist momentan nicht erreichbar. Bitte erneut laden oder <a href="https://adl.place/shanes-fe-model" target="_blank" rel="noopener">Original öffnen</a>.<script>parent.postMessage({type:"original-model",status:"error"},"*")</script></body></html>');}return true;}
export function originalModelPlugin(){const attach=server=>{server.middlewares.use((req,res,next)=>{handleOriginalModel(req,res).then(handled=>{if(!handled)next();}).catch(next);});};return{name:'original-model',configureServer:attach,configurePreviewServer:attach};}

export const originalModelHandler=handleOriginalModel;
