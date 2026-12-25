"""Builds the car: python3 build_car.py <CarConcept.glb> <assets dir> [preview.png]
Reads the Khronos CarConcept body, cuts real openings into it (grilles, intakes, lamps, tail band, plate recess), adds lamps, exhausts,
diffuser, wheels, tyres, brakes, a cockpit and a driver, bakes shading and panel gaps, and writes car.json, car_bake.webp and car_shadow.webp.
Needs numpy, scipy, scikit-image, numba, embreex, xatlas, meshoptimizer and Pillow."""
import sys,os,json,base64,time,numpy as np;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from car_geom import *;from scipy.interpolate import RBFInterpolator
GLB,OUT=sys.argv[1:3];T0=time.time();say=lambda *a:print('%5.1f'%(time.time()-T0),*a,flush=True)
PAINT,DARK,PLASTIC,MECH,SUEDE,LEATHER,METAL,MIRROR,GRILLE,EXHAUST,CARPET,DASH,DISPLAY,PLATEF,PLATER,SUIT,GLOVE,HELMET,VISOR,GRIP,CARBON,HOUSING,BADGE,LEDS=range(24)
DRL,LENS,TAIL,AMBER,REVERSE,HIGH=range(30,36);RIM,BARREL,DISC,CALIPER,TREAD,SIDE,HUB=range(40,47);GLASS,COVER,COVERR=range(50,53)
src=load(GLB);MAT={'Mechanical':MECH,'Glass':GLASS,'':PLASTIC,'Interior 1':DASH,'Interior 2':SUEDE,'Floormat':CARPET,'Panel Sides':DASH,'Hardware':METAL,'Interior 3 Carmine':LEATHER,'Paint 1 Carmine':PAINT,'Paint 2 Carmine':DARK,'Mirror':MIRROR,'Dashboard':PLASTIC,'Brakelight':HIGH,'Signallight':AMBER}
import re;skip=re.compile(r'^(Wheel|BodyDoorR|InteriorDoorR|BodyHeadlights|InteriorSteering|License|BodyHoodUnder)');body={};asym=[];CUTS=[]
for p in src:
    if skip.match(p['name']) or '/Wheel' in p['path'] or 'SteeringCyl' in p['path']:
        if p['name'] not in('InteriorSteeringDash','InteriorSteeringBase','InteriorSteeringDashColumn'):continue
    M=Mesh(p['V'],p['N'],p['F'],MAT[p['mat']])
    if re.match('BodyWindshieldWiper|InteriorPedal',p['name']):asym.append((p['name'],M));continue
    if M.V[:,0].min()<-.01:M=trim(M,lambda q:-q[:,0],fine=9)[1]
    body.setdefault(p['name'],[]).append(M)
body={k:join(v) for k,v in body.items()};new=[]   # everything here is the left half (x>0); the game mirrors it
def cut(names,outline,ax,side,limit):
    """Opens the named panels along an outline drawn in the plane of axes ax, on the side of the car given by side*limit."""
    f=lambda q:np.where(side(q),outline(q[:,ax]),.5);ins=[];lp=[]
    for n in names:o,i,l=trim(body[n],f);body[n]=o;ins.append(i);lp+=l
    for n,M in body.items():
        if n in names or not len(M.F):continue
        c=M.V[M.F].mean(1);bad=(outline(c[:,ax])<.012)&side(c)&limit(c)
        if bad.any() and not n.startswith('BodyWind'):body[n]=M.pick(~bad)
    CUTS.extend(l[:,:3] for l,_ in lp);return join(ins),lp
Y,Z=np.array([0,1,0.]),np.array([0,0,1.])
front=lambda q:q[:,2]>1.95;rear=lambda q:q[:,2]<-1.45
def vent(names,out,ax,side,d,depth,r=.007,mat=GRILLE,wall=PLASTIC,taper=0.,skin=PAINT,limit=lambda c:np.full(len(c),True)):
    I,L=cut(names,out,ax,side,limit)
    for l,c in L:
        a,b=lip(l,c,d,r,depth,skin,wall,taper,hole=I.V.mean(0));new.extend([a,b])
    if mat is not None:new.append(I.move(np.asarray(d,float)*depth).mat(mat))
    return I,L
# ---- nose: wide lower grille, side intakes with blades
XY=[0,1];g0=poly([(-.6,.405),(.39,.405),(.465,.345),(.405,.205),(-.6,.205)],.014);vent(['BodyHood'],g0,XY,front,(0,0,-1),.05)
g1=poly([(.60,.41),(.70,.435),(.99,.455),(1.03,.40),(.965,.255),(.70,.225)],.016);I,_=vent(['BodyHood'],g1,XY,front,(-.12,0,-1),.075,wall=PLASTIC)
from scipy.spatial import cKDTree
def surf(M,ax,k):
    """Height of a panel along axis k over the plane ax."""
    t=cKDTree(M.V[:,ax]);return lambda q:M.V[t.query(q)[1],k]
def smooth(M,step=.012,sm=1e-6):q=M.V[M.V[:,0]>=0];_,u=np.unique(np.round(q/step),axis=0,return_index=True);return RBFInterpolator(q[u][:1500,:2],q[u][:1500,2],kernel='thin_plate_spline',smoothing=sm)
zf=smooth(I,.02,1e-5)
for y0,y1 in((.30,.315),(.355,.375)):
    x=np.linspace(.60,1.02,40);P=np.c_[x,y0+(y1-y0)*(x-.6)/.42,0*x];P=P[g1(P[:,:2])<-.002];P[:,2]=zf(P[:,:2])-.012;new.append(tube(P,.017,DARK,8,.22,up=(0,1,0)))
