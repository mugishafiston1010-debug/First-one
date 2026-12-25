"""Bakes the people of js/street_people.js from MakeHuman's CC0 assets (base mesh, body targets, clothes, skins).
Run: python3 tools/build_street.py <makehuman checkout> <makehuman-data npm package> <work dir>, then node tools/build_street.mjs <work dir>"""
import numpy as np, json, os, sys
from PIL import Image
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import connected_components
from scipy import ndimage as ndi
MH,MD,OUT=sys.argv[1:4]; D=MH+'/makehuman/data/'; C=MD+'/public/data/proxies/'
HERE=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets')

# ------------------------------------------------------------------ base mesh
V0=[];VT=[];groups={};g=None
for l in open(D+'3dobjs/base.obj'):
    p=l.split()
    if not p: continue
    if p[0]=='v': V0.append([float(a) for a in p[1:4]])
    elif p[0]=='vt': VT.append([float(a) for a in p[1:3]])
    elif p[0]=='g': g=p[1]
    elif p[0]=='f':
        q=[a.split('/') for a in p[1:]]; groups.setdefault(g,[]).append([[int(a[0])-1 for a in q],[int(a[1])-1 if len(a)>1 and a[1] else 0 for a in q]])
V0=np.array(V0);VT=np.array(VT);NV=len(V0)
def tri(fs):
    a=[];b=[]
    for f,t in fs:
        for k in range(1,len(f)-1): a.append([f[0],f[k],f[k+1]]); b.append([t[0],t[k],t[k+1]])
    return np.array(a),np.array(b)
def target(n,w=1.):
    d=np.zeros((NV,3))
    for l in open(D+'targets/'+n+'.target'):
        if l[0]=='#': continue
        p=l.split()
        if len(p)==4: d[int(p[0])]=[float(a) for a in p[1:]]
    return d*w
def body(sex,age='young',extra=()):
    u=f'{sex}-{age}-averagemuscle-averageweight'
    v=V0+target(f'macrodetails/african-{sex}-{age}')+target('macrodetails/universal-'+u)
    for n,w in extra: v=v+target(n,w)
    v=v*.1; J={k[6:]:v[np.unique(np.concatenate([f[0] for f in fs]))].mean(0) for k,fs in groups.items() if k.startswith('joint-')}
    y=J['ground'][1]; v[:,1]-=y; 
    for k in J: J[k]=J[k]-[0,y,0]
    return v,J
# ------------------------------------------------------------------ skeleton: 16 bones
B=['pelvis','spine','chest','head','armL','foreL','handL','armR','foreR','handR','thighL','shinL','footL','thighR','shinR','footR']
def bone(n):
    s=n[-1] if n[-2:] in('.L','.R') else ''; b=n[:-2] if s else n; t=lambda k:B.index(k+s)
    if b in('root','pelvis') : return 0
    if b in('spine05','spine04'): return 1 if b=='spine04' else 0
    if b=='spine03': return 1
    if b in('spine02','spine01','breast','clavicle'): return 2
    if b=='shoulder01': return 2
    if b=='neck01': return 2
    if b.startswith('upperarm'): return t('arm')
    if b.startswith('lowerarm'): return t('fore')
    if b=='wrist' or b.startswith('metacarpal') or b.startswith('finger'): return t('hand')
    if b.startswith('upperleg'): return t('thigh')
    if b.startswith('lowerleg'): return t('shin')
    if b.startswith('foot') or b.startswith('toe'): return t('foot')
    return 3
WT=np.zeros((NV,16))
for n,l in json.load(open(D+'rigs/default_weights.mhw'))['weights'].items():
    a=np.array(l); np.add.at(WT,(a[:,0].astype(int),bone(n)),a[:,1])
WT[:,2]+=WT.sum(1)==0
def joints(J):
    j=[J['pelvis'],J['spine-3'],J['spine-2'],J['neck']]
    for s in 'lr': j+=[J[s+'-shoulder'],J[s+'-elbow'],J[s+'-hand']]
    for s in 'lr': j+=[J[s+'-upper-leg'],J[s+'-knee'],J[s+'-ankle']]
    return np.array(j)
# ------------------------------------------------------------------ garments
class M:  # mesh: positions, uv, triangles, region per triangle, weights
    def __init__(s,p,t,uv,tuv,reg,w,det=0): s.p=p;s.t=t;s.uv=uv;s.tuv=tuv;s.r=np.full(len(t),reg) if np.isscalar(reg) else reg;s.w=w;s.det=det
def cloth(name,v,scale,det,push=0.):
    d=json.load(open(C+name)); ref=np.array(d['ref_vIdxs']);w=np.array(d['weights']);o=np.array(d['offsets'])*.1*scale
    p=(v[ref]*w[:,:,None]).sum(1)+o; wt=(WT[ref]*np.clip(w,0,1)[:,:,None]).sum(1); wt/=np.maximum(wt.sum(1,keepdims=True),1e-9)
    f=d['faces'];i=0;T=[];U=[]
    while i<len(f):
        ty=f[i];i+=1;q=4 if ty&1 else 3;a=f[i:i+q];i+=q;i+=1 if ty&2 else 0;b=a
        if ty&4: i+=1
        if ty&8: b=f[i:i+q];i+=q
        if ty&16: i+=1
        if ty&32: i+=q
        if ty&64: i+=1
        if ty&128: i+=q
        for k in range(1,q-1): T.append([a[0],a[k],a[k+1]]);U.append([b[0],b[k],b[k+1]])
    T=np.array(T);uv=np.array(d['uvs'][0]).reshape(-1,2)
    m=M(p,T,uv,np.array(U),0,wt,det); return m
