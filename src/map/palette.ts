/** 해 높이에 따라 바뀌는 바다와 땅의 색. 낮, 노을, 밤 세 벌 사이를 섞는다 */
type RGB = [number, number, number]
const h = (s: string): RGB => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)) as RGB
const css = (c: RGB, a = 1) => `rgba(${c.map(Math.round).join(',')},${a})`
export const SEA = [0, 4, 10, 20, 35, 60, 100, 150], LAND = [0, 60, 200, 500, 900, 1400, 1900]
interface Set { sea: RGB[]; land: RGB[]; shade: RGB; light: RGB; accent: RGB; coast: RGB; glow: RGB; road: RGB; label: RGB; halo: RGB; sky: RGB; haze: RGB; line: RGB; ex: number }
const mk = (o: Record<string, string | number>): Set => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? v : v.includes(' ') ? v.split(' ').map(h) : h(v)])) as unknown as Set
export const DAY = mk({ sea: '#b9ece0 #8fdcd6 #5cc3cb #35a5ba #1f86a6 #15678f #0f4c78 #0b3a63', land: '#dfe0bd #c3cf9c #9fb87f #7f9d6b #7b8d68 #9c9782 #d8d3c6', shade: '#24372f', light: '#fffdf0', accent: '#3d4f3a', coast: '#ffffff', glow: '#d8f7ee', road: '#fffdf4', label: '#12303b', halo: '#f4fbf8', sky: '#7cc3e6', haze: '#dff1f5', line: '#e9fbff', ex: 0.55 })
export const DUSK = mk({ sea: '#ffd9b0 #f0b89c #cf9698 #a17b98 #755f90 #51487f #373769 #282a56', land: '#d8b48e #bf9a7c #a0806f #846a66 #75605f #8d766d #c7a894', shade: '#241a3a', light: '#ffd9a0', accent: '#4b3350', coast: '#ffe6c4', glow: '#ffcf9f', road: '#ffe9cf', label: '#fff3e2', halo: '#3a2a4a', sky: '#f0a27c', haze: '#ffd2a6', line: '#ffe4cf', ex: 0.7 })
export const NIGHT = mk({ sea: '#2c7f88 #21666f #174f5c #113e4d #0d3040 #0a2534 #081c2a #061622', land: '#25353a #293a3d #2e3f40 #354644 #3e4d4b #4c5958 #68716f', shade: '#03070b', light: '#9cc3d2', accent: '#0a141a', coast: '#79cfd0', glow: '#1f6b75', road: '#6d7f7c', label: '#e3efef', halo: '#07161f', sky: '#0a1d2e', haze: '#143247', line: '#8fd6de', ex: 0.6 })
const mix = (a: RGB, b: RGB, t: number): RGB => a.map((v, i) => v + (b[i] - v) * t) as RGB
const blend = (a: Set, b: Set, t: number): Set => Object.fromEntries(Object.keys(a).map(k => { const x = (a as any)[k], y = (b as any)[k]; return [k, typeof x === 'number' ? x + (y - x) * t : Array.isArray(x[0]) ? x.map((v: RGB, i: number) => mix(v, y[i], t)) : mix(x, y, t)] })) as unknown as Set
const st = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** alt: 해 높이(도) */
export function palette(alt: number) {
  const s = alt >= 1 ? blend(DUSK, DAY, st(1, 14, alt)) : blend(NIGHT, DUSK, st(-11, 1, alt))
  const ramp = (at: number[], c: RGB[], neg: boolean, a: (i: number) => number) => { const p = at.map((v, i) => [neg ? -v : v, css(c[i], a(i))] as const); return ['interpolate', ['linear'], ['elevation'], ...(neg ? [...p].reverse() : p).flat()] }
  return { sea: ramp(SEA, s.sea, true, () => 1), land: ['interpolate', ['linear'], ['elevation'], 0, css(s.land[0], 0), 12, css(s.land[0], 0.7), ...LAND.slice(1).flatMap((v, i) => [v, css(s.land[i + 1])])], base: css(s.land[0]), deep: css(s.sea[7]), shade: css(s.shade), light: css(s.light), accent: css(s.accent), coast: css(s.coast), glow: css(s.glow), road: css(s.road), label: css(s.label), halo: css(s.halo, 0.9), sky: css(s.sky), haze: css(s.haze), line: css(s.line), ex: s.ex, dark: alt < 3 }
}
export type Palette = ReturnType<typeof palette>
