// Car rendering: every car shares instanced meshes at three levels of detail. Also tyre smoke, sparks, rain and skid marks.
import {THREE,U,fx,COMMON,loadJSON,texture,clamp,lerp,rng} from './core.js';import {carModel} from './car-mesh.js';
export const PAINTS=[['Kivu blue',0x0a55b8],['Sunrise yellow',0xe0a008],['Volcano red',0xa30c0c],['Tea green',0x0b5a35],['Mist white',0xc9cdd0],['Lava black',0x101216]];
// ---------------------------------------------------------------- how the car looks
// Every vertex has a material number (the list is in tools/build_car.py). All opaque parts share one shader that looks the number up here.
const TABLE=[ // number, colour, roughness, metalness
  [1,[.020,.021,.023],.42,.55],[2,[.016,.016,.017],.62,0],[3,[.020,.020,.021],.70,.4],[4,[.020,.020,.022],.95,0],[5,[.050,.012,.008],.52,0],[6,[.42,.43,.45],.30,1],[7,[.85,.86,.88],.03,1],[8,[.010,.010,.011],.50,.3],[9,[.46,.44,.41],.26,1],[10,[.014,.014,.015],.97,0],[11,[.017,.017,.019],.70,0],[12,[.004,.004,.005],.12,0],[13,[.80,.80,.78],.42,0],[14,[.82,.52,.02],.42,0],[15,[.03,.05,.13],.86,0],[16,[.018,.018,.02],.74,0],[17,[.70,.70,.68],.16,0],[18,[.02,.022,.03],.05,.6],[19,[.018,.018,.020],.88,0],[20,[.020,.021,.023],.22,.2],[21,[.07,.072,.08],.20,1],[22,[.6,.6,.62],.2,1],[23,[.05,.006,.004],.35,0],
  [30,[.45,.46,.48],.18,0],[31,[.10,.11,.13],.04,.7],[32,[.16,.004,.003],.12,0],[33,[.30,.10,.008],.14,0],[34,[.35,.35,.36],.14,0],[35,[.16,.004,.003],.14,0],[40,[.40,.41,.43],.24,1],[41,[.05,.05,.053],.42,.8],[42,[.36,.35,.34],.34,1],[43,[.70,.40,.01],.30,.1],[44,[.014,.014,.0145],.88,0],[45,[.015,.015,.0155],.72,0],[46,[.20,.20,.21],.30,1]];
