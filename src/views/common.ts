import { DB } from '../lib/data.ts'
import type { Point, Pos, SpeciesId } from '../lib/types.ts'
import { SPECIES, speciesName } from '../lib/types.ts'
import { judge, WARN_MAX_AGE_H, type Verdict } from '../lib/score.ts'
import { dayInfo, type DayInfo } from '../lib/day.ts'
import { seaAt } from '../lib/live.ts'
import { S, today } from '../lib/pick.ts'
import { REGIONS, regionName } from '../lib/regions.ts'
import { esc, fishMark, md } from '../ui.ts'
import type { Kind } from '../map/icons.ts'
export { S, keep, today, addDays } from '../lib/pick.ts'
export const now = () => Date.now()
const memo = new Map<string, Verdict>()
export const resetVerdicts = () => memo.clear()
export function verdict(p: Point, date = S.date, species: SpeciesId | '' = S.species, day?: DayInfo): Verdict {
  const k = `${p.id}|${date}|${species}`; let v = memo.get(k)
  if (!v) { v = judge({ point: p, date, species: species || null, daily: DB.daily, regs: DB.regs, guide: DB.guide, power: (day ?? dayInfo(p, date)).power, now: now() }); memo.set(k, v) }
  return v
}
export const at = (iso: string | null | undefined) => { if (!iso) return '없음'; const s = new Date(Date.parse(iso) + 9 * 3600e3).toISOString(); return `${+s.slice(5, 7)}월 ${+s.slice(8, 10)}일 ${s.slice(11, 16)}` }
export const ACCESS: Record<string, string> = { walk: '걸어서', boat: '배로', both: '걸어서·배로', unknown: '가는 법 확인 필요' }
export const POS: Record<Pos, [string, string]> = {
  official: ['공공데이터 좌표', '해양수산부 갯바위낚시포인트에 적힌 좌표입니다.'], exact: ['이름 있는 지형 위치', '지도에서 같은 이름의 바위나 여, 곶을 찾아 놓은 위치입니다.'],
  side: ['섬의 그쪽 해안까지', '어느 섬의 어느 쪽인지까지만 확인했습니다. 정확한 바위는 다를 수 있습니다.'], area: ['섬·마을까지만 확인', '정확한 자리는 확인하지 못했습니다. 지도 표시는 섬이나 마을의 가운데입니다.'], none: ['지도 위치 확인 필요', '지도에 표시할 근거를 찾지 못했습니다. 이름으로 선장이나 현지 낚시점에 물어보세요.'],
}
export const options = (a: [string, string][], v: string) => a.map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(n)}</option>`).join('')
export const speciesOptions = (v: string) => options(SPECIES.map(s => [s.id, s.name] as [string, string]), v)
export const kindOf = (v: Verdict): Kind => (v.kind === 'score' ? (v.score! >= 55 ? 'hi' : v.score! >= 35 ? 'md' : 'lo') : v.kind)
/** 지도에서는 특보로 하루 막힌 자리(찌 모양)와 늘 막힌 자리(마름모)를 가른다 */
export const pinKind = (v: Verdict): Kind => (v.kind === 'ban' && v.reasons.every(r => /발효 중/.test(r.text)) ? 'storm' : kindOf(v))
/** 점수는 늘 "점"을 붙여 개수로 읽히지 않게 한다 */
export const verdictTag = (v: Verdict) => `<span class="tag k-${kindOf(v)}">${v.kind === 'score' ? `<b>${v.score}점</b> ${v.label}` : esc(v.kind === 'ban' ? '출조 금지' : v.label)}</span>`
/** 아직 지나지 않은 첫 추천 시간대. 오늘 몫이 다 지났으면 null */
export const nextWindow = (d: DayInfo) => d.windows.filter(w => w.to > now())[0] ?? null
export const place = (p: Point) => { const r = regionName(p.region); return p.region === null ? `${p.admin} ${p.area}` : p.area.includes(r) ? p.area : `${r} ${p.area}` }
export const fishRow = (p: Point) => p.species.map(s => `<span class="f1" title="${speciesName(s)}">${fishMark(s)}</span>`).join('')
export const regionTabs = (v: string, f: (id: string) => string = () => '') => REGIONS.map(r => `<button class="chip" data-r="${r.id}" aria-pressed="${r.id === v}">${r.name}${f(r.id)}</button>`).join('')
export const speciesTabs = (v: string, all = true) => `${all ? `<button class="chip" data-s="" aria-pressed="${!v}">어종 전체</button>` : ''}${SPECIES.map(s => `<button class="chip fishy" data-s="${s.id}" aria-pressed="${s.id === v}">${fishMark(s.id)}${s.name}</button>`).join('')}`
/** 가로로 넘치는 칩 줄에서 고른 칩이 보이게 */
export const reveal = (row: HTMLElement | null) => { const b = row?.querySelector<HTMLElement>('[aria-pressed=true]'); if (row && b) row.scrollLeft = b.offsetLeft - row.clientWidth / 2 + b.offsetWidth / 2 }

const LABEL: Record<string, string> = { warnings: '기상특보', sea: '바다예보', buoys: '수온·파고 관측', marine: '바람·너울·해류 모델', tidePoint: '예측조위', tides: '고·저조 API', tideSeries: '조위 시계열 API', currents: '조류예보 API', depth: '수심 격자 API', fishingIndex: '바다낚시지수' }
/** 늘 보이는 자료 기준 시각과, 누르면 나오는 목록 */
export function dataStatus(): { short: string; tone: string; html: string } {
  const d = DB.daily; if (!d) return { short: '예보 자료 없음', tone: 'bad', html: '<p>예보와 특보 자료가 없습니다. 인터넷에 연결된 곳에서 다시 열어 주세요. 안전 판단에 쓰지 마세요.</p>' }
  const w = d.sources.warnings, h = w.fetchedAt ? (now() - Date.parse(w.fetchedAt)) / 3600e3 : Infinity, old = h > WARN_MAX_AGE_H
  return {
    short: old ? '예보가 오래됐습니다' : `${at(w.fetchedAt)} 예보`, tone: old ? 'bad' : '',
    html: `${old ? '<p class="warnline">특보 자료가 오래돼 점수를 내지 않습니다. 기상청 특보를 직접 확인하세요.</p>' : ''}<table class="t"><thead><tr><th>자료</th><th>받은 시각</th></tr></thead><tbody>${Object.entries(d.sources).map(([k, s]) => `<tr><td>${LABEL[k] ?? k}<small>${esc(s.source)}</small></td><td>${s.data ? at(k === 'marine' ? seaAt(S.region) : s.fetchedAt) : '없음'}${s.ok ? '' : `<small>${s.data ? '이번 갱신 실패, 이전 자료' : esc(s.error?.includes('인증키') ? '인증키 등록 전' : '받지 못함')}</small>`}</td></tr>`).join('')}</tbody></table><p class="note">바람·너울·해류는 앱을 열거나 다시 볼 때 새 값을 받습니다. 특보와 바다예보는 한 시간쯤마다 받아 두며, 더 늦어질 때도 있습니다. 출조 전에 기상청 특보를 한 번 더 확인하세요.</p>
      <h3>점수 읽는 법</h3><p>파고, 바람, 너울, 수온, 시즌, 물때를 합친 0~100점입니다. 75점부터 좋음, 55점부터 무난, 35점부터 까다로움입니다. 특보나 통제가 있으면 점수 대신 출조 금지로 표시합니다.</p>
      <h3>지도와 자료</h3><p class="cred">지형: Copernicus DEM GLO-30 © DLR·Airbus, ESA 제공. AWS Terrain Tiles(Mapzen). 바다 깊이: NOAA ETOPO 2022. 해안선·길·이름: © OpenStreetMap 기여자(ODbL). 바람·파도·해류: Open-Meteo. 포인트: 해양수산부 갯바위낚시포인트, 디낚, 낚시춘추. 예측조위·낚시금지구역: 국립해양조사원, 해양수산부. 특보·예보: 기상청. 글꼴: IBM Plex Sans KR, 함렛(OFL). 지도 엔진: MapLibre GL.</p>`,
  }
}
export { md, today as todayYmd }
