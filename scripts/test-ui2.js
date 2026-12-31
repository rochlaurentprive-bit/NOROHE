// Version d'ESSAI de la nouvelle interface (voir .github/workflows/essai-refonte.yml). Ne sert ni au site, ni aux magasins.
//   node scripts/test-ui2.js          nouvelle interface active par défaut
//   node scripts/test-ui2.js --mac    et identité « NOROHE Test » pour le Mac, avec ses propres données
// Seule la copie de travail du serveur est modifiée.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const p = f => path.join(root, f);
function sub(s, re, by, quoi) { if (!re.test(s)) { console.error('ERREUR : introuvable : ' + quoi); process.exit(1); } return s.replace(re, by); }
let h = fs.readFileSync(p('www/index.html'), 'utf8');
if (!/ui:'2'/.test(h)) h = sub(h, /ui:'1'/, "ui:'2'", 'réglage ui');   // déjà le défaut depuis la 5.0
h = sub(h, /APP_BUILD='([^']*)'/, (m, b) => `APP_BUILD='${b}-essai${process.env.ESSAI || ''}'`, 'APP_BUILD');
fs.writeFileSync(p('www/index.html'), h);
if (process.argv.includes('--mac')) {
  const j = JSON.parse(fs.readFileSync(p('mac/package.json'), 'utf8'));
  j.name = 'norohe-test'; j.build.appId = 'com.norohe.test.mac'; j.build.productName = 'NOROHE Test';
  fs.writeFileSync(p('mac/package.json'), JSON.stringify(j, null, 2));
  let m = fs.readFileSync(p('mac/main.js'), 'utf8');
  m = sub(m, /for \(const n of \['Sail360'[^\]]*\]\)/, 'for (const n of [])', 'reprise des anciennes données');
  fs.writeFileSync(p('mac/main.js'), m);
}
console.log('Version d’essai prête', process.argv.slice(2).join(' '));
