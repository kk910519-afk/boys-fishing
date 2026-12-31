# 도감에 쓰는 어종 그림 5장을 계산으로 그린다(사진이나 남의 그림을 쓰지 않는다). python scripts/paint-fish.py [어종]. K=0.5를 주면 초안
import os, sys, numpy as np
from pathlib import Path
from PIL import Image, ImageFilter
OUT=Path(__file__).resolve().parent.parent/'public'/'fish'; K=float(os.environ.get('K','1')); W,H=int(1840*K),int(1040*K); X0,Y0,L=235*K,540*K,1120*K
rng=np.random.default_rng(7); hx=lambda s:np.array([int(s[i:i+2],16) for i in (1,3,5)],float)/255
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); lerp=lambda a,b,t:a+(b-a)*(t[...,None] if np.ndim(t) else t)
def pchip(xs,ys):
    xs=np.array(xs,float); ys=np.array(ys,float); h=np.diff(xs); d=np.diff(ys)/h; m=np.zeros_like(ys); m[0],m[-1]=d[0],d[-1]
    for i in range(1,len(xs)-1): m[i]=0 if d[i-1]*d[i]<=0 else 2/(1/d[i-1]+1/d[i])
    def f(x):
        x=np.clip(x,xs[0],xs[-1]); i=np.clip(np.searchsorted(xs,x)-1,0,len(h)-1); t=(x-xs[i])/h[i]
        return (2*t**3-3*t**2+1)*ys[i]+(t**3-2*t**2+t)*h[i]*m[i]+(-2*t**3+3*t**2)*ys[i+1]+(t**3-t**2)*h[i]*m[i+1]
    return f
def noise(sc,seed,h=H,w=W):
    r=np.random.default_rng(seed); a=r.random((int(h/sc)+3,int(w/sc)+3)); return np.asarray(Image.fromarray((a*65535).astype(np.uint16).astype(np.int32),'I').resize((w,h),Image.BICUBIC),float)/65535
