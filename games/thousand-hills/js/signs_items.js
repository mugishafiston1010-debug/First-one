// The things that stand beside the road. Every builder draws into the frame the caller has set: ground at y = 0, front towards +z, x to the viewer's right.
import {K} from './signs_kit.js';import {SHAPE} from './signs_atlas.js';
const ZN=[.44,.45,.46],DK=[.045,.048,.052],GR=[.16,.17,.18],WH=[.80,.79,.75],CO=[.46,.445,.42],RED=[1,.045,.02],AMB=[1,.42,.02],GRN=[.04,1,.34],WARM=[1,.86,.62];
/** Traffic signs on one post, the first on top. `lift` raises the plates where the road lies higher than the ground, `foot` is how far down the post must go. */
export function signPost(k,A,ids,{lift=0,foot=-.7,size=.9}={}){let y=2.15+lift+ids.reduce((s,q)=>s+dim(q,size)[1]+.05,0);const top=y;
  for(const q of ids){const[w,h,sh]=dim(q,size);y-=h;k.plate(sh,w,h,0,y+h/2,.05,A.t['s_'+q]);for(const u of[-.22,.22])k.box(0,y+h/2+u*h,.012,.10,.035,.035,ZN,K.STEEL,31);y-=.05}
  k.pole(0,-.03,foot,top-.02,.038,8,ZN)}
const dim=(q,s)=>{const f=SHAPE[q];return f=='tri'||f=='yield'?[s*1.05,s*.95,f]:f=='rect'?[s*.84,s*.84,f]:[s,s,f]};
/** Street-name post: one plate along each of the two streets. */
export function namePost(k,A,side,main,turn,{foot=-.7,lift=0}={}){k.pole(0,0,foot,3.12+lift,.032,8,ZN);k.tube([0,3.12+lift,0],[0,3.17+lift,0],.045,.02,8,ZN,K.STEEL,true);
  const p=(id,y,r)=>k.in(0,y+lift,0,r,()=>{const w=1.0,h=.25;k.plate('sharp',w,h,0,0,.052,A.t['n_'+id],{both:true,d:.02,rim:[.5,.5,.5]});for(const q of[-.35,.35])k.box(q,0,.02,.03,.2,.03,ZN,K.STEEL,31)});p(side,2.95,0);p(main,2.66,turn)}
/** Large direction board on two posts. */
export function dirBoard(k,A,id,w,{foot=-.8,lift=0,b=2.25}={}){const h=w*9/16;b+=lift;k.plate('rect',w,h,0,b+h/2,.09,A.t[id],{d:.04});for(const x of[-w*.31,w*.31]){k.pole(x,-.02,foot,b+h-.08,.058,8,ZN);k.box(x,b+h/2,.045,.09,h*.9,.02,ZN,K.STEEL,12)}for(const y of[.22,.5,.78])k.box(0,b+h*y,.035,w*.92,.05,.03,ZN,K.STEEL,18)
  k.box(-w*.31,foot+.75,0,.34,.24,.34,CO,K.CONC);k.box(w*.31,foot+.75,0,.34,.24,.34,CO,K.CONC)}
/** Direction board on a mast, hanging over the road at a height that lorries clear. `reach` is the distance from the post to the middle of the board. */
export function overhead(k,A,id,w,reach,{foot=-.8,lift=0}={}){const h=w*9/16,b=5.75+lift,c=[.36,.37,.38];k.tube([0,foot,0],[0,b+h*.8,0],.17,.13,12,c,K.STEEL,true);k.box(0,.12,0,.7,.4,.7,CO,K.CONC);for(const y of[.28,.72]){k.tube([0,b+h*y,0],[-reach-w*.42,b+h*y,0],.075,.06,10,c,K.STEEL,true)}for(let i=0;i<4;i++){const x=-reach+w*(.5+i*.0)+(reach-w/2)*(i/4),e=x+(reach-w/2)/4;k.tube([x,b+h*(i%2?.72:.28),0],[e,b+h*(i%2?.28:.72),0],.03,.03,6,c,K.STEEL)}
  k.plate('rect',w,h,-reach,b+h/2,.16,A.t[id],{d:.05});for(const x of[-.34,0,.34])k.box(-reach+x*w,b+h/2,.09,.08,h*.92,.05,ZN,K.STEEL,63)}
