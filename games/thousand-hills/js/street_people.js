// People: MakeHuman bodies (CC0, baked by tools/build_street.py), posed by small procedural clips that are stored as bone matrices in a texture.
import {THREE,U,fx,loadJSON,texture,clamp,lerp,sstep,rng} from './core.js';
import {Multi,f32tex,REC,PER} from './street_multi.js';
import {Kit} from './street_kit.js';
const b64=(s,T)=>{const b=atob(s),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return new T(a.buffer)};
// ---------------------------------------------------------------- poses
const F=24; // frames per clip
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),TAU=Math.PI*2,sin=Math.sin,cos=Math.cos;
const step=(t,a,b)=>{t=clamp((t-a)/(b-a));return t*t*(3-2*t)};
/** Every clip returns joint targets for time t in 0..1, in metres for a person 1.81 m tall. Hands: [x,y,z] in the chest's frame at rest; feet: ankle position. x is the person's left. */
const stand=(o={})=>({pel:[0,-.012,0],pr:[0,0,0],sp:[.02,0,0],ch:[-.02,0,0],hd:[0,0,0],fl:[.115,.082,-.02],fr:[-.105,.082,.035],flp:[0,.14],frp:[0,-.16],hl:[.245,.80,.09],hr:[-.245,.80,.09],el:[.35,-.1,-1],er:[-.35,-.1,-1],...o});
const gait=(t,o={})=>{ // one full cycle, two steps
  const foot=p=>{p=(p%1+1)%1;if(p<.60){const u=p/.60;return[.37-.76*u,.082+.075*step(u,.78,1)*.95+.012*step(u,.12,0),(u<.12?-.32*(1-u/.12):0)+.62*step(u,.74,1)]}const u=(p-.60)/.40;return[lerp(-.39,.37,step(u,-.05,.98)),.082+.071*(1-u)+.085*sin(u*Math.PI),lerp(.62,-.32,step(u,.0,.85))]};
  const L=foot(t),R=foot(t+.5),a=t*TAU,k=o.arm??1;return stand({pel:[.018*sin(a+.5),-.030+.018*cos(a*2+.5),0],pr:[.03,.09*cos(a),.03*sin(a+.4)],sp:[.03,-.05*cos(a),-.02*sin(a)],ch:[-.02,-.12*cos(a),0],hd:[0,.06*cos(a),0],fl:[.085,L[1],L[0]],fr:[-.085,R[1],R[0]],flp:[L[2],.06],frp:[R[2],-.06],
    hl:[.235,.83+.03*cos(a),.09-.24*k*cos(a)],hr:[-.235,.83-.03*cos(a),.09+.24*k*cos(a)],...o.o})};
