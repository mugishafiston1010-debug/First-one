// Race logic: rivals, collisions, slipstream, laps, positions and the ghost lap. No rendering here, so it can be tested headless.
import {clamp,lerp,sstep,damp,wrap,rng,angDiff} from './core-math.js';
import {Car,autopilot} from './physics.js';
export const DRIVERS=['Mugabo','Ingabire','Keza','Ishimwe','Uwase'];
export const LEVELS={easy:[.80,.86],normal:[.87,.94],hard:[.94,1.01]};
class Rival{
  constructor(t,i,skill){this.t=t;this.i=i;this.skill=skill;this.p={};this.wheelA=[0,0,0,0];this.r=rng(i*911+5)}
  grid(k){this.s=this.t.wrapS(-6.4-9*k);this.prog=-6.4-9*k;this.lat=k%2?2.6:-2.6;Object.assign(this,{v:0,lv:0,off:0,acc:0,yo:0,yv:0,pitch:0,roll:0,steer:0,brakeL:1,wob:this.r()*9,go:.12+this.r()*.28,done:0,kick:0});this.pose()}
  pose(){const p=this.t.pose(this.s,this.lat,this.p);this.x=p.x;this.z=p.z;this.gy=p.y;this.y=p.y;this.yaw=p.yaw-Math.atan2(this.lv,Math.max(this.v,5))+this.yo;this.gp=-Math.atan(p.grade);this.gr=p.bank;this.bank=p.bank}
  step(dt,cars,player,o){const t=this.t,v=this.v;
    if(o.live){this.go-=dt;if(this.go<=0){const gap=player?t2(this.prog-player.prog):0;let pace=this.skill*(1+clamp(-gap/900,-.055,.07)*(o.band??1))*Math.sqrt(1-.20*o.wet)*(this.done?.8:1);pace*=1+.012*Math.sin(this.prog*.004+this.wob);
      let tv=Math.min(t.val(t.speed,this.s+v*.06),t.val(t.speed,this.s+v*.22))*pace,want=t.val(t.line,this.s+v*.55)*.93,side=0,bl=1e9;
      for(const c of cars){if(c===this)continue;const g=t.delta(c.s,this.s);if(g>0&&g<9+v*.55){const dl=c.lat-this.lat,cv=c.v2??c.v??0,cl=v-cv;if(Math.abs(c.lat-want)<2.5&&(cl>.3||g<11)){const room=c.lat>0?-1:1;side=(Math.abs(dl)>.7?-Math.sign(dl):room);const tgt=c.lat+side*2.75;if(Math.abs(tgt)<t.half-1.0)want=tgt;else want=c.lat-side*2.75;}if(Math.abs(dl)<2.05&&g<6.5+Math.max(cl,0)*.8)bl=Math.min(bl,cv-(g<5.4?1.5:0))}
        else if(Math.abs(g)<5&&Math.abs(c.lat-this.lat)<2.4){want=this.lat+Math.sign(this.lat-c.lat||1)*.8}}
      want=clamp(want,-t.half+1.1,t.half-1.1);if(bl<tv)tv=Math.max(bl,0);
      const mx=clamp(410/Math.max(v,18)-v*v*.0006,.3,8.6)-9.81*this.p.grade;const a=clamp((tv-v)*2.6,-11.5,Math.max(mx,.4));this.acc=damp(this.acc,a,9,dt);this.v=Math.max(0,v+a*dt);
      const lt=clamp((want-this.lat)*1.5,-1,1)*Math.min(1+v*.075,5.4);this.lv=damp(this.lv,v<.5?0:lt,4.2,dt)}}else{this.v=0;this.acc=0}
    this.lat+=this.lv*dt+this.kick*dt;this.kick*=Math.exp(-3*dt);const L=t.limit-1.0;if(Math.abs(this.lat)>L){this.lat=clamp(this.lat,-L,L);this.kick*=-.3;this.v*=1-dt}
    this.yv+=(-this.yo*30-this.yv*7)*dt;this.yo+=this.yv*dt;const ds=this.v*dt;this.prog+=ds;this.s=t.wrapS(this.s+ds/(1-clamp(t.val(t.k,this.s)*this.lat,-.3,.3)));this.pose();
    const ay=this.v*this.v*t.val(t.lk,this.s);this.ay=damp(this.ay??0,ay,6,dt);this.pitch=this.gp-this.acc*.0036;this.roll=this.gr-this.ay*.0040;this.steer=clamp(t.val(t.lk,this.s+4)*3.1+this.lv*.02,-.5,.5);this.brakeL=damp(this.brakeL,this.acc<-2?1:0,16,dt);for(let i=0;i<4;i++)this.wheelA[i]+=this.v/.384*dt;this.v2=this.v}
}
const t2=x=>x;
export class Race{
  constructor(track,{mode='race',level='normal',laps=2,wet=0,ghost=null}={}){Object.assign(this,{t:track,mode,laps,wet,level});this.car=new Car(track);this.rivals=[];this.ev=[];this.time=0;this.state='grid';this.count=3.6;this.lapT=0;this.best=null;this.lapsDone=[];this.top=0;this.rec=[];this.ghost=ghost;this.order=[];
    if(mode=='race'){const[a,b]=LEVELS[level];for(let i=0;i<5;i++){const r=new Rival(track,i,lerp(b,a,i/4));r.name=DRIVERS[i];r.grid(i);this.rivals.push(r)}}
    const k=mode=='race'?5:0;this.car.reset(-6.4-9*k,mode=='race'?(k%2?2.6:-2.6):0);this.prog=-6.4-9*k;this.lastS=this.car.s;this.car.name='You';this.pos=k+1;this.wrong=0;this.stuck=0;this.auto=false;this.rank()}
  get lap(){return clamp(Math.floor(this.prog/this.t.length)+1,1,this.laps)}
  rank(){const L=[{me:true,name:'You',prog:this.fin?1e7-this.fin:this.prog,t:this.fin},...this.rivals.map(r=>({name:r.name,prog:r.done?1e7-r.done:r.prog,t:r.done,r}))].sort((a,b)=>b.prog-a.prog);this.order=L;this.pos=L.findIndex(e=>e.me)+1}
  respawn(){const c=this.car,s=c.s,b=c.boost;c.reset(s,clamp(c.lat,-3,3));c.boost=b;c.u=6;this.lastS=c.s;this.ev.push(['respawn'])}
  step(dt,input){const c=this.car,t=this.t;
    if(this.state=='grid'){const p=Math.ceil(this.count);this.count-=dt;const q=Math.ceil(this.count);if(q!=p&&q>=0&&q<=3)this.ev.push(['count',q]);if(this.count<=0){this.state='run';this.ev.push(['go'])}}
    const live=this.state!='grid';let inp=input;if(!live)inp={throttle:0,brake:1,steer:input.steer*.5,hand:true,boost:false};else if(this.auto)inp=autopilot(c,t,{wet:this.wet,pace:.72});
    this.draftOf(dt);c.brk=inp.brake;if(!live){c.rpm=damp(c.rpm,950+input.throttle*6200+(input.throttle>.1?Math.sin(performance.now()*.03)*220:0),6,dt);const keep=c.rpm;c.step(dt,inp,this.wet);c.rpm=keep;c.u*=.5}else c.step(dt,inp,this.wet);c.v2=c.u;
    const pl={prog:this.prog,s:c.s,lat:c.lat,v:c.u,v2:c.u};const cars=this._cars??=[];cars.length=0;cars.push(pl,...this.rivals);for(const r of this.rivals)r.step(dt,cars,this.mode=='race'?pl:null,{live,wet:this.wet,band:this.level=='hard'?.6:1});this.bumps();
    const d=t.delta(c.s,this.lastS);this.lastS=c.s;const lp=Math.floor(this.prog/t.length);this.prog+=d;
    if(live){if(this.state=='run'){this.time+=dt;this.lapT+=dt;this.top=Math.max(this.top,c.kmh);this.record(dt)}
      const np=Math.floor(this.prog/t.length);if(np>lp&&this.state=='run'&&np>=0){if(np==0){this.lapT=0;this.rec=[]}else if(np>this.lapsDone.length){const T=this.lapT;this.lapsDone.push(T);const pb=this.best==null||T<this.best;if(pb)this.best=T;const nr=this.mode=='trial'&&(!this.ghost||T<this.ghost.t);if(nr)this.ghost={t:T,p:this.rec};this.ev.push(['lap',T,pb,nr]);this.rec=[];this.lapT=0;if(np>=this.laps&&this.mode=='race'){this.fin=this.time;this.state='done';this.auto=true;this.rank();this.place=this.pos;this.ev.push(['finish',this.pos])}}}
      for(const r of this.rivals)if(!r.done&&r.prog>=this.laps*t.length)r.done=this.time+(this.fin&&this.state=='done'?(this.after=(this.after??0)):0);if(this.state=='done')this.time+=dt;
      const dir=Math.sin(c.yaw)*c.q.tx+Math.cos(c.yaw)*c.q.tz;this.wrong=dir<-.3&&c.u>3?this.wrong+dt:0;this.stuck=c.speed<1.5&&input.throttle>.5?this.stuck+dt:0;
      if(this.state=='run'&&this.auto===false&&this.stuck>2.2){this.stuck=0;this.respawn()}}
    if(this.state!='done')this.rank();else{const me=this.order.find(e=>e.me);this.rank()}}
  draftOf(dt){let d=0;const c=this.car;for(const r of this.rivals){const g=this.t.delta(r.s,c.s);if(g>4&&g<34&&Math.abs(r.lat-c.lat)<1.9)d=Math.max(d,1-(g-4)/30)}c.draft=damp(c.draft,c.u>22?d:0,4,dt)}
  bumps(){const c=this.car,t=this.t,R=1.02,O=[1.28,-1.28];
    for(const r of this.rivals){const dx=r.x-c.x,dz=r.z-c.z;if(dx*dx+dz*dz>26)continue;const a=[Math.sin(c.yaw),Math.cos(c.yaw)],b=[Math.sin(r.yaw),Math.cos(r.yaw)];let deep=0,n=null,arm=0;for(const i of O)for(const j of O){const X=r.x+b[0]*j-c.x-a[0]*i,Z=r.z+b[1]*j-c.z-a[1]*i,d=Math.hypot(X,Z),q=2*R-d;if(q>deep){deep=q;n=[X/(d||1),Z/(d||1)];arm=i}}
      if(!n)continue;const tx=r.p.tx,tz=r.p.tz,rvx=tx*r.v-tz*(r.lv+r.kick),rvz=tz*r.v+tx*(r.lv+r.kick),sY=a[0],cY=a[1],pvx=sY*c.u-cY*c.v,pvz=cY*c.u+sY*c.v;c.x-=n[0]*deep*.5;c.z-=n[1]*deep*.5;const nl=-n[0]*tz+n[1]*tx,nt=n[0]*tx+n[1]*tz;r.lat+=nl*deep*.55;
      const vn=(pvx-rvx)*n[0]+(pvz-rvz)*n[1];if(vn<=0)continue;const J=vn*.62;c.impulse(-n[0]*J,-n[1]*J);c.r+=(n[0]*cY-n[1]*sY)*J*.045*Math.sign(arm);r.v=Math.max(0,r.v+nt*J*.9);r.kick=clamp(r.kick+nl*J*1.1,-7,7);r.yv+=clamp(nl*J*.20,-1.6,1.6)*(arm>0?-1:1);if(vn>1.2&&!(c.lastBump>this.time-.18)){c.lastBump=this.time;c.ev.push(['bump',vn,c.x+n[0]*1.1,c.z+n[1]*1.1])}}
    for(let i=0;i<this.rivals.length;i++)for(let j=i+1;j<this.rivals.length;j++){const a=this.rivals[i],b=this.rivals[j],g=Math.abs(t.delta(a.s,b.s)),l=b.lat-a.lat;if(g<4.5&&Math.abs(l)<2.0){const p=(2.0-Math.abs(l))*.12*Math.sign(l||1);a.lat-=p;b.lat+=p}}}
  record(dt){this.rt=(this.rt??0)+dt;if(this.mode=='trial'&&this.rt>=.1&&this.prog>=0&&this.rec.length<2600){this.rt=0;const c=this.car;this.rec.push([+c.x.toFixed(2),+c.y.toFixed(2),+c.z.toFixed(2),+c.yaw.toFixed(3),+this.lapT.toFixed(2)])}}
  ghostPose(){const g=this.ghost;if(!g||this.prog<0||this.state!='run')return null;const P=g.p,T=this.lapT;let a=0,b=P.length-1;if(b<2||T>P[b][4])return null;while(b-a>1){const m=(a+b)>>1;P[m][4]<=T?a=m:b=m}const A=P[a],B=P[b],f=clamp((T-A[4])/Math.max(B[4]-A[4],.01));return{x:lerp(A[0],B[0],f),y:lerp(A[1],B[1],f),z:lerp(A[2],B[2],f),yaw:A[3]+angDiff(B[3],A[3])*f}}
}
