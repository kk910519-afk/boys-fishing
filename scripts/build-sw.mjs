// dist를 훑어 서비스워커를 만든다. 앱과 고정 자료는 미리 받아 두고, 매일 바뀌는 now.json만 네트워크를 먼저 본다.
// 1판은 daily.json을 읽었다. 형식이 달라 같은 이름을 쓰면 아직 바뀌지 않은 1판 앱이 멈추므로 이름을 나눴다.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { at } from './build-static.mjs'
const D = at('dist'), files = fs.readdirSync(D, { recursive: true }).map(f => String(f).split(path.sep).join('/')).filter(f => fs.statSync(path.join(D, f)).isFile() && !/^(sw\.js|\.nojekyll)$|import-report|sample\.json/.test(f))
const hash = L => { const h = crypto.createHash('sha256'); for (const f of L.sort()) h.update(f).update(fs.readFileSync(path.join(D, f))); return h.digest('hex').slice(0, 12) }
// 지형은 14MB라 앱이 바뀔 때마다 다시 받지 않게 따로 담는다. 설치를 기다리게 하지 않고 뒤에서 받는다
const isGeo = f => f.startsWith('data/geo/') || f === 'data/etc.json', geo = files.filter(isGeo), app = files.filter(f => !isGeo(f)), V = hash(app.filter(f => !f.endsWith('now.json'))), G = hash(geo)
fs.writeFileSync(path.join(D, 'sw.js'), `const V='bf-${V}',G='bf-geo-${G}',LIVE='bf-now',FILES=${JSON.stringify(['./', ...app.map(f => './' + f)])},GEO=${JSON.stringify(geo.map(f => './' + f))}
async function fill(){const c=await caches.open(G);for(const f of GEO){if(await c.match(f))continue;try{const r=await fetch(f);if(r.ok)await c.put(f,r)}catch{return}}}
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>Promise.all(FILES.map(async f=>{const r=await fetch(f,{cache:'no-cache'});if(!r.ok)throw new Error(f+' '+r.status);if(f.endsWith('now.json'))await (await caches.open(LIVE)).put(f,r);else await c.put(f,r)}))).then(()=>self.skipWaiting())))
// 1판(spots.json이 있던 판)에서 올라온 휴대폰은 한 번만 스스로 새로 연다. 기록을 적는 화면은 그대로 둔다
self.addEventListener('activate',e=>e.waitUntil((async()=>{const k=await caches.keys(),old=k.filter(x=>x.startsWith('bf-')&&x!==V&&x!==G&&x!==LIVE);let v1=false;for(const x of old)if(await (await caches.open(x)).match('./data/spots.json'))v1=true
await Promise.all(old.map(x=>caches.delete(x)));await self.clients.claim()
if(v1)for(const w of await self.clients.matchAll({type:'window'}))if(!w.url.includes('#/log'))w.navigate(w.url).catch(()=>{})})()))
self.addEventListener('message',e=>{if(e.data==='geo')e.waitUntil(fill())})
self.addEventListener('fetch',e=>{const q=e.request,u=new URL(q.url);if(q.method!=='GET'||u.origin!==location.origin)return
if(u.pathname.endsWith('/now.json')){e.respondWith((async()=>{const c=await caches.open(LIVE),k='./data/now.json';try{const r=await fetch(q,{cache:'no-cache',signal:AbortSignal.timeout(8000)});if(!r.ok)throw 0;await c.put(k,r.clone());return r}catch{return await c.match(k)||Response.error()}})());return}
e.respondWith((async()=>{if(GEO.some(f=>u.pathname.endsWith(f.slice(1)))){const c=await caches.open(G),m=await c.match(q,{ignoreSearch:true,ignoreVary:true});if(m)return m;const r=await fetch(q);if(r.ok)e.waitUntil(c.put(q.url,r.clone()));return r}
const c=await caches.open(V),m=q.mode==='navigate'?await c.match("./index.html",{ignoreVary:true}):await c.match(q,{ignoreSearch:true,ignoreVary:true});return m||fetch(q)})())})
`)
const kb = L => (L.reduce((a, f) => a + fs.statSync(path.join(D, f)).size, 0) / 1024).toFixed(0)
console.log(`sw.js ${V}: 앱 ${app.length}개 ${kb(app)}KB, 지형 ${G} ${geo.length}개 ${kb(geo)}KB`)
