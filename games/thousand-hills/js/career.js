// The career: a chain of events with three goals each, coins, paints and tuning. Saved in the browser. No rendering here.
import {goalMet} from './events.js';
/** Every event: race options, three goals (each one is a star) and a line of text. `turn` changes the conditions on the way. */
export const EVENTS=[
  {id:'k1',map:'kigali',weather:'day',mode:'race',name:'First race',text:'One lap of the city against three rivals.',o:{field:['Ingabire','Ishimwe','Uwase'],skill:[.63,.77],traffic:4,onc:.3},goals:[['place',3],['place',1],['chain',3]]},
  {id:'k2',map:'kigali',weather:'golden',mode:'rush',name:'Morning rush',text:'Seven checkpoints through ordinary traffic. Every one adds time.',o:{traffic:14,onc:.4,opt:{pace:1.14}},goals:[['home',1],['near',8],['left',30]]},
  {id:'k3',map:'kigali',weather:'day',mode:'drift',name:'Nyarutarama slides',text:'Five marked bends. Pull the handbrake, turn in, stay on the throttle.',o:{},goals:[['drift',500],['drift',1400],['score',3000]]},
  {id:'k4',map:'kigali',weather:'golden',mode:'elim',name:'Last one out',text:'Every 28 seconds the last car leaves the race.',o:{skill:[.74,.84],opt:{every:28}},goals:[['round',2],['place',2],['place',1]]},
  {id:'k5',map:'kigali',weather:'golden',mode:'trial',name:'Golden lap',text:'One flying lap on an empty road.',o:{limited:true},goals:[['lap',192],['lap',177],['lap',166]]},
  {id:'k6',map:'kigali',weather:'golden',turn:'night',mode:'race',name:'Into the night',text:'It starts in evening light and ends under the street lamps.',o:{skill:[.80,.88],traffic:6,onc:.35},goals:[['place',3],['place',1],['clean',1]]},
  {id:'v1',map:'kivu',weather:'golden',mode:'race',name:'Above the lake',text:'Fast bends, steep drops, and rivals who know the road.',o:{skill:[.77,.87],traffic:5,onc:.3},goals:[['place',3],['place',1],['score',6000]]},
  {id:'v2',map:'kivu',weather:'day',mode:'drift',name:'Lake road slides',text:'Long bends on the hillside. Hold one slide from end to end.',o:{},goals:[['drift',500],['drift',2400],['chain',4]]},
  {id:'v3',map:'kivu',weather:'golden',mode:'rush',name:'Market day',text:'Trucks, buses and bicycles on the way to market.',o:{traffic:16,onc:.45,opt:{pace:1.04}},goals:[['home',1],['near',12],['left',22]]},
  {id:'v4',map:'kivu',weather:'day',turn:'storm',mode:'elim',name:'Rain on the climb',text:'Clouds are gathering over the lake. Stay ahead of the last place.',o:{skill:[.75,.89],opt:{every:25}},goals:[['round',2],['place',2],['place',1]]},
  {id:'v5',map:'kivu',weather:'golden',mode:'duel',name:'The eagle',text:'Kagoma has never lost on the lake road.',o:{field:['Kagoma'],skill:[.90,.90],traffic:4,onc:.3},goals:[['close',4],['place',1],['clean',1]]},
  {id:'n1',map:'kigali',weather:'night',mode:'rush',name:'Night shift',text:'Less light, less time, more traffic.',o:{traffic:18,onc:.5,opt:{pace:1.0}},goals:[['home',1],['near',14],['left',22]]},
  {id:'n2',map:'kigali',weather:'storm',mode:'drift',name:'Wet and sideways',text:'Rain makes it easy to slide and hard to stop.',o:{},goals:[['drift',700],['drift',1600],['score',3500]]},
  {id:'n3',map:'kigali',weather:'night',mode:'race',name:'Kigali Grand Prix',text:'Two laps, five rivals, no favours.',o:{laps:2,skill:[.82,.92],traffic:6,onc:.35},goals:[['place',4],['place',1],['score',20000]]},
  {id:'n4',map:'kigali',weather:'golden',turn:'storm',mode:'duel',name:'Thunder',text:'Inkuba is waiting, and so is the rain.',o:{field:['Inkuba'],skill:[.905,.905],traffic:5,onc:.35},goals:[['close',5],['place',1],['clean',1]]}];
