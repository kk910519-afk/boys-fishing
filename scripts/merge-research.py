"""기사에서 뽑아 원문과 대조한 포인트를 앱 자료로 합친다(한 번 실행하고 결과를 커밋).
사용: python scripts/merge-research.py <자료 폴더>   자료 폴더: work/결과_*.json, work/교정_*.json, coast/, geo/
위치는 기사에 나온 수준까지만 정한다. exact=이름 있는 지형, side=섬의 어느 쪽 해안, area=섬·마을까지만, none=지도에 표시하지 않음"""
import collections,csv,glob,importlib.util,json,math,os,re,sys
from pathlib import Path
from shapely.geometry import Point,LineString,Polygon
from shapely.strtree import STRtree
from shapely import affinity
sys.stdout.reconfigure(encoding='utf-8'); R=Path(__file__).parent.parent; SRC=Path(sys.argv[1]); W=SRC/'work'
sp=importlib.util.spec_from_file_location('pt',Path(__file__).parent/'prepare-terrain.py'); pt=importlib.util.module_from_spec(sp); sp.loader.exec_module(pt)
DIR={'북':0,'북동':45,'동':90,'남동':135,'남':180,'남서':225,'서':270,'북서':315}
FIX=json.load(open(R/'data/curated/research-fix.json',encoding='utf-8')) if (R/'data/curated/research-fix.json').exists() else {}
prot=json.load(open(R/'data/verify/protected-isl.json',encoding='utf-8'))
KIND={}
for f in glob.glob(str(W/'지명_*.tsv')):
    for l in open(f,encoding='utf-8').read().split('\n')[1:]:
        a=l.split('\t')
        if len(a)>3: KIND.setdefault((a[1],a[2],a[3]),a[0])
off={p['id']:p for p in json.load(open(R/'public/data/points.json',encoding='utf-8')) if p['id'].isdigit()}
# 1. 결과와 교정을 합친다
cor={}
for f in glob.glob(str(W/'교정_*.json')):
    for x in json.load(open(f,encoding='utf-8')): cor[(x['file'],x['key'])]=x
for i in (1,2,3):
    for x in json.load(open(W/f'판정_{i}.json',encoding='utf-8')):
        if x['ok']: cor.setdefault((x['file'],x['key']),{'ok':True})
items=collections.defaultdict(list); st=collections.Counter(); missing=[]
for f in sorted(glob.glob(str(W/'결과_*.json')))+[str(W/'추가_chuja_담당밖_여.json')]:
    n=os.path.basename(f)[:-5]; r=n.split('_')[1]
    for p in json.load(open(f,encoding='utf-8')):
        c=cor.get((n,p['key']))
        if c is None: missing.append((n,p['key'])); st['미대조']+=1
        elif c.get('drop'): st['뺌']+=1; continue
        elif c.get('item'): p=c['item']; st['고침']+=1
        else: st['맞음']+=1
        items[r].append(p)
print(dict(st)); 
if missing and '--초안' not in sys.argv: print('원문과 대조하지 않은 항목이 있어 멈춤',missing[:5],len(missing)); sys.exit(1)
# 해양수산부 무인도서 목록의 이름과 좌표. 기사에 섬·여 이름은 있는데 지도에서 못 찾은 자리를 여기서 찾는다
ISL=[]
for u,v in (json.load(open(SRC/'isl.json',encoding='utf-8')) if (SRC/'isl.json').exists() else {}).items():
    if v:
        q=[x.strip() for x in re.split(r'[(),]',v[0]) if len(x.strip())>1]
        if q: ISL.append((set(q),v[1],v[2],int(u),q[0]))