const br=t=>sin(t*TAU);
export const CLIPS={
  idle:{s:.22,f:t=>stand({pel:[.028,-.016,0],pr:[0,.04,-.035],sp:[.02+.008*br(t),0,.03],hd:[.04*sin(t*TAU),.28*sin(t*TAU+1)*step(sin(t*TAU),-.3,.3),0],hl:[.27,.80,.08],hr:[-.235,.80+.004*br(t),.10]})},
  hips:{s:.2,f:t=>stand({pel:[-.03,-.018,0],pr:[0,-.05,.04],sp:[.02+.008*br(t),0,-.03],hd:[.05,-.25*sin(t*TAU),0],hl:[.175,1.035,.10],el:[1,0,-.55],hr:[-.24,.80,.11]})},
  fold:{s:.2,f:t=>stand({sp:[.0+.008*br(t),0,0],ch:[.03,0,0],hd:[.06,.22*sin(t*TAU),0],hl:[-.10,1.24,.215],hr:[.10,1.205,.235],el:[.7,-.9,-.1],er:[-.7,-.9,-.1]})},
  back:{s:.16,f:t=>stand({sp:[-.02+.006*br(t),0,0],hd:[.0,.35*sin(t*TAU),0],hl:[.04,.93,-.15],hr:[-.04,.92,-.16],el:[1,.1,-.5],er:[-1,.1,-.5]})},
  talk:{s:.5,f:t=>stand({pel:[.02,-.014,0],pr:[0,.05,-.03],sp:[.03,.04*sin(t*TAU),0],hd:[.05*sin(t*TAU*2),.10*sin(t*TAU),.04],hl:[.20,1.10+.07*sin(t*TAU*2),.33+.03*cos(t*TAU)],el:[.6,-.8,-.4],hr:[-.21+.05*sin(t*TAU),1.12+.10*sin(t*TAU+1.),.30],er:[-.6,-.8,-.4]})},
  phone:{s:.25,f:t=>stand({pel:[-.02,-.014,0],sp:[.03,0,0],hd:[.07,-.18+.1*sin(t*TAU),-.10],hr:[-.125,1.60,.075],er:[-1,-.6,.25],hl:[.17,1.03,.20],el:[.8,-.6,-.4]})},
  walk:{s:1,f:t=>gait(t)},
  brisk:{s:1,f:t=>gait(t,{arm:1.25})},
  carry:{s:1,f:t=>gait(t,{o:{hr:[-.13,1.90,.05],er:[-1,-.15,-.1],hd:[-.02,0,0]}})}, // a load on the head, one hand up
  carry2:{s:1,f:t=>gait(t,{o:{hd:[-.02,0,0]}})}, // the load balanced without hands
  umbw:{s:1,f:t=>gait(t,{o:{hr:[-.15,1.24+.008*cos(t*TAU*2),.24],er:[-.5,-1,-.2]}})},
  umb:{s:.2,f:t=>stand({pel:[.026,-.016,0],pr:[0,.04,-.03],hd:[.02,.25*sin(t*TAU),0],hr:[-.15,1.24+.004*br(t),.24],er:[-.5,-1,-.2]})},
  wave:{s:.95,f:t=>stand({pel:[.02,-.014,0],pr:[0,0,-.03],sp:[-.02,0,.03],ch:[-.03,-.06,.03],hd:[-.04,-.05,0],hr:[-.30+.13*sin(t*TAU),1.93-.03*Math.abs(sin(t*TAU)),.12],er:[-1,-.2,-.2],hl:[.25,.82,.10]})},
  cheer:{s:1.25,f:t=>{const j=Math.max(0,sin(t*TAU)),y=.055*j;return stand({pel:[0,-.055+.11*j*.9,0],sp:[-.05,0,0],ch:[-.06,.06*sin(t*TAU),0],hd:[-.08,0,0],fl:[.125,.082+y*.7,-.01],fr:[-.125,.082+y*.7,.02],flp:[y*7,.14],frp:[y*7,-.14],hl:[.30+.08*sin(t*TAU*2),1.95+.05*j,.08],hr:[-.30+.08*sin(t*TAU*2+.6),1.97+.05*j,.10],el:[1,-.2,-.2],er:[-1,-.2,-.2]})}},
  flag:{s:.8,f:t=>stand({pel:[.02,-.014,0],sp:[-.02,.05*sin(t*TAU),.02],ch:[-.03,.08*sin(t*TAU),.03],hd:[-.03,0,0],hr:[-.27+.17*sin(t*TAU),1.80+.05*cos(t*TAU*2),.24],er:[-1,-.4,-.1],hl:[.25,.82,.10]})},
  clap:{s:1.9,f:t=>{const o=.04+.075*(.5-.5*cos(t*TAU));return stand({sp:[0,0,0],hd:[0,.08*sin(t*TAU),0],hl:[o,1.30,.36],hr:[-o,1.31,.35],el:[1,-.7,-.2],er:[-1,-.7,-.2]})}},
  serve:{s:.3,f:t=>stand({sp:[.10,0,0],ch:[.06,.05*sin(t*TAU),0],hd:[.16,.22*sin(t*TAU+.6),0],hl:[.20+.05*sin(t*TAU),1.02,.40],hr:[-.17-.04*cos(t*TAU),1.02+.03*sin(t*TAU*2),.38],el:[.8,-.6,-.4],er:[-.8,-.6,-.4]})},
  sweep:{s:.55,f:t=>{const a=sin(t*TAU);return stand({pel:[.02*a,-.07,-.03],pr:[.14,.16*a,0],sp:[.26,.05*a,0],ch:[.10,.10*a,0],hd:[-.02,-.10*a,0],fl:[.17,.082,.10],fr:[-.16,.082,-.14],flp:[0,.2],frp:[.12,-.3],hl:[.10+.20*a,1.16,.36],hr:[-.06+.09*a,1.42,.22],el:[.8,-.6,-.3],er:[-.9,-.3,-.3]})}},
  pick:{s:.65,f:t=>{const a=sin(t*TAU),b=cos(t*TAU);return stand({pel:[0,-.05,-.05],pr:[.16,0,0],sp:[.20,.04*a,0],ch:[.10,.06*a,0],hd:[.12,.06*a,0],hl:[.16+.05*a,.96+.05*b,.50],hr:[-.16+.05*b,.96-.05*a,.50],el:[.8,-.5,-.4],er:[-.8,-.5,-.4]})}},
  halt:{s:.3,f:t=>stand({sp:[-.01,0,0],hd:[0,.30*sin(t*TAU),0],hl:[.62,1.44+.03*br(t),.16],el:[0,-1,-.1],hr:[-.22,1.05,.20],er:[-.8,-.5,-.6]})}, // officer: one arm held out to the side
  lead:{s:.45,f:t=>{const a=.5-.5*cos(t*TAU);return stand({hd:[0,.3,0],hl:[.60,1.46,.14],el:[0,-1,-.1],hr:[-.30+.14*a,1.40+.10*a,.48-.20*a],er:[-.5,-1,-.3]})}},
  // seated: the origin is the ground point under the seat
  sit:{s:.2,f:t=>stand({pel:[0,-.50,-.02],pr:[-.05,0,0],sp:[.10+.008*br(t),0,0],ch:[.05,0,0],hd:[-.02,.35*sin(t*TAU),0],fl:[.17,.082,.42],fr:[-.16,.082,.38],flp:[0,.2],frp:[0,-.2],hl:[.15,.98,.36],hr:[-.15,.97,.36],el:[1,-.4,-.3],er:[-1,-.4,-.3],world:1})},
  // on the motorcycle: the origin is on the ground between the wheels, the seat is 0.80 m high
  ride:{s:.3,f:t=>stand({pel:[0,-.115,-.20],pr:[.05,0,0],sp:[.09,0,0],ch:[.05,0,0],hd:[-.12,.10*sin(t*TAU),0],fl:[.165,.36,.02],fr:[-.165,.36,.02],flp:[.02,.10],frp:[.02,-.10],kl:[.55,0,1],kr:[-.55,0,1],hl:[.345,1.03,.42],hr:[-.345,1.03,.42],el:[1,-.45,-.5],er:[-1,-.45,-.5],world:1,grip:1})},
  pass:{s:.3,f:t=>stand({pel:[0,-.075,-.56],pr:[.0,0,0],sp:[.05,0,0],ch:[.03,0,0],hd:[-.02,.35*sin(t*TAU),0],fl:[.18,.42,-.32],fr:[-.18,.42,-.32],flp:[.05,.15],frp:[.05,-.15],kl:[.75,0,1],kr:[-.75,0,1],hl:[.20,.97,-.16],hr:[-.20,.97,-.16],el:[1,-.3,-.6],er:[-1,-.3,-.6],world:1})},
  wait:{s:.18,f:t=>stand({pel:[0,-.115,-.22],pr:[-.04,0,0],sp:[.10+.006*br(t),.10,0],ch:[.05,.06,0],hd:[.02,.45*sin(t*TAU),0],fl:[.30,.082,-.02],fr:[-.165,.36,.02],flp:[0,.25],frp:[.02,-.10],kl:[.6,0,1],kr:[-.55,0,1],hl:[.20,.98,.10],hr:[-.345,1.03,.42],el:[1,-.3,-.5],er:[-1,-.45,-.5],world:1})},
  // on the bicycle: saddle 0.90 m, pedals turn once per cycle
  pedal:{s:1,f:t=>{const a=t*TAU,p=(q,x)=>[x,.40+.165*cos(q),.12+.165*sin(q)];return stand({pel:[0,-.03,-.20],pr:[.10,0,.03*sin(a)],sp:[.20,0,-.02*sin(a)],ch:[.12,0,0],hd:[-.20,0,0],fl:p(a,.10),fr:p(a+Math.PI,-.10),flp:[.12+.15*sin(a),.04],frp:[.12-.15*sin(a),-.04],kl:[.18,0,1],kr:[-.18,0,1],hl:[.26,1.06,.36],hr:[-.26,1.06,.36],el:[1,-.5,-.4],er:[-1,-.5,-.4],world:1})}},
  push:{s:1,f:t=>gait(t,{o:{pr:[.10,0,0],sp:[.10,0,0],hd:[-.08,0,0],hr:[-.46,1.03,.40],hl:[-.02,1.03,.34],el:[.8,-.6,-.4],er:[-.6,-.7,-.4]}})}, // walking beside a loaded bicycle
};
const NAMES=Object.keys(CLIPS);
/** Skinning matrices of all clips for one skeleton. */
function bake(J,D,row){const j=J.map(p=>V(...p)),k=j[3].y/1.561,W=48,E=new THREE.Euler(),M=()=>new THREE.Matrix4(),G=Array.from({length:16},M),X=V(),Y=V(),Z=V(),A=M(),B=M(),T=M(),Ti=M();
  const about=(out,parent,p,r)=>{E.set(r[0],r[1],r[2],'YXZ');T.makeTranslation(p.x,p.y,p.z);Ti.makeTranslation(-p.x,-p.y,-p.z);out.copy(parent).multiply(T).multiply(A.makeRotationFromEuler(E)).multiply(Ti)};
  const frame=(m,u,n)=>{X.copy(u).normalize();Z.copy(n).addScaledVector(X,-n.dot(X)).normalize();Y.crossVectors(Z,X);return m.makeBasis(X,Y,Z)};
  const u=V(),n=V(),u1=V(),n1=V(),e=V(),d=V(),pole=V();
  // two-bone chain: rest joints a-b-c, posed root s, target t; the middle joint bends towards `pole`
  const limb=(ia,ib,a,b,c,s,t,po)=>{const l1=a.distanceTo(b),l2=b.distanceTo(c);d.subVectors(t,s);let L=d.length();const mx=(l1+l2)*.9985;if(L>mx){t.copy(s).addScaledVector(d,mx/L);L=mx}d.divideScalar(L||1);const x=(l1*l1-l2*l2+L*L)/(2*L),h=Math.sqrt(Math.max(0,l1*l1-x*x));pole.copy(po).addScaledVector(d,-po.dot(d)).normalize();e.copy(s).addScaledVector(d,x).addScaledVector(pole,h);
    u.subVectors(b,a);n.crossVectors(u,d.subVectors(c,b));u1.subVectors(e,s);n1.crossVectors(u1,d.subVectors(t,e));if(n1.lengthSq()<1e-9)n1.crossVectors(u1,pole.negate());frame(B,u,n).transpose();frame(A,u1,n1);G[ia].copy(A).multiply(B).setPosition(0,0,0);X.copy(a).applyMatrix4(G[ia]);G[ia].setPosition(s.x-X.x,s.y-X.y,s.z-X.z);
    u.subVectors(c,b);u1.subVectors(t,e);frame(B,u,n).transpose();frame(A,u1,n1);G[ib].copy(A).multiply(B).setPosition(0,0,0);X.copy(b).applyMatrix4(G[ib]);G[ib].setPosition(e.x-X.x,e.y-X.y,e.z-X.z)};
  const I=M(),s=V(),t=V(),po=V();
  NAMES.forEach((nm,ci)=>{for(let f=0;f<F;f++){const p=CLIPS[nm].f(f/F);G[0].makeTranslation(p.pel[0]*k,p.pel[1]*k,p.pel[2]*k);about(G[0],G[0].clone(),j[0],p.pr);about(G[1],G[0],j[1],p.sp);about(G[2],G[1],j[2],p.ch);about(G[3],G[2],j[3],p.hd);
      for(const[a,h,q]of[[4,p.hl,p.el],[7,p.hr,p.er]]){s.copy(j[a]).applyMatrix4(G[2]);t.set(h[0]*k,h[1]*k,h[2]*k);if(!p.world)t.applyMatrix4(G[2]);po.set(...q);limb(a,a+1,j[a],j[a+1],j[a+2],s,t,po);G[a+2].copy(G[a+1])}
      for(const[a,h,r,q]of[[10,p.fl,p.flp,p.kl??[.12,0,1]],[13,p.fr,p.frp,p.kr??[-.12,0,1]]]){s.copy(j[a]).applyMatrix4(G[0]);t.set(h[0]*k,h[1]*k,h[2]*k);t.y+=j[a+2].y-.082*k;po.set(...q);limb(a,a+1,j[a],j[a+1],j[a+2],s,t,po);const out=Math.atan2(.18*Math.sign(j[a].x),1);E.set(r[0],r[1]-out*1.0,0,'YXZ');G[a+2].makeRotationFromEuler(E);X.copy(j[a+2]).applyMatrix4(G[a+2]);G[a+2].setPosition(t.x-X.x,t.y-X.y,t.z-X.z)}
      const o=(row+ci*F+f)*W*4;for(let b=0;b<16;b++){const m=G[b].elements;for(let r=0;r<3;r++)for(let c=0;c<4;c++)D[o+b*12+r*4+c]=m[c*4+r]}}});
  return G}
