import type { Point, Warning } from './types.ts'
import { BLOCKING, blockingFor, type Level } from './warnings.ts'
import { warningAreas } from './regions.ts'
/** some: 고른 지역 가운데 일부 자리에만 걸린 특보 */
export interface Storm { kind: string; level: Level; some: boolean }
/** 여러 자리에 걸린 특보를 종류마다 가장 센 것으로 모은다. 한 자리만 보면 제주처럼 해역이 나뉜 곳에서 경보를 놓친다 */
export function stormOf(points: Point[], items: Warning[] | null | undefined): Storm[] {
  const memo = new Map<string, Warning[]>(), max = new Map<string, { level: Level; n: number }>(); let total = 0
  for (const p of points) if (p.region) {
    const a = warningAreas(p.region, p.lat, p.lon), k = [...a.zones, '|', ...a.lands].join(); let w = memo.get(k); if (!w) memo.set(k, (w = blockingFor(items ?? [], a.zones, a.lands))); total++
    const here = new Map<string, Level>(); for (const x of w) if (here.get(x.kind) !== '경보') here.set(x.kind, x.level)
    for (const [kind, level] of here) { const m = max.get(kind); if (!m || (level === '경보' && m.level !== '경보')) max.set(kind, { level, n: 1 }); else if (m.level === level) m.n++ }
  }
  const o = (s: Storm) => +s.some * 100 + (s.level === '경보' ? 0 : 10) + BLOCKING.indexOf(s.kind)
  return [...max].map(([kind, m]) => ({ kind, level: m.level, some: m.n < total })).sort((a, b) => o(a) - o(b))
}
/** "풍랑주의보, 일부 강풍경보 발효 중" */
export const stormText = (s: Storm[]) => { const f = (some: boolean) => s.filter(x => x.some === some).map(x => x.kind + x.level).join(', '), a = f(false), b = f(true); return s.length ? `${[a, b && `일부 ${b}`].filter(Boolean).join(', ')} 발효 중` : '' }
