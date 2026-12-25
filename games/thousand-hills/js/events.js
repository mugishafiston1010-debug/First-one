// Event types: what ends an event, what the clock means, and the goals that earn stars. No rendering here.
import {clamp} from './core-math.js';
export const clock=(t,d=2)=>t==null||!isFinite(t)?'–':`${Math.floor(t/60)}:${(t%60).toFixed(d).padStart(d?3+d:2,'0')}`;
export const ORD=['1st','2nd','3rd','4th','5th','6th'],num=n=>String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g,' ');
/** Real places on the Kigali lap, and plain descriptions of the lake road, by distance from the start line. */
export const PLACES={kigali:[[900,'KG 13 Avenue'],[1960,'Nyarutarama'],[2640,'Nyarutarama Lake'],[3430,'KG 548 Street'],[4360,'KG 7 Avenue'],[5185,'KBC roundabout'],[5650,'Convention Centre']],
  kivu:[[600,'Lakeside'],[1165,'Lake bridge'],[1860,'First climb'],[2790,'High bend'],[3490,'Summit'],[4190,'Long descent'],[5090,'Twin bends']]};
export const ZONES={kigali:[[1075,1340,'KG 13 Avenue'],[1585,1870,'Nyarutarama'],[2255,2550,'Nyarutarama Lake'],[2850,3085,'KG 548 Street'],[5105,5305,'KBC roundabout']],
  kivu:[[1885,2150,'First climb'],[2470,2765,'High bend'],[2925,3190,'Summit road'],[4265,4565,'Long descent'],[4720,5085,'Twin bends']]};
const where=t=>t.city?'kigali':'kivu';
export const MODES={
  race:{name:'Race',text:'First to the line wins.',rivals:5},
  trial:{name:'Time trial',text:'An empty road and your own ghost.',rivals:0},
  rush:{name:'Rush hour',text:'Reach each checkpoint before the clock runs out.',rivals:0,traffic:17,onc:.45,
    init(R,o){R.gates=PLACES[where(R.t)].map(([s,name])=>({s,name}));R.gates.push({s:R.t.length*R.laps,name:'Finish',end:true});R.gate=0;R.pace=o.pace??1;R.gates.forEach((g,i)=>R.need(i));R.left=R.gates[0].time+(o.start??8)},
    step(R,dt){if(R.state!='run')return;R.left-=dt;const g=R.gates[R.gate];if(R.prog>=g.s){R.hitGate(g);if(g.end){R.end('home');return}R.gate++}else if(R.left<=0){R.left=0;R.end('time')}
      const q=Math.ceil(R.left);if(q!=R._q&&q<=5&&q>0)R.ev.push(['tick',q]);R._q=q}},
  drift:{name:'Drift',text:'Slide through the marked bends. The handbrake starts it, the throttle keeps it going.',rivals:0,
    init(R){R.zones=ZONES[where(R.t)].map(([a,b,name])=>{let k=0;for(let s=a;s<b;s+=6)k+=R.t.val(R.t.k,s);return{a,b,name,dir:Math.sign(k),pts:0}});R.zi=0},
    step(R){if(R.state!='run')return;const S=R.score;let z=R.zones[R.zi];if(!z)return;const s=R.prog;if(!R.zone&&s>=z.a&&s<z.b){R.zone=z;R.z0=S.driftPts;R.ev.push(['zone',z.name,R.zi+1,R.zones.length])}
      if(R.zone){z.pts=S.driftPts-R.z0;if(s>=z.b+(S.dr?Math.min(40,z.b-z.a):0)){R.zone=null;R.ev.push(['zoned',z.name,Math.round(z.pts)]);R.zi++;if(R.zi>=R.zones.length)R.end('home')}}}},
  elim:{name:'Elimination',text:'Whoever is last when the clock hits zero is out.',rivals:5,
    init(R,o){R.every=o.every??30;R.left=R.every+8;R.round=1},
    step(R,dt){if(R.state!='run')return;R.left-=dt;const q=Math.ceil(R.left);if(q!=R._q&&q<=5&&q>0)R.ev.push(['tick',q,R.pos==R.order.filter(e=>!e.out).length]);R._q=q;if(R.left>0)return;R.left=R.every;R.round++;R.rank();const L=R.order.filter(e=>!e.out),e=L[L.length-1];
      if(e.me){R.end('out');return}e.r.out=++R.outs;R.ev.push(['out',e.name,L.length-1]);R.rank();if(L.length<=2)R.end('home')}},
  duel:{name:'Duel',text:'One rival, one lap. Get there first.',rivals:1}};

// ---------------------------------------------------------------- goals
/** Each goal reads the finished race: [text, passed(value, stats), progress shown while driving]. */
export const GOALS={
  place:[v=>v==1?'Win':`Finish in the top ${v}`,(v,s)=>(s.home||s.out&&v>1)&&s.place<=v],
  time:[v=>`Finish in ${clock(v,0)}`,(v,s)=>s.home&&s.time<=v],
  lap:[v=>`Lap in ${clock(v,0)}`,(v,s)=>s.best!=null&&s.best<=v],
  home:[()=>'Reach the finish',(v,s)=>s.home],
  gate:[v=>`Reach checkpoint ${v}`,(v,s)=>s.gate>=v,(v,s)=>`${s.gate}/${v}`],
  left:[v=>`${v} seconds in hand at the finish`,(v,s)=>s.home&&s.left>=v],
  near:[v=>`${v} near misses`,(v,s)=>s.near>=v,(v,s)=>`${Math.min(s.near,v)}/${v}`],
  score:[v=>`${num(v)} skill points`,(v,s)=>s.score>=v,(v,s)=>`${num(Math.min(s.score,v))}/${num(v)}`],
  drift:[v=>`${num(v)} drift points`,(v,s)=>s.drift>=v,(v,s)=>`${num(Math.min(s.drift,v))}/${num(v)}`],
  chain:[v=>`A chain of ×${v}`,(v,s)=>s.chain>=v,(v,s)=>`×${Math.min(s.chain,v)}/${v}`],
  clean:[v=>v?`At most ${v} hard knock${v>1?'s':''}`:'No hard knocks',(v,s)=>s.home&&s.hits<=v,(v,s)=>s.hits>v?'missed':`${s.hits}/${v}`],
  close:[v=>`Finish within ${v} s of the winner`,(v,s)=>s.home&&(s.place==1||s.margin>=-v)],
  margin:[v=>`Win by ${v} s`,(v,s)=>s.home&&s.place==1&&s.margin>=v],
  round:[v=>`Survive ${v} rounds`,(v,s)=>s.rounds>=v,(v,s)=>`${Math.min(s.rounds,v)}/${v}`]};
export const goalText=([k,v])=>GOALS[k][0](v);
export const goalMet=([k,v],s)=>!!GOALS[k][1](v,s);
/** 'yes', 'no' or the progress so far, for the display while driving. */
export const goalLive=([k,v],s)=>{if(k=='clean')return s.hits>v?'no':GOALS[k][2](v,s);if(GOALS[k][2])return GOALS[k][1](v,s)?'yes':GOALS[k][2](v,s);return''};
