import type { AddProtocolAction } from 'maplibre-gl'
import { REGIONS } from '../lib/regions.ts'
/** 지역별 지형 묶음(<지역>.bin)에서 타일을 꺼낸다. 묶음 하나가 파일 하나라 한 번 받으면 신호가 없어도 열린다 */
interface Pack { idx: Record<string, [number, number]>; body: ArrayBuffer; base: number }
const got = new Map<string, Promise<Pack | null>>()
const load = (id: string) => { let p = got.get(id); if (!p) { p = fetch(`./data/geo/${id}.bin`).then(async r => { if (!r.ok) throw new Error(String(r.status)); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true); return { idx: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), body: b, base: 4 + n } }).catch(() => { got.delete(id); return null }); got.set(id, p) } return p }
const BOX: Record<string, [number, number, number, number]> = { jeju: [126.08, 33.08, 127.02, 33.62], chuja: [126.15, 33.85, 126.5, 34.06], ulleung: [130.76, 37.43, 131.0, 37.58], yeosu: [127.18, 33.98, 127.95, 34.8], namhae: [127.76, 34.62, 128.12, 34.98], geoje: [128.42, 34.5, 128.82, 35.08] }
export const regionBox = (id: string) => BOX[id]
const lon = (x: number, z: number) => (x / 2 ** z) * 360 - 180, lat = (y: number, z: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI
/** 빈 타일: 색을 칠하지 않도록 바다 깊이만 채운 1px */
class Missing extends Error {}
export const isMissing = (e: unknown) => /bf-missing/.test(String((e as Error)?.message ?? e))
export const demProtocol: AddProtocolAction = async q => {
  const [z, x, y] = q.url.replace(/^bfdem:\/\/[^/]+\//, '').split('/').map(Number), k = `${z}/${x}/${y}`
  const ids = z < 9 ? ['korea'] : REGIONS.map(r => r.id).filter(id => { const b = BOX[id]; return lon(x + 1, z) > b[0] && lon(x, z) < b[2] && lat(y, z) > b[1] && lat(y + 1, z) < b[3] })
  let best: ArrayBuffer | null = null
  for (const id of ids) { const p = await load(id), t = p?.idx[k]; if (t && (!best || t[1] > best.byteLength)) best = p!.body.slice(p!.base + t[0], p!.base + t[0] + t[1]) }
  if (!best) throw new Missing('bf-missing')
  return { data: best }
}
