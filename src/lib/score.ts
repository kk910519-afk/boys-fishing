import type { Closure, Daily, Guide, Point, Regs, SpeciesId, Spot, SeaRow, Buoy } from './types.ts'
import { speciesName } from './types.ts'
import { blockingFor } from './warnings.ts'
import { angDiff, dirDeg, dirName } from './geo.ts'
import { warningAreas, type RegionId } from './regions.ts'
import { kstMidnight, kstYmd } from './tide.ts'
import { lunarDay, mulName, type TidePower } from './sky.ts'

/** 특보 자료를 믿는 한도. 갱신이 멈추면 안전하다고 말하지 않는다 */
export const WARN_MAX_AGE_H = 12
export type Tone = 'good' | 'mid' | 'bad' | 'info'
export interface Reason { tone: Tone; text: string; src: string }
export interface Verdict {
  kind: 'ban' | 'unknown' | 'score'
  title: string; score: number | null; label: string; reasons: Reason[]
  /** 물때·시즌·수온만 본 값. 예보가 없는 날 순서를 매길 때만 쓴다 */
  partial: number
}
export interface Input { point: Point; spot?: Spot; date: string; species?: SpeciesId | null; daily: Daily | null; regs: Regs; guide: Guide | null; power: TidePower; now: number }

const inSeason = (ymd: string, c: { from: string; to: string }) => { const m = ymd.slice(5); return c.from <= c.to ? m >= c.from && m <= c.to : m >= c.from || m <= c.to }
export const isClosed = (regs: Regs, s: SpeciesId, ymd: string) => { const c = regs.species[s]?.closed; return !!c && inSeason(ymd, c) }
export const closureFor = (regs: Regs, id: string, ymd: string): Closure | undefined => regs.closures.find(c => c.pointId === id && (!c.from || ymd >= c.from) && (!c.to || ymd <= c.to))

const BUOYS: Record<RegionId, string[]> = { jeju: ['서귀포', '중문', '마라도', '가파도', '제주항', '협재', '우도'], chuja: ['추자도'], ulleung: ['울릉도', '울릉읍', '혈암', '구암'], yeosu: ['거문도', '금오도', '초도', '나로도'], namhae: ['남해', '두미도', '사량도', '통영'], geoje: ['해금강', '거제도', '이수도', '지심도', '소매물도'] }
const JEJU_NEAR: [RegExp, string[]][] = [[/마라도|가파도/, ['가파도', '마라도']], [/차귀|비양|서부/, ['신창', '협재', '구엄']], [/우도|동부/, ['우도', '신산']], [/북/, ['제주항', '구엄']], [/남부/, ['중문', '서귀포']]]
export function buoyFor(p: Point, buoys: Buoy[] | null | undefined): Buoy | null {
  if (!p.region || !buoys) return null
  let names = BUOYS[p.region]
  if (p.region === 'jeju') names = [...(JEJU_NEAR.find(([re]) => re.test(p.area + p.name))?.[1] ?? []), ...names]
  if (p.region === 'yeosu' && p.lat > 34.33) names = ['금오도', '나로도', '초도', '거문도']
  return names.map(n => buoys.find(b => b.name === n && b.sst !== null)).find(Boolean) ?? null
}
export const seaRows = (d: Daily | null, sea: string | null, ymd: string): SeaRow[] => (sea && d?.sources.sea.data?.[sea]?.rows.filter(r => r.date === ymd)) || []
/** "북서-북" → [315, 0] */
export const windDirs = (s: string) => s.split('-').map(dirDeg).filter((x): x is number => x !== null)
/** 공공데이터 "11물~5물" 같은 물때 범위에 오늘 물때가 드는가. 범위 표기가 없으면 null */
export function mulInRange(raw: string, mul: string): boolean | null {
  if (/조금\s*전후/.test(raw)) return /^(조금|14물|13물|1물|2물)$/.test(mul)
  const m = raw.match(/(\d+)\s*물\s*~\s*(\d+)\s*물/); if (!m) return null
  const n = mul === '조금' ? 15 : parseInt(mul), a = +m[1], b = +m[2]
  return a <= b ? n >= a && n <= b : n >= a || n <= b
}
const months = (g: Guide | null, s: SpeciesId, r: RegionId | null) => { const x = g?.species[s] as any; const v = (r === 'ulleung' ? x?.monthsUlleung?.value : null) ?? x?.months?.value; return Array.isArray(v) && v.length === 12 ? v as number[] : null }
export const monthLevel = (g: Guide | null, s: SpeciesId, r: RegionId | null, ymd: string) => months(g, s, r)?.[+ymd.slice(5, 7) - 1] ?? null
export const tempRange = (g: Guide | null, s: SpeciesId): { min: number; max: number | null; note?: string } | null => (g?.species[s] as any)?.tempRange?.value ?? null

