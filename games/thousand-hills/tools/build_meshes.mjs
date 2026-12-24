// Converts the CarConcept glTF and EZ-Tree presets into two compact mesh packs.
// usage: node build_meshes.mjs <CarConcept.glb> <ez-tree src/lib bundled as eztree.mjs> <out dir>
import {NodeIO} from '@gltf-transform/core'; import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {MeshoptSimplifier as MS} from 'meshoptimizer'; import sharp from 'sharp'; import fs from 'fs'; import * as THREE from 'three';
const [,,GLB,EZ,OUT]=process.argv; await MS.ready;
function pack(file,meshes){ // [{name,...meta,attr:{pos:Int16Array(n*4)...},index}]
  const chunks=[];let off=0;const head=meshes.map(m=>{const h={...m,attr:{},index:undefined};delete h.index;for(const k in m.attr){const a=m.attr[k];h.attr[k]=[a.constructor.name,off,a.length];chunks.push(a);off+=a.byteLength;const p=(4-off%4)%4;if(p){chunks.push(new Uint8Array(p));off+=p}}
    const a=m.index;h.idx=[a.constructor.name,off,a.length];chunks.push(a);off+=a.byteLength;const p=(4-off%4)%4;if(p){chunks.push(new Uint8Array(p));off+=p}return h});
  let js=Buffer.from(JSON.stringify(head));js=Buffer.concat([js,Buffer.alloc((4-js.length%4)%4,32)]);const n=Buffer.alloc(4);n.writeUInt32LE(js.length);
  fs.writeFileSync(file,Buffer.concat([n,js,...chunks.map(a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength))]));console.log(file,(fs.statSync(file).size/1024|0)+' KB')}
const idxArr=(a,n)=>n<65536?new Uint16Array(a):new Uint32Array(a);
// ---- car
{
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS),doc=await io.read(GLB),root=doc.getRoot();
const aoT=root.listMaterials().find(m=>m.getName()=='Mechanical').getOcclusionTexture();const {data:AO,info}=await sharp(aoT.getImage()).resize(1024,1024).extractChannel(0).raw().toBuffer({resolveWithObject:true});
const ao=(u,v)=>{u-=Math.floor(u);v-=Math.floor(v);const x=Math.min(1023,u*1024|0),y=Math.min(1023,v*1024|0);return AO[y*1024+x]/255};
const key={'Mechanical':'mech','Glass':'glass','':'black','Interior 1':'black','Interior 2':'fabric','Floormat':'black','Panel Sides':'black','Hardware':'metal','Interior 3 Carmine':'trim','Dashboard':'dash','License':'plate','Paint 1 Carmine':'paint','Paint 2 Carmine':'paint2','Signallight':'signal','Brakelight':'brake','Headlight':'head','Mirror':'mirror','Brake':'caliper','Disc':'disc','Tireside':'tire','Tiretread':'tread','Rim2':'rim','Rim1':'rimdark'};
const skip=/Emblem|InteriorPedal|SteeringHandle|FloorMats/i, groups={};
const add=(part,mat,prim,M,ratio)=>{const g=(groups[part+'/'+mat]??=[]);g.push({prim,M,ratio})};
const walk=(n,part,wm)=>{const nm=n.getName();if(/^Wheel(Front|Rear)[LR]$/.test(nm)){part=nm=='WheelFrontL'?'wheelL':nm=='WheelFrontR'?'wheelR':null;if(!part)return;wm=new THREE.Matrix4().fromArray(n.getWorldMatrix());const p=new THREE.Vector3().setFromMatrixPosition(wm);wm=new THREE.Matrix4().makeTranslation(-p.x,-p.y,-p.z);console.log(nm,p)}
  if(nm=='InteriorSteeringCylinder'){part='steer';const W=new THREE.Matrix4().fromArray(n.getWorldMatrix()),q=new THREE.Quaternion(),s=new THREE.Vector3(),o=new THREE.Vector3();W.decompose(o,q,s);wm=new THREE.Matrix4().compose(o,q,new THREE.Vector3(1,1,1));console.log('steering origin',o.toArray(),'axis',new THREE.Vector3().setFromMatrixColumn(wm,1).toArray(),'x',new THREE.Vector3().setFromMatrixColumn(wm,0).toArray());wm.invert()}
  const me=n.getMesh();if(me&&!skip.test(nm)){let M=new THREE.Matrix4().fromArray(n.getWorldMatrix());if(wm)M.premultiply(wm);let P=part;if(part.startsWith('wheel')&&/BrakePad/.test(nm))P=part+'pad';
    const ratio=/Wiper/.test(nm)?.1:/Seats|Cage|Interior/.test(nm)?.45:/BrakePad/.test(nm)?.2:/Rim/.test(nm)?.55:/Hood.*0|Under/.test(nm)?.5:1;
    for(const p of me.listPrimitives())add(P,key[p.getMaterial()?.getName()??''],p,M,ratio)}
  n.listChildren().forEach(c=>walk(c,part,wm))};
