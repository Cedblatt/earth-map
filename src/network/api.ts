const KEY='earth-map-api-base';
function normaliseBase(value:string):string{
 try{const u=new URL(value.trim());return ['http:','https:'].includes(u.protocol)?u.origin:'';}catch{return '';}
}
/** Beim Build fest hinterlegte Serveradresse (VITE_API_BASE), damit eine weitergegebene APK sofort Live-Daten laden kann. */
const DEFAULT_BASE=normaliseBase(import.meta.env.VITE_API_BASE??'');
type CapacitorGlobal={isNativePlatform?:()=>boolean;getPlatform?:()=>string;platform?:string};
function native():boolean{
 const c=(window as Window&{Capacitor?:CapacitorGlobal}).Capacitor;
 if(!c)return false;
 if(typeof c.isNativePlatform==='function')return c.isNativePlatform();
 return (c.getPlatform?.()??c.platform??'web')!=='web';
}
export function apiBase():string{
 const configured=normaliseBase(localStorage.getItem(KEY)??'');
 if(configured)return configured;
 if(DEFAULT_BASE)return DEFAULT_BASE;
 return native()?'':window.location.origin;
}
export function apiUrl(path:string):string{const base=apiBase();return base?new URL(path,base).toString():path;}
export function getApiBaseSetting(){return localStorage.getItem(KEY)??'';}
export function hasApiBase(){return apiBase()!=='';}
export function hasDefaultApiBase(){return DEFAULT_BASE!=='';}
export function defaultApiBase(){return DEFAULT_BASE;}
export function setApiBaseSetting(value:string){
 const v=value.trim();
 if(!v){localStorage.removeItem(KEY);window.dispatchEvent(new Event('earth-map:api-base'));return;}
 const u=new URL(v);if(!['http:','https:'].includes(u.protocol))throw Error('Bitte eine HTTP- oder HTTPS-Serveradresse eingeben.');
 localStorage.setItem(KEY,u.origin);
 window.dispatchEvent(new Event('earth-map:api-base'));
}
export function isNativeApp(){return native();}
