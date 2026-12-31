// 390px 화면을 낮과 밤으로 열어 겹침·잘림·대비·작은 단추·깨진 글자·콘솔 오류를 센다.
// node scripts/shots.mjs [주소] [저장 폴더]     화면별 점검과 사진
// node scripts/shots.mjs [주소] sweep 0/3       포인트 상세를 모두 열어 본다(셋으로 나눈 것 가운데 첫째)
import fs from 'node:fs'
import path from 'node:path'
import { launch, quiet } from './browser.mjs'
import { at } from './build-static.mjs'
const U = process.argv[2] ?? 'http://localhost:4173/', SWEEP = process.argv[3] === 'sweep' ? process.argv[4].split('/').map(Number) : null, OUT = SWEEP ? '' : process.argv[3] ?? at('.shots'); if (OUT) fs.mkdirSync(OUT, { recursive: true })
const pts = JSON.parse(fs.readFileSync(at('public/data/points.json')))
/** 잘림: 가로로 넘친 요소, 안에서 잘린 글자. 겹침: 고정된 막대끼리 포개짐, 글자 상자끼리 포개짐 */
export const audit = () => {
  const bad = [], vw = innerWidth, vis = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none' && e.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true }) }
  if (document.documentElement.scrollWidth > vw + 1) bad.push(`가로 넘침 ${document.documentElement.scrollWidth}`)
  const app = document.querySelector('#app'); if (app.scrollWidth > app.clientWidth + 1) bad.push(`본문 가로 넘침 ${app.scrollWidth}`)
  const T = [...document.querySelectorAll('body *')].filter(e => !e.closest('#stage,.chips,.secnav,.wc,.week,svg,.vh,.boot,[hidden],script,style,option,datalist') && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && vis(e) && !(e.closest('details:not([open])') && !e.closest('summary')))
  for (const e of T) { const r = e.getBoundingClientRect(), c = getComputedStyle(e); if (r.right > vw + 1 || r.left < -1) bad.push(`화면 밖 ${e.className || e.tagName}: ${e.textContent.trim().slice(0, 24)}`); if (c.overflow !== 'visible' && e.scrollWidth > e.clientWidth + 1 && !/SELECT|INPUT/.test(e.tagName)) bad.push(`잘림 ${e.className || e.tagName}: ${e.textContent.trim().slice(0, 24)}`) }
  const box = e => { const g = document.createRange(); g.selectNodeContents(e); return [...g.getClientRects()].filter(r => r.width > 1 && r.height > 1) }
  const L = T.filter(e => !T.some(o => o !== e && e.contains(o))).map(e => [e, box(e)])
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < Math.min(L.length, i + 14); j++) { if (L[i][0].closest('#tabs,#strip,.fbar,.mtop,.tools,.stat,.sheet,.secnav,.toast') !== L[j][0].closest('#tabs,#strip,.fbar,.mtop,.tools,.stat,.sheet,.secnav,.toast')) continue; for (const a of L[i][1]) for (const b of L[j][1]) { const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (w > 2 && h > 6) { bad.push(`겹침 "${L[i][0].textContent.trim().slice(0, 14)}" / "${L[j][0].textContent.trim().slice(0, 14)}"`); break } } }
  for (const s of document.querySelectorAll('#app svg:not(.ic):not(.wappen)')) { if (s.closest('#stage,.chips') || !s.checkVisibility() || getComputedStyle(s).overflow === 'visible') continue; const t = [...s.querySelectorAll('text')].map(x => [x.textContent, x.getBoundingClientRect()]).filter(x => x[1].width), R = s.getBoundingClientRect(); t.forEach(([n, a], i) => { if (a.left < R.left - 1 || a.right > R.right + 1 || a.top < R.top - 1 || a.bottom > R.bottom + 1) bad.push(`그림 글자 잘림 ${n}`); t.slice(i + 1).forEach(([m, b]) => { const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (w > 2 && h > 3) bad.push(`그림 글자 겹침 ${n}/${m}`) }) }) }
  if (/undefined|NaN|\[object/.test(document.body.innerText)) bad.push('깨진 글자 ' + document.body.innerText.match(/.{0,20}(undefined|NaN|\[object).{0,10}/)?.[0])
  for (const e of document.querySelectorAll('#app button,#app a.btn,#app select,#app input:not([type=checkbox]):not([hidden]),#tabs a,#strip button')) { if (!vis(e) || e.closest('#stage,.grab')) continue; const r = e.getBoundingClientRect(); if (e.closest('details:not([open])')) continue; if (r.height < 40) bad.push(`작은 누름 ${Math.round(r.width)}x${Math.round(r.height)} ${e.textContent.trim().slice(0, 12)}`) }
  // 대비
  const lum = c => { const [r, g, b] = c.map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }, rgb = s => { const n = (s.match(/[\d.]+/g) ?? []).map(Number); return s.startsWith('color(srgb') ? [...n.slice(0, 3).map(x => x * 255), ...n.slice(3)] : n }
  const seen = new Set(); for (const e of T) { let b = e, bg; while (b) { if (getComputedStyle(b).backgroundImage !== 'none') break; const c = rgb(getComputedStyle(b).backgroundColor); if (c.length && (c[3] === undefined || c[3] > 0.6)) { bg = c; break } b = b.parentElement } if (!bg ) continue; if (e.matches(':disabled') || e.closest('.st-sea,.wc,.col')) continue; const f = rgb(getComputedStyle(e).color), a = lum(f), z = lum(bg), k = (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05); if (k < 4.5) { const n = `대비 ${k.toFixed(1)} ${e.className || e.tagName}`; if (!seen.has(n)) { seen.add(n); bad.push(n + ': ' + e.textContent.trim().slice(0, 16)) } } }
  return bad
}
const open = async (b, mode, w = 390) => { const c = await b.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: SWEEP ? 1 : 2, hasTouch: true, isMobile: true, reducedMotion: 'reduce', locale: 'ko-KR', timezoneId: 'Asia/Seoul' }); await quiet(c); await c.addInitScript(m => localStorage.setItem('bf.theme', m), mode); const p = await c.newPage(), E = []; p.on('console', m => { if (/error|warning/.test(m.type()) && !/GPU stall|GL Driver/.test(m.text())) E.push(m.text().slice(0, 200)) }); p.on('pageerror', e => E.push(String(e))); p.on('response', r => { if (r.status() >= 400) E.push(`${r.status()} ${r.url()}`) }); await p.goto(U + '#/map'); await p.waitForSelector('.shh h2'); await p.evaluate(() => document.fonts.ready); return { c, p, E } }
const b = await launch(); let total = 0, errs = 0, seen = 0
const end = async msg => { console.log(msg); process.exitCode = total + errs ? 1 : 0; await Promise.race([b.close(), new Promise(r => setTimeout(r, 4000))]); process.exit() }
if (SWEEP) {
  const { p, E } = await open(b, SWEEP[0] % 2 ? 'night' : 'day', SWEEP[0] === 2 ? 360 : 390), L = pts.filter((_, i) => i % SWEEP[1] === SWEEP[0]); await p.addScriptTag({ content: `window.audit=${audit}` }); const kinds = {}
  for (const q of L) {
    const bad = await p.evaluate(async id => { location.hash = '#/spot/' + encodeURIComponent(id); const w = ms => new Promise(r => setTimeout(r, ms)); for (let i = 0; i < 150 && !(document.querySelector('.spot h1')?.closest('#app') && document.querySelector('#how')?.children.length && window.__id !== document.querySelector('#app')); i++) await w(8); window.__id = document.querySelector('#app'); await w(12); return document.querySelector('.spot h1') ? window.audit() : ['상세가 열리지 않음'] }, q.id); seen++; total += bad.length
    for (const x of bad) { const k = x.replace(/[:"].*/, ''); (kinds[k] ??= []).push(`${q.id}: ${x}`) }
  }
  errs = E.length; for (const [k, v] of Object.entries(kinds)) console.log(k, v.length, '예)', v.slice(0, 3).join(' | ')); await end(`상세 ${seen}곳: 문제 ${total}건, 콘솔 오류 ${errs}건 ${E.slice(0, 3).join(' | ')}`)
}
const pick = f => pts.find(f)?.id, SP = [...new Set([[...pts].filter(p => p.pos === 'official').sort((a, b) => b.n - a.n)[0].id, 'jeju-gapa-neopgae', pick(p => p.pos === 'none'), pick(p => !p.species.length), pick(p => p.isl && p.isl.sure !== false)])]
for (const mode of ['day', 'night']) {
  const { c, p, E } = await open(b, mode), check = async (n, full = false) => { await p.waitForTimeout(350); const bad = await p.evaluate(audit); total += bad.length; seen++; if (bad.length) console.log(mode, n, bad.slice(0, 10).join(' | ')); await p.screenshot({ path: path.join(OUT, `${mode}-${n}.png`) }); if (full) { await p.evaluate(() => { document.querySelectorAll('details').forEach(d => { d.open = true }) }); const q = await p.evaluate(audit); total += q.length; if (q.length) console.log(mode, n, '펼침', q.slice(0, 10).join(' | ')) } }
  await p.waitForTimeout(1500); await check('map'); for (const r of ['chuja', 'ulleung', 'yeosu', 'namhae', 'geoje', '']) { await p.click(`.rg [data-r="${r}"]`); await p.waitForTimeout(500); await check('map-' + (r || 'all')) }
  await p.click('.rg [data-r="jeju"]'); await p.click('#tg'); await check('map-list'); await p.fill('.find input', '관탈'); await check('map-search'); await p.fill('.find input', 'ㅁㄴㅇ'); await check('map-empty'); await p.click('#clr'); await p.click('.logo'); await check('status'); await p.goto(U + '#/plan')
  for (const id of SP) { await p.goto(U + '#/spot/' + encodeURIComponent(id)); await p.waitForSelector('.spot'); await check('spot-' + id, true) }
  await p.goto(U + '#/plan'); await p.waitForSelector('.week'); await check('plan'); for (const i of [2, 4]) { await p.locator('.week [data-d]').nth(i).click(); await check('plan-' + i, true) }
  await p.goto(U + '#/guide'); await p.waitForSelector('.plates'); await check('guide', true); for (const s of ['gamseong', 'bengeo', 'ginkkori', 'chamdom', 'doldom']) { await p.click(`.chips [data-k=${s}]`); await check('guide-' + s, true) }
  await p.goto(U + '#/log'); await p.waitForSelector('#new'); await check('log'); await p.click('#new'); await check('log-new'); errs += E.length; if (E.length) console.log(mode, '콘솔', E.slice(0, 5).join(' | ')); await c.close()
}
await end(`화면 ${seen}개: 겹침·잘림·대비·누름·깨진 글자 문제 ${total}건, 콘솔 오류 ${errs}건`)