root.listScenes()[0].listChildren().forEach(n=>walk(n,'body',null));
const out=[],tot=[0,0,0];const UVM=new Set(['paint','paint2','tread','tire','disc','mech','plate','dash','fabric']);
for(const lod of[0,1,2])for(const k in groups){const [part,mat]=k.split('/');
  if(part=='steer'&&lod==2)continue;if(lod==2&&/pad|mech|metal|signal|dash|fabric|plate|disc/.test(k.replace('wheelLpad','pad')))continue; if(lod==1&&/metal|dash/.test(mat))continue;
  const P=[],N=[],U=[],A=[],I=[];
  for(const {prim,M,ratio} of groups[k]){const pos=prim.getAttribute('POSITION'),nor=prim.getAttribute('NORMAL'),u0=prim.getAttribute('TEXCOORD_0'),u1=prim.getAttribute('TEXCOORD_1'),n=pos.getCount();const nm=new THREE.Matrix3().getNormalMatrix(M),v=new THREE.Vector3();
    const p=new Float32Array(n*3),nn=new Float32Array(n*3),uu=new Float32Array(n*2),a=new Float32Array(n);const e=[];
    for(let i=0;i<n;i++){v.fromArray(pos.getElement(i,e)).applyMatrix4(M).toArray(p,i*3);v.fromArray(nor.getElement(i,e)).applyMatrix3(nm).normalize().toArray(nn,i*3);if(u0){u0.getElement(i,e);uu[i*2]=e[0];uu[i*2+1]=e[1]}a[i]=u1?(u1.getElement(i,e),ao(e[0],e[1])):1}
    let idx=prim.getIndices()?new Uint32Array(prim.getIndices().getArray()):Uint32Array.from({length:n},(_,i)=>i);
    if(M.determinant()<0)for(let i=0;i<idx.length;i+=3)[idx[i],idx[i+1]]=[idx[i+1],idx[i]];
    const wheel=part.startsWith('wheel'),r=ratio*[1,wheel?.12:.2,wheel?.02:.035][lod];
    if(r<1){const at=new Float32Array(n*4);for(let i=0;i<n;i++){at[i*4]=nn[i*3];at[i*4+1]=nn[i*3+1];at[i*4+2]=nn[i*3+2];at[i*4+3]=a[i]}
      const tgt=Math.max(12,Math.floor(idx.length*r/3)*3);let [res]=MS.simplifyWithAttributes(idx,p,3,at,4,[.35,.35,.35,.05],null,tgt,[.01,.05,.2][lod],[]);if(lod==2&&res.length>tgt*1.6)[res]=MS.simplifySloppy(idx,p,3,null,tgt,.2);idx=res}
    const map=new Map();for(const i of idx){let j=map.get(i);if(j===undefined){j=P.length/3;map.set(i,j);P.push(p[i*3],p[i*3+1],p[i*3+2]);N.push(nn[i*3],nn[i*3+1],nn[i*3+2]);U.push(uu[i*2],uu[i*2+1]);A.push(a[i])}I.push(j)}}
  if(!I.length)continue;const n=A.length,pos=new Int16Array(n*4),nor=new Int16Array(n*4);for(let i=0;i<n;i++){for(let c=0;c<3;c++){pos[i*4+c]=Math.round(P[i*3+c]*12000);nor[i*4+c]=Math.round(N[i*3+c]*32767)}pos[i*4+3]=Math.round(A[i]*32767)}
  const attr={pos,nor};if(lod<2&&UVM.has(mat))attr.uv=new Float32Array(U);out.push({name:part,mat,lod,attr,index:idxArr(I,n)});tot[lod]+=I.length/3}
