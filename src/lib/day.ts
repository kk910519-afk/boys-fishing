import { DB, station } from './data.ts'
import type { Point } from './types.ts'
import { extremes, kstMidnight, tideHeight, type TideExtreme } from './tide.ts'
import { hourlyAt, hourlyExtremes } from './hourly.ts'
import { bestWindows, phaseSpans, type Phase, type PhaseSpan, type Window } from './phase.ts'
import { lunarDay, mulName, sun, tidePower, type TidePower } from './sky.ts'
const DAY = 864e5
export interface DayInfo { ymd: string; from: number; ex: TideExtreme[]; official: boolean; src: string; srcUrl: string; range: number; power: TidePower; mul: string | null; rise: number; set: number; spans: PhaseSpan[]; windows: Window[]; height: (t: number) => number; phaseAt: (t: number) => Phase | null }
// 같은 예측 지점과 날짜는 한 번만 계산한다(포인트가 수백 곳이라 필요하다)
const memo = new Map<string, { wide: TideExtreme[]; official: boolean; height: (t: number) => number; src: string; srcUrl: string }>()
export const resetDays = () => memo.clear()
/** 한 포인트의 하루: 고·저조, 물때, 해, 추천 시간대. 조사원 예측값이 있으면 그것을, 없는 날은 조화상수 계산값을 쓴다 */
export function dayInfo(p: Point, ymd: string): DayInfo {
  const st = station(p.station), from = kstMidnight(ymd), a = from - DAY / 2, b = from + DAY * 1.5, cut = (x: TideExtreme[]) => x.filter(e => e.t >= a && e.t < b), full = (x: TideExtreme[]) => x.filter(e => e.t >= from && e.t < from + DAY).length >= 2
  const tp = DB.daily?.sources.tidePoint?.data, near = tp?.near[p.id], s = near ? tp!.series[near.uii] : undefined, api = DB.daily?.sources.tides?.data?.[p.station]
  const key = `${near?.uii ?? p.station}|${ymd}`, hit = memo.get(key)
  let wide = hit?.wide ?? [], official = hit?.official ?? false, height = hit?.height ?? ((t: number) => tideHeight(st, t))
  let src = `${st.name} 조화상수 계산값, ${p.stationKm}km. 조사원 예측과 30분, 30cm까지 다를 수 있음`, srcUrl = 'https://www.data.go.kr/data/15117796/fileData.do'
  if (hit) { src = hit.official ? (near && s ? `국립해양조사원 예측조위, ${near.name} ${near.km}km` : `국립해양조사원 조석예보, ${st.name} ${p.stationKm}km`) : src; srcUrl = hit.srcUrl }
  else if (s && s.t0 <= from && s.t0 + (s.h.length - 1) * 3600e3 >= from + DAY - 3600e3) {
    wide = cut(hourlyExtremes(s.t0, s.h)); official = true; height = t => hourlyAt(s.t0, s.h, t) ?? tideHeight(st, t)
    src = `국립해양조사원 예측조위, ${near!.name} ${near!.km}km`; srcUrl = DB.daily!.sources.tidePoint.url
  } else if (api && full(cut(api))) { wide = cut(api); official = true; src = `국립해양조사원 조석예보, ${st.name} ${p.stationKm}km`; srcUrl = DB.daily!.sources.tides.url } else wide = cut(extremes(st, a, b))
  if (!hit) memo.set(key, { wide, official, height, src, srcUrl })
  const ex = wide.filter(x => x.t >= from && x.t < from + DAY), hs = ex.map(x => x.h), range = hs.length > 1 ? Math.max(...hs) - Math.min(...hs) : 0
  const { rise, set } = sun(ymd, p.lat, p.lon), L = lunarDay(ymd), spans = phaseSpans(wide)
  const good = p.region === 'ulleung' ? [] : p.phases
  const w = good.length ? bestWindows(spans, good, rise, set) : []
  // 원본에 물때가 없거나 울릉도면 해뜰녘·해질녘을 쓴다
  const windows = w.length ? w : [{ from: rise - 18e5, to: rise + 9e6, why: ['해뜰녘'], rank: 2 }, { from: set - 9e6, to: set, why: ['해질녘'], rank: 2 }]
  return { ymd, from, ex, official, src, srcUrl, range, power: tidePower(range, st.m2[0], st.s2[0]), mul: L ? mulName(L.day) : null, rise, set, spans, windows, height, phaseAt: t => spans.find(x => t >= x.from && t < x.to)?.phase ?? null }
}
