// 서비스워커가 앱과 지형을 받아 둔 뒤 네트워크를 끊고 다시 여는 시험. node scripts/offline.mjs [주소]
import { launch, quiet } from './browser.mjs'
const U = process.argv[2] ?? 'http://localhost:4173/', ID = '4', b = await launch(), c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', reducedMotion: 'reduce' }), p = await c.newPage(), E = []
await quiet(c); p.on('pageerror', e => E.push(String(e))); const ok = (n, v) => { console.log(v ? '통과' : '실패', n); if (!v) process.exitCode = 1 }, w = ms => p.waitForTimeout(ms)
await p.goto(U + '#/spot/' + ID); await p.waitForSelector('.spot h1'); await p.click('#sv'); await p.evaluate(() => navigator.serviceWorker.ready)
let geo = 0; for (let i = 0; i < 90 && geo < 14; i++) { await w(500); geo = await p.evaluate(async () => { const g = (await caches.keys()).find(x => x.startsWith('bf-geo')); return navigator.serviceWorker.controller && g ? (await (await caches.open(g)).keys()).length : 0 }) }
const n = await p.evaluate(async () => { const o = {}; for (const x of await caches.keys()) o[x.replace(/-[0-9a-f]{12}$/, '')] = (await (await caches.open(x)).keys()).length; return o }); ok(`캐시 ${JSON.stringify(n)}`, n.bf > 20 && n['bf-geo'] >= 14)
const man = await p.evaluate(async () => { const m = await (await fetch('./manifest.webmanifest')).json(); return [m.name, m.display, ...(await Promise.all(m.icons.map(async i => `${i.sizes} ${(await fetch(i.src)).status}`)))] }); ok(`설치 정보 ${man.join(', ')}`, man.slice(2).every(x => x.endsWith('200')))
await c.setOffline(true); await p.goto('about:blank'); await p.goto(U + '#/map'); await p.waitForSelector('.shh h2'); await w(2500)
const net = await p.evaluate(() => fetch('./no-such-file?' + Math.random()).then(() => false, () => true)); ok('네트워크가 실제로 끊겨 있다', net)
for (const r of ['jeju', 'chuja', 'ulleung', 'yeosu', 'namhae', 'geoje']) {
  await p.click(`.rg [data-r="${r}"]`); await w(1500); const q = await p.evaluate(() => { const m = window.__map; return { land: m.queryRenderedFeatures({ layers: m.getStyle().layers.filter(l => l.type === 'fill' && /land/.test(l.id)).map(l => l.id) }).length, pins: m.queryRenderedFeatures({ layers: ['pt-dot', 'pt-area', 'pt-icon'] }).length, dem: !!m.queryTerrainElevation || m.areTilesLoaded() } }); ok(`오프라인 지도 ${r}: 땅 ${q.land}, 핀 ${q.pins}`, q.land > 0 && q.pins > 0)
}
await p.evaluate(() => (location.hash = '#/log')); await p.waitForSelector(`a[href="#/spot/${ID}"]`); ok('저장한 포인트가 목록에 있다', true); await p.click(`a[href="#/spot/${ID}"]`); await p.waitForSelector('.spot h1')
const days = []; for (let i = 0; i < 7; i++) { days.push(await p.evaluate(() => [document.querySelector('#strip').innerText.split('\n').slice(0, 2).join(' '), document.querySelector('#now').innerText.match(/(만조|간조)\s*\d\d:\d\d/g)?.length ?? 0, /국립해양조사원 예측조위/.test(document.querySelector('#now').innerText)])); await p.evaluate(() => { const b = [...document.querySelectorAll('#strip button')].at(-1); b.click() }); await w(200) }
days.forEach(d => console.log('   ', d.join(' | '))); ok('이레치 물때가 날마다 다르게 열린다', new Set(days.map(d => d[0])).size === 7 && days.every(d => d[1] >= 3))
await p.evaluate(() => (location.hash = '#/plan')); await p.waitForSelector('.week button'); await p.waitForSelector('.ch,.stop,.empty'); ok('출조 계획이 열린다', true)
await p.evaluate(() => (location.hash = '#/guide')); await p.waitForSelector('.plates img'); await w(400); ok('도감 그림이 열린다', await p.evaluate(() => [...document.querySelectorAll('.plates img')].slice(0, 2).every(i => i.naturalWidth > 0)))
ok(`화면 오류 ${E.length}건 ${E.slice(0, 2).join(' | ')}`, !E.length); await Promise.race([b.close(), new Promise(r => setTimeout(r, 4000))]); process.exit()
