export type RegionId = 'jeju' | 'chuja' | 'ulleung' | 'yeosu' | 'namhae' | 'geoje'
export interface Region { id: RegionId; name: string; bbox: [number, number, number, number]; note: string }
export const REGIONS: Region[] = [
  { id: 'jeju', name: '제주', bbox: [33.1, 126.1, 33.6, 127.0], note: '가파도·마라도·차귀도·비양도·우도 포함' },
  { id: 'chuja', name: '추자도', bbox: [33.89, 126.24, 34.01, 126.4], note: '상추자·하추자와 부속섬' },
  { id: 'ulleung', name: '울릉도', bbox: [37.45, 130.78, 37.56, 130.94], note: '조차가 작아 물때보다 수온·파고·바람·너울이 중요' },
  { id: 'yeosu', name: '여수', bbox: [34.0, 127.2, 34.78, 127.9], note: '거문도·금오도·안도·연도·손죽열도 포함' },
  { id: 'namhae', name: '남해', bbox: [34.7, 127.8, 34.96, 128.08], note: '남해도·창선도' },
  { id: 'geoje', name: '거제', bbox: [34.68, 128.45, 35.06, 128.78], note: '거제도와 부속섬' },
]
export const regionName = (id: string | null) => REGIONS.find(r => r.id === id)?.name ?? '그 외'
export function regionOf(admin: string, area: string): RegionId | null {
  if (/추자/.test(area)) return 'chuja'
  if (/제주/.test(admin)) return 'jeju'
  if (/울릉/.test(admin)) return 'ulleung'
  if (/여수/.test(admin)) return 'yeosu'
  if (/남해군/.test(admin)) return 'namhae'
  if (/거제/.test(admin)) return 'geoje'
  return null
}
/** 기상청 특보 구역. 경계가 불확실하면 이웃 구역까지 넣어 막는 쪽으로 기운다. sea는 바다예보 묶음 이름 */
export function warningAreas(region: RegionId, lat: number, lon: number): { zones: string[]; lands: string[]; sea: string } {
  const JN = ['전남광주통합시', '전남광주통합특별시', '전라남도', '여수']
  switch (region) {
    case 'jeju': {
      const a = ((Math.atan2((lon - 126.53) * Math.cos((lat * Math.PI) / 180), lat - 33.36) * 180) / Math.PI + 360) % 360
      const zones = ['제주도앞바다'], lands = ['제주도', '제주특별자치도']
      if (a >= 295 || a <= 75) { zones.push('제주도북부앞바다'); lands.push('제주시북부') }
      if (a >= 45 && a <= 135) { zones.push('제주도동부앞바다'); lands.push('제주시동부', '서귀포시동부') }
      if (a >= 110 && a <= 250) { zones.push('제주도남부앞바다'); lands.push('서귀포시남부', '서귀포시서부') }
      if (a >= 220 && a <= 315) { zones.push('제주도서부앞바다'); lands.push('제주시서부', '서귀포시서부') }
      return { zones, lands, sea: 'jeju' }
    }
    case 'chuja': return { zones: ['남해서부서쪽먼바다', '남해서부먼바다', '제주도앞바다', '제주도북부앞바다'], lands: ['추자도'], sea: 'chuja' }
    case 'ulleung': return { zones: ['동해중부안쪽먼바다', '동해중부먼바다'], lands: ['경상북도', '울릉도', '울릉도독도'], sea: 'ulleung' }
    case 'yeosu': return lat < 34.33
      ? { zones: ['남해서부동쪽먼바다', '남해서부먼바다', '남해서부앞바다', '전남광주동부남해앞바다', '전남동부남해앞바다'], lands: [...JN, '거문도초도'], sea: 'yeosu' }
      : { zones: ['남해서부앞바다', '전남광주동부남해앞바다', '전남동부남해앞바다'], lands: JN, sea: 'yeosu' }
    case 'namhae': return { zones: ['남해동부앞바다', '경남서부남해앞바다'], lands: ['경상남도', '남해'], sea: 'namhae' }
    case 'geoje': return { zones: ['남해동부앞바다', '거제시동부앞바다', '경남중부남해앞바다'], lands: ['경상남도', '거제'], sea: 'geoje' }
  }
}