/** Billboard on one steel column with lamps along the foot of the picture. */
export function billboard(k,A,id,{w=6.4,b=4.2,foot=-1.2}={}){const h=w/2,y=b+h/2;k.box(0,y,-.18,w+.24,h+.24,.30,[.10,.105,.11],K.STEEL,63);k.pic(0,y,-.02,w,h,A.t[id]);k.tube([0,foot,-.35],[0,b+h*.6,-.35],.23,.19,12,[.20,.21,.22],K.STEEL);k.box(0,foot+1.35,-.35,1.1,.7,1.1,CO,K.CONC);
  for(const x of[-w*.30,0,w*.30])k.box(x,b-.02,-.32,.10,.12,.5,GR,K.STEEL,63);k.box(0,b-.20,.55,w*.9,.04,.30,GR,K.STEEL,49);for(let i=0;i<4;i++){const x=w*(-.36+.24*i);k.tube([x,b-.2,.3],[x,b-.14,.95],.02,.02,5,GR,K.STEEL);k.glow=1;k.box(x,b-.09,.98,.34,.10,.12,WARM,K.TUBE,24);k.glow=0;k.box(x,b-.13,1.0,.36,.05,.16,GR,K.STEEL,63)}
  k.glow=.75;k.pic(0,y,-.015,w,h,A.t[id]);k.glow=0}
/** One signal head: dark housing on a backing board, three lamps with hoods. */
export function head(k,x,y,z,g,flat=false){const W=.36,H=1.02;k.grp=0;k.box(x,y,z-.09,W+.20,H+.18,.02,[.02,.021,.023],K.PAINT,63);k.box(x,y,z,W,H,.17,DK,K.PAINT,63);
  [[RED,.31,0],[AMB,0,1],[GRN,-.31,2]].forEach(([c,o,i])=>{const Y=y+o,r=.118;k.grp=g;k.idx=i;k.quad([x-r,Y-r,z+.092],[x+r,Y-r,z+.092],[x+r,Y+r,z+.092],[x-r,Y+r,z+.092],c,K.LENS);k.idx=0;k.grp=0;for(let j=0;j<5;j++){const a=.15+j*.568,b=a+.568,R=.14;k.quad([x+Math.cos(b)*R,Y+Math.sin(b)*R,z+.085],[x+Math.cos(a)*R,Y+Math.sin(a)*R,z+.085],[x+Math.cos(a)*R,Y+Math.sin(a)*R,z+.29],[x+Math.cos(b)*R,Y+Math.sin(b)*R,z+.27],DK,K.PAINT);k.quad([x+Math.cos(a)*R,Y+Math.sin(a)*R,z+.085],[x+Math.cos(b)*R,Y+Math.sin(b)*R,z+.085],[x+Math.cos(b)*R,Y+Math.sin(b)*R,z+.27],[x+Math.cos(a)*R,Y+Math.sin(a)*R,z+.29],DK,K.PAINT)}})}
