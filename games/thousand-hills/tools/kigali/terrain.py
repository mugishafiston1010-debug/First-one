# part 1: circuit + terrain
import os;HERE=os.path.dirname(os.path.abspath(__file__))+'/';OUT=os.environ.get('OUT',HERE+'../../assets/kigali/')+'/'
exec(open(HERE+'heights.py').read().split("if 'h' in")[0])
from scipy.spatial import cKDTree
from numba import njit,prange
from PIL import Image,ImageDraw
rng=np.random.default_rng(11);PERM=np.concatenate([rng.permutation(256)]*2).astype(np.int32)
src=open(HERE+'../bake_map.py').read();exec(src[src.index('@njit(cache=True)\ndef _g'):src.index('# ---')].replace('(cache=True','(cache=False'))
import sys as _s
os.makedirs(OUT,exist_ok=True)
W=3072;M=1024;cell=W/M;HW=6.0;EDGE=HW+3.4
# ---------------- elevation mosaic
D={}
def dem(lat,lon):
    out=np.zeros(np.shape(lat));lat=np.asarray(lat);lon=np.asarray(lon)
    for la in(-1,-2):
        for lo in(29,30):
            m=(lat<=la)&(lat>la-1)&(lon>=lo)&(lon<lo+1)
            if m.any():
                f={(-1,30):'dem.tif',(-1,29):'dem_S02_00_E029_00.tif',(-2,29):'dem_S03_00_E029_00.tif',(-2,30):'dem_S03_00_E030_00.tif'}[(la,lo)]
                if f not in D:D[f]=tifffile.imread(f).astype(np.float64)
                out[m]=ndi.map_coordinates(D[f],[(la-lat[m])*3600-.0,(lon[m]-lo)*3600],order=3,mode='nearest')
    return out
ax=(np.arange(M)+.5)*cell-W/2;X,Z=np.meshgrid(ax,ax);BASE=1372.
raw=dem(LAT0-Z/KY,LON0+X/KX)-BASE;H=ndi.gaussian_filter(raw,9)
def at(A,x,z,o=1):return ndi.map_coordinates(A,[(np.asarray(z)+W/2)/cell-.5,(np.asarray(x)+W/2)/cell-.5],order=o,mode='nearest')
# ---------------- circuit: real centre line, moved to the middle of dual carriageways
R0=np.load('route_raw.npy');nm0=json.load(open('route_names.json'));seg=[r for r in pq.read_table('segment.parquet').to_pylist() if r['subtype']=='road']
op=[];od=[]
for r in seg:
    if not any((a.get('when') or {}).get('heading') and not (a.get('when') or {}).get('mode') for a in(r['access_restrictions'] or [])) or r['class'] not in('primary','secondary','trunk'):continue
    p=P(np.array(shapely.from_wkb(r['geometry']).coords)[:,:2]);l=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))];s=np.arange(0,l[-1],2.);q=np.c_[np.interp(s,l,p[:,0]),np.interp(s,l,p[:,1])]
    if len(q)<2:continue
    t=np.gradient(q,axis=0);t/=np.linalg.norm(t,axis=1)[:,None]+1e-9
    if any((a.get('when') or {}).get('heading')=='forward' for a in r['access_restrictions']):t=-t
    op.append(q);od.append(t)
op=np.vstack(op);od=np.vstack(od);kt=cKDTree(op)
def resample(R,ds,extra=None):
    c=np.vstack([R,R[:1]]);l=np.r_[0,np.cumsum(np.hypot(*np.diff(c,axis=0).T))];n=int(round(l[-1]/ds));s=np.arange(n)*l[-1]/n;return np.c_[np.interp(s,l,c[:,0]),np.interp(s,l,c[:,1])],l[-1]
R,LEN=resample(R0,2.)
T=np.roll(R,-2,0)-np.roll(R,2,0);T/=np.linalg.norm(T,axis=1)[:,None];nl=np.c_[T[:,1],-T[:,0]]   # left of travel (y down map: left = (tz,-tx))
off=np.zeros(len(R))
for i in range(len(R)):
    ix=kt.query_ball_point(R[i],20);ix=np.array(ix,int)
    if len(ix)==0:continue
    v=op[ix]-R[i];a=v@T[i];b=v@nl[i];ok=(abs(a)<2.5)&(b>5)&(b<19)&(od[ix]@T[i]<-.85)
    if ok.any():off[i]=b[ok].min()/2
print('dual carriageway share',(off>0).mean(),'offset',off[off>0].mean());off=ndi.gaussian_filter1d(ndi.median_filter(off,9,mode='wrap'),9,mode='wrap');R=R+nl*off[:,None]
R,LEN=resample(R,2.);R=np.c_[ndi.gaussian_filter1d(R[:,0],4.2,mode='wrap'),ndi.gaussian_filter1d(R[:,1],4.2,mode='wrap')]
def curvature(R):
    a=np.roll(R,2,0);c=np.roll(R,-2,0);u=R-a;v=c-R;w=c-a;return 2*(u[:,0]*v[:,1]-u[:,1]*v[:,0])/(np.linalg.norm(u,axis=1)*np.linalg.norm(v,axis=1)*np.linalg.norm(w,axis=1)+1e-9)
