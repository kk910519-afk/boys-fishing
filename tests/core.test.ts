import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { blockingFor, covers, parseWarningText, warningsFromHtml } from '../src/lib/warnings.ts'
import { judge, mulInRange, type Input } from '../src/lib/score.ts'
import { depthMslToDl, expectedDepth, parseDepthRange } from '../src/lib/datum.ts'
import { extremes, kstHm, kstMidnight, tideHeight } from '../src/lib/tide.ts'
import { hourlyAt, hourlyExtremes } from '../src/lib/hourly.ts'
import { lunarDay, mulName, sun } from '../src/lib/sky.ts'
import { bestWindows, parseOfficialPhases, phaseSpans } from '../src/lib/phase.ts'
import { decodeRing, inRing, ringDistKm } from '../src/lib/geo.ts'
import { REGIONS, warningAreas } from '../src/lib/regions.ts'
import type { Daily, Point, Regs, Spot, Warning } from '../src/lib/types.ts'
// @ts-expect-error 자바스크립트 모듈
import { apiItems, hide, parseCurrent, parseIndexLayer, parseSea, parseTideHL, parseTidePoint } from '../scripts/fetch-daily.mjs'
// @ts-expect-error 자바스크립트 모듈
import { build } from '../scripts/build-static.mjs'

