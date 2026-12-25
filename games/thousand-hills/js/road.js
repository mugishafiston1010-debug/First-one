// The road and everything built beside it: kerbs, rails, walls, bridge, houses, signs, poles, flags and boats.
import {THREE,U,fx,place,SSR_GLSL,COMMON,pixels,clamp,lerp,sstep,rng,wrap} from './core.js';
import {groundMaterial,LAYER_REFLECT} from './world.js';

/** Small geometry builder: quads with position, normal, uv, colour and a material id. */
export class Geo{
  constructor(){this.p=[];this.n=[];this.u=[];this.c=[];this.k=[];this.i=[]}
  vert(p,n,u=[0,0],c=[1,1,1],k=0){this.p.push(...p);this.n.push(...n);this.u.push(...u);this.c.push(...c);this.k.push(k);return this.k.length-1}
  quad(a,b,c,d,col=[1,1,1],k=0,uv=[[0,0],[1,0],[1,1],[0,1]]){const e=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],f=[d[0]-a[0],d[1]-a[1],d[2]-a[2]];let n=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]];const l=Math.hypot(...n)||1;n=n.map(v=>v/l);const q=[a,b,c,d].map((p,j)=>this.vert(p,n,uv[j],col,k));this.i.push(q[0],q[1],q[2],q[0],q[2],q[3])}
  box(m,sx,sy,sz,col,k=0,faces=63){const v=(x,y,z)=>{const p=new THREE.Vector3(x*sx/2,y*sy/2,z*sz/2).applyMatrix4(m);return[p.x,p.y,p.z]};const F=[[[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1],sx,sy],[[1,-1,-1],[-1,-1,-1],[-1,1,-1],[1,1,-1],sx,sy],[[1,-1,1],[1,-1,-1],[1,1,-1],[1,1,1],sz,sy],[[-1,-1,-1],[-1,-1,1],[-1,1,1],[-1,1,-1],sz,sy],[[-1,1,1],[1,1,1],[1,1,-1],[-1,1,-1],sx,sz],[[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1],sx,sz]];
    F.forEach((f,j)=>{if(faces>>j&1)this.quad(v(...f[0]),v(...f[1]),v(...f[2]),v(...f[3]),col,k,[[0,0],[f[4],0],[f[4],f[5]],[0,f[5]]])})}
  tube(a,b,r0,r1,s,col,k=0){const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),d=B.clone().sub(A),L=d.length();d.normalize();const x=new THREE.Vector3(Math.abs(d.y)>.9?1:0,Math.abs(d.y)>.9?0:1,0).cross(d).normalize(),y=d.clone().cross(x);const o=this.k.length;for(let j=0;j<=s;j++){const t=j/s*Math.PI*2,n=x.clone().multiplyScalar(Math.cos(t)).addScaledVector(y,Math.sin(t));for(const[P,r,v]of[[A,r0,0],[B,r1,L]])this.vert([P.x+n.x*r,P.y+n.y*r,P.z+n.z*r],[n.x,n.y,n.z],[j/s,v],col,k)}for(let j=0;j<s;j++){const q=o+j*2;this.i.push(q,q+2,q+1,q+1,q+2,q+3)}}
  build(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(this.u,2));g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));g.setAttribute('aK',new THREE.Float32BufferAttribute(this.k,1));g.setIndex(this.i);g.computeBoundingSphere();return g}
}
/** The road surface, from the kerb foot to the wall. la, sd = metres right of the centre line and along the lap. One texture array holds every surface
    (0 asphalt, 1 rubble masonry, 2 concrete, 3 loose gravel, 4 pavers: normal x and y, albedo, height; 5 wear: cracks, sealed cracks, oil, tyre marks). */
