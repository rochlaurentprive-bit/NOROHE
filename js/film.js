/* Films: one video without any text; titles, labels, notes and subtitles come from /media/txt/<film>-<lang>.json, in the language of the page. */
window.norFilm = function (box, video, name, version) {
  var layer = document.createElement('div'), F = null, seen = new Map(), started = false, track = null, lang = '';
  box.classList.add('filmbox'); layer.className = 'calque'; layer.setAttribute('aria-hidden', 'true'); box.appendChild(layer);
  var cq = function (x) { return (x / 10.8).toFixed(3) + 'cqw'; };
  function fit(e, max) { for (var i = 0; i < 3; i++) { var r = e.getBoundingClientRect().width / (layer.clientWidth * max / 1080); if (!(r > 1)) return; e.style.fontSize = ((parseFloat(e.style.fontSize) || 2.5) / r * .99).toFixed(3) + 'cqw'; } }
  /* a label never sits on the subtitle: it moves up as much as needed */
  function clear() {
    var h = null, low = [], top = layer.getBoundingClientRect().top + layer.clientHeight * .68;
    seen.forEach(function (e, c) { if (c.k === 'voix') h = e.getBoundingClientRect().top; });
    seen.forEach(function (e, c) { if (c.k !== 'etq') return; e.style.marginTop = 0; var r = e.getBoundingClientRect(); if (h != null && r.top > top) low.push([e, r.bottom]); });
    if (h == null || !low.length) return;
    var d = Math.max.apply(null, low.map(function (q) { return q[1]; })) - (h - 4); if (d > 0) low.forEach(function (q) { q[0].style.marginTop = -d + 'px'; });
  }
  function make(c) {
    var e = document.createElement('div'), l; e.className = 'fx ' + c.k;
    if (c.k === 'titre') [[c.s, ''], [c.s2, c.col]].forEach(function (q) { if (!q[0]) return; l = document.createElement('div'); l.textContent = q[0]; l.style.fontSize = cq(84); if (q[1]) l.style.color = q[1]; e.appendChild(l); });
    else { l = document.createElement('span'); l.textContent = c.s; if (c.px) { l.style.fontSize = cq(c.px); l.style.color = c.col; } if (c.k === 'etq') { l.style.background = c.bg; l.style.borderColor = c.bd || 'transparent'; } if (c.k === 'mot') e.style.transform = 'translate(' + (c.al === 'center' ? '-50%' : c.al === 'right' ? '-100%' : '0') + ',-50%)'; e.appendChild(l); }
    layer.appendChild(e);
    if (c.k === 'titre') for (var i = 0; i < e.children.length; i++) fit(e.children[i], 960);
    if (c.k === 'note') fit(e.firstChild, 1010); if (c.k === 'etq') fit(e.firstChild, 940);
    return e;
  }
  function paint() {
    box.classList.toggle('arret', !started || video.paused);
    if (!F || !layer.clientWidth) return; var t = started ? video.currentTime : F.poster;
    seen.forEach(function (e, c) { if (t < c.t0 || t >= c.t1) { e.remove(); seen.delete(c); } });
    F.cues.forEach(function (c) { if (t < c.t0 || t >= c.t1) return; var e = seen.get(c); if (!e) { e = make(c); seen.set(c, e); } if (c.P) { var p = c.P[0]; c.P.forEach(function (q) { if (q[0] <= t) p = q; }); e.style.left = cq(p[1]); e.style.top = cq(p[2]); } });
    clear();
  }
  /* full screen: phones show their own player, so it gets the subtitles as a real text track */
  function full() { if (track) track.mode = document.fullscreenElement === video || video.webkitDisplayingFullscreen ? 'showing' : 'hidden'; }
  function loop() { paint(); if (!video.paused && !video.ended) requestAnimationFrame(loop); }
  video.addEventListener('play', function () { started = true; loop(); });
  ['pause', 'seeked', 'timeupdate', 'loadeddata'].forEach(function (n) { video.addEventListener(n, paint); });
  ['webkitbeginfullscreen', 'webkitendfullscreen'].forEach(function (n) { video.addEventListener(n, function () { setTimeout(full, 50); }); });
  document.addEventListener('fullscreenchange', full); if (window.ResizeObserver) new ResizeObserver(function () { seen.forEach(function (e) { e.remove(); }); seen.clear(); paint(); }).observe(box);
  return { lang: function (l) {
    if (l === lang) return; lang = l;
    fetch('/media/txt/' + name + '-' + l + '.json?v=' + version).then(function (r) { if (!r.ok) throw 0; return r.json(); }).catch(function () { return l === 'en' ? null : fetch('/media/txt/' + name + '-en.json?v=' + version).then(function (r) { return r.json(); }); }).then(function (d) {
      if (!d || l !== lang) return; F = d; seen.forEach(function (e) { e.remove(); }); seen.clear();
      if (track) track.mode = 'disabled';
      if (video.addTextTrack && window.VTTCue) { track = video.addTextTrack('subtitles', l, l); track.mode = 'hidden'; F.cues.forEach(function (c) { if (c.k === 'voix') track.addCue(new VTTCue(c.t0, c.t1, c.s)); }); full(); }
      (document.fonts && document.fonts.load ? Promise.all([document.fonts.load('700 40px Unbounded'), document.fonts.load('700 20px Manrope')]) : Promise.resolve()).then(function () { seen.forEach(function (e) { e.remove(); }); seen.clear(); paint(); });
      paint();
    }).catch(function () { /* the film still plays, without text */ });
  } };
};