SIDE=re.compile(r'(북동|남동|남서|북서|동남|서남|서북|동북|동|서|남|북)(?:쪽|단|벽|측)'); SFIX={'동남':'남동','서남':'남서','서북':'북서','동북':'북동'}
def by_name(r,p):
    b=pt.REG[r]; c=[x for x in ISL if b[1]<=x[1]<=b[3] and b[0]<=x[2]<=b[2]]; best=[]
    for x in c:
        for n in x[0]:
            for t in [p['name'],*(p.get('aliases') or [])]:
                if t==n or t.startswith(n+' ') or t.startswith(n+'('): best.append((len(n),n,x))
    if not best: return None
    L=max(best,key=lambda k:k[0])[0]; T={k[2][3]:k for k in best if k[0]==L}
    if len(T)!=1: return None  # 같은 이름의 섬이 둘 이상이면 정하지 않는다
    _,n,x=next(iter(T.values())); m=SIDE.search(p['name']); d=m and SFIX.get(m[1],m[1])
    return dict(ref=x[4],lat=x[1],lon=x[2],side=d,err='near' if d else 'area',why=f'해양수산부 무인도서 목록의 {x[4]} 좌표'+(f'에서 이름에 적힌 {d}쪽 해안' if d else ''))
norm=lambda s:re.sub(r'[\s()·~.,\'"①②③④⑤⑥⑦⑧]|갯바위|포인트|일대|방파제','',s)
def merge(a,b):
    """b를 a에 더한다. 출처 번호를 다시 매기고, 빈 칸만 채운다"""
    ix=[]
    for s in b['sources']:
        k=next((i for i,x in enumerate(a['sources']) if x['url']==s['url']),None)
        if k is None: a['sources'].append(s); k=len(a['sources'])-1
        ix.append(k)
    re_=lambda o:{**o,'s':[ix[i] for i in o['s']]}
    have={x['id'] for x in a['species']}; a['species']+=[re_(x) for x in b['species'] if x['id'] not in have]
    for k,v in b['fields'].items():
        if k not in a['fields']: a['fields'][k]=re_(v)
    ha={(x.get('label'),x.get('target')) for x in a.get('seats') or []}; a['seats']=(a.get('seats') or [])+[re_(x) for x in b.get('seats') or [] if (x.get('label'),x.get('target')) not in ha]
    a['aliases']=sorted({*a.get('aliases',[]),*b.get('aliases',[]),b['name']}-{a['name']}); a['others']=a.get('others') or b.get('others'); a['address']=a.get('address') or b.get('address')
    if a.get('lure') and not b.get('lure'): a.pop('lure')
    if a['access']=='unknown': a['access']=b['access']
    if not a.get('loc') or (a['loc'].get('err')=='area' and b.get('loc') and b['loc'].get('err')!='area'): a['loc']=b.get('loc') or a.get('loc')
for r,L in items.items():
    out=[]; seen={}
    for p in L:
        if not p.get('loc'):
            p['loc']=by_name(r,p) or next((dict(v) for k,v in FIX.get('loc',{}).get(r,{}).items() if p['name'].startswith(k)),None); st['섬 목록으로 찾음']+=bool(p['loc'])
        p['fields']=p.get('fields') or {}; p['species']=p.get('species') or []
        for k,v in list(p['fields'].items()):
            if not v or not v.get('v'): p['fields'].pop(k)
        lo=p.get('loc') or {}; keys=[('n',norm(p['name']))]+([('o',str(lo['official']))] if lo.get('official') else [])
        t=next((seen[k] for k in keys if k in seen),None)
        if t is None: t=next((seen[('n',norm(x))] for x in FIX.get('same',{}).get(r,{}).get(p['name'],[]) if ('n',norm(x)) in seen),None)
        if t is not None: print(f'  합침 {r}: {p["name"]} → {t["name"]}'); merge(t,p)
        else: out.append(p); t=p
        for k in keys: seen[k]=t
    items[r]=out
