"""지도용 지형·해안선 묶음을 만든다(한 번 실행하고 결과를 커밋). 필요: numpy pillow shapely scipy tifffile imagecodecs contourpy
사용: python scripts/prepare-terrain.py <자료 폴더> [지역 …]
자료 폴더: dem/N33E126.tif …(Copernicus GLO-30), bathyw/<지역>.tif(NOAA ETOPO 2022 15초, 9단계 타일 범위까지), coast/<지역>.json·geo/osm-<지역>.json(OpenStreetMap, Overpass)
결과: data/static/geo/<지역>.bin(지형 타일), <지역>.json(해안선·길·등심선·지명)
타일 픽셀: 땅 높이 = R*64 + G*0.25 m, 바다 깊이 = B*0.6 m"""
import io,json,math,struct,sys,time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np, tifffile, contourpy
from PIL import Image,ImageDraw
from scipy import ndimage as nd
from shapely.geometry import LineString,Polygon,box,Point
from shapely.ops import polygonize,unary_union,linemerge
from shapely.strtree import STRtree
sys.stdout.reconfigure(encoding='utf-8')
ROOT=Path(__file__).parent.parent; SRC=Path(sys.argv[1]); OUT=ROOT/'data/static/geo'; OUT.mkdir(exist_ok=True)
REG=dict(jeju=(126.08,33.08,127.02,33.62),chuja=(126.15,33.85,126.5,34.06),ulleung=(130.76,37.43,131.0,37.58),yeosu=(127.18,33.98,127.95,34.8),namhae=(127.76,34.62,128.12,34.98),geoje=(128.42,34.5,128.82,35.08))
Z=13
mx=lambda lon,z:(lon+180)/360*2**z*256
my=lambda lat,z:(1-np.arcsinh(np.tan(np.radians(lat)))/math.pi)/2*2**z*256
ilon=lambda x,z:x/(2**z*256)*360-180
ilat=lambda y,z:np.degrees(np.arctan(np.sinh(math.pi*(1-2*y/(2**z*256)))))
class Ras:
    def __init__(s,f):
        with tifffile.TiffFile(f) as t: p=t.pages[0]; s.a=p.asarray().astype('f4'); s.d=p.tags['ModelPixelScaleTag'].value[:2]; tp=p.tags['ModelTiepointTag'].value; s.w,s.n=tp[3],tp[4]
    def at(s,lon,lat,fill): return nd.map_coordinates(s.a,[(s.n-lat)/s.d[1]-.5,(lon-s.w)/s.d[0]-.5],order=1,cval=fill)