# front splitter
x=np.linspace(0,1.0,40);V=np.vstack([body['BodyHood'].V,body['BodyPanelsColor2'].V]);V=V[(V[:,1]<.24)&(V[:,2]>1.3)];ze=np.array([V[abs(V[:,0]-a)<.09,2].max() for a in x]);ze=np.convolve(np.pad(ze,4,'edge'),np.ones(9)/9,'valid');new.append(tube(np.c_[x,np.full(40,.112),ze-.012],.048,CARBON,10,.13,up=(0,1,0)))
# ---- head lamps: glass cover over a dark bowl with projector lenses and a light guide
def lamp(panel,pts,r,side,sgn,cover,depth,ring=(.006,.05)):
    out=poly(pts,r);P0=body[panel];q=P0.V[side(P0.V)&(P0.V[:,0]>=0)];d=out(q[:,:2]);k=(d>ring[0])&(d<ring[1])&(P0.N[side(P0.V)&(P0.V[:,0]>=0)][:,2]*sgn>.1);q=q[k];_,u=np.unique(np.round(q/.006),axis=0,return_index=True);q=q[u][:900];rb=RBFInterpolator(q[:,:2],q[:,2],kernel='thin_plate_spline',smoothing=1e-5)
    zz=lambda a:rb(a);I,L=cut([panel],out,XY,side,lambda c:np.full(len(c),True))
    lo,hi=np.min(pts,0)-.01,np.max(pts,0)+.01;h=.006;gx,gy=np.meshgrid(np.arange(lo[0],hi[0],h),np.arange(lo[1],hi[1],h),indexing='ij');n=gx.shape;V=np.c_[gx.ravel(),gy.ravel(),np.zeros(gx.size)];i=np.arange(gx.size).reshape(n);a,b,c,e=i[:-1,:-1].ravel(),i[1:,:-1].ravel(),i[:-1,1:].ravel(),i[1:,1:].ravel();F=np.vstack([np.c_[a,b,c],np.c_[b,e,c]])
    if sgn<0:F=F[:,::-1]
    W=trim(Mesh(V,np.tile([0,0,sgn],(len(V),1)),F,cover),lambda q:out(q[:,:2]),fine=.006,band=.008)[1];W.V[:,2]=zz(W.V[:,:2])-sgn*.0015
    def nrm(M,z):e=.002;gx=(z(M.V[:,:2]+[e,0])-z(M.V[:,:2]-[e,0]))/2/e;gy=(z(M.V[:,:2]+[0,e])-z(M.V[:,:2]-[0,e]))/2/e;M.N=unit(np.c_[-gx,-gy,np.ones(len(gx))]*sgn);return M
    nrm(W,zz);bowl=lambda a:zz(a)-sgn*(.010+depth*(1-np.exp(-np.clip(-out(a),0,1)/.011)));B=Mesh(W.V.copy(),W.N,W.F,HOUSING);B.V[:,2]=bowl(B.V[:,:2]);nrm(B,bowl)
    for l,c in L:a,b=lip(l,c,(0,0,-sgn),.004,.014,PAINT,PLASTIC,hole=I.V.mean(0));new.extend([a,b])
    return W,B,zz,out
HL=[(.385,.587),(.60,.585),(.80,.617),(.95,.672),(1.0,.742),(.93,.742),(.80,.712),(.60,.672),(.43,.628)]
W,B,zz,out=lamp('BodyHood',HL,.010,lambda q:(q[:,2]>1.6)&(q[:,1]>.5),1,COVER,.050);new+=[W,B]
for x,y,r in((.605,.628,.0235),(.700,.645,.0245),(.795,.664,.0245),(.885,.692,.022)):
    z=zz(np.array([[x,y]]))[0];ax=unit(np.array([.22+(x-.6)*.5,.0,1.]));u=unit(np.cross(Y,ax));R=np.stack([u,np.cross(ax,u),ax],1);c=np.array([x,y,z])-ax*.040
    new.append(lathe([(-.03,r*1.25),(.006,r*1.28),(.010,r*1.2),(.004,r*1.04),(-.004,r*1.0)],28,METAL,'z').xf(R,c));a=np.linspace(0,np.pi/2,7);new.append(lathe([(-.004+.013*np.sin(t),r*np.cos(t)+1e-5) for t in a],28,LENS,'z').xf(R,c))
def offset(pts,out,d,zz,dz,n=70):
    """A path inside an outline, at distance d from its edge."""
    P=np.asarray(pts,float);s=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]);t=np.linspace(0,s[-1],n);Q=np.c_[np.interp(t,s,P[:,0]),np.interp(t,s,P[:,1])]
    for _ in range(12):e=1e-4;g=np.c_[(out(Q+[e,0])-out(Q-[e,0])),(out(Q+[0,e])-out(Q-[0,e]))]/2/e;Q=Q-unit(g)*((out(Q)+d)*.5)[:,None]
    for _ in range(4):Q[1:-1]=(Q[:-2]+2*Q[1:-1]+Q[2:])/4
    return np.c_[Q,zz(Q)-dz]
new.append(tube(offset([(.40,.592),(.60,.587),(.80,.619),(.945,.672),(.99,.728)],out,.0068,zz,.012),.0042,DRL,8,up=(0,0,1)))
# ---- tail: mesh band across the car, lamps with a chevron light signature at both ends, exhausts in the middle
tl=poly([(-.7,.792),(.86,.800),(1.005,.772),(1.035,.722),(.93,.668),(.60,.628),(-.7,.628)],.014);R0=body['BodyRearPanelsColor1'];zr=surf(R0.pick(R0.V[R0.F].mean(1)[:,2]<-1.3),XY,2)
I,L=vent(['BodyRearPanelsColor1'],tl,XY,lambda q:(q[:,2]<-1.35),(0,0,1),.055)
rb=smooth(I)
tail=trim(I.mat(COVERR),lambda q:.56-q[:,0],fine=.012,band=.01)[1].move((0,0,.002));new.append(tail)
for x0,w in((.60,1.),(.665,1.),(.73,1.),(.795,.95)):
    P=np.array([(x0,.775),(x0+.045,.715),(x0+.004,.655)]);t=np.linspace(0,1,25);Q=np.c_[np.interp(t,[0,.5,1],P[:,0]),np.interp(t,[0,.5,1],P[:,1])];Q=Q[tl(Q)<-.010];new.append(tube(np.c_[Q,rb(Q)+.020],.0055,TAIL,8,up=(0,0,1)))
P=np.array([(.875,.778),(.955,.724),(.905,.683)]);t=np.linspace(0,1,25);Q=np.c_[np.interp(t,[0,.5,1],P[:,0]),np.interp(t,[0,.5,1],P[:,1])];new.append(tube(np.c_[Q,rb(Q)+.020],.0055,AMBER,8,up=(0,0,1)))
x=np.linspace(0,.985,90);Q=np.c_[x,np.interp(x,[0,.86,.985],[.779,.787,.764])];new.append(tube(np.c_[Q,rb(Q)+.010],.0038,TAIL,8,up=(0,0,1)))
b=trim(I.mat(PLASTIC),lambda q:.55-q[:,0],fine=.012,band=.01)[1].move((0,0,.045));new.append(b);Q=np.array([(.553,y) for y in np.linspace(.632,.792,12)]);new.append(tube(np.c_[Q,rb(Q)+.020],.006,PLASTIC,6,up=(1,0,0)))
for x,r in((.155,.060),):
    z=rb(np.array([[x,.700]]))[0];new.append(lathe([(.20,r*.80),(.02,r*.84),(-.006,r*.90),(-.012,r*.97),(-.006,r*1.02),(.05,r*1.0)],40,EXHAUST,'z',smooth=50).xf([[1.25,0,0],[0,.92,0],[0,0,1]],np.array([x,.700,z-.012])))
    new.append(lathe([(.10,.001),(.10,r*.82)],24,PLASTIC,'z').xf([[1.25,0,0],[0,.92,0],[0,0,1]],np.array([x,.700,z-.012])))
