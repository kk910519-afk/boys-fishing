export type LatLon = [number, number]
const R = 6371008.8, D = Math.PI / 180
export function distKm(a: LatLon, b: LatLon): number {
  const s = Math.sin(((b[0] - a[0]) * D) / 2) ** 2 + Math.cos(a[0] * D) * Math.cos(b[0] * D) * Math.sin(((b[1] - a[1]) * D) / 2) ** 2
  return (2 * R * Math.asin(Math.sqrt(s))) / 1000
}
export const DIR16 = ['북', '북북동', '북동', '동북동', '동', '동남동', '남동', '남남동', '남', '남남서', '남서', '서남서', '서', '서북서', '북서', '북북서']
export const dirName = (deg: number) => DIR16[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16]
export const dirDeg = (name: string) => { const i = DIR16.indexOf(name.trim()); return i < 0 ? null : i * 22.5 }
export const angDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180)
/** 고리 하나 [lat, lon][]. 홀짝 규칙 */
export function inRing(p: LatLon, ring: LatLon[]): boolean {
  let c = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [yi, xi] = ring[i], [yj, xj] = ring[j]
    if (yi > p[0] !== yj > p[0] && p[1] < ((xj - xi) * (p[0] - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}
/** 점에서 고리까지 거리(km). 안이면 0 */
export function ringDistKm(p: LatLon, ring: LatLon[]): number {
  if (inRing(p, ring)) return 0
  const kx = 111.32 * Math.cos(p[0] * D), ky = 110.95
  let m = Infinity
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const ax = (ring[j][1] - p[1]) * kx, ay = (ring[j][0] - p[0]) * ky, bx = (ring[i][1] - p[1]) * kx, by = (ring[i][0] - p[0]) * ky
    const l = (bx - ax) ** 2 + (by - ay) ** 2, k = l ? Math.max(0, Math.min(1, -(ax * (bx - ax) + ay * (by - ay)) / l)) : 0
    m = Math.min(m, Math.hypot(ax + k * (bx - ax), ay + k * (by - ay)))
  }
  return m
}
/** 해안선 압축 형식(1e5 배, 차분) → [lat, lon] 고리 */
export const decodeRing = (a: number[]): LatLon[] => {
  const out: LatLon[] = []; let x = 0, y = 0
  for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; out.push([y / 1e5, x / 1e5]) }
  return out
}