export function judge(i: Input): Verdict {
  const { point: p, date, daily: d, regs, guide, now } = i
  const R: Reason[] = [], today = kstYmd(now), ahead = Math.round((kstMidnight(date) - kstMidnight(today)) / 864e5)
  const area = i.spot ?? (p.region ? warningAreas(p.region, p.lat, p.lon) : null)
  const out = (kind: Verdict['kind'], title: string, label: string, score: number | null, partial = 0): Verdict => ({ kind, title, label, score, reasons: R, partial })

  // 1. 막는 것부터
  const ban: Reason[] = []
  const c = closureFor(regs, p.id, date)
  if (c && !c.partial) ban.push({ tone: 'bad', text: c.text, src: `통제 공지 ${c.date ?? '기준일 미상'}` })
  if (p.ban.length) ban.push({ tone: 'bad', text: '해도에 표시된 낚시금지구역 안이거나 100m 안쪽입니다.', src: '국립해양조사원 낚시금지구역 2025-08-13' })
  const w = d?.sources.warnings, age = w?.fetchedAt ? (now - Date.parse(w.fetchedAt)) / 3600e3 : Infinity
  const act = w?.data && area ? blockingFor(w.data.items, area.zones, area.lands) : []
  if (act.length && ahead <= 1) for (const x of act) ban.push({ tone: 'bad', text: `${x.kind}${x.level} 발효 중${ahead === 1 ? '. 해제를 확인하기 전에는 계획하지 마세요' : ''}.`, src: `기상청 특보 ${w!.data!.announced?.slice(0, 16).replace('T', ' ') ?? ''} 발표` })
  if (i.species && isClosed(regs, i.species, date)) ban.push({ tone: 'bad', text: `${speciesName(i.species)} 금어기입니다. ${regs.species[i.species].text}.`, src: `${regs.law.name} 별표 1` })
  if (ban.length) { R.push(...ban); return out('ban', '출조 금지', '출조 금지', null) }

  // 2. 물때·시즌·수온 (예보 없이도 알 수 있는 것)
  const ul = p.region === 'ulleung', W = ul ? { wave: 30, swell: 20, wind: 22, temp: 18, season: 8, tide: 2 } : { wave: 25, swell: 10, wind: 20, temp: 15, season: 15, tide: 15 }
  const cand = (i.species ? [i.species] : p.species).filter(s => !isClosed(regs, s, date))
  for (const s of i.species ? [] : p.species) if (isClosed(regs, s, date)) R.push({ tone: 'bad', text: `${speciesName(s)}은 금어기라 잡으면 안 됩니다.`, src: `${regs.law.name} 별표 1` })
  let season = 0.5
  const lv = cand.map(s => [s, monthLevel(guide, s, p.region, date)] as const).filter(x => x[1] !== null).sort((a, b) => b[1]! - a[1]!)
  if (lv.length) { const [s, l] = lv[0]; season = l! / 3; R.push({ tone: l! >= 2 ? 'good' : l === 1 ? 'mid' : 'bad', text: `${+date.slice(5, 7)}월 ${speciesName(s)}: ${['거의 안 나오는 때', '가능한 때', '좋은 때', '제철'][l!]}.`, src: '어종별 월별 표' }) }
  let temp = 0.5
  const b = buoyFor(p, d?.sources.buoys.data), bAge = b?.time ? (now - Date.parse(b.time)) / 3600e3 : Infinity
  if (b?.sst != null && bAge < 36 && ahead <= 7 && cand.length) {
    const fit = cand.map(s => { const r = tempRange(guide, s); if (!r) return null; const o = b.sst! < r.min ? r.min - b.sst! : r.max !== null && b.sst! > r.max ? b.sst! - r.max : 0; return [s, o] as const }).filter(x => x !== null).sort((x, y) => x![1] - y![1])[0]
    if (fit) { temp = fit[1] === 0 ? 1 : Math.max(0, 1 - fit[1] / 5); R.push({ tone: temp >= 0.9 ? 'good' : temp >= 0.5 ? 'mid' : 'bad', text: `수온 ${b.sst}℃(${b.name} 부이). ${speciesName(fit[0])} 적정 수온${fit[1] === 0 ? ' 안' : `에서 ${fit[1].toFixed(1)}℃ 벗어남`}.`, src: `기상청 부이 ${b.time?.slice(5, 16).replace('T', ' ')}` }) }
  } else R.push({ tone: 'info', text: '이 자리에 쓸 수 있는 최근 수온 관측이 없습니다.', src: '기상청 부이' })
  const L = lunarDay(date), mul = L ? mulName(L.day) : null, inR = mul ? mulInRange(p.tideRaw, mul) : null
  let tide = i.power === 'mid' ? 1 : i.power === 'spring' ? 0.75 : 0.6
  if (inR !== null) tide = inR ? 1 : 0.35
  if (ul) R.push({ tone: 'info', text: '울릉도는 조차가 30cm 안팎이라 물때 비중을 낮추고 파고·너울·바람·수온을 크게 봤습니다.', src: '국립해양조사원 조화상수' })
  else R.push({ tone: tide >= 0.9 ? 'good' : tide >= 0.6 ? 'mid' : 'bad', text: inR !== null ? `오늘 ${mul}, 이 자리에 맞는 물때(${p.tideRaw}) ${inR ? '안' : '밖'}입니다.` : `${mul ? mul + ', ' : ''}${{ spring: '물살이 센 사리 무렵', mid: '물살이 적당한 때', neap: '물살이 약한 조금 무렵' }[i.power]}입니다.`.replace('오늘 ', ahead ? '' : '오늘 '), src: inR !== null ? '갯바위낚시포인트 원본' : '조차 계산' })
  if (c?.partial) R.unshift({ tone: 'bad', text: c.text, src: `통제 공지 ${c.date ?? '기준일 미상'}` })
  const partial = (c?.partial ? 0.4 : 1) * Math.round((100 * (season * W.season + temp * W.temp + tide * W.tide)) / (W.season + W.temp + W.tide))

  // 3. 예보가 없거나 오래되면 점수를 내지 않는다
  if (!p.region || !area) { R.unshift({ tone: 'info', text: '상세 지역이 아니라 특보와 파고를 대조하지 않았습니다.', src: '앱 범위' }); return out('unknown', '판단 보류', '기본 정보만', null, partial) }
  if (!w?.data || age > WARN_MAX_AGE_H) { R.unshift({ tone: 'bad', text: w?.data ? `특보 자료가 ${Math.floor(age)}시간 전 것이라 지금 상황을 알 수 없습니다. 기상청 특보를 직접 확인하세요.` : '특보 자료가 없습니다. 기상청 특보를 직접 확인하세요.', src: '기상청 특보' }); return out('unknown', '판단 보류', '특보 확인 필요', null, partial) }
  const rows = seaRows(d, area.sea, date), z = d!.sources.sea, zAge = z.fetchedAt ? (now - Date.parse(z.fetchedAt)) / 3600e3 : Infinity
  const waves = rows.flatMap(r => r.wave ?? []), winds = rows.flatMap(r => r.ws ?? [])
  if (!waves.length || !winds.length || zAge > 24) { R.unshift({ tone: 'bad', text: ahead < 0 ? '지난 날짜입니다.' : zAge > 24 ? '바다예보가 하루 넘게 갱신되지 않았습니다.' : '이 날짜의 파고·바람 예보가 아직 없습니다. 보통 출조 3일 전부터 나옵니다.', src: '기상청 해상 단기예보' }); return out('unknown', '판단 보류', ahead < 0 ? '지난 날짜' : '예보 없음', null, partial) }

  // 4. 파고·바람·너울
  const wMax = Math.max(...waves), wMin = Math.min(...waves), wsMax = Math.max(...winds), zone = z.data![area.sea].zone, src = `기상청 ${zone} 예보`
  let cap = c?.partial ? 34 : 100
  const wave = wMax <= 1 ? 1 : wMax <= 1.5 ? 0.8 : wMax <= 2 ? 0.55 : wMax < 3 ? 0.25 : 0
  if (wMax >= 3) cap = 30; else if (wMax > 2) cap = 50; else if (wMax > 1.5) cap = 74
  R.unshift({ tone: wave >= 0.8 ? 'good' : wave >= 0.5 ? 'mid' : 'bad', text: `파고 ${wMin}~${wMax}m.${wMax >= 3 ? ' 풍랑주의보 기준(3m)에 닿는 높이입니다.' : ''}`, src })
  const dirs = rows.flatMap(r => windDirs(r.wind)), head = p.face !== null && dirs.some(x => angDiff(x, p.face!) <= 60)
  let wind = wsMax <= 6 ? 1 : wsMax <= 9 ? 0.75 : wsMax <= 12 ? 0.4 : 0.1
  if (head) wind *= 0.6
  if (wsMax >= 14) cap = Math.min(cap, 34); else if (wsMax >= 10 && head) cap = Math.min(cap, 54)
  R.splice(1 + +!!c?.partial, 0, { tone: wind >= 0.7 ? 'good' : wind >= 0.4 ? 'mid' : 'bad', text: `${[...new Set(rows.map(r => r.wind))].join(', ')}풍 최대 ${wsMax}m/s${p.face === null ? '' : head ? `, 이 자리에는 맞바람(${dirName(p.face)}쪽 바다)` : ', 맞바람은 아님'}.`, src })
  let swell = 0.5
  const m = d!.sources.marine, a = m.data?.at[p.id] ?? m.data?.at[p.region]
  if (m.data && a) {
    const s0 = (kstMidnight(date) - m.data.t0) / (m.data.stepH * 3600e3), k = [...Array(8).keys()].map(x => x + s0).filter(x => a.swell[x] != null)
    if (k.length) { const h = Math.max(...k.map(x => a.swell[x]!)), t = Math.max(...k.map(x => a.period[x] ?? 0)); swell = h < 0.5 ? 1 : h < 1 ? 0.75 : h < 1.5 ? 0.4 : 0.1; if (h >= 1.5 && t >= 8) cap = Math.min(cap, 34); R.splice(2 + +!!c?.partial, 0, { tone: swell >= 0.75 ? 'good' : swell >= 0.4 ? 'mid' : 'bad', text: `너울 최대 ${h.toFixed(1)}m, 주기 ${t.toFixed(0)}초(모델 추정).${h >= 1.5 && t >= 8 ? ' 잔잔해 보여도 큰 물결이 올라올 수 있습니다.' : ''}`, src: 'Open-Meteo 모델, 참고용' }) }
  }
  if (act.length) R.unshift({ tone: 'bad', text: `지금 ${act.map(x => x.kind + x.level).join(', ')}가 발효 중입니다. 출조 전날 다시 확인하세요.`, src: '기상청 특보' })
  const raw = wave * W.wave + swell * W.swell + wind * W.wind + temp * W.temp + season * W.season + tide * W.tide, score = Math.min(cap, Math.round(raw))
  return out('score', String(score), score >= 75 ? '좋음' : score >= 55 ? '무난' : score >= 35 ? '까다로움' : '권하지 않음', score, partial)
}
