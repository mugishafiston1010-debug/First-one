// Things that must not go wrong, tried in a real browser: node tests/faults.test.mjs
// Pause during the finish, keys and touch after focus loss, music switch, damaged settings, lost graphics context, old scenes staying in memory.
import {createRequire} from 'module';import http from 'http';import fs from 'fs';import path from 'path';const {chromium}=createRequire(import.meta.url)('playwright');
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..'),MT={html:'text/html',js:'text/javascript',json:'application/json',webp:'image/webp',png:'image/png',woff2:'font/woff2',bin:'application/octet-stream'};
const sv=http.createServer((q,r)=>{const f=path.join(root,new URL(q.url,'http://x').pathname.replace(/\/$/,'/index.html'));if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':MT[f.split('.').pop()]??'text/plain'});fs.createReadStream(f).pipe(r)}).listen(0);await new Promise(r=>sv.once('listening',r));
let bad=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)bad++};
const br=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required']});const p=await(await br.newContext({viewport:{width:480,height:300}})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
const G=(f,a)=>p.evaluate(f,a),until=(f,t=60000)=>p.waitForFunction(f,null,{timeout:t}).then(()=>true,()=>false);
// a page that counts size watchers, with the music switched off and settings nobody can choose
await p.addInitScript(()=>{const RO=window.ResizeObserver;window.__ro=0;window.ResizeObserver=class extends RO{observe(e){window.__ro++;super.observe(e)}disconnect(){window.__ro--;super.disconnect()}};if(localStorage.length)return;const set=(k,v)=>localStorage.setItem('th-'+k,JSON.stringify(v));set('music',false);set('weather','fog');set('level','insane');set('map','kivu');set('last','quick')});
await p.goto(`http://127.0.0.1:${sv.address().port}/index.html?tier=low&res=.3`);
ok(await until(()=>document.body.dataset.state=='menu',90000),'starts with damaged settings');ok(await G(()=>window.__game.sound.music===false),'music that was switched off stays off in the menu');
const race=()=>G(()=>{document.querySelector('[data-go=quick]').click();document.querySelector('[data-set=mode] [value=race]').click();document.querySelector('#go').click()});
await race();ok(await until(()=>window.__game.state=='race'),'a race starts');
await G(()=>{const g=window.__game;g.touch.on=true;g.touch.brake=1;dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowUp'}))});ok(await G(()=>!window.__game.touch.on&&window.__game.keys.ArrowUp),'keys take over from touch');
await G(()=>dispatchEvent(new Event('blur')));ok(await G(()=>window.__game.state=='pause'&&!window.__game.keys.ArrowUp&&window.__game.touch.brake===0),'losing focus pauses and lets go of keys and pedals');
await G(()=>document.querySelector('#resume').click());
// a career event is over: pause, then the menu, before the results came up by themselves
await G(async()=>{const{EVENTS}=await import('./js/career.js'),g=window.__game;g.go({ev:EVENTS.find(e=>e.id=='v1'),mode:'race'});g.race.state='run';g.race.end('home')});await until(()=>window.__game.race.state=='done'&&window.__game.race.ev.length==0,20000);await G(()=>window.__game.pause(true));
ok(await G(()=>window.__game.state=='result'&&!document.querySelector('#result').hidden),'a pause during the finish opens the results at once');ok(await G(()=>window.__career.coins>0&&JSON.parse(localStorage.getItem('th-career')).coins==window.__career.coins),'and the coins of the event are saved');
// the graphics context is lost in the middle of a race
await G(()=>document.querySelector('#again').click());await until(()=>window.__game.state=='race');await G(()=>{window.__old=window.__game;window.__game.r.getContext().getExtension('WEBGL_lose_context').loseContext()});
ok(await until(()=>window.__game!==window.__old&&window.__game.state=='race'&&window.__game.plan?.ev.id=='v1',90000),'a lost graphics context builds the scene again and returns to the race');ok(await G(()=>window.__old.dead&&window.__ro==1),'the old scene is let go');
ok(!errs.length,'no errors '+[...new Set(errs)].slice(0,4).join(' || '));await br.close();sv.close();process.exit(bad?1:0);
