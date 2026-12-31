// 예약 실행이 지금 자료를 새로 받을 차례인지 정한다. GitHub 예약은 늦거나 빠지는 일이 잦아 20분마다 부르고, 실제로는 한 시간에 한 번만 받는다.
import fs from 'node:fs'
/** 특보를 받은 지 이만큼 지나면 새로 받는다 */
export const EVERY_MIN = 45
export function due(event, live, now = Date.now()) {
  if (event !== 'schedule') return true
  const w = live?.sources?.warnings; if (!w?.ok || !w.fetchedAt) return true
  return !(now - Date.parse(w.fetchedAt) < EVERY_MIN * 6e4)
}
const day = t => new Date(t + 9 * 36e5).toISOString().slice(0, 10)
/** 저장소에 남긴 자료가 오늘(한국 날짜) 것이 아니면 남긴다 */
export const saveToday = (generatedAt, now = Date.now()) => !generatedAt || day(Date.parse(generatedAt)) !== day(now)
if (process.argv[1]?.endsWith('due.mjs')) {
  let live = null; try { const [o, r] = process.env.GITHUB_REPOSITORY.split('/'), q = await fetch(`https://${o}.github.io/${r}/data/now.json`, { cache: 'no-store', signal: AbortSignal.timeout(30000) }); if (q.ok) live = await q.json() } catch (e) { console.log('배포본을 읽지 못함:', e.message) }
  const run = due(process.env.GITHUB_EVENT_NAME, live); console.log(`배포본의 특보: ${live?.sources?.warnings?.fetchedAt ?? '없음'}에 받음 → ${run ? '새로 받는다' : '아직 새것이라 건너뛴다'}`)
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `run=${run}\n`)
}
