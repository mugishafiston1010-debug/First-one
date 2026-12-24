"""Builds the texture set. usage: python3 build_textures.py <downloads dir> <assets dir>, or `road` as the first argument for the road textures only (no downloads needed)"""
import sys,numpy as np; from PIL import Image,ImageDraw,ImageFont,ImageFilter; from scipy import ndimage as ndi
D,O=sys.argv[1:3]; EZ=D+'/npm/ez/package/src/'; rng=np.random.default_rng(5)
def im(p,n=None,mode='RGB'):
    i=Image.open(p).convert(mode); return np.asarray(i.resize((n,n),Image.LANCZOS) if n else i,dtype=np.float32)/255
def save(a,name,q=88,**k): Image.fromarray(np.round(np.clip(a,0,1)*255).astype(np.uint8)).save(f'{O}/{name}',quality=q,method=6,**k)
def wblur(a,s): return ndi.gaussian_filter(a,(s,s) if a.ndim==2 else (s,s,0),mode='wrap')
def nrm(h,k): gx=(np.roll(h,-1,1)-np.roll(h,1,1))*k; gy=(np.roll(h,-1,0)-np.roll(h,1,0))*k; l=np.sqrt(gx*gx+gy*gy+1); return -gx/l*.5+.5,-gy/l*.5+.5
def lum(a): return a@np.array([.3,.59,.11],np.float32)
def tnoise(n,s): a=wblur(rng.normal(size=(n,n)).astype(np.float32),s); return a/a.std()
def fb(n,s0,o=5,g=.55):
    t=0;a=1
    for k in range(o): t=t+a*tnoise(n,s0/2**k) if s0/2**k>.4 else t; a*=g
    return t/np.std(t)
def tone(a,mean,sat=1.,con=1.):
    l=lum(a)[...,None]; b=l+(a-l)*sat; m=b.mean((0,1)); return np.clip((b-m)*con*np.array(mean)/np.maximum(m,1e-3)+np.array(mean),0,1)
def flat(a,s=90): return np.clip(a/np.maximum(wblur(a,s),.02)*a.mean((0,1)),0,1)  # remove large light/dark blotches
# ---- roads
def vor(n,cells,r=None):
    r=r or rng; c=n/cells; px=(r.random((cells,cells))+np.arange(cells))*c; py=(r.random((cells,cells))+np.arange(cells)[:,None])*c; val=r.random((cells,cells))
    Y,X=np.mgrid[0:n,0:n]; ci=(Y/c).astype(int); cj=(X/c).astype(int); f1=np.full((n,n),1e9);f2=f1.copy();v=np.zeros((n,n))
    for a in(-1,0,1):
        for b in(-1,0,1):
            i=(ci+a);j=(cj+b); dx=px[i%cells,j%cells]+(j-j%cells)*c-X; dy=py[i%cells,j%cells]+(i-i%cells)*c-Y; d_=np.sqrt(dx*dx+dy*dy); n1=d_<f1
            f2=np.where(n1,f1,np.minimum(f2,d_)); v=np.where(n1,val[i%cells,j%cells],v); f1=np.where(n1,d_,f1)
    return f1/c,f2/c,v