export const SK={M:0,F:1,C:2},HEIGHT={M:1.815,F:1.67,C:1.40};
// ---------------------------------------------------------------- the shader
export const LAMP_F=/*glsl*/`
// the nearest street lamp, seen from this object, plus what comes back from the pavement
vec3 lampOn(vec3 n){if(uLamp<=0.)return vec3(0.);vec3 d=vLamp.xyz-vWP;float r=dot(d,d);vec3 l=d*inversesqrt(max(r,1.));float k=pow(1.+max(0.,r-90.)/110.,-1.6);return vec3(1.,.60,.27)*uNight*vLamp.w*(k*(max(0.,dot(n,l)*.85+.15)*4.6+.30)+.10+.10*max(0.,-n.y));}
// vests and number plates send the headlight straight back
float retro(){vec3 d=vWP-uCar.xyz;float r=length(d);return smoothstep(.80,.97,dot(d/r,uCarF))*uNight*smoothstep(130.,15.,r)*.8;}`;
const VP=/*glsl*/`
attribute vec4 aS;attribute vec4 aB;varying vec3 vR;varying vec4 vS;varying vec4 vLamp;flat varying vec4 cA,cB,cC,cD,cE,cF;uniform highp sampler2D uBones;
mat4 bone(float r,float b){int x=int(b+.5)*3,y=int(r);vec4 a=texelFetch(uBones,ivec2(x,y),0),c=texelFetch(uBones,ivec2(x+1,y),0),d=texelFetch(uBones,ivec2(x+2,y),0);return mat4(a.x,c.x,d.x,0.,a.y,c.y,d.y,0.,a.z,c.z,d.z,0.,a.w,c.w,d.w,1.);}
mat4 pose(vec2 q){float f=q.y*${F}.,i=floor(f),k=f-i,a=q.x+mod(i,${F}.),b=q.x+mod(i+1.,${F}.);mat4 m=(bone(a,aB.x)*aB.z+bone(a,aB.y)*(1.-aB.z));if(k>.02)m=m*(1.-k)+(bone(b,aB.x)*aB.z+bone(b,aB.y)*(1.-aB.z))*k;return m;}
`+REC(12,PER);
const BATCH=/*glsl*/`recInit();vec4 q0=rec(0),q1=rec(1),q2=rec(2),q3=rec(3);mat4 batchingMatrix=pose(q3.xy);if(q3.w>.002)batchingMatrix=batchingMatrix*(1.-q3.w)+pose(vec2(rec(4).x,q3.z))*q3.w;
batchingMatrix=mat4(q0.x,q1.x,q2.x,0.,q0.y,q1.y,q2.y,0.,q0.z,q1.z,q2.z,0.,q0.w,q1.w,q2.w,1.)*batchingMatrix;`;
const PRINT=/*glsl*/`
// wax prints, stripes and checks; p in metres around and up the body
vec3 kit(vec3 a,vec3 b,float id,vec2 p,float px){
  vec3 dk=a*.16+vec3(.004),lt=mix(b,vec3(.78,.72,.58),.35);float k=smoothstep(.030,.006,px);vec3 c;vec3 av;
  if(id<1.5){float s=step(.5,fract(p.x*17.));return mix(mix(a,b,.42),mix(a,b,s*.8),k);}
  if(id<2.5){vec2 g=step(.72,fract(p*13.));float s=max(g.x,g.y);return mix(mix(a,b,.40),mix(a,b,s*.75),k);}
  if(id<3.5){vec2 q=p*8.5;q.x+=step(.5,fract(q.y*.5))*.5;vec2 f=fract(q)-.5;float r=length(f),t=atan(f.y,f.x);float pet=.30+.10*cos(t*6.);c=mix(a,lt,smoothstep(.03,-.03,r-pet));c=mix(c,dk,smoothstep(.03,-.03,r-.17));c=mix(c,b,smoothstep(.03,-.03,r-.10));c=mix(c,dk,smoothstep(.02,-.02,abs(r-.42)-.018));av=mix(mix(a,lt,.25),b,.12);}
  else if(id<4.5){vec2 q=p*vec2(7.,9.);float z=abs(fract(q.x)-.5)*2.;float w=fract(q.y*.55+z*.42);c=w<.24?a:w<.34?dk:w<.58?lt:w<.68?dk:b;c=mix(c,dk,smoothstep(.10,.06,length((fract(q*vec2(1.,.55)+vec2(0.,.2))-.5)*vec2(1.,1.4))));av=a*.32+dk*.2+lt*.26+b*.22;}
  else if(id<5.5){vec2 q=p*10.;vec2 i=floor(q),f=fract(q)-.5;float h=h12(i);if(h>.5)f=f.yx*vec2(1.,-1.);float l=abs(length(f+.5)-.5),m=abs(length(f-.5)-.5);float e=min(l,m);c=mix(b,dk,smoothstep(.13,.10,e));c=mix(c,lt,smoothstep(.055,.03,e));c=mix(c,a,smoothstep(.17,.13,length(f))*step(.7,h));av=a*.15+b*.45+lt*.2+dk*.2;}
  else{vec2 q=p*22.;q.x+=step(.5,fract(q.y*.5))*.5;float r=length(fract(q)-.5);c=mix(a,b,smoothstep(.28,.22,r));av=mix(a,b,.22);}
  return mix(av,c,k);}`;