const v4=a=>`vec4(${a.map(v=>v.toFixed(4)).join()})`,PAL=(()=>{const c=Array.from({length:48},()=>[0,0,0,.6]),m=Array(48).fill(0);for(const[i,k,r,e]of TABLE){c[i]=[...k,r];m[i]=e}return`const vec4 PAL[48]=vec4[48](${c.map(v4).join()});const float MET[48]=float[48](${m.map(v=>v.toFixed(2)).join()});`})();
// per car: accent colour (seats, calipers, livery), rim colour, helmet and suit. The player is car 0.
const lin=h=>{const c=new THREE.Color(h);return`vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`},arr=(n,a)=>`const vec3 ${n}[6]=vec3[6](${a.map(lin).join()});`;
const LOOK=arr('ACC',[0xd99a12,0xf2efe6,0xe8b21a,0xf3f1ea,0xc22b12,0xd8541a])+arr('RIMC',[0x9da1a8,0x8a5d28,0x15161a,0xb9bcc0,0x24262b,0xd2d4d6])+arr('SUITC',[0x20304f,0x7c1712,0x14352a,0x2a2b30,0x5a4410,0x31204a])+arr('HELC',[0xe9e6dc,0xd9a514,0xeceae2,0x17191d,0xe6e2d8,0xb3260f]);
const NUMBERS=['',  '7','12','24','31','58'],PLATES=['RZA 100 K','RZB 417 D','RZC 256 M','RZD 803 F','RZE 672 B','RZF 938 H']; // letters far beyond the issued series, so these plates belong to nobody
const GL=/*glsl*/`
varying vec3 vP,vNl;varying vec2 vU;varying float vA,vH;flat varying vec4 vI,vS,vO;flat varying vec3 vC;`;
const FRAG=/*glsl*/GL+`
uniform samplerCube uCube;uniform float uCubeOn,uCubeL;uniform sampler2D uBake,uUnder,uFlake,uTread,uSign,uDash;
${PAL}${LOOK}
vec3 c2w(vec3 d){float s=sin(vO.w),c=cos(vO.w);return vec3(c*d.x+s*d.z,d.y,-s*d.x+c*d.z);}
vec3 w2c(vec3 d){float s=sin(vO.w),c=cos(vO.w);return vec3(c*d.x-s*d.z,d.y,s*d.x+c*d.z);}
vec3 c2v(vec3 d){
#ifdef CAR_WHEEL
float c=cos(vF.x),s=sin(vF.x);d=vec3(d.x,c*d.y-s*d.z,s*d.y+c*d.z); // the wheel has turned since its patterns were drawn
#endif
return mat3(viewMatrix)*c2w(d);}
float ao1=1.,coat=1.,env1=1.;vec3 glow=vec3(0.);
// the pair of car axes a patch of skin faces, for patterns that have no texture layout
void plane(vec3 n,out vec3 a,out vec3 b){vec3 k=abs(n);if(k.y>k.x&&k.y>k.z){a=vec3(1.,0.,0.);b=vec3(0.,0.,1.);}else if(k.x>k.z){a=vec3(0.,0.,1.);b=vec3(0.,1.,0.);}else{a=vec3(1.,0.,0.);b=vec3(0.,1.,0.);}}
vec3 bump(vec3 n,float h){vec3 p=-vViewPosition,x=dFdx(p),y=dFdy(p);vec3 r1=cross(y,n),r2=cross(n,x);float d=dot(x,r1);vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2);return normalize((abs(d)+1e-12)*n-g);}
float hexd(vec2 p){vec2 r=vec2(1.,1.7320508),h=r*.5;vec2 a=mod(p,r)-h,b=mod(p-h,r)-h;vec2 g=dot(a,a)<dot(b,b)?a:b;g=abs(g);return .5-max(dot(g,vec2(.5,.8660254)),g.x);}
// imigongo: the nested zigzag pattern of eastern Rwanda, x along the band, y across it (0..1)
float imigongo(vec2 p,float w){float f=abs(fract(p.x)-.5)*2.+abs(p.y-.5)*2.;f*=2.;return mix(.5,smoothstep(-w,w,abs(fract(f)-.5)-.25),clamp(1.4-w*3.,0.,1.));}
// drops of rain sitting on the skin; streaks run back on the flanks. Returns a slope along the two axes and the cover.
vec3 drops(vec2 p,float sz,float px,vec2 st){vec3 o=vec3(0.);for(int k=0;k<2;k++){float c=sz*(k==0?1.:.52);vec2 q=p/(c*st)+float(k)*17.3,i=floor(q),f=fract(q)-.5;float h=h12(i+float(k)*7.);vec2 e=(vec2(h12(i+3.1),h12(i+9.7))-.5)*.5;vec2 d=(f-e);float r=.10+.26*h*h,l=length(d)/r;if(h>.42&&l<1.){float m=1.-smoothstep(.10,.45,px/c);o.xy+=d/r*.75*m*(1.-l*l*.3);o.z=max(o.z,m*(1.-smoothstep(.75,1.,l)));}}return o;}
vec3 fire(float h){return vec3(1.,.22,.03)*smoothstep(.12,1.,h)*7.*h+vec3(1.,.55,.2)*smoothstep(.7,1.2,h)*4.;}
`;
const SURF=/*glsl*/`
{int id=int(vI.x+.5),car=int(vS.x+.5);vec3 bk=vI.z>.5?texture2D(uBake,vU).rgb:vec3(1.);ao1=vA*bk.r;float gap=bk.g*bk.g*.024;vec3 nl=normalize(vNl);vec3 fwp=fwidth(vP);float px=length(fwp)*.7,dist=length(vViewPosition);
vec3 V=normalize(vViewPosition);float nv=clamp(dot(normal,V),0.,1.);vec3 ax,ay;plane(nl,ax,ay);vec2 pp=vec2(dot(vP,ax),dot(vP,ay));vec3 vx=c2v(ax),vy=c2v(ay);float n1=texture2D(uNoise,vP.zy*.9+vP.x*.37).g,n2=texture2D(uNoise,vP.zy*3.7+vP.xz*2.1).b;
#ifdef CAR_PAINT
vec3 col=vC;float lum=dot(vC,vec3(.3,.6,.1)),solid=smoothstep(.30,.55,lum);float met=mix(.60,.10,solid),rg=mix(.40,.46,solid);coat=1.;
if(id==1){col=PAL[1].rgb;met=.5;rg=.5;coat=.35;}
else{
  if(car>0){ // liveries: stripes, imigongo bands and door numbers, drawn from the shape of the car
    vec3 ac=ACC[car];float m=0.;vec3 mc=ac;float x=abs(vP.x),w=max(px,.0008);
#define BAND(v,a,b) (smoothstep(-w,w,(v)-(a))*smoothstep(-w,w,(b)-(v)))
    if(car==1)m=BAND(x,.055,.205)*step(.35,nl.y+abs(nl.z)*.9);
    else if(car==2){float y0=.60+.05*vP.z;m=BAND(vP.y,y0-.06,y0+.06)*step(.6,abs(nl.x));mc=mix(vec3(.012),ac,imigongo(vec2(vP.z*7.,(vP.y-y0)/.12+.5),w*30.));}
    else if(car==3)m=smoothstep(-w,w,vP.y-.80-.10*vP.z*step(0.,vP.z)+.18*smoothstep(-1.2,-1.9,vP.z));
    else if(car==4){m=BAND(vP.x,-.42,-.16)*step(.35,nl.y+abs(nl.z)*.9);float e=BAND(vP.x,-.12,-.09)*step(.35,nl.y+abs(nl.z)*.9);m=max(m,e);}
    else{float q=imigongo(vec2(vP.z*3.2+.5,(x-.02)/.42),w*14.);m=step(.55,nl.y)*BAND(x,.02,.44)*step(.9,vP.z);mc=mix(vec3(.55,.52,.45),ac,q);float s=vP.y-.33-.10*vP.z;m=max(m,BAND(s,.0,.022)*step(.6,abs(nl.x)));if(s>0.&&nl.y<.5)mc=vec3(.55,.52,.45);}
    vec2 d=vec2((vP.z-.12)*sign(nl.x)*-1.,vP.y-.655);float r=length(d),k=step(.6,abs(nl.x));m*=1.-k*smoothstep(w,-w,r-.142)*(car==2||car==3||car==5?1.:0.);
    if(k>.5&&r<.14){float s=smoothstep(w,-w,r-.130),c=float(car-1);vec2 q=vec2(d.x,-d.y)/.20+.5;float t=q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.?texture2D(uSign,vec2((mod(c,5.)+q.x)*.1953,.4785+q.y*.1953)).r:0.;col=mix(col,mix(vec3(.62),vec3(.012),t),s);m*=1.-s;solid=mix(solid,1.,s);}
    col=mix(col,mc,m);met=mix(met,.05,max(m,step(.61,solid)));}
  float fl=pow(1.-nv,1.6);col*=mix(vec3(1.),mix(vec3(.50,.56,.86),vec3(.86,.90,1.),solid),fl); // metallic paint darkens and cools towards the edges
#ifdef CAR_HQ
  float near=smoothstep(.0045,.0010,px);if(near>0.){vec3 f=texture2D(uFlake,pp*9.).rgb*2.-1.;normal=normalize(normal+(vx*f.x+vy*f.y)*.22*near*(1.-solid)*step(car>0?.2:0.,1.-solid));rg=mix(rg,.30,near*(1.-solid));}
  vec2 op=vec2(texture2D(uNoise,pp*2.6).b,texture2D(uNoise,pp*2.6+.37).b)-.5;clearcoatNormal=normalize(clearcoatNormal+(vx*op.x+vy*op.y)*smoothstep(7.,1.5,dist)*.006);
#endif
}
diffuseColor.rgb=col;metalnessFactor=met;roughnessFactor=rg;
// panel gaps: a dark line with a rolled edge that catches the light
{float w=.0019,k=clamp((w-gap)/max(px,1e-5)+.5,0.,1.)*min(1.,2.*w/max(px,1e-5));float e=exp(-max(gap-w,0.)/.0035);
#ifdef CAR_HQ
if(px<.004&&gap<.012){float h=-.0022*exp(-max(gap-w,0.)/.0022);normal=bump(normal,h);clearcoatNormal=bump(clearcoatNormal,h);}
#endif
ao1*=(1.-.42*e*smoothstep(.02,.002,px));diffuseColor.rgb*=1.-.96*k;coat*=1.-k;ao1*=1.-.92*k;metalnessFactor*=1.-k;}
#else
vec4 pl=PAL[id];vec3 col=pl.rgb;float rg=pl.a,met=MET[id];
if(id==5){col=mix(ACC[car]*.22,vec3(.05,.012,.008),car==0?1.:.35);float g=texture2D(uNoise,pp*14.).b;normal=bump(normal,g*.0006*smoothstep(3.,.8,dist));rg=.5+.12*n2;
 float fw=smoothstep(.30,.42,vP.z);col=mix(col,vec3(.011,.0115,.013)*(.85+.3*g),fw);rg=mix(rg,.88,fw);} // the seats are leather, the padding of the footwells in front of them is dark suede
else if(id==11||id==2){float g=texture2D(uNoise,pp*22.).b;normal=bump(normal,g*.00035*smoothstep(2.5,.6,dist));rg+=.08*(n2-.5);}
else if(id==4||id==10||id==19){float g=h12(floor(pp*900.));col*=.75+.5*mix(.5,g,smoothstep(.0022,.0007,px));float r=pow(1.-nv,3.);col+=vec3(.020,.020,.022)*r;}
else if(id==8){vec3 vl=w2c(normalize(vWP-cameraPosition));vec2 q=vP.xy,vd=vl.xy/max(abs(vl.z),.25);if(abs(nl.x)>.6){q=vP.zy;vd=vl.zy/max(abs(vl.x),.25);}float s=.024,a=hexd(q/s)*s,b=hexd((q+vd*.007)/s)*s,c=hexd((q+vd*.014)/s)*s;float f=max(px,1e-5),top=clamp((.0024-a)/f+.5,0.,1.),wall=max(clamp((.0024-b)/f+.5,0.,1.),clamp((.0024-c)/f+.5,0.,1.));float far=smoothstep(.003,.008,px);top=mix(top,.22,far);wall=mix(wall,.35,far);col=mix(mix(vec3(.0012),vec3(.006),wall),vec3(.024),top);ao1*=mix(mix(.10,.45,wall),1.,top);met=.4*top;rg=.42;}
else if(id==20){vec2 q=pp/.0045;vec2 i=floor(q);float t=mod(i.x+i.y,4.)<2.?1.:0.;vec2 f=fract(q)-.5;float k=smoothstep(.0035,.0009,px);col=mix(vec3(.019),mix(vec3(.010),vec3(.034),t),k);normal=normalize(normal+(t>.5?vx*f.x:vy*f.y)*.40*k);rg=.26;}
else if(id==9){float d=clamp((vP.z+1.90)*8.,0.,1.);col=mix(col,mix(vec3(.30,.20,.10),vec3(.12,.14,.30),smoothstep(.25,.6,d)),smoothstep(.04,.3,d)*.8);rg=mix(.24,.5,d)+.1*n2;if(nl.z>.2||length(vec2((abs(vP.x)-.155)/1.25,(vP.y-.70)/.92))<.049){col*=.25;rg=.8;}}
else if(id==12){vec3 t=texture2D(uDash,vU).rgb;glow=t*t*(uNight>.3?.55:2.6);}
else if(id==13||id==14){float c=vS.x;vec2 q=vec2(vU.x,vU.y);vec2 u=vec2(mod(c,2.)*.5+q.x*.5,(floor(c*.5)+q.y)*.1075);vec2 e=vec2(0.,.0011);float t=texture2D(uSign,u).r,h=texture2D(uSign,u+e).r-texture2D(uSign,u-e).r;col=mix(pl.rgb,vec3(.012),t);if(id==14)glow=pl.rgb*(1.-t)*vF.y*.05*smoothstep(-.1,.5,1.-abs(q.x-.5));else col=mix(col,col*.8,.0);normal=normalize(normal+c2v(vec3(0.,1.,0.))*h*.35*smoothstep(4.5,1.5,dist));}
else if(id==15){col=SUITC[car];float b=abs(abs(vP.x)-.075-.05*clamp(.62-vP.y,0.,.4))-.022;if(nl.z>.05&&vP.z>.40&&vP.z<.75&&vP.y>.33&&abs(vP.x)<.16&&b<0.)col=ACC[car]*.8;else{float s=abs(abs(vP.x)-.19);if(vP.z<.7&&s<.012&&vP.y>.5)col=ACC[car]*.7;}float g=h12(floor(pp*700.));col*=.8+.4*mix(.5,g,smoothstep(.002,.0007,px));normal=bump(normal,(n2-.5)*.004);rg=.88;}
else if(id==16){col=mix(vec3(.02),SUITC[car],.25);normal=bump(normal,(texture2D(uNoise,pp*16.).b)*.0006*smoothstep(2.,.6,dist));}
else if(id==17){vec3 q=vP-vec3(0.,.925,.365);float az=atan(q.x,-q.z)/6.2831853,y=(q.y-.012)/.050;col=HELC[car];float w=max(px,.0008)*30.;if(y>0.&&y<1.&&q.z<.075)col=mix(vec3(.012),mix(ACC[car],SUITC[car]*2.,step(.5,0.)),imigongo(vec2(az*14.,y),w));else if((y>-.18&&y<-.06||y>1.06&&y<1.18)&&q.z<.075)col=ACC[car];rg=.14;}
else if(id==18){col=mix(vec3(.02,.03,.05),vec3(.18,.10,.02),pow(1.-nv,2.));met=.85;}
else if(id==23)glow=vec3(1.,.12,.03)*.25;
else if(id==30)glow=vec3(.86,.94,1.)*(2.6+vF.y*16.);
else if(id==31){float c=pow(nv,6.);glow=vec3(.84,.92,1.)*vF.y*(3.+46.*c);col=mix(col,vec3(.12,.16,.30),pow(1.-nv,2.));}
else if(id==32)glow=vec3(1.,.028,.012)*(.55+vF.y*2.4+vF.x*13.);
else if(id==35)glow=vec3(1.,.028,.012)*(.06+vF.y*.5+vF.x*14.);
else if(id==33)glow=vec3(1.,.34,.02)*(.10+vF.y*.3+vF.w*12.);
else if(id==34)glow=vec3(1.)*vF.y*2.;
if(vP.z<-.8&&id>31&&id<36&&w2c(vWP-cameraPosition).z<0.){glow=vec3(0.);col=vec3(.01);} // tail lamps are solid from behind the glass
#ifdef CAR_WHEEL
float rr=length(vP.yz),an=atan(vP.z,vP.y);vec3 rad=vec3(0.,vP.yz/max(rr,.01));
if(id==40){float s=vS.x;vec3 rc=RIMC[car];col=rc*rc*1.1+rc*.12;met=.9;rg=car==2||car==4?.32:.26;float f=smoothstep(.90,.925,nl.x);if((car==0||car==4)&&rr>.07){col=mix(vec3(.030,.031,.034),vec3(.52,.53,.55),f);rg=mix(.35,.22,f);float g=texture2D(uNoise,vec2(rr*26.,.3)).b-.5;normal=normalize(normal+c2v(rad)*g*.10*f*smoothstep(.004,.001,px));}col=mix(col,vec3(.030,.017,.010),clamp(.18+.5*n1-.25+.5*smoothstep(.16,.06,rr),0.,1.)*.55*vS.w);}
else if(id==41){col=mix(col,vec3(.028,.016,.010),.6*vS.w);}
else if(id==42){float t=fract((an*6.2831853*1.2+floor(rr*62.)*1.9)*.8);float ring=texture2D(uNoise,vec2(rr*31.,.5)).b-.5;float hole=0.;if(rr>.112&&rr<.214){vec2 h=vec2(an*rr,rr);float k=floor((rr-.112)/.017);float n=30.;float a=(an+k*.045)/6.2831853*n;vec2 d=vec2((fract(a)-.5)*6.2831853/n*rr,rr-.112-(k+.5)*.017);hole=smoothstep(.0034+px,.0034-px,length(d))*step(.5,abs(nl.x));}
 if(rr<.100){col=vec3(.035);rg=.55;met=.6;}else{normal=normalize(normal+c2v(rad)*ring*.34);col*=.75+.35*ring;rg=.36;}col*=1.-.9*hole;ao1*=1.-.7*hole;float h=vS.z*smoothstep(.100,.150,rr)*(.8+.4*ring);glow=fire(h)*(1.-hole*.6);}
else if(id==43){col=car==0?vec3(.72,.42,.012):ACC[car]*.8;col=mix(col,vec3(.03,.018,.01),.30*n1*vS.w);}
else if(id==44){vec3 t=texture2D(uTread,vec2(vU.y,vU.x*26.)).rgb*2.-1.;float g=smoothstep(.45,.9,t.z);normal=bump(normal,g*.0022*smoothstep(.004,.0012,px));float wear=smoothstep(.42,.1,abs(vU.y-.5));col=mix(vec3(.008),mix(vec3(.018),vec3(.036,.034,.033),wear),mix(.75,g,smoothstep(.006,.002,px)));col=mix(col,vec3(.090,.046,.026),.45*vS.w*n1);ao1*=mix(.35,1.,g);}
else if(id==45){vec2 u=vec2(1.-fract(vU.x*2.),.336+(1.-vU.y)*.106);float t=texture2D(uSign,u).r;float rib=.5+.5*sin(vU.x*6.2831853*90.);float h=t*.0011+smoothstep(.93,.95,vU.y)*rib*.0010+smoothstep(.012,.0,abs(vU.y-.17))*.0011+smoothstep(.010,.0,abs(vU.y-.88))*.0008;normal=bump(normal,h*smoothstep(.005,.0012,px));col=mix(col,col*1.9,t*.6);col=mix(col,vec3(.085,.044,.025),vS.w*(.16+.45*n1*n1));}
ao1*=mix(.25,1.,smoothstep(-.004,.13,vH));if((id==44||id==45)&&uWet>0.){col*=.6;rg=mix(rg,.22,.75);}
#endif
diffuseColor.rgb=col;metalnessFactor=met;roughnessFactor=rg;
#ifdef CAR_CABIN
ao1*=.85;env1=.24;
#else
if(id==4||id==5||id==10||id==11){ao1*=.80;env1=.22;}
#endif
 // lit through tinted glass, and what it mirrors is the cabin itself
#endif
#ifndef CAR_WHEEL
if(id<4||id==8||id==20){ // road dust: low on the body, behind the wheels and on the tail
  float y=vP.y,lo=smoothstep(.62,.10,y),b=0.;for(int i=0;i<2;i++){float wz=i==0?1.486:-1.314;float d=wz-vP.z;b=max(b,smoothstep(.22,.45,d)*smoothstep(1.25,.45,d)*smoothstep(.85,.15,y));}b*=smoothstep(.75,1.,abs(vP.x));float tl=smoothstep(-1.55,-1.85,vP.z)*smoothstep(1.0,.25,y);
  float a=clamp((lo*lo*.55+b*.75+tl*.42)*(.35+1.1*n1)*vS.w,0.,.8);if(id>0)a*=id==8?.15:.30+.35*n2;a*=(1.-.65*uWet)*(1.-.5*smoothstep(.3,.9,nl.y));a+=.10*vS.w*(1.-uWet)*smoothstep(.0045,.0022,gap);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.170,.090,.050)*(.8+.4*n2),a);metalnessFactor*=1.-a;roughnessFactor=mix(roughnessFactor,.92,a);coat*=1.-a*.92;}
#endif
#ifdef CAR_HQ
if(uWet>.5&&(id<3||id==17||id==13||id==14||id==20)&&dist<11.){float side=smoothstep(.75,.35,nl.y);vec3 d=drops(pp,side>.5?.017:.021,px,side>.5?vec2(1.,1.7):vec2(1.));vec2 q=pp;float rn=0.;if(side>.5){vec2 g=vec2(q.x/.020,q.y*2.3+uTime*.25);float h=h12(vec2(floor(g.x),3.));float o=(fract(g.x)-.5-.25*sin(q.y*40.+h*9.))*2.;rn=step(.62,h)*smoothstep(.35,.0,abs(o))*smoothstep(.0,.25,fract(g.y+h*7.))*smoothstep(1.,.6,fract(g.y+h*7.))*smoothstep(.008,.003,px);d.x+=o*1.4*rn;d.z=max(d.z,rn);}
 vec3 dn=(vx*d.x+vy*d.y);
#ifdef CAR_PAINT
 clearcoatNormal=normalize(clearcoatNormal+dn*.8);
#else
 normal=normalize(normal+dn*.6);
#endif
 roughnessFactor*=1.-.35*d.z;}
#endif
if(uWet>0.)coat=mix(coat,1.,.5*uWet);
if(vS.y>.5)ao1=pow(ao1,.72);}`;
const IBL=/*glsl*/`{vec3 rv=reflectVec;float shade=1.;if(rv.y<-.02){ // reflections of the road: aimed at the right spot, and dark where the car itself shades it
float t=max(vWP.y-vO.y,.02)/-rv.y;vec3 h=vWP+rv*t-vO.xyz;vec2 q=w2c(h).xz;vec2 u=vec2((q.x+1.7)/3.4,(q.y+3.)/6.4);if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.)shade=1.-.92*texture2D(uUnder,u).r*smoothstep(3.,.4,t);if(t<30.)rv=normalize(h-vec3(0.,.85,0.));}
if(uCubeOn>.5){vec3 q=textureLod(uCube,rv,pow(roughness,.72)*uCubeL).rgb;if(broken(q))q=skyLod(vec3(rv.x,max(rv.y,.05),rv.z),5.)*.5;return q*envMapIntensity*shade*env1;}
shade*=mix(.38,1.,smoothstep(-.04,.30,reflectVec.y));vec4 envMapColor=textureLod(envMap,envMapRotation*reflectVec,roughnessToMip(roughness));return envMapColor.rgb*envMapIntensity*shade*env1;}`;
const ENV_RE=/vec4 envMapColor = textureLod\( envMap, envMapRotation \* reflectVec, roughnessToMip\( roughness \) \);\s*return envMapColor.rgb \* envMapIntensity;/;
const VERT=GL.replace(/;flat varying vec4 vI/,';flat varying vec4 vI')+/*glsl*/`
attribute vec4 aM,aF,aS;attribute vec3 aC;flat varying vec4 vF;uniform vec4 uArm[5];
#ifdef CAR_CABIN
attribute vec4 aB;
vec3 turn(vec3 v,vec3 a,vec3 b){float c=dot(a,b);vec3 k=cross(a,b);return v*c+cross(k,v)+k*dot(k,v)/(1.+c);}
vec3 spin(vec3 v,vec3 k,float a){float c=cos(a),s=sin(a);return v*c+cross(k,v)*s+k*dot(k,v)*(1.-c);}
vec3 bend(vec3 S,vec3 H){vec3 d=H-S;float l=length(d);vec3 e=d/l;l=min(l,(uArm[3].w+uArm[4].w)*.998);float a=(uArm[3].w*uArm[3].w-uArm[4].w*uArm[4].w+l*l)/2./l,h=sqrt(max(uArm[3].w*uArm[3].w-a*a,0.));vec3 p=vec3(sign(S.x)*.62,-.78,.05);p-=e*dot(p,e);return S+e*a+normalize(p)*h;}
#endif
#ifdef CAR_WHEEL
vec3 roll(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(v.x,c*v.y-s*v.z,s*v.y+c*v.z);}
#endif
`;
const VPOS=/*glsl*/`
vec3 cP=position;vP=position;vNl=normal;vU=uv;vI=aM;vA=aM.y/255.;vF=aF;vS=aS;vC=aC;vH=1.;
{vec3 o=instanceMatrix[3].xyz,f=instanceMatrix[2].xyz;vO=vec4(o,atan(f.x,f.z));}
#ifdef CAR_CABIN
if(aB.x+aB.y+aB.z+aB.w>0.){float sd=position.x<0.?-1.:1.;vec3 m=vec3(sd,1.,1.),S=uArm[0].xyz*m,E=uArm[1].xyz*m,H=uArm[2].xyz*m,W=uArm[3].xyz;vec3 k=vec3(0.,.36914,-.92937);float a=aS.z;
 if(aB.w>0.){vec3 n=vec3(0.,.80,.335);float t=clamp(a*.14,-.30,.30)*aB.w;cP=n+spin(position-n,vec3(0.,1.,0.),t);objectNormal=spin(normal,vec3(0.,1.,0.),t);if(aS.y>.5)cP=vec3(0.,-2.,0.);}
 else if(aB.x>.99){cP=W+spin(position-W,k,a);objectNormal=spin(normal,k,a);}
 else{vec3 h=W+spin(H-W,k,a),e=bend(S,h);vec3 u0=normalize(E-S),u1=normalize(e-S),f0=normalize(H-E),f1=normalize(h-e);cP=mix(S+turn(position-S,u0,u1),e+turn(position-E,f0,f1),aB.z);objectNormal=normalize(mix(turn(normal,u0,u1),turn(normal,f0,f1),aB.z));}}
#endif
#ifdef CAR_WHEEL
if(aM.x<42.5||aM.x>43.5){cP=roll(position,aF.x);objectNormal=roll(normal,aF.x);}
{vec3 up=vec3(instanceMatrix[0].y,instanceMatrix[1].y,instanceMatrix[2].y);float h=dot(cP,up)+.384;vH=h;if(aM.x>43.5&&aM.x<45.5){float s=smoothstep(.090,.0,h);cP.x+=sign(position.x)*.011*s*step(.10,abs(position.x));cP-=up*min(h-.0035,0.);cP+=up*.0025*0.;}}
#endif
`;
const KEEP={blending:THREE.CustomBlending,blendSrc:THREE.SrcAlphaFactor,blendDst:THREE.OneMinusSrcAlphaFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor};
function carMat(o,kind,u,hq){const paint=kind=='paint',m=paint?new THREE.MeshPhysicalMaterial(o):new THREE.MeshStandardMaterial(o),def=(paint?'#define CAR_PAINT\n':'')+(hq?'#define CAR_HQ\n':'')+(kind=='cabin'?'#define CAR_CABIN\n':'')+(kind=='wheel'?'#define CAR_WHEEL\n':'');
  fx(m,{key:'car_'+kind+hq,u,vp:def+VERT,v:[['beginnormal_vertex',VPOS],['begin_vertex','transformed=cP;']],fp:def+'flat varying vec4 vF;'+FRAG,f:[['clearcoat_normal_fragment_maps',SURF],['emissivemap_fragment','totalEmissiveRadiance+=glow;'],
    ...(paint?[['lights_physical_fragment','material.clearcoat*=coat;material.specularF90=mix(1.,.18,coat);']]:[]),
    ['aomap_fragment',`{float nv=clamp(dot(geometryNormal,geometryViewDir),0.,1.),so=clamp(pow(nv+ao1,exp2(-14.*roughnessFactor-1.))-1.+ao1,0.,1.);reflectedLight.indirectDiffuse*=ao1;reflectedLight.indirectSpecular*=so;
#ifdef USE_CLEARCOAT
clearcoatSpecularIndirect*=mix(1.,smoothstep(.0,.75,ao1),.85);clearcoatSpecularDirect*=smoothstep(.05,.5,ao1);
#endif
}`],['lights_fragment_end',`
{float k=max(uNight*2.6,uWet*1.0),l=dot(reflectedLight.directDiffuse+reflectedLight.directSpecular,vec3(.33));k=1./(1.+l*k);reflectedLight.directDiffuse*=k;reflectedLight.directSpecular*=k;} // a headlight beam on the car in front must not bleach it
if(uLamp>0.){float up=max(0.,(normal*mat3(viewMatrix)).y);reflectedLight.indirectDiffuse+=material.diffuseColor*vec3(1.,.62,.28)*uNight*(.25+1.5*up)*ao1;}
#ifdef USE_CLEARCOAT
reflectedLight.directSpecular+=rimLight(geometryNormal,geometryViewDir,directLight.direction,directLight.color,ao1)*.16*ao1*coat;
#endif
`],['dithering_fragment','gl_FragColor.a*=0.;']]});
  const b=m.onBeforeCompile;m.onBeforeCompile=s=>{b(s);const ch=THREE.ShaderChunk.envmap_physical_pars_fragment.replace(ENV_RE,IBL);if(!ch.includes('uCubeOn'))console.warn('reflection hook missing');s.fragmentShader=s.fragmentShader.replace('#include <envmap_physical_pars_fragment>',ch)};return m}
