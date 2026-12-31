import type { Map as GL } from 'maplibre-gl'
import type { Marine } from '../lib/types.ts'
import { dec } from './style.ts'
/** 바다 모델의 조류를 물 위 입자로 보인다. 방향과 빠르기는 모델 값(약 8km 격자)이고, 갯바위 앞 물길이 아니다 */
interface P { x: number; y: number; n: number; px: number; py: number }
interface Mask { x0: number; y0: number; k: number; w: number; h: number; d: Uint8Array }
const K = 12
export class Flow {
  private c: CanvasRenderingContext2D; private ps: P[] = []; private f = new Map<string, [number, number]>(); private masks: Mask[] = []; private raf = 0; private w = 0; private h = 0; private moved = 0
  on = false; color = 'rgba(255,255,255,.8)'; private still = matchMedia('(prefers-reduced-motion:reduce)').matches
  constructor(private map: GL, private el: HTMLCanvasElement) {
    this.c = el.getContext('2d')!; map.on('movestart', () => { this.moved = 1 }); map.on('moveend', () => { this.moved = 0; this.ps = []; if (this.still) this.arrows() }); map.on('resize', () => this.size()); this.size()
  }
  private size() { const r = this.map.getContainer().getBoundingClientRect(), q = Math.min(2, devicePixelRatio); this.w = r.width; this.h = r.height; this.el.width = r.width * q; this.el.height = r.height * q; this.c.setTransform(q, 0, 0, q, 0, 0) }
  setTime(m: Marine | null | undefined, t: number) { this.f.clear(); if (m) { const i = Math.round((t - m.t0) / 36e5); for (const c of m.cells) { const v = c.cv?.[i], d = c.cd?.[i]; if (v != null && d != null) this.f.set(`${Math.floor(c.lat * K)},${Math.floor(c.lon * K)}`, [v * Math.sin((d * Math.PI) / 180), v * Math.cos((d * Math.PI) / 180)]) } } if (this.still) this.arrows() }
  get has() { return this.f.size > 0 }
  /** 땅 위에는 그리지 않는다 */
  addLand(land: number[][]) {
    const R = land.map(a => dec(a, 1e6)); let x0 = 999, x1 = -999, y0 = 999, y1 = -999; for (const r of R) for (const [x, y] of r) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
    const k = Math.min(1400, 1100 / Math.max(x1 - x0, y1 - y0)), w = Math.ceil((x1 - x0) * k) + 2, h = Math.ceil((y1 - y0) * k) + 2, e = document.createElement('canvas'); e.width = w; e.height = h; const c = e.getContext('2d', { willReadFrequently: true })!
    c.beginPath(); for (const r of R) { r.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo']((x - x0) * k + 1, (y1 - y) * k + 1)); c.closePath() } c.fill('evenodd'); const px = c.getImageData(0, 0, w, h).data, d = new Uint8Array(w * h); for (let i = 0; i < d.length; i++) d[i] = px[i * 4 + 3] > 60 ? 1 : 0
    this.masks.push({ x0, y0: y1, k, w, h, d })
  }
  private land(x: number, y: number) { for (const m of this.masks) { const i = Math.round((x - m.x0) * m.k + 1), j = Math.round((m.y0 - y) * m.k + 1); if (i >= 0 && j >= 0 && i < m.w && j < m.h && m.d[j * m.w + i]) return true } return false }
  private at(x: number, y: number): [number, number] | null {
    const a = y * K - 0.5, b = x * K - 0.5, i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j; let s = 0, p = 0, q = 0
    for (const [di, dj, w] of [[0, 0, (1 - u) * (1 - v)], [1, 0, u * (1 - v)], [0, 1, (1 - u) * v], [1, 1, u * v]]) { const g = this.f.get(`${i + di},${j + dj}`); if (g) { s += w; p += g[0] * w; q += g[1] * w } }
    return s > 0.25 ? [p / s, q / s] : null
  }
  /** 모델 격자가 끝나는 곳으로 갈수록 입자를 성기게 해 네모난 경계가 보이지 않게 한다 */
  private cover(x: number, y: number) { const a = y * K - 0.5, b = x * K - 0.5, i = Math.floor(a), j = Math.floor(b); let s = 0, n = 0; for (let k = i - 1; k <= i + 2; k++) for (let l = j - 1; l <= j + 2; l++) { const w = Math.max(0, 2 - Math.abs(k - a)) * Math.max(0, 2 - Math.abs(l - b)); n += w; if (this.f.has(`${k},${l}`)) s += w } return s / n }
  start() { if (this.on) return; this.on = true; if (this.still) this.arrows(); else this.raf = requestAnimationFrame(this.tick) }
  stop() { this.on = false; cancelAnimationFrame(this.raf); this.c.clearRect(0, 0, this.w, this.h); this.ps = [] }
  private spawn(): P | null { const px = Math.random() * this.w, py = Math.random() * this.h, l = this.map.unproject([px, py]); return this.at(l.lng, l.lat) && Math.random() < (this.cover(l.lng, l.lat) - 0.35) / 0.5 && !this.land(l.lng, l.lat) ? { x: l.lng, y: l.lat, n: 30 + Math.random() * 60, px, py } : null }
  private tick = () => {
    if (!this.on) return; this.raf = requestAnimationFrame(this.tick); const c = this.c
    if (this.moved || document.hidden) { c.clearRect(0, 0, this.w, this.h); return }
    c.globalCompositeOperation = 'destination-in'; c.fillStyle = 'rgba(0,0,0,.935)'; c.fillRect(0, 0, this.w, this.h); c.globalCompositeOperation = 'source-over'
    const want = Math.round((this.w * this.h) / 1500), mpp = 78271.5 / 2 ** this.map.getZoom(); for (let i = 0; i < 24 && this.ps.length < want; i++) { const p = this.spawn(); if (p) this.ps.push(p) }
    c.strokeStyle = this.color; c.lineWidth = 1.25; c.lineCap = 'round'; c.beginPath()
    this.ps = this.ps.filter(p => { const f = this.at(p.x, p.y); if (!f || --p.n < 0) return false; const g = 1.9 * mpp, x = p.x + (f[0] * g) / 111320, y = p.y + (f[1] * g) / 110950; if (this.land(x, y)) return false; const q = this.map.project([x, y]); if (Math.hypot(q.x - p.px, q.y - p.py) < 30) { c.moveTo(p.px, p.py); c.lineTo(q.x, q.y) } p.x = x; p.y = y; p.px = q.x; p.py = q.y; return true })
    c.stroke()
  }
  /** 움직임 줄이기를 켠 사람에게는 화살표로 */
  private arrows() { const c = this.c; c.clearRect(0, 0, this.w, this.h); if (!this.on) return; c.strokeStyle = this.color; c.lineWidth = 1.5; for (let y = 40; y < this.h; y += 46) for (let x = 24; x < this.w; x += 46) { const l = this.map.unproject([x, y]), f = this.at(l.lng, l.lat); if (!f || this.land(l.lng, l.lat)) continue; const a = Math.atan2(-f[1], f[0]) + (this.map.getBearing() * -Math.PI) / 180, n = 6 + Math.min(14, Math.hypot(...f) * 24); c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(-n / 2, 0); c.lineTo(n / 2, 0); c.moveTo(n / 2 - 4, -3); c.lineTo(n / 2, 0); c.lineTo(n / 2 - 4, 3); c.stroke(); c.restore() } }
}