# plate recess, plates (520 x 110 mm), diffuser, fog and reversing lamps
pr=poly([(-.6,.395),(.285,.395),(.300,.38),(.292,.245),(.275,.232),(-.6,.232)],.006);I,L=vent(['BodyPanelsColor2'],pr,XY,rear,(0,0,1),.018,r=.004,mat=DARK,wall=DARK,skin=DARK)
def plate(z,y,m,tilt,s):
    P=[(.260-.012+.012*np.sin(a),.055-.012+.012*np.cos(a)) for a in np.linspace(0,np.pi/2,5)];O=P+[(x,-y) for x,y in P[::-1]]+[(-x,-y) for x,y in P]+[(-x,y) for x,y in P[::-1]];M=slab(O,.003,PLASTIC,.0008);f=M.N[:,2]>.9;M.m=np.where(f,m,PLASTIC);M.uv=np.c_[M.V[:,0]/.52+.5,.5-M.V[:,1]/.11]
    if s<0:M=M.xf([[-1,0,0],[0,1,0],[0,0,-1]])
    a=np.radians(tilt);return M.xf([[1,0,0],[0,np.cos(a),-np.sin(a)],[0,np.sin(a),np.cos(a)]],(0,y,z))
k=(I.V[:,0]<.05);sl,rz=np.polyfit(I.V[k,1]-.313,I.V[k,2],1);PT=np.degrees(np.arctan(sl));fz=body['BodyHood'].V;fz=fz[(fz[:,0]<.03)&(fz[:,1]>.40)&(fz[:,1]<.43)&(fz[:,2]>2),2].max();asym+=[('plate',plate(rz+.004,.313,PLATER,PT,-1)),('plate',plate(fz+.006,.335,PLATEF,0,1))]
new.append(tube([(.05,.386,rz-.002),(.09,.386,rz-.002)],.006,REVERSE,6,up=(0,1,0)))
for x in(.12,.30,.48,.64):
    S=slab([(-1.93,.118),(-1.915,.205),(-1.62,.150),(-1.50,.100),(-1.62,.088)],.008,CARBON,.002);new.append(S.xf([[0,0,1],[0,1,0],[1,0,0]],(x,0,0)))
new.append(tube(np.c_[np.linspace(.88,1.0,9),np.linspace(.42,.415,9),[zr(np.array([[a,.42]]))[0]-.001 for a in np.linspace(.88,1.0,9)]],.007,TAIL,6,.4,up=(0,1,0)))
# side intake ahead of the rear wheel
sd=poly([(-.665,.845),(-.80,.862),(-.852,.795),(-.815,.675),(-.735,.625),(-.70,.70)],.014);vent(['BodyRearPanelsColor1'],sd,[2,1],lambda q:(q[:,0]>.9)&(q[:,2]>-1.0),unit(np.array([-1,0,.45])),.06,mat=GRILLE)
# grooves drawn on the skin: bonnet, boot, fuel flap (baked as panel gaps)
G=[];ln=lambda P,n=1500:np.stack([np.interp(np.linspace(0,1,n),np.linspace(0,1,len(P)),np.asarray(P,float)[:,k]) for k in range(len(P[0]))],1)
def groove(M,P,ax,k,side):G.append((ln(P),ax,k,side))
def laid(P_,g):
    """Drop a drawn line onto the skin: the outermost painted texel under each of its points."""
    q,ax,k,side=g;T=P_[side(P_)];_,i=cKDTree(T[:,ax]).query(q,k=6);w=np.zeros((len(q),3));w[:,ax]=q;h=T[i][:,:,k];w[:,k]=h[np.arange(len(q)),abs(h).argmax(1)];return w
H=body['BodyHood'];groove(H,[(.392,.592),(.30,.566),(.15,.552),(0,.548)],XY,2,lambda v:v[:,2]>2);groove(H,[(1.0,.742),(1.04,.752),(1.09,.752)],XY,2,lambda v:v[:,2]>1.6)
R0=body['BodyRearPanelsColor1'];groove(R0,[(1.03,.74),(1.07,.745),(1.115,.74)],XY,2,lambda v:v[:,2]<-1.3);groove(R0,[(0,.872),(.55,.872),(.80,.885),(.93,.93)],XY,2,lambda v:v[:,2]<-1.4)
a=np.linspace(0,2*np.pi,60);groove(R0,np.c_[-1.08+.062*np.cos(a),.875+.045*np.sin(a)],[2,1],0,lambda v:v[:,0]>.95)
say('body',sum(len(m.F) for m in body.values()),'new',sum(len(m.F) for m in new))
# ---------------------------------------------------------------- wheels (axle along x, outside towards +x)
R0_,RL=.384,.288
face=lambda r:.040+.078*(np.clip(r,0,.3)/.288)**2.1   # concave face
def rim(kind):
    def f(p):
        x,r=p[:,0],np.hypot(p[:,1],p[:,2]);a=np.arctan2(p[:,2],p[:,1]);xf=face(r);rad=np.maximum(r,.02)
        def spokes(n,w0,w1,th,tw=0.,split=0.,s0=.13):
            b=a+tw*(r-.06);b=(b+np.pi/n)%(2*np.pi/n)-np.pi/n;t=np.clip((r-.06)/.21,0,1);w=w0+(w1-w0)*t
            if split:u=np.clip((r-s0)/(.27-s0),0,1);b=abs(b)-split*u**.8
            d2=np.stack([abs(b)*rad-w,abs(x-xf+th/2)-th/2],1)+.005;return np.linalg.norm(np.maximum(d2,0),axis=1)+np.minimum(d2.max(1),0)-.005
        if kind==0:s=spokes(5,.020,.0085,.024,0,.165,.10)
        elif kind==1:s=spokes(10,.0095,.0075,.022,0)
        else:s=spokes(7,.026,.011,.022,1.7,.12,.17)
        s=smax(s,r-.279,.004);hub=smax(r-.076,abs(x-.032)-.022,.008);hub=smax(hub,-(r-.032),.004);cap_=smax(r-.031,abs(x-.030)-.016,.005);d=smin(s,hub,.020)
        k=(a+np.pi/5)%(2*np.pi/5)-np.pi/5;lug=np.hypot(r*np.cos(k)-.055,r*np.sin(k));d=smax(d,-smax(lug-.0105,-(x-.030),.002),.003);d=np.minimum(d,smax(lug-.0075,abs(x-.034)-.010,.002))
        bar=np.maximum(abs(r-.270)-.0045,abs(x+.004)-.120);lipo=np.linalg.norm(np.maximum(np.stack([abs(r-.279)-.006,abs(x-.119)-.003],1),0),axis=1)-.003;return smin(np.minimum(d,cap_),smin(bar,lipo,.008),.010)
    def m(V,N):r=np.hypot(V[:,1],V[:,2]);return np.where((r>.259)&(V[:,0]<face(r)-.028),BARREL,np.where((np.hypot(r*np.cos((np.arctan2(V[:,2],V[:,1])+np.pi/5)%(2*np.pi/5)-np.pi/5)-.055,r*np.sin((np.arctan2(V[:,2],V[:,1])+np.pi/5)%(2*np.pi/5)-np.pi/5))<.0085)|(r<.030),HUB,RIM))
    return solid(f,(-.130,-.292,-.292),(.130,.292,.292),.0032,m)
