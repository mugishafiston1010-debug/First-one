# part 2: streets, land cover, buildings, trees, roadside
import os;HERE=os.path.dirname(os.path.abspath(__file__))+'/';OUT=os.environ.get('OUT',HERE+'../../assets/kigali/')+'/'
s=open(HERE+'terrain.py').read();exec(s[:s.index('# ---------------- elevation mosaic')]);exec(s[s.index('# ---------------- elevation mosaic'):s.index('ax=(np.arange')]);BASE=1372.
S1=np.load('s1.npz');H=S1['H'];R=S1['R'];T=S1['T'];bank=S1['bank'];grad=S1['grad'];ad=S1['ad'];sd=S1['sd'];LV=float(S1['LV']);lcx,lcz=S1['lc'];lr=float(S1['lr']);LEN=float(S1['LEN']);nr=S1['nr'];N=len(R)
ax=(np.arange(M)+.5)*cell-W/2;X,Z=np.meshgrid(ax,ax);T=T[:,:2]/np.linalg.norm(T[:,:2],axis=1)[:,None]
def at(A,x,z,o=1):n=A.shape[0];c=W/n;return ndi.map_coordinates(A,[(np.asarray(z)+W/2)/c-.5,(np.asarray(x)+W/2)/c-.5],order=o,mode='nearest')
import time;t0=time.time()
kr=cKDTree(R[:,:2])
# ---------------- streets as signed distance, so their edges stay sharp
Q=4096;qc=W/Q;Wd=dict(trunk=8.6,primary=7.6,secondary=7.2,tertiary=7,residential=5.6,unclassified=5.4,service=4.2,track=3.2)
imP=Image.new('L',(Q,Q));imU=Image.new('L',(Q,Q));dP=ImageDraw.Draw(imP);dU=ImageDraw.Draw(imU);px=lambda p:[((a+W/2)/qc,(b+W/2)/qc) for a,b in p]
roads=[]
for r in pq.read_table('segment.parquet').to_pylist():
    if r['subtype']!='road' or r['class'] not in Wd:continue
    p=P(np.array(shapely.from_wkb(r['geometry']).coords)[:,:2])
    if (np.abs(p).min(0)>W/2+50).any():continue
    sf=r['road_surface'];sf=sf[0]['value'] if sf else None;c=r['class']
    if sf is None:sf='paved' if c not in('residential','unclassified','service','track') or (c!='track' and rng.random()<.72) else 'unpaved'
    pv=sf in('paved','paving_stones');w=Wd[c]/qc;d=dP if pv else dU;q=px(p);d.line(q,fill=255,width=int(round(w)))
    for a,b in(q if len(q)<400 else q[::2]):d.ellipse((a-w/2,b-w/2,a+w/2,b+w/2),fill=255)
    roads.append((p,Wd[c],pv,c))
MP=np.array(imP)>0;MU=np.array(imU)>0
sdf=lambda m:np.clip((ndi.distance_transform_edt(m)-ndi.distance_transform_edt(~m))*qc,-9,9)
SP=sdf(MP);SU=sdf(MU);half=lambda a:(a[::2,::2]+a[1::2,::2]+a[::2,1::2]+a[1::2,1::2])/4
SP2=half(SP);SU2=half(SU);C2=2048;gc=(np.arange(C2)+.5)*W/C2-W/2
# exact distance to smoothed centre lines: raster edges would leave the kerbs wavy
def chaik(p):
    for _ in range(2 if len(p)>2 else 0):q=np.empty((2*len(p)-2,2));q[0::2]=.75*p[:-1]+.25*p[1:];q[1::2]=.25*p[:-1]+.75*p[1:];p=np.r_[p[:1],q,p[-1:]]
    return p