/** Chapters open with stars, so there is always more than one way forward. */
export const CHAPTERS=[{name:'Kigali by day',from:0,stars:0},{name:'The lake road',from:6,stars:7},{name:'Kigali after dark',from:11,stars:16}];
/** Paints to unlock, numbered from 100 so they never clash with the ones everybody has. */
export const EXTRA=[['Hibiscus pink',0xb01848,300],['Clay orange',0xc2440a,300],['Lake turquoise',0x007f8c,500],['Banana leaf',0x5c8f0c,500],['Evening violet',0x35125c,800],['Imigongo white',0xe9e2d2,800]];
/** Tuning steps: what each adds, and what it costs. */
export const PARTS={engine:{name:'Engine',text:'+4% power',add:.04,key:'pow'},grip:{name:'Tyres',text:'+2% grip',add:.02,key:'grip'},boost:{name:'Boost',text:'+18% boost time',add:.18,key:'boost'}};
export const PRICE=[500,1000,1800],STAR=250;
export class Career{
  /** `store` has get(key, default) and set(key, value). A damaged or missing save starts fresh without touching the other settings. */
  constructor(store){this.store=store;const d=store.get('career',null),s=d&&typeof d=='object'?d:{};this.stars={};for(const e of EVENTS){const a=s.stars?.[e.id];if(Array.isArray(a))this.stars[e.id]=[0,1,2].map(i=>a[i]?1:0)}this.coins=Number.isFinite(s.coins)?Math.max(0,Math.floor(s.coins)):0;this.up={};for(const k in PARTS)this.up[k]=Math.max(0,Math.min(3,s.up?.[k]|0));this.own=Array.isArray(s.own)?s.own.filter(i=>EXTRA[i-100]):[];this.at=EVENTS.some(e=>e.id==s.at)?s.at:'k1'}
  save(){this.store.set('career',{v:1,stars:this.stars,coins:this.coins,up:this.up,own:this.own,at:this.at})}
  count(id){return(this.stars[id]??[]).reduce((a,b)=>a+b,0)}
  get total(){return EVENTS.reduce((n,e)=>n+this.count(e.id),0)}
  chapter(i){let c=CHAPTERS[0];for(const k of CHAPTERS)if(i>=k.from)c=k;return c}
  /** Open when the event before it has a star and the chapter has enough. Returns '' or the reason it is closed. */
  locked(i){const c=this.chapter(i);if(this.total<c.stars)return`Needs ${c.stars} stars. You have ${this.total}.`;if(i>0&&i!=c.from&&!this.count(EVENTS[i-1].id))return`Earn a star in ${EVENTS[i-1].name} first.`;return''}
  /** The event to offer: the first open one without a star, otherwise the first with a star still to win. */
  next(){let i=EVENTS.findIndex((e,k)=>!this.count(e.id)&&!this.locked(k));if(i<0)i=EVENTS.findIndex((e,k)=>this.count(e.id)<3&&!this.locked(k));return i<0?0:i}
  /** Books a finished event. Returns what was won: {met, fresh, coins, opened}. */
  award(ev,stats){const i=EVENTS.indexOf(ev),open=EVENTS.map((e,k)=>!this.locked(k)),met=ev.goals.map(g=>goalMet(g,stats)),old=this.stars[ev.id]??[0,0,0],fresh=met.map((m,k)=>m&&!old[k]),nw=fresh.filter(Boolean).length,coins=nw*STAR+(stats.home?60:20)+Math.min(300,Math.round(stats.score/100)*2);
    this.stars[ev.id]=old.map((o,k)=>o||met[k]?1:0);this.coins+=coins;const opened=EVENTS.filter((e,k)=>!open[k]&&!this.locked(k));this.at=ev.id;this.save();return{i,met,fresh,nw,coins,opened}}
  price(k){return this.up[k]>=3?null:PRICE[this.up[k]]}
  buyPart(k){const p=this.price(k);if(p==null||this.coins<p)return false;this.coins-=p;this.up[k]++;this.save();return true}
  buyPaint(id){const e=EXTRA[id-100];if(!e||this.own.includes(id)||this.coins<e[2])return false;this.coins-=e[2];this.own.push(id);this.save();return true}
  /** Factors for the car physics. */
  get tune(){const o={};for(const k in PARTS)o[PARTS[k].key]=1+PARTS[k].add*this.up[k];return o}
}
/** Race options for a career event. */
export const options=(ev,wet=0)=>({mode:ev.mode,laps:1,wet,turn:ev.turn,...ev.o});
