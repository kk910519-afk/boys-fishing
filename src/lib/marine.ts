import type { Cell, Marine, Point } from './types.ts'
/** 바람·파도·해류 모델(Open-Meteo). 매일 자료를 만드는 스크립트와 앱이 같은 주소와 같은 읽기를 쓴다 */
export type LatLon = [number, number]
const H = 36e5, DAY = 24 * H
/** 포인트가 있는 바다 격자(1/12도, 약 8km)와 그 이웃 칸. 모든 자리가 값을 갖고 지도에 해류를 그릴 수 있다 */
export function cellsOf(points: Pick<Point, 'region' | 'pos' | 'lat' | 'lon'>[]): LatLon[] {
  const K = 12, m = new Map<string, LatLon>()
  for (const p of points) if (p.region && p.pos !== 'none') { const i = Math.floor(p.lat * K), j = Math.floor(p.lon * K); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) m.set(`${i + a},${j + b}`, [(i + a + 0.5) / K, (j + b + 0.5) / K]) }
  return [...m.values()]
}
export const cellKey = (lat: number, lon: number) => `${lat.toFixed(3)},${lon.toFixed(3)}`
/** [바람, 바다] 요청 주소. 위치는 격자 칸의 가운데만 보낸다 */
export function marineUrls(L: LatLon[]): [string, string] {
  const q = `latitude=${L.map(p => p[0].toFixed(3))}&longitude=${L.map(p => p[1].toFixed(3))}&timezone=Asia%2FSeoul&forecast_days=7&cell_selection=sea`
  return [`https://api.open-meteo.com/v1/forecast?${q}&hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m&wind_speed_unit=ms`, `https://marine-api.open-meteo.com/v1/marine?${q}&hourly=wave_height,swell_wave_height,swell_wave_period,swell_wave_direction,sea_surface_temperature,ocean_current_velocity,ocean_current_direction`]
}
type V = (number | null)[]
/** 응답을 3시간 간격(해류는 1시간, 96시간) 자료로 읽는다. 파도 값이 하나도 없는 칸은 땅이라 버린다 */
export function parseMarine(w0: any, s0: any, L: LatLon[]): Marine {
  const w = [w0].flat(), s = [s0].flat(); if (w.length !== L.length || s.length !== L.length || !w[0]?.hourly?.time?.[0]) throw new Error('해양모델 응답 형식이 바뀜')
  const pick = (a: V) => a.filter((_, i) => i % 3 === 0), r = (k: number) => (a: V) => pick(a).map(x => (x === null ? null : Math.round(x * k) / k)), r1 = r(10), r0 = r(1), cells: Cell[] = []
  L.forEach((p, i) => { const a = w[i].hourly, b = s[i].hourly; if (!b.wave_height.some((x: number | null) => x !== null)) return; cells.push({ lat: +p[0].toFixed(3), lon: +p[1].toFixed(3), ws: r1(a.wind_speed_10m), wd: r0(a.wind_direction_10m), gust: r1(a.wind_gusts_10m), wave: r1(b.wave_height), swell: r1(b.swell_wave_height), period: r1(b.swell_wave_period), sdir: r0(b.swell_wave_direction), sst: r1(b.sea_surface_temperature), cv: (b.ocean_current_velocity as V).slice(0, 96).map(x => (x === null ? null : Math.round((x / 3.6) * 100) / 100)), cd: b.ocean_current_direction.slice(0, 96) }) })
  return { t0: Date.parse(w[0].hourly.time[0] + ':00+09:00'), stepH: 3, cells }
}
/** 휴대폰이 바로 받은 한 칸. at은 받은 때, t0는 첫 값의 시각 */
export interface Fresh { at: number; t0: number; c: Cell }
/** 앞날짜를 잘라 첫 값의 시각을 맞춘다 */
function from(c: Cell, days: number): Cell { if (!days) return c; const o = { ...c } as any; for (const k of ['ws', 'wd', 'gust', 'wave', 'swell', 'period', 'sdir', 'sst']) o[k] = o[k].slice(days * 8); for (const k of ['cv', 'cd']) o[k] = o[k]?.slice(days * 24); return o }
/** 서버가 만든 자료에 바로 받은 칸을 끼운다. 서버 쪽이 더 새것이면 서버 값을 쓴다 */
export function mergeMarine(base: Marine | null, baseAt: number, live: Fresh[]): Marine | null {
  const L = live.filter(x => x.at > baseAt || !base); if (!L.length) return base
  const t0 = Math.max(base?.t0 ?? 0, ...L.map(x => x.t0)), m = new Map<string, Cell>()
  for (const c of base?.cells ?? []) m.set(cellKey(c.lat, c.lon), from(c, Math.round((t0 - base!.t0) / DAY)))
  for (const x of L) m.set(cellKey(x.c.lat, x.c.lon), from(x.c, Math.round((t0 - x.t0) / DAY)))
  return { t0, stepH: 3, cells: [...m.values()] }
}