def exact(A,paved):
    out=np.full(A.shape,-9.);cand=np.argwhere(A>-8.99);xy=np.c_[gc[cand[:,1]],gc[cand[:,0]]];best=np.full(len(xy),-9.)
    for w in sorted({r[1] for r in roads if r[2]==paved}):
        L=[]
        for p,ww,pv,_ in roads:
            if ww!=w or pv!=paved:continue
            p=chaik(p);d=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))];q=np.arange(0,d[-1]+.2,.4);L.append(np.c_[np.interp(q,d,p[:,0]),np.interp(q,d,p[:,1])])
        d,_=cKDTree(np.concatenate(L)).query(xy,distance_upper_bound=w/2+9,workers=-1);best=np.maximum(best,w/2-d)
    out[cand[:,0],cand[:,1]]=best;return np.clip(out,-9,9)
SP2=exact(SP2,True);SU2=exact(SU2,False);print('streets',time.time()-t0)
# ---------------- land cover
def ras(gs,n=M):
    im=Image.new('L',(n*2,n*2));d=ImageDraw.Draw(im);c=W/n/2
    for g in gs:
        for p in(g.geoms if g.geom_type.startswith('Multi') else[g]):
            if p.geom_type=='Polygon':d.polygon([((a+W/2)/c,(b+W/2)/c) for a,b in p.exterior.coords],fill=255);[d.polygon([((a+W/2)/c,(b+W/2)/c) for a,b in i.coords],fill=0) for i in p.interiors]
    a=np.array(im)/255.;return(a[::2,::2]+a[1::2,::2]+a[::2,1::2]+a[1::2,1::2])/4
lu=collections.defaultdict(list)
for f in('land_use','land'):
    for r in pq.read_table(f+'.parquet').to_pylist():
        g=tr(shapely.from_wkb(r['geometry']))
        if abs(shapely.centroid(g).x)<2600 and abs(shapely.centroid(g).y)<2600:lu[r['class']].append(g)
golf=ras(lu['golf_course']);fair=np.clip(ras(lu['fairway'])+ras(lu['green'])+ras(lu['tee']),0,1);green=ras(lu['green']);park=ras(lu['park']+lu['grass']+lu['recreation_ground']+lu['greenfield']+lu['pitch']);wood=ras(lu['forest']+lu['wood']);scrub=ras(lu['scrub']);farmp=ras(lu['farmland']);lots=ras([tr(shapely.from_wkb(r['geometry'])) for r in pq.read_table('infrastructure.parquet').to_pylist() if r['class']=='parking']+lu['commercial'],C2)
# ---------------- buildings
raw=np.load('hgt.npz');HG=raw['H'].astype(np.float32);BT=pq.read_table('building.parquet').to_pylist();rect=[];poly=[];foot=[];LM={}
for r in BT:
    b=r['bbox'];
    x0,z0=P([[b['xmin'],b['ymax']]])[0]
    if abs(x0)>1545 or abs(z0)>1545:continue
    g=tr(shapely.from_wkb(r['geometry']));g=max(g.geoms,key=lambda q:q.area) if g.geom_type=='MultiPolygon' else g
    if not g.is_valid:g=g.buffer(0);g=max(g.geoms,key=lambda q:q.area) if g.geom_type=='MultiPolygon' else g
    A=g.area;c=g.centroid;name=(r['names'] or {}).get('primary') if r['names'] else None
    if name=='Convention Centre':LM['dome']=[round(c.x,1),round(c.y,1),round(float(np.sqrt(A/np.pi)),1)];continue
    if A<9 or abs(c.x)>1520 or abs(c.y)>1520 or name=='Kigali Convention Centre':continue
    if kr.query([c.x,c.y])[0]<60 and shapely.distance(g,shapely.LineString(np.vstack([R[:,:2],R[:1,:2]])))<EDGE+4.2:continue
    if at(sd,[c.x],[c.y])[0]<4:continue
    mr=g.minimum_rotated_rectangle;q=np.array(mr.exterior.coords)[:4];e1=q[1]-q[0];e2=q[2]-q[1];w,d=np.hypot(*e1),np.hypot(*e2)
    if w<d:e1,e2,w,d=e2,-e1,d,w
    yaw=np.arctan2(-e1[1],e1[0]);fill=A/max(w*d,1e-6)
    m=max(1.,min(w,d)*.18);xs=c.x+np.linspace(-.5,.5,7)[:,None]*e1[0]*.8+np.linspace(-.5,.5,7)[None]*e2[0]*.8;zs=c.y+np.linspace(-.5,.5,7)[:,None]*e1[1]*.8+np.linspace(-.5,.5,7)[None]*e2[1]*.8
    hh=np.percentile(ndi.map_coordinates(HG,[zs.ravel()+1700-.5,xs.ravel()+1700-.5],order=1),80);nf=r['num_floors'] or 0;cl=r['class'] or '';u=rng.random();seed=int(rng.integers(0,1000))
    h=max(hh,nf*3.2 if nf>2 else 0,2.6)
    big=cl in('hotel','office','commercial','government','hospital','university') or (name and any(k in name for k in('Hotel','Tower','House','Centre','Center','Heights')))
    if A<34:t=1;h=min(h,3.2)
    elif h>=10.5 or nf>=4:t=4 if (big and u<.62) or (A>1500 and u<.5) else 3 if u<.8 else 5
    elif A>620:t=5 if big or u<.5 else 6
    elif big:t=5
    else:t=0 if u<.60 else 1 if u<.84 else 2
    if t in(3,4,5) and h<6.5:h=max(h,6.4) if big else h
    foot.append((g,t))
    k=[round(c.x*10),round(c.y*10)]
    if t<2 or t==6 or fill>.80 or A<150:
        s=np.sqrt(min(1,fill));mc=mr.centroid if t>1 else c;rect+=[[round(mc.x*10),round(mc.y*10),round(w*s*10),round(d*s*10),round(float(yaw)*1000),round(h*10),t,seed]]
    else:
        gs=g.simplify(.7);gs=gs if gs.geom_type=='Polygon' and len(gs.exterior.coords)>3 else g;pp=np.array(shapely.geometry.polygon.orient(gs,1).exterior.coords)[:-1]
        poly.append([round(h*10),t,seed,[int(v) for v in np.round(pp*10).ravel()]])
