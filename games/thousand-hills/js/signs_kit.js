// Builder and material for street furniture: every sign, shelter, shop and house trim of one stretch of road is one mesh with one material.
import {THREE,fx} from './core.js';
/** Surface kinds, decided per vertex so that everything can share one draw call. */
export const K={PAINT:0,STEEL:1,WALL:2,PRINT:3,RETRO:4,GLASS:5,BOX:6,SHUT:7,SHEET:8,WOOD:9,LENS:10,DIGIT:11,LEAF:12,CONC:13,TUBE:14,TILE:15,CLOTH:16,FLASH:17,BARS:18};
const W=[1,1,1];
export class Kit{
  constructor(){this.P=[];this.N=[];this.U=[];this.C=[];this.A=[];this.I=[];this.n=0;this.m=new THREE.Matrix4();this.glow=0;this.sway=0;this.grp=0;this.idx=0}
  /** Frame of the object being built: ground point and the direction its front looks (+z local), x to the viewer's right. */
  at(x,y,z,yaw=0){this.m.makeRotationY(yaw).setPosition(x,y,z);return this}
  /** Runs `f` with the frame moved and turned. */
  in(x,y,z,ry,f,rx=0,rz=0){const s=this.m;this.m=s.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz,'YXZ')).setPosition(x,y,z));f(this);this.m=s;return this}
  v(x,y,z,nx,ny,nz,u,v,c,k,g=this.grp,w=this.sway){const e=this.m.elements;this.P.push(e[0]*x+e[4]*y+e[8]*z+e[12],e[1]*x+e[5]*y+e[9]*z+e[13],e[2]*x+e[6]*y+e[10]*z+e[14]);this.N.push((e[0]*nx+e[4]*ny+e[8]*nz)*127,(e[1]*nx+e[5]*ny+e[9]*nz)*127,(e[2]*nx+e[6]*ny+e[10]*nz)*127,0);this.U.push(u,v);this.C.push(Math.sqrt(c[0])*255,Math.sqrt(c[1])*255,Math.sqrt(c[2])*255,this.glow*255);this.A.push(k,g,w*255,this.idx);return this.n++}
  /** Counter-clockwise quad seen from the front, uv per corner. */
  quad(a,b,c,d,col=W,k=0,uv=[[0,0],[1,0],[1,1],[0,1]],nn){let n=nn;if(!n){const e=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],f=[d[0]-a[0],d[1]-a[1],d[2]-a[2]];n=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]];const l=Math.hypot(...n)||1;n=n.map(q=>q/l)}const o=this.n;[a,b,c,d].forEach((p,i)=>this.v(p[0],p[1],p[2],n[0],n[1],n[2],uv[i][0],uv[i][1],col,k));this.I.push(o,o+1,o+2,o,o+2,o+3)}
  /** Box from its centre and size; faces: 1 front, 2 back, 4 right, 8 left, 16 top, 32 bottom. uv in metres, v measured from the ground of the frame. */
  box(x,y,z,w,h,d,col=W,k=0,faces=31){const a=x-w/2,b=x+w/2,c=y-h/2,e=y+h/2,f=z-d/2,g=z+d/2;
    if(faces&1)this.quad([a,c,g],[b,c,g],[b,e,g],[a,e,g],col,k,[[a,c],[b,c],[b,e],[a,e]]);if(faces&2)this.quad([b,c,f],[a,c,f],[a,e,f],[b,e,f],col,k,[[-b,c],[-a,c],[-a,e],[-b,e]]);if(faces&4)this.quad([b,c,g],[b,c,f],[b,e,f],[b,e,g],col,k,[[-g,c],[-f,c],[-f,e],[-g,e]]);if(faces&8)this.quad([a,c,f],[a,c,g],[a,e,g],[a,e,f],col,k,[[f,c],[g,c],[g,e],[f,e]]);if(faces&16)this.quad([a,e,g],[b,e,g],[b,e,f],[a,e,f],col,k,[[a,-g],[b,-g],[b,-f],[a,-f]]);if(faces&32)this.quad([a,c,f],[b,c,f],[b,c,g],[a,c,g],col,k,[[a,f],[b,f],[b,g],[a,g]])}
  tube(a,b,r0,r1=r0,s=8,col=W,k=1,cap=false){const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],L=Math.hypot(...d)||1;d.forEach((q,i)=>d[i]=q/L);const h=Math.abs(d[1])>.9?[1,0,0]:[0,1,0];let x=[h[1]*d[2]-h[2]*d[1],h[2]*d[0]-h[0]*d[2],h[0]*d[1]-h[1]*d[0]];const l=Math.hypot(...x);x=x.map(q=>q/l);const y=[d[1]*x[2]-d[2]*x[1],d[2]*x[0]-d[0]*x[2],d[0]*x[1]-d[1]*x[0]],o=this.n;
    for(let j=0;j<=s;j++){const t=j/s*Math.PI*2,c=Math.cos(t),q=Math.sin(t),n=[0,1,2].map(i=>x[i]*c+y[i]*q);this.v(a[0]+n[0]*r0,a[1]+n[1]*r0,a[2]+n[2]*r0,n[0],n[1],n[2],j/s*r0*6.28,0,col,k);this.v(b[0]+n[0]*r1,b[1]+n[1]*r1,b[2]+n[2]*r1,n[0],n[1],n[2],j/s*r0*6.28,L,col,k)}
    for(let j=0;j<s;j++){const q=o+j*2;this.I.push(q,q+2,q+1,q+1,q+2,q+3)}
    if(cap){const c=this.v(b[0],b[1],b[2],d[0],d[1],d[2],0,0,col,k),f=this.n;for(let j=0;j<=s;j++){const t=j/s*Math.PI*2;this.v(b[0]+(x[0]*Math.cos(t)+y[0]*Math.sin(t))*r1,b[1]+(x[1]*Math.cos(t)+y[1]*Math.sin(t))*r1,b[2]+(x[2]*Math.cos(t)+y[2]*Math.sin(t))*r1,d[0],d[1],d[2],0,0,col,k)}for(let j=0;j<s;j++)this.I.push(c,f+j,f+j+1)}}
  pole(x,z,y0,y1,r=.04,s=8,col=[.42,.43,.44],k=1){this.tube([x,y0,z],[x,y1,z],r,r,s,col,k,true)}
  /** Fan of an outline [[x,y]..] at depth z; `f` maps a point to uv. side -1 looks backwards. */
  fan(q,z,side,col,k,f){const o=this.n;q.forEach(p=>{const u=f(p);this.v(p[0],p[1],z,0,0,side,u[0],u[1],col,k)});for(let i=1;i<q.length-1;i++)side>0?this.I.push(o,o+i,o+i+1):this.I.push(o,o+i+1,o+i)}
  /** Sign plate: printed front, grey back with a folded edge. uv rectangle `t` = [u0,v0,u1,v1] with v0 at the bottom. */
  plate(shape,w,h,x,y,z,t,{k=K.RETRO,back=[.30,.31,.32],d=.025,rim=back,both=false}={}){const q=OUT[shape](w,h).map(p=>[p[0]+x,p[1]+y]);const uv=p=>[t[0]+(t[2]-t[0])*((p[0]-x)/w+.5),t[1]+(t[3]-t[1])*((p[1]-y)/h+.5)];this.fan(q,z,1,W,k,uv);both?this.fan(q,z-d,-1,W,k,p=>uv([2*x-p[0],p[1]])):this.fan(q,z-d,-1,back,K.STEEL,p=>p);
    const n=q.length;for(let i=0;i<n;i++){const a=q[i],b=q[(i+1)%n];this.quad([a[0],a[1],z-d],[b[0],b[1],z-d],[b[0],b[1],z],[a[0],a[1],z],rim,K.STEEL)}}
  /** Rectangle with an atlas picture. */
  pic(x,y,z,w,h,t,k=K.PRINT,col=W){this.quad([x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z],col,k,[[t[0],t[1]],[t[2],t[1]],[t[2],t[3]],[t[0],t[3]]])}
  build(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(this.P),3));g.setAttribute('normal',new THREE.BufferAttribute(new Int8Array(this.N),4,true));g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(this.U),2));g.setAttribute('aC',new THREE.BufferAttribute(new Uint8Array(this.C),4,true));g.setAttribute('aK',new THREE.BufferAttribute(new Uint8Array(this.A),4));g.setIndex(new THREE.BufferAttribute(this.n>65535?new Uint32Array(this.I):new Uint16Array(this.I),1));g.computeBoundingSphere();return g}
}
const arc=(cx,cy,r,a,b,n)=>Array.from({length:n+1},(_,i)=>{const t=a+(b-a)*i/n;return[cx+Math.cos(t)*r,cy+Math.sin(t)*r]}),H=Math.PI/2;
const OUT={rect:(w,h)=>{const r=Math.min(w,h)*.09,x=w/2-r,y=h/2-r;return[...arc(-x,-y,r,2*H,3*H,3),...arc(x,-y,r,3*H,4*H,3),...arc(x,y,r,0,H,3),...arc(-x,y,r,H,2*H,3)]},sharp:(w,h)=>[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]],disc:(w,h)=>arc(0,0,w/2,0,4*H,24).slice(0,24),
  tri:(w,h)=>{const r=w*.065,b=-h/2+r,x=w/2-r*1.9,t=h/2-r*2;return[...arc(-x,b,r,H*1.67,3*H,4),...arc(x,b,r,3*H,H*4.33,4),...arc(0,t,r,H*.33,H*1.67,4)]},yield:(w,h)=>OUT.tri(w,h).map(p=>[-p[0],-p[1]]),oct:(w,h)=>arc(0,0,w/2/Math.cos(Math.PI/8),Math.PI/8,Math.PI/8+4*H,8).slice(0,8)};

