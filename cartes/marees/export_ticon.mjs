/* Constantes TICON-4 réutilisables, en JSON, pour preparer_ports.py. Les stations non commerciales (CC BY-NC) ne sortent pas.
   npm install @neaps/tide-database@0.10.20260924 ; node export_ticon.mjs <dossier node_modules> > ticon.json */
import path from 'path';
const m = await import(path.resolve(process.argv[2], '@neaps/tide-database/dist/node/index.js'));
process.stdout.write(JSON.stringify(m.allStations.filter(s => s.id.startsWith('ticon/') && s.license?.type === 'cc-by-4.0')
  .map(s => ({ id: s.id, latitude: s.latitude, longitude: s.longitude, license: s.license, epoch: s.epoch, harmonic_constituents: s.harmonic_constituents }))));
