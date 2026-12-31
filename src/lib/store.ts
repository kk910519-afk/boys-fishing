/** 기기에만 저장한다(IndexedDB). 서버로 보내는 코드는 없다. */
export interface Log { id: string; date: string; place: string; pointId: string | null; species: string; cm: number | null; count: number | null; mul: string; sst: number | null; rig: string; memo: string; photos: Blob[] }
export interface MySpot { id: string; name: string; lat: number; lon: number; memo: string }
type Store = 'logs' | 'spots'
let db: Promise<IDBDatabase> | null = null
const open = () => (db ??= new Promise((ok, no) => { const r = indexedDB.open('boys-fishing', 1); r.onupgradeneeded = () => { r.result.createObjectStore('logs', { keyPath: 'id' }); r.result.createObjectStore('spots', { keyPath: 'id' }) }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) }))
async function tx<T>(s: Store, mode: IDBTransactionMode, f: (o: IDBObjectStore) => IDBRequest): Promise<T> { const d = await open(); return new Promise((ok, no) => { const r = f(d.transaction(s, mode).objectStore(s)); r.onsuccess = () => ok(r.result as T); r.onerror = () => no(r.error) }) }
export const all = <T extends Log | MySpot>(s: Store) => tx<T[]>(s, 'readonly', o => o.getAll())
export const put = (s: Store, v: Log | MySpot) => tx<void>(s, 'readwrite', o => o.put(v))
export const del = (s: Store, id: string) => tx<void>(s, 'readwrite', o => o.delete(id))
export const uid = () => crypto.randomUUID()
const K = 'bf.saved'
export const saved = (): string[] => { try { return JSON.parse(localStorage.getItem(K) ?? '[]') } catch { return [] } }
export const toggleSaved = (id: string) => { const s = saved(), n = s.includes(id) ? s.filter(x => x !== id) : [...s, id]; localStorage.setItem(K, JSON.stringify(n)); return n.includes(id) }
const b64 = (b: Blob) => new Promise<string>(ok => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.readAsDataURL(b) })
export async function exportAll(): Promise<string> {
  const logs = await all<Log>('logs')
  return JSON.stringify({ app: 'BOYS FISHING', version: 1, exportedAt: new Date().toISOString(), saved: saved(), spots: await all<MySpot>('spots'), logs: await Promise.all(logs.map(async l => ({ ...l, photos: await Promise.all(l.photos.map(b64)) }))) }, null, 1)
}
export async function importAll(text: string): Promise<number> {
  const j = JSON.parse(text); if (j?.app !== 'BOYS FISHING' || !Array.isArray(j.logs)) throw new Error('BOYS FISHING에서 내보낸 파일이 아닙니다')
  for (const s of j.spots ?? []) await put('spots', s)
  for (const l of j.logs) await put('logs', { ...l, photos: await Promise.all((l.photos ?? []).filter((x: string) => /^data:image\//.test(x)).map(async (x: string) => (await fetch(x)).blob())) })
  localStorage.setItem(K, JSON.stringify([...new Set([...saved(), ...(j.saved ?? [])])]))
  return j.logs.length
}
/** 사진은 긴 변 1280px로 줄여 저장 */
export async function shrink(f: File): Promise<Blob> { const b = await createImageBitmap(f), k = Math.min(1, 1280 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = b.width * k; c.height = b.height * k; c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height); return new Promise(ok => c.toBlob(x => ok(x!), 'image/jpeg', 0.82)) }