const FP=/*glsl*/`varying vec3 vR;varying vec4 vS;varying vec4 vLamp;flat varying vec4 cA,cB,cC,cD,cE,cF;uniform sampler2D uCloth,uFace,uSign;uniform vec4 uCar;uniform vec3 uCarF;float pRg,pMt,pSh,pRt,pFz;vec3 pN;
`+LAMP_F+PRINT;
const MAP=/*glsl*/`
  int K=int(vS.x+.5);float ao=vS.y*2.;pRg=.88;pMt=0.;pSh=0.;pRt=0.;pFz=0.;pN=vec3(0.,0.,1.);vec3 col;float dst=length(vWP-cameraPosition),seed=cE.w;
  vec2 bp=vec2(atan(vR.x,vR.z+.0001)*.155,vR.y);float px=max(fwidth(vR.y),fwidth(vR.x)+fwidth(vR.z))*.7;
  vec3 det=vec3(.5);if(K>=1&&K<=6&&(vS.z+vS.w)>.0005&&K!=3&&K!=5){det=texture2D(uCloth,vS.zw).rgb;pN=vec3((det.gb*2.-1.)*1.05,1.);}
  // soft folds that follow the body: across the waist, down from the shoulders and hips
  if(K==1||K==2){float nr=smoothstep(26.,7.,dst);vec2 w=vec2(bp.x*5.+vR.y*1.7,vR.y*7.-abs(vR.x)*6.);vec3 fn=texture2D(uNoise,w*.19+seed).rgb;pN.xy+=(fn.rg-.5)*.85*nr*(pN.x==0.?1.:.35);ao*=.86+.28*fn.r;}
  if(K==0||K==8){col=cD.rgb;if(K==8){vec3 t=texture2D(uFace,vS.zw).rgb;col*=pow(t,vec3(2.2))*2.;}else col*=pow(max(vS.y*2.,.12),1.05);ao=1.;pRg=.47;pSh=.35;}
  else if(K==1){float id=cA.w;col=id<.5?cA.rgb:kit(cA.rgb,cC.rgb,id,bp,px);col*=.35+1.3*det.r;pFz=1.;}
  else if(K==2){float id=cB.w;col=id<.5?cB.rgb:kit(cB.rgb,cC.rgb,id,vec2(vS.z>.0?bp.x:bp.x,vR.y),px);col*=.30+1.4*det.r;pFz=.8;}
  else if(K==3){float so=step(vR.y,.022);col=mix(cE.rgb,vec3(cE.a>.8?.55:.02),so);pRg=.45;ao=1.;}
  else if(K==4){vec3 n=texture2D(uNoise,vR.xz*3.1+vR.y*2.3).rgb;float st=.5+.5*sin(vR.x*330.+n.r*2.);col=vec3(.012,.0095,.0085)*(.55+.9*n.g)*mix(1.,.45+st*.8,smoothstep(20.,8.,dst));pRg=.78;pN.xy+=(n.gb-.5)*1.4*smoothstep(25.,8.,dst);}
  else if(K==5){col=vec3(.62,.58,.53)*max(vS.y-.03,.0)+vec3(.012,.007,.004);ao=1.;pRg=mix(.16,.62,uNight);}
  else if(K==6){col=cC.w>8.5?vec3(.66,.56,.36)*(.7+.3*sin(length(vR.xz)*900.)*smoothstep(14.,6.,dst)):vec3(.72,.72,.70);col*=.5+det.r;}
  else if(K==7){vec2 v=vS.zw;float back=step(.5,v.x);float x=fract(v.x*2.),y=v.y;col=cF.rgb;float tp=max(step(abs(y-.20),.042),step(abs(abs(x-.5)-.215),.040)*step(.12,y));if(back>.5){vec2 q=vec2((.5-x)*-1.,y-.60);if(abs(q.x)<.155&&abs(q.y)<.105&&cD.w>.5){vec2 u=vec2(q.x/.31+.5,.5-q.y/.21);float t=texture2D(uSign,vec2((floor(mod(cD.w,16.))+u.x)/16.,(8.+floor(mod(cD.w/16.,4.))+u.y)/16.*1.)).r;col=mix(vec3(.78),vec3(.02),t);}tp*=step(.105,abs(q.y));}
    tp*=1.-step(abs(x-.5),.012)*(1.-back);col=mix(col,vec3(.60,.62,.62),tp);pRg=mix(.75,.35,tp);pRt=tp*1.+.10*(1.-tp);if(back<.5)col*=1.-.7*step(abs(x-.5),.008);}
  else if(K==9){col=vec3(.012,.014,.016);pRg=mix(.10,.45,uNight);ao=1.;}
  else if(K==11){vec2 u=vS.zw;col=u.y>.5?vec3(0.,.356,.730):u.y>.25?vec3(.955,.644,.014):vec3(.014,.117,.046);vec2 s=(u-vec2(.80,.76))*vec2(1.5,1.);float r=length(s),a=atan(s.y,s.x);col=mix(col,vec3(.783,.516,.001),max(step(r,.055),step(r,.115)*step(.068,r)*step(abs(fract(a*24./6.2832)-.5),.5-(r-.068)*8.)));pFz=1.5;ao=1.;}
  else if(K==12){col=cF.rgb;pRg=.55;pFz=1.2;ao=1.;}
  else if(K==13){float w=.5+.5*sin(atan(vR.x,vR.z)*34.+floor(vR.y*60.)*3.14)*sin(vR.y*377.);col=mix(vec3(.50,.33,.15),vec3(.16,.06,.035),step(.78,fract(vR.y*9.+.3))*step(1.2,vR.y))*(.6+.5*mix(.5,w,smoothstep(16.,5.,dst)));ao=1.;}
  else if(K==14){col=vec3(.10,.19,.022);pRg=.5;ao=1.;}else if(K==15){col=vec3(.72,.42,.010);pRg=.4;ao=1.;}else if(K==16){col=vec3(.30,.24,.17);pRg=.5;ao=1.;}else if(K==17){col=vec3(.62,.20,.02);pRg=.45;ao=1.;}
  else{float id=cC.w>8.5?0.:cC.w;vec3 a=cC.rgb;col=id<.5?a:kit(a,cA.rgb,id,bp*1.6,px);pRg=id<.5&&cE.w>.5?.34:.8;pFz=id<.5?0.:1.;}
  col*=mix(.42,1.,clamp(ao,0.,1.1));col*=.80+.20*smoothstep(.0,.5,vR.y);diffuseColor.rgb=col*(1.-(K==9||K==5||K==0||K==8?.08:.38)*uWet);`;
