import { DB, nameOf, point, spotOf } from '../lib/data.ts'
import type { Point, SpeciesId } from '../lib/types.ts'
import { SPECIES } from '../lib/types.ts'
import { judge, WARN_MAX_AGE_H, type Verdict } from '../lib/score.ts'
import { dayInfo, type DayInfo } from '../lib/day.ts'
import { kstYmd } from '../lib/tide.ts'
import { esc, md } from '../ui.ts'
import { regionName, type RegionId } from '../lib/regions.ts'

/** 화면을 오가도 유지되는 선택 */
export interface Pick { date: string; region: RegionId | ''; species: SpeciesId | ''; access: '' | 'walk' | 'boat' }
const K = 'bf.pick'
export const now = () => Date.now()
export const today = () => kstYmd(now())
export const S: Pick = (() => { const d: Pick = { date: today(), region: '', species: '', access: '' }; try { const o = JSON.parse(sessionStorage.getItem(K) ?? '{}'); return { ...d, ...o, date: o.date >= d.date ? o.date : d.date } } catch { return d } })()
export const keep = () => sessionStorage.setItem(K, JSON.stringify(S))
export const addDays = (ymd: string, n: number) => kstYmd(Date.parse(ymd + 'T12:00:00+09:00') + n * 864e5)
export const verdict = (p: Point, date = S.date, species: SpeciesId | '' = S.species, day: DayInfo = dayInfo(p, date)): Verdict => judge({ point: p, spot: spotOf(p.id), date, species: species || null, daily: DB.daily, regs: DB.regs, guide: DB.guide, power: day.power, now: now() })
export const at = (iso: string | null | undefined) => (iso ? new Date(Date.parse(iso) + 9 * 3600e3).toISOString().slice(5, 16).replace('-', '/').replace('T', ' ') : '없음')
export const ACCESS: Record<string, string> = { walk: '도보', boat: '도선', both: '도보·도선', unknown: '가는 법 확인 필요' }
export const options = (a: [string, string][], v: string) => a.map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(n)}</option>`).join('')
export const speciesOptions = (v: string, all = '어종 전체') => options([['', all], ...SPECIES.map(s => [s.id, s.name] as [string, string])], v)
const sd = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8)} ${md(d).slice(-2, -1)}`
export const dateOptions = (v: string) => options([...Array(8).keys()].map(i => { const d = addDays(today(), i); return [d, i === 0 ? '오늘' : i === 1 ? '내일' : sd(d)] as [string, string] }).concat(v > addDays(today(), 7) ? [[v, sd(v)]] : []), v)
export const verdictTag = (v: Verdict) => `<span class="tag k-${v.kind} ${v.score !== null ? (v.score >= 55 ? 'hi' : v.score >= 35 ? 'md' : 'lo') : ''}">${v.kind === 'score' ? `<b>${v.score}</b>${v.label}` : esc(v.kind === 'ban' ? '출조 금지' : v.label)}</span>`
export const kindOf = (v: Verdict) => (v.kind === 'score' ? (v.score! >= 55 ? 'hi' : v.score! >= 35 ? 'md' : 'lo') : v.kind)
export { nameOf, point }
/** 아직 지나지 않은 첫 추천 시간대. 오늘 몫이 다 지났으면 null */
export const nextWindow = (d: DayInfo) => d.windows.filter(w => w.to > now())[0] ?? null
export const place = (p: Point) => { const r = regionName(p.region); return p.region === null ? `${p.admin} ${p.area}` : p.area.includes(r) ? p.area : `${r} ${p.area}` }

const LABEL: Record<string, string> = { warnings: '기상특보', sea: '바다예보', buoys: '수온·파고 관측', marine: '너울 모델', tidePoint: '예측조위', tides: '고·저조 API', tideSeries: '조위 시계열 API', currents: '조류예보 API', depth: '수심 격자 API', fishingIndex: '바다낚시지수' }
/** 상단에 늘 보이는 자료 기준 시각과, 누르면 나오는 목록 */
export function dataStatus(): { short: string; tone: string; html: string } {
  const d = DB.daily; if (!d) return { short: '예보 자료 없음', tone: 'bad', html: '<p>예보와 특보 자료가 없습니다. 연결된 곳에서 다시 열어 주세요. 안전 판단에 쓰지 마세요.</p>' }
  const w = d.sources.warnings, h = w.fetchedAt ? (now() - Date.parse(w.fetchedAt)) / 3600e3 : Infinity, old = h > WARN_MAX_AGE_H
  return {
    short: old ? '자료 오래됨' : `${at(w.fetchedAt)} 기준`, tone: old ? 'bad' : '',
    html: `${old ? '<p class="warnline">특보 자료가 오래돼 적합도를 내지 않습니다. 기상청 특보를 직접 확인하세요.</p>' : ''}<table class="t"><thead><tr><th>자료</th><th>받은 시각</th></tr></thead><tbody>${Object.entries(d.sources).map(([k, s]) => `<tr><td>${LABEL[k] ?? k}<small>${esc(s.source)}</small></td><td>${s.data ? at(s.fetchedAt) : '없음'}${s.ok ? '' : `<small>${s.data ? '이번 갱신 실패, 이전 자료' : esc(s.error?.includes('인증키') ? '인증키 등록 전' : '받지 못함')}</small>`}</td></tr>`).join('')}</tbody></table>`,
  }
}