def normals(p,t):
    n=np.zeros_like(p);fn=np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]])
    for k in range(3): np.add.at(n,t[:,k],fn)
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)
def islands(m):
    e=np.concatenate([m.t[:,[0,1]],m.t[:,[1,2]]]); n=len(m.p); _,l=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(n,n)),False); return l
def smooth(p,t,it=4,k=.5,keep=None):
    n=len(p);e=np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]);A=coo_matrix((np.ones(len(e)*2),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),(n,n)).tocsr();A.data[:]=1;L=diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
    for _ in range(it): q=p+(L@p-p)*k; p=q if keep is None else np.where(keep[:,None],p,q)
    return p
def hits(o,d,tp,L): # does the segment o + d*(0..L) cross any triangle
    a,b,c=tp[:,0],tp[:,1],tp[:,2];e1=b-a;e2=c-a;out=np.zeros(len(o),bool);cen=tp.mean(1);kd=cKDTree(cen)
    for i,(O,Dv) in enumerate(zip(o,d)):
        j=kd.query_ball_point(O+Dv*L*.5,L*.5+.05)
        if not j: continue
        j=np.array(j);h=np.cross(Dv,e2[j]);q=(e1[j]*h).sum(1);ok=np.abs(q)>1e-12;f=np.where(ok,1/np.where(ok,q,1),0);s=O-a[j];u=f*(s*h).sum(1);k=np.cross(s,e1[j]);w=f*(k*Dv).sum(1);t=f*(e2[j]*k).sum(1)
        out[i]=(ok&(u>=0)&(w>=0)&(u+w<=1)&(t>0)&(t<L)).any()
    return out
BT,BU=tri(groups['body'])
def near(q,cover,far,rim): # points close to a garment and away from its hems: never seen, so remove them before they poke through
    h=np.zeros(len(q),bool)
    for m in cover:
        t=m.t;e=np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),1);u,c=np.unique(e,axis=0,return_counts=True);b=np.unique(u[c==1]);ix=np.unique(t);d,i=cKDTree(m.p[ix]).query(q)
        r=cKDTree(m.p[b]).query(m.p[ix])[0] if len(b) else np.full(len(ix),9.);h|=(d<far)&(r[i]>rim)
    return h
def grow(m,d): n=smooth(normals(m.p,m.t),m.t,3,.6);m.p=m.p+n*d;return m
def skin(v,cover,ymax=None,hide=None,far=.05):
    n=normals(v,BT);tp=np.concatenate([m.p[m.t] for m in cover]);use=np.unique(BT);h=np.zeros(NV,bool);h[use]=hits(v[use]-n[use]*.004,n[use],tp,far)|near(v[use],cover,.022,.030)
    if hide is not None: h|=hide(v)
    k=~h[BT].all(1)
    if ymax is not None: k&=(v[BT][:,:,1].mean(1)<ymax)
    return M(v,BT[k],VT,BU[k],0,WT)
def head(v,J):
    k=(v[BT][:,:,1].mean(1)>J['neck'][1]-.045)&(np.abs(v[BT][:,:,0].mean(1))<.11)&(np.linalg.norm((v[BT].mean(1)-(J['head']+[0,.02,.0]))*[1,.8,1],axis=1)<.17)
    # the inside of the mouth is never seen
    c=v[BT].mean(1);mo=(np.abs(c-J['mouth'])<[.028,.02,.03]).all(1)&(c[:,2]<J['mouth'][2]+.012)
    return M(v,BT[k&~mo],VT,BU[k&~mo],0,WT)
# ------------------------------------------------------------------ textures: cloth detail (brightness, normal x, y) and faces relative to the skin tone
im=lambda n,s=512:np.asarray(Image.open(C+n).convert('RGB').resize((s,s),Image.LANCZOS)).astype(float)/255
def detail(d,ao,nm,flat):
    L=d.mean(2);m=ndi.gaussian_filter(L,24)/1; r=np.clip(L/np.maximum(m,.02),.4,1.6)**flat*.5
    if nm is None: gy,gx=np.gradient(ndi.gaussian_filter(L,1.2));nm=np.stack([.5-gx*6,.5+gy*6],2)
    return np.stack([np.clip(r,0,1),np.clip(nm[:,:,0],0,1),np.clip(nm[:,:,1],0,1)],2)
cs='clothes/%s/textures/%s_%s.png'; tx=lambda n,k:im(cs%(n,n,k))
TILE={'casual':(0,0),'jacket':(1,0),'blouse':(0,1),'suit':(1,1)}
def region(u): # texture coordinates of the masks below, v measured down
    return u*[1,-1]+[0,1]
