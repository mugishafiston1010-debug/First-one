// Shared helpers: loading, maths, quality tiers, and the lighting/fog code every material uses.
import * as THREE from '../vendor/three.module.js';
export {THREE};
import {clamp,lerp,sstep,wrap,damp,angDiff,rng} from './core-math.js';
export {clamp,lerp,sstep,wrap,damp,angDiff,rng};

// ---------------------------------------------------------------- loading
export const load={done:0,total:1,onstep:null,step(b){this.done+=b;this.onstep?.(Math.min(1,this.done/this.total))}};
const BASE=new URL('../assets/',import.meta.url);
async function grab(name){
  const r=await fetch(new URL(name,BASE));if(!r.ok)throw new Error(`Could not load ${name} (${r.status})`);
  if(!r.body)return r.arrayBuffer().then(b=>(load.step(b.byteLength),b));
  const rd=r.body.getReader(),parts=[];let n=0;for(;;){const{done,value}=await rd.read();if(done)break;parts.push(value);n+=value.length;load.step(value.length)}
  const o=new Uint8Array(n);let k=0;for(const p of parts){o.set(p,k);k+=p.length}return o.buffer}
/** The two circuits. Each has its own folder of map files; everything else is shared. */
export const MAPS={kigali:{dir:'kigali/',name:'Kigali',city:true,banner:'KIGALI',size:0},kivu:{dir:'',name:'Lake Kivu',city:false,banner:'THOUSAND HILLS',size:0}};
export const place={id:'kigali',get map(){return MAPS[this.id]}};
export const mapFile=n=>place.map.dir+n;
export const loadJSON=async n=>JSON.parse(new TextDecoder().decode(await grab(n)));
const mime={png:'image/png',webp:'image/webp',jpg:'image/jpeg'};
async function bitmap(name,flip=false){const b=new Blob([await grab(name)],{type:mime[name.split('.').pop()]});return createImageBitmap(b,{premultiplyAlpha:'none',colorSpaceConversion:'none',imageOrientation:flip?'flipY':'from-image'})}
export async function pixels(name,scale=1){const bm=await bitmap(name),w=bm.width*scale|0,h=bm.height*scale|0,c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(bm,0,0,w,h);const d=x.getImageData(0,0,w,h).data;bm.close();c.width=0;return{data:new Uint8Array(d.buffer),w,h}}
export async function texture(name,{srgb=false,repeat=true,aniso=8,mip=true}={}){const bm=await bitmap(name);const t=new THREE.Texture(bm);t.flipY=false;t.premultiplyAlpha=false;t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;t.wrapS=t.wrapT=repeat?THREE.RepeatWrapping:THREE.ClampToEdgeWrapping;t.anisotropy=aniso;t.generateMipmaps=mip;t.minFilter=mip?THREE.LinearMipmapLinearFilter:THREE.LinearFilter;t.needsUpdate=true;return t}
export async function textureArray(name,layers,{srgb=false,aniso=4,scale=1}={}){const p=await pixels(name,scale);const t=new THREE.DataArrayTexture(p.data,p.w,p.h/layers|0,layers);t.format=THREE.RGBAFormat;t.type=THREE.UnsignedByteType;t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=aniso;t.needsUpdate=true;return t}
/** Meshes are stored as text: every number is the difference from the previous vertex (see tools/to_json.mjs). */
export async function meshPack(name){const sum=(d,st,T,f=(v)=>v)=>{const o=new T(d.length),c=new Array(st).fill(0);for(let i=0;i<d.length;i++){const k=i%st;c[k]+=d[i];o[i]=f(c[k],k)}return o};
  return(await loadJSON(name)).map(m=>{const s=m.scale,attr={pos:sum(m.pos,4,Int16Array,(v,k)=>k==3?Math.min(32767,v*s.ao):v*s.pos)};const n=m.pos.length/4,q=sum(m.nor,3,Int32Array),N=attr.nor=new(m.col?Int8Array:Int16Array)(n*4),lim=m.col?127:32767;for(let i=0;i<n;i++)for(let k=0;k<3;k++)N[i*4+k]=clamp(q[i*3+k]*s.nor,-lim,lim);
    if(m.uv)attr.uv=sum(m.uv,2,Float32Array,v=>v*s.uv);if(m.col)attr.col=sum(m.col,4,Uint8Array);return{name:m.name,mat:m.mat,lod:m.lod,attr,index:sum(m.idx,1,n>65535?Uint32Array:Uint16Array)}})}

