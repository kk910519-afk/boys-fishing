import L from 'leaflet'
import { DB, coast, nameOf, point, spotOf } from '../lib/data.ts'
import { decodeRing } from '../lib/geo.ts'
import { REGIONS } from '../lib/regions.ts'
import { dayInfo } from '../lib/day.ts'
import { all, type MySpot } from '../lib/store.ts'
import type { Point } from '../lib/types.ts'
import { $, $$, depthText, esc, hm, icon, nm, toast } from '../ui.ts'
import { ACCESS, S, dateOptions, keep, kindOf, options, speciesOptions, nextWindow, place, verdict, verdictTag } from './common.ts'

/** 상세 해안선을 잘라 붙인 상자(prepare-coast.py의 reg). 이음매에는 선을 긋지 않는다 */
const CUT = [[126.08, 33.08, 127.02, 33.62], [126.15, 33.85, 126.5, 34.06], [130.76, 37.43, 131, 37.58], [127.18, 33.98, 127.95, 34.8], [127.76, 34.62, 128.12, 34.98], [128.42, 34.5, 128.82, 35.08], [124, 33, 132, 38.7]]
let view: { c: L.LatLngExpression; z: number } | null = null
const on = { depth: false, current: true, ban: true }
/** 지금 시각의 조류: 조사원 예보(키 필요)가 있으면 그것, 없으면 전지구 모델 값 */
export function currentAt(p: Point, t: number): { dir: number; ms: number; src: string; ref: boolean } | null {
  const c = DB.daily?.sources.currents?.data, n = c?.near[p.id]
  if (c && n) { const s = c.series[n.code]?.filter(x => Math.abs(x[0] - t) <= 36e5).sort((a, b) => Math.abs(a[0] - t) - Math.abs(b[0] - t))[0]; if (s && s[1] !== null) return { dir: s[1], ms: s[2] / 100, src: `국립해양조사원 조류예보, ${c.stations[n.code].name} ${n.km}km${n.km > 5 ? ', 참고용' : ''}`, ref: n.km > 5 } }
  const m = DB.daily?.sources.marine?.data, a = m?.at[p.id], i = m ? Math.round((t - m.t0) / 36e5) : -1
  return a?.cv?.[i] != null && a.cd?.[i] != null ? { dir: a.cd[i]!, ms: a.cv[i]!, src: '전지구 해양모델(약 8km 격자), 참고용', ref: true } : null
}
/** 상자끼리 겹치지 않게 조금씩 밀어낸다 */
export function spread(q: { x: number; y: number }[], w: number, h: number, lim?: { x0: number; x1: number; y0: number; y1: number }) {
  for (let n = 0, moved = true; moved && n < 200; n++) {
    moved = false
    for (let i = 0; i < q.length; i++) for (let j = i + 1; j < q.length; j++) {
      const dx = q[j].x - q[i].x, dy = q[j].y - q[i].y, ox = w - Math.abs(dx), oy = h - Math.abs(dy); if (ox <= 0.5 || oy <= 0.5) continue
      moved = true; const kx = ox / w <= oy / h, s = (kx ? dx : dy) < 0 ? -1 : 1, m = (kx ? ox : oy) / 2 + 0.3
      if (kx) { q[i].x -= s * m; q[j].x += s * m } else { q[i].y -= s * m; q[j].y += s * m }
    }
    if (lim) for (const p of q) { p.x = Math.min(lim.x1, Math.max(lim.x0, p.x)); p.y = Math.min(lim.y1, Math.max(lim.y0, p.y)) }
  }
  return q
}
export async function mapView(app: HTMLElement) {
  app.innerHTML = `<div id="map" aria-label="포인트 지도"></div>
  <div class="layers"><button class="ib" id="lay" aria-expanded="false">${icon('layers')}<small>표시</small></button><div class="laybox" hidden>
    <label><input type="checkbox" data-l="depth" ${on.depth ? 'checked' : ''}>수심</label><label><input type="checkbox" data-l="current" ${on.current ? 'checked' : ''}>조류 화살표</label><label><input type="checkbox" data-l="ban" ${on.ban ? 'checked' : ''}>금지구역</label>
    <p class="key"><i class="mk hi"></i>좋음·무난 <i class="mk md"></i>까다로움 <i class="mk lo"></i>권하지 않음<br><i class="mk ban"></i>출조 금지 <i class="mk unknown"></i>판단 보류<br><i class="dot"></i>기본 정보만 있는 곳</p><p class="note" id="laynote"></p></div></div>
  <section class="pick" hidden aria-live="polite"></section>
  <form class="filters" aria-label="지도 필터"><select name="region" aria-label="지역">${options([['', '지역 전체'], ...REGIONS.map(r => [r.id, r.name] as [string, string])], S.region)}</select><select name="species" aria-label="어종">${speciesOptions(S.species)}</select><select name="date" aria-label="날짜">${dateOptions(S.date)}</select><select name="access" aria-label="도보 또는 도선">${options([['', '도보·도선'], ['walk', '도보'], ['boat', '도선']], S.access)}</select></form>`
  const map = L.map($('#map')!, { zoomControl: false, zoomSnap: 0.25, attributionControl: false, minZoom: 6, maxZoom: 17, maxBounds: [[31, 122], [41, 134]], preferCanvas: true })
  L.control.attribution({ prefix: false, position: 'topleft' }).addAttribution('해안선 © OpenStreetMap').addTo(map)
  const land = L.layerGroup().addTo(map), zones = L.layerGroup().addTo(map), base = L.layerGroup().addTo(map), info = L.layerGroup().addTo(map), pins = L.layerGroup().addTo(map), canvas = L.canvas({ padding: 0.3 })
  const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim()
  const go = () => { const r = REGIONS.find(x => x.id === S.region); if (r) map.fitBounds([[r.bbox[0], r.bbox[1]], [r.bbox[2], r.bbox[3]]], { padding: [10, 10], animate: false }); else map.fitBounds([[33.0, 126], [37.75, 131.1]], { animate: false }) }
  if (view) map.setView(view.c, view.z); else go()
  const drawn = new Set<string>()
  const drawLand = async (id: string) => { if (drawn.has(id)) return; drawn.add(id); const c = css('--land'), e = css('--coast'); for (const a of await coast(id)) { const r = decodeRing(a); L.polygon(r, { renderer: canvas, stroke: true, weight: 1.5, color: c, fillColor: c, fillOpacity: 1, interactive: false }).addTo(land); const seg: [number, number][][] = [[]], joint: [number, number][][] = []; r.forEach((q, i) => { seg.at(-1)!.push(q); const n = r[i + 1]; if (n && CUT.some(([w, s, x, y]) => [w, x].some(k => Math.abs(q[1] - k) < 6e-5 && Math.abs(n[1] - k) < 6e-5) || [s, y].some(k => Math.abs(q[0] - k) < 6e-5 && Math.abs(n[0] - k) < 6e-5))) { seg.push([]); joint.push([q, n]) } }); L.polyline(joint, { renderer: canvas, weight: 5, color: c, smoothFactor: 0, interactive: false }).addTo(land); L.polyline(seg.filter(x => x.length > 1), { renderer: canvas, weight: 1, color: e, interactive: false }).addTo(land) } }
  const lands = () => Promise.all(['korea', ...REGIONS.map(r => r.id)].map(drawLand)).then(() => { base.eachLayer(l => (l as L.CircleMarker).bringToFront()) })
  const passes = (p: Point) => { const a = spotOf(p.id)?.access; return (!S.region || p.region === S.region) && (!S.species || p.species.includes(S.species)) && (!S.access || a === S.access || a === 'both') }
  let sel: string | null = null
  const box = $('.pick', app)!
  const open = (p: Point) => {
    sel = p.id; const s = spotOf(p.id), d = dayInfo(p, S.date), v = verdict(p, S.date, S.species, d), w = nextWindow(d)
    box.hidden = false
    box.innerHTML = `<div class="ph"><h2>${nm(nameOf(p))}</h2>${verdictTag(v)}<button class="x" aria-label="닫기">닫기</button></div>
      <p class="where">${esc(place(p))}${s ? `, ${ACCESS[s.access]}` : ''}</p>
      <p>${esc(v.reasons[0]?.text ?? '')}</p>
      <dl class="mini"><div><dt>고·저조</dt><dd>${d.ex.map(x => `${x.type === 'high' ? '고' : '저'} ${hm(x.t)}`).join(', ')}</dd></div>${v.kind !== 'ban' && w ? `<div><dt>추천 시간</dt><dd>${hm(w.from)}~${hm(w.to)}</dd></div>` : ''}<div><dt>원본 수심</dt><dd>${esc(depthText(p.depthRaw))}, 바닥 ${esc(p.bottom)}</dd></div>${s ? '' : `<div><dt>어종</dt><dd>${p.fish.map(f => esc(`${f.fish}(${f.methods.join('·')})`)).join(', ')}</dd></div>`}</dl>
      ${s ? `<a class="btn main" href="#/spot/${p.id}">자세히 보기</a>` : '<p class="src">상세 지역이 아니거나 조사하지 않은 자리입니다. 공공데이터 기본 정보(2022-12-31 기준)만 있습니다. 진입경로는 현장 확인 필요.</p>'}`
    $('.x', box)!.onclick = () => { box.hidden = true; sel = null; draw() }
    draw()
    map.panInside([p.lat, p.lon], { paddingTopLeft: [30, 70], paddingBottomRight: [30, box.offsetHeight + 20], animate: false })
  }
  /** 겹친 표시를 옮겼을 때 제자리를 가리키는 선과 점 */
  const leash = (a: L.Point, b: { x: number; y: number }, min: number) => {
    if (Math.hypot(a.x - b.x, a.y - b.y) < min) return
    const p = map.containerPointToLatLng(a), o = { renderer: canvas, interactive: false, color: '#fff' }
    L.polyline([p, map.containerPointToLatLng([b.x, b.y])], { ...o, weight: 2 }).addTo(zones); L.circleMarker(p, { ...o, radius: 3, weight: 1, fillColor: '#ff5a1f', fillOpacity: 1 }).addTo(zones)
  }
  const draw = () => {
    base.clearLayers(); pins.clearLayers(); info.clearLayers(); zones.clearLayers()
    const z = map.getZoom(), pale = css('--dot'), red = css('--ban')
    if (on.ban) for (const b of DB.ban) L.polygon(b.rings, { renderer: canvas, color: red, weight: 2, dashArray: '6 4', fillColor: red, fillOpacity: 0.28 }).bindTooltip(`${b.name}, 낚시 금지`).addTo(zones)
    for (const p of DB.points) {
      if (spotOf(p.id) || !passes(p) || (S.access && !spotOf(p.id))) continue
      const no = p.ban.length || DB.regs.closures.some(c => c.pointId === p.id && !c.partial)
      L.circleMarker([p.lat, p.lon], { renderer: canvas, radius: z < 9 ? 2.5 : z < 11 ? 4 : 6, weight: sel === p.id ? 3 : 1, color: '#08283b', fillColor: no ? red : pale, fillOpacity: 1, bubblingMouseEvents: false }).on('click', () => open(p)).addTo(base)
      if (on.depth && z >= 12 && map.getBounds().contains([p.lat, p.lon])) L.marker([p.lat, p.lon], { interactive: false, icon: L.divIcon({ className: 'dl', html: esc(depthText(p.depthRaw)), iconSize: [70, 14], iconAnchor: [35, -8] }) }).addTo(info)
    }
    const at0 = (p: { lat: number; lon: number }) => map.latLngToContainerPoint([p.lat, p.lon]), sz = map.getSize()
    // 멀리서는 지역 이름표 하나로 묶는다. 누르면 그 지역으로 들어간다
    if (z < 9) {
      const L0 = REGIONS.map(r => ({ r, l: DB.spots.filter(s => s.region === r.id && passes(point(s.officialId)!)).map(s => verdict(point(s.officialId)!)) })).filter(x => x.l.length)
      const c = L0.map(({ r }) => at0({ lat: (r.bbox[0] + r.bbox[2]) / 2, lon: (r.bbox[1] + r.bbox[3]) / 2 })), q = spread(c.map(p => ({ x: p.x, y: p.y })), 96, 44, { x0: 52, x1: sz.x - 52, y0: 44, y1: sz.y - 30 })
      L0.forEach(({ r, l }, i) => {
        const go1 = l.filter(v => v.kind !== 'ban').length, best = l.reduce((a, v) => ((v.score ?? -1) > (a.score ?? -1) ? v : a), l.find(v => v.kind !== 'ban') ?? l[0]), to = map.containerPointToLatLng([q[i].x, q[i].y])
        leash(c[i], q[i], 24)
        L.marker(to, { title: r.name, icon: L.divIcon({ className: '', html: `<span class="rg ${kindOf(best)}">${r.name} <b>${go1 ? best.score ?? '?' : '금지'}</b></span>`, iconSize: [84, 34], iconAnchor: [42, 17] }) }).on('click', () => { S.region = r.id; keep(); $<HTMLSelectElement>('[name=region]', app)!.value = r.id; go(); draw() }).addTo(pins)
      })
    } else {
      const l = DB.spots.map(s => ({ s, p: point(s.officialId)! })).filter(x => passes(x.p)), c = l.map(x => at0(x.p)), q = spread(c.map(p => ({ x: p.x, y: p.y })), 40, 46)
      // 이름은 핀이나 다른 이름과 겹치지 않을 때만 쓴다
      const boxes = q.map(o => [o.x - 19, o.y - 42, o.x + 19, o.y + 6])
      l.forEach(({ s, p }, i) => {
        const v = verdict(p), k = kindOf(v), n = s.displayName.replace(/\(.*\)/, '').trim(), w = [...n].length * 13 + 6, y = q[i].y, b = z < 10.5 ? undefined : [[q[i].x + 21, y - 38, q[i].x + 23 + w, y - 12], [q[i].x - 23 - w, y - 38, q[i].x - 21, y - 12]].find(b => b[0] > 2 && b[2] < sz.x - 2 && !boxes.some(o => o[0] < b[2] && o[2] > b[0] && o[1] < b[3] && o[3] > b[1]))
        if (b) boxes.push(b)
        const to = map.containerPointToLatLng([q[i].x, q[i].y]); leash(c[i], q[i], 5)
        L.marker(to, { keyboard: true, title: `${s.displayName}, ${v.label}`, zIndexOffset: sel === p.id ? 1000 : 0, icon: L.divIcon({ className: '', html: `<span class="pin ${k} ${sel === p.id ? 'sel' : ''}"><i>${v.kind === 'score' ? v.score : v.kind === 'ban' ? '금지' : '?'}</i>${b ? `<em${b[0] < q[i].x ? ' class="l"' : ''}>${esc(n)}</em>` : ''}</span>`, iconSize: [34, 44], iconAnchor: [17, 40] }) }).on('click', () => open(p)).addTo(pins)
        if (on.depth && z >= 10) L.marker(to, { interactive: false, icon: L.divIcon({ className: 'dl', html: esc(depthText(p.depthRaw)), iconSize: [70, 14], iconAnchor: [35, -6] }) }).addTo(info)
        if (on.current && z >= 10) { const f = currentAt(p, Date.now()); if (f && f.ms > 0.02) { const a = ((p.face ?? 0) * Math.PI) / 180, u = map.containerPointToLatLng([q[i].x + Math.sin(a) * 40, q[i].y - Math.cos(a) * 40]); L.marker(u, { interactive: false, icon: L.divIcon({ className: 'cur' + (f.ref ? ' ref' : ''), html: `<svg viewBox="-20 -20 40 40" style="transform:rotate(${f.dir}deg)"><path d="M0 ${8 + Math.min(8, f.ms * 14)}V-14M-6 -7L0 -15L6 -7"/></svg>`, iconSize: [40, 40], iconAnchor: [20, 20] }) }).addTo(info) } }
      })
    }
    void all<MySpot>('spots').then(a => a.forEach(m => L.marker([m.lat, m.lon], { title: m.name, icon: L.divIcon({ className: '', html: `<span class="pin mine"><i>내</i>${z >= 10 ? `<em>${esc(m.name)}</em>` : ''}</span>`, iconSize: [34, 44], iconAnchor: [17, 40] }) }).bindTooltip(esc(m.memo || m.name)).addTo(pins)))
    const c = DB.daily?.sources.currents?.data
    $('#laynote', app)!.textContent = `조류 화살표는 지금 시각 기준이고 확대하면 보입니다. ${c ? '국립해양조사원 예보이며 5km를 넘으면 점선(참고용)입니다.' : '조사원 조류예보가 없어 약 8km 격자 모델 값을 점선(참고용)으로 그립니다.'} 수심은 공공데이터 원본 범위입니다.`
  }
  const f = $<HTMLFormElement>('.filters', app)!
  f.onchange = e => { const t = e.target as HTMLSelectElement; (S as unknown as Record<string, string>)[t.name] = t.value; keep(); if (t.name === 'region') { box.hidden = true; sel = null; go() } draw(); if (sel && !box.hidden) open(point(sel)!); if (!DB.points.some(passes)) toast('조건에 맞는 포인트가 없습니다') }
  const lb = $('.laybox', app)!, lay = $('#lay', app)!
  lay.onclick = () => { lb.hidden = !lb.hidden; lay.setAttribute('aria-expanded', String(!lb.hidden)) }
  $$<HTMLInputElement>('[data-l]', app).forEach(i => (i.onchange = () => { on[i.dataset.l as keyof typeof on] = i.checked; draw() }))
  map.on('zoomend', draw); map.on('moveend', () => { view = { c: map.getCenter(), z: map.getZoom() }; if (on.depth) draw() }); map.on('click', () => { if (!lb.hidden) lay.click() })
  const re = () => { land.clearLayers(); drawn.clear(); void lands().then(draw) }
  addEventListener('bf:theme', re); await lands(); draw()
  return () => { removeEventListener('bf:theme', re); map.remove() }
}
