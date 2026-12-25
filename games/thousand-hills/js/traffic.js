// Ordinary traffic on the circuit. No rendering here, so it can be tested headless. js/street.js draws whatever is in `list`.
// Rwanda drives on the right: traffic in the racing direction keeps to lat +3, oncoming traffic to lat -3.
import {clamp,lerp,damp,rng,wrap} from './core-math.js';
/** Size of each kind in metres: length, width, height. */
export const KINDS={moto:[2.0,.8,1.75],bus:[7.0,2.1,2.6],car:[4.4,1.8,1.5],truck:[7.6,2.4,3.0],bike:[1.8,.7,1.75]};
const SPEED={moto:[13,18],bus:[10,13.5],car:[12,16],truck:[9.5,12],bike:[4.5,6.5]},LANE={moto:4.35,bus:3.35,car:3.1,truck:3.4,bike:5.2};
/** Share of each kind: city streets are full of motos, the mountain road has more trucks and bicycles. */
const MIX={city:[['moto',.42],['car',.32],['bus',.16],['truck',.06],['bike',.04]],hill:[['moto',.34],['car',.24],['bus',.14],['truck',.16],['bike',.12]]};
const AHEAD=800,BEHIND=130,soft=k=>k=='moto'||k=='bike';
export class Traffic{
  /** `n` vehicles are kept in a window around the player; `onc` is the share that is oncoming. */
  constructor(track,{n=0,seed=1,onc=.5,clear=170}={}){Object.assign(this,{t:track,n,seed,onc,clear});this.r=rng(seed*7919+13);this.list=[];this.ev=[];this.stops=[];this.time=0;this.mix=track.city?MIX.city:MIX.hill;
    // bus stops: every 380 m or so where the road is straight enough, on both sides
    for(const d of[1,-1])for(let s=300+(d<0?160:0);s<track.length-250;s+=380){let b=s,bk=1;for(let q=-90;q<=90;q+=15){const k=Math.abs(track.val(track.k,s+q));if(k<bk){bk=k;b=s+q}}if(bk<1/150)this.stops.push({s:track.wrapS(b),dir:d})}
    // tight blind bends: oncoming drivers wait on their side of one when a racer is about to come through
    this.bends=[];{const N=track.N;let a=-1;for(let i=0;i<N;i++){const on=Math.abs(track.k[i])>1/48;if(on&&a<0)a=i;else if(!on&&a>=0){this.bends.push([a*track.ds,i*track.ds]);a=-1}}}
    for(let i=0;i<n;i++){const v={id:i};this.list.push(v);this.place(v,clear+(AHEAD-clear)*(i+.3+.5*this.r())/n)}}
  /** Puts a vehicle `g` metres ahead of the player as somebody new. */
  place(v,g,s0=0){const r=this.r,t=this.t;let q=r(),kind='car';for(const[k,p]of this.mix){if(q<p){kind=k;break}q-=p}const dir=r()<this.onc?-1:1,[l,w]=KINDS[kind],[a,b]=SPEED[kind];
    for(let n=0;n<12;n++){const s=t.wrapS(s0+g);let ok=true;for(const o of this.list)if(o!==v&&o.dir==dir&&o.s!=null&&Math.abs(t.delta(o.s,s))<26){ok=false;break}if(ok&&this.cars)for(const o of this.cars)if(Math.abs(t.delta(o.s,s))<60){ok=false;break}if(ok)break;g+=21} // never on top of anybody, nor of a rival far ahead
    
    Object.assign(v,{kind,seed:(r()*1e6|0)+1,dir,s:t.wrapS(s0+g),hl:l/2,hw:w/2,v0:lerp(a,b,r()),lat:dir*LANE[kind],lv:0,steer:0,brake:0,ind:0,ph:r()*6.28,mode:0,wait:0,stop:-1,hit:0,dodge:0,hush:0,scare:0,ease:1,off:false,pan:0});v.v=v.v0;v.v2=v.v*dir;this.pose(v,1/60)}
  pose(v,dt){const p=t0(this.t,v),k=this.t.val(this.t.k,v.s)*v.dir,lr=v.lv*v.dir,two=soft(v.kind);v.x=p.x;v.z=p.z;v.y=p.y;v.yaw=(v.dir>0?p.yaw:p.yaw+Math.PI)-Math.atan2(lr,Math.max(v.v,4));v.pitch=-Math.atan(p.grade)*v.dir+(two?0:(v.acc??0)*-.006);
    const lean=two?Math.atan(clamp(v.v*v.v*k/9.81+(v.la??0)*.10,-.75,.75)):-(v.v*v.v*k)*.004;v.roll=damp(v.roll??0,p.bank*v.dir+lean,two?7:5,dt);v.steer=clamp(k*2.7+lr/Math.max(v.v,5)*.5,-.5,.5)}
  step(dt,race){if(!this.n)return;this.time+=dt;const t=this.t,T=this.time,c=race?.car,ps=c?c.s:0,cars=this.cars=race?.racers??[],L=this.list;
    for(const v of L){const d=v.dir,two=soft(v.kind),g0=t.delta(v.s,ps);
      if(g0<-BEHIND||g0>AHEAD+160){if(c&&c.u>4||g0>0){this.place(v,AHEAD*(.80+.2*this.r()),ps);continue}}
      // speed: own pace, bends, whoever is in front, bus stops
      const kk=Math.max(Math.abs(t.val(t.k,v.s+d*8)),Math.abs(t.val(t.k,v.s+d*22)));let tv=Math.min(v.v0,Math.sqrt((two?4.6:3.4)/Math.max(kk,1e-4))),want=d*LANE[v.kind];
      if(v.kind=='moto')want+=d*(.75*Math.sin(T*.55+v.ph)+.35*Math.sin(T*1.31+v.ph*2));else if(!two)want+=.12*Math.sin(T*.4+v.ph);
      for(const o of L){if(o===v)continue;const g=t.delta(o.s,v.s)*d;if(g>0&&g<34&&Math.abs(o.lat-v.lat)<v.hw+o.hw+.25){const ov=o.v2*d,free=g-v.hl-o.hl;tv=Math.min(tv,Math.max(0,ov+(free-3.5)*.55));
          if(two&&free<12&&free>-1&&Math.abs(g0)>70)want=o.lat-d*(o.hw+1.1)}} // motos filter past slow vehicles
      for(const o of cars){const g=t.delta(o.s,v.s)*d;if(g>0&&g<45&&o.v2*d<v.v&&Math.abs(o.lat-v.lat)<v.hw+1.1)tv=Math.min(tv,Math.max(0,o.v2*d+(g-v.hl-4.5)*.5))}
      if(v.kind=='bus'){if(v.mode==0&&v.stop<0){for(const s of this.stops)if(s.dir==d){const g=t.delta(s.s,v.s)*d;if(g>0&&g<75){v.stop=s.s;v.mode=(v.seed>>3)%3?1:9;break}}}
        if(v.stop>=0){const g=t.delta(v.stop,v.s)*d;if(v.mode==9){if(g<-20){v.mode=0;v.stop=-1}}else if(v.mode==1){v.ind=1;want=d*4.75;tv=Math.min(tv,Math.max(.6,g*.42));if(g<1.2){v.mode=2;v.wait=2.5+(v.seed%30)/10}}else if(v.mode==2){want=d*4.75;tv=0;v.wait-=dt;v.ind=v.wait<1.6?-1:0;if(v.wait<=0)v.mode=3}else if(v.mode==3){v.ind=-1;if(Math.abs(v.lat-d*LANE.bus)<.3){v.mode=9;v.ind=0}else if(g<-90){v.mode=0;v.stop=-1}}}}
      if(d<0&&!two&&g0>0&&g0<150)for(const[a,b]of this.bends){const g=t.delta(v.s,b);if(g>0&&g<42&&t.delta(a,ps)>-8){tv=Math.min(tv,Math.max(0,(g-9)*.6));want=-Math.abs(LANE[v.kind])-.7;break}}
      if(v.hit>0){v.hit-=dt;tv=0;want=d*4.9;v.ind=(T*3|0)%2?1:-1;if(v.hit<=0)v.ind=0} // after a knock: hazard lights, pull over, then carry on
      if(v.scare>0){v.scare-=dt;want+=d*.55*v.ease;tv*=.86}
      // racers coming through: cars and buses give a little room, motos and bicycles always get clear
      let lr=two?3.2:1.15,force=0;for(const o of cars){const g=t.delta(o.s,v.s),cl=(g>0?-1:1)*(o.v2-v.v2),reach=v.hl+2.7;const ta=(Math.abs(g)-reach)/Math.max(cl,.1);
        if(!two){if(cl>8&&ta>0&&ta<2.6){v.scare=Math.max(v.scare,.35);v.ease=(o.lat-v.lat)*d>.9?-.8:1}continue}
        const near=Math.abs(g)<reach;if(!near&&!(cl>1&&ta<2.1))continue;const half=v.hw+(o.ew??1.0),need=half+(near?.45:.85),ol=o.lat+(o.lv??0)*clamp(ta,0,.35),lim=t.edge-.15;
        // keep the chosen side; change it only while there is still time and room
        let side=v.dodge&&v.dodgeT>T?v.dodge:Math.sign(v.lat-ol)||d;const room=x=>lim-x*ol;if(room(side)<need+.05&&room(-side)>room(side))side=-side;v.dodge=side;v.dodgeT=T+.7;const go=ol+side*need;if((want-go)*side<0){want=go;lr=Math.max(lr,near?14:clamp(Math.abs(go-v.lat)/Math.max(ta-.12,.10),3.2,14));tv*=near?1:.9}
        if(near&&Math.abs(v.lat-o.lat)<half+.12)force=1}
      const acc=clamp((tv-v.v)*1.6,-7.5,two?3.4:1.9);v.acc=damp(v.acc??0,acc,8,dt);v.v=Math.max(0,v.v+acc*dt);v.brake=damp(v.brake,acc<-1.2||v.mode==2?1:0,12,dt);
      const lvT=clamp((want-v.lat)*(two?3.6:1.3),-lr,lr)*(two?1:clamp(v.v/5,0,1)),pl=v.lv;v.lv=damp(v.lv,lvT,two?(lr>4?22:9):4,dt);v.la=damp(v.la??0,clamp((v.lv-pl)/dt,-20,20)*d,10,dt);v.lat+=v.lv*dt;v.s=t.wrapS(v.s+d*v.v*dt/(1-clamp(t.val(t.k,v.s)*v.lat,-.3,.3)));
      v.v2=v.v*d;this.pose(v,dt)}}
  /** Last word of every step, after bumps and returns to the road: no racer ever overlaps a moto or a bicycle.
      A car's flank never passes `limit`, so between it and the wall there is always room for a two-wheeler;
      between two racers it is the rival who has to move over. */
  settle(cars,dt){for(let k=0;k<3&&this.part(cars,dt);k++);}
  part(cars,dt){const t=this.t;let pushed=false;for(const v of this.list){if(!soft(v.kind))continue;let by=null,moved=false;
      for(let n=0;n<3;n++){let ok=true;for(const o of cars){if(Math.abs(t.delta(o.s,v.s))>=v.hl+(o.el??2.3)+.15)continue;const half=v.hw+(o.ew??1.0)+.10,e=v.lat-o.lat;if(Math.abs(e)>=half-1e-6)continue;ok=false;const side=Math.sign(e)||v.dodge||v.dir;
          if(by&&by!==o&&!o.me){o.lat=v.lat-side*half;o.pose();pushed=true;continue}v.lat=o.lat+side*half;v.dodge=side;v.lv=side*2;moved=true;if(!by||o.me)by=o}if(ok)break}
      if(moved)this.pose(v,dt)}return pushed}
}
const _p={};const t0=(t,v)=>t.pose(v.s,v.lat,_p);
