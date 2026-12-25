// Converts the EZ-Tree presets into a compact mesh pack. The car is made by build_car.py.
// usage: node build_meshes.mjs <ez-tree src/lib bundled as eztree.mjs> <out dir>
import fs from 'fs'; import * as THREE from 'three';
const [,,EZ,OUT]=process.argv;
function pack(file,meshes){ // [{name,...meta,attr:{pos:Int16Array(n*4)...},index}]
  const chunks=[];let off=0;const head=meshes.map(m=>{const h={...m,attr:{},index:undefined};delete h.index;for(const k in m.attr){const a=m.attr[k];h.attr[k]=[a.constructor.name,off,a.length];chunks.push(a);off+=a.byteLength;const p=(4-off%4)%4;if(p){chunks.push(new Uint8Array(p));off+=p}}
    const a=m.index;h.idx=[a.constructor.name,off,a.length];chunks.push(a);off+=a.byteLength;const p=(4-off%4)%4;if(p){chunks.push(new Uint8Array(p));off+=p}return h});
  let js=Buffer.from(JSON.stringify(head));js=Buffer.concat([js,Buffer.alloc((4-js.length%4)%4,32)]);const n=Buffer.alloc(4);n.writeUInt32LE(js.length);
  fs.writeFileSync(file,Buffer.concat([n,js,...chunks.map(a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength))]));console.log(file,(fs.statSync(file).size/1024|0)+' KB')}
const idxArr=(a,n)=>n<65536?new Uint16Array(a):new Uint32Array(a);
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