def tyre(seg):
    b=.140;P=[(-.112,.276),(-.126,.284),(-.134,.297),(-.1395,.318),(-.1385,.342),(-.133,.362),(-.124,.3745),(-.112,.3805),(-.085,.3832),(-.045,.3840),(0,.3842)];P=P+[(-x,r) for x,r in P[-2::-1]];m=[SIDE if abs((P[i][0]+P[i+1][0])/2)>.121 else TREAD for i in range(len(P)-1)];T=lathe(P,seg,m,smooth=60)
    if True:T.uv=np.c_[T.uv[:,0],np.where(T.m==TREAD,T.V[:,0]/.248+.5,(np.hypot(T.V[:,1],T.V[:,2])-.276)/(.3745-.276))]
    return T
def disc(seg):return lathe([(-.034,.092),(-.034,.220),(-.022,.222),(-.022,.160),(-.012,.160),(-.012,.222),(0,.220),(0,.100),(.018,.094),(.020,.02)],seg,DISC,smooth=20)
def calf(p):
    a=np.arctan2(p[:,1],-p[:,2])-.25;r=np.hypot(p[:,1],p[:,2]);x=p[:,0]+.017;q=np.stack([a*.20,r-.193,x],1);d=box(q,(0,0,0),(.108,.050,.050),.014);d=smax(d,-np.maximum(abs(x)-.024,r-.229),.004)
    for k in(-.066,0,.066):d=smin(d,smax(np.hypot(q[:,0]-k,q[:,1]+.002)-.021,abs(x)-.055,.005),.008)
    return smax(d,-(np.maximum(abs(q[:,1]-.030)-.004,abs(abs(q[:,0])-.033)-.022)),.004)
cal=solid(calf,(-.09,-.25,-.25),(.06,.25,.25),.0034,CALIPER)
def split(M):
    """Gives every triangle one material: vertices on a border are doubled."""
    k=M.m[M.F[:,0]];key=M.F*100+k[:,None];u,i=np.unique(key,return_inverse=True);v=u//100;return Mesh.of(M.A()[v],i.reshape(-1,3),u%100)
rims=[split(rim(k)) for k in range(3)];say('wheels',[len(r.F) for r in rims],len(cal.F))
# ---------------------------------------------------------------- steering wheel and driver (bones: steering wheel, upper arm, forearm, head)
C=np.array([0,.643,.93]);U_=np.array([0,.929,.369]);U_/=np.linalg.norm(U_);Nw=np.array([0,U_[2],-U_[1]]);WR=np.stack([[1,0,0],U_,Nw],1)
def wheelf(p):
    r=np.hypot(p[:,0],p[:,1]);o=smax(r-.168,-(p[:,1]+.126),.035);g=.0135+.003*np.exp(-((abs(p[:,1]-.02)-.0)/.055)**2);ring=np.hypot(o,p[:,2]*1.06)-g
    q=p.copy();q[:,0]=abs(q[:,0]);sp=box(q,(.105,.012,-.008-0),(.062,.0165,.0045),.004);sp=smin(sp,box(q,(.036,-.085,-.010),(.013,.045,.0045),.004,[[.94,.34,0],[-.34,.94,0],[0,0,1]]),.010);hub=box(q,(0,-.002,-.012),(.066,.044,.013),.012);d=smin(ring,smin(sp,hub,.016),.010)
    for x,y,rr in((.045,.022,.0065),(.045,-.004,.0065),(.046,-.028,.009),(.018,.028,.005)):d=np.minimum(d,smax(np.hypot(q[:,0]-x,q[:,1]-y)-rr,abs(q[:,2]-.002)-.006,.002))
    return np.minimum(d,box(q,(.100,.045,-.040),(.040,.022,.0022),.002,[[.96,-.28,0],[.28,.96,0],[0,0,1]]))
def wheelm(V,N):
    r=np.hypot(V[:,0],V[:,1]);x=abs(V[:,0]);b=np.zeros(len(V),bool)
    for a,y,rr in((.045,.022,.0068),(.045,-.004,.0068),(.018,.028,.0053)):b|=(np.hypot(x-a,V[:,1]-y)<rr)&(V[:,2]>.003)
    o=smax(r-.168,-(V[:,1]+.126),.035);return np.where(b,LEDS,np.where((np.hypot(x-.046,V[:,1]+.028)<.0095)&(V[:,2]>.003)|(V[:,2]<-.028),METAL,np.where(abs(o)<.019,np.where((x<.012)&(V[:,1]>.1),LEATHER,GRIP),CARBON)))
