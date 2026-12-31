import math
a=6378137.0; f=1/298.257222101; lon0=math.radians(127.5); lat0=math.radians(38); k0=.9996; X0=1e6; Y0=2e6
e2=f*(2-f); ep2=e2/(1-e2)
def M(p): return a*((1-e2/4-3*e2**2/64-5*e2**3/256)*p-(3*e2/8+3*e2**2/32+45*e2**3/1024)*math.sin(2*p)+(15*e2**2/256+45*e2**3/1024)*math.sin(4*p)-(35*e2**3/3072)*math.sin(6*p))
def inv(x,y):
    m=M(lat0)+(y-Y0)/k0; mu=m/(a*(1-e2/4-3*e2**2/64-5*e2**3/256)); e1=(1-math.sqrt(1-e2))/(1+math.sqrt(1-e2))
    p=mu+(3*e1/2-27*e1**3/32)*math.sin(2*mu)+(21*e1**2/16-55*e1**4/32)*math.sin(4*mu)+(151*e1**3/96)*math.sin(6*mu)+(1097*e1**4/512)*math.sin(8*mu)
    C=ep2*math.cos(p)**2; T=math.tan(p)**2; N=a/math.sqrt(1-e2*math.sin(p)**2); R=a*(1-e2)/(1-e2*math.sin(p)**2)**1.5; D=(x-X0)/(N*k0)
    la=p-(N*math.tan(p)/R)*(D**2/2-(5+3*T+10*C-4*C*C-9*ep2)*D**4/24+(61+90*T+298*C+45*T*T-252*ep2-3*C*C)*D**6/720)
    lo=lon0+(D-(1+2*T+C)*D**3/6+(5-2*C+28*T-3*C*C+8*ep2+24*T*T)*D**5/120)/math.cos(p)
    return math.degrees(la),math.degrees(lo)
