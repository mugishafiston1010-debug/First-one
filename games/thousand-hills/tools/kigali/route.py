# Finds the lap on the real street network: writes route_raw.npy and route_names.json
import os;HERE=os.path.dirname(os.path.abspath(__file__))+'/';OUT=os.environ.get('OUT',HERE+'../../assets/kigali/')+'/'
import sys;sys.argv=['x'];exec(open(HERE+'heights.py').read().split("if 'h' in")[0])
from PIL import Image,ImageDraw
T=[r for r in pq.read_table('segment.parquet').to_pylist() if r['subtype']=='road' and r['class'] in('trunk','primary','secondary','tertiary','residential','unclassified','motorway')]
print(json.dumps({k:T[5][k] for k in T[5] if k not in('geometry','sources','bbox')},default=str)[:900])
G=collections.defaultdict(list);pos={}
for r in T:
    p=P(np.array(shapely.from_wkb(r['geometry']).coords)[:,:2]);l=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))];L=l[-1]
    ow=0
    for a in(r['access_restrictions'] or []):
        w=a.get('when') or {}
        if a['access_type']=='denied' and w.get('heading') and not w.get('mode') and not w.get('during'):ow=1 if w['heading']=='backward' else -1
    c=sorted((k['at'],k['connector_id']) for k in r['connectors']);nm=(r['names'] or {}).get('primary') if r['names'] else None
    for (a,i),(b,j) in zip(c,c[1:]):
        s=np.linspace(a*L,b*L,max(2,int((b-a)*L/2)+1));s=np.unique(np.r_[s,l[(l>a*L)&(l<b*L)]]);q=np.c_[np.interp(s,l,p[:,0]),np.interp(s,l,p[:,1])]
        pos[i]=q[0];pos[j]=q[-1];ln=(b-a)*L
        if ow>=0:G[i].append((j,ln,q,nm,r['class'],ow))
        if ow<=0:G[j].append((i,ln,q[::-1],nm,r['class'],ow))
K=list(pos);A=np.array([pos[k] for k in K])
OK={'KN 5 Road','KG 9 Avenue','KG 13 Avenue','KG 548 Street','KG 7 Avenue'}
def near(x,z):return K[np.argmin(np.hypot(A[:,0]-x,A[:,1]-z))]
def path(a,b):
    D={a:0};B={};h=[(0,a)]
    while h:
        d,u=heapq.heappop(h)
        if u==b:break
        if d>D[u]:continue
        for e in G[u]:
            n=d+e[1]*(1 if e[3] in OK or e[4]=='primary' else 12)
            if n<D.get(e[0],1e18):D[e[0]]=n;B[e[0]]=(u,e);heapq.heappush(h,(n,e[0]))
    o=[]
    while b!=a:u,e=B[b];o.append(e);b=u
    return o[::-1]
o=(215,100)
def nr(x,z,name,hx,hz):
    x+=o[0];z+=o[1];best=(1e9,None)
    for k in K:
        d=np.hypot(pos[k][0]-x,pos[k][1]-z)
        if d<best[0] and any(e[3]==name and (e[2][-1]-e[2][0])@np.array([hx,hz])>0 for e in G[k]) and any(e[0]==k and e[3]==name and (e[2][-1]-e[2][0])@np.array([hx,hz])>0 for kk in [q[0] for q in G[k]]+K if kk in G for e in G[kk] if np.hypot(*(pos[kk]-pos[k]))<900):best=(d,k)
    return best[1]
W=[nr(100,850,'KN 5 Road',1,-.1),nr(620,650,'KG 9 Avenue',.2,-1),nr(330,-300,'KG 13 Avenue',-.2,-1),nr(-60,-960,'KG 13 Avenue',-1,-.3),nr(-600,-800,'KG 548 Street',-1,1),nr(-700,30,'KG 7 Avenue',1,1)]
print([pos[w]-o for w in W]);W.append(W[0]);E=[]
for a,b in zip(W,W[1:]):
    s=path(a,b);print([f"{e[3]}:{e[1]:.0f}{'>' if e[5] else ''}" for e in s]);E+=s
R=np.vstack([e[2][:-1] for e in E]);nm=[e[3] for e in E for _ in range(len(e[2])-1)]
L=np.hypot(*(np.roll(R,-1,0)-R).T).sum();print('length',L,'bounds',R.min(0),R.max(0));np.save('route_raw.npy',R);json.dump(nm,open('route_names.json','w'))
Wd=1600;S=1300;im=Image.new('RGB',(Wd,Wd),'white');d=ImageDraw.Draw(im);f=lambda p:[((x+S)/(2*S)*Wd,(z+S)/(2*S)*Wd) for x,z in p]
for k in G:
    for e in G[k]:d.line(f(e[2]),fill={'primary':'#e07000','secondary':'#c9a800','tertiary':'#2a7'}.get(e[4],'#bbb'),width=3)
d.line(f(np.vstack([R,R[:1]])),fill='#d0f',width=2);d.ellipse([v-6 if i<2 else v+6 for i,v in enumerate(f(R[:1])[0]*2)],fill='red');im.save('route.png')