wheel=split(solid(wheelf,(-.19,-.15,-.05),(.19,.19,.02),.0026,wheelm));wheel.b[:,0]=1;wheel=wheel.xf(WR,C)
S_=np.array([.182,.690,.375]);O_=C+U_*.018+np.array([.1665,0,0]);loc=lambda r,a,n:O_+np.array([r,0,0])+U_*a+Nw*n;H_=loc(.036,-.024,.082);L1,L2=.268,.262
def elbow(S,H,pole=np.array([.62,-.78,.05])):
    d=H-S;l=np.linalg.norm(d);e=d/l;l=min(l,(L1+L2)*.998);a=(L1*L1-L2*L2+l*l)/2/l;h=np.sqrt(max(L1*L1-a*a,0));n=pole-e*(pole@e);return S+e*a+n/np.linalg.norm(n)*h
E_=elbow(S_,H_);say('arm reach',np.linalg.norm(H_-S_),'elbow',E_)
def handf(p):
    d=box(p,loc(.026,-.004,.026),(.014,.036,.022),.013,np.stack([[1,0,0],U_,Nw],1))
    for i,a in enumerate((-.037,-.0125,.0125,.036)):
        w=.0105-.0012*(i==0);q=[loc(.036,a,.018),loc(.030,a*1.02,-.016),loc(.004,a*1.02,-.029),loc(-.021,a,-.018),loc(-.026,a,.000)]
        for j in range(4):d=smin(d,cap(p,q[j],q[j+1],w+.0008*(j==0),w-.0008*(j==3)),.004)
    t=[loc(.022,.026,.034),loc(-.002,.047,.030),loc(-.022,.050,.017)];d=smin(d,smin(cap(p,t[0],t[1],.0125,.0115),cap(p,t[1],t[2],.0113,.0095),.004),.008)
    return smin(d,cap(p,loc(.028,-.010,.036),H_,.024,.0285),.016)
fold=lambda t,s:.0022*np.sin(t*150+3*np.sin(s*17))*np.exp(-((t-L1)/.055)**2)+.0012*np.sin(t*70+4*np.sin(s*9))
def armf(p):
    a=np.clip((p-S_)@unit(E_-S_),0,L1);b=np.clip((p-E_)@unit(H_-E_),0,L2);u=cap(p,S_,E_,.060,.043);l=cap(p,E_,E_+(H_-E_)*.97,.043,.0315);d=smin(u,l,.025)
    d=smin(d,ell(p,S_+np.array([-.012,.004,0]),(.074,.066,.070)),.03);return d-fold(np.where(l<u,L1+b,a),p[:,0]*2+p[:,1])
arm=solid(armf,(.06,.38,.27),(.36,.80,.95),.0042,SUIT);hand=solid(lambda p:np.minimum(handf(p),1e9),(.10,.50,.78),(.26,.74,1.0),.0026,GLOVE)
def bones(M):
    a=(M.V-S_)@unit(E_-S_)/L1;b=(M.V-E_)@unit(H_-E_)/L2;du=cap(M.V,S_,E_,0);dl=cap(M.V,E_,H_,0);t=np.where(du<dl,np.clip(a,0,1),1+np.clip(b,0,1));w=1/(1+np.exp(-(t-1)*16));M.b[:,1]=1-w;M.b[:,2]=w;return M
arm=bones(arm);hand.b[:,0]=1
def suitf(p):
    q=p.copy();q[:,0]=abs(q[:,0]);d=ell(p,(0,.60,.405),(.170,.155,.112));d=smin(d,ell(p,(0,.43,.50),(.145,.14,.105)),.07);d=smin(d,ell(p,(0,.275,.605),(.165,.115,.125)),.07);d=smin(d,cap(q,(.0,.735,.335),(.150,.700,.370),.062,.062),.05);d=smin(d,cap(p,(0,.72,.335),(0,.815,.335),.062,.058),.03)
    d=smin(d,cap(q,(.085,.255,.66),(.150,.405,1.01),.082,.060),.05);d=smin(d,cap(q,(.150,.405,1.01),(.115,.205,1.36),.058,.043),.03);d=smin(d,smin(cap(q,(.115,.19,1.37),(.112,.175,1.49),.043,.034),cap(q,(.115,.19,1.36),(.112,.27,1.42),.040,.030),.02),.02)
    d-=.0022*np.sin(q[:,1]*55+3*np.sin(q[:,0]*23))*np.sin(q[:,2]*31+q[:,1]*20)
    belt=np.minimum(abs(q[:,0]-.075-.05*np.clip(.62-q[:,1],0,.4))-.022,np.where((q[:,1]<.36)&(q[:,1]>.31),-.01,1));return d-.0045*np.clip(-belt/.002,0,1)*(p[:,2]>.35)*(q[:,1]>.30)
def suitm(V,N):x=abs(V[:,0]);return np.where(V[:,2]>1.33,GLOVE,SUIT)
suit=split(solid(suitf,(-.27,.10,.24),(.27,.86,1.54),.0068,suitm))
HC=np.array([0,.925,.365])
def helm(p):
    q=p-HC;d=ell(q,(0,0,0),(.122,.136,.147));d=smin(d,ell(q,(0,-.055,.040),(.106,.080,.112)),.035);d=smax(d,-(q[:,1]+.118),.02);el=np.degrees(np.arctan2(q[:,1]-.002,np.hypot(q[:,0],q[:,2])));az=np.degrees(np.arctan2(abs(q[:,0]),q[:,2]));v=np.maximum(abs(el-3)-19,(az-76)*.8);d+=.0035*np.clip(-v/1.2,0,1)
    d-=.006*np.clip(1-abs(abs(q[:,0])-.045)/.012,0,1)*(q[:,1]>.05)*np.clip((.04-q[:,2])*20,0,1);return np.minimum(d,smax(cap(p,HC+[0,-.10,-.01],(0,.79,.335),.075,.080),-(q[:,1]+.2),.01))