/** Windows, lamp covers: see-through, but what they reflect stays at full strength. */
function glassMat(u,hq){const m=new THREE.MeshPhysicalMaterial({color:0,roughness:.02,metalness:0,ior:1.52,transparent:true,depthWrite:false,envMapIntensity:1,...KEEP});
  fx(m,{key:'car_glass'+hq,u,vp:(hq?'#define CAR_HQ\n':'')+VERT,v:[['beginnormal_vertex',VPOS],['begin_vertex','transformed=cP;']],fp:(hq?'#define CAR_HQ\n':'')+'flat varying vec4 vF;'+FRAG,f:[['clearcoat_normal_fragment_maps',`
{vec3 bk=vI.z>.5?texture2D(uBake,vU).rgb:vec3(1.);float gap=bk.g*bk.g*.024,px=length(fwidth(vP))*.7;ao1=vA*bk.r;vec3 nl=normalize(vNl),ax,ay;plane(nl,ax,ay);vec2 pp=vec2(dot(vP,ax),dot(vP,ay));
float al=.44;vec3 tint=vec3(.004,.007,.007);if(vP.z>.05&&nl.z>.05&&abs(vP.x)<.9){al=.20+.62*smoothstep(1.06,1.11,vP.y);}else if(nl.z<-.05&&vP.z<-.4)al=.66;else if(nl.y>.8)al=.72;
float fd=smoothstep(30.,40.,length(vViewPosition)); // the far model has no lamps inside, so the covers glow instead
if(vI.x>50.5&&vI.x<51.5){al=.03;glow=vec3(.86,.94,1.)*fd*(.5+vF.y*7.);}else if(vI.x>51.5){al=.30;tint=vec3(.055,.0015,.001);glow=vec3(1.,.02,.01)*(vF.y*(.05+fd*1.1)+vF.x*(.55+fd*4.5)+fd*.05);}
else{vec2 q=pp/.0075;float d=length(fract(q+vec2(step(1.,mod(q.y,2.))*.5,0.))-.5);float b=smoothstep(.016,.0145,gap)+(1.-smoothstep(.0145,.0215,gap))*0.+step(gap,.0215)*smoothstep(.5,.35,d*mix(.8,2.2,smoothstep(.0155,.0215,gap)));al=mix(al,1.,clamp(b,0.,1.)*smoothstep(.012,.005,px)*.96);}
float dust=vS.w*(1.-uWet)*.10*(.4+n(vP));al=mix(al,1.,dust*.6);tint=mix(tint,vec3(.16,.09,.055),dust);diffuseColor=vec4(tint,al);
#ifdef CAR_HQ
if(uWet>.5&&length(vViewPosition)<11.){float side=smoothstep(.75,.35,nl.y);vec3 d=drops(pp,side>.5?.017:.023,px,side>.5?vec2(1.,1.7):vec2(1.,1.4));normal=normalize(normal+(c2v(ax)*d.x+c2v(ay)*d.y)*.8);diffuseColor.a=min(1.,diffuseColor.a+d.z*.10);}
#endif
}`],['emissivemap_fragment','totalEmissiveRadiance+=glow;'],['aomap_fragment','reflectedLight.indirectSpecular*=smoothstep(0.,.6,ao1);']]});
  const b=m.onBeforeCompile;m.onBeforeCompile=s=>{b(s);s.fragmentShader=s.fragmentShader.replace('#include <envmap_physical_pars_fragment>',THREE.ShaderChunk.envmap_physical_pars_fragment.replace(ENV_RE,IBL)).replace('void main() {','float n(vec3 p){return texture2D(uNoise,p.zy*.9+p.x*.37).g;}\nvoid main() {').replace('#include <opaque_fragment>','{vec3 sp=reflectedLight.directSpecular+reflectedLight.indirectSpecular;float al=clamp(diffuseColor.a+dot(sp,vec3(.33))*.8,0.,1.);outgoingLight=(totalDiffuse*diffuseColor.a+sp+totalEmissiveRadiance)/max(al,.01);diffuseColor.a=al;}\n#include <opaque_fragment>')};return m}
