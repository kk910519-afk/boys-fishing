// 이미 깔린 크로미움을 찾아 쓴다(새로 내려받지 않는다)
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from 'playwright'
/** 점검이 화면을 수백 번 열어도 바깥 날씨 서비스를 부르지 않게 빈 답을 준다. 앱은 서버가 받아 둔 값을 쓴다(바로 받기는 fresh.mjs가 본다) */
export const quiet = c => c.route(/open-meteo\.com/, r => r.fulfill({ json: [] }))
export async function launch(opt = {}) {
  const own = chromium.executablePath(); if (process.env.CHROME_PATH || fs.existsSync(own)) return chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), ...opt })
  const dir = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), '.cache'), 'ms-playwright')
  for (const d of fs.readdirSync(dir).filter(x => /^chromium-\d+$/.test(x)).sort().reverse()) for (const e of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux64/chrome', 'chrome-linux/chrome']) if (fs.existsSync(path.join(dir, d, e))) return chromium.launch({ executablePath: path.join(dir, d, e), ...opt })
  throw new Error('크로미움을 찾지 못함')
}