def vis(V):q=V-HC;el=np.degrees(np.arctan2(q[:,1]-.002,np.hypot(q[:,0],q[:,2])));az=np.degrees(np.arctan2(abs(q[:,0]),q[:,2]));return np.maximum(abs(el-3)-18.4,(az-76)*.8)*.0024
o,i,_=trim(solid(helm,(-.15,.74,.19),(.15,1.08,.54),.0036,HELMET),vis,fine=.003,band=.004);c,n,_=trim(o,lambda V:V[:,1]-HC[1]+.115,fine=9);helmet=join([i.mat(VISOR),c,n.mat(SUIT)]);helmet.b[:,3]=np.clip((helmet.V[:,1]-.80)/.03,0,1)
# instrument display inside the binnacle, and air vents
bz=body.pop('InteriorSteeringDash');body['binnacle']=bz;q=bz.V[bz.V[:,2]<1.30];say('binnacle near face',q.min(0).round(3),q.max(0).round(3))
d=slab([(.150,.040),(.138,.048),(-.138,.048),(-.150,.040),(-.150,-.040),(-.138,-.048),(.138,-.048),(.150,-.040)],.012,PLASTIC,.003);k=d.N[:,2]>.9;d.m=np.where(k,DISPLAY,PLASTIC);d.uv=np.c_[d.V[:,0]/.30+.5,.5-d.V[:,1]/.096];a=np.radians(16)
asym.append(('plate',d.xf([[-1,0,0],[0,1,0],[0,0,-1]]).xf([[1,0,0],[0,np.cos(a),np.sin(a)],[0,-np.sin(a),np.cos(a)]],(0,.754,1.212))))
cabin=[wheel,suit,helmet];arms=[arm,hand];say('driver',[len(m.F) for m in cabin+arms])
# ---------------------------------------------------------------- reduce, unwrap, bake, pack
import meshoptimizer as mo,xatlas,numba as nb;from PIL import Image;from embreex import rtcore_scene as rs;from embreex.mesh_construction import TriangleMesh
import ctypes as ct;pf,pu,sz=ct.POINTER(ct.c_float),ct.POINTER(ct.c_uint),ct.c_size_t;SW=mo.simplifier.lib.meshopt_simplifyWithAttributes;SW.argtypes=[pu,pu,sz,pf,sz,sz,pf,sz,pf,sz,ct.POINTER(ct.c_ubyte),sz,ct.c_float,ct.c_uint,pf];SW.restype=sz
def weld(M):
    A=np.c_[np.round(M.V,5),np.round(M.N,2),np.round(M.uv,4),np.round(M.b,2),M.m];_,i,j=np.unique(A,axis=0,return_index=True,return_inverse=True);F=j.reshape(-1)[M.F];F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])];return Mesh.of(M.A()[i],F,M.m[i])
def reduce(M,tris,wn=.35,wu=0.,err=.02,lock=True):
    if tris>=len(M.F):return M
    a=np.c_[M.N,M.uv,M.b[:,:4]].astype(np.float32);w=np.array([wn]*3+[wu]*2+[.2]*4,np.float32);L=(abs(M.V[:,0])<1e-5).astype(np.uint8) if lock else np.zeros(len(M.V),np.uint8);I=M.F.astype(np.uint32).ravel();o=np.zeros_like(I)
    k=mo.simplify_with_attributes(o,I,M.V.astype(np.float32),a,w,vertex_lock=L,target_index_count=int(tris)*3,target_error=err)
    return M.pick(slice(None)) if k==0 else Mesh.of(M.A(),o[:k].reshape(-1,3).astype(np.int64),M.m).pick(slice(None))
half=join(list(body.values())+new);kf=half.m[half.F[:,0]];isp=(kf==PAINT)|(kf==DARK);isg=kf>=50
grp={'paint':reduce(weld(half.pick(isp)),33000),'trim':reduce(weld(half.pick(~isp&~isg)),36000),'glass':reduce(weld(half.pick(isg)),4200)}
wip=[reduce(weld(m),2600 if len(m.F)>5000 else 400,lock=False,err=.05) for n,m in asym if n!='plate'];plates=[m for n,m in asym if n=='plate'];extra=join(wip+plates)
cab={'wheel':reduce(weld(wheel.pick(wheel.V[wheel.F].mean(1)[:,0]>0)),4200),'suit':reduce(weld(suit.pick(suit.V[suit.F].mean(1)[:,0]>0)),4500),'helmet':reduce(weld(helmet.pick(helmet.V[helmet.F].mean(1)[:,0]>0)),3000),'arm':reduce(weld(arm),2600,lock=False),'hand':reduce(weld(hand),4400,lock=False)};cabh=join(list(cab.values()))
rim0=[reduce(weld(r),7600,lock=False,err=.05) for r in rims];cal0=reduce(weld(cal),1500,lock=False,err=.05)
W0=lambda k:join([rim0[k],cal0,tyre(72),disc(48)]);say('reduced',{k:len(v.F) for k,v in grp.items()},len(cabh.F),[len(r.F) for r in rim0])
# one texture layout for everything that does not move
names=list(grp);P=[];N_=[];F_=[];sc=[]
allm=join([grp[k] for k in names]);k=allm.m[allm.F[:,0]];ext=(k<2)|(k>=50);cx=allm.V[allm.F].mean(1)
at=xatlas.Atlas();parts=[ext,~ext]
for q,s in zip(parts,(1.,.42)):M=allm.pick(q);P.append(M);at.add_mesh((M.V*s).astype(np.float32),M.F.astype(np.uint32),M.N.astype(np.float32))
co=xatlas.ChartOptions();co.max_iterations=2;co.normal_deviation_weight=1.6;po=xatlas.PackOptions();po.resolution=2048;po.padding=3;po.bilinear=True;po.create_image=False;at.generate(co,po);say('atlas',at.width,at.height,at.atlas_count,round(float(at.utilization),2),at.chart_count)
Q=[]
for M,i in zip(P,range(2)):vm,ix,uv=at[i];A=M.A()[vm];A[:,6:8]=uv;Q.append(Mesh.of(A,ix.astype(np.int64),M.m[vm]))
stat=join(Q);k=stat.m[stat.F[:,0]];TEX=2048
@nb.njit(cache=True)
def raster(uv,F,n):
    I=np.full((n,n),-1,np.int32);B=np.zeros((n,n,2),np.float32);D=np.full((n,n),1e9,np.float32)
    for t in range(len(F)):
        a,b,c=uv[F[t,0]]*n-.5,uv[F[t,1]]*n-.5,uv[F[t,2]]*n-.5;d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(d)<1e-9:continue
        for y in range(max(0,int(min(a[1],b[1],c[1]))-1),min(n,int(max(a[1],b[1],c[1]))+3)):
            for x in range(max(0,int(min(a[0],b[0],c[0]))-1),min(n,int(max(a[0],b[0],c[0]))+3)):
                u=((x-a[0])*(c[1]-a[1])-(c[0]-a[0])*(y-a[1]))/d;v=((b[0]-a[0])*(y-a[1])-(x-a[0])*(b[1]-a[1]))/d;w=1-u-v
                cu,cv=min(max(u,0.),1.),min(max(v,0.),1.);s=cu+cv
                if s>1:cu/=s;cv/=s
                px=a[0]+(b[0]-a[0])*cu+(c[0]-a[0])*cv-x;py=a[1]+(b[1]-a[1])*cu+(c[1]-a[1])*cv-y;e=px*px+py*py
                if e<D[y,x] and e<1.6:D[y,x]=e;I[y,x]=t;B[y,x,0]=cu;B[y,x,1]=cv
    return I,B
