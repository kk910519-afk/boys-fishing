import type { DayInfo } from '../lib/day.ts'
import type { Point } from '../lib/types.ts'
import { currentAt } from './map.ts'
import { DB } from '../lib/data.ts'
import { expectedDepth } from '../lib/datum.ts'
import { $, esc, hm } from '../ui.ts'
const H = 36e5, W = 720, T = 128, B = 312, L0 = B - 78, X = (d: DayInfo, t: number) => ((t - d.from) / (24 * H)) * W
/** 24시간 조위 곡선 위에 구멍찌가 떠 있다. 아래 막대를 밀면 찌가 그 시각으로 옮겨 간다 */
export function tideChart(p: Point, d: DayInfo): string {
  const pts = [...Array(145).keys()].map(i => { const t = d.from + i * 10 * 6e4; return [t, d.height(Math.min(t, d.from + 24 * H - 6e4))] as const }), hs = pts.map(x => x[1]), lo = Math.min(...hs), hi = Math.max(...hs), sp = Math.max(40, hi - lo), Y = (h: number) => L0 - ((h - lo) / sp) * (L0 - T)
  const line = pts.map(([t, h], i) => `${i ? 'L' : 'M'}${X(d, t).toFixed(1)} ${Y(h).toFixed(1)}`).join('')
  const cur = [...Array(24).keys()].map(i => currentAt(p, d.from + i * H)), real = cur.some(Boolean), mx = Math.max(0.2, ...cur.map(c => c?.ms ?? 0))
  const rate = [...Array(24).keys()].map(i => Math.abs(d.height(d.from + (i + 1) * H - 6e4) - d.height(d.from + i * H)) ), rm = Math.max(5, ...rate)
  const bars = [...Array(24).keys()].map(i => { const v = real ? (cur[i]?.ms ?? 0) / mx : rate[i] / rm; return `<rect x="${(i * W) / 24 + 3}" y="${(382 - v * 40).toFixed(1)}" width="${W / 24 - 6}" height="${(v * 40).toFixed(1)}" class="sp${real && cur[i]?.ref ? ' ref' : ''}"/>` }).join('')
  const sx = X(d, d.rise), ex = X(d, d.set)
  return `<figure class="chart"><svg viewBox="0 0 ${W} 410" role="img" aria-label="24시간 조위. ${d.ex.map(e => `${e.type === 'high' ? '만조' : '간조'} ${hm(e.t)} ${Math.round(e.h)}cm`).join(', ')}">
    <rect x="0" y="34" width="${sx}" height="${B - 34}" class="nt"/><rect x="${ex}" y="34" width="${W - ex}" height="${B - 34}" class="nt"/>
    ${d.windows.slice(0, 2).map((w, i) => `<rect x="${X(d, w.from)}" y="34" width="${X(d, w.to) - X(d, w.from)}" height="${B - 34}" class="win w${i}"/><text x="${Math.min(W - 60, Math.max(60, (X(d, w.from) + X(d, w.to)) / 2))}" y="24" class="wl">추천 ${i + 1}</text>`).join('')}
    <path d="${line}L${W} ${B}L0 ${B}Z" class="sea"/><path d="${line}" class="ln"/>
    ${d.ex.map(e => { const px = X(d, e.t), x = Math.min(W - 44, Math.max(44, px)), y = Y(e.h), up = e.type === 'high', ty = up ? 62 : B - 32; return `<path class="tk" d="M${px.toFixed(1)} ${up ? `90V${(y - 3).toFixed(1)}` : `${(y + 3).toFixed(1)}V${B - 54}`}"/><text x="${x}" y="${ty}" class="hl"><tspan class="b">${hm(e.t)}</tspan><tspan x="${x}" dy="21">${Math.round(e.h)}cm</tspan></text>` }).join('')}
    ${bars}${[0, 6, 12, 18, 24].map(h => `<text x="${h === 0 ? 8 : h === 24 ? W - 8 : (h * W) / 24}" y="405" class="ax${h === 0 ? ' st' : h === 24 ? ' en' : ''}">${h}시</text>`).join('')}
    <g class="fl" data-y='${JSON.stringify([lo, sp])}'><path class="fs" d="M0 -34V-20"/><path class="fa" d="M-13 0C-13 -13 -7 -20 0 -20S13 -13 13 0Z"/><path class="fb" d="M-13 0H13C13 11 6 17 0 17S-13 11 -13 0Z"/></g></svg>
    <input type="range" min="0" max="1430" step="10" aria-label="시각 고르기"><figcaption class="rd" aria-live="polite"></figcaption>
    <p class="src">아래 막대: ${real ? `유속, 최대 ${mx.toFixed(2)}m/s. ${esc(cur.find(Boolean)!.src)}` : '한 시간에 조위가 바뀐 양입니다. 유속이 아닙니다. 이 날짜의 유속 자료가 없습니다'}. 어두운 곳은 해가 진 시간, 일출 ${hm(d.rise)}, 일몰 ${hm(d.set)}.</p></figure>`
}
export function bindChart(root: HTMLElement, p: Point, d: DayInfo, now: number) {
  const f = $('.chart', root); if (!f) return
  const r = $<HTMLInputElement>('input', f)!, g = $<SVGGElement>('.fl', f)!, [lo, sp] = JSON.parse(g.dataset.y!), out = $('.rd', f)!, g0 = DB.daily?.sources.depth?.data?.[p.id]
  const set = () => {
    const t = d.from + +r.value * 6e4, h = d.height(t), y = L0 - ((h - lo) / sp) * (L0 - T), c = currentAt(p, t), k = d.height(Math.min(t + 6e5, d.from + 24 * H - 6e4)) - h
    g.setAttribute('transform', `translate(${X(d, t).toFixed(1)} ${y.toFixed(1)})`)
    out.innerHTML = `<b>${hm(t)}</b> ${d.phaseAt(t) ?? (k > 0 ? '들물' : '날물')}, 조위 ${Math.round(h)}cm${c ? `, 유속 ${c.ms.toFixed(2)}m/s` : ''}${g0 ? `, 격자 예상수심 ${expectedDepth(g0.near.m, p.datum.cm, h).toFixed(1)}m` : ''}`
  }
  const m = (now - d.from) / 6e4; r.value = String(m >= 0 && m < 1440 ? Math.round(m / 10) * 10 : Math.round((d.windows[0].from - d.from) / 6e5) * 10); r.oninput = set; set()
}
