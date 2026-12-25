// Computer drivers: choosing a gap in traffic, driving the player's car (menu, finish lap, tests) and the driving help for beginners.
import {clamp,lerp,sstep,damp,angDiff} from './core-math.js';
const HW=.98,HL=2.28;
/** Sideways position to aim for. `obs` are {s,lat,lv,v2,hw,hl}: everything on the road, v2 is the speed along the track (negative when oncoming).
 *  Returns the target and, when no gap is free in time, the speed to follow at. */
export function weave(t,me,want,obs,{look=2.2,lv=5,lim=t.half+.5,margin=.45,keep=0}={},out={}){
  const v=me.v,near=weave.n??=[];near.length=0;for(const o of obs){if(o===me||o.off||o.me&&me.own)continue;const g=t.delta(o.s,me.s),cl=v-o.v2,L=HL+(o.hl??HL);if(g>L?cl>.5&&(g-L)/cl<look:g>-L-1.5)near.push(o,g,cl,L)}
  if(!near.length){out.lat=want;out.v=1e9;return out}
  let best=1e9,bl=want,bv=1e9;for(let i=-1;i<17;i++){const c=i<0?want:lerp(-lim,lim,i/16);let q=Math.max(0,Math.abs(c)-t.half+1.1)*3+Math.abs(c-want)*.55+Math.abs(c-me.lat)*.30+Math.abs(c-keep)*.35,cap=1e9;
    for(let k=0;k<near.length;k+=4){const o=near[k],g=near[k+1],cl=near[k+2],L=near[k+3],need=HW+(o.hw??HW)+margin;if(g<=L){ // alongside: do not cross it
        const d=o.lat-me.lat,e=o.lat-c;if(Math.abs(e)<need||d*e<0)q+=30*(d*e<0?1.6:1-Math.abs(e)/need*.5)*(g<0?.7:1);continue}
      const ta=(g-L)/cl,ol=o.lat+(o.lv??0)*Math.min(ta,.8),at=me.lat+clamp(c-me.lat,-lv*ta,lv*ta),d=Math.abs(at-ol);if(d<need){q+=(1-d/need+.25)*34*(1.25-ta/look);if(d<need-margin*.6)cap=Math.min(cap,o.v2>0?o.v2+Math.max(0,(g-L-2.5)*1.1):Math.max(9,v-cl*.4))}}
    if(q<best){best=q;bl=c;bv=cap}}
  out.lat=bl;out.v=bv;return out}

/** Drivers of different ability. The tests use them to prove that every goal can be reached. */
export const SKILL={novice:{pace:.80,noise:.10,look:1.25,boost:0,slide:.55},average:{pace:.88,noise:.05,look:1.7,boost:.5,slide:.75},good:{pace:.955,noise:.02,look:2.2,boost:1,slide:1},expert:{pace:1.0,noise:0,look:2.5,boost:1,slide:1}};
/** Drives the player's car in a race: line, traffic, boost and, inside drift zones, held slides. */
export function pilot(R,o={}){const c=R.car,t=R.t,m=c.ai??={lat:c.lat,T:0,o:{}},dt=1/60;m.T+=dt;const sp=Math.max(c.speed,4);
  const wet=R.wet,cut=R.traffic?-1.1:-9,line=Math.max(t.val(t.line,c.s+sp*.42),cut),me=m.me??={own:true};me.s=c.s;me.lat=c.lat;me.v=c.u;weave(t,me,line,R.obs??[],{look:o.look??2.2,lv:Math.min(1.5+sp*.10,5.5),keep:m.lat},m.o);
  // the racing line plus a sideways offset for whatever is in the way; the offset moves at a rate the car can follow
  const n=o.noise?(Math.sin(m.T*1.3)+Math.sin(m.T*2.17+1))*o.noise*3:0,rate=Math.min(1.2+sp*.09,5)*dt;m.d??=0;m.d+=clamp((m.o.lat-line-m.d)*.16,-rate,rate);m.lat=clamp(line+m.d,-t.half,t.half);const grip=(1-.20*wet)*c.tune.grip;
  const z=o.slide&&R.zone;if(z)return slide(R,c,t,z,o,m);
  const q=c.q,look=6+sp*.45,s1=c.s+look,p=t.pose(s1,clamp(Math.max(t.val(t.line,s1),cut)+m.d+n,-t.half,t.half),m.p??={}),vy=c.yaw-Math.atan2(c.v,Math.max(sp,6)),e=-angDiff(Math.atan2(p.x-c.x,p.z-c.z),vy),off=clamp(Math.max(t.val(t.line,c.s),cut)+m.d+n,-t.half,t.half)-c.lat;
  let v=Math.min(t.val(t.speed,c.s+sp*.10),t.val(t.speed,c.s+sp*.32))*(o.pace??.95)*Math.sqrt(grip)*(1-.012*Math.abs(m.d)-.02*Math.min(3,Math.abs(off))-.022*Math.max(0,cut-t.val(t.line,c.s+sp*.3)));v=Math.min(v,Math.max(m.o.v,0));
  const lim=Math.min(.60,2.8*15.5*grip/Math.max(sp*sp,1)+.052),st=clamp(Math.atan(2*2.8*Math.sin(e)/look)*1.8/lim,-1,1),d=v-c.u,out=m.i??={};
  out.throttle=d>0?clamp(d*.5+.15):0;out.brake=d<-1?clamp(-d*.22):0;out.steer=st;out.hand=false;out.boost=!!o.boost&&(c.boosting?d>1:d>7&&c.boost>(1-o.boost)*.6+.12)&&c.u>20;return out}
