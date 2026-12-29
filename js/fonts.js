/* fonts.js: the typefaces are asked for by script, so the page does not wait on them to show. Words appear in the
   system's own sans until they arrive. The display faces only ever set one word, so only its letters (and the few it is measured by) are fetched.
   FONTS_CSS resolves once the lists of typefaces are known (or are not coming). */
(function () {
  function sheet(href) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; var p = new Promise(function (res) { l.onload = res; l.onerror = res; setTimeout(res, 5000); }); document.head.appendChild(l); return p; }
  var G = 'https://fonts.googleapis.com/css2?family=';
  window.FONTS_CSS = Promise.all([
    sheet(G + 'Libre+Franklin:wght@400;500;600;700;800;900&display=swap'),
    sheet(G + 'Kantumruy+Pro:wght@400;500;600;700&display=swap'),
    sheet(G + 'Abril+Fatface&family=Cinzel:wght@900&family=UnifrakturCook:wght@700&family=Bowlby+One&family=Titan+One&family=Fredoka:wght@700&family=Rubik:wght@900&family=Ultra&family=Sancreek&family=Limelight&family=Archivo+Black&display=swap&text=anythigANYTHIGxdlpDH')
  ]);
})();