SP={
'gamseong':dict(up=[(0,-.05),(.012,-.008),(.035,.04),(.08,.094),(.16,.155),(.28,.205),(.4,.215),(.58,.185),(.78,.105),(.91,.058),(1,.054)],lo=[(0,-.05),(.012,-.076),(.04,-.094),(.1,-.12),(.2,-.153),(.33,-.18),(.47,-.18),(.62,-.158),(.78,-.098),(.9,-.058),(1,-.054)],
  back='#4d5a5f',mid='#a9b5b8',belly='#eef1ee',tint='#8fa8b4',fin='#3d484c',fin2='#8f9a98',edge='#1d2528',size=27,eye=(.122,.036,.033),iris='#c9b679',mouth=(.0,-.053,.072,-.066),cf=.36,cl=.27,op=.265,bars=[.33,.43,.53,.63,.73,.83],barw=.017,bard=.30,d0=.29,d1=.85,dh=.135,sp=11,soft=.075,a0=.62,a1=.83,ah=.105,pec=.24),
'bengeo':dict(up=[(0,-.012),(.025,.05),(.07,.098),(.15,.15),(.27,.198),(.41,.213),(.58,.185),(.77,.112),(.9,.068),(1,.066)],lo=[(0,-.012),(.03,-.066),(.1,-.12),(.2,-.163),(.33,-.19),(.47,-.194),(.62,-.17),(.77,-.108),(.9,-.068),(1,-.066)],
  back='#26343a',mid='#5d6b66',belly='#b8bfa9',tint='#4f7680',fin='#2b3536',fin2='#66716a',edge='#161d1f',size=30,eye=(.1,.03,.03),iris='#a5b3a0',mouth=(.0,-.018,.045,-.032),cf=.17,cl=.23,op=.24,bars=[],barw=0,bard=0,d0=.29,d1=.85,dh=.088,sp=11,soft=.095,a0=.61,a1=.83,ah=.11,pec=.18,dots=1),
'ginkkori':dict(up=[(0,-.012),(.025,.045),(.07,.09),(.15,.138),(.27,.18),(.41,.195),(.58,.168),(.77,.095),(.9,.05),(1,.047)],lo=[(0,-.012),(.03,-.06),(.1,-.11),(.2,-.15),(.33,-.176),(.47,-.18),(.62,-.155),(.77,-.092),(.9,-.05),(1,-.047)],
  back='#1f3340',mid='#5e7780',belly='#c9d3c8',tint='#4a86a0',fin='#24343c',fin2='#647a80',edge='#111b20',size=24,eye=(.1,.028,.029),iris='#b4bda6',mouth=(.0,-.018,.045,-.03),cf=.56,cl=.34,op=.238,bars=[],barw=0,bard=0,d0=.29,d1=.85,dh=.08,sp=11,soft=.085,a0=.61,a1=.83,ah=.1,pec=.18,dots=.55,black_op=1),
'chamdom':dict(up=[(0,-.05),(.01,-.004),(.028,.04),(.065,.095),(.13,.163),(.23,.212),(.35,.232),(.5,.215),(.68,.158),(.84,.085),(.94,.052),(1,.05)],lo=[(0,-.05),(.012,-.078),(.04,-.096),(.1,-.122),(.2,-.145),(.33,-.168),(.47,-.17),(.62,-.15),(.78,-.095),(.9,-.055),(1,-.05)],
  back='#b84a4a',mid='#e58f84',belly='#fbe9e2',tint='#d9748a',fin='#d0605c',fin2='#f0a596',edge='#a63a40',size=25,eye=(.135,.055,.031),iris='#e0b56a',mouth=(.0,-.055,.075,-.07),cf=.46,cl=.31,op=.27,bars=[],barw=0,bard=0,d0=.27,d1=.85,dh=.115,sp=12,soft=.07,a0=.65,a1=.83,ah=.09,pec=.28,blue=1,tail_edge=1),
'doldom':dict(up=[(0,-.036),(.012,-.004),(.035,.034),(.08,.09),(.16,.162),(.28,.226),(.42,.248),(.58,.222),(.76,.14),(.9,.075),(1,.07)],lo=[(0,-.036),(.012,-.062),(.04,-.086),(.1,-.13),(.2,-.176),(.33,-.209),(.48,-.218),(.63,-.192),(.78,-.12),(.9,-.074),(1,-.07)],
  back='#7f8f95',mid='#c0cac9',belly='#eff1ea',tint='#9cb3b8',fin='#30383a',fin2='#7e8987',edge='#14191b',size=17,eye=(.12,.035,.027),iris='#8f8a6c',mouth=(.0,-.034,.042,-.044),cf=.13,cl=.22,op=.265,bars=[.118,.262,.4,.545,.69,.83,.965],barw=.031,bard=.97,d0=.29,d1=.86,dh=.085,sp=12,soft=.115,a0=.61,a1=.85,ah=.115,pec=.17,beak=1),
}
def over(dst,rgb,a):
    A=dst[...,3:]; a=a[...,None]; o=a+A*(1-a); dst[...,:3]=np.where(o>1e-6,(rgb*a+dst[...,:3]*A*(1-a))/np.maximum(o,1e-6),0); dst[...,3:]=o
def splat(px,py,rgb,al):
    # 지느러미 격자를 촘촘히 뿌려 채운다
    i=np.clip(px.ravel().round().astype(int),0,W-1); j=np.clip(py.ravel().round().astype(int),0,H-1); k=j*W+i; n=np.bincount(k,minlength=W*H); m=np.maximum(n,1); f=lambda v:(np.bincount(k,v.ravel(),minlength=W*H)/m).reshape(H,W)
    c=np.stack([f(rgb[...,q]) for q in range(3)],-1); a=f(al)*(n>0).reshape(H,W); im=Image.fromarray((a*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.9)); return c,np.asarray(im,float)/255
