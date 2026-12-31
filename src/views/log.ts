import { DB, loadLate, point } from '../lib/data.ts'
import { all, del, exportAll, importAll, put, saved, shrink, uid, type Log, type MySpot } from '../lib/store.ts'
import { SPECIES } from '../lib/types.ts'
import { lunarDay, mulName } from '../lib/sky.ts'
import { buoyFor } from '../lib/score.ts'
import { $, $$, WAPPEN, esc, icon, md, toast } from '../ui.ts'
import { stage } from '../map/stage.ts'
import { stripFor } from '../strip.ts'
import { place, today, verdict, verdictTag } from './common.ts'
import { pageHead } from './chrome.ts'
export async function logView(app: HTMLElement) {
  stage.show(false); stripFor(null); let photos: Blob[] = []; const urls: string[] = []
  const draw = async () => {
    const logs = (await all<Log>('logs')).sort((a, b) => b.date.localeCompare(a.date)), spots = await all<MySpot>('spots'), ids = saved(); if (ids.some(i => !point(i))) await loadLate(); const sv = ids.map(point).filter(p => !!p), best = logs.filter(l => l.cm).sort((a, b) => b.cm! - a.cm!)[0], fish = logs.reduce((n, l) => n + (l.count ?? 0), 0)
    urls.splice(0).forEach(u => URL.revokeObjectURL(u)); const url = (b: Blob) => { const u = URL.createObjectURL(b); urls.push(u); return u }
    app.innerHTML = `<div class="page log">${pageHead('내 기록')}${logs.length ? `<dl class="vit"><div><dt>출조</dt><dd><b>${new Set(logs.map(l => l.date + l.place)).size}</b>번</dd></div><div><dt>잡은 마릿수</dt><dd><b>${fish}</b>마리</dd></div><div><dt>가장 큰 것</dt><dd><b>${best?.cm ?? '없음'}</b>${best ? `cm ${esc(best.species)}` : ''}</dd></div></dl>` : ''}<p class="note">이 기기에만 저장합니다. 서버로 보내지 않습니다. 브라우저 자료를 지우면 함께 사라지니 가끔 내보내세요.</p>
      <div class="acts"><button class="btn main" id="new">${icon('plus')}조과 적기</button><button class="btn" id="ns">${icon('pin')}비공개 포인트</button></div><div id="form"></div>
      <h2>저장한 포인트</h2>${sv.length ? `<ul class="ls">${sv.map(p => `<li><a href="#/spot/${encodeURIComponent(p.id)}"><b>${esc(p.name)}</b><small>${esc(place(p))}</small></a>${verdictTag(verdict(p, today(), ''))}</li>`).join('')}</ul>` : '<p class="note">포인트 화면에서 저장을 누르면 여기에 모입니다. 신호가 없어도 열립니다.</p>'}
      ${spots.length ? `<h2>비공개 포인트</h2><ul class="ls">${spots.map(s => `<li><span>${esc(s.name)}<small>${s.lat.toFixed(5)}, ${s.lon.toFixed(5)}${s.memo ? ', ' + esc(s.memo) : ''}</small></span><button class="del" data-ds="${s.id}">지우기</button></li>`).join('')}</ul>` : ''}
      <h2>조과 ${logs.length ? logs.length + '건' : ''}</h2>${logs.length ? logs.map(l => `<article class="lg"><h3>${md(l.date)} ${esc(l.place)}</h3><p>${esc(l.species)}${l.cm ? ` ${l.cm}cm` : ''}${l.count ? ` ${l.count}마리` : ''}</p><p class="note">${[l.mul, l.sst != null ? `수온 ${l.sst}℃` : '', l.rig].filter(Boolean).map(esc).join(', ')}</p>${l.memo ? `<p>${esc(l.memo)}</p>` : ''}${l.photos.length ? `<div class="ph3">${l.photos.map(b => `<img src="${url(b)}" alt="${esc(l.species)} 사진" loading="lazy">`).join('')}</div>` : ''}<button class="del" data-dl="${l.id}">지우기</button></article>`).join('') : `<div class="empty">${WAPPEN()}<h3>아직 적은 조과가 없습니다</h3><p>물때와 수온은 자동으로 채워집니다. 다녀온 자리부터 적어 보세요.</p></div>`}
      <h2>옮기기</h2><div class="acts"><button class="btn" id="ex">파일로 내보내기</button><label class="btn">가져오기<input type="file" id="im" accept="application/json,.json" hidden></label></div></div>`
    $('#new', app)!.onclick = () => form(); $('#ns', app)!.onclick = () => sform()
    $$<HTMLButtonElement>('[data-dl]', app).forEach(b => (b.onclick = async () => { if (confirm('이 조과를 지울까요? 되돌릴 수 없습니다.')) { await del('logs', b.dataset.dl!); await draw() } }))
    $$<HTMLButtonElement>('[data-ds]', app).forEach(b => (b.onclick = async () => { if (confirm('이 포인트를 지울까요? 되돌릴 수 없습니다.')) { await del('spots', b.dataset.ds!); await draw() } }))
    $('#ex', app)!.onclick = async () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([await exportAll()], { type: 'application/json' })); a.download = `boys-fishing-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('내보냈습니다') }
    $<HTMLInputElement>('#im', app)!.onchange = async e => { const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return; try { const n = await importAll(await f.text()); await draw(); toast(`조과 ${n}건을 가져왔습니다`) } catch (x) { toast(x instanceof SyntaxError ? '읽을 수 없는 파일입니다' : (x as Error).message) } }
  }
  const auto = (date: string, id: string) => { const L = lunarDay(date), p = id ? point(id) : undefined, b = p && date === today() ? buoyFor(p, DB.daily?.sources.buoys.data) : null; return { mul: L ? mulName(L.day) : '', sst: b?.sst ?? null } }
  const form = () => {
    photos = []; const h = $('#form', app)!, a = auto(today(), '')
    h.innerHTML = `<form class="fm0"><label>날짜<input type="date" name="date" value="${today()}" max="${today()}" required></label><label>자리<input name="place" list="pl" required placeholder="포인트 이름" autocomplete="off"></label><datalist id="pl">${DB.points.map(s => `<option value="${esc(s.name)}">`).join('')}</datalist><label>어종<select name="species">${[...SPECIES.map(s => s.name), '기타'].map(n => `<option>${n}</option>`).join('')}</select></label><div class="two"><label>길이(cm)<input name="cm" type="number" inputmode="decimal" min="1" max="150" step="0.1"></label><label>마릿수<input name="count" type="number" inputmode="numeric" min="0" max="999"></label></div><div class="two"><label>물때<input name="mul" value="${a.mul}"></label><label>수온(℃)<input name="sst" type="number" inputmode="decimal" step="0.1" min="0" max="35"></label></div><label>채비<input name="rig" placeholder="예: 반유동 1호, 목줄 1.7호"></label><label>메모<textarea name="memo" rows="3"></textarea></label><label>사진<input type="file" name="ph" accept="image/*" multiple></label><div class="acts"><button class="btn main">저장하기</button><button type="button" class="btn" id="cc">취소</button></div></form>`
    const f = $<HTMLFormElement>('form', h)!, el = (n: string) => f.elements.namedItem(n) as HTMLInputElement, idOf = () => DB.points.find(s => s.name === el('place').value)?.id ?? ''
    const fill = () => { const x = auto(el('date').value, idOf()); el('mul').value = x.mul; if (x.sst !== null) el('sst').value = String(x.sst) }
    el('date').onchange = fill; el('place').onchange = fill; $('#cc', h)!.onclick = () => (h.innerHTML = '')
    el('ph').onchange = async () => { photos = await Promise.all([...(el('ph').files ?? [])].slice(0, 6).map(shrink)) }
    f.onsubmit = async e => { e.preventDefault(); const n = (k: string) => (el(k).value === '' ? null : +el(k).value); if (el('ph').files?.length && !photos.length) photos = await Promise.all([...el('ph').files!].slice(0, 6).map(shrink)); await put('logs', { id: uid(), date: el('date').value, place: el('place').value.trim(), pointId: idOf() || null, species: el('species').value, cm: n('cm'), count: n('count'), mul: el('mul').value, sst: n('sst'), rig: el('rig').value, memo: el('memo').value, photos }); await draw(); toast('저장했습니다') }
    h.scrollIntoView({ block: 'start' })
  }
  const sform = () => {
    const h = $('#form', app)!
    h.innerHTML = `<form class="fm0"><label>이름<input name="name" required></label><div class="two"><label>위도<input name="lat" type="number" step="any" min="32" max="39" required inputmode="decimal"></label><label>경도<input name="lon" type="number" step="any" min="124" max="132" required inputmode="decimal"></label></div><button type="button" class="btn" id="here">지금 위치 넣기</button><label>메모<input name="memo"></label><div class="acts"><button class="btn main">저장하기</button><button type="button" class="btn" id="cc">취소</button></div></form>`
    const f = $<HTMLFormElement>('form', h)!, el = (n: string) => f.elements.namedItem(n) as HTMLInputElement
    $('#cc', h)!.onclick = () => (h.innerHTML = ''); $('#here', h)!.onclick = () => navigator.geolocation.getCurrentPosition(p => { el('lat').value = p.coords.latitude.toFixed(6); el('lon').value = p.coords.longitude.toFixed(6) }, () => toast('위치를 받지 못했습니다. 위치 권한을 확인하세요'), { enableHighAccuracy: true, timeout: 15000 })
    f.onsubmit = async e => { e.preventDefault(); await put('spots', { id: uid(), name: el('name').value.trim(), lat: +el('lat').value, lon: +el('lon').value, memo: el('memo').value }); await draw(); toast('지도에 초록 찌로 보입니다') }
    h.scrollIntoView({ block: 'start' })
  }
  await draw(); return () => urls.forEach(u => URL.revokeObjectURL(u))
}
