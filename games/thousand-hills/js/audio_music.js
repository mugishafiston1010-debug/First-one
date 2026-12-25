// The music: an original piece in 12/8 for this game. Drums in the roles of an ingoma ensemble (a high lead drum that keeps the pattern, middle
// drums that answer, a deep one below), ankle bells, thumb piano and a plucked inanga line in a five-note scale, over a warm bass and a modern kick.
import {rng} from './core-math.js';
const PENT=[0,2,4,7,9],note=c=>{const n=parseInt(c,36)-2;return 62+12*Math.floor(n/5)+PENT[(n%5+5)%5]};   // '0' = A3, '2' = D4, '7' = D5 ...
/** Chords: bass note, pad notes, and the notes of the scale that the running figures use. */
const CH={D:[38,[57,62,66],'2457'],b:[35,[59,62,66],'1246'],G:[31,[59,62,67],'1267'],A:[33,[57,64,69],'0358'],e:[40,[59,64,67],'1368']};
const HILLS=['7.56.7.5.4.5','2.45.4.565..','7.56.7.9.8.7','6.57..5.64.3','6.46.7.6.4.6','7.64.3.4.2..','5.35.6.8.6.5','8.65.3.568..'],RIDE=['7.7.96.7.5.6','6.6.87.6.4.2','5.5.76.5.4.5','3.4.65.3.5.6','9.9.a8.7.6.7','7.7.98.7.6.4','5.6.79.8.7.5','8.8.a9.8.6.5'];
/** Flute song: bar, eighth, note, length in eighths. */
const SONG=[[0,0,'9',5],[0,6,'8',2],[0,8,'7',3.5],[1,0,'8',6],[1,6,'6',5],[2,0,'7',5],[2,5,'6',3],[2,8,'5',3.5],[3,0,'7',10],[4,0,'9',5],[4,6,'a',2],[4,8,'9',3.5],[5,0,'8',5],[5,6,'a',5],[6,0,'b',6],[6,6,'a',2],[6,8,'9',3.5],[7,0,'8',10]];
const BELL=[0,2,4,5,7,9,11];                                   // the common 12/8 time line, five and seven
const BASS={walk:[[0,0,2.5],[3,0,1.4],[5,7,1],[6,0,2],[8,12,1],[9,0,1.6],[11,7,.9]],bell:[[0,0,1.7],[2,0,1.4],[4,12,.9],[5,0,1.5],[7,0,1.5],[9,7,1.5],[11,12,.9]],off:[[0,0,1.8],[2,12,.9],[3,0,1.5],[5,12,.9],[6,0,1.5],[8,12,.9],[9,0,1.5],[11,7,.9]],deep:[[0,0,5],[6,0,3],[9,7,2]],hold:[[0,0,10.5]]};
const sec=(id,ch,o)=>({id,ch,...o});
/** Parts of eight bars. m: melody, b: bass, k: kick pattern, d: drums 0..3, extras. */
const PARTS={
  hills:sec('hills','DDGGbbAA',{m:'hills',b:'walk',k:4,d:1}),hills2:sec('hills2','DDGGbbAA',{m:'hills',b:'off',k:4,d:2,arp:1,sing:1}),ride:sec('ride','bGDAbGDA',{m:'ride',b:'bell',k:4,d:2,hey:1}),ride2:sec('ride2','bGDAbGeA',{m:'ride',b:'off',k:4,d:3,hey:1,arp:1}),
  song:sec('song','GAbDGAeA',{m:'song',b:'off',k:4,d:1,run:1,oh:1}),song2:sec('song2','GAbDGAbA',{m:'song',b:'walk',k:4,d:2,run:1,arp:1,oh:1,hey:1}),drums:sec('drums','DDDDDDDA',{m:'call',b:'deep',k:2,d:3,hey:1}),
  calm:sec('calm','eGbAeGbA',{m:'sparse',b:'hold',k:1,d:0,run:1,oh:1}),menu1:sec('menu1','DDGGbbAA',{m:'hills',b:'hold',k:0,d:0}),menu2:sec('menu2','GAbDGAeA',{m:'song',b:'deep',k:0,d:0,run:1}),menu3:sec('menu3','bGDAbGDA',{m:'ride',b:'hold',k:0,d:.5})};
export const FORMS={menu:{bpm:112,key:0,parts:['menu1','menu2','menu3','menu2']},grid:{bpm:130,key:0,parts:['grid']},race:{bpm:130,key:0,parts:['hills','ride','song','drums','hills2','calm','ride2','song2','hills2']},
  final:{bpm:137,key:2,parts:['ride2','song2','drums','hills2','song2']},win:{bpm:130,key:2,parts:['song2','hills2']},lose:{bpm:112,key:0,parts:['menu2','menu1']}};
