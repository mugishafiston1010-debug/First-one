// Turns the binary mesh packs and tree list into plain JSON: node tools/to_json.mjs <dir with .bin files> <assets dir>
// Each number is stored as the difference from the previous vertex, which keeps the text short. One mesh or 200 trees per line.
import fs from 'fs';const [,,IN,OUT]=process.argv;
const delta=(a,st)=>{const o=new Array(a.length);for(let i=0;i<a.length;i++)o[i]=a[i]-(i<st?0:a[i-st]);return o};
for(const [name,pq,nq] of [['flora',1,1]]){const b=fs.readFileSync(`${IN}/${name}.bin`),buf=b.buffer.slice(b.byteOffset,b.byteOffset+b.length),n=new DataView(buf).getUint32(0,true),head=JSON.parse(Buffer.from(buf,4,n).toString()),T={Int16Array,Int8Array,Uint8Array,Uint16Array,Uint32Array,Float32Array};const A=([k,o,l])=>new T[k](buf,4+n+o,l);
  const L=head.map(m=>{const r={name:m.name,mat:m.mat,lod:m.lod,scale:{pos:pq,ao:1,nor:nq,uv:1/8192}};const p=A(m.attr.pos),q=A(m.attr.nor);r.pos=delta(Array.from(p,(v,i)=>i%4==3?v:Math.round(v/pq)),4);r.nor=delta(Array.from(q).filter((_,i)=>i%4<3).map(v=>Math.round(v/nq)),3);if(m.attr.uv)r.uv=delta(Array.from(A(m.attr.uv),v=>Math.round(v*8192)),2);if(m.attr.col)r.col=delta(Array.from(A(m.attr.col)),4);r.idx=delta(A(m.idx),1);return JSON.stringify(r)});
  fs.writeFileSync(`${OUT}/${name}.json`,'[\n'+L.join(',\n')+'\n]\n')}
const t=fs.readFileSync(`${IN}/trees.bin`),R=[];for(let o=0;o<t.length;o+=8)R.push([t.readInt16LE(o),t.readInt16LE(o+2),t[o+4],t[o+5],t[o+6],t[o+7]]);const G=[];for(let i=0;i<R.length;i+=200)G.push(JSON.stringify(R.slice(i,i+200)));fs.writeFileSync(`${OUT}/trees.json`,'[\n'+G.join(',\n')+'\n]\n');
