// Vehicle dynamics: two-axle tyre model with slip curves, friction circle, load transfer, gearbox and assists.
import {clamp,lerp,sstep,damp,angDiff} from './core-math.js';
const G=9.81,GEAR=[0,3.05,2.12,1.60,1.27,1.05,.89,.77],FINAL=3.95,RW=.384,IDLE=950,RED=8400,TQ=[[0,330],[2000,500],[3500,640],[5000,720],[6500,730],[7600,690],[8400,600],[9000,0]];
const torque=r=>{for(let i=1;i<TQ.length;i++)if(r<TQ[i][0]){const a=TQ[i-1],b=TQ[i];return lerp(a[1],b[1],(r-a[0])/(b[0]-a[0]))}return 0};
const tyre=a=>Math.sin(1.42*Math.atan(9.5*a-.35*(9.5*a-Math.atan(9.5*a))));   // rises fast, falls gently past the limit
export class Car{
  constructor(track,tune){this.t=track;this.tune={pow:1,grip:1,boost:1,...tune};this.m=1420;this.iz=2050;this.a=1.486;this.b=1.314;this.hw=.98;this.hl=2.28;this.q={};this.hq={};this.ev=[];this.reset(0,0)}
  reset(s,lat){const p=this.t.pose(s,lat);Object.assign(this,{x:p.x,z:p.z,y:p.y,yaw:p.yaw,u:0,v:0,r:0,steer:0,gear:1,rpm:IDLE,vy:0,pitch:0,pv:0,roll:0,rv:0,ax:0,ay:0,shift:0,boost:.5,boosting:false,hint:-1,slipF:0,slipR:0,drift:0,spin:0,s:p.s??s,lat,surf:0,rough:0,wheelA:[0,0,0,0],draft:0,rev:false,scrape:0,lastHit:0,air:0,slide:0,sdir:1,launch:0,daze:0});this.hint=-1;this.t.locate(this.x,this.z,-1,this.q);this.hint=this.q.i;this.s=this.q.s}
  get speed(){return Math.hypot(this.u,this.v)} get kmh(){return Math.abs(this.u)*3.6}
  /** c = {throttle, brake, steer (-1 left .. 1 right), hand, boost}; wet 0..1 */
  step(dt,c,wet=0){const n=Math.max(1,Math.ceil(dt/.0045)),h=dt/n;for(let i=0;i<n;i++)this.sub(h,c,wet);this.body(dt)}
  sub(dt,c,wet){
    const sp=Math.abs(this.u),q=this.t.surf(this.x,this.z,this.hint,this.q);this.hint=q.i;this.s=q.s;this.lat=q.lat;this.surf=q.kind;
    const grip=(q.kind==0?1:q.kind==1?.80:.62)*(1-.20*wet)*this.tune.grip;
    // steering: lock shrinks with speed so full input sits just past peak grip
    const lim=Math.min(.60,(this.a+this.b)*15.5*grip/Math.max(sp*sp,1)+.052),beta=sp>5?Math.atan2(this.v,sp):0;
    const catchIt=sp>6?clamp(beta,-.5,.5)*lerp(.62*(1-Math.abs(c.steer)*.35),1.05,this.slide):0;      // gentle automatic counter-steer
    const want=clamp(c.steer*lim+catchIt*(this.u>0?1:0),-.62,.62);this.steer+=clamp(want-this.steer,-dt*(3.4-sp*.018),dt*(3.4-sp*.018));
    // engine and gearbox
    let thr=c.throttle,brk=c.brake;this.rev=false;
    if(c.brake>.1&&this.u<1.2&&c.throttle<.1){this.rev=true;thr=c.brake*.55;brk=0}else if(c.throttle>.1&&this.u<-.6){brk=1;thr=0}
    const gr=GEAR[this.gear]*FINAL;let wr=Math.abs(this.u)/RW*gr*9.549;if(this.gear==1&&thr>.2)wr=Math.max(wr,2600+2200*thr);const tgt=clamp(Math.max(wr,IDLE+(this.shift>0?0:thr*400)),IDLE,9000);this.rpm+=(tgt-this.rpm)*Math.min(1,dt*(this.shift>0?14:26));
    if(this.shift>0)this.shift-=dt;else if(!this.rev){if(wr>RED-150&&this.gear<7){this.gear++;this.shift=.09;this.ev.push(['shift',1])}else if(this.gear>1){const lo=sp/RW*GEAR[this.gear-1]*FINAL*9.549;if(lo<(thr>.6?6300:4700)){this.gear--;this.shift=.07;this.ev.push(['shift',-1])}}}else this.gear=1;
    this.boosting=c.boost&&this.boost>0&&thr>.3&&!this.rev;if(this.boosting)this.boost=Math.max(0,this.boost-dt*.24/this.tune.boost);if(this.launch>0)this.launch-=dt;
    let drive=this.shift>0?0:torque(clamp(this.rpm,1200,9000))*gr/RW*.90*thr*this.tune.pow;if(this.boosting)drive=drive*1.32+3200;if(this.launch>0)drive+=6500*Math.min(1,this.launch*2)*thr;if(this.daze>0){this.daze-=dt;drive*=.3}if(this.rev)drive=-Math.min(drive,5200)*(this.u<-13?0:1);
    // loads
    const W=this.m*G,L=this.a+this.b,ht=.46,df=1.9*this.u*this.u,Fzf=Math.max(600,W*this.b/L-this.m*this.ax*ht/L+df*.42),Fzr=Math.max(600,W*this.a/L+this.m*this.ax*ht/L+df*.58);
    const lg=this.launch>0?1.35:1,muF=1.42*grip*lg,muR=1.52*grip*(c.hand?.62:1)*lg;
    // longitudinal: all-wheel drive biased to the rear, ABS and traction control keep a little slip
    const eng=thr<.05&&!this.rev?Math.sign(this.u)*Math.min(900,sp*60)*(this.gear<3?1.5:1):0;
    let fxr=drive*.66-eng,fxf=drive*.34;const bk=brk*this.m*13.5*Math.sign(this.u)*(sp>.3?1:sp/.3);fxf-=bk*.60;fxr-=bk*.40;if(c.hand)fxr-=Math.sign(this.u)*Math.min(sp*900,3600);
    const cF=muF*Fzf*.97,cR=muR*Fzr*.97;const tcs=Math.abs(fxr)>cR;fxf=clamp(fxf,-cF,cF);fxr=clamp(fxr,-cR,cR);this.spin=tcs&&thr>.5&&sp<30?1:0;
    // lateral
    const den=Math.max(sp,3.2),sg=this.u<0?-1:1;const af=Math.atan2(this.v+this.a*this.r,den)-this.steer*sg,ar=Math.atan2(this.v-this.b*this.r,den);
    const rF=Math.sqrt(Math.max(.12,1-(fxf/(muF*Fzf))**2*.80)),rR=Math.sqrt(Math.max(.12,1-(fxr/(muR*Fzr))**2*.62));
    let fyf=-tyre(af)*muF*Fzf*rF,fyr=-tyre(ar)*muR*Fzr*rR;const lo=sstep(.2,3.2,sp);
    const cs=Math.cos(this.steer),sn=Math.sin(this.steer);
    const drag=.42*this.u*sp*(1-.32*this.draft)+(q.kind==0?14:q.kind==1?55:115)*this.u*Math.min(1,6/Math.max(sp,1))*2.2;
    // slope and camber of the road
    const dot=Math.sin(this.yaw)*q.tx+Math.cos(this.yaw)*q.tz,crs=Math.sin(this.yaw)*q.tz-Math.cos(this.yaw)*q.tx;      // cos / sin to track direction
    const gx=-G*(q.grade*dot),gy=G*q.bank*dot*.9;
    // held slide: the handbrake starts it, throttle keeps it, steering sets the angle and the radius, opposite lock ends it
    const si=c.steer*this.sdir;if(c.hand&&sp>10&&Math.abs(c.steer)>.15&&q.kind==0){if(this.slide<.3)this.sdir=Math.sign(c.steer);this.slide=Math.min(1,this.slide+dt*7)}else if(this.slide>0)this.slide=Math.max(0,this.slide-dt*(sp<9||q.kind>1?5:si<-.45?3.4:thr<.25?1.5:Math.abs(beta)<.10&&this.slide<.95?1.2:si<.12?.42:.05));
    const sl=this.slide,Fx=fxf*cs-fyf*sn+fxr-drag;let Fy=fyf*cs+fxf*sn+fyr;if(sl>0)Fy=lerp(Fy,this.sdir*W*grip*clamp(.74+.46*si,.22,1.16)*sstep(3,14,sp),sl*.9);
    const ax=Fx/this.m+gx,ay=Fy/this.m+gy*lo;
    this.u+=(ax+this.v*this.r)*dt;this.v+=(ay-this.u*this.r)*dt;
    const Mz=this.a*(fyf*cs+fxf*sn)-this.b*fyr;this.r+=Mz/this.iz*dt*(1-sl);if(sl>0){const bt=-this.sdir*clamp(.34+.24*si,.02,.60)*sstep(8,20,sp);this.r+=(clamp(ay/Math.max(sp,9)+(beta-bt)*3.4,-2.3,2.3)-this.r)*Math.min(1,dt*9)*sl}
    // yaw stability: damps spins, eases off while the handbrake is pulled
    const rW=clamp(this.u*this.steer/(L*(1+.0021*sp*sp)),-2.4,2.4);const asst=(c.hand?.5:1)*sstep(4,14,sp)*(1-sl);this.r+=(rW-this.r)*dt*asst*(1.15+3.2*sstep(.16,.5,Math.abs(beta)));this.v*=1-dt*asst*(.35+2.0*sstep(.35,.75,Math.abs(beta)));
    if(lo<1){const kr=this.u*Math.tan(this.steer)/L;this.r=lerp(kr,this.r,lo);this.v=lerp(-(-kr*this.b)*0,this.v,lo)}   // parking speeds: roll without slip
    if(sp<.25&&thr<.05&&brk>0)this.u*=1-dt*8;
    // positive v and positive r are to the right
    this.yaw-=this.r*dt;const sY=Math.sin(this.yaw),cY=Math.cos(this.yaw);this.x+=(sY*this.u-cY*this.v)*dt;this.z+=(cY*this.u+sY*this.v)*dt;
    this.ax=damp(this.ax,ax,9,dt);this.ay=damp(this.ay,ay,9,dt);this.slipF=damp(this.slipF,Math.abs(af)*lo,14,dt);this.slipR=damp(this.slipR,Math.abs(ar)*lo,14,dt);this.drift=beta;
    if(Math.abs(beta)>.13&&sp>14&&q.kind==0)this.boost=Math.min(1,this.boost+dt*.20*clamp(Math.abs(beta)*3.4));if(this.draft>.3&&sp>25)this.boost=Math.min(1,this.boost+dt*.075);if(sp>30)this.boost=Math.min(1,this.boost+dt*.012);
    this.walls(dt)}
  walls(dt){ // guard rails: resolve the deepest corner
    const L=this.t.limit,sY=Math.sin(this.yaw),cY=Math.cos(this.yaw);let deep=0,px=0,pz=0,nx=0,nz=0;this.scrape=Math.max(0,this.scrape-dt*5);
    for(const f of[1,-1])for(const s of[1,-1]){const X=this.x+sY*this.hl*f-cY*this.hw*s,Z=this.z+cY*this.hl*f+sY*this.hw*s,q=this.t.locate(X,Z,this.hint,this.hq),o=Math.abs(q.lat)-L;if(o>deep){deep=o;px=X-this.x;pz=Z-this.z;const d=q.lat>0?-1:1;nx=-q.tz*d;nz=q.tx*d}}
    if(!deep)return;this.x+=nx*deep;this.z+=nz*deep;
    let vx=sY*this.u-cY*this.v,vz=cY*this.u+sY*this.v;const wy=-this.r,cvx=vx+wy*pz,cvz=vz-wy*px,vn=cvx*nx+cvz*nz;if(vn>=0)return;
    const rn=px*nz-pz*nx,k=1/this.m+rn*rn/this.iz*.55,J=-(1.18)*vn/k,tx=-nz,tz=nx,vt=cvx*tx+cvz*tz,Jt=-clamp(vt*this.m*.4,-J*.30,J*.30);
    vx+=(nx*J+tx*Jt)/this.m;vz+=(nz*J+tz*Jt)/this.m;this.r+=(rn*J*.5+(px*tz-pz*tx)*Jt*.3)/this.iz*1;   // world yaw rate is -r
    this.u=sY*vx+cY*vz;this.v=-cY*vx+sY*vz;this.r=clamp(this.r,-2.2,2.2);const hit=-vn;this.scrape=1;this.u*=1-Math.min(.80,.008+hit*.030+hit*hit*.0060);if(hit>2.5)this.daze=Math.max(this.daze,Math.min(2.0,hit*.16)); // light touches are cheap, a hard knock costs speed and drive: walls are never the quick way round
    this.hx=this.x+px;this.hz=this.z+pz;if(hit>1.6)this.ev.push(['hit',hit,this.x+px,this.z+pz])}
  body(dt){ // heave, pitch and roll on springs
    const sY=Math.sin(this.yaw),cY=Math.cos(this.yaw),W=this.wh??=[0,0,0,0];let k=0;for(const f of[this.a,-this.b])for(const s of[-1,1]){const X=this.x+sY*f-cY*.97*s,Z=this.z+cY*f+sY*.97*s;W[k++]=this.t.surf(X,Z,this.hint,this.hq).h}
    const g=(W[0]+W[1]+W[2]+W[3])/4,gp=Math.atan2((W[2]+W[3]-W[0]-W[1])/2,this.a+this.b),gr=Math.atan2((W[0]+W[2]-W[1]-W[3])/2,1.94);   // pitch + = nose down
    this.gp=gp;this.gr=gr;const n=Math.max(1,Math.ceil(dt/.008)),h=dt/n,sp=Math.abs(this.u),amp=(this.surf==0?.0022:this.surf==1?.016:.034)*sstep(1,18,sp);
    for(let i=0;i<n;i++){this.rough+=h*sp;const bump=amp*(Math.sin(this.rough*2.1)+.6*Math.sin(this.rough*5.3+1.3)),tp=gp-clamp(this.ax,-14,12)*.0036,tr=gr-clamp(this.ay,-16,16)*.0040;
      if(this.y-g<.12){this.vy+=((g+bump-this.y)*330-(this.vy-0)*30)*h;}else this.vy-=9.81*h;this.y+=this.vy*h;const under=g-.035-this.y;if(under>0){this.y+=under;if(this.vy<0)this.vy*=-.1}
      this.pv+=((tp-this.pitch)*210-this.pv*20)*h;this.pitch+=this.pv*h;this.rv+=((tr-this.roll)*190-this.rv*17)*h;this.roll+=this.rv*h}
    this.air=this.y-g;const w=this.u/RW*dt;for(let i=0;i<4;i++)this.wheelA[i]+=w*(i>1&&this.spin?1.6:1);if(this.spin)this.wheelA[2]+=6*dt,this.wheelA[3]+=6*dt}
  impulse(ix,iz){const sY=Math.sin(this.yaw),cY=Math.cos(this.yaw);this.u+=(sY*ix+cY*iz);this.v+=(-cY*ix+sY*iz)}
}
/** Follows the racing line with a pure-pursuit controller. Used for the menu, the finish lap and the tests. */
export function autopilot(car,t,o={}){const sp=Math.max(car.speed,4),look=6+sp*.42,s=car.s+look,p=t.pose(s,t.val(t.line,s)),dx=p.x-car.x,dz=p.z-car.z,want=Math.atan2(dx,dz),e=-angDiff(want,car.yaw);
  const grip=1-.20*(o.wet??0),v=Math.min(t.val(t.speed,car.s+sp*.10),t.val(t.speed,car.s+sp*.32))*(o.pace??.95)*Math.sqrt(grip);const lim=Math.min(.60,2.8*15.5*grip/Math.max(sp*sp,1)+.052);
  const st=clamp(Math.atan(2*2.8*Math.sin(e)/look)*1.15/lim,-1,1);const d=v-car.u;return{throttle:d>0?clamp(d*.5+.15):0,brake:d<-1?clamp(-d*.22):0,steer:st,hand:false,boost:false}}