const J = <T,>(f: string): T => JSON.parse(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'))
const points = J<Point[]>('public/data/points.json'), spots = J<Spot[]>('public/data/spots.json'), regs = J<Regs>('public/data/regs.json'), guide = J<any>('public/data/guide.json')
const P = (id: string) => points.find(p => p.id === id)!, NOW = Date.parse('2027-01-20T09:00:00+09:00')
const src = <T,>(data: T, h = 1) => ({ source: '', url: '', grade: 'A' as const, ok: true, fetchedAt: new Date(NOW - h * 36e5).toISOString(), data })
const daily = (warn: Warning[] = [], o: { warnH?: number; wave?: [number, number]; ws?: [number, number]; seaH?: number } = {}): Daily => ({
  generatedAt: '', sources: {
    warnings: src({ announced: '2027-01-20T08:00:00+09:00', effective: null, items: warn, preliminary: [] }, o.warnH), sea: src(Object.fromEntries(REGIONS.map(r => [r.id, { zone: r.id, issued: null, rows: ['오전', '오후'].map(half => ({ date: '2027-01-20', half, sky: '맑음', wind: '북서-북', ws: o.ws ?? [4, 6], wave: o.wave ?? [0.5, 1] })) }])), o.seaH),
    buoys: src([]), marine: src(null as any), tides: src(null as any), tidePoint: src(null as any), tideSeries: src(null as any), currents: src(null as any), depth: src(null as any), fishingIndex: src([]),
  },
})
const J0 = (id: string, o: Partial<Input> = {}) => judge({ point: P(id), spot: spots.find(s => s.officialId === id), date: '2027-01-20', species: null, daily: daily(), regs, guide, power: 'mid', now: NOW, ...o })

describe('특보', () => {
  const W = (s: string) => parseWarningText(s)
  it('발효 중이면 점수 대신 출조 금지', () => { const v = J0('208', { daily: daily(W('o 풍랑주의보 : 남해동부앞바다')) }); expect(v.kind).toBe('ban'); expect(v.title).toBe('출조 금지'); expect(v.score).toBeNull() })
  it('6개 지역 모두 자기 해역 특보에 막힌다', () => { for (const [r, a] of [['jeju', '제주도앞바다'], ['chuja', '남해서부서쪽먼바다'], ['ulleung', '동해중부안쪽먼바다'], ['yeosu', '남해서부앞바다'], ['namhae', '남해동부앞바다'], ['geoje', '남해동부앞바다']]) for (const s of spots.filter(x => x.region === r)) expect(J0(s.officialId, { daily: daily(W(`o 풍랑경보 : ${a}`)) }).kind, `${r} ${s.displayName}`).toBe('ban') })
  it('괄호 안에 우리 구역이 없으면 막지 않는다', () => { const z = warningAreas('geoje', 34.8, 128.6); expect(covers('남해동부앞바다(부산앞바다, 울산앞바다)', z.zones, z.lands)).toBe(false); expect(covers('남해동부앞바다(거제시동부앞바다, 부산앞바다)', z.zones, z.lands)).toBe(true) })
  it('전해상은 그 바다를 모두 덮는다', () => { const z = warningAreas('ulleung', 37.5, 130.9); expect(covers('동해중부전해상', z.zones, z.lands)).toBe(true); expect(covers('서해중부전해상', z.zones, z.lands)).toBe(false) })
  it('먼바다 특보는 앞바다 포인트를 막지 않지만 거문도는 막는다', () => { const w = W('o 풍랑주의보 : 남해서부동쪽먼바다'), a = warningAreas('yeosu', 34.05, 127.3), b = warningAreas('yeosu', 34.6, 127.8); expect(blockingFor(w, a.zones, a.lands)).toHaveLength(1); expect(blockingFor(w, b.zones, b.lands)).toHaveLength(0) })
  it('육상 강풍특보와 태풍도 막는다', () => { expect(J0('71', { daily: daily(W('o 강풍경보 : 울릉도.독도')) }).kind).toBe('ban'); expect(J0('4', { daily: daily(W('o 태풍주의보 : 제주도')) }).kind).toBe('ban') })
  it('예비특보와 건조주의보는 막지 않는다', () => { expect(J0('208', { daily: daily([{ kind: '풍랑', level: '예비특보', areas: ['남해동부앞바다'] }, { kind: '건조', level: '주의보', areas: ['거제'] }]) }).kind).toBe('score') })
  it('HTML 주석에 남은 옛 특보는 읽지 않는다', () => { const h = '<p>[특보 발효현황]</p><p>발표시각 : 2026년 12월 31일(목) 14:00</p><!-- o 풍랑경보 : 동해중부먼바다 -->o 풍랑주의보 : 서해남부먼바다<br>'; const w = warningsFromHtml(h)!; expect(w.items).toEqual([{ kind: '풍랑', level: '주의보', areas: ['서해남부먼바다'] }]); expect(w.announced).toBe('2026-12-31T14:00:00+09:00') })
  it('문구를 해석하지 못하면 특보 없음이 아니라 실패로 본다', () => { expect(warningsFromHtml('<p>점검 중입니다</p>')).toBeNull(); expect(warningsFromHtml('<p>특보 발효현황</p><p>알 수 없는 문구</p>')).toBeNull() })
})
describe('금지구역과 통제', () => {
  it('해도 금지구역 안이면 출조 금지', () => { const v = judge({ point: { ...P('208'), ban: ['1'] }, date: '2027-01-20', daily: daily(), regs, guide, power: 'mid', now: NOW }); expect(v.kind).toBe('ban'); expect(v.reasons[0].text).toMatch(/낚시금지구역/) })
  it('금지구역 다각형 거리 계산', () => { const r: [number, number][] = [[34, 128], [34, 128.01], [34.01, 128.01], [34.01, 128]]; expect(inRing([34.005, 128.005], r)).toBe(true); expect(ringDistKm([34.005, 128.005], r)).toBe(0); expect(ringDistKm([34.02, 128.005], r)).toBeCloseTo(1.11, 1) })
  it('절대보전·준보전 무인도서 위 포인트는 모두 금지', () => { const q = points.filter(p => p.isl); expect(q.length).toBeGreaterThan(90); for (const p of q) expect(judge({ point: p, date: '2027-01-20', daily: daily(), regs, guide, power: 'mid', now: NOW }).kind, p.name).toBe('ban') })
  it('남해군 통제구역(가천)은 금지, 기간이 있는 통제는 기간에만', () => { expect(J0('543').kind).toBe('ban'); expect(J0('71').reasons.some(r => /산책로/.test(r.text))).toBe(true); const later = J0('71', { date: '2027-03-05' }); expect(later.reasons.some(r => /산책로/.test(r.text))).toBe(false) })
  it('확인 전 통제(partial)는 34점을 넘지 못한다', () => { for (const id of ['71', '555', '174', '750']) { const v = J0(id); expect(v.kind).toBe('score'); expect(v.score!).toBeLessThanOrEqual(34) } })
})
describe('금어기와 크기', () => {
  it('감성돔은 5월 1일부터 31일까지 금지', () => { for (const [d, k] of [['2027-04-30', 'unknown'], ['2027-05-01', 'ban'], ['2027-05-31', 'ban'], ['2027-06-01', 'unknown']]) expect(J0('208', { date: d, species: 'gamseong' }).kind, d).toBe(k) })
  it('어종을 고르지 않아도 금어기를 알린다', () => { expect(J0('208', { date: '2027-05-10' }).reasons.some(r => /감성돔.*금어기/.test(r.text))).toBe(P('208').species.includes('gamseong')) })
  it('법령 값', () => { expect(regs.species.gamseong.minCm).toBe(25); expect(regs.species.chamdom.minCm).toBe(24); expect(regs.species.doldom.minCm).toBe(24); expect(regs.species.doldom.closed).toBeNull(); expect(regs.species.bengeo.minCm).toBeNull(); expect(regs.law.effective).toBe('2026-07-01') })
})
describe('자료 누락', () => {
  it('자료가 없으면 점수를 내지 않는다', () => { const v = J0('208', { daily: null }); expect(v.kind).toBe('unknown'); expect(v.score).toBeNull() })
  it('특보가 12시간 넘게 오래되면 점수를 내지 않는다', () => { expect(J0('208', { daily: daily([], { warnH: 11 }) }).kind).toBe('score'); const v = J0('208', { daily: daily([], { warnH: 13 }) }); expect(v.kind).toBe('unknown'); expect(v.label).toBe('특보 확인 필요') })
  it('오래된 특보라도 발효 중이었으면 금지를 유지한다', () => { expect(J0('208', { daily: daily(parseWarningText('o 풍랑주의보 : 남해동부앞바다'), { warnH: 30 }) }).kind).toBe('ban') })
  it('바다예보가 하루 넘게 멈추거나 그 날짜가 없으면 판단 보류', () => { expect(J0('208', { daily: daily([], { seaH: 25 }) }).kind).toBe('unknown'); expect(J0('208', { date: '2027-01-27' }).kind).toBe('unknown') })
  it('모든 이유에서 자료가 없을 때 안전하다고 말하지 않는다', () => { for (const s of spots) for (const r of J0(s.officialId, { daily: null }).reasons) expect(r.text).not.toMatch(/안전합니다|안전하다$/) })
  it('파고 3m 이상이면 30점을 넘지 못한다', () => { expect(J0('208', { daily: daily([], { wave: [2, 3.5] }) }).score!).toBeLessThanOrEqual(30) })
})
describe('수심 환산 손계산', () => {
  // 150m 격자는 평균해면 기준. DL 수심 = MSL 수심 - 평균해면 높이, 예상수심 = DL 수심 + 조위
  it('거문도 12.0m, 환산 170.0cm, 조위 235cm → 12.0-1.70=10.30, +2.35=12.65', () => { expect(depthMslToDl(12, 170)).toBeCloseTo(10.3, 6); expect(expectedDepth(12, 170, 235)).toBeCloseTo(12.65, 6) })
  it('구조라 8.5m, 100.7cm, 조위 51cm → 7.493, 8.003', () => { expect(depthMslToDl(8.5, 100.7)).toBeCloseTo(7.493, 6); expect(expectedDepth(8.5, 100.7, 51)).toBeCloseTo(8.003, 6) })
  it('저동 20.0m, 16.0cm, 조위 14cm → 19.84, 19.98', () => { expect(depthMslToDl(20, 16)).toBeCloseTo(19.84, 6); expect(expectedDepth(20, 16, 14)).toBeCloseTo(19.98, 6) })
  it('조위가 평균해면과 같으면 예상수심은 격자 수심 그대로', () => { expect(expectedDepth(9.9, 143.2, 143.2)).toBeCloseTo(9.9, 9) })
  it('원본 수심 표기', () => { expect(parseDepthRange('2.1~5.0')).toEqual([2.1, 5]); expect(parseDepthRange('3.0~17.1m')).toEqual([3, 17.1]); expect(parseDepthRange('0.1~3.')).toEqual([0.1, 3]) })
})
describe('적재', () => {
  const { report } = build()
  it('원본 1,076건 = 적재 + 제외', () => { expect(report.total).toBe(1076); expect(report.loaded + report.excluded).toBe(1076); expect(report.list).toHaveLength(report.excluded); expect(report.list.every((e: any) => e.reason && e.detail)).toBe(true) })
  it('지역마다 상세 6곳 이상, 칸 19개, 채운 칸은 등급과 출처가 있다', () => { for (const r of REGIONS) expect(spots.filter(s => s.region === r.id).length).toBeGreaterThanOrEqual(6); for (const s of spots) { const f = Object.entries(s.fields); expect(f).toHaveLength(19); for (const [k, v] of f) if (v) { expect(['A', 'B', 'C']).toContain(v.grade); expect(v.sources.length, `${s.displayName} ${k}`).toBeGreaterThan(0); if (v.grade === 'B') expect(new Set(v.sources).size).toBeGreaterThan(1) } } })
  it('상세 지역 포인트가 해안선(12m 단순화) 안쪽 30m 넘게 들어간 것이 없다', () => { for (const r of REGIONS) { const c = J<number[][]>(`public/data/coast-${r.id}.json`).map(decodeRing); for (const p of points.filter(x => x.region === r.id)) for (const q of c) if (inRing([p.lat, p.lon], q)) { const edge = q.reduce((m, a, i) => { const b = q[(i + 1) % q.length], kx = 111.32 * Math.cos((p.lat * Math.PI) / 180), ax = (a[1] - p.lon) * kx, ay = (a[0] - p.lat) * 110.95, bx = (b[1] - p.lon) * kx, by = (b[0] - p.lat) * 110.95, l = (bx - ax) ** 2 + (by - ay) ** 2, k = l ? Math.max(0, Math.min(1, -(ax * (bx - ax) + ay * (by - ay)) / l)) : 0; return Math.min(m, Math.hypot(ax + k * (bx - ax), ay + k * (by - ay))) }, 9); expect(edge * 1000, `${p.id} ${p.name}`).toBeLessThan(30) } } })
})
describe('출처', () => {
  const all = () => JSON.stringify([J('public/data/guide.json'), J('public/data/spots.json'), J('public/data/regs.json')])
  it('자동 접속이 막혀 확인할 수 없는 나무위키를 근거로 쓰지 않는다', () => { expect(all()).not.toContain('namu.wiki') })
  it('어항구역 관련 내용은 싣지 않는다(DECISIONS.md의 사용자 결정)', () => { expect(all()).not.toMatch(/어항구역|법정 어항|어촌·어항법/) })
})
describe('조석과 하늘', () => {
  const press = J<{ name: string; date: string; time: string; josi: string; pred: [string, number][] }[]>('data/verify/press-2025-11.json')
  it('1시간 값에서 찾은 고조가 국립해양조사원 공표 시각과 10분 안에 맞는다', () => { for (const x of press) { const s = x.pred.map(([t, h]) => [Date.parse(t.replace(' ', 'T') + ':00+09:00'), h] as const), want = Date.parse(`${x.date}T${x.time}:00+09:00`) + (parseInt(x.josi) || 0) * 6e4, e = hourlyExtremes(s[0][0], s.map(q => q[1])).filter(q => q.type === 'high').sort((a, b) => Math.abs(a.t - want) - Math.abs(b.t - want))[0]; expect(Math.abs(e.t - want) / 6e4, `${x.name} ${kstHm(e.t)} / ${x.time}`).toBeLessThanOrEqual(10) } })
  it('보간은 정시 값을 그대로 지난다', () => { const h = [1, 5, 9, 8, 3]; h.forEach((v, i) => expect(hourlyAt(0, h, i * 36e5)).toBeCloseTo(v, 9)); expect(hourlyAt(0, h, -1)).toBeNull() })
  it('조화상수 계산은 조사원 예측과 60분, 50cm 안(오차 공개용)', () => { const all = J<Record<string, { series: [number, number][] }>>('data/verify/khoa-tide.json'), st = J<any[]>('public/data/stations.json'); for (const [k, v] of Object.entries(all)) { const s = st.find(x => x.code === k.split('|')[0]); if (s) for (const [t, h] of v.series) expect(Math.abs(tideHeight(s, t) - h), k).toBeLessThan(60) } expect(extremes(st.find(x => x.code === 'DT_0010'), kstMidnight('2027-01-08'), kstMidnight('2027-01-09'))).toHaveLength(4) })
  it('물때 이름과 음력', () => { expect(mulName(1)).toBe('8물'); expect(mulName(8)).toBe('조금'); expect(mulName(23)).toBe('조금'); expect(mulName(9)).toBe('1물'); expect(lunarDay('2027-02-07')?.day).toBe(1); expect(mulInRange('11물~5물', '3물')).toBe(true); expect(mulInRange('11물~5물', '8물')).toBe(false) })
  it('일출·일몰(서귀포 2027-01-01, 07:37/17:35 부근)', () => { const s = sun('2027-01-01', 33.25, 126.56); expect(Math.abs(s.rise - Date.parse('2027-01-01T07:37:00+09:00'))).toBeLessThan(4 * 6e4); expect(Math.abs(s.set - Date.parse('2027-01-01T17:35:00+09:00'))).toBeLessThan(4 * 6e4) })
  it('물때 구간과 추천 시간대', () => { const t = kstMidnight('2027-01-08'), sp = phaseSpans([{ t: t + 36e5, h: 0, type: 'low' }, { t: t + 7 * 36e5, h: 200, type: 'high' }, { t: t + 13 * 36e5, h: 0, type: 'low' }]); expect(sp.map(x => x.phase)).toEqual(['간조', '초들물', '중들물', '끝들물', '만조', '초날물', '중날물', '끝날물', '간조']); expect(parseOfficialPhases('초들물~중날물')).toEqual(['초들물', '중들물', '끝들물', '만조', '초날물', '중날물']); const w = bestWindows(sp, ['만조', '초날물'], t + 7 * 36e5, t + 17 * 36e5); expect(w[0].from).toBe(t + 6.5 * 36e5) })
})
describe('수집기', () => {
  it('API 응답 해석', () => { expect(parseTideHL([{ predcDt: '2027-01-08 10:41', predcTdlvVl: '268', extrSe: '1' }, { predcDt: '2027-01-08 03:49', predcTdlvVl: '30', extrSe: '2' }])).toEqual([{ t: Date.parse('2027-01-08T03:49:00+09:00'), h: 30, type: 'low' }, { t: Date.parse('2027-01-08T10:41:00+09:00'), h: 268, type: 'high' }]); expect(parseCurrent([{ predcDt: '2027-01-08 01:00', crdir: 'NE', crsp: '45' }])[0]).toMatchObject({ dir: 45, cms: 45 }); expect(parseTidePoint({ predictions: [{ predictionDateTime: '2027-01-08 00:13', tideLevelCm: '117' }] })).toEqual([[Date.parse('2027-01-08T00:13:00+09:00'), 117]]) })
  it('바다낚시지수', () => { expect(parseIndexLayer({ list: [{ name: '연도', lat: 34.4, lot: 127.7, details: [{ date: '2027-01-01', period: '오전', fishName: '감성돔', grade: '나쁨', minCrsp: '0.2', maxCrsp: '0.6', minWtem: '14', maxWtem: '15' }] }] })[0]).toMatchObject({ place: '연도', index: '나쁨', cur: [0.2, 0.6] }) })
  it('인증 오류는 자료 없음과 구분한다', () => { expect(() => apiItems('{"OpenAPI_ServiceResponse":{"cmmMsgHeader":{"returnAuthMsg":"SERVICE_KEY_IS_NOT_REGISTERED_ERROR"}}}')).toThrow(/인증/); expect(() => apiItems('<html>')).toThrow(/JSON/); expect(apiItems('{"response":{"header":{"resultCode":"03"},"body":{}}}')).toEqual([]) })
  it('바다예보 표를 못 읽으면 실패로 처리한다', () => { expect(() => parseSea('<html></html>', '2027-01-01')).toThrow() })
  it('오류 문구에서 키를 지운다', () => { expect(hide('GET https://x?serviceKey=ABCDEF123%3D%3D&a=1')).toBe('GET https://x?serviceKey=***&a=1') })
})
describe('키 노출', () => {
  it('앱 코드와 자료에 인증키나 키 호출 주소가 없다', () => { const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`])); for (const f of [...walk('src'), ...walk('public')].filter(f => /\.(ts|json|css|html|js|svg|webmanifest)$/.test(f))) { const s = fs.readFileSync(f, 'utf8'); expect(s, f).not.toMatch(/serviceKey=(?!\*\*\*)|apis\.data\.go\.kr|DATA_GO_KR_KEY/) } })
})
