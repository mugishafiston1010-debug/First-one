// Skill points: what counts as good driving, the chain that multiplies it, and the boost it earns. No rendering here.
import {clamp,sstep,lerp} from './core-math.js';
export const SKILLS={drift:'Drift',near:'Near miss',close:'Close call',draft:'Slipstream',corner:'Clean corner',fast:'Perfect corner',pass:'Overtake',top:'Top speed',late:'Late braking',start:'Good start',launch:'Perfect start',force:'Pressure',gate:'Checkpoint'};
const HOLD=4.2,MAX=8;
export class Score{
  constructor(R){this.R=R;this.total=0;this.pts=0;this.mult=1;this.steps=0;this.left=0;this.n=0;this.last='';this.best=0;this.bestMult=1;this.near=0;this.driftPts=0;this.dr=0;this.drT=0;this.sl=0;this.count={};this.quiet=0;this.lost=0;this.cn=null;this.br=null;this.str=0;this.gap=new Map();this.corners(R.t)}
  /** Corners of the circuit: stretches that turn more than about 25 degrees. */
  corners(t){if(t.corners){this.C=t.corners;return}const C=[],N=t.N;let a=-1,turn=0,mx=0;for(let i=0;i<N+40;i++){const k=t.k[i%N],on=Math.abs(k)>1/210&&(a<0||k*turn>=0);if(on){if(a<0){a=i;turn=0;mx=0}turn+=k*t.ds;mx=Math.max(mx,Math.abs(k))}else if(a>=0){if(Math.abs(turn)>.42&&a<N){let v=0;for(let j=a;j<=i;j++)v+=t.speed[j%N];C.push({a:a*t.ds,b:i*t.ds,dir:Math.sign(turn),turn:Math.abs(turn),r:1/mx,v:v/(i-a+1)})}a=-1}}t.corners=this.C=C}
  /** Adds a skill to the chain. */
  add(k,p,note=''){this.steps+=k==this.last?(k=='draft'?0:.5):1;this.last=k;this.mult=Math.min(MAX,1+Math.floor(this.steps*.67));this.pts+=p;this.left=k=='draft'?Math.max(this.left,2.2):HOLD;this.n++;this.count[k]=(this.count[k]??0)+1;const c=this.R.car;c.boost=Math.min(1,c.boost+{near:.09,close:.14,corner:.05,fast:.10,pass:.12,top:.05,late:.07,start:.15,launch:.30,force:.10,draft:.04}[k]||c.boost);if(this.mult>this.bestMult)this.bestMult=this.mult;this.R.ev.push(['skill',k,Math.round(p),this.mult,note])}
  bank(){if(this.pts<=0)return;const p=Math.round(this.pts*this.mult);this.total+=p;this.best=Math.max(this.best,p);this.R.ev.push(['bank',p,this.mult]);this.clear()}
  clear(){this.pts=0;this.steps=0;this.mult=1;this.left=0;this.n=0;this.last=''}
  crash(){this.quiet=1.2;this.dr=0;this.br=null;if(this.cn)this.cn.bad=true;if(this.pts>0){this.lost++;this.R.ev.push(['lost',Math.round(this.pts*this.mult)]);this.clear()}}
  step(dt,inp){const R=this.R,c=R.car,t=R.t,sp=c.speed;if(R.state!='run')return;this.quiet=Math.max(0,this.quiet-dt);const ok=this.quiet<=0;
    // drift: longer and wider is worth more
    const b=Math.abs(c.drift),on=ok&&b>.17&&b<1.2&&sp>11&&c.u>0&&c.surf==0;if(on){const p=dt*150*clamp(b*2.1,.3,1.15)*clamp(sp/28,.45,1.5);if(!this.dr)this.d0=0;this.dr+=p;this.drT=.45;this.d0+=dt;this.driftPts+=p*(R.zone?1:.0);this.left=Math.max(this.left,this.pts?1.5:0)}else if(this.dr){this.drT-=dt;if(this.drT<=0){if(this.dr>45)this.add('drift',this.dr);this.dr=0}}
    // slipstream: paid for every second of it
    if(ok&&c.draft>.35&&sp>25){this.sl+=dt;if(this.sl>1.5){this.sl=0;this.add('draft',40)}}else this.sl=Math.max(0,this.sl-dt*.5);
    // near misses: the moment a vehicle goes past, measured between the flanks
    for(const o of R.traffic?.list??[]){const g=t.delta(o.s,c.s),p=this.gap.get(o)??g;this.gap.set(o,g);if(ok&&o.id!=null&&p>0&&g<=0&&p<12&&g>-12&&!(o.hit>0)){const cl=c.u-o.v2,d=Math.abs(o.lat-c.lat)-o.hw-R.me.ew;if(cl>13&&d<1.45&&o.seed!==this.lastNear){this.lastNear=o.seed;const q=1-clamp(d/1.45);const hot=d<.62||(o.dir<0&&d<.9);this.near++;this.add(hot?'close':'near',Math.round((70+150*q)*(o.dir<0?1.5:1)/5)*5);R.ev.push(['whoosh',Math.sign(o.lat-c.lat),o.kind,o.dir])}}}
    // corners: without a knock, on the road, and close to the speed the bend allows
    if(!this.cn){for(const k of this.C){const g=t.delta(c.s,k.a);if(g>=0&&g<12){this.cn={k,T:0,bad:false,s:0};break}}}else{const q=this.cn;q.T+=dt;if(c.surf>1||Math.abs(c.lat)>t.half+1.0)q.bad=true;if(q.T>30)this.cn=null;else if(t.delta(c.s,q.k.b)>=0){const len=t.delta(q.k.b,q.k.a),v=len/Math.max(q.T,.1),f=v/(q.k.v*Math.sqrt(1-.2*R.wet));this.cn=null;if(ok&&!q.bad){if(f>.945)this.add('fast',Math.round(60+90*Math.min(q.k.turn,1.6)));else if(f>.80)this.add('corner',Math.round(30+45*Math.min(q.k.turn,1.6)))}}}
    // late braking: still faster than the line allows, then hard on the brakes and round the bend unharmed
    if(ok&&!this.br&&inp.brake>.55&&!inp.assisted&&sp>30){const vt=t.val(t.speed,c.s+sp*.12);if(c.u>vt*1.035&&t.val(t.speed,c.s+sp*1.1)<sp*.8)this.br={T:0}}else if(this.br){this.br.T+=dt;if(Math.abs(c.lat)>t.half+.8)this.br=null;else if(this.br.T>2.4){this.br=null;this.add('late',90)}}
    // flat out: once for every fast stretch
    const km=c.kmh;if(km>205&&ok){this.str+=dt;if(this.str>1.2&&!this.fl){this.fl=true;this.add('top',Math.round(clamp((km-180)*1.4,40,160)),`${Math.round(km/5)*5} km/h`)}}else if(km<185){this.str=0;this.fl=false}
    if(this.pts>0&&!on){this.left-=dt;if(this.left<=0)this.bank()}}
}
