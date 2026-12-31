/** 국가지점번호(UTM-K 격자). 119에 위치를 부를 때 쓴다. 예: 다사 5382 4412 */
const D = Math.PI / 180, A = 6378137, F = 1 / 298.257222101, K0 = 0.9996, E2 = F * (2 - F), EP = E2 / (1 - E2)
const arc = (f: number) => A * ((1 - E2 / 4 - (3 * E2 ** 2) / 64 - (5 * E2 ** 3) / 256) * f - ((3 * E2) / 8 + (3 * E2 ** 2) / 32 + (45 * E2 ** 3) / 1024) * Math.sin(2 * f) + ((15 * E2 ** 2) / 256 + (45 * E2 ** 3) / 1024) * Math.sin(4 * f) - ((35 * E2 ** 3) / 3072) * Math.sin(6 * f))
/** 위경도 → EPSG:5179 (x 동쪽, y 북쪽) */
export function utmk(lat: number, lon: number): [number, number] {
  const f = lat * D, n = A / Math.sqrt(1 - E2 * Math.sin(f) ** 2), t = Math.tan(f) ** 2, c = EP * Math.cos(f) ** 2, a = (lon - 127.5) * D * Math.cos(f)
  const x = K0 * n * (a + ((1 - t + c) * a ** 3) / 6 + ((5 - 18 * t + t * t + 72 * c - 58 * EP) * a ** 5) / 120)
  const y = K0 * (arc(f) - arc(38 * D) + n * Math.tan(f) * (a * a / 2 + ((5 - t + 9 * c + 4 * c * c) * a ** 4) / 24 + ((61 - 58 * t + t * t + 600 * c - 330 * EP) * a ** 6) / 720))
  return [x + 1e6, y + 2e6]
}
const L = '가나다라마바사아'
export function nationalPoint(lat: number, lon: number): string | null {
  const [x, y] = utmk(lat, lon), i = Math.floor((x - 7e5) / 1e5), j = Math.floor((y - 13e5) / 1e5); if (i < 0 || j < 0 || i > 7 || j > 7) return null
  const q = (v: number) => String(Math.floor((v % 1e5) / 10)).padStart(4, '0'); return `${L[i]}${L[j]} ${q(x)} ${q(y)}`
}