a=np.zeros((1024,1024,3))
d3=tx('male_casualsuit03','diffuse'); q=detail(d3,None,tx('male_casualsuit03','normal'),.9); # striped shirt: keep only its folds
yy,xx=np.mgrid[0:512,0:512]; jeans=(yy<300)&(xx>25)&(xx<400); jeans[xx>395]=False
q[~jeans]=np.dstack([np.full((512,512),.5),q[:,:,1],q[:,:,2]])[~jeans]; blk=d3.sum(2)<.02; q[blk&(tx('male_casualsuit03','normal').sum(2)<.05)]=.5; a[0:512,0:512]=q
d5=tx('male_casualsuit05','diffuse');n5=tx('male_casualsuit05','normal');q=detail(d5,None,n5,.6);q[(n5[:,:,2]<.4)]=.5;q[:,:,0]=np.where(d5.sum(2)<.05,.5,q[:,:,0]);a[0:512,512:]=q
d1=tx('female_elegantsuit01','diffuse');q=detail(d1,None,tx('female_elegantsuit01','normal'),.0);a[512:,0:512]=q
ds=tx('male_elegantsuit01','diffuse');q=detail(ds,None,None,.7);a[512:,512:]=q
Image.fromarray((np.clip(a,0,1)*255).round().astype(np.uint8)).save(HERE+'/street_cloth.webp',quality=72,method=6)
SK={}
for s in('male','female'):
    t=np.asarray(Image.open(f'{MD}/public/data/skins/young_african_{s}/textures/young_darkskinned_{s}_diffuse.png').convert('RGB')).astype(float)/255; SK[s]=t
HX,HY=(320,512),(92,436) # head part of the 512 px skin
f=[]
for s in('male','female'):
    t=SK[s]; c=t[250:275,395:420].reshape(-1,3).mean(0) if 0 else np.median(t[180:220,100:260].reshape(-1,3),0); r=np.clip((t**2.2)/(c**2.2)*.5,0,1)**(1/2.2); f.append(r[HY[0]:HY[1],HX[0]:HX[1]])
F=np.concatenate(f,1); Image.fromarray((F*255).round().astype(np.uint8)).save(HERE+'/street_face.webp',quality=84,method=6)
def tint(uv,sex): # brightness of the skin texture at a vertex, 0.5 = plain skin
    t=SK[sex];c=np.median(t[180:220,100:260].reshape(-1,3),0);x=np.clip((uv[:,0]*512).astype(int),0,511);y=np.clip(((1-uv[:,1])*512).astype(int),0,511); return np.clip((t[y,x]**2.2).mean(1)/(c**2.2).mean()*.5,0,1)

# ------------------------------------------------------------------ parts
SKIN,TOP,LOW,SHOE,HAIR,EYE,INNER,VEST,FACE,GLASS,PATCH=range(11)
parts=[]
def out(name,sk,ms,lods,sex='male'):
    P=[];N=[];U=[];R=[];A=[];Wt=[];I=[];o=0
    for m in ms:
        if not len(m.t): continue
        n=normals(m.p,m.t); key=np.stack([m.t.ravel(),m.tuv.ravel(),np.repeat(m.r,3)],1); uq,inv=np.unique(key,axis=0,return_inverse=True); inv=inv.ravel()
        vi,ti,rg=uq.T; uv=m.uv[ti] if m.uv is not None else np.zeros((len(vi),2)); sk_=(rg==SKIN)|(rg==FACE)
        al=np.full(len(vi),.5); 
        if m.det==0 and m.uv is VT: al=np.where(sk_,tint(uv,sex),.5)
        if isinstance(m.det,str): c,r=TILE[m.det]; uv=np.stack([(np.clip(uv[:,0],0,1)+c)/2,(1-np.clip(uv[:,1],0,1)+r)/2],1)
        elif m.uv is VT: h=np.stack([((uv[:,0]*512-HX[0])/(HX[1]-HX[0])+(sex=='female'))/2,((1-uv[:,1])*512-HY[0])/(HY[1]-HY[0])],1); uv=np.where((rg==FACE)[:,None],h,0.)
        if hasattr(m,'ao'): al=m.ao[vi]
        P.append(m.p[vi]);N.append(n[vi]);U.append(uv);R.append(rg);A.append(al);Wt.append(m.w[vi]);I.append(inv.reshape(-1,3)+o);o+=len(vi)
    c=[np.concatenate(x) for x in(P,N,U,R,A,Wt,I)]; w=c[5]; j=np.argsort(-w,1)[:,:2]; ww=np.take_along_axis(w,j,1); ww/=np.maximum(ww.sum(1,keepdims=True),1e-9)
    parts.append(dict(name=name,sk=sk,lods=lods,pos=np.round(c[0],4).ravel().tolist(),nor=np.round(c[1],3).ravel().tolist(),uv=np.round(np.clip(c[2],0,1),4).ravel().tolist(),reg=c[3].astype(int).tolist(),ao=np.round(c[4],3).tolist(),bone=j.ravel().tolist(),w=np.round(ww[:,0],3).tolist(),idx=c[6].ravel().tolist()))
    print(name,len(c[0]),'verts',len(c[6]),'tris',lods)
