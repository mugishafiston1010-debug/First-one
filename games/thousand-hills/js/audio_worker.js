// Computes the sampled sounds away from the page, so no frame waits for them. In: {names, sr}. Out: one message per sound.
import {build} from './audio_synth.js';
onmessage=e=>{const{names,sr}=e.data;for(const k of names)try{const g=build(k,sr);let r;do r=g.next();while(!r.done);const[rate,...ch]=r.value;postMessage({name:k,rate,ch},[...new Set(ch.map(c=>c.buffer))])}catch(e){console.warn('sound:',k,e)}postMessage({end:true})};
