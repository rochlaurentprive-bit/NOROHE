// « Du téléphone au grand écran » : les deux vidéos jouent ensemble quand la section est visible.
(function(){var s=document.getElementById('duo');if(!s)return;var v=s.querySelectorAll('video'),a=v[0],b=v[1];
if(matchMedia('(prefers-reduced-motion: reduce)').matches){[a,b].forEach(function(x){x.controls=true});return}
function joue(){[a,b].forEach(function(x){var p=x.play();if(p)p.catch(function(){x.controls=true})})}
new IntersectionObserver(function(e){if(e[0].isIntersecting)joue();else{a.pause();b.pause()}},{threshold:.2}).observe(s.querySelector('.ecrans'));
b.addEventListener('timeupdate',function(){if(Math.abs(a.currentTime-b.currentTime)>.25)a.currentTime=b.currentTime});})();
