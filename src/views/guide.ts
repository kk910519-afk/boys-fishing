import { DB } from '../lib/data.ts'
import { SPECIES, speciesName, type SpeciesId } from '../lib/types.ts'
import { $$, badge, esc, row } from '../ui.ts'
import { S, today } from './common.ts'
import { chumRows, g, months, rigRows } from './spot.ts'
let cur: SpeciesId | '' = ''
export function guideView(app: HTMLElement) {
  const draw = () => {
    const all = SPECIES.map(s => s.id), head = `<h1>어종 도감</h1><div class="seg five">${[['', '비교'], ...SPECIES.map(s => [s.id, s.name])].map(([k, n]) => `<button data-k="${k}" aria-pressed="${k === cur}">${n}</button>`).join('')}</div>`
    const cell = (s: SpeciesId, k: string) => { const f = g(s, k); return f ? `${esc(f.value)} ${badge(f.grade)}` : '확인 필요' }
    app.innerHTML = `<div class="page guide">${head}${cur ? `<h2>${speciesName(cur)}</h2><dl>${row('습성', g(cur, 'habit'))}${row('구별', g(cur, 'idTip'))}${row('계절 이동', g(cur, 'migration'))}${row('입질층', g(cur, 'layer'))}${row('큰 씨알', g(cur, 'sizeSeason'))}${row('마릿수', g(cur, 'countSeason'))}<div class="row"><dt>규정</dt><dd><p>${esc(DB.regs.species[cur].text)}</p><p class="src">${badge('A')} ${esc(DB.regs.law.name)}, 시행 ${DB.regs.law.effective}</p></dd></div></dl><h3>월별</h3>${months([cur], null, +today().slice(5, 7))}<h3>채비</h3><dl>${rigRows(cur)}</dl><h3>밑밥</h3><dl>${chumRows(cur)}</dl>`
      : `<h2>월별 시즌</h2>${months(all, null, +today().slice(5, 7))}<h2>채비 비교</h2>${([['mainMethod', '낚시법'], ['layer', '입질층'], ['rig.buoyancy', '찌 부력'], ['rig.mainLine', '원줄'], ['rig.leader', '목줄'], ['rig.hook', '바늘'], ['rig.rod', '낚싯대']] as const).map(([k, n]) => `<table class="cmp"><caption>${n}</caption><tbody>${all.map(s => `<tr><th scope="row">${speciesName(s)}</th><td>${cell(s, k)}</td></tr>`).join('')}</tbody></table>`).join('')}<h2>금어기와 크기 제한</h2><table class="cmp"><tbody>${all.map(s => `<tr><th scope="row">${speciesName(s)}</th><td>${esc(DB.regs.species[s].text)}</td></tr>`).join('')}</tbody></table><p class="src">${badge('A')} ${esc(DB.regs.law.name)} 별표 1·2, ${esc(DB.regs.law.revision)}. ${esc(DB.regs.law.note)}</p>`}<p class="key">신뢰등급 ${badge('A')}공공데이터 ${badge('B')}공개자료 2곳 이상 일치 ${badge('C')}1곳 또는 일반론</p></div>`
    $$<HTMLButtonElement>('[data-k]', app).forEach(b => (b.onclick = () => { cur = b.dataset.k as SpeciesId | ''; app.scrollTop = 0; draw() }))
  }
  if (S.species) cur = S.species; draw()
}
