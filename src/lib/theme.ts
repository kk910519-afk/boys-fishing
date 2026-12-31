import { sunPos } from './sky.ts'
import { T, onTime } from './clock.ts'
export type Theme = 'auto' | 'day' | 'night'
const K = 'bf.theme'
export const theme = (): Theme => { try { return (localStorage.getItem(K) as Theme) || 'auto' } catch { return 'auto' } }
/** 자동은 고른 시각의 해를 따른다. 해가 지면 화면도 밤이 된다 */
export const isNight = () => { const t = theme(); return t === 'auto' ? sunPos(T.t, 34.3, 127.5).alt < -3 : t === 'night' }
let last: boolean | null = null
export function applyTheme() { const n = isNight(); if (n === last) return; last = n; document.documentElement.dataset.theme = n ? 'night' : 'day'; document.querySelector('meta[name=theme-color]')?.setAttribute('content', n ? '#06141c' : '#0b3a49') }
export const NEXT: Record<Theme, Theme> = { auto: 'day', day: 'night', night: 'auto' }
export const THEME_NAME: Record<Theme, string> = { auto: '자동', day: '낮', night: '밤' }
export function nextTheme(): Theme { const n = NEXT[theme()]; try { localStorage.setItem(K, n) } catch { /* 저장 불가 */ } last = null; applyTheme(); return n }
onTime(applyTheme)