export const LAYERS=['pad','inan','ikem','shak','perc','bass','kick','lead','arp','crowd'];
/** One bar as a list of [eighth 0..12, layer, sound, midi note or 0, loudness, length in eighths or 0]. The same arguments always give the same bar. */
export function compose(form,bar){const F=FORMS[form],n=F.parts.length*8,pass=Math.floor(bar/n),i=bar%n,part=F.parts[i>>3],j=i&7,out=[],add=(...e)=>out.push(e),r=rng(bar*131+form.length*977+pass*17+7);
  for(let q=0;q<6;q++)r();
  if(form=='grid'){const g=Math.min(1,.35+bar*.22);for(let s=0;s<12;s++){add(s,'perc',s%3?'drim':'dhigh',0,(s%3?.30:.62)*g);if(s%3==0)add(s,'perc','dlow',0,(s?.45:.9)*g);if(s%3==0)add(s,'shak','ayugi',0,.5*g)}for(const s of[0,3,6,9])add(s,'bass','bass',38,.62*g,1.3);if(bar%2==0)for(const m of CH.D[1])add(0,'pad','pad',m,.5,24);if(bar%2==0)add(0,'lead','riser',0,.55);add(6,'inan','inan',62,.4);add(9,'inan','inan',69,.45);crowd(bar,r,add);return out}
  const S=PARTS[part],c=CH[S.ch[j]],v=pass+(i>>3),soft=form=='menu'||form=='lose',lastBar=j==7,fill=j==7?2:j==3?1:0;
  // chords: one long stroke for each change
  if(j==0||S.ch[j]!=S.ch[j-1]||j%2==0){const L=S.ch[j+1]==S.ch[j]&&j%2==0?24:12;if(!(j%2&&S.ch[j]==S.ch[j-1]))for(const m of c[1])add(0,'pad','pad',m,.62,L)}
  // melodies
  const mel=(T,layer,g,oct=0)=>{const s=T[j];for(let k=0;k<12;k++)if(s[k]!='.'){let q=s[k];if(v%2&&k%3==2&&r()<.35)q=(parseInt(q,36)+(r()<.5?1:-1)).toString(36);add(k,layer,layer,note(q)+oct,g*(k%3==0?1:.80)*(.92+.16*r()),0)}};
  if(S.m=='hills'){mel(HILLS,'inan',soft?.62:.85);if(!soft&&S.sing)for(let k=0;k<12;k+=3)if(HILLS[j][k]!='.')add(k,'ikem','ikem',note(HILLS[j][k])+12,.42)}
  if(S.m=='ride'){mel(RIDE,'ikem',soft?.55:.82);if(!soft&&pass+(i>>3)>3&&j%2==0)add(0,'lead','flut',note(RIDE[j][0]),.35,8)}
  if(S.m=='song')for(const[b,s,q,l]of SONG)if(b==j){add(s,'lead','flut',note(q)+(soft?-12*(pass%2):0),soft?.42:.62,l);if(v%3==2)add(s,'inan','inan',note(q)-12,.45)}
  if(S.m=='sparse'&&j%2==0)for(const[s,k]of[[0,0],[2,1],[4,2],[6,3],[9,2]])add(s,'inan','inan',note(c[2][k])+(s==6?12:0),.62);
  if(S.m=='call'&&j%2==0)for(const[s,q]of[[0,'2'],[2,'4'],[3,'5'],[5,'7'],[6,'5'],[9,'4']])add(s,'inan','inan',note(q)-(j%4?0:12),.75);
  if(S.run)for(let k=0;k<6;k++)add(k*2,'inan','inan',note(c[2][[0,2,1,3,2,1][k]]),(soft?.40:.46)*(k%3?.8:1));     // six even notes against four beats
  if(S.arp)for(let k=0;k<12;k++)add(k,'arp','arp',note(c[2][k%4])+(k%8<4?0:12),k%4?.34:.52);
  if(S.oh&&j%2==0)add(0,'lead','oh',note({D:'2',b:'1',G:'1',A:'3',e:'3'}[S.ch[j]]),.34,11);
  if(S.hey&&j%2)for(const s of(S.m=='call'?[6,9]:[9]))add(s,'lead','hey',form=='final'||form=='win'?66:62,.42);
  // bass
  for(const[s,o,l]of BASS[S.b])add(s,'bass','bass',c[0]+(c[0]<34&&o==0&&s%6==5?12:0)+o,(s?.74:.9)*(soft?.75:1),l);
  // kick, clap, hat and shaker
  if(S.k==4)for(const s of[0,3,6,9])add(s,'kick','kick',0,s?.88:1);else if(S.k==2){add(0,'kick','kick',0,1);add(6,'kick','kick',0,.85);if(j%2)add(8,'kick','kick',0,.6)}else if(S.k==1)add(0,'kick','kick',0,.9);
  if(S.k==4&&!(part=='hills'&&j<2&&pass==0&&form=='race')){for(const s of[3,9])add(s,'kick','clap',0,.52);for(const s of[2,5,8,11])add(s,'shak','hat',0,s==5||s==11?.42:.30)}if(S.k==1)add(6,'kick','clap',0,.45);
  for(let s=0;s<12;s++)if(!soft||s%3!=1)add(s,'shak',s%3==0?'shak0':'shak1',0,[.52,.24,.38][s%3]*(soft?.55:1)*(.85+.3*r()));
  for(const s of[0,3,6,9])if(!soft||s%6==0)add(s,'shak','ayugi',0,(s?.22:.42)*(soft?.6:1));
  // the drum ensemble
  if(S.d){const full=S.d>=3,g=soft?.35:1;for(const s of BELL)if(r()>.05)add(s,'perc',s==0||s==5?'dhigh':'drim',0,(s==0||s==5?.50:.34)*g);const mid=[[0,4,5,8,10],[2,3,5,8,9,11],[0,3,4,7,10,11]][v%3];if(S.d>=1)for(const s of mid)if(!(fill&&s>5))add(s,'perc',s%2?'dmid2':'dmid',0,(.42+.18*r())*g*(full?1.15:1));
    if(S.d>=1)for(const s of full?[0,3,6,7,9]:S.d>=2?[0,7,9]:[0,9])if(!(fill&&s>5))add(s,'perc','dlow',0,(s?.52:.80)*g*(full?1.15:1));if(full)for(let s=0;s<12;s++)if(r()<.22)add(s+.5,'perc','drim',0,.16);
    if(fill){const a=fill==2?3:6,D=['dhigh','dmid2','dmid2','dmid','dmid','dlow'];for(let s=a;s<12;s++){const u=(s-a)/(12-a);add(s,'perc',D[Math.min(5,u*6+r()*.8|0)],0,(.45+.45*u)*g);if(fill==2&&u>.45&&r()<.6)add(s+.5,'perc','dmid2',0,.38*g)}}}
  if(lastBar&&!soft)add(0,'lead','riser',0,.30);if(j==0&&!soft)add(0,'lead','crash',0,i==0?.75:.5);
  crowd(bar,r,add);return out}
