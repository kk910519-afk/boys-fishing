import { icon } from '../ui.ts'
import { THEME_NAME, nextTheme, theme } from '../lib/theme.ts'
const pic = { auto: 'auto', day: 'day', night: 'night' } as const
export const themeButton = () => `<button class="ib thm" data-theme-btn aria-label="화면 밝기 ${THEME_NAME[theme()]}. 누르면 바뀜">${icon(pic[theme()])}</button>`
document.addEventListener('click', e => { const b = (e.target as Element).closest<HTMLElement>('[data-theme-btn]'); if (!b) return; const t = nextTheme(); b.innerHTML = icon(pic[t]); b.setAttribute('aria-label', `화면 밝기 ${THEME_NAME[t]}. 누르면 바뀜`); import('../ui.ts').then(u => u.toast(t === 'auto' ? '고른 시각의 해를 따라 바뀝니다' : `${THEME_NAME[t]} 화면으로 고정했습니다`)) })
export const pageHead = (title: string, extra = '') => `<header class="pt"><h1>${title}</h1>${extra}${themeButton()}</header>`