def pick(m,k,reg=None,det=None): return M(m.p,m.t[k],m.uv,m.tuv[k],m.r[k] if reg is None else reg,m.w,m.det if det is None else det)
def halves(m,ytop): # a suit is one shirt island and one trouser island
    l=islands(m);n=np.bincount(l);L=[i for i in range(len(n)) if n[i]>30];lo=[i for i in L if m.p[l==i][:,1].min()<ytop];fl=l[m.t[:,0]];low=np.isin(fl,lo);return low
def eyes(v,J,W):
    P=[];T=[];AO=[];
    for s in 'lr':
        q=v[np.unique(np.concatenate([f[0] for f in groups[f'helper-{s}-eye']]))];c=q.mean(0);r=(q.max(0)-q.min(0)).max()/2*1.0;o=len(P);P.append(c+[0,0,r]);AO.append(0.02)
        for k,(a,b) in enumerate(((.26,.05),(.40,.14),(.46,.75),(1.15,.72))):
            for i in range(10): t=i/10*2*np.pi;P.append(c+r*np.array([np.sin(a)*np.cos(t),np.sin(a)*np.sin(t),np.cos(a)]));AO.append(b)
        for i in range(10): T.append([o,o+1+i,o+1+(i+1)%10])
        for k in range(3):
            for i in range(10): A=o+1+k*10+i;Bb=o+1+k*10+(i+1)%10;T+=[[A,A+10,Bb+10],[A,Bb+10,Bb]]
    P=np.array(P);w=np.zeros((len(P),16));w[:,3]=1;m=M(P,np.array(T),None,np.zeros((len(T),3),int),EYE,w);m.ao=np.array(AO);return m
def lum(name,m): # diffuse brightness per triangle, to find the white shirt inside the suit
    d=tx(name,'diffuse').mean(2);u=m.uv[m.tuv].mean(1);return d[np.clip(((1-u[:,1])*512).astype(int),0,511),np.clip((u[:,0]*512).astype(int),0,511)]
def aotex(m,name,sizes=512): # baked folds and hems as one brightness per vertex
    d=tx(name,'ao').mean(2);u=np.zeros((len(m.p),2));u[m.t.ravel()]=m.uv[m.tuv.ravel()];m.ao=np.clip(d[np.clip(((1-u[:,1])*512).astype(int),0,511),np.clip((u[:,0]*512).astype(int),0,511)],.35,1)*.5;return m
def skirt(v,J,hem,wide,flare=0.,reg=LOW):
    t,u=tri(groups['helper-skirt']);p=v.copy();hip=J['l-upper-leg'][1];top=p[np.unique(t),1].max();f=np.clip((hip-.02-p[:,1])/(hip-.02),0,1);k=1+(wide-1)*f**.8;c=np.array([0,0,v[np.unique(t),2].mean()]);p[:,0]*=k;p[:,2]=c[2]+(p[:,2]-c[2])*k
    a=np.arctan2(p[:,0],p[:,2]-c[2]);wv=1+flare*np.sin(a*9+1)*f;p[:,0]*=wv;p[:,2]=c[2]+(p[:,2]-c[2])*wv
    keep=(p[t][:,:,1].min(1)>hem-.03)&(p[t][:,:,1].max(1)<J['spine-3'][1]+.02);t=t[keep];ix=np.unique(t);p[ix,1]=np.maximum(p[ix,1],hem)
    w=np.zeros((NV,16));sx=np.clip(p[:,0]/.20+.5,0,1);lg=np.clip((hip+.02-p[:,1])/.20,0,1)*.95;kn=J['l-knee'][1];sh=np.clip((kn+.06-p[:,1])/.16,0,1);w[:,0]=1-lg;w[:,10]=lg*sx*(1-sh);w[:,11]=lg*sx*sh;w[:,13]=lg*(1-sx)*(1-sh);w[:,14]=lg*(1-sx)*sh
    # cloth coordinates in metres around the body, so a printed pattern keeps its size
    uv=np.stack([(a/(2*np.pi)+.5),p[:,1]],1);m=M(p,t,uv,t.copy(),reg,w,1);m.uv=m.uv*0;m.ao=np.clip(.5-.12*np.cos(a*9+1)*f*(flare>0),0,1);return m
