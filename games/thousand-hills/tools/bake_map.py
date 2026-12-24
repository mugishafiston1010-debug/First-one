"""Bakes the world: circuit spline, eroded terrain, masks, tree and house positions.
Run: python3 tools/bake_map.py   (needs numpy, scipy, numba, pillow)"""
import numpy as np, json, os, struct
from numba import njit, prange
from scipy import ndimage as ndi
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree
from PIL import Image
OUT=os.path.join(os.path.dirname(__file__),'..','assets')
rng=np.random.default_rng(7)
PERM=np.concatenate([rng.permutation(256)]*2).astype(np.int32)

@njit(cache=True)
def _g(h,x,y):
    a=(h&15)*0.39269908; return np.cos(a)*x+np.sin(a)*y
@njit(cache=True,parallel=True)
def noise(X,Y,P):
    o=np.empty_like(X); r,c=X.shape
    for i in prange(r):
        for j in range(c):
            x=X[i,j]; y=Y[i,j]; xi=int(np.floor(x)); yi=int(np.floor(y)); xf=x-xi; yf=y-yi
            u=xf*xf*xf*(xf*(xf*6-15)+10); v=yf*yf*yf*(yf*(yf*6-15)+10); a=xi&255; b=yi&255; a1=(a+1)&255; b1=(b+1)&255
            n00=_g(P[P[a]+b],xf,yf); n10=_g(P[P[a1]+b],xf-1,yf); n01=_g(P[P[a]+b1],xf,yf-1); n11=_g(P[P[a1]+b1],xf-1,yf-1)
            o[i,j]=((n00*(1-u)+n10*u)*(1-v)+(n01*(1-u)+n11*u)*v)*1.55
    return o
def fbm(X,Y,s,oct=5,off=0.,gain=.5):
    a=1.;t=0;n=0;f=1/s
    for o in range(oct):
        t=t+a*noise(X*f+off+o*17.3,Y*f-off*1.7+o*9.1,PERM); n+=a; a*=gain; f*=2.03
    return t/n
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)

# ------------------------------------------------------------------ circuit
CP=np.array([ # x, z, height above the lake
(-418,430,6.5),(-446,220,5.5),(-428,0,6),(-462,-215,7),(-436,-420,9),(-372,-590,13),(-318,-745,17),(-190,-868,25),(-10,-905,36),
(150,-820,48),(182,-668,59),(300,-560,68),(455,-612,78),(600,-585,89),(690,-455,97),(640,-318,103),(505,-262,99),(430,-262,95),(356,-240,91),(326,-190,89),(352,-140,89),(428,-112,92),(545,-70,99),(668,30,105),(722,182,101),(655,335,92),(520,398,83),(452,520,73),(350,668,63),(196,690,53),(92,580,45),
(40,452,38),(-78,402,31),(-172,496,24),(-178,652,18),(-268,770,13),(-388,742,9.5),(-428,600,7.5)],float)
n=len(CP); d=np.sqrt(np.hypot(*(np.roll(CP[:,:2],-1,0)-CP[:,:2]).T)); t=np.concatenate([[0],np.cumsum(d)])
C=np.vstack([CP,CP[:1]]); cs=CubicSpline(t,C,bc_type='periodic')
tt=np.linspace(0,t[-1],24001); P=cs(tt); L=np.concatenate([[0],np.cumsum(np.hypot(*np.diff(P[:,:2],axis=0).T))]); LEN=L[-1]
N=int(round(LEN/3)); s=np.arange(N)*LEN/N; R=np.stack([np.interp(s,L,P[:,k]) for k in range(3)],1)
R[:,2]=ndi.gaussian_filter1d(R[:,2],22,mode='wrap')+.9*np.sin(s/LEN*2*np.pi*19)*smooth(12,40,R[:,2])
T=np.roll(R,-1,0)-np.roll(R,1,0); hd=np.arctan2(T[:,0],-T[:,1]); dh=np.angle(np.exp(1j*(np.roll(hd,-1)-np.roll(hd,1))))
curv=ndi.gaussian_filter1d(dh/(2*LEN/N),3,mode='wrap')
bank=np.clip(ndi.gaussian_filter1d(curv,9,mode='wrap')*3.2,-.085,.085)   # radians, + = right side down
grad=np.gradient(R[:,2])/(LEN/N)
print('length %.0f m, samples %d, min radius %.1f m, max grade %.1f%%'%(LEN,N,1/np.abs(curv).max(),np.abs(grad).max()*100))

