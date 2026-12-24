# Shared projection and helpers. Run with "h" to turn the Open Buildings height tiles into hgt.npz
import numpy as np,pyarrow.parquet as pq,shapely,tifffile,math,heapq,json,collections,sys
from scipy import ndimage as ndi
LA,LO=-1.9455,30.0975;KY=110574.;KX=111320*math.cos(math.radians(LA));LAT0=LA+100/KY;LON0=LO-215/KX
def P(c):c=np.asarray(c,float);return np.c_[(c[:,0]-LON0)*KX,-(c[:,1]-LAT0)*KY]
def tr(g):return shapely.transform(g,P)
if 'h' in sys.argv:   # measured building heights
    T=pq.read_table('building.parquet');g=tr(shapely.from_wkb(T['geometry'].to_numpy(zero_copy_only=False)));c=shapely.centroid(g);x=shapely.get_x(c);z=shapely.get_y(c);w=(abs(x)<4700)&(abs(z)<4300)
    def utm(lat,lon,zn=35):
        a=6378137;f=1/298.257223563;k=.9996;e=f*(2-f);p=np.radians(lat);l=np.radians(lon-(zn*6-183));n=a/np.sqrt(1-e*np.sin(p)**2);t=np.tan(p)**2;C=e/(1-e)*np.cos(p)**2;A=l*np.cos(p)
        M=a*((1-e/4-3*e*e/64-5*e**3/256)*p-(3*e/8+3*e*e/32+45*e**3/1024)*np.sin(2*p)+(15*e*e/256+45*e**3/1024)*np.sin(4*p)-35*e**3/3072*np.sin(6*p))
        return 5e5+k*n*(A+(1-t+C)*A**3/6+(5-18*t+t*t+72*C)*A**5/120),1e7+k*(M+n*np.tan(p)*(A*A/2+(5-t+9*C+4*C*C)*A**4/24))
    # one metre grid in game space over +-1700 m
    S=1700;ax=np.arange(-S,S)+.5;X,Z=np.meshgrid(ax,ax);E,Nn=utm(LAT0-Z/KY,LON0+X/KX);H=np.zeros(X.shape,np.float32);PR=np.zeros(X.shape,np.float32)
    for t,ox in(('tile_C85_VVcqEDs',843000.),('tile_4OAu2L7oDBs',830500.)):
        f=tifffile.TiffFile(f'ob_{t}.tif');p=f.pages[0];co=((E-ox)*2).astype(int);ro=((9787816.-Nn)*2).astype(int);m=(co>=0)&(co<25000)&(ro>=0)&(ro<25000)
        for tr_ in range(ro[m].min()//512,ro[m].max()//512+1):
            for tc in range(co[m].min()//512,co[m].max()//512+1):
                q=m&(ro//512==tr_)&(co//512==tc)
                if not q.any():continue
                for b,D in((1,H),(2,PR)):
                    i=b*49*49+tr_*49+tc;f.filehandle.seek(p.dataoffsets[i]);d=f.filehandle.read(p.databytecounts[i])
                    if not d:continue
                    a=np.squeeze(p.decode(d,i)[0]);D[q]=a[ro[q]-tr_*512,co[q]-tc*512]
    H[H<0]=0;PR[PR<0]=0;np.savez_compressed('hgt.npz',H=H.astype(np.float16),P=PR.astype(np.float16));print('height raster',H.max(),np.percentile(H[PR>.5],[5,50,90,99]))
