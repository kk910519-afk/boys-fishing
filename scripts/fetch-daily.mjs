// 매일 자료를 받아 data/daily/daily.json을 만든다. 실패한 항목은 이전 자료와 기준 시각을 그대로 둔다.
// 키는 환경변수 DATA_GO_KR_KEY(또는 .env)에서만 읽고, 결과 파일과 로그에 절대 쓰지 않는다.
import fs from 'node:fs'
import { at } from './build-static.mjs'
import { parseWarningText, warningsFromHtml } from '../src/lib/warnings.ts'
import { DIR16, distKm } from '../src/lib/geo.ts'
import { kstYmd } from '../src/lib/tide.ts'
import { REGIONS } from '../src/lib/regions.ts'

if (fs.existsSync(at('.env'))) for (const l of fs.readFileSync(at('.env'), 'utf8').split(/\r?\n/)) { const m = l.match(/^([A-Z_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim() }
const KEY = process.env.DATA_GO_KR_KEY || ''
export const hide = s => { let t = String(s); for (const k of new Set([KEY, encodeURIComponent(KEY)])) if (k.length > 5) t = t.split(k).join('***'); return t.replace(/serviceKey=[^&\s"']+/gi, 'serviceKey=***') }
const WEB = 'https://www.weather.go.kr/w'
const sleep = ms => new Promise(r => setTimeout(r, ms))
/** 해양수산부 무인도서종합정보(robots 전체 허용)의 공개 조회 */
async function uii(ep, body) { for (let i = 1; ; i++) { try { const r = await fetch(`https://uii.mof.go.kr/UII/mn/map/${ep}.do`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; boys-fishing-daily)' }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) }); const j = await r.json(); if (!j.success) throw new Error(j.message ?? `HTTP ${r.status}`); return j } catch (e) { if (i >= 3) throw e; await sleep(1500 * i) } } }
export const parseTidePoint = j => j.predictions.map(p => [Date.parse(kst(p.predictionDateTime)), +p.tideLevelCm]).filter(x => Number.isFinite(x[0]) && Number.isFinite(x[1]))
export const parseIndexLayer = j => j.list.flatMap(p => (p.details ?? []).map(d => ({ place: p.name, lat: +p.lat, lon: +p.lot, date: d.date, half: d.period, fish: d.fishName, index: d.grade, cur: d.maxCrsp === '' ? null : [+d.minCrsp, +d.maxCrsp], wt: d.maxWtem === '' ? null : [+d.minWtem, +d.maxWtem] })))
async function get(url, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; boys-fishing-daily)' }, signal: AbortSignal.timeout(30000) })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return await r.text()
    } catch (e) { if (i >= tries) throw new Error(hide(`${e.message} ${url}`)); await sleep(2000 * i) }
  }
}
export function apiItems(text) {
  let j; try { j = JSON.parse(text) } catch { throw new Error('JSON이 아닌 응답: ' + hide(text.slice(0, 120))) }
  const bad = j.OpenAPI_ServiceResponse?.cmmMsgHeader; if (bad) throw new Error('인증 오류: ' + (bad.returnAuthMsg || bad.errMsg))
  const r = j.response ?? j, code = String(r.header?.resultCode ?? ''); if (/^0?3$/.test(code)) return []
  if (!/^0*$/.test(code)) throw new Error(`API 오류 ${code} ${r.header?.resultMsg ?? ''}`)
  const it = r.body?.items?.item ?? r.body?.items ?? []; return Array.isArray(it) ? it : [it]
}
const api = async (p, q) => apiItems(await get(`https://apis.data.go.kr/${p}?serviceKey=${encodeURIComponent(decodeURIComponent(KEY))}&${new URLSearchParams(q)}`))
const kst = s => `${s.replace(' ', 'T').slice(0, 16)}:00+09:00`

const text = h => h.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
const range = s => { const n = (s.match(/\d+(?:\.\d+)?/g) ?? []).map(Number); return n.length ? [Math.min(...n), Math.max(...n)] : null }
/** 기상청 해상 단기예보 표 */
export function parseSea(html, today) {
  const h = html.replace(/<!--(?!\s*\n\s*\$)[\s\S]*?-->/g, ''), zone = h.match(/\[([^\]]+)\]/)?.[1] ?? null
  const iss = html.match(/(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\.\([^)]*\)\s*(\d{1,2}):(\d{2})/), rows = []
  let date = null, sky = []
  for (const tr of (h.match(/<tbody[\s\S]*?<\/tbody>/)?.[0] ?? '').match(/<tr[\s\S]*?<\/tr>/g) ?? []) {
    let td = tr.match(/<td[\s\S]*?<\/td>/g) ?? []
    const d = text(td[0] ?? '').match(/(\d{1,2})일/)
    if (d) { for (let k = 0; k < 40; k++) { const y = kstYmd(Date.parse(today + 'T12:00:00+09:00') + k * 864e5); if (+y.slice(8) === +d[1]) { date = y; break } } sky = [...td[0].matchAll(/title="([^"]+)"/g)].map(m => m[1]); td = td.slice(1) }
    const c = td.map(text); if (c.length < 4 || !date) continue
    rows.push({ date, half: c[0], sky: sky.length > 1 ? sky[c[0] === '오후' ? 1 : 0] : sky[0] ?? '', wind: c[1], ws: range(c[2]), wave: range(c[3]) })
  }
  if (!zone || !rows.length) throw new Error('바다예보 표를 읽지 못함')
  return { zone, issued: iss ? `${iss[1]}-${iss[2].padStart(2, '0')}-${iss[3].padStart(2, '0')}T${iss[4].padStart(2, '0')}:${iss[5]}:00+09:00` : null, rows }
}
/** 기상청 주변 기상실황(부이) 표: 지점명 → 관측 */
export function parseBuoys(html) {
  const out = [], h = html.replace(/<!--[\s\S]*?-->/g, ''), tm = h.match(/(\d{4})\.(\d{1,2})\.(\d{1,2})\([^)]*\)\s*(\d{1,2}):(\d{2})/)
  const time = tm ? `${tm[1]}-${tm[2].padStart(2, '0')}-${tm[3].padStart(2, '0')}T${tm[4].padStart(2, '0')}:${tm[5]}:00+09:00` : null
  for (const t of h.match(/<table[\s\S]*?<\/table>/g) ?? []) {
    const head = (t.match(/<th[\s\S]*?<\/th>/g) ?? []).map(x => text(x).replace(/\s*\(.*$/, '').replace(/\s/g, '')); if (!head.includes('수온')) continue
    for (const tr of t.match(/<tr[\s\S]*?<\/tr>/g) ?? []) { const c = (tr.match(/<td[\s\S]*?<\/td>/g) ?? []).map(text); if (c.length < 4) continue; const v = k => { const i = head.indexOf(k), x = i < 0 ? '' : c[i]; return x === '' || x === '-' || !Number.isFinite(+x) ? null : +x }; if (v('수온') !== null || v('유의파고') !== null) out.push({ name: c[0], time, sst: v('수온'), wave: v('유의파고'), waveMax: v('최대파고'), period: v('파주기'), ws: v('풍속'), wd: head.includes('풍향') ? c[head.indexOf('풍향')] : null }) }
  }
  return out
}
const EN16 = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']
export const dirOf = s => { const t = String(s).trim(), i = DIR16.indexOf(t) >= 0 ? DIR16.indexOf(t) : EN16.indexOf(t.toUpperCase()); return i >= 0 ? i * 22.5 : t !== '' && Number.isFinite(+t) ? +t : null }
export const parseTideHL = items => items.map(i => ({ t: Date.parse(kst(i.predcDt)), h: +i.predcTdlvVl, type: [1, 3].includes(+i.extrSe) ? 'high' : 'low' })).filter(x => Number.isFinite(x.t) && Number.isFinite(x.h)).sort((a, b) => a.t - b.t)
export const parseCurrent = items => items.map(i => ({ t: Date.parse(kst(i.predcDt)), dir: dirOf(i.crdir), cms: +i.crsp })).filter(x => Number.isFinite(x.t) && Number.isFinite(x.cms))

/** 가진 1시간 값과 새로 받은 하루치가 같은지. 시각은 1분, 높이는 0.5cm까지 같다고 본다 */
export const sameTide = (o, v, i) => Math.abs(v[0][0] - (o.t0 + i * 36e5)) <= 6e4 && v.every((x, k) => o.h[i + k] === undefined || Math.abs(x[1] - o.h[i + k]) <= 0.5)
/** 포인트가 있는 바다 격자(1/12도, 약 8km)와 그 이웃 칸. 모든 자리가 값을 갖고 지도에 해류를 그릴 수 있다 */
export function cellsOf(points) {
  const K = 12, m = new Map()
  for (const p of points) if (p.region && p.pos !== 'none') { const i = Math.floor(p.lat * K), j = Math.floor(p.lon * K); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) m.set(`${i + a},${j + b}`, [(i + a + .5) / K, (j + b + .5) / K]) }
  return [...m.values()]
}
async function main() {
  const now = new Date(), today = kstYmd(+now), OUT = at('data/daily/daily.json')
  const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT)) : { sources: {} }, S = {}
  const run = async (id, meta, fn) => {
    try { const data = await fn(); S[id] = { ...meta, ok: true, fetchedAt: new Date().toISOString(), data }; console.log(`받음   ${id}`) }
    catch (e) { const p = prev.sources[id]; S[id] = { ...meta, ...(p?.data ? { source: p.source, url: p.url, grade: p.grade } : {}), ok: false, error: hide(e.message).slice(0, 200), failedAt: new Date().toISOString(), fetchedAt: p?.fetchedAt ?? null, data: p?.data ?? null }; console.log(`실패   ${id}: ${S[id].error} → ${p?.data ? '이전 자료 유지 ' + p.fetchedAt : '자료 없음'}`) }
  }
  const need = () => { if (!KEY) throw new Error('공공데이터포털 인증키가 등록되지 않음') }
  await run('warnings', { source: '기상청 기상특보 발효현황', url: `${WEB}/special-report/overall.do`, grade: 'A' }, async () => {
    if (KEY) try {
      const it = (await api('1360000/WthrWrnInfoService/getPwnStatus', { pageNo: 1, numOfRows: 10, dataType: 'JSON' }))[0]
      if (it?.t6) { const f = s => { const x = String(s ?? ''); return x.length >= 12 ? `${x.slice(0, 4)}-${x.slice(4, 6)}-${x.slice(6, 8)}T${x.slice(8, 10)}:${x.slice(10, 12)}:00+09:00` : null }; const items = parseWarningText(it.t6); if (items.length || /없\s*음/.test(it.t6)) return { announced: f(it.tmFc), effective: f(it.tmEf), items, preliminary: String(it.t7 ?? '').split('\n').map(x => x.trim()).filter(x => x && !/없\s*음/.test(x)) } }
    } catch (e) { console.log('특보 API 실패, 날씨누리로 대체:', hide(e.message)) }
    const w = warningsFromHtml(await get(`${WEB}/wnuri-fct2021/weather/warning.do`)); if (!w) throw new Error('특보 문구를 해석하지 못함'); return w
  })
  const SEA = { jeju: ['12B30000', '12B30100', ''], chuja: ['12B10000', '12B10200', ''], ulleung: ['12C20000', '12C20200', ''], yeosu: ['12B10000', '12B10100', ''], namhae: ['12B20000', '12B20100', '12B20101'], geoje: ['12B20000', '12B20100', '12B20104'] }
  const EXPECT = { jeju: '제주도앞바다', chuja: '남해서부서쪽먼바다', ulleung: '동해중부안쪽먼바다', yeosu: '남해서부앞바다', namhae: '경남서부남해앞바다', geoje: '거제시동부앞바다' }
  await run('sea', { source: '기상청 해상 단기예보', url: `${WEB}/forecast/ocean/short-term.do`, grade: 'A' }, async () => {
    const o = {}; for (const [k, [a, b, c]] of Object.entries(SEA)) { const r = parseSea(await get(`${WEB}/wnuri-sfct/today/short-term.do?topArea=${a}&midArea=${b}&btmArea=${c}&unit=m/s`), today); if (r.zone !== EXPECT[k]) throw new Error(`${k} 예보 구역이 ${r.zone}로 바뀜`); o[k] = r } return o
  })
  await run('buoys', { source: '기상청 해양기상부이 관측', url: `${WEB}/ocean/we-fax/we-fax01.do`, grade: 'A' }, async () => {
    const m = new Map(); for (const [a, b] of [['12B10000', '12B10200'], ['12B20000', '12B20100'], ['12B30000', '12B30100'], ['12C20000', '12C20200']]) for (const x of parseBuoys(await get(`${WEB}/wnuri-sfct/today/near-obs.do?topArea=${a}&midArea=${b}`))) if (!m.has(x.name)) m.set(x.name, x)
    if (!m.size) throw new Error('부이 관측값 없음'); return [...m.values()]
  })
  const points = JSON.parse(fs.readFileSync(at('public/data/points.json'))), cells = cellsOf(points)
  await run('marine', { source: 'Open-Meteo 해양·기상 모델(CC BY 4.0)', url: 'https://open-meteo.com/en/docs/marine-weather-api', grade: 'C' }, async () => {
    const pick = a => a.filter((_, i) => i % 3 === 0), r1 = a => pick(a).map(x => x === null ? null : Math.round(x * 10) / 10), r0 = a => pick(a).map(x => x === null ? null : Math.round(x)), out = []; let t0 = 0
    for (let k = 0; k < cells.length; k += 60) {
      const L = cells.slice(k, k + 60), q = `latitude=${L.map(p => p[0].toFixed(3))}&longitude=${L.map(p => p[1].toFixed(3))}&timezone=Asia%2FSeoul&forecast_days=7&cell_selection=sea`
      const [w, s] = (await Promise.all([get(`https://api.open-meteo.com/v1/forecast?${q}&hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m&wind_speed_unit=ms`), get(`https://marine-api.open-meteo.com/v1/marine?${q}&hourly=wave_height,swell_wave_height,swell_wave_period,swell_wave_direction,sea_surface_temperature,ocean_current_velocity,ocean_current_direction`)])).map(JSON.parse)
      t0 = Date.parse(w[0].hourly.time[0] + ':00+09:00')
      L.forEach((p, i) => { const a = w[i].hourly, b = s[i].hourly; if (!b.wave_height.some(x => x !== null)) return; out.push({ lat: +p[0].toFixed(3), lon: +p[1].toFixed(3), ws: r1(a.wind_speed_10m), wd: r0(a.wind_direction_10m), gust: r1(a.wind_gusts_10m), wave: r1(b.wave_height), swell: r1(b.swell_wave_height), period: r1(b.swell_wave_period), sdir: r0(b.swell_wave_direction), sst: r1(b.sea_surface_temperature), cv: b.ocean_current_velocity.slice(0, 96).map(x => x === null ? null : Math.round(x / 3.6 * 100) / 100), cd: b.ocean_current_direction.slice(0, 96) }) })
      await sleep(400)
    }
    if (!out.length) throw new Error('해양모델 값 없음'); console.log(`       바다 격자 ${out.length}/${cells.length}칸`); return { t0, stepH: 3, cells: out }
  })
  await run('tidePoint', { source: '국립해양조사원 예측조위(해양수산부 무인도서종합정보 공개 화면)', url: 'https://uii.mof.go.kr/UII/mn/map/view.do', grade: 'A' }, async () => {
    const near = JSON.parse(fs.readFileSync(at('data/static/tide-points.json'))), old = prev.sources.tidePoint?.data?.series ?? {}, series = {}, t0 = Date.parse(today + 'T00:00:00+09:00') - 864e5, N = 10, miss = [], changed = [], until = Date.now() + 8 * 6e4; let asked = 0
    for (const u of new Set(Object.values(near).map(x => x.uii))) {
      let o = old[u]; const name = Object.values(near).find(x => x.uii === u).name
      // 조사원 쪽 기준항이나 보정값이 바뀌는 일이 있다. 새 날짜를 받는 날(하루 한 번)에는 내일 값도 다시 받아, 가진 값과 다르면 모두 새로 받는다
      if (o && Date.now() < until && (t0 - o.t0) / 36e5 + N * 24 - 1 > o.h.length) try {
        const a = t0 + 2 * 864e5, v = parseTidePoint(await uii('tidePrediction', { uiiIndxNo: String(u), reqDate: kstYmd(a).replace(/-/g, '') })), i = Math.round((v[0][0] - o.t0) / 36e5); asked++; await sleep(500)
        if (v.length === 24 && !sameTide(o, v, i)) { changed.push(`${u} ${name}`); o = null }
      } catch { /* 확인하지 못하면 가진 값을 쓴다 */ }
      const h = []; let base = o?.base ?? '', off = o ? ((o.t0 % 36e5) + 36e5 + 18e5) % 36e5 - 18e5 : 0
      for (let d = 0; d < N; d++) {
        const a = t0 + d * 864e5, k = o ? (a + off - o.t0) / 3600e3 : -1
        if (k >= 0 && k + 24 <= (o?.h.length ?? 0)) { h.push(...o.h.slice(k, k + 24)); continue }
        // 한 지점, 하루가 실패해도 받은 날까지만 쓰고 나머지 지점은 계속한다
        try {
          if (Date.now() > until) throw new Error('8분을 넘겨 멈춤') // 조사원 응답이 느린 날 배포 전체가 멈추지 않게 한다
          const j = await uii('tidePrediction', { uiiIndxNo: String(u), reqDate: kstYmd(a).replace(/-/g, '') }), v = parseTidePoint(j)
          off = v[0]?.[0] - a // 지점마다 조시(몇 분)만큼 밀린 1시간 간격이다
          if (v.length !== 24 || !(Math.abs(off) <= 18e5) || v[23][0] - v[0][0] !== 23 * 36e5) throw new Error('형식이 바뀜')
          base = j.baseStationName; h.push(...v.map(x => x[1])); asked++; await sleep(500)
        } catch (e) { miss.push(`${u} ${kstYmd(a)} ${e.message}`); break }
      }
      if (h.length < 48) continue
      series[u] = { name, base, t0: t0 + off, h }
    }
    console.log(`       예측조위 ${Object.keys(series).length}지점, 새로 받은 날 ${asked}${changed.length ? `, 조사원 값이 바뀐 지점 ${changed.join(' / ')}` : ''}${miss.length ? `, 받지 못함 ${miss.join(' / ')}` : ''}`); if (!Object.keys(series).length) throw new Error(miss[0]); return { series, near }
  })
  // 아래는 인증키가 있어야 받는다(바다낚시지수는 없으면 공개 화면 값으로 대신한다)
  const st = [...new Set(points.map(p => p.station))], days = n => Array.from({ length: n }, (_, i) => kstYmd(+now + i * 864e5).replace(/-/g, ''))
  await run('tides', { source: '국립해양조사원 조석예보(고·저조) 15156018', url: 'https://www.data.go.kr/data/15156018/openapi.do', grade: 'A' }, async () => {
    need(); const o = {}; for (const c of st) { const m = new Map(); for (const d of days(10)) for (const x of parseTideHL(await api('1192136/tideFcstHghLw/GetTideFcstHghLwApiService', { pageNo: 1, numOfRows: 50, type: 'json', obsCode: c, reqDate: d }))) m.set(x.t, x); if (m.size) o[c] = [...m.values()].sort((a, b) => a.t - b.t) } if (!Object.keys(o).length) throw new Error('고·저조 값 없음'); return o
  })
  await run('tideSeries', { source: '국립해양조사원 조석예보(시계열) 15156022', url: 'https://www.data.go.kr/data/15156022/openapi.do', grade: 'A' }, async () => {
    need(); const o = {}; for (const c of st) { const a = []; for (const d of days(3)) for (const x of await api('1192136/tideFcstTime/GetTideFcstTimeApiService', { pageNo: 1, numOfRows: 300, type: 'json', obsCode: c, reqDate: d, min: 30 })) a.push([Date.parse(kst(x.predcDt)), +x.tdlvHgt]); if (a.length) o[c] = a } if (!Object.keys(o).length) throw new Error('조위 시계열 없음'); return o
  })
  await run('currents', { source: '국립해양조사원 조류예보(시계열) 15156024', url: 'https://www.data.go.kr/data/15156024/openapi.do', grade: 'A' }, async () => {
    need(); const cache = prev.sources.currents?.data?.stations ?? {}, list = JSON.parse(fs.readFileSync(at('data/static/current-stations.json'))), stations = { ...cache }, q = (c, d) => api('1192136/crntFcstTime/GetCrntFcstTimeApiService', { pageNo: 1, numOfRows: 300, type: 'json', obsCode: c, reqDate: d, min: 60 })
    for (const s of list) if (!stations[s.code]) { const it = (await q(s.code, days(1)[0]))[0]; if (it) stations[s.code] = { name: it.obsvtrNm ?? s.name, lat: +it.lat, lon: +it.lot } }
    const series = {}, near = {}, need1 = new Set()
    for (const p of points) { const [d, c] = Object.entries(stations).map(([c, s]) => [distKm([p.lat, p.lon], [s.lat, s.lon]), c]).sort((a, b) => a[0] - b[0])[0] ?? []; if (c && d < 15) { near[p.id] = { code: c, km: +d.toFixed(1) }; need1.add(c) } }
    for (const c of need1) { series[c] = []; for (const d2 of days(3)) series[c].push(...parseCurrent(await q(c, d2)).map(x => [x.t, x.dir, x.cms])) }
    if (!Object.keys(series).length) throw new Error('조류 값 없음'); return { stations, series, near }
  })
  await run('depth', { source: '국립해양조사원 수심 150m 격자 15142498(평균해면 기준)', url: 'https://www.data.go.kr/data/15142498/openapi.do', grade: 'A' }, async () => {
    need(); const o = { ...(prev.sources.depth?.data ?? {}) }
    let n = 0; for (const p of points.filter(p => /official|exact|side/.test(p.pos))) { if (o[p.id]) continue; if (++n > 400) break; // 하루 호출 한도를 넘지 않게 나눠 받는다(한 번 받으면 바뀌지 않는다)
      const it = await api('1192136/waterDepth/GetWaterDepthApiService', { type: 'json', ymin: p.lat - 0.004, ymax: p.lat + 0.004, xmin: p.lon - 0.005, xmax: p.lon + 0.005, pageNo: 1, numOfRows: 300 }); const g = it.map(i => ({ m: Math.abs(+i.dpwt), lat: +i.lat, lon: +i.lot })).filter(x => x.m > 0).map(x => ({ ...x, km: distKm([p.lat, p.lon], [x.lat, x.lon]) })).sort((a, b) => a.km - b.km); if (g[0]) o[p.id] = { near: { ...g[0], km: +g[0].km.toFixed(2) }, grid: g.slice(0, 25).map(x => [x.lat, x.lon, x.m]) } }
    if (!Object.keys(o).length) throw new Error('수심 값 없음'); return o
  })
  await run('fishingIndex', { source: '국립해양조사원 바다낚시지수(갯바위) 15142486', url: 'https://www.data.go.kr/data/15142486/openapi.do', grade: 'A' }, async () => {
    if (!KEY) { const a = []; for (const d of [0, 1, 2]) { a.push(...parseIndexLayer(await uii('marineForecastLayer', { type: 'FISHING', mode: 'ROCK', date: kstYmd(+now + d * 864e5) }))); await sleep(500) } if (!a.length) throw new Error('낚시지수 없음'); return a }
    const a = []; for (let pg = 1; pg < 20; pg++) { const it = await api('1192136/fcstFishingv2/GetFcstFishingApiServicev2', { type: 'json', gubun: '갯바위', pageNo: pg, numOfRows: 300 }); a.push(...it.map(i => ({ place: i.seafsPstnNm, lat: +i.lat, lon: +i.lot, date: i.predcYmd, half: i.predcNoonSeCd, fish: i.seafsTgfshNm, index: i.totalIndex, cur: i.maxCrsp == null ? null : [+i.minCrsp, +i.maxCrsp], wt: i.maxWtem == null ? null : [+i.minWtem, +i.maxWtem] }))); if (it.length < 300) break } if (!a.length) throw new Error('낚시지수 없음'); return a
  })
  const out = { generatedAt: now.toISOString(), sources: S }, s = JSON.stringify(out)
  if (KEY && (s.includes(KEY) || s.includes(encodeURIComponent(KEY)))) throw new Error('결과에 키가 섞여 저장하지 않음')
  fs.mkdirSync(at('data/daily'), { recursive: true }); fs.writeFileSync(OUT, s); fs.copyFileSync(OUT, at('public/data/now.json'))
  const ok = Object.values(S).filter(x => x.ok).length; console.log(`\n${today} 갱신: ${ok}/${Object.keys(S).length} 성공, ${(s.length / 1024).toFixed(0)}KB`)
}
if (process.argv[1]?.endsWith('fetch-daily.mjs')) await main()