/** Number plates (520 x 110 mm: black on white in front, black on yellow behind), door numbers and tyre lettering, drawn once. */
function signs(){const c=document.createElement('canvas');c.width=c.height=1024;const x=c.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,1024,1024);x.fillStyle=x.strokeStyle='#fff';x.textAlign='center';x.textBaseline='middle';
  PLATES.forEach((t,i)=>{const X=i%2*512,Y=(i>>1)*110;x.lineWidth=5;x.beginPath();x.roundRect(X+7,Y+7,498,96,12);x.stroke();x.font='700 92px "Saira Condensed",sans-serif';const[a,b,d]=t.split(' ');for(const[s,q,w]of[[a,130,165],[b,310,165],[d,440,62]])x.fillText(s,X+q,Y+59,w)});
  x.font='700 50px "Saira Condensed",sans-serif';x.save();x.translate(0,398);x.font='700 46px "Saira Condensed",sans-serif';for(const[t,q]of[['IMISOZI',130],['GT SPORT',385],['285/35 ZR22',655],['ROTATION',910]])x.fillText(t,q,0);x.font='500 19px "Saira Condensed",sans-serif';for(const[t,q]of[['TUBELESS',258],['MAX LOAD 800 KG',515],['TREADWEAR 180',790]])x.fillText(t,q,20);x.restore();
  x.font='800 178px "Saira Condensed",sans-serif';NUMBERS.slice(1).forEach((t,i)=>x.fillText(t,i*200+100,602,170));
  const t=new THREE.CanvasTexture(c);t.flipY=false;t.anisotropy=8;t.colorSpace=THREE.NoColorSpace;t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;return t}