def road():
    """Road surfaces for js/road.js. road.webp: grey tiles of 2 x 2 m, albedo on the left and height on the right, one material per row
    (asphalt, rubble masonry, concrete, loose gravel, pavers). road_w.webp: wear of 12 x 24 m of road, one grey tile per channel
    (distance to open cracks, distance to sealed cracks, oil and stains, tyre marks)."""
    N=1024; r=np.random.default_rng(11); Y,X=np.mgrid[0:N,0:N]
    tn=lambda s,sy=None:(lambda a:a/a.std())(ndi.gaussian_filter(r.normal(size=(N,N)).astype(np.float32),(s if sy is None else sy,s),mode='wrap'))
    hp=lambda a,s:a-wblur(a.astype(np.float32),s)+a.mean() # no large blotches, so the tile cannot be recognised
    n01=lambda a:(a-a.min())/(a.max()-a.min())
    S=[]
    # asphalt: 8 to 14 mm stones with worn flat tops in a dark, slightly sunken mortar of bitumen and sand
    f1,f2,v=vor(N,150,r); g1,g2,u=vor(N,260,r); k1=np.clip((f2-f1)*2.6,0,1)**.55; k2=np.clip((g2-g1)*2.2,0,1)**.6; top=v>.42; sand=tn(.7)
    h=np.where(top,.50+.40*k1*(.75+.25*v),np.where(u>.35,.30+.32*k2,.22))+.030*sand+.025*tn(3); h=np.clip(hp(h,26),0,1); tone_=np.where(top,.36+.62*v**2.2*(.7+.6*u),.30+.22*u)
    al=tone_*(.50+.62*np.clip((h-.25)*1.7,0,1))+.035*sand+.03*tn(2); S.append((np.clip(hp(al,20)*1.02,0,1),h))
    # rubble masonry: rough stones of 15 to 30 cm set in light mortar
    w1,w2=tn(26)*7,tn(26)*7; f1,f2,v=vor(N,9,r); yi=(Y+w1).astype(int)%N; xi=(X+w2).astype(int)%N; e=(f2-f1)[yi,xi]; v=v[yi,xi]; st=np.clip((e-.055)*7,0,1); dome=1-(1-np.clip(e*2.2,0,1))**3
    rg=fbr(r,N,40,6,.6)*.10+.04*tn(1.6); h=np.where(st>0,.34+.50*st**.6*(.72+.28*dome)+rg*.8*st,.30+.02*tn(2)); al=np.where(st>.35,(.26+.52*v)*(1+.55*rg+.10*tn(3))+.03*tn(1),.62+.05*tn(5)+.03*tn(1.2))*(.72+.28*np.clip(np.abs(st-.30)*3.2,0,1)); S.append((np.clip(al,0,1),np.clip(h,0,1)))
    # concrete: cement skin, sand, air holes, faint boards
    pf,_,pv=vor(N,70,r); hole=np.clip((pf-(.02+.17*(pv>.80)*pv))*16,0,1); sk=fbr(r,N,55,6,.6); h=.62+.045*sk+.03*tn(1)-.38*(1-hole); al=.60+.075*sk+.045*tn(1.1)+.035*tn(9,2)-.26*(1-hole); S.append((np.clip(al,0,1),np.clip(h,0,1)))
    # loose gravel and grit: height is zero between the stones, so a threshold on it sets how much lies about
    h=np.zeros((N,N)); al=np.full((N,N),.5)
    for cells,den,s0 in((230,.55,.30),(110,.42,.48),(46,.30,.72),(24,.16,1.)):
        f1,f2,v=vor(N,cells,r); a=fbr(r,N,900/cells/2,2,.5)*.05; q=np.clip(1-(f1+a)/(.12+.30*((v*7.3)%1)),0,1)*(v<den); k=np.sqrt(q)*s0; al=np.where(k>h,.22+.70*((v*31.7)%1)*(.75+.25*q),al); h=np.maximum(h,k)
    S.append((np.clip(al+.04*tn(1),0,1),np.clip(h,0,1)))
    # pavers: 20 x 10 cm blocks laid herringbone, each a little higher or tilted
    U=X*20/N; V=Y*20/N; a=np.floor(U).astype(int); b=np.floor(V).astype(int); d=(a-b)%4; ox=np.where(d==1,a-1,a); oy=np.where(d==2,b-1,b); hz=d<2; lx=U-ox; ly=V-oy; W=np.where(hz,2.,1.); H=np.where(hz,1.,2.)
    i=(ox%20)*20+oy%20; t=[r.random(400)[i] for _ in range(4)]; ed=np.minimum(np.minimum(lx,W-lx),np.minimum(ly,H-ly))+.010*tn(4)+.006*tn(1.5); chip=tn(7)>2.35
    k=np.clip((ed-.022-.05*chip)/.085,0,1); h=.12+(.62+.13*(t[0]-.5)+(lx/W-.5)*(t[1]-.5)*.16+(ly/H-.5)*(t[2]-.5)*.16)*k**.5+.022*tn(1.1)*k+.02*tn(6)*k; al=np.where(k>.02,(.50+.30*(t[3]-.5)+.06*tn(1.2)+.06*fbr(r,N,30,5,.6)),.20+.03*tn(2))*(.52+.48*np.clip(k*1.4,0,1)); S.append((np.clip(al,0,1),np.clip(h,0,1)))
    im_=np.vstack([np.hstack([a,b]) for a,b in S]).astype(np.float32); Image.fromarray(np.round(np.clip(im_,0,1)*255).astype(np.uint8)).save(f'{O}/road.webp',quality=58,method=6)
    # ---- wear, drawn at twice the size: u across the road (12 m), v along it (24 m)
    M=2048; sx,sy=12/M,24/M; I=[Image.new('L',(M,M),0) for _ in range(2)]; dr=[ImageDraw.Draw(q) for q in I]
    def path(x,y,a,L,layer,wob=.35,step=.05,br=0.):
        pts=[(x,y)]; a0=a
        for k in range(int(L/step)):
            a+=r.normal(0,wob); a+=(a0-a)*.22
            x+=np.cos(a)*step; y+=np.sin(a)*step
            if not(.15<x<11.85 and .5<y<23.5): break
            pts.append((x,y))
            if br and r.random()<br*step: path(x,y,a+r.choice([-1,1])*r.uniform(.5,1.2),L*r.uniform(.12,.4),layer,wob,step,br*.5)
        if len(pts)>2: dr[layer].line([(p/sx,q/sy) for p,q in pts],fill=255,width=1)
    P=np.pi
    for x,L in((3.0,9),(9.1,7),(6.1,8),(9.0,5),(2.9,4)): path(x+r.normal(0,.05),r.uniform(1,14),P/2,L,0,.22,br=.10) # along the paving seams
    for k in range(6): y=2.+k*3.7+r.uniform(-.8,.8); path(r.choice([.3,6.2]),y,r.normal(0,.12),r.uniform(2.,5.6),0,.42,br=.22)
    for k in range(5): path(r.uniform(1,11),r.uniform(2,21),r.uniform(0,2*P),r.uniform(.6,1.8),0,.5,br=.5)
    for x,y,a,L in((.3,4.6,.06,5.8),(6.4,11.2,-.05,5.2),(3.1,13.,P/2,7.5),(9.0,2.,P/2,5.),(1.2,18.6,.35,3.2),(7.2,19.6,.02,4.4)): path(x,y,a,L,1,.24,br=.10)
    mk=[np.asarray(q)>0 for q in I]
    # crazed areas in the wheel tracks: crack cells about 12 cm wide
    Yy,Xx=np.mgrid[0:M,0:M]; xx=Xx*sx; yy=Yy*sy; bl=np.full((M,M),-1.)
    for x,y,a,b in((2.25,8.6,.34,1.5),(9.75,15.2,.40,1.9),(3.85,20.6,.30,1.0),(8.1,5.6,.28,.8)): bl=np.maximum(bl,1-np.sqrt(((xx-x)/a)**2+((yy-y)/b)**2))
    q=ndi.gaussian_filter(r.normal(size=(M,M)),(5,10)); bl+=q/q.std()*.16
    cx,cy=92,184; jx,jy=r.random((cy,cx)),r.random((cy,cx)); gx,gy=xx/12*cx,yy/24*cy; ci,cj=gy.astype(int),gx.astype(int); F1=np.full((M,M),9.);F2=F1.copy()
    for a in(-1,0,1):
        for b in(-1,0,1): i=ci+a;j=cj+b; d_=np.hypot(j+jx[i%cy,j%cx]-gx,i+jy[i%cy,j%cx]-gy); n1=d_<F1; F2=np.where(n1,F1,np.minimum(F2,d_)); F1=np.where(n1,d_,F1)
    mk[0]|=((F2-F1)<.09)&(bl>.12)
    R=.12; sd=[np.clip(ndi.distance_transform_edt(~m,sampling=(sy,sx))/R,0,1) for m in mk]
    dn=lambda a:a.reshape(N,2,N,2).mean((1,3)); xx=dn(xx); yy=dn(yy)
    st=np.zeros((N,N)) # oil drips down the middle of the lanes, and a few old spills
    for k in range(230): x=r.choice([2.9,9.1])+r.normal(0,.20); y=r.uniform(.3,23.7); s=r.uniform(.012,.06)*r.uniform(.6,1.6); st=np.maximum(st,np.exp(-(((xx-x)/s)**2+((yy-y)/(s*r.uniform(1,2.4)))**2))*r.uniform(.3,1))
    for k in range(7): x=r.uniform(1,11); y=r.uniform(1.5,22.5); s=r.uniform(.15,.42); st=np.maximum(st,np.clip(1.15-np.sqrt(((xx-x)/s)**2+((yy-y)/(s*r.uniform(1,2)))**2)+.22*ndi.zoom(tn(20),1),0,1)*r.uniform(.25,.6))
    sk=np.zeros((N,N)) # pairs of tyre marks that fade in and break up
    for k in range(9):
        x=r.uniform(2,10); y0=r.uniform(.6,14); L=r.uniform(3.,9.); c=r.uniform(-.012,.012); t=(yy-y0)/L; ctr=x+c*(yy-y0)**2+r.uniform(-.05,.05)*(yy-y0); f=np.clip(t*6,0,1)*np.clip((1-t)*2.2,0,1)*r.uniform(.45,1)
        for o in(-.78,.78): sk=np.maximum(sk,np.clip((.115-np.abs(xx-ctr-o))/.03,0,1)*f*(.75+.25*np.cos((xx-ctr-o)*190)))
    q=lambda a:np.round(np.clip(a,0,1)*31)/31 # 32 steps are enough and pack far smaller
    Image.fromarray(np.round(np.vstack([np.hstack([q(dn(sd[0])),q(dn(sd[1]))]),np.hstack([q(st),q(sk)])])*255).astype(np.uint8)).save(f'{O}/road_w.webp',lossless=True,method=6,quality=100)
