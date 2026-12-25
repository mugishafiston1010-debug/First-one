// Terrain, lake, sky and the baked light that ties them together.
import {THREE,U,fx,place,mapFile,WORLD,TRES,COMMON,TERRAIN_GLSL,SSR_GLSL,pixels,texture,textureArray,clamp,lerp,sstep} from './core.js';
export const LAYER_REFLECT=1;

export async function loadTerrain(track,Q){ // height data was decoded before the track existed; see decodeHeight
}
export async function decodeHeight(){
  const [h,m,c,far]=await Promise.all([pixels(mapFile('height.png')),pixels(mapFile('mask.webp')),pixels(mapFile('canopy.webp')),pixels(mapFile('far.png'))]);
  const n=h.w,data=new Float32Array(n*n*4);for(let i=0;i<n*n;i++){data[i*4]=(h.data[i*4]*256+h.data[i*4+1])/100-64;data[i*4+1]=60;data[i*4+2]=h.data[i*4+2]/255;data[i*4+3]=c.data[i*4]/255}
  const fh=new Float32Array(far.w*far.h);for(let i=0;i<fh.length;i++)fh[i]=(far.data[i*4]*256+far.data[i*4+1])/20-64;
  return{data,n,size:WORLD,mask:m,far:fh,farN:far.w,farSize:36864}}

/** Distance to the road for every terrain cell, so grass, dirt and markings line up exactly. */
export function stampRoad(H,track){const n=H.n,c=WORLD/n,D=H.data,R=18;for(let i=0;i<track.N;i++){const x=track.x[i],z=track.z[i],tx=track.tx[i],tz=track.tz[i],ci=Math.floor((x/WORLD+.5)*n),cj=Math.floor((z/WORLD+.5)*n);
    for(let b=-R;b<=R;b++)for(let a=-R;a<=R;a++){const u=ci+a,v=cj+b;if(u<0||v<0||u>=n||v>=n)continue;const X=(u+.5)*c-WORLD/2-x,Z=(v+.5)*c-WORLD/2-z,al=X*tx+Z*tz,o=(v*n+u)*4+1;const lat=Math.abs(-X*tz+Z*tx),d=Math.abs(al)<track.ds?lat:Math.hypot(X,Z);if(d<D[o])D[o]=d}}}

const HN=(H,x,z)=>{const n=H.n,D=H.data;let u=clamp((x/WORLD+.5)*n-.5,0,n-1.001),v=clamp((z/WORLD+.5)*n-.5,0,n-1.001);const i=u|0,j=v|0,a=u-i,b=v-j,o=(j*n+i)*4;return(D[o]*(1-a)+D[o+4]*a)*(1-b)+(D[o+n*4]*(1-a)+D[o+n*4+4]*a)*b};
const FN=(H,x,z)=>{const n=H.farN,D=H.far;let u=clamp((x/H.farSize+.5)*n-.5,0,n-1.001),v=clamp((z/H.farSize+.5)*n-.5,0,n-1.001);const i=u|0,j=v|0,a=u-i,b=v-j,o=j*n+i;return(D[o]*(1-a)+D[o+1]*a)*(1-b)+(D[o+n]*(1-a)+D[o+n+1]*a)*b};