def dedupe(ms): return ms
def suit(name,sk,sex,v,J,top=None,low=None,shoe='shoes01',extra=(),lods=(1500,470,130),hem=None):
    if top is not None: grow(top,.004)
    if low is not None and top is not None: h=near(low.p,[top],.03,.045);low=pick(low,~h[low.t].any(1))
    elif top is not None: # one mesh with both: hide the trousers under the jacket
        T_=pick(top,top.r!=LOW);h=near(top.p,[T_],.04,.05);top=pick(top,(top.r!=LOW)|~h[top.t].any(1))
    ms=[m for m in(top,low) if m is not None]+list(extra)
    sc=(J['neck'][1])/1.49; sh=cloth(f'clothes/{shoe}/{shoe}.json',v,sc,0);l=islands(sh);n=np.bincount(l);keep=np.array([(n[l[t[0]]]>500) for t in sh.t]);sh=pick(sh,keep,SHOE);sh.uv=np.zeros((len(sh.uv),2));sh.det=1
    b=skin(v,ms+[sh],ymax=J['neck'][1]+.0,hide=None if hem is None else lambda q:(q[:,1]>hem+.02)&(q[:,1]<J['spine-3'][1])&(WT[:,4:10].sum(1)<.3)); out(name,sk,ms+[b,sh],lods,sex)
bodies={}
for sk,sex,age,ex in(('M','male','young',()),('F','female','young',()),('C','male','child',())):
    v,J=body(sex,age,ex); bodies[sk]=(v,J,sex)
SKEL={sk:np.round(joints(b[1]),4).tolist() for sk,b in bodies.items()}
def shirtjeans(v,sc,n='male_casualsuit03',det='casual'):
    m=cloth(f'clothes/{n}/{n}.json',v,sc,det);low=halves(m,.5*v[np.unique(BT),1].max()/1.815);return pick(m,~low,TOP),pick(m,low,LOW)
def tee(v,sc,n='male_casualsuit04'):
    m=cloth(f'clothes/{n}/{n}.json',v,sc,1);low=halves(m,.5*v[np.unique(BT),1].max()/1.815);return aotex(pick(m,~low,TOP),n)
v,J,sex=bodies['M']
S3,JN=shirtjeans(v,1);T4=tee(v,1)
suit('m_tee','M',sex,v,J,T4,JN,'shoes03'); suit('m_shirt','M',sex,v,J,S3,JN,'shoes01')
m=cloth('clothes/male_casualsuit05/male_casualsuit05.json',v,1,'jacket');l=islands(m);n=np.bincount(l);fl=l[m.t[:,0]];ys=np.array([m.p[l==i][:,1].min() for i in range(len(n))]);lw=ys[fl]<.5;big=n[fl]==n[[i for i in range(len(n)) if ys[i]>.5]].max();r=np.where(lw,LOW,np.where(big,TOP,INNER));m.r=r;suit('m_jacket','M',sex,v,J,m,None,'shoes03',lods=(1650,620,170))
m=cloth('clothes/male_elegantsuit01/male_elegantsuit01.json',v,1,'suit');low=halves(m,.5);m.r=np.where(low,LOW,np.where(lum('male_elegantsuit01',m)>.42,INNER,TOP));suit('m_suit','M',sex,v,J,m,None,'shoes01',lods=(1650,640,170))
m=cloth('clothes/male_worksuit01/male_worksuit01.json',v,1,1);l=islands(m);n=np.bincount(l);fl=l[m.t[:,0]];ys=np.array([m.p[l==i][:,1].min() for i in range(len(n))]);k=n[fl]>60;m=pick(m,k,np.where(ys[fl[k]]<.5,LOW,TOP));aotex(m,'male_worksuit01');suit('m_work','M',sex,v,J,m,None,'shoes03')
v,J,sex=bodies['F'];sc=.94
S,L=shirtjeans(v,sc);FT=tee(v,sc,'female_casualsuit01');suit('f_tee','F',sex,v,J,FT,L,'shoes03')
m=cloth('clothes/female_elegantsuit01/female_elegantsuit01.json',v,sc,'blouse');l=islands(m);n=np.bincount(l);fl=l[m.t[:,0]];isk=n[fl]<n.max();m.r=np.where(isk,LOW,TOP);BL=pick(m,~isk);suit('f_office','F',sex,v,J,m,None,'shoes02')
suit('f_kitenge','F',sex,v,J,BL,skirt(v,J,.13,.78),'shoes02',hem=.13); suit('f_dress','F',sex,v,J,FT,skirt(v,J,.44,1.12,.05),'shoes02',hem=.44)
v,J,sex=bodies['C'];sc=.78
CT=tee(v,sc);_,cj=shirtjeans(v,sc)
kn=J['l-knee'][1]+.05;sm=pick(cj,cj.p[cj.t][:,:,1].max(1)>kn);ix=np.unique(sm.t);sm.p=sm.p.copy();sm.p[ix,1]=np.maximum(sm.p[ix,1],kn);f=np.clip((J['l-upper-leg'][1]-sm.p[:,1])/.25,0,1)[:,None]
cx=np.where(sm.p[:,0]>0,J['l-knee'][0],J['r-knee'][0]);cc=np.stack([cx,sm.p[:,1],np.full(len(cx),J['l-knee'][2]-.01)],1);sm.p=sm.p+(sm.p-cc)*f*.28 # wide school shorts, cut above the knee
suit('c_boy','C',sex,v,J,CT,sm,'shoes01',lods=(1250,400,120)); suit('c_girl','C',sex,v,J,CT,skirt(v,J,.36,1.10,.05),'shoes01',hem=.36,lods=(1250,400,120))
# ------------------------------------------------------------------ heads, hair and hats
def fitted(h,sel,push,it=3,edge=2): # a shell over part of the head: pushed out along the normals, tapered to nothing at its edge
    t=h.t[sel];p=h.p.copy();n=normals(h.p,BT);n=smooth(n,h.t,6,.6);b=np.zeros(len(p),bool);ct={}
    for a in t:
        for i in range(3): e=tuple(sorted((a[i],a[(i+1)%3])));ct[e]=ct.get(e,0)+1
    for e,c in ct.items():
        if c==1: b[list(e)]=True
    f=np.where(b,0.,1.);
    for _ in range(edge): f=smooth(f[:,None],t,1,.6)[:,0]; f[b]=0
    f=np.minimum(f*1.35,1);d=push(p)*f+.0015;p=p+n*d[:,None];return p,t
