"""Mesh helpers for build_car.py: glTF reading, trimming panels along drawn outlines, lathes, tubes and distance-field solids."""
import json,struct,numpy as np
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
unit=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)
def load(glb):
    """Every primitive of the scene in world space: dict(name,path,mat,V,N,F)."""
    b=open(glb,'rb').read();n=struct.unpack('<I',b[12:16])[0];g=json.loads(b[20:20+n]);bn=b[28+n:]
    def acc(i):
        a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];t=np.dtype(CT[a['componentType']]);k=NC[a['type']]
        r=np.ndarray((a['count'],k),t,bn,v.get('byteOffset',0)+a.get('byteOffset',0),(v.get('byteStride',0) or t.itemsize*k,t.itemsize)).copy()
        return r.astype(float)/np.iinfo(t).max if a.get('normalized') and t!=np.float32 else r
    def mat(q):
        if 'matrix' in q:return np.array(q['matrix'],float).reshape(4,4).T
        x,y,z,w=q.get('rotation',[0,0,0,1]);M=np.eye(4);M[:3,:3]=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])*np.array(q.get('scale',[1,1,1]));M[:3,3]=q.get('translation',[0,0,0]);return M
    P=[]
    def walk(i,M,path):
        q=g['nodes'][i];M=M@mat(q);nm=q.get('name','')
        for p in g['meshes'][q['mesh']]['primitives'] if 'mesh' in q else []:
            A=p['attributes'];L=M[:3,:3];F=acc(p['indices']).reshape(-1,3).astype(np.int64)
            if np.linalg.det(L)<0:F=F[:,::-1]
            P.append(dict(name=nm,path=path,mat=g['materials'][p['material']].get('name','') if 'material' in p else '',V=acc(A['POSITION']).astype(float)@L.T+M[:3,3],N=unit(acc(A['NORMAL']).astype(float)@np.linalg.inv(L)),F=F))
        for c in q.get('children',[]):walk(c,M,path+'/'+nm)
    for i in g['scenes'][g.get('scene',0)]['nodes']:walk(i,np.eye(4),'')
    return P
class Mesh:
    """Triangles with normals and one material number per vertex."""
    def __init__(s,V,N,F,m=0,uv=None,b=None):
        s.V=np.asarray(V,float).reshape(-1,3);s.N=unit(np.asarray(N,float).reshape(-1,3));s.F=np.asarray(F,np.int64).reshape(-1,3);n=len(s.V);s.m=np.full(n,m) if np.ndim(m)==0 else np.asarray(m)
        s.uv=np.zeros((n,2)) if uv is None else np.asarray(uv,float);s.b=np.zeros((n,4)) if b is None else np.asarray(b,float)
    def A(s):return np.hstack([s.V,s.N,s.uv,s.b])
    @staticmethod
    def of(A,F,m):return Mesh(A[:,:3],A[:,3:6],F,m,A[:,6:8],A[:,8:12])
    def pick(s,k):
        F=s.F[k];u,i=np.unique(F,return_inverse=True);return Mesh.of(s.A()[u],i.reshape(-1,3),s.m[u])
    def mirror(s):return Mesh(s.V*[-1,1,1],s.N*[-1,1,1],s.F[:,::-1],s.m,s.uv,s.b)
    def move(s,d):return Mesh(s.V+d,s.N,s.F,s.m,s.uv,s.b)
    def xf(s,R,t=0):return Mesh(s.V@np.asarray(R).T+t,s.N@np.asarray(R).T,s.F,s.m,s.uv,s.b)
    def mat(s,m):return Mesh(s.V,s.N,s.F,m,s.uv,s.b)
def join(L):
    L=[x for x in L if len(x.F)];o=np.cumsum([0]+[len(x.V) for x in L]);return Mesh.of(np.vstack([x.A() for x in L]),np.vstack([x.F+k for x,k in zip(L,o)]),np.concatenate([x.m for x in L]))
