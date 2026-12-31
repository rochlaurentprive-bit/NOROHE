/* Fond de carte simple (terres seules) : Natural Earth, domaine public, via les paquets npm world-atlas et topojson-client.
   node fabrique.js <dossier world-atlas> <dossier topojson-client> > ../../www/fond-monde.js
   Format : {m:monde 1:50m, d:Europe et Méditerranée 1:10m, z:[ouest,sud,est,nord]} ; chaque polygone = liste d'anneaux ; anneau = lon,lat en millièmes de degré, puis écarts. */
const fs=require('fs'),path=require('path'),[,,A,C]=process.argv,topo=require(path.resolve(C,'dist/topojson-client.js'));
const Z=[-32,24,45,72];
const polys=f=>{const t=JSON.parse(fs.readFileSync(path.join(A,f))),g=topo.feature(t,t.objects.land),o=[];for(const x of g.features||[g]){const q=x.geometry;o.push(...(q.type==='Polygon'?[q.coordinates]:q.coordinates))}return o};
const coupe=(r,[w,s,e,n])=>{for(const[i,v,sg]of[[0,w,1],[0,e,-1],[1,s,1],[1,n,-1]]){const o=[];for(let k=0;k<r.length;k++){const a=r[k],b=r[(k+1)%r.length],ia=(a[i]-v)*sg>=0,ib=(b[i]-v)*sg>=0;if(ia)o.push(a);if(ia!==ib){const t=(v-a[i])/(b[i]-a[i]);o.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])}}r=o;if(!r.length)break}return r};
const code=r=>{const o=[];let x=0,y=0;for(const p of r){const a=Math.round(p[0]*1000),b=Math.round(p[1]*1000);if(o.length&&a===x&&b===y)continue;o.push(a-x,b-y);x=a;y=b}return o.length>=6?o:null};
const prep=(L,z)=>L.map(p=>p.map(r=>code(z?coupe(r,z):r)).filter(Boolean)).filter(p=>p.length);
process.stdout.write('/* Terres : Natural Earth (domaine public). Fabriqué par tools/fond/fabrique.js ; ne pas modifier à la main. */\nwindow.FONDMONDE='+JSON.stringify({z:Z,m:prep(polys('land-50m.json')),d:prep(polys('land-10m.json'),Z)})+';\n');
