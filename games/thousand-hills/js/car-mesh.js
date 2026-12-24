// Reads the packed car model (assets/car.json, written by tools/build_car.py). No rendering here, so the tests can use it in Node.
/** Whole numbers stored as base64 text, 7 bits per byte, sign in the lowest bit. */
export function ints(t){const s=atob(t),n=s.length;let k=0;for(let i=0;i<n;i++)if(s.charCodeAt(i)<128)k++;const o=new Int32Array(k);let v=0,sh=0;k=0;for(let i=0;i<n;i++){const b=s.charCodeAt(i);v|=(b&127)<<sh;if(b&128)sh+=7;else{o[k++]=v&1?-((v+1)/2):v/2;v=0;sh=0}}return o}
const sum=(d,st)=>{for(let i=st;i<d.length;i++)d[i]+=d[i-st];return d};
/** One stored mesh: float positions, normals, texture coordinates, and [material, shading, uses the baked texture, 0] per vertex. */
export function unpack(m){const n=m.n,q=m.scale,P=Float32Array.from(sum(ints(m.pos),3),v=>v*q.pos),O=sum(ints(m.nor),2),N=new Float32Array(n*3),uv=Float32Array.from(sum(ints(m.uv),2),v=>v*q.uv),A=sum(ints(m.ao),1),M=new Uint8Array(n*4),X=ints(m.idx),I=new Uint32Array(X.length);
  for(let i=0;i<n;i++){let x=O[i*2]*q.nor,y=O[i*2+1]*q.nor,z=1-Math.abs(x)-Math.abs(y);if(z<0){const a=(1-Math.abs(y))*(x<0?-1:1);y=(1-Math.abs(x))*(y<0?-1:1);x=a}const l=Math.hypot(x,y,z)||1;N[i*3]=x/l;N[i*3+1]=y/l;N[i*3+2]=z/l;M[i*4+1]=A[i];M[i*4+2]=m.atlas}
  let o=0;for(const[id,c]of m.mats)for(let i=0;i<c;i++)M[o++*4]=id;let hi=0;for(let i=0;i<X.length;i++){I[i]=hi-X[i];if(!X[i])hi++}
  return{n,P,N,uv,M,I,B:m.bone?Uint8Array.from(sum(ints(m.bone),4)):null}}
const flip=(m)=>{const P=m.P.slice(),N=m.N.slice(),I=m.I.slice();for(let i=0;i<P.length;i+=3){P[i]=-P[i];N[i]=-N[i]}for(let i=0;i<I.length;i+=3){I[i]=m.I[i+1];I[i+1]=m.I[i]}return{...m,P,N,I}};
export function join(L){const n=L.reduce((a,m)=>a+m.n,0),t=L.reduce((a,m)=>a+m.I.length,0),o={n,P:new Float32Array(n*3),N:new Float32Array(n*3),uv:new Float32Array(n*2),M:new Uint8Array(n*4),I:new(n>65535?Uint32Array:Uint16Array)(t),B:L.some(m=>m.B)?new Uint8Array(n*4):null};let v=0,k=0;for(const m of L){o.P.set(m.P,v*3);o.N.set(m.N,v*3);o.uv.set(m.uv,v*2);o.M.set(m.M,v*4);if(m.B)o.B.set(m.B,v*4);for(let i=0;i<m.I.length;i++)o.I[k++]=m.I[i]+v;v+=m.n}return o}
/** Everything the game draws: {info, parts:[{name,lod,...}]}. Halves are mirrored here; wheels get a left and a right version. */
export function carModel(J){const parts=[],get=(n,l)=>J.filter(m=>m.name==n&&m.lod==l).map(m=>{const u=unpack(m);return m.mirror?join([u,flip(u)]):u});
  for(let l=0;l<3;l++)for(const n of['paint','trim','glass','cabin']){const L=[...get(n,l),...(n=='trim'?get('extra',l):[])];if(L.length)parts.push({name:n,lod:l,...join(L)})}
  for(let l=0;l<3;l++)for(let k=0;k<3;k++){const w=get('wheel'+k,l)[0];parts.push({name:'wheel',kind:k,right:0,lod:l,...join([w])},{name:'wheel',kind:k,right:1,lod:l,...join([flip(w)])})}
  parts.push({name:'shadow',lod:0,...get('shadow',0)[0]});return{info:J.find(m=>m.info),parts}}
