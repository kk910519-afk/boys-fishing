// 예측조위를 받을 지점을 고른다. 자리마다 8km 안쪽에 지점이 하나 있도록 해양수산부 무인도서 목록에서 채운다. node scripts/pick-tide-points.mjs
import fs from 'node:fs'
import { at } from './build-static.mjs'
import { distKm } from '../src/lib/geo.ts'
const F = at('data/static/tide-points.json'), old = JSON.parse(fs.readFileSync(F)), base = Object.fromEntries(Object.entries(old).filter(([k]) => /^\d+$/.test(k) && !old[k].auto)), points = JSON.parse(fs.readFileSync(at('public/data/points.json')))
const isl = JSON.parse(fs.readFileSync(at('data/verify/protected-isl.json'))).map(x => ({ name: x[0], lat: x[3], lon: x[4], uii: x[5] })), P = points.filter(p => !base[p.id]), have = new Set(Object.values(base).map(x => x.uii))
const L = isl.filter(x => have.has(x.uii)), d = (p, x) => distKm([p.lat, p.lon], [x.lat, x.lon])
// 울릉도는 조위관측소 하나를 섬 전체에 쓴다
const ul = Object.values(base).find(x => x.name.includes('울릉'))
for (;;) { const left = P.filter(p => p.region !== 'ulleung' && !L.some(x => d(p, x) < 8)); if (!left.length) break; const best = isl.map(x => [left.filter(p => d(p, x) < 8).length, x]).sort((a, b) => b[0] - a[0])[0]; if (!best[0]) { console.log('8km 안에 지점이 없는 자리', left.length, [...new Set(left.map(p => p.area))].slice(0, 12)); break } L.push(best[1]) }
const out = { ...base }
for (const p of P) { if (p.region === 'ulleung') { out[p.id] = { ...ul, km: +d(p, { lat: 37.491, lon: 130.913 }).toFixed(1), auto: 1 }; continue } const [k, x] = L.map(x => [d(p, x), x]).sort((a, b) => a[0] - b[0])[0]; if (k < 15) out[p.id] = { uii: x.uii, name: `${x.name.replace(/\(.*\)/, '')} 앞바다`, km: +k.toFixed(1), auto: 1 } }
fs.writeFileSync(F, JSON.stringify(out)); console.log(`예측 지점 ${new Set(Object.values(out).map(x => x.uii)).size}곳, 자리 ${Object.keys(out).length}/${points.length}`)