const TERRAIN_FS=/*glsl*/`
uniform sampler2D uTN,uMask;uniform highp sampler2DArray uGA,uGN;uniform float uFar;
#ifdef CITY
uniform sampler2D uStreet,uFarC;
#endif
vec3 gN,gEm;float gR,gAO;
vec4 lay(vec2 uv,float l){return texture(uGA,vec3(uv,l));}
// fine detail only exists near the camera; the far pixels, which are most of them, skip the read
vec4 fine(vec4 c,vec2 p,vec2 dx,vec2 dy,float s,float l,float near){return near>0.?mix(c,textureGrad(uGA,vec3(p*s,l),dx*s,dy*s),near):c;}
vec3 hueVar(vec2 p){return texture2D(uNoise,p).rgb;}
void ground(vec3 w,vec3 N,float dist,out vec3 alb,out vec3 dn,out float rough,out float ao){
  vec2 q=w.xz/${WORLD}.+.5;vec4 t=texture2D(uTN,q);vec3 m=texture2D(uMask,q).rgb;float road=m.g*0.+t.a*0.;
  if(q.x<0.||q.y<0.||q.x>1.||q.y>1.){t=vec4(.5,.5,1.,.35);
#ifdef CITY
  m=vec3(0.);
#else
  m=vec3(0.,.25,.0);
#endif
  }
  float can=t.a;vec3 v1=hueVar(w.xz/410.),v2=hueVar(w.zx/97.+.37),v3=hueVar(w.xz/23.+.11);
  float steep=1.-N.y;float dirt=clamp(m.b*.86-.22+(v3.z-.5)*.8*step(.02,m.b),0.,1.);
  float rock=smoothstep(.42,.62,steep+(v3.y-.5)*.30)*.9;float dry=clamp((v1.y-.42)*2.3+(v2.z-.5)*1.4,0.,1.)*(1.-can*.7);
  float near=1.-smoothstep(18.,110.,dist);
  vec2 p=w.xz,pX=dFdx(p),pY=dFdy(p);vec4 g0=fine(lay(p*.043+v2.xy*.12,0.),p,pX,pY,.31,0.,near),g1=fine(lay(p.yx*.037+.3,1.),p.yx,pX.yx,pY.yx,.27,1.,near);
  float mixD=clamp((dry-.5)*2.+(g1.g-g0.g)*3.+.5,0.,1.);
  alb=mix(g0.rgb,g1.rgb,mixD);alb*=mix(vec3(1.),vec3(.76,.88,.64)+(v1.zxy-.5)*.45,.85);
  // fields: small plots with their own crop colour, terraces that follow the contour
  float farm=m.g;if(farm>.02){vec2 c=w.xz/34.+v2.xy*.5;vec2 id=floor(c);float r=h12(id),r2=h12(id+7.);vec2 e=abs(fract(c)-.5);float ed=smoothstep(.5,.44,max(e.x,e.y));float ter=smoothstep(.0,.25,abs(fract(w.y/2.6+v3.x*.18)-.5));vec3 crop=r<.3?vec3(.20,.27,.07):r<.55?vec3(.33,.32,.10):r<.75?vec3(.13,.22,.06):vec3(.30,.17,.09);float row=.82+.18*sin((r2>.5?w.x:w.z)*5.2);crop*=mix(1.,row,near)*(.7+.5*g0.g/.3)*(.75+.5*r2);crop=mix(vec3(.17,.16,.06),crop,ed*mix(.55,1.,ter));alb=mix(alb,crop,smoothstep(.15,.6,farm)*.9);dirt=mix(dirt,(r>.75?.5:0.)*ed,smoothstep(.15,.6,farm)*.6);}
#ifdef CITY
  // mown lawns: fairways, parks and verges, with the stripes a mower leaves
  float lawn=m.r;if(lawn>.02){float st=smoothstep(-.35,.35,sin((w.x*.8+w.z*.6)*1.05))*smoothstep(240.,60.,dist);vec3 lc=mix(vec3(.075,.150,.026),vec3(.110,.200,.036),lawn)*(.72+.95*g0.g)*(.92+.16*st)*(.85+.3*v2.y);alb=mix(alb,lc,smoothstep(.05,.45,lawn));dirt*=1.-.9*smoothstep(.05,.4,lawn);}
#else
  float tea=smoothstep(.25,.7,m.r);if(tea>.01){float ph=(w.y*1.9+dot(w.xz,vec2(.35,.22)))*1.05+v3.x*1.6;float row=smoothstep(.10,.34,abs(fract(ph)-.5));float aa=smoothstep(260.,60.,dist);row=mix(.72,row,aa);alb=mix(alb,mix(vec3(.045,.05,.02),vec3(.15,.285,.045)*(.75+.5*v2.z)*(.6+g0.g*1.5),row),tea);dirt*=1.-tea*.8;}
#endif
  alb=mix(alb,alb*vec3(.50,.47,.36)+vec3(.012,.008,.003),can*.75);
  vec4 d0=fine(lay(p*.05,2.),p,pX,pY,.29,2.,near),gr=lay(p*.42,3.);
  float hs=g0.g*.9;float dk=smoothstep(-.18,.18,dirt*1.35-.5+(d0.r-hs)*.55);vec3 red=d0.rgb*vec3(.80,.74,.70);red=mix(red,gr.rgb*.8,.35*v3.y);alb=mix(alb,red,dk);
  vec3 rk=vec3(0.),rn=vec3(0.,0.,1.);if(rock>.01){vec3 bw=pow(abs(N),vec3(4.));bw/=bw.x+bw.y+bw.z;vec3 s=w*.085;rk=lay(s.zy*vec2(1.,-1.),4.).rgb*bw.x+lay(s.xy*vec2(1.,-1.),4.).rgb*bw.z+lay(s.xz,4.).rgb*bw.y;rk*=.55+.9*lay(w.zy*.5,3.).r;rk*=mix(vec3(.92,.78,.64),vec3(.90,.90,.86),v2.x);alb=mix(alb,rk*.72,rock);}
  float shore=smoothstep(1.7,.15,w.y-seaY(w.xz)+(v3.x-.5)*1.4);alb=mix(alb,gr.rgb*vec3(.52,.47,.40),shore);
  rough=mix(.96,.82,rock);rough=mix(rough,.45,shore*.6);ao=t.b*(1.-.55*can*(1.-near*.4));
  float pave=0.;gEm=vec3(0.);
#ifdef CITY
  if(q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.){
    // streets are stored as the distance to their edge, so kerbs stay sharp close up
    vec3 s3=texture2D(uStreet,q).rgb;float sp=(s3.r*255.-128.)/14.,su=(s3.g*255.-128.)/14.,aa=clamp(fwidth(sp),.05,2.);float urban=smoothstep(.02,.22,m.b+m.r*.5);
    float mur=smoothstep(-aa-.35,aa+.25,su+(v3.y-.5)*1.3);if(mur>0.){vec3 mc=d0.rgb*vec3(1.02,.80,.66)*(.78+.5*v3.z);mc*=1.-.22*exp(-sqr((su-1.25)/.38))*near;alb=mix(alb,mc,mur);}
    float lot=smoothstep(.35,.65,s3.b);vec3 as=gr.rgb*vec3(.30,.30,.31)*(.8+.45*v3.x);alb=mix(alb,as*1.35,lot);
    float walk=smoothstep(-2.15-aa,-2.15+aa,sp)*urban;vec2 bk=w.xz*vec2(4.6,9.2);bk.x+=step(.5,fract(bk.y*.5))*.5;vec2 bf=abs(fract(bk)-.5);float joint=smoothstep(.5,.40,max(bf.x,bf.y));vec3 pv=mix(vec3(.235,.150,.115),vec3(.260,.245,.225),step(.45,v2.x))*(.80+.35*h12(floor(bk))*near)*mix(1.,.62+.38*joint,near);alb=mix(alb,pv*(.75+.5*v3.z),walk);
    float kb=smoothstep(-.34-aa,-.34+aa,sp);alb=mix(alb,vec3(.40,.385,.355)*(.7+.5*v3.x),kb);
    float asp=smoothstep(-aa*.5,aa*.5,sp);float wk=1.-smoothstep(1.2,.1,sp)*.25;alb=mix(alb,as*wk,asp);
    // painted kerbs, black and white, as on every Kigali avenue
    float pk=smoothstep(-.34-aa,-.34+aa,sp)*(1.-smoothstep(0.,aa,sp))*urban*near;alb=mix(alb,mix(vec3(.030),vec3(.56,.55,.52),step(.5,fract((w.x*.8+w.z*.6)*.8)))*(.75+.4*v3.x),pk*.9);
    // sodium street lighting: warm pools along the paved streets
    if(uLamp>0.)gEm=alb*vec3(1.,.56,.20)*smoothstep(-9.,1.,sp)*(.35+1.3*texture2D(uNoise,w.xz*.016).g*texture2D(uNoise,w.zx*.007).b*1.6)*uNight*1.0;
    pave=max(max(asp,kb),max(walk,lot));rough=mix(rough,.84,pave);dk*=1.-pave;
  }else{vec2 f2=w.xz/9200.+.5;vec2 fe=smoothstep(.5,.44,abs(f2-.5));float k=fe.x*fe.y;vec3 fc=texture2D(uFarC,f2).rgb;alb=mix(alb,fc*vec3(.70,.80,.70),k);ao=mix(ao,.86,k);}
#endif
  dn=vec3(0.,0.,1.);
#ifdef DETAIL
  if(near>.01){vec3 a=texture(uGN,vec3(p*.31,0.)).rgb,b=texture(uGN,vec3(p*.29,2.)).rgb,c=texture(uGN,vec3(w.zy*.5,3.)).rgb;vec3 n=mix(a,b,dk);n=mix(n,c,rock);n=mix(n,vec3(.5,.5,1.),pave*.8);dn=normalize(vec3((n.xy*2.-1.)*near*1.15,1.));ao*=mix(1.,.45+.55*n.z,near);}
#endif
  alb*=mix(1.,.55,uWet*.8)*1.0;rough=mix(rough,rough*.55,uWet);
}`;
export function groundMaterial(U2,Q,far=false){
  const m=new THREE.MeshStandardMaterial({roughness:1,metalness:0,envMapIntensity:1});const city=place.map.city;m.defines={...m.defines,...(Q.det?{DETAIL:1}:{}),...(city?{CITY:1}:{}),...(Q.mirror?{MIRROR:1}:{})};
  return fx(m,{key:'terrain'+Q.det+city,u:U2,vp:'varying vec3 vGN;',v:[['beginnormal_vertex','vGN=normal;']],fp:'varying vec3 vGN;'+TERRAIN_FS,f:[
    ['map_fragment',`
#ifdef MIRROR
    if(vWP.y<uClipY)discard;
#endif
    vec3 tA,tD;float tR,tAO;vec3 wn;vec2 tq=vWP.xz/${WORLD}.+.5;if(tq.x>0.&&tq.y>0.&&tq.x<1.&&tq.y<1.&&uFar<.5){vec2 nn=texture2D(uTN,tq).rg*2.-1.;wn=normalize(vec3(nn.x,sqrt(max(.02,1.-dot(nn,nn))),nn.y));}else wn=normalize(vGN);
      ground(vWP,wn,length(vWP-cameraPosition),tA,tD,tR,tAO);diffuseColor.rgb=tA;`],
    ['emissivemap_fragment','totalEmissiveRadiance+=gEm;'],['roughnessmap_fragment','roughnessFactor=tR;'],
    ['normal_fragment_begin',`{vec3 T=normalize(vec3(wn.y,-wn.x,0.)),B=cross(T,wn);vec3 n=normalize(T*tD.x-B*tD.y+wn*tD.z);normal=normalize((viewMatrix*vec4(n,0.)).xyz);nonPerturbedNormal=normal;}`],
    ['aomap_fragment','reflectedLight.indirectDiffuse*=tAO;reflectedLight.indirectSpecular*=tAO*tAO;reflectedLight.directDiffuse*=mix(1.,tAO,.35);']]})}