// ---------------------------------------------------------------- things people hold or carry, modelled in the pose of a clip and hung on one bone
const PROP={flag:11,main:12,weave:13,green:14,yellow:15,stick:16,ripe:17};
const HOLD=[['flag',9,'flag',(K,l,h)=>{K.use(0xffffff,PROP.stick).tube([[h[0]+.01,h[1]-.10,h[2]],[h[0]-.02,h[1]+.52,h[2]+.03]],.006,l?3:5);const n=[8,4,2][l],P=[],T=[],u=[];for(let i=0;i<=n;i++)for(const j of[0,1]){P.push([h[0]-.02-i/n*.46,h[1]+.21+j*.30,h[2]+.03]);u.push([i/n,j])}for(let i=0;i<n;i++){const a=i*2;T.push([a,a+2,a+3],[a,a+3,a+1],[a,a+3,a+2],[a,a+1,a+3])}K.use(0xffffff,PROP.flag).mesh(P,T,{uv:u})}],
  ['umb',9,'umb',(K,l,h)=>{const o=[-.03,2.02,.10];K.use(0xffffff,PROP.stick).tube([[h[0],h[1]-.10,h[2]],[o[0],o[1]+.03,o[2]]],.008,l?3:5);const n=[16,10,8][l],q=[];for(let i=0;i<=(l?2:4);i++){const f=i/(l?2:4);q.push([Math.max(.001,.54*f),.05-.20*f*f])}K.at(...o,.12,0,.08).use(0xffffff,PROP.main).lathe([...q].reverse(),n,{crease:60}).lathe(q.map(([a,b])=>[a,b-.004]),n,{crease:60}).at()}],
  ['broom',6,'sweep',(K,l,h,g)=>{const e=[h[0]+(h[0]-g[0])*1.6,.10,h[2]+.62];K.use(0xffffff,PROP.stick).tube([[g[0]-(h[0]-g[0])*.3,g[1]+.22,g[2]-.08],h,e],.012,l?3:5);K.at(e[0],e[1],e[2],-.5).use(0xffffff,PROP.weave).box(0,-.02,.02,.34,.15,.06).at()}],
  ['basket',3,'carry',(K,l,h,g,t)=>{K.at(0,t+.012,.0).use(0xffffff,PROP.weave).lathe([[.001,0],[.13,0],[.20,.10],[.225,.16],[.21,.16],[.001,.12]],[16,10,7][l]);if(l<2)for(let i=0;i<(l?5:11);i++){const a=i*2.4,r=.035+.13*Math.sqrt(i/11);K.use(0xffffff,i%3?PROP.ripe:PROP.green).ell(Math.sin(a)*r,.17+.03*(1-i/11),Math.cos(a)*r,.05,.045,.05,l?5:7,l?3:5)}K.at()}],
  ['agaseke',3,'carry2',(K,l,h,g,t)=>{K.at(0,t+.012,.0).use(0xffffff,PROP.weave).lathe([[.001,0],[.10,0],[.145,.05],[.15,.15],[.135,.17],[.001,.42]],[16,10,7][l]).at()}],
  ['bunch',3,'carry',(K,l,h,g,t)=>{K.at(0,t+.085,.02,0,0,Math.PI/2).use(0xffffff,PROP.green);if(l>1)K.ell(0,0,0,.10,.30,.12);else for(let j=0;j<(l?4:7);j++)for(let i=0;i<(l?6:9);i++){const a=(i+j%2*.5)/(l?6:9)*TAU,y=(j/(l?3:6)-.5)*.46,q=.055+.04*Math.cos((j/(l?3:6)-.45)*2.4);K.tube([[sin(a)*.03,y+.04,cos(a)*.03],[sin(a)*(q+.03),y,cos(a)*(q+.03)],[sin(a)*(q+.045),y-.07,cos(a)*(q+.045)]],l?[.014,.024,.008]:[.011,.019,.006],l?3:4)}K.at()}],
  ['can',3,'carry',(K,l,h,g,t)=>{K.at(0,t+.015,.0,0,.4).use(0xffffff,PROP.yellow).rbox(0,.17,0,.17,.32,.27,.04).at()}],
  ['pack',2,null,(K,l,h,g,t)=>{const q=t/1.815;K.use(0xffffff,PROP.main).rbox(0,1.20*q,-.175*q-.02,.27*q,.36*q,.15*q,.06);if(l<2)K.rbox(0,1.12*q,-.26*q-.02,.20*q,.17*q,.06,.03)}],
  ['tea',2,null,(K,l,h,g,t)=>{const q=t/1.815;K.at(0,.90*q,-.30*q).use(0xffffff,PROP.weave).lathe([[.001,0],[.13,0],[.20,.36],[.215,.50],[.20,.50],[.001,.44]],[14,9,6][l]).use(0xffffff,PROP.green).ell(0,.47,0,.18,.07,.18,[10,7,5][l],[5,3,3][l]).at()}],
  ['handbag',6,'walk',(K,l,h)=>{K.use(0xffffff,PROP.main).rbox(h[0]+.03,h[1]-.36,h[2],.09,.20,.28,.03);if(l<2)K.tube([[h[0]+.03,h[1]-.27,h[2]-.09],[h[0],h[1]-.02,h[2]],[h[0]+.03,h[1]-.27,h[2]+.09]],.008,4)}],
];
function hang(j,D,rows,g,part){const K=new Kit(),n0=g.getAttribute('position').count,M=new THREE.Matrix4(),v=V(),h=V(),h2=V(),base=g.index.array.length,B=[];
  for(const[name,bone,clip,f]of HOLD)for(const sk of'MFC'){if(sk=='C'&&!['flag','pack','umb'].includes(name))continue;const o=(SK[sk]*rows+(clip?NAMES.indexOf(clip):0)*F)*192,mat=b=>{const d=D,q=o+b*12;return M.set(d[q],d[q+1],d[q+2],d[q+3],d[q+4],d[q+5],d[q+6],d[q+7],d[q+8],d[q+9],d[q+10],d[q+11],0,0,0,1)},J=j.skel[sk],k=HEIGHT[sk]/1.815;
    if(clip){h.set(...J[bone==6?6:9]).applyMatrix4(mat(bone==6?6:9));h2.set(...J[9]).applyMatrix4(mat(9))}const v0=K.n;K.part(name+'_'+sk,l=>f(K,l,h.toArray(),h2.toArray(),HEIGHT[sk]));
    if(clip){const I=mat(bone).clone().invert(),N=new THREE.Matrix3().getNormalMatrix(I);for(let i=v0;i<K.n;i++){v.fromArray(K.P,i*3).applyMatrix4(I).toArray(K.P,i*3);v.set(K.N[i*4],K.N[i*4+1],K.N[i*4+2]).applyMatrix3(N).normalize().multiplyScalar(127);K.N[i*4]=v.x;K.N[i*4+1]=v.y;K.N[i*4+2]=v.z}}for(let i=v0;i<K.n;i++)B.push(bone)}
  const cat=(a,b,T)=>{const o=new T(a.length+b.length);o.set(a);o.set(b,a.length);return o},P=g.getAttribute('position').array,N=g.getAttribute('normal').array,S=g.getAttribute('aS').array,W=g.getAttribute('aB').array,n3=[],s4=[],b4=[];
  for(let i=0;i<K.n;i++){n3.push(K.N[i*4],K.N[i*4+1],K.N[i*4+2]);s4.push(K.C[i*4+3],.5,K.S[i*2],K.S[i*2+1]);b4.push(B[i],B[i],1,0)}
  g.setAttribute('position',new THREE.BufferAttribute(cat(P,K.P,Float32Array),3));g.setAttribute('normal',new THREE.BufferAttribute(cat(N,n3,Int8Array),3,true));g.setAttribute('aS',new THREE.BufferAttribute(cat(S,s4,Float32Array),4));g.setAttribute('aB',new THREE.BufferAttribute(cat(W,b4,Float32Array),4));g.setIndex(new THREE.BufferAttribute(cat(g.index.array,K.I.map(i=>i+n0),Uint16Array),1));
  for(const[n,l]of Object.entries(K.parts))part[n]=l.map(([a,c])=>[a+base,c])}
