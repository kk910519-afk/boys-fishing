// 인증키가 있어야 받는 자료(조석예보·조류예보·수심 격자)의 모양을 흉내 낸 샘플을 만든다. 실제 값이 아니다.
// API 응답 형식으로 만든 뒤 수집기와 같은 해석기를 거치므로, 키를 넣기 전에도 화면과 환산을 시험할 수 있다. 앱에서는 주소에 ?sample=1을 붙여야만 읽는다.
import fs from 'node:fs'
import { apiItems, parseCurrent, parseTideHL } from './fetch-daily.mjs'
import { at } from './build-static.mjs'
import { kstYmd } from '../src/lib/tide.ts'
const points = JSON.parse(fs.readFileSync(at('public/data/points.json'))), spots = JSON.parse(fs.readFileSync(at('public/data/spots.json'))), now = Date.now(), H = 36e5
const wrap = item => JSON.stringify({ response: { header: { resultCode: '00', resultMsg: 'NORMAL_SERVICE' }, body: { items: { item } } } })
const stamp = t => { const d = new Date(t + 9 * H).toISOString(); return `${d.slice(0, 10)} ${d.slice(11, 16)}` }, t0 = Date.parse(kstYmd(now) + 'T00:00:00+09:00'), P = 12.42 * H
const tides = {}, stations = {}, series = {}, near = {}, depth = {}
spots.forEach((s, n) => {
  const p = points.find(x => x.id === s.officialId), code = `SAMPLE${n + 1}`, far = n % 2 // 절반은 5km 밖에 두어 '참고용' 표시도 시험한다
  tides[p.station] ??= parseTideHL(apiItems(wrap(Array.from({ length: 40 }, (_, i) => ({ predcDt: stamp(t0 + 2 * H + i * P / 2), predcTdlvVl: i % 2 ? 60 : 240, extrSe: i % 2 ? (i % 4 === 1 ? 2 : 4) : (i % 4 ? 3 : 1) })))))
  stations[code] = { name: `샘플 지점 ${n + 1}`, lat: p.lat + (far ? 0.07 : 0.02), lon: p.lon }
  series[code] = parseCurrent(apiItems(wrap(Array.from({ length: 73 }, (_, i) => { const v = 45 * Math.cos((2 * Math.PI * i * H) / P); return { predcDt: stamp(t0 + i * H), crdir: v > 0 ? 'ENE' : 'WSW', crsp: Math.abs(v).toFixed(1) } })))).map(x => [x.t, x.dir, x.cms])
  near[p.id] = { code, km: far ? 7.8 : 2.2 }
  const m = +(((p.depth?.[0] ?? 8) + (p.depth?.[1] ?? 12)) / 2 + p.datum.cm / 100).toFixed(1)
  depth[p.id] = { near: { m, lat: p.lat, lon: p.lon, km: 0.09 }, grid: Array.from({ length: 25 }, (_, i) => [+(p.lat + (Math.floor(i / 5) - 2) * 0.00135).toFixed(5), +(p.lon + (i % 5 - 2) * 0.00165).toFixed(5), +(m + (i % 5) * 1.4).toFixed(1)]) }
})
const src = (source, data) => ({ source: `샘플 자료(${source} 형식)`, url: 'https://www.data.go.kr', grade: 'C', ok: true, fetchedAt: new Date(now).toISOString(), data })
fs.writeFileSync(at('public/data/sample.json'), JSON.stringify({ sample: true, generatedAt: new Date(now).toISOString(), sources: { tides: src('조석예보 고·저조 15156018', tides), currents: src('조류예보 시계열 15156024', { stations, series, near }), depth: src('수심 150m 격자 15142498', depth) } }))
console.log(`샘플: 포인트 ${spots.length}곳, 조석 ${Object.keys(tides).length}지점, 조류 ${Object.keys(series).length}지점, 수심 ${Object.keys(depth).length}칸 묶음`)
