// 지역별 포인트 수와 채움률, 출처 링크 점검. node scripts/report.mjs [--links]
import fs from 'node:fs'
import { at } from './build-static.mjs'
import { REGIONS } from '../src/lib/regions.ts'
const J = f => JSON.parse(fs.readFileSync(at('public/data/' + f))), points = J('points.json'), regs = J('regs.json'), guide = J('guide.json'), spots = Object.assign({}, ...REGIONS.map(r => J(`detail-${r.id}.json`)))
const pct = (a, b) => `${Math.round((a / b) * 100)}%`.padStart(5), F = p => spots[p.id].fields, seat = (p, ...k) => spots[p.id].seats.some(x => k.some(q => x[q]))
/** 사용자가 요청한 정보: 자리, 수심, 조류 방향, 어종별 시기, 가는 법 */
const COL = [['공식좌표', p => p.pos === 'official'], ['이름지형', p => p.pos === 'exact'], ['섬의쪽', p => p.pos === 'side'], ['섬·마을', p => p.pos === 'area'], ['위치미상', p => p.pos === 'none'], ['수심', p => p.depth || F(p).depth || seat(p, 'depth')], ['조류', p => F(p).drift || seat(p, 'flood', 'ebb')], ['물때', p => F(p).tide || seat(p, 'tide')], ['시기', p => F(p).season || spots[p.id].rec.some(r => r.months.length)], ['가는법', p => p.access !== 'unknown'], ['내리는곳·길', p => F(p).landing || F(p).path || F(p).port || F(p).parking], ['위험', p => F(p).hazard]]
console.log('지역     곳  돔기록 ' + COL.map(c => c[0].padStart(5)).join(' ') + '  금지')
for (const r of [...REGIONS, { id: '', name: '합계' }]) { const L = points.filter(p => !r.id || p.region === r.id); console.log(r.name.padEnd(5), String(L.length).padStart(5), pct(L.filter(p => p.species.length).length, L.length), COL.map(([, f]) => pct(L.filter(f).length, L.length).padStart(6)).join(' '), String(L.filter(p => regs.closures.some(c => c.pointId === p.id && !c.partial) || (p.isl && p.isl.sure !== false)).length).padStart(5)) }
const cells = Object.values(spots).flatMap(s => [...Object.values(s.fields).filter(Boolean), ...s.seats, ...s.rec]); console.log(`기록 ${cells.length}건: ` + ['A', 'B', 'C'].map(g => `${g} ${cells.filter(x => x.grade === g).length}`).join(', ') + `. 자리별 기록 ${Object.values(spots).reduce((n, s) => n + s.seats.length, 0)}건`)
if (process.argv.includes('--links')) {
  const U = new Set(); const walk = o => { if (o && typeof o === 'object') { if (Array.isArray(o.sources)) o.sources.forEach(u => U.add(u)); Object.values(o).forEach(walk) } }; walk(spots); walk(guide); walk(regs.closures); walk(regs.notices); U.add(regs.law.url)
  const by = {}; for (const u of U) (by[new URL(u).host] ??= []).push(u); const res = {}
  await Promise.all(Object.values(by).map(async l => { for (const u of l) { for (let i = 0; i < 4; i++) { try { const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; link-check)' }, signal: AbortSignal.timeout(25000) }); res[u] = r.status; await r.body?.cancel(); if (r.status === 200) break } catch (e) { res[u] = e.cause?.code ?? e.name } await new Promise(x => setTimeout(x, 1500 * (i + 1))) } await new Promise(x => setTimeout(x, 400)) } }))
  const bad = Object.entries(res).filter(x => x[1] !== 200); console.log(`\n출처 링크 ${U.size}개(누리집 ${Object.keys(by).length}곳): 200 응답 ${U.size - bad.length}개, 그 밖 ${bad.length}개`); bad.forEach(x => console.log(' ', x[1], x[0]))
}
