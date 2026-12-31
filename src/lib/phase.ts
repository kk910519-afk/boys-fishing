import type { TideExtreme } from './tide.ts'
export const PHASES = ['간조', '초들물', '중들물', '끝들물', '만조', '초날물', '중날물', '끝날물'] as const
export type Phase = (typeof PHASES)[number]
export interface PhaseSpan { phase: Phase; from: number; to: number }
/** 고·저조 앞뒤 30분은 정조(만조·간조), 나머지는 셋으로 나눈다 */
export function phaseSpans(ex: TideExtreme[]): PhaseSpan[] {
  const S = 30 * 60000, out: PhaseSpan[] = []
  for (let i = 0; i < ex.length; i++) {
    const a = ex[i], b = ex[i + 1]
    out.push({ phase: a.type === 'high' ? '만조' : '간조', from: a.t - S, to: a.t + S })
    if (!b) break
    const s = a.t + S, k = (b.t - S - s) / 3, n: Phase[] = a.type === 'low' ? ['초들물', '중들물', '끝들물'] : ['초날물', '중날물', '끝날물']
    n.forEach((phase, j) => out.push({ phase, from: s + j * k, to: s + (j + 1) * k }))
  }
  return out
}
/** 공공데이터 "조수물때내용"(예: 초들물~중날물, 들물/썰물, 조금 전후, 11물~5물/ 정조전후)에서 물돌이 구간을 뽑는다 */
export function parseOfficialPhases(s: string): Phase[] {
  const t = s.replace(/썰물/g, '날물').replace(/\s/g, '')
  const norm = (x: string): Phase | null => (PHASES as readonly string[]).includes(x) ? (x as Phase) : x === '들물' ? '중들물' : x === '날물' ? '중날물' : null
  const set = new Set<Phase>()
  for (const part of t.split(/[\/,·]/)) {
    const m = part.match(/^(초들물|중들물|끝들물|만조|초날물|중날물|끝날물|간조|들물|날물)~(초들물|중들물|끝들물|만조|초날물|중날물|끝날물|간조|들물|날물)/)
    if (m) {
      const a = PHASES.indexOf(norm(m[1])!), b = PHASES.indexOf(norm(m[2])!)
      for (let i = a; ; i = (i + 1) % 8) { set.add(PHASES[i]); if (i === b) break }
      continue
    }
    if (/정조/.test(part)) { set.add('만조'); set.add('간조') }
    if (/^들물/.test(part)) (['초들물', '중들물', '끝들물'] as Phase[]).forEach(p => set.add(p))
    if (/^날물/.test(part)) (['초날물', '중날물', '끝날물'] as Phase[]).forEach(p => set.add(p))
    for (const p of PHASES) if (part.startsWith(p)) set.add(p)
  }
  return PHASES.filter(p => set.has(p))
}
export interface Window { from: number; to: number; why: string[]; rank: number }
/** 추천 시간대: 공공데이터 물때 구간 가운데 해 뜨기 30분 전~해 지기 전, 해뜰녘·해질녘과 겹치면 앞순위 */
export function bestWindows(spans: PhaseSpan[], good: Phase[], rise: number, set: number): Window[] {
  const lo = rise - 30 * 60000, hi = set, W: Window[] = []
  for (const s of spans) {
    if (!good.includes(s.phase)) continue
    const from = Math.max(lo, s.from), to = Math.min(hi, s.to)
    if (to - from < 20 * 60000) continue
    const last = W[W.length - 1]
    if (last && from - last.to < 60000) { last.to = to; if (!last.why.includes(s.phase)) last.why.push(s.phase) } else W.push({ from, to, why: [s.phase], rank: 0 })
  }
  // 한 구간이 하루를 다 덮으면 고르는 데 도움이 안 되므로 4시간까지로 자르고 해뜰녘·해질녘 쪽을 남긴다
  const H4 = 4 * 3600000
  for (const w of W) {
    if (w.to - w.from > H4) { if (w.to > set - 3600000 && w.from > rise + 3600000) w.from = w.to - H4; else w.to = w.from + H4 }
    if (w.from < rise + 90 * 60000 && w.to > lo) { w.rank += 2; w.why.push('해뜰녘') }
    if (w.to > set - 90 * 60000) { w.rank += 2; w.why.push('해질녘') }
    if (w.why.some(x => /중들물|중날물/.test(x))) w.rank += 1
  }
  return W.sort((a, b) => b.rank - a.rank || a.from - b.from)
}
/** 기사 글에서 좋은 물때를 뽑는다. "초들물~중들물", "중들물부터 만조"처럼 범위로 적힌 것과 한 물때만 적힌 것을 읽고, 안 된다는 말이 든 조각은 버린다 */
export function articlePhases(s: string): Phase[] {
  const W = '초들물|중들물|끝들물|만조|초날물|중날물|끝날물|간조', set = new Set<Phase>()
  for (const part of s.replace(/썰물/g, '날물').split(/[.,;/]|(?<=[가-힣])\s*(?:그리고|또는)\s/)) {
    if (/안 |못|없|피하|피해|피함|어렵|어려|불가|잠[기긴겨김길깁]|넘[치칠쳐침친]|위험|철수|금지|약함|나쁨|진입|드러나야|빼고|제외|말고|멈추|끊[기긴김]|뜸/.test(part)) continue
    const t = part.replace(/\s/g, ''), used: string[] = []
    for (const m of t.matchAll(new RegExp(`(${W})(?:부터|에서|~|-)(?:이후)?(${W})`, 'g'))) { const a = PHASES.indexOf(m[1] as Phase), b = PHASES.indexOf(m[2] as Phase); for (let i = a; ; i = (i + 1) % 8) { set.add(PHASES[i]); if (i === b) break } used.push(m[0]) }
    const rest = used.reduce((x, u) => x.replace(u, ''), t); for (const m of rest.matchAll(new RegExp(W, 'g'))) set.add(m[0] as Phase)
  }
  return PHASES.filter(p => set.has(p))
}
