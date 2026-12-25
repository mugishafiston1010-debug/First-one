// Street furniture of both circuits: traffic signs, street names, traffic lights, speed cameras, bus stops, billboards, banners and shop fronts.
// Each 180 m of road is two merged meshes (small things and big things) that share one material and one picture atlas.
import {THREE,WORLD,fx,clamp,wrap} from './core.js';
import {Kit,kitMaterial,kitDepth} from './signs_kit.js';import {buildAtlas} from './signs_atlas.js';import {JUNCTIONS,STOPS,LIGHTS,DIRS,CAMERAS,mainName} from './signs_data.js';
import * as I from './signs_items.js';import {shop,rows,shopClear,trims,village} from './signs_shops.js';
const SPAN=85,FINE=230,BIG=620;
/** Circles on the ground, to keep new things clear of trees, lamps and each other. */
class Grid{
  constructor(){this.m=new Map()}
  add(x,z,r){const k=Math.floor(x/8)*4096+Math.floor(z/8);let l=this.m.get(k);if(!l)this.m.set(k,l=[]);l.push(x,z,r)}
  hits(x,z,r){let n=0;const a=Math.floor(x/8),b=Math.floor(z/8);for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){const l=this.m.get((a+i)*4096+b+j);if(l)for(let q=0;q<l.length;q+=3)if((l[q]-x)**2+(l[q+1]-z)**2<(l[q+2]+r)**2)n++}return n}
}
export class Signs{
  constructor(scene,track,world,city,Q,flora){Object.assign(this,{scene,track,world,city,Q,flora:flora??city?.flora});this.group=new THREE.Group();scene.add(this.group);this.kits=new Map();this.tl=Array.from({length:8},(_,i)=>({s:i%3?0:2,n:9+i*3,f:0}))}
  async load(){await Promise.all(['700 20px "Saira Condensed"','800 20px "Saira Condensed"','600 20px Saira'].map(f=>document.fonts.load(f))).catch(()=>{});const t=this.track,Q=this.Q,city=!!this.city;this.A=buildAtlas(city,Q.name=='low'||Q.name=='medium'?.5:1);
    this.S={uAt:{value:this.A.texture()},uTL:{value:this.tl.map(q=>new THREE.Vector4(q.s,q.n,0,0))},uBeam:{value:new THREE.Vector4(0,-999,0,0)},uBeamD:{value:new THREE.Vector3(0,0,1)},uFl:{value:0}};this.wires=[];this.cams=[];this.shops=this.city?.shops??[];this.posts={'-1':[],1:[]};
    // what already stands there
    const occ=this.occ=new Grid(),tr=this.tr=new Grid(),T=this.flora?.T;if(T)for(let i=0;i<this.flora.n;i++){occ.add(T.x[i],T.z[i],.55);tr.add(T.x[i],T.z[i],1.5)}
    if(city){for(const[x,z]of t.city.palms){occ.add(x,z,.55);tr.add(x,z,.4)}for(const[i,s]of t.city.lamps){const p=t.pose(i*t.ds,s*(t.edge+.75));occ.add(p.x,p.z,.5)}for(const[x,z]of t.city.rounds)occ.add(x,z,9);for(const[i0,L,s]of t.city.walls)for(let i=i0;i<i0+L;i+=.5)if(!shopClear(this.city,i,s)){const p=t.pose(i*t.ds,s*(t.edge+4.4));occ.add(p.x,p.z,.3)}}
    else for(const[x,z]of t.houses)for(const[a,b]of[[0,0],[2.5,0],[-2.5,0],[0,2.5],[0,-2.5]])occ.add(x+a,z+b,3.2);
    city?this.kigali():this.kivu();
    const mat=this.mat=kitMaterial(Q,this.S),dep=kitDepth(this.S);this.meshes=[];
    for(const[k,q]of this.kits){if(!q.n)continue;const big=k%3,m=new THREE.Mesh(q.build(),mat);m.customDepthMaterial=dep;m.castShadow=big>0;m.receiveShadow=true;m.matrixAutoUpdate=false;const s=m.geometry.boundingSphere;m.userData={x:s.center.x,z:s.center.z,d:s.radius+[FINE,BIG,2200][big]*(Q.name=='low'?.7:1)};this.group.add(m);this.meshes.push(m)}this.kits=null;
    if(this.wires.length){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.wires,3));const m=new THREE.LineSegments(g,fx(new THREE.LineBasicMaterial({color:0x0a0b0c}),{key:'wire'}));m.matrixAutoUpdate=false;this.group.add(m)}this.wires=null}
  // ------------------------------------------------------------ finding places
  /** Metres into a side street, negative beside it, from the street map that also paints the ground. */
  paved(x,z){let s=this.st;if(s===undefined){const im=this.world?.gu?.uStreet?.value?.image;s=this.st=null;if(im){const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const q=c.getContext('2d',{willReadFrequently:true});q.drawImage(im,0,0);s=this.st={w:im.width,d:q.getImageData(0,0,im.width,im.height).data}}}if(!s)return-9;const u=Math.round((x/WORLD+.5)*s.w-.5),v=Math.round((z/WORLD+.5)*s.w-.5);return u<0||v<0||u>=s.w||v>=s.w?-9:(s.d[(v*s.w+u)*4]-128)/14}
  gnd(x,z){return this.track.ground(x,z)}
  /** Kit of a stretch of road. big: 0 small things, 1 what is seen from further away, 2 what is always seen. */
  kit(i,big=0){const k=Math.floor(wrap(Math.floor(i),this.track.N)/SPAN)*3+ +big;let q=this.kits.get(k);if(!q)this.kits.set(k,q=new Kit());return q}
  kind(i,s){const t=this.track;return t.kinds?t.kinds[s<0?0:1][wrap(Math.round(i),t.N)]:'0'}
  bridge(i){const b=this.track.bridge;return i>b[0]-7&&i<b[1]+7}
  inSite(x,z,m=.4){for(const q of this.city?.sites??[]){const dx=x-q.x,dz=z-q.z;if(dx*dx+dz*dz>900)continue;const c=Math.cos(q.yaw),s=Math.sin(q.yaw);if(Math.abs(dx*c-dz*s)<q.w/2+m&&Math.abs(dx*s+dz*c)<q.d/2+m)return true}return false}
  /** Best free spot near sample `i0` at `lat` on side `s`. `pts` are extra [along, across, radius] points in metres that must be free too. `see` prefers spots that trees do not hide from arriving drivers. */
  find(i0,s,lat,{range=6,r=.35,pts=[],see=true,gap=3.4,rise=1.7}={}){const t=this.track;let best=null,bc=1e9;for(let o=0;o<=range*2;o++)for(const q of o?[o/2,-o/2]:[0]){let c=Math.abs(q)*.35;if(c>=bc)continue;const i=i0+q;if(this.bridge(i)||this.kind(i,s)=='5')continue;if(gap&&this.posts[s].some(p=>Math.abs(t.delta(p*t.ds,i*t.ds))<gap*t.ds))continue;
      let ok=true;for(const[a,b,e]of[[0,0,r],...pts]){const p=t.pose(i*t.ds+a,s*(lat+b));if(this.kind(i+a/t.ds,s)=='5'||this.occ.hits(p.x,p.z,e)||this.inSite(p.x,p.z)||this.paved(p.x,p.z)>-.5){ok=false;break}}if(!ok)continue;
      const p=t.pose(i*t.ds,s*lat),g=this.gnd(p.x,p.z),yr=t.pose(i*t.ds,s*9).y;if(g-yr>rise||g-yr<-3)continue;c+=Math.max(0,Math.abs(g-yr+.35)-.5)*1.5;
      if(see)for(let d=4;d<34;d+=3){const e=t.pose(i*t.ds-d*s,s*(lat-d*.13));c+=this.tr.hits(e.x,e.z,.2)*.8}if(c<bc){bc=c;best={i,s,lat,x:p.x,z:p.z,tx:p.tx,tz:p.tz,g,yr}}}
    return best}
  /** Frame at a found spot. face: 'd' towards arriving drivers, 'o' towards oncoming ones, 'r' towards the road, 'b' away from it. Origin is the ground; `lift` tells how much higher the road is. */
  frame(k,q,face='d',turn=0){const a=face=='d'?Math.atan2(-q.tx,-q.tz):face=='o'?Math.atan2(q.tx,q.tz):Math.atan2(q.s*q.tz,-q.s*q.tx)+(face=='b'?Math.PI:0);k.at(q.x,q.g,q.z,a+turn);return{lift:clamp(q.yr-.15-q.g,0,2.5)}}
  mark(q,r=.4,post=true){this.occ.add(q.x,q.z,r);if(post)this.posts[q.s].push(q.i)}
  post(i,s,ids,o={}){const q=this.find(i,s,10.5,{range:o.range??6});if(!q)return null;const k=this.kit(q.i),f=this.frame(k,q,s>0||o.d?'d':'o',o.turn??(s>0?-.05:.05));I.signPost(k,this.A,ids,{...f,size:o.size});this.mark(q);return q}
  board(i,id,s=1,w=3.4){const lat=9.98+w/2,q=this.find(i,s,lat,{range:14,r:.3,pts:[-.5,-.25,.25,.5].map(f=>[0,f*w*.98,.12])});if(!q)return null;const k=this.kit(q.i,true),f=this.frame(k,q,'d',-.06*s);I.dirBoard(k,this.A,id,w,f);for(const x of[-.3,0,.3]){const p=this.track.pose(q.i*this.track.ds,s*(lat+x*w));this.occ.add(p.x,p.z,.5)}this.posts[s].push(q.i);return q}
  overhead(i,id,w=4.2){const q=this.find(i,1,10.35,{range:10,see:false,r:.45});if(!q)return;const k=this.kit(q.i,true);I.overhead(k,this.A,id,w,10.35-5.2,this.frame(k,q,'d'));this.mark(q,.6)}
  billboard(i,s,id,{lat=15.2,w=6.4,b=4.3,face='d'}={}){const q=this.find(i,s,lat,{range:16,r:.8,gap:0,rise:3,see:true,pts:[[0,-w*.38,.9],[0,w*.38,.9],[2,0,.8],[-2,0,.8]]});if(!q)return null;const k=this.kit(q.i,true),dn=face=='d'?-1:1;this.frame(k,q,face,-.22*s*-dn);I.billboard(k,this.A,id,{w,b:b+clamp(q.yr-q.g,0,3)});this.mark(q,1.2,false);for(const o of[-.35,.35]){const p=this.track.pose(q.i*this.track.ds,s*(lat+o*w));this.occ.add(p.x,p.z,1)}return q}
  // ------------------------------------------------------------ both circuits
  bends(R,ahead,ok){const t=this.track,N=t.N,L=[];let i=0;while(i<N){if(Math.abs(t.k[i])<1/R){i++;continue}const sg=Math.sign(t.k[i]),a=i;let m=0;while(i<N&&t.k[i]*sg>1/R*.6){m=Math.max(m,Math.abs(t.k[i]));i++}if(i-a>2)L.push([a,i,sg,m]);i++}
    let last=-99;L.forEach(([a,,sg],n)=>{const j=a-ahead;if(j<6||a-last<34||!ok(j))return;last=a;const nx=L[n+1],id=this.A.t.s_bends&&nx&&nx[0]-a<26&&nx[2]!=sg?'bends':sg>0?'curveR':'curveL';this.post(j,1,[id])})}
  camera(i,lim){const t=this.track;this.post(i-10,1,['s'+lim,'camera'],{range:5});const q=this.find(i,1,10.5,{range:7,see:false,r:.45});if(!q)return;const k=this.kit(q.i);I.camera(k,this.A,this.frame(k,q,'d',-.12));this.mark(q,.5);this.cams.push({s:q.i*t.ds,v:lim/3.6*1.1})}
  // ------------------------------------------------------------ Kigali
  kigali(){const t=this.track,A=this.A,N=t.N,ds=t.ds,C=t.city;const Z=[],jn=i=>this.kind(i,-1)=='5'||this.kind(i,1)=='5';for(let i=0;i<N;i++)if(jn(i)&&!jn(i-1)){let k=i;while(jn(k)&&k<i+80)k++;if(k-i>3&&(!Z.length||i*ds-Z[Z.length-1]>70)&&i*ds>90)Z.push(i*ds-5)}
    // traffic lights first: their place is given by the junction
    LIGHTS.forEach(([i,g])=>{for(const s of[1,-1]){const q=this.find(i+(s<0?5:0),s,10.35,{range:5,see:false,gap:0,r:.4});if(!q)continue;const k=this.kit(q.i,true),f=this.frame(k,q,s>0?'d':'o');I.mast(k,s>0?g:g+4,s>0?7.6:5.2,f);this.mark(q,.6)}});
    for(const[i,s,name,rt]of STOPS)this.stop(i,s,name);
    for(const[i,l]of CAMERAS.kigali)this.camera(i,l);
    for(const[i,s,id]of DIRS)this.overhead(i,id);
    // street names on the corner before each side street, and the stop sign of the side street on the other corner
    for(const[i,s,name]of JUNCTIONS){let a=i;while(this.kind(a,s)=='5'&&i-a<24)a--;if(this.kind(i,s)!='5')a=i-2;const q=this.find(a-.5,s,10.55,{range:4,gap:1.2,r:.3});if(q){const k=this.kit(q.i),f=this.frame(k,q,s>0?'d':'o');I.namePost(k,A,name,mainName(q.i),Math.PI/2,f);this.mark(q)}
      let b=i;while(this.kind(b,s)=='5'&&b-i<24)b++;const e=this.find(b+.8,s,11.2,{range:3,gap:0,see:false,r:.3});if(e){const k=this.kit(e.i),f=this.frame(k,e,'b');I.signPost(k,A,[b-a>9?'yield':'stop'],f);this.mark(e,.4,false)}}
    for(const[x,z]of C.rounds){const o=t.locate(x,z,-1);this.post(o.i-34,1,['wround']);this.post(o.i-9,1,['round','yield'],{range:4})}
    for(const s of Z){const i=s/ds;for(const q of[1,-1])this.post(i+(q>0?-1.2:1.2),q,['zebra'],{range:4});}
    this.post(352,1,['school','s40'],{range:10});this.post(352,-1,['school','s40'],{range:10});this.post(1905,1,['s60']);this.post(300,1,['s60']);this.post(1430,1,['s60']);this.post(1075,1,['s40'],{range:10});this.post(700,1,['nopass'],{range:10});this.post(840,-1,['s60'],{range:10});this.post(1700,1,['park'],{range:12});this.post(1240,-1,['s40'],{range:10});
    this.bends(85,16,()=>true);Z.forEach((s,n)=>{if(n%2==0)this.post(s/ds-17,1,['wzebra'],{range:4})});
    // billboards at the open spots, never two in one view
    [[30,-1,'a_welcome'],[158,1,'a_coffee'],[318,1,'a_isuku'],[470,-1,'a_tea'],[640,-1,'a_hills'],[860,1,'a_umuganda'],[1030,-1,'a_race'],[1455,1,'a_safe'],[1580,-1,'a_coffee'],[1690,-1,'a_hills'],[1790,1,'a_welcome'],[1930,-1,'a_tea']].forEach(([i,s,id])=>{for(const S of[s,-s])if(this.billboard(i,S,id))break});
    // banners on the lamp posts of the main avenues
    const ban=['b_kigali','b_isuku','b_murakaza'];C.lamps.forEach(([i,s],n)=>{if(!(i<232||i>1405))return;if(n%2)return;const p=t.pose(i*ds,s*(t.edge+.75)),k=this.kit(i,true);k.at(p.x,t.y[i]-.1,p.z,Math.atan2(-p.tx,-p.tz));if(s>0)I.banner(k,A,ban[(n>>1)%3],.16,4.5);else I.banner(k,A,ban[(n>>1)%3],-.90,4.5)});
    // flags by the Convention Centre and at the ministries
    for(const[i,s,n]of[[1905,-1,7],[1640,1,5],[24,1,5]]){let m=0;for(let a=0;a<n*2.2&&m<n;a++){const q=this.find(i+a*1.05,s,12.6,{range:0,gap:0,see:false,r:.7,rise:3});if(!q)continue;const k=this.kit(q.i,true);this.frame(k,q,'r');I.flagPole(k,A,m==(n>>1)?'flag':m%2?'flag1':'flag2',m==(n>>1)?9:8,1.8);this.mark(q,.6,false);m++}}
    for(const h of[...this.shops])shop(this,h);rows(this,[[150,-1,11],[1168,1,12],[1190,-1,9],[1255,1,8],[1300,-1,12],[1330,1,10],[1366,-1,9],[1440,1,12],[1500,-1,9],[1735,1,11],[1800,-1,8],[560,1,9],[905,-1,9]]);this.poles();{const k=this.kit(1918,true);k.at(-452,this.gnd(-452,1351),1351,.4);I.telecom(k,38)}
    this.gardens();trims(this)}
  /** Shelter, route totem, sign and a few bollards. */
  stop(i,s,name){const t=this.track,q=this.find(i,s,11.55,{range:9,see:false,gap:0,r:.8,pts:[[-2.6,0,.8],[2.6,0,.8],[-1.3,.6,.6],[1.3,.6,.6]]});if(!q)return;const k=this.kit(q.i,true);let hi=-1e9,lo=1e9;for(const a of[-2.9,0,2.9])for(const b of[-1,1]){const p=t.pose(q.i*t.ds+a,s*(11.4+b)),g=this.gnd(p.x,p.z);hi=Math.max(hi,g);lo=Math.min(lo,g)}
    k.at(q.x,Math.max(hi,q.yr-.35)-.06,q.z,Math.atan2(s*q.tz,-s*q.tx));const n=STOPS.findIndex(v=>v[0]==i);I.shelter(k,this.A,name,'im'+n%6,{ad:['p_coffee','p_hills','p_isuku'][n%3],drop:Math.max(.5,hi-lo+.7)});for(const a of[-2.5,0,2.5]){const p=t.pose(q.i*t.ds+a,s*11.4);this.occ.add(p.x,p.z,1.5)}this.posts[s].push(q.i-1,q.i+1);this.stops=(this.stops??[]);this.stops.push([q.i,s])}
  /** Imigongo panels and flags in the roundabout gardens and by the gates of the avenue. */
  gardens(){const t=this.track;let n=0;for(const[x,z]of t.city.rounds){const o=t.locate(x,z,-1),k=this.kit(o.i,true);for(let j=0;j<3;j++){const a=j*Math.PI*2/3+.5,px=x+Math.cos(a)*5.2,pz=z+Math.sin(a)*5.2;if(Math.abs(t.locate(px,pz,-1).lat)<11.2||this.paved(px,pz)>-1.2)continue;k.at(px,this.gnd(px,pz),pz,Math.atan2(px-x,pz-z));I.stele(k,this.A,'im'+(n++%6),1.15,3.4)}}
    for(const[i,s]of[[60,1],[262,1],[1000,1],[1395,-1],[1704,-1],[1712,1],[1960,-1]]){const q=this.find(i,s,12.2,{range:14,gap:0,see:false,r:.9,rise:2.4});if(!q)continue;const k=this.kit(q.i,true);this.frame(k,q,'d',s*-.35);I.stele(k,this.A,'im'+(n++%6),1.05,3.1);this.mark(q,.9,false)}}
  /** Overhead electricity line along KG 548 St. */
  poles(){const t=this.track;let last=null,n=0;for(let i=1010;i<1392;i+=13){const q=this.find(i,-1,12.4,{range:4,gap:0,see:false,r:.35,rise:3});if(!q){last=null;continue}const k=this.kit(q.i,true);this.frame(k,q,'b');const e=I.powerPole(k,n++%4==2).map(p=>{const v=new THREE.Vector3(...p).applyMatrix4(k.m);return[v.x,v.y,v.z]});this.mark(q,.4,false);if(last)e.forEach((b,j)=>this.wire(last[j],b));last=e}}
  wire(a,b){let p=a;for(let s=1;s<=8;s++){const f=s/8,q=[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f-Math.sin(f*Math.PI)*.7,a[2]+(b[2]-a[2])*f];this.wires.push(...p,...q);p=q}}
  // ------------------------------------------------------------ Lake Kivu
  kivu(){const t=this.track,N=t.N;for(const[i,l]of CAMERAS.kivu)this.camera(i,l);this.board(26,'d_k1');this.board(980,'d_k2');
    village(this);rows(this,[[246,1,8],[1716,-1,9],[1741,1,8],[1772,-1,8],[1797,1,9],[1846,1,8],[1872,-1,9],[1898,1,8],[1360,1,7],[770,1,7]],[1,2,3,5,6,2,10,4,12,3,8]);
    // villages: a limit and a school sign before the first house of each group
    const vil=new Uint8Array(N);for(const h of t.houses){const o=t.locate(h[0],h[1],-1);for(let d=-8;d<=8;d++)vil[wrap(o.i+d,N)]=1}let last=-99,n=0;for(let i=1;i<N;i++)if(vil[i]&&!vil[i-1]&&i-last>90){last=i;this.post(i-12,1,n++%2?['school','s40']:['s40'],{range:8});let e=i;while(e<N&&(vil[e]||vil[Math.min(N-1,e+20)]))e++;this.post(e+4,1,['s80'],{range:10})}
    for(let i=20,l=-99;i<N;i++){let g=0;for(let j=0;j<24;j++)g+=t.grade[(i+j)%N]/24;if(g<-.065&&i-l>260){l=i;this.post(i-4,1,['steep'],{range:8})}}
    for(const i of[150,560,890,1330,1700])this.post(i,1,['nopass'],{range:12});this.bends(62,15,()=>true);
    // the lake lies below the open side: a brown board and a parking sign at the best views
    let c=0;for(let i=60;i<N&&c<4;i+=8){const s=[-1,1].find(s=>{const a=t.pose(i*t.ds,s*70);return this.gnd(a.x,a.z)<t.y[i]-14&&this.gnd(a.x,a.z)<2});if(!s||this.bridge(i))continue;if(this.board(i,'d_view',s,3.0)){this.post(i-6,1,['park'],{range:6});c++;i+=330}}
    [[70,-1,'a_kivu'],[470,1,'a_tea'],[820,1,'a_coffee'],[1100,-1,'a_safe'],[1480,1,'a_hills'],[1800,-1,'a_race']].forEach(([i,s,id])=>{for(const S of[s,-s])if(this.billboard(i,S,id,{w:5.4,b:3.4,lat:14.6}))break})}
  // ------------------------------------------------------------ every frame
  setNight(L){this.night=L.night?1:0}
  update(dt,cam,car,race,frustum){const S=this.S;if(!S)return;const cx=cam.position.x,cz=cam.position.z;for(const m of this.meshes){const u=m.userData,x=u.x-cx,z=u.z-cz;m.visible=x*x+z*z<u.d*u.d}
    const B=S.uBeam.value,s=Math.sin(car.yaw),c=Math.cos(car.yaw);B.set(car.x+s*2.3,car.y+.8,car.z+c*2.3,this.night?1:0);S.uBeamD.value.set(s*.995,.03,c*.995);if(!(dt>0))return;
    const t=this.track,cs=car.s;const pos=Number.isFinite(cs)?cs:(this.lc=t.locate(car.x,car.z,this.lc?.i??-1,this.lc??{})).s;
    // lights count down; a red one is cut short for the race so that nobody ever has to drive through it
    if(this.city)for(let g=0;g<8;g++){const q=this.tl[g];q.f+=dt;if(g<4){const d=t.delta(LIGHTS[g][0]*t.ds,pos);if(d>0&&d<330&&car.speed>9){if(q.s==0&&q.n>3)q.n=3;else if(q.s==1)q.n=Math.min(q.n,1);else if(q.s==2&&d>150&&q.n<12)q.n=12+(q.n&3)}}
      if(q.f>=1){q.f-=1;if(--q.n<=0){q.s=q.s==2?1:q.s==1?0:2;q.n=q.s==2?25:q.s==1?3:18}S.uTL.value[g].set(q.s,q.n,0,0)}}
    const p0=this.pp??pos;this.pp=pos;for(const q of this.cams){const a=t.delta(p0,q.s),b=t.delta(pos,q.s);if(a<=-6&&b>-6&&b<30&&car.speed>q.v){S.uFl.value=1;this.flashed=(this.flashed??0)+1}}
    if(S.uFl.value>0){S.uFl.value*=Math.exp(-dt*9);if(S.uFl.value<.01)S.uFl.value=0}}
}
