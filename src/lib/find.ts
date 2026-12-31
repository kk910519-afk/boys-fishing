import type { Point, SpeciesId } from './types.ts'
import type { RegionId } from './regions.ts'
export interface Query { region?: RegionId | ''; species?: SpeciesId | ''; access?: '' | 'walk' | 'boat'; q?: string; lure?: boolean }
const flat = (s: string) => s.toLowerCase().replace(/[\s()·,.~\-]/g, '')
const memo = new WeakMap<Point, string>()
const hay = (p: Point) => { let h = memo.get(p); if (!h) { h = flat([p.name, p.raw ?? '', p.area, ...(p.alias ?? [])].join('|')); memo.set(p, h) } return h }
/** 지도, 목록, 출조 계획이 모두 이 한 곳의 규칙으로 포인트를 고른다 */
export function matches(p: Point, f: Query): boolean {
  if (f.region && p.region !== f.region) return false
  if (f.species && !p.species.includes(f.species)) return false
  if (f.access && p.access !== f.access && p.access !== 'both') return false
  // 대상 어종 기록이 없는 루어 자리는 끌 수 있다
  if (f.lure === false && p.lure && !p.species.length) return false
  if (f.q) { const h = hay(p); if (!f.q.trim().split(/\s+/).every(w => h.includes(flat(w)))) return false }
  return true
}
