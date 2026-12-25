// Sound models that run sample by sample: engines, traffic and tyre squeal. No Web Audio in here: the same code runs in the
// audio worklet, builds the loops for browsers without one, and is measured in tests/audio.test.mjs.
const TAU=Math.PI*2,sat=x=>x<-3?-1:x>3?1:x*(27+x*x)/(27+9*x*x);   // cheap tanh
/** The per-sample constants below were tuned at 48000 Hz; this gives the same smoothing at any other rate. */
export const per=(a,sr)=>1-Math.pow(1-a,48000/sr);
/** Small fast noise source, white in -1..1. */
export class Noise{constructor(s=1){this.s=(s*2654435761>>>0)||1}w(){let s=this.s;s^=s<<13;s^=s>>>17;s^=s<<5;this.s=s>>>0;return s*4.656612873e-10}u(){return this.w()*.5+.5}}
/** State variable filter, stable while its frequency moves. */
class Svf{constructor(sr){this.sr=sr;this.a=this.b=0;this.k=1;this.g=.1}set(f,q){this.g=Math.tan(Math.PI*Math.min(f,this.sr*.45)/this.sr);this.k=1/q;this.d=1/(1+this.g*(this.g+this.k))}
  lp(x){const{g,k,d}=this,h=(x-(g+k)*this.a-this.b)*d,p=g*h+this.a;this.a=g*h+p;const l=g*p+this.b;this.b=g*p+l;return l}
  bp(x){const{g,k,d}=this,h=(x-(g+k)*this.a-this.b)*d,p=g*h+this.a;this.a=g*h+p;const l=g*p+this.b;this.b=g*p+l;return p*k}}
// pressure in the exhaust port over one working cycle (720 degrees): sharp blow-down when the valve opens, then the piston pushes the rest out
const TN=1024,table=f=>{const t=new Float32Array(TN+2);let m=0;for(let i=0;i<TN;i++)m+=t[i]=f(i/TN);m/=TN;for(let i=0;i<TN;i++)t[i]-=m;t[TN]=t[0];t[TN+1]=t[1];return t},ss=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};
const LOADT=table(p=>ss(0,.016,p)*(Math.exp(-p/.030)*1.0+.34*Math.sin(Math.PI*Math.min(1,p/.33))*(p<.33?1:0))-.16*ss(.31,.35,p)*Math.exp(-Math.max(0,p-.33)/.05)),
  IDLET=table(p=>-.75*ss(0,.02,p)*Math.exp(-p/.035)+.62*ss(.03,.09,p)*Math.exp(-Math.max(0,p-.06)/.07)+.22*Math.sin(Math.PI*Math.min(1,p/.34))*(p<.34?1:0)),
  SUCK=table(p=>p<.36?-Math.pow(Math.sin(Math.PI*p/.36),1.6):.22*Math.sin((p-.36)*28)*Math.exp(-(p-.36)/.09));
/** Engine types. `cyl` lists [bank, position in the cycle]; the V10 fires unevenly, 82 and 62 degrees apart, which puts a growl (order 2.5) under the scream (order 5). */
export const ENGINES={
  v10:{cyl:[0,.2,.4,.6,.8].flatMap(p=>[[0,p],[1,p+.114]]),lim:8380,pipe:[.00196,.00213],tail:.0079,peak:[430,1180],lite:false},
  v8:{cyl:[0,.25,.5,.75].flatMap(p=>[[0,p],[1,p+.125]]),lim:8300,pipe:[.0023,.0024],tail:.0091,peak:[330,880],lite:true}};
