import { DB, loadNow, point } from './data.ts'
import { cellKey, cellsOf, marineUrls, mergeMarine, parseMarine, type Fresh } from './marine.ts'
import type { Daily } from './types.ts'
import type { RegionId } from './regions.ts'
import { WARN_MAX_AGE_H } from './score.ts'
/** 앱을 열거나 다시 볼 때 새 값을 받는다. 바람·파도·해류는 Open-Meteo에서 휴대폰이 바로, 특보와 예보는 서버가 받아 둔 파일에서 */
const NOW_MS = 5 * 6e4, SEA_MS = 20 * 6e4, RETRY_MS = 2 * 6e4, FILE = './data/live.json'
const cells = new Map<string, Fresh>(), tried = new Map<string, number>(), fns = new Set<() => void>()
let base: Daily['sources']['marine'] | null = null, nowAt = Date.now()
/** 새 값이 들어왔을 때 화면이 다시 그릴 일 */
export const onData = (f: () => void) => { fns.add(f); return () => { fns.delete(f) } }
/** 서버 자료에 바로 받은 칸을 끼워 앱이 쓰는 자료로 만든다 */
function compose() { const d = DB.daily; if (d && base) DB.daily = { ...d, sources: { ...d.sources, marine: { ...base, data: mergeMarine(base.data, base.fetchedAt ? Date.parse(base.fetchedAt) : 0, [...cells.values()]) } } } }
const cache = () => caches.open('bf-now')
/** 자료를 읽은 뒤 한 번. 지난번에 바로 받아 둔 값을 되살려, 신호가 없는 곳에서 다시 열어도 마지막 값이 남게 한다 */
export async function initLive() {
  base = DB.daily?.sources.marine ?? null; if (DB.sample) return
  try { const r = await (await cache()).match(FILE); if (r) for (const x of (await r.json()) as Fresh[]) if (Date.now() - x.at < 1728e5) cells.set(cellKey(x.c.lat, x.c.lon), x) } catch { /* 저장소를 쓸 수 없는 브라우저 */ }
  compose()
}
/** 그 지역('' 은 전체)에서 값이 필요한 칸. 서버 자료가 있으면 바다로 확인된 칸만 묻는다 */
function need(r: RegionId | '') { const sea = new Set(base?.data?.cells.map(c => cellKey(c.lat, c.lon)) ?? []); return cellsOf(DB.points.filter(p => !r || p.region === r)).filter(c => !sea.size || sea.has(cellKey(...c))) }
/** 그 지역의 바람·파도를 받은 때. 바로 받은 칸이 하나라도 없으면 서버가 받은 때 */
export function seaAt(r: RegionId | ''): string | null {
  const b = base?.fetchedAt ?? null, t = Math.min(...need(r).map(c => cells.get(cellKey(...c))?.at ?? 0)); return Number.isFinite(t) && t > (b ? Date.parse(b) : 0) ? new Date(t).toISOString() : b
}
const get = async (u: string) => { const r = await fetch(u, { signal: AbortSignal.timeout(15000), referrerPolicy: 'no-referrer', credentials: 'omit' }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() }
async function sea(r: RegionId | ''): Promise<boolean> {
  const t = Date.now(), old = need(r).filter(c => t - (cells.get(cellKey(...c))?.at ?? 0) > SEA_MS); if (!old.length || t - (tried.get(r) ?? 0) < RETRY_MS) return false
  tried.set(r, t); const L = Array.from({ length: Math.ceil(old.length / 90) }, (_, i) => old.slice(i * 90, i * 90 + 90))
  const got = await Promise.allSettled(L.map(async q => { const m = parseMarine(...(await Promise.all(marineUrls(q).map(get)) as [unknown, unknown]), q); for (const c of m.cells) cells.set(cellKey(c.lat, c.lon), { at: t, t0: m.t0, c }) }))
  for (const g of got) if (g.status === 'rejected') console.info('바람·파도 새 값을 받지 못해 가진 값을 씁니다:', String(g.reason?.message ?? g.reason))
  if (!got.some(g => g.status === 'fulfilled')) return false
  try { await (await cache()).put(FILE, new Response(JSON.stringify([...cells.values()]))) } catch { /* 저장하지 못해도 화면에는 쓴다 */ } return true
}
/** 서버가 받아 둔 특보·예보·부이 */
async function now(): Promise<boolean> {
  if (Date.now() - nowAt < NOW_MS) return false; nowAt = Date.now()
  try { const d = await loadNow(); if (!d || d.generatedAt === DB.daily?.generatedAt) return false; DB.daily = d; base = d.sources.marine; return true } catch { nowAt = Date.now() - NOW_MS + RETRY_MS; return false }
}
/** 지금 보는 화면의 지역 */
const here = (): RegionId | '' | null => { const [, v = 'map', id = ''] = location.hash.split('?')[0].split('/'); if (v === 'guide' || v === 'log') return null; return v === 'spot' ? point(decodeURIComponent(id))?.region ?? null : pick() }
let pick: () => RegionId | '' = () => '', busy = false, again = false
export const watchRegion = (f: typeof pick) => { pick = f }
/** 켜 둔 사이에 특보나 예보가 너무 오래된 것이 되면, 새로 받지 못해도 점수를 거둬야 한다 */
const old = () => { const s = DB.daily?.sources, h = (t?: string | null) => (t ? (Date.now() - Date.parse(t)) / 36e5 : 1e9); return `${h(s?.warnings.fetchedAt) > WARN_MAX_AGE_H} ${h(s?.sea.fetchedAt) > 24}` }
let was = ''
export async function refresh() {
  const o = old(); if (was && o !== was) { was = o; fns.forEach(f => f()) } was = o
  if (DB.sample || document.hidden || navigator.onLine === false) return; if (busy) { again = true; return } busy = true
  try { const r = here(), a = await Promise.all([now(), r === null ? false : sea(r)]); if (a.some(Boolean)) { compose(); fns.forEach(f => f()) } } catch (e) { console.info('새 값', e) } finally { busy = false }
  if (again) { again = false; void refresh() }
}