# ---------------------------------------------------------------- outlines
def poly(P,r=0.):
    """Signed distance to a polygon with corners rounded by r (negative inside)."""
    P=np.asarray(P,float)
    if r:
        a=np.roll(P,1,0);b=np.roll(P,-1,0);e0=unit(P-a);e1=unit(b-P);ar=np.sum(P[:,0]*b[:,1]-P[:,1]*b[:,0]);s=np.sign(ar);n0=np.stack([-e0[:,1],e0[:,0]],1)*s;n1=np.stack([-e1[:,1],e1[:,0]],1)*s;h=unit(n0+n1);P=P+h*(r/np.maximum(np.sum(h*n0,1),.3))[:,None]
    def f(q):
        q=np.asarray(q,float);d=np.full(len(q),1e9);s=np.ones(len(q));n=len(P)
        for i in range(n):
            a,b=P[i],P[i-1];e=b-a;w=q-a;t=np.clip(w@e/(e@e),0,1);d=np.minimum(d,np.sum((w-t[:,None]*e)**2,1));c0=q[:,1]>=a[1];c1=q[:,1]<b[1];c2=e[0]*w[:,1]>e[1]*w[:,0];s=np.where((c0&c1&c2)|(~c0&~c1&~c2),-s,s)
        return s*np.sqrt(d)-r
    return f
def _split(A,F,ek,mid):
    """Splits the marked edges (sorted pair -> new vertex) and re-triangulates, so neighbours still meet."""
    n=len(A);key=lambda a,b:np.minimum(a,b)*n+np.maximum(a,b);o=np.argsort(ek);ek=ek[o];mid=mid[o]
    def look(a,b):
        k=key(a,b);i=np.clip(np.searchsorted(ek,k),0,len(ek)-1);return np.where(ek[i]==k,mid[i],-1) if len(ek) else np.full(len(k),-1)
    M=np.stack([look(F[:,0],F[:,1]),look(F[:,1],F[:,2]),look(F[:,2],F[:,0])],1);c=(M>=0).sum(1);out=[F[c==0]];src=[np.where(c==0)[0]]
    for k in range(3):
        a,b,d=F[:,k],F[:,(k+1)%3],F[:,(k+2)%3];m0,m1,m2=M[:,k],M[:,(k+1)%3],M[:,(k+2)%3]
        q=np.where((c==1)&(m0>=0))[0];out+=[np.stack([a[q],m0[q],d[q]],1),np.stack([m0[q],b[q],d[q]],1)];src+=[q,q]
        q=np.where((c==2)&(m0<0))[0];out+=[np.stack([m1[q],d[q],m2[q]],1),np.stack([a[q],b[q],m1[q]],1),np.stack([a[q],m1[q],m2[q]],1)];src+=[q]*3
    q=np.where(c==3)[0];a,b,d=F[q].T;x,y,z=M[q].T;out+=[np.stack(t,1) for t in((a,x,z),(x,b,y),(z,y,d),(x,y,z))];src+=[q]*4
    return np.vstack(out),np.concatenate(src)
