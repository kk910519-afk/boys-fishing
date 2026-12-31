// EPSG:5179(GRS80, 중부원점 127.5E 38N, 축척 0.9996) → WGS84
const a = 6378137, f = 1 / 298.257222101, e2 = f * (2 - f), ep2 = e2 / (1 - e2), k0 = 0.9996, D = Math.PI / 180
const M = p => a * ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * p - ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * p) + ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * p) - ((35 * e2 ** 3) / 3072) * Math.sin(6 * p))
export function tm2wgs(x, y) {
  const m = M(38 * D) + (y - 2e6) / k0, mu = m / (a * (1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256)), e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2))
  const p = mu + ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) + ((21 * e1 ** 2) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) + ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) + ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu)
  const C = ep2 * Math.cos(p) ** 2, T = Math.tan(p) ** 2, N = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2), R = (a * (1 - e2)) / (1 - e2 * Math.sin(p) ** 2) ** 1.5, d = (x - 1e6) / (N * k0)
  const la = p - ((N * Math.tan(p)) / R) * (d ** 2 / 2 - ((5 + 3 * T + 10 * C - 4 * C * C - 9 * ep2) * d ** 4) / 24 + ((61 + 90 * T + 298 * C + 45 * T * T - 252 * ep2 - 3 * C * C) * d ** 6) / 720)
  const lo = 127.5 * D + (d - ((1 + 2 * T + C) * d ** 3) / 6 + ((5 - 2 * C + 28 * T - 3 * C * C + 8 * ep2 + 24 * T * T) * d ** 5) / 120) / Math.cos(p)
  return [la / D, lo / D]
}
