// 앱이 보여 주는 고·저조를 국립해양조사원 값과 대조한다. node scripts/verify-tides.mjs
// 조사원 값: 해양수산부 무인도서종합정보(uii.mof.go.kr, robots 전체 허용) 공개 화면의 예측조위(1시간 간격)를 새로 받아 비교
import fs from 'node:fs'
import { at } from './build-static.mjs'
import { extremes, kstHm, kstMidnight, kstYmd, tideHeight } from '../src/lib/tide.ts'
import { hourlyAt, hourlyExtremes } from '../src/lib/hourly.ts'
const J = f => JSON.parse(fs.readFileSync(at(f))), rms = a => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length), H = 36e5
const tp = J('public/data/now.json').sources.tidePoint.data, spots = J('public/data/points.json').map(p => ({ ...p, officialId: p.id, displayName: p.name })), day = kstYmd(Date.now() + 864e5), from = kstMidnight(day)
console.log(`[1] 앱 표시값과 조사원 예측조위 재조회 (${day})`)
let bad = 0
for (const r of ['jeju', 'chuja', 'ulleung', 'yeosu', 'namhae', 'geoje']) {
  const s = spots.filter(x => x.region === r && tp.near[x.officialId]).sort((a, b) => tp.near[a.officialId].km - tp.near[b.officialId].km)[0], n = tp.near[s.officialId], a = tp.series[n.uii]
  let j; for (let i = 0; i < 4 && !j?.success; i++) { j = await (await fetch('https://uii.mof.go.kr/UII/mn/map/tidePrediction.do', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; tide-verify)' }, body: JSON.stringify({ uiiIndxNo: String(n.uii), reqDate: day.replace(/-/g, '') }) })).json().catch(() => null); await new Promise(x => setTimeout(x, 1200)) }
  if (!j?.success) { console.log(r, '조사원 응답 없음'); bad++; continue }
  const off = j.predictions.map(p => [Date.parse(p.predictionDateTime.replace(' ', 'T') + ':00+09:00'), +p.tideLevelCm]), d = off.map(([t, h]) => Math.abs(hourlyAt(a.t0, a.h, t) - h)), mx = Math.max(...d); if (mx > 0.01) bad++
  const ex = hourlyExtremes(a.t0, a.h).filter(e => e.t >= from && e.t < from + 864e5), ok = ex.every(e => { const q = off.filter(o => Math.abs(o[0] - e.t) <= H), v = q.map(o => o[1]); return !v.length || (e.type === 'high' ? e.h >= Math.max(...v) - 0.01 : e.h <= Math.min(...v) + 0.01) }); if (!ok) bad++
  console.log(`${r.padEnd(8)}${s.displayName} (${n.name} ${n.km}km, 기준항 ${j.baseStationName}): ${ex.map(e => `${e.type === 'high' ? '고' : '저'} ${kstHm(e.t)} ${Math.round(e.h)}cm`).join(', ')} | 정시값 24개 최대 차 ${mx.toFixed(1)}cm ${mx <= 0.01 && ok ? '일치' : '불일치'}`)
}
console.log('\n[2] 1시간 값에서 고조 시각을 찾는 방법: 국립해양조사원 공표 시각(2025-11 보도자료)과 비교'); const e2 = []
for (const x of J('data/verify/press-2025-11.json')) { const t0 = Date.parse(x.pred[0][0].replace(' ', 'T') + ':00+09:00'), js = (parseInt(x.josi) || 0), want = Date.parse(`${x.date}T${x.time}:00+09:00`), h = hourlyExtremes(t0, x.pred.map(p => p[1])).filter(e => e.type === 'high').map(e => e.t - js * 6e4).sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0]; e2.push((h - want) / 6e4); console.log(`  ${x.name} 공표 ${x.time}, 앱 방식 ${kstHm(h)} (${e2.at(-1) >= 0 ? '+' : ''}${e2.at(-1).toFixed(0)}분)`) }
console.log(`  평균 ${(e2.reduce((a, b) => a + b) / e2.length).toFixed(1)}분, 최대 ${Math.max(...e2.map(Math.abs)).toFixed(0)}분`)
console.log('\n[3] 예측조위가 없는 먼 날짜에 쓰는 조화상수 계산값의 오차(등급 C로 표시)'); const all = J('data/verify/khoa-tide.json'), st = J('public/data/stations.json'), G = {}
for (const [k, v] of Object.entries(all)) { const [c, ymd] = k.split('|'), s = st.find(q => q.code === c); if (!s) continue; const o = hourlyExtremes(v.series[0][0], v.series.map(q => q[1])), m = extremes(s, kstMidnight(ymd) - 3 * H, kstMidnight(ymd) + 27 * H), g = (G[v.region] ??= { dt: [], dh: [] }); for (const x of o) { const y = m.filter(q => q.type === x.type).sort((a, b) => Math.abs(a.t - x.t) - Math.abs(b.t - x.t))[0]; if (y) { g.dt.push((y.t - x.t) / 6e4); g.dh.push(y.h - x.h) } } }
for (const [r, g] of Object.entries(G)) console.log(`  ${r.padEnd(8)}${g.dt.length}건  시각 RMS ${rms(g.dt).toFixed(0)}분, 조위 RMS ${rms(g.dh).toFixed(0)}cm`)
console.log(`\n불일치 ${bad}건`); process.exitCode = bad ? 1 : 0; void tideHeight
