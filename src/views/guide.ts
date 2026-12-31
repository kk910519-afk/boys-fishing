import { DB } from '../lib/data.ts'
import { SPECIES, speciesName, type SpeciesId } from '../lib/types.ts'
import { stage } from '../map/stage.ts'
import { stripFor } from '../strip.ts'
import { $, $$, badge, esc, fishMark, row } from '../ui.ts'
import { S, keep, reveal, today } from './common.ts'
import { pageHead } from './chrome.ts'
import { ALL, cell, chumRows, g, months, rigRows } from './species.ts'
let cur: SpeciesId | '' = ''
/** 월별 표에서 제철(3단계) 달 */
const peak = (s: SpeciesId) => { const v = g(s, 'months')?.value as number[] | undefined, m = v?.flatMap((x, i) => (x === 3 ? [i + 1] : [])) ?? []; return m.length ? `제철 ${m.join(', ')}월` : '제철 확인 필요' }
/** 물기둥에 입질층을 칠한 그림. 글에서 표층·중층·바닥을 읽는다 */
/** 입질층 설명(guide.json)을 읽고 정한 층: 위, 가운데, 바닥 */
const LAYER: Record<SpeciesId, [boolean, boolean, boolean]> = { gamseong: [false, false, true], bengeo: [true, true, false], ginkkori: [true, false, false], chamdom: [true, true, true], doldom: [false, true, true] }
function layerBar(s: SpeciesId): string { const on = LAYER[s]; return g(s, 'layer') ? `<div class="lay" role="img" aria-label="입질층 ${['위', '가운데', '바닥'].filter((_, i) => on[i]).join(', ')}">${['위', '가운데', '바닥'].map((n, i) => `<span class="${on[i] ? 'on' : ''}">${n}</span>`).join('')}</div>` : '' }
export function guideView(app: HTMLElement) {
  stage.show(false); stripFor(null); if (S.species) cur = S.species
  const count = (s: SpeciesId) => DB.points.filter(p => p.species.includes(s)).length
  const law = (s: SpeciesId) => `<div class="row"><dt>규정</dt><dd><p>${esc(DB.regs.species[s].text)}</p><p class="src0">${badge('A')} ${esc(DB.regs.law.name)}, 시행 ${DB.regs.law.effective}</p></dd></div>`
  const draw = () => {
    const tabs = `<div class="chips in" role="group" aria-label="어종"><button class="chip" data-k="" aria-pressed="${!cur}">한눈에</button>${SPECIES.map(s => `<button class="chip fishy" data-k="${s.id}" aria-pressed="${s.id === cur}">${fishMark(s.id)}${s.name}</button>`).join('')}</div>`
    if (cur) {
      const s = cur, n = count(s), r = DB.regs.species[s]
      app.innerHTML = `<div class="page guide">${pageHead('도감')}${tabs}<div class="plate p-${s}"><img src="./fish/${s}.webp" alt="${speciesName(s)} 옆모습 그림" width="1180" height="640"><div class="cap"><h2>${speciesName(s)}</h2><p>${peak(s)}</p></div></div>
        <dl class="vit"><div><dt>기록 있는 포인트</dt><dd><b>${n}</b>곳</dd></div><div><dt>금어기</dt><dd><b>${r.closed ? `${+r.closed.from.slice(0, 2)}~${+r.closed.to.slice(0, 2)}` : '없음'}</b>${r.closed ? '월' : ''}</dd></div><div><dt>크기 제한</dt><dd><b>${r.minCm ?? '없음'}</b>${r.minCm ? 'cm 이하 금지' : ''}</dd></div></dl><a class="btn main wide" href="#/map" data-map="${s}">지도에서 ${speciesName(s)} 자리 보기</a>
        <section><h2>습성</h2><dl>${row('사는 곳', g(s, 'habit'))}${row('구별', g(s, 'idTip'))}${row('계절 이동', g(s, 'migration'))}${row('입질층', g(s, 'layer'))}</dl>${layerBar(s)}</section>
        <section><h2>시기</h2>${months([s], null, +today().slice(5, 7))}<dl>${row('큰 씨알', g(s, 'sizeSeason'))}${row('마릿수', g(s, 'countSeason'))}${law(s)}</dl></section><section><h2>채비</h2><dl>${rigRows(s)}</dl></section><section><h2>밑밥</h2><dl>${chumRows(s)}</dl></section><p class="note">물고기 그림은 이 앱이 계산으로 그린 것입니다. 실제 개체는 크기와 계절에 따라 빛깔이 다릅니다.</p></div>`
      $('[data-map]', app)!.onclick = () => { S.species = s; S.region ||= 'jeju'; keep() }
    } else app.innerHTML = `<div class="page guide">${pageHead('도감')}${tabs}<ul class="plates">${SPECIES.map(s => `<li><button data-k="${s.id}" class="p-${s.id}"><img src="./fish/${s.id}.webp" alt="" loading="lazy" width="1180" height="640"><span><b>${s.name}</b><small>${peak(s.id)}, 포인트 ${count(s.id)}곳</small></span></button></li>`).join('')}</ul>
        <section><h2>월별 시즌</h2>${months(ALL, null, +today().slice(5, 7))}</section><section><h2>채비 견주기</h2>${([['mainMethod', '낚시법'], ['layer', '입질층'], ['rig.buoyancy', '찌 부력'], ['rig.mainLine', '원줄'], ['rig.leader', '목줄'], ['rig.hook', '바늘'], ['rig.rod', '낚싯대']] as const).map(([k, n], i) => `<details class="fold" ${i ? '' : 'open'}><summary>${n}</summary><table class="cmp"><tbody>${ALL.map(s => `<tr><th scope="row">${speciesName(s)}</th><td>${cell(s, k)}</td></tr>`).join('')}</tbody></table></details>`).join('')}</section>
        <section><h2>전유동, 반유동, 잠수찌</h2><dl>${row('전유동', DB.guide?.floatChoice.jeonyudong)}${row('반유동', DB.guide?.floatChoice.banyudong)}${row('잠수찌', DB.guide?.floatChoice.jamsu)}</dl></section>
        <section><h2>금어기와 크기 제한</h2><table class="cmp"><tbody>${ALL.map(s => `<tr><th scope="row">${speciesName(s)}</th><td>${esc(DB.regs.species[s].text)}</td></tr>`).join('')}</tbody></table><p class="note">${badge('A')} ${esc(DB.regs.law.name)} 별표 1·2, ${esc(DB.regs.law.revision)}. ${esc(DB.regs.law.note)}</p></section></div>`
    $$('.chips', app).forEach(reveal)
  }
  app.addEventListener('click', e => { const b = (e.target as Element).closest<HTMLElement>('[data-k]'); if (!b) return; cur = b.dataset.k as SpeciesId | ''; draw(); app.scrollTop = 0 }); draw()
}
