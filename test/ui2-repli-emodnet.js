// le routage dit pourquoi il quitte les seules cartes installées, avec l'endroit quand il est connu
const fs=require('fs'),path=require('path'),src=fs.readFileSync(path.join(__dirname,'..','www','index.html'),'utf8');
const i=src.indexOf('function rtDitRepli('),j=src.indexOf('async function rtGetMask(',i);
const tr=s=>s,TF=(s,a)=>s.replace('{1}',a),fmtPos=(a,b)=>a.toFixed(2)+' '+b.toFixed(2);eval(src.slice(i,j)+';globalThis.f=rtDitRepli');
const ok=(n,c,d)=>{console.log((c?'✓ ':'✗ ')+n+(c?'':' '+d));if(!c)process.exitCode=1};
ok('rien sans repli',f(null)==='');ok('endroit donné',f({ou:{lat:50.75,lon:-0.5}}).includes('50.75 -0.50'),f({ou:{lat:50.75,lon:-0.5}}));
ok('aucune route',f({calcul:1}).startsWith('Aucune route'));ok('couverture trop faible',f({ou:undefined}).startsWith('Tes cartes'));
