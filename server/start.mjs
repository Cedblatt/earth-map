import { originalModelHandler } from './original-model.mjs';
import { airTrafficHandler } from './airtraffic.mjs';
import { humanHandler } from './human.mjs';
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { weatherHandler } from './weather.mjs';
import { satelliteHandler } from './satellites.mjs';
import { oceanHandler } from './ocean.mjs';
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.geojson':'application/geo+json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.wasm':'application/wasm','.woff2':'font/woff2'};
export function createAppServer(){return createServer(async(req,res)=>{
  try{
    res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Methods','GET,HEAD,OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type,Authorization');
    if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
    if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return;}
    const pathname=new URL(req.url??'/','http://localhost').pathname;
    if(pathname==='/api/health'){res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*','Cache-Control':'no-store'});res.end(JSON.stringify({ok:true,service:'earth-map',time:new Date().toISOString()}));return;}
    if(pathname==='/api/original-model'){await originalModelHandler(req,res);return;}
    if(pathname==='/api/airtraffic'){await airTrafficHandler(req,res);return;}
    if(pathname.startsWith('/api/human/')){await humanHandler(req,res);return;}
    if(pathname==='/api/ocean'){await oceanHandler(req,res);return;}
    if(pathname==='/api/satellites'){await satelliteHandler(req,res);return;}
    if(pathname.startsWith('/api/weather/')){await weatherHandler(req,res);return;}
    if(pathname.startsWith('/api/')){res.writeHead(404);res.end();return;}
    let file=resolve(root,'.'+decodeURIComponent(pathname));
    if(file!==resolve(root)&&!file.startsWith(resolve(root)+sep)){res.writeHead(403);res.end();return;}
    try{if(!(await stat(file)).isFile())file=resolve(root,'index.html');}catch{file=resolve(root,'index.html');}
    res.setHeader('Content-Type',mime[extname(file)]??'application/octet-stream');
    res.setHeader('Cache-Control',file.includes(`${sep}assets${sep}`)?'public, max-age=31536000, immutable':'no-cache');
    if(req.method==='HEAD'){res.end();return;}
    const stream=createReadStream(file);stream.on('error',()=>{if(!res.headersSent)res.writeHead(500);res.end();});stream.pipe(res);
  }catch{res.writeHead(500);res.end('Serverfehler.');}
});}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT??3000);
  createAppServer().listen(port,'0.0.0.0',()=>{
    console.log(`Anwendung bereit auf Port ${port}`);
    console.log(`Am PC:            http://localhost:${port}`);
    for(const [name,addresses] of Object.entries(networkInterfaces()))for(const address of addresses??[]){
      if(address.family==='IPv4'&&!address.internal)console.log(`Im WLAN (${name}): http://${address.address}:${port}`);
    }
  });
}
