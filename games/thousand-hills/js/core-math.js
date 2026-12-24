// Maths used by both the renderer and the headless physics tests.
export const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x, lerp=(a,b,t)=>a+(b-a)*t, sstep=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)}, wrap=(i,n)=>((i%n)+n)%n;
export const damp=(a,b,k,dt)=>lerp(a,b,1-Math.exp(-k*dt)), angDiff=(a,b)=>{let d=(a-b)%(Math.PI*2);if(d>Math.PI)d-=Math.PI*2;if(d<-Math.PI)d+=Math.PI*2;return d};
export function rng(s){return()=>(s=Math.imul(s^s>>>15,2246822519)+0x6D2B79F5|0,((s^s>>>13)>>>0)/4294967296)}