// ---------------------------------------------------------------- quality
export const TIERS={
  low:   {ao:0,vol:0,soft:0,mirror:0,name:'low',   px:1.0,maxH:720, msaa:0,shadow:1024,grass:0,   grassR:0,  t0:0,  t1:70, far:2048,cube:0,  cubeEvery:0,ssr:0,blur:0,gscale:.5, det:0,shafts:0,cars:1},
  medium:{ao:1,vol:12,soft:0,mirror:0,name:'medium',px:1.25,maxH:900,msaa:2,shadow:1536,grass:.55,grassR:44, t0:26, t1:100,far:2048,cube:128, cubeEvery:3,ssr:0,blur:1,gscale:.5, det:1,shafts:1,cars:0},
  high:  {ao:1,vol:20,soft:1,mirror:.5,name:'high',  px:1.5,maxH:1200,msaa:4,shadow:2048,grass:1,   grassR:62, t0:46, t1:140,far:4096,cube:256,cubeEvery:2,ssr:1,blur:1,gscale:1,  det:1,shafts:1,cars:0},
  ultra: {ao:1,vol:28,soft:1,mirror:.75,name:'ultra', px:2,  maxH:2160,msaa:4,shadow:3072,grass:1.35,grassR:84, t0:70, t1:190,far:4096,cube:384,cubeEvery:1,ssr:1,blur:1,gscale:1,  det:1,shafts:1,cars:0}};

// ---------------------------------------------------------------- lighting shared by every material
export const U={
  uTime:{value:0},uSunDir:{value:new THREE.Vector3(0,1,0)},uSunCol:{value:new THREE.Color()},uSky:{value:null},uSkyGain:{value:1},uFog:{value:new THREE.Vector4(.00011,.0032,.00001,1)},
  uShadowH:{value:null},uFarSh:{value:null},uFarMat:{value:new THREE.Matrix4()},uTerrain:{value:null},uTN:{value:null},uMask:{value:null},uNoise:{value:null},uWet:{value:0},uWind:{value:1},
  uCube:{value:null},uCubeOn:{value:0},uCubeL:{value:7},uIn:{value:0},uPrev:{value:null},uPrevD:{value:null},uPrevVP:{value:new THREE.Matrix4()},uSSR:{value:0},uNight:{value:0},uHead:{value:[new THREE.Vector4(),new THREE.Vector4()]},uCentre:{value:new THREE.Vector3()},uSea:{value:new THREE.Vector4(0,0,1e6,0)},uSoft:{value:0},uClipY:{value:-1e4},uMirror:{value:null},uMirrorM:{value:new THREE.Matrix4()},uMirrorOn:{value:0},uLamp:{value:0},uStars:{value:0},uCloud:{value:new THREE.Vector4()},uMist:{value:new THREE.Vector4(0,20,.04,0)},uSkyS:{value:new THREE.Vector2()}};
