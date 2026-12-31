import type { Fact, Grade } from './lib/types.ts'
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const P: Record<string, string> = {
  map: '<path d="M9 4 3 6.5v13L9 17l6 2.5 6-2.5V4l-6 2.500z"/><path d="M9 4v13M15 6.500v13"/>', plan: '<rect x="4" y="5" width="16" height="15"/><path d="M4 10h16M8.500 3v4M15.500 3v4M8 14h4"/>', fish: '<path d="M3 12c3-5 9-6 13-2.500L21 6v12l-5-3.500C12 18 6 17 3 12z"/><path d="M7.500 11.500h.01"/>', log: '<path d="M6 3h12v18H6z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  star: '<path d="M7 3h10v18l-5-4-5 4z"/>', back: '<path d="M15 5l-7 7 7 7"/>', night: '<path d="M20 14.500A8.500 8.500 0 1 1 9.500 4a7 7 0 0 0 10.500 10.500z"/>', day: '<circle cx="12" cy="12" r="4.500"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M16.600 7.400l2.100-2.100"/>', layers: '<path d="M12 4 3 9l9 5 9-5z"/><path d="M3 14l9 5 9-5"/>', filter: '<path d="M4 6h16M7 12h10M10 18h4"/>', out: '<path d="M9 5H5v14h14v-4M13 5h6v6M19 5l-9 9"/>',
}
export const icon = (n: string) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`
export const GRADE_TEXT: Record<Grade, string> = { A: '공공데이터', B: '공개자료 2곳 이상 일치', C: '1곳 또는 일반론' }
export const badge = (g: Grade) => `<abbr class="gr gr-${g}" title="신뢰등급 ${g}: ${GRADE_TEXT[g]}">${g}</abbr>`
export const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return u } }
/** 등급과 기준일은 늘 보이고, 누르면 출처 링크가 펼쳐진다 */
export const srcLine = (f: Fact<unknown>) => `<details class="src"><summary>${badge(f.grade)} ${f.date ? esc(f.date) + ' 기준' : '기준일 미상'}, <u>출처 ${f.sources.length}곳</u></summary>${f.sources.map(u => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(host(u))}</a>`).join('')}</details>`
/** 이름과 괄호 설명을 나눠 적는다 */
export const nm = (s: string) => { const m = s.match(/^(.*?)\s*\((.*)\)$/); return m ? `${esc(m[1])} <small>${esc(m[2])}</small>` : esc(s) }
/** 받침에 맞춘 은/는 */
export const eun = (s: string) => { const c = s.charCodeAt(s.length - 1) - 0xac00; return s + (c >= 0 && c < 11172 && c % 28 ? '은' : '는') }
export const depthText = (raw: string) => raw.replace(/m/g, '').trim() + 'm'
export const TODO = '<p class="todo">현장 확인 필요</p>'
export const fact = (f: Fact | null | undefined) => (f ? `<p>${esc(f.value)}</p>${srcLine(f)}` : TODO)
export const row = (k: string, f: Fact | null | undefined) => `<div class="row"><dt>${k}</dt><dd>${fact(f)}</dd></div>`
/** 공공데이터에서 온 한 줄 */
export const official = (v: string, src: string, date: string, url = 'https://www.data.go.kr/data/15148580/fileData.do'): Fact => ({ value: v, grade: 'A', sources: [url], date: date || src })
export const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)
export const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)]
export function toast(t: string) { $('.toast')?.remove(); const e = document.createElement('div'); e.className = 'toast'; e.setAttribute('role', 'status'); e.textContent = t; document.body.append(e); setTimeout(() => e.remove(), 2600) }
/** 와펜: 글자 B의 두 배가 구멍찌 위아래 몸통이고, 두 구멍으로 원줄이 지난다 */
export const WAPPEN = (bg = 'round') => `<svg class="wappen" viewBox="0 0 512 512" role="img" aria-label="BOYS FISHING 와펜">${bg === 'full' ? '<rect width="512" height="512" fill="#08283b"/>' : '<circle cx="256" cy="256" r="250" fill="#08283b"/><circle cx="256" cy="256" r="250" fill="none" stroke="#e6ebe4" stroke-width="10"/>'}<g ${bg === 'full' ? 'transform="translate(51 51) scale(.8)"' : ''}><circle cx="256" cy="256" r="219" fill="none" stroke="#ff5a1f" stroke-width="9" stroke-dasharray="26 17.300"/><path d="M262 40v130M282 330v88c0 30-44 32-46 4" fill="none" stroke="#e6ebe4" stroke-width="9" stroke-linecap="round"/><path d="M160 112h104c62 0 96 30 96 72 0 30-16 50-42 62H160z" fill="#ff5a1f"/><path d="M160 262h166c40 12 60 38 60 70 0 46-38 74-104 74H160z" fill="#e6ebe4"/><path d="M160 262h166c14 4 26 10 35 18H160z" fill="#ffc52e"/><ellipse cx="262" cy="182" rx="40" ry="22" fill="#08283b"/><ellipse cx="280" cy="336" rx="46" ry="25" fill="#08283b"/><path d="M262 40v142" stroke="#e6ebe4" stroke-width="9"/><path d="M280 336q2 30 2 60" stroke="#08283b" stroke-width="9" fill="none"/></g></svg>`
export const hm = (t: number) => new Date(t + 9 * 3600e3 + 30000).toISOString().slice(11, 16)
export const md = (ymd: string) => `${+ymd.slice(5, 7)}월 ${+ymd.slice(8)}일(${'일월화수목금토'[new Date(ymd + 'T12:00:00+09:00').getUTCDay()]})`