def big_blur(a,s,k=4):
    h,w=a.shape; b=nd.gaussian_filter(a[:h//k*k,:w//k*k].reshape(h//k,k,w//k,k).mean((1,3)),s/k); return nd.zoom(b,k,order=1,grid_mode=True,mode='nearest').astype('f4')
def polys(g): return [q for q in (g.geoms if hasattr(g,'geoms') else [g]) if q.geom_type=='Polygon' and q.area>0]
def coast(r):
    b=box(*REG[r]); J=json.load(open(SRC/f'coast/{r}.json',encoding='utf-8'))['elements']
    L=[LineString([(p['lon'],p['lat']) for p in w['geometry']]) for w in J if len(w['geometry'])>1]
    m=linemerge(L); m=list(m.geoms) if hasattr(m,'geoms') else [m]
    ring=[Polygon(l.coords) for l in m if l.is_ring and len(l.coords)>3]; op=[l for l in m if not l.is_ring]
    P=[p.buffer(0) for p in ring]; P=[q for p in P for q in polys(p.intersection(b))]
    lines=[l.intersection(b) for l in m]; lines=[k for l in lines for k in (l.geoms if hasattr(l,'geoms') else [l]) if k.geom_type=='LineString' and not k.is_empty]
    if op:
        cut=[k for l in op for k in (lambda g:(g.geoms if hasattr(g,'geoms') else [g]))(l.intersection(b)) if k.geom_type=='LineString']
        T=STRtree(cut)
        for q in polygonize(unary_union([*cut,b.exterior])):
            # OSM 해안선은 땅이 왼쪽이다: 고리 위 해안선 조각의 진행 방향으로 땅인지 정한다
            v=0
            for i in T.query(q.exterior,predicate='intersects'):
                c=cut[i]; mid=c.interpolate(.5,normalized=True)
                if q.exterior.distance(mid)>1e-9: continue
                a=c.interpolate(.499,normalized=True); e=c.interpolate(.501,normalized=True); dx,dy=e.x-a.x,e.y-a.y; n=math.hypot(dx,dy) or 1
                v+=(1 if q.contains(Point(mid.x-dy/n*2e-5,mid.y+dx/n*2e-5)) else -1)*c.length
            if v>0: P.append(q)
    return P,lines
def mask(P,x0,y0,w,h,z):
    im=Image.new('L',(w*2,h*2),0); d=ImageDraw.Draw(im)
    for p in P:
        f=lambda c:[((mx(np.float64(x),z)-x0)*2,(my(np.float64(y),z)-y0)*2) for x,y in c]
        d.polygon(f(p.exterior.coords),fill=255)
        for i in p.interiors: d.polygon(f(i.coords),fill=0)
    return np.asarray(im,dtype='f4').reshape(h,2,w,2).mean((1,3))/255
def half(a): return a[:a.shape[0]//2*2,:a.shape[1]//2*2].reshape(a.shape[0]//2,2,a.shape[1]//2,2).mean((1,3))
def tile(land,sea):
    flat=not land.any()  # 바다뿐인 타일은 깊이를 반 해상도로 다듬어 가볍게 담는다
    if flat: sea=np.kron(half(sea),np.ones((2,2),'f4')) if sea.shape==(256,256) else sea
    e=np.clip(np.round(land*4),0,65535).astype('u4'); s=np.clip(np.round(sea/.6),0,255).astype('u1')
    b=io.BytesIO(); Image.fromarray(np.dstack([(e>>8).astype('u1'),(e&255).astype('u1'),s]),'RGB').save(b,'WEBP',lossless=True,quality=80,method=4); return b.getvalue()
def pack(name,T):
    idx={}; body=b''
    for k,v in sorted(T.items()): idx['/'.join(map(str,k))]=[len(body),len(v)]; body+=v
    h=json.dumps(idx,separators=(',',':')).encode(); (OUT/f'{name}.bin').write_bytes(struct.pack('<I',len(h))+h+body); print(name,'타일',len(T),(len(body)+len(h))//1024,'KB',flush=True)
def enc(L,k=1e6):
    o=[]
    for l in L:
        c=[(round(x*k),round(y*k)) for x,y in l]; q=[*c[0]]
        for a,b in zip(c,c[1:]): q+=[b[0]-a[0],b[1]-a[1]]
        o.append(q)
    return o
def region(r):
    t0=time.time(); say=lambda m:print(f'  {r} {m} {time.time()-t0:.0f}s',flush=True)
    w,s,e,n=REG[r]; P,lines=coast(r); say(f'해안선 {len(P)}')
    tx0,tx1=int(mx(w,Z)//256),int(mx(e,Z)//256); ty0,ty1=int(my(n,Z)//256),int(my(s,Z)//256)
    x0,y0=tx0*256,ty0*256; W,H=(tx1-tx0+1)*256,(ty1-ty0+1)*256
    lon=ilon(np.arange(W)+x0+.5,Z); lat=ilat(np.arange(H)+y0+.5,Z); LO,LA=np.meshgrid(lon,lat)
    dem=np.zeros((H,W),'f4')
    for f in (SRC/'dem').glob('*.tif'):
        d=Ras(f)
        if d.w>lon[-1] or d.w+1<lon[0] or d.n<lat[-1] or d.n-1>lat[0]: continue
        k=(LO>=d.w)&(LO<d.w+1)&(LA<=d.n)&(LA>d.n-1); dem[k]=d.at(LO[k],LA[k],0)
    say(f'표고 {W}x{H}'); m=mask(P,x0,y0,W,H,Z); bb=(LO>=w)&(LO<=e)&(LA>=s)&(LA<=n)
    land=np.where(bb,np.maximum(dem,1.5)*m,np.maximum(dem,0)); mm=np.where(bb,m,dem>.6)
    wide=Ras(SRC/f'bathyw/{r}.tif'); raw=wide.at(LO,LA,-60.); wet=raw<-1
    # 물가 격자가 땅으로 잡힌 칸은 가장 가까운 바다 칸 값으로 채운 뒤 부드럽게 한다
    i=nd.distance_transform_edt(~wet,return_distances=False,return_indices=True); dep=big_blur(-raw[tuple(i)],14)
    res=40075016.686*math.cos(math.radians((s+n)/2))/(2**Z*256); off=nd.distance_transform_edt(mm<.5)*res
    t=np.clip(off/700,0,1); sea=np.where(mm>=.5,0,np.minimum(dep,2+dep*(t*t*(3-2*t))+off*.004))
    say('수심'); np.save(SRC/f'work-{r}.npy',np.stack([land,sea])); T={}; L,S=land,sea; ox,oy=tx0,ty0
    # 안쪽 산지는 거친 눈금으로 담아 용량을 줄인다
    inner=nd.distance_transform_edt(mm>=.5)*res; q=np.where(inner>3000,4.,np.where(inner>1200,2.,1.)); L=nd.gaussian_filter(L,.8)*(mm>0)+(L*(1-(mm>0))); L=np.where(inner>1200,nd.gaussian_filter(L,1.6),L); L=np.where(mm>0,np.maximum(np.round(L/q)*q,1),0)
    for z in range(Z,8,-1):
        # 바다도 해안도 멀거나 상자 밖인 13단계 타일은 싣지 않는다(지도는 12단계를 늘려 쓴다)
        J=[(ty,tx) for ty in range(L.shape[0]//256) for tx in range(L.shape[1]//256) if z<Z or (lambda c:c.any() and not (c>=.999).all())(mm[ty*256:ty*256+256,tx*256:tx*256+256]*bb[ty*256:ty*256+256,tx*256:tx*256+256])]
        with ThreadPoolExecutor(6) as ex:
            for (ty,tx),v in zip(J,ex.map(lambda j:tile(L[j[0]*256:j[0]*256+256,j[1]*256:j[1]*256+256],S[j[0]*256:j[0]*256+256,j[1]*256:j[1]*256+256]),J)): T[(z,ox+tx,oy+ty)]=v
        if z==9: break
        # 다음 단계: 짝수 칸에 맞춰 둘레를 가장자리 값으로 덧댄 뒤 반으로 줄인다
        px,py=ox%2,oy%2; hx,hy=(L.shape[1]//256+px)%2,(L.shape[0]//256+py)%2; pad=((py*256,hy*256),(px*256,hx*256))
        hole=np.pad(np.zeros(L.shape,bool),pad,constant_values=True); L=np.pad(L,pad); S=np.pad(S,pad); ax,ay=(ox-px)*256,(oy-py)*256
        if hole.any():
            lo2,la2=np.meshgrid(ilon(np.arange(L.shape[1])+ax+.5,z),ilat(np.arange(L.shape[0])+ay+.5,z)); v=wide.at(lo2[hole],la2[hole],-80.); L[hole]=np.maximum(v,0); S[hole]=np.maximum(-v,0)
        L,S=half(L),half(S); ox//=2; oy//=2
    pack(r,T); say('타일')
    # 등심선: 반 해상도에서 뽑아 단순화
    ds=half(half(sea)); lo4,la4=lon.reshape(-1,4).mean(1),lat.reshape(-1,4).mean(1); cg=contourpy.contour_generator(lo4,la4,nd.gaussian_filter(ds,2)); C={}
    for lv in (10,20,30,50,70,100,150):
        q=[LineString(c).simplify(.00025) for c in cg.lines(lv) if len(c)>12]; q=[c for c in q if c.length>.012]
        if q: C[lv]=enc([c.coords for c in q],1e5)
    o=json.load(open(SRC/f'geo/osm-{r}.json',encoding='utf-8')); B=box(w,s,e,n); roads={'main':[],'sub':[]}; pier=[]
    grp={'main':[],'sub':[]}
    for x in o['ways']:
        g=[(p['lon'],p['lat']) for p in x['geometry']]; t=x['tags']; h=t.get('highway')
        if len(g)<2: continue
        if t.get('man_made') in('breakwater','pier','groyne'):
            pier.append((LineString(g).simplify(1e-5),t['man_made'])); continue
        if h in('motorway','trunk','primary'): grp['main'].append(LineString(g))
        elif h in('secondary','tertiary'): grp['sub'].append(LineString(g))
    for k,v in grp.items():
        if not v: continue
        l=linemerge(v); l=l.simplify(4e-5).intersection(B); roads[k]=[c.coords for c in (l.geoms if hasattr(l,'geoms') else [l]) if c.geom_type=='LineString' and c.length>.0012]
    lab=[]; seen=set()
    rank={'city':1,'town':2,'island':2,'village':3,'islet':4,'cape':4,'suburb':3,'hamlet':5,'neighbourhood':5,'quarter':4,'peak':4,'beach':4,'lighthouse':4}
    for x in o['poi']:
        t=x.get('tags',{}); nm=t.get('name')
        if not nm or len(nm)>14: continue
        k=next((v for v in (t.get('place'),t.get('natural'),t.get('man_made')) if v in rank),None)
        if not k: continue
        la=x.get('lat') or x.get('center',{}).get('lat'); lo=x.get('lon') or x.get('center',{}).get('lon')
        if la is None or not(w<=lo<=e and s<=la<=n): continue
        key=(nm,round(la,2),round(lo,2))
        if key in seen: continue
        seen.add(key); lab.append([nm,round(lo,5),round(la,5),k,rank[k]])
    simp=[q for p in P for q in polys(p.simplify(2.5e-5).buffer(0)) if q.area>4e-9]
    D=dict(land=enc([p.exterior.coords for p in simp]),holes=enc([i.coords for p in simp for i in p.interiors]),coast=enc([l.simplify(2.5e-5).coords for l in lines if l.length>1e-5]),depth=C,main=enc(roads['main'],1e5),sub=enc(roads['sub'],1e5),pier=enc([l.coords for l,_ in pier]),label=lab)
    j=json.dumps(D,ensure_ascii=False,separators=(',',':')); (OUT/f'{r}.json').write_text(j,encoding='utf-8'); print(r,'벡터',len(j.encode())//1024,'KB',{k:len(v) for k,v in D.items()},flush=True)
def korea():
    # 전국 개요: Mapzen/AWS Terrain Tiles(terrarium)를 같은 형식으로 바꾼다. 5~8단계
    T={}
    for f in (SRC/'ov').glob('*.png'):
        z,x,y=map(int,f.stem.split('-')); a=np.asarray(Image.open(f).convert('RGB'),dtype='f4'); e=a[...,0]*256+a[...,1]+a[...,2]/256-32768; e=nd.median_filter(e,3); T[(z,x,y)]=tile(np.round(np.maximum(e,0)/8)*8,np.maximum(-e,0))
    pack('korea',T)
if __name__=='__main__':
    for r in sys.argv[2:] or [*REG,'korea']: korea() if r=='korea' else region(r)