def fin(img,s,base,ang,ln,nr,col,col2,edge,spine=0,alpha=.93,edgew=.07,edgecol=None,curve=0.,seed=1,wave=0.,pale=None,root=None):
    NA,NB=int(2600*K),int(900*K); a=np.linspace(0,1,NA)[:,None]; b=np.linspace(0,1,NB)[None,:]; bx,by=base(a[:,0]); A=ang(a[:,0]); R=ln(a[:,0]); ray=a*nr; fr=np.abs(ray-np.round(ray))*2
    if spine: # 가시와 가시 사이의 막이 오목하게 파인다
        sag=np.where(a<spine,1-.13*np.sin(np.pi*np.clip(fr,0,1)**.8)*1.0,1); r=b*R[:,None]*sag
    else: r=b*R[:,None]*(1-.018*fr)
    AA=A[:,None]+curve*b**2+wave*np.sin(b*3+a*9); px=X0+(bx[:,None]+np.cumsum(np.cos(AA)*np.ones_like(b),1)/NB*r/np.maximum(b,1/NB))*L; py=Y0-(by[:,None]+np.cumsum(np.sin(AA)*np.ones_like(b),1)/NB*r/np.maximum(b,1/NB))*L
    line=np.exp(-(fr/.16)**2) if not spine else np.where(a<spine,np.exp(-(fr/.10)**2),np.exp(-(fr/.17)**2)); seg=.5+.5*np.sin(b*R[:,None]*L/3.6); g=np.random.default_rng(seed).random((1,NB))*.03
    c=lerp(hx(col2)*np.ones(3),hx(col),(.35+.5*b*np.ones_like(a)))*(1+.10*np.sin(a*37)*b)[...,None]; c=c*(1-.13*(1-line)*1)[...,None]; c=c+(line*(.16-.05*seg)*(1-.45*b))[...,None]*np.array([1,.99,.94])+g[...,None]
    if pale is not None: c=lerp(c,hx(pale)*np.ones(3),ss(.55,1,b*np.ones_like(a))*.35)
    if root: # 꼬리가 몸빛에서 이어지게
        rc=np.where((a<.5)[...,None],lerp(hx(root[0])*np.ones(3),hx(root[1])*np.ones(3),np.clip(a*2,0,1)),lerp(hx(root[1])*np.ones(3),hx(root[2])*np.ones(3),np.clip(a*2-1,0,1)*.7)); c=lerp(c,rc*(1-.10*(1-line))[...,None]*.92,(1-ss(.06,.46,b*np.ones_like(a)))*.9)
    e=ss(1-edgew*2.2,1-edgew*.4,b*np.ones_like(a)); c=lerp(c,hx(edgecol or edge)*np.ones(3),e*.86)
    al=alpha*(.99-.17*(1-line)*ss(.15,.9,b*np.ones_like(a)))*np.ones_like(px); q,al=splat(px,py,np.clip(c,0,1),al); over(img,q,al)
