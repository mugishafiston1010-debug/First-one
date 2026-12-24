"""Builds the texture set. usage: python3 build_textures.py <downloads dir> <assets dir>"""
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
# ---- asphalt, 5 m tile
def vor(n,cells):
    c=n//cells; px=(rng.random((cells,cells))+np.arange(cells))*c; py=(rng.random((cells,cells))+np.arange(cells)[:,None])*c; val=rng.random((cells,cells))
    Y,X=np.mgrid[0:n,0:n]; ci=Y//c; cj=X//c; f1=np.full((n,n),1e9);f2=f1.copy();v=np.zeros((n,n))
    for a in(-1,0,1):
        for b in(-1,0,1):
            i=(ci+a);j=(cj+b); dx=px[i%cells,j%cells]+(j-j%cells)*c-X; dy=py[i%cells,j%cells]+(i-i%cells)*c-Y; d_=np.sqrt(dx*dx+dy*dy); n1=d_<f1
            f2=np.where(n1,f1,np.minimum(f2,d_)); v=np.where(n1,val[i%cells,j%cells],v); f1=np.where(n1,d_,f1)
    return f1/c,f2/c,v
f1,f2,v=vor(N,128); e1=np.clip((f2-f1)*3,0,1); a1,a2,v2=vor(N,256); e2=np.clip((a2-a1)*2.4,0,1)
big=v>.52; h=np.where(big,.45+.55*e1**.6,.30*e2+.18*v2); h=h*(1+.12*tnoise(N,30)); al_=np.where(big,.16+.21*v**2*(1.1-.35*(v2>.8)),.115+.07*v2)*(.55+.45*np.clip(h*1.5,0,1)); al_*=1+.07*tnoise(N,50)+.05*tnoise(N,12)
warp=(np.stack([tnoise(N,24),tnoise(N,24)])*7).astype(int); c1,c2,_=vor(N,8); ck=(c2-c1); Y,X=np.mgrid[0:N,0:N]; ck=ck[(Y+warp[0])%N,(X+warp[1])%N]; crk=np.exp(-ck*150)*np.clip(tnoise(N,70)*.8+.1,0,1)
hh=wblur(h,.8); nx,ny=nrm(hh,3.2); rough=np.clip(.80-.16*(h>.7)+.05*tnoise(N,20),0,1)
save(np.stack([al_*1.02,al_,al_*.97],2),'asphalt.webp',82); save(np.stack([nx,ny,rough],2),'asphalt_n.webp',80); save(np.stack([crk,np.clip(.5+.17*fb(N,90,5),0,1),np.clip(.5+.17*fb(N,28,5),0,1)],2),'noise.webp',85)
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
