// 앱을 열 때·다시 볼 때 새 날씨가 들어오는지, 지도 위 특보가 맞는지 실제 앱에서 본다. node scripts/fresh.mjs [주소]
// 바람·파도 응답과 now.json을 시험용 값으로 바꿔 끼워, 화면이 정말 그 값으로 바뀌는지 확인한다.
import { launch } from './browser.mjs'
import { cellsOf } from '../src/lib/marine.ts'
import fs from 'node:fs'
import { at } from './build-static.mjs'
const U = process.argv[2] ?? 'http://localhost:4173/', pts = JSON.parse(fs.readFileSync(at('public/data/points.json'))), b = await launch(), ok = (n, v) => { console.log(v ? '통과' : '실패', n); if (!v) process.exitCode = 1 }
const c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', reducedMotion: 'reduce', serviceWorkers: 'block' }), p = await c.newPage(), E = []; p.on('pageerror', e => E.push(String(e)))
let wind = 7, calls = [], down = false, warn = null, sent = 0
await c.route(/open-meteo\.com/, r => {
  const q = new URL(r.request().url()).searchParams, n = q.get('latitude').split(',').length; calls.push([r.request().url().includes('marine-api') ? 'sea' : 'wind', n, q.get('latitude'), q.get('longitude')]); if (down) return r.fulfill({ status: 429, body: '{}' })
  const d0 = Math.floor((Date.now() + 324e5) / 864e5) * 864e5, time = Array.from({ length: 168 }, (_, i) => new Date(d0 + i * 36e5).toISOString().slice(0, 16)), f = v => time.map(() => v)
  return r.fulfill({ json: Array.from({ length: n }, () => ({ hourly: { time, ...Object.fromEntries(q.get('hourly').split(',').map(k => [k, f({ wind_speed_10m: wind, wave_height: 1.7, swell_wave_height: 0.4, swell_wave_period: 6, ocean_current_velocity: 3.6, sea_surface_temperature: 15 }[k] ?? 90)])) } })) })
})
await c.route(/data\/now\.json/, async r => { sent++; const f = await r.fetch(), j = await f.json(); if (warn) { j.sources.warnings.data.items = warn; j.sources.warnings.fetchedAt = new Date().toISOString(); j.generatedAt = new Date().toISOString() } return r.fulfill({ response: f, json: j }) })
const w = ms => p.waitForTimeout(ms), windNow = () => p.evaluate(() => [...document.querySelectorAll('.live div')].find(d => /바람/.test(d.textContent))?.querySelector('b').textContent), pill = () => p.evaluate(() => document.querySelector('.stat').textContent)
const back = async min => { await p.clock.fastForward(min * 6e4); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await w(900) }
await p.clock.install(); warn = [{ kind: '풍랑', level: '경보', areas: ['제주도앞바다(제주도북부앞바다, 제주도동부앞바다)'] }, { kind: '풍랑', level: '주의보', areas: ['제주도앞바다(제주도남부앞바다, 제주도서부앞바다)'] }]
await p.goto(U + '#/map'); await p.waitForSelector('.shh h2'); await w(1500)
const jeju = cellsOf(pts.filter(x => x.region === 'jeju')).length, first = calls.filter(x => x[0] === 'wind').reduce((n, x) => n + x[1], 0); ok(`열 때 제주 칸만 받는다: ${first}칸(제주 격자 ${jeju}칸)`, first > 0 && first <= jeju)
ok(`지도 위 특보: ${await pill()}`, await pill() === '일부 풍랑경보 발효 중')
await p.click('.rg [data-r="ulleung"]'); await w(900); ok(`지역을 바꾸면 그 지역을 받는다: ${calls.at(-1)?.[1]}칸, 특보 "${await pill()}"`, calls.length === 4 && !/발효/.test(await pill()))
await p.click('.rg [data-r="jeju"]'); await w(500); ok('방금 받은 지역은 다시 받지 않는다', calls.length === 4)
await p.evaluate(() => (location.hash = '#/spot/4')); await p.waitForSelector('.live'); await w(400); ok(`상세 화면의 바람이 받은 값이다: ${await windNow()}`, await windNow() === '7')
await p.evaluate(() => { document.querySelector('#app').scrollTop = 900 }); const y = await p.evaluate(() => document.querySelector('#app').scrollTop); wind = 13; await back(30)
ok(`다시 볼 때 바람이 새 값으로 바뀐다: ${await windNow()}`, await windNow() === '13'); const y2 = await p.evaluate(() => document.querySelector('#app').scrollTop); ok(`읽던 자리가 그대로다: ${y} → ${y2}`, Math.abs(y - y2) < 40)
await p.evaluate(() => (location.hash = '#/map')); await p.waitForSelector('.stat'); await w(400); warn = [{ kind: '강풍', level: '경보', areas: ['제주도'] }, { kind: '풍랑', level: '주의보', areas: ['제주도앞바다'] }]; await back(10); ok(`켜 둔 채 특보가 바뀐다: ${await pill()}`, await pill() === '강풍경보, 풍랑주의보 발효 중')
await p.click('#tg'); await w(400); for (let i = 0; i < 6; i++) { await p.evaluate(() => { const s = document.querySelector('.shb'); s.scrollTop = s.scrollHeight }); await w(120) } const l0 = await p.evaluate(() => [document.querySelectorAll('.pl li').length, document.querySelector('.shb').scrollTop]); warn = []; await back(30); const l1 = await p.evaluate(() => [document.querySelectorAll('.pl li').length, document.querySelector('.shb').scrollTop]); ok(`목록에서 보던 자리가 그대로다: ${l0} → ${l1}`, l0[0] > 40 && l1[0] >= l0[0] && Math.abs(l0[1] - l1[1]) < 5); ok(`특보가 풀리면 글씨도 바뀐다: ${await pill()}`, !/발효/.test(await pill()))
down = true; wind = 20; await back(30); await p.evaluate(() => (location.hash = '#/spot/4')); await p.waitForSelector('.live'); await w(400); ok(`받지 못하면 마지막 값을 쓴다: ${await windNow()}`, await windNow() === '13')
await p.reload(); await p.waitForSelector('.live'); await w(800); ok(`신호가 없을 때 앱을 다시 열어도 마지막으로 받은 값이 남는다: ${await windNow()}`, await windNow() === '13'); down = false
await p.evaluate(() => (location.hash = '#/plan')); await p.waitForSelector('.ck input'); await p.check('.ck input >> nth=1'); await back(30); ok('계획 화면이 새로 그려져도 준비물 표시가 남는다', await p.evaluate(() => document.querySelectorAll('.ck input:checked').length === 1))
await p.evaluate(() => (location.hash = '#/log')); await p.waitForSelector('#new'); await p.click('#new'); const k = calls.length; await back(30); ok('기록을 적는 동안에는 화면을 건드리지 않는다', calls.length === k && await p.evaluate(() => !!document.querySelector('dialog[open],form')))
const sentPos = calls.every(x => x[2].split(',').every((la, i) => { const f = v => Math.abs((+v * 12) % 1 - 0.5) < 0.02; return f(la) && f(x[3].split(',')[i]) })); ok('보낸 위치는 모두 격자 칸의 가운데다', sentPos)
await p.evaluate(() => (location.hash = '#/map')); await p.waitForSelector('.stat'); const g0 = calls.length; await p.click('.rg [data-r=""]'); await w(1200); const all = calls.slice(g0).filter(x => x[0] === 'wind').reduce((n, x) => n + x[1], 0); ok(`전체를 볼 때 ${all}칸(1분 한도 600칸)`, all > 100 && all < 600)
ok(`화면 오류 ${E.length}건 ${E.slice(0, 2).join(' | ')}`, !E.length); await Promise.race([b.close(), new Promise(r => setTimeout(r, 4000))]); process.exit()
