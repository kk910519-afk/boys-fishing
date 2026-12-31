// 서비스워커가 앱과 자료를 받아 둔 뒤 네트워크를 끊고 다시 여는 시험. node scripts/offline.mjs [주소]
import { launch } from './browser.mjs'
import { at } from './build-static.mjs'
const U = process.argv[2] ?? 'http://localhost:4173/', b = await launch(), c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }), p = await c.newPage(), E = []
p.on('pageerror', e => E.push(String(e))); const ok = (n, v) => { console.log(v ? '통과' : '실패', n); if (!v) process.exitCode = 1 }
await p.goto(U + '#/spot/208'); await p.waitForSelector('.spot'); await p.click('#sv'); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(async () => (await caches.keys()).length >= 2 && !!navigator.serviceWorker.controller, null, { timeout: 60000 })
const n = await p.evaluate(async () => { let k = 0; for (const x of await caches.keys()) k += (await (await caches.open(x)).keys()).length; return k }); ok(`캐시에 ${n}개 파일`, n > 20)
const man = await p.evaluate(async () => { const m = await (await fetch('./manifest.webmanifest')).json(); return [m.name, m.display, ...(await Promise.all(m.icons.map(async i => `${i.sizes} ${(await fetch(i.src)).status}`)))] }); ok(`설치 정보 ${man.join(', ')}`, man.slice(2).every(x => x.endsWith('200')))
await c.setOffline(true); await p.goto('about:blank'); await p.goto(U); await p.waitForSelector('.pin,.rg'); ok('오프라인에서 지도가 열린다', true)
const net = await p.evaluate(() => fetch('./no-such-file?' + Math.random()).then(() => false, () => true)); ok('네트워크가 실제로 끊겨 있다', net)
await p.evaluate(() => (location.hash = '#/log')); await p.waitForSelector('.ls a[href="#/spot/208"]'); ok('저장한 포인트가 목록에 있다', true); await p.click('.ls a[href="#/spot/208"]'); await p.waitForSelector('.chart')
const days = []; for (let i = 0; i < 7; i++) { days.push(await p.evaluate(() => [document.querySelector('.dayrow strong').textContent, document.querySelector('#tide .chart svg').getAttribute('aria-label').replace('24시간 조위. ', ''), document.querySelector('#tide > .src').textContent.trim()])); await p.click('[data-d="1"]') }
days.forEach(d => console.log('   ', d.join(' | '))); ok('7일치 물때가 모두 조사원 예측값으로 열린다', days.every(d => /만조|간조/.test(d[1]) && /국립해양조사원 예측조위/.test(d[2])))
await p.evaluate(() => (location.hash = '#/plan')); await p.waitForSelector('.ch,.vd,.empty'); ok('출조 계획이 열린다', true); await p.screenshot({ path: at('.shots/offline.png') })
ok(`화면 오류 ${E.length}건`, !E.length); await b.close()