console.log('car triangles (one L+R wheel each)',tot);pack(OUT+'/car.bin',out)}
// ---- trees
{
const {Tree,TreePreset}=await import(EZ);const S=.27,out=[];
const T=[
 ['broadA','Ash Large',{size:6.6,count:7,kids:[8,4,2],tile:0,s:.175}],['broadB','Oak Large',{size:6.8,count:6,kids:[8,4,2],tile:1,s:.165}],
 ['euca','Aspen Large',{size:4.9,count:11,kids:[13,4,0],tile:2,s:.215}],['pine','Pine Large',{size:4.6,count:7,kids:[54,2,0],tile:3,s:.235}],['bush','Bush 1',{size:3.9,count:6,kids:[7,3,2],tile:0,s:.085}]];
for(const [name,preset,o] of T){const t=new Tree();t.loadPreset(preset);t.options.leaves.size=o.size;t.options.leaves.count=o.count;o.kids.forEach((k,i)=>t.options.branch.children[i]=k);
  t.options.branch.segments[0]=9;t.options.branch.segments[1]=4;t.options.branch.segments[2]=3;t.options.branch.segments[3]=3;t.options.branch.sections[1]=5;t.options.branch.sections[2]=3;t.options.branch.sections[3]=2;t.options.branch.sections[0]=9;t.generate();
  const L=t.leaves,B=t.branches,nl=L.verts.length/12,s=o.s;
  // crown centre, for soft volumetric normals and inner shading
  let c=new THREE.Vector3(),mn=1e9,mx=-1e9,rad=0;for(let i=0;i<L.verts.length;i+=3){c.x+=L.verts[i];c.y+=L.verts[i+1];c.z+=L.verts[i+2];mn=Math.min(mn,L.verts[i+1]);mx=Math.max(mx,L.verts[i+1])}c.multiplyScalar(3/L.verts.length);for(let i=0;i<L.verts.length;i+=3)rad=Math.max(rad,Math.hypot(L.verts[i]-c.x,L.verts[i+2]-c.z));
  for(const lod of[0,1]){const P=[],N=[],U=[],C=[],I=[];const v=new THREE.Vector3(),q=new THREE.Vector3();
    const step=lod?(name=='bush'?4:name=='pine'?2:6):1,grow=lod?(name=='pine'?1.35:1.9):1;
    for(let k=0;k<nl;k+=1){const quad=k%2,cl=k>>1;if(lod&&(cl%step||0))continue;const b=P.length/3;let mxp=(L.verts[k*12]+L.verts[k*12+6])/2,myp=(L.verts[k*12+1]+L.verts[k*12+7])/2,mz=(L.verts[k*12+2]+L.verts[k*12+8])/2;
      for(let j=0;j<4;j++){const i=k*12+j*3;v.set(mxp+(L.verts[i]-mxp)*grow,myp+(L.verts[i+1]-myp)*grow,mz+(L.verts[i+2]-mz)*grow);P.push(v.x*s,v.y*s,v.z*s);
        const cy=name=='pine'||name=='euca'?v.y-4:c.y+(v.y-c.y)*.25;q.set(v.x-c.x,(v.y-cy)*(name=='pine'?.6:.9)+2,v.z-c.z).normalize();const nn=new THREE.Vector3(L.normals[i],L.normals[i+1],L.normals[i+2]);if(nn.dot(q)<0)nn.negate();q.multiplyScalar(.8).addScaledVector(nn,.3).normalize();N.push(q.x,q.y,q.z);
        U.push(((o.tile%4)+[0.01,.01,.99,.99][j])/4,[.005,.495,.495,.005][j]);
        const rr=Math.hypot(v.x-c.x,v.z-c.z)/rad,hh=(v.y-mn)/(mx-mn);const a=Math.min(1,.34+.5*Math.pow(rr,1.2)+.38*hh*hh);C.push(a*255,(cl*73+17)%256,Math.min(255,(v.y/mx)*255),255)}
      I.push(b,b+1,b+2,b,b+2,b+3)}
    put(name,'leaf',lod,P,N,U,C,I);
    const P2=[],N2=[],U2=[],C2=[],I2=[];const map=new Map();const keep=lod?.42:.0;
    for(let i=0;i<B.indices.length;i+=3){const tri=[B.indices[i],B.indices[i+1],B.indices[i+2]];
      if(lod){const a=tri.map(j=>new THREE.Vector3().fromArray(B.verts,j*3));const ar=a[1].clone().sub(a[0]).cross(a[2].clone().sub(a[0])).length();if(ar<(name=='bush'?1.2:4.5))continue}
      for(const j of tri){let m=map.get(j);if(m===undefined){m=P2.length/3;map.set(j,m);P2.push(B.verts[j*3]*s,B.verts[j*3+1]*s,B.verts[j*3+2]*s);N2.push(B.normals[j*3],B.normals[j*3+1],B.normals[j*3+2]);U2.push(B.uvs[j*2]*2,B.uvs[j*2+1]*1.2);const hh=Math.min(1,Math.max(0,(B.verts[j*3+1]-mn)/(mx-mn)));C2.push(255*(1-.55*hh),0,Math.min(255,B.verts[j*3+1]/mx*255),255)}I2.push(m)}}
    put(name,'bark',lod,P2,N2,U2,C2,I2);console.log(name,'lod',lod,'leaf',I.length/3,'bark',I2.length/3,'height',(mx*s).toFixed(1),'radius',(rad*s).toFixed(1))}}
// banana plant: layered pseudo-stem and long arching leaves (atlas row 2 of the leaf sheet)
for(const lod of[0,1]){const P=[],N=[],U=[],C=[],I=[],P2=[],N2=[],U2=[],C2=[],I2=[];const nL=lod?6:9,seg=lod?4:9;let R=1234;const rnd=()=>(R=(R*16807)%2147483647)/2147483647;
  for(let i=0;i<nL;i++){const a=i*2.4+rnd()*.5,len=2.3+rnd()*.8,w=.36+rnd()*.1,tilt=.25+.95*(i/nL)+rnd()*.15,h0=1.9+rnd()*.35;let x=0,y=h0,ang=Math.PI/2-tilt*.55;const b=P.length/3;const ds=len/seg;const dx=Math.cos(a),dz=Math.sin(a);
    for(let k=0;k<=seg;k++){const t=k/seg,ww=w*Math.pow(Math.sin(Math.PI*Math.min(1,t*.86+.09)),.6)*(k==seg?.25:1);const fold=.32;const nx=-Math.sin(ang),ny=Math.cos(ang);
      for(const sd of[-1,0,1]){const lift=sd?ww*fold:0;P.push(dx*(x+nx*lift*-1)-dz*sd*ww,y+ny*lift,dz*(x+nx*lift*-1)+dx*sd*ww);const q=new THREE.Vector3(dx*nx*1-dz*sd*-.35,Math.abs(ny)+.25,dz*nx+dx*sd*-.35).normalize();N.push(q.x,q.y,q.z);U.push((.03+.94*(sd*.5+.5))/4,.505+.49*t);C.push(255*(.55+.45*t),i*28,Math.min(255,150+t*105),255)}
      if(k<seg){const j=b+k*3;I.push(j,j+3,j+1,j+1,j+3,j+4,j+1,j+4,j+2,j+2,j+4,j+5)}x+=Math.cos(ang)*ds;y+=Math.sin(ang)*ds;ang-=(tilt*1.55)*ds/len*(0.5+t*1.3)}}
  const sg=lod?5:9;for(let k=0;k<=4;k++)for(let j=0;j<=sg;j++){const a=j/sg*Math.PI*2,r=.17*(1-.5*k/4)*(k==0?1.25:1);P2.push(Math.cos(a)*r,k/4*2.15-.1,Math.sin(a)*r);N2.push(Math.cos(a),.05,Math.sin(a));U2.push(j/sg*2,k/4*1.5);C2.push(255*(.6+.1*k),0,k*30,255);if(k<4&&j<sg){const q=k*(sg+1)+j;I2.push(q,q+sg+1,q+1,q+1,q+sg+1,q+sg+2)}}
  put('banana','leaf',lod,P,N,U,C,I);put('banana','bark',lod,P2,N2,U2,C2,I2)}
function put(name,mat,lod,P,N,U,C,I){const n=P.length/3;const pos=new Int16Array(n*4),nor=new Int8Array(n*4);for(let i=0;i<n;i++)for(let c=0;c<3;c++){pos[i*4+c]=Math.round(P[i*3+c]*1000);nor[i*4+c]=Math.round(N[i*3+c]*127)}out.push({name,mat,lod,attr:{pos,nor,uv:new Float32Array(U),col:new Uint8Array(C.map(v=>Math.max(0,Math.min(255,Math.round(v)))))},index:idxArr(I,n)})}
pack(OUT+'/flora.bin',out)}