export const WORLD=3072,TRES=1024;
export const COMMON=/*glsl*/`
#ifndef TH_COMMON
#define TH_COMMON
uniform float uTime,uSkyGain,uWet,uWind,uNight,uClipY,uLamp,uStars;uniform vec3 uSunDir,uSunCol;uniform vec4 uFog,uSea,uCloud,uMist;uniform vec2 uSkyS;uniform sampler2D uSky,uShadowH,uNoise;
// A square. pow() of a number below zero has no defined result: Apple graphics chips return "not a number", which is drawn black.
float sqr(float x){return x*x;}
// true when a colour holds something that is not a finite number; reads the bits, because a compiler may drop isnan()
bool broken(vec3 c){return any(equal(floatBitsToUint(c)&uvec3(0x7f800000u),uvec3(0x7f800000u)));}
float seaY(vec2 p){return distance(p,uSea.xy)<uSea.z?uSea.w:-999.;}
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
// clouds drift slowly round the sky, but stay put beside the sun, whose glow is part of the picture
vec2 skyUV(vec3 d){float e=asin(clamp(d.y,0.,1.))/1.5707963,a=atan(d.x,abs(d.z)<1e-6?-1e-6:-d.z)*.15915494+.5;a+=uSkyS.x*smoothstep(.02,.22,abs(fract(a-uSkyS.y+.5)-.5));return vec2(a,1.-pow(e,.6666667));}
vec3 skyDec(vec3 c){vec3 y=pow(c,vec3(2.2));return y/(1.004-y)*uSkyGain;}
vec3 skyLod(vec3 d,float l){vec2 q=skyUV(d);q.y=min(q.y,1.-.55*exp2(l)/1024.);return skyDec(textureLod(uSky,q,l).rgb);}
vec3 fogCol(vec3 d){vec3 q=normalize(vec3(d.x,max(d.y,0.)+.022,d.z));return skyLod(q,4.5);}
float fogAmt(vec3 cam,vec3 v,float dist){float k=uFog.y,dy=v.y*k;float a=abs(dy)<1e-3?1.:(1.-exp(-dy))/dy,o=dist*(uFog.x*exp(-max(cam.y,0.)*k)*a+uFog.z);
  // a second, thin layer: mist that lies in the valleys and on the lake
  if(uMist.x>0.){float m=v.y*uMist.z;o+=max(dist-uMist.w,0.)*uMist.x*exp(clamp((uMist.y-cam.y)*uMist.z,-9.,1.2))*(abs(m)<1e-3?1.:(1.-exp(-m))/m);}return 1.-exp(-o);}
// the first kilometres of air look blue, more air looks white: this separates one hill from the next
vec3 applyFog(vec3 c,vec3 wp,vec3 cam){vec3 v=wp-cam;float d=length(v),a=fogAmt(cam,v,d);return mix(c,fogCol(v/d)*mix(vec3(1.),vec3(.68,.88,1.16),uFog.w*(1.-a)),a);}
// light focused by ripples: bright moving lines where the surface acts as a lens
float caustic(vec2 p){p=mod(p*1.3,6.2831853)-250.;vec2 i=p;float c=1.,t=uTime*.8+23.;for(int n=0;n<4;n++){float k=t*(1.-3.5/float(n+1));i=p+vec2(cos(k-i.x)+sin(k+i.y),sin(k-i.y)+cos(k+i.x));c+=1./length(vec2(p.x/(sin(i.x+k)/.005),p.y/(cos(i.y+k)/.005)));}c=1.17-pow(c/4.,1.4);return pow(abs(c),8.);}
// Fresnel rim: grazing edges pick up the sky, and glow when the sun is behind them
vec3 rimLight(vec3 n,vec3 v,vec3 l,vec3 sun,float ao){float f=pow(1.-clamp(dot(n,v),0.,1.),4.);float b=pow(clamp(dot(-v,l),0.,1.),2.);return f*(sun*(.06+.55*b)+fogCol(vec3(uSunDir.x,.2,uSunDir.z))*.22*ao);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
// shadows of the drifting clouds: uCloud = strength, offset x, offset z, size
float cloudSun(vec3 w){if(uCloud.x<=0.)return 1.;vec2 p=(w.xz-uSunDir.xz/max(uSunDir.y,.3)*w.y+uCloud.yz)*uCloud.w;float n=textureLod(uNoise,p,0.).g*.72+textureLod(uNoise,p.yx*3.1+.4,0.).b*.28;return 1.-uCloud.x*smoothstep(.49,.60,n);}
float hillSun(vec3 w){float c=cloudSun(w);vec2 q=w.xz/${WORLD}.+.5;if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)return c;return smoothstep(-2.2,2.2,w.y-texture2D(uShadowH,q).r)*c;}
#endif
`;
const C=THREE.ShaderChunk;
C.fog_pars_vertex='#ifdef USE_FOG\nvarying vec3 vWP;\n#endif';
C.fog_vertex='#ifdef USE_FOG\nvWP=cameraPosition+mvPosition.xyz*mat3(viewMatrix);\n#endif';
C.fog_pars_fragment='#ifdef USE_FOG\nvarying vec3 vWP;\n'+COMMON+'\n#endif';
// safety net: a broken pixel becomes grey in the light of the sky, so it can never spread through reflections, blur or bloom
C.fog_fragment='#ifdef USE_FOG\nif(broken(gl_FragColor.rgb))gl_FragColor.rgb=skyLod(vec3(0.,1.,0.),6.)*.12;\ngl_FragColor.rgb=applyFog(gl_FragColor.rgb,vWP,cameraPosition);\n#endif';
C.shadowmap_pars_fragment+=/*glsl*/`
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS>0
uniform highp sampler2DShadow uFarSh;uniform mat4 uFarMat;uniform float uSoft;
// Contact hardening: a shadow is crisp where it touches its caster and softens as the caster gets further away.
float softSun(sampler2DShadow m,vec2 size,float bias,vec3 p,vec2 g){
  vec2 tx=1./size;float ph=interleavedGradientNoise(gl_FragCoord.xy)*PI2,hit=0.,far=0.;p.z+=bias;
  for(int i=0;i<4;i++){vec2 o=vogelDiskSample(i,4,ph)*tx*6.5;float z=p.z+dot(o,g);float a=1.-texture(m,vec3(p.xy+o,z-.8/619.));if(a>.01){hit+=a;far+=(1.-texture(m,vec3(p.xy+o,z-4./619.)))*.35+(1.-texture(m,vec3(p.xy+o,z-13./619.)))*.65;}}
  float w=hit>0.?1.1+5.2*far/hit:1.2,s=0.;for(int i=0;i<9;i++){vec2 o=vogelDiskSample(i,9,ph)*tx*w;s+=texture(m,vec3(p.xy+o,p.z+dot(o,g)));}return s/9.;}
float sunShadow(sampler2DShadow m,DirectionalLightShadow s,vec4 c){
  vec3 p=c.xyz/c.w;vec2 e=abs(p.xy*2.-1.);float k=smoothstep(.80,.97,max(e.x,e.y)),n=1.,hs=hillSun(vWP);
  vec3 q0=dFdx(p),q1=dFdy(p);if(hs<=0.)return 0.;
  if(k<1.&&uSoft>.5){float dt=q0.x*q1.y-q0.y*q1.x;vec2 g=abs(dt)<1e-14?vec2(0.):vec2(q1.y*q0.z-q0.y*q1.z,q0.x*q1.z-q1.x*q0.z)/dt;float gl=length(g);g*=min(1.,.62/max(gl,1e-5));n=softSun(m,s.shadowMapSize,s.shadowBias,p,g);}
  else if(k<1.)n=getShadow(m,s.shadowMapSize,s.shadowIntensity,s.shadowBias,s.shadowRadius,c);
  if(k>0.){vec3 f=(uFarMat*vec4(vWP,1.)).xyz;float q=1.;if(all(greaterThan(f,vec3(0.)))&&all(lessThan(f,vec3(1.)))){vec2 t=1.1/vec2(textureSize(uFarSh,0));f.z-=.0012;q=.25*(texture(uFarSh,f+vec3(t.x,t.y,0.)*.5)+texture(uFarSh,f+vec3(-t.x,t.y,0.)*.5)+texture(uFarSh,f+vec3(t.x,-t.y,0.)*.5)+texture(uFarSh,f+vec3(-t.x,-t.y,0.)*.5));}n=mix(n,q,k);}
  return n*hs;}
#endif`;
C.lights_fragment_begin=C.lights_fragment_begin.replace(/getShadow\( directionalShadowMap\[ i \][^;]*?vDirectionalShadowCoord\[ i \] \)/,'sunShadow( directionalShadowMap[ i ], directionalLightShadow, vDirectionalShadowCoord[ i ] )');
if(!C.lights_fragment_begin.includes('sunShadow('))console.warn('shadow hook missing');
// fog declarations must come before the shadow code that uses them
for(const k of['physical','standard','lambert','phong','basic'])if(THREE.ShaderLib[k])THREE.ShaderLib[k].fragmentShader=THREE.ShaderLib[k].fragmentShader.replace('#include <fog_pars_fragment>','').replace('#include <common>','#include <common>\n#include <fog_pars_fragment>');
let fxN=0;
/** Hook a built-in material: `v`/`f` are lists of [chunk marker, code, 'after'|'before'|'replace'], `vp`/`fp` are declarations. */
export function fx(mat,{v=[],f=[],vp='',fp='',u={},key}={}){
  const id=key??('fx'+fxN++);
  const put=(src,list)=>{for(const[m,code,how='after']of list){const t=m[0]=='#'||m.includes(' ')||m.includes(';')?m:`#include <${m}>`;if(!src.includes(t)){console.warn('missing hook',m,id);continue}src=src.replace(t,how=='replace'?code:how=='before'?code+'\n'+t:t+'\n'+code)}return src};
  mat.onBeforeCompile=s=>{Object.assign(s.uniforms,U,u);s.vertexShader=put(s.vertexShader.replace('#include <common>','#include <common>\n'+vp),v);s.fragmentShader=put(s.fragmentShader.replace('#include <fog_pars_fragment>','#include <fog_pars_fragment>\n'+fp),f)};
  mat.customProgramCacheKey=()=>id;return mat}
