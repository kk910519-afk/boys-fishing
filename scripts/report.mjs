// 지역별 채움률과 출처 링크 점검. node scripts/report.mjs [--links]
import fs from 'node:fs'
import { at } from './build-static.mjs'
import { REGIONS } from '../src/lib/regions.ts'
const J = f => JSON.parse(fs.readFileSync(at(f))), spots = J('public/data/spots.json'), regs = J('public/data/regs.json'), guide = J('public/data/guide.json')
const GROUP = { 요약: ['species', 'depth', 'bottom', 'footing', 'headwind'], 진입: ['parking', 'path', 'seat', 'port', 'landing', 'withdraw', 'hazard'], 시즌: ['season', 'size'], 물때: ['tide'], 흘림: ['drift'], 채비: ['rig'], 밑밥: ['chum'], 규정: ['restriction'] }
const pct = (a, b) => `${Math.round((a / b) * 100)}%`.padStart(5)
console.log('지역별 채움률: 자리마다 조사한 19칸 가운데 근거를 찾아 채운 비율. 나머지는 앱에 "현장 확인 필요"로 나온다'); console.log('지역    곳  전체 ', Object.keys(GROUP).map(x => x.padStart(4)).join(' '), '  A   B   C  확인필요  금지')
let F = 0, N = 0
for (const r of REGIONS) {
  const L = spots.filter(s => s.region === r.id), cells = L.flatMap(s => Object.values(s.fields)), f = cells.filter(Boolean); F += f.length; N += cells.length
  console.log(r.name.padEnd(6), String(L.length).padStart(2), pct(f.length, cells.length), Object.values(GROUP).map(k => pct(L.flatMap(s => k.map(x => s.fields[x])).filter(Boolean).length, L.length * k.length)).join(' '), ['A', 'B', 'C'].map(g => String(f.filter(x => x.grade === g).length).padStart(3)).join(' '), String(cells.length - f.length).padStart(6), String(L.filter(s => regs.closures.some(c => c.pointId === s.officialId && !c.partial)).length).padStart(6))
}
console.log(`합계 ${spots.length}곳 ${F}/${N}칸 ${pct(F, N)}`); for (const r of REGIONS) console.log(`  ${r.name}: ${spots.filter(s => s.region === r.id).map(s => `${s.displayName} ${Object.values(s.fields).filter(Boolean).length}`).join(', ')}`)
if (process.argv.includes('--links')) {
  const U = new Set(); const walk = o => { if (o && typeof o === 'object') { if (Array.isArray(o.sources)) o.sources.forEach(u => U.add(u)); Object.values(o).forEach(walk) } }; walk(spots); walk(guide); walk(regs.closures); walk(regs.notices); U.add(regs.law.url)
  const by = {}; for (const u of U) (by[new URL(u).host] ??= []).push(u); const res = {}
  await Promise.all(Object.values(by).map(async l => { for (const u of l) { for (let i = 0; i < 4; i++) { try { const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; link-check)' }, signal: AbortSignal.timeout(25000) }); res[u] = r.status; await r.body?.cancel(); if (r.status === 200) break } catch (e) { res[u] = e.cause?.code ?? e.name } await new Promise(x => setTimeout(x, 1500 * (i + 1))) } await new Promise(x => setTimeout(x, 400)) } }))
  const bad = Object.entries(res).filter(x => x[1] !== 200); console.log(`\n출처 링크 ${U.size}개(누리집 ${Object.keys(by).length}곳): 200 응답 ${U.size - bad.length}개, 그 밖 ${bad.length}개`); bad.forEach(x => console.log(' ', x[1], x[0]))
}