/** Racing engine. Outputs: exhaust left and right bank, intake, gears and valves. */
export class Engine{
  constructor(sr,type='v10',seed=7){this.sr=sr;const E=this.E=ENGINES[type];this.n=new Noise(seed);this.C=E.cyl.length;this.ph=0;this.off=new Float32Array(E.cyl.map(c=>c[1]));this.bank=E.cyl.map(c=>c[0]);this.base=new Float32Array(this.C).map(()=>1+this.n.w()*.07);this.amp=new Float32Array(this.C).fill(.1);this.last=new Float32Array(this.C);this.fire=new Float32Array(this.C);
    this.rpm=950;this.rpm1=950;this.ld=0;this.wob=0;this.wob1=0;this.heat=0;this.lift=0;this.burst=0;this.cutT=0;this.cut=0;this.eps=0;
    this.D=2048;this.d=[0,1].map(()=>new Float32Array(this.D));this.dt=new Float32Array(this.D);this.i=0;this.L=E.pipe.map(s=>Math.round(s*sr));this.T=Math.round(E.tail*sr);this.lp=[0,0];this.lt=0;this.S=[[.00131,.00333],[.00143,.00307]].map(p=>p.map(t=>({b:new Float32Array(1024),m:1023,n:Math.min(1000,Math.round(t*sr))})));this.lq=[0,0];this.y1=[0,0];this.hp=[0,0];this.nl=[0,0];
    const f=()=>new Svf(sr);this.F=[f(),f()];this.P1=[f(),f()];this.P2=[f(),f()];this.I=[f(),f(),f()];this.I[0].set(205,2.2);this.I[1].set(440,2.6);this.I[2].set(910,2.0);this.In=f();this.Tk=f();this.Tk.set(5200,1.2);
    this.pops=Array.from({length:8},()=>({b:0,e:0,k:0,t:0,q:0,p:0,f:0}));this.pi=0;this.w1=this.w2=0;this.kn=per(.24,sr);this.kp=per(.42,sr);this.kq=per(.50,sr);this.kh=per(.0032,sr);this.kt=per(.30,sr);this.kx=per(.02,sr);this.ke=per(.004,sr);this.dd=.975*sr/48000;this.tick=0;this.x2=0;this.quiet=0}
  pop(b,a,q=1){const p=this.pops[this.pi++&7],r=this.n;p.b=b;p.e=a*.85;p.k=Math.exp(-1/((.0011+.0030*r.u())*q*this.sr));p.t=a*(.55+.35*r.u());p.q=Math.exp(-1/((.009+.010*r.u())*q*this.sr));p.p=0;p.f=TAU*(95+85*r.u())/this.sr}
  /** Header pipe with an open end. */
  run(x,b,w,g,nz,ld,j){const nn=this.nl[b]+=(w-this.nl[b])*this.kn;x+=nn*x*x*nz;x+=x*Math.abs(x)*.30*ld;const D=this.d[b],q=D[(j-this.L[b])&(this.D-1)];this.lp[b]+=(q-this.lp[b])*this.kp;D[j]=x+g*this.lp[b];let y=D[j];for(const a of this.S[b]){const i=j&a.m,v=a.b[(i-a.n)&a.m],u=y+v*.52;a.b[i]=u;y=v-u*.52}return y}   // silencer chambers smear the pulses
  /** What leaves the tail pipe: mostly changes of pressure, driven a little, through the silencer flap and the body. */
  out(y,mid,b,ga,gh){const z=y*.62+mid*.60,e=(z-this.y1[b])*this.dd+z*.1;this.y1[b]=z;let s=this.F[b].lp(sat(e*ga));s=this.lq[b]+=(s-this.lq[b])*this.kq;s+=this.P1[b].bp(s)*.9+this.P2[b].bp(s)*gh;this.hp[b]+=(s-this.hp[b])*this.kh;return(s-this.hp[b])*1.05}
  /** o: rpm, load 0..1 (boost up to 1.3), cut 0|1 while a gear changes, mesh = gear whine frequency in Hz. */
  process(L,R,In,Me,n,o){const{sr,C,off,amp,last,base,bank,D,dt,E,n:r,pops,F,P1,P2,I}=this,a1=1-Math.exp(-1/(.007*sr)),lite=E.lite,M=D-1,bl=n/sr;
    const load=o.load,was=this.ldT??0;this.ldT=load;const rN=Math.min(1.1,o.rpm/8400);
    // unburnt fuel collects under load and goes off in the hot exhaust when the throttle shuts
    this.heat+=((load>.5?Math.min(1,(rN-.35)*2):0)-this.heat)*(1-Math.exp(-bl/(load>.5?.55:.9)));if(load<.2&&was>=.2)this.lift=Math.max(0,this.heat);if(load>.35)this.lift=0;else this.lift*=Math.exp(-bl/.62);
    if(o.cut<.5&&this.cut>=.5&&load>.45){const a=.45+.45*rN;this.pop(0,a,1.3);this.pop(1,a*.8,1.3)}this.cut=o.cut;
    this.wob1+=(r.w()*.05-this.wob1)*Math.min(1,bl*9);this.wob+=(this.wob1-this.wob)*Math.min(1,bl*14);const wander=1+this.wob*(.10+.55*Math.max(0,1-o.rpm/2600));
    const fl=800+1300*rN+3300*Math.min(1,load)*(.25+.75*rN);for(let b=0;b<2;b++){F[b].set(fl,.75);P1[b].set(E.peak[0]*(b?1.06:1),1.5);P2[b].set(E.peak[1]*(b?1.05:1)*(.86+.2*rN),1.7)}if(!lite)this.In.set(1500+2600*rN,.8);
    const low=.42+.75*Math.max(0,1-o.rpm/4200);const mI=TAU*Math.min(o.mesh??0,5000)/sr;
    for(let i=0;i<n;i++){
      this.rpm1+=(o.rpm*wander-this.rpm1)*a1;this.rpm+=(this.rpm1-this.rpm)*a1;this.ld+=(load-this.ld)*a1*.55;const ld=Math.min(1,this.ld),rpm=this.rpm,ph=this.ph=(this.ph+rpm/120/sr)%1;
      // limiter: cylinders go quiet in short groups, about 17 times a second
      if(rpm>E.lim&&ld>.4&&this.cutT<=-.030)this.cutT=.028;this.cutT-=1/sr;const dead=o.cut>.5||this.cutT>0;
      let xa=0,xb=0,flow=0,su=0;
      for(let c=0;c<C;c++){let p=ph-off[c];if(p<0)p+=1;
        if(p<last[c]){const j=.05+.22*(1-ld);amp[c]=base[c]*(1+r.w()*j)*(dead?.16:low+(1-low)*Math.pow(ld,.75));
          if(this.lift>.06&&rpm>2300){if(this.burst<=0&&r.u()<this.lift*.10)this.burst=1+r.u()*4;if(this.burst>0){this.burst--;if(r.u()<.62){const u=r.u();this.pop(bank[c],this.lift*(.42+1.9*u*u*u))}}}
          if(dead&&this.cutT>0&&r.u()<.035)this.pop(bank[c],.25+.35*r.u())}
        last[c]=p;
        if(p<.52){const u=p*TN,k=u|0,f=u-k,q=(LOADT[k]+(LOADT[k+1]-LOADT[k])*f)*ld+(IDLET[k]+(IDLET[k+1]-IDLET[k])*f)*(1-ld)*.8;if(bank[c])xb+=q*amp[c];else xa+=q*amp[c]}
        if(!lite){let v=p-.5;if(v<0)v+=1;const u=v*TN,k=u|0;su+=SUCK[k]+(SUCK[k+1]-SUCK[k])*(u-k)}}
      for(let b=0;b<8;b++){const p=pops[b];if(p.t<1e-4)continue;const v=r.w()*p.e*1.7+Math.sin(p.p)*p.t;p.p+=p.f;p.e*=p.k;p.t*=p.q;if(p.b)xb+=v;else xa+=v}
      const w=r.w(),j=this.i=(this.i+1)&M;const g=-.58-.14*(1-ld),nz=.18+.42*ld;
      const ya=this.run(xa,0,w,g,nz,ld,j),yb=this.run(xb,1,-w,g,nz,ld,j),q=dt[(j-this.T)&M];this.lt+=(q-this.lt)*this.kt;const mid=(ya+yb)*.5-.42*this.lt;dt[j]=mid;const ga=1.5+.9*ld,gh=.28+.55*rN*ld;
      const oa=this.out(ya,mid,0,ga,gh),ob=this.out(yb,mid,1,ga,gh);if(lite){L[i]=R[i]=(oa+ob)*.62;continue}L[i]=oa*.78+ob*.42;R[i]=ob*.78+oa*.42;
      // intake roar: the cylinders pull on the plenum, which rings at a few fixed notes
      const dsu=su-this.x2;this.x2+=dsu*this.kx;const lo=.08+.92*Math.pow(ld,1.3),ex=(dsu*.34+w*Math.max(0,-su)*.055)*lo;In[i]=sat(this.In.lp(ex*.5+I[0].bp(ex)*1.4+I[1].bp(ex)*1.7+I[2].bp(ex)*(.8+1.1*rN)))*1.9;
      this.w1=(this.w1+mI)%TAU;this.w2=(this.w2+TAU*rpm/60*13/sr)%TAU;this.eps+=(r.w()-this.eps)*this.ke;const tk=this.Tk.bp(w*Math.max(0,su*su*.05-.12));Me[i]=((Math.sin(this.w1)+.35*Math.sin(this.w1*2+1))*(.55+.45*ld)*Math.min(1,(o.mesh??0)/500)+Math.sin(this.w2)*.45*rN)*(1+this.eps*5)*.09+tk*.5*(1-.5*rN)}}
}
/** Everyday engines: cylinders, idle and top speed, two resonances, diesel knock, exhaust tone. */
export const VEHICLES={moto:{c:1,p:.0032,r:[215,940],k:0,br:3600,g:1.15,sh:.05},car:{c:4,p:.0061,r:[118,380],k:.05,br:1500,g:.55,sh:.09},bus:{c:4,p:.0070,r:[96,310],k:.55,br:1900,g:.95,sh:.11},truck:{c:6,p:.0094,r:[74,255],k:.75,br:1700,g:1.15,sh:.12}};
export const VKINDS=['none','moto','car','bus','truck'];
/** One passing vehicle: a plain engine, then the delay of sound in air, which bends its pitch as it goes by. */
export class Traffic{
  constructor(sr,seed=3){this.sr=sr;this.n=new Noise(seed);this.ph=0;this.am=new Float32Array(6).fill(1);this.la=new Float32Array(6);this.m=1023;while(this.m<.0095*sr)this.m=this.m*2+1;this.d=new Float32Array(this.m+1);this.kp=per(.35,sr);this.kh=per(.004,sr);this.dd=.96*sr/48000;this.i=0;this.lp=0;this.y1=0;this.A=[new Svf(sr),new Svf(sr),new Svf(sr)];this.K=new Svf(sr);this.rpm=1200;this.g=0;this.hp=0;this.air=new Air(sr,.42);this.kind=0;this.kn=0}
  process(L,R,n,o){const{sr,n:r,d,A,am,la}=this;if(o.gain<1e-4&&this.g<1e-4){this.g=0;this.air.jump(o.dist);return false}
    if(o.kind!=this.kind){if(this.g>2e-4)o={...o,gain:0,kind:this.kind};else{this.kind=o.kind;this.air.jump(o.dist)}}const V=VEHICLES[VKINDS[this.kind]];if(!V){this.g=0;return false}
    const C=V.c,dl=Math.round(V.p*sr),a1=1-Math.exp(-1/(.05*sr)),ag=1-Math.exp(-1/(.03*sr)),ld=o.load;A[0].set(V.r[0],2.2);A[1].set(V.r[1],2);A[2].set(V.br*(.55+.45*ld),.7);this.K.set(2300,1.3);
    for(let i=0;i<n;i++){this.rpm+=(o.rpm-this.rpm)*a1;this.g+=(o.gain-this.g)*ag;const ph=this.ph=(this.ph+this.rpm/120/sr)%1;let x=0,kn=0;
      for(let c=0;c<C;c++){let p=ph-c/C;if(p<0)p+=1;if(p<la[c])am[c]=1+r.w()*(C==1?.20:.12);la[c]=p;if(p<.5){const q=ss2(p/(V.sh*.25))*Math.exp(-p/V.sh)*am[c];x+=q}if(V.k&&p<.06)kn+=Math.exp(-p/.012)*am[c]}
      const w=r.w();x=x*(.45+.75*ld)*(1+w*.16)+w*.02;const j=this.i=(this.i+1)&this.m,q=d[(j-dl)&this.m];this.lp+=(q-this.lp)*this.kp;const y=x-.60*this.lp;d[j]=y;const e=(y-this.y1)*this.dd+y*.04;this.y1=y;this.hp+=(e-this.hp)*this.kh;let s=sat((e-this.hp)*1.5);
      s=A[2].lp(s*.55+A[0].bp(s)*1.5+A[1].bp(s)*1.1);if(V.k)s+=this.K.bp(w*kn)*V.k*(.35+.3*ld);this.air.put(s*V.g*this.g*.55);this.air.get(L,R,i,o.dist,o.pan)}return true}
}
const ss2=x=>x>=1?1:x*x*(3-2*x);
/** Sound path from a moving source: a delay that follows the distance, stereo place and air loss. */
export class Air{
  constructor(sr,max=.42){this.sr=sr;let n=1;while(n<max*sr+64)n*=2;this.n=n;this.b=new Float32Array(n);this.i=0;this.t=null;this.t1=0;this.k=1-Math.exp(-1/(.030*sr));this.kl=per(.001,sr);this.pl=0;this.lp=0;this.at=-1;this.ka=.75}
  jump(d){this.t=this.t1=Math.min(d/343*this.sr,this.n-32)}
  put(x){this.b[this.i=(this.i+1)&(this.n-1)]=x}
  get(L,R,i,dist,pan){const{sr,n,b,k}=this,w=Math.min(dist/343*sr,n-32);if(this.t==null||Math.abs(w-this.t1)>sr*.05)this.t=this.t1=w;if(dist!==this.at){this.at=dist;this.ka=per(.75-.45*Math.min(1,dist/60),sr)}   // a jump of 17 m is another vehicle
    this.t1+=(w-this.t1)*k;this.t+=(this.t1-this.t)*k;this.pl+=(pan-this.pl)*this.kl;const p=this.i-this.t+n*2,a=Math.floor(p),f=p-a,m=n-1;const v=b[a&m]+(b[(a+1)&m]-b[a&m])*f;this.lp+=(v-this.lp)*this.ka;const s=this.lp,q=this.pl*.5+.5;L[i]+=s*Math.sqrt(1-q*.92);R[i]+=s*Math.sqrt(.08+q*.92)}
}
/** Tyre squeal: four contact patches that stick and slip. Each has its own wandering note, so together they howl instead of beep. */
export class Squeal{
  constructor(sr,seed=11){this.sr=sr;this.n=new Noise(seed);this.T=[[742,-.75],[815,.7],[968,-.35],[1124,.4]].map(([f,p],i)=>({f,p,ph:this.n.u(),a:0,s:0,j:0,j1:0,m:1,m1:1,F:new Svf(sr),G:new Svf(sr),i}));this.hl=this.hr=0;this.kh=per(.045,sr);this.on=0}
  /** front, rear: 0..1 how far past the grip limit each axle is; spin 0..1 wheelspin or locked wheels; v speed in m/s. */
  process(L,R,n,o){const{sr,T,n:r}=this,bl=n/sr;let any=0;const kj=1-Math.exp(-bl*TAU*26),ks=1-Math.exp(-bl*TAU*3.2);
    for(const t of T){const s=Math.max(t.i<2?o.rear:o.front,o.spin*(t.i<2?.9:.2)),x=ss(.10+.10*t.i%.17,.95,s);t.w=x;any=Math.max(any,x,t.a);t.j1+=(r.w()*1.6-t.j1)*ks;t.j+=(r.w()-t.j)*kj;t.m1+=(1+r.w()*2.6-t.m1)*(1-Math.exp(-bl*TAU*9));t.fq=t.f*(1+.17*(s-.4)+.10*t.j1+.05*t.j-.16*o.spin)*(.94+.0016*Math.min(o.v,60));t.F.set(t.fq*1.02,1.5);t.G.set(2350+t.i*330,1.6)}
    if(any<1e-3){this.on=0;return false}this.on=1;const ka=1-Math.exp(-1/(.028*sr)),km=1-Math.exp(-1/(.010*sr));
    for(let i=0;i<n;i++){let l=0,q=0;for(let k=0;k<4;k++){const t=T[k],w=r.w();t.a+=(t.w-t.a)*ka;t.m+=(Math.max(.12,t.m1)-t.m)*km;if(t.a<1e-4)continue;t.ph+=t.fq*(1+w*.10)/sr;if(t.ph>=1)t.ph-=1;
        // stick: the rubber winds up slowly; slip: it lets go fast
        const p=t.ph,st=p<.74?p/.74*2-1:1-(p-.74)/.26*2,rub=w*(.18+.42*(p>.70?1:.25))*(.7+.5*(1-t.a));const e=(st*.62+rub)*t.a*t.m;const y=sat(t.F.bp(e)*1.7+t.G.bp(e)*.75+e*.10);l+=y*(1-t.p)*.5;q+=y*(1+t.p)*.5}
      this.hl+=(l-this.hl)*this.kh;this.hr+=(q-this.hr)*this.kh;L[i]+=(l-this.hl)*.42;R[i]+=(q-this.hr)*.42}return true}
}