# ------------------------------------------------------------------ terrain
W=3072; M=1024; cell=W/M
ax=(np.arange(M)+.5)*cell-W/2; X,Z=np.meshgrid(ax,ax)
def natural(X,Z):
    wx=X+90*fbm(X,Z,420,3,3.1)+12*fbm(X,Z,90,2,8.); wz=Z+90*fbm(X,Z,420,3,11.7)+12*fbm(X,Z,90,2,5.)
    shore=-520+150*fbm(Z*0,Z,620,3,21.)-60*np.exp(-((Z+215)/170)**2)+85*np.exp(-((Z+640)/120)**2)*1.0
    dl=X-shore                                                       # metres inland
    b1=1-np.abs(fbm(wx,wz,760,2,1.3)*1.5); b2=1-np.abs(fbm(wx,wz,330,3,4.4)*1.5)
    hills=ndi.gaussian_filter((b1**2)*132+(b2**2)*50,1)-74
    inland=smooth(-60,900,dl); base=np.where(dl>0,dl*.085,np.maximum(dl*.16,-34))
    h=base+hills*(.25+.95*inland)*smooth(-900,150,dl)+fbm(X,Z,120,4,9.)*9*smooth(0,200,dl)
    h=np.maximum(h,base*.4-4*(dl<0)) if False else h
    isl=smooth(.18,.62,fbm(wx,wz,520,3,33.))*smooth(-200,-420,dl)*78*(1+.4*fbm(X,Z,130,3,2.))
    lakebed=0
    far=smooth(1300,9000,X)*560*(b1*.6+.5)
    h=h+isl+far; fl=5+dl*.012; k=smooth(90,260,dl); q=np.logaddexp(0,(h-fl)/9)*9+fl   # inland valleys stay above the lake
    return h*(1-k)+q*k
H=natural(X,Z)
# pull the hills toward the road so cuts and embankments stay believable
tree=cKDTree(R[:,:2]); 
samp=ndi.map_coordinates(H,[(R[:,1]+W/2)/cell-.5,(R[:,0]+W/2)/cell-.5],order=1); diff=ndi.gaussian_filter1d(R[:,2]-samp,6,mode='wrap')
num=np.zeros((M,M)); den=np.zeros((M,M)); qi=((R[:,1]+W/2)/cell).astype(int); qj=((R[:,0]+W/2)/cell).astype(int)
np.add.at(num,(qi,qj),diff); np.add.at(den,(qi,qj),1.)
acc=np.zeros((M,M)); wt=np.zeros((M,M))
for sg,k in((9,1.),(26,.35),(70,.06)):
    acc+=k*ndi.gaussian_filter(num,sg)*sg*sg; wt+=k*ndi.gaussian_filter(den,sg)*sg*sg
corr=acc/np.maximum(wt,1e-9); dist,idx=tree.query(np.stack([X.ravel(),Z.ravel()],1)); dist=dist.reshape(M,M); idx=idx.reshape(M,M)
fall=np.exp(-(dist/330)**2); H=H+corr*fall

@njit(cache=True)
def erode(H,n,seed,lock):
    np.random.seed(seed); M=H.shape[0]
    for k in range(n):
        x=np.random.random()*(M-3)+1; y=np.random.random()*(M-3)+1; dx=0.;dy=0.;v=1.;w=1.;sd=0.
        for it in range(70):
            i=int(y);j=int(x);u=x-j;t=y-i
            a=H[i,j];b=H[i,j+1];c=H[i+1,j];d=H[i+1,j+1]; h=(a*(1-u)+b*u)*(1-t)+(c*(1-u)+d*u)*t
            if h<-3: break
            gx=(b-a)*(1-t)+(d-c)*t; gy=(c-a)*(1-u)+(d-b)*u
            dx=dx*.12-gx*.88; dy=dy*.12-gy*.88; l=(dx*dx+dy*dy)**.5
            if l<1e-6: break
            dx/=l;dy/=l;nx=x+dx;ny=y+dy
            if nx<1 or ny<1 or nx>=M-2 or ny>=M-2: break
            i2=int(ny);j2=int(nx);u2=nx-j2;t2=ny-i2
            h2=(H[i2,j2]*(1-u2)+H[i2,j2+1]*u2)*(1-t2)+(H[i2+1,j2]*(1-u2)+H[i2+1,j2+1]*u2)*t2; dh=h2-h
            cap=max(-dh,.02)*v*w*5.
            if sd>cap or dh>0:
                dp=min(dh,sd) if dh>0 else (sd-cap)*.3
                sd-=dp; dp*=lock[i,j]; H[i,j]+=dp*(1-u)*(1-t);H[i,j+1]+=dp*u*(1-t);H[i+1,j]+=dp*(1-u)*t;H[i+1,j+1]+=dp*u*t
            else:
                er=min((cap-sd)*.28,-dh); sd+=er; er*=lock[i,j]
                for q in range(-1,2):
                    for r in range(-1,2):
                        H[i+q,j+r]-=er*(.25 if q==0 and r==0 else (.125 if q==0 or r==0 else .0625))
            v=(max(v*v-dh*4.,0.))**.5; w*=.985; x=nx;y=ny
    return H
