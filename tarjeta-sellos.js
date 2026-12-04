/* Tarjeta de sellos de Ágape Coffee (compartida por index.html y sello.html).
   Uso: AgapeTarjeta.html(tarjeta, { nuevo: true })  → devuelve el HTML de la tarjeta.
   Con nuevo:true anima el último sello (y lanza confeti si la tarjeta se completa). */
(function(){
  var css = `
  .at-card{position:relative; overflow:hidden; border-radius:20px; padding:18px 16px 16px; margin:14px 0; text-align:left;
    background:radial-gradient(120% 90% at 20% 0%, #4a2c1d 0%, #2C1810 62%);
    border:1.5px solid #C99B5C; color:#F7F1E6;
    box-shadow:0 10px 24px rgba(44,24,16,.35), inset 0 0 0 4px rgba(201,155,92,.12);}
  .at-top{display:flex; justify-content:space-between; align-items:baseline; margin-bottom:14px;}
  .at-marca{font-family:'Fraunces',serif; font-weight:700; font-size:18px; color:#C99B5C; letter-spacing:.3px;}
  .at-cuenta{font-size:13px; color:#e7d9bf;}
  .at-cuenta b{font-family:'Fraunces',serif; font-size:24px; color:#F7F1E6;}
  .at-grid{display:grid; grid-template-columns:repeat(5,1fr); gap:10px;}
  .at-slot{position:relative; aspect-ratio:1; border-radius:50%; display:flex; align-items:center; justify-content:center;
    border:2px dashed rgba(201,155,92,.45);}
  .at-num{font-size:12px; font-weight:600; color:rgba(247,241,230,.35);}
  .at-regalo{font-size:20px; opacity:.85;}
  .at-slot.lleno{border:2px solid #C99B5C; transform:rotate(var(--rot));
    background:radial-gradient(circle at 35% 30%, #fff8e8, #F7F1E6 60%, #e4d3b0); box-shadow:0 2px 6px rgba(0,0,0,.35);}
  .at-slot.premio.lleno{background:radial-gradient(circle at 35% 30%, #ffe9b8, #e8c27c 65%, #c99b5c);}
  .at-logo{width:64%; height:64%; background:#3D5A45;
    -webkit-mask:url(/logo-sello.png) center/contain no-repeat; mask:url(/logo-sello.png) center/contain no-repeat;}
  .at-pie{margin-top:14px; font-size:13px; text-align:center; color:#e7d9bf;}
  .at-card.completa .at-pie{color:#ffe3a3; font-weight:700;}
  .at-card.completa::before{content:''; position:absolute; inset:0; pointer-events:none;
    background:linear-gradient(110deg, transparent 30%, rgba(255,235,190,.22) 50%, transparent 70%);
    transform:translateX(-100%); animation:atBrillo 3.2s ease-in-out 1.6s infinite;}

  /* Animación del sello nuevo */
  .at-card.golpe{animation:atGolpe .35s ease-out .62s both;}
  .at-slot.nuevo{animation:atFondo .3s ease-out .55s both;}
  .at-slot.nuevo .at-logo{animation:atSello .9s cubic-bezier(.2,.8,.3,1) .5s both;}
  .at-slot.nuevo::after{content:''; position:absolute; inset:-2px; border-radius:50%; border:3px solid #C99B5C;
    opacity:0; animation:atOnda .9s ease-out .75s both;}
  .at-confeti{position:absolute; inset:0; pointer-events:none; overflow:hidden;}
  .at-confeti span{position:absolute; top:-14px; width:7px; height:12px; opacity:0; animation:atCae 1.9s ease-in both;}

  @keyframes atSello{0%{transform:scale(3) rotate(-30deg); opacity:0} 55%{transform:scale(.86) rotate(4deg); opacity:1}
    75%{transform:scale(1.12) rotate(0)} 100%{transform:scale(1) rotate(0); opacity:1}}
  @keyframes atFondo{0%{background:transparent; box-shadow:none; border-color:rgba(201,155,92,.45)}}
  @keyframes atOnda{0%{transform:scale(1); opacity:.9} 100%{transform:scale(2.3); opacity:0}}
  @keyframes atGolpe{0%,100%{transform:none} 40%{transform:translateY(3px) scale(.99)}}
  @keyframes atBrillo{0%{transform:translateX(-100%)} 55%,100%{transform:translateX(100%)}}
  @keyframes atCae{0%{opacity:1; transform:translateY(0) rotate(0)} 100%{opacity:0; transform:translateY(300px) rotate(560deg)}}
  @media (prefers-reduced-motion: reduce){
    .at-card, .at-card::before, .at-slot, .at-slot::after, .at-logo, .at-confeti span{animation:none !important;}
    .at-confeti{display:none;}
  }`;
  var st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);

  function esc(t){
    return String(t == null ? '' : t).replace(/[&<>"']/g, function(c){
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; });
  }

  function html(t, opts){
    opts = opts || {};
    var req = t.requeridos, n = Math.min(t.sellos, req), completa = t.sellos >= req;
    var slots = '';
    for(var i = 1; i <= req; i++){
      var lleno = i <= n, ultimo = i === req, esNuevo = opts.nuevo && lleno && i === n;
      var rot = ((i * 37) % 17) - 8;                       // giro leve distinto en cada sello
      var cls = 'at-slot' + (lleno ? ' lleno' : '') + (esNuevo ? ' nuevo' : '') + (ultimo ? ' premio' : '');
      var dentro = lleno ? '<span class="at-logo"></span>'
                 : (ultimo ? '<span class="at-regalo">🎁</span>' : '<span class="at-num">' + i + '</span>');
      slots += '<div class="' + cls + '" style="--rot:' + rot + 'deg">' + dentro + '</div>';
    }
    var confeti = '';
    if(opts.nuevo && completa){
      var cols = ['#C99B5C', '#F7F1E6', '#3D5A45', '#ffe3a3', '#A3432F'];
      for(var k = 0; k < 30; k++){
        confeti += '<span style="left:' + Math.round(Math.random() * 100) + '%; background:' + cols[k % cols.length] +
                   '; animation-delay:' + (1.1 + Math.random() * 0.9).toFixed(2) + 's"></span>';
      }
      confeti = '<div class="at-confeti">' + confeti + '</div>';
    }
    return '<div class="at-card' + (completa ? ' completa' : '') + (opts.nuevo ? ' golpe' : '') + '">' +
      '<div class="at-top"><span class="at-marca">Ágape Coffee</span><span class="at-cuenta"><b>' + n + '</b> / ' + req + '</span></div>' +
      '<div class="at-grid">' + slots + '</div>' +
      '<div class="at-pie">' + (completa ? '🎁 ¡Tarjeta completa! ' : 'Premio al completar: ') + esc(t.premio) + '</div>' +
      confeti + '</div>';
  }

  window.AgapeTarjeta = { html: html };
})();