export class World{
  constructor(scene,renderer,track,H,Q){Object.assign(this,{scene,renderer,track,H,Q});this.chunks=[];this.group=new THREE.Group();scene.add(this.group)}
  async load(){const Q=this.Q,H=this.H,n=H.n;
    const [ga,gn,noise,wn]=await Promise.all([textureArray('ground.webp',5,{srgb:true,aniso:Q.det?8:4,scale:Q.gscale}),textureArray('ground_n.webp',5,{scale:Q.gscale*(Q.det?1:.5)}),texture('noise.webp',{aniso:4}),texture('water_n.webp',{aniso:8})]);
    const tt=new THREE.DataTexture(H.data,n,n,THREE.RGBAFormat,THREE.FloatType);tt.needsUpdate=true;U.uTerrain.value=tt;U.uNoise.value=noise;
    const N=new Uint8Array(n*n*4),D=H.data,c2=2*WORLD/n;for(let j=0;j<n;j++)for(let i=0;i<n;i++){const o=(j*n+i)*4,l=D[(j*n+Math.max(i-1,0))*4],r=D[(j*n+Math.min(i+1,n-1))*4],u=D[(Math.max(j-1,0)*n+i)*4],d=D[(Math.min(j+1,n-1)*n+i)*4];let x=(l-r)/c2,z=(u-d)/c2;const k=1/Math.sqrt(x*x+z*z+1);N[o]=(x*k*.5+.5)*255;N[o+1]=(z*k*.5+.5)*255;N[o+2]=D[o+2]*255;N[o+3]=D[o+3]*255}
    const mk=(d,w)=>{const t=new THREE.DataTexture(d,w,w,THREE.RGBAFormat,THREE.UnsignedByteType);t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;return t};
    U.uTN.value=mk(N,n);U.uMask.value=mk(H.mask.data,H.mask.w);
    this.gu={uGA:{value:ga},uGN:{value:gn},uFar:{value:0}};if(place.map.city){const[s,f]=await Promise.all([texture(mapFile('streets.png'),{repeat:false,aniso:16}),texture(mapFile('farc.webp'),{srgb:true,repeat:false,aniso:8})]);this.gu.uStreet={value:s};this.gu.uFarC={value:f}}const sea=this.track.sea;U.uSea.value.set(...(sea?[sea[0],sea[1],sea[2],sea[3]]:[0,0,1e6,0]));this.mat=groundMaterial(this.gu,Q);this.matFar=groundMaterial({...this.gu,uFar:{value:1}},Q);
    this.buildTerrain();this.buildFar();this.buildWater(wn);this.buildSky();
    this.shadowH=new Float32Array(n*n);const st=new THREE.DataTexture(new Uint16Array(n*n),n,n,THREE.RedFormat,THREE.HalfFloatType);st.magFilter=st.minFilter=THREE.LinearFilter;U.uShadowH.value=st}
  /** The ground has the most expensive shader and most of it is hidden by the city, the road and the trees, so it is drawn after them. */
  buildTerrain(){const S=16,cs=WORLD/S,H=this.H;this.cs=cs;const LV=[64,32,16,8];
    const idx=LV.map(k=>{const a=[],w=k+3;for(let j=0;j<k+2;j++)for(let i=0;i<k+2;i++){const p=j*w+i;a.push(p,p+w,p+1,p+1,p+w,p+w+1)}return new THREE.BufferAttribute(new Uint16Array(a),1)});
    // `lv` is the detail level and `n` the number of cells along one side: 1, or 2 and 4 for the larger pieces used far away
    const build=(x0,z0,n,l)=>{const k=LV[l]*n,w=k+3,P=new Float32Array(w*w*3),st=cs*n/k;let mn=1e9,mx=-1e9;for(let j=0;j<w;j++)for(let i=0;i<w;i++){const a=clamp(i-1,0,k),b=clamp(j-1,0,k),sk=i==0||j==0||i==w-1||j==w-1,x=x0+a*st,z=z0+b*st;let y=HN(H,x,z);if(!sk){mn=Math.min(mn,y);mx=Math.max(mx,y)}else y-=l?6+l*4:3;const o=(j*w+i)*3;P[o]=x;P[o+1]=y;P[o+2]=z}
        const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));const N=new Int8Array(w*w*3);for(let i=0;i<w*w;i++)N[i*3+1]=127;g.setAttribute('normal',new THREE.BufferAttribute(N,3,true));g.setIndex(idx[LV.indexOf(k)]);const cy=(mn+mx)/2,h=cs*n/2;g.boundingSphere=new THREE.Sphere(new THREE.Vector3(x0+h,cy,z0+h),Math.hypot(cs*n*.71,(mx-mn)/2+8));
        const m=new THREE.Mesh(g,this.mat);m.receiveShadow=true;m.visible=false;m.matrixAutoUpdate=false;m.layers.enable(LAYER_REFLECT);m.under=mx<-1.5;m.renderOrder=1;this.group.add(m);return m};
    for(let cj=0;cj<S;cj++)for(let ci=0;ci<S;ci++){const x0=ci*cs-WORLD/2,z0=cj*cs-WORLD/2;this.chunks.push({x:x0+cs/2,z:z0+cs/2,lod:-1,mesh:[],build(l){return this.mesh[l]=build(x0,z0,1,l)}})}
    // groups of 4 x 4 and 2 x 2 cells: when all cells of a group want the same low detail, one mesh draws them all, with the same surface
    const at=(i,j)=>this.chunks[j*S+i],grp=(i,j,n)=>{const kids=[],x0=i*cs-WORLD/2,z0=j*cs-WORLD/2;if(n==2)for(let b=0;b<2;b++)for(let a=0;a<2;a++)kids.push(at(i+a,j+b));else for(let b=0;b<2;b++)for(let a=0;a<2;a++)kids.push(grp(i+a*n/2,j+b*n/2,n/2));return{kids,n,lod:-1,mesh:[],build(l){return this.mesh[l]=build(x0,z0,n,l)}}};
    this.tree=[];for(let j=0;j<S;j+=4)for(let i=0;i<S;i+=4)this.tree.push(grp(i,j,4))}
  buildFar(){const H=this.H,rings=[];let r=WORLD/2*.985;const RN=54,A=this.Q.det?360:200;const P=[],I=[];
    const sq=(a,R)=>{const c=Math.cos(a),s=Math.sin(a),k=1/Math.max(Math.abs(c),Math.abs(s)),t=clamp((R-1536)/2600);const q=lerp(k,1.0+.12*(1-t),t);return[c*q*R,s*q*R]};
    for(let i=0;i<=RN;i++){const R=r*Math.pow(17800/r,Math.pow(i/RN,1.05));rings.push(R)}
    for(let i=0;i<=RN;i++)for(let j=0;j<=A;j++){const[x,z]=sq(j/A*Math.PI*2,rings[i]);const inn=Math.max(Math.abs(x),Math.abs(z))<WORLD/2;let y=inn?HN(H,x,z)-2.5:lerp(HN(H,clamp(x,-1535,1535),clamp(z,-1535,1535)),FN(H,x,z),sstep(1536,2300,Math.max(Math.abs(x),Math.abs(z))));P.push(x,Math.max(y,-30),z)}
    for(let i=0;i<RN;i++)for(let j=0;j<A;j++){const p=i*(A+1)+j,q=p+A+1;I.push(p,p+1,q,p+1,q+1,q)}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setIndex(I);g.computeVertexNormals();const m=new THREE.Mesh(g,this.matFar);m.frustumCulled=false;m.layers.enable(LAYER_REFLECT);m.receiveShadow=true;m.matrixAutoUpdate=false;m.renderOrder=2;this.group.add(m);this.farMesh=m}
  buildWater(wn){const sea=this.track.sea;const g=new THREE.CircleGeometry(sea?sea[2]:17500,64);g.rotateX(-Math.PI/2);
    const m=new THREE.ShaderMaterial({defines:this.Q.mirror?{MIRROR:1}:{},uniforms:{...U,uGA:this.gu.uGA,uWN:{value:wn},uDeep:{value:new THREE.Color(.006,.030,.036)},uShal:{value:new THREE.Color(.035,.105,.085)}},vertexShader:/*glsl*/`varying vec3 vWP;void main(){vWP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vWP,1.);}`,
      fragmentShader:/*glsl*/`varying vec3 vWP;precision highp sampler2DArray;uniform sampler2DArray uGA;uniform sampler2D uMirror;uniform mat4 uMirrorM;uniform float uMirrorOn;uniform sampler2D uWN;uniform vec3 uDeep,uShal;${COMMON}${TERRAIN_GLSL}${SSR_GLSL}
      vec2 wv(vec2 p,vec2 d,float s){return texture2D(uWN,p*s+d*uTime).xy*2.-1.;}
      void main(){vec3 v=vWP-cameraPosition;float dist=length(v);v/=dist;vec2 p=vWP.xz;float rain=uWet;
        float f1=1./(1.+dist*.022),f2=1./(1.+dist*.0045),f3=1./(1.+dist*.0011);
        vec2 n=wv(p,vec2(.022,.017),.145)*.34*f1+wv(p.yx,vec2(-.012,.019),.047)*.42*f2+wv(p,vec2(.0045,-.0062),.0113)*.36*f3+wv(p.yx,vec2(.002,.003),.0021)*.17;
        float gust=texture2D(uNoise,p*.0011+uTime*.0009).g;n*=.30+.75*smoothstep(.25,.75,gust)+rain*.35;
        vec3 N=normalize(vec3(n.x*.62,1.,n.y*.62));float bed=-12.;vec2 q=p/${WORLD}.+.5;if(q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.)bed=terr(p).x-uSea.w;float dep=max(0.,-bed);float rough=1.6+2.6*(1.-f2);
        float nv=clamp(dot(N,-v),.03,1.);float F=.02+.98*pow(1.-nv,5.);F=min(F,.92);
        vec3 r=reflect(v,N);r.y=abs(r.y)+.004;r=normalize(r);vec3 R=skyLod(r,rough);
#ifdef MIRROR
        if(uMirrorOn>.5){vec4 q4=uMirrorM*vec4(vWP,1.);vec2 mu=q4.xy/q4.w+vec2(n.x,abs(n.y)*1.6+n.x*.4)*vec2(.055,.085)*(.35+.65*f2);R=textureLod(uMirror,clamp(mu,.002,.998),.4+1.6*rain+1.2*(1.-f2)).rgb;}else
#endif
        {
        vec4 s=ssr(vWP+vec3(0.,.02,0.),normalize(vec3(r.x,r.y,r.z)),dist<400.?500.:1800.,ign(gl_FragCoord.xy));R=mix(R,s.rgb,s.a);}
        float sh=hillSun(vWP);float sl=max(dot(N,uSunDir),0.);
        vec3 H=normalize(uSunDir-v);float a=mix(.045,.13,1.-f3)+rain*.05;float a2=a*a;a2*=a2;a2=max(a2,2e-5);float nh=max(dot(N,H),0.);float d=nh*nh*(a2*1.-1.)+1.;float D=min(a2/(3.14159*d*d),900.);float Fh=.02+.98*pow(1.-clamp(dot(H,-v),0.,1.),5.);
        vec3 spec=uSunCol*sh*D*Fh*.25/max(nv,.12)*step(.0,uSunDir.y)*sl*1.6;
        float path=dep/max(-v.y,.16);vec3 T=exp(-vec3(.55,.20,.24)*min(path,40.)*.42);vec3 amb=skyLod(vec3(0.,1.,0.),7.)*.55+uSunCol*sh*uSunDir.y*.30;
        vec3 body=mix(uDeep,uShal,exp(-dep*.35))*amb*2.4;vec3 bottom=vec3(.17,.12,.07)*amb*.55;
        // shallow water: the bed seen through the bent light ray, with caustics dancing on it
        if(dep<3.5&&dist<260.){vec3 rf=refract(v,N,.75);vec2 bp=p+rf.xz/max(-rf.y,.25)*dep;vec3 sand=texture(uGA,vec3(bp*.31,2.)).rgb*vec3(1.05,.95,.78);float ca=caustic(bp+uSunDir.xz/max(uSunDir.y,.2)*dep*.75);ca=mix(.5,ca,smoothstep(260.,60.,dist))*smoothstep(.02,.35,dep)*exp(-dep*.55);bottom=sand*(amb*.75+uSunCol*sh*uSunDir.y*(.22+1.35*ca));}vec3 col=body*(1.-T)+bottom*T;
        // light through the wave crests
        col+=uShal*uSunCol*sh*pow(max(dot(v,uSunDir),0.),3.)*.05;
        vec3 c=mix(col,R,F)+spec;
        float fo=smoothstep(.85,.0,dep+.35*sin(uTime*.55+dep*5.+gust*18.)*.5);fo*=smoothstep(.42,.78,texture2D(uNoise,p*.16+n*.2+uTime*.006).b+.22*fo);c=mix(c,amb*1.15,fo*.55*smoothstep(500.,80.,dist));
        gl_FragColor=vec4(applyFog(c,vWP,cameraPosition),1.);}`});
    this.water=new THREE.Mesh(g,m);this.water.frustumCulled=false;this.water.layers.enable(LAYER_REFLECT);this.water.renderOrder=5;if(sea){this.water.position.set(sea[0],sea[3],sea[1]);this.water.frustumCulled=true}this.scene.add(this.water)}
  buildSky(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
    const m=new THREE.ShaderMaterial({depthWrite:false,depthFunc:THREE.LessEqualDepth,uniforms:{...U,uDisk:{value:1}},vertexShader:`varying vec3 vD;void main(){vec4 p=vec4(position.xy,1.,1.);vec4 v=inverse(projectionMatrix)*p;vD=(v.xyz/v.w)*mat3(viewMatrix);gl_Position=p;}`,
      fragmentShader:/*glsl*/`varying vec3 vD;uniform float uDisk;${COMMON}
      void main(){vec3 d=normalize(vD);vec3 q=vec3(d.x,max(d.y,.0008),d.z);vec2 uv=skyUV(q);vec3 c=skyDec(textureLod(uSky,uv,0.).rgb);
        c=mix(c,fogCol(d),smoothstep(.045,-.01,d.y)*.85);float m=dot(d,uSunDir);float vis=clamp(dot(skyLod(uSunDir,3.),vec3(.33))/(uSkyGain*2.),0.,1.);
        if(uStars>0.&&d.y>.01){vec3 a3=d*190.;vec3 ci=floor(a3);float st=0.;float r3=h12(ci.xy+ci.z*37.7);vec3 of=vec3(h12(ci.yz+3.1),h12(ci.zx+7.7),h12(ci.xy+9.2))*.6+.2;float ds=length(fract(a3)-of);st=step(.945,r3)*smoothstep(.19,.02,ds)*(.12+1.6*pow(fract(r3*91.7),5.))*(.80+.20*sin(uTime*3.+r3*900.));
          // the band of the Milky Way, dark at Kigali because of the lamps, clear over the lake
          float mw=dot(d,vec3(.62,.12,-.775)),dk=uLamp>0.?.35:1.;mw=exp(-mw*mw*26.)*(.35+1.3*smoothstep(.40,.66,textureLod(uNoise,d.xz*.55+d.y*.4,0.).g*.6+textureLod(uNoise,d.zx*1.9+d.y,1.).b*.4));vec3 sc=mix(vec3(1.,.84,.66),vec3(.74,.86,1.),fract(r3*37.3));
          c+=(sc*st*(1.7+2.2*mw)*(.5+.5*dk)+vec3(.80,.86,1.)*mw*.011*dk)*uStars*smoothstep(.02,.35,d.y)*smoothstep(.14,.04,dot(c,vec3(.33)));}
        if(uStars>0.){ // the moon, three quarters full, a little larger than life
          vec3 t=normalize(cross(uSunDir,vec3(0.,1.,0.))),b=cross(t,uSunDir);vec2 p=vec2(dot(d,t),dot(d,b))/.0125;float r=length(p)+step(m,0.)*9.;c+=vec3(.55,.70,1.)*uStars*(.030*exp(-r*.22)+.010*exp(-r*.045));
          if(r<1.){vec3 n=vec3(p,sqrt(1.-r*r));float lit=smoothstep(-.06,.45,dot(n,vec3(-.66,.30,.69))),sea=textureLod(uNoise,p*.16+.23,1.).g*.65+textureLod(uNoise,p*.55+.6,0.).b*.35;c=mix(c,vec3(1.,.96,.88)*(.02+.80*lit*mix(.52,1.,smoothstep(.40,.56,sea))),smoothstep(1.,.90,r)*uStars*smoothstep(.30,.05,dot(c,vec3(.33))));}}
        c+=uSunCol*uDisk*(1.-uStars)*(smoothstep(.99990,.99996,m)*26.+pow(max(m,0.),1800.)*.9+pow(max(m,0.),220.)*.09)*mix(.35,1.,vis);
        gl_FragColor=vec4(c,1.);}`});
    this.sky=new THREE.Mesh(g,m);this.sky.frustumCulled=false;this.sky.renderOrder=4;this.sky.layers.enable(LAYER_REFLECT);this.scene.add(this.sky)}
  /** Height of the far hills as drawn, for things placed outside the detailed map. */
  farY(x,z){const m=Math.max(Math.abs(x),Math.abs(z));return m<WORLD/2?HN(this.H,x,z):lerp(HN(this.H,clamp(x,-1535,1535),clamp(z,-1535,1535)),FN(this.H,x,z),sstep(1536,2300,m))}
  /** Planar reflection: the scene drawn again from below the lake surface. Skipped when no water can be seen. */
  mirror(cam,W,Hh){const Q=this.Q,r=this.renderer,Y=U.uSea.value.w;U.uMirrorOn.value=0;if(!Q.mirror)return;if((this.mt=(this.mt??0)+1)%8==1)this.lakeSeen=this.seesLake(cam);if(!this.lakeSeen)return;
    const w=Math.max(2,W*Q.mirror|0),h=Math.max(2,Hh*Q.mirror|0);if(!this.mrt||this.mrt.width!=w||this.mrt.height!=h){this.mrt?.dispose();this.mrt=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter});U.uMirror.value=this.mrt.texture}
    const c=this.mc??=new THREE.PerspectiveCamera(),d=this._md??=new THREE.Vector3(),t=this._mt??=new THREE.Vector3();cam.getWorldDirection(d);c.position.set(cam.position.x,2*Y-cam.position.y,cam.position.z);c.up.set(0,1,0).applyQuaternion(cam.quaternion);c.up.y*=-1;c.up.negate();t.set(c.position.x+d.x,c.position.y-d.y,c.position.z+d.z);c.lookAt(t);c.near=cam.near;c.far=cam.far;c.projectionMatrix.copy(cam.projectionMatrix);c.projectionMatrixInverse.copy(cam.projectionMatrixInverse);c.updateMatrixWorld();c.layers.set(LAYER_REFLECT);
    U.uMirrorM.value.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const on=U.uSSR.value,cu=U.uCubeOn.value,se=r.shadowMap.autoUpdate;U.uSSR.value=0;U.uClipY.value=Y+.02;r.shadowMap.autoUpdate=false;this.water.visible=false;r.setRenderTarget(this.mrt);r.clear();r.render(this.scene,c);this.water.visible=true;r.shadowMap.autoUpdate=se;U.uClipY.value=-1e4;U.uSSR.value=on;U.uCubeOn.value=cu;U.uMirrorOn.value=1}
  seesLake(cam){const s=U.uSea.value,H=this.H,P=cam.position,d=this._sd??=new THREE.Vector3();const asp=cam.aspect,t=Math.tan(cam.fov*Math.PI/360);for(let a=-3;a<=3;a++)for(let b=0;b<9;b++){d.set(a/3*t*asp,-t*(b/8)*.96-.004,-1).applyQuaternion(cam.quaternion);if(d.y>-.002)continue;const k=(s.w-P.y)/d.y,x=P.x+d.x*k,z=P.z+d.z*k;if(k<0||k>2500||Math.hypot(x-s.x,z-s.y)>s.z||Math.abs(x)>1530||Math.abs(z)>1530||HN(H,x,z)>s.w)continue;let ok=true;for(let i=1;i<14&&ok;i++){const f=i/14;ok=HN(H,P.x+(x-P.x)*f,P.z+(z-P.z)*f)<P.y+(s.w-P.y)*f+.6}if(ok)return true}return false}
  /** Terrain shadow height for the current sun: anything below it is in the shade of a hill. */
  sunShade(sun){const n=this.H.n,D=this.H.data,S=this.shadowH,c=WORLD/n,l=Math.hypot(sun.x,sun.z),tan=sun.y/l;let dx=sun.x/l,dz=sun.z/l;const mx=Math.max(Math.abs(dx),Math.abs(dz));dx/=mx;dz/=mx;const drop=c*tan/mx;
    const xm=Math.abs(dx)>=Math.abs(dz);const out=U.uShadowH.value.image.data;const hf=THREE.DataUtils.toHalfFloat;
    for(let a=0;a<n;a++){const p=xm?(dx>0?n-1-a:a):(dz>0?n-1-a:a);for(let b=0;b<n;b++){const i=xm?p:b,j=xm?b:p;let s=-70;const u=i+dx,v=j+dz;if(u>=0&&v>=0&&u<=n-1&&v<=n-1){const i0=Math.floor(u),j0=Math.floor(v),fu=u-i0,fv=v-j0;let s0,h0,k0=j0*n+i0;if(xm){const k1=Math.min(j0+1,n-1)*n+i0;s0=S[k0]*(1-fv)+S[k1]*fv;h0=D[k0*4]*(1-fv)+D[k1*4]*fv}else{const k1=j0*n+Math.min(i0+1,n-1);s0=S[k0]*(1-fu)+S[k1]*fu;h0=D[k0*4]*(1-fu)+D[k1*4]*fu}s=Math.max(s0,h0)-drop}S[j*n+i]=s}}
    for(let i=0;i<n*n;i++)out[i]=hf(Math.max(-70,S[i]));U.uShadowH.value.needsUpdate=true}
  update(cam){const k=this.Q.name=='low'?.6:this.Q.name=='medium'?.85:1.15;let ch=false;for(const c of this.chunks){const d=Math.max(0,Math.hypot(c.x-cam.x,c.z-cam.z)-this.cs*.6),l=d<150*k?0:d<430*k?1:d<1000*k?2:3;if(l!=c.lod){c.lod=l;ch=true}}if(ch)this.arrange();if(this.refl&&this.Q.cube&&(this.rt=(this.rt??0)+1)%20==1)this.cullReflections(cam);if(!this.track.sea)this.water.position.set(cam.x,0,cam.z)}
  /** Static things on the road and in the city are seen in the car paint. Around the city circuit, which has no lake that mirrors them, those more than 380 m away are left out: they would be smaller than a pixel there. */
  reflect(m){m.layers.enable(LAYER_REFLECT);if(!this.track.sea)(this.refl??=[]).push(m)}
  cullReflections(cam){const c=this._rc??=new THREE.Vector3();for(const m of this.refl){const s=m.isInstancedMesh?m.boundingSphere:m.geometry.boundingSphere;if(!s)continue;c.copy(s.center);if(c.distanceTo(cam)-s.radius<380)m.layers.enable(LAYER_REFLECT);else m.layers.disable(LAYER_REFLECT)}}
  /** Shows the largest piece that covers cells of one low detail level, and single cells near the camera. Runs only when a cell changes its level. */
  arrange(){for(const m of this.shown??[])m.visible=false;const out=this.shown=[];const lv=g=>{if(!g.kids)return g.lod;let l=lv(g.kids[0]);for(let i=1;i<4;i++)if(lv(g.kids[i])!=l)l=-1;return g.lod=l};
    const put=g=>{if(g.kids&&g.lod<(g.n>2?2:1)){g.kids.forEach(put);return}const m=g.mesh[g.lod]??g.build(g.lod);if(!m.under){m.visible=true;out.push(m)}};for(const g of this.tree){lv(g);put(g)}}
}
