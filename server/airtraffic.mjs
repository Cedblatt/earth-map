import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
for(const name of ['.env.local','.env']){const path=fileURLToPath(new URL('../'+name,import.meta.url));if(existsSync(path)&&typeof process.loadEnvFile==='function')process.loadEnvFile(path);}
/** OpenSky state vectors. Credentials and tokens never leave this Node module. */
export function createAirTrafficService({fetcher=(...args)=>fetch(...args),now=()=>Date.now(),env=process.env}={}){
 let snapshot=null,pending=null,token=null,tokenUntil=0,nextAttempt=0,lastError='',remaining=null,requests=[];
 const authenticated=()=>!!(env.OPENSKY_CLIENT_ID&&env.OPENSKY_CLIENT_SECRET);
 const minimum=()=>authenticated()?120:900;
 async function bearer(){
  if(!authenticated())return null;
  if(token&&tokenUntil>now()+30000)return token;
  const r=await fetcher('https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'client_credentials',client_id:env.OPENSKY_CLIENT_ID,client_secret:env.OPENSKY_CLIENT_SECRET}),signal:AbortSignal.timeout(20000)});
  if(!r.ok)throw Error('OpenSky-Anmeldung fehlgeschlagen. Serverkonfiguration prüfen.');
  const j=await r.json();if(typeof j.access_token!=='string')throw Error('Ungültige OpenSky-Anmeldeantwort.');token=j.access_token;tokenUntil=now()+Math.max(1,Number(j.expires_in)||300)*1000;return token;
 }
 function result(){return{source:'OpenSky Network',snapshot,authenticated:authenticated(),minimumInterval:minimum(),nextRequestAt:new Date(nextAttempt).toISOString(),remainingCredits:remaining,stale:!!snapshot&&(!!lastError||now()-snapshot.time*1000>120000),error:lastError||null};}
 async function get(){
  if(pending)return pending;
  if(now()<nextAttempt)return result();
  requests=requests.filter(t=>t>now()-86400000);
  const max=authenticated()?950:96;
  if(requests.length>=max){nextAttempt=requests[0]+86400000;lastError='Lokales Tagesbudget erreicht. Vorhandene Daten bleiben sichtbar.';return result();}
  nextAttempt=now()+minimum()*1000;
  pending=(async()=>{try{
   const access=await bearer();requests.push(now());
   const r=await fetcher('https://opensky-network.org/api/states/all',{headers:{Accept:'application/json',...(access?{Authorization:`Bearer ${access}`}:{})},signal:AbortSignal.timeout(45000)});
   const credits=r.headers.get('x-rate-limit-remaining');remaining=credits!==null&&Number.isFinite(Number(credits))?Number(credits):null;
   if(r.status===429){const wait=Number(r.headers.get('x-rate-limit-retry-after-seconds')??r.headers.get('retry-after'));nextAttempt=Math.max(nextAttempt,now()+(Number.isFinite(wait)&&wait>0?wait:3600)*1000);throw Error('OpenSky-API-Limit erreicht. Abrufe sind bis zur angegebenen Freigabe pausiert.');}
   if(r.status===401){token=null;tokenUntil=0;throw Error('OpenSky-Zugang abgewiesen. OAuth-Client auf dem Server prüfen.');}
   if(r.status===403)throw Error('OpenSky beschränkt diesen Zugang (HTTP 403).');
   if(!r.ok)throw Error(`OpenSky derzeit nicht verfügbar (HTTP ${r.status}).`);
   const data=await r.json();
   if(!Number.isFinite(data.time)||data.time>now()/1000+300||data.time<now()/1000-86400||!(data.states===null||Array.isArray(data.states)))throw Error('Ungültige oder zu alte OpenSky-Antwort.');
   const states=(data.states??[]).filter(s=>Array.isArray(s)&&typeof s[0]==='string'&&/^[a-f0-9]{6}$/i.test(s[0])&&Number.isFinite(s[5])&&Number.isFinite(s[6])&&Math.abs(s[5])<=180&&Math.abs(s[6])<=90).slice(0,40000);
   snapshot={time:data.time,retrievedAt:new Date(now()).toISOString(),states};lastError='';
   if(remaining!==null&&remaining<4){nextAttempt=Math.max(nextAttempt,now()+3600000);lastError='OpenSky-Credits fast aufgebraucht. Weitere Abrufe vorübergehend pausiert.';}
  }catch(e){lastError=e?.name==='TimeoutError'?'Zeitüberschreitung beim OpenSky-Abruf.':e instanceof Error?e.message:'OpenSky-Abruf fehlgeschlagen.';}
  finally{pending=null;}
  return result();})();return pending;
 }
 return{get};
}
const service=createAirTrafficService();
export async function airTrafficHandler(req,res){if(req.method!=='GET'){res.writeHead(405);res.end();return;}const data=await service.get();res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.end(JSON.stringify(data));}
export function airTrafficPlugin(){const configure=server=>{server.middlewares.use((req,res,next)=>{if(new URL(req.url??'/','http://localhost').pathname==='/api/airtraffic'){void airTrafficHandler(req,res).catch(()=>{if(!res.headersSent)res.writeHead(500);res.end(JSON.stringify({error:'Flugverkehrsdienst nicht verfügbar.'}));});}else next();});};return{name:'airtraffic-api',configureServer:configure,configurePreviewServer:configure};}
