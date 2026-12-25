// Street life: people, moto taxis, minibuses, stalls and the ordinary traffic from js/traffic.js.
// Everything is drawn by two multi-draw meshes (people, things), plus contact shadows and lamp glows. Only what is near and in view gets a record each frame.
import {THREE,U,fx,rng,clamp,lerp,damp,sstep,wrap,loadJSON,mapFile} from './core.js';
import {Multi} from './street_multi.js';
import {Kit,kitMaterial,TN} from './street_kit.js';
import {buildVehicles,bodyUniform,BODIES} from './street_cars.js';
import {buildProps,signSheet} from './street_props.js';
import {loadPeople,HEIGHT} from './street_people.js';
import {Planner} from './street_plan.js';
const TIER={low:{d:[9,30,85],n:.45,shade:16,people:56},medium:{d:[12,40,120],n:.7,shade:32,people:100},high:{d:[17,56,175],n:1,shade:48,people:170},ultra:{d:[26,85,240],n:1,shade:55,people:230}};
const lin=h=>{const c=new THREE.Color(h);return[c.r,c.g,c.b]};
const CARS=['#e9eaea','#e9eaea','#c9cdd0','#8f969b','#2a2d31','#16181b','#7d1518','#1d3a66','#5b6266','#b9a98a'].map(lin),BANDS=['#0b5fa5','#1a8a4a','#e0a51c','#b3261e'].map(lin),MOTO=['#a51512','#a51512','#14161a','#1c3f7c'].map(lin),VEST=['#c9201a','#c9201a','#c9201a','#d8d021','#1f8f4a','#1d5fb0'].map(lin),HELM=['#b3150f','#b3150f','#ececea','#15171a','#1d5fb0'].map(lin);
export class Street{
  constructor(scene,track,world,city,Q){Object.assign(this,{scene,track,world,city,Q});this.group=new THREE.Group();scene.add(this.group);this.T=TIER[Q.name]??TIER.high;this.t=0;this.night=0;this.lamp=0}
  async load(){const Q=this.Q,uni=this.uni={uSign:{value:signSheet()},uCar:{value:new THREE.Vector4()},uCarF:{value:new THREE.Vector3(0,0,1)}};
    const K=new Kit();buildVehicles(K);await 0;buildProps(K);this.things=K.parts;const m=kitMaterial(uni,bodyUniform());this.M=new Multi(K.geometry(),m.mat,{n:TN,recs:192,draws:384});this.M.customDepthMaterial=m.depth;
    const P=this.P=await loadPeople(uni,Q);this.H=new Multi(P.geo,P.mat,{n:12,recs:256,draws:1280});this.H.customDepthMaterial=P.depth;this.group.add(this.M,this.H);
    // soft contact shadows, and at night the glow of lamps and the light they throw on the road
    const quad=()=>{const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-1,0,-1,1,0,-1,1,0,1,-1,0,1],3));g.setIndex([0,2,1,0,3,2]);return g},inst=(n,k)=>{const a=new THREE.InstancedBufferAttribute(new Float32Array(n*k),k);a.setUsage(THREE.DynamicDrawUsage);return a};
    const KEEP={blending:THREE.CustomBlending,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor},FV='varying vec3 vWP;';
    {const g=quad();this.bA=inst(448,4);this.bB=inst(448,4);g.setAttribute('a',this.bA);g.setAttribute('b',this.bB);this.blob=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,...KEEP,blendSrc:THREE.SrcAlphaFactor,blendDst:THREE.OneMinusSrcAlphaFactor,
      vertexShader:'attribute vec4 a,b;varying vec2 q;varying float k;void main(){q=position.xz;k=b.w;float c=cos(a.w),s=sin(a.w);vec2 p=q*b.xy;vec3 w=vec3(a.x+c*p.x+s*p.y,a.y+.03+b.z*p.y,a.z-s*p.x+c*p.y);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',fragmentShader:'varying vec2 q;varying float k;void main(){vec2 d=abs(q);float r=length(max(d-.35,0.))/.65;gl_FragColor=vec4(.004,.004,.006,k*pow(clamp(1.-r,0.,1.),1.6));}'}));this.blob.frustumCulled=false;this.blob.renderOrder=2;this.group.add(this.blob)}
    {const g=quad();this.gA=inst(256,4);this.gB=inst(256,4);g.setAttribute('a',this.gA);g.setAttribute('b',this.gB);this.glow=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3,...KEEP,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,
      vertexShader:'attribute vec4 a,b;varying vec2 q;varying vec4 c;void main(){q=position.xz;c=b;if(a.w<0.){vec4 m=viewMatrix*vec4(a.xyz,1.);m.xy+=q*(-a.w);m.z+=.25;gl_Position=projectionMatrix*m;}else{float s=sin(a.w),k=cos(a.w);vec2 p=vec2(q.x*(2.1+1.3*q.y),q.y*7.5+7.);gl_Position=projectionMatrix*viewMatrix*vec4(a.x+k*p.x+s*p.y,a.y+.05,a.z-s*p.x+k*p.y,1.);}}',
      fragmentShader:'varying vec2 q;varying vec4 c;void main(){float r=length(q);float g=c.w>.5?pow(max(0.,1.-r),3.)*1.2+pow(max(0.,1.-r),14.)*5.:pow(max(0.,1.-abs(q.x)),1.4)*smoothstep(-1.,-.6,q.y)*pow(max(0.,.5-q.y*.5),1.5)*.6;gl_FragColor=vec4(c.rgb*g,0.);}'}));this.glow.frustumCulled=false;this.glow.renderOrder=3;this.group.add(this.glow)}
    this.lampNear();await this.after;const plan=new Planner(this);await plan.build();this.people=plan.people;this.props=plan.things;this.walkers=plan.walkers;if(plan.path)this.group.add(plan.path);
    this.rideA=this.riders();this.f=new THREE.Vector3();this.Mx=new THREE.Matrix4();this.E=new THREE.Euler();this.q4=new THREE.Quaternion();this.one=new THREE.Vector3(1,1,1);this.S=new THREE.Sphere();this.L4=[0,0,0,0]}
  /** Nearest street lamp for every sample of the track. */
  lampNear(){const t=this.track,L=this.city?.lampP;this.lampAt=null;if(!L?.length)return;const a=this.lampAt=new Int16Array(t.N);for(let i=0;i<t.N;i++){let b=1e9;for(let k=0;k<L.length;k++){const d=(L[k][0]-t.x[i])**2+(L[k][2]-t.z[i])**2;if(d<b){b=d;a[i]=k}}}}
  lampFor(x,z,o){const L=this.city?.lampP;if(!L){o.fill(0);return o}let b=1e9,n=null;const h=this.track.locate(x,z,-1).i;for(let k=-9;k<=9;k+=3){const l=L[this.lampAt[wrap(h+k,this.track.N)]],d=(l[0]-x)**2+(l[2]-z)**2;if(d<b){b=d;n=l}}o[0]=n[0];o[1]=n[1];o[2]=n[2];o[3]=1;return o}
  /** Called when the time of day changes. `L` is the entry of WEATHER in main.js. */
  setNight(L){this.night=L.night>0?1:0;this.lamp=L.lamp??0;this.wet=L.wet??0;for(const l of[this.people,this.walkers])for(const p of l??[])if(p.wet){const q=this.wet>0?p.wet:p.dry;p.parts=q.parts;p.row=q.row}}
  // looks of the moto riders and passengers, picked by the seed of the vehicle
  riders(){const P=this.P,o=[];const r=rng(515);for(let i=0;i<14;i++){const v=VEST[r()*VEST.length|0],h=HELM[r()*HELM.length|0];o.push(person(P,{sk:'M',parts:['m_shirt','head_M','helmet_M','vest_M'],A:lin(['#20242c','#3a3f48','#5b2d22','#d8d8d4'][r()*4|0]),B:lin(['#1f2a40','#2c2c2e','#4a4236'][r()*3|0]),C:h,V:v,num:1+(r()*62|0),clip:'ride',r}))}
    for(let i=0;i<10;i++){const w=r()<.5;o.push(person(P,{sk:w?'F':'M',parts:w?['f_tee','head_F','helmet_F']:[r()<.5?'m_shirt':'m_tee','head_M','helmet_M'],A:lin(['#e8e4da','#2e6f8f','#b4532a','#e2b93b','#6b2d5c'][r()*5|0]),B:lin(['#1f2a40','#2c2c2e','#6b5a44'][r()*3|0]),C:HELM[r()*HELM.length|0],clip:'pass',r}))}
    for(let i=0;i<6;i++)o.push(person(P,{sk:'M',parts:[r()<.5?'m_tee':'m_shirt','head_M',r()<.5?'crop_M':'cap_M'],A:lin(['#e8e4da','#2e6f8f','#7a3b1c','#3c5b34'][r()*4|0]),B:lin(['#1f2a40','#3b3a38'][r()*2|0]),C:lin('#23304a'),clip:'pedal',r}));return o}
  /** Draw one person. `m` is a matrix or null (then x, y, z, yaw). */
  body(p,m,x,y,z,yaw,t,t2,w,mover,lod,shade,lamp){const H=this.H,o=H.record();if(o<0)return;const R=H.R,k=p.k;if(m){const e=m.elements;for(let r=0;r<3;r++){R[o+r*4]=e[r]*k;R[o+r*4+1]=e[4+r]*k;R[o+r*4+2]=e[8+r]*k;R[o+r*4+3]=e[12+r]}}else{const c=Math.cos(yaw)*k,s=Math.sin(yaw)*k;R[o]=c;R[o+1]=0;R[o+2]=s;R[o+3]=x;R[o+4]=0;R[o+5]=k;R[o+6]=0;R[o+7]=y;R[o+8]=-s;R[o+9]=0;R[o+10]=c;R[o+11]=z}
    R[o+12]=p.row;R[o+13]=t;R[o+14]=t2;R[o+15]=w;R[o+16]=p.row2;R.set(p.look,o+20);R[o+36]=lamp[0];R[o+37]=lamp[1];R[o+38]=lamp[2];R[o+39]=lamp[3];R[o+47]=mover;const part=this.P.part;for(const n of p.parts)H.draw(H.main,part[n][lod]);if(shade)for(const n of p.parts)H.draw(H.shade,part[n][Math.max(1,lod)])}
  /** Draw one vehicle or object. */
  thing(q,m,x,y,z,yaw,lod,shade,lamp,spin=0,steer=0,lights=0,brake=0,ind=0,mover=0){const M=this.M,o=M.record();if(o<0)return;const R=M.R;if(m){const e=m.elements;for(let r=0;r<3;r++)for(let c=0;c<4;c++)R[o+r*4+c]=e[c*4+r]}else{const k=q.k??1,c=Math.cos(yaw)*k,s=Math.sin(yaw)*k;R[o]=c;R[o+1]=0;R[o+2]=s;R[o+3]=x;R[o+4]=0;R[o+5]=k;R[o+6]=0;R[o+7]=y;R[o+8]=-s;R[o+9]=0;R[o+10]=c;R[o+11]=z}
    const a=q.a,b=q.b;R[o+12]=a[0];R[o+13]=a[1];R[o+14]=a[2];R[o+15]=q.body??0;R[o+16]=b[0];R[o+17]=b[1];R[o+18]=b[2];R[o+19]=mover;R[o+20]=spin%6283;R[o+21]=steer;R[o+22]=lights;R[o+23]=brake;R[o+24]=lamp[0];R[o+25]=lamp[1];R[o+26]=lamp[2];R[o+27]=lamp[3];R[o+28]=ind;R[o+29]=q.seed??0;R[o+30]=q.patch??0;R[o+31]=(q.v??0)/32;const g=this.things[q.part];M.draw(M.main,g[lod]);if(shade)M.draw(M.shade,g[Math.max(1,lod)])}
  shadow(x,y,z,yaw,w,l,slope,k){const i=this.nb;if(i>=448)return;this.nb++;const a=this.bA.array,b=this.bB.array,o=i*4;a[o]=x;a[o+1]=y;a[o+2]=z;a[o+3]=yaw;b[o]=w;b[o+1]=l;b[o+2]=slope;b[o+3]=k}
  light(x,y,z,w,r,g,b,kind){const i=this.ng;if(i>=256)return;this.ng++;const A=this.gA.array,B=this.gB.array,o=i*4;A[o]=x;A[o+1]=y;A[o+2]=z;A[o+3]=w;B[o]=r;B[o+1]=g;B[o+2]=b;B[o+3]=kind}
  /** Look of a traffic vehicle, chosen once from its seed. */
  look(v){const r=rng(v.seed*31+7),k=v.kind,p=a=>a[r()*a.length|0],o={seed:r(),b:[.05,.05,.05],id:v.seed+k};
    if(k=='car'){o.part=p(['sedan','sedan','hatch','suv','suv','pickup']);o.a=p(CARS);o.v=r()*7|0;o.w=.95;o.l=2.2}else if(k=='bus'){o.part='bus';o.a=lin('#eceeec');o.b=p(BANDS);o.v=r()*7|0;o.w=1.1;o.l=3.5}else if(k=='truck'){o.part='truck';o.a=p([lin('#1c4f96'),lin('#e6e6e2'),lin('#b3261e'),lin('#2f6b3a')]);o.b=p([lin('#e4e5e2'),lin('#c9cdd0'),lin('#7f95a5')]);o.v=r()*7|0;o.w=1.2;o.l=3.8}
    else if(k=='moto'){o.part='moto';o.a=p(MOTO);o.v=r()*7|0;o.w=.34;o.l=1;const j=r()*14|0;o.rider=this.rideA[j];o.pass=r()<.55?this.rideA[14+(r()*10|0)]:null}else{const h=!this.track.city;o.part=h?p(['bikeBananas','bikeJerry','bike']):p(['bike','bike','bikeJerry']);o.a=p([lin('#15171a'),lin('#1c3f7c'),lin('#5a1512')]);o.w=.3;o.l=.9;o.rider=this.rideA[24+(r()*6|0)]}
    o.body=Math.max(0,BODIES.indexOf(o.part=='truck'?'cab':o.part));return o}
  /** Every frame. `race` is js/race.js Race, `traffic` the list from js/traffic.js or null, `frustum` the view. */
  update(dt,cam,car,race,traffic,frustum){if(!this.H)return;const{T,M,H,P,S,track:tr}=this,t=this.t+=dt,[d0,d1,D]=T.d,cx=cam.position.x,cy=cam.position.y,cz=cam.position.z,zoom=clamp(45/(cam.fov||45),.7,3.2),D2=D*D,night=this.night;M.begin();H.begin();this.nb=this.ng=0;
    if(car){const s=Math.sin(car.yaw??0),c=Math.cos(car.yaw??0);this.uni.uCar.value.set((car.x??0)+s*2.2,(car.y??0)+.75,(car.z??0)+c*2.2,0);this.uni.uCarF.value.set(s,0,c)}
    const vis=(x,y,z,r)=>{S.center.set(x,y,z);S.radius=r;return frustum?frustum.intersectsSphere(S):true},shade=T.shade;
    // traffic first: it must never be missing
    if(traffic)for(const v of traffic){if(v.off)continue;const dx=v.x-cx,dy=v.y-cy,dz=v.z-cz,d2=dx*dx+dy*dy+dz*dz;if(!(d2<(D+90)**2))continue;const d=Math.sqrt(d2),L=v._look?.id===v.seed+v.kind?v._look:(v._look=this.look(v));v._odo=(v._odo??0)+v.v*dt;if(!vis(v.x,v.y+1,v.z,L.l+1))continue;
      const e=d/zoom,lod=e<d0*1.6?0:e<d1*1.35?1:2,sh=d<shade,m=this.Mx.compose(this.f.set(v.x,v.y,v.z),this.q4.setFromEuler(this.E.set(v.pitch||0,v.yaw,v.roll||0,'YXZ')),this.one),i=tr.city?tr.wrapS?.call(tr,v.s??0)/tr.ds|0:0,lp=this.city&&this.lampAt&&v.s!=null?this.lampSet(i):this.L4,on=night;
      this.thing(L,m,0,0,0,0,lod,sh,lp,v._odo,-(v.steer||0),on,v.brake||0,v.ind||0,1);if(d<90)this.shadow(v.x,v.y,v.z,v.yaw,L.w*1.25,L.l*1.12,Math.tan(-(v.pitch||0)),.72);
      if(L.rider&&d<D){const pl=e<d0?0:e<d1?1:2;this.body(L.rider,m,0,0,0,0,v.kind=='bike'?(v._odo*.335/ (Math.PI*2)*3.1)%1:(t*.3+L.seed)%1,0,0,1,pl,sh,lp);if(L.pass)this.body(L.pass,m,0,0,0,0,(t*.25+L.seed)%1,0,0,1,pl,sh,lp)}
      if(on){const s=Math.sin(v.yaw),c=Math.cos(v.yaw),two=v.kind=='moto',b=BODY_L[L.part]??BODY_L.moto;if(v.kind!='bike'){const f=dx*s+dz*c<0,q=.55+.45*clamp(-(dx*s+dz*c)/d);if(f)for(const a of two?[0]:[-1,1])this.light(v.x+s*b[1]+c*b[0]*a,v.y+b[2],v.z+c*b[1]-s*b[0]*a,-(.32+d*.006)*q,1.5,1.35,1.1,1);else for(const a of two?[0]:[-1,1])this.light(v.x-s*b[4]+c*b[3]*a,v.y+b[5],v.z-c*b[4]-s*b[3]*a,-(.16+d*.003)*(1+v.brake),(.50+.45*v.brake),.018,.008,1);if(d<110)this.light(v.x+s*b[1],v.y+(b[2]*0),v.z+c*b[1],((v.yaw%6.2832)+6.2832)%6.2832,.20,.185,.155,0)}}}
    // things at their places
    for(const q of this.props){const dx=q.x-cx,dz=q.z-cz,d2=dx*dx+dz*dz,far=D*(q.far??1);if(d2>far*far||!vis(q.x,q.y+1,q.z,q.r))continue;const d=Math.sqrt(d2),e=d/zoom;this.thing(q,q.m??null,q.x,q.y,q.z,q.yaw,e<d0*1.3?0:e<d1?1:2,d<shade,q.lamp,0,q.steer??0,0,0,0,0);if(d<80&&q.w)this.shadow(q.x,q.y,q.z,q.yaw,q.w,q.l,q.slope??0,.6)}
    // people: the closest matter most, so the list is walked near to far when it would overflow
    const list=this.vis??=[];let n=0;const cs=car?.s??0,cv=Math.abs(car?.speed??0),run=race&&cv>6;
    for(const p of this.people){const dx=p.x-cx,dz=p.z-cz,d2=dx*dx+dz*dz;if(p.excite){let g=tr.delta?tr.delta(p.s,cs):0;const near=run&&g>-22&&g<75;p.w=damp(p.w,near?1:p.calm,near?4.5:1.1,dt)}if(d2>D2||!vis(p.x,p.y+1,p.z,1.3))continue;p.d2=d2;list[n++]=p}
    for(const p of this.walkers){p.u+=p.v*dt;const dx=p.x-cx,dz=p.z-cz,far=dx*dx+dz*dz>(D+30)**2;if(far&&(p.i=(p.i+1)%40))continue;this.walk(p);const ex=p.x-cx,ez=p.z-cz,d2=ex*ex+ez*ez;if(d2>D2||!vis(p.x,p.y+1,p.z,1.3))continue;p.d2=d2;list[n++]=p}
    list.length=n;let lim=D2;if(n>T.people){list.sort((a,b)=>a.d2-b.d2);n=T.people}
    for(let i=0;i<n;i++){const p=list[i],d=Math.sqrt(p.d2),e=d/zoom,lod=e<d0?0:e<d1?1:2;let ph=p.walk?p.u/(1.267*p.leg):t*p.sp+p.ph;ph-=Math.floor(ph);let p2=t*p.sp2+p.ph;p2-=Math.floor(p2);this.body(p,p.m??null,p.x,p.y,p.z,p.yaw,ph,p2,p.w,0,lod,d<shade,p.lamp);if(d<70)this.shadow(p.x,p.y,p.z,p.yaw,.42,.36,0,.62)}
    M.end();H.end();const up=(a,k)=>{a.clearUpdateRanges();a.addUpdateRange(0,k*4);a.needsUpdate=true};this.blob.geometry.instanceCount=this.nb;this.blob.visible=this.nb>0;if(this.nb){up(this.bA,this.nb);up(this.bB,this.nb)}this.glow.geometry.instanceCount=this.ng;this.glow.visible=this.ng>0;if(this.ng){up(this.gA,this.ng);up(this.gB,this.ng)}}
  lampSet(i){const l=this.city.lampP[this.lampAt[wrap(i,this.track.N)]],o=this._lp??=[0,0,0,1];o[0]=l[0];o[1]=l[1];o[2]=l[2];return o}
  /** Walk to and fro between two points of the footpath; turning round takes a moment. */
  walk(p){const L=p.b-p.a,T=L*2;let u=p.u%T;if(u<0)u+=T;const back=u>L,s=p.a+(back?T-u:u),q=this.track.pose(s,p.lat,this._w??={}),turn=x=>sstep(.5,0,x)*Math.PI*.5;p.x=q.x;p.z=q.z;p.y=this.foot(q,s,p.lat)+p.up;p.s=s;
    p.yaw=q.yaw+(back?Math.PI+turn(T-u)-turn(u-L):turn(L-u)-turn(u));if(this.lampAt)this.lampCopy(p.lamp,s)}
  lampCopy(o,s){const l=this.city.lampP[this.lampAt[wrap(s/this.track.ds|0,this.track.N)]];o[0]=l[0];o[1]=l[1];o[2]=l[2];o[3]=1}
  /** Where feet stand: the raised sidewalk of the road part inside the verge, else the ground. `q` is the pose at (s,lat). */
  foot(q,s,lat){const R=this.world?.road;return R?.walk&&this.city&&Math.abs(lat)<this.track.edge?q.y+R.walk(s,lat):this.gnd(q.x,q.z)}
  gnd(x,z){return this.city?this.city.ground(x,z):this.track.ground(x,z)}
}
// lamp positions: half distance, reach and height, front then rear
const BODY_L={sedan:[.62,2.15,.70,.64,2.18,.86],hatch:[.56,1.86,.76,.64,1.88,.96],suv:[.66,2.15,.88,.76,2.18,1.06],pickup:[.68,2.45,.94,.80,2.48,.90],bus:[.72,3.48,.80,.84,3.48,.95],truck:[.74,3.58,.74,.92,3.62,.72],moto:[0,.70,.90,0,.90,.75]};
/** Bundle the look of one person into the values the shader reads. */
export function person(P,o){const r=o.r??Math.random,sk=/* measured range of deep brown skin; darker than this a face in the shade has no features */[[.082,.038,.022],[.100,.048,.028],[.124,.061,.035],[.152,.077,.044],[.186,.098,.057],[.066,.031,.019]][r()*6|0],z=(a,w=0)=>[a[0],a[1],a[2],w],shoe=o.shoe??[[.02,.018,.017],[.05,.03,.018],[.012,.012,.014],[.55,.55,.53]][r()*4|0],num=o.num??0,sd=r();
  const p={parts:o.parts,row:P.row(o.sk,o.clip),row2:P.row(o.sk,o.clip2??o.clip),sp:P.speed(o.clip)*(.85+r()*.3),sp2:P.speed(o.clip2??o.clip)*(.85+r()*.3),ph:r(),k:o.k??(.95+r()*.09),w:0,calm:0,lamp:[0,0,0,0],sk:o.sk};
  p.leg=p.k*HEIGHT[o.sk]/1.815;p.look=new Float32Array([...z(o.A??[.5,.5,.5],o.pa),...z(o.B??[.05,.06,.1],o.pb),...z(o.C??[.3,.3,.3],o.pc),...sk,num,0,0,0,0,...shoe,sd,...(o.V??[.5,.02,.015]),0]);return p}
