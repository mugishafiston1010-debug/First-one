"""Draws the leaf atlas from scratch: 4 x 4 tiles of twigs, flowers, grass and ground plants seen in Rwanda.
usage: python3 build_leaves.py <assets dir> [preview.png]     (needs numpy, scipy, pillow)
Every leaf is a small shaded stamp (fold, midrib, side veins) that is turned, foreshortened and laid over the ones behind it with a soft contact shadow."""
import sys,numpy as np; from PIL import Image,ImageDraw; from scipy import ndimage as ndi
O=sys.argv[1]; T=512; S=2; N=T*S; rng=np.random.default_rng(11); U=rng.uniform
class Tile:
    def __init__(s): s.c=np.zeros((N,N,3),np.float32); s.a=np.zeros((N,N),np.float32)
    def put(s,st,x,y,ang,L,W,mul=(1,1,1),sh=.35,piv=0.):
        """stamp st (h,w,4) with its base at (x,y) in tile units, pointing along ang (0 = right, 90 = up), L long, W wide"""
        h,w=st.shape[:2]; L*=N; W*=N; x*=N; y*=N; a=np.radians(ang); c,sn=np.cos(a),-np.sin(a); R=int(np.hypot(L,W)/2+4); mx=x+c*L*(.5-piv); my=y+sn*L*(.5-piv)
        x0,y0,x1,y1=int(max(0,mx-R)),int(max(0,my-R)),int(min(N,mx+R)),int(min(N,my+R))
        if x1-x0<2 or y1-y0<2: return
        Y,X=np.mgrid[y0:y1,x0:x1].astype(np.float32); X-=x; Y-=y; u=((X*c+Y*sn)/L+piv)*w-.5; v=((-X*sn+Y*c)/W+.5)*h-.5
        q=[ndi.map_coordinates(st[...,k],[v,u],order=1,mode='constant') for k in range(4)]; al=np.clip(q[3],0,1); rgb=np.stack(q[:3],2)/np.maximum(al,1e-3)[...,None]*np.array(mul,np.float32)
        d=s.c[y0:y1,x0:x1]; A=s.a[y0:y1,x0:x1]
        if sh: k=np.roll(np.roll(ndi.uniform_filter(al,9*S//2),3*S,0),S,1); d*=(1-sh*k)[...,None]
        d[:]=d*(1-al[...,None])+np.clip(rgb,0,1)*al[...,None]; A[:]=np.maximum(A,al)
    def line(s,pts,w0,w1,col,sh=.2):
        im=Image.new('L',(N,N),0); dr=ImageDraw.Draw(im); P=[(p[0]*N,p[1]*N) for p in pts]; m=len(P)-1
        for i in range(m): w=(w0+(w1-w0)*i/m)*N; dr.line([P[i],P[i+1]],fill=255,width=max(1,int(round(w)))); r=w/2; dr.ellipse((P[i+1][0]-r,P[i+1][1]-r,P[i+1][0]+r,P[i+1][1]+r),fill=255)
        a=np.asarray(im,np.float32)/255; g=ndi.gaussian_filter1d(a,2*S,axis=1)-np.roll(ndi.gaussian_filter1d(a,2*S,axis=1),2*S,1); s.c*=(1-a)[...,None]; s.c+=np.clip(np.array(col)*(1+g[...,None]*.9),0,1)*a[...,None]; s.a=np.maximum(s.a,a)
    def out(s):
        c=(s.c*s.a[...,None]).reshape(T,S,T,S,3).mean((1,3)); a=s.a.reshape(T,S,T,S).mean((1,3)); return np.dstack([c/np.maximum(a,1e-3)[...,None],a])
def leaf(col,w=.30,peak=.42,veins=9,fold=.20,rib=.35,tip=1.,n=192,edge=0.,curl=0.,gloss=.10,seed=0):
    """one leaf along +x; w = half width / length"""
    r=np.random.default_rng(seed); h=n//2; y,x=np.mgrid[0:h,0:n].astype(np.float32); x=(x+.5)/n; y=(y+.5)/h*2-1; p=np.log(.5)/np.log(peak); q=np.clip(x,1e-4,1)**p; prof=np.sin(np.pi*q)**(.75 if tip<1 else 1.0)*np.clip((1-x)*12*tip,0,1)**.5; prof=np.maximum(prof,0)
    e=np.abs(y)/np.maximum(prof,1e-3); al=np.clip((1-e)*prof*h*.35,0,1)
    sd=np.sign(y); vn=np.sin((x*veins-np.abs(y)*veins*w*1.1)*2*np.pi)*.5+.5; vl=np.exp(-((1-vn)/.12)**2)*np.clip(1-e,0,1)
    l=1+fold*sd*np.clip(e*3,0,1)*(1-.4*e)-.16*e*e+.10*vl+gloss*np.exp(-((y*sd-.45*prof)/.16)**2)*(sd<0)+.05*r.normal(size=(1,1)); l*=1-.18*np.exp(-x*9)
    rb=np.exp(-(y/.045)**2)*np.clip(1-x*.8,0,1); c=np.array(col,np.float32)*l[...,None]; c=c*(1-rib*rb[...,None])+np.array([.62,.68,.40])*rib*rb[...,None]
    if edge: k=np.clip((e-.75)*4,0,1)*edge; c=c*(1-k[...,None])+np.array([.45,.36,.16])*k[...,None]
    return np.dstack([np.clip(c,0,1)*al[...,None],al])
def jit(b,s=.10,h=.06): k=1+rng.normal(0,s); d=rng.normal(0,h); return (k*(1+d),k,k*(1-d*1.3))
def curve(x,y,a,L,bend,n=8):
    P=[(x,y)]; A=[a]
    for i in range(n): a+=bend/n; x+=np.cos(np.radians(a))*L/n; y-=np.sin(np.radians(a))*L/n; P.append((x,y)); A.append(a)
    return P,A
def at(P,A,t): i=min(int(t*(len(P)-1)),len(P)-2); f=t*(len(P)-1)-i; return P[i][0]*(1-f)+P[i+1][0]*f,P[i][1]*(1-f)+P[i+1][1]*f,A[i]
def twigs(t,n,len0,col,w=.010,spread=62,bend=30,x0=.5,y0=.995,up=(.30,.62)):
    """a stem with side twigs; returns the twigs that carry leaves, back to front"""
    P,A=curve(x0,y0,90+U(-6,6),len0,U(-18,18)); t.line(P,w,w*.35,col); K=[(P,A,len0)]
    for i in range(n): f=.12+.86*(i+.5)/n; x,y,a=at(P,A,f); sd=1 if i%2 else -1; L=U(*up)*(1-.45*f)*len0; p,b=curve(x,y,a+sd*U(spread*.6,spread),L,-sd*U(0,bend)); t.line(p,w*.5,w*.2,col); K.append((p,b,L))
    return K
tiles=[]
def tile(f): t=Tile(); f(t); tiles.append(t.out()); return f
def shade(y,lo=.62,hi=1.12): return lo+(hi-lo)*(1-y)
# 0 mango and avocado: whorls of long glossy leaves round every twig tip, a few young ones bronze
@tile
def mango(t):
    st=[leaf((.215,.315,.115),peak=.45,veins=13,seed=i,gloss=.16) for i in range(3)]; yg=leaf((.42,.33,.17),peak=.45,veins=13)
    K=twigs(t,9,.72,(.30,.26,.19)); tips=[(p[-1][0],p[-1][1],a[-1]) for p,a,l in K]+[(*at(p,a,.45)[:2],a[4]) for p,a,l in K[1:]]
    for lay in range(3):
        for x,y,a in sorted(tips,key=lambda q:q[1]):
            m=int(U(5,8)); 
            for i in range(m): b=a+(i-(m-1)/2)*(300/m)*U(.75,1.1)+U(-14,14); L=U(.17,.25); f=U(.45,1); k=shade(y)*(.62+.2*lay)*U(.88,1.1); q=jit(0,.06,.05); t.put(yg if lay==2 and U()<.05 else st[int(U(0,3))],x+U(-.02,.02),y+U(-.02,.02),b,L,L*.25*f,tuple(np.array(q)*k))
# 1 fig and other broadleaf street trees: small oval leaves, very dense
@tile
def broad(t):
    st=[leaf((.255,.365,.130),peak=.5,veins=7,seed=i) for i in range(3)]; K=twigs(t,13,.80,(.33,.29,.22),spread=70,up=(.34,.62))
    for lay in range(4):
        for p,a,l in K:
            m=int(15*l/.4)
            for i in range(m): f=U(.12,1.04); x,y,b=at(p,a,min(f,1)); sd=1 if i%2 else -1; L=U(.060,.092); k=shade(y)*(.56+.16*lay)*U(.86,1.12); t.put(st[int(U(0,3))],x+U(-.022,.022),y+U(-.022,.022),b+sd*U(25,85),L,L*.56*U(.45,1),tuple(np.array(jit(0,.06,.06))*k),sh=.30)
# 2 eucalyptus: thin sickle leaves that hang straight down, grey green
@tile
def euca(t):
    def sick(i):
        s=leaf((.300,.375,.235),peak=.36,veins=5,fold=.10,rib=.45,seed=i,gloss=.05); h,w=s.shape[:2]; Y,X=np.mgrid[0:h,0:w].astype(np.float32); off=(X/w-.5)**2*h*(.55 if i%2 else -.55); return np.dstack([ndi.map_coordinates(s[...,k],[(Y-h/2)*1.9+h/2+off-h*.06,X],order=1) for k in range(4)])
    st=[sick(i) for i in range(4)]; P0,A0=curve(.5,.02,-88,.62,U(-14,14)); t.line(P0,.010,.004,(.52,.42,.32)); K=[(P0,A0,.62)]
    for i in range(11): x,y,a=at(P0,A0,.05+.9*i/11); sd=1 if i%2 else -1; p,b=curve(x,y,a+sd*U(35,80),U(.20,.40),-sd*U(30,65)); t.line(p,.005,.002,(.55,.42,.30)); K.append((p,b,.3))
    for lay in range(4):
        for p,a,l in K:
            for i in range(int(8*l/.3)): x,y,b=at(p,a,U(.1,1)); L=U(.13,.21); k=(.60+.15*lay)*U(.85,1.14)*(1.05-.25*y); q=np.array(jit(0,.05,.05)); q=q*np.array([1.28,1.0,.80]) if U()<.10 else q; t.put(st[int(U(0,4))],x,y,-90+(b+90)*.28+U(-22,22),L,L*.30*U(.5,1),tuple(q*k),sh=.28)
def pinnate(t,x,y,a,L,lf,n,l0,w0,mul,bend=0,rib=(.36,.42,.20),ang=62,taper=.55,sh=.18,rw=.0035):
    P,A=curve(x,y,a,L,bend); t.line(P,rw,rw*.4,tuple(np.array(rib)*np.mean(mul)))
    for i in range(n):
        f=.10+.90*(i+.5)/n; px,py,b=at(P,A,f); k=np.sin(np.pi*min(1,.16+f*.80))**taper
        for sd in(-1,1): t.put(lf,px,py,b+sd*ang*(1.05-.35*f),l0*k*U(.9,1.1),w0*k,tuple(np.array(mul)*U(.9,1.1)),sh=sh)
    t.put(lf,*P[-1],A[-1],l0*.6,w0*.7,mul,sh=sh)
# 3 grevillea: fern-like leaves, olive above and silver below
@tile
def grevillea(t):
    st=leaf((.285,.345,.165),peak=.4,veins=2,rib=.3); sv=leaf((.46,.49,.38),peak=.4,veins=2,rib=.2); K=twigs(t,8,.74,(.36,.30,.23),spread=55)
    for lay in range(3):
        for p,a,l in K:
            for i in range(int(6*l/.32)): x,y,b=at(p,a,U(.2,1)); sd=1 if i%2 else -1; k=shade(y)*(.62+.18*lay)*U(.88,1.1); pinnate(t,x,y,b+sd*U(15,70),U(.15,.23),sv if U()<.16 else st,8,.060,.013,tuple(np.array(jit(0,.05,.05))*k),bend=-sd*U(0,40),ang=50)
# feathery compound leaves drawn once at high quality and then used as stamps
def frond(col,n1,n2,l1,ang=65,wd=.5):
    t=Tile(); lf=leaf(col,peak=.5,veins=3,rib=.15,n=64); P,A=curve(.02,.5,0,.94,6); t.line(P,.008,.003,(.40,.44,.22))
    for i in range(n1):
        f=.10+.90*(i+.5)/n1; x,y,a=at(P,A,f); k=np.sin(np.pi*(.14+f*.80))**.55*l1
        for sd in(-1,1):
            p,b=curve(x,y,a+sd*ang*(1.05-.3*f),k,-sd*8,5); t.line(p,.004,.002,(.36,.42,.20)); m=n2
            for j in range(m): g=.08+.92*(j+.5)/m; px,py,c=at(p,b,g); q=k/m*1.9*np.sin(np.pi*(.2+g*.7))**.4; [t.put(lf,px,py,c+s2*66,q,q*.42,jit(0,.09,.05),sh=.12) for s2 in(-1,1)]
    a=t.a[::2,::2]; h=int(T*wd/2); r=np.dstack([t.c[::2,::2]*a[...,None],a])[T//2-h:T//2+h]; return r
JF=frond((.300,.420,.150),13,11,.26); AF=frond((.270,.350,.150),9,14,.20,wd=.46)
# 4 jacaranda and flamboyant foliage: big airy double-feathered leaves
@tile
def jaca(t):
    K=twigs(t,7,.62,(.38,.33,.26),spread=62)
    for lay in range(3):
        for p,a,l in K:
            for i in range(int(4*l/.32)+1): x,y,b=at(p,a,U(.35,1)); sd=1 if i%2 else -1; k=shade(y,.70,1.15)*(.62+.20*lay)*U(.88,1.1); L=U(.30,.42); t.put(JF,x,y,b+sd*U(5,78),L,L*.5*U(.55,1),tuple(np.array(jit(0,.05,.05))*k),sh=.25)
# 5 umbrella acacia: tiny feathers packed in flat pads, with twigs showing
@tile
def acacia(t):
    for i in range(16): P,A=curve(.5+U(-.05,.05),.98,90+U(-78,78),U(.45,.85),U(-30,30)); t.line(P,.007,.002,(.36,.31,.25),0)
    for lay in range(4):
        for i in range(120): r=np.sqrt(U()); a=U(0,np.pi); x=.5+np.cos(a)*r*.47; y=.80-np.sin(a)*r*.66+U(0,.12); k=shade(y,.62,1.16)*(.56+.16*lay)*U(.88,1.12); L=U(.075,.125); t.put(AF,x,y,U(-10,190),L,L*.46*U(.5,1),tuple(np.array(jit(0,.06,.05))*k),sh=.22)
# 6 cypress: flat sprays of scale leaves, dark blue green with paler tips
@tile
def cypress(t):
    sc=leaf((.190,.285,.150),peak=.45,veins=1,rib=.1,n=48)
    def spray(x,y,a,L,d,k):
        P,A=curve(x,y,a,L,U(-22,22),6); m=max(4,int(L/.0125))
        for i in range(m): f=(i+.5)/m; px,py,b=at(P,A,f); w=(.0115-.004*f)*(1+.25*(d>0)); g=k*(.82+.42*f); t.put(sc,px,py,b+U(-24,24),.030,w,tuple(np.array(jit(0,.07,.05))*g),sh=.14)
        if d>0:
            for i in range(int(4+L*22)): f=U(.12,.95); px,py,b=at(P,A,f); spray(px,py,b+(1 if i%2 else -1)*U(26,48),L*U(.28,.5)*(1.15-.6*f),d-1,k*U(.9,1.1))
    for lay in range(3):
        for i in range(8): a=90+(i-3.5)*19+U(-7,7); spray(.5+U(-.09,.09),.97+U(-.16,0),a,U(.44,.74)-(lay*.07),2 if lay else 1,(.58+.2*lay))
# 7 bamboo: fans of narrow leaves on thin arching twigs
@tile
def bamboo(t):
    st=[leaf((.365,.465,.170),peak=.28,veins=4,fold=.14,rib=.3,seed=i) for i in range(3)]; K=[]
    for i in range(10): P,A=curve(.5+U(-.05,.05),.98,90+(i-4.5)*17,U(.55,.86),(-1 if i<5 else 1)*-U(0,45)); t.line(P,.006,.002,(.50,.50,.25)); K.append((P,A))
    for lay in range(4):
        for P,A in K:
            for i in range(9): x,y,b=at(P,A,U(.16,1)); n=int(U(2,5)); [t.put(st[int(U(0,3))],x,y,b*.75+(-90 if b<0 else 0)*.0+U(-58,58)-10,(L:=U(.12,.20)),L*.13*U(.55,1),tuple(np.array(jit(0,.07,.06))*(shade(y)*(.60+.15*lay)*U(.88,1.12))),sh=.24) for j in range(n)]
def petal(c0,c1,n=96,cup=.25):
    y,x=np.mgrid[0:n,0:n].astype(np.float32); x=(x+.5)/n; y=(y+.5)/n*2-1; pr=np.sqrt(np.clip(x,0,1))*np.clip((1-x)*3,0,1)**.5; al=np.clip((pr-np.abs(y))*n*.25,0,1); g=x[...,None]; c=np.array(c0)*(1-g)+np.array(c1)*g; c=c*(1+cup*(np.abs(y)/np.maximum(pr,.05))[...,None]*np.sign(y)[...,None]*.6-.12*np.abs(y)[...,None]); return np.dstack([np.clip(c,0,1)*al[...,None],al])
def bloom(t,p,x,y,r,n,mul,f=1.,a0=None):
    a0=U(0,360) if a0 is None else a0
    for i in range(n): a=a0+i*360/n; t.put(p,x,y,a+U(-7,7),r*U(.85,1.1)*(f+(1-f)*abs(np.cos(np.radians(a)))),r*.78,tuple(np.array(mul)*U(.86,1.12)),sh=.16)
# 8 jacaranda in flower: loose violet panicles, a few feathers behind
@tile
def jacaflower(t):
    pt=petal((.44,.36,.66),(.60,.50,.84)); tr=leaf((.47,.38,.70),peak=.72,veins=0,rib=.0,fold=.16); K=twigs(t,9,.72,(.40,.35,.30),spread=66,up=(.34,.58))
    for p,a,l in K[1:4]: x,y,b=at(p,a,.7); t.put(JF,x,y,b+U(-30,30),.30,.13,(.72,.76,.7))
    for lay in range(4):
        for p,a,l in K:
            for i in range(15): x,y,b=at(p,a,U(.22,1.04)); x+=U(-.055,.055); y+=U(-.055,.055); k=shade(y,.66,1.14)*(.62+.14*lay)*U(.86,1.12); h=np.array([1+U(-.07,.07),1,1+U(-.03,.05)])*k; L=U(.040,.058); g=U(-150,-30) if U()<.6 else b+U(-60,60); t.put(tr,x,y,g,L,L*.42,tuple(h*.92),sh=.2); bloom(t,pt,x+np.cos(np.radians(g))*L*.9,y-np.sin(np.radians(g))*L*.9,.017,5,h*1.1,U(.4,1))
# 9 flame trees: scarlet heads over dark leaves
@tile
def flame(t):
    lf=leaf((.215,.320,.120),peak=.48,veins=9); p1=petal((.70,.10,.035),(.86,.22,.05),cup=.35); p2=petal((.80,.26,.05),(.93,.46,.10)); K=twigs(t,9,.72,(.32,.27,.21),spread=66)
    for lay in range(3):
        for p,a,l in K:
            for i in range(9): x,y,b=at(p,a,U(.1,1)); L=U(.10,.15); k=shade(y,.6,1.05)*(.56+.18*lay)*U(.88,1.1); t.put(lf,x,y,b+(1 if i%2 else -1)*U(20,95),L,L*.36*U(.5,1),tuple(np.array(jit(0,.06,.05))*k),sh=.28)
    hd=[(p[-1][0]+U(-.02,.02),p[-1][1]) for p,a,l in K]+[(*at(p,a,.5)[:2],) for p,a,l in K[1:]]+[(U(.2,.8),U(.12,.55)) for i in range(5)]
    for x,y in sorted(hd,key=lambda q:q[1]):
        R=U(.045,.072)
        for i in range(24): a=U(0,360); r=R*np.sqrt(U()); X,Y=x+np.cos(a)*r,y+np.sin(a)*r*.8; k=(.62+.5*(i/24))*(1-.25*(Y-y)/R)*U(.9,1.08); bloom(t,p2 if U()<.22 else p1,X,Y,U(.018,.028),5,(k,k,k),U(.5,1))
# 10 banana leaf: strong midrib, fine side veins, torn by the wind; the base is at the bottom
def noise(n,s,seed): a=ndi.gaussian_filter(np.random.default_rng(seed).normal(size=(n,n)).astype(np.float32),s,mode='wrap'); return a/a.std()
def banana():
    y,x=np.mgrid[0:N,0:N].astype(np.float32)/N; y=1-y; u=np.abs(x-.5)*2; sd=np.sign(x-.5); n1,n2,n3=noise(N,60,1),noise(N,14,2),noise(N,5,3); r=np.random.default_rng(3)
    vn=np.sin((y*92-u*13+n1*.12)*2*np.pi)*.5+.5; pl=np.sin((y*13-u*1.9+n1*.25)*2*np.pi)*.5+.5; base=np.stack([.300+.03*vn,.430+.045*vn,.125+.015*vn],2)*(.80+.26*pl+.05*n1+.04*n2)[...,None]*(1+.07*sd)[...,None]
    rib=np.exp(-(u/(.030-.016*y))**2)[...,None]; base=base*(1-rib)+np.array([.60,.66,.34])*(1-.25*(x>.5))[...,None]*rib; dark=np.exp(-((u-.055)/.03)**2)[...,None]*.25; base*=1-dark
    br=np.clip((u-.86)*7+n2*.22,0,1)[...,None]*.8; base=base*(1-br)+np.array([.40,.29,.14])*br; A=np.ones((N,N),np.float32)
    for s_ in(-1,1):
        for k in range(22):
            y0=r.uniform(.05,.99); ln=r.uniform(.3,.92)**1.2; wd=r.uniform(.002,.016)*(1.4 if k%4==0 else .7); q=(x-.5)*2*s_; path=y0+(q-1)*.13+n1*.004; A*=1-((np.abs(y-path)<wd*np.clip((q-(1-ln))/ln,0,1)**.8*1.6)&(q>1-ln))
    c=np.clip(base,0,1).reshape(T,S,T,S,3).mean((1,3)); return np.dstack([c,A.reshape(T,S,T,S).mean((1,3))])
tiles.append(banana())
# 11 bougainvillea and garden shrubs: magenta bracts in papery threes over small leaves
@tile
def bougain(t):
    lf=leaf((.250,.355,.130),peak=.45,veins=6); br=leaf((.66,.115,.36),peak=.50,veins=6,rib=.25,fold=.26); K=twigs(t,12,.80,(.36,.30,.23),spread=74,up=(.36,.62))
    for lay in range(4):
        for p,a,l in K:
            for i in range(11): x,y,b=at(p,a,U(.1,1.02)); x+=U(-.02,.02); y+=U(-.02,.02); L=U(.05,.075); k=shade(y)*(.58+.15*lay)*U(.86,1.12); t.put(lf,x,y,b+(1 if i%2 else -1)*U(20,90),L,L*.55*U(.5,1),tuple(np.array(jit(0,.06,.05))*k),sh=.26)
            if lay>0:
                for i in range(7):
                    x,y,b=at(p,a,U(.45,1.05)); x+=U(-.035,.035); y+=U(-.035,.035); g=U(0,360); k=shade(y,.7,1.15)*(.68+.12*lay)*U(.86,1.12); [t.put(br,x,y,g+j*120+U(-15,15),(L:=U(.036,.048)),L*.75*U(.6,1),(k,k,k*U(.9,1.1)),sh=.2) for j in range(3)]
# ---- ground plants
def blade(t,x,L,lean,w,col,bend=1.,sh=.10,y0=1.0):
    P=[]; m=14; im=None
    for i in range(m+1): f=i/m; P.append((x+lean*L*f**(1+bend),y0-L*(f-.18*abs(lean)*f*f)))
    a=np.zeros((N,N),np.float32); I=Image.new('L',(N,N),0); d=ImageDraw.Draw(I)
    for i in range(m): f=i/m; w0,w1=w*(1-f)**.65,w*(1-(i+1)/m)**.65; q=[(P[i][0]-w0,P[i][1]),(P[i+1][0]-w1,P[i+1][1]),(P[i+1][0]+w1,P[i+1][1]),(P[i][0]+w0,P[i][1])]; d.polygon([(X*N,Y*N) for X,Y in q],fill=255)
    a=np.asarray(I,np.float32)/255; yy=(np.arange(N)[:,None]/N); g=(.46+.66*np.clip((y0-yy)/max(L,.01),0,1)); xx=np.arange(N)[None,:]/N; hl=1+.16*np.sin((xx*N/S+yy*40)*.9); c=np.array(col,np.float32)*(g*hl)[...,None]; tip=np.clip(((y0-yy)/L-.62)*2.6,0,1)*(U()<.5); c=c*(1-tip[...,None]*.7)+np.array([.60,.52,.32])*tip[...,None]*.7
    t.c[:]=t.c*(1-a[...,None])+np.clip(c,0,1)*a[...,None]; t.a=np.maximum(t.a,a); return P
GC=[(.330,.420,.170),(.285,.390,.140),(.400,.440,.210),(.250,.345,.130),(.470,.450,.260)]
# 12 meadow grass: many fine blades of every height
@tile
def grass(t):
    for i in range(210): x=.5+rng.normal(0,.19); x=np.clip(x,.05,.95); L=U(.22,.60)+(U()<.3)*U(.1,.34); blade(t,x,L,(x-.5)*.9+rng.normal(0,.28),U(.0025,.0058),np.array(GC[int(U(0,5))])*U(.68,1.12)*(.72+.28*i/210),U(.6,1.6))
# 13 tall grass in seed: bare straw stems with open plumes
@tile
def seed(t):
    for i in range(60): x=np.clip(.5+rng.normal(0,.17),.1,.9); blade(t,x,U(.22,.52),(x-.5)*1.0+rng.normal(0,.35),U(.003,.006),np.array(GC[int(U(0,5))])*U(.7,1.05))
    gr=leaf((.640,.545,.370),peak=.5,veins=2,rib=.2,n=32)
    for i in range(24):
        x=np.clip(.5+rng.normal(0,.14),.15,.85); L=U(.60,.93); P=blade(t,x,L,(x-.5)*.55+rng.normal(0,.12),.0021,(.55,.50,.31),U(.8,1.8)); pk=U(.8,1.15)
        for j in range(40): f=U(.68,1); q=f*14; k=min(int(q),13); X=P[k][0]+(P[k+1][0]-P[k][0])*(q-k); Y=P[k][1]+(P[k+1][1]-P[k][1])*(q-k); w=.030*np.sin(np.pi*min(1,(1-f)/.32*.8+.1)); t.put(gr,X+U(-w,w),Y+U(-.008,.012),90+U(-50,50),.020,.0065,(pk*U(.8,1.1),)*3,sh=.05)
# 14 tea: a flat plucked table of upright young leaves above dark old ones
@tile
def tea(t):
    old=leaf((.170,.275,.100),peak=.48,veins=9,gloss=.2); new=leaf((.400,.520,.170),peak=.48,veins=8,gloss=.12)
    for i in range(26): P,A=curve(.5+U(-.18,.18),1.,90+U(-34,34),U(.4,.8),U(-20,20)); t.line(P,.007,.003,(.30,.25,.18),0)
    for lay in range(5):
        for i in range(85): x=U(.05,.95); y=.95-U(0,1)**.8*(.62+.05*lay); L=U(.085,.125); k=(.40+.5*(1-y))*(.72+.12*lay)*U(.85,1.1); t.put(old,x,y,90+U(-85,85),L,L*.40*U(.5,1),tuple(np.array(jit(0,.06,.05))*k),sh=.28)
    for i in range(95): x=U(.05,.95); y=.34+U(-.06,.16)+.10*abs(x-.5); n=3; g=90+U(-24,24); k=U(.82,1.1); [t.put(new,x,y,g+(j-1)*34,(L:=U(.07,.11)*(1-.15*(j==1))),L*.32,(k,k,k*.95),sh=.22) for j in range(3)]
# 15 four quarter tiles: fern, yellow daisies, pink and white cosmos, broad-leaved weeds
def quarter(f,ox,oy,dst):
    t=Tile(); f(t); q=t.out(); m=T//2; a=q[...,3]; c=(q[...,:3]*a[...,None]).reshape(m,2,m,2,3).mean((1,3)); a=a.reshape(m,2,m,2).mean((1,3)); dst[oy*m:oy*m+m,ox*m:ox*m+m]=np.dstack([c/np.maximum(a,1e-3)[...,None],a])
def fern(t):
    lf=leaf((.300,.430,.140),peak=.35,veins=9,rib=.3)
    for i in range(11): a=90+(i-5)*15+U(-6,6); k=(.62+.45*(i%3)/2)*U(.9,1.08); pinnate(t,.5+U(-.03,.03),.99,a,U(.58,.90),lf,17,.17,.040,(k,k*1.0,k*.92),bend=(-1 if a<90 else 1)*-U(20,70)*-1,ang=70,taper=.8,rw=.007,sh=.2)
def daisies(c0,c1,eye,n,np_,r):
    def f(t):
        for i in range(70): x=np.clip(.5+rng.normal(0,.2),.06,.94); blade(t,x,U(.2,.5),(x-.5)*.9+rng.normal(0,.3),U(.004,.009),np.array(GC[int(U(0,4))])*U(.6,.95))
        pt=petal(c0,c1); e=leaf(eye,peak=.5,veins=0,rib=0,fold=0,n=32)
        for i in range(n): x=np.clip(.5+rng.normal(0,.24),.10,.90); L=U(.42,.86); P=blade(t,x,L,(x-.5)*.4+rng.normal(0,.16),.0042,(.30,.40,.16)); X,Y=P[-1]; X=np.clip(X,.09,.91); Y=max(Y,.09); k=U(.85,1.1); f_=U(.35,1); bloom(t,pt,X,Y,r*U(.8,1.15),np_,(k,k,k),f_); [t.put(e,X+U(-.008,.008),Y+U(-.008,.008),U(0,360),.030,.026,(U(.8,1.1),)*3,sh=0) for j in range(4)]
    return f
def weeds(t):
    lf=leaf((.255,.375,.130),peak=.42,veins=9,rib=.3); l2=leaf((.330,.440,.165),peak=.42,veins=8)
    for lay in range(4):
        for i in range(26): x=.5+U(-.34,.34); y=1-U(.02,.60)*(1-abs(x-.5)*1.3); L=U(.16,.27); k=(.52+.6*(1-y))*(.74+.11*lay)*U(.88,1.1); t.put(lf if U()<.6 else l2,x,y,90+(.5-x)*150+U(-50,50),L,L*.52*U(.55,1),(k,k,k*.95),sh=.3)
Q=np.zeros((T,T,4),np.float32); quarter(fern,0,0,Q); quarter(daisies((.80,.58,.05),(.90,.72,.10),(.45,.28,.06),17,10,.052),1,0,Q); quarter(daisies((.80,.46,.62),(.88,.64,.77),(.75,.58,.10),15,8,.060),0,1,Q); quarter(weeds,1,1,Q); tiles.append(Q)
# ---- assemble: colour spreads into the clear pixels so that small copies keep clean edges
at_=np.zeros((T*4,T*4,4),np.float32)
for i,b in enumerate(tiles):
    b=b.copy(); a=b[...,3:4]; m=(b[...,:3]*a).sum((0,1))/a.sum(); acc=b[...,:3]*(a>.5); w=(a>.5).astype(np.float32); fill=np.broadcast_to(m,b[...,:3].shape).copy()
    for s_ in(24,8,3,1.2): q=ndi.gaussian_filter(w,(s_,s_,0)); fill=np.where(q>.02,ndi.gaussian_filter(acc,(s_,s_,0))/np.maximum(q,1e-4),fill)
    b[...,:3]=np.where(a>.6,b[...,:3],fill); e=2 if i!=10 else 0
    b[:2,:,3]=0; b[:,:2,3]=0; b[:,-2:,3]=0
    if i in(2,): b[-2:,:,3]=0
    at_[(i//4)*T:(i//4)*T+T,(i%4)*T:(i%4)*T+T]=b
k=lambda x:np.round(np.clip(x,0,1)*255).astype(np.uint8)
Image.fromarray(k(at_[...,:3])).save(f'{O}/leaves.webp',quality=80,method=6); Image.fromarray(k(at_[...,3])).save(f'{O}/leaves_a.webp',quality=70,method=6)
if len(sys.argv)>2: Image.fromarray(k(at_[...,:3]*at_[...,3:]+(1-at_[...,3:])*np.array([.36,.38,.52]))).save(sys.argv[2])
for i in range(16): b=at_[(i//4)*T:(i//4)*T+T,(i%4)*T:(i%4)*T+T]; print(i,'cover %.2f'%b[...,3].mean(),'mean',(b[...,:3]*b[...,3:]).sum((0,1))/b[...,3].sum())
