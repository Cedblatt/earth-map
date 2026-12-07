import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const root=process.cwd();
const pngSize=file=>{
  const header=readFileSync(file).subarray(0,24);
  assert.equal(header.subarray(1,4).toString('ascii'),'PNG',`${file} ist kein PNG`);
  return {width:header.readUInt32BE(16),height:header.readUInt32BE(20)};
};
const passes=[];
const ok=name=>{passes.push(name);console.log('PASS',name);};

const icons={
  'favicon-32.png':{width:32,height:32},
  'favicon-64.png':{width:64,height:64},
  'apple-touch-icon.png':{width:180,height:180},
  'icon-192.png':{width:192,height:192},
  'icon-512.png':{width:512,height:512},
  'brand-96.png':{width:96,height:96}
};
for(const [name,size] of Object.entries(icons))assert.deepEqual(pngSize(resolve(root,'public/icons',name)),size,`${name} hat die falsche Größe`);
ok('Web-Symbole in allen erwarteten Größen');

const html=readFileSync(resolve(root,'index.html'),'utf8');
assert.ok(html.includes('rel="manifest" href="/manifest.webmanifest"'),'Manifest fehlt im HTML');
assert.ok(html.includes('rel="apple-touch-icon"'),'Apple-Touch-Icon fehlt');
assert.ok(html.includes('/icons/favicon-32.png'),'Favicon fehlt');
assert.ok(html.includes('content="#010417"'),'Theme-Farbe passt nicht zum Logo');
ok('HTML verknüpft Logo, Favicon und Manifest');

const manifest=JSON.parse(readFileSync(resolve(root,'public/manifest.webmanifest'),'utf8'));
assert.equal(manifest.name,'Weltkarte');
assert.equal(manifest.theme_color,'#010417');
assert.ok(manifest.icons.some(icon=>icon.src==='/icons/icon-192.png'));
assert.ok(manifest.icons.some(icon=>icon.src==='/icons/icon-512.png'&&icon.purpose.includes('maskable')));
ok('Web-Manifest beschreibt installierbare Symbole');

for(const [folder,size] of [['mdpi',48],['hdpi',72],['xhdpi',96],['xxhdpi',144],['xxxhdpi',192]]){
  const base=resolve(root,`android-test/android/app/src/main/res/mipmap-${folder}`);
  assert.deepEqual(pngSize(resolve(base,'ic_launcher.png')),{width:size,height:size});
  assert.deepEqual(pngSize(resolve(base,'ic_launcher_round.png')),{width:size,height:size});
  assert.deepEqual(pngSize(resolve(base,'ic_launcher_foreground.png')),{width:size*2.25,height:size*2.25});
}
ok('Android-Launcher, Rundsymbol und Adaptive-Symbol für alle Dichten');

const res=resolve(root,'android-test/android/app/src/main/res');
assert.ok(existsSync(resolve(res,'drawable-port-xxxhdpi/splash.jpg')),'Portrait-Splash fehlt');
assert.ok(existsSync(resolve(res,'drawable-land-xxxhdpi/splash.jpg')),'Landscape-Splash fehlt');
assert.ok(!existsSync(resolve(res,'drawable-port-xxxhdpi/splash.png')),'Altes Capacitor-Splash ist noch vorhanden');
ok('Splashscreen nutzt das neue Logo');

console.log(`\n${passes.length} Logo-Prüfungen bestanden.`);