for it in range(400):                                   # open the tightest corners to a 19 m radius
    R,LEN=resample(R,2.);k=np.abs(curvature(R));bad=ndi.gaussian_filter1d(np.clip((k-1/19.)*40,0,1),6,mode='wrap')
    if k.max()<1/19.:break
    S=np.c_[ndi.gaussian_filter1d(R[:,0],3,mode='wrap'),ndi.gaussian_filter1d(R[:,1],3,mode='wrap')];w=np.clip(bad*3,0,1)[:,None];R=R*(1-w)+S*w
# start line on KN 5 Road, 235 m after the Convention Centre roundabout
i0=np.argmin(np.hypot(R[:,0]-(135+215),R[:,1]-(868+100)));R=np.roll(R,-i0,0);R,LEN=resample(R,3.);N=len(R)
nmr=np.array([n or '' for n in nm0]);nr=nmr[cKDTree(R0).query(R)[1]]
y=at(H,R[:,0],R[:,1],3);y=ndi.gaussian_filter1d(y,15,mode='wrap');grad=np.gradient(np.r_[y[-1],y,y[0]])[1:-1]/(LEN/N)
R=np.c_[R,y];T=np.roll(R,-1,0)-np.roll(R,1,0);k=ndi.gaussian_filter1d(curvature(R[:,:2]),3,mode='wrap')
bank=np.clip(ndi.gaussian_filter1d(k,9,mode='wrap')*1.6,-.05,.05)
print('length %.0f N %d min radius %.1f max grade %.1f%% elev %.0f..%.0f'%(LEN,N,1/np.abs(k).max(),abs(grad).max()*100,y.min(),y.max()))
# ---------------- terrain follows the road, then the corridor is cut in
dist,idx=cKDTree(R[:,:2]).query(np.c_[X.ravel(),Z.ravel()]);dist=dist.reshape(M,M);idx=idx.reshape(M,M)
d0=ndi.gaussian_filter1d(R[:,2]-at(H,R[:,0],R[:,1]),6,mode='wrap');H=H+d0[idx]*np.exp(-(dist/60)**2)
H+=fbm(X,Z,60,3,3.)*.9*smooth(12,60,dist)
# the golf lake
wt=[r for r in pq.read_table('water.parquet').to_pylist()];lake=[tr(shapely.from_wkb(r['geometry'])) for r in wt if r['names'] and r['names'].get('primary')=='Nyarutarama Golf Lake'][0]
im=Image.new('L',(M*2,M*2));dr=ImageDraw.Draw(im);dr.polygon([((a+W/2)/cell*2,(b+W/2)/cell*2) for a,b in lake.exterior.coords],fill=255);lm=np.array(im)>0
sd=(ndi.distance_transform_edt(~lm)-ndi.distance_transform_edt(lm))*cell/2;sd=ndi.zoom(sd,.5,order=1);LV=float(np.median(raw[sd<-9]));print('lake level',LV)
k1=smooth(70,4,sd);H=H*(1-k1)+(LV+np.clip(sd,0,70)*.10+.5)*k1;H=np.where(sd<3,LV+.45+np.clip(sd,-26,3)*.17,H)
lc=lake.centroid;lr=max(np.hypot(a-lc.x,b-lc.y) for a,b in lake.exterior.coords)+25
far=(sd>3)&(np.hypot(X-lc.x,Z-lc.y)<lr+60);H=np.where(far,np.maximum(H,LV+.7),H)
rx,rz,ry=R[idx,0],R[idx,1],R[idx,2];tx=T[idx,0];tz=T[idx,1];tl=np.hypot(tx,tz);tx/=tl;tz/=tl;al=(X-rx)*tx+(Z-rz)*tz;lat=(X-rx)*(-tz)+(Z-rz)*tx
ry=ry+al*grad[idx];ad=np.abs(lat)*(np.abs(al)<8)+dist*(np.abs(al)>=8);inner=ry-np.clip(lat,-EDGE,EDGE)*np.tan(bank[idx])-.55
natl=H.copy();d2=np.maximum(ad-EDGE-3.2,0);cut=inner+.5+np.minimum(d2*.8,60);fill=inner+.4-d2*.55;Hc=np.clip(natl,fill,cut);kk=smooth(EDGE+16,EDGE+50,ad);Hc=Hc*(1-kk)+natl*kk
fl=smooth(EDGE+3.4,EDGE+1.4,ad);Hc=Hc*(1-fl)+(inner+.35*smooth(EDGE-1,EDGE+1.5,ad))*fl;Hs=ndi.gaussian_filter(Hc,1.2);q=smooth(EDGE+2.5,EDGE+8,ad);H=Hc*(1-q)+Hs*q
print('H',H.min(),H.max())
np.savez('s1.npz',H=H,R=R,T=T,bank=bank,grad=grad,ad=ad,dist=dist,idx=idx,sd=sd,LV=LV,lc=[lc.x,lc.y],lr=lr,LEN=LEN,nr=nr,lat=lat)
im=Image.fromarray(np.clip(H,0,255).astype(np.uint8)).convert('RGB');dr=ImageDraw.Draw(im);dr.line([((a+W/2)/cell,(b+W/2)/cell) for a,b in R[:,:2]],fill='red',width=2);dr.ellipse([(R[0,0]+W/2)/cell-5,(R[0,1]+W/2)/cell-5,(R[0,0]+W/2)/cell+5,(R[0,1]+W/2)/cell+5],fill='yellow');im.save('s1.png')
