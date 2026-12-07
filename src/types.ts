export type ViewMode = 'ae' | 'globe' | 'columbus';
export interface Place { id: string; name: string; lon: number; lat: number; description?: string }
export interface Layers { imagery: boolean; borders: boolean; grid: boolean; cities: boolean; terrain: boolean }
export interface GeoGeometry { type: string; coordinates?: unknown; geometries?: GeoGeometry[] }
export interface GeoFeature { type: 'Feature'; geometry: GeoGeometry | null; properties: Record<string, unknown> | null }
export interface FeatureCollection { type: 'FeatureCollection'; features: GeoFeature[] }
export interface MapState { mode: ViewMode; layers: Layers; selected: Place | null }
export const INITIAL_LAYERS: Layers = { imagery: true, borders: true, grid: false, cities: false, terrain: false };
