import './styles.css'
import { DB, loadAll } from './lib/data.ts'
import { initLive, onData, refresh, watchRegion } from './lib/live.ts'
import { T, setTime } from './lib/clock.ts'
import { resetDays } from './lib/day.ts'
import { S, resetVerdicts } from './views/common.ts'
import { applyTheme } from './lib/theme.ts'
import { $, WAPPEN, esc, icon, toast } from './ui.ts'
import { initStage, stage } from './map/stage.ts'
import { initStrip, stripFor } from './strip.ts'
import { mapView } from './views/map.ts'
import { spotView } from './views/spot.ts'
import { planView } from './views/plan.ts'
import { guideView } from './views/guide.ts'
import { logView } from './views/log.ts'

const TABS = [['map', '지도'], ['plan', '계획'], ['guide', '도감'], ['log', '기록']] as const
const ICON = { map: 'map', plan: 'plan', guide: 'fish', log: 'log' } as const
const VIEW: Record<string, (a: HTMLElement, id: string) => unknown> = { map: mapView, spot: spotView, plan: planView, guide: guideView, log: logView }
let leave: unknown, turn = 0
async function route() {
  const me = ++turn; if (typeof leave === 'function') leave(); leave = undefined
  const [, v = 'map', id = ''] = (location.hash || '#/map').split('?')[0].split('/'), key = VIEW[v] ? v : 'map', old = $('#app')!, app = document.createElement('main')
  document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach(d => d.close())
  app.id = 'app'; app.tabIndex = -1; app.className = `v-${key}`; old.replaceWith(app); document.body.dataset.view = key
  $('#tabs')!.innerHTML = TABS.map(([k, n]) => `<a href="#/${k}" ${k === (key === 'spot' ? 'map' : key) ? 'aria-current="page"' : ''}>${icon(ICON[k])}<span>${n}</span></a>`).join('')
  try { const l = await VIEW[key](app, decodeURIComponent(id)); if (me === turn) leave = l; else if (typeof l === 'function') l() }
  catch (e) { console.error(e); stage.show(false); stripFor(null); app.innerHTML = `<div class="page"><div class="empty"><h2>화면을 열지 못했습니다</h2><p>${esc((e as Error).message)}</p><a class="btn main" href="#/map">지도로 가기</a></div></div>` }
}
applyTheme()
onData(() => { resetVerdicts(); resetDays() }) // 화면들이 다시 그리기 전에 셈해 둔 값을 비운다
try {
  await Promise.all([loadAll().then(initLive), document.fonts.load('600 14px "BF Sans"', '갯바위0').catch(() => {}), document.fonts.load('700 20px "BF Head"', '갯바위').catch(() => {})])
  void initStage($('#stage')!, '"BF Sans","Malgun Gothic",sans-serif').catch(e => console.error('지도', e)); initStrip($('#strip')!)
  document.addEventListener('click', e => { if ((e.target as Element).closest('a[href^="#/spot/"]')) queueMicrotask(() => setTimeout(() => history.replaceState({ in: 1 }, ''))) })
  addEventListener('hashchange', route); await route(); document.body.classList.add('up')
  // 열 때, 다시 볼 때, 신호가 돌아왔을 때, 화면을 옮겼을 때, 켜 둔 동안 5분마다 새 값이 있는지 본다
  watchRegion(() => S.region); onData(() => stage.data()); void refresh(); setInterval(refresh, 3e5)
  document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (T.live) setTime(Date.now(), true); void refresh() }); for (const k of ['online', 'pageshow', 'hashchange']) addEventListener(k, () => void refresh())
} catch (e) { console.error(e); $('#app')!.innerHTML = `<div class="page"><div class="empty">${WAPPEN()}<h2>자료를 불러오지 못했습니다</h2><p>인터넷에 연결된 곳에서 한 번 열면 그다음부터는 신호가 없어도 열립니다.</p><button class="btn main" onclick="location.reload()">다시 열기</button></div></div>` }
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const had = !!navigator.serviceWorker.controller
  // 첫 화면이 뜬 뒤 지형을 마저 담아 신호 없는 갯바위에서도 지도가 열리게 한다. 데이터 절약 모드면 본 지역만 담는다
  const lite = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData; if (!lite) void navigator.serviceWorker.ready.then(r => setTimeout(() => r.active?.postMessage('geo'), 6000))
  navigator.serviceWorker.register('./sw.js').then(r => { r?.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'activated' && had) toast('새 자료로 바뀌었습니다. 다시 열면 보입니다') }) }) }).catch(() => {})
}
export { DB }
