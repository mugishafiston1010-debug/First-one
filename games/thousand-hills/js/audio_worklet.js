// Runs the sound models of js/audio_dsp.js on the audio thread.
import {Engine,Traffic,Squeal,Air,per} from './audio_dsp.js';
const P=(...n)=>n.map(q=>{const[name,d=0]=Array.isArray(q)?q:[q];return{name,defaultValue:d,minValue:-1e5,maxValue:1e5,automationRate:'k-rate'}});
const reg=(name,params,make)=>registerProcessor(name,class extends AudioWorkletProcessor{static get parameterDescriptors(){return P(...params)}
  constructor(o){super();this.f=make(o.processorOptions??{});this.live=true;this.port.onmessage=()=>this.live=false}process(i,o,p){this.f(o,p);return this.live}});
/** The player's car. Outputs: exhaust (stereo), intake, gears. */
reg('th-engine',[['rpm',950],'load','cut','mesh'],()=>{const e=new Engine(sampleRate),q={};return(o,p)=>{q.rpm=p.rpm[0];q.load=p.load[0];q.cut=p.cut[0];q.mesh=p.mesh[0];e.process(o[0][0],o[0][1],o[1][0],o[2][0],o[0][0].length,q)}});
/** The nearest rival: another engine, heard through the air. */
reg('th-rival',[['rpm',3000],'load',['dist',90],'pan','gain'],()=>{const e=new Engine(sampleRate,'v8',31),a=new Air(sampleRate,.3),q={cut:0},T=new Float32Array(128);const kg=per(.0008,sampleRate);let g=0;return(o,p)=>{const L=o[0][0],R=o[0][1],n=L.length,w=p.gain[0];if(w<1e-4&&g<1e-4){a.jump(p.dist[0]);return}q.rpm=p.rpm[0];q.load=p.load[0];e.process(T,T,null,null,n,q);const d=p.dist[0],s=p.pan[0];for(let i=0;i<n;i++){g+=(w-g)*kg;a.put(T[i]*g);a.get(L,R,i,d,s)}}});
/** Six places for ordinary vehicles. */
const V=[0,1,2,3,4,5];
reg('th-traffic',V.flatMap(i=>['k'+i,['r'+i,1500],'l'+i,'g'+i,['d'+i,100],'p'+i]),()=>{const v=V.map(i=>new Traffic(sampleRate,i*13+3)),q={};return(o,p)=>{const L=o[0][0],R=o[0][1];for(const i of V){q.kind=p['k'+i][0]|0;q.rpm=p['r'+i][0];q.load=p['l'+i][0];q.gain=p['g'+i][0];q.dist=p['d'+i][0];q.pan=p['p'+i][0];v[i].process(L,R,L.length,q)}}});
reg('th-tyre',['front','rear','spin','v'],()=>{const s=new Squeal(sampleRate),q={};return(o,p)=>{q.front=p.front[0];q.rear=p.rear[0];q.spin=p.spin[0];q.v=p.v[0];s.process(o[0][0],o[0][1],o[0][0].length,q)}});
