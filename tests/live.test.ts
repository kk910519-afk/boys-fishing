import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { blockingFor, parseWarningText } from '../src/lib/warnings.ts'
import { warningAreas } from '../src/lib/regions.ts'
import { stormOf, stormText } from '../src/lib/storm.ts'
import { cellsOf, mergeMarine, parseMarine, type Fresh } from '../src/lib/marine.ts'
import { weatherAt, currentAt } from '../src/lib/sea.ts'
import type { Cell, Daily, Marine, Point } from '../src/lib/types.ts'
// @ts-expect-error 자바스크립트 모듈
import { keepFor } from '../scripts/fetch-daily.mjs'
// @ts-expect-error 자바스크립트 모듈
import { due, saveToday } from '../scripts/due.mjs'

const points: Point[] = JSON.parse(fs.readFileSync(new URL('../public/data/points.json', import.meta.url), 'utf8'))
const of = (r: string) => points.filter(p => p.region === r)

describe('지도 위 특보', () => {
  // 2026-12-31 23:00 발표문에서 제주 부분만 옮긴 것
  const W = parseWarningText(`o 강풍경보 : 제주도(제주시서부, 제주시동부)
o 강풍주의보 : 제주도(제주도산지, 추자도, 제주시북부, 서귀포시남부, 서귀포시동부), 울릉도.독도
o 풍랑경보 : 남해서부서쪽먼바다, 제주도앞바다(제주도북부앞바다, 제주도동부앞바다, 제주도서부앞바다)
o 풍랑주의보 : 제주도앞바다(제주도남부앞바다), 남해서부앞바다
o 대설주의보 : 제주도(제주도산지)
o 한파경보 : 강원도(삼척산지)`)
  it('제주에 경보와 주의보가 섞이면 경보를 보이고 일부라고 적는다', () => { const s = stormOf(of('jeju'), W); expect(s.map(x => [x.kind, x.level, x.some])).toEqual([['풍랑', '경보', true], ['강풍', '경보', true]]); expect(stormText(s)).toBe('일부 풍랑경보, 강풍경보 발효 중') })
  it('지역 전체에 같은 특보면 일부라고 적지 않는다', () => { expect(stormText(stormOf(of('chuja'), W))).toBe('풍랑경보, 강풍주의보 발효 중'); expect(stormText(stormOf(of('geoje'), parseWarningText('o 풍랑주의보 : 남해동부앞바다')))).toBe('풍랑주의보 발효 중') })
  it('전체에 걸린 것을 먼저, 일부에만 걸린 것을 뒤에 적는다', () => { expect(stormText(stormOf(of('jeju'), parseWarningText('o 풍랑주의보 : 제주도앞바다\no 강풍경보 : 제주도(제주시동부)')))).toBe('풍랑주의보, 일부 강풍경보 발효 중') })
  it('한 자리에 같은 종류가 경보와 주의보로 함께 걸리면 경보만 적는다', () => {
    // 2027-01-01 07:00 발표문의 여수 부분. 주의보 쪽 괄호는 "여수 등을 뺀 나머지"라는 뜻이다
    const w = parseWarningText('o 강풍경보 : 전남광주통합시(여수, 거문도.초도)\no 강풍주의보 : 전남광주통합시(여수, 거문도.초도 제외)\no 풍랑주의보 : 남해서부앞바다')
    for (const p of of('yeosu')) { const a = warningAreas('yeosu', p.lat, p.lon); expect(blockingFor(w, a.zones, a.lands).map(x => x.kind + x.level).sort(), p.name).toEqual(['강풍경보', '풍랑주의보']) }
  })
  it('막지 않는 특보와 다른 지역 특보는 적지 않는다', () => { expect(stormOf(of('namhae'), W)).toEqual([]); expect(stormText([])).toBe('') })
})

