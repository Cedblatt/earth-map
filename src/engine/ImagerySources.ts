export const WORLD_IMAGERY_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
export const WORLD_IMAGERY_MAX_LEVEL = 18;
export const WORLD_IMAGERY_CREDIT = 'Tiles © Esri — Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community';
export const worldImageryUrl = (z:number,x:number,y:number) => WORLD_IMAGERY_URL.replace('{z}',String(z)).replace('{x}',String(x)).replace('{y}',String(y));
export const GIBS='https://gibs.earthdata.nasa.gov/wmts/epsg4326/best';
export const satelliteUrl=(z:number,x:number,y:number)=>`${GIBS}/BlueMarble_ShadedRelief_Bathymetry/default/2004-01-01/500m/${z}/${y}/${x}.jpeg`;
export const mercatorLatitude=(v:number)=>Math.atan(Math.sinh(Math.PI*(1-2*v)))*180/Math.PI;