/** The one material of all people. `uni` holds the headlight position and the sign atlas shared with the vehicles. */
export async function loadPeople(uni,Q){
  const[j,cloth,face]=await Promise.all([loadJSON('street_people.json'),texture('street_cloth.webp',{repeat:false}),texture('street_face.webp',{repeat:false})]);const n=j.n,g=new THREE.BufferGeometry();
  const pos=b64(j.pos,Int16Array),nor=b64(j.nor,Int8Array),uv=b64(j.uv,Uint16Array),reg=b64(j.reg,Uint8Array),ao=b64(j.ao,Uint8Array),bo=b64(j.bone,Uint8Array),we=b64(j.w,Uint8Array),P=new Float32Array(n*3),S=new Float32Array(n*4),B=new Float32Array(n*4);
  for(let i=0;i<n*3;i++)P[i]=pos[i]*j.scale;for(let i=0;i<n;i++){S[i*4]=reg[i];S[i*4+1]=ao[i]/255;S[i*4+2]=uv[i*2]/65535;S[i*4+3]=uv[i*2+1]/65535;B[i*4]=bo[i]&15;B[i*4+1]=bo[i]>>4;B[i*4+2]=we[i]/255}
  g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('normal',new THREE.BufferAttribute(nor,3,true));g.setAttribute('aS',new THREE.BufferAttribute(S,4));g.setAttribute('aB',new THREE.BufferAttribute(B,4));g.setIndex(new THREE.BufferAttribute(b64(j.idx,Uint16Array),1));
  const rows=NAMES.length*F,D=new Float32Array(48*4*rows*3);for(const k of'MFC')bake(j.skel[k],D,SK[k]*rows);const bones=f32tex(48,rows*3,D),u={...uni,uBones:{value:bones},uCloth:{value:cloth},uFace:{value:face}};
  const vary='vR=position;vS=aS;if(aS.x>10.5&&aS.x<11.5){float w=aS.z;transformed.z+=sin(w*7.-uTime*9.+rec(10).w*20.)*.055*w;transformed.y-=.05*w*w;}cA=rec(5);cB=rec(6);cC=rec(7);cD=rec(8);cE=rec(10);cF=rec(11);{vec4 l=rec(9);vLamp=l;}';
  const mat=fx(new THREE.MeshStandardMaterial({roughness:.85,envMapIntensity:.95}),{key:'people',u,v:[['batching_pars_vertex','uniform float uTime;\n'+VP],['batching_vertex',BATCH,'replace'],['begin_vertex',vary]],fp:FP,f:[['map_fragment',MAP],['roughnessmap_fragment','roughnessFactor=mix(pRg,pRg*.55,uWet);'],['metalnessmap_fragment','metalnessFactor=pMt;'],
    ['normal_fragment_maps','if(!(dot(normal,normal)>.2))normal=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));if(pN.x!=0.||pN.y!=0.){vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);vec3 t=normalize(cross(vec3(0.,1.,0.)*mat3(1.),normal)+vec3(1e-4,0.,0.)),b=cross(normal,t);normal=normalize(normal+t*pN.x*.62+b*pN.y*.62);}'],
    ['lights_fragment_end',`{float e=dot(reflectedLight.directDiffuse,vec3(.33))/max(dot(material.diffuseColor,vec3(.33)),.004),k=1./(1.+e*2.2*uNight);reflectedLight.directDiffuse*=k;reflectedLight.directSpecular*=k*k;} // a headlight beam dims as an eye would dim it: the light is held back, so paint and cloth keep their contrast
{vec3 wn=normal*mat3(viewMatrix),lp=lampOn(wn);reflectedLight.directDiffuse+=lp*material.diffuseColor;
      // skin lets a little light through, cloth has a soft bright edge
      vec3 L=directLight.direction;float wr=saturate((dot(normal,L)+.45)/1.45)-saturate(dot(normal,L));reflectedLight.directDiffuse+=directLight.color*material.diffuseColor*vec3(1.,.42,.25)*wr*pSh*.30;reflectedLight.indirectDiffuse+=material.diffuseColor*fogCol(vec3(uSunDir.x,.2,uSunDir.z))*pFz*.10*pow(1.-saturate(dot(normal,geometryViewDir)),3.);}`],
    ['opaque_fragment','{vec3 r=max(outgoingLight-totalEmissiveRadiance,0.);float l=max(r.r,max(r.g,r.b));if(uNight>0.&&l>.43)r*=mix(1.,(.43+.36*(1.-exp((.43-l)*.6)))/l,uNight);outgoingLight=r+totalEmissiveRadiance;}\n#include <opaque_fragment>','replace'],['emissivemap_fragment','if(pRt>0.&&uNight>0.)totalEmissiveRadiance+=mix(diffuseColor.rgb,vec3(.8,.85,.9),step(.9,pRt))*pRt*retro();'],['dithering_fragment','if(cF.w>.5)gl_FragColor.a=0.;']]});
  const depth=fx(new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking}),{key:'peopled',u,v:[['batching_pars_vertex','attribute vec4 aB;uniform highp sampler2D uBones;'+VP.slice(VP.indexOf('mat4 bone'))],['batching_vertex',BATCH,'replace']]});
  const part={};for(const p of j.parts)part[p.n]=p.lods;hang(j,D,rows,g,part);const row=(sk,c)=>SK[sk]*rows+NAMES.indexOf(c)*F;
  return{geo:g,mat,depth,part,row,skel:j.skel,speed:c=>CLIPS[c].s}}
