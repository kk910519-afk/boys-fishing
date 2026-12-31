import type { SpeciesId } from './types.ts'
import type { RegionId } from './regions.ts'
import { kstYmd } from './tide.ts'
/** 화면을 오가도 유지되는 선택 */
export interface Pick { date: string; region: RegionId | ''; species: SpeciesId | ''; access: '' | 'walk' | 'boat'; q: string; lure: boolean }
const K = 'bf.pick2'
export const today = () => kstYmd(Date.now())
export const S: Pick = (() => { const d: Pick = { date: today(), region: 'jeju', species: '', access: '', q: '', lure: true }; try { const o = JSON.parse(sessionStorage.getItem(K) ?? '{}'); return { ...d, ...o, q: '', date: today() } } catch { return d } })()
export const keep = () => { try { sessionStorage.setItem(K, JSON.stringify(S)) } catch { /* 저장 불가 */ } }
export const addDays = (ymd: string, n: number) => kstYmd(Date.parse(ymd + 'T12:00:00+09:00') + n * 864e5)