def trim(mesh,f,fine=.007,band=.02):
    """Cuts a mesh along f=0. Returns (outside, inside, ordered outlines as arrays of vertex rows). f takes positions."""
    A=mesh.A();F=mesh.F;m=mesh.m
    def edges(F):
        E=np.vstack([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]);E.sort(1);return np.unique(E,axis=0)
    def lerp(E,t):
        B=A[E[:,0]]*(1-t)[:,None]+A[E[:,1]]*t[:,None];B[:,3:6]=unit(B[:,3:6]);return B
    for _ in range(6):
        d=f(A[:,:3]);E=edges(F);L=np.linalg.norm(A[E[:,0],:3]-A[E[:,1],:3],axis=1);near=(np.minimum(abs(d[E[:,0]]),abs(d[E[:,1]]))<np.maximum(band,L));near&=(L>fine);E=E[near]
        if not len(E):break
        n=len(A);F,_s=_split(A,F,E[:,0]*n+E[:,1],np.arange(len(E))+n);A=np.vstack([A,lerp(E,np.full(len(E),.5))]);m=np.concatenate([m,m[E[:,0]]])
    d=f(A[:,:3]);d=np.where(abs(d)<1e-6,1e-6,d);E=edges(F);E=E[(d[E[:,0]]<0)!=(d[E[:,1]]<0)];t=d[E[:,0]]/(d[E[:,0]]-d[E[:,1]])
    lo=np.zeros(len(E));hi=np.ones(len(E));s0=d[E[:,0]]<0
    for _ in range(12):
        v=f(lerp(E,t)[:,:3]);same=(v<0)==s0;lo=np.where(same,t,lo);hi=np.where(same,hi,t);t=(lo+hi)/2
    n=len(A);F,_s=_split(A,F,E[:,0]*n+E[:,1],np.arange(len(E))+n);A=np.vstack([A,lerp(E,t)]);m=np.concatenate([m,m[E[:,0]]]);d=np.concatenate([d,np.zeros(len(E))]);ins=d[F].sum(1)<0;M=Mesh.of(A,F,m)
    # outline: edges of the inside part that lie on f=0
    G=F[ins];e=np.vstack([G[:,[0,1]],G[:,[1,2]],G[:,[2,0]]]);e=e[(e>=n).all(1)];kk=lambda i:tuple(np.round(A[i,:3],5));nx={};
    for a,b in e:nx.setdefault(kk(a),[]).append((kk(b),a,b))
    prev={b[0] for v in nx.values() for b in v};loops=[];starts=[k for k in nx if k not in prev]
    while nx:
        k=starts.pop() if starts else next(iter(nx));
        if k not in nx:continue
        L=[];first=k
        while k in nx:
            b=nx[k].pop();
            if not nx[k]:del nx[k]
            if not L:L.append(b[1])
            L.append(b[2]);k=b[0]
        if len(L)>6:loops.append((A[L],k==first))
    return M.pick(~ins),M.pick(ins),loops
def lip(loop,closed,d,r,depth,m0,m1,taper=0.,hole=None):
    """Rolled edge of an opening: a rounded paint lip (m0), then a wall going in along d (m1)."""
    P=loop[:,:3];n=unit(loop[:,3:6]);d=np.broadcast_to(np.asarray(d,float),P.shape);t=np.gradient(P,axis=0)
    if closed:t[0]=t[-1]=P[1]-P[-2]
    k=6
    for a in(P,):pass
    t=unit(t);h=unit(np.cross(n,t))
    c=P.mean(0) if hole is None else np.asarray(hole)
    if np.mean(np.sum(h*(c-P),1))<0:h=-h
    # smooth the direction into the hole, so corners stay clean
    for _ in range(3):
        q=h.copy();q[1:-1]=h[:-2]+2*h[1:-1]+h[2:]
        if closed:q[0]=q[-1]=h[-2]+2*h[0]+h[1]
        h=unit(q-n*np.sum(q*n,1)[:,None])
    R=[];th=np.radians([0,22,45,68,90])
    for a in th:R.append((P+r*np.sin(a)*h+r*(1-np.cos(a))*(-n*.5+d*.5),np.cos(a)*n+np.sin(a)*h,m0))
    e=P+r*h+r*(d-n)*.5;R.append((e,h,m1));R.append((e+d*depth+h*taper,h,m1))
    def strip(X):
        k=len(P);V=np.vstack([x[0] for x in X]);N=np.vstack([x[1] for x in X]);i=np.arange(k-1);F=[]
        for j in range(len(X)-1):a=j*k+i;b=a+1;c=a+k;e_=c+1;F+=[np.stack([a,b,c],1),np.stack([b,e_,c],1)]
        F=np.vstack(F);g=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);bad=np.sum(g*N[F[:,0]],1).sum()<0;return Mesh(V,N,F[:,::-1] if bad else F,X[0][2])
    return strip(R[:5]),strip(R[5:])
