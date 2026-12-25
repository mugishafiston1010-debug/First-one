// Race logic: rivals with a character, collisions, slipstream, laps, positions, event rules and the ghost lap. No rendering here, so it can be tested headless.
import {clamp,lerp,sstep,damp,wrap,rng,angDiff} from './core-math.js';
import {Car} from './physics.js';import {weave,pilot,assist} from './pilot.js';import {Traffic} from './traffic.js';import {Score} from './score.js';import {MODES} from './events.js';
/** str and cor: pace on straights and in bends. attack, block: how often they lunge or close the door. err: mistakes, more under pressure. wet: pace in the rain. */
export const CAST={
  Mugabo:{trait:'Fast on the straights',str:1.035,cor:.965,attack:.5,block:.3,err:.35,wet:.97,say:{start:'The long straights are mine.',pass:'See you at the top!',passed:'Wait for the next straight.',err:'Too fast, too fast!',lose:'You found the pace. Well driven.'}},
  Ingabire:{trait:'Clean and steady',str:1,cor:1,attack:.25,block:0,err:.08,wet:1,say:{start:'Drive clean, everyone.',pass:'Excuse me, coming through.',passed:'Nicely done.',err:'That was not like me.',lose:'Fair and square. Congratulations.'}},
  Keza:{trait:'Brakes very late',str:.995,cor:1.01,attack:.95,block:.3,err:.75,wet:.98,say:{start:'Last one to brake wins!',pass:'You brake too early!',passed:'I am coming back.',err:'Braked too late. Worth it!',lose:'Next time I brake even later.'}},
  Ishimwe:{trait:'Hard to pass',str:1,cor:.995,attack:.3,block:1,err:.3,wet:.99,say:{start:'Nobody gets past me.',pass:'This road is closed now.',passed:'How did you find that gap?',err:'A small mistake!',lose:'You got past me. Respect.'}},
  Uwase:{trait:'Quick in the rain',str:.99,cor:1,attack:.45,block:.2,err:.2,wet:1.06,say:{start:'I hope it rains.',pass:'Smooth is fast.',passed:'Enjoy it while it lasts.',err:'Slippery there!',lose:'Smooth driving. I liked that.'}},
  Kagoma:{trait:'The eagle of the lake road',boss:true,str:1.01,cor:1.005,attack:.8,block:.6,err:.45,wet:1.0,say:{start:'The eagle sees every bend.',pass:'Too low, too slow.',passed:'Good. Now stay there.',err:'The wind moved!',lose:'The lake road is yours. For now.'}},
  Inkuba:{trait:'The thunder of Kigali',boss:true,str:1.03,cor:1.0,attack:1,block:.7,err:.5,wet:1.03,say:{start:'You hear thunder? That is me.',pass:'Thunder always comes back.',passed:'The storm is not over.',err:'Even thunder misses.',lose:'Kigali has a new champion. Komera!'}}};