print('섬 목록으로 찾음',st['섬 목록으로 찾음'])
# 2. 위치
def near_infra(o,la,lo,kx,ky):
    d=lambda a,b:math.hypot((a-la)*ky,(b-lo)*kx); res={}
    def pick(f,lim):
        b=None
        for e in o['poi']:
            t=e.get('tags',{})
            if not f(t): continue
            a=e.get('lat') or e.get('center',{}).get('lat'); c=e.get('lon') or e.get('center',{}).get('lon')
            if a is None: continue
            m=d(a,c)
            if m<=lim and (b is None or m<b[0]): b=(m,t.get('name') or '',a,c)
        return b and dict(m=round(b[0]/10)*10,name=b[1],lat=round(b[2],5),lon=round(b[3],5))
    pk=pick(lambda t:t.get('amenity')=='parking' and t.get('access') not in('private','no','customers'),1200); wc=pick(lambda t:t.get('amenity')=='toilets',1200); shop=pick(lambda t:t.get('shop') in('fishing','outdoor'),12000)
    if pk: res['park']=pk
    if wc: res['wc']=wc
    if shop: res['shop']=shop
    if 'tree' not in o:
        L=[LineString([(p['lon']*kx,p['lat']*ky) for p in w['geometry']]) for w in o['ways'] if w['tags'].get('highway') and len(w['geometry'])>1]; o['tree']=(STRtree(L),L)
    T,L=o['tree']; q=Point(lo*kx,la*ky); k=T.nearest(q) if L else None; rd=None if k is None else L[k].distance(q)
    if rd is not None and rd<3000: res['road']=round(rd/10)*10
    return res
