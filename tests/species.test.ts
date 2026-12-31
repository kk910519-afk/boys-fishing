import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { matches } from '../src/lib/find.ts'
import { REGIONS } from '../src/lib/regions.ts'
import { SPECIES, type Point, type SpeciesId, type Spot } from '../src/lib/types.ts'
const J = <T,>(f: string): T => JSON.parse(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'))
const points = J<Point[]>('public/data/points.json'), detail: Record<string, Spot> = Object.assign({}, ...REGIONS.map(r => J(`public/data/detail-${r.id}.json`)))
const WORD: Record<SpeciesId, RegExp> = { gamseong: /감성돔/, bengeo: /(?<!긴꼬리)벵에돔|뱅[어에]돔/, ginkkori: /긴꼬리/, chamdom: /참돔/, doldom: /돌돔/ }
/** 부정하는 말이 든 조각은 뺀다: "긴꼬리 여부 자료에 없음", "4대돔은 확인하지 못함" */
const NOT = /여부|없[음다고]|못함|못 ?찾|확인하지|자료에 없|뜸하|안 낚|드물게도 없/
const said = (t: string, s: SpeciesId) => t.replace(/\([^)]*(여부|없음)[^)]*\)/g, '').split(/(?<=[.。])\s+/).some(x => !NOT.test(x) && WORD[s].test(x))
const has = (p: Point, s: SpeciesId) => matches(p, { region: p.region!, species: s })
describe('어종 필터', () => {
  it('제주에서 긴꼬리벵에돔을 고르면 섭지코지 북쪽 갯바위(4번)와 마라도, 가파도가 나온다', () => {
    const r = points.filter(p => matches(p, { region: 'jeju', species: 'ginkkori' })); expect(r.map(p => p.id)).toContain('4'); for (const n of [/마라도/, /가파도/]) expect(r.some(p => n.test(p.name))).toBe(true)
  })
  it('손으로 조사한 자리의 대상어·시즌·씨알에 적힌 어종은 모두 필터에 걸린다', () => {
    const miss = points.filter(p => detail[p.id].curated).flatMap(p => SPECIES.filter(x => (['species', 'season', 'size'] as const).some(k => said(detail[p.id].fields[k]?.value ?? '', x.id)) && !has(p, x.id)).map(x => `${p.region} ${p.id} ${p.name}: ${x.name}`)); expect(miss).toEqual([])
  })
  it('자리마다 어종 기록이 있으면 그 어종 필터에 걸린다', () => { const miss = points.flatMap(p => detail[p.id].rec.filter(r => !has(p, r.id)).map(r => `${p.id} ${p.name}: ${r.id}`)); expect(miss).toEqual([]) })
  it('공공데이터 대상어도 맞춤법이 달라도 모두 걸린다', () => { const miss = points.flatMap(p => SPECIES.filter(x => p.fish.some(f => WORD[x.id].test(f.fish)) && !has(p, x.id)).map(x => `${p.id} ${p.name}: ${x.name}`)); expect(miss).toEqual([]) })
  it('지역별 결과를 더하면 전체와 같다(빠지는 자리가 없다)', () => { for (const s of ['', ...SPECIES.map(x => x.id)] as const) for (const access of ['', 'walk', 'boat'] as const) expect(REGIONS.reduce((n, r) => n + points.filter(p => matches(p, { region: r.id, species: s, access })).length, 0), `${s} ${access}`).toBe(points.filter(p => matches(p, { species: s, access })).length) })
})