export function counter(k,x,y,z,g,w=.62,h=.52){k.box(x,y,z,w+.08,h+.08,.14,DK,K.PAINT,63);k.grp=g;const a=w/2*.88,b=h/2*.9;k.quad([x-a,y-b,z+.072],[x+a,y-b,z+.072],[x+a,y+b,z+.072],[x-a,y+b,z+.072],[1,1,1],K.DIGIT);k.grp=0}
/** Mast with an arm over the carriageway. `reach` is measured from the pole towards -x (the road side of a right-hand signal). */
export function mast(k,g,reach,{foot=-.8,lift=0}={}){const H=6.35+lift,c=[.10,.105,.112],n=8;k.tube([0,foot,0],[0,H-.7,0],.125,.10,12,c,K.STEEL);k.box(0,.12,0,.55,.35,.55,CO,K.CONC);k.box(0,1.1,-.16,.26,.55,.16,c,K.STEEL,63);
  let p=[0,H-.7,0];for(let i=1;i<=5;i++){const a=i/5*Math.PI/2,q=[-(1-Math.cos(a))*.75,H-.7+Math.sin(a)*.75,0];k.tube(p,q,.10,.095,10,c,K.STEEL);p=q}k.tube(p,[-reach,H+.22,0],.092,.055,10,c,K.STEEL,true);
  const y=H-.16;for(const x of[-reach+.45,-reach+1.45]){k.box(x,H+.13,.02,.07,.55,.07,c,K.STEEL,15);head(k,x,y-.02,.16,g)}k.box(-reach+2.4,H+.13,.02,.07,.4,.07,c,K.STEEL,15);counter(k,-reach+2.4,y+.12,.15,g,.80,.64);
  k.box(.0,3.0,.13,.06,1.0,.12,c,K.STEEL,63);head(k,.02,3.0,.26,g);counter(k,.02,3.88,.24,g,.40,.34)}
/** Speed camera: a slim grey column with two dark windows. */
export function camera(k,A,{foot=-.8,lift=0}={}){const h=2.75+lift;k.box(0,.02,0,.74,.5,.62,CO,K.CONC);k.box(0,(h+foot)/2,0,.40,h-foot,.32,[.30,.31,.32],K.PAINT,31);k.box(0,h+.03,0,.46,.06,.38,GR,K.STEEL,63);for(const y of[h-.42,h-1.05]){k.box(0,y,.17,.32,.42,.02,DK,K.PAINT);k.quad([-.12,y-.15,.183],[.12,y-.15,.183],[.12,y+.15,.183],[-.12,y+.15,.183],[.05,.055,.06],K.PAINT)}k.quad([-.13,h-.78,.165],[.13,h-.78,.165],[.13,h-.66,.165],[-.13,h-.66,.165],[1,1,1],K.FLASH);
  for(let i=0;i<3;i++)k.box(0,h-1.62-i*.16,.162,.40,.08,.006,i%2?WH:[.72,.42,.02],K.PAINT,1);k.pole(-.0,-.24,h-.1,h+.55,.02,6,ZN);k.box(0,h+.55,-.2,.36,.02,.22,[.02,.03,.06],K.PAINT,63)}
