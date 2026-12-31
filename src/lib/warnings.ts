/** 기상청 특보 문구 해석. 수집 스크립트와 앱이 함께 쓴다. */
export type Level = '경보' | '주의보' | '예비특보'
export interface Warning { kind: string; level: Level; areas: string[] }
/** 갯바위 출조를 막는 특보 종류. 한파·건조 등은 막지 않는다 */
export const BLOCKING = ['풍랑', '태풍', '강풍', '폭풍해일', '지진해일', '호우']
const norm = (s: string) => s.replace(/[\s·.,]/g, '')

/** "o 풍랑주의보 : 서해남부앞바다(가, 나), 제주도남서쪽안쪽먼바다" 줄들을 해석 */
export function parseWarningText(text: string): Warning[] {
  const out: Warning[] = []
  for (const line of text.split(/\n|(?=\s[o○ㅇ]\s)/)) {
    const m = line.match(/[o○ㅇ\-]?\s*([가-힣]+?)(경보|주의보)\s*[:：]\s*(.+)$/)
    if (!m) continue
    out.push({ kind: m[1], level: m[2] as Level, areas: splitAreas(m[3]) })
  }
  return out
}
/** 괄호 밖 쉼표로만 나눈다 */
export function splitAreas(s: string): string[] {
  const out: string[] = []; let d = 0, cur = ''
  for (const ch of s) {
    if (ch === '(') d++
    if (ch === ')') d--
    if (ch === ',' && d === 0) { out.push(cur.trim()); cur = '' } else cur += ch
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}
/**
 * 특보 구역 문구가 우리 해역(zones)이나 육상 구역(lands)을 덮는가.
 * "남해동부앞바다(거제시동부앞바다, 부산앞바다)"는 괄호 안만, "동해중부전해상"은 그 앞 이름의 모든 바다를 덮는다.
 */
export function covers(area: string, zones: string[], lands: string[]): boolean {
  const m = area.match(/^([^(]+)(?:\((.*)\))?$/)
  if (!m) return false
  const isSea = (x: string) => /(바다|해상)$/.test(x)
  const hit = (x: string) => isSea(x) ? seaHit(x) : lands.map(norm).some(n => n === x || (x.length > 1 && (n.startsWith(x) || x.startsWith(n))))
  const seaHit = (x: string) => {
    const z = zones.map(norm)
    if (z.includes(x)) return true
    if (x.endsWith('전해상')) return z.some(n => n.startsWith(x.slice(0, -3)))
    const kind = x.slice(-3)
    return z.some(n => n.endsWith(kind) && n.startsWith(x.slice(0, -3)))
  }
  const head = norm(m[1])
  if (!m[2]) return hit(head)
  const inner = splitAreas(m[2]).map(norm)
  if (inner.some(x => x.endsWith('제외'))) return hit(head) && !inner.some(x => hit(x.replace(/제외$/, '')) && inner.length === 1)
  return inner.some(hit)
}
/** 화면에 띄울, 이 자리를 막는 특보. 같은 종류가 경보와 주의보로 함께 걸리면 경보만 남긴다 */
export function blockingFor(w: Warning[], zones: string[], lands: string[]): Warning[] {
  const hit = w.filter(x => x.level !== '예비특보' && BLOCKING.includes(x.kind) && x.areas.some(a => covers(a, zones, lands)))
  return hit.filter(x => x.level === '경보' || !hit.some(y => y.kind === x.kind && y.level === '경보'))
}
/** HTML에서 발효 중인 특보만 꺼낸다. 주석에 남은 옛 문구를 읽지 않도록 주석부터 지운다 */
export function warningsFromHtml(html: string): { announced: string | null; effective: string | null; items: Warning[]; preliminary: string[] } | null {
  const t = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<br\s*\/?>/g, '\n').replace(/<\/(p|div|li|h\d)>/g, '\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/[ \t]+/g, ' ')
  if (!/특보\s*발효현황/.test(t)) return null
  const time = (label: string) => { const m = t.match(new RegExp(label + '\\s*:\\s*(\\d{4})년\\s*(\\d{1,2})월\\s*(\\d{1,2})일[^\\d]*(\\d{1,2}):(\\d{2})')); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}T${m[4].padStart(2, '0')}:${m[5]}:00+09:00` : null }
  const items = parseWarningText(t), none = /(발효\s*중인\s*(기상)?특보가?\s*없|특보\s*없음|없\s*음)/.test(t)
  if (!items.length && !none) return null
  return { announced: time('발표시각'), effective: time('발효시각'), items, preliminary: [...t.matchAll(/o\s*([^\n]*예비특보[^\n]*)/g)].map(m => m[1].trim()) }
}