def lathe(pro,seg,c,sx=1,sz=1,a0=0,a1=2*np.pi):
    P=[];T=[];full=a1-a0>6.28;n=len(pro);S=seg if full else seg+1
    for i in range(S):
        a=a0+(a1-a0)*i/seg
        for r,y in pro: P.append([c[0]+np.sin(a)*r*sx,c[1]+y,c[2]+np.cos(a)*r*sz])
    for i in range(seg):
        for k in range(n-1): A=i*n+k;Bb=((i+1)%S)*n+k;T+=[[A,Bb,Bb+1],[A,Bb+1,A+1]]
    return np.array(P),np.array(T)
def solid(p,t,reg,ao=None,bone_=3,uv=None):
    w=np.zeros((len(p),16));w[:,bone_]=1;m=M(p,np.asarray(t),uv,np.zeros_like(t) if uv is None else np.asarray(t),reg,w,1);m.ao=np.full(len(p),.5) if ao is None else ao;return m
def ell(c,r,su=10,sv=7,rot=None):
    P=[];T=[]
    for j in range(sv+1):
        for i in range(su): a=i/su*2*np.pi;b=(j/sv-.5)*np.pi;P.append([np.cos(b)*np.sin(a)*r[0],np.sin(b)*r[1],np.cos(b)*np.cos(a)*r[2]])
    for j in range(sv):
        for i in range(su): A=j*su+i;Bb=j*su+(i+1)%su;T+=[[A,Bb,Bb+su],[A,Bb+su,A+su]]
    P=np.array(P); P=P if rot is None else P@rot.T; return P+c,np.array(T)
def tube(pts,r,seg=5):
    P=[];T=[];pts=np.array(pts,float)
    for k,q in enumerate(pts):
        d=pts[min(k+1,len(pts)-1)]-pts[max(k-1,0)];d/=np.linalg.norm(d);x=np.cross(d,[0.3,.1,1]);x/=np.linalg.norm(x);y=np.cross(d,x);rr=r[k] if hasattr(r,'__len__') else r
        for i in range(seg): a=i/seg*2*np.pi;P.append(q+rr*(x*np.cos(a)+y*np.sin(a)))
    for k in range(len(pts)-1):
        for i in range(seg): A=k*seg+i;Bb=k*seg+(i+1)%seg;T+=[[A,Bb,Bb+seg],[A,Bb+seg,A+seg]]
    return np.array(P),np.array(T)
