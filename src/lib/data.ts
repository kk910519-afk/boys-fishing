import type { Daily, Guide, Point, Regs, Spot } from './types.ts'
import type { TideStation } from './tide.ts'
import type { RegionId } from './regions.ts'
export const DB = { points: [] as Point[], etc: [] as Point[], stations: [] as TideStation[], ban: [] as { id: string; name: string; date: string; rings: [number, number][][] }[], daily: null as Daily | null, regs: null as unknown as Regs, guide: null as Guide | null, sample: false }
const load = async <T>(n: string): Promise<T> => { const r = await fetch(`./data/${n}`); if (!r.ok) throw new Error(`${n} ${r.status}`); return r.json() }
/** 서버가 받아 둔 특보·예보. 휴대폰에 남은 옛 응답 대신 늘 새로 묻는다 */
export const loadNow = async (): Promise<Daily | null> => { const r = await fetch('./data/now.json', { cache: 'no-cache' }); if (!r.ok) throw new Error(`now.json ${r.status}`); return r.json() }
const byId = new Map<string, Point>()
export async function loadAll() {
  DB.sample = new URLSearchParams(location.search).has('sample')
  const [points, stations, regs, guide, daily] = await Promise.all([load<Point[]>('points.json'), load<TideStation[]>('stations.json'), load<Regs>('regs.json'), load<Guide>('guide.json').catch(() => null), loadNow().catch(() => null)])
  Object.assign(DB, { points, stations, regs, guide, daily }); for (const p of points) byId.set(p.id, p)
  if (DB.sample) { const s = await load<Daily>('sample.json'); DB.daily = { ...(DB.daily ?? s), sample: true, sources: { ...(DB.daily?.sources ?? s.sources), ...s.sources } } }
}
let late: Promise<void> | null = null
/** 첫 화면 뒤에 받는 것: 6개 지역 밖의 공공데이터 포인트와 낚시금지구역 */
export const loadLate = () => (late ??= Promise.all([load<Point[]>('etc.json'), load<typeof DB.ban>('ban.json')]).then(([etc, ban]) => { Object.assign(DB, { etc, ban }); for (const p of etc) byId.set(p.id, p) }).catch(() => { late = null }))
export const geo = (id: string) => load<any>(`geo/${id}.json`)
export const korea = () => load<number[][]>('korea.json')
const det = new Map<string, Promise<Record<string, Spot>>>()
/** 한 자리의 자세한 자료(지역 파일을 한 번만 받는다) */
export async function spotOf(p: Point): Promise<Spot> {
  const none: Spot = { id: p.id, matchNote: '', open: [], fields: {}, seats: [], rec: [] }; if (!p.region) return none
  return (await details(p.region))[p.id] ?? none
}
export const details = (r: RegionId) => { let d = det.get(r); if (!d) { d = load<Record<string, Spot>>(`detail-${r}.json`); det.set(r, d); d.catch(() => det.delete(r)) } return d }
export const point = (id: string) => byId.get(id)
export const station = (code: string) => DB.stations.find(s => s.code === code)!
