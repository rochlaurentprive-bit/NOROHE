'use strict';
/* Homme à la mer et alarme en même temps : l'alarme se lit et se fait taire, aucune commande du MOB ne bouge ni n'est couverte, le MOB reste actif. */
let ko=0;const ok=(c,m,d)=>{if(!c)ko++;console.log((c?'  ✓ ':'  ✗ ')+m+(c?'':' '+JSON.stringify(d)))};
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const W=path.join(__dirname,'..','www');
(async()=>{
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];const f=path.join(W,u==='/'?'index.html':u);if(!fs.existsSync(f)){r.statusCode=404;return r.end()}r.end(fs.readFileSync(f))});await new Promise(r=>srv.listen(0,'127.0.0.1',r));
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
for(const[w,h,v]of[[360,740,'map'],[740,360,'live'],[800,1280,'live'],[1440,900,'map']]){const c=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block'});await c.addInitScript(()=>{if(!localStorage.getItem('cfg'))localStorage.setItem('cfg',JSON.stringify({src:'demo',lang:'fr',look:'relief',wOn:true}));localStorage.setItem('ackResp','1');localStorage.setItem('piInit','1')});
const p=await c.newPage();const er=[];p.on('pageerror',e=>er.push(e.message));await p.goto('http://127.0.0.1:'+srv.address().port+'/');await p.waitForTimeout(6000);await p.evaluate(v=>U2.go(v),v);await p.waitForTimeout(800);
const m=p.locator('.u2-mob');for(let i=0;i<await m.count();i++)if(await m.nth(i).isVisible()){const r=await m.nth(i).boundingBox();await p.mouse.move(r.x+r.width/2,r.y+r.height/2);await p.mouse.down();await p.waitForTimeout(1500);await p.mouse.up();break}await p.waitForTimeout(800);
const pos=()=>p.evaluate(()=>{const o=document.querySelector('#mobOv');return{ov:[Math.round(o.getBoundingClientRect().bottom),o.scrollHeight>o.clientHeight],bt:[...o.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return[Math.round(r.left),Math.round(r.top)]})}});
const a=await pos();await p.evaluate(()=>{cfg.wDepth=99;cfg.alSoc=99});await p.waitForTimeout(5000);const z=await pos();
const s=await p.evaluate(()=>{const e=document.querySelector('#u2alert'),r=e.getBoundingClientRect(),B=[...e.querySelectorAll('button')].find(b=>/Silence/.test(b.textContent)),q=B.getBoundingClientRect(),t=document.elementFromPoint(q.left+q.width/2,q.top+q.height/2),o=document.querySelector('#mobOv').getBoundingClientRect();return{txt:e.innerText.replace(/\s+/g,' '),haut:Math.round(r.top),bas:Math.round(r.bottom),mobBas:Math.round(o.bottom),touch:B.contains(t),bx:[q.left+q.width/2,q.top+q.height/2]}});
if(process.env.SHOTS)await p.screenshot({path:`${process.env.SHOTS}/ma-${w}.png`});const fond=await p.evaluate(()=>{const e=document.elementFromPoint(3,innerHeight-3);return!!e&&!!e.closest('#mobOv')});
const bt=await p.evaluate(()=>{const o=document.querySelector('#mobOv'),R=[];for(const b of o.querySelectorAll('button')){if(!b.checkVisibility())continue;b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect(),t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);if(!b.contains(t))R.push(b.textContent.trim())}o.scrollTop=0;return R});
let n=0;for(;n<4;n++){const q=await p.evaluate(()=>{const e=document.querySelector('#u2alert');if(!e||!e.checkVisibility()||e.dataset.level!=='danger')return null;const B=[...e.querySelectorAll('button')].find(b=>/Silence/.test(b.textContent)),q=B.getBoundingClientRect();return[q.left+q.width/2,q.top+q.height/2]});if(!q)break;await p.mouse.click(q[0],q[1]);await p.waitForTimeout(900)}
const f=await pos(),F=w+'×'+h+' : ',actif=await p.evaluate(()=>MOB.active);
ok(/minimum 99 m|seuil 99/.test(s.txt)&&s.touch&&s.haut>=s.mobBas,F+'alarme nommée, Silence touchable, sous la fenêtre MOB',s);ok(JSON.stringify(a.bt)===JSON.stringify(z.bt)&&!bt.length,F+'commandes du MOB immobiles et toutes touchables',bt);ok(fond,F+'rien d’autre à toucher derrière');ok(n>=1&&actif&&f.ov[0]===h,F+'alarmes tues : MOB actif, fenêtre entière',[n,actif,f.ov]);ok(!er.length,F+'aucune erreur',er);
await c.close()}
await b.close();srv.close();if(ko)process.exit(1);console.log('20 vérifications réussies')})().catch(e=>{console.log('ERR',e);process.exit(1)});
