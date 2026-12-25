// Many different small objects in one draw call: every draw takes a range of one shared geometry and one record (position, colours, pose) of a data texture.
import {THREE} from './core.js';
export const f32tex=(w,h,d=new Float32Array(w*h*4))=>{const t=new THREE.DataTexture(d,w,h,THREE.RGBAFormat,THREE.FloatType);t.minFilter=t.magFilter=THREE.NearestFilter;t.generateMipmaps=false;t.needsUpdate=true;return t};
/** Declared in vertex shaders: `rec(k)` reads texel k of the record that belongs to this draw. */
export const REC=(n,per)=>/*glsl*/`
int gRec;vec4 rec(int k){return texelFetch(batchingTexture,ivec2((gRec%${per})*${n}+k,gRec/${per}),0);}
void recInit(){int s=textureSize(batchingIdTexture,0).x;gRec=int(texelFetch(batchingIdTexture,ivec2(gl_DrawID%s,gl_DrawID/s),0).r);}
`;
export const PER=16;
export class Multi extends THREE.Mesh{
  /** `n` texels per record, at most `recs` records and `draws` draws; three.js treats it like its own BatchedMesh. */
  constructor(geo,mat,{n=8,recs=128,draws=512}){super(geo,mat);this.isBatchedMesh=true;this.n=n;this.max=recs;this.cap=draws;const rows=Math.ceil(recs/PER);this.R=new Float32Array(n*PER*rows*4);this._matricesTexture=f32tex(n*PER,rows,this.R);this._colorsTexture=null;this._multiDrawInstances=null;
    const list=()=>{const W=64,H=Math.ceil(draws/W),ids=new Uint32Array(W*H),t=new THREE.DataTexture(ids,W,H,THREE.RedIntegerFormat,THREE.UnsignedIntType);t.internalFormat='R32UI';t.needsUpdate=true;return{ids,t,s:new Int32Array(draws),c:new Int32Array(draws),n:0,tris:0}};
    this.main=list();this.shade=list();this.use(this.main);this.frustumCulled=false;this.matrixAutoUpdate=false;this.receiveShadow=true;this.castShadow=true;this.boundingSphere=new THREE.Sphere(new THREE.Vector3(),1e6);this.k=0;this.bytes=geo.index.array.BYTES_PER_ELEMENT}
  use(l){this._multiDrawStarts=l.s;this._multiDrawCounts=l.c;this._multiDrawCount=l.n;this._indirectTexture=l.t}
  // the shadow pass draws its own, simpler list
  onBeforeShadow(){this.use(this.shade)}
  onAfterShadow(){this.use(this.main)}
  begin(){this.k=0;this.main.n=this.shade.n=this.main.tris=this.shade.tris=0}
  /** Start a record; returns its offset in `R`, or -1 when full. */
  record(){return this.k<this.max?this.k++*this.n*4:-1}
  draw(l,range){if(l.n>=this.cap||!range||!range[1])return;l.s[l.n]=range[0]*this.bytes;l.c[l.n]=range[1];l.ids[l.n]=this.k-1;l.n++;l.tris+=range[1]/3}
  end(){this.use(this.main);this.visible=this.main.n>0;if(this.k){this._matricesTexture.needsUpdate=true;this.main.t.needsUpdate=true;this.shade.t.needsUpdate=true}}
}
