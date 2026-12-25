// Where everything beside the road stands: looks for free, level ground beyond the barrier and fills it, always the same way for the same circuit.
import {THREE,fx,rng,clamp,lerp,wrap,loadJSON,mapFile,pixels} from './core.js';
import {person} from './street.js';
import {BODIES} from './street_cars.js';
const lin=h=>{const c=new THREE.Color(h);return[c.r,c.g,c.b]},CL=(...a)=>a.map(lin);
const SHIRT=CL('#eceae4','#eceae4','#c9d6e4','#2f5f8f','#8e2f25','#d8a42e','#3b6b47','#23272e','#7b4a78','#c86a34','#5f7f8f'),TROUSER=CL('#1c2436','#23262b','#4a4034','#6d5b42','#2b3a4f','#39424a'),SUIT=CL('#1b2130','#26282c','#39332d','#3a4250');
// two colours of a printed cloth
const WAX=[['#b0301c','#e2a21c'],['#1f5fa0','#e8b32a'],['#c9561c','#1f7a6b'],['#5b2470','#e09a1a'],['#1d7a4b','#f0c22e'],['#a01f4c','#f0b040'],['#14508a','#d8502a'],['#d08a12','#233f78']].map(a=>a.map(lin));
const SCHOOL=[['#f0f0ee','#1b2a4c'],['#a9c4e2','#1b2a4c'],['#f0f0ee','#1d5a3a'],['#c9b183','#4a3a26'],['#f0f0ee','#6a1f2c']].map(a=>a.map(lin));
export class Planner{
  constructor(st){this.st=st;this.t=st.track;this.city=st.city;this.r=rng(4242);this.people=[];this.things=[];this.walkers=[];this.path=null;this.busy=[[],[]];this.N=this.t.N}
  g(x,z){return this.st.gnd(x,z)}
  /** Which strips of the verge are taken: 12 bands of half a metre from |lat| 9.8 on, for each side and sample. */
  scan(){const t=this.t,N=this.N,B=12,occ=this.occ=[new Uint8Array(N*B),new Uint8Array(N*B)],C=12,H=new Map(),key=(x,z)=>(Math.floor(x/C)+400)*1000+Math.floor(z/C)+400;for(let i=0;i<N;i++){const k=key(t.x[i],t.z[i]);(H.get(k)??H.set(k,[]).get(k)).push(i)}
    const near=new Set();for(let i=0;i<N;i++)for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)near.add(key(t.x[i]+a*C,t.z[i]+b*C));
    const mark=this.mark=(x,z,r)=>{const kx=Math.floor(x/C),kz=Math.floor(z/C);if(!near.has((kx+400)*1000+kz+400))return;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const l=H.get((kx+a+400)*1000+kz+b+400);if(l)for(const i of l){const dx=x-t.x[i],dz=z-t.z[i],al=dx*t.tx[i]+dz*t.tz[i];if(Math.abs(al)>1.6+r)continue;const lat=-dx*t.tz[i]+dz*t.tx[i],o=occ[lat<0?0:1];const q=Math.abs(lat);for(let j=Math.max(0,Math.floor((q-r-9.8)*2));j<=Math.min(B-1,Math.floor((q+r-9.8)*2-.12));j++)o[i*B+j]=1}}};
    const v=new THREE.Vector3(),m=new THREE.Matrix4();this.st.scene.updateMatrixWorld(true);
    for(const root of[this.city?.group,this.st.signs?.group])root?.traverse(o=>{if(!o.isMesh||o.isBatchedMesh)return;const p=o.geometry.getAttribute('position');if(!p||o.geometry.isInstancedBufferGeometry)return;
      if(o.isInstancedMesh){for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);v.setFromMatrixPosition(m);mark(v.x,v.z,.45)}return}
      const id=!o.matrixWorld.equals(new THREE.Matrix4());for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);if(id)v.applyMatrix4(o.matrixWorld);if(!near.has(key(v.x,v.z)))continue;const h=v.y-this.g(v.x,v.z);if(h>.12&&h<2.3)mark(v.x,v.z,0)}});
    for(const p of t.city?.palms??[])mark(p[0],p[1],.35)}
  async trees(){const T=await loadJSON(mapFile('trees.json')),R=Array.isArray(T[0][0])?T.flat():T;for(const a of R)this.mark(a[0]/20,a[1]/20,.8);this.treeAt=R}
  /** Is the strip from lat a to b free and level along s0..s1? */
  free(d,s0,s1,a,b,slope=.36,drop=1.7){const t=this.t,k=d<0?0:1;for(const[u,v]of this.busy[k])if(s1>u-1&&s0<v+1)return false;const i0=Math.floor(s0/t.ds),i1=Math.ceil(s1/t.ds);for(let i=i0;i<=i1;i++){const j=wrap(i,this.N);for(let q=Math.max(0,Math.floor((a-9.8)*2));q<Math.min(12,Math.ceil((b-9.8)*2));q++)if(this.occ[k][j*12+q])return false;
      if(t.bridge&&j>t.bridge[0]-16&&j<t.bridge[1]+16)return false;const p=(l)=>{const x=t.x[j]-t.tz[j]*l*d,z=t.z[j]+t.tx[j]*l*d;return this.g(x,z)},A=p(a),B=p(b);if(Math.abs(A-B)>slope*(b-a)||Math.abs((A+B)/2-t.y[j])>drop)return false;if(i>i0){if(Math.abs(A-this._pa)>.95)return false}this._pa=A}return true}
  take(d,s0,s1){this.busy[d<0?0:1].push([s0,s1])}
  at(s,d,lat){const q=this.t.pose(s,lat*d,{});q.y=this.g(q.x,q.z);return q}
  /** Yaw of someone who looks across the road from side d (then turned by `a`). */
  face(q,d,a=0){return Math.atan2(q.tz*d,-q.tx*d)+a}
  thing(part,q,yaw,o={}){const r=this.r,lamp=[0,0,0,0];if(this.st.lampAt)this.st.lampCopy(lamp,this.t.wrapS(o.s??0));const c=Math.cos(yaw),s=Math.sin(yaw);const e={part,x:q.x,y:q.y+(o.up??this.up??0),z:q.z,yaw,a:[.6,.6,.6],b:[.5,.5,.5],seed:r(),lamp,r:2.6,body:Math.max(0,BODIES.indexOf(part=='truck'?'cab':part)),...o};
    if(o.tilt)e.m=this.tilt(q,yaw,o.w??.5,o.l??1,e.y-q.y);if(o.base){let y=-1e9;for(const[u,v]of[[-1,-1],[1,-1],[1,1],[-1,1],[0,0]])y=Math.max(y,this.g(q.x+c*u*o.w+s*v*o.l,q.z-s*u*o.w+c*v*o.l));e.y=y+.02;e.top=y}
    // follow the slope along its own length
    if(o.l){const h=(k)=>this.g(q.x+s*k,q.z+c*k);e.slope=(h(o.l)-h(-o.l))/(2*o.l)}this.things.push(e);return e}
  /** Matrix of something that stands on sloping ground. */
  tilt(q,yaw,w,l,up=0){const c=Math.cos(yaw),s=Math.sin(yaw),f=new THREE.Vector3(s*2*l,this.g(q.x+s*l,q.z+c*l)-this.g(q.x-s*l,q.z-c*l),c*2*l).normalize(),x=new THREE.Vector3(c*2*w,this.g(q.x+c*w,q.z-s*w)-this.g(q.x-c*w,q.z+s*w),-s*2*w).normalize(),y=new THREE.Vector3().crossVectors(f,x).normalize();x.crossVectors(y,f);return new THREE.Matrix4().makeBasis(x,y,f).setPosition(q.x,q.y+up,q.z)}
  who(o,q,yaw,s=0){const p=person(this.st.P,{r:this.r,...o});p.x=q.x;p.y=q.y+(o.up??this.up??0);p.z=q.z;p.yaw=yaw;p.s=this.t.wrapS(s);p.excite=!!o.excite;p.m=o.m??null;p.calm=o.calm??0;p.w=p.calm;if(this.st.lampAt)this.st.lampCopy(p.lamp,p.s);this.people.push(p);return p}
  /** An ordinary passer-by: type, clothes, hair and what is carried. */
  folk(kind){const r=this.r,p=a=>a[r()*a.length|0],o={r};kind??=p(['man','man','man','woman','woman','kitenge','kitenge','officeM','officeF']);
    if(kind=='man'){o.sk='M';o.parts=[p(['m_tee','m_shirt','m_shirt','m_jacket']),'head_M'];o.A=p(SHIRT);o.B=p(TROUSER);o.C=p(SHIRT);if(o.parts[0]=='m_shirt'&&r()<.45){o.pa=p([1,2]);o.C=p(SHIRT)}if(o.parts[0]=='m_jacket')o.A=p(CL('#23272e','#3d3226','#2d3d2c','#5b2620','#4a5058'));const h=r();o.parts.push(h<.72?'crop_M':h<.95?'cap_M':'straw_M')}
    else if(kind=='officeM'){o.sk='M';o.parts=['m_suit','head_M','crop_M'];o.A=p(SUIT);o.B=o.A;o.shoe=[.012,.010,.009]}
    else if(kind=='woman'){o.sk='F';o.parts=[p(['f_tee','f_dress','f_dress']),'head_F',p(['braids_F','bun_F','afro_F','crop_F','braids_F'])];o.A=p(SHIRT);o.B=o.parts[0]=='f_tee'?p(TROUSER):p(SHIRT.slice(2));if(o.parts[0]=='f_dress'&&r()<.5){const w=p(WAX);o.B=w[0];o.C=w[1];o.pb=3+(r()*4|0)}}
    else if(kind=='officeF'){o.sk='F';o.parts=['f_office','head_F',p(['bun_F','braids_F','crop_F'])];o.A=p(CL('#f0eee8','#c9d6e4','#e6c9cf','#23272e'));o.B=p(SUIT);o.shoe=[.012,.010,.009]}
    else if(kind=='kitenge'){const w=p(WAX),id=3+(r()*4|0);o.sk='F';o.parts=['f_kitenge','head_F',p(['wrap_F','wrap_F','scarf_F','braids_F','bun_F'])];o.B=w[0];o.C=w[1];o.pb=id;if(r()<.55){o.A=w[0];o.pa=id}else o.A=p(SHIRT);o.pc=id;if(r()<.24){o.parts.push('baby_F')}}
    else if(kind=='boy'||kind=='girl'){const u=this.uniform??p(SCHOOL);o.sk='C';o.parts=[kind=='boy'?'c_boy':'c_girl','head_C'];o.A=u[0];o.B=u[1];o.k=.86+r()*.20;o.shoe=[.012,.010,.009];if(r()<.7){o.parts.push('pack_C');o.V=p(CL('#1c3f7c','#7d1518','#2b2d31','#1f6b45'))}}
    else if(kind=='cleaner'){o.sk=r()<.65?'F':'M';o.parts=[o.sk=='F'?'f_tee':'m_work','head_'+o.sk,(o.sk=='F'?'scarf_F':'cap_M'),'vest_'+o.sk];o.A=lin('#1f6b45');o.B=lin('#1f5f40');o.C=lin('#1f6b45');o.V=lin('#e8671a');o.pc=0}
    else if(kind=='police'){o.sk='M';o.parts=['m_shirt','head_M','peak_M','vest_M'];o.A=lin('#2a3140');o.B=lin('#1b2030');o.C=lin('#161c2c');o.V=lin('#e3c414');o.shoe=[.01,.01,.01]}
    else if(kind=='picker'){o.sk=r()<.7?'F':'M';o.parts=[o.sk=='F'?'f_tee':'m_work','head_'+o.sk,(o.sk=='F'?p(['scarf_F','wrap_F']):'straw_M'),'tea_'+o.sk];o.A=lin('#d9b51c');o.B=lin('#c9a51a');const w=p(WAX);o.C=o.sk=='F'?w[0]:lin('#c9a51a');if(o.sk=='F')o.A=lin('#d9b51c')}
    else if(kind=='moto'){o.sk='M';o.parts=['m_shirt','head_M',r()<.6?'helmet_M':'crop_M','vest_M'];o.A=p(CL('#20242c','#3a3f48','#d8d8d4'));o.B=p(TROUSER);o.V=p(CL('#c9201a','#c9201a','#c9201a','#d8d021','#1d5fb0'));o.C=p(CL('#b3150f','#b3150f','#ececea','#15171a'));o.num=1+(r()*62|0)}
    return o}
  /** Two half-circles of people in conversation. */
  chat(s,d,lat,n){const c=this.at(s,d,lat),r=this.r,a0=r()*6.28;for(let i=0;i<n;i++){const a=a0+i/n*Math.PI*2+(r()-.5)*.35,R=.52+.07*n,q={x:c.x+Math.sin(a)*R,z:c.z+Math.cos(a)*R};q.y=this.g(q.x,q.z);this.who({...this.folk(),clip:i==0?'talk':['idle','hips','fold','talk','back'][r()*5|0]},q,a+Math.PI+(r()-.5)*.3,s)}}
  /** Spectators in two rows behind a crowd barrier. */
  crowd(s0,len,d,base=10.5){const r=this.r,dens=this.st.T.n,nb=Math.floor(len/2.16);this.take(d,s0-1,s0+len+1);for(let i=0;i<nb;i++){const s=s0+(i+.5)*2.16,q=this.at(s,d,base-.12);this.thing('barrier',q,this.face(q,d),{s,r:1.5,far:.75});if(i%4==1){const b=this.at(s,d,base-.18);this.thing('banner',b,this.face(b,d),{s,r:1.5,far:.75,w:.9,l:.3,tilt:1})}}
    const flags=['flag'],U=this.uniform;for(let k=0;k<2;k++)for(let s=s0+.5+k*.35;s<s0+len-.4;s+=(.72+r()*.62)/dens){if(k&&r()<.35)continue;const q=this.at(s,d,base+.42+k*.92+r()*.22),z=r(),kid=z<.20&&!k;q.up=this.up;this.fan(q,this.face(q,d,(r()-.5)*.5),s,kid)}this.uniform=U}
  bleacher(s,d){const r=this.r,q=this.at(s,d,11.75),y=this.face(q,d),c=Math.cos(y),n=Math.sin(y),H=this.t.pose(s,d*9.4,{}).y;q.y=H-.02;this.thing('steps',q,y,{s,r:4,up:0});this.uniform=r()<.5?SCHOOL[r()*SCHOOL.length|0]:null;
    for(let j=0;j<3;j++)for(let i=0;i<7;i++){if(r()>.80*Math.sqrt(this.st.T.n))continue;const x=-2.3+i*.76+(r()-.5)*.22,z=.95-j*.9+(r()-.5)*.2,e={x:q.x+c*x+n*z,y:q.y+.1+j*.4,z:q.z-n*x+c*z};this.fan(e,y+(r()-.5)*.5,s,!j&&r()<.35)}this.uniform=null}
  /** One spectator: calm until the cars come. */
  fan(q,yaw,s,kid){const r=this.r,o=this.folk(kid?(r()<.5?'boy':'girl'):undefined);let clip=['wave','clap','idle','clap','hips','clap','phone','talk'][r()*8|0],c2='cheer';if(r()<.30){clip=c2='flag';o.parts=[...o.parts.filter(n=>!n.startsWith('pack')),'flag_'+o.sk]}else if(r()<.25)c2='wave';if(o.parts.includes('baby_F'))c2='wave';this.who({...o,clip,clip2:c2,excite:clip!=c2,calm:clip=='idle'||clip=='hips'?0:.12*r(),up:q.up??0},q,yaw,s)}
  motos(s,d,n){const r=this.r;for(let i=0;i<n;i++){const u=s+i*1.05,q=this.at(u,d,12.05),yaw=this.face(q,d,.55*d),a=CL('#a51512','#a51512','#14161a','#1c3f7c')[r()*4|0];const m=this.thing('moto',q,yaw,{s:u,a,b:a,w:.3,l:.66,v:r()*7|0,steer:.25,r:1.6,tilt:1});if(i%3!=2)this.who({...this.folk('moto'),clip:'wait',m:m.m},q,yaw,u)}
    for(let i=0;i<2;i++){const u=s+n*1.05+.2+i*.8,q=this.at(u,d,11.8+i*.5);this.who({...this.folk('moto'),clip:i?'talk':'fold'},q,this.face(q,d,i?1.2:-1.9),u)}}
  async build(){const t=this.t,r=this.r,len=t.length,dens=this.st.T.n;this.scan();await this.trees();this.up=0;if(this.city){this.footpath();this.up=.045;this.kigali(len,dens)}else this.kivu(len,dens);return this}
  /** Slot search: the first free place of length `L` at or after `s`. */
  slot(d,s,L,a,b,reach=60,...lim){for(let o=0;o<reach;o+=3)if(this.free(d,s+o,s+o+L,a,b,...lim))return s+o;return null}
  kigali(len,dens){const r=this.r,t=this.t,K=(d,i)=>t.kinds?.[d<0?0:1]?.[wrap(Math.round(i),this.N)];
    // spectators: steps along the start straight, then both roundabouts and the outside of the sharpest bends
    let row=0;for(const d of[1,-1])for(let s=-72;s<96;s+=3){if(row>=12)break;if(!this.free(d,s,s+5.4,10.35,13.1,1.2,2.4))continue;this.take(d,s-.3,s+5.7);this.bleacher(s+2.7,d);if(++row%6==0)break}
    for(const[s,d,n]of[[-46,1,14],[-28,-1,14],[-8,1,16],[6,-1,14],[26,1,12],[34,-1,12],[60,1,10]]){const q=this.slot(d,s,n,10.6,12.4,14);if(q!=null)this.crowd(q,n,d)}
    const spots=[];for(const c of t.city.rounds??[]){const l=t.locate(c[0],c[1],-1);spots.push(l.s)}{const k=[...Array(this.N).keys()].filter(i=>i%4==0).sort((a,b)=>Math.abs(t.k[b])-Math.abs(t.k[a])),u=[];for(const i of k){if(u.length>=9)break;if(u.every(j=>Math.abs(t.delta(i*t.ds,j*t.ds))>240)&&i*t.ds>150&&i*t.ds<len-150)u.push(i)}spots.push(...u.map(i=>i*t.ds))}
    for(const s of spots)for(const d of[1,-1]){const L=9+(r()*5|0),q=this.slot(d,s-14-L*.5,L,10.6,12.4,36);if(q!=null)this.crowd(q,L,d)}
    // the rest of the street: one feature about every 55 m on each side
    const deck=['stop','fruit','moto','talk','kiosk','momo','school','cleaner','moto','coffee','cars','talk','momo','bus','fruit','police'];let n=0;
    for(const d of[1,-1])for(let s=95+(d<0?28:0);s<len-80;s+=(46+r()*22)/Math.sqrt(dens)){const f=deck[(n++*7+(d<0?5:0))%deck.length],put=(L,a,b,fn)=>{const q=this.slot(d,s,L,10.45,b,42)??this.slot(d,s,L,a,b,42);if(q==null)return false;this.take(d,q-.5,q+L+.5);fn(q);return true};
      if(f=='stop')put(17,11.0,13.3,q=>{const p=this.at(q+2.6,d,12.75);this.thing('stop',p,this.face(p,d),{s:q+2.6,a:lin('#174f9c'),w:2.6,l:.8,r:3.2,base:1});for(let i=0;i<4;i++){const u=q+.7+i*1.15+r()*.3,e=this.at(u,d,i==1||i==2?12.80:12.0);if(i==1||i==2)this.who({...this.folk(),clip:'sit',up:.10},this.at(u,d,12.98),this.face(e,d),u);else this.who({...this.folk(),clip:['idle','phone','talk','hips'][r()*4|0]},e,this.face(e,d,(r()-.5)),u)}const big=r()<.4,l=big?11:7,b=this.at(q+6.2+l/2,d,11.75);this.thing(big?'city':'bus',b,d>0?b.yaw:b.yaw+Math.PI,{s:q+10,a:lin('#eceeec'),b:CL('#0b5fa5','#1a8a4a','#e0a51c')[r()*3|0],v:r()*7|0,w:big?1.35:1.15,l:l/2-1,r:big?6:4,tilt:1});this.board(q+6.2+l-2.4,d)})||this.fill(s,d);
      else if(f=='bus')put(8,10.9,12.95,q=>{const b=this.at(q+4,d,11.9);this.thing('bus',b,d>0?b.yaw:b.yaw+Math.PI,{s:q+4,a:lin('#eceeec'),b:CL('#0b5fa5','#1a8a4a','#e0a51c','#b3261e')[r()*4|0],v:r()*7|0,w:1.0,l:2.2,r:4,tilt:1});this.board(q+6,d)})||this.fill(s,d);
      else if(f=='cars')put(11,10.9,12.8,q=>{for(let i=0;i<2;i++){const b=this.at(q+2.6+i*5.6,d,11.85),k=['sedan','suv','hatch','pickup'][r()*4|0];this.thing(k,b,d>0?b.yaw:b.yaw+Math.PI,{s:q+2.6+i*5.6,a:CL('#e9eaea','#c9cdd0','#2a2d31','#7d1518','#1d3a66','#8f969b')[r()*6|0],v:r()*7|0,w:.9,l:1.4,r:3,tilt:1})}})||this.fill(s,d);
      else if(f=='moto'){const m=3+(r()*4*dens|0);put(m*1.05+2,11.0,13.1,q=>this.motos(q+.6,d,m))||this.fill(s,d)}
      else if(f=='fruit')put(4.6,11.4,13.4,q=>this.stand('fruit',q+2.3,d,12.55,CL('#1d7a4b','#c23a22','#1c4f96','#e0a51c')[r()*4|0],lin('#efece2'),1.5))||this.fill(s,d);
      else if(f=='kiosk')put(4.2,11.3,13.6,q=>this.stand('kiosk',q+2.1,d,12.72,CL('#1c5fa6','#c9562a','#1d7a5b','#e2b02a')[r()*4|0],CL('#e0a51c','#efece2')[r()*2|0],1.35))||this.fill(s,d);
      else if(f=='momo')put(3.2,11.1,13.2,q=>this.stand('momo',q+1.6,d,12.3,CL('#e8b51c','#c9302a','#1f7a9b')[r()*3|0],CL('#0c6b63','#efece2')[r()*2|0],1.0))||this.fill(s,d);
      else if(f=='coffee')put(5,11.2,13.3,q=>this.stand('coffee',q+2.6,d,12.45,lin('#8a4a22'),lin('#efe6d2'),1.5))||this.fill(s,d);
      else if(f=='talk')put(3,11.1,13.2,q=>this.chat(q+1.5,d,12.2,2+(r()*3|0)))||this.fill(s,d);
      else if(f=='school')this.fill(s,d,'school');else if(f=='cleaner')put(3,10.6,12.6,q=>{const p=this.at(q+1,d,11.5);const k=this.folk('cleaner');this.who({...k,parts:[...k.parts,'broom_'+k.sk],clip:'sweep'},p,p.yaw+(r()<.5?0:Math.PI),q);const b=this.at(q+2.6,d,12.3);this.thing('bin',b,0,{s:q,w:.35,l:.35,r:1})})||this.fill(s,d);
      else if(f=='police')put(3,10.4,12.2,q=>{const p=this.at(q+1.5,d,11);this.who({...this.folk('police'),clip:r()<.5?'halt':'lead'},p,this.face(p,d,(r()-.5)*.6),q)})||this.fill(s,d)}
    // people on the footpath between those places
    for(const d of[1,-1]){const B=[...this.busy[d<0?0:1]].sort((a,b)=>a[0]-b[0]);let a=70;for(const b of[...B.filter(b=>b[0]>70),[len-70,len]]){this.stroll(d,a,b[0]-1.2);a=Math.max(a,b[1]+1.2)}}}
  /** Passengers getting on: a short, orderly line at the door. */
  board(s,d){const r=this.r;for(let i=0;i<3;i++){const u=s-i*.75,q=this.at(u,d,d>0?13.1:13.1);this.who({...this.folk(),clip:['idle','phone','idle'][i]},q,q.yaw+(d>0?0:Math.PI)+(r()-.5)*.3,u)}}
  stand(part,s,d,lat,a,b,w){const r=this.r,q=this.at(s,d,lat),y=this.face(q,d);const B0=this.thing(part,q,y,{s,a,b,w:w*1.05,l:.9,r:3,base:1});q.y=B0.top+.02;
    // `front` people stand on the road side of the counter, the seller behind it
    const P=(x,z,o,turn=0)=>{const c=Math.cos(y),n=Math.sin(y),e={x:q.x+c*x+n*z,z:q.z-n*x+c*z};const on=Math.abs(z)<1.0;e.y=on?q.y+(part=='kiosk'?.0:0):this.g(e.x,e.z);this.who({...o,up:on?(o.up??.03):this.up},e,y+turn,s)},B=Math.PI;
    if(part=='fruit'){P(.2,-.62,{...this.folk('kitenge'),clip:'serve'});P(-.6,1.15,{...this.folk(),clip:'idle'},B);if(r()<.7)P(.55,1.25,{...this.folk('woman'),clip:'talk'},B-.3)}
    else if(part=='kiosk'){P(.1,.12,{...this.folk(),clip:'serve',up:.12});P(-.3,1.55,{...this.folk(),clip:'idle'},B);if(r()<.5)P(.7,1.75,{...this.folk('woman'),clip:'phone'},B+.4)}
    else if(part=='momo'){P(0,-.12,{...this.folk(r()<.5?'man':'woman'),clip:'sit'});P(.15,1.15,{...this.folk(),clip:'phone'},B)}
    else{P(-.1,-.62,{...this.folk('woman'),clip:'serve'});P(-1.35,.55,{...this.folk('officeM'),clip:'sit'},1.2);P(-.45,.95,{...this.folk('man'),clip:'talk'},B)}}
  fill(s,d,kind){const r=this.r;if(kind!='school'&&r()<.5)return;const q=this.slot(d,s,26,11.85,13.1,20);if(q==null)return;this.take(d,q,q+26);const n=kind=='school'?5:2,o=r()<.5?1:-1;this.uniform=SCHOOL[r()*SCHOOL.length|0];for(let i=0;i<n;i++)this.go({...this.folk(kind=='school'?(r()<.5?'boy':'girl'):undefined),clip:'walk'},d,q+.5,q+25.5,12.05+(i%2)*.62,(i>>1)*.95+r()*.3+(o<0?26:0),.95);this.uniform=null}
  go(o,d,a,b,lat,u,v){const p=person(this.st.P,{r:this.r,...o});p.walk=true;p.a=a;p.b=b;p.lat=lat*d;p.u=u;p.v=v*p.leg;p.up=this.up;p.i=this.r()*40|0;p.x=p.z=1e5;p.y=0;this.walkers.push(p);return p}
  stroll(d,a,b){const r=this.r;
    // cut the stretch where the path is blocked
    let s0=null;const flush=e=>{if(s0==null)return;const L=e-s0;if(L>18){const n=Math.max(1,Math.round(L/21*this.st.T.n));for(let i=0;i<n;i++){const k=r();let o=this.folk(k<.10?'kitenge':undefined),clip='walk';if(o.sk=='F'&&k<.10&&!o.parts.includes('baby_F')){clip=r()<.5?'carry':'carry2';o.parts=o.parts.filter(p=>!/wrap|bun|braids/.test(p));o.parts.push('scarf_F',clip=='carry'?['basket_F','bunch_F','basket_F'][r()*3|0]:'agaseke_F')}else if(o.sk=='F'&&k<.45){o.parts.push('handbag_F');o.V=CL('#2b1a12','#7d1518','#15171a','#a8752c')[r()*4|0]}else if(o.sk=='M'&&k>.8&&k<.92&&o.parts[0]!='m_suit'){o.parts.push('pack_M');o.V=CL('#1c2436','#2b2d31','#3c4a34')[r()*3|0]}
        if(k>.88){clip='umbw';o.parts.push('umb_'+o.sk);o.V=CL('#7d1518','#15171a','#1c3f7c','#d8a42e')[r()*4|0]}
        this.go({...o,clip},d,s0,e,11.98+[0,.42,.85][r()*3|0],r()*L*2,.98+r()*.30);if(r()<.22&&clip=='walk'){const w=this.walkers[this.walkers.length-1],m=this.go({...this.folk(),clip:'walk'},d,s0,e,0,w.u,1);m.lat=w.lat+(Math.abs(w.lat)>12.5?-.62:.62)*d;m.v=w.v}}}s0=null};
    for(let s=a;s<b;s+=3){const ok=this.free(d,s,s+3,11.85,13.0,.30,1.1);if(ok&&s0==null)s0=s;else if(!ok)flush(s-.8)}flush(b)}
  /** Paved footpath along the verge, as on the main avenues of Kigali. */
  footpath(){const t=this.t,G=[];this.busy=[[],[]];for(const d of[-1,1]){let P=[],U=[],I=[],pr=-1,cut=false;const done=()=>{if(I.length){G.push([P,U,I])}P=[];U=[];I=[];pr=-1};
      for(let i=0;i<=this.N;i++){const s=i*t.ds;if(!this.free(d,s,s,11.85,13.1,.34,1.3)){pr=-1;continue}const j=wrap(i,this.N),n=P.length/3;for(const[l,h]of[[11.70,-.06],[11.70,.045],[11.78,.052],[13.02,.052],[13.10,.045],[13.10,-.10]]){const x=t.x[j]-t.tz[j]*l*d,z=t.z[j]+t.tx[j]*l*d;P.push(x,this.g(x,z)+h,z);U.push(l,s)}if(pr>=0)for(let k=0;k<5;k++){const a=pr+k,b=n+k;d>0?I.push(a,b,a+1,b,b+1,a+1):I.push(a,a+1,b,b,a+1,b+1)}pr=n;if(i%170==169&&!cut){done();cut=true;i--}else cut=false}done()}
    const g=new THREE.Group(),mat=fx(new THREE.MeshStandardMaterial({roughness:.9}),{key:'street-path',vp:'attribute vec2 aL;varying vec2 vL;',v:[['begin_vertex','vL=aL;']],fp:'varying vec2 vL;',f:[['map_fragment',`{float px=max(fwidth(vL.x),fwidth(vL.y));vec2 q=vL*vec2(5.,10.);q.x+=step(.5,fract(q.y*.5))*.5;vec2 f=.5-abs(fract(q)-.5);float j=smoothstep(.02,.07,min(f.x,f.y*.5));j=mix(j,.86,smoothstep(.02,.06,px));vec3 n=texture2D(uNoise,vL*.09).rgb;float id=h12(floor(q));
      vec3 c=mix(vec3(.30,.285,.265),vec3(.34,.17,.125),step(12.27,vL.x)*step(vL.x,12.53));c*=mix(1.,.82+.32*id,smoothstep(.09,.03,px))*(.80+.42*n.g);float k=step(vL.x,11.80)+step(13.0,vL.x);c=mix(c*mix(.45,1.,j),vec3(.40,.39,.37)*(.8+.3*n.b),min(1.,k));diffuseColor.rgb=c*(1.-.45*uWet);}`],['roughnessmap_fragment','roughnessFactor=mix(.92,.35,uWet);']]});
    for(const[P,U,I]of G){const q=new THREE.BufferGeometry();q.setAttribute('position',new THREE.Float32BufferAttribute(P,3));q.setAttribute('aL',new THREE.Float32BufferAttribute(U,2));q.setIndex(I);q.computeVertexNormals();const m=new THREE.Mesh(q,mat);m.receiveShadow=true;g.add(m)}this.path=g}
  kivu(len,dens){const r=this.r,t=this.t,near=(s,L,f)=>{for(const d of r()<.5?[1,-1]:[-1,1]){const q=this.slot(d,s,L,10.5,12.6,70,.30,1.0);if(q!=null){this.take(d,q-1,q+L+1);f(q,d);return true}}return false};
    for(const s of[-40,-22,4,22,48])near(s,10,(q,d)=>this.crowd(q,10,d,10.55));const deck=['fruit','bikes','talk','crowd','momo','talk','bikes','jerry','crowd','fruit','coffee'];let n=0;
    for(let s=120;s<len-120;s+=(62+r()*40)/Math.sqrt(dens)){const f=deck[n++%deck.length];
      if(f=='fruit')near(s,4.6,(q,d)=>this.stand('fruit',q+2.3,d,11.9,CL('#1d7a4b','#c23a22','#1c4f96')[r()*3|0],lin('#efece2'),1.5));else if(f=='momo')near(s,3.2,(q,d)=>this.stand('momo',q+1.6,d,11.7,CL('#e8b51c','#1f7a9b')[r()*2|0],lin('#0c6b63'),1));else if(f=='coffee')near(s,5,(q,d)=>this.stand('coffee',q+2.6,d,11.9,lin('#8a4a22'),lin('#efe6d2'),1.5));
      else if(f=='crowd')near(s,8,(q,d)=>this.crowd(q,8,d,10.55));else if(f=='talk')near(s,3,(q,d)=>this.chat(q+1.5,d,11.5,2+(r()*3|0)));
      else if(f=='jerry')near(s,3,(q,d)=>{const p=this.at(q+1,d,11.2);this.thing('jerry',p,this.face(p,d),{s:q,w:.6,l:.4,r:1.2});const e=this.at(q+2,d,11.4);this.who({...this.folk('kitenge'),clip:'hips'},e,this.face(e,d,-.8),q)});
      else near(s,4,(q,d)=>{const p=this.at(q+2,d,11.3),y=d>0?p.yaw:p.yaw+Math.PI,k=r()<.6?'bikeBananas':'bikeJerry';this.thing(k,p,y,{s:q,a:CL('#15171a','#1c3f7c')[r()*2|0],w:.3,l:.6,r:1.6,tilt:1});const e={x:p.x+Math.cos(y)*.46,z:p.z-Math.sin(y)*.46};e.y=this.g(e.x,e.z);this.who({...this.folk('man'),clip:'talk'},e,y,q);const w=this.at(q+3.6,d,11.6);this.who({...this.folk(),clip:'fold'},w,this.face(w,d,1.4*d),q)})}
    // cattle and goats on the grass, tea pickers in the fields, well away from the road
    const M=t.h?.mask;if(M)this.mask=(x,z)=>{const i=clamp((x/3072+.5)*M.w|0,0,M.w-1),j=clamp((z/3072+.5)*M.h|0,0,M.h-1),o=(j*M.w+i)*4;return{tea:M.data[o]/255,water:this.g(x,z)<1.2}};this.fields()}
  fields(){const r=this.r,t=this.t,S=this.treeAt,cell=new Map(),k=(x,z)=>Math.floor(x/8)*4096+Math.floor(z/8);for(const a of S){const q=k(a[0]/20,a[1]/20);(cell.get(q)??cell.set(q,[]).get(q)).push(a)}const clear=(x,z,m)=>{for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const a of cell.get(k(x+i*8,z+j*8))??[])if(Math.hypot(a[0]/20-x,a[1]/20-z)<m)return false;return true};
    const road=(x,z)=>{const l=t.locate(x,z,-1);return Math.hypot(x-t.x[l.i],z-t.z[l.i])},flat=(x,z)=>Math.hypot(this.g(x+1.5,z)-this.g(x-1.5,z),this.g(x,z+1.5)-this.g(x,z-1.5))/3,sea=-1e9;let cows=0,teas=0;const mask=this.mask;
    for(let i=20;i<this.N;i+=Math.round(16/this.st.T.n)){const d=r()<.5?1:-1,l=17+r()*22,p=t.pose(i*t.ds,l*d,{});if(road(p.x,p.z)<15||!clear(p.x,p.z,3))continue;const y=this.g(p.x,p.z),f=flat(p.x,p.z),m=mask?.(p.x,p.z);if(Math.abs(y-p.y)>11||m?.water)continue;
      if(m?.tea>.5&&teas<60){teas++;for(let j=0;j<4;j++){const x=p.x+(r()-.5)*11,z=p.z+(r()-.5)*11;if((mask(x,z).tea??0)<.5||road(x,z)<13||!clear(x,z,1.5))continue;const o=this.folk('picker');this.who({...o,clip:'pick'},{x,y:this.g(x,z)+.02,z},r()*6.28,i*t.ds)}}
      else if(f<.30&&cows<26&&!(m?.tea>.1)){cows++;const goat=r()<.45,nq=goat?4:3;for(let j=0;j<nq;j++){const x=p.x+(r()-.5)*(goat?6:11),z=p.z+(r()-.5)*(goat?6:11);if(road(x,z)<13.5||!clear(x,z,1.8)||flat(x,z)>.34)continue;if(!goat&&this.things.some(q=>q.part=='cow'&&Math.hypot(q.x-x,q.z-z)<2.6))continue;const y0=this.g(x,z);const a=goat?CL('#d8d2c4','#5b3a22','#1d1814','#a8805a')[r()*4|0]:CL('#5a2412','#6b2e16','#7a3a1c','#3a1a10','#8a5a32')[r()*5|0];this.thing(goat?'goat':'cow',{x,y:y0-.03,z},r()*6.28,{a,b:lin('#e2dac8'),patch:r()<.4?.12:-.25,k:goat?.85+r()*.3:.94+r()*.14,w:goat?.18:.35,l:goat?.32:.7,r:2,tilt:1})}
        if(!goat){const x=p.x+6.5,z=p.z+2;if(road(x,z)>13.5)this.who({...this.folk('man'),clip:'back'},{x,y:this.g(x,z),z},r()*6.28,i*t.ds)}}}}
}
