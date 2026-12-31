import 'leaflet/dist/leaflet.css'
import './styles.css'
import { DB, loadAll } from './lib/data.ts'
import { $, WAPPEN, esc, icon, toast } from './ui.ts'
import { mapView } from './views/map.ts'
import { spotView } from './views/spot.ts'
import { planView } from './views/plan.ts'
import { guideView } from './views/guide.ts'
import { logView } from './views/log.ts'
import { dataStatus } from './views/common.ts'

const TABS = [['map', '지도'], ['plan', '출조 계획'], ['guide', '도감'], ['log', '내 기록']] as const
const ICON = { map: 'map', plan: 'plan', guide: 'fish', log: 'log' } as const
type Theme = 'auto' | 'day' | 'night'
const theme = (): Theme => (localStorage.getItem('bf.theme') as Theme) || 'auto'
function applyTheme() {
  const t = theme(), h = new Date().getHours()
  document.documentElement.dataset.theme = t === 'auto' ? (matchMedia('(prefers-color-scheme:dark)').matches || h >= 18 || h < 6 ? 'night' : 'day') : t
  $('meta[name=theme-color]')!.setAttribute('content', document.documentElement.dataset.theme === 'night' ? '#04141f' : '#08283b')
}
function header() {
  const s = dataStatus(), t = theme()
  $('#top')!.innerHTML = `<a class="brand" href="#/map" aria-label="BOYS FISHING 지도로">${WAPPEN()}<b>BOYS FISHING</b></a>
    <button class="stat ${s.tone}" id="stat">${esc(s.short)}</button>
    <button class="ib" id="theme" aria-label="화면 밝기: ${{ auto: '자동', day: '주간', night: '야간' }[t]}. 누르면 바뀜">${icon(t === 'night' ? 'night' : 'day')}<small>${{ auto: '자동', day: '주간', night: '야간' }[t]}</small></button>`
  $('#theme')!.onclick = () => { const n = ({ auto: 'day', day: 'night', night: 'auto' } as const)[theme()]; localStorage.setItem('bf.theme', n); applyTheme(); header(); dispatchEvent(new Event('bf:theme')) }
  $('#stat')!.onclick = () => { const d = document.createElement('dialog'); d.className = 'sheet'; d.innerHTML = `<h2>자료 상태</h2>${s.html}<form method="dialog"><button class="btn">닫기</button></form>`; document.body.append(d); d.onclose = () => d.remove(); d.showModal() }
}
let leave: (() => void) | void
async function route() {
  leave?.(); leave = undefined
  const [, v = 'map', id] = (location.hash || '#/map').split('?')[0].split('/'), app = $('#app')!
  app.className = `v-${v}`; app.innerHTML = ''; app.scrollTop = 0
  const cur = v === 'spot' ? 'map' : v
  $('#tabs')!.innerHTML = TABS.map(([k, n]) => `<a href="#/${k}" ${k === cur ? 'aria-current="page"' : ''}>${icon(ICON[k])}<span>${n}</span></a>`).join('')
  try { leave = await ({ map: () => mapView(app), spot: () => spotView(app, decodeURIComponent(id ?? '')), plan: () => planView(app), guide: () => guideView(app), log: () => logView(app) }[v] ?? (() => mapView(app)))() }
  catch (e) { console.error(e); app.innerHTML = `<div class="empty"><h2>화면을 열지 못했습니다</h2><p>${esc((e as Error).message)}</p><a class="btn" href="#/map">지도로 가기</a></div>` }
}
applyTheme(); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', applyTheme)
try {
  await loadAll(); header()
  if (DB.sample) { const b = document.createElement('p'); b.className = 'sample'; b.textContent = '샘플 자료입니다. 실제 값이 아닙니다.'; $('#top')!.after(b) }
  addEventListener('hashchange', route); await route()
} catch (e) { console.error(e); $('#app')!.innerHTML = `<div class="empty">${WAPPEN()}<h2>자료를 불러오지 못했습니다</h2><p>인터넷에 연결된 곳에서 한 번 열면 그다음부터는 신호가 없어도 열립니다.</p><button class="btn" onclick="location.reload()">다시 열기</button></div>` }
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const had = !!navigator.serviceWorker.controller
  navigator.serviceWorker.register('./sw.js').then(r => { r?.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'activated' && had) toast('새 자료로 바뀌었습니다. 다시 열면 보입니다') }) }) })
}