print('buildings',len(rect),len(poly),np.bincount([q[6] for q in rect]),LM,time.time()-t0)
cx=(np.array([q[0] for q in rect])/10,np.array([q[1] for q in rect])/10)
bm=ras([g.buffer(1.2) for g,_ in foot],C2);bd=ndi.gaussian_filter(ras([g for g,_ in foot],M),7);urb=smooth(.03,.16,bd)
# ---------------- roadside: junctions, barriers, walls, palms, lamps
def side(i,s,l):i=i%N;return R[i,0]-T[i,1]*l*s,R[i,1]+T[i,0]*l*s
bt=cKDTree(np.c_[cx]);jn={};kinds={};bnear={}
for s in(-1,1):
    ii=np.arange(N);J=np.zeros(N,bool)
    for l in(EDGE+3,EDGE+6):
        x,z=R[:,0]-T[:,1]*l*s,R[:,1]+T[:,0]*l*s;J|=(at(SP2,x,z)>.4)|(at(SU2,x,z)>.4)
    # streets that only run alongside are not junctions
    lab,n=ndi.label(J)
    for a in range(1,n+1):
        w=np.where(lab==a)[0]
        if len(w)>16:J[w[8:-8]]=False
    J=ndi.binary_dilation(J,iterations=1);jn[s]=J
    x,z=R[:,0]-T[:,1]*(EDGE+18)*s,R[:,1]+T[:,0]*(EDGE+18)*s;bnear[s]=np.array([len(v) for v in bt.query_ball_point(np.c_[x,z],19)])
    x,z=R[:,0]-T[:,1]*(EDGE+7)*s,R[:,1]+T[:,0]*(EDGE+7)*s;up=at(H,x,z)-R[:,2];kd=np.where(up>1.7,2,np.where(bnear[s]>1,1,0));kd=np.where(J,5,kd);kinds[s]=kd
