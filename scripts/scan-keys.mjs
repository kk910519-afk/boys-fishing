// 배포 폴더와 커밋 대상에 인증키가 섞였는지 본다. node scripts/scan-keys.mjs
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { at } from './build-static.mjs'
const env = fs.existsSync(at('.env')) ? fs.readFileSync(at('.env'), 'utf8') : '', K = [process.env.DATA_GO_KR_KEY, env.match(/^DATA_GO_KR_KEY=(.+)$/m)?.[1]?.trim()].filter(x => x && x.length > 5).flatMap(k => [k, encodeURIComponent(k), decodeURIComponent(k)])
const walk = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : []
const git = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '.'], { cwd: at('.'), encoding: 'utf8' }).split('\n').filter(Boolean).map(f => at(f)), files = [...new Set([...walk(at('dist')), ...git])].filter(f => fs.existsSync(f) && !/\.(png|woff2|zip|csv)$/.test(f))
const RE = [/serviceKey=(?!\*\*\*|\$\{|\[)[A-Za-z0-9%+/=]{20,}/i, /\b(ghp|gho|github_pat)_[A-Za-z0-9_]{20,}/, /DATA_GO_KR_KEY\s*[=:]\s*['"]?[A-Za-z0-9%+/]{20,}/], hit = []
for (const f of files) { const s = fs.readFileSync(f, 'utf8'); if (K.some(k => s.includes(k)) || RE.some(r => r.test(s))) hit.push(f) }
console.log(`파일 ${files.length}개 검사(등록된 키 ${K.length ? '대조함' : '없음, 형식으로만 검사'}): 키 노출 ${hit.length}건`, hit.join(' ')); process.exitCode = hit.length ? 1 : 0
