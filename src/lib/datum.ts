/**
 * 수심 기준면 환산.
 * 수심 150m 격자(15142498)는 평균해면 기준, 조위는 기본수준면(DL) 기준이다. 둘을 그냥 더하면 1m 넘게 깊게 나온다.
 *   DL 기준 수심 = 평균해면 기준 수심 - (평균해면의 DL 위 높이)
 *   시간별 예상수심 = DL 기준 수심 + 조위
 */
export const depthMslToDl = (depthMslM: number, mslAboveDlCm: number) => depthMslM - mslAboveDlCm / 100
export const depthAt = (depthDlM: number, tideCm: number) => depthDlM + tideCm / 100
export const expectedDepth = (depthMslM: number, mslAboveDlCm: number, tideCm: number) => depthAt(depthMslToDl(depthMslM, mslAboveDlCm), tideCm)
/** "2.1~5.0", "3.0~17.1m", "0.1~3." → [2.1, 5.0] */
export function parseDepthRange(s: string): [number, number] | null {
  const n = (s.match(/\d+(?:\.\d*)?/g) ?? []).map(Number).filter(Number.isFinite)
  return n.length >= 2 ? [Math.min(n[0], n[1]), Math.max(n[0], n[1])] : n.length === 1 ? [n[0], n[0]] : null
}