const SWAY='if(aK.z>.5){float sp=position.x*.7+position.z*.5;transformed+=normal*(sin(uTime*4.4+sp+uv.x*0.+position.y*1.7)*.10+sin(uTime*2.1+sp*1.7)*.05)*aK.z/255.*uWind;}';
/** One material for all of it. `S` holds the uniforms that js/signs.js updates: atlas, traffic lights, headlight beam. */
export function kitMaterial(Q,S){
  return fx(new THREE.MeshStandardMaterial({roughness:.6}),{key:'kit'+Q.det,u:S,vp:'attribute vec4 aC,aK;varying vec4 vC;varying vec2 vU;flat varying vec4 vK;uniform float uTime,uWind;',v:[['begin_vertex','vC=vec4(aC.rgb*aC.rgb,aC.a);vK=aK;vU=uv;'+SWAY]],
    fp:/*glsl*/`varying vec4 vC;varying vec2 vU;flat varying vec4 vK;uniform sampler2D uAt;uniform vec4 uTL[8],uBeam;uniform vec3 uBeamD;uniform float uFl;float kR,kM;vec3 kE,kB;
float seg7(vec2 p,int n){ // one digit in the unit square
  int m=n==0?63:n==1?6:n==2?91:n==3?79:n==4?102:n==5?109:n==6?125:n==7?7:n==8?127:111;vec2 q=abs(p-vec2(.5));float s=0.,a=.30,w=.075;
  #define HS(b,yy) if((m>>b&1)==1)s=max(s,step(q.x,a-.05)*step(abs(p.y-yy),w));
  #define VS(b,xx,yy) if((m>>b&1)==1)s=max(s,step(abs(p.x-xx),w)*step(abs(p.y-yy),.17));
  HS(0,.90)VS(1,.80,.70)VS(2,.80,.30)HS(3,.10)VS(4,.20,.30)VS(5,.20,.70)HS(6,.50)return s;}`,
    f:[['map_fragment',/*glsl*/`
  int kd=int(vK.x+.5);vec3 kc=vC.rgb;kR=.6;kM=0.;kE=vec3(0.);kB=vec3(0.);float kd0=length(vWP-cameraPosition);vec3 kn=texture2D(uNoise,vU*vec2(.21,.17)+vWP.xz*.03).rgb;
  if(kd==0){kR=mix(.85,.42,smoothstep(.02,.14,dot(kc,vec3(.33))));kc*=.90+.18*kn.g;}
  else if(kd==1){kc*=.80+.36*kn.g;kR=.40+.25*kn.b;kM=.55;}
  else if(kd==2){vec3 n2=texture2D(uNoise,vU*.55+.3).rgb;kc*=.86+.24*n2.g;kc=mix(kc,vec3(.26,.135,.075),smoothstep(.55,-.05,vU.y+n2.b*.4-.12)*.55);kc*=1.-.16*smoothstep(.55,.8,texture2D(uNoise,vec2(vU.x*.4,vU.y*.05)).r);kR=.88;}
  else if(kd==3||kd==4||kd==6||kd==16){vec4 a=texture2D(uAt,vU);kc*=a.rgb;kR=kd==16?.85:kd==4?.38:.52;if(kd!=4)kc*=.88+.16*kn.g;
    if(kd==4&&uNight>0.){vec3 l=vWP-uBeam.xyz;float d=length(l);l/=d;float c=smoothstep(.80,.97,dot(l,uBeamD));kE=kc*uBeam.w*c*smoothstep(.12,.45,-dot(l,normalize(vNormal*mat3(viewMatrix))))*2.1/(1.+d*d/2600.);}
    if(kd==6)kE=kc*uNight*1.15;}
  else if(kd==5){ // shop window: goods on shelves behind glass, seen with parallax
    vec3 V=normalize(vWP-cameraPosition),dx=dFdx(vWP),dy=dFdy(vWP);vec3 Ng=normalize(cross(dx,dy)),Tu=normalize(vec3(Ng.z,0.,-Ng.x)+1e-5);float iz=max(abs(dot(V,Ng)),.25);vec2 q=vU+vec2(dot(V,Tu),V.y)/iz*.55;
    float row=floor(q.y/.42),f=fract(q.y/.42);vec2 b=vec2(floor(q.x/.13+h12(vec2(row,vK.y))*7.),row);float r=h12(b+vK.y),hh=.35+.5*h12(b+3.7);vec3 g=mix(vec3(.55,.10,.06),vec3(.62,.46,.07),step(.25,r));g=mix(g,vec3(.08,.24,.46),step(.45,r));g=mix(g,vec3(.60,.58,.52),step(.62,r));g=mix(g,vec3(.09,.30,.12),step(.84,r));
    float it=step(f,hh)*step(.08,fract(q.x/.13+h12(vec2(row,vK.y))*7.));vec3 in0=mix(vec3(.16,.145,.12),g,it);in0=mix(in0,vec3(.24,.21,.17),smoothstep(.93,.95,f));
    float ty=h12(vec2(vK.y,9.3));if(ty<=.45)in0*=mix(1.1,.45,uNight);else{vec2 e=vec2(q.x/.62+h12(vec2(vK.y,2.))*5.,q.y),ei=floor(vec2(e.x,e.y/.78));float r2=h12(ei+vK.y*1.3);vec2 ef=abs(vec2(fract(e.x),fract(e.y/.78))-.5);vec3 wl=mix(vec3(.30,.27,.21),vec3(.16,.25,.27),step(.72,ty));vec3 it2=mix(vec3(.50,.43,.30),mix(vec3(.55,.13,.07),vec3(.10,.25,.45),step(.5,fract(r2*7.))),step(.45,r2));wl=mix(wl,it2*(.75+.35*fract(e.y*6.)),step(max(ef.x*1.15,ef.y*(1.05+r2*.7)),.36)*step(.22,r2)*step(.95,q.y));wl=mix(wl,vec3(.22,.13,.07)*(.9+.2*fract(q.x*2.)),smoothstep(.93,.90,q.y));wl=mix(wl,vec3(.45,.38,.28),smoothstep(.03,.01,abs(q.y-.93)));in0=wl*1.6;}
    in0*=smoothstep(.0,.35,q.y)*.75+.25;if(vK.w>.5){float f=abs(fract(vU.x*.9+vK.y*.17)-.5);vec3 cu=mix(vec3(.42,.36,.26),vec3(.40,.17,.09),step(.5,h12(vec2(vK.y,1.7))));in0=mix(vec3(.05,.055,.06),cu*(.75+.25*sin(vU.x*70.)),smoothstep(.17,.20,f));}kc=in0*.20;kR=.07;kE=in0*vC.a*uNight*vec3(1.,.90,.72)*2.1;}
  else if(kd==7){float a=fract(vU.y/.085);kc*=(.72+.28*smoothstep(0.,.25,a))*(.82+.3*kn.g);kc=mix(kc,vec3(.21,.105,.06),smoothstep(.6,.8,kn.b)*.45);kB.y=cos(a*6.283)*.45*smoothstep(50.,10.,kd0);kR=.5;kM=.25;}
  else if(kd==8){float fa=smoothstep(60.,10.,kd0);kB.x=cos(vU.x*41.)*.55*fa;kc*=(1.-.16*(.5-.5*sin(vU.x*41.))*fa)*(.80+.35*kn.g);kc=mix(kc,vec3(.23,.10,.05),smoothstep(.60,.80,kn.b*.7+kn.r*.3)*.5);kR=.5;kM=.2;}
  else if(kd==9){float g=texture2D(uNoise,vU*vec2(2.2,.16)).g;kc*=.60+.75*g;kR=.75;}
  else if(kd==10){vec2 q=vU*2.-1.;float r=length(q);vec4 st=uTL[int(vK.y+.5)];float on=step(abs(st.x-vK.w),.5);vec2 g=fract(q*7.)-.5;float dot0=mix(.72,smoothstep(.48,.20,length(g)),smoothstep(28.,8.,kd0));kc=vC.rgb*.10;kE=vC.rgb*on*dot0*smoothstep(1.,.92,r)*mix(3.4,1.25,uNight);kR=.6;}
  else if(kd==11){vec4 st=uTL[int(vK.y+.5)];float n=st.y;vec2 q=vec2(vU.x*2.,vU.y);int t=int(floor(n/10.)),o=int(mod(n,10.));float s=q.x<1.?(t==0?0.:seg7(q,t)):seg7(q-vec2(1.,0.),o);kc=vec3(.012);vec3 lc=st.x<.5?vec3(1.,.05,.02):st.x<1.5?vec3(1.,.42,.02):vec3(.06,1.,.32);kE=lc*s*mix(3.2,1.2,uNight);kR=.6;}
  else if(kd==12){vec4 a=texture2D(uAt,vU);if(a.a<.45)discard;kc*=a.rgb;kR=.7;}
  else if(kd==13){vec3 n2=texture2D(uNoise,vU*.5+.1).rgb;kc*=.70+.45*n2.g;kc*=1.-.3*smoothstep(.6,.85,n2.b);kR=.92;}
  else if(kd==14){kE=vC.rgb*uNight*4.*step(.01,vC.a);kc=vC.rgb*.8;}
  else if(kd==15){float ry=fract(vU.y/.34);kc*=.72+.4*h12(floor(vec2(vU.x/.27,vU.y/.34)));kc*=1.-.4*smoothstep(.16,0.,ry);kB.x=cos(vU.x/.27*6.283)*.4*smoothstep(60.,12.,kd0);kR=.8;}
  else if(kd==17){kE=vec3(1.,.98,.9)*uFl*60.;kc=vec3(.05);kR=.1;}
  else if(kd==18){float b=abs(fract(vU.x/.125)-.5);float aw=max(fwidth(vU.x/.125),.02);if(b<.36&&fract(vU.y/.9)>.05&&aw<.35)discard;kR=.5;kM=.4;}
  if(kd!=5&&kd!=10&&kd!=11&&kd!=14&&kd!=6)kE+=kc*vC.a*uNight*vec3(1.,.86,.62)*.85;
  if(uLamp>0.&&kd!=6&&kd!=10&&kd!=11)kE+=kc*vec3(1.,.58,.24)*uNight*(kd==4?.18:.42);
  diffuseColor.rgb=kc*(1.-.28*uWet);`],['roughnessmap_fragment','roughnessFactor=mix(kR,min(kR,.4),uWet*.7);'],['metalnessmap_fragment','metalnessFactor=kM;'],
    ['normal_fragment_maps','if(abs(kB.x)+abs(kB.y)>0.){vec3 dx=dFdx(vWP),dy=dFdy(vWP);vec2 du=dFdx(vU),dv=dFdy(vU);vec3 gx=dx*du.x+dy*dv.x,gy=dx*du.y+dy*dv.y;float a=dot(gx,gx),b=dot(gy,gy);if(a>1e-12&&b>1e-12)normal=normalize(normal-(viewMatrix*vec4(normalize(gx)*kB.x+normalize(gy)*kB.y,0.)).xyz);}'],
    ['lights_fragment_begin','if(kd==12||kd==16)reflectedLight.directDiffuse+=directLight.color*diffuseColor.rgb*saturate(dot(-normal,directLight.direction))*.35;'],
    ['emissivemap_fragment','totalEmissiveRadiance+=kE;']]})}
export function kitDepth(S){const m=fx(new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking}),{key:'kitd',u:S,vp:'attribute vec4 aC,aK;varying vec2 vU;flat varying float vD;uniform float uTime,uWind;',v:[['begin_vertex','vU=uv;vD=aK.x;'+SWAY.replace('normal*','vec3(.3,0.,.3)*')]],f:[['#include <map_fragment>','if(vD>11.5&&vD<12.5&&texture2D(uAt,vU).a<.45)discard;if(vD>17.5&&abs(fract(vU.x/.125)-.5)<.36)discard;']]});const od=m.onBeforeCompile;m.onBeforeCompile=s=>{od(s);s.fragmentShader='uniform sampler2D uAt;varying vec2 vU;flat varying float vD;\n'+s.fragmentShader};return m}
