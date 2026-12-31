import type { Cell, Daily, Marine, Point } from './types.ts'
import { distKm } from './geo.ts'
/** 그 자리에서 가장 가까운 바다 격자 칸. 25km 안에 없으면 null */
export function cellOf(m: Marine | null | undefined, lat: number, lon: number): Cell | null {
  let b: Cell | null = null, d = 0.28
  for (const c of m?.cells ?? []) { const k = Math.hypot(c.lat - lat, (c.lon - lon) * 0.82); if (k < d) { d = k; b = c } }
  return b
}
export interface Flow { dir: number; ms: number; src: string; ref: boolean }
/** 그 시각의 조류. 조사원 조류예보가 있으면 그것을, 없으면 바다 모델 값을 참고용으로 쓴다 */
export function currentAt(d: Daily | null, p: Pick<Point, 'id' | 'lat' | 'lon'>, t: number): Flow | null {
  const c = d?.sources.currents?.data
  if (c) {
    const n = c.near[p.id] ?? Object.entries(c.stations).map(([code, s]) => ({ code, km: +distKm([p.lat, p.lon], [s.lat, s.lon]).toFixed(1) })).sort((a, b) => a.km - b.km)[0]
    const s = n && n.km < 15 ? c.series[n.code]?.filter(x => Math.abs(x[0] - t) <= 36e5).sort((a, b) => Math.abs(a[0] - t) - Math.abs(b[0] - t))[0] : undefined
    if (s && s[1] !== null) return { dir: s[1], ms: s[2] / 100, src: `국립해양조사원 조류예보, ${c.stations[n.code].name} ${n.km}km${n.km > 5 ? ', 참고용' : ''}`, ref: n.km > 5 }
  }
  const m = d?.sources.marine?.data, a = cellOf(m, p.lat, p.lon), i = m ? Math.round((t - m.t0) / 36e5) : -1
  return a?.cv?.[i] != null && a.cd?.[i] != null ? { dir: a.cd[i]!, ms: a.cv[i]!, src: '바다 모델(약 8km 격자), 참고용', ref: true } : null
}
export interface Weather { ws: number | null; wd: number | null; gust: number | null; wave: number | null; swell: number | null; period: number | null; sdir: number | null; sst: number | null }
/** 그 시각의 바람·파도(모델). 3시간 간격에서 가장 가까운 값 */
export function weatherAt(d: Daily | null, p: Pick<Point, 'lat' | 'lon'>, t: number): Weather | null {
  const m = d?.sources.marine?.data, a = cellOf(m, p.lat, p.lon); if (!m || !a) return null
  const i = Math.round((t - m.t0) / (m.stepH * 36e5)); if (i < 0 || i >= a.ws.length) return null
  const g = (k: 'ws' | 'wd' | 'gust' | 'wave' | 'swell' | 'period' | 'sdir' | 'sst') => a[k]?.[i] ?? null
  return { ws: g('ws'), wd: g('wd'), gust: g('gust'), wave: g('wave'), swell: g('swell'), period: g('period'), sdir: g('sdir'), sst: g('sst') }
}
