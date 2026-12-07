// Reproducible official metadata / urban-centre extraction. Run explicitly to refresh bundled data.
import fs from 'node:fs/promises';
const dir='public/data/human';await fs.mkdir(dir,{recursive:true});
async function text(u){const r=await fetch(u,{signal:AbortSignal.timeout(60000)});if(!r.ok)throw Error(`${r.status} ${u}`);return r.text();}
const palette=await text('https://gibs.earthdata.nasa.gov/colormaps/v1.3/GPW_Population_Density_2020.xml');
const entries=[...palette.matchAll(/<ColorMapEntry ([^>]+)\/>/g)].map(m=>Object.fromEntries([...m[1].matchAll(/([\w]+)="([^"]*)"/g)].map(x=>[x[1],x[2]]))).filter(e=>e.value&&e.rgb&&e.transparent!=='true').map(e=>({rgb:e.rgb.split(',').map(Number),value:e.value}));
await fs.writeFile(dir+'/population-palette.json',JSON.stringify(entries));
const source=JSON.parse(await text('https://human-settlement.emergency.copernicus.eu/data/ucdb2024/HDC2024_wid.geojson'));
if(!source.crs?.properties?.name?.endsWith('3857'))throw Error('Unexpected UCDB CRS');
function ring(points){const out=[];for(let i=0;i<points.length;i++){const p=points[i],lon=p[0]/6378137*180/Math.PI,lat=(2*Math.atan(Math.exp(p[1]/6378137))-Math.PI/2)*180/Math.PI;const last=out.at(-1);if(!last||Math.hypot(lon-last[0],lat-last[1])>.008||i===points.length-1)out.push([+lon.toFixed(5),+lat.toFixed(5)]);}if(out.length<4)return points.map(p=>[+(p[0]/6378137*180/Math.PI).toFixed(5),+((2*Math.atan(Math.exp(p[1]/6378137))-Math.PI/2)*180/Math.PI).toFixed(5)]);out[out.length-1]=out[0];return out;}
const cities=source.features.filter(f=>f.properties.P25>=1e6).map(f=>({id:f.id,name:f.properties.UC_NM_MN,population:f.properties.P25,lon:f.properties.GCPNT_LON,lat:f.properties.GCPNT_LAT,polygons:(f.geometry.type==='MultiPolygon'?f.geometry.coordinates:[f.geometry.coordinates]).map(p=>p.map(ring))}));
await fs.writeFile(dir+'/cities.json',JSON.stringify({source:'JRC GHSL UCDB R2024A, HDC2024_wid',definition:'Urbane Zentren nach GHSL; Bevölkerung 2025, keine administrativen Stadtgrenzen',crs:'EPSG:4326',year:2025,cities}));
console.log({classes:entries.length,cities:cities.length,megacities:cities.filter(c=>c.population>=1e7).length,bytes:JSON.stringify(cities).length});