# ---------------------------------------------------------------- solids
def normals(V,F):
    g=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);N=np.zeros_like(V)
    for k in range(3):np.add.at(N,F[:,k],g)
    return unit(N)
def lathe(P,seg,m,axis='x',a0=0.,a1=2*np.pi,smooth=40):
    """Turns a profile [(along axis, radius)] round the axis. Corners sharper than `smooth` degrees keep a hard edge."""
    P=np.asarray(P,float);m=np.broadcast_to(m,len(P)-1) if np.ndim(m) else np.full(len(P)-1,m);t=unit(np.diff(P,axis=0));nn=np.stack([-t[:,1],t[:,0]],1);nn[:,0],nn[:,1]=t[:,1]*-1,t[:,0]
    s=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]);s/=s[-1];V=[];N=[];F=[];M=[];U=[];o=0;an=np.linspace(a0,a1,seg+1);cs,sn=np.cos(an),np.sin(an)
    for i in range(len(P)-1):
        ns=[]
        for j,q in((i,i-1),(i+1,i+1)):ns.append(unit(nn[i]+nn[q]) if 0<=q<len(nn) and nn[i]@nn[q]>np.cos(np.radians(smooth)) else nn[i])
        for (x,r),n,v in((P[i],ns[0],s[i]),(P[i+1],ns[1],s[i+1])):V.append(np.stack([np.full(seg+1,x),r*cs,r*sn],1));N.append(np.stack([np.full(seg+1,n[0]),n[1]*cs,n[1]*sn],1));U.append(np.stack([an/2/np.pi,np.full(seg+1,v)],1));M.append(np.full(seg+1,m[i]))
        k=np.arange(seg);a=o+k;b=a+1;c=a+seg+1;d=c+1;F+=[np.stack([a,b,c],1),np.stack([b,d,c],1)];o+=2*(seg+1)
    V=np.vstack(V);N=np.vstack(N);F=np.vstack(F);g=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);F=F[np.linalg.norm(g,axis=1)>1e-12];g=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);
    if np.sum(g*N[F[:,0]])<0:F=F[:,::-1]
    R=Mesh(V,N,F,np.concatenate(M),np.vstack(U))
    if axis=='z':R=R.xf([[0,0,-1],[0,1,0],[1,0,0]])
    if axis=='y':R=R.xf([[0,-1,0],[1,0,0],[0,0,1]])
    return R
def tube(P,r,m,seg=8,flat=1.,up=(0,0,1),caps=True):
    """Round (or flattened) bar along a polyline."""
    P=np.asarray(P,float);t=unit(np.gradient(P,axis=0));u=unit(np.cross(np.broadcast_to(np.asarray(up,float),P.shape),t));w=np.cross(t,u);a=np.linspace(0,2*np.pi,seg+1);r=np.broadcast_to(r,len(P))
    V=(P[:,None]+(u[:,None]*np.cos(a)[None,:,None]+w[:,None]*np.sin(a)[None,:,None]*flat)*r[:,None,None]);N=u[:,None]*np.cos(a)[None,:,None]*flat+w[:,None]*np.sin(a)[None,:,None];s=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]);U=np.stack(np.broadcast_arrays(s[:,None],a[None]/2/np.pi),-1)
    n,k=len(P),seg+1;i,j=np.meshgrid(np.arange(n-1),np.arange(seg),indexing='ij');q=(i*k+j).ravel();F=np.vstack([np.stack([q,q+k,q+1],1),np.stack([q+1,q+k,q+k+1],1)]);V=V.reshape(-1,3);N=N.reshape(-1,3);g=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])
    if np.sum(g*N[F[:,0]])<0:F=F[:,::-1]
    L=[Mesh(V,N,F,m,U.reshape(-1,2))]
    if caps:
        for e,sg in((0,-1),(n-1,1)):
            c=V[e*k:e*k+seg];n_=t[e]*sg;f=np.stack([np.zeros(seg-2,int),np.arange(1,seg-1),np.arange(2,seg)],1);g=np.cross(c[1]-c[0],c[2]-c[0])@n_;L.append(Mesh(c,np.tile(n_,(seg,1)),f if g>0 else f[:,::-1],m))
    return join(L)