/** Bus shelter with bench, route totem, poster case and an imigongo band. Centre of the slab at the origin, open side to +z. */
export function shelter(k,A,name,im,{drop=.6,ad='p_hills'}={}){const W=5.0,D=1.5,H=2.55,c=[.055,.12,.20],s=.20;k.box(0,s/2-drop/2,.30,W+1.3,s+drop,D+1.1,CO,K.CONC);k.box(0,s+.005,D/2+.72,W+1.3,.012,.16,[.72,.52,.03],K.PAINT,17);
  for(const x of[-W/2+.15,W/2-.15,-W/6,W/6])k.box(x,s+H/2,-D/2+.1,.08,H,.08,c,K.PAINT,15);for(const x of[-W/2+.15,W/2-.15])k.box(x,s+H/2,D/2-.25,.08,H,.08,c,K.PAINT,15);
  k.in(0,s+H+.08,.12,0,()=>{k.box(0,0,0,W+.5,.09,D+.75,c,K.PAINT,47);k.box(0,.05,0,W+.44,.02,D+.7,[.42,.43,.43],K.SHEET,16);k.box(0,.0,D/2+.40,W+.5,.24,.06,[.02,.30,.62],K.PAINT,63);k.box(0,-.10,D/2+.40,W+.5,.05,.065,[.95,.64,.01],K.PAINT,63);k.glow=1;k.box(0,-.07,0,W*.7,.04,.10,[1,.93,.80],K.TUBE,32);k.glow=0},-.045);
  const bz=-D/2+.10;for(let i=0;i<3;i++){const x=(i-1)*W/3;const a=x-W/6+.10,b=x+W/6-.10;const q=(y0,y1,col,kd,uv)=>{k.quad([a,y0,bz+.03],[b,y0,bz+.03],[b,y1,bz+.03],[a,y1,bz+.03],col,kd,uv);k.quad([b,y0,bz-.03],[a,y0,bz-.03],[a,y1,bz-.03],[b,y1,bz-.03],col,kd,uv)};const t=A.t[im],w=(t[2]-t[0]);q(s+.12,s+.62,[1,1,1],K.PRINT,[[t[0],t[1]],[t[2],t[1]],[t[2],t[1]+(t[3]-t[1])*.36],[t[0],t[1]+(t[3]-t[1])*.36]]);if(i==1)q(s+.68,s+2.2,[1,1,1],K.PRINT,uvr(A.t[ad]));else{q(s+.68,s+.74,c,K.PAINT);q(s+1.42,s+1.46,c,K.PAINT);q(s+2.16,s+2.22,c,K.PAINT)}}
  k.glow=.6;const t=A.t[ad];k.pic(0,s+1.44,bz+.035,1.0,1.5,t,K.PRINT);k.glow=0;
  for(const x of[-W/3,W/3]){k.box(x,s+.45,-D/2+.42,1.45,.05,.36,[.33,.17,.075],K.WOOD,63);for(const q of[-.55,.55])k.box(x+q,s+.22,-D/2+.42,.05,.44,.3,c,K.PAINT,15)}
  k.box(W/2-.02,s+1.35,-.05,.03,1.5,.95,[.10,.14,.16],K.PAINT,15);
  // totem beside the shelter, printed on both sides, seen by arriving passengers and drivers
  const tx=W/2+.42;k.box(tx,s+1.30,.35,.10,2.6,.10,c,K.PAINT,31);const T=A.t['t_'+name];for(const r of[Math.PI/2,-Math.PI/2])k.in(tx,s+1.75,.35,r,()=>{k.glow=.6;k.pic(0,0,.062,.66,1.41,T);k.glow=0});k.box(tx,s+1.75,.35,.11,1.47,.72,c,K.PAINT,63);
  bin(k,-W/2-.38,s,.05)}
const uvr=t=>[[t[0],t[1]],[t[2],t[1]],[t[2],t[3]],[t[0],t[3]]];
export function bin(k,x,y,z,c=[.03,.22,.09]){k.tube([x,y,z],[x,y+.78,z],.20,.24,10,c,K.PAINT);k.tube([x,y+.78,z],[x,y+.90,z],.25,.10,10,c,K.PAINT,true);k.box(x,y+.60,z+.235,.22,.10,.02,[.01,.01,.01],K.PAINT,1)}
export function bollard(k,x,y,z){k.tube([x,y-.3,z],[x,y+.78,z],.085,.075,8,[.42,.42,.40],K.CONC,true);k.tube([x,y+.52,z],[x,y+.66,z],.088,.086,8,[.75,.52,.02],K.PAINT)}
/** Cloth on a mast; the free edge moves with the wind of the material. */
export function flagPole(k,A,id,h,w,{foot=-.6}={}){k.tube([0,foot,0],[0,h,0],.055,.035,8,[.62,.63,.63],K.STEEL,true);k.tube([0,h,0],[0,h+.09,0],.05,.02,8,[.7,.5,.08],K.STEEL,true);k.box(0,.05,0,.4,.3,.4,CO,K.CONC);cloth(k,A.t[id],.04,h-.12-w*2/3,w,w*2/3,0,.9)}
/** Hanging cloth fixed along its left edge. */
export function cloth(k,t,x,y,w,h,z,sway,n=7){for(const sd of[1,-1]){const o=k.n;for(let i=0;i<=n;i++)for(const v of[0,1]){const f=i/n;k.v(x+w*f,y+h*v-f*f*h*.07,z,0,0,sd,t[0]+(t[2]-t[0])*f,t[1]+(t[3]-t[1])*v,[1,1,1],K.CLOTH,0,sd*sway*f)}for(let i=0;i<n;i++){const q=o+i*2;sd>0?k.I.push(q,q+2,q+3,q,q+3,q+1):k.I.push(q,q+3,q+2,q,q+1,q+3)}}}
/** Banner beside a lamp post, on two arms. */
export function banner(k,A,id,x0,y,w=.74,h=2.1){const x=x0+w/2;k.plate('sharp',w,h,x,y+h/2,.012,A.t[id],{k:K.PRINT,both:true,d:.024,rim:[.6,.6,.6]});for(const q of[0,h])k.tube([0,y+q,0],[x0<0?x0-.05:x0+w+.05,y+q,0],.02,.02,6,GR,K.STEEL,true)}
/** Electricity pole of pressure-treated wood with a cross-arm, optionally a transformer. Returns the wire ends in its own frame. */
export function powerPole(k,tr,{foot=-1}={}){const h=9.2,w=[.21,.135,.08];k.tube([0,foot,0],[0,h,0],.16,.11,9,w,K.WOOD,true);k.box(0,h-.45,.13,.12,.12,1.9,w,K.WOOD,63);for(const z of[-.8,0,.8]){const y=z?h-.39:h;k.tube([0,y,z+(z?.13:0)],[0,y+.2,z+(z?.13:0)],.05,.03,7,[.32,.16,.09],K.PAINT,true)}
  if(tr){k.box(0,h-2.6,.52,.78,.9,.62,[.30,.33,.31],K.PAINT,63);for(let i=0;i<5;i++)k.box(-.30+i*.15,h-2.62,.86,.03,.72,.08,[.27,.30,.28],K.PAINT,63);for(const x of[-.22,0,.22])k.tube([x,h-2.15,.5],[x,h-1.85,.5],.045,.03,6,[.32,.16,.09],K.PAINT,true);k.box(0,h-3.1,.45,.12,.10,.9,w,K.WOOD,63)}
  return[[0,h-.18,-.67],[0,h+.2,0],[0,h-.18,.93]]}
