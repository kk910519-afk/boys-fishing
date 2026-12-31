import { Map as GL, addProtocol, setWorkerUrl, type GeoJSONSource, type LngLatLike, type PaddingOptions } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { DB, geo, korea, loadLate } from '../lib/data.ts'
import { REGIONS, type RegionId } from '../lib/regions.ts'
import { sunPos } from '../lib/sky.ts'
import { T, onTime } from '../lib/clock.ts'
import type { Point } from '../lib/types.ts'
import { demProtocol, isMissing, regionBox } from './pack.ts'
import { FC, FONT, baseStyle, dec, geoKeys, geoToSources, paintAll } from './style.ts'
import { palette } from './palette.ts'
import { addIcons, KIND, type Kind } from './icons.ts'
import { Flow } from './flow.ts'

/** 지도에 찍을 하나. group은 섬·마을까지만 확인된 자리를 묶은 것 */
export interface Pin { id: string; lat: number; lon: number; k: Kind; s: number; n: string; g: number }
setWorkerUrl(workerUrl); addProtocol('bfdem', demProtocol)
const still = matchMedia('(prefers-reduced-motion:reduce)').matches
const loaded = new Set<string>()
let map: GL, flow: Flow, ready: Promise<void>, el: HTMLElement, lit = { alt: 99, az: 0 }, tapPin: (p: { id: string; group: boolean }) => void = () => {}, tapRegion: (r: RegionId) => void = () => {}, want: Pin[] = [], ter = false
export let dark = false
const src = (id: string) => map.getSource(id) as GeoJSONSource | undefined
const pinFC = (a: Pin[]) => FC(a.map(p => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lon, p.lat] }, properties: { id: p.id, k: p.k, s: p.s, n: p.n, g: p.g, o: -p.s - p.g } })))
const counted = ['to-string', ['get', 'g']] as any
const col = ['match', ['get', 'k'], ...(Object.keys(KIND) as Kind[]).flatMap(k => [k, k === 'unknown' ? '#e8f1ef' : KIND[k][0]]), '#999'] as any