/** Holds a slide through a corner: speed first, handbrake to start, then steering for the radius. */
function slide(R,c,t,z,o,m){const out=m.i??={},sp=Math.max(c.speed,4),g=9.81*(1-.2*R.wet)*c.tune.grip,k=t.val(t.k,c.s+sp*.30),dir=Math.sign(Math.abs(k)>.0015?k:z.dir),K=Math.max(Math.abs(k),1/400);
  // direction of travel against the road, and the bend needed to stay near the middle
  const vyaw=c.yaw-Math.atan2(c.v,Math.max(c.u,3)),head=angDiff(Math.atan2(c.q.tx,c.q.tz),vyaw),kap=t.val(t.k,c.s+sp*.22)-c.lat*.0035-head*.09,q=o.slide??1; // head + = travelling to the right of the road
  const vt=clamp(Math.sqrt(.80*g/K),14,46)*(.86+.14*q),si=clamp((kap*c.sdir*sp*sp/g-.74)/.46,-.7,1);out.boost=false;
  if(c.slide>.25&&c.sdir==dir){out.steer=si*c.sdir;out.hand=c.slide<.6&&q>.6;out.throttle=c.u<vt*1.1?.95:.45;out.brake=0;return out}
  const lk=6+sp*.42,p=t.pose(c.s+lk,0,m.p??={}),e=-angDiff(Math.atan2(p.x-c.x,p.z-c.z),c.yaw),lim=Math.min(.60,2.8*15.5/Math.max(sp*sp,1)+.052);out.steer=clamp(Math.atan(2*2.8*Math.sin(e)/lk)*1.15/lim,-1,1);const d=vt*1.05-c.u;out.throttle=d>0?clamp(d*.4+.2):0;out.brake=d<-2?clamp(-d*.2):0;out.hand=false;
  if(c.u<vt*1.25&&c.u>11&&Math.abs(k)>1/330){out.hand=true;out.steer=dir}return out}

/** Driving help: brakes for corners that are too fast, and leans the steering towards the road. Changes `i` in place. */
export function assist(c,t,i,wet=0){const sp=Math.max(c.speed,4);if(c.u<4)return i;const g=(1-.2*wet)*c.tune.grip,off=Math.abs(c.lat-t.val(t.line,c.s)),v=Math.min(t.val(t.speed,c.s+sp*.12),t.val(t.speed,c.s+sp*.36))*Math.sqrt(g)*(1-.008*off),d=c.u-v;
  if(d>.5&&!i.hand&&c.slide<.2){i.throttle*=clamp(1-d*.6);if(d>1.5)i.brake=Math.max(i.brake,clamp((d-1.5)*.16,0,.85));if(d>1)i.boost=false}
  if(!i.hand&&c.slide<.2){const look=6+sp*.45,aim=clamp(c.lat,-t.half+1.4,t.half-1.4),tgt=lerp(aim,t.val(t.line,c.s+look),.35),p=t.pose(c.s+look,tgt,c._ap??={}),e=-angDiff(Math.atan2(p.x-c.x,p.z-c.z),c.yaw),lim=Math.min(.60,2.8*15.5*g/Math.max(sp*sp,1)+.052),a=clamp(Math.atan(2*2.8*Math.sin(e)/look)*1.15/lim,-1,1);
    const edge=sstep(t.half-2.6,t.half-.4,Math.abs(c.lat))*(i.steer*c.lat>0?1:0),w=lerp(.45,.12,Math.abs(i.steer))+.55*edge;i.steer=clamp(lerp(i.steer,a,clamp(w,0,.92)),-1,1)}
  return i}