def fbr(r,n,s0,o=5,g=.55):
    t=0;a=1
    for k in range(o):
        if s0/2**k>.4: q=wblur(r.normal(size=(n,n)).astype(np.float32),s0/2**k); t=t+a*q/q.std()
        a*=g
    return t/np.std(t)
if D=='road': road(); sys.exit()
N=1024
# ---- ground layers: albedo+height / normal.xy+rough+ao
g0=flat(im(D+'/bab/grass.png',N)); g1=flat(im(D+'/bab/grasslight-big.jpg',N)); d=flat(im(EZ+'app/public/dirt_color.jpg',N)); r=flat(im(D+'/bab/rockyGround_basecolor.png',N))
L=[tone(g0,(.235,.30,.115),.8,1.15),tone(g1,(.36,.355,.17),.55,1.3),tone(d,(.47,.27,.17),1.0,1.5),tone(r,(.44,.37,.31),.9,1.5)]
st=fb(N,60,7,.62); yy=np.arange(N)[:,None]/N; strata=np.sin((yy*7+st*.10)*2*np.pi)*.5+.5; crack=1-np.exp(-np.abs(fb(N,46,6,.6))*7); ch=np.clip(.45+.16*st+.16*strata+.0*crack,0,1)*(.35+.65*crack)
cl=np.stack([ch*.62+.10,ch*.54+.075,ch*.47+.055],2)*(1+.10*tnoise(N,14))[...,None]; L.append(np.clip(cl,0,1))
H=[lum(L[0]),lum(L[1]),lum(d),lum(r),ch]; K=[7,6,6,7,16]; al=[];no=[]
for i,(c,h) in enumerate(zip(L,H)):
    h=wblur(h,.7); h=(h-h.min())/(h.max()-h.min()); nx,ny=nrm(h,K[i]); a=np.clip(.55+.9*(h-wblur(h,5))*2.2+.25,0,1)
    al.append(c*(.55+.45*a)[...,None]); no.append(np.stack([nx,ny,a],2))
