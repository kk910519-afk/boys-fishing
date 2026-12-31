import type { Point } from './lib/types.ts'
import { dayInfo, type DayInfo } from './lib/day.ts'
import { DB } from './lib/data.ts'
import { currentAt } from './lib/sea.ts'
import { T, onTime, setDay, setTime } from './lib/clock.ts'
import { S, addDays, today } from './lib/pick.ts'
import { dirName } from './lib/geo.ts'
import { $, esc, hm, icon, md } from './ui.ts'
/** 물때 띠: 하루의 물 높이 위에 찌가 떠 있다. 찌를 끌면 앱 전체의 시각이 따라온다 */
const W = 390, H = 58, Y0 = 13, Y1 = 46, D = 864e5
let root: HTMLElement, p: Point | null = null, d: DayInfo, lo = 0, sp = 1
const X = (t: number) => ((t - d.from) / D) * W, Y = (h: number) => Y1 - ((h - lo) / sp) * (Y1 - Y0)
export function initStrip(el: HTMLElement) {
  root = el; onTime((_, day) => { if (!p) return; if (day) draw(); else tick() })
  let on = false
  const pick = (e: PointerEvent) => { const r = $('.st-sea', root)!.getBoundingClientRect(), k = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); setTime(d.from + Math.min(D - 6e4, Math.round((k * 1440) / 5) * 5 * 6e4)) }
  root.addEventListener('pointerdown', e => { if (!(e.target as Element).closest('.st-sea')) return; on = true; root.setPointerCapture(e.pointerId); pick(e) }); root.addEventListener('pointermove', e => { if (on) pick(e) }); for (const k of ['pointerup', 'pointercancel']) root.addEventListener(k, () => { on = false })
  root.addEventListener('keydown', e => { if (!(e.target as Element).closest('.st-sea')) return; const s = { ArrowLeft: -10, ArrowRight: 10, PageDown: -60, PageUp: 60 }[e.key]; if (s) { e.preventDefault(); setTime(Math.max(d.from, Math.min(d.from + D - 6e4, T.t + s * 6e4))) } })
  root.addEventListener('click', e => { const b = (e.target as Element).closest<HTMLElement>('[data-d]'); if (b) setDay(addDays(S.date, +b.dataset.d!)); if ((e.target as Element).closest('.st-now')) setTime(Date.now(), true) })
}
export function stripFor(q: Point | null) { p = q; root.hidden = !q; document.body.classList.toggle('has-strip', !!q); if (q) draw() }
export const stripDay = () => d
function draw() {
  if (!p) return; d = dayInfo(p, S.date); const N = 96, hs = [...Array(N + 1).keys()].map(i => d.height(Math.min(d.from + (i * D) / N, d.from + D - 6e4))); lo = Math.min(...hs); sp = Math.max(40, Math.max(...hs) - lo)
  const line = hs.map((h, i) => `${i ? 'L' : 'M'}${((i * W) / N).toFixed(1)} ${Y(h).toFixed(1)}`).join(''), a = X(d.rise), b = X(d.set)
  root.innerHTML = `<div class="st-top"><button class="ib" data-d="-1" aria-label="전날" ${S.date <= today() ? 'disabled' : ''}>${icon('left')}</button><div class="st-day"><b>${md(S.date)}</b><span>${[S.date === today() ? '오늘' : '', d.mul].filter(Boolean).join(' ')}</span></div><p class="st-out" aria-live="polite"></p><button class="st-now" ${T.live ? 'hidden' : ''}>지금</button><button class="ib" data-d="1" aria-label="다음 날" ${S.date >= addDays(today(), 60) ? 'disabled' : ''}>${icon('right')}</button></div>
  <div class="st-sea" role="slider" tabindex="0" aria-label="시각 고르기. 끌면 지도 빛과 해류가 바뀝니다" aria-valuemin="0" aria-valuemax="1435"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="stw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="w0"/><stop offset="1" class="w1"/></linearGradient></defs>
    <rect class="sky" width="${W}" height="${H}"/><rect class="nt" width="${a.toFixed(1)}" height="${H}"/><rect class="nt" x="${b.toFixed(1)}" width="${(W - b).toFixed(1)}" height="${H}"/>
    <path d="${line}L${W} ${H}L0 ${H}Z" fill="url(#stw)"/><path class="ln" d="${line}" vector-effect="non-scaling-stroke"/>${d.windows.slice(0, 2).map(w => `<rect class="win" x="${X(w.from).toFixed(1)}" y="${H - 5}" width="${(X(w.to) - X(w.from)).toFixed(1)}" height="5"/>`).join('')}</svg>
    ${d.ex.map(e => `<span class="ex ${e.type}" style="left:${Math.max(5.5, Math.min(94.5, (X(e.t) / W) * 100)).toFixed(2)}%;top:${((Y(e.h) / H) * 100).toFixed(1)}%">${hm(e.t)}</span>`).join('')}<i class="fl"><svg viewBox="-14 -30 28 46"><path class="fs" d="M0 -26V-15"/><path class="fa" d="M-11 0C-11 -10 -7 -16 0 -16S11 -10 11 0Z"/><path class="fb" d="M-11 0H11C11 8 5 13 0 13S-11 8 -11 0Z"/></svg></i></div>`
  tick()
}
function tick() {
  if (!p) return; const t = Math.max(d.from, Math.min(d.from + D - 6e4, T.t)), h = d.height(t), c = currentAt(DB.daily, p, t), ph = d.phaseAt(t), f = $('.fl', root); if (!f) return
  f.style.left = `${((X(t) / W) * 100).toFixed(2)}%`; f.style.top = `${((Y(h) / H) * 100).toFixed(1)}%`; const k = d.height(Math.min(t + 6e5, d.from + D - 6e4)) - h
  $('.st-out', root)!.innerHTML = `<b>${hm(t)}</b> ${esc(ph ?? (k > 0 ? '들물' : '날물'))} ${Math.round(h)}cm${c ? `<span>${dirName(c.dir)} ${c.ms.toFixed(1)}m/s</span>` : ''}`
  $('.st-now', root)!.hidden = T.live; const s = $('.st-sea', root)!; s.setAttribute('aria-valuenow', String(Math.round((t - d.from) / 6e4))); s.setAttribute('aria-valuetext', `${hm(t)} ${ph ?? ''} 조위 ${Math.round(h)}센티미터`)
}
