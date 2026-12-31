import { DB, point } from '../lib/data.ts'
import { matches } from '../lib/find.ts'
import { distKm } from '../lib/geo.ts'
import { REGIONS, regionName, type RegionId } from '../lib/regions.ts'
import { all, saved, toggleSaved, type MySpot } from '../lib/store.ts'
import { speciesName, type Point, type SpeciesId } from '../lib/types.ts'
import { dayInfo } from '../lib/day.ts'
import type { Verdict } from '../lib/score.ts'
import { onTime } from '../lib/clock.ts'
import { onData, refresh } from '../lib/live.ts'
import { stormOf, stormText } from '../lib/storm.ts'
import { stage, type Pin } from '../map/stage.ts'
import { stripFor } from '../strip.ts'
import { $, $$, WAPPEN, depthText, dialog, esc, hm, icon, toast } from '../ui.ts'
import { ACCESS, S, dataStatus, fishRow, keep, nextWindow, pinKind, place, regionTabs, reveal, speciesTabs, verdict, verdictTag } from './common.ts'
import { themeButton } from './chrome.ts'

type Sort = 'score' | 'info' | 'near'
/** 화면을 떠났다 와도 그대로인 것 */
const M = { sort: 'score' as Sort, snap: 0, layers: { flow: true, ban: false, tilt: false }, me: null as [number, number] | null, sel: '' as string, group: '' as string, seen: false }
const areaName = (a: Point[]) => { const n = new Map<string, number>(); for (const p of a) n.set(p.area, (n.get(p.area) ?? 0) + 1); return [...n].sort((x, y) => y[1] - x[1])[0][0].replace(/^(남면|남원읍|성산읍|구좌읍|조천읍|한림읍|한경면|대정읍|안덕면|표선면) /, '') }
interface Group { id: string; lat: number; lon: number; a: Point[] }
/** 섬·마을까지만 확인된 자리는 하나로 묶는다. 700m 안의 묶음은 큰 쪽에 합쳐 숫자가 겹치지 않게 한다 */
function groupsOf(list: Point[]): Group[] {
  const g = new Map<string, Group>(); for (const p of list) if (p.pos === 'area') { const id = `${p.region}|${p.lat.toFixed(4)},${p.lon.toFixed(4)}`, x = g.get(id); x ? x.a.push(p) : g.set(id, { id, lat: p.lat, lon: p.lon, a: [p] }) }
  const out: Group[] = []; for (const x of [...g.values()].sort((p, q) => q.a.length - p.a.length)) { const h = out.find(o => distKm([o.lat, o.lon], [x.lat, x.lon]) < 0.7); if (h) h.a.push(...x.a); else out.push(x) } return out
}
const rank = (v: Verdict) => v.score ?? (v.kind === 'ban' ? -2 : -1)
export function pinsOf(list: Point[]): Pin[] {
  const pins: Pin[] = []; for (const p of list) if (p.pos !== 'none' && p.pos !== 'area') { const v = verdict(p); pins.push({ id: p.id, lat: p.lat, lon: p.lon, k: pinKind(v), s: v.score ?? 0, n: p.name, g: 0 }) }
  for (const g of groupsOf(list)) { const v = g.a.map(p => verdict(p)).sort((x, y) => rank(y) - rank(x))[0]; pins.push({ id: g.id, lat: g.lat, lon: g.lon, k: pinKind(v), s: Math.max(0, rank(v)), n: areaName(g.a), g: g.a.length }) }
  return pins
}
/** 물때 띠가 기준으로 삼을 자리 */
const anchor = (list: Point[]) => point(M.sel) ?? list.filter(p => p.pos === 'official').sort((a, b) => b.n - a.n)[0] ?? list[0] ?? DB.points.find(p => p.region === (S.region || 'jeju'))!