H0=H.copy(); H=erode(H.astype(np.float64),420000,3,smooth(14,60,dist)); print('erosion moved %.2f m rms'%np.sqrt(((H-H0)**2).mean()))
H=ndi.gaussian_filter(H,.6)

# bridge: where the natural ground falls to the water beneath the road
HW=6.0
natr=ndi.map_coordinates(H,[(R[:,1]+W/2)/cell-.5,(R[:,0]+W/2)/cell-.5],order=1)
bs=(R[:,1]<-470)&(R[:,1]>-700)&(R[:,0]<-280)
# open an inlet of the lake under the bridge
mid=np.where(bs)[0]; bm=R[mid[len(mid)//2]]; tang=T[mid[len(mid)//2],:2]; tang/=np.linalg.norm(tang); nrm=np.array([-tang[1],tang[0]])
u=(X-bm[0])*tang[0]+(Z-bm[1])*tang[1]; v=(X-bm[0])*nrm[0]+(Z-bm[1])*nrm[1]
if nrm[0]>0: v=-v                                 # v grows to the west (lake side)
inlet=np.exp(-(np.abs(u+18*np.sin(v/45))/(62+.18*np.maximum(v,0)))**4)*smooth(-190,-60,v+20*fbm(X,Z,60,3,4.))
H=H*(1-inlet)+inlet*np.minimum(H,-7-4*smooth(-60,120,v))
natr=ndi.map_coordinates(H,[(R[:,1]+W/2)/cell-.5,(R[:,0]+W/2)/cell-.5],order=1)
br=(R[:,2]-natr>6.5)&bs; ii=np.where(br)[0]; br[:]=False
if len(ii): br[ii.min():ii.max()+1]=True
print('bridge %d m'%(br.sum()*LEN/N))
# carve the road corridor
rx,rz,ry=R[idx,0],R[idx,1],R[idx,2]; tx=T[idx,0];tz=T[idx,1];tl=np.hypot(tx,tz);tx/=tl;tz/=tl
al=(X-rx)*tx+(Z-rz)*tz; lat=(X-rx)*(-tz)+(Z-rz)*tx          # + = right of travel
ry=ry+al*grad[idx]; rb=ry-lat*np.tan(bank[idx])
ad=np.abs(lat)*(np.abs(al)<8)+dist*(np.abs(al)>=8)
edge=HW+3.4; inner=ry-np.clip(lat,-edge,edge)*np.tan(bank[idx])-.55
natl=H.copy(); d2=np.maximum(ad-edge-1.0,0)
cut=inner+.45+np.minimum(d2*1.05,60)*1.0+0; fill=inner+.35-d2*.62
Hc=np.clip(natl,fill,cut); k=smooth(edge+22,edge+75,ad); Hc=Hc*(1-k)+natl*k
flat=smooth(edge+1.6,edge-.4,ad); Hc=Hc*(1-flat)+inner*flat
onb=ndi.binary_dilation(br,iterations=1)[idx]&(ad<60); 
# soften so slopes are not razor sharp away from the shoulder
Hs=ndi.gaussian_filter(Hc,1.3); kk=smooth(edge+1.5,edge+7,ad); Hc=Hc*(1-kk)+Hs*kk
H=np.where(onb,natl,Hc)
# the lakeside never floods the shoulder
nearl=(ad<edge+4)&~onb; H=np.where(nearl,np.maximum(H,1.2),H)
H=np.clip(H,-60,None)

# ------------------------------------------------------------------ masks
gy,gx=np.gradient(H,cell); slope=np.hypot(gx,gy)
tea=smooth(.02,.16,fbm(X,Z,300,2,51.))*smooth(.8,.55,ndi.gaussian_filter(slope,3))*smooth(24,45,H)*smooth(21,26,ad)
tea*=smooth(300,220,np.hypot(X-560,Z-120)*.62)   # plantation on the high plateau
farm=smooth(.05,.12,fbm(X,Z,210,2,71.))*smooth(.9,.6,slope)*smooth(6,16,H)*smooth(24,32,ad)*(tea<.1)
vil=np.maximum(np.exp(-(((X+165)**2+(Z-590)**2)/150**2)**2),np.exp(-(((X+390)**2+(Z-640)**2)/120**2)**2)*.9)
dirt=np.clip(smooth(.95,1.5,slope+.3*fbm(X,Z,30,3,12.))*.85+smooth(edge+7,edge+1,ad)*.75+vil*smooth(-.1,.35,fbm(X,Z,46,3,6.))*.8,0,1)
beach=smooth(2.6,.6,H)
# ambient occlusion from terrain shape
ao=np.ones_like(H)
for sg,a in((3,.05),(9,.018),(26,.006)): ao*=np.exp(-np.clip((ndi.gaussian_filter(H,sg)-H)*a*2.2,0,1.4))
# ------------------------------------------------------------------ trees
wood=fbm(X,Z,240,4,91.); dens=smooth(-.05,.33,wood)*.85+.10
dens*=(1-.96*tea)*(1-.86*farm)*(1-.75*vil)*smooth(1.6,3.5,H)*smooth(1.5,1.0,slope)
Tm=[];cellp=5.2; G=int(W/cellp)
px=(np.arange(G)+.5)*cellp-W/2; PX,PZ=np.meshgrid(px,px); PX=(PX+rng.uniform(-2.3,2.3,PX.shape)).ravel(); PZ=(PZ+rng.uniform(-2.3,2.3,PZ.shape)).ravel()
def at(A,x,z,o=1): return ndi.map_coordinates(A,[(z+W/2)/cell-.5,(x+W/2)/cell-.5],order=o,mode='nearest')
dn=at(dens,PX,PZ); dd=at(ad,PX,PZ); near=np.exp(-np.maximum(dd-20,0)/170)
keep=(rng.random(PX.size)<dn*(.10+.62*near))&(dd>HW+7.5)&(np.abs(PX)<1500)&(np.abs(PZ)<1500)
keep&=~((at(inlet,PX,PZ)>.3))
x=PX[keep];z=PZ[keep];h=at(H,x,z); w=at(fbm(X,Z,170,3,140.),x,z); sl=at(slope,x,z); r=rng.random(x.size); dk=dd[keep]
# 0 broadleaf A, 1 broadleaf B, 2 eucalyptus, 3 pine, 4 bush, 5 banana
ty=np.where(w>.13,2,np.where(w<-.2,3,np.where(r<.5,0,1))); ty=np.where((r>.80),4,ty)
fm=at(farm+vil,x,z); ty=np.where((fm>.2)&(rng.random(x.size)<.72),5,ty); ty=np.where((h<9)&(rng.random(x.size)<.35),5,ty); ty=np.where((dk<HW+10),4,ty)
sc=np.clip(rng.normal(1,.17,x.size),.62,1.45)
print('trees',x.size,np.bincount(ty))
tb=np.zeros(x.size,dtype=[('x','<i2'),('z','<i2'),('t','u1'),('s','u1'),('r','u1'),('c','u1')])
tb['x']=np.round(x*20);tb['z']=np.round(z*20);tb['t']=ty;tb['s']=np.round(sc*128);tb['r']=rng.integers(0,256,x.size);tb['c']=rng.integers(0,256,x.size)
tb=tb[np.lexsort((tb['x']//2560,tb['z']//2560))]; open(f'{OUT}/trees.bin','wb').write(tb.tobytes())
# canopy darkening on the ground
can=np.zeros((M,M)); big=ty<4; np.add.at(can,(((z[big]+W/2)/cell).astype(int),((x[big]+W/2)/cell).astype(int)),1); can=np.clip(ndi.gaussian_filter(can,1.2)*7,0,1)
# ------------------------------------------------------------------ houses beside the road
houses=[]
def ok(hx,hz,hr):
    if at(ad,np.array([hx]),np.array([hz]))[0]<HW+13 or at(H,np.array([hx]),np.array([hz]))[0]<3: return False
    if at(slope,np.array([hx]),np.array([hz]))[0]>.42: return False
    return all((hx-a[0])**2+(hz-a[1])**2>19**2 for a in houses)
for i in range(0,N,3):
    vv=at(vil,R[i:i+1,0],R[i:i+1,1])[0]
    for side in(-1,1):
        if rng.random()<(.75 if vv>.3 else .035):
            o=side*rng.uniform(HW+15,HW+(44 if vv>.3 else 30)); tx_,tz_=T[i,:2]/np.linalg.norm(T[i,:2]); hx=R[i,0]-tz_*o; hz=R[i,1]+tx_*o
            if ok(hx,hz,0): houses.append([round(float(hx),1),round(float(hz),1),round(float(np.arctan2(tx_,tz_)+(np.pi if side>0 else 0)+rng.normal(0,.12)),3),int(rng.integers(0,1000))])
print('houses',len(houses))
tkeep=np.ones(len(tb),bool)
for a in houses: tkeep&=((tb['x']/20-a[0])**2+(tb['z']/20-a[1])**2>8.5**2)
tb=tb[tkeep]; open(f'{OUT}/trees.bin','wb').write(tb.tobytes())
# ------------------------------------------------------------------ export
q=np.clip(np.round((H+64)*100),0,65535).astype(np.uint16)
Image.fromarray(np.stack([(q>>8).astype(np.uint8),(q&255).astype(np.uint8),np.round(ao*255).astype(np.uint8)],2)).save(f'{OUT}/height.png',optimize=True)
Image.fromarray(np.round(np.stack([tea,farm,dirt],2)*255).astype(np.uint8)).save(f'{OUT}/mask.webp',quality=88)
Image.fromarray(np.round(can*255).astype(np.uint8)).save(f'{OUT}/canopy.webp',quality=70)
# far ring, 36 km wide, with the Virunga volcanoes to the north
W2=36864;M2=512;c2=W2/M2; a2=(np.arange(M2)+.5)*c2-W2/2; X2,Z2=np.meshgrid(a2,a2); H2=natural(X2,Z2)
cont=smooth(-6200,-12500,X2+900*fbm(X2,Z2,3000,3,8.))*(820+560*fbm(X2,Z2,3800,4,61.))+smooth(-7600,-12500,Z2+700*fbm(X2,Z2,2600,3,18.))*340
H2=H2+cont
def cone(cx,cz,hh,rad,cr=0):
    r_=np.hypot(X2-cx,Z2-cz)*(1+.07*fbm(X2,Z2,1500,4,cx/900)); k=hh*np.exp(-(r_/rad)**1.05)*1.3
    if cr: k=np.minimum(k,hh*.93+60*fbm(X2,Z2,500,2,3.))
    return k
for c in((-5200,-14500,1500,2900,1),(-2300,-16200,1250,2700,1),(2600,-15800,2150,3000,0),(4700,-14300,1900,2400,0),(8300,-15600,1500,2600,0)): H2=np.maximum(H2,H2*.25+cone(*c))
rid=1-np.abs(fbm(X2,Z2,1500,5,77.)*1.6); H2=np.where(H2>40,H2+(rid-.6)*np.clip(H2*.22,0,170),H2)
inn=np.maximum(np.abs(X2),np.abs(Z2)); small=ndi.map_coordinates(ndi.gaussian_filter(H,8),[(Z2+W/2)/cell-.5,(X2+W/2)/cell-.5],order=1,mode='nearest'); kb=smooth(1536,3600,inn); H2=small*(1-kb)+H2*kb
q=np.clip(np.round((H2+64)*20),0,65535).astype(np.uint16)
Image.fromarray(np.stack([(q>>8).astype(np.uint8),(q&255).astype(np.uint8),np.zeros_like(q,np.uint8)],2)).save(f'{OUT}/far.png',optimize=True)
json.dump(dict(length=round(float(LEN),3),half=HW,p=[[round(float(v),3) for v in(R[i,0],R[i,2],R[i,1],bank[i])] for i in range(N)],bridge=[int(ii.min()),int(ii.max())],houses=houses),open(f'{OUT}/track.json','w'),separators=(',',':'))
print('H',H.min(),H.max(),'far',H2.max())
