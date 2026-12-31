import type { TideExtreme } from './tide.ts'
const H = 3600e3
/** 1시간 간격 조위를 3차(Catmull-Rom)로 잇는다. 범위 밖이면 null */
export function hourlyAt(t0: number, h: number[], t: number): number | null {
  const x = (t - t0) / H; if (x < 0 || x > h.length - 1) return null
  const i = Math.min(h.length - 2, Math.floor(x)), u = x - i, b = h[i], c = h[i + 1], a = h[i - 1] ?? 2 * b - c, d = h[i + 2] ?? 2 * c - b
  return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)))
}
/** 1시간 값에서 고조·저조 시각과 높이. 정점 앞뒤 3점 포물선 */
export function hourlyExtremes(t0: number, h: number[]): TideExtreme[] {
  const out: TideExtreme[] = []
  for (let i = 1; i < h.length - 1; i++) {
    const a = h[i - 1], b = h[i], c = h[i + 1], hi = b > a && b >= c, lo = b < a && b <= c; if (!hi && !lo) continue
    const k = (a - c) / (2 * (a - 2 * b + c)); out.push({ t: t0 + (i + k) * H, h: b - ((a - c) * k) / 4, type: hi ? 'high' : 'low' })
  }
  return out
}
