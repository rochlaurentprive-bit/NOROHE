// option « optimiser par rapport au courant » : route vers l'est avec courant contraire réparti de différentes façons
const fs=require('fs'),path=require('path'),src=fs.readFileSync(path.join(__dirname,'..','www','index.html'),'utf8');
const pre=eval(fs.readFileSync(path.join(__dirname,'route-mask.js'),'utf8').match(/const pre = ('.*?');\n/s)[1]);
const R=new Function(pre+src.slice(src.indexOf('/*ROUTER-START*/'),src.indexOf('/*ROUTER-END*/'))+';return{routeAll,hav,rtExpo}')();
const bande=f=>(la)=>({tws:14,wdir:180,hs:0.5,cu:f(la),cv:0});
const A={lat:51,lon:1},B={lat:51,lon:1.8},V=6,face=p=>({h:R.rtExpo(p)});
const ok=(n,c)=>{console.log((c?'✓ ':'✗ ')+n);if(!c)process.exitCode=1};
const essai=(nom,f)=>{const smp=bande(f),a=R.routeAll([A,B],0,V,smp,{}),b=R.routeAll([A,B],0,V,smp,{courant:true}),x=face(a.path),y=face(b.path);
  console.log(nom,': sans',a.hours.toFixed(2),'h, exposition',x.h.toFixed(1),'· avec',b.hours.toFixed(2),'h, exposition',y.h.toFixed(1));
  ok(nom+' : arrivée, jamais plus exposé, au plus 15 % plus long',R.hav(b.path[b.path.length-1],B)<0.05&&y.h<=x.h*1.001&&b.hours<=a.hours*1.151);return[x,y]};
essai('bande large',la=>Math.abs(la-51)<0.2?-2:-0.2);essai('courant au nord',la=>la>50.97?-2:-0.3);
const[x,y]=essai('veine au sud',la=>la<51.03&&la>50.9?-2.5:-0.5);ok('veine au sud : nettement moins de courant de face',y.h<x.h*0.85);