save(np.vstack(al),'ground.webp',84); save(np.vstack(no),'ground_n.webp',80)
# ---- the crack channel and two cloud channels of noise.webp
road()
warp=(np.stack([tnoise(N,24),tnoise(N,24)])*7).astype(int); c1,c2,_=vor(N,8); ck=(c2-c1); Y,X=np.mgrid[0:N,0:N]; ck=ck[(Y+warp[0])%N,(X+warp[1])%N]; crk=np.exp(-ck*150)*np.clip(tnoise(N,70)*.8+.1,0,1)
save(np.stack([crk,np.clip(.5+.17*fb(N,90,5),0,1),np.clip(.5+.17*fb(N,28,5),0,1)],2),'noise.webp',85)
# ---- leaf atlas
T=512; at=np.zeros((T*2,T*4,4),np.float32)
def cut(p,fn):
    a=im(p,T,'RGBA'); a[...,:3]=fn(a[...,:3]); return a
def grade(mul,sat=1.):
    def f(c): l=lum(c)[...,None]; return np.clip((l+(c-l)*sat)*np.array(mul),0,1)
    return f
def aspen(c): l=lum(c)[...,None]; return np.clip(l*np.array([.62,.80,.46])*1.0+.0,0,1)
lv=EZ+'lib/assets/leaves/'; at[:T,:T]=cut(lv+'ash_color.png',grade((.92,.86,.8),.85)); at[:T,T:2*T]=cut(lv+'oak_color.png',grade((.80,.76,.75),.85)); at[:T,2*T:3*T]=cut(lv+'aspen_color.png',aspen); at[:T,3*T:]=cut(lv+'pine_color.png',grade((.80,.85,.80),.8))
# banana leaf: midrib, side veins, wind tears
y,x=np.mgrid[0:T,0:T]/T; u=np.abs(x-.5)*2; vn=np.sin((y*46-u*5.0+.25*tnoise(T,40)*.3)*2*np.pi)*.5+.5; base=np.stack([.33+.10*vn,.47+.10*vn,.13+.03*vn],2)*(1+.10*tnoise(T,24))[...,None]; rib=np.exp(-(u/.035)**2)[...,None]; base=base*(1-rib)+np.array([.66,.70,.36])*rib
brown=np.clip((u-.80)*4+tnoise(T,12)*.25,0,1)[...,None]*.7; base=base*(1-brown)+np.array([.45,.33,.16])*brown; A=np.ones((T,T))
for sd in(-1,1):
    for k in range(17):
        yy0=rng.uniform(.04,.97); ln=rng.uniform(.25,.85); wd=rng.uniform(.003,.013); s_=(x-.5)*2*sd; path=yy0+(s_-1)*-.11; A*=1-((np.abs(y-path)<wd*np.clip((s_-(1-ln))/ln,0,1)*1.6)&(s_>1-ln))