def texels(n):
    I,B=raster(stat.uv.astype(np.float64),stat.F,n);y,x=np.where(I>=0);t=I[y,x];b=B[y,x].astype(float);w=np.c_[1-b.sum(1),b];f=stat.F[t];return y,x,np.einsum('ij,ijk->ik',w,stat.V[f]),unit(np.einsum('ij,ijk->ik',w,stat.N[f])),t
mir=lambda M:join([M,M.mirror()]);PX=[(.9755,1.4857),(-.9767,1.4857),(.9755,-1.314),(-.9767,-1.314)];w1=join([reduce(rim0[0],2500,lock=False,err=.1),cal0,tyre(48),disc(32)]);whl=join([(w1 if x>0 else w1.mirror()).move((x,.384,z)) for x,z in PX])
scene=join([mir(stat.pick(k<50)),extra,mir(cabh),whl]);g=np.array([[-9,0,-9],[9,0,-9],[9,0,9],[-9,0,9]],float)
def tracer(M,ground=True):
    T=M.V[M.F];T=np.vstack([T,g[[[0,2,1],[0,3,2]]]]) if ground else T;s=rs.EmbreeScene();TriangleMesh(s,T.astype(np.float32));return s
rng=np.random.default_rng(1)
def occl(sc,P,N,rays,fall=.35,off=.0012):
    """Share of the sky a point sees; things further away than `fall` count less."""
    o=np.zeros(len(P));u=unit(np.cross(N,np.where(abs(N[:,1:2])<.9,[[0,1.,0]],[[1.,0,0]])));v=np.cross(N,u);r0=rng.random((len(P),2));O=(P+N*off).astype(np.float32)
    for i in range(rays):
        a=((i+.5)/rays+r0[:,0])%1;b=(i*.6180339887+r0[:,1])%1*2*np.pi;s=np.sqrt(a);D=u*(s*np.cos(b))[:,None]+v*(s*np.sin(b))[:,None]+N*np.sqrt(1-a)[:,None]
        t=sc.run(O,D.astype(np.float32),query='DISTANCE');t=np.where(t>50,1e9,t);o+=1/(1+(t/fall)**2) if fall else (t<50)
    return 1-o/rays
sct=tracer(scene);n=1024;y,x,Pp,Nn,t=texels(n);A=occl(sct,Pp,Nn,56);from scipy import ndimage as ndi
im=np.zeros((n,n));wt=np.zeros((n,n));im[y,x]=A;wt[y,x]=1;f=lambda a,s:ndi.gaussian_filter(a,s);im=np.where(wt>0,f(im,.8)/np.maximum(f(wt,.8),1e-3),0)
def fill(im,wt):i=ndi.distance_transform_edt(wt==0,return_distances=False,return_indices=True);return im[i[0],i[1]]
AO=np.asarray(Image.fromarray(np.float32(fill(im,wt))).resize((TEX,TEX),Image.BICUBIC));say('shading',len(y),A.mean())
# panel gaps: distance to the nearest open edge of a painted or glazed panel, or to a drawn groove
S0=[]
for nme,M in body.items():
    kk=M.m[M.F[:,0]];
    if not np.isin(kk,(PAINT,DARK,GLASS)).any():continue
    M=M.pick(np.isin(kk,(PAINT,DARK,GLASS)));_,j=np.unique(np.round(M.V,5),axis=0,return_inverse=True);j=j.reshape(-1);E=np.vstack([M.F[:,[0,1]],M.F[:,[1,2]],M.F[:,[2,0]]]);J=np.sort(j[E],1);_,i,c=np.unique(J,axis=0,return_index=True,return_counts=True);E=E[i[c==1]];a,b=M.V[E[:,0]],M.V[E[:,1]];q=~((abs(a[:,0])<1e-4)&(abs(b[:,0])<1e-4));a,b=a[q],b[q]
    for s in np.linspace(0,1,9)[:-1]:S0.append(a+(b-a)*s)