stat=collections.Counter()
for r,L in items.items():
    P,_=pt.coast(r); o=json.load(open(SRC/f'geo/osm-{r}.json',encoding='utf-8')); s,n=pt.REG[r][1],pt.REG[r][3]; la0=(s+n)/2; kx=111320*math.cos(math.radians(la0)); ky=110950
    M=[affinity.affine_transform(p,[kx,0,0,ky,0,0]) for p in P]; T=STRtree(M); PR=[x for x in prot if s-.05<x[3]<n+.05 and pt.REG[r][0]-.05<x[4]<pt.REG[r][2]+.05]
    land=lambda q:any(M[i].contains(q) for i in T.query(q))
    def island(q,lim=400):
        c=[(M[i].distance(q),i) for i in T.query(q.buffer(lim))]; c=[x for x in c if x[0]<=lim]; return min(c)[1] if c else None
    # 보전 무인도서 좌표를 가장 가까운 섬 하나에만 붙인다(옆 섬까지 번지지 않게)
    own={}
    for x in PR:
        k=island(Point(x[4]*kx,x[3]*ky),80)
        if k is not None: own.setdefault(k,x)
    def coast_pt(q,i): # 해안선에서 바다 쪽으로 8m
        e=M[i].exterior; c=e.interpolate(e.project(q))
        for m in (8,15,25,40):
            for b in range(0,360,10):
                z=Point(c.x+m*math.sin(math.radians(b)),c.y+m*math.cos(math.radians(b)))
                if not land(z): return z,c
        return c,c
    def opening(c):
        op=[]
        for b in range(0,360,10):
            dx,dy=math.sin(math.radians(b)),math.cos(math.radians(b)); a=Point(c.x+dx*25,c.y+dy*25)
            if land(a): op.append(0); continue
            ray=LineString([(a.x,a.y),(c.x+dx*3000,c.y+dy*3000)]); m=3000
            for i in T.query(ray):
                g=M[i].intersection(ray)
                if not g.is_empty: m=min(m,a.distance(g)+25)
            op.append(m)
        vx=sum(v*math.sin(math.radians(i*10)) for i,v in enumerate(op)); vy=sum(v*math.cos(math.radians(i*10)) for i,v in enumerate(op)); t=sum(op) or 1
        return (round(math.degrees(math.atan2(vx,vy))%360) if math.hypot(vx,vy)/t>=.25 else None),[round(v/100) for v in op]
    out=[]
    for p in L:
        lo=p.get('loc'); q=dict(id=f"{r}-{p['key']}",name=p['name'],aliases=p.get('aliases') or [],area=p.get('area') or '',access=p.get('access','unknown'),address=p.get('address'),others=p.get('others'),species=p['species'],seats=p.get('seats') or [],fields=p['fields'],sources=p['sources'])
        if p.get('lure') and not p['species']: q['lure']=True
        if lo and lo.get('official'):
            q['id']=str(lo['official']); q['pos']='official'
            if q['id'] not in off: raise SystemExit('공공번호 없음 '+q['id'])
        elif lo:
            z=Point(lo['lon']*kx,lo['lat']*ky); i=island(z); side=lo.get('side'); err=lo['err']; c=None
            q['why']=lo.get('why') or ''; q['ref']=lo['ref']
            if i is not None:
                A=M[i].area; g=M[i]; big=A>3e6
                if side:
                    b=math.radians(DIR[side]); u=(math.sin(b),math.cos(b)); ctr=z if big else g.centroid
                    if big and err=='area': pos,c='area',z
                    else:
                        # 그 방향으로 뻗은 선이 해안을 벗어나는 곳
                        ray=LineString([(ctr.x,ctr.y),(ctr.x+u[0]*(1500 if big else 6000),ctr.y+u[1]*(1500 if big else 6000))]); x=ray.intersection(g.exterior)
                        if x.is_empty: pos,c=('side',z) if not big else ('area',z)
                        else:
                            c=max((k for k in (x.geoms if hasattr(x,'geoms') else [x])),key=lambda k:(k.centroid.x-ctr.x)*u[0]+(k.centroid.y-ctr.y)*u[1]).centroid if not big else min((k for k in (x.geoms if hasattr(x,'geoms') else [x])),key=lambda k:k.distance(ctr)).centroid
                            pos='side'
                else: pos,c=('exact',z) if err=='exact' else ('area',z)
                if err=='exact' and pos!='area': pos='exact'
                if pos=='area' and A<8000: pos='exact'; q['why']+=' 작은 여라 섬 위치가 곧 자리' # 한 변 90m가 안 되는 여
                if pos=='area': d,e=(z,z)
                else: d,e=coast_pt(c,i); q['face'],q['open']=opening(e)
                # 절대보전·준보전 무인도서
                x=own.get(i)
                if A<4e6 and x:
                    kind=KIND.get((lo['ref'],f"{lo['lat']:.5f}",f"{lo['lon']:.5f}"),''); ref={'섶섬':'숲섬'}.get(lo['ref'],lo['ref'])
                    q['isl']=dict(name=x[0],type=x[1],uii=x[5],sure=bool(re.search('island|islet|무인도',kind)) or ref in x[0] or x[0].split('(')[0] in ref)
            else: pos,d='exact' if err=='exact' else 'area',z
            if 'isl' not in q:
                for x in PR:
                    if x[0]==lo['ref'] and math.hypot(x[4]*kx-z.x,x[3]*ky-z.y)<60: q['isl']=dict(name=x[0],type=x[1],uii=x[5],sure=True)
            q['pos']=pos; q['lat'],q['lon']=round(d.y/ky,6),round(d.x/kx,6)
        else: q['pos']='none'
        a=(q.get('lat'),q.get('lon')) if q['pos']!='official' else (off[q['id']]['lat'],off[q['id']]['lon'])
        if q['pos'] in('exact','side','official') and q['access']!='boat': 
            v=near_infra(o,*a,kx,ky)
            if v: q['near']=v
        stat[(r,q['pos'])]+=1; out.append(q)
    # 이미 있던 공공 포인트에도 가까운 주차·화장실을 붙인다
    infra={k:near_infra(o,v['lat'],v['lon'],kx,ky) for k,v in off.items() if v['region']==r and k not in {x['id'] for x in out}}
    ids=collections.Counter()
    for x in out:
        ids[x['id']]+=1
        if ids[x['id']]>1: x['id']+=f"-{ids[x['id']]}"
    if len({x['id'] for x in out})!=len(out): raise SystemExit(f'{r} id 겹침')
    json.dump(dict(points=out,infra=infra),open(R/f'data/curated/points-{r}.json','w',encoding='utf-8'),ensure_ascii=False,separators=(',',':')); print(r,len(out),'곳',{k[1]:v for k,v in stat.items() if k[0]==r},'보전 섬',dict(collections.Counter(f"{x['isl']['name']}/{x['isl']['type']}/{'확실' if x['isl']['sure'] else '확인 필요'}" for x in out if 'isl' in x)))
