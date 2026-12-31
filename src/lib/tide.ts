/**
 * 조석 계산. 국립해양조사원이 공개한 기준항 조화상수(M2·S2·K1·O1, 평균해면)를 쓴다.
 * 높이는 기본수준면(약최저저조면, DL) 위 cm.
 * 지각 관례: 공개 상수의 지각은 한국표준시 시계를 그대로 세계시처럼 넣은 값이다.
 *   근거 1) 독립 해양모델 5개 지점의 M2 그리니치 지각과 차이가 평균 261.3도(이 관례 260.9, 동경 135도 관례 270.0)
 *   근거 2) 국립해양조사원 2025-11 공표 고조 시각 16곳과 평균 1.6분 차이(다른 관례는 -13.9분)
 *   관례를 바꾸면 고·저조가 약 19분 어긋난다.
 * N2·K2·P1·Q1은 공개 상수에 없어 평형조석 비율로 추정해 더한다(추정분조).
 */
export interface TideStation {
  code: string; name: string; lat: number; lon: number
  /** [진폭 cm, 지각 °] */
  m2: [number, number]; s2: [number, number]; k1: [number, number]; o1: [number, number]
  /** 기본수준면 위 평균해면 cm */
  msl: number
}
export interface TideExtreme { t: number; h: number; type: 'high' | 'low' }

const D = Math.PI / 180
const J2000 = Date.UTC(2000, 0, 1, 12)
const DAY = 86400000
export const KST = 9 * 3600000

/** 천문 인수(도). s 달, h 해, p 달 근지점, N 승교점 */
function astro(t: number) {
  const d = (t + KST - J2000) / DAY
  return {
    s: 218.3164477 + 13.17639648 * d,
    h: 280.46646 + 0.98564736 * d,
    p: 83.3532465 + 0.11140353 * d,
    N: 125.04452 - 0.05295377 * d,
  }
}

const wrap = (x: number) => ((x + 540) % 360 + 360) % 360 - 180

export interface TideOptions { inferred?: boolean }

export function tideHeight(st: TideStation, t: number, opt: TideOptions = {}): number {
  const { s, h, p, N } = astro(t)
  const T = (((t + KST) % DAY) / DAY) * 360
  const n = N * D
  const fM2 = 1 - 0.037 * Math.cos(n), uM2 = -2.1 * Math.sin(n)
  const fK1 = 1.006 + 0.115 * Math.cos(n), uK1 = -8.9 * Math.sin(n)
  const fO1 = 1.009 + 0.187 * Math.cos(n), uO1 = 10.8 * Math.sin(n)
  const c = (amp: number, arg: number, g: number) => amp * Math.cos((arg - g) * D)
  let y = st.msl
  y += c(st.m2[0] * fM2, 2 * T + 2 * h - 2 * s + uM2, st.m2[1])
  y += c(st.s2[0], 2 * T, st.s2[1])
  y += c(st.k1[0] * fK1, T + h + 90 + uK1, st.k1[1])
  y += c(st.o1[0] * fO1, T + h - 2 * s + 270 + uO1, st.o1[1])
  if (opt.inferred !== false) {
    const dSM = wrap(st.s2[1] - st.m2[1]), dKO = wrap(st.k1[1] - st.o1[1])
    const fK2 = 1.024 + 0.286 * Math.cos(n), uK2 = -17.7 * Math.sin(n)
    y += c(st.m2[0] * 0.194 * fM2, 2 * T + 2 * h - 3 * s + p + uM2, st.m2[1] - 0.536 * dSM)
    y += c(st.s2[0] * 0.272 * fK2, 2 * T + 2 * h + uK2, st.s2[1] + 0.081 * dSM)
    y += c(st.k1[0] * 0.331, T - h + 270, st.k1[1] - 0.075 * dKO)
    y += c(st.o1[0] * 0.191 * fO1, T + h - 3 * s + p + 270 + uO1, st.o1[1] - 0.496 * dKO)
  }
  return y
}

/** 구간 안의 고조·저조. 6분 간격으로 훑고 포물선으로 다듬는다. */
export function extremes(st: TideStation, from: number, to: number, opt: TideOptions = {}): TideExtreme[] {
  const step = 6 * 60000, out: TideExtreme[] = []
  let a = tideHeight(st, from - step, opt), b = tideHeight(st, from, opt)
  for (let t = from; t < to; t += step) {
    const c = tideHeight(st, t + step, opt)
    if ((b > a && b >= c) || (b < a && b <= c)) {
      const k = (a - c) / (2 * (a - 2 * b + c))
      const tt = t + k * step
      if (tt >= from && tt < to) out.push({ t: tt, h: tideHeight(st, tt, opt), type: b > a ? 'high' : 'low' })
    }
    a = b; b = c
  }
  return out
}

/** 한국 날짜(YYYY-MM-DD)의 0시, UTC ms */
export const kstMidnight = (ymd: string) => Date.parse(ymd + 'T00:00:00+09:00')
export const kstYmd = (t: number) => new Date(t + KST).toISOString().slice(0, 10)
export const kstHm = (t: number) => new Date(t + KST + 30000).toISOString().slice(11, 16)