at[T:,:T,:3]=base; at[T:,:T,3]=A
# grass clump, tea sprig
def blades(n,w0,w1,h0,h1,cols,seed,lean=.35):
    r=np.random.default_rng(seed); S=4; I=Image.new('RGBA',(T*2,T*2),(70,95,35,0)); dr=ImageDraw.Draw(I)
    for k in range(n):
        x0=r.uniform(.12,.88)*T*2; hgt=r.uniform(h0,h1)*T*2; ln=r.normal(0,lean)*hgt*.7+(x0/T/2-.5)*hgt*.35; w=r.uniform(w0,w1)*2; c=np.array(cols[r.integers(len(cols))])*r.uniform(.75,1.2); pts=[]; m=14; L_=[];R_=[]
        for q in range(m+1):
            t=q/m; px=x0+ln*t*t; py=T*2-hgt*(t-.12*abs(ln)/hgt*t*t); ww=w*(1-t)**.7; L_.append((px-ww,py));R_.append((px+ww,py))
        for q in range(m):
            t=q/m; cc=tuple(int(np.clip(v*(.42+.72*t),0,255)) for v in c)+(255,); dr.polygon([L_[q],L_[q+1],R_[q+1],R_[q]],fill=cc)
    return np.asarray(I.resize((T,T),Image.LANCZOS),np.float32)/255