for sk in 'MFC':
    v,J,sex=bodies[sk];h=head(v,J);h.r=np.full(len(h.t),FACE);out('head_'+sk,sk,[h,eyes(v,J,None)],(620,190,48),sex)
    tn=tint(VT,'male');u=np.zeros(NV);cn=np.zeros(NV);np.add.at(u,h.t.ravel(),tn[h.tuv.ravel()]);np.add.at(cn,h.t.ravel(),1);u/=np.maximum(cn,1);tp=v[np.unique(h.t),1].max();cen=J['head'];cy=J['l-eye'][1]
    fy=v[h.t][:,:,1].mean(1);fz=v[h.t][:,:,2].mean(1)-J['head'][2];ear=np.abs(v[h.t][:,:,0].mean(1));bk=J['head'][2]
    scalp=(u[h.t].mean(1)<.21)&(fy>J['neck'][1]+.03)|(fy>cy+.075)&(fz<.05); s=v[np.unique(h.t)];s=s[(s[:,1]>cy)&(s[:,1]<cy+.06)];R=(s[:,0].max()-s[:,0].min())/2;Rz=(s[:,2].max()-s[:,2].min())/2;cz=(s[:,2].max()+s[:,2].min())/2;S=R/.082
    hc=np.array([0,cy+.035*S,cz-.012*S])
    if sk!='C':
        p,t=fitted(h,scalp,lambda p:np.full(len(p),.007));out('crop_'+sk,sk,[solid(p,t,HAIR)],(260,90,30),sex)
    if sk=='F':
        p,t=fitted(h,scalp,lambda p:.030+.018*np.clip((p[:,1]-cy)/.09,0,1),edge=1);p=smooth(p,t,3,.5);out('afro_F',sk,[solid(p,t,HAIR)],(280,100,34),sex)
        p,t=fitted(h,scalp,lambda p:np.full(len(p),.006));q,k=ell(hc+[0,.085,-.055],[.045,.036,.045],10,6);out('bun_F',sk,[solid(p,t,HAIR),solid(q,k,HAIR)],(330,120,40),sex)
        T=[solid(p,t,HAIR)]
        for i in range(15):
            a=np.pi+(i/14-.5)*3.5;d=np.array([np.sin(a),0,np.cos(a)]);r0=np.array([.074,0,.092]);b=hc+d*r0*1.02+[0,.02,0];o=hc+d*r0*1.22;g=.20+.05*np.sin(i*2.1);q,k=tube([b+[0,.03,0],o,o+[0,-.07,0]+d*.004,[o[0]*1.04,o[1]-g*.75,o[2]-.012],[o[0]*1.02,o[1]-g,o[2]-.012]],[.013,.014,.013,.011,.005]);m=solid(q,k,HAIR);w=np.zeros((len(q),16));z=np.clip((hc[1]-.05-q[:,1])/.12,0,1)*.8;w[:,3]=1-z;w[:,2]=z;m.w=w;T.append(m)
        out('braids_F',sk,T,(760,240,60),sex)
        wrap=(fy>cy+.032)&((fz<.075))|(scalp&(fy>cy-.02));p,t=fitted(h,wrap,lambda p:.016+.040*np.clip((p[:,1]-cy-.03)/.08,0,1)*np.clip(.65-(p[:,2]-cz)/.16,0,1.2),edge=1);p=smooth(p,t,2,.5);y=(p[:,1]-cy)*150+p[:,2]*60+np.abs(p[:,0])*30;p=p+(p-hc)/np.linalg.norm(p-hc,axis=1,keepdims=True)*(np.sin(y)*.0022)[:,None]
        q1,k1=ell(hc+[0.012,.112,.012],[.040,.026,.034],9,6);q2,k2=ell(hc+[-.030,.104,.004],[.030,.020,.026],9,5)
        for n,ex in(('wrap_F',[(q1,k1),(q2,k2)]),('scarf_F',[])):
            ms=[solid(p,t,PATCH,np.clip(.5+.10*np.sin(y),0,1))]+[solid(a,b,PATCH) for a,b in ex]
            for m in ms: m.uv=np.stack([np.arctan2(m.p[:,0],m.p[:,2]-cz)/(2*np.pi)+.5,m.p[:,1]],1);m.tuv=m.t.copy()
            out(n,sk,ms,(420,140,44),sex)
        # straw hat for the tea slopes and the market
    pro=[(.215,-.034),(.205,-.022),(.155,-.008),(.112,.006),(.104,.012),(.100,.05),(.086,.082),(.045,.094),(.0005,.096)]
    if sk!='C':
        a,b=lathe([(r*S*1.02,y*S) for r,y in pro],22,hc+[0,.030*S,0],.93,1.05);out('straw_'+sk,sk,[solid(a,b,INNER)],(320,130,40),sex)
        # baseball cap
        p,t=fitted(h,(fy>cy+.040*S)&((fz<.075*S)|(fy>cy+.055*S)),lambda p:np.full(len(p),.011*S),edge=1);p=smooth(p,t,2,.5);g=[];gt=[];n=9
        for i in range(n):
            a=(i/(n-1)-.5)*2.0
            for k in range(4): r=1+k*.27;g.append([hc[0]+np.sin(a)*.082*S*(1+k*.05),cy+.046*S-.010*k*k*.4*S-abs(np.sin(a))**2*.012*k*.4,cz+(np.cos(a)*.098+k*.026*np.cos(a*.75))*S])
        for i in range(n-1):
            for k in range(3): A=i*4+k;gt+=[[A,A+1,A+5],[A,A+5,A+4],[A,A+5,A+1],[A,A+4,A+5]]
        out('cap_'+sk,sk,[solid(p,t,PATCH),solid(np.array(g),np.array(gt),PATCH,np.full(len(g),.42))],(330,120,36),sex)
        # motorcycle helmet: shell, dark lining at the opening, clear visor
        r=np.array([.116,.124,.141])*S;c=hc+[0,-.012,.004];P=[];T=[];A=[];U=26;Vn=15
        face=lambda a,b:(abs(a)<1.02)&(-.62<b<.40)
        for j in range(Vn+1):
            for i in range(U): b=(-.62+j/Vn*(np.pi/2+.62));a=i/U*2*np.pi-np.pi;P.append([np.cos(b)*np.sin(a),np.sin(b),np.cos(b)*np.cos(a)])
        P=np.array(P);id_=lambda i,j:j*U+i%U
        for j in range(Vn):
            for i in range(U):
                b=(-.62+(j+.5)/Vn*(np.pi/2+.62));a=(i+.5)/U*2*np.pi-np.pi
                if not face(a,b): T+=[[id_(i,j),id_(i+1,j),id_(i+1,j+1)],[id_(i,j),id_(i+1,j+1),id_(i,j+1)]]
        pp=P*r*np.where(P[:,1:2]<-.2,1-.35*(np.abs(P[:,1:2])-.2),1)+c;T=np.array(T)
        inn=pp*0+(pp-c)*.90+c;lin=solid(inn,T[:,::-1],SHOE);vis=[];vt=[];Un=12;Vv=4
        for j in range(Vv+1):
            for i in range(Un+1): a=(i/Un-.5)*2.30;b=-.30+j/Vv*.80;vis.append(np.array([np.cos(b)*np.sin(a),np.sin(b),np.cos(b)*np.cos(a)])*r*1.035+c)
        for j in range(Vv):
            for i in range(Un): A=j*(Un+1)+i;vt+=[[A,A+1,A+Un+2],[A,A+Un+2,A+Un+1]]
        # the edge between shell and lining
        out('helmet_'+sk,sk,[solid(pp,T,PATCH,np.clip(.5+.0*pp[:,0],0,1)),lin,solid(np.array(vis),np.array(vt),GLASS)],(760,240,60),sex)
    if sk=='M':
        band=[(.098,.030),(.100,.055),(.1005,.066),(.132,.092),(.128,.102),(.060,.108),(.0005,.108)];a,b=lathe([(r*S,y*S) for r,y in band],22,hc+[0,-.004,.0],.90,1.03);ao=np.tile([.30,.30,.32,.5,.52,.55,.55],22);g=[];gt=[]
        for i in range(9):
            t=(i/8-.5)*1.9
            for k in range(3): g.append([np.sin(t)*(.090+k*.010)*S,hc[1]+(.014-k*.014)*S,hc[2]+(np.cos(t)*.100+k*.020*np.cos(t*.8))*S])
        for i in range(8):
            for k in range(2): A=i*3+k;gt+=[[A,A+1,A+4],[A,A+4,A+3],[A,A+4,A+1],[A,A+3,A+4]]
        out('peak_M',sk,[solid(a-[0,.016,0],b,PATCH,ao),solid(np.array(g),np.array(gt),SHOE)],(330,130,40),sex)
