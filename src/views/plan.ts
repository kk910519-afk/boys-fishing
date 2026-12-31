import { DB, point } from '../lib/data.ts'
import { dayInfo, type DayInfo } from '../lib/day.ts'
import { REGIONS, regionName } from '../lib/regions.ts'
import { isClosed, type Verdict } from '../lib/score.ts'
import { speciesName, type Point, type SpeciesId, type Spot } from '../lib/types.ts'
import { $, WAPPEN, esc, hm, md, nm, row } from '../ui.ts'
import { ACCESS, S, keep, nextWindow, options, speciesOptions, today, verdict, verdictTag } from './common.ts'
import { g } from './spot.ts'

export interface Choice { s: Spot; p: Point; d: DayInfo; v: Verdict }
/** 금지된 곳을 뺀 뒤 적합도, 없으면 물때·시즌·수온 순으로 3곳 */
export function choose(date: string, region: string, sp: SpeciesId): { ok: Choice[]; banned: Choice[] } {
  const c = DB.spots.filter(s => s.region === region).map(s => { const p = point(s.officialId)!, d = dayInfo(p, date); return { s, p, d, v: verdict(p, date, sp, d) } })
  const has = (x: Choice) => x.p.species.includes(sp) || (sp === 'ginkkori' && x.p.species.includes('bengeo'))
  const ok = c.filter(x => x.v.kind !== 'ban' && has(x)).sort((a, b) => (b.v.score ?? -1) - (a.v.score ?? -1) || b.v.partial - a.v.partial)
  return { ok: ok.slice(0, 3), banned: c.filter(x => x.v.kind === 'ban') }
}
function timeline(x: Choice): string {
  const { d } = x, w = nextWindow(d) ?? d.windows[0], T: [number, string][] = [[d.rise, '해 뜸'], [d.set, '해 짐. 그 전에 철수'], ...d.ex.map(e => [e.t, `${e.type === 'high' ? '만조' : '간조'} ${Math.round(e.h)}cm`] as [number, string]), ...d.windows.slice(0, 2).flatMap((q, i) => [[q.from, `집중 시간 ${i + 1} 시작(${q.why.join(', ')})`], ...(Math.abs(q.to - d.set) > 6e5 ? [[q.to, `집중 시간 ${i + 1} 끝`]] : [])] as [number, string][]), [w.from - 25 * 6e4, '밑밥 먼저 주고 수심 재기']]
  return `<ol class="tl">${T.filter(q => q[0] >= d.from && q[0] < d.from + 864e5).sort((a, b) => a[0] - b[0]).map(q => `<li class="${/시작/.test(q[1]) ? 'on' : ''}"><time>${hm(q[0])}</time>${esc(q[1])}</li>`).join('')}</ol>`
}
export function planView(app: HTMLElement) {
  const sp0 = S.species || 'gamseong', rg0 = S.region || 'geoje'
  app.innerHTML = `<div class="page"><h1>출조 계획</h1><form class="pf"><label>날짜<input type="date" name="date" value="${S.date}" min="${today()}" required></label><label>지역<select name="region">${options(REGIONS.map(r => [r.id, r.name]), rg0)}</select></label><label>어종<select name="species">${speciesOptions(sp0, '').replace(/<option value="".*?<\/option>/, '')}</select></label></form><div class="po" aria-live="polite"></div></div>`
  const f = $<HTMLFormElement>('.pf', app)!, out = $('.po', app)!
  const run = () => {
    const q = new FormData(f), date = String(q.get('date') || S.date), region = String(q.get('region')), sp = String(q.get('species')) as SpeciesId
    S.date = date < today() ? today() : date; S.region = region as typeof S.region; S.species = sp; keep()
    if (isClosed(DB.regs, sp, S.date)) { out.innerHTML = `<section class="vd k-ban"><h2>출조 금지</h2><ul><li class="bad">${speciesName(sp)} 금어기입니다. ${esc(DB.regs.species[sp].text)}.<small>${esc(DB.regs.law.name)} 별표 1</small></li></ul></section><p>다른 어종을 고르면 계획을 다시 짭니다.</p>`; return }
    const { ok, banned } = choose(S.date, region, sp), warn = banned.find(b => b.v.reasons.some(r => /발효 중/.test(r.text)))
    const bl = banned.length ? `<details class="bl"><summary>금지라서 뺀 곳 ${banned.length}곳</summary><ul>${banned.map(b => `<li><a href="#/spot/${b.p.id}">${esc(b.s.displayName)}</a><small>${esc(b.v.reasons[0].text)}</small></li>`).join('')}</ul></details>` : ''
    if (warn && !ok.length) { out.innerHTML = `<section class="vd k-ban"><h2>출조 금지</h2><ul>${warn.v.reasons.map(r => `<li class="bad">${esc(r.text)}<small>${esc(r.src)}</small></li>`).join('')}</ul></section>${bl}`; return }
    if (!ok.length) { out.innerHTML = `<div class="empty">${WAPPEN()}<h2>갈 만한 자리가 없습니다</h2><p>${esc(regionName(region))}에서 ${speciesName(sp)}이 확인된 자리가 없습니다. 어종이나 지역을 바꿔 보세요.</p></div>${bl}`; return }
    const list = ['구명조끼, 갯바위 신발, 헤드랜턴', '휴대폰 방수팩과 보조배터리', '신분증(낚싯배 승선명부)', '쓰레기봉투, 두레박', S.date.slice(5, 7) <= '03' || S.date.slice(5, 7) >= '11' ? '방한복과 여벌 옷' : '물 2리터 이상, 햇빛 가리개']
    out.innerHTML = `<h2>${md(S.date)} ${esc(regionName(region))} ${speciesName(sp)}</h2>${ok.every(x => x.v.kind === 'unknown') ? `<p class="warnline">${esc(ok[0].v.reasons[0].text)} 순서는 물때, 시즌, 수온만으로 정했습니다. 안전하다는 뜻이 아닙니다.</p>` : ''}${ok.every(x => x.v.score !== null && x.v.score < 35) ? '<p class="warnline">모두 권하지 않는 날입니다. 날짜를 바꿔 보세요.</p>' : ''}${ok.length < 3 ? `<p>조건에 맞고 금지되지 않은 자리가 ${ok.length}곳뿐입니다.</p>` : ''}
      ${ok.map((x, i) => `<section class="ch"><div class="chh"><b class="rk">${i + 1}</b><h3><a href="#/spot/${x.p.id}">${nm(x.s.displayName)}</a></h3>${verdictTag(x.v)}</div><p class="where">${ACCESS[x.s.access]}, ${x.d.mul ?? ''}</p><ul class="rs">${x.v.reasons.slice(0, 3).map(r => `<li class="${r.tone}">${esc(r.text)}</li>`).join('')}</ul><h4>시간표</h4>${timeline(x)}</section>`).join('')}
      <section><h3>${speciesName(sp)} 채비</h3><dl>${row('찌', g(sp, 'rig.floatType'))}${row('부력', g(sp, 'rig.buoyancy'))}${row('목줄', g(sp, 'rig.leader'))}${row('바늘', g(sp, 'rig.hook'))}${row('밑밥', g(sp, 'chum.mix'))}${row('밑밥 양', g(sp, 'chum.amount'))}</dl></section>
      <section><h3>준비물</h3><ul class="ck">${[...list, `${speciesName(sp)} 채비와 밑밥(위 표)`].map((t, i) => `<li><label><input type="checkbox" name="c${i}">${esc(t)}</label></li>`).join('')}</ul></section>${bl}`
  }
  f.onchange = run; f.onsubmit = e => { e.preventDefault(); run() }; run()
}
