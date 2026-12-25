// Builder for the small roadside objects and vehicles: one shared geometry, a few levels of detail per object, and the one material that paints them all.
import {THREE,fx} from './core.js';
import {REC,PER} from './street_multi.js';
import {LAMP_F} from './street_people.js';
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
/** Surface kinds, stored per vertex. Colours are sRGB hex. */
export const R={flat:0,paint:1,c1:2,c2:3,metal:4,glass:5,head:6,tail:7,sign:8,plastic:9,cloth:10,amber:11,weave:12,fruit:13,coat:14,wood:15,flag:16,skin:17};
const rgb=h=>{const c=new THREE.Color(h);return[c.r,c.g,c.b]};
export class Kit{
  constructor(){this.P=[];this.N=[];this.C=[];this.S=[];this.W=[];this.I=[];this.parts={};this.m=new THREE.Matrix4();this.lod=0;this.col=[1,1,1];this.reg=0;this.piv=[0,0,0,0];this.n=0}
  /** `f(lod)` is called for each level; what it adds becomes that level of part `name`. */
  part(name,f,lods=3){const L=[];for(let l=0;l<lods;l++){this.lod=l;this.at();this.pivot();const s=this.I.length;f(l);L.push([s,this.I.length-s])}while(L.length<3)L.push(L[L.length-1]);this.parts[name]=L}
  at(x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=sx,sz=sx){this.m.compose(V(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz,'YXZ')),V(sx,sy,sz));return this}
  use(col,reg=0){this.col=typeof col=='object'?col:rgb(col);this.reg=reg;return this}
  pivot(x=0,y=0,z=0,k=0){this.piv=[x,y,z,k];return this}
  /** Points and triangles; corners sharper than `crease` degrees stay sharp. */
  mesh(P,T,{crease=38,uv,ao}={}){const p=P.map(a=>V(a[0],a[1],a[2]).applyMatrix4(this.m)),flip=this.m.determinant()<0,F=[],A=Array.from({length:p.length},()=>[]),e=V(),g=V(),cs=Math.cos(crease*Math.PI/180);
    for(const t of T){const[a,b,c]=flip?[t[0],t[2],t[1]]:t,n=V().crossVectors(e.subVectors(p[b],p[a]),g.subVectors(p[c],p[a])),l=n.length();if(l<1e-10)continue;const f={a:[a,b,c],n,u:n.clone().divideScalar(l)};F.push(f);A[a].push(f);A[b].push(f);A[c].push(f)}
    // vertices that sit on the same spot (poles, seams) share their faces
    const key=v=>`${Math.round(v.x*2e3)},${Math.round(v.y*2e3)},${Math.round(v.z*2e3)}`,G=new Map();p.forEach((v,i)=>{const k=key(v);if(!G.has(k))G.set(k,[]);G.get(k).push(...A[i])});const J=p.map(v=>G.get(key(v))),seen=new Map();
    for(const f of F)for(const i of f.a){e.set(0,0,0);for(const q of J[i])if(q.u.dot(f.u)>cs)e.add(q.n);e.normalize();const k=i+','+Math.round(e.x*60)+','+Math.round(e.y*60)+','+Math.round(e.z*60);let j=seen.get(k);
      if(j===undefined){j=this.n++;seen.set(k,j);this.P.push(p[i].x,p[i].y,p[i].z);this.N.push(e.x*127|0,e.y*127|0,e.z*127|0,0);const c=this.col,a=ao?ao[i]:1;this.C.push(...c.map(v=>Math.round(Math.sqrt(Math.min(1,v*a))*255)),this.reg);const u=uv?uv[i]:[0,0];this.S.push(u[0],u[1]);this.W.push(...this.piv)}this.I.push(j)}
    return this}
  box(x,y,z,w,h,d,o={}){const P=[],uv=[],T=[];const f=[[0,1],[0,-1],[1,1],[1,-1],[2,1],[2,-1]],s=[w/2,h/2,d/2];for(const[a,q]of f){const b=(a+1)%3,c=(a+2)%3,n=P.length;for(const[i,j]of[[-1,-1],[1,-1],[1,1],[-1,1]]){const v=[0,0,0];v[a]=q*s[a];v[b]=i*s[b]*q;v[c]=j*s[c];P.push([v[0]+x,v[1]+y,v[2]+z]);uv.push([i*.5+.5,j*.5+.5])}T.push([n,n+1,n+2],[n,n+2,n+3])}return this.mesh(P,T,{uv,...o})}
  /** Box with rounded edges. */
  rbox(x,y,z,w,h,d,r=.03){if(this.lod)return this.box(x,y,z,w,h,d);const P=[],T=[],s=[w/2,h/2,d/2];r=Math.min(r,...s);const N=2;for(let j=0;j<=N*2+1;j++){const a=(Math.min(j,N)+Math.max(0,j-N-1))/(N*2)*Math.PI-Math.PI/2,yy=(j<=N?-1:1)*(s[1]-r)+Math.sin(a)*r,rr=Math.cos(a)*r;for(let c=0;c<4;c++)for(let k=0;k<=N;k++){const b=(c+k/N)*Math.PI/2,sx=[1,-1,-1,1][c],sz=[1,1,-1,-1][c];P.push([x+sx*(s[0]-r)+Math.cos(b)*rr,y+yy,z+sz*(s[2]-r)+Math.sin(b)*rr])}}
    const M=4*(N+1),Rw=N*2+2;for(let j=0;j<Rw-1;j++)for(let i=0;i<M;i++){const a=j*M+i,b=j*M+(i+1)%M;T.push([a,b+M,b],[a,a+M,b+M])}for(let i=1;i<M-1;i++){T.push([0,i,i+1]);const q=(Rw-1)*M;T.push([q,q+i+1,q+i])}return this.mesh(P,T,{crease:50})}
  /** Surface of revolution about y (or `ax`='x'): profile of [radius,height]. */
  lathe(pro,seg,{ax='y',uv=false,crease=38,a0=0,a1=Math.PI*2}={}){const P=[],T=[],U=[],n=pro.length,full=a1-a0>6.28;for(let i=0;i<=seg;i++){const a=a0+(a1-a0)*i/seg,s=Math.sin(a),c=Math.cos(a);for(let k=0;k<n;k++){const[r,h]=pro[k];P.push(ax=='y'?[s*r,h,c*r]:[h,c*r,s*r]);U.push([i/seg,k/(n-1)])}}
    for(let i=0;i<seg;i++)for(let k=0;k<n-1;k++){const a=i*n+k,b=a+n;T.push([a,b,b+1],[a,b+1,a+1])}return this.mesh(P,T,{crease,uv:uv?U:undefined})}
  ell(x,y,z,rx,ry=rx,rz=rx,su=[10,7,5][this.lod],sv=[7,5,3][this.lod]){const P=[],T=[];for(let j=0;j<=sv;j++)for(let i=0;i<su;i++){const a=i/su*Math.PI*2,b=(j/sv-.5)*Math.PI;P.push([x+Math.cos(b)*Math.sin(a)*rx,y+Math.sin(b)*ry,z+Math.cos(b)*Math.cos(a)*rz])}for(let j=0;j<sv;j++)for(let i=0;i<su;i++){const a=j*su+i,b=j*su+(i+1)%su;T.push([a,b,b+su],[a,b+su,a+su])}return this.mesh(P,T,{crease:80})}
  tube(pts,r,seg=[7,5,3][this.lod],closed=false){const p=pts.map(a=>V(...a)),n=p.length,P=[],T=[],d=V(),x=V(),y=V();let up=V(.31,.92,.23);for(let k=0;k<n;k++){d.subVectors(p[closed?(k+1)%n:Math.min(k+1,n-1)],p[closed?(k-1+n)%n:Math.max(k-1,0)]).normalize();x.crossVectors(d,up);if(x.lengthSq()<.02)x.crossVectors(d,V(1,0,0));x.normalize();y.crossVectors(d,x);up=y.clone().negate();const q=Array.isArray(r)?r[k]:r;for(let i=0;i<seg;i++){const a=i/seg*Math.PI*2;P.push([p[k].x+q*(x.x*Math.cos(a)+y.x*Math.sin(a)),p[k].y+q*(x.y*Math.cos(a)+y.y*Math.sin(a)),p[k].z+q*(x.z*Math.cos(a)+y.z*Math.sin(a))])}}
    for(let k=0;k<(closed?n:n-1);k++)for(let i=0;i<seg;i++){const a=k*seg+i,b=k*seg+(i+1)%seg,c=((k+1)%n)*seg;T.push([a,b,c+(i+1)%seg],[a,c+(i+1)%seg,c+i])}if(!closed)for(let i=1;i<seg-1;i++){T.push([0,i+1,i]);const q=(n-1)*seg;T.push([q,q+i,q+i+1])}return this.mesh(P,T,{crease:seg<5?20:60})}
  /** Flat picture from the sign sheet: cell in 1/1024 units. */
  sign(x,y,z,w,h,ry,[u,v,uw,vh],rx=0){const m=this.m.clone();this.m.multiply(new THREE.Matrix4().compose(V(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,0,'YXZ')),V(1,1,1)));this.reg=R.sign;this.mesh([[-w/2,-h/2,0],[w/2,-h/2,0],[w/2,h/2,0],[-w/2,h/2,0]],[[0,1,2],[0,2,3]],{uv:[[u,v+vh],[u+uw,v+vh],[u+uw,v],[u,v]].map(q=>[q[0]/1024,q[1]/1024])});this.m.copy(m);return this}
  geometry(){const g=new THREE.BufferGeometry(),f=(n,a,T,k,o)=>g.setAttribute(n,new THREE.BufferAttribute(new T(a),k,o));f('position',this.P,Float32Array,3);f('normal',this.N,Int8Array,4,true);f('aC',this.C,Uint8Array,4,false);f('aS',this.S,Float32Array,2);f('aW',this.W,Float32Array,4);g.setIndex(new THREE.BufferAttribute(new(this.n>65535?Uint32Array:Uint16Array)(this.I),1));return g}
}
export const TN=8; // texels per record: matrix (3), colour a + body type, colour b + mover, wheel turn/steer/lights/brake, lamp, indicator/seed/-/-
const VP=REC(TN,PER)+/*glsl*/`mat3 gPR;vec3 gPV;
void pivot(vec4 w){gPR=mat3(1.);gPV=w.xyz;if(w.w<.5)return;vec4 q=rec(5);float r=0.,s=0.,z=0.;if(w.w<2.5)r=q.x/max(w.y,.05);if(w.w>1.5&&w.w<3.5)s=q.y;if(w.w>3.5&&w.w<4.5)r=q.x*1.05;if(w.w>4.5&&w.w<5.5){float t=uTime*.45+rec(7).y*40.;r=.10*sin(t)+.5*smoothstep(.3,.9,sin(t*.31));s=.25*sin(t*.37);}if(w.w>5.5)z=.12*sin(uTime*2.1+rec(7).y*9.);
  float a=cos(r),b=sin(r),c=cos(s),d=sin(s),e=cos(z),f=sin(z);gPR=mat3(c,0.,-d,0.,1.,0.,d,0.,c)*mat3(1.,0.,0.,0.,a,b,0.,-b,a)*mat3(e,f,0.,-f,e,0.,0.,0.,1.);}
`;
const MATX='recInit();pivot(aW);vec4 q0=rec(0),q1=rec(1),q2=rec(2);mat4 batchingMatrix=mat4(q0.x,q1.x,q2.x,0.,q0.y,q1.y,q2.y,0.,q0.z,q1.z,q2.z,0.,q0.w,q1.w,q2.w,1.);';
/** Number of vec4 per vehicle body, see BODY in js/street_cars.js. */
export const BN=11;
export function kitMaterial(uni,bodies){
  const u={...uni,uBody:{value:bodies}},FP=/*glsl*/`varying vec3 vR,vN0;varying vec4 vC0,vLamp;varying vec2 vS;flat varying vec4 cA,cB,cC,cD;uniform sampler2D uSign;uniform vec4 uBody[${bodies.length}];uniform vec4 uCar;uniform vec3 uCarF;float pRg,pMt,pRt,pTr;vec3 pEm;
`+LAMP_F+/*glsl*/`
float rrect(vec2 p,vec2 c,vec2 h,float r){vec2 q=abs(p-c)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float edge(vec2 p,vec2 a,vec2 b){vec2 d=b-a;return dot(p-a,vec2(d.y,-d.x))/length(d);}
float smax(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return max(a,b)+h*h*k*.25;}
float cov(float d){return clamp(.5-d/max(fwidth(d),.0005),0.,1.);}
float line(float d,float w){float f=max(fwidth(d),.0005);return clamp((w-abs(d))/f+.5,0.,1.)*min(1.,w*2./f+.15);}
// everything drawn on a car body: windows, joints, lamps, grille; body coordinates in metres, +z is the front
vec3 body(vec3 col){int b=int(cA.w+.5)*${BN};vec4 A=uBody[b],B=uBody[b+1],W=uBody[b+2],RW=uBody[b+3],HL=uBody[b+4],TL=uBody[b+5],GR=uBody[b+6],WH=uBody[b+7],D=uBody[b+8],E=uBody[b+9],K=uBody[b+10];vec3 p=vR,n=normalize(vN0);float ax=abs(p.x),side=smoothstep(.50,.62,abs(n.x)),up=n.y;pRg=.24;pMt=.0;
  vec2 q=p.zy;col*=mix(.80,1.,smoothstep(E.w,E.w+.55,p.y));
  // band along the flank of a bus
  if(K.x>0.){float w=cov(abs(q.y-K.x-.10*smoothstep(K.z,K.z+1.6,q.x)*K.w)-K.y);col=mix(col,cB.rgb,w*step(ax*.0,1.));}
  float gl=1e3,fr=0.;
  {float d=smax(smax(edge(q,A.xy,A.zw),edge(q,A.zw,B.xy),.05),smax(edge(q,B.xy,B.zw),edge(q,B.zw,A.xy),.05),.05);float s=cov(d);float pl=0.;for(int i=0;i<4;i++){float z=D[i];if(z>-50.)pl=max(pl,cov(abs(q.x-z)-E.z));}
   float rim=cov(d-.018)*side;col=mix(col,vec3(.012),rim*.95);fr=max(fr,s*(1.-pl)*side);}
  if(p.z>W.w){float t=clamp((p.y-W.x)/(W.y-W.x),0.,1.),hw=mix(W.z,W.z*E.x,t);float d=smax(smax(W.x-p.y,p.y-W.y,.06),ax-hw,.10);float f=smoothstep(.12,.3,n.z)*step(0.,1.-side*.8);col=mix(col,vec3(.012),cov(d-.03)*f*(1.-side));fr=max(fr,cov(d)*f*(1.-side));}
  if(p.z<RW.w){float t=clamp((p.y-RW.x)/(RW.y-RW.x),0.,1.),hw=mix(RW.z,RW.z*E.x,t);float d=smax(smax(RW.x-p.y,p.y-RW.y,.06),ax-hw,.10);float f=smoothstep(.12,.3,-n.z);col=mix(col,vec3(.012),cov(d-.02)*f*(1.-side));fr=max(fr,cov(d)*f*(1.-side));}
  // door joints, handles, sill
  {float j=0.;for(int i=0;i<4;i++){float z=D[i];if(z>-50.)j=max(j,line(q.x-z,.005)*step(E.w+.10,q.y)*step(q.y,A.y+.1));}float dk=0.;if(K.w<.5){j=max(j,line(q.x-A.x+.02,.005)*step(E.w+.10,q.y)*step(q.y,A.y+.02));for(int i=0;i<2;i++){float z=D[i];if(z>-50.)dk=max(dk,cov(rrect(q,vec2(z+.17,A.y-.12),vec2(.085,.014),.013)));}}col*=1.-.85*j*side;col=mix(col,vec3(.05),dk*side);}
  // wheel arches, lower trim
  for(int i=0;i<2;i++){vec2 c=vec2(i==0?WH.x:WH.y,WH.z);float d=length(q-c)-WH.z-WH.w;float a=cov(d)*step(.30,abs(n.x));col=mix(col,vec3(.004),a);pRg=mix(pRg,.95,a);float r=cov(abs(d-.02)-.02)*side*GR.w;col=mix(col,vec3(.03),r);}
  float tr=smoothstep(E.w+.075,E.w+.07,p.y)*(1.-step(.8,-up));col=mix(col,vec3(.018),tr);pRg=mix(pRg,.7,tr);
  // grille with bars
  if(n.z>.2&&p.z>0.){float d=rrect(p.xy,vec2(0.,GR.y),vec2(GR.x,GR.z),.05);float g=cov(d);float k=fract(p.y*22.);col=mix(col,mix(vec3(.006),vec3(.08),smoothstep(.6,.7,k)*(1.-smoothstep(.95,1.,k))*.8),g);col=mix(col,vec3(.55),cov(abs(d)-.007)*.6*(1.-K.w));pRg=mix(pRg,.4,g);
    float lo=cov(rrect(p.xy,vec2(0.,E.w+.17),vec2(GR.x*1.05,.055),.03));col=mix(col,vec3(.008),lo);}
  // lamps
  {float d=rrect(vec2(ax,p.y),HL.xy,HL.zw,.04);float m=cov(d)*step(WH.x,p.z)*step(.12,n.z);if(m>0.){vec2 l=(vec2(ax,p.y)-HL.xy)/HL.zw;float c=smoothstep(.75,.55,length(vec2(fract(l.x+1.)-.5,l.y*.5)*vec2(1.,1.)*2.));col=mix(col,mix(vec3(.05,.055,.06),vec3(.55,.58,.62),c),m);pRg=mix(pRg,.08,m);pEm+=vec3(1.,.93,.80)*m*cC.z*(.6+7.*c);
     float am=m*smoothstep(.55,.8,l.x)*step(.5,sign(p.x)*-cD.x);pEm+=vec3(1.,.35,.02)*am*3.*step(.5,fract(uTime*1.45));}}
  {float d=rrect(vec2(ax,p.y),TL.xy,TL.zw,.03);float m=cov(d)*step(p.z,WH.y)*step(.12,-n.z);if(m>0.){float l=(p.y-TL.y)/TL.w;vec3 c=vec3(.42,.012,.010);float w=smoothstep(.1,.0,abs(l+.45)-.18);c=mix(c,vec3(.5,.16,.02),w);col=mix(col,c,m);pRg=mix(pRg,.12,m);pEm+=vec3(1.,.02,.01)*m*(1.-w)*(cC.z*.55+cC.w*4.5);pEm+=vec3(1.,.33,.02)*m*w*3.*step(.5,sign(p.x)*-cD.x)*step(.5,fract(uTime*1.45));}}
  if(fr>0.){vec3 g=vec3(.010,.013,.014);float in_=smoothstep(.0,.35,p.y-A.y);col=mix(col,g*(1.4-in_*.7),fr);pRg=mix(pRg,.045,fr);pMt*=1.-fr;}
  return col;}`,
  MAP=/*glsl*/`int K=int(vC0.w+.5);vec3 col=vC0.rgb*vC0.rgb;pRg=.82;pMt=0.;pRt=0.;pTr=0.;pEm=vec3(0.);
  if(K==1)col=body(cA.rgb);else if(K==2){col=cA.rgb*col;pRg=.42;}else if(K==3){col=cB.rgb*col;pRg=.45;}else if(K==4){pMt=.85;pRg=.32;}else if(K==5){pRg=.05;col=vec3(.012,.015,.016);}
  else if(K==6){pRg=.08;pEm=vec3(1.,.93,.80)*cC.z*7.;}else if(K==7){pRg=.12;pEm=vec3(1.,.02,.01)*(cC.z*.7+cC.w*5.);}else if(K==11){pRg=.12;pEm=vec3(1.,.33,.02)*3.*step(.5,fract(uTime*1.45))*step(.5,sign(vR.x)*-cD.x);}
  else if(K==8){vec4 t=texture2D(uSign,vS+vec2(0.,cD.w));col=pow(t.rgb,vec3(2.2))*.82;pRg=.5;pRt=.25;}else if(K==9)pRg=.38;
  else if(K==10){float s=step(.5,fract(vS.x*4.));col=mix(cA.rgb,cB.rgb,s);pTr=.5;col*=.9+.1*sin(vS.x*50.);}
  else if(K==12){vec2 q=vec2(atan(vR.x,vR.z)*3.,vR.y*30.);float w=.5+.5*sin(q.x*9.+floor(q.y)*3.14)*sin(fract(q.y)*3.14);col*=.55+.6*w;}
  else if(K==13){vec3 n=texture2D(uNoise,vR.xz*2.7+vR.y*1.9).rgb;col*=.72+.56*n.g;pRg=.45;}
  else if(K==14){vec3 n=texture2D(uNoise,vR.zy*.9+vR.x*.3+cD.y).rgb;vec3 c=cA.rgb*col;col=mix(c*(.75+.5*n.b),cB.rgb,smoothstep(.02,.05,n.r-.5-cD.z));pRg=.75;}
  else if(K==15){float n=texture2D(uNoise,vec2(vR.x+vR.y,vR.z)*vec2(.4,.4)+vS*.7).g;col*=.7+.6*n;}
  else if(K==16){vec2 u=vS;col=u.y>.5?vec3(0.,.356,.730):u.y>.25?vec3(.955,.644,.014):vec3(.014,.117,.046);vec2 s=(u-vec2(.80,.76))*vec2(1.5,1.);float r=length(s),a=atan(s.y,s.x);col=mix(col,vec3(.783,.516,.001),max(step(r,.055),step(r,.115)*step(.068,r)*step(abs(fract(a*24./6.2832)-.5),.5-(r-.068)*8.)));pTr=.45;}
  if(K!=5&&K!=8&&K!=1)col*=1.-.30*uWet;diffuseColor.rgb=col;`;
  const vary='transformed=gPR*(transformed-gPV)+gPV;vR=position;vS=aS;vC0=aC*vec4(vec3(1./255.),1.);cA=rec(3);cB=rec(4);cC=rec(5);cD=rec(7);vLamp=rec(6);';
  const mat=fx(new THREE.MeshStandardMaterial({roughness:.8,envMapIntensity:1,side:THREE.FrontSide}),{key:'street-kit',u,v:[['batching_pars_vertex','attribute vec4 aC,aW;attribute vec2 aS;varying vec3 vR,vN0;varying vec4 vC0,vLamp;varying vec2 vS;flat varying vec4 cA,cB,cC,cD;uniform float uTime;\n'+VP],['batching_vertex',MATX,'replace'],['beginnormal_vertex','objectNormal=gPR*objectNormal;vN0=normal;'],['begin_vertex',vary]],fp:FP,
    f:[['map_fragment',MAP],['roughnessmap_fragment','roughnessFactor=mix(pRg,pRg*.6,uWet);'],['metalnessmap_fragment','metalnessFactor=pMt;'],
    ['lights_fragment_end',`{float e=dot(reflectedLight.directDiffuse,vec3(.33))/max(dot(material.diffuseColor,vec3(.33)),.004),k=1./(1.+e*2.2*uNight);reflectedLight.directDiffuse*=k;reflectedLight.directSpecular*=k*k;} // a headlight beam dims as an eye would dim it: the light is held back, so paint and cloth keep their contrast
{vec3 wn=normal*mat3(viewMatrix),lp=lampOn(wn);reflectedLight.directDiffuse+=lp*material.diffuseColor;reflectedLight.directSpecular+=lp*.02;
      if(pTr>0.)reflectedLight.directDiffuse+=directLight.color*saturate(-dot(normal,directLight.direction)+.2)*material.diffuseColor*pTr*.32;}`],
    ['opaque_fragment','{vec3 r=max(outgoingLight-totalEmissiveRadiance,0.);float l=max(r.r,max(r.g,r.b));if(uNight>0.&&l>.43)r*=mix(1.,(.43+.36*(1.-exp((.43-l)*.6)))/l,uNight);outgoingLight=r+totalEmissiveRadiance;}\n#include <opaque_fragment>','replace'],['emissivemap_fragment','totalEmissiveRadiance+=pEm*(.35+.65*uNight)*(1.-uStars*.55);if(pRt>0.&&uNight>0.)totalEmissiveRadiance+=diffuseColor.rgb*pRt*retro();'],['dithering_fragment','if(cB.w>.5)gl_FragColor.a=0.;']]});
  const depth=fx(new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking}),{key:'street-kitd',u,v:[['batching_pars_vertex','attribute vec4 aW;uniform float uTime;\n'+VP],['batching_vertex',MATX,'replace'],['begin_vertex','transformed=gPR*(transformed-gPV)+gPV;']]});
  return{mat,depth}}
