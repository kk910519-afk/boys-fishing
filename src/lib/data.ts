import type { Daily, Guide, Point, Regs, Spot } from './types.ts'
import type { TideStation } from './tide.ts'
export const DB = { points: [] as Point[], spots: [] as Spot[], stations: [] as TideStation[], ban: [] as { id: string; name: string; date: string; rings: [number, number][][] }[], daily: null as Daily | null, regs: null as unknown as Regs, guide: null as Guide | null, sample: false }
const load = async <T>(n: string): Promise<T> => { const r = await fetch(`./data/${n}`); if (!r.ok) throw new Error(`${n} ${r.status}`); return r.json() }
export async function loadAll() {
  DB.sample = new URLSearchParams(location.search).has('sample')
  const [points, spots, stations, ban, regs] = await Promise.all([load<Point[]>('points.json'), load<Spot[]>('spots.json'), load<TideStation[]>('stations.json'), load<typeof DB.ban>('ban.json'), load<Regs>('regs.json')])
  Object.assign(DB, { points, spots, stations, ban, regs })
  DB.guide = await load<Guide>('guide.json').catch(() => null)
  DB.daily = await load<Daily>('daily.json').catch(() => null)
  if (DB.sample) { const s = await load<Daily>('sample.json'); DB.daily = { ...(DB.daily ?? s), sample: true, sources: { ...(DB.daily?.sources ?? s.sources), ...s.sources } } }
}
export const coast = (id: string) => load<number[][]>(`coast-${id}.json`)
export const point = (id: string) => DB.points.find(p => p.id === id)
export const spotOf = (id: string) => DB.spots.find(s => s.officialId === id)
export const station = (code: string) => DB.stations.find(s => s.code === code)!
export const nameOf = (p: Point) => spotOf(p.id)?.displayName ?? p.name