const ROAD_PARS=/*glsl*/`varying vec3 vGN;varying vec4 vR,vX,vT;varying vec3 vF;uniform highp sampler2DArray uRd;uniform float uLen;float gWet,gAsph,gRoad,gBead;vec3 gNw;
#define RD(uv,l) texture(uRd,vec3(uv,l))
float bar(float x,float h,float a){return clamp((x+h)/a+.5,0.,1.)-clamp((x-h)/a+.5,0.,1.);} // how much of a pixel of width a lies on a line of half width h
float inn(float d,float a){return clamp(.5-d/a,0.,1.);}
// repaired rectangles: distance past each pair of edges (negative inside) and a random tone
vec3 mend(vec2 p,vec2 cell,float chance,float seed){vec2 g=p/cell,i=floor(g);float r=h12(i+seed);if(r>chance)return vec3(9.,9.,0.);vec2 c=vec2(h12(i+seed+3.1),h12(i+seed+7.7))-.5,hs=cell*(.10+.17*vec2(h12(i+seed+1.3),h12(i+seed+5.9)));return vec3(abs((fract(g)-.5)*cell-c*(cell-2.*hs)*.92)-hs,fract(r*91.7));}
// lane arrow 5 m long, pointing to +y; k: 0 straight on, 1 straight on or right
float arrow(vec2 q,float k,vec2 a){float s=bar(q.x,.07,a.x)*bar(q.y+.8,1.7,a.y)+bar(q.x,max(0.,(2.5-q.y)*.17),a.x)*bar(q.y-1.7,.8,a.y);if(k>.5){vec2 b=q-vec2(.0,-.7);s=max(s,bar(b.y-b.x*1.1,.20,a.y)*bar(b.x-.22,.24,a.x));s=max(s,bar(b.y-.62,max(0.,(.95-b.x)*1.15),a.y)*bar(b.x-.68,.27,a.x));}return min(s,1.);}
`;
const ROAD_MAIN=/*glsl*/`{
  float la=vR.x,sd=vR.y,al=abs(la),sg=la<0.?-1.:1.,dist=length(vWP-cameraPosition),kz=vX.w,hgt=vT.z,soil=vR.w,style=vF.x,age=vF.y;vec2 p=vec2(la,sd),px=dFdx(p),py=dFdy(p),fw=max(abs(px)+abs(py),vec2(.0015));float near=smoothstep(55.,14.,dist),close=smoothstep(26.,7.,dist);
  vec3 n1=texture2D(uNoise,p*vec2(.021,.0131)).rgb,n2=texture2D(uNoise,p*.083+.3).rgb,n3=texture2D(uNoise,p*.31).rgb;gWet=0.;gAsph=0.;gRoad=0.;gBead=0.;gNw=vec3(0.,1.,0.);
  vec3 RB=normalize(vec3(vT.x,0.,vT.y)-wn*dot(wn,vec3(vT.x,0.,vT.y))),RT=cross(RB,wn); // along the road, and to its right
#ifdef CITY
  float asph=inn(kz+.30,fw.x);
#else
  float eg=al-6.30-(n3.b-.5)*.42-(n2.g-.5)*.34;if(style>2.5)eg=al-6.3;float creep=smoothstep(.60,.70,n2.g*.55+n3.b*.45+clamp((al-6.2)*.35,-.2,.2))*step(style,2.5);float asph=smoothstep(.05,-.05,eg)*(1.-creep*smoothstep(5.75,6.05,al));
#endif
  vec3 a=vec3(0.);float r=1.;vec2 nn=vec2(0.);
  if(asph>0.){
    vec4 A=RD(p*.71,0.);float ti=floor(sd/24.),fl=h12(vec2(ti,3.))>.5?-1.:1.,fv=h12(vec2(ti,8.))>.5?-1.:1.;vec2 wk=vec2(fl/12.,fv/24.);vec4 W=textureGrad(uRd,vec3(p*wk+.5,5.),px*wk,py*wk);float da=max(max(fw.x,fw.y*.75),.003);
    // old asphalt is bleached and stony, a new layer is black and even; every pass of the paver differs a little
    float ps=(la+9.15)/3.05+(n2.b-.5)*.02,tone=.93+.14*h12(vec2(floor(ps),floor(age*977.))),l=la-vR.z;
    float tw=exp(-pow((abs(al-3.1)-.78)/.34,2.)),rl=exp(-pow((abs(l)-.80)/.38,2.)),rub=clamp((rl*.75+.35*exp(-l*l*.3))*(.16+.62*vX.y)*(.55+.75*n1.g)+W.a*(.12+.75*vX.y)*(.4+.6*A.a),0.,1.);
    float cr=0.,sl=0.,st=0.,mp=0.,md=0.;
    float base=mix(.046,.098,age)*tone*mix(.84,1.16,n1.g)*(.93+.15*n2.b);a=vec3(1.,.985,.95)*base*mix(.78+.44*A.b,.52+.96*A.b,.25+.7*age);
    r=mix(.80,.90,age)-.10*A.a*tw;nn=(A.rg*2.-1.)*mix(.7,1.,age);a*=1.-.17*tw*(.4+.6*age)+.05*exp(-al*al*.7);
    // seams between the passes
    float sm=bar((fract(ps+.5)-.5)*3.05,.010,da)*(.35+.65*smoothstep(.35,.6,n2.g));a*=1.-.55*sm;
    // repairs: utility patches, trenches cut across, all with a bitumen joint and a small step
#ifdef CITY
    vec3 m1=mend(p+vec2(6.2,0.),vec2(6.2,21.),.34*smoothstep(.12,.4,age),2.);
#else
    vec3 m1=mend(p+vec2(6.2,0.),vec2(6.2,34.),.40*smoothstep(.12,.4,age),2.);
#endif
    float ts=sd/67.,tc=floor(ts);if(m1.x>8.&&h12(vec2(tc,21.))<.42*smoothstep(.1,.3,age)){float o=h12(vec2(tc,5.));m1=vec3(o<.4?al-6.25:-sg*(o<.7?1.:-1.)*la-.02,abs((fract(ts)-.5)*67.-(h12(vec2(tc,9.))-.5)*40.+la*.03)-.42,o);if(o>=.4)m1.x=max(m1.x,al-6.25);}
    if(m1.x<1.&&m1.y<1.){float ma=inn(m1.x,fw.x)*inn(m1.y,fw.y),mo=inn(m1.x-.035,fw.x)*inn(m1.y-.035,fw.y),j=mo-inn(m1.x+.015,fw.x)*inn(m1.y+.015,fw.y);mp=ma;float pt=mix(.55,1.18,m1.z);a=mix(a,vec3(1.,.985,.96)*mix(.052,.105,m1.z)*(.55+.9*A.b)*(.9+.2*n3.g),ma);r=mix(r,.84,ma);md=clamp(j,0.,1.);a=mix(a,vec3(.020,.020,.021)*(.6+.8*A.b),md*.85);r=mix(r,.55,md*.8);
      vec2 s2=vec2(sign(fract((la+6.2)/6.2)-.5),1.);nn+=close*.35*vec2(sg*bar(m1.x,.014,da),bar(m1.y,.014,da))*(m1.z<.5?1.:-1.);}
    // cracks: open ones, crazed wheel tracks, and long ones sealed with hot bitumen
    float keep=1.-mp;float cm=smoothstep(.40,.66,age*.62+n1.b*.42)*keep;if(cm>0.){float d=W.r*.12+(A.a-.5)*.010;cr=bar(d,.0022+.0035*cm,da)*cm*step(W.r,.97);a*=1.-.80*cr;a+=.016*cm*exp(-d*70.)*(1.-cr)*near;}
    float sa=smoothstep(.30,.42,age)*smoothstep(.98,.80,age)*step(.30,h12(vec2(ti,14.)))*keep;if(sa>0.){float d=W.g*.12+(n3.g-.5)*.022+(A.a-.5)*.010;sl=bar(d,.036,da)*sa*step(W.g,.97);a=mix(a,vec3(.017,.017,.018)*(.8+.4*A.b),sl*.90);r=mix(r,.46,sl);nn*=1.-.7*sl;}
    // oil under the middle of the lanes, tyre rubber, polished stone
    st=W.b*(.35+.5*age)*keep+.10*exp(-pow((al-3.1)/.42,2.))*(.4+.8*n2.g);a*=1.-.52*st;r-=.26*st;a=mix(a,vec3(.022,.022,.023)*(.7+.6*A.b),rub*.62);r-=.13*rub;
#if defined(CITY)&&defined(DETAIL)
    // manhole covers in a square of newer asphalt
    {float mc=floor(sd/43.),o=h12(vec2(mc,33.));vec2 q=vec2(la-(o<.5?-1.:1.)*(1.55+3.1*h12(vec2(mc,35.))*.12),(fract(sd/43.)-.5)*43.-(h12(vec2(mc,34.))-.5)*26.);if(o<.76&&abs(q.x)<.8&&abs(q.y)<.8&&abs(vX.x)>5.){float R=length(q),sq=inn(abs(q.x)-.56,fw.x)*inn(abs(q.y)-.56,fw.y),aa=max(fw.x,fw.y*.5);a=mix(a,vec3(.060,.059,.057)*(.5+A.b),sq*.9);a*=1.-.6*(sq-inn(abs(q.x)-.545,fw.x)*inn(abs(q.y)-.545,fw.y));float ir=inn(R-.335,aa),lid=inn(R-.285,aa);vec2 g=q*31.4;float bp=sin(g.x)*sin(g.y);a=mix(a,mix(vec3(.050,.040,.034),vec3(.135,.120,.105),smoothstep(.1,.7,bp)*close*lid+.45*(ir-lid))*(.8+.4*n3.b),ir);a*=1.-.8*bar(R-.292,.007,aa);nn=mix(nn,vec2(cos(g.x)*sin(g.y),sin(g.x)*cos(g.y))*.55*lid*close,ir);r=mix(r,.50,ir);cr*=1.-ir;keep*=1.-ir;}}
#endif
    // ---- paint
    float wr=.16+.42*n3.g+.40*tw+.30*rub+.22*(age-.5),pw=1.-smoothstep(.02,.34,wr-(1.-A.a)*.50-.30+.9*cr),ay=min(fw.y,9.);
#ifdef CITY
    float ex=al-5.62,e=bar(ex,.075,fw.x);
#else
    float ex=al-4.75,e=bar(ex,.075,fw.x);
#endif
    float sf=fract(sd/9.)-.5,c=bar(la,.07,fw.x)*max(bar(sf*9.,1.5,ay),smoothstep(.45,.55,vT.w));
    float s0=mod(sd+uLen*.5,uLen)-uLen*.5,line=bar(s0,1.,fw.y)*step(al,5.7),gr=0.;if(s0<-3.&&s0>-62.){float gs=mod(-s0-4.,9.),lane=abs(la-sg*2.6),slot=step(.5,fract(floor((-s0-4.)/9.)*.5))*2.-1.;if(slot*sg>0.)gr=step(gs,.16)*step(lane,1.25)+step(gs,1.4)*step(abs(lane-1.18),.07);}
    float red=0.,mk=max(max(e,c),gr);
#ifdef CITY
    // crossings are red and white in Kigali, 4 m deep, with a stop line on the side traffic comes from
    float z=vX.x*sg;if(abs(z)<22.){float zb=bar(z,2.,fw.y)*inn(al-5.42,fw.x)*(1.-line);e*=1.-zb;c*=1.-zb;float sb=bar(abs(fract(la/1.04+.25)-.5)*1.04,.26,fw.x);red=zb*(1.-sb);mk=max(max(max(e,c),gr),zb);
      mk=max(mk,bar(z+3.6,.17,fw.y)*bar(al-2.80,2.62,fw.x));if(z<-6.)mk=max(mk,arrow(vec2(sg*(al-3.1),z+14.)*vec2(sg,1.),step(.5,soil+h12(vec2(floor((sd-vX.x)*.2),sg))*.6),fw));}
    // give way: broken line across the mouth of a side street
    if(vX.w<-1.9&&al>6.){mk=max(mk,bar(al-6.55,.15,fw.x)*bar((fract(sd)-.5),.27,min(fw.y,1.)));}
#endif
    mk=clamp(mk*(1.-line),0.,1.);vec3 pc=mix(vec3(.60,.595,.56),vec3(.37,.052,.042),red)*(.80+.26*n2.b)*(.86+.22*A.b);float pn=mk*pw;a=mix(a,pc*(1.-.45*rub)*(1.-.35*st),pn*.95);r=mix(r,.62,pn);nn*=1.-.55*pn;nn.x+=close*.22*bar(abs(ex)-.075,.005,max(fw.x,.004))*sign(ex)*pw;
    if(line>0.){float ck=step(.5,fract((floor(la/.5)+floor(s0/.5))*.5)),lw=line*(.5+.5*pw);a=mix(a,mix(vec3(.028),vec3(.62),ck)*(1.-.4*rub),lw);pn=max(pn,lw*ck);r=mix(r,.6,lw);}
    gBead=pn*(1.-red*.6);
    // road studs in the gaps of the centre line and outside the edge line
    if(dist<60.){float s18=(fract(sd/18.+.5)-.5)*18.,sx=min(al,abs(ex-.22)),sq=bar(sx,.045,fw.x)*bar(s18,.045,fw.y)*step(4.,abs(vX.x));a=mix(a,mix(vec3(.30,.29,.27),vec3(.10),bar(s18,.022,fw.y)),sq);nn+=sq*close*vec2(0.,clamp(s18*14.,-.8,.8));r=mix(r,.35,sq);}
    // dust and grit gather where no wheel runs, and side streets carry red soil out
#ifdef CITY
    float dst=smoothstep(4.9,6.25,al)*(.18+.62*n2.g)*.75*(1.-.4*tw),stk=texture2D(uNoise,p*vec2(.43,.021)+.17).g,sw=clamp(soil*1.5*smoothstep(.46,.92,n2.g*.30+stk*.34+n3.g*.14+.30*soil+.105*(al-3.4)),0.,1.)*(1.-.55*max(rl,tw));vec3 dc=vec3(.215,.165,.120);
#else
    float dst=smoothstep(4.5,6.3,al)*(.25+.95*n2.g),sw=smoothstep(5.2,6.4,al+(n2.b-.5)*1.4)*(style>2.5?.16:.75);vec3 dc=vec3(.20,.125,.080);
#endif
    float hole=1.-A.a*.75;dst*=.45+.9*hole*near+.3*(1.-near);a=mix(a,dc*(.75+.5*A.b),clamp(dst*.62,0.,.8));a=mix(a,vec3(.205,.092,.050)*(.62+.5*n3.g+.3*A.b),clamp(sw*(.24+.72*hole)*(.66+.55*n2.b),0.,.76));r=mix(r,.95,clamp(dst*.6+sw,0.,1.));nn*=1.-.45*sw;gBead*=1.-sw;
#ifdef DETAIL
    float gd=clamp(dst*.55+sw*.65,0.,1.);if(gd>.05&&dist<55.){vec4 G=RD(p*.5+.37,3.);float th=mix(1.02,.34,gd),gm=smoothstep(th,th+.05,G.a)*near;a*=1.-.35*smoothstep(th-.2,th,G.a)*near*(1.-gm);a=mix(a,mix(vec3(.20,.125,.085),vec3(.36,.33,.29),G.b)*(.4+.9*G.b),gm);nn=mix(nn,(G.rg*2.-1.)*1.2,gm);r=mix(r,.9,gm);gBead*=1.-gm;}
#endif
    // ---- rain: water stands in the wheel tracks, along the low kerb and in hollows; stones stick out at the rim of a puddle
    if(uWet>0.){float lo=smoothstep(4.5,6.2,al)*(.07+.20*clamp(sg*vX.z*45.+.2,0.,1.)),wl=n1.b*.36+n2.g*.40+.17*max(tw,.6*rl)+lo-.05*mp-.10*pn*close,dip=smoothstep(.44,.60,wl),fill=smoothstep(-.10,.24,dip*1.05-(A.a-.15)*mix(.03,.40,smoothstep(8.,2.5,dist)));fill*=1.-.30*rl*(1.-dip)*step(.2,vX.y);
      gWet=uWet*mix(.50,1.,fill)*(1.-.5*sw);a*=mix(1.,mix(.52,.40,fill),uWet);r=mix(r,mix(.33,.045,fill),uWet*(1.-.4*sw));nn*=1.-uWet*mix(.45,.985,fill);
#ifdef DETAIL
      if(dist<48.){float k=smoothstep(48.,9.,dist)*uWet*fill;for(int i=0;i<2;i++){vec2 rp=vWP.xz*(i>0?5.3:3.1)+float(i)*7.7,ri=floor(rp);float t0=fract(uTime*(i>0?1.7:1.25)+h12(ri));vec2 rf=fract(rp)-vec2(h12(ri+3.),h12(ri+9.))*.6-.2;float rd=length(rf),rg=sin((rd-t0*.5)*44.)*smoothstep(.10,.0,abs(rd-t0*.5))*(1.-t0);nn+=rf/max(rd,.01)*rg*.30*k;}}
#endif
    }
    nn*=smoothstep(130.,18.,dist);gAsph=asph;}
  vec3 sc=vec3(.2);float sr=.9,so=1.;vec2 sn=vec2(0.);
#ifdef CITY
  if(asph<1.&&al<9.62){
    // concrete gutter, kerb blocks painted black and white, then the pavement
    float q=al+hgt,ks=vF.z;vec4 C=RD(vec2(q,ks)*.5,2.);sc=vec3(.355,.340,.310)*(.45+.95*C.b)*(.80+.40*n2.g);sn=(C.rg*2.-1.)*.8;float ns=1.;
    if(kz<.004){ // gutter
      float jt=bar(fract(ks*.5)-.5,.004,fw.y*.5);sc*=(1.-.6*jt)*(1.-.45*smoothstep(-.10,0.,kz));float dirt=clamp(.35+.9*(n2.g-.4)+.5*soil+.5*smoothstep(-.14,-.02,kz),0.,1.);sc=mix(sc,mix(vec3(.13,.105,.085),vec3(.215,.095,.050),clamp(soil*1.5+.25*n1.b,0.,1.))*(.6+.8*C.b),dirt*.80);so=1.-.35*smoothstep(-.12,0.,kz);
#ifdef DETAIL
      float gs=fract(ks/30.+.27),gy=(gs-.5)*30.;if(abs(gy)<.5&&abs(vX.x)>4.){float gb=inn(abs(gy)-.40,fw.y)*inn(abs(kz+.155)-.135,fw.x),sl2=bar((fract(gy*12.5)-.5)/12.5,.021,min(fw.y,.08))*inn(abs(kz+.155)-.112,fw.x)*step(abs(gy),.37);sc=mix(sc,mix(vec3(.085,.070,.060),vec3(.006),sl2),gb);sr=mix(sr,.5,gb);sn*=1.-gb;}
#endif
    }else if(kz<.176){
      float bl=ks-.5,id=mod(floor(bl),2.),f=abs(fract(bl)-.5),jt=1.-smoothstep(.006+fw.y*.5,.0,.5-f)*near;float chip=smoothstep(.66,.82,n3.g*.55+C.a*.25+.30*texture2D(uNoise,vec2(q*2.3,ks*1.1)).b+.16*smoothstep(.44,.5,f)+.10*smoothstep(.02,.05,abs(hgt-.10)*step(kz,.05)));
      vec3 pt=mix(vec3(.026,.026,.027),vec3(.63,.62,.585),id)*(.80+.30*C.b);pt=mix(pt,vec3(.19,.165,.14),(1.-id)*.18);float foot=smoothstep(.075,.0,hgt+.02*n3.b)*step(kz,.05);sc=mix(pt,sc*.95,chip*.85);sc=mix(sc,vec3(.17,.105,.070),clamp(foot*.75+.18*n2.g,0.,.8));sc*=mix(.35,1.,jt);sr=mix(.60,.9,chip);sn*=.4+.6*chip;so=.80+.20*smoothstep(0.,.09,hgt);
    }else{
      vec4 P=RD(p*.5,4.);float zone=step(.5,fract(sd/57.+.31*sg+n1.r*.1)),cs=inn(kz-.38,fw.x)*step(style,.5);vec3 clay=vec3(.300,.150,.100),gry=vec3(.300,.285,.255);float tc=mix(zone,1.-zone,cs);sc=mix(clay,gry,tc)*(.28+1.25*P.b)*(.82+.34*n2.b);sn=(P.rg*2.-1.)*.9*vec2(sg,1.);sr=.86;
      sc=mix(sc,vec3(.205,.125,.085)*(.5+P.b),clamp(smoothstep(.50,.80,n2.g*.6+n1.b*.4)*.55+soil*.5+.20*smoothstep(.45,.15,P.a),0.,.85));
      if(style>.5&&style<1.5){ // planted strip behind the kerb
        float g=inn(kz-1.02,fw.x),ed=inn(kz-1.10,fw.x)-g;vec4 g0=texture(uGA,vec3(p*.42,0.));vec3 gc=vec3(.088,.128,.036)*(.40+2.2*g0.g)*(.75+.5*n2.b);gc=mix(gc,vec3(.20,.092,.048)*(.6+g0.g*1.6),smoothstep(.60,.72,n3.g*.6+n2.g*.4));sc=mix(sc,vec3(.34,.325,.30)*(.5+.8*C.b),ed);sc=mix(sc,gc,g);sn=mix(sn,vec2(0.),g);sr=mix(sr,.95,g);so=mix(1.,.82,g*smoothstep(1.02,.8,kz));}
      if(style>1.5){float dz=al-8.46,ch=inn(abs(dz)-.30,fw.x);if(style>2.5){ // open channel, stone lined
          float in2=inn(abs(dz)-.235,fw.x);vec4 S=RD(vec2(al+hgt*sign(dz),sd)*.5+.2,1.);vec3 dk=vec3(.235,.215,.19)*(.25+1.2*S.b);dk=mix(dk,vec3(.075,.060,.045),smoothstep(-.10,-.30,hgt)*.8);sc=mix(sc,vec3(.34,.325,.30)*(.45+.85*C.b),ch);sc=mix(sc,dk,in2);sn=mix(sn,(S.rg*2.-1.)*vec2(sg,1.),in2);so=mix(1.,mix(1.,.22,smoothstep(.02,-.26,hgt)),in2);if(uWet>0.&&hgt<-.24){sr=.08;gWet=0.;sc*=.5;}}
        else{ // concrete slabs, 60 cm long, not all quite level, two lifting holes each
          float si=floor(sd/.6),sf=fract(sd/.6)-.5,hv=h12(vec2(si,sg+4.));vec3 sb=vec3(.345,.330,.300)*(.40+.95*C.b)*(.74+.42*hv);float jt=max(bar(.5-abs(sf),.010,fw.y/.6),bar(abs(dz)-.292,.007,fw.x)),hl=bar(abs(sf)-.33,.05,fw.y/.6)*bar(dz,.013,fw.x);sb=mix(sb,vec3(.13,.09,.065),.35*smoothstep(.45,.75,n3.g));sb*=1.-.86*clamp(jt+hl,0.,1.);sc=mix(sc,sb,ch);sn=mix(sn,(C.rg*2.-1.)*.8+vec2(hv-.5,fract(hv*17.)-.5)*.09,ch);}}
      sc=mix(sc,vec3(.17,.105,.07)*(.6+.7*P.b),smoothstep(8.72,8.95,al+(n3.b-.5)*.2)*.6);so*=1.-.35*smoothstep(8.6,8.92,al);}
    sn*=smoothstep(60.,10.,dist);sr=mix(sr,sr*.52,uWet);sc*=mix(1.,.58,uWet);sn*=1.-.4*uWet;
    float gd=smoothstep(9.62,9.42,al+(n3.b-.5)*.2);sc=mix(tA,sc,gd);gRoad=max(asph,gd);gEm*=1.-gRoad;}
#else
  if(asph<1.){
    // trodden shoulder: red soil and grit, grass creeping in from the bank
    sc=tA;sr=tR;so=tAO;gRoad=smoothstep(9.3,8.9,al);vec4 G=RD(p*.5+.1,3.),C=RD(p*.5,2.);float bank=smoothstep(7.1,8.3,al);
    float gm=clamp(smoothstep(.50,.60,n2.g*.50+n3.b*.38+.16*smoothstep(.2,1.4,eg)*(1.-.5*bank)-.02)+creep*step(eg,.25),0.,1.);vec4 g0=texture(uGA,vec3(p*.42,0.));vec3 so1=mix(vec3(.225,.092,.044),vec3(.185,.120,.080),smoothstep(.35,.65,n1.g))*(.62+.75*C.b)*(.72+.55*n3.g);so1=mix(so1,vec3(.17,.155,.135)*(.5+C.b),smoothstep(.7,.0,eg)*.55);float th=mix(.98,.26,clamp(smoothstep(1.5,.0,eg)*.75+.28*n2.b,0.,1.)),pg=smoothstep(th,th+.06,G.a);so1=mix(so1*(1.-.3*smoothstep(th-.2,th,G.a)*(1.-pg)),mix(vec3(.16,.10,.07),vec3(.34,.31,.27),G.b)*(.4+.95*G.b),pg*near);
    vec3 gc=vec3(.100,.142,.040)*(.40+2.2*g0.g)*(.72+.6*n2.b);sc=mix(so1,gc,gm);sr=.94;sn=mix((C.rg*2.-1.)*.7,(G.rg*2.-1.)*1.1,pg*near)*(1.-gm);so=mix(1.,.86,gm);
    if(style>.5&&style<1.5){float dz=al-8.42,lip=inn(abs(dz)-.47,fw.x),in2=inn(abs(dz)-.36,fw.x);vec4 S=RD(vec2(al+hgt*sign(dz)*1.1,sd)*.5,1.);vec3 dk=vec3(.255,.235,.205)*(.22+1.25*S.b);dk=mix(dk,vec3(.055,.075,.022)*(.5+S.b),smoothstep(.52,.70,n3.g*.6+n2.b*.4)*.6);dk=mix(dk,vec3(.115,.062,.036)*(.5+S.b),smoothstep(-.16,-.27,hgt+.05*n3.b)*.85);sc=mix(sc,vec3(.315,.30,.27)*(.40+.9*C.b)*(.75+.4*n2.g),lip*(1.-gm*.6));sc=mix(sc,dk,in2);sn=mix(sn,(S.rg*2.-1.)*vec2(sg,1.)*1.1,in2);so=mix(so,mix(.95,.34,smoothstep(.0,-.25,hgt)),in2);sr=.9;if(uWet>0.&&hgt<-.22&&abs(dz)<.3){sr=.10;sc*=.6;sn*=.1;}}
    if(style>2.5){vec4 K=RD(vec2(al+hgt,sd)*.5,2.);sc=vec3(.34,.325,.295)*(.45+.95*K.b)*(.75+.45*n2.g);sc*=1.-.7*bar(fract(sd/6.)-.5,.004,fw.y/6.);sn=(K.rg*2.-1.)*.8;sr=.86;so=1.;}
    sc*=mix(1.,.55,uWet);sr=mix(sr,sr*.55,uWet);sn*=smoothstep(70.,12.,dist);sc=mix(tA,sc,gRoad);}
#endif
  if(asph>0.)gRoad=1.;
  tA=mix(sc,a,asph);tR=mix(sr,r,asph);tAO=mix(so,1.,asph);vec2 nf=mix(sn,nn,asph);gNw=normalize(RT*nf.x+RB*nf.y+wn);if(asph<1.&&gRoad<1.)tAO=mix(tAO,so,gRoad);
}diffuseColor.rgb=tA;`;