/** Drummers among the spectators keep time with the piece; they are heard only near people. */
function crowd(bar,r,add){for(const s of[0,3,5,6,9,10])add(s,'crowd',s%6==0?'dlow':s%3==0?'dmid':'dmid2',0,s%6==0?.8:.5);for(const s of BELL)if(r()<.8)add(s,'crowd','dhigh',0,.3);if(bar%2)for(const s of[3,9])add(s,'crowd','clap',0,.35)}
/** Loudness of each layer for a mood and an intensity. */
export function levels(form,x){const u=(a,b)=>Math.min(1,Math.max(0,(x-a)/(b-a)));
  if(form=='menu'||form=='lose')return{pad:.80,inan:.85,ikem:.8,shak:.55,perc:.45,bass:.62,kick:0,lead:.75,arp:0,crowd:0};if(form=='grid')return{pad:.6,inan:.7,ikem:0,shak:.8,perc:.95,bass:.85,kick:0,lead:.9,arp:0,crowd:0};
  if(form=='win')return{pad:.8,inan:.9,ikem:.8,shak:.8,perc:.7,bass:.8,kick:.55,lead:1,arp:.35,crowd:0};if(form=='final')return{pad:.55,inan:.75,ikem:.9,shak:1,perc:1,bass:1,kick:1,lead:.9,arp:.75,crowd:1};
  return{pad:.75-.2*x,inan:.95,ikem:.9,shak:.55+.4*u(.15,.5),perc:.40+.60*u(.2,.65),bass:.95,kick:.55+.45*u(.1,.4),lead:.45+.5*u(.35,.8),arp:.15+.75*u(.45,.85),crowd:1}}
