import { tileKey, type Bounds, type ImageryTile } from './TileSelection';

export const overlaps = (a: Bounds, b: Bounds) => a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
/** Request one coverage step and final detail, not the entire ancestor chain. */
export function planRequests(tiles: ImageryTile[], leaves: ImageryTile[], view: Bounds): ImageryTile[] {
  const byKey = new Map(tiles.map(t => [t.key, t]));
  const coverage = new Set<string>();
  for (const leaf of leaves) {
    const level = Math.max(0, leaf.level - 3), divisor = 2 ** (leaf.level - level);
    coverage.add(tileKey(level, Math.floor(leaf.x / divisor), Math.floor(leaf.y / divisor)));
  }
  const centerX = (view.minX + view.maxX) / 2, centerY = (view.minY + view.maxY) / 2;
  const distance = (t: ImageryTile) => Math.hypot(Math.max(t.bounds.minX - centerX, 0, centerX - t.bounds.maxX), Math.max(t.bounds.minY - centerY, 0, centerY - t.bounds.maxY));
  const unique = new Map<string, ImageryTile>();
  for (const key of coverage) { const t = byKey.get(key); if (t) unique.set(key, t); }
  for (const t of leaves) unique.set(t.key, t);
  return [...unique.values()].sort((a, b) => {
    const rank = (t: ImageryTile) => overlaps(t.bounds, view) ? coverage.has(t.key) ? 0 : 1 : 2;
    return rank(a) - rank(b) || distance(a) - distance(b) || a.level - b.level;
  });
}

/** Source-space UV transform lets a leaf reuse any cached ancestor image. */
export function ancestorUV(leaf: Pick<ImageryTile, 'level' | 'x' | 'y'>, source: Pick<ImageryTile, 'level' | 'x' | 'y'>) {
  const divisions = 2 ** (leaf.level - source.level);
  return { scale: 1 / divisions, x: (leaf.x - source.x * divisions) / divisions, y: 1 - (leaf.y - source.y * divisions + 1) / divisions };
}
