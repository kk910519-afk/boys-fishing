/** 일출·일몰(NOAA 근사, 1~2분 오차)과 음력 물때 */
const D = Math.PI / 180
export function sun(ymd: string, lat: number, lon: number): { rise: number; set: number } {
  const noonUtc = Date.parse(ymd + 'T12:00:00+09:00')
  const calc = (rise: boolean, t0: number) => {
    const jc = (t0 / 86400000 + 2440587.5 - 2451545) / 36525
    const L = (280.46646 + jc * (36000.76983 + jc * 0.0003032)) % 360, M = 357.52911 + jc * (35999.05029 - 0.0001537 * jc)
    const e = 0.016708634 - jc * 0.000042037
    const C = Math.sin(M * D) * (1.914602 - 0.004817 * jc) + Math.sin(2 * M * D) * 0.019993 + Math.sin(3 * M * D) * 0.000289
    const om = 125.04 - 1934.136 * jc, lam = L + C - 0.00569 - 0.00478 * Math.sin(om * D)
    const ob = 23.439291 - 0.0130042 * jc + 0.00256 * Math.cos(om * D)
    const dec = Math.asin(Math.sin(ob * D) * Math.sin(lam * D)), y = Math.tan((ob / 2) * D) ** 2
    const eq = (4 / D) * (y * Math.sin(2 * L * D) - 2 * e * Math.sin(M * D) + 4 * e * y * Math.sin(M * D) * Math.cos(2 * L * D) - 0.5 * y * y * Math.sin(4 * L * D) - 1.25 * e * e * Math.sin(2 * M * D))
    const ha = Math.acos(Math.cos(90.833 * D) / (Math.cos(lat * D) * Math.cos(dec)) - Math.tan(lat * D) * Math.tan(dec)) / D
    const min = 720 - 4 * (lon + (rise ? ha : -ha)) - eq
    return Date.parse(ymd + 'T00:00:00Z') + min * 60000
  }
  const r = calc(true, calc(true, noonUtc)), s = calc(false, calc(false, noonUtc))
  return { rise: r, set: s }
}

/** 음력 날짜(한국 단기력). 지원하지 않는 기기면 null */
export function lunarDay(ymd: string): { month: string; day: number } | null {
  try {
    const f = new Intl.DateTimeFormat('en-u-ca-dangi', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric' })
    if (!f.resolvedOptions().calendar.includes('dangi')) return null
    const p = f.formatToParts(new Date(ymd + 'T12:00:00+09:00'))
    const day = Number(p.find(x => x.type === 'day')?.value), month = p.find(x => x.type === 'month')?.value ?? ''
    return day ? { month, day } : null
  } catch { return null }
}
/** 8물때식(음력 1일·16일 = 8물, 8일·23일 = 조금). 남해·제주에서 흔히 쓰는 셈법 */
export function mulName(lunar: number): string {
  const d = ((lunar - 1) % 15) + 1
  if (d === 8) return '조금'
  return d < 8 ? `${d + 7}물` : `${d - 8}물`
}
export type TidePower = 'spring' | 'mid' | 'neap'
/** 하루 조차를 그 지점의 대조차·소조차와 견줘 물살 세기를 가른다 */
export function tidePower(rangeCm: number, m2: number, s2: number): TidePower {
  const sp = 2 * (m2 + s2), np = 2 * Math.abs(m2 - s2), k = (rangeCm - np) / (sp - np || 1)
  return k > 0.66 ? 'spring' : k < 0.33 ? 'neap' : 'mid'
}
/** 그 시각 해의 높이와 방위(도). 지도 빛을 정하는 데 쓴다 */
export function sunPos(t: number, lat: number, lon: number): { alt: number; az: number } {
  const d = t / 86400000 + 2440587.5 - 2451545, g = (357.529 + 0.98560028 * d) * D, q = 280.459 + 0.98564736 * d, l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D, e = 23.439 * D
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(e) * Math.sin(l)), h = (280.46061837 + 360.98564736629 * d + lon) * D - ra, f = lat * D
  const alt = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(h)), az = Math.atan2(-Math.sin(h), Math.tan(dec) * Math.cos(f) - Math.sin(f) * Math.cos(h))
  return { alt: alt / D, az: ((az / D) + 360) % 360 }
}
