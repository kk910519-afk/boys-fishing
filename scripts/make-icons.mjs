// 와펜 SVG에서 앱 아이콘 PNG를 만든다. node scripts/make-icons.mjs
import fs from 'node:fs'
import { launch } from './browser.mjs'
import { at } from './build-static.mjs'
import { WAPPEN } from '../src/ui.ts'
const fix = s => s.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
fs.mkdirSync(at('public/icons'), { recursive: true }); fs.writeFileSync(at('public/icons/icon.svg'), fix(WAPPEN()))
const b = await launch(), p = await b.newPage()
for (const [n, s, bg] of [['icon-192', 192, 'round'], ['icon-512', 512, 'round'], ['maskable-512', 512, 'full'], ['apple-touch-icon', 180, 'full']]) { await p.setViewportSize({ width: s, height: s }); await p.setContent(`<style>*{margin:0}svg{display:block;width:${s}px;height:${s}px}</style>${WAPPEN(bg)}`); await p.screenshot({ path: at(`public/icons/${n}.png`), omitBackground: true }) }
await b.close(); console.log(fs.readdirSync(at('public/icons')).join(' '))
