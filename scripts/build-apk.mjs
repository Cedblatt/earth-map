import {spawnSync} from 'node:child_process';
import {copyFileSync, existsSync, readdirSync, readFileSync, statSync} from 'node:fs';
import {resolve} from 'node:path';

const root=resolve(import.meta.dirname,'..');
const android=resolve(root,'android-test');
let apiBase=(process.env.API_BASE||process.env.VITE_API_BASE||'').trim();

if(apiBase){
  const url=new URL(apiBase);
  if(!['http:','https:'].includes(url.protocol))throw Error('API_BASE muss mit http:// oder https:// beginnen.');
  // Nur die Origin einbauen; Pfade/Anführungszeichen würden die URL-Zusammensetzung stören.
  apiBase=url.origin;
  console.log(`Live-Daten-Server wird fest eingebaut: ${apiBase}`);
}else{
  console.warn('Hinweis: Ohne API_BASE enthält die APK keine Serveradresse und kann keine Live-Daten laden.');
}

// Windows startet .cmd/.bat nur über die Shell. Dabei müssen Argumente mit
// Leerzeichen (z. B. "Friday Code") selbst in Anführungszeichen stehen.
const shell=process.platform==='win32';
const quote=value=>/\s/.test(value)?`"${value}"`:value;

function run(command,args,cwd=root,env={}){
  const result=spawnSync(shell?quote(command):command,shell?args.map(quote):args,{cwd,stdio:'inherit',env:{...process.env,...env},shell});
  if(result.error)throw result.error;
  if(result.status!==0)throw Error(`${command} ${args.join(' ')} ist fehlgeschlagen.`);
}

const buildEnv=apiBase?{VITE_API_BASE:apiBase}:{};
run(shell?'npm.cmd':'npm',['run','build'],root,buildEnv);

if(apiBase){
  const assets=resolve(root,'dist/assets');
  const bundle=readdirSync(assets).find(name=>/^index-.*\.js$/.test(name));
  if(!bundle)throw Error('Gebautes App-Bundle nicht gefunden.');
  if(!readFileSync(resolve(assets,bundle),'utf8').includes(apiBase))throw Error(`Serveradresse ${apiBase} wurde nicht in das App-Bundle eingebaut.`);
  console.log('Serveradresse im App-Bundle geprüft.');
}

run(process.execPath,[resolve(android,'node_modules/@capacitor/cli/bin/capacitor'),'sync','android'],android);
run(shell?'gradlew.bat':'./gradlew',['assembleDebug','--console=plain'],resolve(android,'android'));

const output=resolve(android,'android/app/build/outputs/apk/debug');
const apk=readdirSync(output).find(name=>name.endsWith('.apk'));
if(!apk||!existsSync(resolve(output,apk)))throw Error('Keine Debug-APK gefunden.');
const target=resolve(root,'Weltkarte.apk');
copyFileSync(resolve(output,apk),target);
const size=(statSync(target).size/1024/1024).toFixed(1);
console.log(`Fertig: Weltkarte.apk (${size} MB)${apiBase?` · Live-Server ${apiBase}`:' · ohne Live-Server'}`);
