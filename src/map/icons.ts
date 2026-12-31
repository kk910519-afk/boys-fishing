import type { Map as GL } from 'maplibre-gl'
export type Kind = 'hi' | 'md' | 'lo' | 'unknown' | 'ban' | 'storm' | 'mine'
/** 찌 머리 색 = 그날 적합도. 색을 못 가려도 모양과 점수 글자로 구별된다 */
export const KIND: Record<Kind, [string, string]> = { hi: ['#ff5a1f', '#fffaf0'], md: ['#ffc52e', '#fffaf0'], lo: ['#7f9aa3', '#eef4f3'], unknown: ['#fffaf0', '#c9d8d8'], ban: ['#c2187a', '#ffffff'], storm: ['#c2187a', '#fbdcec'], mine: ['#0d8f7b', '#fffaf0'] }
const INK = '#0b2732'
export function drawFloat(c: CanvasRenderingContext2D, k: Kind, x: number, y: number, s: number) {
  c.save(); c.translate(x, y); c.scale(s, s); c.lineJoin = 'round'; const [a, b] = KIND[k]
  if (k === 'ban') { c.beginPath(); c.moveTo(0, -11); c.lineTo(11, 0); c.lineTo(0, 11); c.lineTo(-11, 0); c.closePath(); c.fillStyle = a; c.fill(); c.lineWidth = 2; c.strokeStyle = '#fff'; c.stroke(); c.lineWidth = 2.6; c.beginPath(); c.moveTo(-3.6, -3.6); c.lineTo(3.6, 3.6); c.moveTo(3.6, -3.6); c.lineTo(-3.6, 3.6); c.stroke(); c.restore(); return }
  const top = new Path2D('M-10 0C-10 -9 -6.200 -15 0 -15S10 -9 10 0Z'), bot = new Path2D('M-10 0H10C10 7.500 5 12 0 12S-10 7.500 -10 0Z')
  c.strokeStyle = INK; c.lineCap = 'round'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(0, -24); c.lineTo(0, -15); c.stroke(); c.fillStyle = a; c.beginPath(); c.arc(0, -24.5, 2.4, 0, 7); c.fill(); c.lineWidth = 1.2; c.stroke()
  c.fillStyle = b; c.fill(bot); c.fillStyle = a; c.fill(top); c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(-4, -7.5, 1.9, 4.4, 0.45, 0, 7); c.fill(); c.fillStyle = 'rgba(11,39,50,.16)'; c.fill(new Path2D('M3 12C8 10.500 10 5 10 0H6C6 5 5 9 3 12Z'))
  c.lineWidth = 1.8; c.strokeStyle = INK; c.stroke(new Path2D('M-10 0C-10 -9 -6.200 -15 0 -15S10 -9 10 0C10 7.500 5 12 0 12S-10 7.500 -10 0Z')); c.lineWidth = 1.4; c.beginPath(); c.moveTo(-10, 0); c.lineTo(10, 0); c.stroke(); c.restore()
}
export function addIcons(map: GL) {
  const R = 3; for (const k of Object.keys(KIND) as Kind[]) { const w = 30, h = 44, e = document.createElement('canvas'); e.width = w * R; e.height = h * R; const c = e.getContext('2d')!; c.scale(R, R); drawFloat(c, k, 15, k === 'ban' ? 30 : 30, k === 'ban' ? 0.95 : 0.92); map.addImage(k, c.getImageData(0, 0, w * R, h * R), { pixelRatio: R }) }
  // 해도에서 금지구역을 칠하는 자홍 빗금
  const n = 24, e = document.createElement('canvas'); e.width = e.height = n; const c = e.getContext('2d')!; c.strokeStyle = 'rgba(194,24,122,.75)'; c.lineWidth = 3; for (const o of [-n, 0, n]) { c.beginPath(); c.moveTo(o, n); c.lineTo(o + n, 0); c.stroke() } map.addImage('hatch', c.getImageData(0, 0, n, n), { pixelRatio: 2 })
}
