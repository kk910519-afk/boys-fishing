// 원본(공공데이터 파일)과 조사 자료를 앱이 읽는 정적 파일로 만든다. node scripts/build-static.mjs
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { regionOf, warningAreas, REGIONS } from '../src/lib/regions.ts'
import { distKm, ringDistKm } from '../src/lib/geo.ts'
import { articlePhases, parseOfficialPhases } from '../src/lib/phase.ts'
import { parseDepthRange } from '../src/lib/datum.ts'
import { eun } from '../src/ui.ts'
import { tm2wgs } from './tm5179.mjs'
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
export const at = (...p) => path.join(ROOT, ...p)
const kr = b => new TextDecoder('euc-kr').decode(b)
export function csv(text) {
  const rows = []; let r = [], c = '', q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { c += '"'; i++ } else q = false } else c += ch }
    else if (ch === '"') q = true
    else if (ch === ',') { r.push(c); c = '' }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; r.push(c); rows.push(r); r = []; c = '' }
    else c += ch
  }
  if (c || r.length) { r.push(c); rows.push(r) }
  const h = rows.shift().map(x => x.trim())
  return rows.filter(x => x.length > 1).map(x => Object.fromEntries(h.map((k, i) => [k, (x[i] ?? '').trim()])))
}
const dms = s => { const m = s.match(/([\d.]+)-([\d.]+)-([\d.]+)/); return m ? +m[1] + m[2] / 60 + m[3] / 3600 : null }
const SPECIES = [['gamseong', /감성돔/], ['bengeo', /[벵뱅][에어]돔/], ['chamdom', /참돔/], ['doldom', /돌돔/]]
export const parseMethods = s => s.split('▶').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean).map(x => { const [f, m = ''] = x.split(/\s*-\s*/); return { fish: f.trim(), methods: m.split('/').map(y => y.trim()).filter(Boolean) } })
/** 공공데이터의 대상어와 조사 자료의 대상어를 합친다. around는 섬 전체나 인근 기록만 있는 어종이다 */
export function speciesOf(raw, t) {
  const here = new Set([...SPECIES.filter(([, re]) => re.test(raw)).map(x => x[0]), ...(t?.here ?? [])]), around = (t?.around ?? []).filter(x => !here.has(x)), all = new Set([...here, ...around])
  return { species: ['gamseong', 'bengeo', 'ginkkori', 'chamdom', 'doldom'].filter(x => all.has(x)), ...(around.length ? { around } : {}) }
}
const host = u => new URL(u).hostname.replace(/^(www|m)\./, '')
/** 기사 항목의 출처 번호를 등급·링크·기준일로 바꾼다. 서로 다른 매체 2곳이면 B, 아니면 C */
export const metaOf = (src, ix) => { const a = [...new Set(ix)].map(i => src[i]).filter(Boolean), h = new Set(a.map(x => host(x.url))); return { grade: h.size > 1 ? 'B' : 'C', sources: a.map(x => x.url), date: a.map(x => x.date).filter(Boolean).sort().at(-1) ?? null } }
const FIELDS = ['bottom', 'footing', 'parking', 'path', 'seat', 'port', 'landing', 'withdraw', 'hazard', 'restriction', 'species', 'season', 'size', 'tide', 'drift', 'depth', 'rig', 'chum', 'headwind', 'feature']
/** 낚시, 출입, 하선을 막는다는 글인가(야영·취사만 막는 글은 아님) */
/** 주변 시설 이름에 섞여 온 '어항' 표기는 싣지 않고 종류로만 부른다(사용자 결정) */
const plain = n => Object.fromEntries(Object.entries(n).map(([k, v]) => [k, v && typeof v === 'object' && /어항/.test(v.name ?? '') ? { ...v, name: '' } : v]))
/** 이 자리의 낮 낚시를 막는 말인가. 야영·야간만 막는 말, 이웃 섬 이야기, 이미 풀린 예전 통제는 상세의 '제한' 칸에만 보인다 */
export const blocks = t => t.replace(/\([^)]*\)/g, '').split(/[.,;/]/).some(c => /(낚시|출입|하선|상륙|접근|진입|입도)[^.]{0,14}(금지|통제|불가|제한|못 ?하|막)/.test(c) && !/야영|야간|밤|이웃|맞은편|앞 섬|적이? 있|고무보트|경우가|가끔|허가됨/.test(c))
/** 원본 한 줄을 싣지 않는 이유. 실으면 null */
export function rejectReason(row, geo, seen) {
  const lat = dms(row['갯바위낚시포인트도분초위도']), lon = dms(row['갯바위낚시포인트경도'])
  if (!geo?.dlat) return ['좌표 해석 불가', '좌표를 풀 수 없거나 6km 안에 해안선이 없음']
  if (lat !== null && Math.abs(lat - geo.lat) > 0.005) return ['좌표끼리 어긋남', `위도 열 ${lat.toFixed(4)}, 공간정보 ${geo.lat.toFixed(4)}`]
  if (lon !== null && Math.abs(lon - geo.lon) > 0.005) return ['좌표끼리 어긋남', `경도 열 ${lon.toFixed(4)}, 공간정보 ${geo.lon.toFixed(4)}`]
  if (geo.inland > 150) return ['육지 안쪽 좌표', `해안선에서 육지 쪽으로 ${geo.inland}m`]
  if (geo.offshore > 1000) return ['해안선에서 1km 넘음', `바다 쪽으로 ${geo.offshore}m, 자리를 특정할 수 없음`]
  const key = [row['포인트지역명'], row['포인트명'], geo.lat.toFixed(4), geo.lon.toFixed(4)].join('|')
  if (seen.has(key)) return ['중복', `${seen.get(key)}번과 이름·좌표 같음`]
  seen.set(key, row['공간정보일련번호'])
  return null
}
function unzip(buf) {
  const out = {}; let e = buf.length - 22
  while (buf.readUInt32LE(e) !== 0x06054b50) e--
  let p = buf.readUInt32LE(e + 16)
  for (let i = buf.readUInt16LE(e + 10); i > 0; i--) {
    const m = buf.readUInt16LE(p + 10), cs = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), o = buf.readUInt32LE(p + 42)
    const ext = buf.subarray(p + 46, p + 46 + nl).toString('latin1').split('.').pop(), s = o + 30 + buf.readUInt16LE(o + 26) + buf.readUInt16LE(o + 28), d = buf.subarray(s, s + cs)
    out[ext] = m === 8 ? zlib.inflateRawSync(d) : d; p += 46 + nl + xl + cl
  }
  return out
}
function banZones() {
  const z = unzip(fs.readFileSync(at('data/raw/낚시금지구역_20250813.zip'))), d = z.dbf, s = z.shp
  const n = d.readUInt32LE(4), hl = d.readUInt16LE(8), rl = d.readUInt16LE(10), F = []
  for (let o = 32; d[o] !== 13; o += 32) F.push([d.subarray(o, o + 11).toString('latin1').split('\0')[0], d[o + 16]])
  const recs = Array.from({ length: n }, (_, i) => { let p = hl + i * rl + 1; const r = {}; for (const [k, l] of F) { r[k] = new TextDecoder('euc-kr').decode(d.subarray(p, p + l)).trim(); p += l } return r })
  const out = []; let o = 100, i = 0
  while (o < s.length) {
    const len = s.readInt32BE(o + 4) * 2, b = o + 8
    if (s.readInt32LE(b) === 5) {
      const np = s.readInt32LE(b + 36), pt = s.readInt32LE(b + 40), parts = Array.from({ length: np }, (_, k) => s.readInt32LE(b + 44 + k * 4)), q = b + 44 + np * 4
      const rings = parts.map((a, k) => { const end = parts[k + 1] ?? pt, st = Math.max(1, Math.floor((end - a) / 400)), r = []; for (let j = a; j < end; j += st) { const [la, lo] = tm2wgs(s.readDoubleLE(q + j * 16), s.readDoubleLE(q + j * 16 + 8)); r.push([+la.toFixed(5), +lo.toFixed(5)]) } return r })
      const r = recs[i]; out.push({ id: r.obj_sn, name: r.korn_nm || r.korn_etc_i || '낚시금지구역', date: r.fbctn_ymd, rings })
    }
    i++; o = b + len
  }
  return out
}
export function build() {
  const shore = JSON.parse(fs.readFileSync(at('data/static/shore.json')))
  const rows = csv(kr(fs.readFileSync(at('data/raw/갯바위낚시포인트_20221231.csv'))))
  const st = csv(kr(fs.readFileSync(at('data/raw/기준항조화상수_20250812.csv')))).map(r => ({ code: r['관측소 코드'], name: r['관측소 명'], lat: +r['위도'], lon: +r['경도'], m2: [+r['M2 진폭'], +r['M2 지각']], s2: [+r['S2 진폭'], +r['S2 지각']], k1: [+r['K1 진폭'], +r['K1 지각']], o1: [+r['O1 진폭'], +r['O1 지각']], msl: +r['평균해수면'] }))
  const bm = csv(kr(fs.readFileSync(at('data/raw/기본수준점_20250805.csv')))).map(r => ({ name: r['명 칭'], no: r['번호'], lat: dms(r['위도(N)']), lon: dms(r['경도(E)']), a: r['기본수준면(DL)상'], b: r['평균해수면(MSL)상'] })).filter(b => b.a && b.b && b.lat && b.lon).map(b => ({ ...b, diff: b.a - b.b })).filter(b => b.diff > 0 && b.diff < 600)
  const prot = JSON.parse(fs.readFileSync(at('data/static/protected.json'))), targets = JSON.parse(fs.readFileSync(at('data/curated/targets.json')))
  const ban = banZones(), excluded = [], points = [], seen = new Map(), moved = []
  for (const r of rows) {
    const id = r['공간정보일련번호'], g = shore[id], why = rejectReason(r, g, seen)
    if (why) { excluded.push({ id, area: r['포인트지역명'], name: r['포인트명'], admin: r['행정구역명'], reason: why[0], detail: why[1] }); continue }
    const p = [g.dlat, g.dlon], near = a => a.map(x => [distKm(p, [x.lat, x.lon]), x]).sort((x, y) => x[0] - y[0])[0]
    const [sd, s] = near(st), [bd, b] = near(bm)
    if (g.inland) moved.push(g.inland)
    points.push({
      id, area: r['포인트지역명'], name: r['포인트명'].replace(/\s+/g, ' '), region: regionOf(r['행정구역명'], r['포인트지역명']), admin: r['행정구역명'], lat: g.dlat, lon: g.dlon, moved: g.inland ? Math.round(distKm(p, [g.lat, g.lon]) * 1000) : 0, offshore: g.offshore,
      depth: parseDepthRange(r['수심범위내용']), depthRaw: r['수심범위내용'], bottom: r['주원료내용'], tideRaw: r['조수물때내용'], phases: parseOfficialPhases(r['조수물때내용']),
      fish: parseMethods(r['낚시방법대상내용']), ...speciesOf(r['낚시방법대상내용'], targets[id]),
      face: g.faceConf >= 0.25 ? g.face : null, open: g.open, station: s.code, stationKm: +sd.toFixed(1), datum: { cm: +b.diff.toFixed(1), name: `${b.name} ${b.no}`, km: +bd.toFixed(1) },
      ban: ban.filter(z => z.rings.some(q => ringDistKm(p, q) < 0.1)).map(z => z.id), ...(prot[id] ? { isl: { name: prot[id].isl, type: prot[id].type } } : {}),
    })
  }
  // 기사에서 뽑아 원문과 대조한 자리(data/curated/points-<지역>.json)를 더한다
  const official = points.slice(), detail = {}, D = (r, id) => ((detail[r] ??= {})[id] ??= { id, matchNote: '', open: [], fields: {}, seats: [], rec: [] }), ORDER = ['gamseong', 'bengeo', 'ginkkori', 'chamdom', 'doldom']
  const near1 = (p, a) => a.map(x => [distKm(p, [x.lat, x.lon]), x]).sort((x, y) => x[0] - y[0])[0]
  const closed = []
  for (const p of points) if (p.region) { const d = D(p.region, p.id); d.open = p.open; delete p.open; Object.assign(p, { pos: 'official', access: 'unknown', n: 0 }) } else { delete p.open; Object.assign(p, { pos: 'official', access: 'unknown', n: 0 }) }
  let art = 0
  for (const r of REGIONS) {
    const f = at(`data/curated/points-${r.id}.json`); if (!fs.existsSync(f)) continue
    const j = JSON.parse(fs.readFileSync(f)), mid = [(r.bbox[0] + r.bbox[2]) / 2, (r.bbox[1] + r.bbox[3]) / 2]
    for (const [id, near] of Object.entries(j.infra)) if (detail[r.id]?.[id]) detail[r.id][id].near = plain(near)
    for (const q of j.points) {
      art++
      let p = points.find(x => x.id === q.id)
      const rec = q.species.map(x => ({ id: x.id, months: x.months ?? [], text: x.text ?? '', ...metaOf(q.sources, x.s) })), F = Object.fromEntries(Object.entries(q.fields).filter(([k]) => FIELDS.includes(k)).map(([k, v]) => [k, { value: v.v, ...metaOf(q.sources, v.s) }]))
      if (!p) {
        const c = q.lat == null ? mid : [q.lat, q.lon], [sd, s] = near1(c, st), [bd, b] = near1(c, bm), ph = F.tide ? articlePhases(F.tide.value) : []
        p = { id: q.id, area: q.area, name: q.name, region: r.id, admin: '', lat: c[0], lon: c[1], moved: 0, offshore: 0, pos: q.pos, access: q.access, depth: null, depthRaw: '', bottom: '', tideRaw: '', phases: ph, ...(ph.length ? { phaseSrc: 'article' } : {}), fish: [], species: [], face: q.face ?? null, station: s.code, stationKm: +sd.toFixed(1), datum: { cm: +b.diff.toFixed(1), name: `${b.name} ${b.no}`, km: +bd.toFixed(1) }, ban: /exact|side/.test(q.pos) ? ban.filter(z => z.rings.some(g => ringDistKm(c, g) < 0.1)).map(z => z.id) : [], ...(q.isl ? { isl: { name: q.isl.name, type: q.isl.type, sure: q.isl.sure }, uii: q.isl.uii } : {}), n: 0 }
        points.push(p)
      } else if (q.access !== 'unknown') p.access = q.access
      if (q.name !== p.name && p.pos === 'official' && !p.raw) { p.raw = p.name; p.name = q.name }
      const al = [...new Set([...(p.alias ?? []), ...q.aliases])].filter(x => x && x !== p.name); if (al.length) p.alias = al
      p.species = ORDER.filter(x => p.species.includes(x) || rec.some(y => y.id === x)); if (q.lure) p.lure = true
      const d = D(r.id, p.id); Object.assign(d, { fields: { ...F, ...Object.fromEntries(Object.entries(d.fields).filter(([, v]) => v)) }, rec: [...d.rec, ...rec], seats: [...d.seats, ...q.seats.map(({ s, ...x }) => ({ ...Object.fromEntries(Object.entries(x).filter(([, v]) => v)), ...metaOf(q.sources, s) }))] })
      if (q.open) d.open = q.open; if (q.near) d.near = plain(q.near); if (q.address) d.address = q.address; if (q.others) d.others = q.others; if (q.ref) d.ref = q.ref; if (q.why) d.matchNote = q.why
      if (F.restriction && blocks(F.restriction.value)) closed.push({ pointId: p.id, partial: true, text: `${/^\d{4}년/.test(F.restriction.value) ? '' : `${F.restriction.date ? F.restriction.date.replace('-', '년 ').replace(/ 0?/, ' ') + '월' : '예전'} 기사: `}${F.restriction.value.replace(/[.\s]*$/, '.')} 지금도 그런지 확인하기 전에는 가지 마세요.`, grade: F.restriction.grade, sources: F.restriction.sources, date: F.restriction.date })
    }
  }
  const count = (a, f) => a.reduce((o, x) => { const k = f(x); o[k] = (o[k] ?? 0) + 1; return o }, {})
  const report = { source: '해양수산부 공동활용체계 갯바위낚시포인트 (공공데이터포털 15148580)', asOf: '2022-12-31', total: rows.length, loaded: official.length, excluded: excluded.length, reasons: count(excluded, e => e.reason), byRegion: count(official, p => p.region ?? '그 외'), movedToShore: { count: moved.length, max: Math.max(...moved) }, list: excluded }
  fs.mkdirSync(at('public/data'), { recursive: true })
  const w = (n, o) => fs.writeFileSync(at('public/data', n), JSON.stringify(o)), used = new Set(points.map(p => p.station))
  for (const f of fs.readdirSync(at('public/data'))) if (/^(coast-|spots)/.test(f)) fs.rmSync(at('public/data', f))
  fs.mkdirSync(at('public/data/geo'), { recursive: true }); for (const f of fs.readdirSync(at('data/static/geo'))) { const a = at('data/static/geo', f), b = at('public/data/geo', f); if (!fs.existsSync(b) || fs.statSync(b).size !== fs.statSync(a).size || fs.statSync(b).mtimeMs < fs.statSync(a).mtimeMs) fs.copyFileSync(a, b) }
  // 손으로 확인한 41곳. 같은 칸이 있으면 이쪽을 앞세운다
  const extra = fs.existsSync(at('data/curated/extra.json')) ? JSON.parse(fs.readFileSync(at('data/curated/extra.json'))) : []
  let curated = 0
  for (const r of REGIONS) {
    const f = at(`data/curated/${r.id}.json`); if (!fs.existsSync(f)) continue
    for (const c of [...JSON.parse(fs.readFileSync(f)), ...extra.filter(x => x.region === r.id)]) {
      const p = points.find(x => x.id === String(c.officialId)); if (!p) throw new Error(`${r.id} ${c.officialId} 적재 목록에 없음`)
      if (p.region !== r.id) throw new Error(`${c.officialId} 지역 불일치 ${p.region}`)
      const al = [...new Set([...(p.alias ?? []), ...(p.raw ? [p.name] : []), ...c.aliases])].filter(x => x !== c.displayName); if (c.displayName !== (p.raw ?? p.name)) p.raw ??= p.name
      p.name = c.displayName; p.access = c.access; if (al.length) p.alias = al
      const d = D(r.id, p.id); d.curated = true; d.matchNote = c.matchNote; d.fields = { ...d.fields, ...Object.fromEntries(Object.entries(c.fields).filter(([, v]) => v)) }; curated++
    }
  }
  for (const p of points) if (p.region) { const d = detail[p.region][p.id]; p.n = Object.values(d.fields).filter(Boolean).length + d.seats.length + d.rec.length + (p.depth ? 1 : 0) }
  w('points.json', points.filter(p => p.region).map(({ uii, ...p }) => p)); w('etc.json', points.filter(p => !p.region)); fs.copyFileSync(at('data/static/coast-korea.json'), at('public/data/korea.json')); for (const r of REGIONS) w(`detail-${r.id}.json`, detail[r.id] ?? {})
  w('stations.json', st.filter(s => used.has(s.code))); w('ban.json', ban); w('import-report.json', report)
  fs.copyFileSync(at('data/curated/guide.json'), at('public/data/guide.json'))
  const regs = JSON.parse(fs.readFileSync(at('data/curated/regs.json')))
  // 절대보전·준보전 무인도서 위의 포인트는 법으로 낚시가 금지된다. 해수부 목록(2,904곳)과 해안선을 대조해 자동으로 막는다. 기사 자리가 그 섬인지 확실하지 않으면 확인 전 통제로 둔다
  for (const p of points) if (p.isl && !regs.closures.some(c => c.pointId === p.id && !c.partial)) {
    const abs = p.isl.type === '절대보전', nm = p.isl.name.replace(/\(.*\)/, ''), sure = p.isl.sure !== false
    regs.closures.push({ pointId: p.id, ...(sure ? {} : { partial: true }), text: `${eun(nm)} ${p.isl.type} 무인도서입니다. ${abs ? '출입과 낚시가 모두' : '낚시가'} 법으로 금지됩니다.${sure ? '' : ' 이 자리가 그 섬 위인지 기사로 확실하지 않으니 확인하기 전에는 가지 마세요.'}`, grade: 'A', sources: [`https://uii.mof.go.kr/UII/mn/map/view.do?uiiIndxNo=${prot[p.id]?.uii ?? p.uii}`, 'https://www.law.go.kr/LSW/lsInfoR.do?lsiSeq=277061&efYd=20251001&chrClsCd=010202'], date: '2026-12-31' })
  }
  for (const c of closed) if (!regs.closures.some(x => x.pointId === c.pointId)) regs.closures.push(c)
  w('regs.json', regs)
  if (fs.existsSync(at('data/daily/daily.json'))) fs.copyFileSync(at('data/daily/daily.json'), at('public/data/now.json'))
  return { report, curated, articles: art, ban: ban.length, stations: used.size, points, detail }
}
if (process.argv[1]?.endsWith('build-static.mjs')) {
  const { report: r, curated, articles, ban, stations, points } = build()
  console.log(`갯바위 원본 ${r.total}건 = 적재 ${r.loaded}건 + 제외 ${r.excluded}건`); console.log('제외 사유', r.reasons)
  for (const e of r.list) console.log(`  ${e.id}번 ${e.admin} ${e.name}: ${e.reason} (${e.detail})`)
  console.log('지역별 적재', r.byRegion); console.log(`해안선 안쪽으로 걸친 ${r.movedToShore.count}건은 가장 가까운 해안선 바로 바깥에 표시(최대 ${r.movedToShore.max}m 이동)`); console.log({ 손조사: curated, 기사: articles, 금지구역: ban, 조석기준항: stations }); console.log('앱에 싣는 포인트', Object.fromEntries(REGIONS.map(x => [x.name, points.filter(p => p.region === x.id).length])))
}
