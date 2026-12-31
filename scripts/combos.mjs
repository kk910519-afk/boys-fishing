// 실제 앱에서 지역 × 어종 × 가는 법 단추를 모두 눌러, 자료에 있는 자리가 목록과 지도에 빠짐없이 나오는지 본다.
// node scripts/combos.mjs [주소] [지역 id,…]   기대값은 앱의 필터를 쓰지 않고 자료 파일에서 따로 센다.
import fs from 'node:fs'
import { launch, quiet } from './browser.mjs'
import { at } from './build-static.mjs'
const U = process.argv[2] ?? 'http://localhost:4173/', R = ['jeju', 'chuja', 'ulleung', 'yeosu', 'namhae', 'geoje'], ONLY = process.argv[3]?.split(',') ?? ['', ...R], SP = ['', 'gamseong', 'bengeo', 'ginkkori', 'chamdom', 'doldom'], AC = ['', 'walk', 'boat']
const J = f => JSON.parse(fs.readFileSync(at('public/data/' + f))), pts = J('points.json'), det = Object.assign({}, ...R.map(r => J(`detail-${r}.json`)))
/** 자료에 그 어종 근거가 하나라도 있으면 나와야 한다: 포인트 어종, 어종별 기록, 공공데이터 대상어 */
const W = { gamseong: /감성돔/, bengeo: /(?<!긴꼬리)벵에돔|뱅[어에]돔/, ginkkori: /긴꼬리/, chamdom: /참돔/, doldom: /돌돔/ }
const has = (p, s) => p.species.includes(s) || det[p.id].rec.some(r => r.id === s) || p.fish.some(f => W[s].test(f.fish))
const want = (r, s, a) => pts.filter(p => (!r || p.region === r) && (!s || has(p, s)) && (!a || p.access === a || p.access === 'both')).map(p => p.id)
const b = await launch(), c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', reducedMotion: 'reduce' }), p = await c.newPage(), E = []; await quiet(c); p.on('pageerror', e => E.push(String(e)))
await p.goto(U + '#/map'); await p.waitForSelector('.shh h2'); await p.waitForFunction(() => window.__map?.isStyleLoaded?.(), null, { timeout: 60000 }).catch(() => {})
await p.evaluate(() => document.querySelector('.grab').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
let n = 0, bad = 0, zero = []; const rows = {}
for (const r of ONLY) for (const s of SP) for (const a of AC) {
  const got = await p.evaluate(async ([r, s, a]) => {
    const $ = q => document.querySelector(q), w = ms => new Promise(x => setTimeout(x, ms)); $(`.rg [data-r="${r}"]`).click(); $(`.sp [data-s="${s}"]`).click()
    let sel = $('#acc'); if (!sel) { $('#clr')?.click(); await w(20); $(`.rg [data-r="${r}"]`).click(); $(`.sp [data-s="${s}"]`).click(); sel = $('#acc') }
    if (sel && sel.value !== a) { sel.value = a; sel.dispatchEvent(new Event('change', { bubbles: true })) }
    const box = $('.shb'), total = +($('.shh h2 em')?.textContent.replace(/\D/g, '') ?? -1); let last = -1, i = 0
    while (document.querySelectorAll('.pl li').length < total && i < 200) { box.scrollTop = box.scrollHeight; await w(16); const k = document.querySelectorAll('.pl li').length; i = k === last ? i + 1 : 0; last = k }
    const F = window.__map?.getSource('pts')?._data, fc = F?.geojson ?? F, pins = (fc?.features ?? []).reduce((m, f) => m + (f.properties.g || 1), 0)
    return { total, ids: [...document.querySelectorAll('.pl li a')].map(x => decodeURIComponent(x.getAttribute('href').split('/').pop())), pins, empty: !!$('.empty') , acc: $('#acc')?.value ?? '' }
  }, [r, s, a])
  const w = want(r, s, a), miss = w.filter(x => !got.ids.includes(x)), extra = got.ids.filter(x => !w.includes(x)), pin = w.filter(x => pts.find(q => q.id === x).pos !== 'none').length; n++
  if (!w.length) zero.push([r || '전체', s, a].join('/'))
  if (miss.length || extra.length || got.total !== w.length || (got.pins && got.pins !== pin)) { bad++; console.log('다름', r || '전체', s || '어종 전체', a || '가는 법 전체', `자료 ${w.length} 화면 ${got.total} 목록 ${got.ids.length} 지도 ${got.pins}/${pin}`, miss.slice(0, 5).join(','), extra.slice(0, 5).join(',')) }
  if (!a) (rows[r || '전체'] ??= []).push(got.total)
}
console.log('지역'.padEnd(8), '전체 감성돔 벵에돔 긴꼬리 참돔 돌돔'); for (const [k, v] of Object.entries(rows)) console.log(k.padEnd(9), v.map(x => String(x).padStart(5)).join(' '))
console.log(`조합 ${n}개: 어긋남 ${bad}개, 화면 오류 ${E.length}건${zero.length ? `, 자료에도 없는 조합 ${zero.length}개(${zero.join(' ')})` : ''}`, E.slice(0, 3).join(' | ')); process.exitCode = bad + E.length ? 1 : 0; await Promise.race([b.close(), new Promise(r => setTimeout(r, 4000))]); process.exit()
