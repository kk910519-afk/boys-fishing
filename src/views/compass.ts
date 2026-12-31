import type { Point, Spot } from '../lib/types.ts'
import { angDiff, dirName } from '../lib/geo.ts'
import { currentAt, weatherAt } from '../lib/sea.ts'
import { DB } from '../lib/data.ts'
import { esc } from '../ui.ts'
const D = Math.PI / 180, C = 150, R = 104
const at = (deg: number, r: number) => [C + r * Math.sin(deg * D), C - r * Math.cos(deg * D)] as const
const f = (n: number) => n.toFixed(1)
/** 자리 나침반: 트인 바다, 그 시각의 바람·너울·조류를 한 원에 겹친다 */
export function compass(p: Point, s: Spot, t: number): string {
  const w = weatherAt(DB.daily, p, t), c = currentAt(DB.daily, p, t), open = s.open.length === 36 ? s.open : null
  const fan = open ? open.map((km, i) => { const r = km < 0.3 ? 0 : 34 + (R - 34) * Math.min(1, Math.sqrt(km / 20)); if (!r) return ''; const [x0, y0] = at(i * 10 - 5, r), [x1, y1] = at(i * 10 + 5, r); return `M${C} ${C}L${f(x0)} ${f(y0)}A${f(r)} ${f(r)} 0 0 1 ${f(x1)} ${f(y1)}Z` }).join('') : ''
  const inward = (deg: number, cls: string, len: number, wd: number) => { const [x0, y0] = at(deg, R + 24), [x1, y1] = at(deg, R + 24 - len), a = Math.atan2(y1 - y0, x1 - x0), h = 9 + wd; return `<g class="${cls}"><path d="M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}" stroke-width="${wd}"/><path class="hd" d="M${f(x1 + 5 * Math.cos(a))} ${f(y1 + 5 * Math.sin(a))}L${f(x1 - h * Math.cos(a - 0.5))} ${f(y1 - h * Math.sin(a - 0.5))}L${f(x1 - h * Math.cos(a + 0.5))} ${f(y1 - h * Math.sin(a + 0.5))}Z"/></g>` }
  const flow = c && c.ms >= 0.03 ? (() => { const L = 30 + Math.min(52, c.ms * 70), [x, y] = at(c.dir, L), a = Math.atan2(y - C, x - C); return `<g class="cf"><path d="M${C} ${C}L${f(x)} ${f(y)}" stroke-width="6"/><path class="hd" d="M${f(x + 8 * Math.cos(a))} ${f(y + 8 * Math.sin(a))}L${f(x - 11 * Math.cos(a - 0.6))} ${f(y - 11 * Math.sin(a - 0.6))}L${f(x - 11 * Math.cos(a + 0.6))} ${f(y - 11 * Math.sin(a + 0.6))}Z"/></g>` })() : ''
  const head = w?.wd != null && p.face !== null ? angDiff(w.wd, p.face) : null
  const ticks = [...Array(72).keys()].map(i => { const [a, b] = at(i * 5, R), [x, y] = at(i * 5, R + (i % 18 === 0 ? 9 : i % 2 ? 3 : 5)); return `M${f(a)} ${f(b)}L${f(x)} ${f(y)}` }).join('')
  const li = (k: string, n: string, v: string, sub = '') => `<li class="${k}"><i></i><div><span>${n}</span><b>${v}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div></li>`
  return `<div class="cmp0"><svg viewBox="0 0 300 300" role="img" aria-label="${open ? '트인 바다 방향, ' : ''}바람, 너울, 조류 방향"><circle class="face" cx="${C}" cy="${C}" r="${R}"/>${open ? `<path class="fan" d="${fan}"/>` : ''}<circle class="rg" cx="${C}" cy="${C}" r="${R}"/><circle class="rg in" cx="${C}" cy="${C}" r="${R * 0.62}"/><path class="tk" d="${ticks}"/>
    ${[['북', 0], ['동', 90], ['남', 180], ['서', 270]].map(([n, d]) => { const [x, y] = at(+d, R + 36); return `<text x="${f(x)}" y="${f(y + 5)}">${n}</text>` }).join('')}${w?.sdir != null && (w.swell ?? 0) >= 0.2 ? inward(w.sdir, 'sw', 34 + Math.min(20, (w.swell ?? 0) * 10), 5) : ''}${w?.wd != null ? inward(w.wd, 'wd', 34 + Math.min(26, (w.ws ?? 0) * 2), 4) : ''}${flow}<circle class="me" cx="${C}" cy="${C}" r="7"/></svg>
    <ul>${w?.wd != null ? li('wd', '바람', `${dirName(w.wd)} ${w.ws?.toFixed(1)}m/s`, [head === null ? '' : head <= 60 ? '맞바람' : head >= 120 ? '등바람' : '옆바람', w.gust != null ? `돌풍 ${w.gust.toFixed(0)}` : ''].filter(Boolean).join(', ')) : li('wd', '바람', '자료 없음')}${w?.swell != null ? li('sw', '너울', `${w.sdir != null ? dirName(w.sdir) + ' ' : ''}${w.swell.toFixed(1)}m`, w.period != null ? `주기 ${w.period.toFixed(0)}초` : '') : li('sw', '너울', '자료 없음')}${c ? li('cf', '조류', c.ms < 0.03 ? '거의 멈춤' : `${dirName(c.dir)}쪽으로 ${c.ms.toFixed(1)}m/s`, c.ref ? '참고용' : '') : li('cf', '조류', '자료 없음')}${open ? li('op', '트인 바다', p.face === null ? '여러 쪽' : `${dirName(p.face)}쪽`) : ''}</ul></div>
    <p class="note">바람과 너울 화살표는 불어오고 밀려오는 쪽에서 들어옵니다. ${c ? esc(c.src) + '. ' : ''}갯바위 앞 물길은 다를 수 있습니다.</p>`
}