/** Height, road distance, ambient occlusion and canopy, read in vertex shaders. */
export const TERRAIN_GLSL=/*glsl*/`
uniform highp sampler2D uTerrain;
vec4 terr(vec2 p){vec2 q=(p/${WORLD}.+.5)*${TRES}.-.5;vec2 f=fract(q);ivec2 i=clamp(ivec2(floor(q)),ivec2(0),ivec2(${TRES-2}));return mix(mix(texelFetch(uTerrain,i,0),texelFetch(uTerrain,i+ivec2(1,0),0),f.x),mix(texelFetch(uTerrain,i+ivec2(0,1),0),texelFetch(uTerrain,i+ivec2(1,1),0),f.x),f.y);}
`;
/** Screen-space reflection against the previous frame. */
export const SSR_GLSL=/*glsl*/`
uniform sampler2D uPrev;uniform highp sampler2D uPrevD;uniform mat4 uPrevVP;uniform float uSSR;
vec4 ssr(vec3 wp,vec3 r,float len,float jit){
  if(uSSR<.5)return vec4(0.);
  vec4 a=uPrevVP*vec4(wp,1.),b=uPrevVP*vec4(wp+r*len,1.);if(b.w<.2){float t=(a.w-.2)/(a.w-b.w);b=mix(a,b,t*.98);}
  vec3 p0=a.xyz/a.w,p1=b.xyz/b.w;vec2 d=p1.xy-p0.xy;float mx=1.;vec2 lim=(sign(d)*1.02-p0.xy)/(d+vec2(1e-6));mx=min(1.,min(lim.x>0.?lim.x:1.,lim.y>0.?lim.y:1.));
  const int N=26;float t=0.,pt=0.;for(int i=0;i<N;i++){pt=t;float q=(float(i)+jit)/float(N);t=mx*q*q*.55+mx*q*.45;vec3 p=mix(p0,p1,t);vec2 uv=p.xy*.5+.5;float z=textureLod(uPrevD,uv,0.).r;float pz=p.z*.5+.5;
    if(z<pz&&z<1.){float lin=1./(1.-z)-1./(1.-pz);float th=.14/(1.-pz);if(abs(lin)<th*1.2+2.*abs(1./(1.-pz)-1./(1.-(mix(p0.z,p1.z,pt)*.5+.5)))){
      for(int k=0;k<5;k++){float m=(pt+t)*.5;vec3 h=mix(p0,p1,m);float hz=textureLod(uPrevD,h.xy*.5+.5,0.).r;if(hz<h.z*.5+.5)t=m;else pt=m;}
      vec2 h=mix(p0,p1,t).xy;vec2 e=smoothstep(vec2(1.),vec2(.82),abs(h));vec3 k=min(textureLod(uPrev,h*.5+.5,0.).rgb,vec3(4.));return any(isnan(k))?vec4(0.):vec4(k,e.x*e.y);}}}
  return vec4(0.);}
`;