export class Fleet{
  constructor(scene,Q,n){this.scene=scene;this.Q=Q;this.n=n;this.group=new THREE.Group();scene.add(this.group);this.st=Array.from({length:n},()=>({lod:0,heat:0,sig:0}))}
  async load(){const[J,bake,under,flake,tread]=await Promise.all([loadJSON('car.json'),texture('car_bake.webp',{aniso:8,repeat:false}),texture('car_shadow.webp',{repeat:false,mip:false}),texture('flake.webp',{aniso:4}),texture('tread.webp',{aniso:8})]);
    const n=this.n,{info,parts}=carModel(J),hq=this.Q.name=='low'?0:1,sign=signs(),dc=this.dc=document.createElement('canvas');dc.width=512;dc.height=164;const dash=this.dash=new THREE.CanvasTexture(dc);dash.flipY=false;dash.colorSpace=THREE.NoColorSpace;this.gauge({});
    const u={uBake:{value:bake},uUnder:{value:under},uFlake:{value:flake},uTread:{value:tread},uSign:{value:sign},uDash:{value:dash},uArm:{value:[info.shoulder,info.elbow,info.wrist,info.wheel,info.head].map((v,i)=>new THREE.Vector4(...v,i>2?info.arm[i-3]:0))}};this.info=info;
    const mats=this.mats={paint:carMat({color:0xffffff,metalness:.6,roughness:.4,clearcoat:1,clearcoatRoughness:.015},'paint',u,hq),trim:carMat({color:0xffffff},'trim',u,hq),cabin:carMat({color:0xffffff},'cabin',u,hq),wheel:carMat({color:0xffffff},'wheel',u,hq),glass:glassMat(u,hq)};
    const hidden=new THREE.ShaderMaterial({colorWrite:false,depthWrite:false,vertexShader:'void main(){gl_Position=vec4(2.,2.,2.,1.);}',fragmentShader:'void main(){gl_FragColor=vec4(0.);}'}),depth=new THREE.MeshDepthMaterial({side:THREE.DoubleSide});
    this.col=new Float32Array(n*3).fill(.5);this.kind=[0,1,2,1,0,2];this.dust=[.55,.8,.65,.9,.7,.85];this.parts=[];const dyn=(k,s)=>{const a=new THREE.InstancedBufferAttribute(new Float32Array(k*s),s);a.setUsage(THREE.DynamicDrawUsage);return a};
    for(const p of parts){const g=new THREE.BufferGeometry(),w=p.name=='wheel',cap=w?n*2:n;if(p.name=='shadow')for(let i=0;i<p.P.length;i++)p.P[i]-=p.N[i]*.03; // just inside the skin, so it never shades itself
      g.setAttribute('position',new THREE.BufferAttribute(p.P,3));g.setAttribute('normal',new THREE.BufferAttribute(p.N,3));g.setIndex(new THREE.BufferAttribute(p.I,1));
      const caster=p.name=='shadow'||w&&p.lod==2&&p.kind==0;if(p.name!='shadow'){g.setAttribute('uv',new THREE.BufferAttribute(p.uv,2));g.setAttribute('aM',new THREE.BufferAttribute(p.M,4));if(p.name=='cabin')g.setAttribute('aB',new THREE.BufferAttribute(p.B??new Uint8Array(p.n*4),4,true));
        const F=dyn(cap,4),S=dyn(cap,4),C=p.name=='paint'?dyn(cap,3):null;g.setAttribute('aF',F);g.setAttribute('aS',S);if(C)g.setAttribute('aC',C);const im=new THREE.InstancedMesh(g,mats[p.name],cap);im.frustumCulled=false;im.receiveShadow=true;im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);im.count=0;if(p.name=='glass')im.renderOrder=8;this.group.add(im);this.parts.push({im,F,S,C,w,name:p.name,kind:p.kind,right:p.right,lod:p.lod})}
      if(caster){const s=new THREE.InstancedMesh(g,hidden,cap);s.instanceMatrix.setUsage(THREE.DynamicDrawUsage);s.castShadow=true;s.frustumCulled=false;s.count=0;s.customDepthMaterial=depth;this.group.add(s);this.parts.push({im:s,w,name:'caster',right:p.right,lod:-1})}}
    // spokes smeared by speed: one see-through dish per wheel
    {const g=new THREE.LatheGeometry([.262,.24,.21,.18,.15,.12,.09,.06,.035].map(r=>new THREE.Vector2(r,.040+.078*Math.pow(r/.288,2.1)-.004)),48).rotateZ(-Math.PI/2);this.sweepA=dyn(n*4,4);g.setAttribute('aF',this.sweepA);const s=this.sweep=new THREE.InstancedMesh(g,fx(new THREE.MeshStandardMaterial({color:0xffffff,roughness:.45,metalness:.7,transparent:true,depthWrite:false,side:THREE.DoubleSide,...KEEP}),{key:'car_sweep',u:{uSweep:{value:info.sweep.flat()}},vp:'attribute vec4 aF;flat varying vec4 vF;varying float vR;',v:[['begin_vertex','vF=aF;vR=length(position.yz);']],fp:`flat varying vec4 vF;varying float vR;uniform float uSweep[60];${LOOK}`,f:[['color_fragment','{float q=clamp((vR-.03)/.255*19.,0.,18.99);int i=int(q),b=int(vF.y+.5)*20;vec3 c=RIMC[int(vF.x+.5)];diffuseColor.rgb=vF.x<.5||vF.x==4.?vec3(.16):c*c+c*.1;diffuseColor.a=mix(uSweep[b+i],uSweep[b+i+1],fract(q))*vF.z*.9;}']]}),n*4);s.frustumCulled=false;s.renderOrder=3;s.instanceMatrix.setUsage(THREE.DynamicDrawUsage);s.count=0;this.group.add(s)}
    // light the car takes from the road beneath it, baked from the real shape
    const bg=new THREE.PlaneGeometry(3.4,6.4).rotateX(-Math.PI/2).translate(0,0,.2);this.blob=new THREE.InstancedMesh(bg,new THREE.ShaderMaterial({uniforms:{uUnder:{value:under}},transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,...KEEP,vertexShader:'varying vec2 q;void main(){q=vec2((position.x+1.7)/3.4,(position.z+3.)/6.4);gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 q;uniform sampler2D uUnder;void main(){float s=texture2D(uUnder,q).r;vec2 e=smoothstep(vec2(0.),vec2(.12,.08),min(q,1.-q));/* the picture stores how much sky the car hides: 1 under the floor, 0 in the open */gl_FragColor=vec4(0.,0.,0.,s*(.55+.37*s)*e.x*e.y);}'}),n);this.blob.frustumCulled=false;this.blob.renderOrder=2;this.blob.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.group.add(this.blob)}
  paint(i,hex){const c=new THREE.Color(hex);this.col.set([c.r,c.g,c.b],i*3)}
  /** The display behind the steering wheel: speed, gear, engine speed and boost. */
  gauge({kmh=0,gear='N',rpm=900,boost=0}){const c=this.dc,x=c.getContext('2d'),f=clamp((rpm-800)/7800),F=(s,w=700)=>x.font=`${w} ${s}px "Saira Condensed",sans-serif`;x.fillStyle='#02060a';x.fillRect(0,0,512,164);x.textBaseline='alphabetic';
    for(let i=0;i<32;i++){const on=i/32<f;x.fillStyle=on?(i>27?'#ff2a18':i>22?'#ffb000':'#5fd4ff'):'#10202a';x.fillRect(16+i*15,12,11,26)}x.fillStyle='#fff';x.textAlign='center';F(112,800);x.fillText(gear,256,142);x.textAlign='right';F(74);x.fillText(Math.round(kmh),158,124);x.textAlign='left';F(22,500);x.fillStyle='#8fb3c4';x.fillText('km/h',164,124);x.fillText('Boost',352,82);x.fillStyle='#10202a';x.fillRect(352,96,140,18);x.fillStyle='#00a1de';x.fillRect(352,96,140*clamp(boost),18);x.fillStyle='#8fb3c4';F(20,500);x.fillText((rpm/1000).toFixed(1)+' x1000',352,142);this.dash&&(this.dash.needsUpdate=true)}
  /* cars: [{x,y,z,yaw,pitch,roll,steer,wheelA,gp,gr,brakeL,light,src}], src = the physics car or the rival it shows */
  update(cars,cam){const M=this._M??=new THREE.Matrix4(),B=this._b??=cars.map(()=>new THREE.Matrix4()),W=this._w??=cars.map(()=>[0,1,2,3].map(()=>new THREE.Matrix4())),e=this._e??=new THREE.Euler(),q=this._q??=new THREE.Quaternion(),v=this._v??=new THREE.Vector3(),one=this._o??=new THREE.Vector3(1,1,1),G=this._G??=new THREE.Matrix4(),now=performance.now()/1000,dt=clamp(now-(this.t0??now),0,.05);this.t0=now;
    const mn=this.Q.cars;for(let i=0;i<cars.length;i++){const c=cars[i],s=this.st[i];e.set(c.pitch,c.yaw,c.roll,'YXZ');q.setFromEuler(e);B[i].compose(v.set(c.x,c.y-.012,c.z),q,one);e.set(c.gp??c.pitch,c.yaw,c.gr??c.roll,'YXZ');q.setFromEuler(e);G.compose(v.set(c.x,c.gy??c.y,c.z),q,one);for(let k=0;k<4;k++){M.makeRotationY(k<2?-c.steer:0);M.setPosition(PX[k][0],.384,PX[k][1]);W[i][k].multiplyMatrices(G,M)}
      const d=Math.hypot(c.x-cam.x,c.y-cam.y,c.z-cam.z),far=c.hero?0:5;s.lod=d<(s.lod==0?17:14)-far?Math.max(0,mn):d<(mn?34:58)+(s.lod==1?3:-3)?Math.max(1,mn):2;if(c.hero)s.lod=Math.min(s.lod,1);c.hide=c.hidden||false;M.copy(G);M.elements[13]+=.03;this.blob.setMatrixAt(i,c.hide?M.makeScale(0,0,0):M);
      s.v=Math.abs(c.src?.u??c.src?.v??0);const b=c.brakeL??0;s.heat=clamp(s.heat+dt*(b*s.v*.022*(1.25-s.heat)-s.heat*(.10+s.v*.0035)),0,1.2);s.sig=b>.6&&s.v>38?1:Math.max(0,s.sig-dt*1.4);s.flash=s.sig>0&&now*3.2%1<.5?1:0}this.blob.instanceMatrix.needsUpdate=true;
    for(const p of this.parts){let k=0;const im=p.im;for(let i=0;i<cars.length;i++){const c=cars[i],s=this.st[i];if(c.hide||(p.lod>=0?s.lod!=p.lod:s.lod==2&&!c.hero&&!mn&&0))continue;if(c.inside&&p.name=='glass')continue;if(p.w){if(p.lod>=0&&this.kind[i]!=p.kind)continue;for(const a of p.right?R_:L_){im.setMatrixAt(k,W[i][a]);if(p.F){p.F.setXYZW(k,c.wheelA[a],0,0,0);p.S.setXYZW(k,i,0,a<2?s.heat:s.heat*.6,this.dust[i])}k++}}
        else{im.setMatrixAt(k,B[i]);if(p.F){p.F.setXYZW(k,c.brakeL??0,c.light??0,0,s.flash);p.S.setXYZW(k,i,c.inside?1:0,-c.steer*3.2,this.dust[i])}if(p.C)p.C.setXYZ(k,this.col[i*3],this.col[i*3+1],this.col[i*3+2]);k++}}
      im.count=k;im.visible=k>0;if(k){im.instanceMatrix.needsUpdate=true;if(p.F)p.F.needsUpdate=p.S.needsUpdate=true;if(p.C)p.C.needsUpdate=true}}
    let k=0;for(let i=0;i<cars.length;i++){const c=cars[i],s=this.st[i],f=clamp((s.v-7)/12);if(c.hide||f<=0||s.lod==2)continue;for(let a=0;a<4;a++){M.copy(W[i][a]);if(a%2)M.multiply(TURN);this.sweep.setMatrixAt(k,M);this.sweepA.setXYZW(k,i,this.kind[i],f,0);k++}}this.sweep.count=k;this.sweep.visible=k>0;if(k){this.sweep.instanceMatrix.needsUpdate=true;this.sweepA.needsUpdate=true}
    const h=cars[0];if(h?.inside&&h.src&&now-(this.gt??0)>.07){this.gt=now;this.gauge({kmh:h.src.kmh,gear:h.src.rev?'R':h.src.gear,rpm:h.src.rpm,boost:h.src.boost})}}
}
const PX=[[.9755,1.4857],[-.9767,1.4857],[.9755,-1.314],[-.9767,-1.314]],L_=[0,2],R_=[1,3],TURN=new THREE.Matrix4().makeRotationY(Math.PI);

