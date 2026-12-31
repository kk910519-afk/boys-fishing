// 원본(공공데이터 파일)과 조사 자료를 앱이 읽는 정적 파일로 만든다. node scripts/build-static.mjs
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { regionOf, warningAreas, REGIONS } from '../src/lib/regions.ts'
import { distKm, ringDistKm } from '../src/lib/geo.ts'
import { parseOfficialPhases } from '../src/lib/phase.ts'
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
const SPECIES = [['gamseong', /감성돔/], ['bengeo', /벵에돔/], ['chamdom', /참돔/], ['doldom', /돌돔/]]
export const parseMethods = s => s.split('▶').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean).map(x => { const [f, m = ''] = x.split(/\s*-\s*/); return { fish: f.trim(), methods: m.split('/').map(y => y.trim()).filter(Boolean) } })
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
  const prot = JSON.parse(fs.readFileSync(at('data/static/protected.json')))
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
      fish: parseMethods(r['낚시방법대상내용']), species: SPECIES.filter(([, re]) => re.test(r['낚시방법대상내용'])).map(x => x[0]),
      face: g.faceConf >= 0.25 ? g.face : null, open: g.open, station: s.code, stationKm: +sd.toFixed(1), datum: { cm: +b.diff.toFixed(1), name: `${b.name} ${b.no}`, km: +bd.toFixed(1) },
      ban: ban.filter(z => z.rings.some(q => ringDistKm(p, q) < 0.1)).map(z => z.id), ...(prot[id] ? { isl: { name: prot[id].isl, type: prot[id].type } } : {}),
    })
  }
  const count = (a, f) => a.reduce((o, x) => { const k = f(x); o[k] = (o[k] ?? 0) + 1; return o }, {})
  const report = { source: '해양수산부 공동활용체계 갯바위낚시포인트 (공공데이터포털 15148580)', asOf: '2022-12-31', total: rows.length, loaded: points.length, excluded: excluded.length, reasons: count(excluded, e => e.reason), byRegion: count(points, p => p.region ?? '그 외'), movedToShore: { count: moved.length, max: Math.max(...moved) }, list: excluded }
  fs.mkdirSync(at('public/data'), { recursive: true })
  const w = (n, o) => fs.writeFileSync(at('public/data', n), JSON.stringify(o)), used = new Set(points.map(p => p.station))
  w('points.json', points); w('stations.json', st.filter(s => used.has(s.code))); w('ban.json', ban); w('import-report.json', report)
  for (const r of [...REGIONS.map(x => x.id), 'korea']) fs.copyFileSync(at(`data/static/coast-${r}.json`), at(`public/data/coast-${r}.json`))
  const spots = [], extra = fs.existsSync(at('data/curated/extra.json')) ? JSON.parse(fs.readFileSync(at('data/curated/extra.json'))) : []
  for (const r of REGIONS) {
    const f = at(`data/curated/${r.id}.json`); if (!fs.existsSync(f)) continue
    for (const c of [...JSON.parse(fs.readFileSync(f)), ...extra.filter(x => x.region === r.id).map(x => ({ ...x, extra: true }))]) {
      const p = points.find(x => x.id === String(c.officialId)); if (!p) throw new Error(`${r.id} ${c.officialId} 적재 목록에 없음`)
      if (p.region !== r.id) throw new Error(`${c.officialId} 지역 불일치 ${p.region}`)
      spots.push({ ...c, officialId: String(c.officialId), region: r.id, ...warningAreas(r.id, p.lat, p.lon) })
    }
  }
  w('spots.json', spots)
  fs.copyFileSync(at('data/curated/guide.json'), at('public/data/guide.json'))
  const regs = JSON.parse(fs.readFileSync(at('data/curated/regs.json')))
  // 절대보전·준보전 무인도서 위의 포인트는 법으로 낚시가 금지된다. 해수부 목록(2,904곳)과 해안선을 대조해 자동으로 막는다
  for (const p of points) if (p.isl && !regs.closures.some(c => c.pointId === p.id)) { const abs = p.isl.type === '절대보전'; regs.closures.push({ pointId: p.id, text: `${eun(p.isl.name.replace(/\(.*\)/, ''))} ${p.isl.type} 무인도서입니다. ${abs ? '출입과 낚시가 모두' : '낚시가'} 법으로 금지됩니다.`, grade: 'A', sources: [`https://uii.mof.go.kr/UII/mn/map/view.do?uiiIndxNo=${prot[p.id].uii}`, 'https://www.law.go.kr/LSW/lsInfoR.do?lsiSeq=277061&efYd=20251001&chrClsCd=010202'], date: '2026-12-31' }) }
  w('regs.json', regs)
  if (fs.existsSync(at('data/daily/daily.json'))) fs.copyFileSync(at('data/daily/daily.json'), at('public/data/daily.json'))
  return { report, spots: spots.length, ban: ban.length, stations: used.size, points }
}
if (process.argv[1]?.endsWith('build-static.mjs')) {
  const { report: r, spots, ban, stations } = build()
  console.log(`갯바위 원본 ${r.total}건 = 적재 ${r.loaded}건 + 제외 ${r.excluded}건`); console.log('제외 사유', r.reasons)
  for (const e of r.list) console.log(`  ${e.id}번 ${e.admin} ${e.name}: ${e.reason} (${e.detail})`)
  console.log('지역별 적재', r.byRegion); console.log(`해안선 안쪽으로 걸친 ${r.movedToShore.count}건은 가장 가까운 해안선 바로 바깥에 표시(최대 ${r.movedToShore.max}m 이동)`); console.log({ 상세포인트: spots, 금지구역: ban, 조석기준항: stations })
}
