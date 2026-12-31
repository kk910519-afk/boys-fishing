import { kstMidnight, kstYmd } from './tide.ts'
import { S, keep } from './pick.ts'
/** 앱 전체가 보는 시각. 물때 띠를 끌면 바뀌고 지도 빛, 해류, 상세 화면이 함께 따라온다 */
type Fn = (t: number, day: boolean) => void
const fns = new Set<Fn>()
export const T = { t: Date.now(), live: true }
export const onTime = (f: Fn) => { fns.add(f); return () => { fns.delete(f) } }
export function setTime(t: number, live = false) {
  const day = kstYmd(t) !== S.date; T.t = t; T.live = live; if (day) { S.date = kstYmd(t); keep() }
  fns.forEach(f => f(t, day))
}
/** 시각은 그대로 두고 날짜만 옮긴다 */
export function setDay(ymd: string) { const now = Date.now(); if (ymd === kstYmd(now) && kstYmd(T.t) !== ymd) return setTime(now, true); setTime(kstMidnight(ymd) + (T.t - kstMidnight(kstYmd(T.t)))) }
setInterval(() => { if (T.live && !document.hidden) setTime(Date.now(), true) }, 60000)
