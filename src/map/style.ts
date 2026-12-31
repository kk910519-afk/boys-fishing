import type { LayerSpecification, SourceSpecification, StyleSpecification } from 'maplibre-gl'
import { palette, type Palette } from './palette.ts'
import { REGIONS } from '../lib/regions.ts'
export const FONT = ['BF Sans']
const dem = (k: string, r: number, g: number, b: number): SourceSpecification => ({ type: 'raster-dem', tiles: [`bfdem://${k}/{z}/{x}/{y}`], tileSize: 256, minzoom: 5, maxzoom: 13, encoding: 'custom', redFactor: r, greenFactor: g, blueFactor: b, baseShift: 0, bounds: [123.75, 32, 132.2, 39.2] } as SourceSpecification)
const empty = { type: 'geojson', data: { type: 'FeatureCollection', features: [] } } as unknown as SourceSpecification
/** 압축 좌표(배율 k, 차분)를 풀어 GeoJSON 좌표로 */
export const dec = (a: number[], k: number) => { const o: [number, number][] = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; o.push([x / k, y / k]) } return o }
const F = (type: string, coordinates: unknown, properties: object = {}) => ({ type: 'Feature', geometry: { type, coordinates }, properties })
export const FC = (features: unknown[]) => ({ type: 'FeatureCollection', features }) as any
interface Geo { land: number[][]; holes: number[][]; coast: number[][]; depth: Record<string, number[][]>; main: number[][]; sub: number[][]; pier: number[][]; label: [string, number, number, string, number][] }
export function geoToSources(g: Geo) {
  return {
    land: FC(g.land.map(r => F('Polygon', [dec(r, 1e6)]))), hole: FC(g.holes.map(r => F('Polygon', [dec(r, 1e6)]))), coast: FC(g.coast.map(r => F('LineString', dec(r, 1e6)))),
    depth: FC(Object.entries(g.depth).flatMap(([m, l]) => l.map(r => F('LineString', dec(r, 1e5), { m: +m })))),
    road: FC([...g.main.map(r => F('LineString', dec(r, 1e5), { k: 1 })), ...g.sub.map(r => F('LineString', dec(r, 1e5), { k: 0 }))]), pier: FC(g.pier.map(r => F('LineString', dec(r, 1e6)))),
    label: FC(g.label.map(([name, x, y, kind, rank]) => F('Point', [x, y], { name, kind, rank }))),
  }
}
const G = ['land', 'hole', 'coast', 'depth', 'road', 'pier', 'label'] as const
export const geoKeys = G
export function baseStyle(alt: number): StyleSpecification {
  const sources: Record<string, SourceSpecification> = { sea: dem('sea', 0, 0, -0.6), land: dem('land', 64, 0.25, 0), hill: dem('hill', 64, 0.25, 0), 'korea-land': empty }
  for (const r of REGIONS) for (const k of G) sources[`${r.id}-${k}`] = empty
  return { version: 8, sources, layers: layers(palette(alt)), sky: sky(palette(alt)), transition: { duration: 0, delay: 0 } } as StyleSpecification
}
export const sky = (p: Palette) => ({ 'sky-color': p.sky, 'horizon-color': p.haze, 'fog-color': p.haze, 'fog-ground-blend': 0.75, 'horizon-fog-blend': 0.6, 'sky-horizon-blend': 0.7, 'atmosphere-blend': 0 })
const each = (f: (id: string) => any) => REGIONS.map(r => f(r.id))
function layers(p: Palette): LayerSpecification[] {
  const zz = (...a: number[]) => ['interpolate', ['exponential', 1.6], ['zoom'], ...a]
  return [
    { id: 'bg', type: 'background', paint: { 'background-color': p.deep } },
    { id: 'sea', type: 'color-relief', source: 'sea', paint: { 'color-relief-color': p.sea, 'color-relief-opacity': 1 } },
    ...each(r => ({ id: `${r}-depth`, type: 'line', source: `${r}-depth`, minzoom: 9, paint: { 'line-color': p.line, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 9, 0.18, 13, 0.38], 'line-width': ['match', ['get', 'm'], [50, 100], 1.3, 0.7] } })),
    ...each(r => ({ id: `${r}-glow`, type: 'line', source: `${r}-coast`, layout: { 'line-join': 'round' }, paint: { 'line-color': p.glow, 'line-width': zz(8, 5, 12, 18, 16, 90), 'line-blur': zz(8, 5, 12, 16, 16, 80), 'line-opacity': 0.55 } })),
    { id: 'korea-land', type: 'fill', source: 'korea-land', paint: { 'fill-color': p.base, 'fill-antialias': false } },
    ...each(r => ({ id: `${r}-land`, type: 'fill', source: `${r}-land`, paint: { 'fill-color': p.base } })),
    { id: 'relief', type: 'color-relief', source: 'land', paint: { 'color-relief-color': p.land } },
    { id: 'shade', type: 'hillshade', source: 'hill', paint: { 'hillshade-method': 'igor', 'hillshade-exaggeration': p.ex, 'hillshade-shadow-color': p.shade, 'hillshade-highlight-color': p.light, 'hillshade-accent-color': p.accent, 'hillshade-illumination-direction': 315, 'hillshade-illumination-altitude': 40, 'hillshade-illumination-anchor': 'map' } },
    ...each(r => ({ id: `${r}-road`, type: 'line', source: `${r}-road`, minzoom: 10.5, layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': p.road, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 10.5, 0, 12, 0.75], 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 11, ['match', ['get', 'k'], 1, 1.4, 0.7], 16, ['match', ['get', 'k'], 1, 8, 5]] } })),
    ...each(r => ({ id: `${r}-pier`, type: 'line', source: `${r}-pier`, minzoom: 11, layout: { 'line-cap': 'square', 'line-join': 'bevel' }, paint: { 'line-color': p.coast, 'line-width': zz(11, 1, 16, 9) } })),
    ...each(r => ({ id: `${r}-coast`, type: 'line', source: `${r}-coast`, layout: { 'line-join': 'round' }, paint: { 'line-color': p.coast, 'line-width': zz(8, 0.5, 12, 1.2, 16, 3.2), 'line-opacity': 0.95 } })),
    ...each(r => ({ id: `${r}-depthtext`, type: 'symbol', source: `${r}-depth`, minzoom: 10.5, layout: { 'symbol-placement': 'line', 'symbol-spacing': 340, 'text-field': ['to-string', ['get', 'm']], 'text-font': FONT, 'text-size': 11, 'text-keep-upright': true, 'text-pitch-alignment': 'map' }, paint: { 'text-color': p.line, 'text-opacity': 0.75, 'text-halo-color': p.deep, 'text-halo-width': 0.6 } })),
    ...each(r => ({ id: `${r}-label`, type: 'symbol', source: `${r}-label`, minzoom: 8.5, filter: ['<=', ['get', 'rank'], ['step', ['zoom'], 1, 9, 2, 11, 3, 12.5, 4, 14, 5]], layout: { 'symbol-sort-key': ['get', 'rank'], 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': ['interpolate', ['linear'], ['zoom'], 9, ['match', ['get', 'rank'], 1, 14, 2, 12.5, 11], 15, ['match', ['get', 'rank'], 1, 18, 2, 16, 13]], 'text-padding': 8, 'text-letter-spacing': 0.02 }, paint: { 'text-color': p.label, 'text-halo-color': p.halo, 'text-halo-width': 1.3, 'text-opacity': 0.88 } })),
  ] as LayerSpecification[]
}
/** 해 높이가 바뀔 때 칠만 바꾼다 */
export function paintAll(map: { setPaintProperty(l: string, k: string, v: any): void; setSky(s: any): void }, p: Palette, az: number, alt: number) {
  const S = (l: string, k: string, v: unknown) => map.setPaintProperty(l, k, v)
  S('bg', 'background-color', p.deep); S('sea', 'color-relief-color', p.sea); S('relief', 'color-relief-color', p.land); S('korea-land', 'fill-color', p.base)
  S('shade', 'hillshade-shadow-color', p.shade); S('shade', 'hillshade-highlight-color', p.light); S('shade', 'hillshade-accent-color', p.accent); S('shade', 'hillshade-exaggeration', p.ex)
  S('shade', 'hillshade-illumination-direction', az); S('shade', 'hillshade-illumination-altitude', Math.max(12, Math.min(62, alt < 0 ? 28 : alt)))
  for (const r of REGIONS) { const i = r.id; S(`${i}-depth`, 'line-color', p.line); S(`${i}-glow`, 'line-color', p.glow); S(`${i}-land`, 'fill-color', p.base); S(`${i}-road`, 'line-color', p.road); S(`${i}-pier`, 'line-color', p.coast); S(`${i}-coast`, 'line-color', p.coast); S(`${i}-depthtext`, 'text-color', p.line); S(`${i}-depthtext`, 'text-halo-color', p.deep); S(`${i}-label`, 'text-color', p.label); S(`${i}-label`, 'text-halo-color', p.halo) }
  map.setSky(sky(p))
}
