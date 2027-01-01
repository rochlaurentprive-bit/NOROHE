/* La passerelle : sous-onglets de la famille et surtitre, tirés du menu (donc déjà traduits). */
(function () {
  var here = document.querySelector('.nav nav a[aria-current="page"]'), sub = document.getElementById('sub'), main = document.getElementById('main');
  if (!main) return;
  var path = location.pathname.replace(/\.html$/, ''), famille = null, titre = '';
  var liens = function (l) { return l.filter(function (a) { return a && a.getAttribute('href'); }); };
  var find = function (s) { return document.querySelector('.nav nav a[href$="/' + s + '"]'); };
  var noms = ['instruments', 'chart', 'weather', 'routing', 'manoeuvres', 'safety', 'energy', 'solar', 'logbook'];
  var mat = ['hardware', 'integrations', 'raspberry-pi'], page = path.split('/').pop();
  if (noms.indexOf(page) >= 0) { famille = liens(noms.map(find)); var b = document.querySelector('.subbtn'); titre = b ? b.textContent : ''; }
  else if (mat.indexOf(page) >= 0) { famille = liens(mat.map(find)); var h = find('hardware'); titre = h ? h.textContent : ''; }
  if (page === 'new') {
    var h = main.querySelector('h1'), m = find('new');
    if (h && m) { var q = document.createElement('p'); q.className = 'pz-kick'; q.textContent = m.textContent.replace(/\s*(5\.0|New).*$/i, ''); h.parentNode.insertBefore(q, h); }
    Array.prototype.forEach.call(main.querySelectorAll('.nlist details'), function (d) { d.open = true; });
    document.body.classList.add('pz-fn', 'pz-new');
  }
  if (/^(demo|support|author)$/.test(page)) {
    var t = main.querySelector('h1'), f = find(page === 'author' ? 'support' : page);
    if (t && f) { var p0 = document.createElement('p'); p0.className = 'pz-kick'; p0.textContent = f.textContent; t.parentNode.insertBefore(p0, t); }
    document.body.classList.add('pz-fn', 'pz-simple');
    var s = find('support'), a = document.querySelector('footer a[href$="/author"]');
    if (page !== 'demo' && s && a) {
      var n = document.createElement('nav'); n.className = 'pz-tabs';
      [s, a].forEach(function (l) { var c = document.createElement('a'); c.href = l.getAttribute('href'); c.textContent = l.textContent; if (c.getAttribute('href').split('/').pop() === page) c.setAttribute('aria-current', 'page'); n.appendChild(c); });
      main.insertBefore(n, main.firstChild);
    }
  }
  if (!famille) return;
  var nav = document.createElement('nav'); nav.className = 'pz-tabs'; nav.setAttribute('aria-label', titre);
  famille.forEach(function (a) {
    var c = document.createElement('a'); c.href = a.getAttribute('href'); c.textContent = a.textContent.replace(/\s*New$/i, '');
    if (a.getAttribute('href').split('/').pop() === page) c.setAttribute('aria-current', 'page'); nav.appendChild(c);
  });
  main.insertBefore(nav, main.firstChild);
  var h1 = main.querySelector('h1');
  if (h1 && titre) { var k = document.createElement('p'); k.className = 'pz-kick'; k.textContent = titre; h1.parentNode.insertBefore(k, h1); }
  document.body.classList.add('pz-fn');
})();
