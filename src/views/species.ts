import { DB } from '../lib/data.ts'
import { SPECIES, speciesName, type Fact, type Point, type SpRec, type SpeciesId } from '../lib/types.ts'
import { badge, esc, fishMark, row } from '../ui.ts'
export const g = (s: SpeciesId, k: string): Fact<any> | null => { const o = DB.guide?.species[s] as any; return k.split('.').reduce((x, y) => x?.[y], o) ?? null }
const LV = ['거의 없음', '가능', '좋음', '제철']
/** 어종별 열두 달. 막대 높이가 단계, 고리는 이 자리 기록이 있는 달 */
export function months(list: SpeciesId[], region: Point['region'], cur: number, rec: SpRec[] = []): string {
  const rows = list.map(s => {
    const f = (region === 'ulleung' ? g(s, 'monthsUlleung') : g(s, 'months')) as Fact<number[]> | null, c = DB.regs.species[s].closed, r = new Set(rec.filter(x => x.id === s).flatMap(x => x.months))
    return `<tr><th scope="row">${fishMark(s)}<span>${speciesName(s)}</span></th>${[...Array(12).keys()].map(i => { const no = c && i + 1 >= +c.from.slice(0, 2) && i + 1 <= +c.to.slice(0, 2), v = f?.value[i]; return `<td class="${i + 1 === cur ? 'now ' : ''}${r.has(i + 1) ? 'rec' : ''}" title="${i + 1}월 ${no ? '금어기' : v == null ? '자료 없음' : LV[v]}${r.has(i + 1) ? ', 이 자리 기록 있음' : ''}">${no ? '<b class="no">금</b>' : v == null ? '<span class="na">?</span>' : `<i class="lv l${v}"></i>`}</td>` }).join('')}</tr>`
  })
  return `<div class="mw"><table class="months"><thead><tr><th></th>${[...Array(12).keys()].map(i => `<th scope="col" class="${i + 1 === cur ? 'now' : ''}">${i + 1}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div><p class="key"><i class="lv l1"></i>가능 <i class="lv l2"></i>좋음 <i class="lv l3"></i>제철 <b class="no">금</b>금어기 ${rec.some(x => x.months.length) ? '<i class="rk0"></i>이 자리에서 낚인 달' : ''}</p><p class="note">막대는 공개 기사의 시즌을 단계로 옮긴 일반 값입니다 ${badge('C')}. 지역과 해마다 다릅니다.</p>`
}
export const rigRows = (s: SpeciesId) => ([['mainMethod', '낚시법'], ['rig.floatType', '찌'], ['rig.buoyancy', '찌 부력'], ['rig.sinker', '봉돌'], ['rig.mainLine', '원줄'], ['rig.leader', '목줄'], ['rig.hook', '바늘'], ['rig.rod', '낚싯대'], ['rig.depthSet', '수심 맞추기'], ['rig.hold', '견제']] as const).map(([k, n]) => row(n, g(s, k))).join('')
export const chumRows = (s: SpeciesId) => ([['chum.mix', '배합'], ['chum.amount', '양'], ['chum.interval', '던지는 간격'], ['chum.baitfish', '잡어 떼어 놓기'], ['chum.bait', '미끼']] as const).map(([k, n]) => row(n, g(s, k))).join('')
export const cell = (s: SpeciesId, k: string) => { const f = g(s, k); return f ? `${esc(f.value)} ${badge(f.grade)}` : '<span class="todo">확인 필요</span>' }
export const ALL = SPECIES.map(s => s.id)
