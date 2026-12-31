import type { RegionId } from './regions.ts'
import type { Phase } from './phase.ts'
import type { Warning } from './warnings.ts'
import type { TideExtreme } from './tide.ts'
export type { Warning }
export type SpeciesId = 'gamseong' | 'bengeo' | 'ginkkori' | 'chamdom' | 'doldom'
export const SPECIES: { id: SpeciesId; name: string }[] = [
  { id: 'gamseong', name: '감성돔' }, { id: 'bengeo', name: '벵에돔' }, { id: 'ginkkori', name: '긴꼬리벵에돔' }, { id: 'chamdom', name: '참돔' }, { id: 'doldom', name: '돌돔' },
]
export const speciesName = (id: string) => SPECIES.find(s => s.id === id)?.name ?? id
export type Grade = 'A' | 'B' | 'C'
export interface Fact<T = string> { value: T; grade: Grade; sources: string[]; date: string | null }
/** 자리 정확도. official=공공데이터 좌표, exact=이름 있는 지형, side=섬의 그쪽 해안, area=섬·마을까지만, none=지도에 표시할 근거 없음 */
export type Pos = 'official' | 'exact' | 'side' | 'area' | 'none'
export type Access = 'walk' | 'boat' | 'both' | 'unknown'
export interface Point {
  id: string; area: string; name: string; raw?: string; region: RegionId | null; admin: string; lat: number; lon: number; moved: number; offshore: number; pos: Pos; access: Access; alias?: string[]
  depth: [number, number] | null; depthRaw: string; bottom: string; tideRaw: string; phases: Phase[]; phaseSrc?: 'article'
  fish: { fish: string; methods: string[] }[]; species: SpeciesId[]; around?: SpeciesId[]; face: number | null; station: string; stationKm: number
  datum: { cm: number; name: string; km: number }; ban: string[]; isl?: { name: string; type: string; sure?: boolean }
  /** 루어·원투 기록만 있는 자리 */ lure?: boolean
  /** 근거가 있는 칸 수. 자세한 자리를 앞에 보이는 데 쓴다 */ n: number
}
export const FIELD_KEYS = ['bottom', 'footing', 'parking', 'path', 'seat', 'port', 'landing', 'withdraw', 'hazard', 'restriction', 'species', 'season', 'size', 'tide', 'drift', 'depth', 'rig', 'chum', 'headwind', 'feature'] as const
export type FieldKey = (typeof FIELD_KEYS)[number]
export interface Meta { grade: Grade; sources: string[]; date: string | null }
export interface Seat extends Meta { n?: string; label: string; depth?: string; flood?: string; ebb?: string; tide?: string; target?: string; rig?: string; note?: string }
/** 어종별 기록. months는 기사에 적힌 달만 */
export interface SpRec extends Meta { id: SpeciesId; months: number[]; text: string }
export interface Place { m: number; name: string; lat: number; lon: number }
export interface Near { park?: Place; wc?: Place; shop?: Place; road?: number }
/** 지역별 detail-<지역>.json에 담기는 한 자리의 자세한 자료 */
export interface Spot { id: string; curated?: boolean; matchNote: string; ref?: string; address?: string; others?: string; open: number[]; near?: Near; fields: Partial<Record<FieldKey, Fact | null>>; seats: Seat[]; rec: SpRec[] }
/** partial: 전면 금지는 아니지만 확인 전에는 권하지 않는 자리 */
export interface Closure { pointId: string; text: string; partial?: boolean; from?: string; to?: string; grade: Grade; sources: string[]; date: string | null }
export interface Regs { law: { name: string; effective: string; revision: string; url: string; checkedAt: string; note: string }; species: Record<SpeciesId, { closed: { from: string; to: string } | null; minCm: number | null; text: string }>; closures: Closure[]; notices: Fact[] }
export interface Src<T> { source: string; url: string; grade: Grade; ok: boolean; error?: string; fetchedAt: string | null; data: T | null }
export interface SeaRow { date: string; half: string; sky: string; wind: string; ws: [number, number] | null; wave: [number, number] | null }
/** 바다 격자 한 칸의 예보. cv·cd는 1시간, 나머지는 stepH 간격 */
export interface Cell { lat: number; lon: number;  ws: (number | null)[]; wd: (number | null)[]; gust: (number | null)[]; wave: (number | null)[]; swell: (number | null)[]; period: (number | null)[]; sdir: (number | null)[]; sst: (number | null)[]; cv?: (number | null)[]; cd?: (number | null)[] }
export interface Marine { t0: number; stepH: number; cells: Cell[] }
/** 조사원 예측조위(1시간 간격). near는 포인트별 예측 지점과 거리 */
export interface TidePoint { series: Record<string, { name: string; base: string; t0: number; h: number[] }>; near: Record<string, { uii: number; name: string; km: number }> }
export interface FishIdx { place: string; lat: number; lon: number; date: string; half: string; fish: string; index: string; cur?: [number, number] | null; wt?: [number, number] | null }
export interface Buoy { name: string; time: string | null; sst: number | null; wave: number | null; waveMax: number | null; period: number | null; ws: number | null; wd: string | null }
export interface Currents { stations: Record<string, { name: string; lat: number; lon: number }>; series: Record<string, [number, number | null, number][]>; near: Record<string, { code: string; km: number }> }
export interface Daily {
  generatedAt: string; sample?: boolean
  sources: {
    warnings: Src<{ announced: string | null; effective: string | null; items: Warning[]; preliminary: string[] }>
    sea: Src<Record<string, { zone: string; issued: string | null; rows: SeaRow[] }>>
    buoys: Src<Buoy[]>; marine: Src<Marine>; tides: Src<Record<string, TideExtreme[]>>; tidePoint: Src<TidePoint>; tideSeries: Src<Record<string, [number, number][]>>
    currents: Src<Currents>; depth: Src<Record<string, { near: { m: number; lat: number; lon: number; km: number }; grid: [number, number, number][] }>>
    fishingIndex: Src<FishIdx[]>
  }
}
export interface Guide {
  species: Record<SpeciesId, { [k: string]: Fact<any> | null | Record<string, Fact | null> } & { rig: Record<string, Fact | null>; chum: Record<string, Fact | null> }>
  situations: Record<string, Fact | null>; tidePhases: Record<string, Fact | null>; floatChoice: Record<string, Fact | null>; safety: Record<string, Fact | null>
}