export function mapView(app: HTMLElement) {
  app.innerHTML = `<h1 class="vh">갯바위 포인트 지도</h1><div class="mtop"><div class="bar"><button class="logo" aria-label="자료 상태와 도움말">${WAPPEN()}</button><label class="find">${icon('search')}<input type="search" placeholder="포인트 이름 찾기" aria-label="포인트 이름 찾기" value="${esc(S.q)}" enterkeyhint="search" autocomplete="off"></label>${themeButton()}</div>
    <div class="chips rg" role="group" aria-label="지역"></div><div class="chips sp" role="group" aria-label="어종">${speciesTabs(S.species)}</div></div>
    <div class="tools" role="group" aria-label="지도 도구"><button data-t="tilt" aria-pressed="${M.layers.tilt}">${icon('cube')}<span>입체</span></button><button data-t="flow" aria-pressed="${M.layers.flow}">${icon('flow')}<span>해류</span></button><button data-t="ban" aria-pressed="${M.layers.ban}">${icon('ban')}<span>금지</span></button><button data-t="me">${icon('me')}<span>내 위치</span></button></div>
    <button class="stat"></button><section class="sheet" aria-label="포인트 목록"><button class="grab" aria-label="목록 펼치기"><i></i></button><div class="shh"></div><div class="shb"></div></section>`
  stage.show(true); stage.interactive(true); stage.flat()
  const sheet = $('.sheet', app)!, head = $('.shh', app)!, body = $('.shb', app)!, input = $<HTMLInputElement>('.find input', app)!, mtop = $('.mtop', app)!
  let list: Point[] = [], more: IntersectionObserver | null = null

  // 아래 시트: 접힘, 반, 끝까지
  const H = () => app.clientHeight, foot = () => innerHeight - app.clientHeight
  const snaps = () => [16 + head.offsetHeight + (M.sel ? 150 : 0), Math.round(H() * 0.5), H() - mtop.offsetHeight - 8]
  const snap = (i: number, anim = true) => { M.snap = i; sheet.classList.toggle('mv', anim); sheet.style.height = `${snaps()[i]}px`; sheet.dataset.snap = String(i); $('.grab', app)!.setAttribute('aria-label', i ? '목록 접기' : '목록 펼치기'); if (!i) body.scrollTop = 0; const tg = $('#tg', head); if (tg) tg.textContent = i ? '접기' : '목록' }
  const pad = () => ({ top: mtop.offsetHeight + 8, bottom: foot() + (M.snap === 2 ? 90 : snaps()[M.snap]), left: 0, right: 0 })
  let y0 = 0, h0 = 0, drag = false, moved = false
  const down = (e: PointerEvent) => { if ((e.target as Element).closest('select,a,.act,button:not(.grab)')) return; drag = true; moved = false; y0 = e.clientY; h0 = sheet.offsetHeight; sheet.classList.remove('mv'); (e.currentTarget as Element).setPointerCapture(e.pointerId) }
  const move = (e: PointerEvent) => { if (!drag) return; const d = y0 - e.clientY; if (Math.abs(d) > 5) moved = true; sheet.style.height = `${Math.max(60, Math.min(snaps()[2], h0 + d))}px` }
  const up = (e: PointerEvent) => { if (!drag) return; drag = false; if (!moved) return snap(M.snap ? 0 : 1); const h = sheet.offsetHeight, v = y0 - e.clientY, s = snaps(); let i = s.map((x, k) => [Math.abs(x - h), k]).sort((a, b) => a[0] - b[0])[0][1]; if (i === M.snap && Math.abs(v) > 40) i = Math.max(0, Math.min(2, i + Math.sign(v))); snap(i) }
  for (const el of [$('.grab', app)!, head]) { el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up) }
  $('.grab', app)!.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); snap(M.snap ? 0 : 1) } })

  const item = (p: Point) => { const v = verdict(p), d = M.me && p.pos !== 'none' ? `${distKm(M.me, [p.lat, p.lon]).toFixed(1)}km` : ''; return `<li><a href="#/spot/${encodeURIComponent(p.id)}"><b>${esc(p.name)}</b><span class="sub">${[place(p), ACCESS[p.access], p.depthRaw ? depthText(p.depthRaw) : '', d].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('')}</span><span class="fs">${fishRow(p)}${p.pos === 'none' ? '<small>지도 위치 확인 필요</small>' : ''}</span></a>${verdictTag(v)}</li>` }
  const sorted = (a: Point[]) => { const s = (p: Point) => { const v = verdict(p); return v.score ?? (v.kind === 'ban' ? -100 : v.partial - 100) }; return M.sort === 'near' && M.me ? [...a].sort((p, q) => (p.pos === 'none' ? 1e6 : distKm(M.me!, [p.lat, p.lon])) - (q.pos === 'none' ? 1e6 : distKm(M.me!, [q.lat, q.lon]))) : M.sort === 'info' ? [...a].sort((p, q) => q.n - p.n) : [...a].map(p => [s(p), p] as const).sort((p, q) => q[0] - p[0] || q[1].n - p[1].n).map(x => x[1]) }
  const listHtml = (a: Point[], keepN = 1) => {
    more?.disconnect(); let n = 0; body.innerHTML = '<ul class="pl"></ul><div class="end"></div>'; const ul = $('.pl', body)!, add = () => { ul.insertAdjacentHTML('beforeend', a.slice(n, n + 40).map(item).join('')); n += 40; if (n >= a.length) more?.disconnect() }
    // 붙인 뒤에도 끝이 화면 안에 있으면 관찰자가 다시 알리지 않으므로, 붙일 때마다 새로 관찰한다(빠르게 내리면 목록이 중간에 멈추던 원인)
    const end = $('.end', body)!, io = new IntersectionObserver(e => { if (!e.at(-1)!.isIntersecting) return; io.unobserve(end); add(); if (n < a.length) io.observe(end) }, { root: body, rootMargin: '400px' }); more = io; do add(); while (n < Math.min(keepN, a.length)); if (n < a.length) io.observe(end)
  }
  const drawSheet = (keepN = 1) => {
    const p = point(M.sel)
    if (p) {
      const v = verdict(p), d = dayInfo(p, S.date), w = nextWindow(d)
      head.innerHTML = `<div class="ph"><h2>${esc(p.name)}</h2><p>${esc(place(p))}</p></div>${verdictTag(v)}<button class="ib act" id="un" aria-label="고른 자리 닫기">${icon('close')}</button>`
      body.innerHTML = `<div class="pc"><p class="why ${v.reasons[0]?.tone}">${esc(v.reasons[0]?.text ?? '')}</p><dl><div><dt>수심</dt><dd>${p.depthRaw ? esc(depthText(p.depthRaw)) : '상세에서'}</dd></div><div><dt>가는 법</dt><dd>${ACCESS[p.access].replace('가는 법 ', '')}</dd></div><div><dt>${v.kind === 'ban' ? '물때' : '노릴 시간'}</dt><dd>${v.kind === 'ban' ? d.mul ?? '' : w ? `${hm(w.from)}~${hm(w.to)}` : '오늘은 지남'}</dd></div></dl><div class="go"><a class="btn main" href="#/spot/${encodeURIComponent(p.id)}">자세히 보기</a><button class="btn" id="sv" aria-pressed="${saved().includes(p.id)}">${icon(saved().includes(p.id) ? 'starred' : 'star')}${saved().includes(p.id) ? '저장됨' : '저장'}</button></div></div>`
      $('#un', head)!.onclick = () => choose(''); $('#sv', body)!.onclick = () => { toast(toggleSaved(p.id) ? '저장했습니다. 내 기록에서 볼 수 있습니다' : '저장을 풀었습니다'); drawSheet() }
      return
    }
    const g = M.group ? groupsOf(list).find(x => x.id === M.group)?.a : null, a = g?.length ? g : list, off = a.filter(q => q.pos === 'none').length
    const name = g?.length ? areaName(g) : [S.region ? regionName(S.region) : '전 지역', S.species ? speciesName(S.species) : ''].filter(Boolean).join(' ')
    head.innerHTML = `<div class="ph"><h2><span>${esc(name)}</span><em>${a.length.toLocaleString()}곳</em></h2><p>${g?.length ? '섬이나 마을까지만 확인된 자리입니다' : S.q ? `이름에 “${esc(S.q)}”가 든 곳` : off ? `지도에 ${a.length - off}곳, 목록에만 ${off}곳` : '모두 지도에 표시'}</p></div>${g?.length ? `<button class="ib act" id="un" aria-label="지역 전체 목록으로">${icon('close')}</button>` : `<button class="act lb" id="tg">${M.snap ? '접기' : '목록'}</button>`}`
    const flt = `<select id="acc" aria-label="가는 법">${[['', '가는 법 전체'], ['walk', '걸어서'], ['boat', '배로']].map(([k, n]) => `<option value="${k}" ${S.access === k ? 'selected' : ''}>${n}</option>`).join('')}</select><select id="so" aria-label="순서">${[['score', '점수순'], ['info', '정보 많은 순'], ['near', '가까운 순']].map(([k, n]) => `<option value="${k}" ${M.sort === k ? 'selected' : ''}>${n}</option>`).join('')}</select>`
    if (a.length) { listHtml(sorted(a), keepN); if (!g?.length) body.insertAdjacentHTML('afterbegin', `<div class="flt">${flt}</div>`) }
    else { const w = [S.q && '이름', S.species && '어종', S.access && '가는 법', S.region && '지역'].filter(Boolean); body.innerHTML = `<div class="empty"><h3>조건에 맞는 자리가 없습니다</h3><p>${w.length ? `${w.join(', ')} 조건을 풀어 보세요.` : ''}</p><button class="btn" id="clr">조건 모두 풀기</button></div>`; $('#clr', body)!.onclick = () => { S.q = ''; S.species = ''; S.access = ''; input.value = ''; keep(); draw(true) } }
    const tg = $('#tg', head); if (tg) tg.onclick = () => snap(M.snap ? 0 : 1); const un = $('#un', head); if (un) un.onclick = () => { M.group = ''; drawSheet() }
    const so = $<HTMLSelectElement>('#so', body); if (so) so.onchange = async () => { M.sort = so.value as Sort; if (M.sort === 'near' && !M.me) await locate(); drawSheet() }
    const ac = $<HTMLSelectElement>('#acc', body); if (ac) ac.onchange = () => { S.access = ac.value as typeof S.access; keep(); draw() }
  }
  const choose = (id: string, fly = true) => { M.sel = id; const p = point(id); stage.select(p && p.pos !== 'none' ? p : null, p && pinKind(verdict(p))); drawSheet(); stripFor(anchor(list)); snap(p ? 0 : M.snap && 0); if (p && p.pos !== 'none' && fly) stage.pan(p, 12.4, pad()) }
  const draw = (move = false) => {
    list = DB.points.filter(p => matches(p, S)); if (M.sel && !list.some(p => p.id === M.sel)) { M.sel = ''; stage.select(null) } if (M.group && !groupsOf(list).some(x => x.id === M.group)) M.group = ''
    const n = (r: string) => DB.points.filter(p => matches(p, { ...S, region: r as RegionId | '' })).length
    $('.rg', app)!.innerHTML = `<button class="chip" data-r="" aria-pressed="${!S.region}">전체 <em>${n('').toLocaleString()}</em></button>${regionTabs(S.region, r => ` <em>${n(r)}</em>`)}`; $$('.sp [data-s]', app).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.s === S.species)))
    for (const c of $$('.chips', app)) reveal(c); stage.pins(pinsOf(list)); stage.regions(REGIONS.map(r => ({ id: r.id, name: r.name, count: n(r.id) }))); drawSheet(); snap(M.snap); stripFor(anchor(list)); status(); if (move) { stage.region(S.region, pad()); void refresh() }
  }
  /** 새 날씨가 들어오면 보던 목록 자리를 그대로 두고 점수와 특보만 바꾼다 */
  const fresh = () => { if (drag) return void setTimeout(() => { if (app.isConnected) fresh() }, 1000); const y = body.scrollTop, n = $$('.pl li', body).length, p = point(M.sel); stage.pins(pinsOf(list)); if (p && p.pos !== 'none') stage.select(p, pinKind(verdict(p))); drawSheet(n); body.scrollTop = y; stripFor(anchor(list)); status() }
  const status = () => { const s = dataStatus(), b = $('.stat', app)!, storm = stormText(stormOf(DB.points.filter(p => !S.region || p.region === S.region), DB.daily?.sources.warnings.data?.items)); b.textContent = DB.sample ? '샘플 자료, 실제 값 아님' : storm || s.short; b.className = `stat ${DB.sample || storm ? 'bad' : s.tone}`; b.onclick = $('.logo', app)!.onclick = () => { dialog('자료 상태', dataStatus().html) } }
  const locate = () => new Promise<boolean>(ok => { if (!navigator.geolocation) { toast('이 브라우저는 위치를 알려 주지 않습니다'); return ok(false) } navigator.geolocation.getCurrentPosition(g => { M.me = [g.coords.latitude, g.coords.longitude]; stage.me(...M.me); ok(true) }, () => { toast('위치를 받지 못했습니다. 위치 권한을 확인하세요'); ok(false) }, { enableHighAccuracy: true, timeout: 12000 }) })

  app.addEventListener('click', async e => {
    const b = (e.target as Element).closest<HTMLElement>('[data-r],[data-s],[data-t]'); if (!b) return
    if (b.dataset.r !== undefined) { S.region = b.dataset.r as RegionId | ''; M.group = M.sel = ''; stage.select(null); keep(); draw(true) }
    else if (b.dataset.s !== undefined) { S.species = b.dataset.s as SpeciesId | ''; keep(); draw() }
    else if (b.dataset.t === 'me') { if (await locate()) stage.pan({ lat: M.me![0], lon: M.me![1] }, 11, pad()) }
    else { const k = b.dataset.t as keyof typeof M.layers, on = (M.layers[k] = !M.layers[k]); b.setAttribute('aria-pressed', String(on)); if (k === 'tilt') stage.tilt(on); else if (k === 'flow') { stage.current(on); if (on && !stage.hasFlow()) toast('이 시각의 해류 자료가 없습니다') } else { await stage.ban(on); if (on) toast('자홍 빗금은 국립해양조사원 낚시금지구역입니다') } }
  })
  let tm = 0; input.oninput = () => { clearTimeout(tm); tm = window.setTimeout(() => { S.q = input.value; M.group = M.sel = ''; draw(); if (S.q && M.snap === 0) snap(1) }, 160) }; input.onkeydown = e => { if (e.key === 'Enter') input.blur() }
  stage.onPin(({ id, group }) => { if (location.hash.startsWith('#/spot')) return; if (!id) { if (M.sel || M.group) { M.group = ''; choose('') } else if (M.snap) snap(0) } else if (group) { M.sel = ''; stage.select(null); M.group = id; drawSheet(); snap(1); const p = groupsOf(list).find(q => q.id === id); if (p) stage.pan(p, 11.6, pad()) } else { M.group = ''; choose(id) } })
  stage.onRegion(r => { S.region = r; keep(); draw(true) })
  draw(); void stage.ready().then(async () => {
    stage.regions(REGIONS.map(r => ({ id: r.id, name: r.name, count: DB.points.filter(p => matches(p, { ...S, region: r.id })).length }))); stage.pins(pinsOf(list)); stage.current(M.layers.flow); const p = point(M.sel)
    if (p && p.pos !== 'none') { stage.select(p, pinKind(verdict(p))); stage.pan(p, 12.4, pad()) } else stage.region(S.region, pad(), M.seen ? 900 : 0)
    if (!M.seen) { M.seen = true; void stage.etc() } if (M.layers.ban) void stage.ban(true); stage.mine((await all<MySpot>('spots')).map(s => ({ name: s.name, lat: s.lat, lon: s.lon })))
  })
  const off = onTime((_, day) => { if (day) draw() }), offData = onData(fresh), rs = () => snap(M.snap, false); addEventListener('resize', rs)
  return () => { off(); offData(); more?.disconnect(); removeEventListener('resize', rs); stage.current(false); stage.select(null) }
}