def slab(pts,h,m,bevel=.0015):
    """Bevelled plate from a convex outline in the xy plane, thickness h along z, centred on z=0."""
    P=np.asarray(pts,float);n=len(P);c=P.mean(0);S=P+unit(c-P)*bevel;L=[];z=h/2
    for s in(1,-1):
        V=np.c_[S,np.full(n,s*z)];f=np.stack([np.zeros(n-2,int),np.arange(1,n-1),np.arange(2,n)],1);g=np.cross(V[1]-V[0],V[2]-V[0])[2]*s;L.append(Mesh(V,np.tile([0,0,s],(n,1)),f if g>0 else f[:,::-1],m))
    for A,B,za,zb in((S,P,z,z-bevel),(P,P,z-bevel,bevel-z),(P,S,bevel-z,-z)):
        for i in range(n):
            j=(i+1)%n;V=np.array([[*A[i],za],[*A[j],za],[*B[i],zb],[*B[j],zb]]);g=np.cross(V[1]-V[0],V[2]-V[0]);o=np.r_[(P[i]+P[j])/2-c,0];f=[[0,1,2],[1,3,2]]
            if g@o<0:g=-g;f=[[0,2,1],[1,2,3]]
            L.append(Mesh(V,np.tile(g,(4,1)),f,m))
    return join(L)
def solid(f,lo,hi,h,m,eps=None):
    """Triangles of the surface f=0 of a distance field, with exact normals. m is a number or a function of (V,N)."""
    from skimage.measure import marching_cubes
    lo=np.asarray(lo,float);n=np.ceil((np.asarray(hi)-lo)/h).astype(int)+1;ax=[lo[i]+np.arange(n[i])*h for i in range(3)];G=np.empty(n,np.float32)
    for i in range(0,n[0],24):
        q=np.stack(np.meshgrid(ax[0][i:i+24],ax[1],ax[2],indexing='ij'),-1);G[i:i+24]=f(q.reshape(-1,3)).reshape(q.shape[:3])
    V,F,_,_=marching_cubes(G,0.,allow_degenerate=False);V=V*h+lo;e=eps or h*.35;N=np.zeros_like(V)
    for k in range(3):d=np.zeros(3);d[k]=e;N[:,k]=f(V+d)-f(V-d)
    N=unit(N);V=V-N*np.clip(f(V),-h,h)[:,None]
    g=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])
    if np.sum(g*N[F[:,0]])<0:F=F[:,::-1]
    return Mesh(V,N,F,m(V,N) if callable(m) else m)
# distance-field pieces; p is (n,3)
smin=lambda a,b,k:np.minimum(a,b)-np.maximum(k-np.abs(a-b),0)**2/(4*k)
smax=lambda a,b,k:-smin(-a,-b,k)
def cap(p,a,b,ra,rb=None):
    a=np.asarray(a,float);b=np.asarray(b,float);rb=ra if rb is None else rb;e=b-a;t=np.clip((p-a)@e/(e@e),0,1);return np.linalg.norm(p-a-t[:,None]*e,axis=1)-(ra+(rb-ra)*t)
def ell(p,c,r):
    q=(p-np.asarray(c))/np.asarray(r);k=np.linalg.norm(q,axis=1);g=np.linalg.norm(q/np.asarray(r),axis=1);return k*(k-1)/np.maximum(g,1e-9)
def box(p,c,h,r=0.,R=None):
    q=p-np.asarray(c)
    if R is not None:q=q@np.asarray(R)
    q=abs(q)-np.asarray(h)+r;return np.linalg.norm(np.maximum(q,0),axis=1)+np.minimum(q.max(1),0)-r