export const DRIVERS=['Mugabo','Ingabire','Keza','Ishimwe','Uwase'];
export const LEVELS={easy:[.80,.86],normal:[.87,.94],hard:[.94,1.01]};
const KNOCK=3.4; // m/s across the contact that counts as a hard knock
class Rival{
  constructor(t,i,skill,name=DRIVERS[i%5],seed=0){this.t=t;this.i=i;this.skill=skill;this.name=name;this.c=CAST[name];this.p={};this.wheelA=[0,0,0,0];this.r=rng(i*911+5+seed*131);this.hw=.98;this.hl=2.28;this.ew=1;this.el=2.3;this.o={}}
  grid(k){this.s=this.t.wrapS(-6.4-9*k);this.prog=-6.4-9*k;this.lat=k%2?2.6:-2.6;Object.assign(this,{v:0,lv:0,off:false,out:0,acc:0,yo:0,yv:0,pitch:0,roll:0,steer:0,brakeL:1,wob:this.r()*9,go:.12+this.r()*.28,done:0,kick:0,keep:this.lat,boost:.6,boosting:false,oops:0,ow:0,cool:4,press:0,blockT:0,blockC:0,dive:0,diveC:3,v2:0});this.pose()}
  pose(){const p=this.t.pose(this.s,this.lat,this.p);this.x=p.x;this.z=p.z;this.gy=p.y;this.y=p.y;this.yaw=p.yaw-Math.atan2(this.lv,Math.max(this.v,5))+this.yo;this.gp=-Math.atan(p.grade);this.gr=p.bank;this.bank=p.bank}
  step(dt,R,player,o){const t=this.t,v=this.v,C=this.c;let mist=0;
    if(o.live&&(this.go-=dt)<=0){const gap=player?this.prog-player.prog:0,late=player&&R.dist?sstep(.80,.95,player.prog/R.dist):0;
      // stays within reach: eases off far in front, pushes when far behind, but a lead near the end is yours to keep
      let pace=this.skill*(1+clamp(-gap/900,-.055*(1-late*.5),.07*(1-late*.8))*(o.band??1))*Math.sqrt(1-.20*o.wet)*(o.wet>.4?C.wet:1)*(this.done?.8:1);pace*=1+.012*Math.sin(this.prog*.004+this.wob);
      const v0=Math.min(t.val(t.speed,this.s+v*.06),t.val(t.speed,this.s+v*.22));let tv=v0*pace*lerp(C.cor,C.str,sstep(42,62,v0)),want=t.val(t.line,this.s+v*.55)*.93;if(R.traffic)want=Math.max(want,-1.3); // do not cut blind left-hand bends when somebody may come the other way
      const look=2.1;
      this.cool-=dt;this.blockC-=dt;this.diveC-=dt;
      // under pressure from close behind, a mistake becomes likely
      const near=player&&!this.out&&gap>4&&gap<20&&player.v2>12;this.press=clamp(this.press+(near?dt/5.5:-dt/5));
      const ahead=t.val(t.speed,this.s+v*1.1);if(this.oops<=0&&this.cool<=0&&!this.done&&ahead<v*.86&&v>22){this.cool=3.2;if(this.r()<C.err*(.09+.75*this.press*this.press)){this.oops=1.5+this.r()*.5;this.ow=Math.sign(t.val(t.k,this.s+v*1.0))||1;if(player&&Math.abs(gap)<70)R.ev.push(['oops',this.name,this.press>.55&&gap>0]);if(this.press>.55&&gap>0&&gap<30)R.score?.add('force',150);this.press=0}}
      if(this.oops>0){this.oops-=dt;tv*=.80;want-=this.ow*2.9;mist=1}
      else if(!this.done&&player){
        if(gap>5.5&&gap<26&&player.v2>v+.4&&this.blockC<=0&&C.block>0&&v0>38){this.blockC=5.5;if(this.r()<C.block){this.blockT=1.9;this.bl=clamp(player.lat,-3.6,3.6);if(this.r()<.35)R.talk(this,'block')}}
        if(this.blockT>0){this.blockT-=dt;want=this.bl}
        if(gap<-5&&gap>-24&&this.diveC<=0){this.diveC=5;if(this.r()<C.attack)this.dive=2.6}
        if(this.dive>0){this.dive-=dt;tv*=1.035;want=player.lat>0?-2.9:2.9}}
      // a tow from the car in front, and a push of boost on the straights when somebody is close
      let tow=0;for(const c of R.racers)if(c!==this){const g=t.delta(c.s,this.s);if(g>4&&g<30&&Math.abs(c.lat-this.lat)<1.8)tow=1}
      this.boosting=this.boost>.05&&!mist&&tv>v+(this.boosting?2:7)&&v>28&&(this.dive>0||tow>0||(player&&gap<0&&gap>-60))&&!this.done;this.boost=clamp(this.boost+(this.boosting?-dt*.24:dt*.035));if(tow)tv*=1.012;
      const me=this;weave(t,me,clamp(want,-t.half+1.1,t.half-1.1),R.obs,{look,lv:Math.min(1+v*.075,5.4),keep:this.keep,margin:.38},this.o);this.keep=damp(this.keep,this.o.lat,5,dt);want=this.o.lat;tv=Math.min(tv,Math.max(this.o.v,0));
      if(this.out){tv=0;want=(this.lat>0?1:-1)*(t.limit-1.0)}
      const mx=clamp(410/Math.max(v,18)-v*v*.0006+(this.boosting?3.4:0)+tow*.5,.3,8.6)-9.81*this.p.grade;const a=clamp((tv-v)*2.6,-11.5,Math.max(mx,.4));this.acc=damp(this.acc,a,9,dt);this.v=Math.max(0,v+a*dt);
      const lt=clamp((want-this.lat)*1.5,-1,1)*Math.min(1+v*.075,5.4);this.lv=damp(this.lv,v<.5?0:lt,4.2,dt)}else{this.v=0;this.acc=0}
    this.lat+=this.lv*dt+this.kick*dt;this.kick*=Math.exp(-3*dt);const L=t.limit-1.0;if(Math.abs(this.lat)>L){this.lat=clamp(this.lat,-L,L);this.kick*=-.3;this.v*=1-dt}
    this.yv+=(-this.yo*30-this.yv*7)*dt;this.yo+=this.yv*dt;const ds=this.v*dt/(1-clamp(t.val(t.k,this.s)*this.lat,-.3,.3));this.prog+=ds;this.s=t.wrapS(this.s+ds);this.pose(); // distance along the centre line, so the order on the display is the order on the road
    
    const ay=this.v*this.v*t.val(t.lk,this.s);this.ay=damp(this.ay??0,ay,6,dt);this.pitch=this.gp-this.acc*.0036;this.roll=this.gr-this.ay*.0040;this.steer=clamp(t.val(t.lk,this.s+4)*3.1+this.lv*.02,-.5,.5);this.brakeL=damp(this.brakeL,this.acc<-2?1:0,16,dt);for(let i=0;i<4;i++)this.wheelA[i]+=this.v/.384*dt;this.v2=this.v;this.lock=mist&&this.acc<-3?1:0}
}
export class Race{
  /** mode, level or skill [slowest, fastest], laps, wet, ghost, traffic (vehicles near the player), onc (oncoming share), field (names), tune (car upgrades), assist, seed, opt (event settings), limited (a trial that ends). */
  constructor(track,{mode='race',level='normal',laps=2,wet=0,ghost=null,traffic=null,onc=null,field=null,skill=null,tune=null,assist=false,seed=1,opt={},limited=false,turn=null}={}){const M=this.M=MODES[mode];Object.assign(this,{t:track,mode,laps,wet,level,assist,seed,limited,turn,wet0:wet,turnK:0});this.car=new Car(track,tune);this.rivals=[];this.ev=[];this.time=0;this.state='grid';this.count=3.6;this.lapT=0;this.best=null;this.lapsDone=[];this.top=0;this.rec=[];this.ghost=ghost;this.order=[];this.dist=laps*track.length;this.outs=0;this.hits=0;this.passes=0;this.said=0;this.rr=rng(seed*37+3);this.crew=mode=='race'||mode=='elim'||mode=='duel';
    const[a,b]=skill??LEVELS[level],F=field??DRIVERS.slice(0,M.rivals);if(M.rivals)F.forEach((n,i)=>{const r=new Rival(track,i,lerp(b,a,F.length>1?i/(F.length-1):0),n,seed-1);r.grid(i);this.rivals.push(r)});
    const k=this.rivals.length;this.car.reset(-6.4-9*k,k?(k%2?2.6:-2.6):0);this.prog=-6.4-9*k;this.lastS=this.car.s;this.car.name='You';this.pos=k+1;this.wrong=0;this.stuck=0;this.auto=false;
    this.me={me:true,s:this.car.s,lat:this.car.lat,lv:0,v:0,v2:0,hw:.98,hl:2.28,ew:1,el:2.3,prog:this.prog};this.racers=[this.me,...this.rivals];const n=traffic??M.traffic??0;this.traffic=n?new Traffic(track,{n,seed,onc:onc??M.onc??.4}):null;this.obs=this.traffic?[...this.racers,...this.traffic.list]:this.racers;this.score=new Score(this);M.init?.(this,opt);this.rank()}
  get lap(){return clamp(Math.floor(this.prog/this.t.length)+1,1,this.laps)}
  /** Positions: finished cars by time, then distance covered, then the eliminated in reverse order. */
  rank(){const L=[{me:true,name:'You',prog:this.fin&&this.home?1e7-this.fin:this.failed=='out'?-1e5+this.outs*100+50:this.prog,t:this.home?this.fin:0,out:this.failed=='out'},...this.rivals.map(r=>({name:r.name,prog:r.out?-1e5+r.out*100:r.done?1e7-r.done:r.prog,t:r.done,r,out:!!r.out}))].sort((a,b)=>b.prog-a.prog);this.order=L;this.pos=L.findIndex(e=>e.me)+1}
  respawn(){const c=this.car,s=c.s,b=c.boost,ln=this.traffic?3.0:clamp(c.lat,-3,3);let lat=ln;for(const o of this.obs)if(o!==this.me&&Math.abs(this.t.delta(o.s,s))<9&&Math.abs(o.lat-lat)<2.4)lat=lat>0?lat-4:lat+4;c.reset(s,clamp(lat,-4.6,4.6));c.boost=b;c.u=6;this.lastS=c.s;this.score.clear();this.ev.push(['respawn'])}
  /** A short remark from a rival, not too often. */
  talk(r,k){if(this.time-this.said<9&&k!='lose'&&k!='start')return;const s=k=='block'?'Not this side!':r.c.say[k];if(!s)return;this.said=this.time;this.ev.push(['say',r.name,s])}
  /** Rush hour: seconds granted for the stretch up to gate i, from the pace the road allows. */
  need(i){const g=this.gates[i],a=i?this.gates[i-1].s:0;let T=0;for(let s=a;s<g.s;s+=9)T+=9/this.t.val(this.t.speed,s);g.time=Math.round(T*1.18*this.pace+1.5)}
  hitGate(g){const add=g.end?0:this.gates[this.gate+1].time;this.left+=add;this.ev.push(['gate',g.name,add,this.gate+1,this.gates.length])}
  end(why){if(this.state!='run')return;this.fin=this.time;this.state='done';this.auto=true;this.home=why=='home';this.failed=this.home?null:why;this.score.bank();this.rank();this.place=this.pos;const w=this.order[0];const next=this.order.find(e=>!e.me);
    if(this.home&&this.pos==1&&next?.r&&this.crew)this.talk(next.r,'lose');this.ev.push(['finish',this.pos,this.home])}
  /** Everything the goals look at. */
  stats(){const o=this._st??={},S=this.score,alive=this.order.filter(e=>!e.out);o.home=!!this.home;o.out=this.failed=='out';o.place=this.place??this.pos;o.time=this.fin??this.time;o.best=this.best;o.score=S.total;o.near=S.near;o.drift=Math.round(S.driftPts);o.chain=S.bestMult;o.hits=this.hits;o.left=this.left??0;o.gate=this.gate!=null?this.gate+(this.home?1:0):0;o.rounds=this.outs;o.top=this.top;o.passes=this.passes;
    let m=1e9;for(const r of this.rivals)if(!r.out)m=Math.min(m,r.done?r.done-(this.fin??0):this.fin?(this.dist-r.prog)/Math.max(r.v,20):0);o.margin=this.mode=='elim'?0:m;return o}
  step(dt,input){const c=this.car,t=this.t;
    // a throttle press as the lights go out is worth a flying start
    const press=(input.throttle>.12||input.boost)&&!this.held;this.held=input.throttle>.12||input.boost;if(this.state=='grid'&&press&&!this.jump)this.jump=this.count;
    if(this.state=='grid'){const p=Math.ceil(this.count);this.count-=dt;const q=Math.ceil(this.count);if(q!=p&&q>=0&&q<=3)this.ev.push(['count',q]);if(this.count<=0){this.state='run';this.ev.push(['go']);this.launch(this.jump);if(this.rivals.length)this.talk(this.rivals[this.rr()*this.rivals.length|0],'start')}}
    else if(press&&this.jump==null&&this.time<.45)this.launch(-this.time);
    const live=this.state!='grid';let inp=input;if(!live)inp={throttle:0,brake:1,steer:input.steer*.5,hand:true,boost:false};else if(this.auto)inp=pilot(this,{pace:.72,look:2.6});
    else if(this.assist){const b=input.brake;const i=this._in??={};Object.assign(i,input);inp=assist(c,t,i,this.wet);i.assisted=i.brake>b+.05}
    this.draftOf(dt);c.brk=inp.brake;if(!live){c.rpm=damp(c.rpm,950+input.throttle*6200+(input.throttle>.1?Math.sin((this.rt2=(this.rt2??0)+dt)*30)*220:0),6,dt);const keep=c.rpm;c.step(dt,inp,this.wet);c.rpm=keep;c.u*=.5}else c.step(dt,inp,this.wet);c.v2=c.u;
    const M=this.me,rel=angDiff(c.yaw,Math.atan2(c.q.tx,c.q.tz)),cs=Math.abs(Math.cos(rel)),sn=Math.abs(Math.sin(rel));M.lv=damp(M.lv,(c.lat-M.lat)/dt,12,dt);M.s=c.s;M.lat=c.lat;M.v=c.u;M.v2=c.u*Math.cos(rel)+c.v*Math.sin(rel);M.prog=this.prog;M.ew=cs*.98+sn*2.28;M.el=cs*2.28+sn*.98;
    for(const r of this.rivals)r.step(dt,this,this.crew?M:null,{live,wet:this.wet,band:this.level=='hard'?.6:1});this.traffic?.step(dt,this);this.bumps();this.knock();
    for(const e of c.ev)if((e[0]=='hit'||e[0]=='bump')&&e[1]>KNOCK&&this.state=='run'&&!(this.time-this.hitT<1.2)){this.hitT=this.time;this.hits++;this.score.crash()}
    const d=t.delta(c.s,this.lastS);this.lastS=c.s;const lp=Math.floor(this.prog/t.length);this.prog+=d;
    if(live){if(this.state=='run'){this.time+=dt;this.lapT+=dt;this.top=Math.max(this.top,c.kmh);this.record(dt);this.score.step(dt,inp)}
      const np=Math.floor(this.prog/t.length);if(np>lp&&this.state=='run'&&np>=0){if(np==0){this.lapT=0;this.rec=[]}else if(np>this.lapsDone.length){const T=this.lapT;this.lapsDone.push(T);const pb=this.best==null||T<this.best;if(pb)this.best=T;const nr=this.mode=='trial'&&(!this.ghost||T<this.ghost.t);if(nr)this.ghost={t:T,p:this.rec};this.ev.push(['lap',T,pb,nr]);this.rec=[];this.lapT=0;if(np>=this.laps&&(this.mode=='race'||this.mode=='duel'||this.mode=='trial'&&this.limited)){this.home=true;this.end('home')}}}
      this.M.step?.(this,dt);
      if(this.turn){const f=this.mode=='elim'?this.time/(this.every*5+8):this.prog/this.dist;this.turnK=Math.max(this.turnK,sstep(.34,.62,f));if(this.turn=='storm')this.wet=Math.max(this.wet0,this.turnK)} // the weather changes on the way
      for(const r of this.rivals)if(!r.done&&!r.out&&r.prog>=this.dist&&this.mode!='elim')r.done=this.time;if(this.state=='done')this.time+=dt;
      const dir=Math.sin(c.yaw)*c.q.tx+Math.cos(c.yaw)*c.q.tz;this.wrong=dir<-.3&&c.u>3?this.wrong+dt:0;this.stuck=c.speed<1.5&&input.throttle>.5?this.stuck+dt:0;
      if(this.state=='run'&&this.auto===false&&this.stuck>2.2){this.stuck=0;this.respawn()}}
    if(this.traffic){M.s=c.s;M.lat=c.lat;this.traffic.settle(this.racers,dt)}
    const was=this.pos;if(this.state=='run'&&live)this.changes(dt);this.rank()}
  launch(j){if(j==null)return;if(j<=.42&&j>=-.10){this.car.launch=1.25;this.score.add('launch',150)}else if(j<=.85&&j>-.45){this.car.launch=.6;this.score.add('start',60)}}
  /** Overtakes count once a pass has held for a moment. */
  changes(dt){if(this.time<3)return;for(const r of this.rivals){if(r.out||r.done)continue;const g=this.prog-r.prog,s=Math.abs(g)>5?Math.sign(g):r.side??Math.sign(g);if(r.side==null){r.side=s;continue}if(s!=r.side){r.sT=(r.sT??0)+dt;if(r.sT>.35){r.side=s;r.sT=0;if(s>0){if(!(this.time-(r.pT??-99)<12)){this.passes++;this.score.add('pass',160,r.name);r.pT=this.time}else this.ev.push(['took',r.name]);if(this.rr()<.6)this.talk(r,'passed')}else{this.ev.push(['passedby',r.name]);if(this.rr()<.7)this.talk(r,'pass')}}}else r.sT=0}}
  draftOf(dt){let d=0;const c=this.car;for(const r of this.obs){if(r===this.me||r.v2<14||r.kind=='moto'||r.kind=='bike')continue;const g=this.t.delta(r.s,c.s);if(g>4&&g<34&&Math.abs(r.lat-c.lat)<1.9)d=Math.max(d,1-(g-4)/30)}c.draft=damp(c.draft,c.u>22?d:0,4,dt)}
  bumps(){const c=this.car,t=this.t,R=1.02,O=[1.28,-1.28];
    for(const r of this.rivals){if(r.off)continue;const dx=r.x-c.x,dz=r.z-c.z;if(dx*dx+dz*dz>26)continue;const a=[Math.sin(c.yaw),Math.cos(c.yaw)],b=[Math.sin(r.yaw),Math.cos(r.yaw)];let deep=0,n=null,arm=0;for(const i of O)for(const j of O){const X=r.x+b[0]*j-c.x-a[0]*i,Z=r.z+b[1]*j-c.z-a[1]*i,d=Math.hypot(X,Z),q=2*R-d;if(q>deep){deep=q;n=[X/(d||1),Z/(d||1)];arm=i}}
      if(!n)continue;const tx=r.p.tx,tz=r.p.tz,rvx=tx*r.v-tz*(r.lv+r.kick),rvz=tz*r.v+tx*(r.lv+r.kick),sY=a[0],cY=a[1],pvx=sY*c.u-cY*c.v,pvz=cY*c.u+sY*c.v;c.x-=n[0]*deep*.5;c.z-=n[1]*deep*.5;const nl=-n[0]*tz+n[1]*tx,nt=n[0]*tx+n[1]*tz;r.lat+=nl*deep*.55;
      const vn=(pvx-rvx)*n[0]+(pvz-rvz)*n[1];if(vn<=0)continue;const J=vn*.62;c.impulse(-n[0]*J,-n[1]*J);c.r+=(n[0]*cY-n[1]*sY)*J*.045*Math.sign(arm);r.v=Math.max(0,r.v+nt*J*.9);r.kick=clamp(r.kick+nl*J*1.1,-7,7);r.yv+=clamp(nl*J*.20,-1.6,1.6)*(arm>0?-1:1);if(vn>1.2&&!(c.lastBump>this.time-.18)){c.lastBump=this.time;c.ev.push(['bump',vn,c.x+n[0]*1.1,c.z+n[1]*1.1])}}
    for(let i=0;i<this.rivals.length;i++)for(let j=i+1;j<this.rivals.length;j++){const a=this.rivals[i],b=this.rivals[j],g=Math.abs(t.delta(a.s,b.s)),l=b.lat-a.lat;if(g<4.5&&Math.abs(l)<2.0){const p=(2.0-Math.abs(l))*.12*Math.sign(l||1);a.lat-=p;b.lat+=p}}}
  /** Cars, buses and trucks are solid. A knock costs speed and pushes the car off line, never a dead stop, and the other driver pulls over. */
  knock(){const L=this.traffic?.list;if(!L)return;const c=this.car,t=this.t,sY=Math.sin(c.yaw),cY=Math.cos(c.yaw);
    for(const o of L){if(o.kind=='moto'||o.kind=='bike')continue;const dx=o.x-c.x,dz=o.z-c.z;if(dx*dx+dz*dz<(o.hl+2.6)**2){const a=Math.sin(o.yaw),b=Math.cos(o.yaw),rr=o.hw,n=Math.max(2,Math.ceil(o.hl/rr)),st=(2*o.hl-2*rr)/(n-1);let deep=0,nx=0,nz=0,arm=0;for(const i of[1.28,-1.28])for(let j=0;j<n;j++){const w=-o.hl+rr+st*j,X=o.x+a*w-c.x-sY*i,Z=o.z+b*w-c.z-cY*i,d=Math.hypot(X,Z),q=1.0+rr-d;if(q>deep){deep=q;nx=X/(d||1);nz=Z/(d||1);arm=i}}
        if(deep>0){const P=t.pose(o.s,o.lat,this._kp??={}),side=Math.sign(c.lat-o.lat)||-o.dir;c.x-=nx*deep;c.z-=nz*deep;const ovx=P.tx*o.v2-P.tz*o.lv,ovz=P.tz*o.v2+P.tx*o.lv,pvx=sY*c.u-cY*c.v,pvz=cY*c.u+sY*c.v,vn=(pvx-ovx)*nx+(pvz-ovz)*nz;
          if(vn>0){const nt=Math.abs(nx*P.tx+nz*P.tz),J=Math.min(vn*(1.12-.30*nt),nt>.6?Math.max(0,(pvx*nx+pvz*nz)*.72+2):1e9);c.impulse(-nx*J,-nz*J);const sl=Math.min(4.2,1+vn*.10)*(nt>.5?1:.4)*side;c.impulse(-P.tz*sl,P.tx*sl);c.r=clamp(c.r+(nx*cY-nz*sY)*Math.min(J,14)*.04*Math.sign(arm),-1.1,1.1);{const vx=sY*c.u-cY*c.v,vz=cY*c.u+sY*c.v,l=-vx*P.tz+vz*P.tx,x=clamp(l,-4.2,4.2)-l;c.impulse(-P.tz*x,P.tx*x)}o.v=Math.max(0,o.v-Math.min(vn*.25,6)*(nt>.5?1:.2));o.kn=clamp(vn*.05,0,.8);if(vn>1.5)o.hit=Math.max(o.hit,3.2);if(vn>1.2&&!(c.lastBump>this.time-.18)){c.lastBump=this.time;c.ev.push(['bump',Math.min(vn,24),c.x+nx*1.1,c.z+nz*1.1])}}}}
      for(const r of this.rivals){const g=Math.abs(t.delta(r.s,o.s)),e=r.lat-o.lat,w=r.hw+o.hw;if(g<r.hl+o.hl&&Math.abs(e)<w){const p=(w-Math.abs(e))*(Math.sign(e)||-o.dir);r.lat+=p*.5;if(Math.abs(p)>.5)r.v=Math.max(Math.max(0,o.v2),r.v*.97)}}}}
  record(dt){this.rt=(this.rt??0)+dt;if(this.mode=='trial'&&this.rt>=.1&&this.prog>=0&&this.rec.length<2600){this.rt=0;const c=this.car;this.rec.push([+c.x.toFixed(2),+c.y.toFixed(2),+c.z.toFixed(2),+c.yaw.toFixed(3),+this.lapT.toFixed(2)])}}
  ghostPose(){const g=this.ghost;if(!g||this.prog<0||this.state!='run')return null;const P=g.p,T=this.lapT;let a=0,b=P.length-1;if(b<2||T>P[b][4])return null;while(b-a>1){const m=(a+b)>>1;P[m][4]<=T?a=m:b=m}const A=P[a],B=P[b],f=clamp((T-A[4])/Math.max(B[4]-A[4],.01));return{x:lerp(A[0],B[0],f),y:lerp(A[1],B[1],f),z:lerp(A[2],B[2],f),yaw:A[3]+angDiff(B[3],A[3])*f}}
}
