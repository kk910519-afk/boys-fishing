import { DB, geo } from '../lib/data.ts'
import { dirName, angDiff } from '../lib/geo.ts'
import { dec } from '../map/style.ts'
import type { Point } from '../lib/types.ts'
import { currentAt } from '../lib/sea.ts'
import { $, $$, esc } from '../ui.ts'
type Flow = 'R' | 'L' | 'O' | 'I' | 'S'
const NAME: Record<Flow, string> = { L: '왼쪽으로', R: '오른쪽으로', O: '먼바다로', I: '발밑으로', S: '멈춤' }
const TIP: Record<Flow, string> = {
  R: '왼쪽 앞에 찌를 던지고 밑밥은 그보다 더 왼쪽, 조류가 오는 쪽에 줍니다. 미끼와 밑밥이 오른쪽에서 만납니다.', L: '오른쪽 앞에 찌를 던지고 밑밥은 그보다 더 오른쪽, 조류가 오는 쪽에 줍니다. 미끼와 밑밥이 왼쪽에서 만납니다.',
  O: '밑밥은 발밑에 주고 찌는 그 바로 앞에 던져 먼바다로 흘립니다. 뒷줄을 잡아 미끼가 먼저 내려가게 합니다.', I: '멀리 던져 발 앞으로 흘러오게 합니다. 줄이 늘어지지 않게 계속 감고, 발밑에서 걸리기 전에 거둡니다.', S: '물이 멈추면 밑밥을 한곳에 모아 주며 기다립니다. 조류가 다시 움직이면 바로 방향을 다시 고르세요.',
}
/** 발 앞이 위로 가게 돌린 평면도. 해안선은 실제 좌표가 있는 자리만 그린다, 던질 곳과 입질 자리는 일반 예시 */
export async function driftView(root: HTMLElement, p: Point, now: number) {
  const face = p.face, real = p.pos === 'official' || p.pos === 'exact', rings = p.region && real ? ((await geo(p.region)).land as number[][]).map(r => dec(r, 1e6).map(q => [q[1], q[0]] as [number, number])) : [], kx = 111320 * Math.cos((p.lat * Math.PI) / 180), a = ((face ?? 0) * Math.PI) / 180
  // 서 있는 곳은 가장 가까운 해안선 위
  let sx = 0, sy = 0, sd = 60; for (const r of rings) for (let i = 1; i < r.length; i++) { const ax = (r[i - 1][1] - p.lon) * kx, ay = (r[i - 1][0] - p.lat) * 110950, bx = (r[i][1] - p.lon) * kx, by = (r[i][0] - p.lat) * 110950, l = (bx - ax) ** 2 + (by - ay) ** 2, k = l ? Math.max(0, Math.min(1, -(ax * (bx - ax) + ay * (by - ay)) / l)) : 0, x = ax + k * (bx - ax), y = ay + k * (by - ay), d = Math.hypot(x, y); if (d < sd) { sd = d; sx = x; sy = y } }
  const xy = ([la, lo]: [number, number]) => { const x = (lo - p.lon) * kx - sx, y = (la - p.lat) * 110950 - sy; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)] as const }
  const K = 2.6, OX = 195, OY = 258, paths = rings.map(r => r.map(xy)).filter(r => r.some(q => Math.abs(q[0]) < 140 && q[1] > -80 && q[1] < 140)).map(r => 'M' + r.map(q => `${(OX + Math.max(-600, Math.min(600, q[0])) * K).toFixed(0)} ${(OY - Math.max(-500, Math.min(500, q[1])) * K).toFixed(0)}`).join('L') + 'Z').join('')
  const c = currentAt(DB.daily, p, now), rel = c && face !== null ? (((c.dir - face) % 360) + 360) % 360 : null
  let flow: Flow = rel === null ? 'R' : c!.ms < 0.05 ? 'S' : angDiff(rel, 0) <= 45 ? 'O' : angDiff(rel, 180) <= 45 ? 'I' : rel < 180 ? 'R' : 'L'
  const P = (x: number, y: number) => [OX + x * K, OY - y * K] as const
  const G: Record<Flow, { bait: [number, number]; cast: [number, number]; to: [number, number]; mid: [number, number] }> = {
    R: { bait: [-30, 14], cast: [-16, 34], to: [40, 40], mid: [12, 44] }, L: { bait: [30, 14], cast: [16, 34], to: [-40, 40], mid: [-12, 44] }, O: { bait: [-5, 9], cast: [6, 20], to: [8, 74], mid: [10, 46] }, I: { bait: [-14, 46], cast: [2, 66], to: [4, 20], mid: [8, 42] }, S: { bait: [-6, 24], cast: [8, 32], to: [12, 38], mid: [10, 36] },
  }
  const draw = () => {
    const g = G[flow], b = P(...g.bait), s = P(...g.cast), e = P(...g.to), m = P(...g.mid), an = Math.atan2(e[1] - m[1], e[0] - m[0]), north = ((-(face ?? 0) % 360) + 360) % 360
    const ah = `M${e[0] - 13 * Math.cos(an - 0.5)} ${e[1] - 13 * Math.sin(an - 0.5)}L${e[0]} ${e[1]}L${e[0] - 13 * Math.cos(an + 0.5)} ${e[1] - 13 * Math.sin(an + 0.5)}`
    const lab = (x: number, y: number, t: string, dx: number, dy: number) => { const w = t.length * 13 + 10, lx = Math.max(w / 2 + 4, Math.min(386 - w / 2, x + dx)); return `<g class="lb"><rect x="${lx - w / 2}" y="${y + dy - 15}" width="${w}" height="21"/><text x="${lx}" y="${y + dy}">${t}</text></g>` }
    $('.dv', root)!.innerHTML = `<svg viewBox="0 0 390 330" role="img" aria-label="흘림 평면도. 조류 ${NAME[flow]}. ${TIP[flow]}"><rect width="390" height="330" class="w"/><path d="${paths || 'M0 268H390V330H0Z'}" class="ld"/>
      ${flow === 'S' ? '' : [0, 1, 2].map(i => { const q = flow === 'O' ? [70 + i * 125, 70] : flow === 'I' ? [70 + i * 125, 50] : [60 + i * 130, 60 + (i % 2) * 14], r = { R: 90, L: 270, O: 0, I: 180, S: 0 }[flow]; return `<path class="fw" transform="translate(${q[0]} ${q[1]}) rotate(${r})" d="M0 18V-16M-7 -8L0 -17L7 -8"/>` }).join('')}
      <ellipse class="bite" cx="${(m[0] + e[0]) / 2}" cy="${(m[1] + e[1]) / 2}" rx="${flow === 'O' || flow === 'I' ? 24 : 40}" ry="${flow === 'O' || flow === 'I' ? 34 : 20}"/>
      ${flow === 'S' ? '' : `<path class="tr" d="M${s[0]} ${s[1]}Q${m[0]} ${m[1]} ${e[0]} ${e[1]}"/><path class="tr h" d="${ah}"/>`}
      <path class="rod" d="M${OX} ${OY + 4}L${s[0]} ${s[1]}"/><circle class="me" cx="${OX}" cy="${OY + 4}" r="8"/>
      <g class="bt">${[[0, 0], [9, 5], [-8, 6], [3, 11], [-4, -7], [9, -6]].map(q => `<circle cx="${b[0] + q[0]}" cy="${b[1] + q[1]}" r="3"/>`).join('')}</g>
      <g transform="translate(${s[0]} ${s[1]})" class="fl"><path class="fa" d="M-9 0C-9 -9 -5 -14 0 -14S9 -9 9 0Z"/><path class="fb" d="M-9 0H9C9 8 4 12 0 12S-9 8 -9 0Z"/></g>
      ${lab(s[0], s[1], '찌', flow === 'L' ? 34 : -34, flow === 'I' ? -8 : -6)}${lab(b[0], b[1], '밑밥', flow === 'L' ? 30 : -34, 30)}${lab((m[0] + e[0]) / 2, (m[1] + e[1]) / 2, '예상 입질', 0, flow === 'O' || flow === 'I' ? -44 : -30)}${lab(OX, OY, '나', 34, 14)}
      <g transform="translate(30 296) rotate(${north})" class="no"><path d="M0 14V-12M-5 -5L0 -13L5 -5"/><text y="-17" transform="rotate(${-north} 0 -17)">북</text></g></svg>`
    $('.dt', root)!.textContent = TIP[flow]
    $$<HTMLButtonElement>('[data-f]', root).forEach(x => x.setAttribute('aria-pressed', String(x.dataset.f === flow)))
  }
  root.innerHTML = `<p class="eg">${real ? '일반 예시입니다. 해안선만 실제이고, 던질 곳과 입질 자리는 이 자리에서 확인된 정보가 아닙니다.' : '일반 예시입니다. 정확한 자리가 확인되지 않아 해안선도 그리지 않았습니다.'}</p><p class="q">지금 앞에서 본 조류는 어느 쪽으로 가나요?</p><div class="seg">${(['L', 'R', 'O', 'I', 'S'] as Flow[]).map(k => `<button data-f="${k}">${NAME[k]}</button>`).join('')}</div><div class="dv"></div><p class="dt"></p>
    <p class="note">${c && face !== null ? `처음 고른 방향은 ${dirName(c.dir)}쪽 ${c.ms.toFixed(2)}m/s에서 왔습니다(${esc(c.src)}). 갯바위 앞 물길은 다를 수 있으니 눈으로 본 방향을 고르세요.` : '조류 방향 자료가 없어 오른쪽을 예로 들었습니다. 눈으로 본 방향을 고르세요.'}${face === null ? ' 바다가 여러 쪽으로 열린 자리라 북쪽을 위로 뒀습니다.' : ''} 수중여와 물골은 표시하지 않습니다. 현장 확인 필요.</p>`
  $$<HTMLButtonElement>('[data-f]', root).forEach(x => (x.onclick = () => { flow = x.dataset.f as Flow; draw() })); draw()
}