def runs(k,mn):   # no slivers
    k=k.copy()
    for it in range(4):
        i=0
        while i<N:
            j=i
            while j<N and k[j]==k[i]:j+=1
            if j-i<mn and k[i]!=5:k[i:j]=k[i-1]
            i=j
    return k
kinds={s:runs(kinds[s],7) for s in kinds}
walls=[];palms=[];lamps=[]
boul=np.array([n.startswith('KN 5') or n.startswith('KG 7') or n=='' or n.startswith('KG 9') for n in nr])
for s in(-1,1):
    i=0
    while i<N:       # compound walls, one plot at a time
        L=int(rng.integers(7,14));ok=all(not jn[s][(i+o)%N] and not jn[s][(i+o-2)%N] and not jn[s][(i+o+2)%N] and bnear[s][(i+o)%N]>0 for o in range(L+1))
        if ok:
            l=EDGE+4.3;pts=[side(i+o,s,l) for o in range(L+1)]
            if at(bm,[p[0] for p in pts],[p[1] for p in pts]).max()<.3:walls.append([int(i),L,s,int(rng.integers(0,1000))])
        i+=L
    for i in range(0,N,4):
        if boul[i] and not any(jn[s][(i+o)%N] for o in range(-2,3)):
            x,z=side(i,s,EDGE+1.9);palms.append([round(float(x),1),round(float(z),1),round(float(rng.uniform(.82,1.15)),2)])