def paint(k):
    s=SP[k]; YY,XX=np.mgrid[0:H,0:W].astype(float); x=(XX-X0)/L; y=(Y0-YY)/L; U=pchip([p[0]**.5 for p in s['up']],[p[1] for p in s['up']]); Lo=pchip([p[0]**.5 for p in s['lo']],[p[1] for p in s['lo']])
    u=lambda t:U(np.sqrt(np.clip(t,0,1))); lo=lambda t:Lo(np.sqrt(np.clip(t,0,1))); img=np.zeros((H,W,4))
    # 뒤쪽 지느러미: 꼬리, 등, 뒷지느러미, 배지느러미
    pu,pl=u(1.),lo(1.); cb=lambda a:(np.full_like(a,.955)+.02*np.sin(np.pi*a),pu*.93+(pl-pu)*.93*a+.0)
    clen=lambda a:s['cl']*(1-s['cf']*(1-np.abs(2*a-1)**1.25))*(1-.10*np.exp(-((a-0)/.03)**2)-.10*np.exp(-((a-1)/.03)**2))
    fin(img,s,cb,lambda a:np.radians(37-74*a)*(1 if s['cf']>.25 else .82),clen,34,s['fin'],s['fin2'],s['edge'],edgew=.09 if not s.get('tail_edge') else .12,edgecol='#33191f' if s.get('tail_edge') else None,curve=0,seed=3,root=(s['back'],s['mid'],s['belly']))
    d0,d1=s['d0'],s['d1']; db=lambda a:(d0+(d1-d0)*a,u(d0+(d1-d0)*a)-.012); spf=.62
    dl=lambda a:np.where(a<spf,s['dh']*(ss(-.02,.16,a)*(1-.42*ss(.22,spf,a))+.04),0)+np.where(a>=spf,s['dh']*.62+(s['soft']-s['dh']*.62)*np.sin(np.pi*np.clip((a-spf)/(1-spf),0,1)*.72+.0)*1.25*(1-.25*ss(.85,1,a)),0)+.012
    fin(img,s,db,lambda a:np.radians(74-36*a),dl,s['sp']/spf,s['fin'],s['fin2'],s['edge'],spine=spf,edgew=.05,seed=5,curve=-.12)
    a0,a1=s['a0'],s['a1']; ab=lambda a:(a0+(a1-a0)*a,lo(a0+(a1-a0)*a)+.012)
    fin(img,s,ab,lambda a:-np.radians(70-34*a),lambda a:s['ah']*(ss(-.12,.22,a)*(1-.38*ss(.3,1,a)))+.01,14,s['fin'],s['fin2'],s['edge'],spine=.2,edgew=.05,seed=6,curve=.12)
    pb=lambda a:(.335+.05*a,lo(.335+.05*a)+.02); fin(img,s,pb,lambda a:-np.radians(48-20*a),lambda a:.165*(1-.5*a**1.4),7,s['fin'],s['fin2'],s['edge'],edgew=.04,seed=8,curve=.1)
    # 몸통
    top,bot=u(x),lo(x); half=(top-bot)/2; mid=(top+bot)/2; v=np.clip((y-mid)/np.maximum(half,1e-4),-1.2,1.2); inb=(x>=0)&(x<=1); hs=np.gradient(top,axis=1)*L
    d=np.minimum(top-y,y-bot)*L; al=np.where(inb,np.clip(d/np.sqrt(1+np.clip(np.gradient(top,axis=1)*L,-3,3)**2)+.5,0,1),0); al*=1-ss(.962,1.0,x+.016*v**2+.006*np.sin(v*22))
    z=np.sqrt(np.clip(1-v**2,0,1)); n1,n2,n3=noise(220*K,1),noise(48*K,2),noise(7*K,3); op=s['op']+.045*np.sqrt(np.clip(1-((y+.005)/.125)**2,0,1))-.045; head=1-ss(-.004,.006,x-op)
    # 비늘: 꼬리 쪽으로 겹친 원반. 앞 비늘이 뒤 비늘을 덮는다
    size=s['size']*K*(1-.28*ss(.65,1,x)); arc=np.arcsin(np.clip(v,-1,1))/1.5708*half*L*1.12; S=(x*L)/size*1.0; T=arc/size*1.25; best=np.full((H,W),1e9); sd=np.zeros((H,W)); sid=np.zeros((H,W)); sv=np.zeros((H,W))
    for dj in (-1,0,1):
        j=np.round(T)+dj; off=.5*(j%2)
        for di in (-1,0,1):
            i=np.round(S-off)+di; cx=i+off; cy=j; r=np.hypot((S-cx)*.94,(T-cy)*.80); c=(r<.92)&(cx<best); best=np.where(c,cx,best); sd=np.where(c,r,sd); sid=np.where(c,(i*127.1+j*311.7),sid); sv=np.where(c,(S-cx),sv)
    rnd=np.modf(np.abs(np.sin(sid)*43758.5453))[0]; rim=ss(.70,.88,sd)*(sv>-.25); groove=ss(.84,.92,sd); sc=(1-head)*(.35+.65*z); la=np.clip(sd**2-(sv*.94)**2,0,None) # 겹치지 않고 보이는 곳은 sv .3~.9
    t=(1-v)/2; w=t+.03*(n1-.5)*2+.02*(n2-.5); col=np.where((w<.42)[...,None],lerp(hx(s['back'])*np.ones(3),hx(s['mid'])*np.ones(3),ss(.02,.42,w)),lerp(hx(s['mid'])*np.ones(3),hx(s['belly'])*np.ones(3),ss(.42,.86,w)))
    col=lerp(col,hx(s['tint'])*np.ones(3),.34*np.exp(-((t-.34)/.17)**2)*(.6+.8*n1)); 
    if s['bars']:
        for bi,bx in enumerate(s['bars']):
            sh=x-bx-.018*np.sin(v*1.7+bi)-.010*(n2-.5)*(2 if s.get('beak') else 1)-(.02*(v**2) if s.get('beak') else .0); wd=s['barw']*(1.0+.18*np.sin(bi*2.1))*(1-.18*np.abs(v)); m=1-ss(wd*.80,wd*1.18,np.abs(sh)) if s.get('beak') else np.exp(-(sh/(wd*1.25))**2)*(1-.75*ss(.45,.95,t))
            col=lerp(col,hx('#181e20' if s.get('beak') else '#3c474c')*np.ones(3),m*s['bard']*(.92+.08*n2))
    col*=(1+(rnd-.5)*.10*sc)[...,None]; col+=(rim*.12*sc)[...,None]; col*=(1-groove*.30*sc)[...,None]; col*=(1-.09*ss(-.2,-.62,sv)*sc)[...,None]
    if s.get('dots'): col*=(1-np.exp(-((sv-.42)**2+la*.6)/.05)*.60*s['dots']*sc*(1-.55*ss(.6,1,t)))[...,None]
    if s.get('blue'):
        m=np.exp(-(((sv-.56)**2+la)/.040))*(rnd>.62)*(1-head*.75)*(1-ss(.34,.62,t)); col=lerp(col,hx('#3fb4ea')*np.ones(3),np.clip(m*1.25,0,.95))
        m=np.exp(-(np.hypot((x-s['eye'][0])/.05,(y-s['eye'][1]-.034)/.008))**2); col=lerp(col,hx('#4a9fd8')*np.ones(3),m*.55)
    # 옆줄
    ly=mid+half*(.40-.34*ss(.3,.95,x)); ll=np.exp(-((y-ly)*L/K/2.6)**2)*(x>s['op']+.02)*(x<.985)*(.45+.55*(np.modf(np.abs(S))[0]<.62)); col=lerp(col,(hx(s['back'])*.6)*np.ones(3),ll*.34); col+=(np.exp(-(((y-ly)*L/K+3.2)/1.6)**2)*(x>s['op']+.02)*(x<.985)*.05)[...,None]
    # 머리: 아가미덮개, 앞아가미, 뺨 결
    hc=lerp(col,hx(s['mid'])*np.ones(3)*(.80 if not s.get('beak') else .96),head*(.30 if not s.get('beak') else .0)*z)
    col=np.where((head>0)[...,None],hc*(1+.05*(n3-.5)*head+.06*(n2-.5)*head)[...,None],col); eo=np.abs(x-op)*L/K; hv=(v>-.93)&(v<.62)
    col=lerp(col,hx(s['edge'])*np.ones(3),np.exp(-(eo/(3.0 if not s.get('black_op') else 9.5))**2)*hv*(.62 if not s.get('black_op') else .93)); col+=(np.exp(-(((x-op)*L/K-7)/5)**2)*hv*.07)[...,None]; col+=(np.exp(-(((x-op)*L/K+9)/7)**2)*hv*.10*z)[...,None]
    pr=s['op']-.092+.036*np.sqrt(np.clip(1-((y+.03)/.092)**2,0,1))-.0; pm=(np.abs(y+.03)<.086); col=lerp(col,hx(s['edge'])*np.ones(3),np.exp(-((x-pr)*L/K/2.6)**2)*pm*.34); col+=(np.exp(-(((x-pr)*L/K+6)/5)**2)*pm*.07)[...,None]
    for q,(gx,gy) in enumerate([(.17,.0),(.16,-.035),(.185,.03)]): col+=(np.exp(-(((x-gx)/.034)**2+((y-gy)/.024)**2))*.035)[...,None]
    # 입
    mx0,my0,mx1,my1=s['mouth']; tt=np.clip((x-mx0)/(mx1-mx0),0,1); my=my0+(my1-my0)*tt**1.3; ml=np.exp(-((y-my)*L/K/2.4)**2)*(x<mx1)*(x>-.002); lip=np.exp(-(((y-my)*L/K-7)/6)**2)*(x<mx1*.92)+np.exp(-(((y-my)*L/K+8)/7)**2)*(x<mx1*.88)
    col=lerp(col,hx('#e9d8c4' if not s.get('beak') else '#f2efe4')*np.ones(3)*(.93 if k!='bengeo' and k!='ginkkori' else .72),np.clip(lip,0,1)*.52); col=lerp(col,hx('#1a1413')*np.ones(3),np.clip(ml,0,1)*.86)
    if s.get('beak'): m=np.exp(-(((x-.006)/.011)**2+((y-my0)/.013)**2)); col=lerp(col,hx('#fffdf2')*np.ones(3),np.clip(m*1.3,0,.95)); col=lerp(col,hx('#1a1413')*np.ones(3),np.clip(ml*(x<.03),0,1)*.9)
    # 빛: 왼쪽 위
    nx=-np.gradient(half,axis=1)*L*.8*z; ny=v; nz=z+.12; q=np.sqrt(nx**2+ny**2+nz**2); nx,ny,nz=nx/q,ny/q,nz/q; bump=(rim-.6*groove)*.10*sc; Lx,Ly,Lz=-.30,.62,.72; dif=np.clip(nx*Lx+(ny+bump)*Ly+nz*Lz,0,1); spec=np.clip(nx*-.18+(ny+bump*1.6)*.40+nz*.90,0,1)**26
    lit=.50+.66*dif; col=col*lit[...,None]+(spec*(.15+.20*rnd*sc)*(1-.35*(n1)))[...,None]*np.array([.97,1.,.98]); col+=((1-z)**3*(v<0)*.10)[...,None]*np.array([.75,.92,1.]); col=lerp(col,hx('#0d1a20')*np.ones(3),np.clip(ss(.90,1.0,np.abs(v))*.26,0,1))
    over(img,np.clip(col,0,1),al)
    # 눈
    ex,ey,er=s['eye']; r=np.hypot(x-ex,(y-ey)*1.03)/er; an=np.arctan2(y-ey,x-ex); e=np.zeros((H,W,3)); ir=lerp(hx(s['iris'])*.62*np.ones((H,W,3)),hx(s['iris'])*1.16*np.ones((H,W,3)),ss(.5,.86,r)*(.75+.25*np.sin(an*31)*np.sin(an*17+1))); e[:]=ir
    e=lerp(e,hx('#0a0d0f')*np.ones(3),1-ss(.52,.60,r)); e=lerp(e,hx('#171c1e')*np.ones(3),ss(.86,1.0,r)*.85); e*=(1-.32*ss(-.3,.9,(y-ey)/er))[...,None]; h1=np.exp(-(((x-ex+er*.24)/(er*.17))**2+((y-ey-er*.30)/(er*.14))**2)); e=lerp(e,np.ones(3)*1.,np.clip(h1*1.3,0,1)); e+=(np.exp(-(((x-ex-er*.2)/(er*.3))**2+((y-ey+er*.34)/(er*.12))**2))*.16)[...,None]
    rg=np.exp(-((r-1.12)/.13)**2); img[...,:3]=lerp(img[...,:3],hx(s['edge'])*np.ones(3),rg*.45*al); over(img,np.clip(e,0,1),1-ss(.97,1.03,r))
    for nxx,rr in ((ex-er*1.55,5.0),(ex-er*2.05,3.6)): m=np.exp(-((np.hypot((x-nxx)*L/K,(y-ey-.012)*L/K*1.5)/rr)**4)); img[...,:3]=lerp(img[...,:3],hx('#14191a')*np.ones(3),m*.75)
    # 가슴지느러미
    pcb=lambda a:(s['op']+.028+.004*a,-.022-.052*a); fin(img,s,pcb,(lambda a:-np.radians(-3+34*a)) if s['pec']>.2 else (lambda a:-np.radians(2+40*a)),(lambda a:s['pec']*(1-.62*a**.85)) if s['pec']>.2 else (lambda a:s['pec']*(1.12-.62*a**.9)),13,s['fin2'] if k!='doldom' else s['fin'],s['mid'],s['fin'],edgew=.03,alpha=.62,seed=9,curve=-.18)
    A=img[...,3]; im=Image.fromarray((np.clip(np.dstack([img[...,:3],A]),0,1)*255).astype(np.uint8),'RGBA'); ys,xs=np.where(A>.02); im=im.crop((max(0,xs.min()-14),max(0,ys.min()-14),min(W,xs.max()+14),min(H,ys.max()+14))); w=round(1180*K); im=im.resize((w,round(im.height*w/im.width)),Image.LANCZOS); im.save((OUT if K==1 else Path(os.environ['OUT']))/f'{k}.webp',quality=84,method=5); print(k,im.size,((OUT if K==1 else Path(os.environ['OUT']))/f'{k}.webp').stat().st_size//1024,'KB',flush=True)
for k in sys.argv[1:] or SP: paint(k)
