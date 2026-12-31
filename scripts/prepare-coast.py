"""해안선 준비(한 번만 실행, 결과를 커밋). 필요: pyshp shapely, OSM land-polygons-split-4326 (ODbL)
사용: python scripts/prepare-coast.py <kr.pkl>   kr.pkl = 한국 범위로 자른 육지 폴리곤 목록
각 갯바위 좌표가 육지 안인지, 해안선까지 몇 m인지, 바다가 열린 방향이 어디인지 계산한다."""
import csv,io,json,math,pickle,re,sys,collections
from pathlib import Path
from shapely.geometry import Point,Polygon,LineString,box
from shapely.strtree import STRtree
from shapely import affinity
from shapely.ops import unary_union
sys.path.insert(0,str(Path(__file__).parent)); from tm5179 import inv
R=Path(__file__).parent.parent; P=pickle.load(open(sys.argv[1],'rb')); T=STRtree(P)
rows=list(csv.DictReader(io.StringIO((R/'data/raw/갯바위낚시포인트_20221231.csv').read_bytes().decode('cp949'))))
out={}
for r in rows:
    x,y=map(float,re.findall(r'[-\d.]+',r['공간정보'])[:2]); la,lo=inv(x,y); kx=111320*math.cos(math.radians(la)); ky=110950
    w=box(lo-6000/kx,la-6000/ky,lo+6000/kx,la+6000/ky)
    loc=[affinity.affine_transform(g,[kx,0,0,ky,-lo*kx,-la*ky]) for g in (P[i].intersection(w) for i in T.query(w)) if not g.is_empty]
    loc=[q for g in loc for q in (g.geoms if hasattr(g,'geoms') else [g]) if q.geom_type=='Polygon']
    if not loc: out[r['공간정보일련번호']]=dict(lat=round(la,6),lon=round(lo,6),shore=None); continue
    o=Point(0,0); near=min(loc,key=lambda g:g.exterior.distance(o)); ring=near.exterior; d=ring.distance(o); inside=any(g.contains(o) for g in loc)
    s=ring.interpolate(ring.project(o)); L=STRtree(loc)
    # 해안 점에서 36방향으로 3km까지 바다가 열린 거리
    op=[]
    for b in range(0,360,10):
        dx,dy=math.sin(math.radians(b)),math.cos(math.radians(b)); sx,sy=s.x+dx*25,s.y+dy*25
        if any(loc[i].contains(Point(sx,sy)) for i in L.query(Point(sx,sy))): op.append(0); continue
        ray=LineString([(sx,sy),(s.x+dx*3000,s.y+dy*3000)]); m=3000
        for i in L.query(ray):
            g=loc[i].intersection(ray)
            if not g.is_empty: m=min(m,Point(sx,sy).distance(g)+25)
        op.append(m)
    vx=sum(v*math.sin(math.radians(i*10)) for i,v in enumerate(op)); vy=sum(v*math.cos(math.radians(i*10)) for i,v in enumerate(op)); tot=sum(op) or 1
    face=round(math.degrees(math.atan2(vx,vy))%360); conf=round(math.hypot(vx,vy)/tot,2)
    # 표시 좌표: 육지 안이면 해안선에서 바다 쪽으로 8m
    if inside: 
        n=math.hypot(s.x,s.y) or 1; px,py=s.x+s.x/n*8,s.y+s.y/n*8
        if any(g.contains(Point(px,py)) for g in loc):
            c=[(s.x+r8*math.sin(math.radians(b)),s.y+r8*math.cos(math.radians(b))) for r8 in (8,15,25,40) for b in range(0,360,10)]; c=[q for q in c if not any(g.contains(Point(q)) for g in loc)]
            if c: px,py=c[0]
    else: px,py=0,0
    out[r['공간정보일련번호']]=dict(lat=round(la,6),lon=round(lo,6),inland=round(d) if inside else 0,offshore=0 if inside else round(d),dlat=round(la+py/ky,6),dlon=round(lo+px/kx,6),face=face,faceConf=conf,open=[round(v/100) for v in op])
json.dump(out,open(R/'data/static/shore.json','w',encoding='utf8'),separators=(',',':'))
v=[o for o in out.values() if o.get('dlat')]; print('건수',len(out),'육지 안',sum(o['inland']>0 for o in v),{k:sum(o['inland']>k for o in v) for k in (10,30,50,100,150,200,300,500)},'바다 쪽',{k:sum(o['offshore']>k for o in v) for k in (50,100,200,300,500,1000,2000)})
def dist(a): return sorted(a)[len(a)//2]
nm={r['공간정보일련번호']:r['포인트명'] for r in rows}
print('육지 150m 초과',[(k,nm[k],o['inland']) for k,o in out.items() if o.get('inland',0)>150]); print('바다 300m 초과',[(k,nm[k],o['offshore']) for k,o in out.items() if o.get('offshore',0)>300])
B=T; print('표시 좌표 중 육지',sum(any(P[i].contains(Point(o['dlon'],o['dlat'])) for i in T.query(Point(o['dlon'],o['dlat']))) for o in v))
# 지도용 해안선: 상세 지역 약 12m, 전국 약 90m 단순화
reg=dict(jeju=(126.08,33.08,127.02,33.62),chuja=(126.15,33.85,126.5,34.06),ulleung=(130.76,37.43,131.0,37.58),yeosu=(127.18,33.98,127.95,34.8),namhae=(127.76,34.62,128.12,34.98),geoje=(128.42,34.5,128.82,35.08))
def polys(g): return [q for q in (g.geoms if hasattr(g,'geoms') else [g]) if q.geom_type=='Polygon']
def enc(ps): return [[round(c*1e5) for xy in p.exterior.coords for c in xy] for p in ps]
def dump(n,ps): 
    A=[]
    for f in enc(ps):
        q=[f[0],f[1]]; 
        for i in range(2,len(f),2): q+= [f[i]-f[i-2],f[i+1]-f[i-1]]
        A.append(q)
    s=json.dumps(A,separators=(',',':')); (R/f'data/static/coast-{n}.json').write_text(s); print(n,len(ps),'폴리곤',sum(len(a)//2 for a in A),'점',len(s)//1024,'KB')
for n,b in reg.items(): dump(n,[q for i in T.query(box(*b)) for q in polys(P[i].intersection(box(*b)).simplify(.00012))if not q.is_empty])
BX=unary_union([box(*b) for b in reg.values()])
dump('korea',[q for p in P if p.area>2e-6 for q in polys(p.simplify(.0004).buffer(0).difference(BX)) if not q.is_empty and q.area>1e-6])