/** Lattice telecom mast in aviation red and white, with antenna panels. */
export function telecom(k,h=36){const R=y=>1.7-1.35*y/h,P=(y,j)=>{const a=j*Math.PI*2/3;return[Math.cos(a)*R(y),y,Math.sin(a)*R(y)]};const n=12;for(let i=0;i<n;i++){const a=h*i/n,b=h*(i+1)/n,c=Math.floor(i/2)%2?[.72,.71,.68]:[.55,.05,.03];for(let j=0;j<3;j++){k.tube(P(a-(i?0:2),j),P(b,j),.07,.06,5,c,K.PAINT);k.tube(P(a,j),P(b,(j+1)%3),.03,.03,4,c,K.PAINT);k.tube(P(b,j),P(b,(j+1)%3),.03,.03,4,c,K.PAINT)}}
  for(let j=0;j<6;j++)k.in(0,h-1.6-(j%2)*3.4,0,j*Math.PI/3,()=>{k.box(0,0,1.0,.30,2.0,.14,WH,K.PAINT,63);k.box(0,0,.7,.05,.05,.6,GR,K.STEEL,63)});for(const[y,a]of[[h-8,.4],[h-11,2.6]])k.in(0,y,0,a,()=>{k.tube([0,0,.75],[0,0,1.05],.18,.62,14,WH,K.PAINT);k.tube([0,0,1.05],[0,0,1.08],.62,.6,14,WH,K.PAINT,true)});k.tube([0,h,0],[0,h+3,0],.03,.015,5,GR,K.STEEL);k.glow=1;k.box(0,h+.2,0,.22,.3,.22,[1,.05,.03],K.TUBE,63);k.glow=0}
/** Upright concrete panel with an imigongo relief on both faces. */
export function stele(k,A,id,w,h){k.box(0,h/2-.3,0,w+.22,h+.6,.34,[.34,.17,.09],K.CONC,31);k.box(0,.04,0,w+.7,.24,.8,CO,K.CONC);for(const r of[0,Math.PI])k.in(0,.42+w/2,0,r,()=>{let y=0;for(let i=0;i<Math.round(h/w-.2);i++){k.pic(0,y,.176,w,w*.985,A.t[id]);y+=w}})}
export const COL={ZN,DK,GR,WH,CO,WARM};
