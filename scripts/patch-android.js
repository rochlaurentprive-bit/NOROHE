// Exécuté après « npx cap add android » : ajoute le plugin natif, les permissions, le service et l'icône.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');

// Garde-fou : build-apk.yml compile « main » à chaque envoi, sous l'ancien identifiant (com.carnetdebord.app). Son ancienne clé a été retirée :
// un APK fait par lui serait signé au hasard, refusé en mise à jour par Android, et pris pour l'APK du site. Il s'arrête donc ici, avant de compiler.
if (/\/build-apk\.yml@/.test(process.env.GITHUB_WORKFLOW_REF || '') || process.env.GITHUB_WORKFLOW === "Compiler l'APK") {
  console.error("::error::Workflow retiré depuis la version 5.0 : aucun APK n'est produit ici. L'APK du site se construit avec « Compiler l'APK du site (com.norohe.app) ». Désactive celui-ci : Actions > Compiler l'APK > ... > Disable workflow.");
  process.exit(1);
}
const appDir = path.join(root, 'android', 'app', 'src', 'main');
const javaDir = path.join(appDir, 'java', 'com', 'carnetdebord', 'app');

// 1) fichiers Java (remplace MainActivity, ajoute le plugin et le service)
fs.mkdirSync(javaDir, { recursive: true });
for (const f of fs.readdirSync(path.join(root, 'native', 'java'))) {
  fs.copyFileSync(path.join(root, 'native', 'java', f), path.join(javaDir, f));
  console.log('copié', f);
}

// 2) AndroidManifest : permissions, service au premier plan, trafic http/ws local autorisé
const manifestPath = path.join(appDir, 'AndroidManifest.xml');
let m = fs.readFileSync(manifestPath, 'utf8');
const perms = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.CHANGE_NETWORK_STATE',
  'android.permission.CHANGE_WIFI_STATE',
  'android.permission.WAKE_LOCK',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_CONNECTED_DEVICE',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.ACCESS_FINE_LOCATION',   // GPS du téléphone
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.VIBRATE',   // retour haptique
  'android.permission.CAMERA',   // photos du carnet de bord
  // « Écouter autour de moi » (getUserMedia audio) : Capacitor demande les DEUX à l'exécution (BridgeWebChromeClient.onPermissionRequest) ;
  // si MODIFY_AUDIO_SETTINGS manque au manifeste, la demande revient refusée.
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
];
const missing = perms.filter((p) => !m.includes(`"${p}"`));
if (missing.length) {
  const block = missing.map((p) => `    <uses-permission android:name="${p}" />`).join('\n') + '\n';
  m = m.replace(/(\s*)<\/manifest>/, `\n${block}$1</manifest>`);
}
// Bluetooth basse consommation (plugin @capacitor-community/bluetooth-le 7.3.2). Son manifeste apporte tout seul : ACCESS_COARSE/FINE_LOCATION (sans plafond),
// BLUETOOTH et BLUETOOTH_ADMIN (maxSdkVersion 30), BLUETOOTH_SCAN, BLUETOOTH_CONNECT (Android 12+) et <uses-feature bluetooth_le required=false>.
// Ce qu'il faut ajouter ici : BLUETOOTH_SCAN avec « neverForLocation » (le balayage ne sert pas à localiser : plus de demande de localisation sur Android 12+).
// La localisation reste déclarée SANS maxSdkVersion plus haut : le GPS du téléphone en a besoin à toutes les versions d'Android.
if (!m.includes('xmlns:tools=')) {
  m = m.replace('<manifest ', '<manifest xmlns:tools="http://schemas.android.com/tools" ');
}
if (!m.includes('"android.permission.BLUETOOTH_SCAN"')) {
  m = m.replace(/(\s*)<\/manifest>/, '\n    <uses-permission android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation" tools:targetApi="s" />$1</manifest>');
}
if (!m.includes('android.hardware.camera')) {
  m = m.replace(/(\s*)<\/manifest>/, '\n    <uses-feature android:name="android.hardware.camera" android:required="false" />$1</manifest>');
}
// sans cette ligne, RECORD_AUDIO ferait masquer l'appli par Google Play sur les appareils sans micro
if (!m.includes('"android.hardware.microphone"')) {
  m = m.replace(/(\s*)<\/manifest>/, '\n    <uses-feature android:name="android.hardware.microphone" android:required="false" />$1</manifest>');
}
if (!m.includes('usesCleartextTraffic')) {
  m = m.replace('<application', '<application android:usesCleartextTraffic="true"');
}
if (!m.includes('.BoatService')) {
  m = m.replace('</application>', '    <service android:name=".BoatService" android:exported="false" android:foregroundServiceType="connectedDevice" />\n    </application>');
}
fs.writeFileSync(manifestPath, m);
console.log('AndroidManifest.xml mis à jour');

// 3) icône
const resSrc = path.join(root, 'native', 'res');
if (fs.existsSync(resSrc)) {
  const walk = (dir, rel = '') => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name), r = path.join(rel, e.name);
      if (e.isDirectory()) walk(p, r);
      else {
        const dest = path.join(appDir, 'res', r);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(p, dest);
      }
    }
  };
  walk(resSrc);
  // les icônes adaptatives du modèle utilisent un fond défini ici : Marine de la charte de marque (#0A1D2E), sous le premier plan native/res/mipmap-*/ic_launcher_foreground.png
  const bg = path.join(appDir, 'res', 'values', 'ic_launcher_background.xml');
  fs.mkdirSync(path.dirname(bg), { recursive: true });
  fs.writeFileSync(bg, '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0A1D2E</color>\n</resources>\n');
  console.log('icônes copiées');
}

// 4) Version. Aucune clé de signature n'est dans le dépôt (depuis la 5.0) :
//    - APK du site : scripts/play.js site, workflow build-apk-site.yml ; Google Play : scripts/play.js android, workflow build-aab.yml ;
//      les deux lisent la clé dans les secrets GitHub ;
//    - version de test et essais : clé de développement créée par la machine de compilation.
{
  const gp = path.join(root, 'android', 'app', 'build.gradle');
  let g = fs.readFileSync(gp, 'utf8');
  // versionCode = minutes écoulées depuis 1970 : toujours croissant (remplacé par scripts/play.js pour le site et Google Play)
  const run = parseInt(process.env.VERSION_CODE || String(Math.floor(Date.now() / 60000)), 10);
  const VER = require(path.join(root, 'package.json')).version;
  g = g.replace(/versionCode\s+\d+/, `versionCode ${run}`).replace(/versionName\s+"[^"]*"/, `versionName "${VER}"`);
  // bloc vide : scripts/play.js y ajoute la clé
  if (!g.includes('signingConfigs')) g = g.replace(/android\s*\{/, 'android {\n    signingConfigs {\n    }');
  fs.writeFileSync(gp, g);
  console.log('versionCode', run);
}
