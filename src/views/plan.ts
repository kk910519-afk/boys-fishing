import { DB, details } from '../lib/data.ts'
import { matches } from '../lib/find.ts'
import { dayInfo, type DayInfo } from '../lib/day.ts'
import { onTime, setDay } from '../lib/clock.ts'
import { onData, refresh } from '../lib/live.ts'
import { stormOf } from '../lib/storm.ts'
import { regionName, type RegionId } from '../lib/regions.ts'
import { isClosed, type Verdict } from '../lib/score.ts'
import { speciesName, type Point, type SpeciesId, type Spot } from '../lib/types.ts'
import { stage } from '../map/stage.ts'
import { stripFor } from '../strip.ts'
import { $, $$, depthText, esc, eun, hm, keepPlace, md, row } from '../ui.ts'
import { ACCESS, S, addDays, keep, kindOf, nextWindow, place, regionTabs, reveal, speciesTabs, today, verdict, verdictTag } from './common.ts'
import { pageHead } from './chrome.ts'
import { g } from './species.ts'

export interface Choice { p: Point; d: DayInfo; v: Verdict }
/** 금지된 곳을 뺀 뒤 점수, 없으면 물때·시즌·수온 순. 같은 점수면 근거가 많은 자리부터, 한 구역에서 한 곳씩 */
export function choose(date: string, region: RegionId | '', sp: SpeciesId, access: '' | 'walk' | 'boat' = ''): { ok: Choice[]; banned: Choice[]; total: number } {
  const c = DB.points.filter(p => matches(p, { region, species: sp, access })).map(p => { const d = dayInfo(p, date); return { p, d, v: verdict(p, date, sp, d) } })
  const ok = c.filter(x => x.v.kind !== 'ban' && x.p.pos !== 'none').sort((a, b) => (b.v.score ?? -1) - (a.v.score ?? -1) || b.v.partial - a.v.partial || b.p.n - a.p.n), seen = new Set<string>(), top: Choice[] = []
  for (const x of ok) { if (seen.has(x.p.area)) continue; seen.add(x.p.area); top.push(x); if (top.length === 3) break }
  for (const x of ok) { if (top.length === Math.min(3, ok.length)) break; if (!top.includes(x)) top.push(x) }
  return { ok: top, banned: c.filter(x => x.v.kind === 'ban'), total: c.length }
}
function timeline({ d }: Choice): string {
  const w = nextWindow(d) ?? d.windows[0], T: [number, string, boolean][] = [[d.rise, '해 뜸', false], [d.set, '해 짐. 그 전에 철수', false], ...d.ex.map(e => [e.t, `${e.type === 'high' ? '만조' : '간조'} ${Math.round(e.h)}cm`, false] as [number, string, boolean]), ...d.windows.slice(0, 2).flatMap((q, i) => [[q.from, `노릴 시간 ${i + 1} 시작(${q.why.join(', ')})`, true], ...(Math.abs(q.to - d.set) > 6e5 ? [[q.to, `노릴 시간 ${i + 1} 끝`, false]] : [])] as [number, string, boolean][]), [w.from - 25 * 6e4, '밑밥 먼저 주고 수심 재기', false]]
  return `<ol class="tl">${T.filter(q => q[0] >= d.from && q[0] < d.from + 864e5).sort((a, b) => a[0] - b[0]).map(q => `<li class="${q[2] ? 'on' : ''}"><time>${hm(q[0])}</time><span>${esc(q[1])}</span></li>`).join('')}</ol>`
}
export function planView(app: HTMLElement) {
  stage.show(false); stripFor(null); let sp = (S.species || 'gamseong') as SpeciesId; if (!S.region) S.region = 'jeju'
  app.innerHTML = `<div class="page plan">${pageHead('출조 계획')}<div class="chips in rg" role="group" aria-label="지역">${regionTabs(S.region)}</div><div class="chips in sp" role="group" aria-label="어종">${speciesTabs(sp, false)}</div><div class="week" role="group" aria-label="날짜"></div><div class="po" aria-live="polite"></div></div>`
  const out = $('.po', app)!, week = $('.week', app)!; let info: Record<string, Spot> = {}
  const drawWeek = () => { week.innerHTML = [...Array(8).keys()].map(i => { const d = addDays(today(), i), c = choose(d, S.region, sp, S.access), v = c.ok[0]?.v, ban = !c.ok.length && c.banned.length > 0, k = v ? kindOf(v) : ban ? 'ban' : 'unknown', day = '일월화수목금토'[new Date(d + 'T12:00:00+09:00').getUTCDay()]; return `<button data-d="${d}" aria-pressed="${d === S.date}" class="k-${k}${day === '일' ? ' sun' : ''}" aria-label="${md(d)} ${v?.score != null ? `가장 높은 점수 ${v.score}점` : ban ? '출조 금지' : '예보 전'}"><small>${i === 0 ? '오늘' : day}</small><b>${+d.slice(8)}</b><i style="--v:${v?.score ?? 0}%"></i><span>${v?.score != null ? `${v.score}점` : ban ? '금지' : '예보 전'}</span></button>` }).join('') + `<label class="dp">다른 날<input type="date" min="${today()}" max="${addDays(today(), 60)}" value="${S.date}"></label>`; $<HTMLInputElement>('.dp input', week)!.onchange = e => { const v = (e.target as HTMLInputElement).value; if (v >= today()) setDay(v) } }
  /** 앞으로 8일 가운데 점수가 가장 높은 날 */
  const bestDay = () => { const b = [...Array(8).keys()].map(i => { const d = addDays(today(), i); return [choose(d, S.region, sp, S.access).ok[0]?.v.score ?? -1, d] as const }).sort((x, y) => y[0] - x[0])[0]; return b[0] >= 35 && b[1] !== S.date ? `<button class="btn main wide" data-d="${b[1]}">${md(b[1])}은 ${b[0]}점입니다. 이날로 보기</button>` : '' }
  const run = () => {
    if (isClosed(DB.regs, sp, S.date)) { out.innerHTML = `<div class="stop"><div><h2>${speciesName(sp)} 금어기</h2><p>${esc(DB.regs.species[sp].text)}. ${esc(DB.regs.law.name)} 별표 1. 다른 어종을 고르면 계획을 다시 짭니다.</p></div></div>`; return }
    const { ok, banned, total } = choose(S.date, S.region, sp, S.access), bl = banned.length ? `<details class="fold"><summary>금지라서 뺀 곳 ${banned.length}곳</summary><ul class="bl">${banned.slice(0, 40).map(b => `<li><a href="#/spot/${encodeURIComponent(b.p.id)}">${esc(b.p.name)}</a><small>${esc(b.v.reasons[0].text)}</small></li>`).join('')}${banned.length > 40 ? `<li><small>외 ${banned.length - 40}곳은 지도 목록에서 볼 수 있습니다</small></li>` : ''}</ul></details>` : ''
    if (!ok.length) { const w = banned.find(b => b.v.reasons.some(r => /발효 중/.test(r.text))); out.innerHTML = w ? `<div class="stop"><div><h2>출조 금지</h2>${stormOf(DB.points.filter(p => p.region === S.region), DB.daily?.sources.warnings.data?.items).map(x => `<p>${x.some ? '일부 해역 ' : ''}${x.kind}${x.level} 발효 중${S.date === today() ? '' : '. 해제를 확인하기 전에는 계획하지 마세요'}.<small>${esc(w.v.reasons.find(r => /발효 중/.test(r.text))!.src)}</small></p>`).join('')}</div></div>${bestDay()}${bl}` : `<div class="empty"><h2>갈 만한 자리가 없습니다</h2><p>${esc(regionName(S.region || null))}에서 ${speciesName(sp)} 기록이 있는 자리가 없습니다. 어종이나 지역을 바꿔 보세요.</p></div>${bl}`; return }
    const m = S.date.slice(5, 7), list = ['구명조끼, 갯바위 신발, 헤드랜턴', '휴대폰 방수팩과 보조배터리', '신분증(낚싯배 승선명부)', '쓰레기봉투, 두레박', m <= '03' || m >= '11' ? '방한복과 여벌 옷' : '물 2리터 이상, 햇빛 가리개']
    out.innerHTML = `<h2 class="ph2">${md(S.date)}, ${esc(regionName(S.region || null))} ${speciesName(sp)}</h2><p class="note">${eun(speciesName(sp))} 기록이 있는 ${total}곳 가운데 고른 세 곳입니다.</p>${ok.every(x => x.v.kind === 'unknown') ? `<p class="warnline">${esc(ok[0].v.reasons[0].text)} 순서는 물때, 시즌, 수온만으로 정했습니다. 안전하다는 뜻이 아닙니다.</p>` : ''}${ok.every(x => x.v.score !== null && x.v.score < 35) ? '<p class="warnline">모두 권하지 않는 날입니다. 날짜를 바꿔 보세요.</p>' + bestDay() : ''}
      ${ok.map((x, i) => { const s = info[x.p.id], f = s?.fields, r0 = s?.rec.find(r => r.id === sp), se = f?.season && f.season.value.includes(speciesName(sp)) ? f.season : null, tip = f?.feature ?? (r0 ? { value: `${speciesName(sp)} 기록: ${r0.text}` } : se ?? f?.tide); return `<article class="ch"><header><b class="rk">${i + 1}</b><div><h3><a href="#/spot/${encodeURIComponent(x.p.id)}">${esc(x.p.name)}</a></h3><p>${esc(place(x.p))}, ${ACCESS[x.p.access]}${x.p.depthRaw ? `, ${esc(depthText(x.p.depthRaw))}` : ''}</p></div>${verdictTag(x.v)}</header>${tip ? `<p class="tip">${esc(tip.value)}</p>` : ''}<ul class="rs">${x.v.reasons.slice(0, 3).map(r => `<li class="${r.tone}">${esc(r.text)}</li>`).join('')}</ul>${timeline(x)}</article>` }).join('')}
      <section><h2>${speciesName(sp)} 채비</h2><dl>${row('찌', g(sp, 'rig.floatType'))}${row('부력', g(sp, 'rig.buoyancy'))}${row('목줄', g(sp, 'rig.leader'))}${row('바늘', g(sp, 'rig.hook'))}${row('밑밥', g(sp, 'chum.mix'))}${row('밑밥 양', g(sp, 'chum.amount'))}</dl></section>
      <section><h2>준비물</h2><ul class="ck">${[...list, `${speciesName(sp)} 채비와 밑밥`].map((t, i) => `<li><label><input type="checkbox" name="c${i}"><span>${esc(t)}</span></label></li>`).join('')}</ul></section>${bl}`
  }
  const all = () => { $$('.rg [data-r]', app).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.r === S.region))); $$('.sp [data-s]', app).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.s === sp))); $$('.chips', app).forEach(reveal); drawWeek(); run() }
  const load = () => { const r = S.region; if (r) void details(r).then(d => { if (S.region === r && out.isConnected) { info = d; run() } }).catch(() => {}) }
  app.addEventListener('click', e => { const b = (e.target as Element).closest<HTMLElement>('[data-r],[data-s],[data-d]'); if (!b) return; if (b.dataset.r) { S.region = b.dataset.r as RegionId; load(); void refresh() } else if (b.dataset.s) sp = S.species = b.dataset.s as SpeciesId; else return setDay(b.dataset.d!); keep(); all() })
  all(); load(); const a = onTime((_, day) => { if (day) all() }), c = onData(() => keepPlace(app, () => { drawWeek(); run() })); return () => { a(); c() }
}