at[T:,T:2*T]=blades(120,3,7,.45,.97,[(118,142,58),(98,128,48),(150,152,78),(176,164,98),(86,116,44)],3)
tea=np.zeros((T,T,4),np.float32); ash=im(lv+'ash_color.png',T,'RGBA')
for k in range(26):
    s_=int(T*rng.uniform(.34,.5)); a=Image.fromarray((ash*255).astype(np.uint8)).resize((s_,s_),Image.LANCZOS).rotate(rng.uniform(-55,55),expand=False); a=np.asarray(a,np.float32)/255; X0=rng.integers(0,T-s_);Y0=int(rng.uniform(.0,1)*(T-s_)); sh=.55+.6*(1-Y0/(T-s_)); reg=tea[Y0:Y0+s_,X0:X0+s_]; m=a[...,3:]; reg[...,:3]=reg[...,:3]*(1-m)+a[...,:3]*np.array([.80,.98,.55])*sh*m; reg[...,3:]=np.maximum(reg[...,3:],m)
at[T:,2*T:3*T]=tea
at[T:,3*T:]=blades(26,2,5,.55,.99,[(196,178,112),(170,160,92),(140,150,76)],9,.25)   # dry seed grass
# bleed colour into the transparent pixels so edges stay clean in the mip chain
for ty in range(2):
    for tx in range(4):
        b=at[ty*T:ty*T+T,tx*T:tx*T+T]; a=b[...,3:4]; m=(b[...,:3]*a).sum((0,1))/a.sum(); acc=b[...,:3]*(a>.5); w=(a>.5).astype(np.float32); out=np.where(a>.5,b[...,:3],0); fill=np.broadcast_to(m,b[...,:3].shape).copy()
        for s_ in(24,8,3,1.2): q=ndi.gaussian_filter(w,(s_,s_,0)); fill=np.where(q>.02,ndi.gaussian_filter(acc,(s_,s_,0))/np.maximum(q,1e-4),fill)
        b[...,:3]=np.where(a>.6,b[...,:3],fill); b[:2,:,3]=0;b[:, :2,3]=0;b[:,-2:,3]=0
        if not(ty==1 and tx in(0,)): b[-2:,:,3]*=1
save(at[...,:3],'leaves.webp',86); Image.fromarray((at[...,3]*255).astype(np.uint8)).save(f'{O}/leaves_a.webp',quality=80,method=6)
# ---- bark layers: broadleaf, eucalyptus, pine, banana stem
B=EZ+'lib/assets/bark/'; bk=[tone(im(B+'oak_color_1k.jpg',512),(.33,.28,.215),.7),tone(im(B+'willow_color_1k.jpg',512),(.52,.46,.38),.8),tone(im(B+'pine_color_1k.jpg',512),(.34,.25,.19),.7),tone(im(B+'willow_color_1k.jpg',512),(.36,.36,.17),.5)]
bn=[im(B+f'{k}_normal_1k.jpg',512) for k in('oak','willow','pine','willow')]; save(np.vstack(bk),'bark.webp',80); save(np.vstack(bn),'bark_n.webp',78)
Image.open(D+'/bab/waternormals.jpg').resize((512,512),Image.LANCZOS).save(f'{O}/water_n.webp',quality=86)
# ---- car: paint flake normal, tyre tread, mechanical, plate, dash
C=D+'/car/'; 
for i,n,o in((7,256,'flake'),(12,None,'tread')): (Image.open(f'{C}t{i}.png').convert('RGB') if n is None else Image.open(f'{C}t{i}.png').convert('RGB').resize((n,n))).save(f'{O}/{o}.webp',quality=92)
f='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
P=Image.new('RGB',(512,128),(236,238,240)); q=ImageDraw.Draw(P); q.rounded_rectangle((6,6,505,121),14,outline=(20,22,26),width=6)
try: ft=ImageFont.truetype(f,74)
except Exception: ft=ImageFont.load_default(74)
q.text((256,64),'KIVU 1000',fill=(20,22,26),font=ft,anchor='mm'); P.save(f'{O}/plate.webp',quality=90)
Image.fromarray(np.hstack([np.round(np.clip(l,0,1)*255).astype(np.uint8)[:512,:512] for l in al]+[np.repeat(np.round(np.clip(al_*2.2,0,1)*255).astype(np.uint8)[:512,:512,None],3,2)])).save(D+'/chk1.png')
c=at.copy(); c=c[...,:3]*c[...,3:]+(1-c[...,3:])*np.array([.35,.35,.5]); Image.fromarray((c*255).astype(np.uint8)).save(D+'/chk2.png')