export class Road{
  constructor(scene,track,H,world,Q){Object.assign(this,{scene,track,H,world,Q});this.group=new THREE.Group();scene.add(this.group);this.chunks=[]}
  ground(x,z){return this.track.ground(x,z)}
  /** 0 steel rail, 1 painted wall, 2 stone wall, 3 bridge parapet */
  kind(i,side){const t=this.track;if(i>=t.bridge[0]-1&&i<=t.bridge[1]+1)return 3;const x=t.x[i]-t.tz[i]*side*(t.edge+7),z=t.z[i]+t.tx[i]*side*(t.edge+7);if(this.vil[i]>2)return 1;return this.ground(x,z)-t.y[i]>1.9?2:0}
  /** Every road surface in one texture array: normal x and y from the height, albedo, height. The last layer holds the wear maps. */
  async surfaces(){const Q=this.Q,k=Q.det?1:.5,[a,w]=await Promise.all([pixels('road.webp',k),pixels('road_w.webp',k)]),n=a.w>>1,L=5,o=n*n*4,D=new Uint8Array(o*(L+1)),deep=[.0052,.060,.010,.026,.016];
    for(let l=0;l<L;l++){const H=deep[l]*n/4/255,at=(x,y)=>a.data[((l*n+(y&n-1))*2*n+n+(x&n-1))*4];for(let y=0,q=l*o;y<n;y++)for(let x=0;x<n;x++,q+=4){const gx=(at(x-1,y)-at(x+1,y))*H,gy=(at(x,y-1)-at(x,y+1))*H,m=127/Math.sqrt(gx*gx+gy*gy+1);D[q]=gx*m+128;D[q+1]=gy*m+128;D[q+2]=a.data[((l*n+y)*2*n+x)*4];D[q+3]=at(x,y)}}
    for(let y=0,q=L*o;y<n;y++)for(let x=0;x<n;x++)for(let c=0;c<4;c++)D[q++]=w.data[(((c>>1)*n+y)*2*n+(c&1)*n+x)*4];
    const t=new THREE.DataArrayTexture(D,n,n,L+1);t.format=THREE.RGBAFormat;t.type=THREE.UnsignedByteType;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=Q.ssr?16:Q.det?8:4;t.needsUpdate=true;return t}
  async load(){const t=this.track,N=t.N,Q=this.Q,city=!!t.kinds;this.uRd={value:await this.surfaces()};
    this.vil=new Uint8Array(N);for(const h of t.houses){const q=t.locate(h[0],h[1],-1);for(let o=-7;o<=7;o++)this.vil[wrap(q.i+o,N)]++}
    const K={};for(const s of[-1,1]){const a=t.kinds?[...t.kinds[s<0?0:1]].map(Number):Array.from({length:N},(_,i)=>this.kind(i,s));if(!t.kinds)for(let p=0;p<3;p++)for(let i=0;i<N;i++){let same=0;for(let o=-4;o<=4;o++)if(a[wrap(i+o,N)]==a[i])same++;if(same<5&&a[i]!=3)a[i]=a[wrap(i-1,N)]==3?0:a[wrap(i-1,N)]}K[s]=a}this.K=K;
    // --- surface
    const mat=this.mat=groundMaterial({...this.world.gu,uRd:this.uRd,uLen:{value:t.length}},Q);const base=mat.onBeforeCompile;mat.envMapIntensity=1;
    const swap=(s,a,b)=>{if(!s.includes(a))console.warn('missing road hook',a.slice(0,40));return s.replace(a,()=>b)};
    mat.onBeforeCompile=s=>{base(s);s.vertexShader=swap(swap(s.vertexShader,'varying vec3 vGN;','varying vec3 vGN;attribute vec4 aR,aX,aT;attribute vec3 aF;varying vec4 vR,vX,vT;varying vec3 vF;'),'vGN=normal;','vGN=normal;vR=aR;vX=aX;vT=aT;vF=aF;');
      let f=swap(s.fragmentShader,'varying vec3 vGN;',ROAD_PARS+SSR_GLSL);if(city)f=swap(f,'vec3 fc=texture2D(uFarC,f2).rgb;','vec3 fc=alb;'); // the far map is never seen from here, which frees a texture unit
      // the terrain is only worked out where it shows: beyond the pavement, or on the shoulder of the mountain road
      f=swap(f,'ground(vWP,wn,length(vWP-cameraPosition),tA,tD,tR,tAO);diffuseColor.rgb=tA;',`wn=normalize(vGN);if(abs(vR.x)>${city?'9.3':'5.7'})ground(vWP,wn,length(vWP-cameraPosition),tA,tD,tR,tAO);else{tA=vec3(.2);tD=vec3(0.,0.,1.);tR=.9;tAO=1.;gEm=vec3(0.);}`+ROAD_MAIN);
      f=swap(f,'vec3 n=normalize(T*tD.x-B*tD.y+wn*tD.z);','vec3 n=normalize(T*tD.x-B*tD.y+wn*tD.z);if(gRoad>0.)n=normalize(mix(n,gNw,gRoad));');
      s.fragmentShader=swap(f,'reflectedLight.indirectDiffuse*=tAO;',/*glsl*/`if(uSSR>.5&&gWet>.05&&gAsph>.5){vec3 vv=normalize(vWP-cameraPosition),wN=normalize(normal*mat3(viewMatrix));vec3 rr=reflect(vv,wN);float dd=length(vWP-cameraPosition);vec4 sr=ssr(vWP+vec3(0.,.02+dd*.0045,0.),normalize(rr),min(60.+dd,220.),ign(gl_FragCoord.xy+fract(uTime)*37.));float nv=clamp(dot(wN,-vv),0.,1.);float Fr=.03+.97*pow(1.-nv,5.);reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,sr.rgb*Fr,sr.a*gWet*smoothstep(.40,.05,tR));}
        reflectedLight.indirectDiffuse*=tAO;
#if NUM_SPOT_LIGHTS>0
        // glass beads in the paint send the headlights straight back to the driver
        {vec3 L=spotLights[0].position-geometryPosition;float d=length(L);L/=d;float ca=smoothstep(spotLights[0].coneCos,spotLights[0].penumbraCos,dot(L,spotLights[0].direction));reflectedLight.directDiffuse*=1.-.72*ca*smoothstep(13.,3.5,d)*uNight;if(gBead>.01)reflectedLight.directDiffuse+=spotLights[0].color*diffuseColor.rgb*gBead*ca*pow(clamp(dot(L,geometryViewDir),0.,1.),24.)*(.011/(1.+d*.10))*(1.-.55*uWet)*(.6+.8*h12(floor(vWP.xz*90.)))*smoothstep(1.5,7.,d);}
#endif
#ifdef CITY
        if(uNight>0.){float k=floor((vR.y-9.)/30.+.5);vec3 lp=vec3(0.);for(int i=-1;i<=1;i++){float j=k+float(i),sgn=mod(j,2.)<.5?-1.:1.;vec2 d=vec2(vR.x-sgn*7.4,vR.y-9.-j*30.);lp+=vec3(1.,.60,.25)*pow(1.+dot(d,d)/95.,-2.);}reflectedLight.directDiffuse+=lp*diffuseColor.rgb*(uStars>0.?8.:4.)*uNight;reflectedLight.directSpecular+=lp*(.006+gWet*.10)*uNight;}
#endif
        // the eye adapts to the brightest patch: headlights and lamps never burn the road out to white
        if(uNight>0.){float l=dot(reflectedLight.directDiffuse,vec3(.3,.6,.1));reflectedLight.directDiffuse/=1.+uNight*2.2*max(0.,l-.26);l=dot(reflectedLight.directSpecular,vec3(.3,.6,.1));reflectedLight.directSpecular/=1.+uNight*(1.-gWet)*7.*max(0.,l-.05);}
        `)};
    mat.customProgramCacheKey=()=>'road'+Q.det+place.id;
    const E=t.edge,h=t.half,CH=40;this.kerbMat=this.wallMaterial();this.railMat=fx(new THREE.MeshStandardMaterial({metalness:.85,roughness:.5,color:0x9a9c9c,side:THREE.DoubleSide}),{key:'rail',vp:'varying vec2 vU;',v:[['begin_vertex','vU=uv;']],fp:'varying vec2 vU;',f:[['map_fragment',`vec3 rn=texture2D(uNoise,vWP.xz*.21+vWP.y*.4).rgb;float ru=smoothstep(.58,.78,rn.b*.6+rn.g*.45),am=0.;diffuseColor.rgb=mix(diffuseColor.rgb*(.72+.5*rn.g),vec3(.20,.10,.055),ru*.75);
      if(vU.y>9.){float y=vU.y-10.,s=abs(fract(vU.x/4.)-.5)*4.,sp=smoothstep(0.,.02,abs(s-.16));diffuseColor.rgb*=mix(.45,1.,sp);vec2 b=vec2(abs(s-.08)-.035,abs(y-.62)-.045);diffuseColor.rgb*=1.-.45*smoothstep(.016,.008,length(b));float mud=clamp(smoothstep(.62,.44,y+rn.g*.12)+.35*smoothstep(.45,.75,rn.b),0.,1.);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.135,.085),mud*.55);ru=max(ru,mud*.6);am=step(abs(fract(vU.x/12.+.5)-.5)*12.,.05)*step(abs(y-.62),.035);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,.38,.02),am);ru=max(ru,am);}`],['roughnessmap_fragment','roughnessFactor=mix(.34+.35*rn.b,.9,ru);'],['metalnessmap_fragment','metalnessFactor*=1.-ru*.9;']]});
    // pedestrian crossings where side streets meet the avenue
    const zs=this.zebras=[];if(city){const jn=i=>t.kinds[0][(i+N)%N]=='5'||t.kinds[1][(i+N)%N]=='5';for(let i=0;i<N;i++)if(jn(i)&&!jn(i-1)){let k=i;while(jn(k)&&k<i+80)k++;if(k-i>3&&(!zs.length||i*t.ds-zs[zs.length-1]>70)&&i*t.ds>90)zs.push(i*t.ds-5)}}
    const near=Array.from({length:N},(_,i)=>{let k=0;for(let j=1;j<zs.length;j++)if(Math.abs((i+.5)*t.ds-zs[j])<Math.abs((i+.5)*t.ds-zs[k]))k=j;return k}),zeb=(i,f=0)=>zs.length?clamp((i+f)*t.ds-zs[near[i]],-30,30):30; // each segment looks at one crossing only
    this.sections(zeb);const{age,style,soil,rub,solid,edge}=this,lerpA=(A,i,f)=>A[i]+(A[(i+1)%N]-A[i])*f;
    /** One row of vertices across the road, at fraction f of segment i. Kerbs curve into side streets, and drop to the road at crossings. */
    const R0=2.4,row=(o,i,f)=>{const b=lerpA(t.bank,i,f),tb=Math.tan(b),x=t.x[i]+(t.x[i+1]-t.x[i])*f,y=t.y[i]+(t.y[i+1]-t.y[i])*f,z=t.z[i]+(t.z[i+1]-t.z[i])*f,gy=lerpA(t.grade,i,f),s=(i+f)*t.ds;let tx=lerpA(t.tx,i,f),tz=lerpA(t.tz,i,f);const tl=Math.hypot(tx,tz);tx/=tl;tz/=tl;
      const u=[-tz*Math.sin(b)-tx*gy,1,tx*Math.sin(b)-tz*gy],ul=Math.hypot(...u);for(let k=0;k<3;k++)u[k]/=ul;const Z=zeb(i,f),ln=t.line[i]+(t.line[i+1]-t.line[i])*f,rb=lerpA(rub,i,f),so=lerpA(solid,i,f);
      const put=(l,d,n,kz,ks,st,w)=>{o.P.push(x-tz*l,y-l*tb+d+.02,z+tx*l);o.N.push(...n);o.R.push(l,s,ln,w);o.X.push(Z,rb,b,kz);o.T.push(tx,tz,d,so);o.F.push(st,age[i],ks)};
      const side=sd=>{const C=[],k=K[sd][i],S=style[sd][i],w=lerpA(soil[sd],i,f),up=u,out=(a,c=0)=>{const n=[a*-tz*sd+c*tx,Math.sqrt(Math.max(0,1-a*a-c*c)),a*tx*sd+c*tz];return n};
        if(city){const e=edge[sd][i];let sn=0,cs=1,off=0,kh=.03+.085*sstep(2.1,3.1,Math.abs(Z)),ks=s,q=1;if(e){sn=e==3?1:e==1?f:1-f;cs=Math.sqrt(Math.max(0,1-sn*sn));off=R0*(1-cs);if(e==3)kh=0;else ks=e==1?i*t.ds+2.7*Math.asin(sn):(i+1)*t.ds-2.7*Math.asin(sn);sn*=e==2?-1:1;if(e==3){sn=0;cs=1}q=1/Math.max(cs,.3)}
          const K0=6.52+off,L=c=>Math.min(K0+c*q,9.36),fc=out(-cs,sn),ch=out(-cs*.7,sn*.7),wh=l=>e==3?0:lerp(kh-.008,.05,sstep(6.7,8.1,l)),kk=c=>c,add=(c,d,n)=>C.push([L(c),d,n,c,ks]);
          add(-.30,0,up);add(-.03,e==3?0:-.012,up);add(0,e==3?0:-.004,up);add(0,e==3?0:-.004,e==3?up:fc);add(.012,kh-.016,e==3?up:fc);add(.030,kh,e==3?up:ch);add(.034,kh,up);add(.17,kh,up);add(.178,wh(6.7),up);
          for(const[l,m]of[[7.1,0],[7.60,0],[8.16,0],[8.2,0],[8.235,1],[8.70,1],[8.735,0],[9.4,0]]){const lat=Math.max(l,Math.min(9.38,L(.18)+(l-6.9)*.004));const d=wh(lat)+(S==1&&l==7.1?.045:0);C.push([lat,m&&S==3?-.28:l>9?Math.min(d,.02):d,m&&S==3?out(l<8.4?.6:-.6):up,(lat-K0)/q,ks])}C.push([12,-2.1,out(.5),5.5,ks])}
        else{const D=S==1,B=S==3;for(const[l,d,n]of[[6.35,0],[7.2,-.015],[7.94,-.02],[7.97,-.03],[8.15,D?-.20:-.03,.75],[8.30,D?-.27:-.03,.2],[8.55,D?-.27:-.03,-.2],[8.72,D?-.16:-.03,-.75],[8.87,-.02],[9.4,-.06],[12,-2.1,.5]]){const m=B&&l>9?9.35:l;C.push([m,B?(l>9.5?-.9:0):d,B||!n||(!D&&l<9)?up:out(n),l-6.52,s])}}
        return C.map(c=>[c[0]*sd,c[1],c[2],c[3],c[4],S,w*(.10+.90*sstep(1.,6.5,c[0]))])};
      const l=side(-1).reverse(),r=side(1);for(const c of l)put(...c);for(const c of[-5.2,-3,0,3,5.2]){const sd=c<0?-1:1,q=(sd<0?l[l.length-1]:r[0]);const q1=sd<0?l[l.length-2]:r[1],m=(q1[3]-q[3])/Math.abs(q1[0]-q[0]);put(c,0,u,q[3]-(Math.abs(q[0])-Math.abs(c))*m,s,style[sd][i],lerpA(soil[sd],i,f)*(.10+.90*sstep(1.,6.5,Math.abs(c))))}for(const c of r)put(...c);return l.length+r.length+5};
    const key=i=>[age[i],near[i],style[-1][i],style[1][i],city&&edge[-1][i],city&&edge[1][i]].join();const arc=[0,.309,.588,.809,.951,1],posts=[],chev=[];
    const RAIL=[[0,.47],[.035,.495],[.085,.53],[.085,.565],[.02,.605],[.02,.635],[.085,.675],[.085,.71],[.035,.745],[0,.77]];
    for(let s=0;s<N;s+=CH){const e=Math.min(N,s+CH),o={P:[],N:[],R:[],X:[],T:[],F:[]},I=[],rail=new Geo(),wall=new Geo(),onB=i=>i>=t.bridge[0]&&i<=t.bridge[1];let n=0,W=0,pk=null;
      for(let i=s;i<e;i++){const fr=[0,1];if(city){for(const sd of[-1,1]){const q=edge[sd][i];if(q==1||q==2)fr.push(...arc.map(a=>q==1?a:1-a))}const a=zeb(i),b=zeb(i,1);for(const z of[-3.1,-2.6,-2.1,2.1,2.6,3.1])if(a<z&&b>z&&b-a<4)fr.push((z-a)/(b-a))}fr.sort((a,b)=>a-b);const k=key(i);
        fr.forEach((f,m)=>{if(m&&f-fr[m-1]<.004)return;if(!m&&pk==k)return;W=row(o,i,f);if(m)for(let q=0;q<W-1;q++){const a=(n-1)*W+q,b=a+W;I.push(a,a+1,b,a+1,b+1,b)}n++});pk=k}
      const g=new THREE.BufferGeometry();for(const[k,a,m]of[['position','P',3],['normal','N',3],['aR','R',4],['aX','X',4],['aT','T',4],['aF','F',3]])g.setAttribute(k,new THREE.Float32BufferAttribute(o[a],m));g.setIndex(I);g.computeBoundingSphere();const m=new THREE.Mesh(g,mat);m.receiveShadow=true;m.layers.enable(LAYER_REFLECT);m.matrixAutoUpdate=false;m.onBeforeRender=()=>{this.studs.visible=U.uNight.value>0};this.group.add(m);
      const at=(i,l,y)=>{const j=wrap(i,N),tb=Math.tan(t.bank[j]);return[t.x[j]-t.tz[j]*l,t.y[j]-clamp(l,-E,E)*tb+y,t.z[j]+t.tx[j]*l]};
      for(const sd of[-1,1])for(let i=s;i<e;i++){const j=i%N,kd=K[sd][j],lw=E-.42;
        if(kd==0){for(let q=0;q<RAIL.length-1;q++){const a=RAIL[q],b=RAIL[q+1];const A=at(i,sd*(lw-a[0]),a[1]),B=at(i+1,sd*(lw-a[0]),a[1]),C=at(i+1,sd*(lw-b[0]),b[1]),D=at(i,sd*(lw-b[0]),b[1]);const u=(x,y)=>[(i+x)*t.ds,10+y],uv=[u(0,a[1]),u(1,a[1]),u(1,b[1]),u(0,b[1])];sd>0?rail.quad(A,B,C,D,[1,1,1],0,uv):rail.quad(B,A,D,C,[1,1,1],0,[uv[1],uv[0],uv[3],uv[2]])}
          const yaw=Math.atan2(t.tx[j],t.tz[j]);posts.push([...at(i,sd*(lw+.10),.36),yaw])}
        else{const st=kd==2,mk=kd==5?10:kd,H=kd==3?.92:st?1.05:kd==5?.86:.62,w=kd==3?.28:st?.5:kd==5?.42:.26,l0=lw-.06,sg=i*t.ds;const c=[1,1,1];const v=[at(i,sd*l0,-.25),at(i+1,sd*l0,-.25),at(i+1,sd*(l0+(st?.12:0)),H),at(i,sd*(l0+(st?.12:0)),H),at(i+1,sd*(l0+w),H),at(i,sd*(l0+w),H),at(i+1,sd*(l0+w),kd==3?-1.2:-.6),at(i,sd*(l0+w),kd==3?-1.2:-.6)];const uv=(a,b)=>[[sg,a],[sg+t.ds,a],[sg+t.ds,b],[sg,b]];
          const Qd=(a,b,cc,d,u)=>sd>0?wall.quad(v[a],v[b],v[cc],v[d],c,mk,u):wall.quad(v[b],v[a],v[d],v[cc],c,mk,[u[1],u[0],u[3],u[2]]);Qd(0,1,2,3,uv(-.25,H));Qd(3,2,4,5,uv(H,H+w));Qd(5,4,6,7,uv(H+w,H+w+1.2));
          if(K[sd][wrap(i-1,N)]!=kd){const a=[v[0],v[3],v[5],v[7]];wall.quad(...(sd>0?a:a.slice().reverse()),c,mk,[[0,0],[0,H],[w,H],[w,0]])}if(K[sd][wrap(i+1,N)]!=kd){const a=[v[1],v[6],v[4],v[2]];wall.quad(...(sd>0?a:a.slice().reverse()),c,mk,[[0,0],[w,0],[w,H],[0,H]])}
          if(kd==3){for(const y of[1.12,1.32]){const A=at(i,sd*(l0+.12),y),B=at(i+1,sd*(l0+.12),y);rail.tube(A,B,.035,.035,6,c)}rail.tube(at(i,sd*(l0+.12),.9),at(i,sd*(l0+.12),1.33),.03,.03,5,c)}}
        // kerbs through the corners
        const kk=t.k[j],ins=Math.sign(kk)==sd;if(!city&&Math.abs(kk)>1/175&&(ins||Math.abs(kk)>1/95)&&!onB(j)){const a=[at(i,sd*(h+.12),.0),at(i+1,sd*(h+.12),.0),at(i+1,sd*(h+.62),.075),at(i,sd*(h+.62),.075),at(i+1,sd*(h+1.05),-.03),at(i,sd*(h+1.05),-.03)],sg=i*t.ds;const u=(x,y)=>[[sg,x],[sg+t.ds,x],[sg+t.ds,y],[sg,y]];if(sd>0){wall.quad(a[0],a[1],a[2],a[3],[1,1,1],4,u(0,.5));wall.quad(a[3],a[2],a[4],a[5],[1,1,1],4,u(.5,1))}else{wall.quad(a[1],a[0],a[3],a[2],[1,1,1],4,[u(0,.5)[1],u(0,.5)[0],u(0,.5)[3],u(0,.5)[2]]);wall.quad(a[2],a[3],a[5],a[4],[1,1,1],4,[u(.5,1)[1],u(.5,1)[0],u(.5,1)[3],u(.5,1)[2]])}}
        if(!ins&&Math.abs(kk)>1/115&&i%5==0&&!onB(j)){const p=at(i,sd*(E+.35),0);chev.push([...p,Math.atan2(-t.tx[j],-t.tz[j])+sd*.55,sd])}}
      if(rail.i.length){const m=new THREE.Mesh(rail.build(),this.railMat);m.castShadow=m.receiveShadow=true;m.matrixAutoUpdate=false;this.group.add(m)}
      if(wall.i.length){const m=new THREE.Mesh(wall.build(),this.kerbMat);m.castShadow=m.receiveShadow=true;m.matrixAutoUpdate=false;m.layers.enable(LAYER_REFLECT);this.group.add(m)}}
    // posts, in blocks so far ones are culled
    const pg=new THREE.BoxGeometry(.10,.92,.13);const M=new THREE.Matrix4(),q=new THREE.Quaternion(),Y=new THREE.Vector3(0,1,0),one=new THREE.Vector3(1,1,1);
    for(let a=0;a<posts.length;a+=80){const b=posts.slice(a,a+80),im=new THREE.InstancedMesh(pg,this.railMat,b.length);b.forEach((p,i)=>im.setMatrixAt(i,M.compose(new THREE.Vector3(p[0],p[1],p[2]),q.setFromAxisAngle(Y,p[3]),one)));im.computeBoundingSphere();im.castShadow=im.receiveShadow=true;this.group.add(im)}
    this.reflectors(K);this.chevrons(chev);this.gantry();if(!place.map.city){this.bridge();this.houses();this.poles();this.boats();this.stones(K)}}
  /** Height of the pavement above track.pose at lateral position l, for anyone who stands on it. */
  walk(s,l){const t=this.track,i=Math.floor(wrap(s,t.length)/t.ds)%t.N,a=Math.abs(l),d=l<0?-1:1;return!t.kinds||a<6.56||this.edge[d][i]?.02:a<6.7?.13:.02+lerp(.107,.05,sstep(6.7,8.1,a))}
  /** Things that change along the lap: age of the surface, tyre rubber, soil from side streets, the solid centre line, and what lies between the kerb and the wall. */
  sections(zeb){const t=this.track,N=t.N,K=this.K,city=!!t.kinds,r=rng(city?41:97),A=()=>new Float32Array(N+1);const age=this.age=A(),solid=this.solid=A(),rub=A();
    const ages=city?[.52,.16,.66,.36,.80,.05,.58,.44]:[.62,.90,.30,.74,.10,.96,.55,.82];for(let i=0,k=0;i<N;k++){const L=34+r()*92|0;for(let j=i;j<i+L&&j<N;j++)age[j]=ages[k%8]+(r(),.0007*(k%13));i+=L}
    for(let i=0;i<N;i++){const v=t.speed[i],a=(t.speed[(i+4)%N]**2-v*v)/(8*t.ds),lat=v*v*Math.abs(t.lk[i]);rub[i]=clamp(Math.max(-a/8,(lat-7)/7*(a>.4?1:.55)));solid[i]=Math.abs(t.k[i])>1/150||Math.abs(zeb(i))<24?1:0}
    const R=this.rub=A();for(let i=0;i<N;i++){let q=0;for(let o=-5;o<=5;o++)q+=rub[wrap(i+o,N)]/11;R[i]=q}
    this.soil={};this.style={};this.edge={};for(const s of[-1,1]){const S=this.soil[s]=A(),Y=this.style[s]=new Uint8Array(N+1),E=this.edge[s]=new Uint8Array(N+1),k=K[s],op=i=>k[wrap(i,N)]==5;
      if(!city){for(let i=0;i<N;i++)Y[i]=i>=t.bridge[0]&&i<t.bridge[1]?3:k[i]==2||k[i]==1?1:0;continue}
      for(let i=0;i<N;i++){let d=14;for(let o=0;o<14;o++)if(op(i+o)||op(i-o)){d=o;break}S[i]=clamp(1-d*t.ds/19);if(op(i))E[i]=!op(i-1)?1:!op(i+1)?2:3}
      // 1 planted strip, 2 covered drain, 3 open drain; the choice holds from one side street to the next
      for(let i=0;i<N;){if(op(i)){i++;continue}let L=1;const c=k[i]==0;while(i+L<N&&!op(i+L)&&(k[i+L]==0)==c&&L<70)L++;const y=r()<(c?.55:.85)?(c?1:2):0;Y.fill(y,i,i+L);if(y==2&&L>16)for(let j=i+5;j<i+L-5;j++)if(((j-i)/11|0)%3==1&&Math.abs(zeb(j))>9)Y[j]=3;i+=L}}}
  /** Studs on the road and reflectors on the rails, seen as points of light in the headlights. */
  reflectors(K){const t=this.track,P=[],C=[],q={},put=(s,l,y,c)=>{t.pose(s,l,q);P.push(q.x,q.y+y,q.z);C.push(...c)},W=[1,.98,.92],Y=[1,.62,.10],R=[1,.10,.05],e=t.kinds?5.84:4.97,zb=s=>this.zebras.some(z=>Math.abs(t.delta(s,z))<4.2);
    for(let s=0;s<t.length-9;s+=18)if(!zb(s)){put(s,0,.035,W);put(s,e,.035,Y);put(s,-e,.035,R)}for(let s=0;s<t.length-6;s+=12)for(const d of[-1,1])if(K[d][Math.round(s/t.ds)%t.N]==0)put(s,d*(t.edge-.52),.62,d>0?Y:W);
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('aC',new THREE.Float32BufferAttribute(C,3));const hp={value:new THREE.Vector4(0,-1e4,0,0)},hd={value:new THREE.Vector3(0,0,1)},uH={value:720};
    const m=this.studs=new THREE.Points(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor,uniforms:{...U,hp,hd,uH},vertexShader:`attribute vec3 aC;varying vec3 vL;uniform vec4 hp;uniform vec3 hd;uniform float uH;${COMMON}void main(){vec3 L=position-hp.xyz,v=position-cameraPosition;float d=length(L),e=length(v),c=dot(L/d,hd);float I=hp.w*smoothstep(.80,.97,c)*step(1.,d)*smoothstep(130.,40.,d);if(I<.002){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;vL=vec3(0.);return;}
        gl_Position=projectionMatrix*viewMatrix*vec4(position-v/e*.12,1.);float s=uH*projectionMatrix[1][1]*.055/e,k=max(s,uH/620.);gl_PointSize=k*2.6;vL=aC*I*min(1.,s*s/(k*k)*5.+.16)*(1.-fogAmt(cameraPosition,v/e,e));}`,fragmentShader:'varying vec3 vL;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vL*pow(max(0.,1.-d),1.4),1.);}'}));
    let head=null;m.frustumCulled=false;m.visible=false;m.renderOrder=7;m.matrixAutoUpdate=false;m.onBeforeRender=r=>{head??=this.scene.children.find(o=>o.isSpotLight);uH.value=r.getRenderTarget()?.height??720;if(head){hp.value.set(head.position.x,head.position.y,head.position.z,head.visible?U.uStars.value?1.5:3.2:0);hd.value.subVectors(head.target.position,head.position).normalize()}};this.group.add(m)}
  /** Painted walls, stone walls, parapets, kerbs and houses share one procedural masonry material. */
  wallMaterial(){return fx(new THREE.MeshStandardMaterial({roughness:.9,vertexColors:true}),{key:'wall'+this.Q.det,vp:'attribute float aK;varying float vK;varying vec2 vU;varying vec3 vNw;',v:[['begin_vertex','vK=aK;vU=uv;vNw=normal;']],fp:'varying float vK;varying vec2 vU;varying vec3 vNw;vec3 wBump;uniform highp sampler2DArray uRd;',u:{uRd:this.uRd},f:[['map_fragment',/*glsl*/`
      vec3 n1=texture2D(uNoise,vU*vec2(.11,.17)).rgb,n2=texture2D(uNoise,vU*.47+.2).rgb;vec3 col=vec3(.5);float rg=.9;wBump=vec3(0.);float em=0.;int K=int(vK+.5);float dst=length(vWP-cameraPosition);
      if(K==0){col=diffuseColor.rgb*(.80+.35*n2.g);}
      else if(K==1){vec4 C=texture(uRd,vec3(vU*.5,2.));float b=vU.x/1.5,st=mod(floor(b),2.),f=abs(fract(b)-.5);float ch=smoothstep(.60,.78,n2.b*.55+C.a*.30+n1.g*.2+.12*smoothstep(.46,.5,f));col=mix(mix(vec3(.028),vec3(.62,.61,.575),st)*(.72+.42*C.b),vec3(.34,.32,.29)*(.4+C.b),ch);col*=1.-.75*smoothstep(.489,.495,f);col=mix(col,vec3(.21,.120,.075),smoothstep(.34,-.10,vU.y+n2.g*.30-.12)*.72);wBump=vec3((C.rg*2.-1.)*.5,0.);rg=mix(.62,.9,ch);}
      else if(K==2){vec4 S=texture(uRd,vec3(vU*.5,1.)),C=texture(uRd,vec3(vU*.5,2.));col=mix(vec3(.255,.225,.190),vec3(.275,.260,.240),smoothstep(.35,.65,n1.g))*(.18+1.35*S.b)*(.85+.3*n2.b);col=mix(col,vec3(.060,.080,.026)*(.4+S.b),smoothstep(.54,.76,n1.g*.7+.35*n2.b-.10*vU.y)*.62);col=mix(col,vec3(.19,.095,.055)*(.5+S.b),smoothstep(.30,-.15,vU.y+n2.g*.2-.05)*.6);wBump=vec3((S.rg*2.-1.)*1.15,0.);rg=.92;
        if(vNw.y>.75){col=vec3(.36,.345,.315)*(.42+.9*C.b)*(.75+.45*n2.g);col*=1.-.6*smoothstep(.495,.498,abs(fract(vU.x/2.)-.5));wBump=vec3((C.rg*2.-1.)*.7,0.);}}
      else if(K==3){vec4 C=texture(uRd,vec3(vU*.5,2.));col=vec3(.385,.370,.340)*(.45+.95*C.b)*(.74+.45*n2.g);col*=1.-.45*smoothstep(.5,.75,texture2D(uNoise,vU*vec2(.6,.05)).g)*smoothstep(1.4,.2,vU.y);wBump=vec3((C.rg*2.-1.)*.7,0.);}
      else if(K==4){vec4 C=texture(uRd,vec3(vU*.5,2.));float st=mod(floor(vU.x),2.),f=abs(fract(vU.x)-.5);float ch=smoothstep(.50,.72,n2.b*.6+C.a*.25+n1.g*.25);col=mix(mix(vec3(.027),vec3(.62,.61,.575),st)*(.75+.4*C.b),vec3(.33,.31,.28)*(.4+C.b),ch*.8);col*=1.-.7*smoothstep(.485,.495,f);col=mix(col,vec3(.055),smoothstep(.45,.75,n2.g*.6+n1.b*.45)*.55);wBump=vec3((C.rg*2.-1.)*.5,0.);rg=.66;}
      else if(K==5){col=diffuseColor.rgb*(.78+.4*n2.g);col=mix(col,vec3(.33,.17,.10),smoothstep(1.0,.0,vU.y+n1.g*.5-.25)*.75);col*=1.-.25*smoothstep(.6,.8,n1.b);}
      else if(K==6){float w=sin(vU.x*41.);float aa=smoothstep(70.,15.,dst);col=diffuseColor.rgb*(.75+.45*n1.g);col=mix(col,vec3(.23,.10,.05),smoothstep(.52,.72,n2.b*.5+n1.b*.55)*.7);wBump=vec3(cos(vU.x*41.)*.55*aa,0.,0.);col*=1.-.18*(1.-w)*aa;rg=.55;}
      else if(K==7){vec2 f=abs(fract(vU)-.5);col=vec3(.03,.035,.04);float fr=step(.42,max(f.x,f.y))+step(abs(fract(vU.x)-.5),.03);col=mix(col,vec3(.30,.20,.12),min(fr,1.));rg=mix(.12,.8,min(fr,1.));em=(1.-min(fr,1.));}
      else if(K==8){col=vec3(.17,.105,.06)*(.6+.8*texture2D(uNoise,vU*vec2(2.,.15)).g);}
      else if(K==11){float lf=texture2D(uNoise,vWP.xz*.55+vWP.y*.4).g,l2=texture2D(uNoise,vWP.zx*1.9+vWP.y*1.3).b;col=mix(vec3(.022,.060,.012),vec3(.085,.170,.030),lf*.6+l2*.5)*(.55+.55*vU.y);wBump=(vec3(l2,lf,h12(floor(vWP.xz*24.)+floor(vWP.y*24.)))-.5)*.9*smoothstep(60.,8.,dst);rg=.8;}
      else if(K==10){float bl=vU.x/1.8,id=floor(bl),f=fract(bl);float h=mod(id,3.);col=h<.5?vec3(.012,.215,.440):h<1.5?vec3(.640,.440,.018):vec3(.022,.180,.070);col*=.78+.4*n2.g;col=mix(col,vec3(.58,.57,.54),step(.62,vU.y)*step(vU.y,.74));col*=1.-.7*smoothstep(.47,.495,abs(f-.5));col=mix(col,vec3(.12,.10,.09),smoothstep(.5,.75,n2.b*.65+n1.g*.45)*.5);rg=.5;}
      else if(K==9){col=mix(vec3(.24,.205,.175),vec3(.13,.115,.10),n2.b);}
      diffuseColor.rgb=col*(1.-.35*uWet);`],['roughnessmap_fragment','roughnessFactor=mix(rg,rg*.45,uWet);'],['normal_fragment_maps','if(K>0&&K<7&&abs(wBump.x)+abs(wBump.y)>.02&&dst<90.){vec3 dx=dFdx(vWP),dy=dFdy(vWP);vec2 du=dFdx(vU),dv=dFdy(vU);vec3 gx=dx*du.x+dy*dv.x,gy=dx*du.y+dy*dv.y;float a=dot(gx,gx),b=dot(gy,gy),k=smoothstep(90.,30.,dst);if(a>1e-14&&b>1e-14)normal=normalize(normal+(viewMatrix*vec4((normalize(gx)*(K==6?-wBump.x:wBump.x)+normalize(gy)*wBump.y)*k,0.)).xyz);}'],['emissivemap_fragment','totalEmissiveRadiance+=vec3(1.,.62,.28)*em*uNight*2.2;if(uLamp>0.)totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.58,.24)*uNight*.55;']]})}
  add(geo,mat=this.kerbMat,refl=true){const m=new THREE.Mesh(geo.build?geo.build():geo,mat);m.castShadow=m.receiveShadow=true;m.matrixAutoUpdate=false;if(refl)m.layers.enable(LAYER_REFLECT);this.group.add(m);return m}
  bridge(){const t=this.track,G=new Geo(),[a,b]=t.bridge,E=t.edge;const at=(i,l,y)=>{const j=wrap(i,t.N);return[t.x[j]-t.tz[j]*l,t.y[j]-l*Math.tan(t.bank[j])+y,t.z[j]+t.tx[j]*l]};const C=[1,1,1];
    for(let i=a-1;i<b+1;i++){const u=[[i*3,0],[i*3+3,0],[i*3+3,1],[i*3,1]];G.quad(at(i,E,-.9),at(i,3.2,-1.1),at(i+1,3.2,-1.1),at(i+1,E,-.9),C,3,u);G.quad(at(i,-3.2,-1.1),at(i,-E,-.9),at(i+1,-E,-.9),at(i+1,-3.2,-1.1),C,3,u);for(const s of[1,-1]){const o=[at(i,s*3.2,-1.1),at(i+1,s*3.2,-1.1),at(i+1,s*2.8,-3.2),at(i,s*2.8,-3.2)];s<0?G.quad(o[1],o[0],o[3],o[2],C,3,u):G.quad(...o,C,3,u)}G.quad(at(i,2.8,-3.2),at(i,-2.8,-3.2),at(i+1,-2.8,-3.2),at(i+1,2.8,-3.2),C,3,u)}
    for(let i=a+5;i<b-2;i+=11){const j=wrap(i,t.N),p=at(i,0,-3.2),gy=Math.min(this.ground(p[0],p[2]),0)-2,hh=p[1]-gy;const M=new THREE.Matrix4().compose(new THREE.Vector3(p[0],gy+hh/2,p[2]),new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.atan2(t.tx[j],t.tz[j])),new THREE.Vector3(1,1,1));G.box(M,5.4,hh,1.5,C,3,15);const M2=M.clone().setPosition(p[0],p[1]-.4,p[2]);G.box(M2,7.2,.8,2.1,C,3)}
    this.add(G)}
  houses(){const t=this.track,G=new Geo(),W=[[.62,.50,.34],[.60,.33,.20],[.66,.63,.55],[.38,.47,.42],[.55,.42,.30],[.50,.22,.15],[.68,.58,.36]],RF=[[.40,.16,.10],[.36,.35,.34],[.45,.20,.12],[.20,.25,.33],[.30,.28,.26]];
    for(const[hx,hz,yaw,seed]of t.houses){const r=rng(seed*7+3),w=7+r()*4,d=5.4+r()*2,h=2.7+r()*.5,col=W[r()*W.length|0],rf=RF[r()*RF.length|0];let gy=-1e9;for(const a of[-1,0,1])for(const b of[-1,0,1])gy=Math.max(gy,this.ground(hx+a*w*.4,hz+b*d*.4));gy+=.15;const M=new THREE.Matrix4().makeRotationY(yaw).setPosition(hx,gy,hz);const T=(x,y,z)=>{const v=new THREE.Vector3(x,y,z).applyMatrix4(M);return[v.x,v.y,v.z]};const B=(x,y,z,sx,sy,sz,c,k,f)=>G.box(M.clone().multiply(new THREE.Matrix4().makeTranslation(x,y,z)),sx,sy,sz,c,k,f);
      B(0,-1.4,0,w+.5,2.9,d+.5,[1,1,1],2,31);B(0,h/2,0,w,h,d,col,5,15);const rh=d*.27+.4,ov=.65;
      for(const s of[1,-1]){const q=[T(-w/2-ov,h-.12,s*(d/2+ov+(s>0?1.3:0))),T(w/2+ov,h-.12,s*(d/2+ov+(s>0?1.3:0))),T(w/2+ov,h+rh,0),T(-w/2-ov,h+rh,0)];const sl=Math.hypot(d/2+ov,rh);const u=[[0,0],[w+1.3,0],[w+1.3,sl],[0,sl]];s>0?G.quad(...q,rf,6,u):G.quad(q[1],q[0],q[3],q[2],rf,6,[u[1],u[0],u[3],u[2]]);const o=q.map(p=>[p[0],p[1]-.07,p[2]]);s>0?G.quad(o[1],o[0],o[3],o[2],[.2,.15,.1],8,u):G.quad(...o,[.2,.15,.1],8,u)}
      for(const s of[1,-1]){const a=T(s*w/2,h,-d/2),b=T(s*w/2,h,d/2),c=T(s*w/2,h+rh*.93,0);const u=[[0,h],[d,h],[d/2,h+rh],[d/2,h+rh]];s>0?G.quad(b,a,c,c,col,5,u):G.quad(a,b,c,c,col,5,u)}
      const fz=d/2+.02;const pane=(x,y,sx,sy,k)=>G.quad(T(x-sx/2,y-sy/2,fz),T(x+sx/2,y-sy/2,fz),T(x+sx/2,y+sy/2,fz),T(x-sx/2,y+sy/2,fz),[1,1,1],k,[[0,0],[1,0],[1,1],[0,1]]);pane(0,1.05,.95,2.1,8);pane(-w*.30,1.55,1.15,1.05,7);pane(w*.30,1.55,1.15,1.05,7);for(const s of[-1,1]){const x=s*(w/2+.12);const q=[T(x*.96,1.05,-.55),T(x*.96,1.05,.55),T(x*.96,2.05,.55),T(x*.96,2.05,-.55)];s<0?G.quad(...q,[1,1,1],7):G.quad(q[1],q[0],q[3],q[2],[1,1,1],7)}
      for(const x of[-w/2+.2,-w*.12,w*.12,w/2-.2])G.tube(T(x,-.1,d/2+1.45),T(x,h-.15,d/2+1.45),.07,.06,6,[.3,.2,.12],8)}
    this.houseMesh=this.add(G)}
  poles(){const t=this.track,G=new Geo(),L=[];let last=null;for(let i=8;i<t.N;i+=14){if((i>=t.bridge[0]-4&&i<=t.bridge[1]+4)||(this.vil[i]<1&&i>700&&i<1500)){last=null;continue}const l=t.edge+2.6,x=t.x[i]-t.tz[i]*l,z=t.z[i]+t.tx[i]*l,y=this.ground(x,z),top=y+8.2;G.tube([x,y-.6,z],[x+.05,top,z],.15,.10,7,[1,1,1],8);const tx=-t.tz[i],tz=t.tx[i];G.tube([x-tx*.95,top-.5,z-tz*.95],[x+tx*.95,top-.5,z+tz*.95],.055,.055,4,[1,1,1],8);const w=[-.85,0,.85].map(o=>[x+tx*o,top-.36+(o?0:.5),z+tz*o]);if(last)for(let k=0;k<3;k++){const a=last[k],b=w[k];let pr=a;for(let s=1;s<=8;s++){const f=s/8,p=[lerp(a[0],b[0],f),lerp(a[1],b[1],f)-Math.sin(f*Math.PI)*.9,lerp(a[2],b[2],f)];L.push(...pr,...p);pr=p}}last=w}
    this.add(G,this.kerbMat,false);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(L,3));const m=new THREE.LineSegments(g,fx(new THREE.LineBasicMaterial({color:0x0a0b0c}),{key:'wire'}));m.matrixAutoUpdate=false;this.group.add(m)}
  chevrons(list){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');x.fillStyle='#c9c9c4';x.fillRect(0,0,128,128);x.fillStyle='#b01414';x.beginPath();x.moveTo(20,10);x.lineTo(62,10);x.lineTo(108,64);x.lineTo(62,118);x.lineTo(20,118);x.lineTo(66,64);x.fill();const mk=f=>{const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=THREE.RepeatWrapping;t.repeat.x=f;t.anisotropy=8;return t};
    for(const s of[-1,1]){const L=list.filter(p=>p[4]==s);const g=new THREE.PlaneGeometry(.95,.95);g.translate(0,1.55,0);const m=new THREE.InstancedMesh(g,fx(new THREE.MeshStandardMaterial({map:mk(s>0?1:-1),roughness:.35,side:THREE.DoubleSide}),{key:'chev'}),L.length);const p=new THREE.InstancedMesh(new THREE.BoxGeometry(.07,1.7,.07).translate(0,.7,-.05),this.railMat,L.length);const M=new THREE.Matrix4();L.forEach((v,i)=>{M.makeRotationY(v[3]).setPosition(v[0],v[1],v[2]);m.setMatrixAt(i,M);p.setMatrixAt(i,M)});for(const q of[m,p]){q.castShadow=q.receiveShadow=true;q.frustumCulled=false;this.group.add(q)}}}
  /** A whitewashed stone every kilometre along the lake road, on both sides, with the number facing the traffic. */
  stones(K){const t=this.track,n=Math.floor(t.length/1000),G=new Geo(),M=new THREE.Matrix4(),cv=document.createElement('canvas');cv.width=128*(n+1);cv.height=256;const x=cv.getContext('2d');x.fillStyle='#c9c6bb';x.fillRect(0,0,cv.width,256);x.textAlign='center';
    for(let k=1;k<=n;k++){const c=k*128+64;x.fillStyle='#e6b21c';x.fillRect(k*128,0,128,62);x.fillStyle='#17181a';x.font='700 44px "Saira Condensed"';x.fillText('KM',c,122);x.font='800 104px "Saira Condensed"';x.fillText(k,c,212);
      for(const d of[-1,1]){let i=Math.round(k*1000/t.ds);while((i>=t.bridge[0]-2&&i<=t.bridge[1]+2)||K[d][i%t.N]==5)i++;const rail=K[d][i%t.N]==0,p=t.pose(i*t.ds,d*(rail?9.5:9.12)),o=G.k.length;M.makeRotationY(p.yaw+(d>0?Math.PI:0)).setPosition(p.x,p.y+(rail?.86:.36),p.z);G.box(M,.36,.86,.20,[1,1,1],0,55);
        for(let v=o;v<G.k.length;v+=4)for(let j=0;j<4;j++){const f=v==o,b=v==o+4,a=j==1||j==2,h=j>1;G.u[(v+j)*2]=(f?(k*128+(a?126:2)):8+a*110)/cv.width;G.u[(v+j)*2+1]=f?(h?1:-.25):b||h?.02+h*.2:.02}
        // behind a guard rail the stone stands on a post, so the number shows above the rail
        if(rail){const v=G.k.length;M.setPosition(p.x,p.y-.05,p.z);G.box(M,.30,1.1,.16,[1,1,1],0,51);for(let j=v;j<G.k.length;j++)G.u[j*2]=.02,G.u[j*2+1]=.02}}}
    // splashed red earth at the foot, chips and grime come from the wear in the vertex colours and the noise map
    for(let v=0;v<G.k.length;v++)if(G.p[v*3+1]<1e9){const h=(v&3)<2;G.c[v*3]*=h?.62:1;G.c[v*3+1]*=h?.42:1;G.c[v*3+2]*=h?.30:1}
    const tx=new THREE.CanvasTexture(cv);tx.colorSpace=THREE.SRGBColorSpace;tx.anisotropy=8;const m=new THREE.Mesh(G.build(),fx(new THREE.MeshStandardMaterial({map:tx,vertexColors:true,roughness:.85}),{key:'kmstone',f:[['color_fragment','vec3 kn=texture2D(uNoise,vWP.xz*.9+vWP.y*vec2(1.3,.7)).rgb;diffuseColor.rgb*=.66+.42*kn.g;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.285,.26),smoothstep(.62,.72,kn.b)*.8);']]}));m.castShadow=m.receiveShadow=true;m.matrixAutoUpdate=false;this.group.add(m)}
  gantry(){const t=this.track,G=new Geo(),p=t.pose(1.2,0),M=new THREE.Matrix4().makeRotationY(p.yaw+Math.PI).setPosition(p.x,p.y,p.z);const T=(x,y,z)=>{const v=new THREE.Vector3(x,y,z).applyMatrix4(M);return[v.x,v.y,v.z]};const X=t.edge+.55,H=7.2,c=[.55,.56,.58];
    for(const s of[-1,1]){for(const[a,b]of[[-.35,-.35],[.35,-.35],[-.35,.35],[.35,.35]])G.tube(T(s*X+a,-.6,b),T(s*X+a,H+.9,b),.05,.05,6,c);for(let y=0;y<H+.6;y+=.8)for(const[a,b,d,e]of[[-.35,-.35,.35,-.35],[.35,-.35,.35,.35],[.35,.35,-.35,.35],[-.35,.35,-.35,-.35]])G.tube(T(s*X+a,y,b),T(s*X+d,y+.8,e),.022,.022,4,c)}
    for(const y of[H,H+.8])for(const z of[-.35,.35])G.tube(T(-X-.35,y,z),T(X+.35,y,z),.05,.05,6,c);for(let x=-X;x<X;x+=.8)for(const z of[-.35,.35])G.tube(T(x,H,z),T(x+.8,H+.8,z),.022,.022,4,c);this.add(G,this.railMat);
    const cv=document.createElement('canvas');cv.width=2048;cv.height=256;const k=cv.getContext('2d');k.fillStyle='#0b6fa8';k.fillRect(0,0,2048,256);k.fillStyle='#e8bd0c';k.fillRect(0,196,2048,30);k.fillStyle='#1c6b3c';k.fillRect(0,226,2048,30);k.fillStyle='#f4f4ef';k.font='800 150px "Saira Condensed",sans-serif';k.textAlign='center';k.textBaseline='middle';k.fillText(place.map.banner,1024,104);for(let s of[0,1])for(let i=0;i<8;i++)for(let j=0;j<5;j++)if((i+j)%2){k.fillStyle='#f4f4ef';k.fillRect(s*(2048-312)+i*39,j*39,39,39)}
    const tx=new THREE.CanvasTexture(cv);tx.colorSpace=THREE.SRGBColorSpace;tx.anisotropy=8;const bm=fx(new THREE.MeshStandardMaterial({map:tx,roughness:.7,side:THREE.FrontSide}),{key:'banner'});for(const s of[1,-1]){const g=new THREE.PlaneGeometry(X*2-.4,2.05);if(s<0)g.rotateY(Math.PI);g.translate(0,H+.35,s*.46);g.applyMatrix4(M);this.add(g,bm)}
    // feather flags along the grid
    const fg=new THREE.PlaneGeometry(.95,3.9,8,14);const P=fg.attributes.position;for(let i=0;i<P.count;i++){const v=P.getY(i)/3.9+.5;P.setX(i,(P.getX(i)+.475)*(v>.86?Math.sqrt(Math.max(0,1-((v-.86)/.14)**2)):.75+.25*Math.min(1,v*2)))}fg.translate(.04,3.1,0);const n=26,F=new THREE.InstancedMesh(fg,fx(new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:.8}),{key:'flag',vp:'uniform float uTime,uWind;varying float vL;',v:[['begin_vertex',`float ph=instanceMatrix[3].x*.7+instanceMatrix[3].z*.3;transformed.z+=sin(uTime*5.+transformed.x*5.+position.y*1.4+ph)*.16*transformed.x*uWind;transformed.x*=1.-.06*sin(uTime*3.+ph);`]]}),n),Pg=new THREE.InstancedMesh(new THREE.CylinderGeometry(.022,.03,5.2,6).translate(0,2.55,0),this.railMat,n);const m=new THREE.Matrix4(),cs=[0x0b86c4,0xe8bd0c,0x1f7a45];for(let i=0;i<n;i++){const s=(i%2?1:-1),q=t.pose(-6-(i>>1)*8.5,s*(t.edge+1.3));m.makeRotationY(-.6+q.yaw*.0).setPosition(q.x,q.y-.1,q.z);F.setMatrixAt(i,m);Pg.setMatrixAt(i,m);F.setColorAt(i,new THREE.Color(cs[(i>>1)%3]))}for(const q of[F,Pg]){q.castShadow=q.receiveShadow=true;q.frustumCulled=false;this.group.add(q)}}
  boats(){ // the three-hulled fishing boats of Lake Kivu
    const G=new Geo(),hull=(ox,len)=>{const n=12,cols=[.30,.20,.13];let pr=null;for(let i=0;i<=n;i++){const f=i/n*2-1,w=.52*Math.sqrt(Math.max(0,1-f*f*f*f))+.02,y=.62+.75*Math.pow(Math.abs(f),3.2),z=f*len/2;const r=[[ox-w,y,z],[ox-w*.72,.0+.4*f*f*f*f,z],[ox,-.22+.6*f*f*f*f,z],[ox+w*.72,.0+.4*f*f*f*f,z],[ox+w,y,z]];if(pr)for(let j=0;j<4;j++){G.quad(pr[j],pr[j+1],r[j+1],r[j],cols,8,[[j,i],[j+1,i],[j+1,i+1],[j,i+1]]);G.quad(pr[j+1],pr[j],r[j],r[j+1],cols,8,[[j,i],[j+1,i],[j+1,i+1],[j,i+1]])}pr=r}};hull(0,8.5);hull(-3,7.2);hull(3,7.2);for(const z of[-1.6,1.4])G.tube([-3.6,.95,z],[3.6,.95,z],.07,.07,5,[1,1,1],8);for(const[z,s]of[[3,1],[-3,-1]])for(const x of[-1.5,0,1.5])G.tube([x*.6,.8,z*.6],[x*3,3.6,z+s*8],.05,.03,5,[1,1,1],8);
    const P=[[-640,300,.5],[-705,250,.9],[-610,-60,2.2],[-820,-330,1.2],[-560,-560,.2],[-900,60,1.8],[-760,470,2.7]];const m=this.boatMesh=new THREE.InstancedMesh(G.build(),fx(new THREE.MeshStandardMaterial({color:0x4a2f1c,roughness:.8}),{key:'boat',vp:'uniform float uTime;',v:[['begin_vertex','float bp=instanceMatrix[3].x;transformed.y+=sin(uTime*.9+bp)*.07+position.x*.02*sin(uTime*.7+bp)+position.z*.012*sin(uTime*.8+bp*2.);']]}),P.length);const M=new THREE.Matrix4();P.forEach((p,i)=>m.setMatrixAt(i,M.makeRotationY(p[2]).setPosition(p[0],0,p[1])));m.castShadow=true;m.frustumCulled=false;m.layers.enable(LAYER_REFLECT);this.group.add(m)}
}
