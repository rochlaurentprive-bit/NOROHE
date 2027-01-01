/* Démo du site seulement : installe un petit extrait de la carte NOROHE de Bretagne (Quiberon, Belle-Île, entrée du Morbihan).
   Cartes NOROHE : CC BY-NC 4.0, sources et crédits dans le fichier (voir norohe.com/charts). */
(function(){
  if(!window.SITE_DEMO)return;
  const URL_EXTRAIT='demo-bretagne.norohe.mbtiles',NOM='Bretagne_extrait.norohe.mbtiles',PNOM='Bretagne_extrait';
  addEventListener('load',async()=>{
    try{
      const deja=MBT.list.find(e=>e.pname===PNOM);
      if(deja&&deja.kind!=='session')return;
      const r=await fetch(URL_EXTRAIT);if(!r.ok)return;
      const base=document.querySelector('#mapBase'),avant=base&&base.value;
      await MBT.addFile(new File([await r.blob()],NOM));
      /* hors de l'extrait, le fond de carte habituel reste affiché */
      if(base&&avant&&avant!=='none'){base.value=avant;localStorage.setItem('mbtMode','over');const m=document.querySelector('#mbtMode');if(m)m.value='over';base.dispatchEvent(new Event('change'))}
    }catch(e){console.warn('carte de démonstration non chargée',e)}
  });
})();
