// Fabrique www/aide-visuels.js : les visuels de l'aide à partir de vraies captures (mode démo).
// Usage : node scripts/aide-visuels.js [dossier d'aperçu] ; CARTE=<fichier .mbtiles> pour les vues de carte.
const fs=require('fs'),path=require('path'),http=require('http'),{chromium}=require('playwright');
const WWW=path.join(__dirname,'..','www'),APER=process.argv[2]||null;
// clé : [écran, format tel|tab, articles (titres français)]
const V={
 neuf:['boards','duo',['Nouveautés de la version 5.0','La nouvelle interface en une minute','Interface : thème, onglets, grand écran']],
 direct:['live','tel',['Direct : cadrans et vues 3D','Cadran de vent']],
 ecrans:['boards','tab',['Tableaux de bord et profils','Écrans personnalisés et graphiques']],
 carte:['map','tab',['Carte','Régler en voyant la carte','La carte : les boutons']],
 routage:['route','tab',['Routage','Routage : Simple ou Avancé']],
 meteo:['wx','tab',['Météo, marées et courants']],
 journal:['trips','tab',['Logbook et journal de bord automatique']],
 notes:['notes','tab',['Notes, Stats, check-lists et entretien','Check-lists et entretien']],
 energie:['energy','tab',['Énergie']],
 climat:['climat','tab',['Climat à bord (capteurs Ruuvi)']],
 pilote:['pilot','tab',['Pilote automatique (Raymarine)']],
 vhf:['vhf','tab',['Messages VHF personnalisés (Mayday, Pan Pan, Sécurité…)']],
 radar:['radar','tab',['Radar Raymarine Quantum (Doppler)']],
 docs:['docs','tab',['Documents de bord (scans, photos, échéances)']],
 formal:['formal','tab',['Formalités d’arrivée dans un nouveau pays']],
 reglages:['set','tab',['Réglages et connexion au bateau']],
 manoeuvres:['mnv','tab',['Aide aux manœuvres de port']]};
(async()=>{
 const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]),f=path.join(WWW,u==='/'?'index.html':u);if(!fs.existsSync(f)){r.statusCode=404;return r.end()}r.setHeader('Content-Type',f.endsWith('.html')?'text/html':f.endsWith('.js')?'text/javascript':'application/octet-stream');r.end(fs.readFileSync(f))});
 await new Promise(o=>srv.listen(0,o));const U='http://127.0.0.1:'+srv.address().port+'/?ui=2';
 const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
 const out={map:{},img:{}};
 const comp=await (await b.newContext({viewport:{width:1100,height:700}})).newPage();
 for(const lang of ['fr','en']){
  out.img[lang]={};
  const ouvrir=async(w,h,dpr)=>{const c=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:dpr});await c.route(/^https:/,r=>r.abort());
   await c.addInitScript(l=>{localStorage.setItem('cfg',JSON.stringify({src:'demo',demoSpeed:1,lang:l,boat:'Albatros',look:'relief'}));localStorage.setItem('ackResp','1');localStorage.setItem('piInit','1')},lang);
   const p=await c.newPage();await p.goto(U);await p.waitForTimeout(2500);
   if(process.env.CARTE&&w>700){await p.setInputFiles('#mbtFile',process.env.CARTE).catch(()=>{});await p.waitForTimeout(5000)}
   return p};
  const tab=await ouvrir(1100,720,1.25),tel=await ouvrir(390,780,1.5);
  const prise=async(p,scr)=>{await p.evaluate(s=>go(s),scr);await p.waitForTimeout(scr==='map'?5000:3000);
   await p.evaluate(()=>{for(const e of document.querySelectorAll('.u2-alert button,[class*=alert] button'))if(/×|✕/.test(e.textContent)||/fermer|close/i.test(e.getAttribute('aria-label')||''))e.click()});await p.waitForTimeout(400);
   /* le bandeau « démo » : on ferme sa croix seulement (jamais un autre bouton) */
   if(scr==='live')await p.evaluate(()=>{for(const b of document.querySelectorAll('button')){const lab=(b.getAttribute('aria-label')||'')+b.textContent;if(!/×|✕|fermer|close|dismiss/i.test(lab))continue;let e=b.parentElement;for(let n=0;n<3&&e;n++,e=e.parentElement)if(/DÉMO ·|DEMO ·/.test(e.textContent)&&e.textContent.length<90){b.click();return}}});
   if(scr==='map'||scr==='route'){await p.evaluate(()=>{try{SUIVI.perdre()}catch(e){}MV.auto=false;MV.lat=51.55;MV.lon=3.62;MV.z=11.2;try{drawMap()}catch(e){}dispatchEvent(new Event('resize'))});await p.waitForTimeout(3500)}
   await p.waitForTimeout(400);
   return 'data:image/png;base64,'+(await p.screenshot()).toString('base64')};
  for(const[k,[scr,fmt]]of Object.entries(V)){
   const a=fmt!=='tel'?await prise(tab,scr):null,t=fmt!=='tab'?await prise(tel,fmt==='duo'?'live':scr):null;
   const iso=Array.from({length:8},(_,i)=>`<path d="M-50 ${90+i*66}C220 ${10+i*74} 430 ${240+i*42} 700 ${130+i*62}S1000 ${50+i*70} 1180 ${150+i*58}" fill="none" stroke="#4FB3E8" stroke-opacity="${(.22-i*.018).toFixed(3)}" stroke-width="1.6"/>`).join('');
   const cadre=(src,st,r)=>`<div style="position:absolute;${st};padding:${r>24?8:11}px;border-radius:${r}px;background:linear-gradient(145deg,#52636f,#0d1620 30%,#05090d);box-shadow:0 30px 55px rgba(0,0,0,.55),inset 0 1px 1px rgba(255,255,255,.35)"><img src="${src}" style="width:100%;display:block;border-radius:${r-9}px"></div>`;
   const corps=fmt==='duo'?cadre(a,'left:56px;top:96px;width:800px;transform:perspective(1800px) rotateY(-8deg) rotateX(3deg)',26)+cadre(t,'left:828px;top:150px;width:224px;transform:perspective(1400px) rotateY(-12deg)',34)
    :fmt==='tel'?cadre(t,'left:392px;top:28px;width:300px',40):cadre(a,'left:88px;top:40px;width:902px;transform:perspective(2400px) rotateY(-4deg) rotateX(2deg)',26);
   await comp.setContent(`<body style="margin:0;width:1100px;height:700px;overflow:hidden;position:relative;background:radial-gradient(120% 90% at 70% 10%,#16405f,#0A1D2E 65%)"><svg width="1100" height="700" style="position:absolute;inset:0">${iso}</svg>${corps}</body>`);
   await comp.waitForTimeout(150);
   const j=await comp.screenshot({type:'jpeg',quality:72});out.img[lang][k]='data:image/jpeg;base64,'+j.toString('base64');
   if(APER){fs.mkdirSync(APER,{recursive:true});fs.writeFileSync(path.join(APER,lang+'-'+k+'.jpg'),j)}
   console.log(lang,k,j.length)}
  await tab.context().close();await tel.context().close()}
 for(const[k,[,,titres]]of Object.entries(V))for(const t of titres)out.map[t]=k;
 fs.writeFileSync(path.join(WWW,'aide-visuels.js'),'/* produit par scripts/aide-visuels.js : ne pas modifier à la main */\nwindow.AIDEVIS='+JSON.stringify(out)+';\n');
 console.log('octets',fs.statSync(path.join(WWW,'aide-visuels.js')).size);await b.close();srv.close()})();