const H = 36e5, D0 = Date.parse('2027-01-01T00:00:00+09:00'), key = (c: Cell) => `${c.lat},${c.lon}`
const cell = (lat: number, v: number): Cell => { const a = (n: number) => Array.from({ length: n }, (_, i) => v + i); return { lat, lon: 126.5, ws: a(56), wd: a(56), gust: a(56), wave: a(56), swell: a(56), period: a(56), sdir: a(56), sst: a(56), cv: a(96), cd: a(96) } }
const daily = (m: Marine) => ({ sources: { marine: { data: m } } }) as unknown as Daily
describe('휴대폰이 바로 받은 바람·파도·해류', () => {
  it('응답을 서버가 만든 자료와 같은 모양으로 읽는다', () => {
    const time = Array.from({ length: 168 }, (_, i) => new Date(D0 + i * H + 9 * H).toISOString().slice(0, 16)), n = (k: number) => time.map((_, i) => i * k)
    const w = [{ hourly: { time, wind_speed_10m: n(0.111), wind_direction_10m: n(1), wind_gusts_10m: n(0.2) } }], s = [{ hourly: { time, wave_height: n(0.05), swell_wave_height: n(0.04), swell_wave_period: n(0.1), swell_wave_direction: n(2), sea_surface_temperature: n(0.1), ocean_current_velocity: n(3.6), ocean_current_direction: n(1) } }]
    const m = parseMarine(w, s, [[33.20833, 126.29167]]); expect(m.t0).toBe(D0); expect(m.stepH).toBe(3); const c = m.cells[0]
    expect([c.lat, c.lon, c.ws.length, c.cv!.length]).toEqual([33.208, 126.292, 56, 96]); expect([c.ws[1], c.wd[1], c.wave[2], c.cv![2]]).toEqual([0.3, 3, 0.3, 2])
  })
  it('파도 값이 하나도 없는 칸(땅)은 버린다', () => { const h = { time: ['2027-01-01T00:00'], wind_speed_10m: [1], wind_direction_10m: [1], wind_gusts_10m: [1] }, s = { time: h.time, wave_height: [null], swell_wave_height: [null], swell_wave_period: [null], swell_wave_direction: [null], sea_surface_temperature: [null], ocean_current_velocity: [null], ocean_current_direction: [null] }; expect(parseMarine([{ hourly: h }], [{ hourly: s }], [[33, 126]]).cells).toEqual([]) })
  const base: Marine = { t0: D0, stepH: 3, cells: [cell(33, 0), cell(34, 0)] }, baseAt = D0 + 2 * H
  it('새로 받은 칸만 바꾸고 나머지는 서버 값을 둔다', () => {
    const c = cell(33, 500), live: Fresh[] = [{ at: baseAt + H, t0: D0, c }], m = mergeMarine(base, baseAt, live)!
    expect(weatherAt(daily(m), { lat: 33, lon: 126.5 }, D0 + 3 * H)!.ws).toBe(501); expect(weatherAt(daily(m), { lat: 34, lon: 126.5 }, D0 + 3 * H)!.ws).toBe(1); expect(m.cells.map(key).sort()).toEqual(base.cells.map(key).sort())
  })
  it('서버 값이 더 새것이면 서버 값을 쓴다', () => { const m = mergeMarine(base, baseAt, [{ at: baseAt - H, t0: D0, c: cell(33, 500) }])!; expect(m).toEqual(base) })
  it('날짜가 바뀐 뒤 받아도 시각이 어긋나지 않는다', () => {
    const m = mergeMarine(base, baseAt, [{ at: baseAt + 24 * H, t0: D0 + 24 * H, c: cell(33, 500) }])!, t = D0 + 27 * H
    expect(m.t0).toBe(D0 + 24 * H); expect(weatherAt(daily(m), { lat: 33, lon: 126.5 }, t)!.ws).toBe(501); expect(weatherAt(daily(m), { lat: 34, lon: 126.5 }, t)!.ws).toBe(9); expect(currentAt(daily(m), { id: 'x', lat: 34, lon: 126.5 }, t)!.ms).toBe(27); expect(currentAt(daily(m), { id: 'x', lat: 33, lon: 126.5 }, t)!.ms).toBe(503)
  })
  it('서버 값이 없으면 받은 칸만으로 만들고, 둘 다 없으면 null', () => { expect(mergeMarine(null, 0, [{ at: 1, t0: D0, c: cell(33, 5) }])!.cells).toHaveLength(1); expect(mergeMarine(null, 0, [])).toBeNull() })
  it('한 지역을 한 번에 받아도 1분 한도(600칸) 안이다', () => { expect(cellsOf(points).length).toBeLessThan(600); for (const r of ['jeju', 'chuja', 'ulleung', 'yeosu', 'namhae', 'geoje']) expect(cellsOf(of(r)).length, r).toBeGreaterThan(0) })
})

describe('한 시간마다 갱신', () => {
  const now = Date.parse('2027-01-01T03:00:00Z'), at = (min: number) => ({ sources: { warnings: { ok: true, fetchedAt: new Date(now - min * 6e4).toISOString() } } })
  it('예약 실행은 특보를 받은 지 45분이 지났을 때만 새로 받는다', () => { expect(due('schedule', at(44), now)).toBe(false); expect(due('schedule', at(46), now)).toBe(true) })
  it('올릴 때와 손으로 돌릴 때, 지금 자료를 읽지 못할 때는 늘 받는다', () => { expect(due('push', at(1), now)).toBe(true); expect(due('workflow_dispatch', at(1), now)).toBe(true); expect(due('schedule', null, now)).toBe(true); expect(due('schedule', {}, now)).toBe(true) })
  it('지난번에 특보를 받지 못했으면 기다리지 않는다', () => { const d = at(10); d.sources.warnings.ok = false; expect(due('schedule', d, now)).toBe(true) })
  it('저장소에는 한국 날짜로 하루 한 번만 남긴다', () => { expect(saveToday('2026-12-31T14:59:00Z', now)).toBe(true); expect(saveToday('2026-12-31T15:01:00Z', now)).toBe(false); expect(saveToday(undefined, now)).toBe(true) })
  it('천천히 바뀌는 자료는 정한 시간 안이면 다시 받지 않는다', () => {
    const s = (h: number, ok = true) => ({ ok, fetchedAt: new Date(now - h * H).toISOString(), data: [1] })
    expect(keepFor(s(4), 5, now)).toBe(true); expect(keepFor(s(5.5), 5, now)).toBe(false); expect(keepFor(s(1, false), 5, now)).toBe(false); expect(keepFor(undefined, 5, now)).toBe(false); expect(keepFor(s(0.1), 0, now)).toBe(false); expect(keepFor({ ...s(1), data: null }, 5, now)).toBe(false)
  })
})
