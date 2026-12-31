/** "발밑 7m, 멀리 14~15m" 같은 기사 표현에서 수심만 뽑는다. 거리("20m 전방")와 채비 깊이("5m 가라앉으면")는 뺀다 */
export interface Col { label: string; lo: number; hi: number }
const N = String.raw`(\d+(?:\.\d+)?)`
export function depthCols(text: string): Col[] {
  const out: Col[] = []
  for (const part of text.split(/[,;/]|\.\s/)) {
    if (/가라앉|내려|올려|채비|목줄|바늘/.test(part)) continue
    const t = part.replace(new RegExp(`${N}(?:\\s*~\\s*${N})?\\s*m\\s*(?:정도 |가량 )?(?:전방|거리|앞쪽|앞|밖|지점|떨어진|떨어져|수중여|부터|너머|이상 떨어)`, 'g'), ''), m = t.match(new RegExp(`${N}(?:\\s*~\\s*${N})?\\s*m`)); if (!m) continue
    const lo = +m[1], hi = +(m[2] ?? m[1]); if (hi > 80 || hi < lo) continue
    out.push({ label: t.slice(0, m.index).replace(/수심|평균|약|최대|깊어야/g, '').replace(/[은는이가]\s*$/, '').trim(), lo, hi })
  }
  return out.slice(0, 3)
}
