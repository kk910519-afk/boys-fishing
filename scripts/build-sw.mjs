// dist를 훑어 서비스워커를 만든다. 앱과 고정 자료는 미리 받아 두고, 매일 바뀌는 daily.json만 네트워크를 먼저 본다.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { at } from './build-static.mjs'
const D = at('dist'), files = fs.readdirSync(D, { recursive: true }).map(f => String(f).split(path.sep).join('/')).filter(f => fs.statSync(path.join(D, f)).isFile() && !/^(sw\.js|\.nojekyll)$|import-report|sample\.json/.test(f))
const h = crypto.createHash('sha256'); for (const f of files.filter(f => !f.endsWith('daily.json')).sort()) h.update(f).update(fs.readFileSync(path.join(D, f)))
const V = h.digest('hex').slice(0, 12)
fs.writeFileSync(path.join(D, 'sw.js'), `const V='bf-${V}',LIVE='bf-live',FILES=${JSON.stringify(['./', ...files.map(f => './' + f)])}
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>Promise.all(FILES.map(async f=>{const r=await fetch(f,{cache:'no-cache'});if(!r.ok)throw new Error(f+' '+r.status);if(f.endsWith('daily.json'))await (await caches.open(LIVE)).put(f,r);else await c.put(f,r)}))).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('bf-')&&x!==V&&x!==LIVE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',e=>{const q=e.request,u=new URL(q.url);if(q.method!=='GET'||u.origin!==location.origin)return
if(u.pathname.endsWith('/daily.json')){e.respondWith((async()=>{const c=await caches.open(LIVE),k='./data/daily.json';try{const r=await fetch(q,{cache:'no-cache',signal:AbortSignal.timeout(8000)});if(!r.ok)throw 0;await c.put(k,r.clone());return r}catch{return await c.match(k)||Response.error()}})());return}
e.respondWith((async()=>{const c=await caches.open(V),m=q.mode==='navigate'?await c.match("./index.html",{ignoreVary:true}):await c.match(q,{ignoreSearch:true,ignoreVary:true});return m||fetch(q)})())})
`)
const kb = files.reduce((a, f) => a + fs.statSync(path.join(D, f)).size, 0) / 1024
console.log(`sw.js ${V}: ${files.length}개 파일 ${kb.toFixed(0)}KB 미리 받기`)
