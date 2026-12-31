// fond OpenStreetMap accordé aux teintes des cartes : la mer d'OSM devient celle des cartes, la terre celle de leur sol
const fs=require('fs'),path=require('path'),src=fs.readFileSync(path.join(__dirname,'..','www','index.html'),'utf8');
const i=src.indexOf('function teintesCartes('),j=src.indexOf('const TEINTEES',i);eval(src.slice(i,j)+';globalThis.f=teintesCartes');
const t=(r,v,b)=>Array.from(f(new Uint8ClampedArray([r,v,b,255]))).slice(0,3),ok=(n,c,d)=>{console.log((c?'✓ ':'✗ ')+n+(c?'':' '+d));if(!c)process.exitCode=1},pres=(a,b)=>a.every((x,k)=>Math.abs(x-b[k])<=2);
const mer=t(170,211,223),terre=t(242,239,233),noir=t(40,40,40);
ok('mer = mer profonde des cartes',pres(mer,[240,249,253]),mer);ok('terre = sol des cartes',pres(terre,[246,233,186]),terre);ok('les écritures restent sombres',noir.every(x=>x<50),noir);
{const i2=src.indexOf('function tonsCartes('),j2=src.indexOf('const RETONS',i2);eval(src.slice(i2,j2)+';globalThis.g2=tonsCartes');
const u=(r,v,b)=>Array.from(g2(new Uint8ClampedArray([r,v,b,255]))).slice(0,3);
ok('eau des cartes retonée',pres(u(170,211,223),[240,249,253]),u(170,211,223));ok('sol déjà juste : inchangé',pres(u(246,233,186),[246,233,186]),u(246,233,186));}