/** Tyre smoke, dust, spray and sparks in one draw call. */
export class Particles{
  constructor(scene,Q){const n=this.n=Q.name=='low'?90:240;this.p=Array.from({length:n},()=>({l:0}));this.i=0;const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));g.setIndex([0,1,2,0,2,3]);this.A=new THREE.InstancedBufferAttribute(new Float32Array(n*4),4);this.B=new THREE.InstancedBufferAttribute(new Float32Array(n*4),4);this.C=new THREE.InstancedBufferAttribute(new Float32Array(n*4),4);for(const[k,a]of[['a',this.A],['b',this.B],['c',this.C]]){a.setUsage(THREE.DynamicDrawUsage);g.setAttribute(k,a)}
    this.m=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,...KEEP,vertexShader:`attribute vec4 a,b,c;varying vec2 q;varying vec4 col;varying vec3 vWP;varying float kind;varying float sd;void main(){kind=c.w;q=position.xy;col=b;sd=c.z;vec4 mv=viewMatrix*vec4(a.xyz,1.);if(kind>.5){vec3 d=(viewMatrix*vec4(c.xyz,0.)).xyz;vec2 dd=normalize(d.xy+vec2(1e-4));mv.xy+=dd*position.y*(a.w*4.+length(d)*.02)+vec2(-dd.y,dd.x)*position.x*a.w*.3;}else{float r=c.x+c.y;mv.xy+=mat2(cos(r),sin(r),-sin(r),cos(r))*position.xy*a.w;}vWP=(inverse(viewMatrix)*mv).xyz;gl_Position=projectionMatrix*mv;}`,
      fragmentShader:`varying vec2 q;varying vec4 col;varying vec3 vWP;varying float kind;varying float sd;${COMMON}void main(){float r=length(q);if(r>1.)discard;if(kind>.5){gl_FragColor=vec4(vec3(1.,.55,.16)*22.*col.a,(1.-r)*col.a);return;}vec2 u=q*.23+vec2(sd,sd*1.7);float n=texture2D(uNoise,u).b*.6+texture2D(uNoise,u*2.7+.3).b*.4;float a=smoothstep(1.,.15,r+(n-.5)*1.1)*smoothstep(1.,.75,r);vec3 amb=skyLod(vec3(0.,1.,0.),7.)*1.5;float mu=max(dot(normalize(vWP-cameraPosition),uSunDir),0.);vec3 L=amb+uSunCol*hillSun(vWP)*(.07+.30*pow(mu,6.))*(.6+.6*n);gl_FragColor=vec4(applyFog(col.rgb*L,vWP,cameraPosition),a*col.a);}`}));this.m.frustumCulled=false;this.m.renderOrder=10;scene.add(this.m)}
  emit(o){const p=this.p[this.i=(this.i+1)%this.n];Object.assign(p,{l:1,k:0,g:0,drag:1.6,rot:Math.random()*6,seed:Math.random()},o);p.life=p.life??1.2}
  update(dt){const A=this.A.array,B=this.B.array,C=this.C.array;for(let i=0;i<this.n;i++){const p=this.p[i],o=i*4;if(p.l<=0){A[o+3]=0;B[o+3]=0;A[o+1]=-999;continue}p.l-=dt/p.life;p.vy-=p.g*dt;const d=Math.exp(-p.drag*dt);p.vx*=d;p.vy*=d;p.vz*=d;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;const t=1-Math.max(p.l,0);A[o]=p.x;A[o+1]=p.y;A[o+2]=p.z;A[o+3]=p.k?p.size:lerp(p.size,p.size2,Math.sqrt(t));B[o]=p.r;B[o+1]=p.gr;B[o+2]=p.b;B[o+3]=p.k?p.l:p.al*Math.min(1,t*9)*(1-t)*(1-t*.4);if(p.k){C[o]=p.vx;C[o+1]=p.vy;C[o+2]=p.vz;C[o+3]=1}else{C[o]=p.rot;C[o+1]=t*.9*(p.seed-.5);C[o+2]=p.seed;C[o+3]=0}}this.A.needsUpdate=this.B.needsUpdate=this.C.needsUpdate=true}
}
export class Skids{
  constructor(scene){const n=this.n=900;this.P=new Float32Array(n*4*3);this.C=new Float32Array(n*4);const I=[];for(let i=0;i<n;i++){const a=i*4;I.push(a,a+2,a+1,a+1,a+2,a+3)}const g=this.g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(this.P,3).setUsage(THREE.DynamicDrawUsage));g.setAttribute('al',new THREE.BufferAttribute(this.C,1).setUsage(THREE.DynamicDrawUsage));g.setIndex(I);const m=new THREE.Mesh(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,...KEEP,vertexShader:'attribute float al;varying float v;varying vec3 w;void main(){v=al;w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',fragmentShader:'varying float v;varying vec3 w;void main(){gl_FragColor=vec4(.006,.006,.007,v*smoothstep(130.,60.,distance(w,cameraPosition)));}'}));m.frustumCulled=false;m.renderOrder=1;scene.add(m);this.i=0;this.last={}}
  add(id,x,y,z,nx,nz,a){const L=this.last[id];if(a<=0){this.last[id]=null;return}const w=.13,p=[x-nx*w,y+.022,z-nz*w,x+nx*w,y+.022,z+nz*w];if(L){if(Math.hypot(x-L.x,z-L.z)<.28)return;if(Math.hypot(x-L.x,z-L.z)<3){const o=this.i*12;this.P.set(L.p,o);this.P.set(p,o+6);this.C.set([L.a,L.a,a,a],this.i*4);this.i=(this.i+1)%this.n;this.g.attributes.position.needsUpdate=this.g.attributes.al.needsUpdate=true}}this.last[id]={x,z,p,a}}
}
export function rainMesh(){const n=2600,P=[],O=[],I=[];const r=rng(9);for(let i=0;i<n;i++){const a=[r(),r(),r(),r()];for(const[u,v]of[[-1,0],[1,0],[1,1],[-1,1]]){P.push(u,v,0);O.push(...a)}const b=i*4;I.push(b,b+1,b+2,b,b+2,b+3)}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('o',new THREE.Float32BufferAttribute(O,4));g.setIndex(I);
  const m=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:{...U,uVel:{value:new THREE.Vector3()}},transparent:true,depthWrite:false,side:THREE.DoubleSide,...KEEP,vertexShader:`attribute vec4 o;uniform float uTime;uniform vec3 uVel;varying float a;void main(){vec3 B=vec3(26.,16.,26.);vec3 v=vec3(1.6,-11.5-o.w*3.,.8);vec3 p=o.xyz*B+v*uTime;p=mod(p-cameraPosition+B*.5,B)-B*.5+cameraPosition;vec3 rel=v-uVel;vec3 d=rel*.021;vec3 to=normalize(p-cameraPosition);vec3 s=normalize(cross(d,to))*.0042*(1.+distance(p,cameraPosition)*.10);vec3 w=p+d*(position.y-.5)+s*position.x;a=smoothstep(.6,2.5,distance(p,cameraPosition))*(1.-position.y*.6);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,fragmentShader:`varying float a;${COMMON}void main(){gl_FragColor=vec4(skyLod(vec3(0.,.6,.8),6.)*1.6+.03,a*.20);}`}));m.frustumCulled=false;m.renderOrder=12;return m}
