import { DEG, EARTH_RADIUS } from '../geo/AzimuthalEquidistant';
import { mercatorLatitude, WORLD_IMAGERY_MAX_LEVEL } from './ImagerySources';
export interface Bounds { minX: number; maxX: number; minY: number; maxY: number }
export interface ImageryTile { key: string; level: number; x: number; y: number; bounds: Bounds }
export const tileKey = (z: number, x: number, y: number) => `esri/${z}/${x}/${y}`;
// Bounds are pure tile metadata. Panning and zooming re-evaluate many of the same
// tiles, so cache the trigonometry instead of recomputing it every frame.
const boundsCache = new Map<string, Bounds>();
/** Conservative exact AABB of a north-polar AE annular sector. */
export function projectedBounds(z: number, x: number, y: number): Bounds {
  const key = `${z}/${x}/${y}`, cached = boundsCache.get(key);
  if (cached) return cached;
  const n = 2 ** z, west = -Math.PI + 2 * Math.PI * x / n, east = -Math.PI + 2 * Math.PI * (x + 1) / n;
  const inner = EARTH_RADIUS * (Math.PI / 2 - mercatorLatitude(y / n) * DEG);
  const outer = EARTH_RADIUS * (Math.PI / 2 - mercatorLatitude((y + 1) / n) * DEG);
  const angles = [west, east];
  for (let k = -2; k <= 2; k++) if (k * Math.PI / 2 > west && k * Math.PI / 2 < east) angles.push(k * Math.PI / 2);
  const xs: number[] = [], ys: number[] = [];
  for (const a of angles) for (const r of [inner, outer]) { xs.push(r * Math.sin(a)); ys.push(-r * Math.cos(a)); }
  const bounds = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
  if (boundsCache.size > 6000) boundsCache.clear();
  boundsCache.set(key, bounds);
  return bounds;
}
const intersects = (a: Bounds, b: Bounds) => a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
const tile = (z: number, x: number, y: number): ImageryTile => ({ key: tileKey(z, x, y), level: z, x, y, bounds: projectedBounds(z, x, y) });
/** Re-evaluate from the root: retaining only old intersecting leaves can leave
 * newly exposed regions uncovered after pan/zoom. Cached imagery stays in the loader.
 * Parents remain in the request set until every selected descendant is ready. */
export function selectTiles(view: Bounds, metersPerPixel: number, maxLeaves = 100, _previousLeaves: ImageryTile[] = []) {
  if (![view.minX, view.maxX, view.minY, view.maxY, metersPerPixel].every(Number.isFinite) || metersPerPixel <= 0) throw new RangeError('Ungültiger Kartenausschnitt');
  let visited = 1;
  const root = tile(0, 0, 0), leaves = intersects(root.bounds, view) ? [root] : [];
  const error = (t: ImageryTile) => Math.max(t.bounds.maxX - t.bounds.minX, t.bounds.maxY - t.bounds.minY) / metersPerPixel;
  const blocked = new Set<string>();
  while (visited < 6000) {
    leaves.sort((a, b) => error(b) - error(a));
    const index = leaves.findIndex(t => t.level < WORLD_IMAGERY_MAX_LEVEL && error(t) > 256 && !blocked.has(t.key));
    if (index < 0) break;
    const parent = leaves[index], children: ImageryTile[] = [];
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      const child = tile(parent.level + 1, parent.x * 2 + dx, parent.y * 2 + dy);
      visited++; if (intersects(child.bounds, view)) children.push(child);
    }
    if (leaves.length - 1 + children.length > maxLeaves) { blocked.add(parent.key); continue; }
    leaves.splice(index, 1, ...children);
  }
  const wanted = new Map<string, ImageryTile>();
  for (const leaf of leaves) {
    let { level: z, x, y } = leaf;
    while (z >= 0) { const key = tileKey(z, x, y); if (wanted.has(key)) break; wanted.set(key, tile(z, x, y)); z--; x = Math.floor(x / 2); y = Math.floor(y / 2); }
  }
  return { tiles: [...wanted.values()].sort((a, b) => a.level - b.level), leaves, visited };
}