# ------------------------------------------------------------------ reflective vests and the baby carried on the back
def vest(sk,src,lo,off,name):
    v,J,sex=bodies[sk];f=src.w[src.t][:,:,[4,5,6,7,8,9]].sum(2).max(1);c=src.p[src.t].mean(1);nk=np.linalg.norm((c-J['neck'])*[1,1,.8],axis=1);k=(f<.52)&(c[:,1]>lo)&(nk>.098);n=smooth(normals(src.p,src.t),src.t,8,.6)
    p=smooth(src.p+n*off,src.t[k],3,.45);t=src.t[k];back=n[:,2]<0;x=np.clip(p[:,0]/.46+.5,0,1);y=np.clip((p[:,1]-lo)/(J['neck'][1]-lo),0,1);nz=normals(src.p,src.t)[t].mean(1)[:,2]<0
    uv=np.concatenate([np.stack([x*.5,y],1),np.stack([.5+x*.5,y],1)]);m=M(p,t,uv,t+np.where(nz,len(p),0)[:,None],VEST,src.w,1);m.ao=np.full(len(p),.5);out(name,sk,[m],(420,150,50),sex);return p,t
vest('M',S3,.965,.020,'vest_M');vest('F',FT,.90,.018,'vest_F')
v,J,sex=bodies['F'];src=FT;c=src.p[src.t].mean(1);f=src.w[src.t][:,:,[4,5,6,7,8,9]].sum(2).max(1);k=(f<.35)&(c[:,1]>.93)&(c[:,1]<1.275);n=smooth(normals(src.p,src.t),src.t,8,.6);p=src.p+n*.014;g=np.exp(-(((p[:,0])/.105)**2+((p[:,1]-1.115)/.135)**2)**1.2)*np.clip(-n[:,2]*1.6,0,1);p=p+np.array([0,-.01,-.165])*g[:,None];p=smooth(p,src.t[k],3,.4);y=p[:,1]*120+p[:,0]*25
m=M(p,src.t[k],np.stack([np.arctan2(p[:,0],p[:,2])/(2*np.pi)+.5,p[:,1]],1),src.t[k].copy(),PATCH,src.w,1);m.ao=np.clip(.5+.07*np.sin(y),0,1)
bv,bJ=body('female','baby');bh=head(bv,bJ) if 0 else None;kk=(bv[BT][:,:,1].mean(1)>bJ['neck'][1]-.01);ba=.95;ca,sa=np.cos(ba),np.sin(ba);q=(bv-bJ['neck'])*1.12;q=np.stack([q[:,0]*ca+q[:,2]*sa,q[:,1],-q[:,0]*sa+q[:,2]*ca],1);q[:,1:]=q[:,1:]@np.array([[.97,.24],[-.24,.97]]).T;q=q+[0.01,1.235,-.200];w=np.zeros((NV,16));w[:,2]=1;b=M(q,BT[kk],VT,BU[kk],SKIN,w)
out('baby_F','F',[m,b],(620,200,60),'female')
json.dump(dict(skel=SKEL,parts=parts),open(OUT+'/street_raw.json','w'));print('raw',os.path.getsize(OUT+'/street_raw.json')>>10,'KB')
