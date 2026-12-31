'use strict';
/* une seule valeur par donnée, reprise des anciens réglages, enregistrement immédiat, annulation, refus. */
const { start, ok, pause, count } = require('./_dh');
const assert = require('assert');
const ev = (P, id, v, t = 'change') => P.evaluate(([id, v, t]) => { const e = document.getElementById(id); if (e.type === 'checkbox') e.checked = v; else e.value = v; e.dispatchEvent(new Event(t, { bubbles: true })) }, [id, v, t]);
const val = (P, id) => P.evaluate(id => { const e = document.getElementById(id); return e.type === 'checkbox' ? e.checked : e.value }, id);
const cfg = (P, k) => P.evaluate(k => JSON.parse(localStorage.getItem('cfg'))[k], k);
const ident = P => P.evaluate(() => JSON.parse(localStorage.getItem('myboatIdent') || '{}'));
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + (JSON.stringify(a) === JSON.stringify(b) ? '' : ' : ' + JSON.stringify(a) + ' au lieu de ' + JSON.stringify(b)));
/* vraie saisie au clavier, puis sortie du champ */
async function saisir(P, id, t) { await P.evaluate(id => { const e = document.getElementById(id); for (let d = e.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; e.scrollIntoView({ block: 'center' }) }, id); await pause(60);
  await P.focus('#' + id); await P.evaluate(id => document.getElementById(id).select(), id); await P.keyboard.press('Delete'); if (t) await P.keyboard.type(t); await P.keyboard.press('Tab'); await pause(60) }
const msg = P => P.evaluate(() => { const e = document.getElementById('u4msg'); return e && e.classList.contains('on') ? e.textContent : '' });
/* redémarre avec d'anciens réglages exacts */
async function ancien(P, o) { await P.evaluate(o => { localStorage.clear(); localStorage.setItem('ackResp', '1'); for (const k in o) localStorage.setItem(k, JSON.stringify(o[k])); Storage.prototype.setItem = () => { } }, o); await P.reload(); await pause(2000) }
const B = { src: 'demo', lang: 'fr', boat: 'Albatros', boatTyped: true };
(async () => {
  const T = await start(), P = T.P; let r;
  P.on('dialog', d => d.dismiss().catch(() => { }));

  /* ---------- 1. liens, interface actuelle ---------- */
  await P.evaluate(() => go('set')); await pause(200);
  eq(await P.evaluate(() => [document.documentElement.classList.contains('u2'), !!document.getElementById('u4Cf'), getComputedStyle(document.querySelector('#v-set .saveb')).display !== 'none']), [false, false, true], 'interface actuelle : aucun champ ajouté, boutons « Enregistrer » présents');
  await ev(P, 'id_port', 'Bruinisse'); eq(await val(P, 'sDepHome'), 'Bruinisse', 'port : Identité → Journal');
  await ev(P, 'sDepHome', 'Colijnsplaat'); eq([await val(P, 'id_port'), (await ident(P)).port, await cfg(P, 'depHome')], ['Colijnsplaat', 'Colijnsplaat', undefined], 'port : Journal → Identité, une seule valeur enregistrée');
  await ev(P, 'sBoat', 'Amer', 'input'); await pause(20); eq(await val(P, 'id_name'), 'Amer', 'nom : Mon bateau → Identité');
  await ev(P, 'id_name', 'Zéphyr'); await pause(20); eq([await val(P, 'sBoat'), await P.textContent('#boat')], ['Zéphyr', 'Zéphyr'], 'nom : Identité → Mon bateau et barre du haut');
  await ev(P, 'rtDraft', '2.1'); await pause(20); eq(await val(P, 'id_draft'), '2.1', 'tirant d’eau : Mon bateau → Identité');
  await ev(P, 'id_draft', '1,9'); await pause(20); eq([await val(P, 'rtDraft'), await cfg(P, 'draft')], ['1.9', 1.9], 'tirant d’eau : Identité → Mon bateau');
  ok(/2[.,]9 m/.test(await P.textContent('#safeSum')), 'la profondeur de sécurité affichée suit (1,9 + 1,0 = 2,9 m)');
  await ev(P, 'asLoa', '11'); await pause(20); eq(await val(P, 'id_loa'), '11', 'longueur : Mouillage → Identité');
  await ev(P, 'id_loa', '10.7'); await pause(20); eq([await val(P, 'asLoa'), await P.evaluate(() => PNX.boat().loa)], ['10.7', 10.7], 'longueur : Identité → Mouillage et plan du bateau');
  await ev(P, 'rCruise', '5.5'); await pause(20); eq(await val(P, 'sCruise'), '5.5', 'vitesse de croisière : Routage → Mon bateau');
  await P.evaluate(() => { $('#sCruise').value = '6.5'; $('#sSave').click() }); await pause(50); eq([await val(P, 'rCruise'), await cfg(P, 'cruise')], ['6.5', 6.5], 'vitesse de croisière : Mon bateau → Routage');
  await ev(P, 'rtAvoid', false); await pause(20); eq([await val(P, 'sAvoid'), await cfg(P, 'avoidLand')], [false, false], 'éviter la terre : Routage → Réglages');
  await P.evaluate(() => { $('#sAvoid').checked = true; $('#sSave').click() }); await pause(50); eq([await val(P, 'rtAvoid'), await cfg(P, 'rtAvoid')], [true, true], 'éviter la terre : Réglages → Routage');
  /* confort */
  eq(await P.evaluate(() => [WXV.limW, WXV.limH, +$('#rMaxW').value, +$('#rMaxH').value]), [22, 2, 22, 2], 'confort : la même limite partout par défaut (celle de Routage)');
  await ev(P, 'rMaxW', '19'); await ev(P, 'rMaxH', '1.5'); eq(await P.evaluate(() => [WXV.limW, WXV.limH]), [19, 1.5], 'confort : Routage → Météo');
  await P.evaluate(() => { WXV.mode = 'here'; go('wx') }); await P.waitForSelector('#wxLW', { state: 'attached', timeout: 15000 });
  await ev(P, 'wxLW', '17'); await pause(50); eq([await val(P, 'rMaxW'), await cfg(P, 'cfW')], ['17', 17], 'confort : Météo → Routage');
  ok(!await P.$('#u4CfM') && !await P.$('#u4CfR'), 'interface actuelle : aucun choix ajouté dans Routage ni Météo');
  /* modèle météo */
  await P.evaluate(() => go('set')); await ev(P, 'sWxModel', 'icon'); await pause(50);
  r = await P.evaluate(() => ({ v: $('#rWx').value, t: $('#rWx').selectedOptions[0].textContent, m: DONNEES.modele('meteo'), n: $('#rWx').options.length }));
  ok(r.v === 'icon' && /^Comme dans Réglages \(ICON \(DWD\)\)$/.test(r.t) && r.m === 'icon' && r.n === 8, 'modèle : Réglages → Routage et Météo, « ' + r.t + ' »');
  await ev(P, 'rWx', 'ecmwf'); await pause(50); eq([await cfg(P, 'wxModel'), await val(P, 'sWxModel'), await P.evaluate(() => DONNEES.modele('meteo'))], ['icon', 'icon', 'icon'], 'modèle : une exception de Routage ne touche ni Réglages ni Météo');
  await ev(P, 'sWxModel', 'gfs'); await pause(50); eq([await val(P, 'rWx'), await P.evaluate(() => $('#rWx').options[0].textContent)], ['ecmwf', 'Comme dans Réglages (GFS (NOAA, mondial))'], 'modèle : l’exception reste, la première ligne suit Réglages');
  await ev(P, 'rWx', 'gfs'); await ev(P, 'sWxModel', 'mf'); await pause(50); eq(await val(P, 'rWx'), 'mf', 'modèle : retour à « Comme dans Réglages », Routage suit de nouveau');
  r = await P.evaluate(() => { const f = window.fetch, u = []; window.fetch = (x, o) => { u.push(String(x)); return Promise.reject(new Error('essai')) }; DONNEES.setModele('meteo', 'ukmo'); return WXSRC.loadTab({ lat: 51, lon: 3 }, true).catch(() => { }).then(() => { window.fetch = f; DONNEES.setModele('meteo', 'mf'); return u.join(' ') }) });
  ok(/ukmo_seamless/.test(r) && !/meteofrance/.test(r), 'modèle : l’exception de Météo est bien celle demandée au service');
  /* source des prévisions */
  await ev(P, 'sWxProv', 'windy'); await pause(30); eq([await val(P, 'sWxProv'), await val(P, 'rSrc')], ['openmeteo', 'openmeteo'], 'source : Windy sans clé, Open-Meteo reste affiché des deux côtés');
  await P.evaluate(() => { cfg.kPoint = 'x'; saveCfg(); WXSRC.ui(); wxsrcRouteOpts(); go('route') }); await pause(100);
  eq([await val(P, 'sWxProv'), await val(P, 'rSrc')], ['windy', 'windy'], 'source : avec une clé, Windy des deux côtés');
  await ev(P, 'sWxModel', 'iconEu'); await pause(30); eq([await val(P, 'rWx'), await P.evaluate(() => WXV.model), await cfg(P, 'wxModel')], ['iconEu', 'iconEu', 'mf'], 'source Windy : modèle partagé, choix Open-Meteo conservé');
  await P.evaluate(() => { cfg.kPoint = ''; cfg.wxProv = 'openmeteo'; saveCfg() });

  /* ---------- 2. sauvegarde ---------- */
  await P.evaluate(() => IDENT.restore({ boat: { port: '', call: 'OT1' }, crew: [] })); eq((await ident(P)).port, 'Colijnsplaat', 'ancienne sauvegarde : un port vide ne remplace pas le port saisi');
  await P.evaluate(() => IDENT.restore({ boat: { port: 'Vlissingen', name: 'Zéphyr' }, crew: [] })); await pause(20); eq([await val(P, 'sDepHome'), await P.evaluate(() => IDENT.backup.length === 0 && (IDENT.setBk(true), IDENT.backup().boat.port))], ['Vlissingen', 'Vlissingen'], 'sauvegarde : le port est relu et réécrit');

  /* ---------- 3. reprise des anciens réglages ---------- */
  await ancien(P, { cfg: { ...B, depHome: 'Journal', wxModel: 'icon', avoidLand: false }, myboatIdent: { port: 'Identité', crew: [] }, plan: { form: { maxW: 18, maxH: 1.2, wx: 'ecmwf' }, routes: [] }, wxv: { limW: 25, limH: 3, model: 'gfs' } });
  r = await P.evaluate(() => ({ p: IDENT.get('port'), h: 'depHome' in cfg, w: WXV.limW, hh: WXV.limH, rw: +$('#rMaxW').value, m: [DONNEES.modele('bord'), DONNEES.modele('route'), DONNEES.modele('meteo')], t: [cfg.avoidLand, cfg.rtAvoid], x: cfg.reprise }));
  eq(r, { p: 'Identité', h: false, w: 18, hh: 1.2, rw: 18, m: ['icon', 'ecmwf', 'icon'], t: [true, true], x: { port: 'Journal', meteoVent: 25, meteoVagues: 3, terre: true } }, 'reprise : Identité pour le port, Routage pour le confort, exception gardée, valeurs écartées notées');
  await P.reload(); await pause(1500); eq(await P.evaluate(() => [IDENT.get('port'), WXV.limW, DONNEES.modele('route')]), ['Identité', 18, 'ecmwf'], 'reprise : stable au second démarrage');
  await ancien(P, { cfg: { ...B }, plan: { form: { maxW: 22, maxH: 2 }, routes: [] }, wxv: { limW: 15, limH: 2.5 } });
  eq(await P.evaluate(() => [WXV.limW, WXV.limH, +$('#rMaxW').value, +$('#rMaxH').value, cfg.reprise]), [15, 2, 15, 2, { routeVent: 22, meteoVagues: 2.5 }], 'reprise : la limite de confort la plus prudente est gardée');
  await ancien(P, { cfg: { ...B, depHome: 'Journal' }, myboatIdent: { port: '', call: 'OT9', crew: [] }, wxv: { limW: 15, limH: 1 } });
  eq(await P.evaluate(() => [IDENT.get('port'), IDENT.get('call'), WXV.limW, +$('#rMaxW').value, +$('#rMaxH').value]), ['Journal', 'OT9', 15, 15, 1], 'reprise : une valeur vide ne remplace pas une valeur saisie');
  await P.evaluate(() => { localStorage.setItem('plan', JSON.stringify({ form: { maxW: 40, maxH: 6, wx: 'gfs' }, routes: [] })) }); await P.reload(); await pause(1500);
  eq(await P.evaluate(() => [WXV.limW, +$('#rMaxW').value, DONNEES.modele('route')]), [15, 15, 'auto'], 'route reçue du Raspberry Pi : les limites et le modèle du bord ne changent pas');

  /* ---------- 4. enregistrement immédiat, nouvelle interface ---------- */
  const u2 = () => P.evaluate(() => { document.documentElement.classList.add('u2'); go('set') }).then(() => pause(200));
  await u2();
  r = await P.evaluate(() => [...document.querySelectorAll('#v-set .saveb,#sSave')].map(b => (getComputedStyle(b).display === 'none' ? 0 : 1) + b.closest('details').dataset.g)); ok(r.filter(x => x[0] === '1').join() === '1conn' && r.length === 8, 'boutons « Enregistrer » masqués, sauf Connexions');
  await saisir(P, 'sCruise', '7.2'); eq(await cfg(P, 'cruise'), 7.2, 'croisière enregistrée sans bouton'); ok(/^Enregistré · Annuler$/.test(await msg(P)), 'message « Enregistré · Annuler »');
  await P.click('#u4msg button'); await pause(600); eq([await cfg(P, 'cruise'), await val(P, 'sCruise'), await val(P, 'rCruise')], [6, '6', '6'], 'annulation : valeur, champ et champ lié reviennent');
  await saisir(P, 'sCruise', '400'); eq([await cfg(P, 'cruise'), await val(P, 'sCruise')], [6, '6'], 'hors limites : ancienne valeur gardée'); ok(/Valeur refusée \(entre 0,5 et 60\)/.test(await msg(P)), 'refus expliqué : ' + await msg(P));
  await saisir(P, 'sHeel', '60'); eq([await cfg(P, 'heelAlert'), await val(P, 'sHeel')], [undefined, '25'], 'alerte de gîte : 60° refusé, rien n’est changé');
  await saisir(P, 'sHeel', ''); eq(await val(P, 'sHeel'), '25', 'champ vidé : ancienne valeur gardée');
  await saisir(P, 'rtMargin', '99'); await pause(600); eq([await P.evaluate(() => rtMrg()), await val(P, 'rtMargin')], [1, '1'], 'marge sous la quille : 99 refusé, même après l’enregistrement différé');
  await saisir(P, 'rtMargin', '1.4'); eq(await cfg(P, 'rtMargin'), 1.4, 'marge sous la quille enregistrée'); await P.click('#u4msg button'); await pause(700); eq([await P.evaluate(() => rtMrg()), await val(P, 'rtMargin')], [1, '1'], 'marge sous la quille annulée');
  await saisir(P, 'id_draft', '1,'); eq(await P.evaluate(() => cfg.draft), undefined, 'tirant d’eau incomplet « 1, » refusé');
  await saisir(P, 'id_mmsi', '20512'); eq(await P.evaluate(() => cfg.aisMe || ''), '', 'MMSI incomplet refusé');
  await saisir(P, 'alSoc', '30'); eq(await cfg(P, 'alSoc'), 30, 'seuil de batterie enregistré'); await saisir(P, 'alSoc', ''); eq(await cfg(P, 'alSoc'), null, 'seuil facultatif : vide accepté');
  await saisir(P, 'sDepHome', 'Goes'); eq((await ident(P)).port, 'Goes', 'port enregistré'); await P.click('#u4msg button'); await pause(100); eq([(await ident(P)).port, await val(P, 'id_port')], ['Journal', 'Journal'], 'port annulé des deux côtés');
  await P.evaluate(() => { const e = $('#sAvoid'); e.closest('details').open = true; e.scrollIntoView({ block: 'center' }) }); await P.click('#sAvoid'); await pause(60); eq([await cfg(P, 'rtAvoid'), await val(P, 'rtAvoid')], [false, false], 'éviter la terre : case enregistrée et reprise dans Routage');
  await P.click('#u4msg button'); await pause(100); eq([await val(P, 'sAvoid'), await P.evaluate(() => rtSur('rtAvoid') && rtSur('avoidLand'))], [true, true], 'éviter la terre : annulé');
  /* connexions : jamais sans bouton */
  await saisir(P, 'sHost', '10.0.0.9:3000'); ok(await cfg(P, 'host') !== '10.0.0.9:3000', 'adresse Signal K : pas enregistrée à la frappe');
  await saisir(P, 'sKPoint', 'abc'); ok(!await cfg(P, 'kPoint'), 'clé Windy : pas enregistrée à la frappe');
  await P.evaluate(() => document.querySelector('details[data-g=conn] .saveb').click()); await pause(50); eq([await cfg(P, 'host'), await cfg(P, 'kPoint') || ''], ['10.0.0.9:3000', ''], 'bouton des connexions : enregistre les connexions seulement');
  await P.evaluate(() => { $('#sKPoint').value = 'abc'; $('#u4Cles').click() }); eq(await cfg(P, 'kPoint'), 'abc', 'bouton des clés'); await P.evaluate(() => { $('#sKPoint').value = ''; $('#u4Cles').click() });
  /* confort, exceptions nommées */
  await saisir(P, 'u4W', '24'); eq(await P.evaluate(() => [WXV.limW, DONNEES.confort('route').w]), [24, 24], 'confort : Réglages → Routage et Météo');
  r = await P.evaluate(() => [$('#u4CfR').selectedOptions[0].textContent, getComputedStyle($('#rMaxW').closest('.f')).display]); eq(r, ['Comme dans Réglages (24 nd · 1 m)', 'none'], 'Routage : « Comme dans Réglages » nommé, champs masqués');
  await ev(P, 'u4CfR', '1'); await ev(P, 'rMaxW', '28'); await pause(30); eq(await P.evaluate(() => [DONNEES.confort('route').w, WXV.limW, cfg.cfW, $('#rMaxW').closest('.f').style.display]), [28, 24, 24, ''], 'exception de Routage : ne touche pas le bord');
  await ev(P, 'u4CfR', ''); await pause(30); eq([await val(P, 'rMaxW'), await cfg(P, 'cfRoute')], ['24', undefined], 'retour à « Comme dans Réglages »');
  await P.evaluate(() => go('wx')); await P.waitForSelector('#u4CfM', { state: 'attached', timeout: 15000 }); eq(await P.evaluate(() => $('#u4CfM').selectedOptions[0].textContent), 'Comme dans Réglages (24 nd · 1 m)', 'Météo : « Comme dans Réglages » nommé');
  /* retour à l'interface actuelle */
  await P.evaluate(() => { document.documentElement.classList.remove('u2'); go('set') }); await pause(150);
  eq(await P.evaluate(() => [!!$('#u4Cf'), !!$('#u4CfR'), !!$('#u4Cles'), $('#rMaxW').closest('.f').style.display, getComputedStyle($('#sSave')).display !== 'none']), [false, false, false, '', true], 'interface actuelle retrouvée à l’identique');
  await saisir(P, 'sInt', '15'); ok(await cfg(P, 'interval') !== 15, 'interface actuelle : pas d’enregistrement sans bouton');
  /* téléphone */
  await P.setViewportSize({ width: 390, height: 844 }); await u2(); await saisir(P, 'sInt', '15'); r = await P.evaluate(() => { const b = document.getElementById('u4msg').getBoundingClientRect(), a = document.querySelector('#u4msg button').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight && [...document.querySelectorAll('nav,#u2nav,#u2act')].every(n => { const x = n.getBoundingClientRect(); return !x.height || x.width < innerWidth / 2 || x.bottom <= b.top || b.bottom <= x.top }) && a.height >= 44 && a.width >= 44 }); ok(r, 'téléphone : message entier à l’écran, sans couvrir le menu, bouton ≥ 44 px');
  ok(T.errs.length === 0, 'aucune erreur JavaScript ' + T.errs.join('|'));
  await T.stop(); console.log(count() + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1); });