S0=np.vstack(S0);cu=np.vstack(CUTS);S0=S0[cKDTree(cu).query(S0)[0]>.006];y,x,Pp,Nn,t=texels(TEX);d=np.minimum(cKDTree(S0).query(Pp,distance_upper_bound=.03)[0],cKDTree(np.vstack([laid(Pp[k[t]==PAINT],g) for g in G])).query(Pp,distance_upper_bound=.03)[0]);kt=k[t];d=np.where((kt<2)|(kt==GLASS),np.minimum(d,.024),.024)
im=np.ones((TEX,TEX));wt=np.zeros((TEX,TEX));im[y,x]=d/.024;wt[y,x]=1;SE=fill(im,wt);os.makedirs(OUT,exist_ok=True)
Image.fromarray(np.uint8(np.clip(np.stack([AO,np.sqrt(np.clip(SE,0,1)),AO],2)*255+.5,0,255))).save(OUT+'/car_bake.webp',quality=88,method=6);say('gaps',os.path.getsize(OUT+'/car_bake.webp')//1024,'KB')
# light on the road under and round the car
gx,gz=np.meshgrid(np.linspace(-1.7,1.7,96),np.linspace(-3.0,3.4,180));q=np.c_[gx.ravel(),0*gx.ravel()+.004,gz.ravel()];sh=1-occl(tracer(scene,False),q,np.tile([0,1.,0],(len(q),1)),160,fall=0).reshape(gx.shape);Image.fromarray(np.uint8(np.clip(f(sh,.7)*255,0,255))).save(OUT+'/car_shadow.webp',quality=90,method=6)
# spinning rims: how much of the circle the spokes cover at each radius
sweep=[]
for r_ in rim0:
    s=tracer(r_,False);R=np.linspace(.03,.285,20);a=np.linspace(0,2*np.pi,360,endpoint=False);q=np.stack([np.full((20,360),.3),R[:,None]*np.cos(a),R[:,None]*np.sin(a)],-1).reshape(-1,3).astype(np.float32);t=s.run(q,np.tile(np.float32([-1,0,0]),(len(q),1)),query='DISTANCE').reshape(20,360);sweep.append([round(float(v),3) for v in (.3-t>face(R)[:,None]-.045).mean(1)])
# ---- pack
def vao(M,sc,rays=40,fall=.2):return occl(sc,M.V,M.N,rays,fall,off=.002)
cao=vao(cabh,sct,48,.25);out=[];tot={}
def b64(v):
    """Whole numbers as variable-length bytes (small steps take one byte), written as base64."""
    v=np.asarray(v,np.int64).ravel();z=np.where(v>=0,v*2,-v*2-1);B=np.zeros((len(z),4),np.uint8);u=np.zeros((len(z),4),bool);u[:,0]=True;r=z.copy()
    for i in range(4):B[:,i]=(r&127)|(128*(r>127));r>>=7;
    for i in range(1,4):u[:,i]=z>=(1<<(7*i))
    return base64.b64encode(B[u].tobytes()).decode()
def put(g_,lod,mirror,M,ao,q=.0002,atlas=0):
    n0=len(M.F);F=M.F;kk=M.m[F[:,0]];o=np.argsort(kk,kind='stable');F=F[o];kk=kk[o];Z_=[]
    for m in np.unique(kk):
        f0=F[kk==m];u,i=np.unique(f0,return_inverse=True);I=np.zeros(f0.size,np.uint32);mo.optimize_vertex_cache(I,i.reshape(-1).astype(np.uint32),f0.size,len(u));Z_.append(u[I].reshape(-1,3))
    F=np.vstack(Z_);fl=F.ravel();u,i0=np.unique(fl,return_index=True);od=u[np.argsort(i0)];rk=np.zeros(len(M.V),np.int64);rk[od]=np.arange(len(od));I=rk[fl];hw=np.maximum.accumulate(np.r_[-1,I[:-1]])+1;V=np.round(M.V[od]/q).astype(int);nn=M.N[od];p=nn/abs(nn).sum(1,keepdims=True);w=np.where(p[:,2:3]<0,(1-abs(p[:,[1,0]]))*np.where(p[:,:2]>=0,1,-1),p[:,:2]);oc=np.round(w*2047).astype(int);D=lambda a:np.diff(a,axis=0,prepend=0*a[:1])
    mm=M.m[od];ch=np.r_[0,np.where(np.diff(mm))[0]+1,len(mm)];r=dict(name=g_,lod=lod,mirror=int(mirror),atlas=atlas,scale=dict(pos=q,nor=1/2047,uv=1/8192,ao=1/255),n=len(od),mats=[[int(mm[a]),int(b-a)] for a,b in zip(ch[:-1],ch[1:])],pos=b64(D(V)),nor=b64(D(oc)),uv=b64(D(np.round(M.uv[od]*8192).astype(int))),ao=b64(D(np.round(np.clip(ao[od],0,1)*255).astype(int))),idx=b64(hw-I))
    if M.b.any():r['bone']=b64(D(np.round(M.b[od]*255).astype(int)))
    out.append(r);tot[lod]=tot.get(lod,0)+n0*(2 if mirror else 1)*(4 if g_[:5]=='wheel' and g_!='wheel1' and g_!='wheel2' else 0 if g_[:5]=='wheel' else 1)
def plain(M):
    """For the far model: no texture layout, shading kept per vertex, corners softened so it can be reduced much further."""
    a=AO[np.clip((M.uv[:,1]*TEX).astype(int),0,TEX-1),np.clip((M.uv[:,0]*TEX).astype(int),0,TEX-1)];_,i,j=np.unique(np.c_[np.round(M.V,4),M.m],axis=0,return_index=True,return_inverse=True);j=j.reshape(-1);n=np.zeros((len(i),3));c=np.zeros(len(i));s=c.copy();np.add.at(n,j,M.N);np.add.at(s,j,a);np.add.at(c,j,1);F=j[M.F];F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])];return Mesh(M.V[i],n,F,M.m[i]),s/c
one=lambda M:np.ones(len(M.V));gk={'paint':k<2,'trim':(k>=2)&(k<50),'glass':k>=50};L0={g_:stat.pick(q) for g_,q in gk.items()}
for g_,M in L0.items():put(g_,0,1,M,one(M),atlas=1)
ex=extra.pick(slice(None));exa=vao(ex,sct);put('extra',0,0,ex,exa);put('cabin',0,1,cabh,cao,.0001)
lit=lambda M,sc:vao(M,sc,48,.12)
for r in range(3):M=W0(r);put('wheel%d'%r,0,0,M,lit(M,tracer(M,False)),.0001)
for lod,(a,b,c,e,w,rw,ts,ds) in enumerate(((8000,8500,1200,300,3600,1300,28,20),(1100,650,200,60,0,170,14,0)),1):
    for g_,q in(('paint',a),('trim',b),('glass',c)):
        if lod==1:M=reduce(L0[g_],q,.35,1.2,err=.2);put(g_,1,1,M,one(M),.0004,1)
        else:M,a_=plain(L0[g_]);M.b[:,0]=a_;M=reduce(M,q,.12,err=.4);a_=M.b[:,0].copy();M.b[:]=0;put(g_,2,1,M,a_,.0008)
    M=reduce(extra,e+len(plates[0].F)*2,lock=False,err=.5) if lod==1 else join(plates);put('extra',lod,0,M,vao(M,sct),.0004)
    if w:M=reduce(cabh,w,.3,err=.2);put('cabin',lod,1,M,vao(M,sct,48,.25),.0002)
    for r in range(3):M=join([reduce(weld(rims[r]),rw,.25,lock=False,err=.6),reduce(cal0,180 if lod==1 else 40,lock=False,err=.6),tyre(ts)]+([disc(ds)] if ds else []));put('wheel%d'%r,lod,0,M,lit(M,tracer(M,False)),.0002)
shd=join([L0['paint'],L0['trim'].pick(np.isin(L0['trim'].m[L0['trim'].F[:,0]],(PLASTIC,CARBON,GRILLE))),L0['glass'].pick(L0['glass'].m[L0['glass'].F[:,0]]==GLASS)]);M=reduce(Mesh(shd.V,shd.N,shd.F),2600,0.,err=.5);put('shadow',0,1,M,one(M),.0004)
info=dict(info=1,sweep=sweep,shoulder=[float(v) for v in S_],elbow=[float(v) for v in E_],wrist=[float(v) for v in H_],wheel=[float(v) for v in C],arm=[L1,L2],head=[float(v) for v in HC])
open(OUT+'/car.json','w').write('[\n'+',\n'.join(json.dumps(r,separators=(',',':')) for r in[info]+out)+'\n]\n');say('triangles per car',tot,'car.json',os.path.getsize(OUT+'/car.json')//1024,'KB')