/** Mix of the instruments: level, stereo place, echo send. */
const MIX={pad:[.115,0,.25],inan:[.52,-.28,.22],ikem:[.30,.30,.22],shak:[.24,.16,.04],perc:[.50,-.08,.14],bass:[.42,0,0],kick:[.60,0,.02],lead:[.20,.05,.30],arp:[.17,-.35,.18],crowd:[0,.2,.3]};
const ROOTS={inan:[50,57,62,69,74],ikem:[62,69,74,81,86],bass:[36,43],pad:[57,66],arp:[62,74],flut:[69,76],oh:[62],hey:[64]};
export class Music{
  /** get(name) gives an AudioBuffer or null; out, echo, field: where the sound goes (field: drummers in the crowd). */
  constructor(ctx,get,out,echo,field,lite=false){Object.assign(this,{c:ctx,get,lite});this.form=null;this.want='menu';this.bar=0;this.slot=0;this.t=0;this.x=0;this.L={};this.N={};this.lv={};this.on=true;const pump=this.pump=ctx.createGain();pump.connect(out);
    for(const k of LAYERS){const g=ctx.createGain(),p=ctx.createStereoPanner?.(),e=ctx.createGain();g.gain.value=0;e.gain.value=MIX[k][2];if(p)p.pan.value=MIX[k][1];const o=p?g.connect(p):g;o.connect(k=='crowd'?field:k=='pad'||k=='bass'||k=='arp'?pump:out);g.connect(e).connect(echo);this.N[k]=g;this.L[k]=g.gain}this.r=rng(5)}
  /** state from the game, x intensity 0..1 */
  set(state,x){this.want=state=='result'?(this.won?'win':'lose'):FORMS[state]?state:'race';this.x+=(x-this.x)*.03}
  /** Plays what falls due in the next moment. Called every frame. */
  tick(now,crowd=0,look=.22){const F0=FORMS[this.form??this.want];if(!this.form){this.form=this.want;this.t=now+.06;this.bar=this.slot=0}let e=20/F0.bpm;
    if(this.t<now-.03){const k=Math.ceil((now+.02-this.t)/e);this.t+=k*e;this.slot+=k;while(this.slot>=12){this.slot-=12;this.bar++}this.ev=null}  // the page stood still: keep the beat, leave out what was missed
    let guard=0;while(this.t<now+look&&guard++<40){
      if(this.want!=this.form&&(this.slot==0||this.slot%3==0&&!(this.want=='final'))){const hit=this.want=='race'&&this.form=='grid'||this.want=='final';this.form=this.want;this.bar=this.slot=0;this.ev=null;e=20/FORMS[this.form].bpm;if(hit)this.play('boom',0,this.t,.9,0,'kick')}
      if(!this.ev){this.ev=compose(this.form,this.bar)}
      for(const q of this.ev)if(q[0]>=this.slot&&q[0]<this.slot+1)this.hit(q,this.t+(q[0]-this.slot)*e+this.r()*.004,e,crowd);
      if(this.want=='final'&&this.form!='final'&&this.slot>5)this.play(this.slot>8?'dlow':'dmid',0,this.t,.6,0,'perc');
      this.t+=e;if(++this.slot==12){this.slot=0;this.bar++;this.ev=null}}
    const lv=levels(this.form,this.x);for(const k of LAYERS){const v=k=='crowd'?crowd*.5:this.on?lv[k]*MIX[k][0]:0;if(Math.abs((this.lv[k]??-1)-v)>.004){this.lv[k]=v;this.L[k].setTargetAtTime(v,now,.18)}}}
  hit([,layer,name,m,g,len],t,e,crowd){if(layer=='crowd'?crowd<.05:!this.on||(this.lv[layer]??1)<.01)return;if(this.lite&&(layer=='arp'||name=='shak1'||name=='hat'&&g<.4))return;this.play(name,m,t,g,len*e,layer);
    if(name=='kick'){const p=this.pump.gain;p.setValueAtTime(1,t);p.linearRampToValueAtTime(.52,t+.012);p.linearRampToValueAtTime(1,t+Math.min(.24,e*1.7))}}
  play(name,m,t,g,len,layer){const key=FORMS[this.form].key,R=ROOTS[name];let k=name,rate=1;if(R){m+=key;let b=R[0];for(const q of R)if(Math.abs(q-m)<Math.abs(b-m))b=q;k=name=='oh'||name=='hey'?name:name+b;rate=2**((m-b)/12)}else if(name[0]=='d')rate=.985+.03*this.r();const b=this.get(k);if(!b)return;
    const c=this.c,s=c.createBufferSource(),a=c.createGain();s.buffer=b;s.playbackRate.value=rate;s.start(Math.max(t,c.currentTime));if(len){const end=t+len*.94;a.gain.setValueAtTime(g,t);a.gain.setTargetAtTime(0,end,name=='pad'?.35:name=='flut'||name=='oh'?.07:.03);s.stop(end+(name=='pad'?1.6:.35))}else a.gain.value=g;s.connect(a);
    a.connect(this.N[layer])}
}
