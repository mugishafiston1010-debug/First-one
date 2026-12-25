# Downtown towers and city lights beyond the detailed area. Run after city.py, which rewrites buildings.json
import os;HERE=os.path.dirname(os.path.abspath(__file__))+'/';OUT=os.environ.get('OUT',HERE+'../../assets/kigali/')+'/'
import sys;sys.argv=['x']
exec(open(HERE+'heights.py').read().split("if 'h' in sys.argv")[0])
import time;t0=time.time();pass
rg=np.random.default_rng(7)
T=pq.read_table('building.parquet');g=tr(shapely.from_wkb(T['geometry'].to_numpy(zero_copy_only=False)));c=shapely.centroid(g);x=shapely.get_x(c);z=shapely.get_y(c);ar=shapely.area(g)
print(len(x),'buildings',x.min(),x.max(),z.min(),z.max())
src=open(HERE+'heights.py').read();a=src.index('    def utm(');b=src.index('    # one metre grid');import textwrap;exec(textwrap.dedent(src[a:b]))
E,Nn=utm(LAT0-z/KY,LON0+x/KX);h=np.zeros(len(x),np.float32);out=(np.abs(x)>1560)|(np.abs(z)>1560);big=out&(ar>150)
# measured height: highest of nine samples inside each larger building
def sample(E,Nn,band):
    r=np.zeros(len(E),np.float32)
    for t,ox in(('tile_C85_VVcqEDs',843000.),('tile_4OAu2L7oDBs',830500.)):
        f=tifffile.TiffFile(f'ob_{t}.tif');p=f.pages[0];co=((E-ox)*2).astype(int);ro=((9787816.-Nn)*2).astype(int);m=(co>=0)&(co<25000)&(ro>=0)&(ro<25000);key=(ro//512)*49+co//512
        for k in np.unique(key[m]):
            q=np.where(m&(key==k))[0];i=band*49*49+k;f.filehandle.seek(p.dataoffsets[i]);d=f.filehandle.read(p.databytecounts[i])
            if not d:continue
            A=np.squeeze(p.decode(d,int(i))[0]);r[q]=np.maximum(r[q],A[ro[q]%512,co[q]%512])
    return r
ix=np.where(big)[0];s=np.sqrt(ar[ix])*.25
for a in(-1,0,1):
    for b in(-1,0,1):h[ix]=np.maximum(h[ix],sample(E[ix]+a*s,Nn[ix]+b*s,1))
tall=np.where(big&(h>=15.5)&(np.abs(x)<5200)&(np.abs(z)<5200))[0];print('tall',len(tall),'max',h.max(),time.time()-t0)
tall=tall[np.argsort(-h[tall]*np.sqrt(ar[tall]))][:420];rec=[]
for i in tall:
    mr=shapely.minimum_rotated_rectangle(g[i]);p=shapely.get_coordinates(mr)[:4];e0=p[1]-p[0];e1=p[2]-p[1];w=np.hypot(*e0);d=np.hypot(*e1);yaw=-math.atan2(e0[1],e0[0]);k=min(1,math.sqrt(ar[i]/max(w*d,1)));H=float(h[i]);ty=4 if H>34 or rg.random()<.3 else 3 if rg.random()<.55 else 5
    rec.append([round(x[i]*10),round(z[i]*10),round(w*k*10),round(d*k*10),round(yaw*1000),round(H*10),ty,int(rg.integers(1,999))])
print('highest',[(round(r[0]/10),round(r[1]/10),r[5]/10) for r in sorted(rec,key=lambda r:-r[5])[:8]])
# night lights: a sample of real houses, plus lamps along the real main streets
o=np.where(out&(np.abs(x)<5200)&(np.abs(z)<5200))[0];pick=rg.choice(o,min(9000,len(o)),replace=False);L=[[round(x[i]/2),round(z[i]/2)] for i in pick]
S=pq.read_table('segment.parquet');cl=np.array([str(v) for v in S['class'].to_pylist()]);sg=tr(shapely.from_wkb(S['geometry'].to_numpy(zero_copy_only=False)));R0=np.array([[p[0],p[2]] for p in json.load(open(OUT+'track.json'))['p']])
from scipy.spatial import cKDTree;kt=cKDTree(R0);A=[]
for k,gg in zip(cl,sg):
    st={'trunk':32,'primary':32,'secondary':36,'tertiary':42}.get(k)
    if not st:continue
    n=int(shapely.length(gg)//st)+1
    for d in np.linspace(0,shapely.length(gg),n+1)[:-1]:q=shapely.get_coordinates(shapely.line_interpolate_point(gg,d))[0];A.append(q)
A=np.array(A);A=A[kt.query(A)[0]>24];print('street lamps',len(A))
# drop doubles from the two sides of dual carriageways
_,u=np.unique(np.round(A/14).astype(int),axis=0,return_index=True);A=A[u];print('kept',len(A))
b=json.load(open(OUT+'buildings.json'));b['sky']=rec;json.dump(b,open(OUT+'buildings.json','w'),separators=(',',':'))
json.dump(dict(house=np.array(L).ravel().tolist(),street=np.round(A/2).astype(int).ravel().tolist()),open(OUT+'lights.json','w'),separators=(',',':'))
print(len(L),'house lights',time.time()-t0)
