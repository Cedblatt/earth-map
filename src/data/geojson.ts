/** Densify in lon/lat, taking the shortest dateline crossing. Flat AE has no
 * dateline seam; the only singular boundary is the south-pole circumference. */
export function densify(line:number[][],step=2):number[][]{const out:number[][]=[];for(let i=0;i<line.length;i++){if(i===0){out.push(line[i]);continue;}const a=line[i-1],b=line[i];let dl=b[0]-a[0];if(dl>180)dl-=360;if(dl< -180)dl+=360;const n=Math.max(1,Math.ceil(Math.max(Math.abs(dl),Math.abs(b[1]-a[1]))/step));for(let j=1;j<=n;j++){let lon=a[0]+dl*j/n;lon=((lon+540)%360)-180;out.push([lon,a[1]+(b[1]-a[1])*j/n]);}}return out;}
