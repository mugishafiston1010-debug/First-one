// The circuit as data: centre line, banking, racing line, speed profile, and ground queries for the physics.
import {clamp,lerp,sstep,wrap} from './core-math.js';
export class Track{
  constructor(j,height){ // height: {data:Float32Array(n*n*4), n, size}
    const P=j.p,N=this.N=P.length;this.length=j.length;this.ds=j.length/N;this.half=j.half;this.edge=j.half+3.4;this.limit=j.half+2.75;this.bridge=j.bridge;this.houses=j.houses;this.sea=j.sea??null;this.kinds=j.kinds??null;this.names=j.names??null;this.city=j.kinds?j:null;this.h=height;
    const F=()=>new Float32Array(N+1);const x=this.x=F(),y=this.y=F(),z=this.z=F(),b=this.bank=F(),tx=this.tx=F(),tz=this.tz=F(),k=this.k=F(),g=this.grade=F();
    for(let i=0;i<=N;i++){const p=P[i%N];x[i]=p[0];y[i]=p[1];z[i]=p[2];b[i]=p[3]}
    for(let i=0;i<N;i++){const a=wrap(i-1,N),c=(i+1)%N;let dx=x[c]-x[a],dz=z[c]-z[a];const l=Math.hypot(dx,dz);tx[i]=dx/l;tz[i]=dz/l;g[i]=(y[c]-y[a])/l}
    for(let i=0;i<N;i++){const a=wrap(i-2,N),c=(i+2)%N;k[i]=(tx[a]*tz[c]-tz[a]*tx[c])/(4*this.ds)}   // + = right-hand bend
    for(const A of[tx,tz,k,g])A[N]=A[0];
    this.racingLine()}
  racingLine(){ // relax the line inside the road, then limit speed by grip, braking and power
    const N=this.N,L=this.line=new Float32Array(N+1),w=this.half-1.55,px=new Float64Array(N),pz=new Float64Array(N);
    for(let it=0;it<900;it++){const st=it<300?6:it<600?3:1;for(let i=0;i<N;i++){px[i]=this.x[i]-this.tz[i]*L[i];pz[i]=this.z[i]+this.tx[i]*L[i]}
      for(let i=0;i<N;i++){const a=wrap(i-st,N),c=(i+st)%N;const mx=(px[a]+px[c])/2-px[i],mz=(pz[a]+pz[c])/2-pz[i];L[i]=clamp(L[i]+(-mx*this.tz[i]+mz*this.tx[i])*.85,-w,w)}}
    for(let r=0;r<6;r++){const q=L.slice();for(let i=0;i<N;i++)L[i]=(q[wrap(i-1,N)]+q[i]*2+q[(i+1)%N])/4}L[N]=L[0];
    const V=this.speed=new Float32Array(N+1);for(let i=0;i<N;i++){px[i]=this.x[i]-this.tz[i]*L[i];pz[i]=this.z[i]+this.tx[i]*L[i]}
    this.lk=new Float32Array(N+1);for(let i=0;i<N;i++){const a=wrap(i-3,N),c=(i+3)%N,ax=px[i]-px[a],az=pz[i]-pz[a],bx=px[c]-px[i],bz=pz[c]-pz[i];const cr=(ax*bz-az*bx)/((Math.hypot(ax,az)*Math.hypot(bx,bz)*Math.hypot(px[c]-px[a],pz[c]-pz[a]))/2);this.lk[i]=cr}
    // the tightest part of a bend sets its speed, and a crest takes weight off the tyres
    for(let i=0;i<N;i++){let cr=0;for(let k=-2;k<=2;k++)cr=Math.max(cr,Math.abs(this.lk[(i+k+N)%N]));const vc=(this.grade[(i+4)%N]-this.grade[wrap(i-4,N)])/(8*this.ds),hold=13.2+9.81*Math.abs(this.bank[i])*.8;V[i]=Math.min(86,Math.sqrt(hold/Math.max(cr+Math.max(0,-vc)*1.1,1e-4)))}
    for(let p=0;p<2;p++){for(let i=N-1;i>=0;i--){const n=V[(i+1)%N];V[i]=Math.min(V[i],Math.sqrt(n*n+2*(9.6+9.81*this.grade[i])*this.ds))}
      for(let i=0;i<N;i++){const q=V[wrap(i-1,N)];const acc=clamp(420/Math.max(q,20)-q*q*.00055,.4,9)-9.81*this.grade[i];V[i]=Math.min(V[i],Math.sqrt(q*q+2*Math.max(acc,.2)*this.ds))}}V[N]=V[0]}
  wrapS(s){return((s%this.length)+this.length)%this.length}
  delta(a,b){let d=(a-b)%this.length;if(d>this.length/2)d-=this.length;if(d<-this.length/2)d+=this.length;return d}
  val(A,s){s=this.wrapS(s)/this.ds;const i=s|0;return lerp(A[i],A[i+1],s-i)}
  pose(s,lat,out={}){s=this.wrapS(s)/this.ds;const i=Math.min(s|0,this.N-1),f=s-i;let tx=lerp(this.tx[i],this.tx[i+1],f),tz=lerp(this.tz[i],this.tz[i+1],f);const l=Math.hypot(tx,tz);tx/=l;tz/=l;const b=lerp(this.bank[i],this.bank[i+1],f);out.x=lerp(this.x[i],this.x[i+1],f)-tz*lat;out.z=lerp(this.z[i],this.z[i+1],f)+tx*lat;out.y=lerp(this.y[i],this.y[i+1],f)-lat*Math.tan(b);out.tx=tx;out.tz=tz;out.yaw=Math.atan2(tx,tz);out.bank=b;out.grade=lerp(this.grade[i],this.grade[i+1],f);return out}
  /** Nearest point on the centre line; `hint` is the last sample index (or -1 to search everything). */
  locate(x,z,hint,out={}){const N=this.N;let bi=hint,bd=1e18;if(hint<0){for(let i=0;i<N;i+=2){const d=(this.x[i]-x)**2+(this.z[i]-z)**2;if(d<bd){bd=d;bi=i}}}
    bd=1e18;let c=bi;for(let o=-14;o<=14;o++){const i=wrap(c+o,N),d=(this.x[i]-x)**2+(this.z[i]-z)**2;if(d<bd){bd=d;bi=i}}
    const al=(x-this.x[bi])*this.tx[bi]+(z-this.z[bi])*this.tz[bi];let i=bi,f=al/this.ds;if(f<0){i=wrap(bi-1,N);f+=1}f=clamp(f);
    let tx=lerp(this.tx[i],this.tx[i+1],f),tz=lerp(this.tz[i],this.tz[i+1],f);const l=Math.hypot(tx,tz);tx/=l;tz/=l;const cx=lerp(this.x[i],this.x[i+1],f),cz=lerp(this.z[i],this.z[i+1],f);
    out.i=i;out.f=f;out.s=(i+f)*this.ds;out.lat=-(x-cx)*tz+(z-cz)*tx;out.tx=tx;out.tz=tz;out.bank=lerp(this.bank[i],this.bank[i+1],f);out.grade=lerp(this.grade[i],this.grade[i+1],f);out.k=lerp(this.k[i],this.k[i+1],f);
    out.y=lerp(this.y[i],this.y[i+1],f)-clamp(out.lat,-this.edge,this.edge)*Math.tan(out.bank);return out}
  ground(x,z){const n=this.h.n,D=this.h.data;let u=(x/this.h.size+.5)*n-.5,v=(z/this.h.size+.5)*n-.5;u=clamp(u,0,n-1.001);v=clamp(v,0,n-1.001);const i=u|0,j=v|0,a=u-i,b=v-j,o=(j*n+i)*4;return(D[o]*(1-a)+D[o+4]*a)*(1-b)+(D[o+n*4]*(1-a)+D[o+n*4+4]*a)*b}
  /** Surface under a wheel. */
  surf(x,z,hint,out={}){this.locate(x,z,hint,out);const a=Math.abs(out.lat);out.road=a<this.half+.15;out.h=a<this.edge?out.y:this.ground(x,z);out.kind=out.road?0:a<this.half+1.9||(this.city&&a<this.edge)?1:2;return out}
}
