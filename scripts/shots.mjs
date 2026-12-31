// 390px 화면을 주간·야간으로 찍고 겹침·잘림·콘솔 오류를 센다. node scripts/shots.mjs [주소] [저장 폴더]
import fs from 'node:fs'
import path from 'node:path'
import { launch } from './browser.mjs'
import { at } from './build-static.mjs'
const URL0 = process.argv[2] ?? 'http://localhost:4173/', OUT = process.argv[3] ?? at('.shots'); fs.mkdirSync(OUT, { recursive: true })
const spots = JSON.parse(fs.readFileSync(at('public/data/spots.json'))), ids = process.env.ALL ? spots.map(s => s.officialId) : ['208', '549', '310']
const PAGES = [['map', '#/map'], ...ids.map(i => [`spot-${i}`, `#/spot/${i}`]), ['plan', '#/plan'], ['guide', '#/guide'], ['log', '#/log']]
/** 잘림: 가로로 넘친 요소, 안에서 잘린 글자. 겹침: 고정된 막대끼리 포개짐, 글자 상자끼리 포개짐 */
export const audit = () => {
  const bad = [], vw = innerWidth, vis = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none' }
  if (document.documentElement.scrollWidth > vw + 1) bad.push(`가로 넘침 ${document.documentElement.scrollWidth}`)
  const app = document.querySelector('#app'); if (app.scrollWidth > app.clientWidth + 1) bad.push(`본문 가로 넘침 ${app.scrollWidth}`)
  const T = [...document.querySelectorAll('body *')].filter(e => !e.closest('#map,.secnav,svg,[hidden],script,style,option,datalist') && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && vis(e) && !(e.closest('details:not([open])') && !e.closest('summary')))
  for (const e of T) { const r = e.getBoundingClientRect(), c = getComputedStyle(e); if (r.right > vw + 1 || r.left < -1) bad.push(`화면 밖 ${e.className || e.tagName}: ${e.textContent.trim().slice(0, 24)}`); if (c.overflow !== 'visible' && e.scrollWidth > e.clientWidth + 1 && !/SELECT|INPUT/.test(e.tagName)) bad.push(`잘림 ${e.className || e.tagName}: ${e.textContent.trim().slice(0, 24)}`) }
  const box = e => { const g = document.createRange(); g.selectNodeContents(e); return [...g.getClientRects()].filter(r => r.width > 1 && r.height > 1) }
  const L = T.filter(e => !T.some(o => o !== e && e.contains(o))).map(e => [e, box(e)])
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < Math.min(L.length, i + 14); j++) { if (L[i][0].closest('#top,#tabs,.pick,.filters,.layers') !== L[j][0].closest('#top,#tabs,.pick,.filters,.layers')) continue; for (const a of L[i][1]) for (const b of L[j][1]) { const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (w > 2 && h > 6) { bad.push(`겹침 "${L[i][0].textContent.trim().slice(0, 14)}" / "${L[j][0].textContent.trim().slice(0, 14)}"`); break } } }
  for (const s of document.querySelectorAll('#app svg:not(.ic):not(.wappen)')) { if (s.closest('#map')) continue; const t = [...s.querySelectorAll('text')].map(x => [x.textContent, x.getBoundingClientRect()]).filter(x => x[1].width), R = s.getBoundingClientRect(); t.forEach(([n, a], i) => { if (a.left < R.left - 1 || a.right > R.right + 1 || a.top < R.top - 1 || a.bottom > R.bottom + 1) bad.push(`그림 글자 잘림 ${n}`); t.slice(i + 1).forEach(([m, b]) => { const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (w > 2 && h > 3) bad.push(`그림 글자 겹침 ${n}/${m}`) }) }) }
  const ch = document.querySelector('.chart svg'); if (ch) { const f = ch.querySelector('.fl').getBoundingClientRect(), ln = ch.querySelector('.ln'), N = ln.getTotalLength(), M = ln.getScreenCTM(); const P = [...Array(200).keys()].map(i => ln.getPointAtLength((N * i) / 199).matrixTransform(M)); for (const x of ch.querySelectorAll('.hl')) { const r = x.getBoundingClientRect(); if (Math.min(f.right, r.right) - Math.max(f.left, r.left) > 1 && Math.min(f.bottom, r.bottom) - Math.max(f.top, r.top) > 1) bad.push(`찌가 글자를 가림 ${x.textContent}`); if (P.some(q => q.x > r.left + 1 && q.x < r.right - 1 && q.y > r.top + 2 && q.y < r.bottom - 2)) bad.push(`곡선이 글자를 지남 ${x.textContent}`) } }
  for (const e of document.querySelectorAll('button,a.btn,select,input:not([type=checkbox]):not([hidden]),#tabs a')) { if (!vis(e) || e.closest('.leaflet-control')) continue; const r = e.getBoundingClientRect(); if (e.closest('details:not([open])')) continue; if (r.height < 40) bad.push(`작은 누름 ${Math.round(r.width)}x${Math.round(r.height)} ${e.textContent.trim().slice(0, 12)}`) }
  // 지도 표시: 핀, 지역 이름표, 자리 이름이 서로 겹치지 않아야 한다
  const M = [...document.querySelectorAll('#map .rg,#map .pin:not(.mine) i,#map .pin em')].map(e => [e.textContent.trim(), e.getBoundingClientRect()]).filter(x => x[1].right > 0 && x[1].left < vw)
  M.forEach(([n, a], i) => { if (a.left < -1 || a.right > vw + 1) bad.push(`지도 이름표 잘림 ${n}`); M.slice(i + 1).forEach(([m, b]) => { if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3) bad.push(`지도 표시 겹침 ${n}/${m}`) }) })
  // 대비
  const lum = c => { const [r, g, b] = c.map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }, rgb = s => (s.match(/[\d.]+/g) ?? []).map(Number)
  const seen = new Set(); for (const e of T) { let b = e, bg; while (b) { const c = rgb(getComputedStyle(b).backgroundColor); if (c.length && (c[3] === undefined || c[3] > 0.95) && getComputedStyle(b).backgroundColor !== 'rgba(0, 0, 0, 0)') { bg = c; break } b = b.parentElement } if (!bg || getComputedStyle(e).backgroundColor.startsWith('color(')) continue; if (e.matches(':disabled')) continue; const f = rgb(getComputedStyle(e).color), a = lum(f), z = lum(bg), k = (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05); if (k < 4.5) { const n = `대비 ${k.toFixed(1)} ${e.className || e.tagName}`; if (!seen.has(n)) { seen.add(n); bad.push(n + ': ' + e.textContent.trim().slice(0, 16)) } } }
  return bad
}
const b = await launch(); let total = 0, errs = 0
for (const mode of ['day', 'night']) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: process.env.ALL ? 1 : 2, hasTouch: true, isMobile: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  await c.addInitScript(m => localStorage.setItem('bf.theme', m), mode)
  for (const [n, h] of PAGES) {
    const p = await c.newPage(), E = []; p.on('console', m => { if (/error|warning/.test(m.type())) E.push(m.text()) }); p.on('pageerror', e => E.push(String(e)))
    p.on('response', r => { if (r.status() >= 400) E.push(`${r.status()} ${r.url()}`) })
    await p.goto(URL0 + h); await p.waitForSelector('#app > *:not(.boot)'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(n === 'map' ? 900 : 350)
    const bad = await p.evaluate(audit); total += bad.length; errs += E.length
    if (!process.env.ALL || bad.length || E.length) console.log(mode, n, bad.length ? bad.slice(0, 12).join(' | ') : '문제 없음', E.length ? 'ERR ' + E.slice(0, 3).join(' | ') : '')
    if (!process.env.ALL) {
      await p.screenshot({ path: path.join(OUT, `${mode}-${n}.png`) })
      if (n !== 'map') { const H = await p.evaluate(() => document.querySelector('#app').scrollHeight + 112); await p.setViewportSize({ width: 390, height: Math.min(H, 12000) }); await p.waitForTimeout(150); await p.screenshot({ path: path.join(OUT, `${mode}-${n}-full.png`) }) }
      else { for (const g of ['jeju', 'chuja', 'ulleung', 'yeosu', 'namhae', 'geoje']) { await p.selectOption('.filters [name=region]', g); await p.waitForTimeout(400); const q = await p.evaluate(audit); total += q.length; if (q.length) console.log(mode, 'map-' + g, q.join(' | ')); if (mode === 'day') await p.screenshot({ path: path.join(OUT, `day-map-${g}.png`) }) } await p.screenshot({ path: path.join(OUT, `${mode}-map-geoje.png`) }); await p.locator('.pin').first().click(); await p.waitForTimeout(300); const q = await p.evaluate(audit); total += q.length; if (q.length) console.log(mode, 'map-pick', q.join(' | ')); await p.screenshot({ path: path.join(OUT, `${mode}-map-pick.png`) })
        await p.click('.pick .x'); await p.click('#lay'); await p.check('[data-l=depth]'); await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, `${mode}-map-layers.png`) }); await p.click('#stat'); await p.waitForTimeout(200); const w = await p.evaluate(audit); total += w.length; if (w.length) console.log(mode, 'map-status', w.join(' | ')); await p.screenshot({ path: path.join(OUT, `${mode}-status.png`) }) }
    }
    await p.close()
  }
  await c.close()
}
await b.close(); console.log(`화면 ${PAGES.length * 2}개: 겹침·잘림·대비·누름 문제 ${total}건, 콘솔 오류 ${errs}건`); process.exitCode = total + errs ? 1 : 0