export function initStage(root: HTMLElement, fam: string): Promise<void> {
  el = root; root.innerHTML = '<div class="gl"></div><canvas class="flow" aria-hidden="true"></canvas>'
  const c = REGIONS[0].bbox, sp = sunPos(T.t, 33.4, 126.5)
  map = new GL({ container: root.querySelector<HTMLElement>('.gl')!, style: baseStyle(sp.alt), center: [(c[1] + c[3]) / 2, (c[0] + c[2]) / 2], zoom: 8.7, minZoom: 5.2, maxZoom: 17, maxPitch: 78, attributionControl: false, localIdeographFontFamily: fam, fadeDuration: 150, maxBounds: [[121, 29.2], [134.5, 41.2]], pitchWithRotate: true } as any)
  map.touchZoomRotate.enableRotation(); map.on('error', e => { if (!isMissing(e.error)) console.warn('지도', e.error?.message) })
  ;(window as any).__map = map
  return (ready = new Promise(ok => map.on('load', () => {
    addIcons(map); layers(); flow = new Flow(map, root.querySelector('canvas.flow')!); light(true)
    void korea().then(a => src('korea-land')?.setData(FC(a.map(r => ({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [dec(r, 1e5)] }, properties: {} })))))
    onTime(() => light()); map.on('moveend', near); near()
    map.on('click', e => {
      const b = 16, f = map.queryRenderedFeatures([[e.point.x - b, e.point.y - b], [e.point.x + b, e.point.y + b]], { layers: ['pt-icon', 'pt-area', 'pt-dot', 'reg-name'] }); if (!f.length) return tapPin({ id: '', group: false })
      const d = (q: any) => { const g = map.project(q.geometry.coordinates); return Math.hypot(g.x - e.point.x, g.y - (q.layer.id === 'pt-icon' ? 14 : 0) - e.point.y) }, x = f.sort((p, q) => d(p) - d(q))[0]
      if (x.layer.id === 'reg-name') tapRegion(x.properties.id as RegionId); else tapPin({ id: String(x.properties.id), group: +x.properties.g > 0 })
    })
    ok()
  })))
}
function layers() {
  for (const k of ['pts', 'etc', 'sel', 'ban', 'me', 'mine', 'regs']) map.addSource(k, { type: 'geojson', data: FC([]) })
  const text = { 'text-font': FONT } as any
  map.addLayer({ id: 'ban-fill', type: 'fill', source: 'ban', paint: { 'fill-pattern': 'hatch', 'fill-opacity': 0.8 } }); map.addLayer({ id: 'ban-line', type: 'line', source: 'ban', paint: { 'line-color': '#c2187a', 'line-width': 1.6, 'line-dasharray': [4, 2] } })
  map.addLayer({ id: 'etc-dot', type: 'circle', source: 'etc', minzoom: 7.5, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 1.5, 13, 4], 'circle-color': '#ffffff', 'circle-opacity': 0.55, 'circle-stroke-width': 0.6, 'circle-stroke-color': '#0b2732', 'circle-stroke-opacity': 0.6 } })
  map.addLayer({ id: 'pt-dot', type: 'circle', source: 'pts', minzoom: 7.6, filter: ['==', ['get', 'g'], 0], layout: { 'circle-sort-key': ['get', 's'] }, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 2.4, 11, 4.2, 14, 6], 'circle-color': col, 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 8, 0.8, 12, 1.5], 'circle-stroke-color': '#0b2732', 'circle-pitch-alignment': 'map' } })
  map.addLayer({ id: 'pt-area', type: 'circle', source: 'pts', minzoom: 7.6, filter: ['>', ['get', 'g'], 0], paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 7.6, 3.2, 8.6, 8, 11, 12, 14, 15], 'circle-color': '#06222d', 'circle-opacity': 0.78, 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 7.6, 1.4, 9, 2.6], 'circle-stroke-color': col } })
  map.addLayer({ id: 'pt-count', type: 'symbol', source: 'pts', minzoom: 8.5, filter: ['>', ['get', 'g'], 0], layout: { ...text, 'text-field': counted, 'text-size': ['interpolate', ['linear'], ['zoom'], 9, 10, 12, 13], 'text-allow-overlap': true, 'text-ignore-placement': true }, paint: { 'text-color': '#ffffff' } })
  map.addLayer({ id: 'pt-aname', type: 'symbol', source: 'pts', minzoom: 11, filter: ['>', ['get', 'g'], 0], layout: { ...text, 'text-field': ['get', 'n'], 'text-size': 12, 'text-offset': [0, 1.45], 'text-anchor': 'top', 'text-padding': 4 }, paint: { 'text-color': '#ffffff', 'text-halo-color': '#06222d', 'text-halo-width': 1.4 } })
  map.addLayer({ id: 'pt-icon', type: 'symbol', source: 'pts', minzoom: 9.6, filter: ['==', ['get', 'g'], 0], layout: { ...text, 'icon-image': ['get', 'k'], 'icon-anchor': 'bottom', 'icon-offset': [0, 13], 'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.72, 13, 1], 'symbol-sort-key': ['get', 'o'], 'icon-padding': 1, 'text-field': ['step', ['zoom'], '', 11.2, ['get', 'n']], 'text-size': 12.5, 'text-anchor': 'left', 'text-offset': [1.15, -0.5], 'text-optional': true, 'text-padding': 3, 'text-max-width': 9 }, paint: { 'text-color': '#ffffff', 'text-halo-color': '#06222d', 'text-halo-width': 1.5 } })
  map.addLayer({ id: 'mine', type: 'symbol', source: 'mine', layout: { ...text, 'icon-image': 'mine', 'icon-anchor': 'bottom', 'icon-offset': [0, 13], 'icon-allow-overlap': true, 'text-field': ['get', 'n'], 'text-size': 12.5, 'text-anchor': 'left', 'text-offset': [1.15, -0.5], 'text-optional': true }, paint: { 'text-color': '#ffffff', 'text-halo-color': '#0a5c50', 'text-halo-width': 1.6 } })
  map.addLayer({ id: 'sel-ring', type: 'circle', source: 'sel', paint: { 'circle-radius': 17, 'circle-color': 'rgba(255,90,31,.16)', 'circle-stroke-width': 2.4, 'circle-stroke-color': '#ff5a1f', 'circle-pitch-alignment': 'map' } })
  map.addLayer({ id: 'sel-icon', type: 'symbol', source: 'sel', layout: { ...text, 'icon-image': ['get', 'k'], 'icon-anchor': 'bottom', 'icon-offset': [0, 13], 'icon-size': 1.2, 'icon-allow-overlap': true, 'icon-ignore-placement': false, 'text-field': ['get', 'n'], 'text-size': 15, 'text-anchor': 'top', 'text-offset': [0, 0.9], 'text-allow-overlap': true, 'text-max-width': 12 }, paint: { 'text-color': '#ffffff', 'text-halo-color': '#06222d', 'text-halo-width': 2 } })
  map.addLayer({ id: 'me', type: 'circle', source: 'me', paint: { 'circle-radius': 7, 'circle-color': '#1f8fff', 'circle-stroke-width': 3, 'circle-stroke-color': '#fff' } })
  map.addLayer({ id: 'reg-dot', type: 'circle', source: 'regs', maxzoom: 7.9, paint: { 'circle-radius': 6, 'circle-color': '#ff5a1f', 'circle-stroke-width': 2, 'circle-stroke-color': '#fff' } })
  map.addLayer({ id: 'reg-name', type: 'symbol', source: 'regs', maxzoom: 7.9, layout: { ...text, 'text-field': ['format', ['get', 'n'], { 'font-scale': 1 }, '\n', {}, ['get', 'c'], { 'font-scale': 0.72 }], 'text-size': 17, 'text-anchor': ['case', ['==', ['get', 'id'], 'ulleung'], 'right', 'left'], 'text-justify': 'left', 'text-offset': ['case', ['==', ['get', 'id'], 'ulleung'], ['literal', [-0.8, 0]], ['literal', [0.8, 0]]], 'text-allow-overlap': true }, paint: { 'text-color': '#ffffff', 'text-halo-color': '#06222d', 'text-halo-width': 1.8 } })
}
/** 해 높이에 맞춰 바다와 땅의 빛을 바꾼다. 조금 움직인 것은 건너뛴다 */
function light(force = false) {
  const c = map.getCenter(), s = sunPos(T.t, c.lat, c.lng); if (!force && Math.abs(s.alt - lit.alt) < 0.7 && Math.abs(s.az - lit.az) < 4) { flow.setTime(DB.daily?.sources.marine?.data, T.t); return }
  lit = s; const p = palette(s.alt); dark = p.dark; paintAll(map, p, s.alt < -4 ? 315 : s.az, s.alt); el.dataset.dark = String(dark); flow.color = p.dark ? 'rgba(167,238,240,.75)' : s.alt < 9 ? 'rgba(255,240,222,.85)' : 'rgba(255,255,255,.85)'; flow.setTime(DB.daily?.sources.marine?.data, T.t)
}
/** 화면에 든 지역의 해안선·길·이름을 불러온다 */
function near() {
  if (map.getZoom() < 7.6) return; const b = map.getBounds()
  for (const r of REGIONS) { const q = regionBox(r.id); if (loaded.has(r.id) || q[0] > b.getEast() || q[2] < b.getWest() || q[1] > b.getNorth() || q[3] < b.getSouth()) continue; loaded.add(r.id); geo(r.id).then(g => { const s = geoToSources(g) as Record<string, unknown>; for (const k of geoKeys) src(`${r.id}-${k}`)?.setData(s[k] as any); flow.addLand(g.land) }).catch(() => loaded.delete(r.id)) }
}
const draw3 = (on: boolean) => { if (on === ter) return; ter = on; if (on) { if (!map.getSource('ter')) map.addSource('ter', { ...(map.getStyle().sources.land as any) }); map.setTerrain({ source: 'ter', exaggeration: 1.35 }) } else map.setTerrain(null) }
const go = (o: { center: LngLatLike; zoom: number; pitch?: number; bearing?: number; padding?: Partial<PaddingOptions>; ms?: number }) => { const q = { center: o.center, zoom: o.zoom, pitch: o.pitch ?? 0, bearing: o.bearing ?? 0, padding: { top: 0, bottom: 0, left: 0, right: 0, ...o.padding } }; if (still || o.ms === 0) map.jumpTo(q); else map.flyTo({ ...q, duration: o.ms ?? 1500, curve: 1.3, essential: true }) }
export const stage = {
  ready: () => ready,
  onPin: (f: typeof tapPin) => { tapPin = f }, onRegion: (f: typeof tapRegion) => { tapRegion = f },
  show(on: boolean) { el.classList.toggle('off', !on); if (!on) flow?.stop() },
  interactive(on: boolean) { for (const k of ['dragPan', 'scrollZoom', 'touchZoomRotate', 'doubleClickZoom', 'dragRotate', 'touchPitch', 'keyboard'] as const) map[k][on ? 'enable' : 'disable']() },
  pins(a: Pin[]) { want = a; src('pts')?.setData(pinFC(a)) },
  mine(a: { name: string; lat: number; lon: number }[]) { src('mine')?.setData(FC(a.map(m => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [m.lon, m.lat] }, properties: { n: m.name } })))) },
  regions(a: { id: string; name: string; count: number }[]) { src('regs')?.setData(FC(a.map(r => { const b = REGIONS.find(x => x.id === r.id)!.bbox; return { type: 'Feature', geometry: { type: 'Point', coordinates: [(b[1] + b[3]) / 2, (b[0] + b[2]) / 2] }, properties: { id: r.id, n: r.name, c: `${r.count}곳` } } }))) },
  select(p: Point | null, k: Kind = 'unknown') { if (!map?.getLayer('sel-icon')) return; src('sel')?.setData(FC(p ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lon, p.lat] }, properties: { k, n: p.name } }] : [])); map.setFilter('pt-icon', ['all', ['==', ['get', 'g'], 0], ['!=', ['get', 'id'], p?.id ?? '']]) },
  region(id: RegionId | '', pad: Partial<PaddingOptions>, ms?: number) {
    // 화면이 작아 여백이 지도보다 크면 지도가 움직이지 않으므로, 볼 자리를 160px은 남긴다
    const P = { top: 0, bottom: 0, left: 0, right: 0, ...pad }, room = map.getContainer().clientHeight - 172, all = P.top + P.bottom; if (all > room) { P.top *= room / all; P.bottom *= room / all }
    if (!id) return map.fitBounds([[126, 32.9], [131, 37.7]], { padding: { ...P, left: 16, right: 74 }, duration: still ? 0 : ms ?? 1400, pitch: 0, bearing: 0 })
    const b = REGIONS.find(r => r.id === id)!.bbox; map.fitBounds([[b[1], b[0]], [b[3], b[2]]], { padding: { top: P.top + 6, bottom: P.bottom + 6, left: 10, right: 10 }, duration: still ? 0 : ms ?? 1400, pitch: this.is3d ? 48 : 0, bearing: 0 })
  },
  is3d: false,
  tilt(on: boolean) { this.is3d = on; draw3(on); map.easeTo({ pitch: on ? 58 : 0, bearing: on ? map.getBearing() : 0, duration: still ? 0 : 900 }) },
  /** 자리 하나를 바다 쪽에서 비스듬히 내려다본다 */
  spot(p: Point, top: number, H: number, ms?: number) { draw3(true); const area = p.pos === 'area' || p.pos === 'none'; go({ center: [p.lon, p.lat], zoom: p.pos === 'none' ? 11 : area ? 13 : 14.4, pitch: 63, bearing: p.face === null ? -20 : (p.face + 180) % 360, padding: { top: 40, bottom: H - top }, ms }) },
  flat() { if (!this.is3d) draw3(false) },
  pan(p: { lat: number; lon: number }, z: number, pad: Partial<PaddingOptions>) { go({ center: [p.lon, p.lat], zoom: Math.max(map.getZoom(), z), pitch: this.is3d ? map.getPitch() : 0, bearing: map.getBearing(), padding: pad, ms: 700 }) },
  zoom: () => map.getZoom(),
  /** 새 자료가 들어오면 해류를 다시 얹는다 */
  data() { if (flow) light() },
  current(on: boolean) { if (on) flow?.start(); else flow?.stop() }, hasFlow: () => !!flow?.has,
  async ban(on: boolean) { await loadLate(); src('ban')?.setData(FC(on ? DB.ban.map(b => ({ type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: b.rings.map(r => [[...r, r[0]].map(q => [q[1], q[0]])]) }, properties: { n: b.name } })) : [])) },
  async etc() { await loadLate(); src('etc')?.setData(FC(DB.etc.map(p => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lon, p.lat] }, properties: {} })))) },
  me(lat: number, lon: number) { src('me')?.setData(FC([{ type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties: {} }])) },
  resize: () => map.resize(), pinsNow: () => want,
}