for i in range(3,N,10):
    s=1 if (i//10)%2 else -1
    if jn[s][i]:s=-s
    if not jn[s][i]:lamps.append([int(i),s])
print('walls',len(walls),'palms',len(palms),'lamps',len(lamps),'junction samples',jn[1].sum(),jn[-1].sum(),time.time()-t0)
# ---------------- masks
gy,gx=np.gradient(H,cell);slope=np.hypot(gx,gy);street=np.maximum(at(SP2,X,Z),at(SU2,X,Z))
lawn=np.clip(fair+.35*golf*(1-wood)+.55*park*(1-urb*.5)+smooth(EDGE+7,EDGE+3,ad)*smooth(EDGE+1,EDGE+2.6,ad)*.9,0,1)
isl=np.hypot(X-LM['dome'][0],Z-LM['dome'][1])<85;lawn=np.maximum(lawn,isl*.8)
farm=np.clip(farmp+smooth(.10,.24,fbm(X,Z,230,2,71.))*(1-urb)*(1-golf)*smooth(26,12,H)*.9,0,1)*(1-lawn)
dirt=np.clip(urb*(.38+.55*smooth(-.35,.35,fbm(X,Z,34,3,6.)))*(1-lawn)+smooth(1.6,-.2,np.abs(street+1.6))*.55*(1-golf*.7)+smooth(.5,.9,slope)*.5,0,1)
ao=np.ones_like(H)
for sg,a in((3,.05),(9,.018),(26,.006)):ao*=np.exp(-np.clip((ndi.gaussian_filter(H,sg)-H)*a*2.2,0,1.4))
bl=ndi.gaussian_filter(ras([g for g,_ in foot],M),1.1);ao*=1-.45*np.clip(bl,0,1)*.9
# ---------------- trees
wd=np.clip(wood+.45*scrub,0,1);dens=.95*wd+golf*(1-fair)*(.10+.5*smooth(.0,.3,fbm(X,Z,110,3,41.)))+urb*.20+(1-urb)*(1-golf)*(1-wd)*(.05+.30*smooth(-.02,.35,fbm(X,Z,210,3,91.)))+park*.10
dens*=(1-.97*np.clip(fair*1.5,0,1))*(1-.8*farm)*(sd>4)
cp=4.6;G=int(W/cp);a=(np.arange(G)+.5)*cp-W/2;PX,PZ=np.meshgrid(a,a);PX=(PX+rng.uniform(-2.1,2.1,PX.shape)).ravel();PZ=(PZ+rng.uniform(-2.1,2.1,PZ.shape)).ravel()
dd=at(ad,PX,PZ);near=np.exp(-np.maximum(dd-20,0)/190);free=(at(bm,PX,PZ)<.12)&(at(SP2,PX,PZ)<-1.6)&(at(SU2,PX,PZ)<-1.2)&(np.abs(PX)<1510)&(np.abs(PZ)<1510)&(np.hypot(PX-LM['dome'][0],PZ-LM['dome'][1])>46)
hedge=(dd>EDGE+5.6)&(dd<EDGE+13)
keep=free&(dd>EDGE+5.6)&(rng.random(PX.size)<at(dens,PX,PZ)*(.20+.72*near)+hedge*.12)
x=PX[keep];z=PZ[keep];dk=dd[keep];U_=at(urb,x,z);F_=at(farm,x,z);W_=at(wd,x,z);r=rng.random(x.size)
ty=np.where(r<.40,0,np.where(r<.66,1,np.where(r<.90,4,5)));eu=(W_>.4)&(rng.random(x.size)<.62);ty=np.where(eu,2,ty);ty=np.where((U_<.3)&(W_<.3)&(rng.random(x.size)<.20),2,ty);ty=np.where((F_>.3)&(rng.random(x.size)<.7),5,ty);ty=np.where((ty==0)&(rng.random(x.size)<.05),3,ty);ty=np.where((dk<EDGE+8)&(ty<4),np.where(rng.random(x.size)<.5,4,1),ty)
big=ty<4;tight=big&(at(ndi.gaussian_filter(bm,2),x,z)>.10);sc=np.clip(rng.normal(.92,.16,x.size),.55,1.35);sc=np.where(tight,sc*.68,sc);sc=np.where(big&(U_>.4),sc*.82,sc)
rec=np.c_[np.round(x*20),np.round(z*20),ty,np.round(sc*128),rng.integers(0,256,x.size),rng.integers(0,256,x.size)].astype(int)
print('trees',len(rec),np.bincount(ty),time.time()-t0)
can=np.zeros((M,M));np.add.at(can,(((z[big]+W/2)/cell).astype(int),((x[big]+W/2)/cell).astype(int)),1);can=np.clip(ndi.gaussian_filter(can,1.2)*6,0,1)
# ---------------- far ring from the real hills around Kigali, 36 km wide
W2=36864;M2=512;c2=W2/M2;a2=(np.arange(M2)+.5)*c2-W2/2;X2,Z2=np.meshgrid(a2,a2);H2=sum(dem(LAT0-(Z2+o)/KY,LON0+(X2+p)/KX) for o in(-18,18) for p in(-18,18))/4-BASE
q=np.clip(np.round((H2+64)*20),0,65535).astype(np.uint16);sv=lambda a,f,**k:Image.fromarray(a).save(OUT+f,**k)
sv(np.stack([(q>>8).astype(np.uint8),(q&255).astype(np.uint8),np.zeros_like(q,np.uint8)],2),'far.png',optimize=True);print('far',H2.min(),H2.max())
# colour of the city beyond the detailed area: roofs, streets and gardens, 9.2 km wide
Cn=2048;Cw=9200;cc=Cw/Cn;im=Image.new('RGB',(Cn*2,Cn*2),(58,70,30));d=ImageDraw.Draw(im);f=lambda p:[((a+Cw/2)/cc*2,(b+Cw/2)/cc*2) for a,b in p]
a=(np.arange(Cn)+.5)*cc-Cw/2;XC,ZC=np.meshgrid(a,a);n1=fbm(XC,ZC,160,4,5.);n2=fbm(XC,ZC,34,3,15.);g=np.stack([52+26*n1+20*n2,66+20*n1+16*n2,28+8*n1+6*n2],2);bl=np.zeros((Cn,Cn))
for r in BT:
    x,z=P([[r['bbox']['xmin'],r['bbox']['ymax']]])[0]
    if abs(x)<Cw/2 and abs(z)<Cw/2:bl[int((z+Cw/2)/cc),int((x+Cw/2)/cc)]+=1
ub=smooth(.01,.07,ndi.gaussian_filter(bl,9));g=g*(1-.55*ub[...,None])+np.array([112,84,62])*.55*ub[...,None];im=Image.fromarray(np.clip(g,0,255).astype(np.uint8)).resize((Cn*2,Cn*2),Image.BILINEAR);d=ImageDraw.Draw(im)
for r in pq.read_table('segment.parquet').to_pylist():
    if r['subtype']=='road' and r['class'] in Wd:d.line(f(P(np.array(shapely.from_wkb(r['geometry']).coords)[:,:2])),fill=(96,94,92) if r['class'] in('trunk','primary','secondary','tertiary') or rng.random()<.6 else (142,98,68),width=max(2,int(Wd[r['class']]/cc*2)))
RC=[(150,82,60),(168,96,70),(134,70,52),(150,148,144),(120,122,126),(96,112,134),(176,170,160),(140,104,84),(196,192,184)]
for r in BT:
    g_=shapely.from_wkb(r['geometry']);g_=max(g_.geoms,key=lambda q:q.area) if g_.geom_type=='MultiPolygon' else g_;p=P(np.array(g_.exterior.coords)[:,:2])
    if abs(p[0]).max()<Cw/2:d.polygon(f(p),fill=RC[int(rng.integers(0,len(RC)))])
im=im.resize((Cn,Cn),Image.LANCZOS);im.save(OUT+'farc.webp',quality=70,method=6)
# ---------------- export
q=np.clip(np.round((H+64)*100),0,65535).astype(np.uint16);sv(np.stack([(q>>8).astype(np.uint8),(q&255).astype(np.uint8),np.round(ao*255).astype(np.uint8)],2),'height.png',optimize=True)
sv(np.round(np.stack([lawn,farm,dirt],2)*255).astype(np.uint8),'mask.webp',quality=88);sv(np.round(can*255).astype(np.uint8),'canopy.webp',quality=70)
near=ndi.zoom(ad,2,order=1);enc=lambda s:np.clip(np.round(s*14+128),0,255).astype(np.uint8);lot=np.clip(np.maximum(lots,0)*(1-bm),0,1)
sv(np.stack([enc(SP2),enc(SU2),np.round(lot*255).astype(np.uint8)//32*32],2),'streets.png',optimize=True)
lab=[];cur=None
for i in range(N):
    n='Convention Centre' if np.hypot(R[i,0]-18,R[i,1]-1037)<48 else 'KBC roundabout' if np.hypot(R[i,0]+343,R[i,1]-592)<42 else (nr[i] or cur);n=str(n)
    n={'KG 694 Street':'KG 548 Street'}.get(n,n)
    if n!=cur and (not lab or i-lab[-1][0]>14):lab.append([i,n]);cur=n
print(lab)
js=lambda o,f:open(OUT+f,'w').write(json.dumps(o,separators=(',',':')))
js(dict(length=round(LEN,3),half=HW,p=[[round(float(v),3) for v in(R[i,0],R[i,2],R[i,1],bank[i])] for i in range(N)],bridge=[-99,-99],houses=[],kinds=[''.join(map(str,kinds[-1])),''.join(map(str,kinds[1]))],names=lab,walls=walls,palms=palms,lamps=lamps,dome=LM['dome'],rounds=[[17.9,1036.8],[-342.9,591.5]],sea=[round(float(lcx),1),round(float(lcz),1),round(lr,1),round(LV,2)]),'track.json')
js(rec.tolist(),'trees.json');js(dict(rect=rect,poly=poly),'buildings.json')
Image.fromarray(np.stack([lawn*255,farm*255,dirt*255],2).astype(np.uint8)).save('mask_prev.png');Image.open(OUT+'farc.webp').resize((1024,1024)).save('farc_prev.png');print('done',time.time()-t0)
