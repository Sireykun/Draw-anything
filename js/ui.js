/* tools.js
   The instruments, modeled as objects: a hexagonal pencil with lacquer, wood and lead, a drawing pencil,
   chalk and colored pencils, a charcoal stick, a fineliner, a kneaded eraser, and for writing a broad pen,
   two pencils taped side by side and a ruler.
   Each is rendered once to a sprite with its tip at a known point, then laid on the page at the stroke.
   Exposes window.TOOLS.
*/
(function (G) {
  'use strict';
  var R = 3;                       /* sprite px per design px */
  var cache = {};
  function mix(c, t, f) { return [Math.round(c[0] + (t[0] - c[0]) * f), Math.round(c[1] + (t[1] - c[1]) * f), Math.round(c[2] + (t[2] - c[2]) * f)]; }
  function css(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a == null ? 1 : a) + ')'; }
  function lit(c, f) { return css(f >= 0 ? mix(c, [255, 255, 255], f) : mix(c, [0, 0, 0], -f)); }
  function rnd(seed) { var a = seed; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /* a rounded cylinder's light across its width: x from -1 to 1 */
  function barrel(ctx, c, x0, x1) {
    var g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, lit(c, -0.42)); g.addColorStop(0.12, lit(c, -0.1)); g.addColorStop(0.3, lit(c, 0.42));
    g.addColorStop(0.42, lit(c, 0.12)); g.addColorStop(0.7, lit(c, -0.16)); g.addColorStop(1, lit(c, -0.52));
    return g;
  }
  function wood(ctx, hw, y0, y1, tipHw, seed) {
    /* the sharpened cone, y0 (wide, far from tip) to y1 (narrow) */
    var w = [226, 194, 150], g = ctx.createLinearGradient(-hw, 0, hw, 0), r = rnd(seed), i;
    g.addColorStop(0, lit(w, -0.3)); g.addColorStop(0.28, lit(w, 0.22)); g.addColorStop(0.6, lit(w, -0.04)); g.addColorStop(1, lit(w, -0.4));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-hw, y0); ctx.lineTo(hw, y0); ctx.lineTo(tipHw, y1); ctx.lineTo(-tipHw, y1); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.clip(); ctx.lineWidth = 0.22;
    for (i = 0; i < 22; i++) {
      var x = (r() * 2 - 1) * hw, k = tipHw / hw;
      ctx.strokeStyle = r() < 0.5 ? 'rgba(120,84,48,' + (0.1 + r() * 0.16) + ')' : 'rgba(255,240,214,' + (0.1 + r() * 0.14) + ')';
      ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x * k, y1); ctx.stroke();
    }
    ctx.restore();
  }
  function lead(ctx, c, hw, y0, blunt) {
    /* from y0 (where it leaves the wood, half-width hw) to the point at 0 */
    var g = ctx.createLinearGradient(-hw, 0, hw, 0);
    g.addColorStop(0, lit(c, -0.35)); g.addColorStop(0.3, lit(c, 0.34)); g.addColorStop(0.55, lit(c, 0)); g.addColorStop(1, lit(c, -0.45));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-hw, y0); ctx.lineTo(hw, y0);
    ctx.lineTo(blunt, -blunt * 1.2); ctx.quadraticCurveTo(0, 0.4, -blunt, -blunt * 1.2); ctx.closePath(); ctx.fill();
  }

  /* a six-sided pencil: three faces show */
  function hexPencil(ctx, o) {
    var hw = 7.4, c = o.body, top = -o.len, y0 = -34, f = hw / 2, i;
    wood(ctx, hw, y0 - 4, -9.5, 2.1, o.seed || 3);
    lead(ctx, o.lead, 2.1, -9.5, 0.55);
    var faces = [[-hw, -f, -0.2, 0.02], [-f, f, 0.3, 0.06], [f, hw, -0.3, -0.46]];
    for (i = 0; i < 3; i++) {
      var a = faces[i][0], b = faces[i][1], g = ctx.createLinearGradient(a, 0, b, 0);
      g.addColorStop(0, lit(c, faces[i][2])); g.addColorStop(1, lit(c, faces[i][3]));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(a, top); ctx.lineTo(b, top); ctx.lineTo(b, y0);
      ctx.quadraticCurveTo((a + b) / 2, y0 + (i === 1 ? 7 : 4.5), a, y0); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = lit(c, -0.5); ctx.lineWidth = 0.3;
    ctx.beginPath(); ctx.moveTo(-f, top); ctx.lineTo(-f, y0); ctx.moveTo(f, top); ctx.lineTo(f, y0); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(-f + 1.3, top + 3); ctx.lineTo(-f + 1.3, y0 + 3); ctx.stroke();
    /* foil stamp */
    ctx.save(); ctx.translate(0.2, -o.len * 0.64); ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = o.foil || 'rgba(70,52,10,0.72)'; ctx.font = '700 5px "Libre Franklin", Arial, sans-serif'; ctx.textBaseline = 'middle';
    ctx.fillText(o.mark || 'HB', 0, 0);
    ctx.font = '600 3.4px "Libre Franklin", Arial, sans-serif'; ctx.fillText('DRAW ANYTHING', 16, 0.2);
    ctx.restore();
    if (o.ferrule) {
      var fy = top - 19, m = [176, 172, 160], gm = barrel(ctx, m, -hw - 0.3, hw + 0.3);
      ctx.fillStyle = gm; ctx.fillRect(-hw - 0.3, fy, hw * 2 + 0.6, 19.5);
      ctx.strokeStyle = 'rgba(40,40,40,0.35)'; ctx.lineWidth = 0.4;
      for (i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-hw - 0.3, fy + 3 + i * 4.4); ctx.lineTo(hw + 0.3, fy + 3 + i * 4.4); ctx.stroke(); }
      var e = [232, 228, 218]; ctx.fillStyle = barrel(ctx, e, -hw + 0.4, hw - 0.4);
      ctx.beginPath(); ctx.moveTo(-hw + 0.4, fy); ctx.lineTo(-hw + 0.4, fy - 11); ctx.quadraticCurveTo(-hw + 0.4, fy - 15.5, 0, fy - 15.5); ctx.quadraticCurveTo(hw - 0.4, fy - 15.5, hw - 0.4, fy - 11); ctx.lineTo(hw - 0.4, fy); ctx.closePath(); ctx.fill();
    } else {
      /* a dipped end */
      var d = o.dip || [240, 238, 230];
      for (i = 0; i < 3; i++) { ctx.fillStyle = lit(d, faces[i][2] * 0.6); ctx.fillRect(faces[i][0], top - 0.5, faces[i][1] - faces[i][0], 17); }
      ctx.fillStyle = lit(d, -0.2); ctx.beginPath(); ctx.ellipse(0, top - 0.5, hw, 1.6, 0, 0, 6.3); ctx.fill();
    }
  }
  /* a round pencil: colored, chalk */
  function roundPencil(ctx, o) {
    var hw = 6.8, top = -o.len;
    wood(ctx, hw, -32, -10.5, 2.7, o.seed || 5);
    lead(ctx, o.lead, 2.7, -10.5, 0.8);
    ctx.fillStyle = barrel(ctx, o.body, -hw, hw);
    ctx.beginPath(); ctx.moveTo(-hw, top); ctx.lineTo(hw, top); ctx.lineTo(hw, -32);
    ctx.quadraticCurveTo(hw * 0.5, -27, 0, -32); ctx.quadraticCurveTo(-hw * 0.5, -27, -hw, -32); ctx.closePath(); ctx.fill();
    ctx.fillStyle = barrel(ctx, o.band || mix(o.body, [255, 255, 255], 0.75), -hw, hw); ctx.fillRect(-hw, top + 12, hw * 2, 5);
    ctx.fillStyle = lit(o.body, -0.35); ctx.beginPath(); ctx.ellipse(0, top, hw, 1.5, 0, 0, 6.3); ctx.fill();
    ctx.save(); ctx.translate(0.2, -o.len * 0.62); ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = o.foil || 'rgba(255,255,255,0.7)'; ctx.font = '700 4.6px "Libre Franklin", Arial, sans-serif'; ctx.textBaseline = 'middle'; ctx.fillText(o.mark || '', 0, 0); ctx.restore();
  }
  function charcoal(ctx) {
    var hw = 5.6, top = -150, r = rnd(11), c = [44, 44, 48], i;
    ctx.fillStyle = barrel(ctx, c, -hw, hw);
    ctx.beginPath(); ctx.moveTo(-hw, top);
    for (i = top; i <= -3; i += 6) ctx.lineTo(-hw + (r() - 0.5) * 0.9, i);
    ctx.lineTo(-hw * 0.2, -0.4); ctx.lineTo(hw * 0.55, -5);
    for (i = -9; i >= top; i -= 6) ctx.lineTo(hw + (r() - 0.5) * 0.9, i);
    ctx.closePath(); ctx.fill();
    ctx.save(); ctx.clip();
    for (i = 0; i < 260; i++) { ctx.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.22)' : 'rgba(150,150,160,0.13)'; ctx.fillRect((r() * 2 - 1) * hw, top + r() * 150, 0.5 + r() * 1.4, 0.4 + r() * 3); }
    ctx.restore();
    ctx.fillStyle = lit(c, -0.3); ctx.beginPath(); ctx.ellipse(0.2, top, hw, 1.3, 0, 0, 6.3); ctx.fill();
  }
  function pen(ctx, o) {
    var hw = 5.4, top = -300, b = [34, 35, 40], m = [198, 200, 206], i, inkc = (o && o.rgb) || null;
    ctx.fillStyle = barrel(ctx, m, -0.75, 0.75); ctx.fillRect(-0.62, -8, 1.24, 8);
    ctx.fillStyle = barrel(ctx, m, -3.4, 3.4);
    ctx.beginPath(); ctx.moveTo(-0.9, -7.5); ctx.lineTo(0.9, -7.5); ctx.lineTo(3.4, -29); ctx.lineTo(-3.4, -29); ctx.closePath(); ctx.fill();
    ctx.fillStyle = barrel(ctx, b, -hw, hw);
    ctx.beginPath(); ctx.moveTo(-3.4, -29); ctx.lineTo(3.4, -29); ctx.lineTo(hw, -44); ctx.lineTo(hw, top + 5); ctx.quadraticCurveTo(hw, top, hw - 3, top); ctx.lineTo(-hw + 3, top); ctx.quadraticCurveTo(-hw, top, -hw, top + 5); ctx.lineTo(-hw, -44); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 0.35;
    for (i = 0; i < 9; i++) { ctx.beginPath(); ctx.moveTo(-hw, -50 - i * 4); ctx.lineTo(hw, -50 - i * 4); ctx.stroke(); }
    ctx.fillStyle = barrel(ctx, inkc || [228, 228, 226], -hw, hw); ctx.fillRect(-hw, -128, hw * 2, inkc ? 9 : 3.2);
    if (inkc) { ctx.fillStyle = barrel(ctx, inkc, -hw, hw); ctx.fillRect(-hw, top + 6, hw * 2, 30); }   /* the cap end and a band take the color of the ink */
    ctx.save(); ctx.translate(0.2, -150); ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = 'rgba(235,235,235,0.82)'; ctx.font = '700 5px "Libre Franklin", Arial, sans-serif'; ctx.textBaseline = 'middle'; ctx.fillText('FINELINER 0.3', 0, 0); ctx.restore();
  }
  function eraser(ctx) {
    var r = rnd(4), c = [142, 146, 156], i, g = ctx.createRadialGradient(-7, -24, 2, 0, -15, 30);
    g.addColorStop(0, lit(c, 0.3)); g.addColorStop(0.6, lit(c, -0.04)); g.addColorStop(1, lit(c, -0.4));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-3, 0);
    ctx.bezierCurveTo(-21, -1, -27, -15, -19, -27); ctx.bezierCurveTo(-13, -36, 7, -37, 17, -30); ctx.bezierCurveTo(28, -22, 24, -5, 11, -1); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.clip(); ctx.lineWidth = 0.6;
    for (i = 0; i < 7; i++) { ctx.strokeStyle = 'rgba(40,44,54,' + (0.1 + r() * 0.14) + ')'; ctx.beginPath(); var x = -18 + r() * 34, y = -30 + r() * 24; ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 4 + r() * 6, y + r() * 6 - 3, x + 9 + r() * 8, y + r() * 5); ctx.stroke(); }
    ctx.restore();
  }

  /* A broad pen: a steel nib cut square across, as wide as the stroke it writes, in a wooden holder. Its edge lies along x
     with the middle of it at the point, so turned to the angle it is held at, the edge lies where the stroke is thick. */
  function nib(ctx, o) {
    var w = 6.5, st = [188, 190, 197], ink = (o && o.rgb) || [22, 23, 28], wd = [66, 46, 36], br = [198, 168, 92], top = -292, g, i, r = rnd(9);
    /* the holder: it swells where the fingers hold it and tapers to its end */
    ctx.fillStyle = barrel(ctx, wd, -6.5, 6.5);
    ctx.beginPath(); ctx.moveTo(-5, -58); ctx.bezierCurveTo(-6.7, -78, -6.5, -108, -5.3, -150); ctx.lineTo(-2.5, top + 5); ctx.quadraticCurveTo(-2.3, top, 0, top); ctx.quadraticCurveTo(2.3, top, 2.5, top + 5); ctx.lineTo(5.3, -150); ctx.bezierCurveTo(6.5, -108, 6.7, -78, 5, -58); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.clip(); ctx.lineWidth = 0.25;
    for (i = 0; i < 16; i++) { var gx = (r() * 2 - 1) * 6; ctx.strokeStyle = r() < 0.5 ? 'rgba(20,10,6,' + (0.1 + r() * 0.14) + ')' : 'rgba(226,170,120,' + (0.06 + r() * 0.1) + ')'; ctx.beginPath(); ctx.moveTo(gx, -58); ctx.lineTo(gx * 0.42, top); ctx.stroke(); }
    ctx.restore();
    /* the ferrule that grips the nib */
    ctx.fillStyle = barrel(ctx, br, -5.4, 5.4); ctx.fillRect(-5.3, -63, 10.6, 17.5);
    ctx.strokeStyle = 'rgba(70,50,12,0.45)'; ctx.lineWidth = 0.4;
    ctx.beginPath(); ctx.moveTo(-5.3, -60); ctx.lineTo(5.3, -60); ctx.moveTo(-5.3, -48.5); ctx.lineTo(5.3, -48.5); ctx.stroke();
    /* the nib: shoulders, then straight sides down to the edge */
    ctx.fillStyle = barrel(ctx, st, -7.6, 7.6);
    ctx.beginPath(); ctx.moveTo(-w, 0); ctx.lineTo(w, 0); ctx.lineTo(7.1, -15); ctx.bezierCurveTo(7.4, -29, 4.9, -35, 4.5, -46); ctx.lineTo(-4.5, -46); ctx.bezierCurveTo(-4.9, -35, -7.4, -29, -7.1, -15); ctx.closePath(); ctx.fill();
    /* wet with ink toward the edge */
    g = ctx.createLinearGradient(0, 0, 0, -17); g.addColorStop(0, css(ink, 0.97)); g.addColorStop(0.5, css(ink, 0.82)); g.addColorStop(1, css(ink, 0));
    ctx.save(); ctx.clip(); ctx.fillStyle = g; ctx.fillRect(-8, -17, 16, 17.5);
    ctx.strokeStyle = 'rgba(255,255,255,0.34)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(-3.4, -16); ctx.lineTo(-3.1, -43); ctx.stroke();
    ctx.restore();
    /* the slit, and the hole it ends in */
    ctx.strokeStyle = 'rgba(14,15,20,0.9)'; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -26); ctx.stroke();
    ctx.fillStyle = 'rgba(14,15,20,0.92)'; ctx.beginPath(); ctx.arc(0, -27.4, 1.5, 0, 6.3); ctx.fill();
    ctx.strokeStyle = 'rgba(40,42,50,0.45)'; ctx.lineWidth = 0.35; ctx.beginPath(); ctx.moveTo(-w, 0); ctx.lineTo(-7.1, -15); ctx.moveTo(w, 0); ctx.lineTo(7.1, -15); ctx.stroke();
  }
  /* Two pencils taped side by side, their points level: between them they write the two edges of a broad pen's stroke.
     The point of the instrument is midway between the two leads, which lie along x. */
  function twin(ctx) {
    var d = 7.4, g, t = [228, 214, 172], r = rnd(21), i;
    [-d, d].forEach(function (x, j) { ctx.save(); ctx.translate(x, 0); hexPencil(ctx, { len: 296, body: j ? [214, 160, 34] : [208, 152, 30], lead: [62, 63, 70], mark: 'HB', seed: 3 + j * 5 }); ctx.restore(); });
    /* two turns of masking tape, pulled tight: it dips where the pencils meet */
    [-96, -214].forEach(function (y) {
      g = ctx.createLinearGradient(-15, 0, 15, 0);
      g.addColorStop(0, lit(t, -0.3)); g.addColorStop(0.16, lit(t, 0.12)); g.addColorStop(0.44, lit(t, -0.08)); g.addColorStop(0.5, lit(t, -0.3)); g.addColorStop(0.58, lit(t, 0.1)); g.addColorStop(0.84, lit(t, -0.1)); g.addColorStop(1, lit(t, -0.36));
      ctx.fillStyle = g; ctx.globalAlpha = 0.95; ctx.beginPath(); ctx.moveTo(-15, y); ctx.lineTo(15, y + 0.8); ctx.lineTo(15, y - 22); ctx.lineTo(-15, y - 23); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
      ctx.save(); ctx.clip(); ctx.lineWidth = 0.3;
      for (i = 0; i < 9; i++) { ctx.strokeStyle = 'rgba(120,96,48,' + (0.1 + r() * 0.16) + ')'; var yy = y - 2 - r() * 19; ctx.beginPath(); ctx.moveTo(-15, yy); ctx.lineTo(15, yy + (r() - 0.5) * 1.6); ctx.stroke(); }
      /* where the end of the tape lies over itself */
      ctx.strokeStyle = 'rgba(96,76,36,0.5)'; ctx.lineWidth = 0.45; ctx.beginPath(); ctx.moveTo(8.6, y + 1); ctx.lineTo(9.4, y - 23); ctx.stroke();
      ctx.restore();
    });
  }
  /* a wooden ruler, its marks along one edge */
  function ruler(ctx) {
    var hw = 13, top = -326, c = [224, 192, 138], r = rnd(13), i, y, l, g = ctx.createLinearGradient(-hw, 0, hw, 0);
    g.addColorStop(0, lit(c, 0.24)); g.addColorStop(0.16, lit(c, 0.2)); g.addColorStop(0.2, lit(c, 0.02)); g.addColorStop(1, lit(c, -0.14));
    ctx.fillStyle = g; ctx.fillRect(-hw, top, hw * 2, -top);
    ctx.save(); ctx.beginPath(); ctx.rect(-hw, top, hw * 2, -top); ctx.clip(); ctx.lineWidth = 0.3;
    for (i = 0; i < 18; i++) { var gx = -hw + 5 + r() * (hw * 2 - 5); ctx.strokeStyle = r() < 0.5 ? 'rgba(120,84,40,' + (0.08 + r() * 0.12) + ')' : 'rgba(255,238,206,' + (0.1 + r() * 0.12) + ')'; ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx + (r() - 0.5) * 2, top); ctx.stroke(); }
    ctx.restore();
    ctx.strokeStyle = 'rgba(44,32,14,0.8)'; ctx.lineWidth = 0.36;
    for (i = 0; i * 3.2 < 318; i++) { y = -4 - i * 3.2; l = i % 10 === 0 ? 8.4 : i % 5 === 0 ? 6 : 3.8; ctx.beginPath(); ctx.moveTo(-hw, y); ctx.lineTo(-hw + l, y); ctx.stroke(); }
    ctx.fillStyle = 'rgba(44,32,14,0.82)'; ctx.font = '600 5.4px "Libre Franklin", Arial, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    for (i = 1; i * 32 < 318; i++) { ctx.save(); ctx.translate(-hw + 12.4, -4 - i * 32); ctx.rotate(-Math.PI / 2); ctx.fillText(String(i), 0, 0); ctx.restore(); }
    ctx.strokeStyle = lit(c, -0.5); ctx.lineWidth = 0.4; ctx.strokeRect(-hw, top, hw * 2, -top);
  }

  var SPEC = {
    hb: { name: 'HB pencil', len: 380, draw: function (c) { hexPencil(c, { len: 372, body: [214, 160, 34], lead: [62, 63, 70], mark: 'HB', ferrule: 1 }); }, hw: 9, top: 410 },
    b4: { name: '4B pencil', len: 380, draw: function (c) { hexPencil(c, { len: 384, body: [38, 40, 46], lead: [40, 41, 46], mark: '4B', foil: 'rgba(222,196,120,0.86)', dip: [226, 222, 212] }); }, hw: 9, top: 392 },
    h2: { name: '2H pencil', len: 380, draw: function (c) { hexPencil(c, { len: 384, body: [72, 100, 96], lead: [84, 86, 92], mark: '2H', foil: 'rgba(232,226,206,0.86)', dip: [226, 222, 212] }); }, hw: 9, top: 392 },
    guide: { name: 'Red chalk pencil', draw: function (c, o) { roundPencil(c, { len: 384, body: [203, 178, 142], lead: (o && o.rgb) || [158, 60, 38], band: (o && o.rgb) || [158, 60, 38], mark: 'SANGUINE', foil: 'rgba(90,52,30,0.75)' }); }, hw: 8, top: 388 },
    white: { name: 'White chalk pencil', draw: function (c) { roundPencil(c, { len: 384, body: [236, 234, 226], lead: [250, 250, 246], band: [120, 124, 132], mark: 'WHITE', foil: 'rgba(90,92,100,0.8)' }); }, hw: 8, top: 388 },
    color: { name: 'Colored pencil', draw: function (c, o) { var rgb = (o && o.rgb) || [40, 62, 110]; roundPencil(c, { len: 384, body: rgb, lead: rgb, mark: 'COLOR', band: [236, 234, 226] }); }, hw: 8, top: 388 },
    charcoal: { name: 'Charcoal stick', draw: charcoal, hw: 8, top: 154 },
    pen: { name: 'Fineliner', draw: function (c, o) { pen(c, o); }, hw: 7, top: 304 },
    eraser: { name: 'Kneaded eraser', draw: eraser, hw: 30, top: 40, flat: 1 },
    /* nibW: how far apart the two ends of its edge are, in the same px as the rest of it */
    nib: { name: 'Broad pen', draw: function (c, o) { nib(c, o); }, hw: 10, top: 296, nibW: 13 },
    twin: { name: 'Two pencils', draw: twin, hw: 18, top: 316, nibW: 14.8 },
    ruler: { name: 'Ruler', draw: ruler, hw: 15, top: 330 }
  };

  function get(kind, opts) {
    var sp = SPEC[kind] || SPEC.hb, key = kind + '|' + (opts && opts.rgb ? opts.rgb.join(',') : '');
    if (cache[key]) return cache[key];
    var pad = 6, w = Math.ceil((sp.hw * 2 + pad * 2) * R), h = Math.ceil((sp.top + pad * 2) * R);
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var cx = cv.getContext('2d'); cx.setTransform(R, 0, 0, R, (sp.hw + pad) * R, (sp.top + pad) * R);
    sp.draw(cx, opts);
    /* its shadow, as a soft dark copy */
    var sh = document.createElement('canvas'), m = 14 * R; sh.width = w + m * 2; sh.height = h + m * 2;
    var sx = sh.getContext('2d'); sx.shadowColor = 'rgba(12,16,24,0.5)'; sx.shadowBlur = 5 * R; sx.shadowOffsetX = sh.width * 2; sx.drawImage(cv, m - sh.width * 2, m);
    return (cache[key] = { kind: kind, name: sp.name, cv: cv, sh: sh, m: m, tx: (sp.hw + pad) * R, ty: (sp.top + pad) * R, len: sp.top, flat: sp.flat, nibW: sp.nibW || 0, R: R });
  }
  /* lay an instrument with its tip at x,y (canvas units), leaning by angle (radians, 0 = upright), at scale px per design px. lift 0..1 raises it off the page. */
  function place(ctx, sp, x, y, angle, scale, lift) {
    var k = scale / sp.R; lift = lift || 0;
    ctx.save(); ctx.translate(x + (4 + lift * 16) * scale * 0.5, y + (3 + lift * 14) * scale * 0.5); ctx.rotate(angle + (sp.flat ? 0 : 0.085 + lift * 0.05)); ctx.scale(k, k);
    ctx.globalAlpha = 0.62 - lift * 0.25; ctx.drawImage(sp.sh, -sp.tx - sp.m, -sp.ty - sp.m); ctx.restore();
    ctx.save(); ctx.translate(x, y - lift * 7 * scale); ctx.rotate(angle); ctx.scale(k, k); ctx.drawImage(sp.cv, -sp.tx, -sp.ty); ctx.restore();
  }
  G.TOOLS = { get: get, place: place, SPEC: SPEC };
})(window);
/* kit.js
   The drawn interface: every frame, rule, icon and heading is laid down with the pencil engine.
   Also the player that draws a great many strokes over time, the queue that keeps slow drawing
   from holding up the page, and the worker that does the planning.
   Needs pencil.js, plan.js, letters.js, jobs.js. Exposes window.KIT.
*/
(function (G) {
  'use strict';
  var P = G.PENCIL, S = 2;   /* every canvas is drawn at two device pixels per css pixel: thin pencil lines break up at 1x, so plain screens get them supersampled */
  var reduce = !!(G.matchMedia && G.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var now = function () { return G.performance && performance.now ? performance.now() : Date.now(); };

  function el(tag, attrs, kids) {
    var e = document.createElement(tag), k;
    for (k in attrs || {}) {
      if (attrs[k] == null || attrs[k] === false) continue;
      if (k === 'class') e.className = attrs[k];
      else if (k === 'text') e.textContent = attrs[k];
      else if (k === 'html') e.innerHTML = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    }
    (Array.isArray(kids) ? kids : kids == null ? [] : [kids]).forEach(function (c) { if (c != null && c !== false) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function cv(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * S)); c.height = Math.max(1, Math.round(h * S)); c.style.width = w + 'px'; c.style.height = h + 'px'; return c; }
  function cx(c) { return c.getContext('2d', P.ctxOpt); }
  function flat(pts) { var a = new Float32Array(pts.length * 3), i; for (i = 0; i < pts.length; i++) { a[i * 3] = pts[i].x; a[i * 3 + 1] = pts[i].y; a[i * 3 + 2] = pts[i].p; } return a; }
  function slen(a) { var L = 0, i; for (i = 3; i < a.length; i += 3) L += Math.hypot(a[i] - a[i - 3], a[i + 1] - a[i - 2]); return L; }

  /* ---------- drawing that can wait ----------
     The words on a page are shown first. Everything drawn in pencil is queued and done a few
     milliseconds at a time between frames, so nothing the person can read or press waits for it. */
  var queue = [], qraf = 0;
  function pump() {
    qraf = 0; var t0 = now(), f;
    while (queue.length && now() - t0 < 10) { f = queue.shift(); try { f(); } catch (e) {} }
    if (queue.length) qraf = requestAnimationFrame(pump);
  }
  /* first: ahead of what is already waiting */
  function defer(fn, first) { if (first) queue.unshift(fn); else queue.push(fn); if (!qraf) qraf = requestAnimationFrame(pump); }

  /* ---------- the worker ---------- */
  var worker = null, wfail = false, wid = 0, waiting = {}, wdog = 0;
  function here(msg) { return new Promise(function (res, rej) { setTimeout(function () { try { res(G.JOBS[msg.op](msg).out); } catch (e) { rej(e); } }, 0); }); }
  function fail() {
    if (wfail) return; wfail = true; clearTimeout(wdog);
    try { if (worker) worker.terminate(); } catch (e) {} worker = null;
    var all = waiting; waiting = {}; Object.keys(all).forEach(function (k) { here(all[k].msg).then(all[k].res, all[k].rej); });
  }
  function start() {
    if (worker || wfail) return;
    try {
      worker = new Worker('js/worker.js');
      worker.onmessage = function (e) { var m = e.data || {}, w = waiting[m.id]; clearTimeout(wdog); if (!w) return; delete waiting[m.id]; if (m.err) w.rej(new Error(m.err)); else w.res(m.out); };
      worker.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); fail(); };
      wdog = setTimeout(fail, 7000);   /* a worker that never answers its first message is not coming */
      worker.postMessage({ op: 'ping', id: 0 });
    } catch (e) { wfail = true; worker = null; }
  }
  /* work({ op, ... }): resolves with what the job made. Inputs are copied, so a job can be run again here if the worker dies. */
  function work(msg) {
    start();
    if (!worker) return here(msg);
    return new Promise(function (res, rej) { msg.id = ++wid; waiting[msg.id] = { res: res, rej: rej, msg: msg }; try { worker.postMessage(msg); } catch (e) { delete waiting[msg.id]; here(msg).then(res, rej); } });
  }

  /* ---------- a pen that records hand-drawn strokes ---------- */
  /* Every stroke wanders by its own amount at its own place along three shared runs of noise, so none has to be made per stroke. */
  var NZ = null;
  function nz() { return NZ || (NZ = [P.noise1(31), P.noise1(132), P.noise1(242)]); }
  function Pen(seed) { this.out = []; this.seed = (seed || 1) * 17; this.r = P.rng(seed || 1); }
  Pen.prototype.push = function (ideal, tool, o) {
    o = o || {};
    this.out.push({ t: tool, layer: o.layer == null ? 1 : o.layer, pts: flat(P.human(ideal, { press: Math.min(1, (o.press == null ? 0.62 : o.press) * (this.gain || 1)), wobble: o.wobble == null ? 0.5 : o.wobble, taper: o.taper || 6, bow: o.bow || 0, seed: this.seed++, step: o.step || 2.5, noise: o.noise || nz() })) });
  };
  Pen.prototype.line = function (x1, y1, x2, y2, tool, o) {
    o = o || {};
    var L = Math.hypot(x2 - x1, y2 - y1) || 1, ov = o.over == null ? 2.5 : o.over, ux = (x2 - x1) / L, uy = (y2 - y1) / L;
    o.bow = (this.r() - 0.5) * L * 0.014;
    this.push(P.line(x1 - ux * ov, y1 - uy * ov, x2 + ux * ov, y2 + uy * ov), tool, o);
  };
  Pen.prototype.poly = function (pts, tool, o) { o = o || {}; var n = pts.length, i, m = o.close ? n : n - 1; for (i = 0; i < m; i++) this.line(pts[i][0], pts[i][1], pts[(i + 1) % n][0], pts[(i + 1) % n][1], tool, o); };
  Pen.prototype.rect = function (x, y, w, h, tool, o) {
    this.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], tool, Object.assign({ close: 1 }, o));
    if (o && o.twice) { var j = this.r, d = 1.3; this.poly([[x + d * j(), y - d * j()], [x + w + d * j(), y + d * j()], [x + w - d * j(), y + h + d * j()], [x - d * j(), y + h - d * j()]], tool, Object.assign({ close: 1 }, o, { press: (o.press || 0.6) * 0.6 })); }
  };
  Pen.prototype.curve = function (pts, tool, o) { this.push(P.spline(pts.map(function (p) { return { x: p[0], y: p[1] }; }), !!(o && o.close), 8), tool, o); };
  Pen.prototype.arc = function (x, y, rx, ry, a0, a1, tool, o) { this.push(P.arc(x, y, rx, ry, a0, a1), tool, Object.assign({ wobble: 0.35 }, o)); };
  Pen.prototype.hatch = function (b, deg, gap, tool, o, inside) {
    var me = this; o = o || {};
    P.hatch(b, deg * Math.PI / 180, gap, inside || null, { seed: this.seed++ }).forEach(function (sg) { me.push(sg, tool, { press: o.press == null ? 0.5 : o.press, wobble: o.wobble == null ? 0.45 : o.wobble, taper: o.taper || 4, layer: o.layer }); });
  };

  /* draw strokes at once and let go of the working memory. k = css px per unit */
  function lay(c2, strokes, k, tip) {
    k = k || 1;
    var sf = P.surface(c2, S * k, S, S * (tip || Math.pow(k, 0.6))), i;
    for (i = 0; i < strokes.length; i++) sf.stroke(strokes[i].pts, strokes[i].t, i + 1);
    sf.flush(); P.release(c2);
  }

  /* ---------- paper ---------- */
  var tiles = {}, urls = {};
  function tile(rgb) { var k = rgb.join(','); return tiles[k] || (tiles[k] = P.paperTile(512, 4, rgb)); }
  function paperURL(rgb) { var k = rgb.join(','); if (!urls[k]) { try { urls[k] = tile(rgb).toDataURL('image/png'); } catch (e) { urls[k] = ''; } } return urls[k]; }
  function fillPaper(c2, rgb, w, h) { c2.fillStyle = c2.createPattern(tile(rgb), 'repeat'); c2.fillRect(0, 0, w, h); }

  /* ---------- lettering left as bare paper ----------
     What is to stay paper (letters, an arrow, the place of a small picture) is painted into a field that knows, at every
     point, how far the nearest kept shape is. A sharp pencil then goes round each shape just outside it, and the tone is
     hatched in strokes that stop where they meet a shape. Nothing is laid over the letters: they are what is left. */
  var MQ = 3, PROBE = null;
  function probe() { return PROBE || (PROBE = document.createElement('canvas').getContext('2d')); }
  /* distance carried across one box of the field (x1 and y1 are not part of it), there and back. k: the size of one px */
  function sweep(d, w, x0, y0, x1, y1, k) {
    var x, y, i, v, D = 1.4142 * k;
    for (y = y0; y < y1; y++) for (x = x0, i = y * w + x0; x < x1; x++, i++) {
      v = d[i];
      if (x > x0 && d[i - 1] + k < v) v = d[i - 1] + k;
      if (y > y0) { if (d[i - w] + k < v) v = d[i - w] + k; if (x > x0 && d[i - w - 1] + D < v) v = d[i - w - 1] + D; if (x < x1 - 1 && d[i - w + 1] + D < v) v = d[i - w + 1] + D; }
      d[i] = v;
    }
    for (y = y1 - 1; y >= y0; y--) for (x = x1 - 1, i = y * w + x1 - 1; x >= x0; x--, i--) {
      v = d[i];
      if (x < x1 - 1 && d[i + 1] + k < v) v = d[i + 1] + k;
      if (y < y1 - 1) { if (d[i + w] + k < v) v = d[i + w] + k; if (x < x1 - 1 && d[i + w + 1] + D < v) v = d[i + w + 1] + D; if (x > x0 && d[i + w - 1] + D < v) v = d[i + w - 1] + D; }
      d[i] = v;
    }
  }
  /* the field: px from the nearest kept shape, negative inside one. The soft edge of what was painted places the boundary
     within a pixel; the distance is carried outward from there. boxes: where the shapes lie, in css px. The field is only
     worked out near them (FAR px round each), which is all the pencil asks about; everywhere else counts as far from any shape. */
  var FAR = 7.5;
  function field(w, h, paint, boxes) {
    var c = document.createElement('canvas'), W = Math.max(4, Math.ceil(w * MQ)), H = Math.max(4, Math.ceil(h * MQ)), x = c.getContext('2d', { willReadFrequently: true }), n = W * H, q, g, t, a, again = true;
    c.width = W; c.height = H; x.scale(MQ, MQ); x.fillStyle = x.strokeStyle = '#000'; x.lineCap = x.lineJoin = 'round'; paint(x);
    var sd = new Float32Array(n).fill(1e6), any = false, k = 1 / MQ, regs = [];
    if (!boxes) regs = [[0, 0, W, H]];
    else {
      boxes.forEach(function (b) { var r = [Math.max(0, Math.floor((b.x - FAR) * MQ)), Math.max(0, Math.floor((b.y - FAR) * MQ)), Math.min(W, Math.ceil((b.x + b.w + FAR) * MQ)), Math.min(H, Math.ceil((b.y + b.h + FAR) * MQ))]; if (r[2] > r[0] && r[3] > r[1]) regs.push(r); });
      /* boxes that overlap become one */
      while (again) {
        again = false;
        for (q = 0; q < regs.length && !again; q++) for (t = q + 1; t < regs.length; t++) {
          g = regs[q]; a = regs[t];
          if (g[0] < a[2] && a[0] < g[2] && g[1] < a[3] && a[1] < g[3]) { regs[q] = [Math.min(g[0], a[0]), Math.min(g[1], a[1]), Math.max(g[2], a[2]), Math.max(g[3], a[3])]; regs.splice(t, 1); again = true; break; }
        }
      }
    }
    /* how deep inside a shape a point lies is never asked, so every px wholly inside counts as half a px in */
    for (q = 0; q < regs.length; q++) {
      g = regs[q];
      var gw = g[2] - g[0], gh = g[3] - g[1], px = x.getImageData(g[0], g[1], gw, gh).data, i, j, y, al, hit = false;
      for (y = 0, j = 3; y < gh; y++) for (i = (g[1] + y) * W + g[0], t = 0; t < gw; t++, i++, j += 4) { al = px[j]; if (al > 0) { hit = true; sd[i] = (0.5 - al / 255) * k; } }
      if (hit) { any = true; sweep(sd, W, g[0], g[1], g[2], g[3], k); }
    }
    return { w: W, h: H, sd: sd, any: any, regs: any ? regs : [] };
  }
  function sdAt(F, x, y) {
    var fx = x * MQ - 0.5, fy = y * MQ - 0.5, w = F.w, h = F.h;
    if (fx < 0) fx = 0; else if (fx > w - 1.001) fx = w - 1.001; if (fy < 0) fy = 0; else if (fy > h - 1.001) fy = h - 1.001;
    var x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0, i = y0 * w + x0, s = F.sd;
    return (s[i] * (1 - tx) + s[i + 1] * tx) * (1 - ty) + (s[i + w] * (1 - tx) + s[i + w + 1] * tx) * ty;
  }
  /* the lines along which the field is at one level: a closed ring round every shape, that far outside it */
  var RG = { n: 0, nxt: null, px: null };
  function rings(F, lev) {
    var w = F.w, h = F.h, s = F.sd, N = 2 * w * h, i, j, a, b, c, d, k, T, R, B, L, q, st = [], out = [], ring, e, e0, e2, row;
    if (RG.n < N) { RG.n = N; RG.nxt = new Int32Array(N).fill(-1); RG.px = new Float32Array(N * 2); }
    var nxt = RG.nxt, px = RG.px;
    function link(from, to) { nxt[from] = to; st.push(from); }
    /* A value well above the level means there is no crossing for as many cells as it is px away, so those are passed over. */
    for (q = 0; q < F.regs.length; q++) {
      var g = F.regs[q], gx0 = g[0], gx1 = g[2] - 1, n;
      for (j = g[1]; j < g[3] - 1; j++) {
        row = j * w;
        for (i = gx0; i < gx1; i++) {
          a = s[row + i] - lev;
          if (a > 0) { n = (a * MQ - 0.42) | 0; if (n > 0) { i += n - 1; continue; } }
          b = s[row + i + 1] - lev; c = s[row + w + i + 1] - lev; d = s[row + w + i] - lev;
          k = (a < 0 ? 1 : 0) | (b < 0 ? 2 : 0) | (c < 0 ? 4 : 0) | (d < 0 ? 8 : 0); if (k === 0 || k === 15) continue;
          T = 2 * (row + i); L = T + 1; R = T + 3; B = T + 2 * w;
          if ((a < 0) !== (b < 0)) { px[T * 2] = (i + a / (a - b) + 0.5) / MQ; px[T * 2 + 1] = (j + 0.5) / MQ; }
          if ((d < 0) !== (c < 0)) { px[B * 2] = (i + d / (d - c) + 0.5) / MQ; px[B * 2 + 1] = (j + 1.5) / MQ; }
          if ((a < 0) !== (d < 0)) { px[L * 2] = (i + 0.5) / MQ; px[L * 2 + 1] = (j + a / (a - d) + 0.5) / MQ; }
          if ((b < 0) !== (c < 0)) { px[R * 2] = (i + 1.5) / MQ; px[R * 2 + 1] = (j + b / (b - c) + 0.5) / MQ; }
          switch (k) {
            case 1: link(T, L); break; case 2: link(R, T); break; case 4: link(B, R); break; case 8: link(L, B); break;
            case 3: link(R, L); break; case 6: link(B, T); break; case 12: link(L, R); break; case 9: link(T, B); break;
            case 14: link(L, T); break; case 13: link(T, R); break; case 11: link(R, B); break; case 7: link(B, L); break;
            case 5: link(T, L); link(B, R); break; case 10: link(R, T); link(L, B); break;
          }
        }
      }
    }
    /* each link is taken up once, which also leaves the table clear for the next call */
    for (q = 0; q < st.length; q++) {
      e0 = st[q]; if (nxt[e0] < 0) continue;
      ring = []; e = e0;
      while (e >= 0 && nxt[e] >= 0) { ring.push([px[e * 2], px[e * 2 + 1]]); e2 = nxt[e]; nxt[e] = -1; e = e2; }
      if (ring.length > 3 && e === e0) out.push(ring);
    }
    return out;
  }
  /* a ring as a hand takes it: evened out, then parted where it turns sharply, so each side of a letter is a stroke of its own */
  function sides(ring, o) {
    var n = ring.length, sm = [], i, k, sx, sy, r = 2, per = 0, out = [], cuts = [], j, a, b, c, ang;
    for (i = 0; i < n; i++) { sx = sy = 0; for (k = -r; k <= r; k++) { j = ((i + k) % n + n) % n; sx += ring[j][0]; sy += ring[j][1]; } sm.push({ x: sx / (2 * r + 1), y: sy / (2 * r + 1) }); }
    for (i = 0; i < n; i++) per += Math.hypot(sm[(i + 1) % n].x - sm[i].x, sm[(i + 1) % n].y - sm[i].y);
    if (per < (o.whole || 7)) { sm.push(sm[0]); return [{ pts: sm, closed: true }]; }
    var W = Math.max(2, Math.round(1.1 * n / per)), turn = new Float32Array(n), lim = (o.corner || 52) * Math.PI / 180;
    for (i = 0; i < n; i++) {
      a = sm[((i - W) % n + n) % n]; b = sm[i]; c = sm[(i + W) % n];
      ang = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x); while (ang > Math.PI) ang -= 2 * Math.PI; while (ang < -Math.PI) ang += 2 * Math.PI;
      turn[i] = Math.abs(ang);
    }
    for (i = 0; i < n; i++) if (turn[i] > lim && turn[i] >= turn[(i + 1) % n] && turn[i] > turn[((i - 1) % n + n) % n]) { if (!cuts.length || i - cuts[cuts.length - 1] > W) cuts.push(i); }
    if (cuts.length > 1 && (cuts[0] + n - cuts[cuts.length - 1]) <= W) cuts.pop();
    if (cuts.length < 2) { k = cuts.length ? cuts[0] : 0; return [{ pts: sm.slice(k).concat(sm.slice(0, k + 1)), closed: true }]; }
    for (k = 0; k < cuts.length; k++) {
      var s1 = cuts[(k + 1) % cuts.length], seg = []; i = cuts[k];
      while (true) { seg.push(sm[i]); if (i === s1) break; i = (i + 1) % n; }
      out.push({ pts: seg, closed: false });
    }
    return out;
  }
  /* tone hatched round what is kept. Each stroke runs until it meets a kept shape or the edge of the ground and stops there,
     a hair short or a hair over. gr: the ground, a list of boxes. L: { deg, gap, clear, near, far, nib, min, max, rag, uneven } */
  function hatchCut(F, gr, L, r, segs) {
    var ang = L.deg * Math.PI / 180, c = Math.cos(ang), s = Math.sin(ang), nx = -s, ny = c, one = gr.length === 1, q, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (q = 0; q < gr.length; q++) { x0 = Math.min(x0, gr[q].x); y0 = Math.min(y0, gr[q].y); x1 = Math.max(x1, gr[q].x + gr[q].w); y1 = Math.max(y1, gr[q].y + gr[q].h); }
    if (x1 - x0 < 0.5 || y1 - y0 < 0.5) return segs;
    var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = Math.hypot(x1 - x0, y1 - y0) / 2 + 2, step = 0.25, clear = L.clear == null ? 0.6 : L.clear, near = L.near || 0, un = L.uneven == null ? 0.3 : L.uneven, rag = L.rag || 0, nib = L.nib == null ? 0.3 : L.nib, min = L.min == null ? 0.7 : L.min, max = L.max || 0, far = (L.far == null ? 0.8 : L.far) * 2, cap = near ? Math.max(1, FAR - near - 0.5) : 6;
    var o, t, ta, tb, px, py, lo, hi, x, y, on, t0, why0, why, pw, sd, ok, g, adv, m;
    function inG(x, y) { for (var q = 0; q < gr.length; q++) if (x >= gr[q].x && x <= gr[q].x + gr[q].w && y >= gr[q].y && y <= gr[q].y + gr[q].h) return true; return false; }
    function put(a, b) { segs.push({ ax: px + c * a, ay: py + s * a, bx: px + c * b, by: py + s * b }); }
    function end(t0, why0, t1, why1) {
      /* why: 1 the edge of the ground, 2 a kept shape, 3 the far side of the dark worked in round the shapes */
      var a = t0 + (why0 === 1 ? (r() - 0.35) * rag : why0 === 3 ? (r() - 0.5) * far : (r() - 0.3) * nib), b = t1 - (why1 === 1 ? (r() - 0.35) * rag : why1 === 3 ? (r() - 0.5) * far : (r() - 0.3) * nib), d, e;
      /* a stroke that was pushed on must still stop short of the paper it is keeping */
      if (why0 === 2) while (a < t0 + 1 && sdAt(F, px + c * a, py + s * a) < clear * 0.6) a += 0.1;
      if (why1 === 2) while (b > t1 - 1 && sdAt(F, px + c * b, py + s * b) < clear * 0.6) b -= 0.1;
      if (b - a < min) return;
      if (!max || b - a <= max * 1.25) { put(a, b); return; }
      /* a long run is laid as several strokes, each taken up a little before the last one stopped */
      for (d = a; d < b - min;) { e = Math.min(b, d + max * (0.6 + 0.5 * r())); if (b - e < max * 0.3) e = b; put(d, e); d = e - 0.6 * r(); }
    }
    for (o = -R + r() * L.gap; o <= R; o += L.gap * (1 + (r() - 0.5) * un)) {
      px = cx + nx * o; py = cy + ny * o; ta = -R; tb = R;
      if (Math.abs(c) > 1e-6) { lo = (x0 - px) / c; hi = (x1 - px) / c; if (lo > hi) { m = lo; lo = hi; hi = m; } if (lo > ta) ta = lo; if (hi < tb) tb = hi; } else if (px < x0 || px > x1) continue;
      if (Math.abs(s) > 1e-6) { lo = (y0 - py) / s; hi = (y1 - py) / s; if (lo > hi) { m = lo; lo = hi; hi = m; } if (lo > ta) ta = lo; if (hi < tb) tb = hi; } else if (py < y0 || py > y1) continue;
      if (tb - ta < min) continue;
      on = false; pw = 1;
      for (t = ta; t <= tb; t += adv) {
        x = px + c * t; y = py + s * t; adv = step;
        g = one || inG(x, y);
        if (g) {
          sd = sdAt(F, x, y);
          if (sd < clear) { ok = false; why = 2; m = clear - sd; } else if (near && sd > near) { ok = false; why = 3; m = sd - near; } else { ok = true; m = near ? Math.min(sd - clear, near - sd) : sd - clear; }
          if (m > 0.4) adv = Math.min(m * 0.85, one ? cap : 1);
        } else { ok = false; why = 1; }
        if (ok && !on) { on = true; t0 = t; why0 = pw; }
        else if (!ok && on) { on = false; end(t0, why0, t - step * 0.5, why); }
        if (!ok) pw = why;
      }
      if (on) end(t0, why0, tb, 1);
    }
    return segs;
  }
  /* Where two kept shapes all but touch, as under the dot of an i or inside a small e, the tone cannot get in and the gap would
     read as paper. Such a slit takes a firm line of its own down its middle. From a ring round the shapes, each run of points
     that looks across a slit gives the line: [{ x, y, m }], m: half the slit's width there. */
  function slits(F, ring, lev, top) {
    var n = ring.length, out = [], run = null, i, p, gx, gy, g, t, v, m, tm, hit;
    for (i = 0; i <= n; i++) {
      p = ring[i % n]; hit = false;
      if (i < n || run) {
        gx = sdAt(F, p[0] + 0.25, p[1]) - sdAt(F, p[0] - 0.25, p[1]); gy = sdAt(F, p[0], p[1] + 0.25) - sdAt(F, p[0], p[1] - 0.25); g = Math.hypot(gx, gy);
        if (g > 1e-4 && i < n) {
          gx /= g; gy /= g; m = lev; tm = 0;
          for (t = 0.08; t <= top + 0.3; t += 0.08) { v = sdAt(F, p[0] + gx * t, p[1] + gy * t); if (v > m) { m = v; tm = t; } else if (v < m - 0.05) { hit = m > lev + 0.04 && m < top; break; } }
        }
      }
      if (hit) { if (!run) run = []; run.push({ x: p[0] + gx * tm, y: p[1] + gy * tm, m: m }); }
      else if (run) { if (run.length > 2) out.push(run); run = null; }
    }
    return out;
  }
  var SHARP = function (base, tip) { return { base: base, film: 0.62, cov: [0.46, 1], tip: tip }; };
  /* edge: the lines cut in round each shape, nearest first. layers: the tone. One with `near` is the dark worked in close round
     the shapes, which is what makes them read; every tone has it, and the lighter ones let it thin out raggedly (far) into the
     tone beyond. */
  /* The tone is fine hatching laid one way with a sharp point, then gone over a few degrees off that, which is how an even
     tone is built by hand. The dark worked in close round the shapes lies the same way, so it reads as the tone pressed
     harder there and never as a second texture. */
  var EDGE = [{ lev: 0.18, tool: SHARP('4B', 0.7), press: 0.92 }, { lev: 0.55, tool: SHARP('4B', 1), press: 0.9 }];
  var RIM = { deg: 52, gap: 0.95, tool: SHARP('2B', 0.85), press: 0.8, near: 2.2, clear: 0.3, nib: 0.14, min: 0.4 };
  var HATCH = function (deg, gap, tool, press) { return { deg: deg, gap: gap, tool: tool, press: press, clear: 0.52, uneven: 0.17 }; };
  var TONES = {
    dark: { edge: EDGE, layers: [RIM, HATCH(52, 1.25, SHARP('4B', 1.15), 0.84), HATCH(43, 1.7, SHARP('4B', 1.1), 0.74), HATCH(61, 2.4, SHARP('2B', 1.1), 0.6)],
      hover: HATCH(-38, 2.3, SHARP('4B', 1.05), 0.66) },
    firm: { edge: EDGE, layers: [RIM, HATCH(52, 1.35, SHARP('2B', 1.1), 0.76), HATCH(44, 2, SHARP('2B', 1.05), 0.62)],
      hover: HATCH(-38, 2.3, SHARP('2B', 1.05), 0.62) },
    mid: { edge: EDGE, layers: [RIM, HATCH(52, 1.55, SHARP('2B', 1.05), 0.7), HATCH(44, 2.4, SHARP('2B', 1), 0.56)],
      hover: HATCH(-38, 2.4, SHARP('2B', 1.05), 0.6) },
    /* one even pass of tone with the lettering cut in: what is set out and not yet worked up */
    set: { edge: EDGE, layers: [RIM, HATCH(52, 2, SHARP('2B', 1), 0.6)] },
    /* a first light pass of tone, with the lettering already cut in */
    light: { edge: EDGE, layers: [RIM, HATCH(52, 2.7, SHARP('HB', 1), 0.52)] },
    /* only the lines round the shapes, light */
    plan: { edge: [{ lev: 0.2, tool: SHARP('2B', 0.8), press: 0.66 }], slit: 0, layers: [] }
  };
  /* a word set in type as shapes to keep, letter by letter, each a hair off true, as lettering done by hand is */
  function setWord(ctx, text, font, x, base, size, seed, loose, ls) {
    var r = P.rng(seed || 3), i, ch, x0, w, k = loose == null ? 1.3 : loose;
    ctx.font = font; ctx.textBaseline = 'alphabetic';
    for (i = 0; i < text.length; i++) {
      ch = text.charAt(i); x0 = x + ctx.measureText(text.slice(0, i)).width + (ls || 0) * i; w = ctx.measureText(ch).width;
      ctx.save();
      ctx.translate(x0 + w / 2 + (r() - 0.5) * size * 0.022 * k, base + (r() - 0.5) * size * 0.026 * k);
      ctx.rotate((r() - 0.5) * 0.03 * k); ctx.transform(1 + (r() - 0.5) * 0.03 * k, 0, (r() - 0.5) * 0.045 * k, 1 + (r() - 0.5) * 0.02 * k, 0, 0);
      ctx.fillText(ch, -w / 2, 0); ctx.restore();
    }
  }
  /* a pen that only marks where an icon's lines go */
  function Trace(ctx) { this.c = ctx; this.r = P.rng(3); }
  Trace.prototype.push = function (ideal) { var c = this.c, i; c.beginPath(); c.moveTo(ideal[0].x, ideal[0].y); for (i = 1; i < ideal.length; i++) c.lineTo(ideal[i].x, ideal[i].y); c.stroke(); };
  Trace.prototype.line = function (x1, y1, x2, y2) { this.push([{ x: x1, y: y1 }, { x: x2, y: y2 }]); };
  Trace.prototype.poly = function (pts, t, o) { var c = this.c, i; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); if (o && o.close) c.closePath(); c.stroke(); };
  Trace.prototype.rect = function (x, y, w, h) { this.c.strokeRect(x, y, w, h); };
  Trace.prototype.curve = function (pts, t, o) { this.push(P.spline(pts.map(function (p) { return { x: p[0], y: p[1] }; }), !!(o && o.close), 8)); };
  Trace.prototype.arc = function (x, y, rx, ry, a0, a1) { this.push(P.arc(x, y, rx, ry, a0, a1)); };
  Trace.prototype.hatch = function () {};
  /* an icon as a shape to keep. One made of open lines is kept as those lines, broad. One that closes on itself is kept whole,
     outline and inside, and its own lines are then drawn on the paper it keeps. → { c: a canvas at the field's scale, m: its margin, solid } */
  var ISHAPE = {};
  function iconShape(ic) {
    var key = ic.name + '|' + ic.size + '|' + (ic.lw || 2), hit = ISHAPE[key];
    if (!hit) {
      var m = 2, n = Math.ceil((ic.size + m * 2) * MQ), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), k = ic.size / 24, i, j, q;
      c.width = c.height = n;
      var paint = function (lw) { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, n, n); x.setTransform(MQ * k, 0, 0, MQ * k, m * MQ, m * MQ); x.lineWidth = lw / k; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#000'; (ICONS[ic.name] || ICONS.plus)(new Trace(x), '4B'); return x.getImageData(0, 0, n, n); };
      var id = paint(0.9), d = id.data, M = new Uint8Array(n * n), seen = new Uint8Array(n * n), st = [], ns = 0, nin = 0;
      for (i = 0; i < n * n; i++) if (d[i * 4 + 3] > 127) { M[i] = 1; ns++; }
      for (i = 0; i < n; i++) st.push(i, (n - 1) * n + i, i * n, i * n + n - 1);
      while (st.length) { q = st.pop(); if (seen[q] || M[q]) continue; seen[q] = 1; i = q % n; j = (q / n) | 0; if (i > 0) st.push(q - 1); if (i < n - 1) st.push(q + 1); if (j > 0) st.push(q - n); if (j < n - 1) st.push(q + n); }
      for (i = 0; i < n * n; i++) if (!M[i] && !seen[i]) nin++;
      var solid = nin > ns * 0.6;
      if (solid) { for (i = 0; i < n * n; i++) if (!seen[i] && !M[i]) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 0; d[i * 4 + 3] = 255; } x.setTransform(1, 0, 0, 1, 0, 0); x.putImageData(id, 0, 0); }
      else paint(ic.lw || 2);
      hit = ISHAPE[key] = { c: c, m: m, solid: solid };
    }
    return { c: hit.c, m: hit.m, solid: hit.solid, x: ic.x, y: ic.y, size: ic.size, name: ic.name };
  }
  /* reserved({ w, h, words: [{ t, font, size, x, base, ls }], icons: [{ name, x, y, size, lw }], rects: [{ x, y, w, h }], keep(ctx),
       ground: [{ x, y, w, h }], tone, seed, rag, over, wobble, loose, max, edgeIn, bare, clip })
     → { lines: the strokes cut in round the shapes, fills: the tone, extra: [{ strokes, tip }] what is drawn on a kept icon, F: the field }
     All in css px. edgeIn: only cut in round what lies on the ground. bare: do not draw on the kept icons. F: the field of
     an earlier call with the same shapes, to tone the same lettering again. apart: tone each box of the ground by itself. */
  /* the field of what o keeps (see reserved) */
  function fieldOf(o, icons) {
    var seed = o.seed || 7, words = o.words || [], boxes = o.keep ? null : [], pr = probe();
    icons = icons || (o.icons || []).map(iconShape);
    if (boxes) {
      words.forEach(function (wd) { var ww = wd.w; if (ww == null) { pr.font = wd.font; ww = pr.measureText(wd.t).width + (wd.ls || 0) * wd.t.length; } boxes.push({ x: wd.x, y: wd.base - wd.size, w: ww, h: wd.size * 1.35 }); });
      (o.rects || []).forEach(function (q) { boxes.push(q); });
      icons.forEach(function (ic) { boxes.push({ x: ic.x - ic.m, y: ic.y - ic.m, w: ic.size + ic.m * 2, h: ic.size + ic.m * 2 }); });
    }
    return field(o.w, o.h, function (ctx) {
      if (o.clip) { ctx.beginPath(); ctx.rect(o.clip.x, o.clip.y, o.clip.w, o.clip.h); ctx.clip(); }
      words.forEach(function (wd, i) { setWord(ctx, wd.t, wd.font, wd.x, wd.base, wd.size, seed + i * 7 + hashStr(wd.t), o.loose, wd.ls); });
      (o.rects || []).forEach(function (q) { ctx.fillRect(q.x, q.y, q.w, q.h); });
      icons.forEach(function (ic) { ctx.drawImage(ic.c, ic.x - ic.m, ic.y - ic.m, ic.size + ic.m * 2, ic.size + ic.m * 2); });
      if (o.keep) o.keep(ctx);
    }, boxes);
  }
  function reserved(o) {
    nz();
    reserved.n = (reserved.n || 0) + 1;   /* how many times lettering has been planned, for tests */
    var icons = (o.icons || []).map(iconShape), extra = [], seed = o.seed || 7;
    var F = o.F || fieldOf(o, icons);
    var tone = typeof o.tone === 'string' ? TONES[o.tone] : o.tone, r = P.rng(seed), lines = new Pen(seed + 1), fills = new Pen(seed + 2), gr = o.ground || [], wob = o.wobble == null ? 0.11 : o.wobble;
    function inG(x, y) { for (var q = 0; q < gr.length; q++) if (x >= gr[q].x && x <= gr[q].x + gr[q].w && y >= gr[q].y && y <= gr[q].y + gr[q].h) return true; return false; }
    if (F.any) tone.edge.forEach(function (E, ei) {
      rings(F, E.lev).forEach(function (ring) {
        if (!ei && tone.slit !== 0) slits(F, ring, E.lev, 0.64).forEach(function (run) {
          var md = run[run.length >> 1], q = [], i, rad = Math.max(0.2, md.m - 0.14);
          if (o.edgeIn && !inG(md.x, md.y)) return;
          for (i = 0; i < run.length; i += 2) q.push(run[i]); if (run.length % 2 === 0) q.push(run[run.length - 1]);
          lines.push(q, { base: '4B', film: 0.8, cov: [0.6, 1], tip: Math.round(rad / 0.361 * 8) / 8 }, { press: (tone.slit || 0.95) * (0.95 + 0.1 * r()), wobble: 0.05, taper: 0.3, step: 0.5, noise: NZ });
        });
        sides(ring, o).forEach(function (sd) {
          var pts = sd.pts, ov = sd.closed ? 0 : (o.over == null ? 0.5 : o.over), a, b, d, e0, e1, ideal = pts, md = pts[pts.length >> 1];
          if (o.edgeIn && !inG(md.x, md.y)) return;
          if (ov) {
            /* a side runs on a little past its corner, where that does not mark the paper being kept */
            a = pts[0]; b = pts[Math.min(pts.length - 1, 3)]; d = Math.hypot(a.x - b.x, a.y - b.y) || 1; e0 = { x: a.x + (a.x - b.x) / d * ov * (0.4 + r()), y: a.y + (a.y - b.y) / d * ov * (0.4 + r()) };
            a = pts[pts.length - 1]; b = pts[Math.max(0, pts.length - 4)]; d = Math.hypot(a.x - b.x, a.y - b.y) || 1; e1 = { x: a.x + (a.x - b.x) / d * ov * (0.4 + r()), y: a.y + (a.y - b.y) / d * ov * (0.4 + r()) };
            ideal = pts.slice(); if (sdAt(F, e0.x, e0.y) > E.lev * 0.9) ideal.unshift(e0); if (sdAt(F, e1.x, e1.y) > E.lev * 0.9) ideal.push(e1);
          }
          lines.push(ideal, E.tool, { press: E.press * (0.93 + 0.14 * r()), wobble: wob, taper: sd.closed ? 0 : 0.8, step: 0.55, noise: NZ });
        });
      });
    });
    /* apart: each box of the ground is toned by itself, so no stroke runs from one into the next */
    if (gr.length) tone.layers.forEach(function (L) {
      (o.apart ? gr.map(function (g) { return [g]; }) : [gr]).forEach(function (g) {
        hatchCut(F, g, Object.assign({ rag: o.rag || 0, max: o.max || 0 }, L), r, []).forEach(function (sg) { segStroke(fills, sg, L, r); });
      });
    });
    icons.forEach(function (ic) {
      if (!ic.solid || o.bare) return;
      var pen = new Pen(hashStr(ic.name) + ic.size), k = ic.size / 24; pen.gain = 1.35;
      (ICONS[ic.name] || ICONS.plus)(pen, '4B');
      extra.push({ tip: Math.max(0.7, Math.pow(k, 0.5) * 0.76), strokes: pen.out.filter(function (st) { return !/white/.test(typeof st.t === 'string' ? st.t : st.t.base || ''); }).map(function (st) { var q = new Float32Array(st.pts), i; for (i = 0; i < q.length; i += 3) { q[i] = ic.x + q[i] * k; q[i + 1] = ic.y + q[i + 1] * k; } return { t: st.t, layer: st.layer, pts: q }; }) });
    });
    return { lines: lines.out, fills: fills.out, extra: extra, F: F, tone: tone };
  }
  /* The same words in the same place are the same drawing: Next on every step, the names in the bar at the top. A plan is kept
     for a while and used again, without its field. → { lines, fills, extra, tone }, none of which may be changed by the caller. */
  var PLANS = [], PLANN = 0;
  function planned(o) {
    /* places are told apart to a sixteenth of a px, cut where no place on a page falls, so the same place always reads the same */
    var key = JSON.stringify(o, function (k, v) { return typeof v === 'number' ? Math.floor(v * 16 + 0.37) : v; }), i, hit, res;
    for (i = PLANS.length - 1; i >= 0; i--) if (PLANS[i].key === key) { hit = PLANS.splice(i, 1)[0]; PLANS.push(hit); return hit.res; }
    res = reserved(o); res = { lines: res.lines, fills: res.fills, extra: res.extra, tone: res.tone, n: res.lines.length + res.fills.length };
    PLANS.push({ key: key, res: res }); PLANN += res.n;
    while (PLANS.length > 1 && (PLANN > 26000 || PLANS.length > 40)) PLANN -= PLANS.shift().res.n;
    return res;
  }
  /* what an element shows, as shapes to keep: its words where the page set them, its icons, and anything marked data-keep.
     pd: the margin of the canvas round the element. Words are read one at a time, so a label that wraps is followed. */
  function shapesOf(e, pd) {
    var R = e.getBoundingClientRect(), kx = R.width ? e.offsetWidth / R.width : 1, ky = R.height ? e.offsetHeight / R.height : 1, words = [], icons = [], rects = [], tw = document.createTreeWalker(e, NodeFilter.SHOW_TEXT, null), nd, rg = document.createRange(), re = /\S+/g, m, r, pe, cs, size, font, mm, asc, desc, pr = probe();
    while ((nd = tw.nextNode())) {
      pe = nd.parentElement; if (!pe || !/\S/.test(nd.data)) continue;
      cs = getComputedStyle(pe); if (cs.visibility === 'hidden') continue;
      size = parseFloat(cs.fontSize) || 16; font = (cs.fontStyle === 'italic' ? 'italic ' : '') + cs.fontWeight + ' ' + size + 'px ' + cs.fontFamily;
      pr.font = font; mm = pr.measureText('Hxg'); asc = mm.fontBoundingBoxAscent || size * 0.97; desc = mm.fontBoundingBoxDescent || size * 0.25;
      re.lastIndex = 0;
      while ((m = re.exec(nd.data))) {
        rg.setStart(nd, m.index); rg.setEnd(nd, m.index + m[0].length); r = rg.getBoundingClientRect(); if (r.width < 0.5 || r.height < 0.5) continue;
        words.push({ t: cs.textTransform === 'uppercase' ? m[0].toUpperCase() : m[0], font: font, size: size, x: pd + (r.left - R.left) * kx, base: pd + (r.top - R.top) * ky + (r.height * ky - (asc + desc)) / 2 + asc, w: r.width * kx, ls: parseFloat(cs.letterSpacing) || 0 });
      }
    }
    Array.prototype.forEach.call(e.querySelectorAll('canvas.ico'), function (c) { if (!c._ico) return; r = c.getBoundingClientRect(); if (r.width < 1) return; icons.push({ name: c._ico, x: pd + (r.left - R.left) * kx, y: pd + (r.top - R.top) * ky, size: r.width * kx, lw: c._lw || 2 }); });
    Array.prototype.forEach.call(e.querySelectorAll('[data-keep]'), function (c) { r = c.getBoundingClientRect(); if (r.width < 1) return; m = +c.getAttribute('data-keep') || 0; rects.push({ x: pd + (r.left - R.left) * kx - m, y: pd + (r.top - R.top) * ky - m, w: r.width * kx + m * 2, h: r.height * ky + m * 2 }); });
    var fonts = []; words.forEach(function (w) { if (fonts.indexOf(w.font) < 0) fonts.push(w.font); });
    return { words: words, icons: icons, rects: rects, fonts: fonts };
  }
  /* the ground for a heading: a band of tone behind each line of its words */
  function bands(words, padX) {
    var rows = [], out = [];
    words.forEach(function (w) { var q = rows.filter(function (g) { return Math.abs(g.base - w.base) < w.size * 0.4; })[0]; if (!q) rows.push(q = { base: w.base, x0: w.x, x1: w.x + w.w, size: w.size }); q.x0 = Math.min(q.x0, w.x); q.x1 = Math.max(q.x1, w.x + w.w); q.size = Math.max(q.size, w.size); });
    rows.forEach(function (g) { out.push({ x: g.x0 - padX, y: g.base - g.size * 0.98, w: g.x1 - g.x0 + padX * 2, h: g.size * 1.3 }); });
    return out;
  }

  /* ---------- drawn boxes behind DOM elements ---------- */
  var PAD = 9, ro = G.ResizeObserver ? new ResizeObserver(function (es) { es.forEach(function (e) { ask(e.target); }); }) : null, wave = 0, waveT = 0;
  /* a box whose words are left as paper is drawn again when its words change */
  var mo = G.MutationObserver ? new MutationObserver(function (ms) { var done = []; ms.forEach(function (m) { var e = m.target; while (e && !(e._sko && e._sko.cut)) e = e.parentNode; if (e && done.indexOf(e) < 0) { done.push(e); ask(e); } }); }) : null;
  /* When a typeface arrives, only what was set in another face for want of it is drawn again. Whether that is so is told
     by measuring: a line of letters is as wide as its typeface makes it. */
  var FONTCB = [];
  function faceOf(fonts) { var pr = probe(), out = ''; fonts.forEach(function (f) { pr.font = f; out += Math.round(pr.measureText('Hamburgefonstiv 0123').width * 8) + ','; }); return out; }
  /* onFonts(fn): fn is called when typefaces have arrived. The last few callers are kept; each checks for itself that it is still wanted. */
  function onFonts(fn) { FONTCB.push(fn); if (FONTCB.length > 6) FONTCB.shift(); }
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function () {
    Array.prototype.forEach.call(document.querySelectorAll('.cut'), function (e) { if (e._skfs && faceOf(e._skfs) !== e._skf) { e._sks = null; ask(e); } });
    FONTCB.slice().forEach(function (fn) { try { fn(); } catch (err) {} });
  });
  /* a box whose words are left as paper cannot be read until it is drawn, so it does not wait its turn */
  function ask(e) { if (e._skq) return; e._skq = 1; defer(function () { e._skq = 0; if (e.isConnected) drawBox(e); }, !!(e._sko && e._sko.cut)); }
  function hashStr(s) { var h = 7, i; for (i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973; return h + 1; }
  function cutSig(e) { return (e.textContent || '') + '|' + Array.prototype.map.call(e.querySelectorAll('canvas.ico'), function (c) { return (c._ico || '') + (c.offsetWidth ? '' : '-'); }).join(','); }
  /* one stroke of hatching as the hand lays it: a hair off its line and bowed, lighter where the point lands and lifts.
     Hatching is thousands of short strokes, so this is worked out directly and not through the slower hand of the engine. */
  function segStroke(pen, sg, L, r) {
    var dx = sg.bx - sg.ax, dy = sg.by - sg.ay, len = Math.hypot(dx, dy) || 1e-3, short = len < 6, n = Math.max(2, Math.ceil(len / (short ? 0.7 : 1.6)) + 1), a = new Float32Array(n * 3), i, t, s, off, tp;
    var nx = -dy / len, ny = dx / len, wob = short ? 0.12 : 0.4, taper = len < 5 ? 0.9 : 3, c0 = (r() * 2 - 1) * 0.62 * wob, c1 = (r() * 2 - 1) * wob * Math.min(1, len / 60), bow = (r() - 0.5) * len * 0.012, pr = L.press * (0.9 + 0.2 * r()) * (1 + 0.13 * (r() * 2 - 1));
    for (i = 0; i < n; i++) {
      t = i / (n - 1); s = t * len; off = c0 + c1 * (t - 0.5) + bow * Math.sin(Math.PI * t); tp = Math.min(1, 0.35 + 0.65 * Math.min(s, len - s) / taper);
      a[i * 3] = sg.ax + dx * t + nx * off; a[i * 3 + 1] = sg.ay + dy * t + ny * off; a[i * 3 + 2] = Math.max(0.02, Math.min(1, pr * tp));
    }
    pen.out.push({ t: L.tool, layer: 1, pts: a });
  }
  function boxSeed(e, o, w) { return o.seed || hashStr((e.textContent || '').slice(0, 24) + w); }
  /* what a box with its words left as paper asks of reserved(), read from the page as it stands */
  function specOf(e, o, w, h, seed) {
    var PD = o.pad || PAD, sh = shapesOf(e, PD), sw = o.fill === 'swatch';
    return { fonts: sh.fonts, spec: { w: w + PD * 2, h: h + PD * 2, seed: seed, tone: o.tone || (o.fill === 'dark' ? 'dark' : 'mid'), words: sh.words, icons: sh.icons, rects: sh.rects, ground: sw ? bands(sh.words, o.padX == null ? 9 : o.padX) : [{ x: PD + 1, y: PD + 1, w: w - 2, h: h - 2 }], rag: o.rag || 0, loose: o.loose, clip: sw ? null : { x: PD, y: PD, w: w, h: h }, face: faceOf(sh.fonts) } };
  }
  /* ahead(e): the lettering of a box worked out and kept before it is wanted. The caller sets the box's words to what they
     will be, calls this, and sets them back, all at once, so nothing of it is seen. */
  function ahead(e) {
    var o = e._sko, w = e.offsetWidth, h = e.offsetHeight; if (!o || !o.cut || !w || !h) return;
    try { planned(specOf(e, o, w, h, new Pen(boxSeed(e, o, w)).seed).spec); } catch (err) {}
  }
  /* idle(fn): when the page has nothing else to do */
  function idle(fn) { if (G.requestIdleCallback) G.requestIdleCallback(function () { fn(); }, { timeout: 4000 }); else setTimeout(fn, 80); }
  function drawBox(e) {
    var o = e._sko || {}, w = e.offsetWidth, h = e.offsetHeight; if (!w || !h) return;
    var sig = o.cut ? o._v + '|' + cutSig(e) : o._v;
    if (e._skw === w && e._skh === h && e._sks === sig) return;
    e._skw = w; e._skh = h; e._sks = sig;
    var PD = o.pad || PAD, c = e._skc, W = w + PD * 2, H = h + PD * 2;
    c.width = Math.round(W * S); c.height = Math.round(H * S); c.style.width = W + 'px'; c.style.height = H + 'px'; c.style.left = c.style.top = -PD + 'px';
    var pen = new Pen(boxSeed(e, o, w)), b = { x: PD + 1, y: PD + 1, w: w - 2, h: h - 2 }, tool = o.tool || '2B', res = null, sh, spec = null;
    if (o.cut) {
      /* the words and icons of the box are left as bare paper: the tone goes round them */
      try {
        sh = specOf(e, o, w, h, pen.seed); spec = sh.spec; e._skfs = sh.fonts; e._skf = spec.face;
        res = planned(spec);
      } catch (err) { res = null; }
      e.classList.toggle('cut-late', !res);
    }
    if (res) pen.out = res.fills.slice();
    else if (o.fill === 'dark') { pen.hatch(b, 48, 2.3, '4B', { press: 0.86 }); pen.hatch(b, -40, 2.9, '2B', { press: 0.74 }); pen.hatch(b, 84, 3.6, '2B', { press: 0.5 }); }
    else if (o.fill === 'tone') { pen.hatch(b, 48, o.gap || 4.2, 'HB', { press: o.fp || 0.34 }); }
    else if (o.fill === 'chalk') { pen.hatch(b, 48, 3.2, 'white', { press: 0.42 }); }
    if (o.shade && !res) pen.hatch(b, 48, 3.4, 'HB', { press: 0.4 }, function (x, y) { return (x - b.x) / b.w + (y - b.y) / b.h > 1.45; });
    var fills = pen.out, lines = new Pen(pen.seed + 3), pr = o.press || 0.62, dp = o.drop === true ? 6 : o.drop || 0;
    if (dp) {
      /* the shadow it throws on the page, down and to the right: two crossed passes, darkest against the edge */
      pen.hatch({ x: PD + w + 1.2, y: PD + dp, w: dp, h: h - 1 }, 48, dp > 4 ? 1.9 : 1.5, '2B', { press: 0.7 }); pen.hatch({ x: PD + dp, y: PD + h + 1.2, w: w - 1, h: dp }, 48, dp > 4 ? 1.9 : 1.5, '2B', { press: 0.7 });
      pen.hatch({ x: PD + w + 1, y: PD + dp, w: dp * 0.55, h: h }, -42, 2.6, '2B', { press: 0.5 }); pen.hatch({ x: PD + dp, y: PD + h + 1, w: w, h: dp * 0.55 }, -42, 2.6, '2B', { press: 0.5 });
    }
    if (o.under) { lines.line(PD, PD + h - 1, PD + w, PD + h - 1, tool, { press: pr, over: 4 }); lines.line(PD + 1, PD + h - 0.4, PD + w - 2, PD + h - 1.4, tool, { press: pr * 0.7, over: 1 }); if (o.twice) lines.line(PD + 2, PD + h + 2, PD + w * 0.62, PD + h + 2.6, tool, { press: pr * 0.6, over: 2 }); }
    else if (o.frame !== false) {
      /* every side is ruled, then gone over again a hair off the first line, the way a line is firmed up by hand */
      lines.rect(PD, PD, w, h, tool, { press: pr, over: o.over == null ? 4 : o.over, twice: o.twice });
      lines.rect(PD + 0.5, PD - 0.4, w - 0.6, h + 0.7, tool, { press: pr * 0.72, over: o.over == null ? 2 : o.over * 0.5, wobble: 0.7 });
    }
    if (o.tick) { lines.line(PD + w - 20, PD + h / 2, PD + w - 15, PD + h / 2 + 5, '4B', { press: 0.8, over: 0 }); lines.line(PD + w - 15, PD + h / 2 + 5, PD + w - 7, PD + h / 2 - 6, '4B', { press: 0.8, over: 0 }); }
    if (e._skrun) { e._skrun.stop(); e._skrun = null; }
    var c2 = cx(c), first = !e._skd || o.fresh, r = first && !reduce && !o.still ? e.getBoundingClientRect() : null, tok = (e._skt = (e._skt || 0) + 1); e._skd = 1; o.fresh = false;   /* fresh: draw it in again, once */
    function letters() { if (!res) return; lay(c2, res.lines, 1, 1); res.extra.forEach(function (x) { lay(c2, x.strokes, 1, x.tip); }); }
    if (r && r.bottom > -40 && r.top < (G.innerHeight || 800) + 40) {
      /* the first time it is seen, a box is drawn in: its frame, then its tone. Boxes that arrive together take turns.
         Lettering that is left as paper is set out at once, so it can be read while the tone comes in round it. */
      letters();
      var t = now(), all, sfF = P.surface(c2, S, S, S), sfL = P.surface(c2, S, S, S * (o.bold || 1.28)), nl = lines.out.length;
      if (t - waveT > 500) wave = 0; waveT = t;
      all = lines.out.concat(fills); c.classList.add('on');
      setTimeout(function () {
        if (!e.isConnected || e._skt !== tok) return;
        e._skrun = play(all, { dur: Math.min(res ? 760 : 620, 240 + all.length * 4), travel: 3, ease: 0.6, seed: 3, surf: function (s) { return all.indexOf(s) < nl ? sfL : sfF; }, done: function () { e._skrun = null; P.release(c2); } });
      }, Math.min(520, wave++ * 34));
    } else { lay(c2, fills, 1, 1); letters(); lay(c2, lines.out, 1, o.bold || 1.28); c.classList.add('on'); }
    if (o.hover) {
      var hc = e._skh2, hseed = pen.seed; hc.width = c.width; hc.height = c.height; hc.style.width = W + 'px'; hc.style.height = H + 'px'; hc.style.left = hc.style.top = -PD + 'px';
      /* the tone it takes under the pointer is drawn when the pointer first comes to it, and not before */
      if (!e._skhv) HOT++;
      e._skhv = function () {
        var hp = new Pen(hseed + 5), hr = P.rng(hseed + 6), HL;
        if (res) { HL = res.tone.hover || { deg: 84, gap: 2.4, tool: '2B', press: 0.7, clear: 0.62 }; hatchCut(fieldOf(spec), [b], HL, hr, []).forEach(function (sg) { segStroke(hp, sg, HL, hr); }); }
        else if (o.fill === 'dark') hp.hatch(b, 48, 5, 'white', { press: 0.34 }); else hp.hatch(b, 48, 3.6, 'HB', { press: 0.42 });
        lay(cx(hc), hp.out, 1, 1);
      };
      if (hot(e)) wakeEl(e);
    }
  }
  var HOT = 0;
  function hot(e) { try { return e.matches(':hover, :focus-visible') || !!e.closest('.pk-btn:hover, .pk-btn:focus-visible'); } catch (x) { return true; } }
  function wakeEl(q) { var f = q._skhv; if (f) { q._skhv = null; HOT--; try { f(); } catch (x) {} } }
  function wake(ev) {
    if (HOT <= 0) return;
    var t = ev.target, q, host; if (!t || t.nodeType !== 1) return;
    for (q = t; q && q.nodeType === 1; q = q.parentNode) wakeEl(q);
    host = t.closest && t.closest('.pk-btn'); if (host) Array.prototype.forEach.call(host.querySelectorAll('.sk'), wakeEl);
  }
  ['pointerover', 'mouseover', 'focusin'].forEach(function (n) { document.addEventListener(n, wake, true); });
  /* drop: true or a width in px: the hatched shadow under a card or a button. bold: how broad the frame's line is */
  /* box(el, opts): frame (default), fill 'dark'|'tone'|'chalk', shade, under (rule under only), hover, tick, twice, tool, press.
     cut: the words and icons inside are left as bare paper in the tone (tone: 'dark' | 'firm' | 'mid'). With fill 'swatch' the tone
     is a band behind each line of the words and no more; rag: how uneven its ends are, px. pad: the canvas's margin round the box. */
  function box(e, o) {
    /* words cut out of the tone are redrawn letter by letter, which breaks Khmer: in Khmer they are set in type on top */
    if (G.KM && G.KM.lang === 'km' && o && o.cut) { o = Object.assign({}, o); o.cut = false; if (o.fill !== 'dark') { o.fill = null; o.shade = false; } }
    o = o || {}; o._v = JSON.stringify(o);
    if (!e._skc) { e._skc = el('canvas', { class: 'sk-c', 'aria-hidden': 'true' }); e.classList.add('sk'); if (ro) ro.observe(e); }
    if (e._skc.parentNode !== e) { e.insertBefore(e._skc, e.firstChild); }
    if (o.hover && !e._skh2) e._skh2 = el('canvas', { class: 'sk-c sk-h', 'aria-hidden': 'true' });
    if (e._skh2) { if (!o.hover) e._skh2.remove(); else if (e._skh2.parentNode !== e) e.insertBefore(e._skh2, e._skc.nextSibling); }
    e.classList.toggle('cut', !!o.cut);
    if (o.cut && mo && !e._skmo) { e._skmo = 1; mo.observe(e, { childList: true, characterData: true, subtree: true }); }
    e._sko = o; ask(e);
    return e;
  }

  /* ---------- icons, drawn in a 24 unit square ---------- */
  /* an arrowhead with no shaft, gone over twice so it stands out small: x where it opens, d which way it points */
  function CHEV(p, t, x, d) { [0, 0.7].forEach(function (o) { p.poly([[x + o * d, 5.2 + o * 0.2], [x + (6.6 + o) * d, 12], [x + o * d, 18.8 - o * 0.2]], t, { over: 0.3, press: 0.9, wobble: 0.25 }); }); }
  var ICONS = {
    paper: function (p, t) { p.poly([[6, 3], [15, 3], [19, 7], [19, 21], [6, 21]], t, { close: 1, over: 1 }); p.poly([[15, 3], [15, 7], [19, 7]], t, { press: 0.5, over: 0 }); p.hatch({ x: 15, y: 3, w: 4, h: 4 }, 48, 1.2, 'HB', { press: 0.5 }, function (x, y) { return x - 15 + (y - 3) < 4; }); p.hatch({ x: 6, y: 3, w: 13, h: 18 }, 48, 2.2, 'HB', { press: 0.34 }, function (x, y) { return x + y > 30; }); },
    measure: function (p, t) { p.line(3, 12, 21, 12, t, { over: 0 }); p.line(12, 3, 12, 21, t, { over: 0 }); p.line(3, 9.5, 3, 14.5, t, { over: 0 }); p.line(21, 9.5, 21, 14.5, t, { over: 0 }); p.line(9.5, 3, 14.5, 3, t, { over: 0 }); p.line(9.5, 21, 14.5, 21, t, { over: 0 }); },
    plan: function (p, t) { p.poly([[4, 17], [8, 6], [15, 3], [21, 10], [18, 19], [9, 21]], t, { close: 1, over: 2.4 }); p.hatch({ x: 4, y: 3, w: 17, h: 18 }, 48, 2.4, 'HB', { press: 0.36 }, function (x, y) { return x + y > 27 && x < 19.5 && y < 19.5 && x > 8; }); },
    sketch: function (p, t) { p.curve([[3, 16], [6, 8], [10, 13], [13, 6], [18, 4.5], [21, 9]], t); p.curve([[3.4, 16.6], [6.3, 9], [10.2, 13.8], [13.4, 6.6], [18, 5.2], [20.6, 9.4]], 'HB', { press: 0.42 }); p.curve([[4, 20], [10, 17.5], [15, 20], [21, 16]], 'HB', { press: 0.5 }); },
    fill: function (p, t) { p.arc(12, 12, 8.6, 8.6, 0.3, 6.7, t); p.hatch({ x: 3, y: 3, w: 18, h: 18 }, 48, 2.1, 'HB', { press: 0.62 }, function (x, y) { var dx = x - 12, dy = y - 12; return dx * dx + dy * dy < 66 && dx + dy > -1.5; }); },
    polish: function (p, t) { p.poly([[12, 2.5], [13.7, 10.3], [21.5, 12], [13.7, 13.7], [12, 21.5], [10.3, 13.7], [2.5, 12], [10.3, 10.3]], t, { close: 1, over: 0 }); p.hatch({ x: 2.5, y: 2.5, w: 19, h: 19 }, 48, 1.5, 'HB', { press: 0.5 }, function (x, y) { var a = Math.abs(x - 12), b = Math.abs(y - 12); return x + y > 24.4 && (a < 1.6 * (1 - b / 9.5) + 0.2 || b < 1.6 * (1 - a / 9.5) + 0.2); }); p.line(18, 3.5, 18, 7.5, 'white', { over: 0, press: 0.9 }); p.line(16, 5.5, 20, 5.5, 'white', { over: 0, press: 0.9 }); },
    /* a sketchbook: its cover, the rings down its left side, and a line of drawing on it */
    book: function (p, t) { p.rect(7.4, 3.2, 12.8, 17.6, t, { over: 0.5 }); [6.2, 9.9, 13.6, 17.3].forEach(function (y) { p.line(4.6, y + 0.3, 9.4, y, t, { over: 0 }); }); p.curve([[11.6, 15.8], [13.2, 10.4], [15, 13.6], [17.4, 8.6]], '2B', { press: 0.7 }); },
    camera: function (p, t) { p.poly([[3, 7.5], [8, 7.5], [9.5, 5], [14.5, 5], [16, 7.5], [21, 7.5], [21, 19], [3, 19]], t, { close: 1, over: 0.8 }); p.arc(12, 13, 3.6, 3.6, 0, 6.6, t); p.hatch({ x: 8, y: 9, w: 8, h: 8 }, 48, 1.3, 'HB', { press: 0.55 }, function (x, y) { var a = x - 12, b = y - 13; return a * a + b * b < 10.5 && a + b > -1.2; }); },
    /* pencils standing in a pot: two with their points up, one with its rubber up */
    'case': function (p, t) { p.poly([[6.6, 13], [17.4, 13], [16.4, 21], [7.6, 21]], t, { close: 1, over: 0.4 }); p.line(7, 15.4, 17, 15.4, '2B', { over: 0, press: 0.6 }); p.poly([[8.2, 13], [6.2, 6.7], [6.45, 3.9], [8.2, 6.1], [10.2, 13]], t, { over: 0 }); p.poly([[10.95, 13], [10.95, 3.6], [13.05, 3.6], [13.05, 13]], t, { over: 0 }); p.line(10.95, 5.4, 13.05, 5.4, t, { over: 0 }); p.line(10.95, 6.9, 13.05, 6.9, '2B', { over: 0, press: 0.7 }); p.poly([[13.9, 13], [15.6, 7.6], [17.3, 5.4], [17.6, 8.2], [15.8, 13]], t, { over: 0 }); },
    next: function (p, t) { p.line(4, 12, 20, 12, t, { over: 0 }); p.line(14, 6, 20, 12, t, { over: 0.5 }); p.line(14, 18, 20, 12, t, { over: 0.5 }); },
    back: function (p, t) { p.line(20, 12, 4, 12, t, { over: 0 }); p.line(10, 6, 4, 12, t, { over: 0.5 }); p.line(10, 18, 4, 12, t, { over: 0.5 }); },
    /* one step on or back; a whole stage on or back */
    fwd: function (p, t) { CHEV(p, t, 9.2, 1); },
    rew: function (p, t) { CHEV(p, t, 14.8, -1); },
    ffwd: function (p, t) { CHEV(p, t, 5.4, 1); CHEV(p, t, 12.6, 1); },
    frew: function (p, t) { CHEV(p, t, 18.6, -1); CHEV(p, t, 11.4, -1); },
    replay: function (p, t) { p.arc(12, 12.5, 7.5, 7.5, -0.9, 4.2, t); p.line(15.2, 2.6, 16.6, 6.8, t, { over: 0 }); p.line(16.6, 6.8, 12.2, 7.4, t, { over: 0 }); },
    check: function (p, t) { p.line(4, 12.5, 9.5, 18, t, { over: 0.4 }); p.line(9.5, 18, 20, 6, t, { over: 0.4 }); },
    close: function (p, t) { p.line(5, 5, 19, 19, t, { over: 0.6 }); p.line(19, 5, 5, 19, t, { over: 0.6 }); },
    upload: function (p, t) { p.line(12, 15, 12, 3.5, t, { over: 0 }); p.line(7.5, 8, 12, 3.5, t, { over: 0.4 }); p.line(16.5, 8, 12, 3.5, t, { over: 0.4 }); p.poly([[4, 14], [4, 20], [20, 20], [20, 14]], t, { over: 0.6 }); },
    shuffle: function (p, t) { p.curve([[3, 7], [8, 7], [14, 17], [20, 17]], t); p.curve([[3, 17], [8, 17], [14, 7], [20, 7]], t); p.line(17.5, 4.5, 20.5, 7, t, { over: 0 }); p.line(17.5, 9.5, 20.5, 7, t, { over: 0 }); p.line(17.5, 14.5, 20.5, 17, t, { over: 0 }); p.line(17.5, 19.5, 20.5, 17, t, { over: 0 }); },
    grid: function (p, t) { p.rect(3.5, 3.5, 17, 17, t, { over: 1 }); p.line(9.2, 3.5, 9.2, 20.5, 'HB', { over: 0 }); p.line(14.8, 3.5, 14.8, 20.5, 'HB', { over: 0 }); p.line(3.5, 9.2, 20.5, 9.2, 'HB', { over: 0 }); p.line(3.5, 14.8, 20.5, 14.8, 'HB', { over: 0 }); },
    squint: function (p, t) { p.curve([[3, 11], [8, 15.5], [16, 15.5], [21, 11]], t); p.line(6.5, 15, 5, 18.5, t, { over: 0 }); p.line(12, 16.5, 12, 20, t, { over: 0 }); p.line(17.5, 15, 19, 18.5, t, { over: 0 }); },
    flip: function (p, t) { p.line(12, 3, 12, 21, 'HB', { over: 0, press: 0.5 }); p.poly([[9.5, 6], [3.5, 18], [9.5, 18]], t, { close: 1, over: 0.4 }); p.poly([[14.5, 6], [20.5, 18], [14.5, 18]], t, { close: 1, over: 0.4 }); },
    clock: function (p, t) { p.arc(12, 12, 8.6, 8.6, 0.4, 6.8, t); p.line(12, 12, 12, 6.5, t, { over: 0 }); p.line(12, 12, 16, 14, t, { over: 0 }); },
    trash: function (p, t) { p.line(4, 7, 20, 7, t, { over: 0.5 }); p.poly([[6.5, 7], [7.5, 20.5], [16.5, 20.5], [17.5, 7]], t, { over: 0 }); p.poly([[9.5, 7], [9.5, 4], [14.5, 4], [14.5, 7]], t, { over: 0 }); },
    plus: function (p, t) { p.line(12, 4, 12, 20, t, { over: 0.5 }); p.line(4, 12, 20, 12, t, { over: 0.5 }); },
    eye: function (p, t) { p.curve([[2.5, 12], [8, 6.5], [16, 6.5], [21.5, 12]], t); p.curve([[2.5, 12], [8, 17.5], [16, 17.5], [21.5, 12]], t); p.arc(12, 12, 3, 3, 0, 6.6, t); },
    pencil: function (p, t) { p.poly([[4, 20], [5.5, 14.5], [16.5, 3.5], [20.5, 7.5], [9.5, 18.5]], t, { close: 1, over: 0.4 }); p.line(5.5, 14.5, 9.5, 18.5, t, { over: 0 }); p.line(14, 6, 18, 10, 'HB', { over: 0 }); p.hatch({ x: 4, y: 3, w: 17, h: 17 }, -42, 1.5, 'HB', { press: 0.5 }, function (x, y) { var d = (x + y - 24) / 1.414, a = (x - y + 13) / 1.414; return d > 0.3 && d < 2.5 && a > 2.5 && a < 16.5; }); p.hatch({ x: 4, y: 17, w: 3, h: 3 }, 48, 0.9, '4B', { press: 0.8 }, function (x, y) { return x + y < 25.6 && y > 18.2; }); },
    /* the pencil alone, drawn with a sharp point: the mark in the corner. a = distance from the point along the pencil, d = distance across it.
       Every stroke here is short, so each one carries its own taper and step: the defaults are made for long lines and would fade these out */
    user: function (p, t) { p.arc(12, 8, 4.2, 4.4, 0.4, 6.8, t); p.curve([[3.8, 20.6], [5.4, 15.8], [12, 14], [18.6, 15.8], [20.2, 20.6]], t); p.hatch({ x: 5, y: 15, w: 14, h: 6 }, 48, 1.9, 'HB', { press: 0.45 }, function (x, y) { return y > 14.8 + Math.abs(x - 12) * 0.34; }); },
    logo: function (p) {
      var q = Math.SQRT1_2, w = 2.6, i, d, sharp = function (base, tip) { return { base: base, film: 0.62, cov: [0.46, 1], tip: tip }; }, LN = sharp('4B', 2.2), FN = sharp('2B', 1.5), HT = sharp('2B', 1.25), DK = sharp('4B', 1.7),
        A = function (a, d) { return [3.3 + (a + d) * q, 20.7 + (d - a) * q]; },
        L = function (a1, d1, a2, d2, tool, press, over, taper) { var m = A(a1, d1), n = A(a2, d2); p.line(m[0], m[1], n[0], n[1], tool, { press: press, over: over || 0, taper: taper || 1.2, step: 0.8, wobble: 0.28 }); },
        C = function (pts, tool, press) { p.curve(pts, tool, { press: press, taper: 0.8, step: 0.35, wobble: 0.2 }); };
      /* the two long edges, the rounded end, the cone. The edge away from the light is pressed harder */
      L(5.2, -w, 22.2, -w, LN, 0.5, 0.25, 1.6); L(5.2, w, 22.2, w, LN, 0.66, 0.25, 1.6);
      C([A(22.2, -w), A(23.0, -w * 0.62), A(23.25, 0), A(23.0, w * 0.62), A(22.2, w)], LN, 0.55);
      L(0, 0, 5.2, -w, LN, 0.5, 0.3); L(0, 0, 5.2, w, LN, 0.66, 0.3);
      /* where the paint stops: three scallops, one for each face that shows */
      C([A(5.2, -w), A(4.3, -w * 0.67), A(5.2, -w / 3), A(4.25, 0), A(5.2, w / 3), A(4.3, w * 0.67), A(5.2, w)], FN, 0.5);
      /* the faces of the barrel */
      L(5.3, -w / 3, 17.7, -w / 3, HT, 0.36); L(5.3, w / 3, 17.7, w / 3, FN, 0.5);
      /* the metal band and its ring */
      L(17.8, -w, 17.8, w, FN, 0.55, 0, 0.6); L(20.0, -w, 20.0, w, FN, 0.55, 0, 0.6); L(18.9, -w, 18.9, w, HT, 0.38, 0, 0.6);
      /* the lead: strokes that meet at the point */
      for (d = -0.72; d <= 0.73; d += 0.24) L(0.05, d * 0.04, 1.95, d, DK, 0.62, 0, 0.3);
      L(1.95, -0.8, 1.95, 0.8, FN, 0.5, 0, 0.4);
      /* shade on the face turned away from the light, under the cone, on the band and on the rubber: short strokes laid across */
      for (i = 5.75; i < 17.0; i += 0.98) L(i, w / 3 + 0.2, i + 0.85, w - 0.22, HT, 0.42, 0, 0.35);
      for (i = 2.7; i < 4.2; i += 0.72) L(i, 0.3, i + 0.5, (i + 0.5) * w / 5.2 - 0.2, HT, 0.34, 0, 0.3);
      L(18.15, w / 3 + 0.2, 18.6, w - 0.25, HT, 0.38, 0, 0.3); L(19.2, w / 3 + 0.2, 19.65, w - 0.25, HT, 0.38, 0, 0.3);
      for (i = 20.45; i < 22.6; i += 0.7) L(i, 0.5, i + 0.45, w - 0.3 - (i > 21.6 ? 0.5 : 0), HT, 0.38, 0, 0.3);
    },
    photo: function (p, t) { p.rect(3.5, 5, 17, 14, t, { over: 1 }); p.poly([[5, 17], [9.5, 11], [12.5, 14.5], [15, 12], [19, 17]], 'HB', { over: 0.3 }); p.arc(15.5, 8.6, 1.5, 1.5, 0, 6.6, 'HB'); p.hatch({ x: 5, y: 10, w: 14, h: 8 }, 48, 1.5, 'HB', { press: 0.42 }, function (x, y) { return y < 17.4 && y > (x < 9.5 ? 17 - (x - 5) * 1.33 : x < 12.5 ? 11 + (x - 9.5) * 1.17 : x < 15 ? 14.5 - (x - 12.5) : 12 + (x - 15) * 1.25) + 0.6; }); },
    /* one line that parts in two: a choice left to whoever is drawing */
    fork: function (p, t) {
      var o = function (ov) { return { over: ov || 0, taper: 1.4, step: 0.9, wobble: 0.3, press: 0.6 }; };
      p.line(2.5, 12, 9, 12, t, o(0.3));
      p.line(9, 12, 13.2, 6.2, t, o(0.2)); p.line(13.2, 6.2, 21, 6.2, t, o(0.2));
      p.line(9, 12, 13.2, 17.8, t, o(0.2)); p.line(13.2, 17.8, 21, 17.8, t, o(0.2));
      p.line(18, 3.4, 21.2, 6.2, t, o()); p.line(18, 9, 21.2, 6.2, t, o());
      p.line(18, 15, 21.2, 17.8, t, o()); p.line(18, 20.6, 21.2, 17.8, t, o());
    },
    /* a small v, for something that opens downward */
    /* a line drawn round a thing */
    lasso: function (p, t) { p.curve([[12.5, 3.2], [19, 4.6], [21, 11], [17.6, 17.2], [10.6, 19], [4.6, 15.6], [3.4, 9], [7.4, 4.4], [13.6, 3.4]], t); p.line(10.6, 19, 8.6, 22, t, { over: 0 }); p.hatch({ x: 7.5, y: 7, w: 9.5, h: 9 }, 48, 1.5, 'HB', { press: 0.52 }, function (x, y) { var a = (x - 12.2) / 4.3, b = (y - 11.3) / 3.7; return a * a + b * b < 1; }); },
    down: function (p, t) { p.line(5, 9, 12, 16, t, { over: 0.5 }); p.line(19, 9, 12, 16, t, { over: 0.5 }); },
    up: function (p, t) { p.line(5, 15, 12, 8, t, { over: 0.5 }); p.line(19, 15, 12, 8, t, { over: 0.5 }); },
    /* rows of small pictures: the steps of a drawing */
    steps: function (p, t) { p.rect(3.5, 4, 7, 6.6, t, { over: 0.4 }); p.rect(3.5, 13.4, 7, 6.6, t, { over: 0.4 }); p.line(13, 6, 20.5, 6, t, { over: 0 }); p.line(13, 9, 18, 9, 'HB', { over: 0, press: 0.5 }); p.line(13, 15.4, 20.5, 15.4, t, { over: 0 }); p.line(13, 18.4, 18, 18.4, 'HB', { over: 0, press: 0.5 }); p.hatch({ x: 3.5, y: 13.4, w: 7, h: 6.6 }, 48, 1.3, 'HB', { press: 0.55 }); },
    /* the stages of a lesson in writing. rule: lines ruled to write between, with the lean marked */
    rule: function (p, t) { p.line(3, 5, 21, 5, 'HB', { over: 0, press: 0.55 }); p.line(3, 10, 21, 10, t, { over: 0 }); p.line(3, 16, 21, 16, t, { over: 0 }); p.line(3, 21, 21, 21, 'HB', { over: 0, press: 0.55 }); p.line(7.2, 21.8, 9.4, 4, 'HB', { over: 0, press: 0.5 }); p.line(14.8, 21.8, 17, 4, 'HB', { over: 0, press: 0.5 }); },
    /* the angle a pen is held at: a line rising from the baseline, and the arc between the two */
    angle: function (p, t) { p.line(3, 19.5, 21, 19.5, t, { over: 0 }); p.line(4, 19.5, 17.8, 5.7, t, { over: 0.4 }); p.arc(4, 19.5, 9.4, 9.4, 0, -0.785, 'HB', { press: 0.7 }); },
    /* the strokes letters are made of: a downstroke, an arch and an oval */
    strokes: function (p, t) { p.line(5, 5.4, 3.4, 19.4, t, { over: 0 }); p.curve([[8, 19.4], [9.2, 9.6], [12.2, 6.2], [14.2, 9], [13.2, 19.4]], t); p.curve([[19.4, 6.2], [16.8, 9.4], [16.4, 16.4], [18.4, 19.4], [20.8, 16.6], [21.3, 9.6], [19.4, 6.2]], t); },
    /* a letter standing between its two lines */
    letters: function (p, t) { p.line(3, 6.6, 21, 6.6, 'HB', { over: 0, press: 0.5 }); p.line(3, 18.6, 21, 18.6, 'HB', { over: 0, press: 0.5 }); p.curve([[14.6, 7.6], [10.6, 6.8], [7.4, 11], [7.4, 16], [9.6, 18.4], [13, 15.2], [15, 7.2]], t); p.curve([[15, 7.2], [14.1, 13.2], [14.3, 17.6], [15.6, 18.4], [17.6, 16.4]], t); },
    /* a word: letters joined along a line */
    word: function (p, t) { p.line(2.5, 19, 21.5, 19, 'HB', { over: 0, press: 0.5 }); p.curve([[2.8, 16.6], [4.6, 9.6], [5.8, 9.8], [5.6, 16.9], [8.4, 10], [9.8, 9.8], [9.8, 16.9], [12.6, 10], [14, 9.8], [14, 16.9], [16.8, 10], [18.2, 9.8], [18.4, 16.4], [21.2, 14.4]], t); },
    /* the signs of practicing everyday handwriting. scribble: writing as it comes, before any practice */
    scribble: function (p, t) { p.line(2.5, 18.8, 21.5, 18.8, 'HB', { over: 0, press: 0.5 }); p.curve([[3, 15], [5, 9], [6.5, 16.5], [8.5, 11], [10, 17.4], [12.5, 8], [13.5, 16], [16, 12.5], [17.5, 17.6], [21, 13]], t); },
    /* ovals laid one over the next, to loosen the arm */
    loops: function (p, t) { p.line(2.5, 5.4, 21.5, 5.4, 'HB', { over: 0, press: 0.5 }); p.line(2.5, 18.6, 21.5, 18.6, 'HB', { over: 0, press: 0.5 }); [7.6, 12, 16.4].forEach(function (x) { p.arc(x, 12, 4.2, 6.5, 0.2, 6.6, t); }); },
    /* a row of arches: the movement inside n, m and h */
    arches: function (p, t) { p.line(2.5, 18.6, 21.5, 18.6, 'HB', { over: 0, press: 0.5 }); p.line(3.6, 7.4, 3.6, 18.6, t, { over: 0 }); [0, 5.6, 11.2].forEach(function (d) { p.curve([[3.6 + d, 13.4], [4.6 + d, 9], [7 + d, 7.2], [9 + d, 9.4], [9.2 + d, 18.6]], t); }); },
    /* downstrokes side by side */
    stems: function (p, t) { p.line(2.5, 5.4, 21.5, 5.4, 'HB', { over: 0, press: 0.5 }); p.line(2.5, 18.6, 21.5, 18.6, 'HB', { over: 0, press: 0.5 }); [0, 4.6, 9.2, 13.8].forEach(function (d) { p.line(6 + d, 5.4, 4.4 + d, 18.6, t, { over: 0 }); }); },
    /* the three heights of letters: tall, small, and with a tail */
    heights: function (p, t) { [3.5, 9, 15, 20.5].forEach(function (y, i) { p.line(2.5, y, 21.5, y, 'HB', { over: 0, press: i === 2 ? 0.7 : 0.45 }); }); p.line(6.4, 3.5, 6.4, 15, t, { over: 0 }); p.line(12, 9, 12, 15, t, { over: 0 }); p.line(17.6, 9, 17.6, 20.5, t, { over: 0 }); },
    /* downstrokes the same distance apart */
    fence: function (p, t) { p.line(2.5, 18.6, 21.5, 18.6, 'HB', { over: 0, press: 0.5 }); [4, 8, 12, 16, 20].forEach(function (x) { p.line(x + 0.7, 7, x - 0.7, 18.6, t, { over: 0 }); }); },
    /* the white between two letters, shaded */
    gaps: function (p, t) { p.line(2.5, 19, 21.5, 19, 'HB', { over: 0, press: 0.5 }); p.line(5.4, 5, 5.4, 19, t, { over: 0 }); p.arc(16.2, 13.6, 3.7, 5.4, 0.2, 6.6, t); p.hatch({ x: 6.8, y: 8.4, w: 5.2, h: 10.4 }, 48, 1.5, 'HB', { press: 0.55 }); },
    /* strokes leaning alike, against an upright */
    lean: function (p, t) { p.line(2.5, 20, 21.5, 20, 'HB', { over: 0, press: 0.5 }); p.line(5, 20, 5, 4, 'HB', { over: 0, press: 0.5 }); p.arc(5, 20, 10, 10, -1.571, -1.33, 'HB', { press: 0.7 }); [0, 5.6, 11.2].forEach(function (d) { p.line(5 + d, 20, 8.6 + d, 4, t, { over: 0 }); }); },
    /* tall strokes and long ones in turn */
    talls: function (p, t) { [3.5, 9, 15, 20.5].forEach(function (y, i) { p.line(2.5, y, 21.5, y, 'HB', { over: 0, press: i === 2 ? 0.7 : 0.45 }); }); p.line(6.6, 3.5, 5, 15, t, { over: 0 }); p.line(10.8, 9, 9.2, 20.5, t, { over: 0 }); p.line(15.8, 3.5, 14.2, 15, t, { over: 0 }); p.line(20, 9, 18.4, 20.5, t, { over: 0 }); },
    /* down, then up on a slope: the movement of a join */
    saw: function (p, t) { p.line(2.5, 18.6, 21.5, 18.6, 'HB', { over: 0, press: 0.5 }); p.poly([[3.6, 6.4], [3.6, 18.6], [8.6, 6.4], [8.6, 18.6], [13.6, 6.4], [13.6, 18.6], [18.6, 6.4], [18.6, 18.6]], t, { over: 0 }); },
    /* two letters joined along the top */
    link: function (p, t) { p.line(2.5, 19, 21.5, 19, 'HB', { over: 0, press: 0.5 }); p.arc(7, 13.6, 3.6, 5.3, 0.2, 6.6, t); p.arc(17, 13.6, 3.6, 5.3, 0.2, 6.6, t); p.curve([[8.6, 8.9], [12, 10], [15.4, 8.9]], t); },
    /* the nib of a broad pen, cut square */
    nib: function (p, t) { p.poly([[8.6, 3], [15.4, 3], [17, 11], [14.6, 20.4], [9.4, 20.4], [7, 11]], t, { close: 1, over: 0.4 }); p.line(12, 20.4, 12, 12.6, t, { over: 0 }); p.arc(12, 11.2, 1.3, 1.3, 0, 6.6, t); p.hatch({ x: 12.6, y: 3.6, w: 4.4, h: 16.4 }, 48, 1.5, 'HB', { press: 0.5 }, function (x, y) { return y < 11 ? x < 14.8 + (y - 3) * 0.2 : x < 16.4 - (y - 11) * 0.255; }); }
  };
  /* the canvas comes back at once, with its size; the drawing on it follows within a frame or two (or now, with o.now) */
  function icon(name, size, tool, cls, o) {
    var c = cv(size, size);
    c._ico = name; if (o && o.lw) c._lw = o.lw;
    /* a ghost only holds the place: the box it sits in leaves the icon's shape as paper */
    if (o && o.ghost) { c.className = 'ico' + (cls ? ' ' + cls : ''); c.setAttribute('aria-hidden', 'true'); return c; }
    function draw() {
      var pen = new Pen(hashStr(name) + size); pen.gain = 1.6;
      (ICONS[name] || ICONS.plus)(pen, tool || '4B');
      lay(cx(c), pen.out, size / 24, Math.max(0.84, Math.pow(size / 24, 0.5) * 0.9));
      if (tool === 'white') lay(cx(c), pen.out, size / 24, Math.max(0.8, Math.pow(size / 24, 0.5) * 0.9));
      c.classList.add('on');
    }
    c.className = 'ico' + (cls ? ' ' + cls : ''); c.setAttribute('aria-hidden', 'true');
    if (o && o.now) draw(); else defer(draw);
    return c;
  }

  /* ---------- playing a few recorded strokes over time (bars, ticks) ---------- */
  function play(strokes, o) {
    var n = strokes.length, travel = o.travel == null ? 5 : o.travel, total = 0, i, lens = new Float32Array(n);
    for (i = 0; i < n; i++) { lens[i] = slen(strokes[i].pts); total += lens[i] + travel; }
    var ctl = { done: false }, si = 0, st = null, k = 0, drawn = 0, t0 = 0, rafId = 0, used = [], seed0 = o.seed || 1, px = 0, py = 0;
    function surfOf(s) { var sf = o.surf(s); if (used.indexOf(sf) < 0) used.push(sf); return sf; }
    function advance(target) {
      while (si < n && drawn < target) {
        var s = strokes[si], p = s.pts, m = p.length / 3;
        if (!st) { st = surfOf(s).begin(s.t, seed0 + si); k = 0; }
        while (k < m && (drawn < target || k < 2)) { st.add(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]); if (k) drawn += Math.hypot(p[k * 3] - p[k * 3 - 3], p[k * 3 + 1] - p[k * 3 - 2]); px = p[k * 3]; py = p[k * 3 + 1]; k++; }
        if (k >= m) { st.end(); st = null; si++; drawn += travel; } else break;
      }
      for (var u = 0; u < used.length; u++) used[u].flush();
    }
    function finish() { if (ctl.done) return; ctl.done = true; if (o.tip) o.tip(px, py, false, true); if (o.done) o.done(); }
    function frame(t) {
      if (ctl.done) return;
      if (!t0) t0 = t;
      var u = Math.min(1, (t - t0) / Math.max(1, o.dur || 1000));
      if (o.ease) u += (u * u * (3 - 2 * u) - u) * o.ease;
      advance(total * u + 0.01);
      if (o.tip && n) o.tip(px, py, !!st, false);
      if (si >= n || u >= 1) { advance(Infinity); finish(); } else rafId = requestAnimationFrame(frame);
    }
    ctl.skip = function () { if (ctl.done) return; cancelAnimationFrame(rafId); advance(Infinity); finish(); };
    ctl.stop = function () { cancelAnimationFrame(rafId); if (st) { st.end(); st = null; } ctl.done = true; };
    if (!n || reduce || o.instant) { advance(Infinity); finish(); } else rafId = requestAnimationFrame(frame);
    return ctl;
  }

  /* ---------- playing a pack: thousands of strokes, in order, over time ----------
     parts: [{ a, b, sf, share }]: strokes [a, b) of the pack on Surface sf. With shares, each part gets that share of the
     time, however many strokes it holds; without, time goes by length of line. A part may also carry sfs (a Surface for
     each kind of stroke the pack tells apart in pk.role), tm (when each of its strokes is laid, 0..1 through the part: it
     is then laid whole at that moment) and path (where the instrument is through the part: see PLAN.zigzag). o: dur (ms), instant, travel (units the pen
     is in the air between strokes), air (how much longer it is in the air for every unit it has to cross), carry(units) (in
     place of those two: how many ms the point takes to cross that far between two marks; never more than half the time
     goes on it), fly (with carry: the fastest the point is carried when that time has to be cut, units a ms), ease (0..1, how much each part eases in and out), easeAll (the same for the whole),
     tip(x, y, down, part, stroke, at), exact (the instrument is told where the point is to the pixel: on the mark being
     made, or on its way through the air to the next one. Where it shades faster than a frame can show, several strokes
     back and forth between one frame and the next, it is in the middle of those strokes, as a camera would catch it.
     at: { down, air: how far it is being carried, w: how much of that way it has come, lead: 0..1 while it is being
     brought over before the first mark, osc: 0..1 how much it is going back and forth }), smooth (ms, when not exact:
     the instrument is given the path of the work with the tremor taken out), lead (ms before the first mark, for the
     instrument to come over), progress(u), done().
     Returns { skip(), stop(), done }. */
  function playPack(pk, parts, o) {
    o = o || {};
    var xy = pk.xy, off = pk.off, travel = (o.travel == null ? 4 : o.travel) * 16, air = o.air || 0, carry = o.carry || null, xt = !!(o.tip && o.exact), N = 0, i, j, q, L, tot = 0, sh = 0, acc = 0, ex = 0, ey = 0, any = false, hp, g2;
    parts = parts.filter(function (p) { return p.b > p.a && p.sf; });
    parts.forEach(function (p) { p.g0 = N; N += p.b - p.a; p.g1 = N; sh += p.share || 0; });
    var cum = new Float64Array(N + 1), raw = new Float32Array(N), trv = new Float32Array(N), hopU = xt || carry ? new Float32Array(N) : null, inkU = xt ? new Float32Array(N) : null, dur = Math.max(1, o.dur || 1000);
    /* a part may set strokes aside to be laid in passing (skip): they take no time and the point does not go to them.
       lastPt: the last point of each stroke; prevG: the stroke before it that the point did go to */
    var from = null, skipG = null, lastPt = new Int32Array(N), prevG = new Int32Array(N), gl = -1, cf;
    parts.forEach(function (p) { if (p.skip && !skipG) skipG = new Uint8Array(N); });
    parts.forEach(function (p) {
      var sum = 0; p.ink = p.air = 0;
      /* after a stretch whose path was planned, the point sets out from where that path ended, not from the last mark laid */
      p.from = from; from = null;
      cf = p.carry || carry;
      for (q = p.a; q < p.b; q++) {
        g2 = p.g0 + q - p.a; j = off[q]; lastPt[g2] = off[q + 1] - 1; prevG[g2] = gl;
        if (p.skip && p.skip[q - p.a]) { skipG[g2] = 1; continue; }
        gl = g2;
        hp = any ? Math.hypot(xy[j * 2] - ex, xy[j * 2 + 1] - ey) : 0; if (hopU) hopU[g2] = hp / 16;
        L = 0; for (j = off[q] + 1; j < off[q + 1]; j++) L += Math.hypot(xy[j * 2] - xy[j * 2 - 2], xy[j * 2 + 1] - xy[j * 2 - 1]);
        j = off[q + 1] - 1; ex = xy[j * 2]; ey = xy[j * 2 + 1]; any = true; if (inkU) inkU[g2] = L / 16;
        if (cf) { trv[g2] = cf(hp / 16); p.air += trv[g2]; raw[g2] = L + 10; p.ink += L + 10; }   /* a mark takes a moment even if it is a dot */
        else { trv[g2] = travel + air * hp; raw[g2] = trv[g2] + L; sum += raw[g2]; }   /* further to go, longer in the air */
      }
      p.sum = sum || 1; tot += sum;
      if (p.path && p.path.length) { from = [p.path[p.path.length - 3] * 16, p.path[p.path.length - 2] * 16]; ex = from[0]; ey = from[1]; any = true; }
    });
    /* time in the air is given in ms: what is left of the time goes on the marks, by their length */
    if (carry) (sh ? parts.map(function (p) { return [p]; }) : [parts]).forEach(function (ps) {
      var ink = 0, a2 = 0, T = 0, f, rate;
      ps.forEach(function (p) { ink += p.ink; a2 += p.air; T += sh ? dur * (p.share || 0.02) / sh : 0; });
      if (!sh) T = dur;
      f = a2 > T * 0.5 ? T * 0.5 / a2 : 1;
      /* Hops that ask for more than half the time are cut down. Left to itself that falls on all of them alike, and a line
         of many dashes leaves the point two frames to cross the sheet. With o.fly the short hops give the most: no hop is
         cut below the time it takes at that speed, so a gap between dashes costs next to nothing and a long way is still
         seen to be flown. */
      if (f < 1 && o.fly > 0) {
        var B = T * 0.5, lo = 0, f0 = 0, f1 = 1, it2, m2, s2;
        ps.forEach(function (p) { for (i = p.g0; i < p.g1; i++) lo += Math.min(trv[i], hopU[i] / o.fly); });
        if (lo < B) {
          for (it2 = 0; it2 < 22; it2++) { m2 = (f0 + f1) / 2; s2 = 0; ps.forEach(function (p) { for (i = p.g0; i < p.g1; i++) s2 += Math.max(Math.min(trv[i], hopU[i] / o.fly), trv[i] * m2); }); if (s2 > B) f1 = m2; else f0 = m2; }
          ps.forEach(function (p) { for (i = p.g0; i < p.g1; i++) trv[i] = Math.max(Math.min(trv[i], hopU[i] / o.fly), trv[i] * f0); });
        } else ps.forEach(function (p) { for (i = p.g0; i < p.g1; i++) trv[i] = Math.min(trv[i], hopU[i] / o.fly) * B / lo; });
        a2 = B; f = 1;
      }
      rate = ink / Math.max(1, T - a2 * f);
      ps.forEach(function (p) { var sum = 0; for (i = p.g0; i < p.g1; i++) { trv[i] *= f * rate; raw[i] += trv[i]; sum += raw[i]; } p.sum = sum || 1; tot += sum; });
    });
    parts.forEach(function (p) {
      var wt = sh ? (p.share || 0.02) / sh : p.sum / (tot || 1), c0 = acc; p.c0 = c0;
      if (p.t0) { for (i = p.g0; i < p.g1; i++) cum[i + 1] = c0 + wt * p.t0[i - p.g0]; acc = c0 + wt; cum[p.g1] = acc; }   /* laid in lanes: see advance */
      else if (p.tm) { for (i = p.g0; i < p.g1; i++) cum[i + 1] = c0 + wt * p.tm[i - p.g0]; acc = c0 + wt; cum[p.g1] = acc; }
      else for (i = p.g0; i < p.g1; i++) { acc += raw[i] / p.sum * wt; cum[i + 1] = acc; }
      p.c1 = acc;
    });
    for (i = 1; i <= N; i++) cum[i] /= acc || 1;
    parts.forEach(function (p) { p.c0 /= acc || 1; p.c1 /= acc || 1; });
    var ctl = { done: false }, g = 0, k0 = 0, id = 0, pi = 0, t0 = 0, rafId = 0, lx = 0, ly = 0, down = false, inf = { mx: 0, my: 0, dx: 0, dy: 0, len: 0 };
    var lead = o.tip && o.lead ? o.lead : 0, sg = o.tip && o.smooth && !xt ? o.smooth : 0, TS = sg && sg < 30 ? 4 : 8, nT = 0, TX = null, TY = null, TD = null, tp = { x: 0, y: 0, down: 0, air: 0, w: 1, lead: 1, osc: 0 }, sm = { x: 0, y: 0, down: 0, spread: 0, lead: false }, HALF = 36, ta = { x: 0, y: 0 }, tb = { x: 0, y: 0 }, mn = { x: 0, y: 0, path: 0, planned: false };
    /* the stroke the pen is on, for whoever moves the instrument: its middle, the way it runs, how long it is */
    function note(qq) { var a = off[qq], b = off[qq + 1] - 1, x0 = xy[a * 2] / 16, y0 = xy[a * 2 + 1] / 16, x1 = xy[b * 2] / 16, y1 = xy[b * 2 + 1] / 16, l = Math.hypot(x1 - x0, y1 - y0); inf.mx = (x0 + x1) / 2; inf.my = (y0 + y1) / 2; inf.len = l; if (l > 0.5) { inf.dx = (x1 - x0) / l; inf.dy = (y1 - y0) / l; } }
    /* time, shaped: every part of the work starts gently, gathers pace and settles, as a hand does */
    function shape(u) {
      if (o.easeAll) u += (u * u * (3 - 2 * u) - u) * o.easeAll;
      if (!o.ease) return u; var i2, p2, c0, c1, t2;
      for (i2 = 0; i2 < parts.length; i2++) { p2 = parts[i2]; c0 = cum[p2.g0]; c1 = cum[p2.g1]; if (u <= c1 || i2 === parts.length - 1) { t2 = (u - c0) / (c1 - c0 || 1); t2 = t2 < 0 ? 0 : t2 > 1 ? 1 : t2; return c0 + (c1 - c0) * (t2 + (t2 * t2 * (3 - 2 * t2) - t2) * o.ease); } }
      return u;
    }
    /* strokes [qa, qe) of a part, each on the surface its kind is drawn on */
    function lay(p, qa, qe, used) {
      var rl = pk.role, s0 = qa, e2, sf;
      if (!p.sfs || !rl) { p.sf.pack(pk, qa, qe); if (used.indexOf(p.sf) < 0) used.push(p.sf); return; }
      while (s0 < qe) { e2 = s0 + 1; while (e2 < qe && rl[e2] === rl[s0]) e2++; sf = p.sfs[rl[s0]] || p.sf; sf.pack(pk, s0, e2); if (used.indexOf(sf) < 0) used.push(sf); s0 = e2; }
    }
    function sfOf(p, qq) { return p.sfs && pk.role ? p.sfs[pk.role[qq]] || p.sf : p.sf; }
    /* A part shaded in lanes: the point runs along its planned path, and each mark has a time at which it begins (t0) and one at
       which it is done (t1), both as shares of the part. Several marks grow at once, each as far as the point has come along it.
       tl: how much of the part is done. → true when all of it is. */
    function lane(p, tl, used) {
      var aq = p._aq || (p._aq = []), ak = p._ak || (p._ak = []), ai = p._ai || (p._ai = []), n0 = p._n | 0, cnt = p.b - p.a, qa = -1, z, qq, e2, s2, mm, kk, sf, id2;
      for (z = 0; z < aq.length; z++) {
        qq = aq[z]; e2 = p.t1[qq - p.a]; sf = sfOf(p, qq);
        if (e2 <= tl) { sf.part(pk, qq, ak[z], 1e9, ai[z]); if (used.indexOf(sf) < 0) used.push(sf); aq.splice(z, 1); ak.splice(z, 1); ai.splice(z, 1); z--; continue; }
        s2 = p.t0[qq - p.a]; mm = off[qq + 1] - off[qq]; kk = Math.min(mm - 1, Math.floor((tl - s2) / (e2 - s2) * (mm - 1)));
        if (kk > ak[z]) { sf.part(pk, qq, ak[z], kk, ai[z]); ak[z] = kk; if (used.indexOf(sf) < 0) used.push(sf); }
      }
      while (n0 < cnt && p.t0[n0] <= tl) {
        qq = p.a + n0; e2 = p.t1[n0];
        if (e2 <= tl) { if (qa < 0) qa = qq; }   /* begun and done within this frame: laid whole, with the ones beside it */
        else {
          if (qa >= 0) { lay(p, qa, qq, used); qa = -1; }
          s2 = p.t0[n0]; mm = off[qq + 1] - off[qq]; kk = Math.min(mm - 1, Math.floor((tl - s2) / (e2 - s2) * (mm - 1))); id2 = P.nextId();
          if (kk > 0) { sf = sfOf(p, qq); sf.part(pk, qq, 0, kk, id2); if (used.indexOf(sf) < 0) used.push(sf); }
          aq.push(qq); ak.push(kk); ai.push(id2);
        }
        n0++;
      }
      if (qa >= 0) lay(p, qa, p.a + n0, used);
      p._n = n0;
      return n0 >= cnt && !aq.length;
    }
    function advance(target) {
      var p, e, m, f, k, tr, used = [], sf;
      while (g < N) {
        p = parts[pi]; if (g >= p.g1) { pi++; continue; }
        if (p.t0) { if (lane(p, (target - p.c0) / (p.c1 - p.c0 || 1), used)) { g = p.g1; continue; } g = Math.min(p.g0 + p._n, p.g1 - 1); break; }
        q = p.a + g - p.g0;
        if (cum[g + 1] <= target) {
          if (k0) { sf = sfOf(p, q); sf.part(pk, q, k0, 1e9, id); if (used.indexOf(sf) < 0) used.push(sf); k0 = 0; g++; }
          e = g; while (e < p.g1 && cum[e + 1] <= target) e++;
          if (e > g) { lay(p, p.a + g - p.g0, p.a + e - p.g0, used); g = e; }
          j = off[p.a + g - p.g0] - 1; lx = xy[j * 2] / 16; ly = xy[j * 2 + 1] / 16; down = false; note(p.a + g - p.g0 - 1);
          continue;
        }
        if (p.tm) break;   /* worked over by a hand going up and down: a mark is laid whole, when the point reaches it */
        /* part of the stroke the pen is on */
        m = off[q + 1] - off[q]; tr = trv[g] / (raw[g] || 1); f = (target - cum[g]) / (cum[g + 1] - cum[g] || 1);
        f = tr >= 1 ? 0 : (f - tr) / (1 - tr); if (p.swing && f > 0 && f < 1) f += (f * f * (3 - 2 * f) - f) * p.swing;   /* a ruled line starts slowly, runs, and slows to its end */
        k = f <= 0 ? 0 : Math.min(m - 1, Math.floor(f * (m - 1)));
        if (k > k0) { if (!k0) id = P.nextId(); sf = sfOf(p, q); sf.part(pk, q, k0, k, id); if (used.indexOf(sf) < 0) used.push(sf); k0 = k; }
        j = off[q] + k0; lx = xy[j * 2] / 16; ly = xy[j * 2 + 1] / 16; down = f > 0; note(q);
        break;
      }
      for (i = 0; i < used.length; i++) used[i].flush();
    }
    /* where the point is when that much of the work is done, without drawing anything. Between strokes it is carried
       across from the end of one to the start of the next, not dropped there. */
    function tipAt(target, out) {
      var lo = 0, hi = N - 1, mid, gg, i2, p2 = parts[0], qq, m, tr, f, kf, k1, j2, jp, w2, fx, fy;
      /* where the path of the instrument was planned with the work, it is there */
      for (i2 = 0; i2 < parts.length; i2++) { p2 = parts[i2]; if (p2.path && p2.path.length && target >= p2.c0 && (target < p2.c1 || i2 === parts.length - 1)) return G.PLAN.pathAt(p2.path, (target - p2.c0) / (p2.c1 - p2.c0 || 1), out); }
      p2 = parts[0];
      if (target >= 1) { gg = N - 1; target = 1; } else { if (target < 0) target = 0; while (lo < hi) { mid = (lo + hi) >> 1; if (cum[mid + 1] <= target) lo = mid + 1; else hi = mid; } gg = lo; }
      if (skipG && skipG[gg]) { while (gg > 0 && skipG[gg]) gg--; target = cum[gg + 1]; }
      for (i2 = 0; i2 < parts.length; i2++) if (gg < parts[i2].g1) { p2 = parts[i2]; break; }
      qq = p2.a + gg - p2.g0; m = off[qq + 1] - off[qq]; j2 = off[qq];
      tr = trv[gg] / (raw[gg] || 1); f = (target - cum[gg]) / (cum[gg + 1] - cum[gg] || 1); f = f < 0 ? 0 : f > 1 ? 1 : f;
      if (f < tr || tr >= 1 || m < 2) {
        jp = prevG[gg] >= 0 ? lastPt[prevG[gg]] : j2;
        if (gg === p2.g0 && p2.from) { fx = p2.from[0]; fy = p2.from[1]; } else { fx = xy[jp * 2]; fy = xy[jp * 2 + 1]; }
        w2 = tr > 0 ? Math.min(1, f / tr) : 1; out.w = w2; out.air = hopU ? hopU[gg] : 0; w2 = w2 * w2 * (3 - 2 * w2);
        out.x = (fx + (xy[j2 * 2] - fx) * w2) / 16; out.y = (fy + (xy[j2 * 2 + 1] - fy) * w2) / 16; out.down = m < 2 && f >= tr ? 1 : 0;
      } else {
        kf = (f - tr) / (1 - tr); if (p2.swing) kf += (kf * kf * (3 - 2 * kf) - kf) * p2.swing;
        kf *= m - 1; k1 = Math.floor(kf); if (k1 >= m - 1) { k1 = m - 2; kf = m - 1; } kf -= k1; j2 += k1;
        out.x = (xy[j2 * 2] + (xy[j2 * 2 + 2] - xy[j2 * 2]) * kf) / 16; out.y = (xy[j2 * 2 + 1] + (xy[j2 * 2 + 3] - xy[j2 * 2 + 1]) * kf) / 16; out.down = 1; out.air = 0; out.w = 1;
      }
      return out;
    }
    /* Where the point is on average while the work goes from A to B (0..1), and how far it travels in that time. Each mark
       counts for as long as it takes; so does each crossing between two marks. */
    function mean(A, B, out) {
      var ga, gb, lo = 0, hi = N - 1, mid, gg, i2 = 0, p2, qq, c0, len, tr, fa, fb, u0, u1, wt, sx = 0, sy = 0, sw = 0, path = 0, ja, jb, jp, m, kf, k1, x, y;
      out.planned = false;
      /* a stretch whose path was planned, or whose lines are each drawn in one go, is shown as it is */
      for (gg = 0; gg < parts.length; gg++) { p2 = parts[gg]; if ((p2.exact || (p2.path && p2.path.length)) && B >= p2.c0 && A < p2.c1) { out.planned = true; return out; } }
      if (A < 0) A = 0; if (B > 1) B = 1;
      while (lo < hi) { mid = (lo + hi) >> 1; if (cum[mid + 1] <= A) lo = mid + 1; else hi = mid; } ga = lo;
      lo = ga; hi = N - 1; while (lo < hi) { mid = (lo + hi) >> 1; if (cum[mid + 1] <= B) lo = mid + 1; else hi = mid; } gb = lo;
      for (gg = ga; gg <= gb; gg++) {
        c0 = cum[gg]; len = cum[gg + 1] - c0; if (!(len > 0)) continue;
        while (i2 < parts.length - 1 && gg >= parts[i2].g1) i2++; p2 = parts[i2];
        qq = p2.a + gg - p2.g0; ja = off[qq]; jb = off[qq + 1] - 1; m = jb - ja + 1; jp = gg > p2.g0 ? ja - 1 : gg > 0 && i2 > 0 ? off[parts[i2 - 1].b] - 1 : ja;
        tr = trv[gg] / (raw[gg] || 1); fa = (A - c0) / len; fa = fa < 0 ? 0 : fa > 1 ? 1 : fa; fb = (B - c0) / len; fb = fb < 0 ? 0 : fb > 1 ? 1 : fb;
        if (tr > 0 && fa < tr) {   /* in the air, from the end of the last mark to the start of this one */
          u0 = fa / tr; u1 = (fb < tr ? fb : tr) / tr; wt = (u1 - u0) * tr * len; kf = (u0 + u1) / 2;
          sx += (xy[jp * 2] + (xy[ja * 2] - xy[jp * 2]) * kf) * wt; sy += (xy[jp * 2 + 1] + (xy[ja * 2 + 1] - xy[jp * 2 + 1]) * kf) * wt; sw += wt; path += (u1 - u0) * hopU[gg];
        }
        if (tr < 1 && fb > tr) {   /* on the paper, along the mark */
          u0 = ((fa > tr ? fa : tr) - tr) / (1 - tr); u1 = (fb - tr) / (1 - tr); wt = (u1 - u0) * (1 - tr) * len;
          if (m < 2) { x = xy[ja * 2]; y = xy[ja * 2 + 1]; }
          else { kf = (u0 + u1) / 2 * (m - 1); k1 = Math.floor(kf); if (k1 >= m - 1) { k1 = m - 2; } kf -= k1; k1 += ja; x = xy[k1 * 2] + (xy[k1 * 2 + 2] - xy[k1 * 2]) * kf; y = xy[k1 * 2 + 1] + (xy[k1 * 2 + 3] - xy[k1 * 2 + 1]) * kf; }
          sx += x * wt; sy += y * wt; sw += wt; path += (u1 - u0) * inkU[gg];
        }
      }
      if (sw > 0) { out.x = sx / sw / 16; out.y = sy / sw / 16; } else tipAt(A, out);
      out.path = path;
      return out;
    }
    /* the whole path of the point, noted every few ms before the work starts, and that path with the tremor taken out */
    function table() {
      nT = Math.ceil(dur / TS) + 1; TX = new Float32Array(nT); TY = new Float32Array(nT); TD = new Uint8Array(nT);
      for (var i2 = 0; i2 < nT; i2++) { tipAt(shape(Math.min(1, i2 * TS / dur)), tp); TX[i2] = tp.x; TY[i2] = tp.y; TD[i2] = tp.down; }
    }
    function smooth(el) {
      var c = el / TS, r = Math.ceil(2.6 * sg / TS), i0 = Math.round(c), sx = 0, sy = 0, sd = 0, sw = 0, v = 0, i2, ii, w, d, dx, dy;
      for (i2 = i0 - r; i2 <= i0 + r; i2++) { ii = i2 < 0 ? 0 : i2 > nT - 1 ? nT - 1 : i2; d = (i2 - c) * TS / sg; w = Math.exp(-0.5 * d * d); sx += TX[ii] * w; sy += TY[ii] * w; sd += TD[ii] * w; sw += w; }
      sm.x = sx / sw; sm.y = sy / sw; sm.down = sd / sw;
      for (i2 = i0 - r; i2 <= i0 + r; i2++) { ii = i2 < 0 ? 0 : i2 > nT - 1 ? nT - 1 : i2; d = (i2 - c) * TS / sg; w = Math.exp(-0.5 * d * d); dx = TX[ii] - sm.x; dy = TY[ii] - sm.y; v += w * (dx * dx + dy * dy); }
      sm.spread = Math.sqrt(v / sw); sm.lead = el < 0;
      return sm;
    }
    function finish() { if (ctl.done) return; ctl.done = true; if (o.tip) o.tip(lx, ly, false, null, inf); if (o.done) o.done(); }
    function frame(t) {
      if (ctl.done) return;
      if (!t0) t0 = t;
      var el = t - t0 - lead, u = el <= 0 ? 0 : Math.min(1, el / dur);
      if (el > 0) advance(shape(u));
      if (o.tip && N) {
        if (xt) {   /* the point is on the mark it is making, or on its way to the next: before the first it is in the air, coming over */
          tipAt(el > 0 ? shape(u) : 0, tp); tp.lead = lead && el < 0 ? 1 + el / lead : 1; tp.osc = 0; if (el <= 0) { tp.down = 0; tp.air = 0; tp.w = 1; }
          else {
            /* Does the point go somewhere in the next moment, or back and forth on the spot? How far it gets, over how far it
               travels, from a moment ago to a moment ahead. Going somewhere, it is shown where it is. Going back and forth
               faster than that, it is shown in the middle of what it is doing. */
            var A = shape(Math.max(0, (el - HALF) / dur)), B = shape(Math.min(1, (el + HALF) / dur)), R, oc;
            mean(A, B, mn);
            if (!mn.planned && mn.path > 1.5) {
              tipAt(A, ta); tipAt(B, tb); R = Math.hypot(tb.x - ta.x, tb.y - ta.y) / mn.path; oc = (1 - R - 0.4) / 0.3; oc = oc < 0 ? 0 : oc > 1 ? 1 : oc; oc = oc * oc * (3 - 2 * oc);
              if (oc > 0) { tp.osc = oc; tp.x += (mn.x - tp.x) * oc; tp.y += (mn.y - tp.y) * oc; tp.air *= 1 - oc; if (oc > 0.5) tp.down = 1; }
            }
          }
          o.tip(tp.x, tp.y, tp.down > 0, parts[Math.min(pi, parts.length - 1)], inf, tp);
        }
        else if (sg) { if (!TX) table(); smooth(el); o.tip(sm.x, sm.y, sm.down > 0.3, parts[Math.min(pi, parts.length - 1)], inf, sm); }
        else o.tip(lx, ly, down, parts[Math.min(pi, parts.length - 1)], inf);
      }
      if (o.progress) o.progress(u);
      if (g >= N || u >= 1) { advance(2); finish(); } else rafId = requestAnimationFrame(frame);
    }
    ctl.count = function () { return g; };   /* strokes laid so far */
    ctl.skip = function () { if (ctl.done) return; cancelAnimationFrame(rafId); advance(2); finish(); };
    ctl.stop = function () { cancelAnimationFrame(rafId); ctl.done = true; };
    if (!N || reduce || o.instant || !o.dur) { advance(2); finish(); } else rafId = requestAnimationFrame(frame);
    return ctl;
  }

  /* lay a pack down as fast as the device allows without freezing it: a few milliseconds of strokes, a frame, and again.
     parts as for playPack. o: done(), sync (all of it now). Returns { stop(), done } */
  function paintPack(pk, parts, o) {
    o = o || {};
    parts = parts.filter(function (p) { return p.b > p.a && p.sf; });
    var pi = 0, q = parts.length ? parts[0].a : 0, ctl = { done: false }, rafId = 0, CH = 500;
    function frame() {
      var t0 = now(), p, e, used = [], i;
      while (pi < parts.length && (o.sync || now() - t0 < 11)) {
        p = parts[pi]; if (q >= p.b) { pi++; if (pi < parts.length) q = parts[pi].a; continue; }
        e = Math.min(p.b, q + CH); p.sf.pack(pk, q, e); q = e; if (used.indexOf(p.sf) < 0) used.push(p.sf);
      }
      for (i = 0; i < used.length; i++) used[i].flush();
      if (pi >= parts.length) { ctl.done = true; if (o.done) o.done(); } else rafId = requestAnimationFrame(frame);
    }
    ctl.stop = function () { cancelAnimationFrame(rafId); ctl.done = true; };
    frame();
    return ctl;
  }

  /* ---------- drawn lettering ---------- */
  function face(id) { var f = G.LETTERS.FACES, i; for (i = 0; i < f.length; i++) if (f[i].id === id) return f[i]; return f[0]; }
  var WORDS = {}, SHARE = [0.1, 0.1, 0.24, 0.38, 0.18];
  /* a word, drawn. Returns at once with an element the size of the word; the drawing arrives when the typeface and the plan do.
     o: face, xh (css px), maxW, seed, rich, animate (ms), wait (ms to wait for the typeface), vpx, vpy, keepGuides,
        line (keep room under the baseline whether or not this word hangs below it, so words in a row share a baseline),
        onMeasure(ctl) once its size is known, onReady(ctl) once it can be played, onDone(). */
  /* an instrument that draws on the page and lies on it between times: a picture of it and of its shadow, moved by transforms
     alone so that following a line costs nothing to paint. Positions are CSS px inside whatever holds host. sc: CSS px per design px. */
  function hand(sc) {
    var host = el('span', { class: 'hand', 'aria-hidden': 'true' }), pics = {}, cur = null, x = 0, y = 0, a = 2.3, lift = 0.5, placed = false, raf = 0;
    function pic(kind, rgb) {
      var key = kind + '|' + (rgb ? rgb.join(',') : ''); if (pics[key]) return pics[key];
      var sp = G.TOOLS.get(kind, rgb ? { rgb: rgb } : null), q = sc / sp.R, b = cv(sp.cv.width * q, sp.cv.height * q), sh = cv(sp.sh.width * q, sp.sh.height * q);
      b.getContext('2d').drawImage(sp.cv, 0, 0, b.width, b.height); sh.getContext('2d').drawImage(sp.sh, 0, 0, sh.width, sh.height);
      b.className = 'hand-b'; sh.className = 'hand-s'; b.style.display = sh.style.display = 'none';
      b.style.left = -sp.tx * q + 'px'; b.style.top = -sp.ty * q + 'px'; b.style.transformOrigin = sp.tx * q + 'px ' + sp.ty * q + 'px';
      sh.style.left = -(sp.tx + sp.m) * q + 'px'; sh.style.top = -(sp.ty + sp.m) * q + 'px'; sh.style.transformOrigin = (sp.tx + sp.m) * q + 'px ' + (sp.ty + sp.m) * q + 'px';
      host.appendChild(sh); host.appendChild(b);
      return (pics[key] = { b: b, sh: sh });
    }
    function put() {
      if (!cur) return;
      cur.sh.style.transform = 'translate(' + (x + (4 + lift * 16) * sc * 0.5).toFixed(1) + 'px,' + (y + (3 + lift * 14) * sc * 0.5).toFixed(1) + 'px) rotate(' + (a + 0.085 + lift * 0.05).toFixed(3) + 'rad)';
      cur.sh.style.opacity = (0.62 - lift * 0.25).toFixed(2);
      cur.b.style.transform = 'translate(' + x.toFixed(1) + 'px,' + (y - lift * 7 * sc).toFixed(1) + 'px) rotate(' + a.toFixed(3) + 'rad)';
    }
    var me = { el: host, sc: sc };
    /* which instrument is in the hand */
    me.take = function (kind, rgb) { var p = pic(kind || 'hb', rgb); if (p === cur) return; if (cur) { cur.b.style.display = cur.sh.style.display = 'none'; } cur = p; p.b.style.display = p.sh.style.display = 'block'; put(); };
    /* move toward a point: f is how much of the way to go this frame (1 = be there) */
    me.to = function (tx, ty, tl, ta, f) {
      cancelAnimationFrame(raf); raf = 0;
      if (!placed || f >= 1) { x = tx; y = ty; lift = tl; a = ta; placed = true; } else { x += (tx - x) * f; y += (ty - y) * f; lift += (tl - lift) * f; a += (ta - a) * f; }
      put();
    };
    /* glide to a place and lie down there */
    me.rest = function (tx, ty, ta, now, tl) {
      cancelAnimationFrame(raf); tl = tl || 0;   /* tl: held this far above the paper at the end, not laid down */
      if (now || reduce || !placed) { x = tx; y = ty; a = ta; lift = tl; placed = true; put(); return; }
      var t0 = 0, x0 = x, y0 = y, a0 = a, l0 = lift, ms = Math.max(360, Math.min(780, 260 + Math.hypot(tx - x, ty - y) * 0.5)), step = function (t) {
        if (!t0) t0 = t; var u = Math.min(1, (t - t0) / ms), e = u * u * (3 - 2 * u);
        x = x0 + (tx - x0) * e; y = y0 + (ty - y0) * e; a = a0 + (ta - a0) * e; lift = Math.max(l0 * (1 - e) + tl * e, 0.8 * Math.sin(Math.PI * u)); put();   /* it is lifted clear on the way and set down at the end */
        if (u < 1) raf = requestAnimationFrame(step); else { lift = tl; put(); raf = 0; }
      };
      raf = requestAnimationFrame(step);
    };
    me.stop = function () { cancelAnimationFrame(raf); raf = 0; };
    /* come into view, or go */
    me.show = function (on) { host.style.opacity = on ? 1 : 0; };
    me.at = function () { return placed ? [x, y, a] : null; };
    return me;
  }
  /* Where the point of an instrument is, given where the work is. A line is followed closely, a hair behind. Between lines
     the point is carried across, lifted. Shading is thousands of short strokes, far too many a second to follow one by one,
     so there the point rocks along the hatching, about the middle of the patch being shaded, and drifts as the work moves on. */
  function glider() {
    var x = 0, y = 0, cx0 = 0, cy0 = 0, lift = 0.4, ph = 0, on = false, last = 0, ux = 0.7, uy = -0.7, amp = 6, me = { x: 0, y: 0, lift: 0.4, sway: 0 };
    function k(dt, tau) { return 1 - Math.exp(-dt / tau); }
    me.reset = function () { on = false; };
    /* start from where the instrument is lying, so its first move is a glide from there */
    me.seat = function (px, py) { x = cx0 = px; y = cy0 = py; on = true; lift = 0.42; last = 0; };
    me.dab = false;   /* shading with dots: the point taps about the patch, it does not rock */
    /* tx, ty: the point being drawn. down: on the paper. s: the stroke (middle, direction, length) when shading, else null. t: ms */
    me.feed = function (tx, ty, down, s, t) {
      var dt = on ? Math.min(60, Math.max(1, t - last)) : 16, gx, gy, sg, far; last = t;
      if (!on) { x = cx0 = tx; y = cy0 = ty; on = true; lift = down ? 0 : 0.4; }
      if (s && me.dab) {
        cx0 += (s.mx - cx0) * k(dt, 120); cy0 += (s.my - cy0) * k(dt, 120); ph += dt * 0.05;
        gx = cx0 + 5 * Math.sin(ph * 0.37) + 2.4 * Math.sin(ph * 1.13 + 1); gy = cy0 + 4 * Math.cos(ph * 0.29 + 0.4) + 2.4 * Math.sin(ph * 0.91);
        x += (gx - x) * k(dt, 44); y += (gy - y) * k(dt, 44);
        lift = 0.07 + 0.07 * Math.sin(ph * 1.9); me.sway = 0;
      } else if (s) {
        cx0 += (s.mx - cx0) * k(dt, 150); cy0 += (s.my - cy0) * k(dt, 150);
        if (s.dx || s.dy) { sg = s.dx * ux + s.dy * uy < 0 ? -1 : 1; ux += (sg * s.dx - ux) * k(dt, 240); uy += (sg * s.dy - uy) * k(dt, 240); }
        amp += (Math.min(15, Math.max(3.5, s.len * 0.46)) - amp) * k(dt, 220);
        ph += dt * 0.047;
        gx = cx0 + ux * amp * Math.sin(ph) - uy * 2.4 * Math.sin(ph * 0.31 + 1.3); gy = cy0 + uy * amp * Math.sin(ph) + ux * 2.4 * Math.sin(ph * 0.31 + 1.3);
        x += (gx - x) * k(dt, 34); y += (gy - y) * k(dt, 34);
        lift += ((down ? 0 : 0.1) - lift) * k(dt, 90); me.sway = 0.05 * Math.sin(ph);
      } else {
        far = Math.hypot(tx - x, ty - y);
        x += (tx - x) * k(dt, down && far < 40 ? 20 : 62); y += (ty - y) * k(dt, down && far < 40 ? 20 : 62); cx0 = x; cy0 = y;
        lift += ((down ? (far > 22 ? 0.3 : 0) : 0.42) - lift) * k(dt, down ? 42 : 80); me.sway *= 0.9;
      }
      me.x = x; me.y = y; me.lift = lift < 0.004 ? 0 : lift;
      return me;
    };
    return me;
  }
  /* Holds an instrument to the work (see playPack's exact). The point is where the mark is being made, to the pixel: it
     does not lag, rock or cut a corner. What gives is the hand. It holds the instrument some way up the shaft and comes
     after the point a little late, so when the point darts about a patch of shading the far end stays almost still and
     the instrument turns about it, as it does in fingers. Between marks the point is carried across in the air, the
     higher the further it has to go, and is back on the paper where the next mark starts. HA: the angle it is held at.
     pick: ms to bring it over from where it lies, when the work does not say. reach: how far up the shaft the hand is,
     in design px. sway: the most it turns either way, radians. slow: how late the hand follows, ms. */
  function follower(hd, HA) {
    var on = false, t0 = 0, from = null, last = 0, gx = 0, gy = 0, led = false, me = { pick: 420, reach: 200, sway: 0.15, slow: 70 };
    me.reset = function () { on = false; };
    /* x, y: where the point is, in the instrument's own px. down: it is on the paper. hop: how far it is being carried
       when it is not, px. w: how much of that way it has come, 0..1. lead: 0..1 while it is brought over to begin. */
    me.go = function (x, y, down, hop, w, lead) {
      var t = now(), dt = on ? Math.min(60, Math.max(1, t - last)) : 16, D = me.reach * hd.sc, ux = Math.sin(HA), uy = -Math.cos(HA), f, e, b, a, da, lift = 0;
      if (!on) { on = true; t0 = t; from = hd.at(); gx = x + ux * D; gy = y + uy * D; led = lead != null && lead < 1; }
      last = t;
      f = 1 - Math.exp(-dt / me.slow); gx += (x + ux * D - gx) * f; gy += (y + uy * D - gy) * f;
      da = Math.atan2(gx - x, -(gy - y)) - HA; if (da > Math.PI) da -= 2 * Math.PI; else if (da < -Math.PI) da += 2 * Math.PI;
      a = HA + me.sway * Math.tanh(da / me.sway);
      if (!down && hop > 5) { e = Math.min(1, (hop - 5) / 80); lift = (0.1 + 0.6 * e) * Math.sin(Math.PI * (w == null ? 0.5 : w)); }
      if (from) {
        e = led ? lead : (t - t0) / me.pick;
        if (!(e < 1)) from = null;
        else { b = e * e * (3 - 2 * e); x = from[0] + (x - from[0]) * b; y = from[1] + (y - from[1]) * b; a = from[2] + (a - from[2]) * b; lift = Math.max(lift * b, 0.9 * Math.sin(Math.PI * e)); }
      }
      hd.to(x, y, lift, a, 1);
    };
    return me;
  }
  function kindOf(t, role) { var nm = typeof t === 'string' ? t : (t && (t.base || t.name)) || ''; return role === 'guide' || /sanguine|guide/i.test(nm) ? 'guide' : /white|chalk/i.test(nm) ? 'white' : /ink/i.test(nm) ? 'pen' : /[2468]B/.test(nm) ? 'b4' : 'hb'; }

  /* which of the two ways the lettering is drawn: '' sketched in strokes, 'rule' ruled */
  var LOOK = /[?&]look=rule/.test(location.search) ? 'rule' : '';
  /* ---------- words written by hand ----------
     A label is set in type where it belongs, so the page lays it out and a screen reader reads it. Then the middle line of
     every letter is found and a pen or a pencil goes over those lines, and the type itself is not shown: lettering as it is
     written on a drawing, each word a few strokes. */
  /* written words wait for a moment when nothing else is being drawn */
  var idleQ = [], idleOn = false;
  function idleRun(d) { idleOn = false; var t0 = now(), f; while (idleQ.length && (d && d.timeRemaining ? d.timeRemaining() > 2 || d.didTimeout : now() - t0 < 6) && now() - t0 < 12) { f = idleQ.shift(); try { f(); } catch (e) {} } if (idleQ.length) idleAsk(); }
  function idleAsk() { if (idleOn) return; idleOn = true; if (G.requestIdleCallback) G.requestIdleCallback(idleRun, { timeout: 1200 }); else setTimeout(idleRun, 30); }
  function idle(fn) { idleQ.push(fn); idleAsk(); }
  var UI = '"Libre Franklin", "Kantumruy Pro", "Helvetica Neue", Arial, sans-serif', EM = 64, GLYPHS = {};
  /* wear the letters down to lines one pixel wide (Zhang and Suen) */
  function thin(M, w, h) {
    var del = [], it = 0, chg = true, pass, x, y, i, p2, p3, p4, p5, p6, p7, p8, p9, B, A;
    while (chg && it++ < 40) {
      chg = false;
      for (pass = 0; pass < 2; pass++) {
        del.length = 0;
        for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
          i = y * w + x; if (!M[i]) continue;
          p2 = M[i - w]; p3 = M[i - w + 1]; p4 = M[i + 1]; p5 = M[i + w + 1]; p6 = M[i + w]; p7 = M[i + w - 1]; p8 = M[i - 1]; p9 = M[i - w - 1];
          B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9; if (B < 2 || B > 6) continue;
          A = (!p2 && p3) + (!p3 && p4) + (!p4 && p5) + (!p5 && p6) + (!p6 && p7) + (!p7 && p8) + (!p8 && p9) + (!p9 && p2); if (A !== 1) continue;
          if (pass ? p2 * p4 * p8 || p2 * p6 * p8 : p2 * p4 * p6 || p4 * p6 * p8) continue;
          del.push(i);
        }
        if (del.length) { chg = true; for (i = 0; i < del.length; i++) M[del[i]] = 0; }
      }
    }
  }
  /* follow the thinned letters end to end. A line goes straight on through a crossing, as a hand does, and what branches off is
     its own stroke, starting on the line it leaves. Stubs left where a thick stroke ended are dropped. */
  function midlines(M, w, h, stub) {
    var n = w * h, seen = new Uint8Array(n), OFF = [-w, 1, w, -1, -w + 1, w + 1, w - 1, -w - 1], out = [], i, q, x, y, j;
    function deg(i) { var c = 0, q; for (q = 0; q < 8; q++) if (M[i + OFF[q]]) c++; return c; }
    function walk(s, from) {
      var pts = from >= 0 ? [from, s] : [s], c = s, guard = 0, k, dx, dy, ax, ay, best, bs, sc, q, j, joined = false;
      seen[s] = 1;
      while (guard++ < 30000) {
        k = pts[Math.max(0, pts.length - 5)]; dx = (c % w) - (k % w); dy = ((c / w) | 0) - ((k / w) | 0); best = -1; bs = -1e9;
        for (q = 0; q < 8; q++) {
          j = c + OFF[q]; if (!M[j] || seen[j]) continue;
          ax = (j % w) - (c % w); ay = ((j / w) | 0) - ((c / w) | 0); sc = (dx * ax + dy * ay) / ((Math.hypot(dx, dy) || 1) * Math.hypot(ax, ay)) + (q < 4 ? 0.15 : 0);
          if (sc > bs) { bs = sc; best = j; }
        }
        if (best < 0) break;
        seen[best] = 1; pts.push(best); c = best;
      }
      /* an end that comes up against a line already there is joined to it: a bowl closes, a branch meets its stem */
      if (pts.length > 3) for (q = 0; q < 8; q++) { j = c + OFF[q]; if (M[j] && seen[j] && pts.lastIndexOf(j, pts.length - 1) < Math.max(0, pts.length - 4) && (pts.indexOf(j) < 0 || pts.indexOf(j) < pts.length - 6)) { pts.push(j); joined = true; break; } }
      return { pts: pts, hung: from >= 0, joined: joined };
    }
    var starts = [];
    for (x = 1; x < w - 1; x++) for (y = 1; y < h - 1; y++) { i = y * w + x; if (M[i] && deg(i) === 1) starts.push(i); }
    function take(c) { if (!((c.hung !== c.joined) && c.pts.length < stub)) out.push(c.pts); }
    starts.forEach(function (s) { if (!seen[s]) take(walk(s, -1)); });
    var more = true, guard = 0;
    while (more && guard++ < 400) {
      more = false;
      for (x = 1; x < w - 1; x++) for (y = 1; y < h - 1; y++) {
        i = y * w + x; if (!M[i] || seen[i]) continue;
        for (q = 0; q < 8; q++) { j = i + OFF[q]; if (M[j] && seen[j]) { take(walk(i, j)); more = true; break; } }
      }
    }
    for (x = 1; x < w - 1; x++) for (y = 1; y < h - 1; y++) { i = y * w + x; if (M[i] && !seen[i]) take(walk(i, -1)); }
    return out;
  }
  /* the strokes of one word, in ems from the start of its baseline; made once for each word and weight */
  function glyphs(text, weight) {
    var key = weight + '|' + text; if (GLYPHS[key]) return GLYPHS[key];
    var c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), f = weight + ' ' + EM + 'px ' + UI, pad = 10;
    x.font = f; var m = x.measureText(text), w = Math.ceil(m.width + (m.actualBoundingBoxLeft || 0) + pad * 2 + 8), up = Math.ceil(EM * 1.02), h = up + Math.ceil(EM * 0.34) + pad * 2;
    c.width = w; c.height = h; x.font = f; x.fillStyle = '#000'; x.textBaseline = 'alphabetic'; x.fillText(text, pad, pad + up);
    var d = x.getImageData(0, 0, w, h).data, M = new Uint8Array(w * h), i, area = 0, len = 0;
    for (i = 0; i < w * h; i++) if (d[i * 4 + 3] > 120) { M[i] = 1; area++; }
    var M0 = M.slice(), seen = new Uint8Array(w * h), st = [], j, c2, has, sx, sy, cn, q2, NB = [-w, 1, w, -1];
    thin(M, w, h);
    /* thinning can wear a small round mark, a full stop or the dot of an i, away to nothing: every mark keeps at least its middle */
    for (i = 0; i < w * h; i++) if (M0[i] && !seen[i]) {
      st.length = 0; st.push(i); seen[i] = 1; has = false; sx = sy = cn = 0;
      while (st.length) { c2 = st.pop(); if (M[c2]) has = true; sx += c2 % w; sy += (c2 / w) | 0; cn++; for (q2 = 0; q2 < 4; q2++) { j = c2 + NB[q2]; if (j >= 0 && j < w * h && M0[j] && !seen[j]) { seen[j] = 1; st.push(j); } } }
      if (!has && cn > 3) M[Math.round(sy / cn) * w + Math.round(sx / cn)] = 1;
    }
    for (i = 0; i < w * h; i++) len += M[i];
    var stem = len ? area / len : 6, lines = midlines(M, w, h, Math.max(3, stem * 0.95)).map(function (ch) {
      /* pixels to a smooth path: each point takes the mean of its neighbours along the line, and one in three is kept */
      var n = ch.length, pts = [], r = n > 8 ? 2 : n > 4 ? 1 : 0, closed = n > 6 && ch[0] === ch[n - 1], a, b, k, sx, sy, cnt, e;
      for (a = 0; a < n; a++) {
        sx = sy = cnt = 0;
        for (b = -r; b <= r; b++) { k = a + b; if (closed) k = ((k % (n - 1)) + (n - 1)) % (n - 1); else if (k < 0 || k >= n) continue; e = ch[k]; sx += e % w; sy += (e / w) | 0; cnt++; }
        if (!closed && (a === 0 || a === n - 1)) { sx = ch[a] % w; sy = (ch[a] / w) | 0; cnt = 1; }
        if (a % 3 === 0 || a === n - 1) pts.push([(sx / cnt + 0.5 - pad) / EM, (sy / cnt + 0.5 - pad - up) / EM]);
      }
      return pts;
    });
    return (GLYPHS[key] = { lines: lines, w: m.width / EM, stem: stem / EM });
  }
  var WKIND = {
    /* [tool, how broad its line is for the weight of the letters, pressure, wobble (px for each 16 px of type)] */
    ink: [{ base: 'ink', rgb: [24, 26, 32] }, 1, 0.84, 0.2],
    pencil: [{ base: '2B', film: 0.7, cov: [0.5, 1], flow: 0.95, gamma: 0.8 }, 1.1, 0.86, 0.26],
    soft: [{ base: '4B', film: 0.7, cov: [0.5, 1], flow: 0.96, gamma: 0.8 }, 1.12, 0.9, 0.26]
  };
  /* written(text, { size (px), weight, kind: 'ink' | 'pencil' | 'soft', rgb, seed, lh }) → a span that holds the words */
  function written(text, o) {
    o = o || {};
    var kh = G.KM && G.KM.tr(text);
    if (kh) return el('span', { class: 'wr km-wr', style: 'font:' + (o.weight || 500) + ' ' + (o.size || 14) + 'px/1.6 ' + UI, text: kh });
    var size = o.size || 14, weight = o.weight || 500, kind = WKIND[o.kind || 'ink'], lh = o.lh || 1.3, host = el('span', { class: 'wr', style: 'font:' + weight + ' ' + size + 'px/' + lh + ' ' + UI + ';word-spacing:.1em' }), spans = [], seed = o.seed || hashStr(text);
    text.split(' ').forEach(function (wd, i) { if (!wd) return; if (i) host.appendChild(document.createTextNode(' ')); var sp = el('span', { class: 'wr-w', text: wd }); spans.push(sp); host.appendChild(sp); });
    setTimeout(function () { host.classList.add('late'); }, 6000);   /* if the pen never comes, the type is shown */
    G.LETTERS.ready(UI, weight, 1800, text).then(function () {
      idle(function () {
        var probe = document.createElement('canvas').getContext('2d'); probe.font = weight + ' 100px ' + UI;
        var pm = probe.measureText('Hxg'), A = (pm.fontBoundingBoxAscent || 96) / 100, D = (pm.fontBoundingBoxDescent || 26) / 100, base = ((lh - (A + D)) / 2 + A) * size, padX = Math.ceil(size * 0.2) + 2, top = Math.ceil(size * 0.2), tool = o.rgb ? Object.assign({}, kind[0], { rgb: o.rgb }) : kind[0], drift = P.noise1 ? P.noise1(seed) : null;
        spans.forEach(function (sp, si) {
          var wd = sp.textContent;
          idle(function () {
            if (!host.isConnected && !o.loose) return;
            var g = glyphs(wd, weight), w = Math.ceil(g.w * size + padX * 2), h = Math.ceil(lh * size + top * 2), c = cv(w, h), pen = new Pen(seed + si * 13), T = Math.max(0.5, g.stem * size * kind[1] * (o.gain || 1) / (0.76 * P.tool(tool).tip)), lift = (pen.r() - 0.5) * size * 0.035;
            g.lines.forEach(function (ln) {
              var ideal = ln.map(function (p) { return { x: padX + p[0] * size, y: top + base + p[1] * size + lift }; });
              /* a full stop or the dot of an i: a touch of the pen, never left out */
              var span = Math.hypot(ideal[ideal.length - 1].x - ideal[0].x, ideal[ideal.length - 1].y - ideal[0].y), dot = ideal.length < 3 && span < size * 0.09, cxm, cym, dr;
              if (dot) { cxm = (ideal[0].x + ideal[ideal.length - 1].x) / 2; cym = (ideal[0].y + ideal[ideal.length - 1].y) / 2; dr = Math.max(0.35, size * 0.022); pen.out.push({ t: tool, layer: 1, pts: new Float32Array([cxm - dr, cym - dr * 0.3, 1, cxm, cym, 1, cxm + dr, cym + dr * 0.3, 1]) }); return; }
              pen.push(ideal, tool, { press: kind[2] * (0.94 + 0.12 * pen.r()), wobble: kind[3] * size / 16, taper: Math.max(1.2, size * 0.12), step: Math.max(0.7, size * 0.07) });
            });
            lay(cx(c), pen.out, 1, T);
            c.className = 'wr-c'; c.style.left = -padX + 'px'; c.style.top = -top + 'px'; c.setAttribute('aria-hidden', 'true'); sp.appendChild(c); sp.classList.add('on');
          });
        });
      });
    });
    return host;
  }

  /* A word taken off the paper the way it went on: an eraser works along it in strokes up and down, and every mark goes
     as the eraser passes over it. Each mark is gone over with an eraser no wider than the mark, so what is left at any
     moment is still made of lines. alpha: how clean the eraser leaves the paper (under 1, a ghost of the word stays).
     → { n, done, x0, x1: where the work starts and ends, in px from the left of the word; start(): where the eraser begins,
         { x, y } in px from the top left of the word; reach(x): take off everything the eraser passes on its way to x, and
         say where it is now } */
  function lifter(W, m, k, top, cxs, bold, alpha) {
    var pk = W.pack, off = pk.off, xy = pk.xy, rl = pk.role, sc = k * S / 16, TIPS = G.PLAN.TIPS, DS = W.xh * 0.44, items = [], NAME = ['guide', 'line', 'fill'], q, j, a, e, s0, L;
    W.ph.forEach(function (p) {
      for (q = p.a; q < p.b; q++) {
        var role = rl ? NAME[rl[q]] : p.role, guide = role === 'guide', c = guide ? 0 : 1, wd = (P.tool(pk.tools[pk.tool[q]]).tip * 0.76 * k * (TIPS[role] || 1) * (guide ? 1.15 : bold) + 0.9) * S;
        a = off[q]; e = off[q + 1]; if (e <= a) continue;
        /* a long line comes off in pieces, as the eraser gets to them */
        s0 = a; L = 0;
        for (j = a + 1; j < e - 1; j++) { L += Math.hypot(xy[j * 2] - xy[j * 2 - 2], xy[j * 2 + 1] - xy[j * 2 - 1]) / 16; if (L > DS) { items.push({ a: s0, e: j + 1, w: wd, c: c }); s0 = j; L = 0; } }
        items.push({ a: s0, e: e, w: wd, c: c });
      }
    });
    var n = items.length, mx = new Float32Array(n), my = new Float32Array(n), ex = new Float32Array(n), ey = new Float32Array(n), ne = 0, order = new Uint32Array(n), tms = new Float32Array(n), pos = { x: 0, y: 0, down: 0 }, i, md, Z, zt;
    for (i = 0; i < n; i++) { md = (items[i].a + items[i].e - 1) >> 1; mx[i] = xy[md * 2] / 16; my[i] = xy[md * 2 + 1] / 16; order[i] = i; if (items[i].c) { ex[ne] = mx[i]; ey[ne] = my[i]; ne++; } }
    /* the eraser goes as far up and down as the letters do, and takes the ends of the construction lines at its turns */
    Z = G.PLAN.zigzag(n, mx, my, { ds: DS, ang: 1.3, y0: m.base, ex: ex, ey: ey, ne: ne, vmin: DS * 0.8, tmin: W.xh * 0.5, pad: DS * 0.2 }); zt = Z.t;
    Array.prototype.sort.call(order, function (p1, p2) { return zt[p1] - zt[p2] || p1 - p2; });
    for (i = 0; i < n; i++) tms[i] = zt[order[i]];
    var me = { n: n, done: 0, t: 0, x0: (Z.s0 - m.xs[0]) * k, x1: (Z.s1 - m.xs[0]) * k };
    function where(t) { Z.at(t, pos); return { x: (pos.x - m.xs[0]) * k, y: (pos.y - top) * k }; }
    function to(cnt) {
      if (cnt <= me.done) return;
      var ci, i2, it, c2, any, j2;
      for (ci = 0; ci < 2; ci++) {
        c2 = cxs[ci]; any = false;
        for (i2 = me.done; i2 < cnt; i2++) {
          it = items[order[i2]]; if (it.c !== ci) continue;
          if (!any) { any = true; c2.save(); c2.globalCompositeOperation = 'destination-out'; c2.globalAlpha = alpha == null ? 1 : alpha; c2.lineCap = c2.lineJoin = 'round'; c2.strokeStyle = '#000'; }
          c2.lineWidth = it.w; c2.beginPath(); c2.moveTo(xy[it.a * 2] * sc, xy[it.a * 2 + 1] * sc);
          for (j2 = it.a + 1; j2 < it.e; j2++) c2.lineTo(xy[j2 * 2] * sc, xy[j2 * 2 + 1] * sc);
          if (it.e - it.a < 2) c2.lineTo(xy[it.a * 2] * sc + 0.2, xy[it.a * 2 + 1] * sc);
          c2.stroke();
        }
        if (any) c2.restore();
      }
      me.done = cnt;
    }
    me.start = function () { return where(0); };
    me.reach = function (x) {
      var t = Z.timeAt(x / k + m.xs[0]), cnt = me.done;
      if (t > me.t) me.t = t;
      while (cnt < n && tms[cnt] <= me.t) cnt++;
      to(cnt);
      return where(me.t);
    };
    return me;
  }

  function word(text, o) {
    o = o || {};
    var f = face(o.face || 'grotesque'), host = el('span', { class: 'word', role: 'img', 'aria-label': text }), ctl = { el: host, play: null, run: null, runs: [], dead: false, face: f };
    ctl.kill = function () { ctl.dead = true; ctl.runs.forEach(function (r) { if (r) r.stop(); }); };
    ctl.ready = G.LETTERS.ready(f.family, f.weight, o.wait == null ? 1500 : o.wait, f.caps ? text.toUpperCase() : text).then(function () {
      if (ctl.dead) return null;
      var xh = o.xh || 34, XH = Math.round(P.clamp(xh * (o.detail || 1.25), o.minXH || 46, o.maxXH || 132)), m = G.LETTERS.read(f.caps ? text.toUpperCase() : text, f.family, f.weight, XH, f.caps), k = xh / XH, tw = m.xs[m.xs.length - 1] - m.xs[0];
      if (o.fitW) k = P.clamp(o.fitW / tw, k * (o.shrink || 0.8), k * (o.grow || 1.25));   /* condensed and wide faces both fill the line */
      if (o.maxW && tw * k > o.maxW) k = o.maxW / tw;
      var top = m.base - Math.max(m.asc, m.cap), bot = m.base + (o.line || m.hasDesc ? m.desc : 0);
      ctl.k = k; ctl.xh = XH * k; ctl.w = tw * k; ctl.h = (bot - top) * k; ctl.up = (m.base - top) * k; ctl.down = (bot - m.base) * k; ctl.cap = m.cap * k;
      host.style.width = Math.ceil(ctl.w) + 'px'; host.style.height = Math.ceil(ctl.h) + 'px';
      if (o.onMeasure) o.onMeasure(ctl);
      var opt = { seed: o.seed || 5, rich: !!o.rich, guides: o.guides, sweep: !!o.sweep, vpx: o.vpx == null ? null : m.xs[0] + o.vpx * tw, vpy: o.vpy || null, k: Math.round(k * 50) / 50, look: o.look || LOOK, wine: o.wine || null, htop: o.htop || 0, sect: o.sect || 0, norule: !!o.norule, diag: o.diag, pace: o.pace || null };
      var key = [text, f.id, XH, opt.seed, opt.rich ? 1 : 0, o.guides === false ? 0 : 1, o.vpx, o.vpy, opt.sweep ? 1 : 0, opt.k, opt.look, opt.wine ? opt.wine.join(',') : '', opt.htop, opt.sect, opt.norule ? 1 : 0, opt.diag === false ? 0 : 1, opt.pace ? JSON.stringify(opt.pace) : ''].join('|'), bold = o.bold || 1;
      return (WORDS[key] || (WORDS[key] = work({ op: 'word', m: m, style: f.style, o: opt }))).then(function (W) {
        if (ctl.dead) return null;
        var w = Math.ceil(W.w * k), h = Math.ceil(W.h * k), g = cv(w, h), d = cv(w, h), gc = cx(g), dc = cx(d);
        ctl.strokes = W.strokes; g.className = 'word-g'; g.style.left = d.style.left = -(m.xs[0] * k) + 'px'; g.style.top = d.style.top = -(top * k) + 'px';
        host.appendChild(g); host.appendChild(d);
        var sfs = bold === 1 ? G.PLAN.surfaces({ guide: gc, draw: dc }, S * k, S, 1.15) : { guide: P.surface(gc, S * k, S, S * k * G.PLAN.TIPS.guide * 1.15), line: P.surface(dc, S * k, S, S * k * G.PLAN.TIPS.line * bold), fill: P.surface(dc, S * k, S, S * k * G.PLAN.TIPS.fill * bold) };
        /* Draws the word over ms. A word planned for a hand that can be seen (sweep) knows how long each stretch of it
           takes: leave ms out to have it at that pace. Such a word drawn in two pencils is played a pencil at a time:
           pass says which (0, then 1), and the second may be started while the first is still at work further along. */
        ctl.play = function (ms, done, lead, pass) {
          var sw = !!W.passes, ps = sw && pass != null ? W.passes[pass] : null, nom = ps ? ps.ms : sw ? W.ms : 0, slot = ps ? pass : 0, first = !ps || pass === 0, last = !ps || pass === W.passes.length - 1, pace;
          if (ms == null) ms = reduce ? 0 : nom;
          pace = nom && ms ? ms / nom : 1;
          if (first) { ctl.runs.forEach(function (r) { if (r) r.stop(); }); ctl.runs = []; gc.clearRect(0, 0, g.width, g.height); dc.clearRect(0, 0, d.width, d.height); P.release(gc); P.release(dc); g.style.opacity = 1; ctl.prog = []; }
          else if (ctl.runs[slot]) ctl.runs[slot].stop();
          var RL = W.pack.role ? [sfs.guide, sfs.line, sfs.fill] : null, quick = function (u) { return G.PLAN.hopMs(u / W.xh, 1) * pace; };
          var parts = W.ph.map(function (p, i) { var tl = W.pack.tools[W.pack.tool[p.a]]; return { a: p.a, b: p.b, sf: p.role === 'guide' ? sfs.guide : sfs[p.role], sfs: RL, tm: p.tm || null, t0: p.t0 || null, t1: p.t1 || null, path: p.path || null, share: p.share || SHARE[Math.min(i, 4)], role: p.role, shade: p.shade == null ? p.role === 'fill' : !!p.shade, kind: p.kind || kindOf(tl, p.role), rgb: tl && tl.rgb ? tl.rgb : null, band: p.band == null ? null : p.band, exact: p.exact || 0, swing: p.swing || 0, pass: p.pass || 0, sec: p.sec || 0, x1: p.x1 == null ? null : (p.x1 - m.xs[0]) * k, skip: p.skip || null, carry: p.quick ? quick : null }; });
          if (ps) parts = parts.slice(ps.a, ps.b);
          if (o.guides === false && !sw) parts.forEach(function (p, i) { p.share = [0.34, 0.44, 0.22][Math.min(i, 2)]; });
          var st2 = { mx: 0, my: 0, dx: 0, dy: 0, len: 0 };
          var at2 = { down: 0, air: 0, w: 1, lead: 1 };
          ctl.run = ctl.runs[slot] = playPack(W.pack, parts, { dur: ms, instant: !ms, travel: 2, air: 0, carry: sw ? function (u) { return G.PLAN.hopMs(u / W.xh) * pace; } : null, ease: sw ? 0 : o.ease == null ? 0.6 : o.ease, easeAll: 0, exact: !!o.hand, lead: o.hand && ms ? (lead == null ? o.lead || 0 : lead) : 0,
            progress: function (u) { ctl.prog[slot] = u; },
            tip: o.hand ? function (x, y, down, p, s, at) {
              if (s) { st2.mx = (s.mx - m.xs[0]) * k; st2.my = (s.my - top) * k; st2.dx = s.dx; st2.dy = s.dy; st2.len = s.len * k; }
              if (at) { at2.down = at.down; at2.air = at.air * k; at2.w = at.w; at2.lead = at.lead; }
              o.hand((x - m.xs[0]) * k, (y - top) * k, down, p, st2, at2, slot);
            } : null,
            done: function () { if (last) { if (!o.keepGuides) g.style.opacity = 0.62; P.release(gc); P.release(dc); } if (done) done(); } });
          return ctl.run;
        };
        /* for a word planned for a hand that can be seen: how long it takes at its own pace, and for each pencil that goes
           over it, when the point comes into each section of the word and when it has done there (ms), and where the
           section lies (px from the left of the word) */
        ctl.ms = W.ms || 0;
        ctl.passes = W.passes ? W.passes.map(function (p) { return { ms: p.ms, secs: p.secs.map(function (e, i) { return { t0: e.t0, t1: e.t1, x0: (W.secX[i] - m.xs[0]) * k, x1: (W.secX[i + 1] - m.xs[0]) * k }; }) }; }) : null;
        /* where each letter begins, in px from the left of the word, and a way to take the word off the paper again */
        ctl.xs = m.xs.map(function (x) { return (x - m.xs[0]) * k; });
        ctl.lift = function (alpha) { return lifter(W, m, k, top, [gc, dc], bold, alpha); };
        if (o.onReady) o.onReady(ctl);
        if (o.animate != null) ctl.play(o.animate, o.onDone);
        return ctl;
      });
    }).catch(function () { host.textContent = text; host.classList.add('word-plain'); return null; });
    return ctl;
  }

  G.KIT = { S: S, reduce: reduce, el: el, cv: cv, cx: cx, Pen: Pen, lay: lay, reserved: reserved, TONES: TONES, SHARP: SHARP, ask: ask, ahead: ahead, idle: idle, onFonts: onFonts, faceOf: faceOf, tile: tile, paperURL: paperURL, fillPaper: fillPaper, box: box, icon: icon, ICONS: ICONS, play: play, playPack: playPack, paintPack: paintPack, word: word, written: written, hand: hand, glider: glider, follower: follower, kindOf: kindOf, face: face, flat: flat, slen: slen, hashStr: hashStr, defer: defer, work: work, now: now };
})(window);
/* app.js: the screens of Draw Anything. Needs pencil.js, plan.js, letters.js, hand.js, jobs.js, tools.js, kit.js. */
(function () {
  'use strict';
  var P = window.PENCIL, PLAN = window.PLAN, HAND = window.HAND, K = window.KIT, TOOLS = window.TOOLS, el = K.el, S = K.S;
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  /* ---------- what there is to draw ---------- */
  var CC0 = 'CC0', PD = 'Public domain', WM = 'https://commons.wikimedia.org/wiki/File:';
  var SUBJECTS = [
    { id: 'dancer', name: 'Dancer', noun: 'dancer', keys: 'dancer dance dancing ballet figure body pose movement woman', star: 1, by: 'Arnold Genthe, about 1920', lic: PD, page: WM + 'Anna_Duncan_dancing_LOC_agc_7a09913.jpg', what: 'A whole figure in motion' },
    { id: 'fox', name: 'Fox', noun: 'fox', keys: 'fox animal wild fur wildlife', star: 1, face: 1, by: 'Yellowstone National Park', lic: PD, page: WM + 'Red_fox_(54365449364).jpg', what: 'Fur and a sharp face' },
    { id: 'dog', name: 'Dog', noun: 'dog', keys: 'dog puppy pet retriever animal golden', star: 1, face: 1, by: 'Karen Arnold', lic: CC0, page: WM + 'Golden-retriever-dog.jpg', what: 'A happy head in profile' },
    { id: 'elder', name: 'Person', noun: 'head', keys: 'person portrait face man head people human old elder', star: 1, face: 1, by: 'Julia Margaret Cameron, 1867', lic: PD, page: WM + 'Julia_Margaret_Cameron_-_John_Herschel_(Metropolitan_Museum_of_Art_copy,_restored)_levels.jpg', what: 'A face in strong light' },
    { id: 'cat', name: 'Cat', noun: 'cat', keys: 'cat kitten pet animal', face: 1, by: 'Jill Heyer', lic: CC0, page: WM + 'Cat_love_(Unsplash).jpg', what: 'Eyes and whiskers' },
    { id: 'owl', name: 'Owl', noun: 'owl', keys: 'owl bird animal wildlife feather', face: 1, by: 'Yellowstone National Park', lic: PD, page: WM + 'Great_horned_owl_(15407832546).jpg', what: 'Feather patterns' },
    { id: 'hand', name: 'Hand', noun: 'hand', keys: 'hand fingers palm body anatomy', by: 'FrognerSvart', lic: CC0, page: WM + 'Human_hand.jpg', what: 'The classic hard one' },
    { id: 'person', name: 'Portrait', noun: 'figure', keys: 'portrait woman girl face person hair people', face: 1, by: 'Julia Margaret Cameron, 1868', lic: PD, page: WM + 'The_Echo,_by_Julia_Margaret_Cameron.jpg', what: 'Soft light, long hair' },
    { id: 'boots', name: 'Boots', noun: 'boots', keys: 'boots shoes shoe leather object still life', by: 'Radek Skrzypczak', lic: CC0, page: WM + 'Brown_leather_boots_on_a_wood_floor_(Unsplash).jpg', what: 'Shiny leather' },
    { id: 'pears', name: 'Pears', noun: 'pears', keys: 'pears pear fruit food still life apple simple easy beginner', by: 'FriedeWie', lic: CC0, page: WM + 'H%C3%B6henstaffelung_mit_drei_Birnen.jpg', what: 'A gentle first drawing' }
  ];
  /* width over height of each photo, so its place on the page is known before it loads */
  var AR = { dancer: 833 / 960, fox: 800 / 960, dog: 768 / 692, elder: 759 / 931, cat: 672 / 640, owl: 657 / 786, hand: 720 / 960, person: 763 / 960, boots: 960 / 640, pears: 960 / 731 };
  /* each study on the first page is drawn in its own medium, and its lesson opens in that medium: [medium, colored pencil, ink] */
  var PRESET = { dancer: ['ink'], fox: ['graphite'], dog: ['color', 'sepia'], elder: ['charcoal'], cat: ['pencil'], owl: ['pen'], hand: ['pen', null, 'blue'], person: ['color', 'indigo'], boots: ['ink'], pears: ['color', 'forest'] };
  var CAPT = { dancer: 'in pen over pencil', fox: 'in graphite and chalk', dog: 'in brown pencil', elder: 'in charcoal', cat: 'with one pencil', owl: 'in pen', hand: 'in blue pen', person: 'in indigo pencil', boots: 'in pen over pencil', pears: 'in green pencil' };
  SUBJECTS.forEach(function (s) { s.src = 'refs/' + s.id + '.jpg'; s.mask = 'refs/' + s.id + '-mask.png'; s.pic = 'img/' + s.id + '.jpg'; s.picS = 'img/' + s.id + '-s.jpg'; s.thumb = 'img/' + s.id + '-t.jpg'; s.ar = AR[s.id]; s.how = CAPT[s.id]; });
  var PAPERS = { stone: { name: 'Stone blue', rgb: [146, 159, 171], v: 0.62 }, warm: { name: 'Warm grey', rgb: [164, 158, 148], v: 0.62 }, cream: { name: 'Cream', rgb: [232, 226, 211], v: 0.97 }, white: { name: 'White', rgb: [240, 239, 234], v: 0.97 } };
  /* the deep wine pencil the first word is set out with */
  var WINE = [110, 24, 46], WINE_TOOL = { base: 'HB', rgb: WINE, tip: 1.6, film: 0.62, cov: [0.46, 1], flow: 0.9, gamma: 0.9 };
  var COLORS = { indigo: ['Indigo', [40, 62, 110]], sepia: ['Brown', [80, 64, 46]], teal: ['Teal', [22, 92, 104]], forest: ['Forest green', [36, 84, 62]], plum: ['Plum', [92, 44, 96]], black: ['Black', [30, 30, 34]] };
  /* [name, the color the planner is given (none: the pen's own black), the color its picture is shown in] */
  var INKS = { black: ['Black', null, [22, 23, 28]], blue: ['Blue', [28, 50, 140], [28, 50, 140]] };
  /* the plan in graphite: an HB held lightly, so it reads on the screen and still sits under the real lines */
  var PLAN_GUIDE = { base: 'HB', flow: 0.6 };
  var GUIDES = { grey: { name: 'Graphite', tool: PLAN_GUIDE, rgb: null }, blue: { name: 'Blue pencil', tool: { base: 'sanguineSoft', rgb: [40, 72, 148] }, rgb: [40, 72, 148] } };
  /* what a drawing is made with: four ways with pencils, three with a pen */
  var MEDIA = { pencil: 'Only a pencil', graphite: 'Pencil set', charcoal: 'Charcoal', color: 'Colored pencil', pen: 'Only a pen', dots: 'Pen, in dots', ink: 'Pen over pencil' };
  var MHINT = { pencil: 'Any pencil and an eraser', graphite: 'HB, 4B and white chalk', charcoal: 'Soft, deep darks', color: 'One color throughout', pen: 'Any pen, no eraser', dots: 'Tone from dots alone', ink: 'A pencil plan, inked over' };
  var TIMES = { quick: ['5 min', 'A quick sketch with one flat shadow'], study: ['15 min', 'A study in three tones'], full: ['40 min', 'A finished drawing, down to the small details'] };
  var MINUTES = { quick: 5, study: 15, full: 40 }, WEIGHT = { frame: 1, extremes: 1, halves: 1, landmarks: 1.2, envelope: 1.5, blockin: 2.5, shadowmap: 2, mass: 2.5, contour: 4, features: 3, details: 3, erase: 0.6, shadow: 4, core: 4, halftone: 3, cross: 3, model: 4, veil: 2.5, accents: 2, lights: 2 };
  var coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  /* how finely a photo is read, on its long side. A large screen shows every stroke, so the plan is made finer there;
     a phone shows the sheet small and gets its plan sooner. */
  var SIZE = coarse || window.innerWidth < 760 ? 660 : 900;
  var STAGES = [['paper', 'Paper', 'Mark the edges of the picture.'], ['measure', 'Measure', 'Find the height, the width and the middle.'], ['plan', 'Plan', 'Block the shape in and mass the shadows.'], ['sketch', 'Sketch', 'Draw the real outline and the lines inside it.'], ['fill', 'Fill', 'Lay the tone in passes, light to dark.'], ['polish', 'Polish', 'Darkest darks, then the brightest lights.']];
  var STAGE = {}; STAGES.forEach(function (s, i) { STAGE[s[0]] = i; });
  /* ---------- writing: a second kind of lesson, a word in place of a photo ----------
     It has a page of its own. One subject stands for all of it; what is practised is chosen on the way in. */
  var HSUB = { id: 'italic', kind: 'hand', name: 'Handwriting', noun: 'handwriting' };
  /* what is practised: six qualities of everyday handwriting, each with one pencil or pen, and calligraphy. [name, what it is] */
  var WAYS = { move: ['Movement', 'Loosen up: push-pull strokes, ovals, arches'], shapes: ['Letter shapes', 'The few strokes every letter is built from'], size: ['Size', 'Three heights, kept the same in every letter'], spacing: ['Spacing', 'Even white between letters'], slant: ['Slant', 'Every downstroke leaning the same way'], joins: ['Joins', 'Where to join letters, and where to lift'], callig: ['Calligraphy', 'Four historic hands, with a broad pen or pencils'] };
  /* the kinds of calligraphy: [name, where it comes from] */
  var KINDS = { italic: ['Italic', 'Renaissance Italy. Slanted, narrow, quick.'], foundational: ['Foundational', 'Edward Johnston’s round hand, from a tenth-century psalter.'], uncial: ['Uncial', 'Round capitals of the fourth to eighth centuries.'], gothic: ['Gothic', 'The upright, angular book hand of the late Middle Ages.'] };
  /* what calligraphy is written with: [name, what that asks for] */
  var HTOOLS = { broad: ['Broad pen', 'A calligraphy marker or a dip pen'], twin: ['Two pencils', 'Taped side by side, they write like a broad pen'], mono: ['One pencil', 'Or any pen. The letter shapes alone'] };
  /* how long: [in short, what that holds in calligraphy, what it holds in handwriting practice] */
  var HTIMES = { quick: ['10 min', 'The pen angle, each letter once, then your word', 'The short version: each drill once, then your word'], study: ['20 min', 'The key strokes, each letter twice, then your word', 'Each part twice, your word, then once at everyday size'], full: ['45 min', 'Every letter from its family, the word, its spacing and a fair copy', 'Every part at full length, for a slow, thorough session'] };
  var HMIN = { quick: 10, study: 20, full: 45 };
  /* A lesson in writing goes through the same six stages as a drawing, under other names: [stage, its name, what it is, its sign] */
  var CSTAGES = [['paper', 'Rule', 'Rule the lines the letters stand between.', 'rule'], ['measure', 'Angle', 'Find the angle the pen is held at.', 'angle'], ['plan', 'Strokes', 'Learn the few strokes every letter is made of.', 'strokes'], ['sketch', 'Letters', 'Write the letters, one family at a time.', 'letters'], ['fill', 'Word', 'Write the word and even out its spacing.', 'word'], ['polish', 'Finish', 'A fair copy, then clean up.', 'polish']];
  /* the stages that differ from one way of practising to the next: the two of drills, and for some the one of letters */
  var WSTAGE = {
    move: [['Loosen', 'Push-pull strokes and ovals, to free the arm.', 'loops'], ['Patterns', 'Arches and cups: the movements inside letters.', 'arches']],
    shapes: [['Straight', 'The one stroke nearly every letter has.', 'stems'], ['Strokes', 'The few strokes every letter is made of.', 'strokes']],
    size: [['Heights', 'A tall letter, a small one and one with a tail.', 'heights'], ['Bodies', 'One body at three heights: a, d and g.', 'letters']],
    spacing: [['Rhythm', 'Downstrokes the same distance apart.', 'fence'], ['Pairs', 'The three kinds of pair.', 'gaps'], ['Minim', 'A word that is all downstrokes.', 'word']],
    slant: [['Lean', 'Short strokes, all leaning alike.', 'lean'], ['Tall', 'Long strokes show the lean most.', 'talls']],
    joins: [['Zigzag', 'The movement of a join.', 'saw'], ['Joins', 'From the foot, and from the top.', 'link'], ['Pairs', 'The pairs in your word that join.', 'link']]
  };
  /* a way of practising everyday handwriting, as against calligraphy */
  function isWay(w) { return own(WSTAGE, w); }
  /* Gothic is all broad strokes, so a single point has nothing of it to show: it is written with an edge, a pen's or two pencils' */
  var EDGED = { gothic: 1 };
  function toolFor(hand, tool) { return own(EDGED, hand) && tool === 'mono' ? 'twin' : tool; }
  function stagesOf(way) {
    if (!isWay(way)) return CSTAGES;
    var w = WSTAGE[way];
    return [['paper', 'Before', 'Your usual writing, then the lines.', 'scribble'], ['measure'].concat(w[0]), ['plan'].concat(w[1]), ['sketch'].concat(w[2] || ['Letters', 'The letters of your word.', 'letters']),
      ['fill', 'Word', way === 'spacing' ? 'Your word, and a check of its spacing.' : way === 'slant' ? 'Your word, and a check of its slant.' : 'Your word.', 'word'], ['polish', 'After', 'The line again, then at everyday size.', 'polish']];
  }
  /* the sign of each way, where one is wanted small */
  var WICON = { move: 'loops', shapes: 'strokes', size: 'heights', spacing: 'gaps', slant: 'lean', joins: 'link', callig: 'nib' };
  function isHand(s) { return !!s && s.kind === 'hand'; }
  /* a word as a lesson can write it: small letters and spaces, 16 at most. Every hand here has the letters a to z and no others. */
  function cleanWord(w) { var t = String(w == null ? '' : w).toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').replace(/^ | $/g, ''); return t.slice(0, 16).replace(/ $/, ''); }
  function wordOf(w) { return cleanWord(w) || 'anything'; }
  /* what a piece of writing practice is called: the way, or the hand */
  function handName(way, hand) { return isWay(way) ? WAYS[way][0] : KINDS[own(KINDS, hand) ? hand : 'italic'][0] + ' calligraphy'; }

  /* ---------- keeping things ---------- */
  /* Several people may share one phone or iPad, so what is kept here is kept per person: under the plain key while nobody is
     signed in, and under key@person once someone is. OWNER is known at once, before the network is asked. */
  var ACC = window.ACCOUNT && window.ACCOUNT.configured ? window.ACCOUNT : null, OWNER = '';
  if (ACC) try { OWNER = localStorage.getItem('da.owner') || ''; } catch (e) {}
  function slot(k, who) { who = who == null ? OWNER : who; return who ? k + '@' + who : k; }
  function load(k, d, who) { try { var v = localStorage.getItem(slot(k, who)); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function save(k, v, who) { try { localStorage.setItem(slot(k, who), JSON.stringify(v)); } catch (e) {} }
  function drop(k, who) { try { localStorage.removeItem(slot(k, who)); } catch (e) {} }
  var SET = Object.assign({ paper: 'stone', color: 'indigo', guide: 'grey', hand: 'right', speed: 1, tool: true, ink: 'black', have: 'any' }, load('da.set', {}));
  /* the plan used to be drawn in red chalk unless told otherwise; now it is graphite unless told otherwise */
  if (SET.v !== 3) { SET.guide = 'grey'; SET.v = 3; }
  function okSet() {
    if (!own(PAPERS, SET.paper)) SET.paper = 'stone'; if (!own(COLORS, SET.color)) SET.color = 'indigo'; if (!own(GUIDES, SET.guide)) SET.guide = 'grey'; if (!own(INKS, SET.ink)) SET.ink = 'black';
    if (SET.have !== 'pencil' && SET.have !== 'pen') SET.have = 'any'; if (!(SET.speed > 0.2 && SET.speed < 4)) SET.speed = 1;
    if (SET.hand !== 'left') SET.hand = 'right'; SET.tool = SET.tool !== false;
  }
  okSet();
  var LAST = load('da.last', null) || {};
  var BOOK = load('da.book', []), CUR = { sub: null, time: 'study', medium: 'graphite', color: SET.color, ink: SET.ink, page: 0, tool: 'broad', word: 'anything', way: 'move', hand: 'italic' }, ownName = '';
  /* what was being drawn when the page was last open, checked before it is trusted */
  function restore(ses) {
    var s = ses && typeof ses.id === 'string' ? (OWNSUB && OWNSUB.id === ses.id ? OWNSUB : subject(ses.id)) : null; if (!s) return null;
    if (isHand(s)) return { sub: s, pid: ses.pid, time: own(HTIMES, ses.time) ? ses.time : 'study', medium: 'graphite', color: SET.color, ink: own(INKS, ses.ink) ? ses.ink : SET.ink, page: Math.max(0, ses.page | 0), tool: toolFor(own(KINDS, ses.hand) ? ses.hand : 'italic', own(HTOOLS, ses.tool) ? ses.tool : 'broad'), word: wordOf(ses.word), way: own(WAYS, ses.way) ? ses.way : 'callig', hand: own(KINDS, ses.hand) ? ses.hand : 'italic' };
    return { sub: s, pid: ses.pid, time: own(TIMES, ses.time) ? ses.time : 'study', medium: own(MEDIA, ses.medium) ? ses.medium : 'graphite', color: own(COLORS, ses.color) ? ses.color : SET.color, ink: own(INKS, ses.ink) ? ses.ink : SET.ink, page: Math.max(0, ses.page | 0) };
  }
  /* a lesson made from the person's own photo, as it was last left: see loadOwn */
  var OWNSUB = null;
  /* what makes two notes of a place in a lesson the same place. A step is known by its name: a phone plans a photo a little more
     coarsely than a computer, so the same step can have another number there. */
  function sesKey(v) { return JSON.stringify([v.id, v.time, v.medium, v.color, v.ink, v.tool, v.word, v.way, v.hand, v.pid || v.page || 0].map(function (x) { return x == null ? null : x; })); }
  function keepSes() {
    var sub = CUR.sub, was, ses; if (!sub) return;
    if (sub.own && !(sub.card && sub.card.id === sub.id)) { keepOwn(sub); return; }
    was = load('da.ses', null);
    ses = { id: sub.id, time: CUR.time, medium: CUR.medium, color: CUR.color, ink: CUR.ink, page: CUR.page || 0, pid: CUR.page ? CUR.pid || '' : '', tool: CUR.tool, word: CUR.word, way: CUR.way, hand: CUR.hand };
    if (sub.own) { ses.own = { name: sub.name, noun: sub.noun, face: !!sub.face, img: sub.card.img, cut: sub.card.cut || null, rimg: sub.card.rimg || null, rcut: sub.card.rcut || null }; OWNSUB = sub; }
    if (was && was.at && sesKey(was) === sesKey(ses)) return;
    ses.at = Date.now(); save('da.ses', ses); if (ses.page) holdOn();
    if (was && was.own && !(ses.own && ses.own.img === was.own.img)) dropOwn(was.own);
    sendState();
  }
  /* asks the browser, once there is work to lose, not to clear it when the device runs short of room */
  var held = false;
  function holdOn() { if (held) return; held = true; try { navigator.storage.persist().catch(function () {}); } catch (e) {} }
  function pngOf(src) { var c = document.createElement('canvas'); c.width = src.naturalWidth || src.width; c.height = src.naturalHeight || src.height; c.getContext('2d').drawImage(src, 0, 0); return new Promise(function (res) { c.toBlob(res, 'image/png'); }); }
  /* the person's own photo, and the shape of what is drawn from it, are put by so the lesson can be carried on with later */
  function keepOwn(sub) {
    if (sub.keeping === sub.id) return; sub.keeping = sub.id;
    var id = sub.id, key = 's' + Date.now();
    Promise.all([toBlob(sub.img, 1400), sub.cut ? pngOf(sub.cut) : null]).then(function (b) {
      if (!b[0]) return null;
      return Promise.all([putBlob(key, b[0]), b[1] ? putBlob(key + 'm', b[1]) : null]).then(function () { if (sub.id !== id) return; sub.card = { id: id, img: key, cut: b[1] ? key + 'm' : null }; if (CUR.sub === sub) keepSes(); });
    }).catch(function () { sub.keeping = null; });
  }
  function dropOwn(o) {
    delBlob(o.img); if (o.cut) delBlob(o.cut);
    var c = cloud; if (c && c.state) [o.rimg, o.rcut].forEach(function (f) { if (f) Promise.resolve(c.files['delete'](f)).catch(function () {}); });
  }
  /* brings such a lesson back from what was put by; OWNSUB is the subject restore() finds. Resolves to whether it is there. */
  function loadOwn(ses) {
    var o = ses && ses.own; if (!o) return Promise.resolve(true);
    if (OWNSUB && OWNSUB.id === ses.id) return Promise.resolve(true);
    function im(id) { return id ? getBlob(id).then(function (b) { return b ? loadImg(URL.createObjectURL(b)) : null; }) : Promise.resolve(null); }
    return Promise.all([im(o.img), im(o.cut)]).then(function (r) {
      if (!r[0] || (o.cut && !r[1])) return false;
      OWNSUB = { id: ses.id, name: o.name, noun: o.noun, name0: o.name, noun0: o.noun, own: true, given: true, face: o.face, img: r[0], full: r[0], cut: r[1], ar: r[0].naturalWidth / r[0].naturalHeight, what: 'From your own photo', found: { kind: 'whole' }, card: { id: ses.id, img: o.img, cut: o.cut, rimg: o.rimg, rcut: o.rcut } };
      return true;
    });
  }
  var idb = null, mem = {}, stored = true;
  function db() { return new Promise(function (res) { if (idb) return res(idb); try { var r = indexedDB.open('draw-anything', 1); r.onupgradeneeded = function () { r.result.createObjectStore('shots'); }; r.onsuccess = function () { idb = r.result; res(idb); }; r.onerror = function () { stored = false; res(null); }; } catch (e) { stored = false; res(null); } }); }
  /* a photo is kept as its bytes, not as a Blob: Safari will not keep a Blob in a private window, and has lost them elsewhere.
     Photos kept as Blobs before this are still read. */
  function putBlob(id, blob) { mem[id] = blob; return Promise.all([db(), blob.arrayBuffer()]).then(function (r) { var d = r[0], rec = { type: blob.type, bytes: r[1] }; if (!d) return false; return new Promise(function (res) { try { var t = d.transaction('shots', 'readwrite'); t.objectStore('shots').put(rec, id); t.oncomplete = function () { res(true); }; t.onerror = t.onabort = function () { stored = false; res(false); }; } catch (e) { stored = false; res(false); } }); }); }
  function getBlob(id) { if (mem[id]) return Promise.resolve(mem[id]); return db().then(function (d) { if (!d) return null; return new Promise(function (res) { try { var q = d.transaction('shots').objectStore('shots').get(id); q.onsuccess = function () { var v = q.result; res(v instanceof Blob ? v : v && v.bytes ? new Blob([v.bytes], { type: v.type }) : null); }; q.onerror = function () { res(null); }; } catch (e) { res(null); } }); }); }
  function delBlob(id) { delete mem[id]; return db().then(function (d) { return d && new Promise(function (res) { try { var t = d.transaction('shots', 'readwrite'); t.objectStore('shots').delete(id); t.oncomplete = t.onerror = t.onabort = function () { res(); }; } catch (e) { res(); } }); }); }
  function loadImg(src) { return new Promise(function (res) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { res(null); }; im.src = src; }); }
  function toBlob(src, max, sx, sy, sw, sh) {
    var iw = sw || src.naturalWidth || src.width, ih = sh || src.naturalHeight || src.height, k = Math.min(1, max / Math.max(iw, ih)), c = document.createElement('canvas');
    c.width = Math.round(iw * k); c.height = Math.round(ih * k); c.getContext('2d').drawImage(src, sx || 0, sy || 0, iw, ih, 0, 0, c.width, c.height);
    return new Promise(function (res) { try { c.toBlob(function (b) { res(b); }, 'image/jpeg', 0.86); } catch (e) { res(null); } });
  }
  function subject(id) { if (id === HSUB.id) return HSUB; for (var i = 0; i < SUBJECTS.length; i++) if (SUBJECTS[i].id === id) return SUBJECTS[i]; return null; }

  /* ---------- the booklet's copy in the person's account ----------
     The booklet lives in this browser first, so it opens at once and works with no network. Where the page has been given
     somewhere to keep data for the signed-in person, each entry is copied there too (its photos as stored files, the entry
     as a private document), and entries saved from another device are brought in. Nothing is ever removed here because it
     is missing over there: a removal travels as a document that says so. */
  var cloud = null, cloudP = null, cloudDone = false, heard = null, syncing = null, synced = 0, pushing = {}, GONE = load('da.gone', []), hasOwn = Object.prototype.hasOwnProperty;
  function cap(n) { try { return Promise.resolve(window.claude.use(n)).catch(function () { return null; }); } catch (e) { return Promise.resolve(null); } }
  function cloudUp() {
    if (cloudP) return cloudP;
    if (ACC) {
      if (!OWNER) { cloudDone = true; return Promise.resolve(null); }
      return (cloudP = ACC.watch(whoIs).then(function (u) { return u && u.uid === OWNER ? ACC.open() : null; }).then(function (c) { cloud = c; cloudDone = true; return c; }, function () { cloudP = null; return null; }));
    }
    if (!(window.claude && window.claude.use)) return Promise.resolve(null);
    return (cloudP = Promise.all([cap('db'), cap('assets'), cap('user')]).then(function (r) {
      if (!r[0] || !r[1] || !r[2]) return null;
      return Promise.resolve(r[2].id()).then(function (uid) { if (!uid) return null; cloud = { col: r[0].doc('data/users/' + uid + '/book').collection('entries'), files: r[1] }; return cloud; });
    }).catch(function () { return null; }).then(function (c) { cloudDone = true; return c; }));
  }
  /* whether there is an account to look in */
  function hasCloud() { return ACC ? !!OWNER : !!(window.claude && window.claude.use); }
  /* the person signed in is not the one this page was opened for: it is opened again with their own work */
  function whoIs(u) {
    var uid = u ? u.uid : ''; if (uid === OWNER) return;
    try {
      if (uid) { localStorage.setItem('da.owner', uid); if (!localStorage.getItem(slot('da.set', uid)) && !OWNER) save('da.set', SET, uid); } else localStorage.removeItem('da.owner');
      if ((localStorage.getItem('da.owner') || '') === uid) location.reload();
    } catch (e) {}
  }
  function okId(v) { return typeof v === 'string' && /^[A-Za-z0-9_-]{8,80}$/.test(v) ? v : null; }
  /* an entry as the account holds it is data from outside the page: keep only what has the right shape */
  function fromDoc(id, v) {
    var shot = okId(v.shot), e = shot && okEntry(id, v); if (!e) return null;
    e.shot = shot; e.ref = okId(v.ref); return e;
  }
  /* an entry from outside the page, without its photos */
  function okEntry(id, v) {
    var s = v && typeof v.sub === 'string' ? subject(v.sub) : null; if (!v || !/^d\d{10,16}$/.test(id)) return null;
    return { id: id, sub: s ? s.id : null, name: s ? s.name : (typeof v.name === 'string' && v.name.trim() ? v.name.slice(0, 60) : 'Your photo'), medium: hasOwn.call(MEDIA, v.medium) ? v.medium : null, time: hasOwn.call(TIMES, v.time) ? v.time : null, tool: isHand(s) && hasOwn.call(HTOOLS, v.tool) ? v.tool : null, word: isHand(s) && typeof v.word === 'string' ? wordOf(v.word) : null, way: isHand(s) ? (hasOwn.call(WAYS, v.way) ? v.way : 'callig') : null, hand: isHand(s) ? (hasOwn.call(KINDS, v.hand) ? v.hand : 'italic') : null, date: /^\d{4}-\d\d-\d\d$/.test(v.date) ? v.date : '', note: typeof v.note === 'string' ? v.note.slice(0, 140) : '' };
  }
  function toDoc(e, shot, ref) { return { sub: e.sub || null, name: String(e.name || '').slice(0, 60), medium: e.medium || null, time: e.time || null, tool: e.tool || null, word: e.word || null, way: e.way || null, hand: e.hand || null, date: e.date || '', note: e.note || '', shot: shot, ref: ref || null }; }
  /* copy one entry to the account: its photo, the reference photo when it is the person's own, then the entry itself */
  function push(e) {
    var c = cloud; if (!c || e.shot) return Promise.resolve(false); if (pushing[e.id]) return pushing[e.id];
    function up(key, id) { if (e[key]) return Promise.resolve(e[key]); return getBlob(id).then(function (b) { if (!b) return null; return c.files.upload(b).then(function (a) { e[key] = okId(a && a.id); save('da.book', BOOK); return e[key]; }); }); }
    return (pushing[e.id] = up('as', e.id).then(function (shot) {
      if (!shot) return false;
      return (e.sub ? Promise.resolve(null) : up('ar', e.id + 'r')).then(function (ref) {
        if (BOOK.indexOf(e) < 0) return false;
        return c.col.doc(e.id).set(toDoc(e, shot, ref)).then(function () { e.shot = shot; e.ref = ref || null; delete e.as; delete e.ar; delete e.pend; save('da.book', BOOK); return true; });
      });
    }).catch(function () { return false; }).then(function (r) { delete pushing[e.id]; showState(); return r; }));
  }
  /* ---------- where the person is in a lesson, and their settings ----------
     Each is one document with the time it was last changed; the later one is right. da.sent holds the times the account has. */
  var stateT = 0, sending = null;
  function sentAt(k, at) { var v = load('da.sent', {}); v[k] = at; save('da.sent', v); }
  function sendState() { if (!cloud || !cloud.state) return; clearTimeout(stateT); stateT = setTimeout(flushState, 1200); }
  function flushState() {
    clearTimeout(stateT); var c = cloud; if (!c || !c.state) return Promise.resolve(false);
    if (sending) return sending.then(flushState);
    var sent = load('da.sent', {}), ses = load('da.ses', null), set = JSON.parse(JSON.stringify(SET)), jobs = [];
    if (ses && ses.at && sent.ses !== ses.at) jobs.push(upOwn(c, ses).then(function () { return c.state.set('session', ses); }).then(function () { sentAt('ses', ses.at); }));
    if (set.at && sent.set !== set.at) jobs.push(c.state.set('settings', set).then(function () { sentAt('set', set.at); }));
    if (!jobs.length) return Promise.resolve(true);
    return (sending = Promise.all(jobs).then(function () { return true; }, function () { return false; }).then(function (r) { sending = null; return r; }));
  }
  /* the photo of a lesson made from the person's own, before the lesson that needs it */
  function upOwn(c, ses) {
    var o = ses.own; if (!o || (o.rimg && (!o.cut || o.rcut))) return Promise.resolve();
    function up(id, have) { return have || !id ? Promise.resolve(have || null) : getBlob(id).then(function (b) { if (!b) throw new Error('lost'); return c.files.upload(b); }).then(function (a) { return okId(a && a.id); }); }
    return Promise.all([up(o.img, o.rimg), up(o.cut, o.rcut)]).then(function (r) {
      o.rimg = r[0]; o.rcut = r[1];
      var now = load('da.ses', null); if (now && now.own && now.own.img === o.img) { now.own.rimg = r[0]; now.own.rcut = r[1]; save('da.ses', now); }
      if (OWNSUB && OWNSUB.card && OWNSUB.card.img === o.img) { OWNSUB.card.rimg = r[0]; OWNSUB.card.rcut = r[1]; }
    });
  }
  /* a place in a lesson as the account holds it: only what has the right shape. restore() checks the choices themselves. */
  function okSes(v, fromFile) {
    if (!v || typeof v.id !== 'string' || v.id.length > 40 || !(v.at > 0) || v.at > Date.now() + 864e5) return null;
    var r = { id: v.id, at: +v.at, page: Math.max(0, v.page | 0) }, o = v.own;
    ['time', 'medium', 'color', 'ink', 'pid', 'tool', 'word', 'way', 'hand'].forEach(function (k) { if (typeof v[k] === 'string') r[k] = v[k].slice(0, 40); });
    if (!o) return subject(v.id) ? r : null;
    if (!/^s\d{10,16}$/.test(o.img) || (o.cut && o.cut !== o.img + 'm') || (!fromFile && (!okId(o.rimg) || (o.cut && !okId(o.rcut))))) return null;
    r.own = { name: String(o.name || 'Your photo').slice(0, 60), noun: String(o.noun || 'subject').slice(0, 60), face: o.face === true, img: o.img, cut: o.cut || null, rimg: fromFile ? null : o.rimg, rcut: fromFile ? null : o.rcut || null };
    return r;
  }
  /* settings from elsewhere, when they are later than the ones here. True when they were taken. */
  function takeSettings(set) {
    if (!set || !(set.at > (SET.at || 0)) || set.at > Date.now() + 864e5) return false;
    ['paper', 'color', 'guide', 'hand', 'speed', 'tool', 'ink', 'have'].forEach(function (k) { if (set[k] != null) SET[k] = set[k]; });
    SET.at = +set.at; okSet(); save('da.set', SET); resetLessons(); return true;
  }
  /* puts another place in a lesson in place of the one kept here, once its photo is on this device. True when it was. */
  function takePlace(ses) {
    return loadOwn(ses).then(function (ok) {
      var was = load('da.ses', null), o = ses.own; if (!ok || (was && was.at > ses.at)) return false;
      save('da.ses', ses);
      if (was && was.own && !(o && o.img === was.own.img)) { delBlob(was.own.img); if (was.own.cut) delBlob(was.own.cut); }
      return true;
    });
  }
  function syncState(c) {
    if (!c.state) return Promise.resolve();
    return Promise.all([c.state.get('session'), c.state.get('settings')]).then(function (r) {
      var ses = okSes(r[0]), mine = load('da.ses', null);
      if (takeSettings(r[1])) sentAt('set', SET.at);
      if (ses && ses.at > ((mine && mine.at) || 0)) return takeSes(c, ses, mine);
      if (mine && !mine.at && !r[0]) { mine.at = 1; save('da.ses', mine); }
    }).then(flushState);
  }
  /* they went on with a lesson on another device: it is carried on with from there */
  function takeSes(c, ses, mine) {
    var o = ses.own;
    function fetchB(id, rid) { return id ? getBlob(id).then(function (b) { return b || c.files.get(rid).then(function (n) { if (!n) throw new Error('lost'); return putBlob(id, n); }); }) : null; }
    return Promise.all(o ? [fetchB(o.img, o.rimg), fetchB(o.cut, o.rcut)] : []).then(function () { return takePlace(ses); }).then(function (ok) {
      if (!ok) return; sentAt('ses', ses.at);
      if (!mine || sesKey(mine) !== sesKey(ses)) showResume(ses);
    }).catch(function () {});
  }
  /* the way back into the lesson that was left: a line kept for it on the page, filled when there is one */
  function resumeText(back) {
    var s = back.sub, what = isHand(s) ? handName(back.way, back.hand).toLowerCase() : s.own && s.name === 'Your photo' ? 'your photo' : 'the ' + s.noun;
    return 'Carry on with ' + what + ', step ' + (back.page + 1);
  }
  function fillResume(p) {
    var back = restore(load('da.ses', null)); p.textContent = '';
    if (back && back.page > 0 && (!p.dataset.hand || isHand(back.sub))) p.appendChild(btn(resumeText(back), { icon: 'next', primary: !p.dataset.hand, on: function () { CUR = back; go('draw'); } }));
    return p;
  }
  function resumeLine(hand) { return fillResume(el('p', { class: 'resume carry', 'data-hand': hand ? '1' : null })); }
  function showResume(ses) {
    var p = document.querySelector('.resume.carry'), scr = document.body.getAttribute('data-screen'), old = document.querySelector('.moved');
    if (p) { fillResume(p); return; }
    if (scr !== 'draw') return;
    /* in the middle of a lesson nothing is moved under their hand: they are told, and choose */
    var back = restore(ses); if (!back) return; if (old) old.remove();
    var line = el('div', { class: 'moved row', role: 'status' }, [el('span', { text: 'You went further on another device.' }), btn(resumeText(back), { small: true, icon: 'next', on: function () { line.remove(); CUR = back; go('draw'); } })]);
    main.insertBefore(line, main.firstChild);
  }
  function showState() { var n = document.querySelector('.bk-state'); if (n && !n.dataset.wait) n.textContent = bookState(); }
  function forget(e) { BOOK = BOOK.filter(function (x) { return x.id !== e.id; }); save('da.book', BOOK); delBlob(e.id); delBlob(e.id + 'r'); }
  /* the person removed an entry: take it out here, and say so in the account so their other devices drop it too */
  function removeEntry(e) {
    forget(e); var files = [e.shot || e.as, e.ref || e.ar].filter(Boolean);
    if (files.length || cloud) { GONE.push({ id: e.id, files: files }); save('da.gone', GONE); clearGone(); }
  }
  function clearGone() {
    var c = cloud, p = Promise.resolve(); if (!c) return p;
    GONE.slice().forEach(function (g) {
      p = p.then(function () { return c.col.doc(g.id).set({ gone: true }); }).then(function () { return Promise.all((g.files || []).map(function (f) { return Promise.resolve(c.files['delete'](f)).catch(function () {}); })); }).then(function () { GONE = GONE.filter(function (x) { return x.id !== g.id; }); save('da.gone', GONE); }).catch(function () {});
    });
    return p;
  }
  function saveNote(e) { if (!e.shot) return; e.pend = 1; save('da.book', BOOK); if (cloud) cloud.col.doc(e.id).update({ note: e.note || '' }).then(function () { delete e.pend; save('da.book', BOOK); }).catch(function () {}); }
  /* take in what the account holds: new entries, notes, and removals. Returns true when the booklet here changed. */
  function pull(snap, there) {
    var changed = false, here = {}, gone = {};
    BOOK.forEach(function (e) { here[e.id] = e; }); GONE.forEach(function (g) { gone[g.id] = 1; });
    ((snap && snap.docs) || []).forEach(function (d) {
      var v = (d.data && d.data()) || {}, e = here[d.id]; if (there) there[d.id] = 1;
      if (v.gone) { if (e) { forget(e); changed = true; } return; }
      if (gone[d.id]) return;
      var n = fromDoc(d.id, v); if (!n) return;
      if (!e) { BOOK.push(n); changed = true; return; }
      if (!e.shot) { e.shot = n.shot; e.ref = n.ref; delete e.as; delete e.ar; changed = true; }
      if (!e.pend && (e.note || '') !== n.note) { e.note = n.note; changed = true; }
    });
    if (changed) { BOOK.sort(function (x, y) { return x.id < y.id ? 1 : x.id > y.id ? -1 : 0; }); save('da.book', BOOK); }
    return changed;
  }
  function fresh(snap) { return !(snap && snap.metadata && snap.metadata.fromCache); }
  /* bring the two copies in line; resolves true when the booklet on this device changed */
  function sync() {
    if (syncing) return syncing;
    return (syncing = cloudUp().then(function (c) {
      if (!c) return false;
      var st = syncState(c).catch(function () {});
      return clearGone().then(function () { return Promise.race([c.col.get(), new Promise(function (res, rej) { setTimeout(function () { rej(new Error('slow')); }, 20000); })]); }).then(function (snap) {
        var there = {}, changed = pull(snap, there), work = Promise.resolve(), sure = fresh(snap);
        BOOK.forEach(function (e) {
          /* an entry the account has never seen goes up; one it has lost is written again */
          if (!e.shot) work = work.then(function () { return push(e); });
          else if (!there[e.id]) { if (sure) work = work.then(function () { return c.col.doc(e.id).set(toDoc(e, e.shot, e.ref)).then(function () { delete e.pend; save('da.book', BOOK); }).catch(function () {}); }); }
          else if (e.pend) work = work.then(function () { return c.col.doc(e.id).update({ note: e.note || '' }).then(function () { delete e.pend; save('da.book', BOOK); }).catch(function () {}); });
        });
        return work.then(function () { return st; }).then(function () { listen(c); return changed; });
      });
    }).catch(function () { return false; }).then(function (r) { syncing = null; synced = Date.now(); return r; }));
  }
  /* after the first full look, hear about entries saved on another device while this page is open. This side only takes in. */
  function listen(c) {
    if (heard || !c.col.onSnapshot) return;
    try { heard = c.col.onSnapshot(function (snap) { if (fresh(snap) && pull(snap)) afterSync(true); }, function () { heard = null; }) || true; } catch (e) { heard = null; }
  }
  function again() { if (cloudDone && !cloud) return; if (Date.now() - synced > 20000) sync().then(afterSync); }
  function bookState() {
    if (ACC && cloud) { var w = BOOK.filter(function (e) { return !e.shot; }).length; return w ? (w === 1 ? 'One drawing is' : w + ' drawings are') + ' still waiting to be copied to your account.' : 'Saved to your account. Sign in with the same phone number to open it on another device.'; }
    if (ACC && OWNER) return 'Kept on this device. It is copied to your account when you are back online.';
    if (ACC && stored) return 'Kept on this device only. Sign in to open it on another device.';
    if (cloud) { var n = BOOK.filter(function (e) { return !e.shot; }).length; if (n) return (n === 1 ? 'One drawing is' : n + ' drawings are') + ' still waiting to be copied to your account.'; return BOOK.length ? 'Saved with this page in your Claude account, so the booklet opens on your other devices too.' : 'Drawings you add are saved with this page in your Claude account, so the booklet opens on your other devices too.'; }
    if (!stored) return 'This browser is not keeping photos after you close the page.';
    return BOOK.length ? 'Kept in this browser, on this device.' : 'Drawings you add are kept in this browser, on this device.';
  }
  function afterSync(changed) {
    if (!changed) return; var scr = document.body.getAttribute('data-screen'), a = document.activeElement;
    if (scr === 'book' && !document.querySelector('.dlg-back') && !(a && a.classList && a.classList.contains('bk-note'))) { var y = window.scrollY; render(); window.scrollTo(0, y); } else topbar(scr);
  }

  /* a photo the account holds, kept here too once it has been fetched */
  function remoteShot(im, file, id, urlOf, fail) {
    im.onerror = fail;
    if (!ACC) { im.src = '/_blob/' + file; return; }
    cloudUp().then(function (c) { return c ? c.files.get(file) : null; }).then(function (b) { if (!b) { fail(); return; } putBlob(id, b); im.src = urlOf(b); }).catch(fail);
  }

  /* ---------- lessons ---------- */
  function resetLessons() { LES = {}; lesKeys = []; SK = {}; skKeys = []; HLES = {}; hlesKeys = []; }
  var AN = {}, LES = {}, lesKeys = [];
  /* the photo and the shape of its subject. A photo that came with the page has its subject cut out ahead of time; in one of the person's own
     it is settled when the photo arrives (see chooseSubject), and where the whole photo was chosen the whole picture is drawn. */
  function photo(sub) { return Promise.all([sub.img ? Promise.resolve(sub.img) : loadImg(sub.src), sub.own ? Promise.resolve(sub.cut || null) : loadImg(sub.mask)]).then(function (r) { if (!r[0]) throw new Error('photo'); sub.img = r[0]; return r; }); }
  /* a photo, or part of it, as plain numbers with its long side at most max. A see-through photo is laid on white. */
  function pixels(im, max, sx, sy, sw, sh) {
    var iw = sw || im.naturalWidth || im.width, ih = sh || im.naturalHeight || im.height, k = Math.min(1, max / Math.max(iw, ih)), c = document.createElement('canvas');
    c.width = Math.max(8, Math.round(iw * k)); c.height = Math.max(8, Math.round(ih * k));
    var x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, sx || 0, sy || 0, iw, ih, 0, 0, c.width, c.height);
    return { w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data };
  }
  /* One reading of where the subject of a photo of the person's own is. o: see CUT.solve. rg: the part of the photo to look in, [x0, y0, x1, y1]
     in 0..1 (all of it when left out). A small part is read at its own full size, so a small subject is cut as finely as a large one.
     Answers what CUT answers, with rg added: { w, h, mask, box, share, conf, kind, rg }. */
  function cutJob(sub, o, rg) {
    var im = sub.full, iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, key = sub.fkey || (sub.fkey = 'f' + Date.now()), src;
    if (rg) { src = pixels(im, 480, rg[0] * iw, rg[1] * ih, (rg[2] - rg[0]) * iw, (rg[3] - rg[1]) * ih); key += ':' + rg.map(function (v) { return v.toFixed(4); }).join(','); }
    else src = sub.px || (sub.px = pixels(im, 480));
    return K.work({ op: 'cut', key: key, src: src, o: o || {} }).then(function (r) { r.rg = rg || [0, 0, 1, 1]; return r; });
  }
  /* a line drawn round the subject, points in 0..1: when it takes in a small part of the photo, only that part and a little air round it is read */
  function loopJob(sub, loop, o) {
    var x0 = 1, y0 = 1, x1 = 0, y1 = 0, mx, my, rg = null;
    loop.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    mx = (x1 - x0) * 0.14; my = (y1 - y0) * 0.14; x0 = Math.max(0, x0 - mx); y0 = Math.max(0, y0 - my); x1 = Math.min(1, x1 + mx); y1 = Math.min(1, y1 + my);
    if ((x1 - x0) * (y1 - y0) < 0.6) { rg = [x0, y0, x1, y1]; loop = loop.map(function (p) { return [(p[0] - x0) / (x1 - x0), (p[1] - y0) / (y1 - y0)]; }); }
    o = o || {}; o.loop = loop; return cutJob(sub, o, rg);
  }
  /* cells of a grid sorted by a guide (see marksOf): when the cells that hold any of the subject are a small part of the photo, only they and the
     ring of empty cells round them are read */
  function marksJob(sub, m) {
    var c0 = m.cols, c1 = -1, r0 = m.rows, r1 = -1, i, c, r, v = [], rg = null;
    for (i = 0; i < m.v.length; i++) if (m.v[i] !== 2) { c = i % m.cols; r = (i / m.cols) | 0; c0 = Math.min(c0, c); c1 = Math.max(c1, c); r0 = Math.min(r0, r); r1 = Math.max(r1, r); }
    c0 = Math.max(0, c0 - 1); r0 = Math.max(0, r0 - 1); c1 = Math.min(m.cols - 1, c1 + 1); r1 = Math.min(m.rows - 1, r1 + 1);
    if ((c1 - c0 + 1) * (r1 - r0 + 1) < 0.6 * m.cols * m.rows) { for (r = r0; r <= r1; r++) for (c = c0; c <= c1; c++) v.push(m.v[r * m.cols + c]); rg = [c0 / m.cols, r0 / m.rows, (c1 + 1) / m.cols, (r1 + 1) / m.rows]; m = { cols: c1 - c0 + 1, rows: r1 - r0 + 1, v: v }; }
    return cutJob(sub, { marks: m }, rg);
  }
  /* whether a reading has a point of the photo (0..1) on the subject */
  function onSubject(r, fx, fy) { var g = r.rg, u = (fx - g[0]) / (g[2] - g[0]), v = (fy - g[1]) / (g[3] - g[1]); return u >= 0 && u < 1 && v >= 0 && v < 1 && r.mask[(v * r.h | 0) * r.w + (u * r.w | 0)] > 127; }
  /* how alike two readings are: the share of what either takes that both take */
  function alike(a, b) { var i = 0, u = 0, x, y, p, q; for (y = 0; y < 72; y++) for (x = 0; x < 72; x++) { p = onSubject(a, (x + 0.5) / 72, (y + 0.5) / 72); q = onSubject(b, (x + 0.5) / 72, (y + 0.5) / 72); if (p || q) { u++; if (p && q) i++; } } return u ? i / u : 1; }
  /* the part [fx0, fy0, fx1, fy1] of the photo (0..1) cut from a reading's mask, as a picture ow by oh that PLAN.read can take */
  function maskPart(r, fx0, fy0, fx1, fy1, ow, oh) {
    var c = document.createElement('canvas'), x, y, i, v, g = r.rg, gw = g[2] - g[0], gh = g[3] - g[1], uu, vv; c.width = ow; c.height = oh;
    var cx = c.getContext('2d'), id = cx.createImageData(ow, oh), d = id.data;
    for (y = 0; y < oh; y++) { vv = (fy0 + (y + 0.5) / oh * (fy1 - fy0) - g[1]) / gh; for (x = 0; x < ow; x++) { uu = (fx0 + (x + 0.5) / ow * (fx1 - fx0) - g[0]) / gw; i = (y * ow + x) * 4; v = uu >= 0 && uu < 1 && vv >= 0 && vv < 1 ? r.mask[(vv * r.h | 0) * r.w + (uu * r.w | 0)] : 0; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; } }
    cx.putImageData(id, 0, 0); return c;
  }
  /* Puts a choice of subject to use. Leaves on sub: img, the part of the photo to draw, closed in on the subject; cut, the subject's shape as a
     picture, or null when the whole picture is drawn; found, what was chosen. r: a reading from cutJob, or nothing for the whole photo. */
  function useReading(sub, r, by) {
    var im = sub.full, iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
    if (!r || r.kind !== 'subject') { sub.img = im; sub.cut = null; sub.found = { kind: 'whole' }; sub.id = 'own' + Date.now(); return Promise.resolve(sub); }
    var g = r.rg, gw = g[2] - g[0], gh = g[3] - g[1], b = [g[0] + r.box[0] * gw, g[1] + r.box[1] * gh, g[0] + r.box[2] * gw, g[1] + r.box[3] * gh], m = 0.07 * Math.max((b[2] - b[0]) * iw, (b[3] - b[1]) * ih), t;
    /* a little air round the subject, and none on a side it runs off */
    var x0 = b[0] < 0.015 ? 0 : Math.max(0, b[0] * iw - m), y0 = b[1] < 0.015 ? 0 : Math.max(0, b[1] * ih - m), x1 = b[2] > 0.985 ? iw : Math.min(iw, b[2] * iw + m), y1 = b[3] > 0.985 ? ih : Math.min(ih, b[3] * ih + m);
    /* never a strip: a very long or very tall cut is widened as far as the photo allows */
    if ((x1 - x0) / (y1 - y0) > 1.9) { t = Math.min(ih, (x1 - x0) / 1.9); y0 = Math.max(0, Math.min(ih - t, (y0 + y1) / 2 - t / 2)); y1 = y0 + t; }
    else if ((x1 - x0) / (y1 - y0) < 0.52) { t = Math.min(iw, (y1 - y0) * 0.52); x0 = Math.max(0, Math.min(iw - t, (x0 + x1) / 2 - t / 2)); x1 = x0 + t; }
    function done(img, cut) { sub.img = img; sub.cut = cut; sub.found = { kind: 'subject', r: r, by: by || 'auto' }; sub.id = 'own' + Date.now(); return sub; }
    if (x1 - x0 >= 0.92 * iw && y1 - y0 >= 0.92 * ih) return Promise.resolve(done(im, maskPart(r, 0, 0, 1, 1, Math.max(8, Math.round(r.w / gw)), Math.max(8, Math.round(r.h / gh)))));
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    /* the mask of that part, as fine as it was found */
    var ow = Math.max(8, Math.round((x1 - x0) / (gw * iw) * r.w)), oh = Math.max(8, Math.round((y1 - y0) / (gh * ih) * r.h)), first = maskPart(r, x0 / iw, y0 / ih, x1 / iw, y1 / ih, ow, oh);
    return toBlob(im, 1600, x0, y0, x1 - x0, y1 - y0).then(function (bl) { return bl ? loadImg(URL.createObjectURL(bl)) : null; }).then(function (ni) {
      if (!ni) return done(im, maskPart(r, 0, 0, 1, 1, Math.max(8, Math.round(r.w / gw)), Math.max(8, Math.round(r.h / gh))));
      if (Math.max(ow, oh) >= 336 || Math.max(ni.naturalWidth, ni.naturalHeight) < Math.max(ow, oh) * 1.3) return done(ni, first);
      /* a subject that was small where it was found is gone round once more now that it fills the picture, so its edge is as fine as any other's */
      var gd = first.getContext('2d').getImageData(0, 0, ow, oh).data, gm = new Uint8Array(ow * oh), i;
      for (i = 0; i < gm.length; i++) gm[i] = gd[i * 4];
      return K.work({ op: 'cut', key: sub.fkey + ':s' + [x0, y0, x1, y1].join(','), src: pixels(ni, 480), o: { guide: { w: ow, h: oh, m: gm } } }).then(function (r2) {
        return done(ni, r2 && r2.kind === 'subject' ? maskPart({ w: r2.w, h: r2.h, mask: r2.mask, rg: [0, 0, 1, 1] }, 0, 0, 1, 1, r2.w, r2.h) : first);
      }, function () { return done(ni, first); });
    });
  }
  /* the photo, read once and handed to the worker, which keeps what it found for every lesson made from it */
  function analysis(sub) {
    if (AN[sub.id]) return AN[sub.id];
    return (AN[sub.id] = photo(sub).then(function (r) { return K.work({ op: 'analyze', key: sub.id, src: PLAN.read(r[0], r[1], SIZE) }); }).catch(function (e) { delete AN[sub.id]; throw e; }));
  }
  function optsOf(time, medium, color, ink) { return { time: time, medium: medium, paper: PAPERS[SET.paper].v, hand: SET.hand, color: COLORS[color][1], ink: INKS[ink][1], guide: medium === 'graphite' || medium === 'charcoal' ? GUIDES[SET.guide].tool : PLAN_GUIDE, seed: 7 }; }
  /* the choices that change a drawing, as one string */
  function keyOf(sub, time, medium, color, ink) { return [sub.id, time, medium, SET.paper, medium === 'color' ? color : '', PLAN.MEDIA[medium].flat ? ink : '', SET.hand, SET.guide].join('|'); }
  function dress(L, sub, time, medium, color, ink) {
    L.sub = sub; L.mid = medium; L.tid = time; L.paper = SET.paper; L.color = color; L.ink = ink;
    L.pages = [{ id: 'grab', stage: 'paper' }].concat(L.steps.map(function (s, i) { return { id: s.id, stage: s.stage, i: i }; })).concat([{ id: 'finish', stage: 'polish' }]);
    L.eraseAt = L.steps.length; L.steps.forEach(function (s, i) { if (s.id === 'erase') L.eraseAt = i; });
    var tot = 0; L.steps.forEach(function (s) { tot += WEIGHT[s.id] || 2; }); L.mins = L.steps.map(function (s) { return MINUTES[time] * (WEIGHT[s.id] || 2) / tot; });
    return L;
  }
  /* a promise of the lesson. Asking again for the same one gives the same promise. */
  function getLesson(sub, time, medium, color, ink) {
    color = own(COLORS, color) ? color : SET.color; ink = own(INKS, ink) ? ink : SET.ink;
    var key = keyOf(sub, time, medium, color, ink);
    if (LES[key]) return LES[key];
    var opts = optsOf(time, medium, color, ink);
    function build(again) {
      return analysis(sub).then(function () { return K.work({ op: 'build', key: sub.id, opts: opts }); }).catch(function (e) {
        if (!again && e && e.message === 'unread') { delete AN[sub.id]; return build(true); }   /* the worker had let this photo go: read it again */
        throw e;
      });
    }
    var p = build(false).then(function (L) { return dress(L, sub, time, medium, color, ink); });
    LES[key] = p; lesKeys.push(key); if (lesKeys.length > 12) delete LES[lesKeys.shift()];
    p.catch(function () { if (LES[key] === p) delete LES[key]; });
    return p;
  }
  /* the medium a subject opens in: what the person says they have, else the one its study is drawn in, else the one used last */
  function choice(sub) {
    var pr = PRESET[sub.id] || [], md = SET.have === 'pencil' ? 'pencil' : SET.have === 'pen' ? (pr[0] === 'dots' ? 'dots' : 'pen') : pr[0] || (own(MEDIA, LAST.medium) ? LAST.medium : 'graphite');
    return { medium: md, color: md === 'color' && pr[1] && own(COLORS, pr[1]) ? pr[1] : SET.color, ink: pr[2] && own(INKS, pr[2]) ? pr[2] : SET.ink };
  }
  function toolOf(L, role) {
    if (L.kind === 'hand') return handTool(L, role);
    var md = L.mid, irgb = INKS[L.ink][2];
    if (role === 'eraser') return { kind: 'eraser', name: 'kneaded eraser' };
    if (role === 'chalk') return { kind: 'white', name: 'white chalk pencil' };
    if (role === 'guide') {
      if (md === 'pen' || md === 'dots') return { kind: 'pen', rgb: irgb, name: 'pen, barely touching' };
      if (md === 'pencil') return { kind: 'hb', name: 'pencil, held lightly' };
      if (md === 'ink' || md === 'color') return { kind: 'hb', name: 'pencil, held lightly' };
      if (SET.guide === 'grey') return { kind: 'hb', name: 'HB pencil, held lightly' };
      return { kind: 'guide', rgb: GUIDES[SET.guide].rgb, name: GUIDES[SET.guide].name.toLowerCase() + ' pencil' };
    }
    if (md === 'charcoal') return { kind: 'charcoal', name: 'charcoal' };
    if (md === 'pen' || md === 'dots') return { kind: 'pen', rgb: irgb, name: 'pen' };
    if (md === 'ink') return { kind: 'pen', rgb: irgb, name: 'fineliner pen' };
    if (md === 'color') return { kind: 'color', rgb: COLORS[L.color][1], name: COLORS[L.color][0].toLowerCase() + ' pencil' };
    if (md === 'pencil') return { kind: 'hb', name: 'pencil' };
    if (role === 'deep') return { kind: 'b4', name: '2B pencil' };
    if (role === 'accent') return { kind: 'b4', name: '4B pencil' };
    return { kind: 'hb', name: 'HB pencil' };
  }
  /* the picture of the instrument a medium is mostly drawn with */
  function toolKind(md, color, ink) { return md === 'charcoal' ? ['charcoal', null] : md === 'color' ? ['color', COLORS[color][1]] : md === 'pen' || md === 'dots' || md === 'ink' ? ['pen', INKS[ink][2]] : md === 'pencil' ? ['hb', null] : ['b4', null]; }
  function kitOf(L) {
    if (L.kind === 'hand') return handKit(L);
    var md = L.mid, out = [], irgb = INKS[L.ink][2];
    if (md === 'pencil') out.push(['hb', null, 'One pencil', 'HB or 2B. It makes the plan, the lines and the tone']);
    if (md === 'graphite') out.push(['hb', null, 'HB pencil', 'for lines and light tone'], ['b4', null, 'Soft pencil, 2B to 4B', 'for the darks']);
    if (md === 'charcoal') out.push(['charcoal', null, 'Charcoal stick or pencil', 'for everything dark']);
    if (md === 'pen' || md === 'dots') out.push(['pen', irgb, INKS[L.ink][0] + ' pen', md === 'dots' ? 'a fineliner makes the roundest dots' : 'a ballpoint or a fineliner']);
    if (md === 'ink') out.push(['pen', irgb, 'Fineliner pen', 'for the drawing'], ['hb', null, 'Any pencil', 'for the plan under the ink']);
    if (md === 'color') out.push(['color', COLORS[L.color][1], COLORS[L.color][0] + ' colored pencil', 'for the drawing'], ['hb', null, 'Any pencil', 'for the plan']);
    if ((md === 'graphite' || md === 'charcoal') && SET.guide !== 'grey') out.push(['guide', GUIDES[SET.guide].rgb, GUIDES[SET.guide].name + ' pencil', 'for the plan, or use your HB lightly']);
    if (!L.medium.inked) out.push(['eraser', null, 'Kneaded eraser', 'any soft eraser will do']);
    if (L.medium.chalk) out.push(['white', null, 'White chalk pencil', 'for the lights']);
    return out;
  }
  function paperNote(L) { return L.kind === 'hand' ? handPaper(L) : L.medium.inked ? 'Any paper. Smooth paper is kindest to a pen.' : L.medium.chalk ? 'Grey or toned if you have it. On white, skip the chalk steps.' : L.toned ? 'Any paper. This drawing uses no white.' : 'Any white drawing paper.'; }
  function howOf(md, color) { return { pencil: 'One pencil', graphite: 'A pencil set', charcoal: 'Charcoal', color: COLORS[color][0] + ' pencil', pen: 'One pen', dots: 'One pen, in dots', ink: 'Pen over pencil' }[md]; }

  /* ---------- what each step says ---------- */
  function listOf(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
  function simple(r) { var c = [[1, 1], [5, 4], [4, 3], [3, 2], [16, 9], [2, 1]], b = c[0], i; for (i = 0; i < c.length; i++) if (Math.abs(c[i][0] / c[i][1] - r) < Math.abs(b[0] / b[1] - r)) b = c[i]; return b; }
  function share(v) { return v < 0.22 ? 'a small part' : v < 0.4 ? 'about a third' : v < 0.58 ? 'about half' : v < 0.75 ? 'about two thirds' : 'most'; }
  /* how hard, or how close: a pencil is told how to press, a pen how to space its marks */
  function pressText(L, st) {
    var pr = st.press, M = L.medium, md = L.mid;
    if (!pr || st.tool === 'eraser') return null;
    if (M.inked || (md === 'ink' && st.tool !== 'guide')) {
      if (st.tool === 'guide') return 'Short, faint touches.';
      if (M.dots && st.role === 'fill') return pr === 'firm' ? 'Dots almost touching.' : pr === 'medium' ? 'Dots close together.' : 'Dots well apart. Touch and lift.';
      if (st.role === 'fill') return pr === 'firm' ? 'Lines close together.' : pr === 'medium' ? 'A second set of lines across the first.' : 'Lines set well apart.';
      return 'An even, unhurried line.';
    }
    if (md === 'charcoal' && st.tool !== 'guide' && st.tool !== 'chalk' && pr === 'light') return 'Very light pressure.';
    return { light: 'Light pressure.', medium: 'Medium pressure.', firm: 'Firm pressure.' }[pr];
  }
  var SHORT = { grab: 'Get ready', frame: 'Edges', extremes: 'Furthest points', halves: 'Halves', landmarks: 'Plumb line', envelope: 'Wrap', blockin: 'Block in', shadowmap: 'Shadow shapes', mass: 'Shadow mass', contour: 'Outline', features: 'Inside lines', details: 'Small lines', erase: 'Lift the plan', shadow: 'First tone', core: 'Core shadows', halftone: 'Half tones', cross: 'Cross hatch', model: 'Model', veil: 'Lights', accents: 'Darkest darks', lights: 'Brightest lights', finish: 'Sign it' };
  function shortOf(L, pg) { return L.kind === 'hand' ? handShort(L, pg) : pg.id === 'cross' && L.medium.dots ? 'More dots' : pg.id === 'lights' && !L.steps.some(function (s) { return s.id === 'veil'; }) ? 'Lights' : SHORT[pg.id] || pg.id; }
  /* What a step leaves to the person drawing. The measuring steps leave nothing: there the photo decides. */
  function ownOf(L, pg) {
    if (L.kind === 'hand') return handOwn(L, pg);
    var dots = !!L.medium.dots;
    return {
      grab: 'Early steps match the photo. This mark means the choice is yours.',
      blockin: 'Leave out any bump you think is too small to matter.',
      shadowmap: 'Where a shadow fades out, you choose where its edge goes.',
      contour: 'Leave a gap in the line wherever you want an edge to stay soft.',
      details: 'Draw only the ones you would miss.',
      shadow: dots ? null : 'Lean the strokes whichever way suits your hand.',
      accents: 'Put the darkest one where you want people to look first.',
      finish: 'Where your drawing differs from the photo and you like it, keep it.'
    }[pg.id] || null;
  }
  function pageText(L, pg) {
    if (L.kind === 'hand') return handText(L, pg);
    var f = L.facts, sub = L.sub, n = f.whole ? 'picture' : sub.noun, md = L.mid, M = L.medium, st = pg.i == null ? null : L.steps[pg.i], T = L.time.bands;
    var pen = !!M.inked, dots = !!M.dots, one = md === 'pencil', it = pen || md === 'ink' ? 'pen' : md === 'charcoal' ? 'charcoal' : 'pencil';
    var use = st && st.tool ? toolOf(L, st.tool) : null, r = simple(Math.max(L.w, L.h) / Math.min(L.w, L.h)), mk = L.geo.marks || {}, veil = L.steps.some(function (s) { return s.id === 'veil'; });
    var frame = r[0] === r[1] ? 'square' : L.w > L.h ? 'about ' + r[0] + ' wide to ' + r[1] + ' tall' : 'about ' + r[1] + ' wide to ' + r[0] + ' tall';
    var ratio = f.ratio < 1.1 ? 'about as wide as it is tall' : 'about ' + f.ratio.toFixed(1) + ' times as ' + (f.tall ? 'tall as it is wide' : 'wide as it is tall');
    var off = []; if (f.bleed) { if (f.bleed.l) off.push('left'); if (f.bleed.r) off.push('right'); if (f.bleed.t) off.push('top'); if (f.bleed.b) off.push('bottom'); }
    var withIt = use && !one && !pen ? ' with your ' + use.name : '';
    var t = {
      grab: ['Grab your ' + (md === 'ink' ? 'pen and a pencil' : it), ['Each step plays here once. Draw it on your paper, then press Next.',
        pen ? 'A pen cannot be erased, so keep the first marks short and faint.' : 'Keep the first lines faint. They get erased later.'], ['The paper is held still', pen ? 'Your first touches are short and faint' : 'Your first lines are light enough to erase']],
      frame: ['Mark the edges of the picture', ['Draw a light box, ' + frame + '. Then draw both diagonals. They cross at the middle of the picture.'], ['The box has the same proportion as the photo', 'The diagonals cross in the middle', 'The lines are faint']],
      extremes: ['Find the furthest points', ['Tick the highest, lowest, leftmost and rightmost points of the ' + n + ', then join the ticks into a box.' + (off.length ? ' It runs off the ' + listOf(off) + ' of the picture, so there is no tick there.' : ''), 'The ' + n + ' is ' + ratio + '.'], ['The box sits in the same place inside the frame as in the photo', 'Its height against its width matches the photo']],
      halves: [f.whole ? 'Halve the picture' : 'Halve the box', ['Draw a line through the middle each way. Notice what each one passes through in the photo.', !f.whole && f.elong > 1.6 && T > 1 ? 'Add one long slanted line for the tilt of the whole ' + n + '.' : null, !f.whole && T > 2 ? 'Swing an arc from the short side onto the long side to compare them.' : null], ['The middle lines really are in the middle', 'You know which parts of the ' + n + ' sit on each line']],
      landmarks: [mk.px != null ? 'Drop a plumb line' : mk.ly != null ? 'Draw a level line' : 'Mark the dark shapes', [
        mk.px != null && mk.ly != null ? 'Draw a line straight down from the highest point and a level line from the furthest point at the side. Notice what each one passes through.'
          : mk.px != null ? 'Draw a line straight down from the highest point. Notice what it passes through.' : mk.ly != null ? 'Draw a level line from the furthest point at the side. Notice what it passes through.' : null,
        'Put a small cross in the middle of each big dark shape.'], [mk.px != null ? 'The plumb line is truly upright' : null, mk.ly != null ? 'The level line is truly level' : null, 'Each cross sits in the middle of a dark shape']],
      envelope: ['Wrap it in straight lines', ['Draw ' + f.sides + ' straight lines around the ' + n + ', touching only its outermost points. No curves yet.'], ['Every line is straight', 'Each line leans the same way as in the photo', 'Nothing pokes outside the wrap']],
      blockin: ['Block in the shape', ['Cut the wrap down to the real shape with about ' + f.corners + ' short straight lines, corner to corner.'], ['Still straight lines only', 'The gaps around the shape match the photo', 'The biggest angles match']],
      shadowmap: ['Map the shadows', ['Squint until only light and dark patches are left. The photo is blurred to help. Draw a light line around each dark patch.', share(f.shadow).replace(/^a/, 'A') + ' of the ' + n + ' is in shadow.' + (f.lightFrom ? ' The light comes from the ' + f.lightFrom + '.' : '')], ['You outlined patches of shadow and left the details alone', 'The shadow shapes are the same size as in the photo']],
      mass: ['Mass in the shadows', [
        md === 'ink' ? 'With the pencil, shade every shadow shape very lightly. It is erased later.' : dots ? 'Fill every shadow shape with a few dots set far apart.' : pen ? 'Fill every shadow shape with a few lines set far apart.' : 'Fill every shadow shape with your lightest tone, in loose slanted strokes.',
        'Squint. Your paper and the photo should show the same pattern.'], ['Every shadow shape has some tone', 'Squinting, your paper and the photo show the same pattern', 'The tone is very light']],
      contour: ['Draw the real outline', [
        pen ? 'Now draw with a normal touch. Follow your faint marks, bending where the photo bends.' : (one || ((md === 'graphite' || md === 'charcoal') && SET.guide === 'grey') ? 'Press' : 'Change to your ' + (use ? use.name : 'pencil') + ' and press') + ' a little harder. Follow the straight lines, bending where the photo bends.',
        pen || md === 'ink' ? 'Go over the line twice where the edge meets shadow.' : 'Press harder where the edge meets shadow.'], ['The outline is made of several strokes', 'Edges on the shadow side are darker than edges in the light']],
      features: ['Place the lines inside', ['Add the strongest lines inside the shape' + (sub.face ? ', such as the eyes, the nose and the mouth' : '') + '. Place each one against the middle lines before you draw it.'], ['Each line sits where the middle lines say it should', 'The main lines are darker than the plan']],
      details: ['Add the smaller lines', ['Add the shorter lines such as folds, strands and creases. Keep them lighter than the main lines.'], ['Small lines are lighter than the main ones']],
      erase: ['Lift the plan', [md === 'ink' ? 'Let the ink dry, then erase the pencil underneath.' : 'Press the eraser over the plan until it is faint.'], ['The plan is faint and the drawing is clean']],
      shadow: [dots ? 'Dot one even tone' : 'Lay one flat shadow tone', [
        dots ? 'Fill every shadow shape with evenly spaced dots. Touch the paper and lift. Do not drag.' : pen || md === 'ink' ? 'Fill every shadow shape with parallel lines set well apart.' : 'Fill every shadow shape with light, even hatching. Keep the strokes parallel.'], ['Every shadow shape is covered', dots ? 'The dots are evenly spaced' : 'The strokes all run the same way', 'The tone is even and still fairly light']],
      core: [dots ? 'Dot the core shadows' : 'Darken the core shadows', [
        dots ? 'In the darker half of the shadows, set new dots between the first ones.' : pen || md === 'ink' ? 'Cross the darker half of the shadows with a second set of lines.' : 'Go over the darker half of the shadows again' + withIt + ', at a steeper angle.'], ['There are now two clear steps of dark', dots ? 'The new dots sit between the old ones' : 'The new strokes cross the first ones at an angle']],
      halftone: ['Bridge light and dark', [
        dots ? 'With dots set far apart, tone the areas that are only a little darker than the paper.' : pen || md === 'ink' ? 'With lines set far apart, tone the areas that are only a little darker than the paper.' : 'Very lightly, hatch the areas that are only a little darker than the paper.'], ['Half tones are lighter than every shadow', 'Squinting, your drawing and the photo show the same pattern']],
      cross: [dots ? 'Build up the darks' : 'Cross the hatching', [dots ? 'Add dots to the deeper shadows until they are clearly darker. In the darkest places let them nearly touch.' : 'Lay another set of strokes across the deeper shadows, in the opposite direction.'], ['The deep shadows are clearly darker than the flat tone']],
      model: ['Model the form', [
        dots ? 'With single dots, soften the places where one tone turns into the next.' : pen || md === 'ink' ? 'With short, fine lines, soften the places where one tone turns into the next. Let each line follow the surface it sits on.' : 'Sharpen your pencil. With short, light strokes, soften the places where one tone turns into the next. Let each stroke follow the surface it sits on.'], ['The steps between tones are softer now', dots ? null : 'The short strokes follow the form', 'The lights are still clean paper']],
      veil: ['Lay in the lights', ['With the white chalk pencil, lay a thin, even veil over everything lighter than your paper.'], ['White sits only where the photo is lighter than the paper', 'The veil is thin and even', 'White and dark never mix']],
      accents: ['Place the darkest darks', ['Find the few darkest spots' + (sub.face ? ', such as the pupils, the nostrils and the line of the mouth' : '') + '. ' + (dots ? 'Fill them with dots until almost no paper shows.' : pen || md === 'ink' ? 'Hatch them over and over until almost no paper shows.' : 'Press firmly' + withIt + ' and make them as dark as it will go.'),
        dots ? null : 'Strengthen the outline on the shadow side only.'], ['The darkest spots are in the same places as in the photo', 'There are only a few of them']],
      lights: veil ? ['Pick out the brightest lights', ['Press harder with the white chalk on the few brightest spots, such as ' + (sub.face ? 'the glint in an eye or the ridge of the nose' : 'the edge that faces the light') + '.'], ['One spot is brighter than all the others', 'Most of the white is still a thin veil']]
        : ['Add the lights', ['With the white chalk pencil, hatch the lightest areas. Press hardest on the single brightest spot.'], ['White sits only on the lightest areas', 'One spot is brighter than all the others']],
      finish: ['Sign it', ['Compare it with the photo one last time. Then sign it and write the date.'], []]
    }[pg.id] || ['', [], []];
    return { title: t[0], body: t[1].filter(Boolean), checks: t[2].filter(Boolean), own: ownOf(L, pg), use: use, press: st ? pressText(L, st) : null };
  }

  /* ---------- lessons in writing ---------- */
  var HLES = {}, hlesKeys = [];
  /* the choices a lesson in writing is made from, each checked. Everyday handwriting is always practised with one point. */
  function handPick(c) {
    var way = own(WAYS, c.way) ? c.way : 'callig', hand = own(KINDS, c.hand) ? c.hand : 'italic';
    return { way: way, hand: hand, time: own(HTIMES, c.time) ? c.time : 'study', tool: isWay(way) ? 'mono' : toolFor(hand, own(HTOOLS, c.tool) ? c.tool : 'broad'), word: wordOf(c.word), ink: own(INKS, c.ink) ? c.ink : SET.ink };
  }
  /* what the planner is asked for: see HAND.practice and HAND.build */
  function handOpts(c) { return isWay(c.way) ? { way: c.way, time: c.time, word: c.word, seed: 5 } : { hand: c.hand, time: c.time, tool: c.tool, word: c.word, ink: c.tool === 'broad' ? INKS[c.ink][1] : null, seed: 5 }; }
  /* a practice sheet as the pages need it: the same shape as a drawing lesson, so one player plays both */
  function dressHand(L, sub, c) {
    L.sub = sub; L.mid = c.tool; L.tid = c.time; L.paper = SET.paper; L.color = SET.color; L.ink = c.ink; L.wayId = c.way; L.stages = stagesOf(c.way);
    L.asked = c.word;   /* the word as it was asked for: the lesson's own is shorter when that would not fit the sheet */
    L.va = 1.55;   /* a sheet of writing is far taller than a screen: its small pictures show this shape of it, the rows a step works in */
    L.medium = { inked: c.tool === 'broad', hand: true };
    L.pages = [{ id: 'grab', stage: 'paper' }].concat(L.steps.map(function (s, i) { return { id: s.id, stage: s.stage, i: i }; })).concat([{ id: 'finish', stage: 'polish' }]);
    L.eraseAt = L.steps.length; L.steps.forEach(function (s, i) { if (s.id === 'erase') L.eraseAt = i; });
    L.mins = L.steps.map(function (s) { return s.min; });
    return L;
  }
  /* a promise of the lesson for a word. Asking again for the same one gives the same promise. */
  function getHand(sub, c0) {
    var c = handPick(c0), way = isWay(c.way), key = [sub.id, c.way, way ? '' : c.hand, c.time, c.tool, c.word, c.tool === 'broad' ? c.ink : '', SET.paper].join('|');
    if (HLES[key]) return HLES[key];
    var p = K.work({ op: 'hand', opts: handOpts(c) }).then(function (L) { return dressHand(L, sub, c); });
    HLES[key] = p; hlesKeys.push(key); if (hlesKeys.length > 8) delete HLES[hlesKeys.shift()];
    p.catch(function () { if (HLES[key] === p) delete HLES[key]; });
    return p;
  }
  /* the lesson for the choices in hand, whichever kind it is */
  function lessonFor(c) { return isHand(c.sub) ? getHand(c.sub, c) : getLesson(c.sub, c.time, c.medium, c.color, c.ink); }
  /* which of the three ways of writing calligraphy opens: with only a pencil or only a pen to hand, the one that needs nothing else */
  function handChoice() { return SET.have !== 'any' ? 'mono' : own(HTOOLS, LAST.htool) ? LAST.htool : 'broad'; }
  /* the picture of the instrument each way is written with */
  function handKind(tool, ink) { return tool === 'broad' ? ['nib', INKS[ink][2]] : tool === 'twin' ? ['twin', null] : ['hb', null]; }
  /* the measures of the hand a lesson is in. Everyday handwriting is the italic, written with one point. */
  function hOf(L) { var h = HAND.HANDS[L.hand]; return h && !h.of ? h : HAND.HANDS.italic; }
  /* the instrument a step is done with */
  function handTool(L, role, id) {
    if (role === 'eraser') return { kind: 'eraser', name: 'eraser' };
    if (isWay(L.wayId)) return { kind: 'hb', name: role !== 'pencil' ? 'pencil or pen' : id === 'gaps' ? 'pencil' : id === 'before' ? 'pencil or pen, and a ruler' : 'pencil and ruler' };
    if (role === 'pen' && L.tool === 'broad') return { kind: 'nib', rgb: INKS[L.ink][2], name: 'broad pen' };
    if (role === 'pen' && L.tool === 'twin') return { kind: 'twin', name: 'two pencils' };
    if (role === 'pencil') return { kind: 'hb', name: id === 'gaps' ? 'pencil' : L.tool === 'twin' ? 'one point of the pair, and a ruler' : 'pencil and ruler' };
    return { kind: 'hb', name: 'pencil' };
  }
  function handKit(L) {
    var out = [];
    if (isWay(L.wayId)) return [['hb', null, 'One pencil or pen', 'the one you write with every day'], ['ruler', null, 'Ruler', 'any straight edge']];
    if (L.tool === 'broad') out.push(['nib', INKS[L.ink][2], 'Broad pen, 3 to 6 mm wide', 'a calligraphy marker, a parallel pen or a dip pen'], ['hb', null, 'Pencil', 'for the lines']);
    if (L.tool === 'twin') out.push(['twin', null, 'Two pencils and tape', 'side by side, points level. A rubber band works too']);
    if (L.tool === 'mono') out.push(['hb', null, 'One pencil', 'kept sharp. Any pen works too']);
    out.push(['ruler', null, 'Ruler', 'any straight edge']);
    if (L.tool === 'broad' && L.tid !== 'quick') out.push(['eraser', null, 'Eraser', 'for the pencil lines, once the ink is dry']);
    return out;
  }
  /* a number as a word, a number of nib widths, a length in mm, a number of times */
  var NUMW = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  function numw(n) { return NUMW[n] || String(n); }
  function nibs(v) { return v === 1.5 ? 'one and a half nib widths' : v === 1 ? 'one nib width' : numw(v) + ' nib widths'; }
  function mm(v) { var r = Math.round(v * 2) / 2; return r >= 10 && r % 10 === 0 ? r / 10 + ' cm' : r + ' mm'; }
  function plural(n, one, many) { return numw(n) + ' ' + (n === 1 ? one : many); }
  function times(n) { return ['once', 'twice', 'three times', 'four times', 'five times', 'six times'][n - 1] || n + ' times'; }
  function quoted(w) { return '“' + w + '”'; }
  /* things said as a list: a, b and c */
  function saidOf(cs) { return cs.length < 2 ? cs.join('') : cs.slice(0, -1).join(', ') + ' and ' + cs[cs.length - 1]; }
  /* How big the writing comes out on real paper, in cm to a unit of the sheet. A nib is 3.8 mm wide and two pencils stand
     7 mm apart. One pencil writes calligraphy between lines 1 cm apart, and everyday handwriting on lines 5 mm apart. */
  function cmOf(L) { return isWay(L.wayId) ? 0.1 : L.tool === 'broad' ? 0.38 : L.tool === 'twin' ? 0.7 : 1 / hOf(L).x; }
  function handPaper(L) {
    var H = hOf(L), wd = L.ww || 0, cm;
    if (isWay(L.wayId)) return 'Any paper. 5 mm squared or dot grid paper saves the ruling.';
    if (L.tool === 'broad') { cm = Math.max(2, Math.round(wd * 0.38)); return 'Smooth paper.' + (wd ? ' With a 3.8 mm nib the word is about ' + cm + ' cm long' + (cm > 17 ? ', so turn the sheet sideways.' : '.') : ''); }
    if (L.tool === 'twin') { cm = Math.max(4, Math.round(wd * 0.7)); return 'Large paper, or sheets turned sideways. Small letters come out about ' + (Math.round(H.x * 7) / 10) + ' cm tall' + (wd ? ' and the word ' + cm + ' cm long.' : '.'); }
    return 'Any paper. Small letters stand between lines 1 cm apart.';
  }

  /* ---------- what each step of a lesson in writing says ---------- */
  /* What is said of each hand: the name of each family of letters, how its letters are made (with a broad pen, and where that
     differs with one point), what to look for in its strokes ([the stroke it is about, with a pen, with one point]), and the
     model a second look is judged against. */
  var HT = {
    italic: {
      famn: { straight: 'Straight letters', arch: 'Arch letters', cup: 'Cup letters', bowl: 'Bowl letters', lobe: 'The letters b and p', oval: 'Oval letters', diagonal: 'Diagonal letters', 'arch+cup': 'Arch and cup letters', 'bowl+lobe': 'Bowl letters', 'oval+diagonal': 'Oval and diagonal letters' },
      famt: {
        straight: 'Each one is the downstroke, with a small hook going in and coming out.',
        arch: 'Go down, travel back up the same line, and branch out low into the arch.',
        cup: 'The arch turned over: down, round the bottom, and up to the top.',
        bowl: 'Start at the top right. Go round the bowl and back up, then straight down.',
        lobe: 'The downstroke first. Then the arch, closed along the bottom.',
        oval: 'Two strokes that meet: the left side first, then the right.',
        diagonal: 'Thick going down to the right, thin coming back up.' },
      famt1: { diagonal: 'Down to the right, then back up.' },
      strokes: [[null, 'The downstrokes lean with the slanted lines'], ['n', 'The arch leaves the downstroke low, about a third of the way up'], ['o', 'The oval is about half as wide as it is tall']],
      form: 'arches that branch out of the downstroke low; ovals about half as wide as they are tall; even white between letters' },
    foundational: {
      famn: { straight: 'Straight letters', round: 'Round letters', lobe: 'Stem and bowl', arch: 'Arched letters', diagonal: 'Diagonal letters', spine: 'Double curves', 'round+lobe': 'Round letters', 'diagonal+spine': 'Diagonals and double curves' },
      famt: {
        straight: 'Pull the stem straight down, with a small hook in at the top and a small hook out at the foot.',
        round: 'Each begins with the left half of the o, pulled from the thin place at the upper left down and round to the lower right.',
        lobe: 'Pull the stem first. Then begin inside it just under the waistline and pull the right half of the o over and down.',
        arch: 'Begin the arch inside the stem just under its top, take it over like the top of the o and pull it straight down.',
        diagonal: ['Pull every slanting stroke from the top down.', ['vwy', 'Hold the pen a little steeper for {}.'], ['z', 'Turn the pen flat for the slant of z.']],
        spine: ['The middle stroke curves one way and then the other.', ['s', 'In s it is pulled first.'], ['g', 'In g it hangs under a small o.']] },
      famt1: { round: 'Each begins with the left half of the o, pulled from the upper left down and round to the lower right.', diagonal: 'Pull every slanting stroke from the top down.' },
      strokes: [[null, 'The downstrokes are upright and equally thick', 'The downstrokes are upright and parallel'], ['o', 'The o is round, with its thin places at the upper left and the lower right', 'The o is as wide as it is tall'], ['n', 'The arch leaves the stem thin, just under its top', 'The arch leaves the stem just under its top']],
      form: 'a circular o that every arch and bowl repeats; stems spaced a little closer than the two stems of n' },
    uncial: {
      famn: { straight: 'Straight letters', round: 'Round letters', arch: 'Arch letters', bowl: 'Bowl letters', diagonal: 'Diagonal letters', 'arch+bowl': 'Arch and bowl letters' },
      famt: {
        straight: 'Pull the stem straight down from a small wedge at the top, then add the foot, hook or bar.',
        round: 'Start where the line is thin at the upper left. Pull the left side down and round, then the top and right side from the same start.',
        arch: ['Pull the stem. Start the arch inside the stem near the top and carry it over and down, as round as the o.', ['u', 'For u, turn that shape over.']],
        bowl: 'Pull the stem. Then pull the bowl out of the stem near the top, round, and back into the stem as a thin line.',
        diagonal: ['Thick strokes go down to the right, thin ones down to the left.', ['vwy', 'Turn the pen to 45° for {}.'], ['n', 'Turn it to 45° for the uprights of n.'], ['z', 'Hold it level for the slant of z.']] },
      famt1: { straight: 'Pull the stem straight down from a small tick at the top, then add the foot, hook or bar.', round: 'Start at the upper left. Pull the left side down and round, then the top and right side from the same start.', bowl: 'Pull the stem. Then pull the bowl out of the stem near the top, round, and back into the stem.', diagonal: 'Pull every slanting stroke from the top down.' },
      strokes: [[null, 'The stems are upright and equally thick', 'The stems are upright and parallel'], ['o', 'The o is a little wider than it is tall, and thin at the upper left and lower right', 'The o is a little wider than it is tall'], ['h', 'The arch and the bowl start inside the stem near the top']],
      form: 'round, wide letters with an o a little wider than it is tall; no dot on i or j; letters set close with even gaps' },
    gothic: {
      famn: { straight: 'Straight letters', bar: 'Letters with a bar', arch: 'Arch letters', cup: 'Cup letters', box: 'Box letters', open: 'Open letters', 'straight+bar': 'Straight and barred letters', 'box+open': 'Box and open letters' },
      famt: {
        straight: 'Pull a diamond down to the right, drop the downstroke, and end with a second diamond.',
        bar: ['Pull the bar from left to right just under the waistline.', ['tf', 'In {} it comes after the downstroke.'], ['z', 'In z it comes first.']],
        arch: 'Set the nib on the downstroke and slide it up its own edge to the waistline. Then pull a diamond into the next downstroke.',
        cup: 'End the first downstroke with a diamond that reaches into the foot of the next one.',
        box: 'Write the left side and its foot, then the top and the right side, so the two strokes close at both corners.',
        open: 'Write the left side of the box, add a short stroke along the top, and leave the right side open.' },
      famt1: { straight: 'A short slanted tick, the downstroke, and a second tick at the foot.', arch: 'From the top of the downstroke, a thin line up to the waistline, then a slanted tick into the next downstroke.', cup: 'End the first downstroke with a tick that reaches into the foot of the next one.' },
      strokes: [[null, 'The downstrokes are upright and all one width', 'The downstrokes are upright and parallel'], ['dia', 'Each diamond touches its line with one corner', 'Each tick touches its line'], ['o', 'The white inside the box is as wide as a downstroke', 'The white inside the box is as wide as the white between letters']],
      form: 'straight stems that begin and end in a short slanted stroke, a diamond when a broad pen makes it; an o with six straight sides; white inside and between letters as wide as a stem' }
  };
  function htOf(L) { return HT[L.hand] || HT.italic; }
  /* The families of a step that have a letter in it, and what is said of them. A sentence about particular letters is said
     only when one of them is there; {} in it stands for those that are. hand: whose families. cs: the letters of the step. */
  function famsIn(hand, fam, cs) {
    var fs = (HAND.HANDS[hand] || HAND.HANDS.italic).fams || [], of = {};
    fs.forEach(function (f) { of[f[0]] = f[1]; });
    var all = fam.split('+'), here = all.filter(function (f) { return !of[f] || anyOf(cs, of[f]); });
    return here.length ? here : all;
  }
  function famSay(T, f, cs, mono) {
    var v = (mono && T.famt1 && T.famt1[f]) || T.famt[f], out = [];
    if (!v) return [];
    if (typeof v === 'string') return [v];
    v.forEach(function (q) {
      if (typeof q === 'string') { out.push(q); return; }
      var here = cs.filter(function (c) { return q[0].indexOf(c) >= 0; });
      if (here.length) out.push(q[1].replace('{}', saidOf(here)));
    });
    return [out.join(' ')];
  }
  var HSHORT = { grab: 'Get ready', base: 'Baseline', ladder: 'Nib ladder', lines: 'Lines', angle: 'Pen angle', strokes: 'Strokes', word: 'Word', gaps: 'Spacing', copy: 'Fair copy', shade: 'Shade', erase: 'Erase lines', finish: 'Sign it',
    before: 'Your usual', push: 'Push-pull', ovals: 'Ovals', rovals: 'Ovals back', arcade: 'Arches', garland: 'Cups', downs: 'Downstrokes', trio: 'Heights', bodies: 'Bodies', fence: 'Even row', pairs: 'Pairs', rhythm: 'minim', talls: 'Tall and long', saw: 'Zigzag', jd: 'From the foot', jh: 'From the top', own: 'Your joins', through: 'Slant check', after: 'Again', small: 'Small' };
  function lettersOf(st) { var out = []; (st.spots || []).forEach(function (sp) { if (out.indexOf(sp.ch) < 0) out.push(sp.ch); }); return out; }
  /* how many times each thing of a step is written, and on how many rows of the sheet */
  function repsOf(st) { var sp = st.spots || [], n = 0; sp.forEach(function (q) { if (q.ch === sp[0].ch) n++; }); return Math.max(1, n); }
  function rowsIn(st) { var seen = []; (st.spots || []).forEach(function (q) { if (seen.indexOf(q.row) < 0) seen.push(q.row); }); return Math.max(1, seen.length); }
  /* which letters of a hand have a tall stroke, and which a tail. The dot of i and j is no tall stroke. */
  function zonesOf(L) { var Z = L.zones || { tall: 'bdhkl', tail: 'gjpqy' }; return { tall: Z.tall.replace(/[ij]/g, ''), tail: Z.tail }; }
  function anyOf(cs, set) { for (var q = 0; q < cs.length; q++) if (set.indexOf(cs[q]) >= 0) return true; return false; }
  function handShort(L, pg) {
    var st = pg.i == null ? null : L.steps[pg.i], c, way = isWay(L.wayId);
    if (st && /^fam/.test(st.id)) { c = lettersOf(st); return c.length <= 7 ? c.join(' ') : 'Letters'; }
    if (way && pg.id === 'finish') return 'Compare';
    if (pg.id === 'angle' && L.tool === 'mono') return hOf(L).slant > 0 ? 'Slant' : 'Downstroke';
    if (pg.id === 'ladder' && L.tool === 'twin') return 'Ladder';
    return HSHORT[pg.id] || pg.id;
  }
  /* what a step leaves to the person writing. The lines and the pen angle leave nothing: there the hand being learned decides. */
  function handOwn(L, pg) {
    var st = pg.i == null ? null : L.steps[pg.i], c, Z = zonesOf(L), wy = L.wayId;
    if (isWay(wy)) {
      if (pg.id === 'grab') return 'This mark means the choice is yours. Your handwriting should stay yours.';
      if (pg.id === 'own') return 'A join that slows you down or spoils a letter can be left out. Many good hands lift often.';
      if (pg.id === 'word') return wy === 'spacing' ? 'Tight or airy, the spacing is yours. Keep it even.' : wy === 'slant' ? 'Upright, a little forward, or more: the slant is yours. Keep it the same.' : wy === 'size' ? 'Large or small, the size is yours. Keep the three heights in step.' : null;
      if (pg.id === 'small') return 'Your everyday size is the one that matters. Keep what you practiced at it.';
      if (pg.id === 'finish') return 'Where your letters differ from the model and still read easily, keep them. That is your hand.';
      return null;
    }
    if (pg.id === 'grab') return 'The letter shapes are the lesson. This mark means the choice is yours.';
    if (st && /^fam/.test(st.id)) { c = lettersOf(st); return anyOf(c, Z.tall) || anyOf(c, Z.tail) ? 'How far the tall strokes and the tails reach is yours to set. Keep them alike.' : null; }
    if (pg.id === 'word') return L.hand === 'gothic' ? null : 'Tight or airy, the spacing is yours. Keep it even.';
    if (pg.id === 'copy') return hOf(L).slant > 0 ? 'Change one thing on purpose: a longer tail, a taller stroke, more lean.' : 'Change one thing on purpose: a longer tail, a taller stroke, a wider gap.';
    if (pg.id === 'finish') return 'Where your letters differ from these and you like them, keep them. That is your hand.';
    return null;
  }
  /* the steps of a lesson in calligraphy */
  function calligText(L, pg, st) {
    var H = hOf(L), T = htOf(L), tl = L.tool, broad = tl === 'broad', twin = tl === 'twin', mono = tl === 'mono', A = H.pen, lean = H.slant > 0, X = H.x, k1 = 10 / X;
    var n4 = 0, n2 = 0, cs = st ? lettersOf(st) : [], nk = 0, seenK = {}, fam = st && st.fam ? st.fam : '', Z = zonesOf(L), t;
    L.rows.forEach(function (r) { if (r.four) n4++; else n2++; });
    /* on real paper the rows may run past one sheet, which holds about 26 cm of rows upright and 19 cm turned sideways */
    var sideways = twin || (broad && /sideways/.test(handPaper(L))), more = L.nib && L.h / L.nib * cmOf(L) > (sideways ? 19 : 26);
    L.keys.forEach(function (k) { if (!seenK[k]) { seenK[k] = 1; nk++; } });
    var even = X === H.asc && X === H.desc, upLine = lean ? 'Every letter leans the same way' : 'Every letter stands upright';
    /* how far apart the four lines are ruled */
    var gaps = even ? 'each line ' + (mono ? mm(X * k1) : nibs(X)) + ' from the next'
      : 'the ascender line ' + (mono ? mm(H.asc * k1) : nibs(H.asc)) + ' above the waistline and the descender line ' + (mono ? mm(H.desc * k1) : nibs(H.desc)) + ' below the baseline';
    t = {
      grab: [broad ? 'Grab your pen' : twin ? 'Tape two pencils together' : 'Grab your pencil', [
        twin ? 'Side by side, with the points level. Together they write the two edges of a broad pen stroke.' : null,
        'Each step plays here once. Write it on your paper, then press Next.',
        broad ? 'The lines are ruled in pencil, lightly.' : null],
        [broad ? 'Your pen writes thick one way and thin the other' : twin ? 'Both points touch the paper together' : 'The pencil is sharp', 'The paper is held still']],
      base: ['Rule a baseline', ['Rule one light line across the page, about ' + (broad ? '3' : twin ? '5' : '2') + ' cm from the top.'], ['The line is level', 'It is faint']],
      ladder: [broad ? 'Measure with the nib' : 'Measure with the two points', [
        (broad ? 'Hold the pen so its edge is upright.' : 'Hold the pencils so one point is straight above the other.') + ' Make ' + numw(X) + ' short marks, stacked like stairs, each starting where the last one ended.',
        'The top of the stairs is how tall your small letters are.'], [upper1(numw(X)) + ' marks, with no gaps between them', 'Each one starts level with the top of the one below']],
      lines: ['Rule the other lines', [
        mono ? 'Rule the waistline 1 cm above the baseline.' : 'Rule the waistline across the top of the stairs.',
        (n2 > 1 ? 'Rule ' + plural(n2 - 1, 'more pair', 'more pairs') + ' of those two lines for the strokes. Then rule ' : 'Then rule ') + plural(n4, 'row', 'rows') + ' of four lines for ' + (n2 > 1 ? 'letters' : 'the strokes and the letters') + ': ' + gaps + '.',
        lean ? 'Add slanted lines leaning ' + H.slant + '°, which is 1 across for every 8 up. Every letter leans with them.' : null,
        more ? 'When a sheet is full, rule the next one the same way.' : null],
        ['The lines are parallel', even ? 'Each gap is ' + (mono ? mm(X * k1) : nibs(X)) : mono ? 'The waistline is 1 cm above the baseline' : 'The waistline sits on top of the stairs', lean ? 'The slanted lines all lean the same way' : null]],
      angle: mono ? (lean ? ['Practice the slant', ['Draw eight downstrokes between the lines, each leaning like the slanted lines.', 'Then a zigzag: lightly up, firmly down.'], ['The downstrokes are parallel', 'They lean with the slanted lines']]
          : ['Practice the downstroke', ['Draw eight downstrokes between the lines, each straight up and down.'], ['The downstrokes are parallel', 'They stand upright']])
        : [broad ? 'Find the pen angle' : 'Find the angle', [
          (broad ? 'Turn the pen until its edge sits at ' + A + '° to the baseline.' : 'Turn the pencils until a line through both points sits at ' + A + '° to the baseline.') + ' Keep it there for every stroke. It never turns in your fingers.',
          broad ? 'Draw a zigzag: up along the edge for the thinnest line, straight down for a thick one.' : 'Draw a zigzag: going up, the two lines run together. Coming down, they run apart.',
          'Then two plus signs. ' + (A === 45 ? 'At 45° both bars come out the same width.' : 'At ' + A + '° the upright bar comes out thicker than the level one.'),
          SET.hand === 'left' && broad ? 'Left-handed: turn the paper clockwise until the edge sits at ' + A + '°, or use a left-oblique nib.' : null],
          [broad ? 'The upstrokes are hairlines' : 'Going up, the two lines nearly touch', 'The downstrokes are all the same width', A === 45 ? 'Both bars of each plus sign match' : 'In each plus sign the upright bar is the thicker one']],
      strokes: ['Learn the ' + numw(nk) + ' strokes', [
        'Every letter is built from these. Start each at the dot and follow the arrows.',
        broad ? 'Going up, barely touch the paper. Coming down, press evenly.' : twin ? 'Keep both points on the paper all the way.' : null,
        'Write the downstroke three times, then each of the others.'],
        T.strokes.map(function (c) { return c[0] && !seenK[c[0]] ? null : mono && c[2] ? c[2] : c[1]; })],
      word: ['Write the word', [mono ? (lean ? 'Now the whole word. Keep the letter shapes and the lean.' : 'Now the whole word. Keep the letter shapes, and keep them upright.') : lean ? 'Now the whole word. Keep the pen angle and the lean.' : 'Now the whole word. Keep the pen angle, and keep the letters upright.',
        L.hand === 'gothic' ? 'The white between two letters should be as wide as the white inside a letter.' : 'Look at the white between the letters. It should be even.'],
        [upLine, 'The letters sit on the baseline', 'The white between letters looks equal']],
      gaps: ['Check the spacing', ['With a pencil, shade the white between each pair of letters. The patches should be about the same size.', L.hand === 'gothic' ? 'In this hand every gap is alike, about as wide as a downstroke.' : 'Two straight sides stand furthest apart. Two round sides stand closest.'], ['The shaded patches are about equal', 'You know which gap you would change']],
      copy: ['Write it again', ['Write the word once more on the last row. Fix the one gap that was most wrong.'], ['The spacing is more even than the first time', lean ? 'The letters lean the same way' : 'The letters stand upright']],
      shade: ['Shade the strokes', ['With one pencil, fill between the double lines. Now it reads as broad pen writing, thick where the two lines run apart and thin where they meet.'], ['The thick strokes are filled', 'The thin strokes stay thin']],
      erase: ['Erase the lines', ['Let the ink dry. Then erase the pencil lines around your word.'], ['The ink did not smear', 'The pencil lines are gone']],
      finish: ['Sign it', ['Circle the letter you like best. Then sign the sheet and write the date.'], []]
    }[pg.id];
    if (!t && st && /^fam/.test(st.id)) {
      var fms = fam === 'all' ? [] : famsIn(L.hand, fam, cs);
      t = [fam === 'all' ? 'The letters of your word' : cs.length === 1 && T.famn[fms.join('+')] === 'The letters b and p' ? 'The letter ' + cs[0] : T.famn[fms.join('+')] || T.famn[fam] || 'Letters', (fam === 'all' ? ['Follow the numbers and the arrows on each one.'] : fms.reduce(function (a, f) { return a.concat(famSay(T, f, cs, mono)); }, [])).concat([
        (cs.length === 1 ? 'Write it ' : 'Write each one ') + times(repsOf(st)) + '.' + (L.tid === 'full' && cs.length > 1 ? ' Start with ' + cs[0] + '. The rest are built on it.' : '')]),
        [upLine, 'Small letters touch the baseline and the waistline', anyOf(cs, Z.tall) ? 'Tall strokes reach the ascender line' : null, anyOf(cs, Z.tail) ? 'Tails reach the descender line' : null]];
    }
    return t;
  }
  /* The steps of a lesson in everyday handwriting. One quality is practiced at a time: a first line written as always,
     drills, letters, the word, and the line written again. */
  var WGRAB = { move: 'Loose, even movement comes first. Letters follow.', shapes: 'Every small letter is built from a few strokes. Learn those and the letters follow.', size: 'Even writing stands on three heights: small letters, tall strokes and tails.',
    spacing: 'Even spacing is even white between letters.', slant: 'Any slant reads well if every downstroke shares it.', joins: 'Joins make writing faster. Each one is a short line from the end of one letter to the start of the next.' };
  var WAFTER = { move: 'Keep it light and moving.', shapes: 'Take care over the one letter you liked least.', size: 'Fix the one height that was off.', spacing: 'Fix the one gap that was most wrong.', slant: 'Straighten the one letter that leaned off.', joins: 'Join it at a slightly quicker pace.' };
  var WWORD = {
    move: [['Now the whole word, at the same easy pace as the drills.'], ['The line is light and even', 'The letters sit on the baseline']],
    shapes: [['Now the whole word. Every letter is made of the strokes you practiced.'], ['Each letter is built from those strokes', 'The letters sit on the baseline', 'The downstrokes lean alike']],
    size: [['Now the whole word. Small letters fill the middle space. Tall strokes and tails each touch their line.'], ['Small letters are all one height', 'Tall strokes touch the ascender line', 'Tails touch the descender line']],
    spacing: [['Now the whole word. Look at the white between the letters, not at the letters.'], ['The letters sit on the baseline', 'The white between letters looks equal']],
    slant: [['Now the whole word. Every downstroke runs parallel to the slanted lines.'], ['Every downstroke leans the same way', 'The letters sit on the baseline']],
    joins: [['Now the whole word, joined where the model joins it.'], ['Each join is one unbroken line', 'The letters keep their shapes inside the joins']]
  };
  function wayText(L, pg, st) {
    var wy = L.wayId, word = quoted(L.word), reps = times(L.reps), cs = st ? lettersOf(st) : [], fam = st && st.fam ? st.fam : '', I = HT.italic, Z = zonesOf(L), t, n2 = 0, n4 = 0, small = false, seenK = {}, nk = 0;
    var sets = st && st.spots ? st.spots.length : 0, nr = st ? rowsIn(st) : 1, tr = L.trio || ['d', 'a', 'g'], lifts = L.lifts || [], pairs = L.pairs || [];
    L.rows.forEach(function (r, i) { if (!i) return; if (r.kind === 4 && r.k < 1) small = true; else if (r.kind === 4) n4++; else if (r.kind === 2) n2++; });
    (L.keys || []).forEach(function (k) { if (!seenK[k]) { seenK[k] = 1; nk++; } });
    /* a sheet of paper holds about 25 cm of rows, and a unit of the sheet is 1 mm */
    var more = L.nib && L.h / L.nib * 0.1 > 25, groups = function (n) { return sets > 1 ? plural(sets, 'group', 'groups') + ' of ' + n : numw(n); };
    var mine = pairs.some(function (p) { return L.word.indexOf(p) >= 0; });
    t = {
      grab: ['Grab your pencil', ['Any pencil or everyday pen will do.', WGRAB[wy], 'Each step plays here once. Write it on your paper, then press Next.'], ['The paper is held still', 'Your forearm rests on the table']],
      before: ['Write it your usual way', ['Rule one line and write ' + word + ' on it as you always do.', 'Keep this line. You compare with it at the end.'], ['It is your normal writing', 'You wrote at your normal speed']],
      lines: ['Rule the lines', [
        (n2 ? 'Rule ' + plural(n2, 'pair', 'pairs') + ' of lines 5 mm apart for the drills. Then rule ' : 'Rule ') + plural(n4, 'row', 'rows') + ' of four lines, each 5 mm from the next, for ' + (n2 ? 'letters.' : 'the drills and the letters.'),
        L.lean ? 'Add slanted lines about ' + Math.round(L.lean) + ' mm apart, leaning 7°. That is 1 across for every 8 up.' : null,
        'On 5 mm squared or dot grid paper, use the printed lines.',
        small ? 'Last, one more baseline for writing at your everyday size.' : null,
        more ? 'When a sheet is full, rule the next one the same way.' : null], ['The lines are parallel', 'Each gap is 5 mm', L.lean ? 'The slanted lines all lean the same way' : null]],
      push: ['Push and pull', ['Draw strokes down and up without lifting, close together.' + (sets > 1 ? ' Make ' + plural(sets, 'set', 'sets') + '.' : ''), 'Rest the forearm on the table and let it slide as the row grows.'], ['The strokes are the same height', 'They are evenly spaced', 'The pencil never left the paper within a set']],
      ovals: ['Ovals', ['Draw ovals one over the next, sliding slowly to the right, without lifting.' + (sets > 1 ? ' Make ' + plural(sets, 'set', 'sets') + '.' : ''), 'Go over the top to the left, the way an o is written.'], ['The ovals are the same size', 'They lean the same way', 'The line stays light']],
      rovals: ['Ovals, the other way', ['The same ovals, going over the top to the right, the way the arch of an n turns.'], ['The ovals are the same size', 'The line stays light']],
      arcade: ['Arches', ['Write a row of joined arches, like the letter m carried on.', 'Down, back up the same line, over, and down again.'], ['The downstrokes are parallel', 'The arches are equally wide']],
      garland: ['Cups', ['The arches turned over: a row of joined cups, like the letter u carried on.'], ['The downstrokes are parallel', 'The cups are equally wide']],
      downs: wy === 'slant' ? ['Downstrokes', ['Write ' + groups(6) + ' short strokes side by side, each parallel to the slanted lines.', 'Pull each one toward you. Turn the paper until that feels natural.'], ['The strokes are parallel', 'They touch both lines']]
        : ['The downstroke', ['One straight stroke pulled down is in nearly every letter. Write ' + groups(6) + ' of them between the two lines.'], ['The strokes are straight', 'They are parallel', 'They touch both lines']],
      strokes: ['Learn the ' + numw(nk) + ' strokes', ['Every letter is built from these. Start each at the dot and follow the arrows.', 'Write the downstroke three times, then each of the others.'],
        I.strokes.map(function (c) { return c[0] && !seenK[c[0]] ? null : c[1]; })],
      trio: ['The three heights', ['Write ' + tr.join('') + ' ' + times(Math.max(2, sets)) + ': a tall letter, a small one and one with a tail.', 'The tall stroke touches the ascender line, the small letter fills the middle, the tail touches the descender line.'], ['The tall stroke touches the ascender line', 'The small letter touches the waistline and the baseline', 'The tail touches the descender line']],
      bodies: ['Same body, three heights', ['a, d and g have the same body. Only the stroke on the right changes: short, tall, long.', 'Write adg ' + times(Math.max(2, sets)) + ' and keep the three bodies the same size.'], ['The three bodies are the same size', 'The stroke of d is twice as tall as the body']],
      fence: ['An even row', ['Write ' + groups(8) + ' downstrokes, each the same distance from the last, like fence posts.', 'Look at the white between them, not at the strokes.'], ['The gaps are equal', 'The strokes are parallel']],
      pairs: ['Three kinds of pair', ['Two straight sides stand furthest apart (il). A straight and a round side stand closer (no). Two round sides stand closest (oc).', 'Write the three pairs so the white inside each looks the same.' + (nr > 1 ? ' Write the row ' + times(nr) + '.' : '')], ['The white in each pair looks the same', 'il is the widest apart and oc the closest']],
      rhythm: ['A word of downstrokes', ['Write minim' + (nr > 1 ? ' ' + times(nr) : '') + '. The white inside n and m sets the spacing. Leave about the same between letters.'], ['The downstrokes are evenly spaced', 'No gap shows where one letter ends and the next begins']],
      talls: ['Tall strokes and long strokes', ['Long strokes show a wandering slant most. Write tall strokes from the ascender line down to the baseline and long ones from the waistline down to the descender line, in turn.'], ['Every stroke is parallel to the slanted lines', 'Each stroke touches the two lines it runs between']],
      saw: ['The join movement', ['Down, then up on a slope to the top of the next stroke, without lifting. That upward slope is a join.'], ['The downstrokes are parallel', 'The upstrokes all have the same slope']],
      jd: ['Joins from the foot', ['After a letter that ends on the baseline, the pencil climbs on a slope into the next letter.', 'Into n it meets the top of the downstroke. Into a it goes over the top, and the a comes back along it. Into e it runs into the loop.', 'Write each pair ' + reps + '.'], ['Each join is one unbroken line', 'The second letter keeps its shape']],
      jh: ['Joins from the top', ['o, r, v and w end at the waistline, and so does the bar of t and f. From there the join is a short line across.', 'Write each pair ' + reps + '.'], ['The join runs along the waistline', 'It does not sag']],
      own: ['The joins in your word', [mine ? 'These pairs of ' + word + ' join. Write each ' + reps + '.' : 'No two letters of ' + word + ' join in this model. Write these pairs ' + reps + ' instead.',
        !lifts.length ? null : lifts.length > 5 ? 'In ' + numw(lifts.length) + ' places the pencil lifts between two letters. The model shows where.' : 'In ' + saidOf(lifts) + ' the pencil lifts between the two letters.'], ['Each join is one unbroken line', 'Both letters keep their shapes']],
      word: ['Write the word', WWORD[wy][0], WWORD[wy][1]],
      gaps: ['Check the spacing', ['With a pencil, shade the white between each pair of letters. The patches should be about the same size.', 'Two straight sides stand furthest apart. Two round sides stand closest.'], ['The shaded patches are about equal', 'You know which gap you would change']],
      through: ['Check the slant', ['Rule a light line through every downstroke of your word and carry it past the letter.', 'The lines should be parallel. One that leans away shows the letter to fix.'], ['The ruled lines are parallel', 'You know which letter you would change']],
      after: ['Write it again', ['Write ' + word + ' once more on the next row. ' + WAFTER[wy]], ['It is more even than the first line', 'You wrote it at an easy pace']],
      small: ['Now at everyday size', ['On the last line, write it at the size you normally write, with only the baseline to guide you.'], ['It still reads easily', 'What you practiced is still there']],
      finish: ['Compare the two lines', ['Put the first line beside the last one and circle what improved.', 'Sign the sheet and write the date.'], []]
    }[pg.id];
    if (!t && st && /^fam/.test(st.id)) {
      var tall = anyOf(cs, Z.tall + 'f'), tail = anyOf(cs, Z.tail), hasT = cs.indexOf('t') >= 0;
      var fms = /^(all|small|tall|tail)$/.test(fam) ? [] : famsIn('italic', fam, cs);
      var ttl = fam === 'all' ? 'The letters of your word' : fam === 'small' ? 'Small letters' : fam === 'tall' ? 'Tall letters' : fam === 'tail' ? 'Letters with tails' : I.famn[fms.join('+')] || I.famn[fam] || 'Letters';
      var how = fam === 'all' ? [wy === 'move' ? 'Write each letter at the same easy pace as the drills.' : wy === 'slant' ? 'Write each letter so its downstroke runs parallel to the slanted lines.' : 'Follow the numbers and the arrows on each one.']
        : fam === 'small' ? ['These fill the space between the waistline and the baseline, and touch both.']
        : fam === 'tall' ? [tall ? 'The tall stroke starts on the ascender line.' : null, hasT ? (tall ? 't is shorter. It starts a little above the waistline.' : 't starts a little above the waistline, well short of the ascender line.') : null]
        : fam === 'tail' ? ['The tail ends on the descender line.']
        : fms.reduce(function (a, f) { return a.concat(famSay(I, f, cs, true)); }, []);
      if (ttl === 'The letters b and p' && cs.length === 1) ttl = 'The letter ' + cs[0];
      t = [ttl, how.concat([(cs.length === 1 ? 'Write it ' : 'Write each one ') + times(repsOf(st)) + '.' + (wy === 'shapes' && L.tid === 'full' && cs.length > 1 ? ' Start with ' + cs[0] + '. The rest are built on it.' : '')]),
        [wy === 'move' ? 'The line stays light' : wy === 'slant' ? 'Every downstroke is parallel to the slanted lines' : wy === 'size' ? null : 'Every letter leans the same way', 'Small letters touch the baseline and the waistline', tall ? 'Tall strokes reach the ascender line' : null, tail ? 'Tails reach the descender line' : null]];
    }
    return t;
  }
  function handText(L, pg) {
    var st = pg.i == null ? null : L.steps[pg.i], way = isWay(L.wayId), tl = L.tool, broad = tl === 'broad', twin = tl === 'twin', use = st && st.tool ? handTool(L, st.tool, st.id) : null, press = null, A = hOf(L).pen, t;
    if (way) press = st && st.tool === 'pen' ? (/^(push|ovals|rovals|arcade|garland|saw)$/.test(st.id) ? 'Light pressure, steady pace.' : 'Light pressure.') : st && st.tool === 'pencil' && st.id !== 'before' ? 'Light pressure.' : null;
    else if (st && st.tool === 'pen') press = st.id === 'ladder' ? (broad ? 'Edge upright.' : 'One point straight above the other.') : broad ? 'Edge at ' + A + '° for every stroke.' : twin ? 'Both points on the paper, at ' + A + '°.' : 'Lightly up, firmly down.';
    else if (st && (st.tool === 'pencil' || st.tool === 'shade')) press = 'Light pressure.';
    t = (way ? wayText(L, pg, st) : calligText(L, pg, st)) || ['', [], []];
    return { title: t[0], body: t[1].filter(Boolean), checks: t[2].filter(Boolean), own: handOwn(L, pg), use: use, press: press };
  }
  /* What a teacher is asked to look at in a photo of the sheet: the model, what counts as a mistake against it, and what is the writer's own. */
  var WJUDGE = {
    move: ['how freely and evenly the line moves', 'strokes of uneven height, uneven gaps between strokes, a shaky or heavily pressed line, and ovals that change size or lean'],
    shapes: ['the shapes of the letters', 'a letter built from the wrong strokes, an arch that leaves its downstroke too high, an oval that is too round or too narrow, and letters that fall off the baseline'],
    size: ['the heights of the letters', 'small letters of different heights, tall strokes that fall short of the top line or pass it, tails that fall short of the bottom line, and bodies of different sizes'],
    spacing: ['the spacing', 'white between letters that is clearly larger or smaller than the rest, letters that touch, and gaps wide enough to read as a space between words'],
    slant: ['the slant', 'downstrokes that are not parallel to each other, and letters that lean a different way from their neighbors'],
    joins: ['the joins', 'a join that breaks, a join that sags or loops, and a letter that loses its shape because of a join']
  };
  function handPrompt(L, pg, tx) {
    var H = hOf(L), tl = L.tool, mono = tl === 'mono', wy = L.wayId, k = mono ? 10 / H.x : 1, unit = mono ? ' mm' : ' nib widths', stage = L.stages[STAGE[pg.stage]][1];
    function r1(v) { return Math.round(v * k * 10) / 10; }
    var shape = '\nReply with JSON only, in this shape: {"praise": "one sentence naming something specific that works", "fixes": ["up to three short, concrete corrections of mistakes, each naming the letter or stroke and what to change"], "yours": "one sentence naming a choice they have made in this writing and what it does for it, or, if none shows yet, one choice open to them at this step", "next": "one sentence on what to do next"}';
    var step = '\nStage: ' + stage + '. Step: ' + tx.title + '. What the step asks: ' + tx.body.join(' ') + (tx.own && pg.id !== 'grab' ? '\nThis step leaves one thing to the person writing: ' + tx.own : '');
    if (isWay(wy)) return 'You are a kind, exact handwriting teacher. An adult is improving their everyday handwriting on real paper with one pencil or pen, one quality at a time. Today it is ' + WJUDGE[wy][0] + '. The word they are practicing is "' + L.word + '".\nImage 1 is a phone photo of their sheet so far. Image 2 shows the rows this step works on, written as the model. The first line of their sheet is the word as they always write it, before any practice.' + step +
      '\nThe model: a plain italic handwriting on lines ruled 5 mm apart, small letters 5 mm tall, tall strokes and tails 5 mm more, leaning about 7 degrees to the right, with even white between letters' + (wy === 'joins' ? ', joined with a short diagonal from the baseline or a short line along the waistline, and lifting wherever the model in image 2 lifts' : '') + '.\nJudge only ' + WJUDGE[wy][0] + ', and only what this step asks for. Mistakes are: ' + WJUDGE[wy][1] + '. Choices belong to the person writing and are never mistakes: letter shapes of their own that read easily, how much the writing leans as long as it leans the same way throughout, tight or airy spacing as long as it is even, which joins they leave out, the size of the writing, and the pen or pencil. Do not ask them to copy the model exactly. If image 1 is not writing or cannot be read, say so in "fixes".' + shape;
    return 'You are a kind, exact calligraphy teacher. A beginner is learning the ' + KINDS[own(KINDS, L.hand) ? L.hand : 'italic'][0].toLowerCase() + ' hand on real paper with ' + (tl === 'broad' ? 'a broad-edged pen' : tl === 'twin' ? 'two pencils taped side by side, which draw the two edges of a broad pen stroke as a double line' : 'a single pencil or pen, so every stroke is one thin line with no thick and thin') + '. The word they are working toward is "' + L.word + '".\nImage 1 is a phone photo of their sheet so far. Image 2 shows the rows this step works on, written as the model.' + step +
      '\nThe model: ' + (mono ? '' : 'the pen edge held at ' + H.pen + ' degrees to the baseline for every stroke; ') + (H.slant ? 'letters leaning about ' + H.slant + ' degrees to the right; ' : 'upright letters; ') + 'small letters ' + r1(H.x) + unit + ' tall, tall strokes ' + r1(H.asc) + unit + ' above that and tails ' + r1(H.desc) + unit + ' below the baseline; ' + htOf(L).form + '.\nJudge only what this step asks for. Mistakes are differences from the model in ' + (mono ? '' : 'pen angle, ') + (H.slant ? 'slant' : 'uprightness') + ', letter height, letter shape and spacing. Choices belong to the person writing and are never mistakes: how long the tails and tall strokes are, tight or airy spacing as long as it is even, the color of the ink, the size of the writing. If image 1 is not writing or cannot be read, say so in "fixes".' + shape;
  }

  /* ---------- the figure that goes with a step ----------
     Drawn large beside the words: the letters with the order and the direction of their strokes, the lines with their names,
     the nib at its angle. It is worked out away from the page, once for each step at each size. */
  var FIGTIP = { guide: 1.5 * 1.25, body: 0.82, line: 1.2, mark: 1.25 };
  /* which steps of a lesson in writing come with a figure */
  function figHas(L, pg) {
    if (!L || L.kind !== 'hand' || !pg || pg.i == null) return false;
    var st = L.steps[pg.i];
    return isWay(L.wayId) ? !!st.fig || /^(strokes|fam\d+)$/.test(pg.id) : /^(ladder|lines|angle|strokes|word|gaps|fam\d+)$/.test(pg.id);
  }
  function figOf(L, id, w, hmax) {
    var key = id + '|' + w + '|' + hmax, p; L.figs = L.figs || {};
    if (L.figs[key]) return L.figs[key];
    p = K.work({ op: 'handFig', step: id, w: w, hmax: hmax, L: { hand: L.hand, tool: L.tool, word: L.word, keys: L.keys, way: L.way || null, lean: L.lean || 0, steps: L.steps.map(function (s) { return { id: s.id, fig: s.fig || null, spots: s.spots ? s.spots.map(function (q) { return { ch: q.ch }; }) : null }; }) } })
      .then(function (f) { p.now = f || null; p.ready = true; return f || null; }, function () { p.now = null; p.ready = true; return null; });
    return (L.figs[key] = p);
  }
  function figAlt(L, pg) {
    var st = pg.i == null ? null : L.steps[pg.i], H = hOf(L), fg = st && st.fig, cs = st && st.spots ? lettersOf(st) : [];
    if (fg && fg.t === 'keys') return { push: 'Strokes down and up, close together', ovals: 'Ovals laid one over the next', rovals: 'Ovals laid one over the next, turning the other way', arcade: 'A row of joined arches', garland: 'A row of joined cups', downs: 'Six downstrokes side by side', fence: 'Eight downstrokes evenly spaced', talls: 'Tall strokes and long strokes in turn', saw: 'A zigzag: down, then up on a slope' }[pg.id] || (fg.keys.length === 1 ? 'The letter ' + fg.keys[0] + ', with the order and the direction of its strokes' : 'The letters ' + saidOf(fg.keys) + ', with the order and the direction of their strokes');
    if (fg && fg.t === 'zones') return 'The letters ' + saidOf(fg.keys) + ' on four lines, with a mark where each touches its lines';
    if (fg && fg.t === 'lines') return 'The four lines a row of letters stands between, 5 mm apart';
    if (fg && fg.t === 'words') return saidOf(fg.words) + ', with the white between the letters shaded';
    if (fg && fg.t === 'through') return 'The word with a line ruled through every downstroke';
    if (fg && fg.t === 'joined') return saidOf(fg.words) + ', written joined, with each join marked';
    return { ladder: upper1(numw(H.x)) + ' nib widths stacked on the baseline', lines: 'The four lines a row of letters stands between', angle: L.tool === 'mono' ? (H.slant ? 'Downstrokes leaning ' + H.slant + ' degrees' : 'Upright downstrokes side by side') : 'The pen held at ' + H.pen + ' degrees, and the zigzag it makes', strokes: 'The strokes, with the order and the direction of each', word: 'The word, with the white between its letters shaded', gaps: 'The word, with the white between its letters shaded' }[pg.id] || (cs.length === 1 ? 'The letter ' + cs[0] + ', with the order and the direction of its strokes' : cs.length ? 'The letters ' + saidOf(cs) + ', with the order and the direction of their strokes' : 'Figure');
  }
  function figEl(f, alt) {
    var c = K.cv(f.w, f.h), x = K.cx(c), box = el('div', { class: 'fig', role: 'img', 'aria-label': alt, style: 'width:' + f.w + 'px;height:' + f.h + 'px' }, [c]);
    f.parts.forEach(function (p) { var sf = P.surface(x, S, S, S * FIGTIP[p.role]); sf.pack(f.pack, p.a, p.b); sf.flush(); });
    f.labels.forEach(function (lb) { box.appendChild(el('span', { class: 'fig-l ' + lb.al, style: 'left:' + lb.x.toFixed(1) + 'px;top:' + lb.y.toFixed(1) + 'px' }, [wr(lb.t, 12.5, 600, SOFT, 1.1)])); });
    return box;
  }

  /* ---------- writing shown small ---------- */
  /* a small picture of a practice sheet, of a written word or of a way of practicing, made away from the page: see JOBS.handPic */
  var HPIC = {}, hpicKeys = [];
  function handPicOf(m) {
    var key = JSON.stringify(m), p; if (HPIC[key]) return HPIC[key];
    p = K.work(Object.assign({ op: 'handPic', ss: 2, gb: 1.5, lb: 1.6, fb: 1.1, boost: 1.3 }, m));
    HPIC[key] = p; hpicKeys.push(key); if (hpicKeys.length > 60) delete HPIC[hpicKeys.shift()];
    p.catch(function () { if (HPIC[key] === p) delete HPIC[key]; });
    return p;
  }
  /* What the worker is asked for to show a word by a way of practicing, or in a hand: see HAND.emblem and HAND.sample.
     c: { way, hand, tool, word, ink }. Movement and letter shapes are shown by their drills, unless plain is set: then by the word. */
  function shownAs(c, w, max, plain) {
    if (isWay(c.way)) return plain && (c.way === 'move' || c.way === 'shapes') ? { hand: 'script', word: c.word, tool: 'mono', w: w, max: max, seed: 5 } : { way: c.way, word: c.word, w: w, max: max, seed: 5 };
    var t = toolFor(c.hand, c.tool);
    return { hand: c.hand, word: c.word, tool: t, ink: t === 'broad' ? INKS[own(INKS, c.ink) ? c.ink : SET.ink][1] : null, w: w, max: max, seed: 5 };
  }
  /* a word written by the worker: see JOBS.handWord. Asking again for the same one gives the same promise. */
  var HWORD = {}, hwordKeys = [];
  function wordJob(opts) {
    var key = JSON.stringify(opts), p; if (HWORD[key]) return HWORD[key];
    p = K.work({ op: 'handWord', opts: opts });
    HWORD[key] = p; hwordKeys.push(key); if (hwordKeys.length > 48) delete HWORD[hwordKeys.shift()];
    p.catch(function () { if (HWORD[key] === p) delete HWORD[key]; });
    return p;
  }
  /* A word that writes itself on its lines. L: what HAND.sample or HAND.emblem gives. o: { rgb: the ink shown on the pen, pen: false for no instrument }
     → { el, show() all of it at once, play(ms, done): written over ms, or at the pace of a hand when none is given, clear(), stop() }
     What a way of practicing marks on the word, in a wine pencil, goes down once the word is written. */
  function Writing(L, o) {
    o = o || {};
    var w = L.w, h = L.h, g = K.cv(w, h), d = K.cv(w, h), wrap = el('span', { class: 'wrs', style: 'width:' + w + 'px;height:' + h + 'px' }, [g, d]);
    var dcx = K.cx(d), PADH = 30, marks = L.steps[2] && L.steps[2].b > L.steps[2].a ? L.steps[2] : null;
    /* one pencil writes a line of one width; shown large, it is drawn heavier in step, as a pencil line looks from close by */
    var heavy = L.tool === 'mono' ? P.clamp((L.nib || 7) / 7, 1, 2.3) : 1;
    var sfs = { guide: P.surface(K.cx(g), S, S, S * PLAN.TIPS.guide * GB), line: P.surface(dcx, S, S, S * PLAN.TIPS.line * heavy), fill: P.surface(dcx, S, S, S * PLAN.TIPS.fill) }, st = L.steps[1], run = null, run2 = null, hand = null, fo = null, me = { el: wrap, L: L }, HA = SET.hand === 'left' ? -2.3 : 2.3, mt = 0;
    g.className = d.className = 'sheet-l';
    if (L.steps[0].b > L.steps[0].a) { sfs.guide.pack(L.pack, L.steps[0].a, L.steps[0].b); sfs.guide.flush(); }
    function part(s) { return [{ a: s.a, b: s.b, sf: PLAN.surfOf(sfs, s), path: s.path, t0: s.t0, t1: s.t1 }]; }
    function halt() { if (run) run.stop(); if (run2) run2.stop(); run = run2 = null; clearTimeout(mt); }
    /* take the word off again, leaving the lines */
    me.clear = function () { halt(); dcx.clearRect(0, 0, d.width, d.height); P.release(dcx); };
    me.show = function () { halt(); run = K.paintPack(L.pack, part(st), { sync: true }); if (marks) run2 = K.paintPack(L.pack, part(marks), { sync: true }); if (hand) hand.show(false); };
    me.play = function (ms, done) {
      if (K.reduce) { me.show(); if (done) done(); return; }
      halt();
      var mono = L.tool === 'mono', q = mono ? P.clamp(w / 780, 0.34, 0.8) : L.nib / (L.tool === 'twin' ? 14.8 : 13), ang = mono ? HA : Math.PI - L.pen, seen = false;
      if (o.pen !== false && SET.tool) {
        if (!hand) { hand = K.hand(q); hand.take(mono ? 'hb' : L.tool === 'twin' ? 'twin' : 'nib', o.rgb || null); hand.show(false); wrap.appendChild(el('span', { class: 'wrs-h', 'aria-hidden': 'true' }, [hand.el])); }
        fo = K.follower(hand, ang); fo.pick = 300; if (!mono) fo.sway = 0.004;
      }
      function after() {
        if (!marks) { if (done) done(); return; }
        mt = setTimeout(function () { run2 = K.playPack(L.pack, part(marks), { dur: Math.min(1100, 320 + (marks.b - marks.a) * 34) / SET.speed, ease: 0, done: function () { if (done) done(); } }); }, 160);
      }
      run = K.playPack(L.pack, part(st), { dur: ms || st.ms, exact: true, ease: 0, lead: hand ? 300 : 0,
        tip: hand ? function (x, y, down, p, s, at) {
          if (!p) { var a = hand.at(); fo.reset(); if (a) hand.rest(a[0] + 40 * hand.sc, a[1] + 26 * hand.sc, ang); hand.show(false); return; }
          fo.go(PADH + x, PADH + y, down, at.air, at.w, at.lead); if (!seen) { seen = true; hand.show(true); }
        } : null,
        done: after });
    };
    me.stop = function () { halt(); if (hand) { hand.stop(); hand.show(false); } };
    return me;
  }

  /* ---------- the sheet: paper, plan, drawing, and the instrument on top ---------- */
  var GB = 1.7, HPAD = 30;   /* GB: the plan is drawn this much heavier than life, so it reads at a glance. HPAD: how far past the sheet the instrument is seen */
  function paperCSS(key) { return key === 'stone' ? 'var(--paper)' : 'url(' + K.paperURL(PAPERS[key].rgb) + ')'; }
  function putPic(c, w, h, data) { c.width = w; c.height = h; c.getContext('2d').putImageData(new ImageData(data, w, h), 0, 0); }
  /* o.bare: no instrument, for a sheet that is only looked at.
     o.winH: a sheet taller than this is seen through a window this high. A sheet of writing is several screens tall: the
     window shows the rows being worked on, follows the instrument down them, and can step back to show the whole sheet. */
  function Sheet(L, w, o) {
    o = o || {};
    var k = w / L.w, h = Math.round(L.h * k), vh = o.winH && o.winH < h - 24 ? Math.round(o.winH) : h, win = vh < h;
    var wrap = el('div', { class: 'sheet' + (win ? ' win' : ''), style: 'width:' + w + 'px;height:' + vh + 'px' }), inner = wrap, fadeE = null, clip = null, hs = null;
    if (win) {
      inner = el('div', { class: 'sheet-in', style: 'width:' + w + 'px;height:' + h + 'px' });
      clip = el('div', { class: 'sheet-clip', style: 'width:' + w + 'px;height:' + vh + 'px' }, [inner]);
      fadeE = el('div', { class: 'sheet-fade' }, [clip]); wrap.appendChild(fadeE);
    }
    inner.style.backgroundImage = paperCSS(L.paper);
    var g = K.cv(w, h), d = K.cv(w, h), gc = K.cx(g), dc = K.cx(d), hh = null, hand = null, fo = null, lay = null, HA = SET.hand === 'left' ? -2.3 : 2.3;
    g.className = 'sheet-l'; d.className = 'sheet-l'; inner.appendChild(g); inner.appendChild(d);
    /* On a sheet of writing every instrument is drawn at the scale of the nib, so the edge of the pen is exactly as wide as
       the stroke it leaves. */
    var writes = L.kind === 'hand', hq = writes && L.tool !== 'mono' ? L.nib * k / TOOLS.SPEC[L.tool === 'twin' ? 'twin' : 'nib'].nibW : P.clamp(w / 780, 0.34, 0.8);
    /* the instrument is a picture moved about over the sheet. It is seen a little way past the edge and fades out there. */
    if (!o.bare) {
      hand = K.hand(hq); hand.show(false); fo = K.follower(hand, HA); fo.pick = 320;
      if (win) hs = el('div', { class: 'sheet-hs' }, [hand.el]);
      hh = el('div', { class: 'sheet-h', 'aria-hidden': 'true' }, [hs || hand.el]); wrap.appendChild(hh);
    }
    var sfs = PLAN.surfaces({ guide: gc, draw: dc }, k * S, S, GB), run = null, raf = 0, at = 0, busy = false, dirty = false, rubbing = null, hurry = false;
    var est = L.eraseAt < L.steps.length ? L.steps[L.eraseAt] : null, fade = est ? est.erase : 0.3, me = { el: wrap, w: w, h: h, vh: vh, k: k, win: win };
    /* where only some rows of the plan are erased: that part of the sheet, in px of this sheet */
    var ebox = est && est.box ? est.box.map(function (v) { return v * k; }) : null, boxed = false;
    function away() { if (hand) { hand.stop(); hand.show(false); } }
    function clearTool() { away(); if (lay) { lay.remove(); lay = null; } }
    function stop() { if (run) { run.stop(); run = null; } if (rubbing) rubbing(false); cancelAnimationFrame(raf); if (busy) { busy = false; dirty = true; } }
    /* a step shaded in lanes brings the way of the point with it, and when each mark on that way is begun and done */
    function parts(a, b) { var out = [], i, st; for (i = a; i < b && i < L.steps.length; i++) { st = L.steps[i]; if (st.b > st.a) out.push({ a: st.a, b: st.b, sf: PLAN.surfOf(sfs, st), path: st.path, t0: st.t0, t1: st.t1, skip: st.skip }); } return out; }
    function wipe() { gc.clearRect(0, 0, g.width, g.height); dc.clearRect(0, 0, d.width, d.height); P.release(gc); P.release(dc); at = 0; dirty = false; boxed = false; }
    /* the rows that are erased go faint for good, and the plan outside them stays as it was */
    function fadeBox() {
      if (!ebox || boxed) return; boxed = true;
      var y0 = ebox[1] * S, y1 = ebox[3] * S, f = Math.min(9 * S, (y1 - y0) / 4), gr = gc.createLinearGradient(0, y0 - f, 0, y1 + f), u = f * 2 / (y1 - y0 + f * 2);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(u, '#000'); gr.addColorStop(1 - u, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      gc.save(); gc.setTransform(1, 0, 0, 1, 0, 0); gc.globalCompositeOperation = 'destination-out'; gc.globalAlpha = 1 - fade; gc.fillStyle = gr;
      gc.fillRect(ebox[0] * S, y0 - f, (ebox[2] - ebox[0]) * S, y1 - y0 + f * 2); gc.restore();
    }

    /* ----- the window: which part of a tall sheet is seen ----- */
    var cam = { x: 0, y: 0, s: 1 }, aim = { x: 0, y: 0, s: 1 }, camRaf = 0, camT = 0, whole = false, vw = [0, 0], vfit = true;
    function camPut() {
      var t = 'translate3d(' + cam.x.toFixed(2) + 'px,' + cam.y.toFixed(2) + 'px,0) scale(' + cam.s.toFixed(4) + ')';
      inner.style.transform = t; if (hs) hs.style.transform = t;
      fadeE.classList.toggle('mt', cam.y < -1.5); fadeE.classList.toggle('mb', cam.y + h * cam.s > vh + 1.5);
    }
    function camStep(now) {
      camRaf = 0;
      var dt = camT ? Math.min(64, now - camT) : 16, f = 1 - Math.exp(-dt / 130), dx = aim.x - cam.x, dy = aim.y - cam.y, ds = aim.s - cam.s; camT = now;
      if (Math.abs(dx) + Math.abs(dy) < 0.35 && Math.abs(ds) < 0.0006) { cam.x = aim.x; cam.y = aim.y; cam.s = aim.s; camPut(); if (whole) clip.classList.add('open'); return; }
      cam.x += dx * f; cam.y += dy * f; cam.s += ds * f; camPut(); camRaf = requestAnimationFrame(camStep);
    }
    function camGo(quick) {
      if (quick || K.reduce) { cancelAnimationFrame(camRaf); camRaf = 0; cam.x = aim.x; cam.y = aim.y; cam.s = aim.s; camPut(); clip.classList.toggle('open', whole); return; }
      if (!camRaf) { camT = 0; camRaf = requestAnimationFrame(camStep); }
    }
    function camAim(top) {
      if (whole) { aim.s = (vh - 36) / h; aim.x = (w - w * aim.s) / 2; aim.y = 14; }
      else { aim.s = 1; aim.x = 0; aim.y = -P.clamp(top, 0, h - vh); }
    }
    /* the part of the sheet a step works in, [top, bottom] in the lesson's own px: shown whole where the window holds it,
       else from its top */
    me.look = function (view, quick) {
      if (!win) return;
      vw = view ? [view[0] * k, view[1] * k] : [0, 0]; vfit = vw[1] - vw[0] <= vh - 16;
      camAim(vfit ? (vw[0] + vw[1]) / 2 - vh / 2 : vw[0] - 10); camGo(quick);
    };
    /* while a step is drawn the window keeps the point of the instrument in its middle third, inside the rows of that step */
    function follow(py) {
      if (!win || whole || vfit) return;
      var top = -aim.y, lo = Math.max(0, vw[0] - 10), hi = Math.max(lo, Math.min(h - vh, vw[1] + 10 - vh));
      if (py - top < vh * 0.3) top = py - vh * 0.3; else if (py - top > vh * 0.62) top = py - vh * 0.62;
      top = P.clamp(top, lo, hi);
      if (Math.abs(top + aim.y) > 0.5) { camAim(top); camGo(false); }
    }
    /* step back to see the whole sheet, or come in again */
    me.whole = function (on, quick) {
      if (!win || on === whole) return;
      whole = on; wrap.classList.toggle('whole', on); if (!on) clip.classList.remove('open');
      if (lay) lay.style.visibility = on ? 'hidden' : '';
      camAim(vfit ? (vw[0] + vw[1]) / 2 - vh / 2 : vw[0] - 10); camGo(quick);
    };
    me.isWhole = function () { return whole; };
    if (win) camPut();

    me.clearTool = clearTool; me.stop = function () { stop(); away(); };
    /* show the paper as it stands after n steps. What is already down stays down; done() is called once the rest is. */
    me.paint = function (n, done, sync) {
      stop(); n = Math.max(0, Math.min(n, L.steps.length));
      if (dirty || n < at) wipe();
      g.style.opacity = !ebox && n > L.eraseAt ? fade : 1; clearTool();
      var from = at; at = n; busy = true;
      run = K.paintPack(L.pack, parts(from, n), { sync: sync, done: function () { busy = false; if (n > L.eraseAt) fadeBox(); if (done) done(); } });
    };
    /* lay the instruments of this lesson on the paper, at rest */
    me.rest = function (kit) {
      clearTool(); if (!hh || !SET.tool) return;
      var c = K.cv(w + HPAD * 2, vh + HPAD * 2), x = c.getContext('2d'); c.className = 'sheet-rest'; lay = c; hh.insertBefore(c, hs || hand.el);
      if (whole) c.style.visibility = 'hidden';
      K.defer(function () {
        if (lay !== c) return;
        /* on a sheet of writing they lie at the size they are used at, or smaller where the window is short */
        var one = writes ? Math.min(hq, vh * 0.78 / 330) : 0;
        kit.forEach(function (it, i) {
          var sp = TOOLS.get(it[0], it[1] ? { rgb: it[1] } : null), flat = it[0] === 'eraser';
          TOOLS.place(x, sp, (HPAD + w * (0.2 + 0.6 * (i + 0.5) / kit.length)) * S, (HPAD + vh * (flat ? 0.8 : 0.86)) * S, (i - kit.length / 2) * 0.09 + 0.1, one ? S * one : S * w / (flat ? 560 : 640), 0.5);
        });
        c.classList.add('on');
      });
    };
    /* draw step i over dur ms, the instrument following the work. The steps before it are put down first if they are not there. */
    me.play = function (i, dur, done) {
      if (run && run.skip && !run.done) { hurry = true; run.skip(); hurry = false; }   /* a step still being drawn is finished at once */
      if (rubbing) rubbing(true);
      var st = L.steps[i], t = st.tool ? toolOf(L, st.tool) : null, live = !!(hand && SET.tool && t && dur && !K.reduce), seen = false, f = fo, ang = HA + 0.12;
      /* when the work is done the hand draws back and is gone, so the drawing can be seen whole */
      function leave() { if (!live) return; var a = hand.at(); f.reset(); if (a) hand.rest(a[0] + 40 * hand.sc, a[1] + 26 * hand.sc, ang); hand.show(false); }
      function go() {
        at = i + 1; clearTool();
        if (st.erase != null) {
          if (K.reduce || !dur) { if (ebox) fadeBox(); else g.style.opacity = fade; if (done) done(); return; }
          /* The eraser works down the sheet in rows from side to side, and the plan goes faint where it has rubbed and
             nowhere else: where it has been is kept as a soft mask, and the plan is shown through that. Where only some
             rows are erased, it works down those. */
          var bx = ebox || [0, 0, w, h], bw = bx[2] - bx[0], bh = bx[3] - bx[1];
          var keep = document.createElement('canvas'), mk = document.createElement('canvas'), MS = 8, kx, mx, t0 = 0, rows = Math.round(P.clamp(bh / 90, 2, 7)), rowH = bh * 0.94 / rows, lx = null, ly = 0;
          keep.width = g.width; keep.height = g.height; kx = keep.getContext('2d'); kx.drawImage(g, 0, 0);
          mk.width = Math.ceil(g.width / MS); mk.height = Math.ceil(g.height / MS); mx = mk.getContext('2d'); mx.lineCap = mx.lineJoin = 'round'; mx.strokeStyle = '#000';
          var show = function (whole2) {
            gc.save(); gc.setTransform(1, 0, 0, 1, 0, 0); gc.globalAlpha = 1; gc.globalCompositeOperation = 'copy'; gc.drawImage(keep, 0, 0);
            if (!whole2) { gc.globalCompositeOperation = 'destination-out'; gc.globalAlpha = 1 - fade; gc.imageSmoothingEnabled = true; gc.drawImage(mk, 0, 0, g.width, g.height); }
            gc.restore();
          };
          /* done at once: when the next step is asked for before the eraser has finished, or the sheet is wanted for something else */
          rubbing = function (fin) { rubbing = null; cancelAnimationFrame(raf); show(true); if (ebox) { boxed = false; fadeBox(); } else g.style.opacity = fade; if (fin) { leave(); if (done) done(); } };
          if (live) hand.take('eraser');
          var step = function (now) {
            if (!rubbing) return;
            if (!t0) t0 = now;
            var u = Math.min(1, (now - t0) / dur), e = (u + (u * u * (3 - 2 * u) - u) * 0.6) * rows, r = Math.min(rows - 1, Math.floor(e)), fr = e - r, sg = r % 2 ? 1 : -1, dn = fr < 0.82 || r === rows - 1 ? 0 : (fr - 0.82) / 0.18, q = S / MS, i2;
            dn = dn * dn * (3 - 2 * dn);
            var x = bx[0] + bw / 2 + sg * bw * 0.43 * Math.cos(Math.PI * fr), y = bx[1] + bh * 0.03 + rowH * (r + 0.5 + dn);
            if (lx == null) { lx = x; ly = y; }
            for (i2 = 0; i2 < 3; i2++) { mx.globalAlpha = [0.3, 0.55, 1][i2]; mx.lineWidth = rowH * [1.75, 1.45, 1.15][i2] * q; mx.beginPath(); mx.moveTo(lx * q, ly * q); mx.lineTo(x * q + 0.01, y * q); mx.stroke(); }
            lx = x; ly = y; show(false); follow(y);
            if (live) { hand.to(HPAD + x, HPAD + y, 0, 0.3 + 0.12 * sg * Math.sin(Math.PI * fr), 1); if (!seen) { seen = true; hand.show(true); } }
            if (u < 1) raf = requestAnimationFrame(step); else rubbing(true);
          };
          g.style.opacity = 1; raf = requestAnimationFrame(step); return;
        }
        busy = true;
        /* a broad pen is held at one angle for the whole of a stroke, so its picture keeps that angle whichever way it goes */
        var pen = writes && st.tool === 'pen', edge = pen && L.tool !== 'mono';
        if (live) {
          hand.take(t.kind, t.rgb);
          if (edge) { ang = Math.PI - (st.id === 'ladder' ? Math.PI / 2 : L.pen); f = K.follower(hand, ang); f.pick = 320; f.sway = 0.004; }
          f.reset();
        }
        /* The point of the instrument is on the mark being made, and no mark appears anywhere else. Between two marks it is
           carried across in the air, and that takes time by how far it is: next to nothing from one stroke of shading to
           the one beside it, a moment to a new line, longer across the sheet. */
        var line = st.role !== 'fill', pace = 1 / (SET.speed || 1);
        /* Lines set aside (skip) are more of what was just shown: the instrument rules the first of them and leaves, and
           then the rest are laid quickly in their order, as the preview lays them, never all in one frame. */
        var fin = function () { busy = false; if (done) done(); };
        var rest = dur && st.skip && st.shown > 0 && st.a + st.shown < st.b ? { a: st.a + st.shown, b: st.b, sf: PLAN.surfOf(sfs, st) } : null;
        run = K.playPack(L.pack, rest ? [{ a: st.a, b: st.a + st.shown, sf: rest.sf }] : parts(i, i + 1), { dur: dur, instant: !dur, exact: true, ease: pen ? 0 : 0.5, lead: live ? 320 : 0,
          carry: function (u) { var px = u * k; return px < 2 ? 0 : pace * (line ? Math.min(380, 60 + px * 0.8) : Math.min(300, px * 0.55 + (px > 24 ? Math.min(1, (px - 24) / 40) * 26 : 0))); },
          fly: Math.max(L.w, L.h) / 250 / pace,   /* a hop cut short is still flown: a tenth of the sheet in a frame at the very most */
          tip: live || (win && dur) ? function (x, y, down, p, s, at) {
            if (!p) { leave(); return; }
            follow(y * k);
            if (!live) return;
            f.go(HPAD + x * k, HPAD + y * k, down, at.air * k, at.w, at.lead);
            if (!seen) { seen = true; hand.show(true); }
          } : null,
          done: function () {
            if (!rest) { fin(); return; }
            if (hurry) { K.paintPack(L.pack, [rest], { sync: true }); fin(); return; }
            run = K.playPack(L.pack, [rest], { dur: Math.min(1300, 380 + (rest.b - rest.a) * 20) * pace, travel: 2, ease: 0.3, done: fin });
          } });
      }
      if (at !== i || dirty || busy) me.paint(i, go); else go();
    };
    /* the whole drawing in one run, with no instrument: every line goes down in the order it is drawn. shareOf(step) is that
       step's share of the time; onStep(i) is called as each step begins; the plan goes faint when the eraser's turn comes. */
    me.runAll = function (dur, shareOf, onStep, done) {
      stop(); wipe(); clearTool(); g.style.transition = 'opacity .28s ease'; g.style.opacity = 1; busy = true; at = L.steps.length;
      var ps = [], i, st, now = -1;
      for (i = 0; i < L.steps.length; i++) { st = L.steps[i]; if (st.b > st.a) ps.push({ a: st.a, b: st.b, sf: PLAN.surfOf(sfs, st), share: shareOf(st, i), i: i, path: st.path, t0: st.t0, t1: st.t1 }); }
      run = K.playPack(L.pack, ps, { dur: dur, travel: 2, ease: 0.3,
        tip: function (x, y, down, p) { if (!p || p.i === now) return; now = p.i; if (!ebox && now > L.eraseAt) g.style.opacity = fade; if (onStep) onStep(now); },
        done: function () { busy = false; if (est) { if (ebox) fadeBox(); else g.style.opacity = fade; } if (done) done(); } });
      return run;
    };
    /* the sheet as a picture; view: only these rows of it, [top, bottom] in the lesson's own px */
    me.snapshot = function (view) {
      var y0 = view ? Math.max(0, Math.floor(view[0] * k * S)) : 0, y1 = view ? Math.min(g.height, Math.ceil(view[1] * k * S)) : g.height, c = document.createElement('canvas'), x;
      c.width = g.width; c.height = Math.max(1, y1 - y0); x = c.getContext('2d'); K.fillPaper(x, PAPERS[L.paper].rgb, c.width, c.height);
      x.globalAlpha = +g.style.opacity || 1; x.drawImage(g, 0, -y0); x.globalAlpha = 1; x.drawImage(d, 0, -y0); return c;
    };
    return me;
  }

  /* the photo, with what to look for drawn over it */
  function Ref(L, w) {
    var sub = L.sub, h = Math.round(L.h * w / L.w), wrap = el('div', { class: 'ref', style: 'width:' + w + 'px;height:' + h + 'px' });
    var img = el('img', { src: sub.img ? sub.img.src : sub.src, alt: 'Reference photo of the ' + sub.noun, draggable: 'false' }), ov = K.cv(w, h), oc = K.cx(ov), me = { el: wrap, squint: null };
    ov.className = 'ref-o'; wrap.appendChild(img); wrap.appendChild(ov);
    me.step = function (pg) {
      oc.clearRect(0, 0, ov.width, ov.height);
      var G = L.geo, a = new K.Pen(11), b = new K.Pen(11), bx = G.whole ? [0.015, 0.015, 0.985, 0.985] : G.box, x0 = bx[0] * w, y0 = bx[1] * h, x1 = bx[2] * w, y1 = bx[3] * h, gt = L.medium.guide, mk = G.marks;
      function ln(p, q, r, s) { a.line(p, q, r, s, 'white', { press: 1, over: 3 }); b.line(p, q, r, s, gt, { press: 0.95, over: 3 }); }
      function poly(lp) { for (var i = 0; i < lp.length; i++) { var c = lp[i], e = lp[(i + 1) % lp.length]; ln(c[0] * w, c[1] * h, e[0] * w, e[1] * h); } }
      function rect(p, q, r, s) { ln(p, q, r, q); ln(r, q, r, s); ln(r, s, p, s); ln(p, s, p, q); }
      function cross(x, y, d) { ln(x - d, y - d, x + d, y + d); ln(x - d, y + d, x + d, y - d); }
      if (pg.id === 'frame') { rect(3, 3, w - 3, h - 3); ln(3, 3, w - 3, h - 3); ln(w - 3, 3, 3, h - 3); }
      if (pg.id === 'extremes') rect(x0, y0, x1, y1);
      if (pg.id === 'halves') { rect(x0, y0, x1, y1); ln((x0 + x1) / 2, y0, (x0 + x1) / 2, y1); ln(x0, (y0 + y1) / 2, x1, (y0 + y1) / 2); }
      if (pg.id === 'landmarks' && mk) { if (mk.px != null) ln(mk.px * w, y0, mk.px * w, y1); if (mk.ly != null) ln(x0, mk.ly * h, x1, mk.ly * h); (mk.mids || []).forEach(function (m) { cross(m[0] * w, m[1] * h, Math.max(5, w * 0.014)); }); }
      if (pg.id === 'envelope') poly(G.hull);
      if (pg.id === 'blockin') poly(G.block);
      if (pg.id === 'shadowmap' || pg.id === 'mass') G.shadow.forEach(poly);
      K.lay(oc, a.out, 1, 1.9); K.lay(oc, b.out, 1, 1.1);
      var auto = { shadowmap: 'squint', mass: 'squint', shadow: 'squint', core: 'squint', halftone: 'squint', cross: 'squint', accents: 'darks', veil: 'lights', lights: 'lights' }[pg.id] || '';
      me.auto = auto; me.apply();
    };
    me.apply = function () { img.className = me.squint == null ? me.auto : me.squint ? 'squint' : ''; };
    return me;
  }

  /* a small picture of the sheet after every step, made once for each lesson, away from the page */
  function thumbsOf(L) {
    if (L.thumbs) return L.thumbs;
    return (L.thumbs = K.work({ op: 'thumbs', L: { w: L.w, h: L.h, steps: L.steps.map(function (s) { return { role: s.role, a: s.a, b: s.b, erase: s.erase == null ? null : s.erase, box: s.box || null, view: s.view || null }; }), pack: L.pack }, crop: L.va ? Math.round(L.w / L.va) : 0, tw: 168, ss: 2, gb: L.medium.inked ? 1.6 : 2.6, lb: 2.2, boost: 1.7 }).catch(function () { L.thumbs = null; return null; }));
  }

  /* The six stages across the top: a ruled strip of six cells in a light tone, which dark pencil tone fills from the left as
     the work goes on. The tone goes round each stage's name and sign, so they read as bare paper, and under the strip there is
     a dot for every step. With pick(i, quiet) it is also the way round the lesson. A press on a stage goes to its first step
     and a press on a dot to that step; a drag along the strip looks through the steps, each shown as a small picture of the
     paper at that point; four buttons go a step or a whole stage on or back; and a sheet shows every step at once. */
  /* One cell of the strip of stages, worked out by itself with its corner at (m, m): its name and sign cut in as bare paper,
     a first tone, and the dark that marks the stage done. Cells of one size with one name are the same drawing, so each is
     worked out once and kept. named: the cell holds its name as well as its sign. → { m, lines, extra, set, dark: [{ u: how far across the cell, s }] } */
  var CELLS = {}, CELLK = [], PM = null;
  function cellPlan(s, si, font, faceW, size, isz, cw, ch, named) {
    var key = [s[1], s[3] || s[0], si, font, faceW, size, isz, Math.round(cw * 16), ch, named ? 1 : 0].join('|'), hit = CELLS[key];
    if (hit) return hit;
    var m = 4, pm = PM || (PM = document.createElement('canvas').getContext('2d')); pm.font = font;
    var lw = named ? pm.measureText(s[1]).width : 0, ic = !named || isz + 6 + lw <= cw - 12, gw = (ic ? isz + (named ? 6 : 0) : 0) + lw, xs = m + (cw - gw) / 2, g = [{ x: m + 1, y: m + 1, w: cw - 2, h: ch - 2 }];
    var plan = K.reserved({ w: cw + m * 2, h: ch + m * 2, words: named ? [{ t: s[1], font: font, size: size, x: xs + (ic ? isz + 6 : 0), base: m + ch / 2 + size * 0.355 }] : [], icons: ic ? [{ name: s[3] || s[0], x: xs, y: m + (ch - isz) / 2, size: isz, lw: Math.max(1.7, size * 0.135) }] : [], ground: g, tone: 'set', seed: 41 + si * 13 });
    var dark = K.reserved({ w: cw + m * 2, h: ch + m * 2, F: plan.F, ground: g, tone: { edge: [], layers: K.TONES.dark.layers.slice(1) }, seed: 43 + si * 13, max: 26 });
    hit = CELLS[key] = { m: m, lines: plan.lines, extra: plan.extra, set: plan.fills, dark: dark.fills.map(function (st) { var p = st.pts, q = ((p.length / 3) >> 1) * 3; return { u: Math.max(0, Math.min(0.999, (p[q] - m) / cw)), s: st }; }) };
    CELLK.push(key); if (CELLK.length > 24) delete CELLS[CELLK.shift()];
    return hit;
  }
  /* strokes set down somewhere else */
  function moved(list, ox, oy) { return list.map(function (st) { var q = new Float32Array(st.pts), i; for (i = 0; i < q.length; i += 3) { q[i] += ox; q[i + 1] += oy; } return { t: st.t, layer: st.layer, pts: q }; }); }
  /* the wine pencil pressed hard: the mark of the step that is open */
  var WINE_DOT = { base: '4B', rgb: WINE, film: 0.7, cov: [0.6, 1] }, DOT = K.SHARP('2B', 1.05);
  function Progress(L, pick) {
    var wrap = el('div', { class: 'prog' + (pick ? ' nav' : '') });
    var SG = L.stages || STAGES, N = L.pages.length, what = L.kind === 'hand' ? 'lesson' : 'drawing', shape = L.va ? String(L.va) : L.w + '/' + L.h, asp = L.va ? +L.va : L.w / L.h;
    var bar = el('div', pick ? { class: 'prog-bar', role: 'slider', tabindex: '0', 'aria-label': 'Step', 'aria-orientation': 'horizontal', 'aria-valuemin': '1', 'aria-valuemax': String(N) } : { class: 'prog-bar', role: 'progressbar', 'aria-label': 'Progress through the ' + what, 'aria-valuemin': '1', 'aria-valuemax': String(N) });
    var names = el('div', { class: 'prog-names', 'aria-hidden': 'true', hidden: true }), strip = el('div', { class: 'prog-strip' }, [bar, names]);
    var c = null, cc, mk = null, mc, strokes = [], upto = 0, W = 0, PY = 7, G = null, run = null, cur = 0, pencil = null, hideT = 0, gen = 0, face = null, faceW = '', ready = false, pend = null, HA = SET.hand === 'left' ? -2.3 : 2.3;
    var openB = null, count = null, nowT = null, mini = null, chev = null, panel = null, isOpen = false, tiles = [], pics = null, sk = {}, skip = null, skl = null, tip = null, tipI = -1, ring = null, hi = null, drag = null;
    var counts = {}, firsts = {}; L.pages.forEach(function (p, i) { counts[p.stage] = (counts[p.stage] || 0) + 1; if (firsts[p.stage] == null) firsts[p.stage] = i; });
    function frac(i) { var p = L.pages[i]; return (STAGE[p.stage] + (i - firsts[p.stage] + 1) / counts[p.stage]) / 6; }
    function stageOf(i) { return STAGE[L.pages[i].stage]; }
    /* where the dot of step i stands along the strip */
    function xOf(i) { var p = L.pages[i]; return 2 + G.cw * (STAGE[p.stage] + (i - firsts[p.stage] + 0.5) / counts[p.stage]); }
    /* the first step of the stage in cell si; a stage with no step of its own gives the one that follows it */
    function firstOf(si) { for (var s = si; s < 6; s++) if (counts[SG[s][0]]) return firsts[SG[s][0]]; return N - 1; }
    /* the step under a place along the strip: whole, the first step of the stage there */
    function stepAt(x, whole) {
      var u = P.clamp((x - 2) / G.cw, 0, 5.999), si = u | 0, n = counts[SG[si][0]];
      return whole || !n ? firstOf(si) : firsts[SG[si][0]] + Math.min(n - 1, ((u - si) * n) | 0);
    }
    /* where a whole stage on (1) or back (-1) leads: back goes to the start of this stage first, then to the stage before */
    function hop(dir) {
      var key = L.pages[cur].stage, s;
      if (dir < 0) { if (cur > firsts[key]) return firsts[key]; for (s = STAGE[key] - 1; s >= 0; s--) if (counts[SG[s][0]]) return firsts[SG[s][0]]; return 0; }
      for (s = STAGE[key] + 1; s < 6; s++) if (counts[SG[s][0]]) return firsts[SG[s][0]];
      return N - 1;
    }
    wrap.hop = hop;
    if (pick) {
      mini = el('canvas', { class: 'prog-mini', 'data-keep': '2', width: '1', height: '1', style: 'aspect-ratio:' + shape }); mini.style.backgroundImage = paperCSS(L.paper); count = el('small'); nowT = el('b');
      chev = K.icon('down', 20, '4B', null, { ghost: true, lw: 2.6 });
      openB = el('button', { class: 'prog-open', type: 'button', id: 'steps-open', 'aria-expanded': 'false', 'aria-controls': 'steps-panel', onclick: function () { toggle(!isOpen); } }, [mini, el('span', { class: 'prog-open-t' }, [nowT, count]), el('span', { class: 'prog-chev' }, [chev])]);
      K.box(openB, { cut: true, tone: 'firm', tool: '4B', press: 0.76, twice: true, hover: true, drop: 3 });
      wrap.appendChild(openB);
      /* a step or a whole stage, on or back */
      var skB = function (k, fn) { var b = el('button', { class: 'prog-sk', type: 'button', onclick: fn }, [K.icon(k, 24, '4B')]); K.box(b, { frame: false, hover: true }); sk[k] = b; return b; };
      skip = el('div', { class: 'prog-skip', role: 'group', 'aria-label': 'Move through the ' + what }, [
        skB('frew', function () { if (cur > 0) pick(hop(-1)); }), skB('rew', function () { if (cur > 0) pick(cur - 1, true); }),
        skB('fwd', function () { if (cur < N - 1) pick(cur + 1); }), skB('ffwd', function () { if (cur < N - 1) pick(hop(1)); })]);
      K.box(skip, { tool: '4B', press: 0.74, twice: true, over: 5 });
      wrap.appendChild(skip);
    }
    wrap.appendChild(el('div', { class: 'prog-main' }, [strip]));
    function build() {
      /* beside the step menu where the page is wide, else on a line of its own under it */
      if (pick) wrap.classList.toggle('two', wrap.clientWidth < 960);
      W = bar.clientWidth; if (!W) return false;
      if (run) { run.stop(); run = null; } bar.textContent = ''; pencil = ring = hi = null;
      /* where there is room each cell holds its sign and its name; on a narrow strip it holds the sign, and the names stand under it */
      var named = W >= 520, cw = (W - 4) / 6, ch = named ? 40 : 30, dy, HH, size = cw >= 132 ? 15 : cw >= 108 ? 13.5 : 12.5, isz = !named ? Math.min(20, Math.round(cw * 0.36)) : cw >= 132 ? 22 : cw >= 108 ? 18 : 16;
      PY = named ? 7 : 5; dy = PY + ch + (named ? 11 : 9); HH = dy + (named ? 9 : 7);
      /* the rings are smaller where the steps of a stage stand close together */
      var most = 1; SG.forEach(function (s) { most = Math.max(most, counts[s[0]] || 0); });
      var sp = cw / most, dr = P.clamp(sp * 0.3, 2.1, 3);
      G = { cw: cw, ch: ch, dy: dy, dr: dr, wr: P.clamp(sp * 0.52, 4.2, 5.4), hr: P.clamp(sp * 0.72, 5.6, 7) };
      var font = '800 ' + size + 'px ' + getComputedStyle(bar).fontFamily, i, x;
      face = [font]; faceW = K.faceOf(face); bar.style.height = HH + 'px';
      names.hidden = named; if (!named && !names.firstChild) SG.forEach(function (s) { names.appendChild(el('span', { text: s[1] })); });
      /* set out first: the strip ruled, its cells parted, and a ring for every step under them */
      var f = K.cv(W, HH), fx = K.cx(f), pen = new K.Pen(5), tok = (gen += 1);
      pen.rect(2, PY, W - 4, ch, '4B', { press: 0.74, over: 5, twice: true });
      for (x = 1; x < 6; x++) pen.line(2 + cw * x, PY - 5, 2 + cw * x, dy + 6, '4B', { press: 0.72, over: 0 });
      for (i = 0; i < N; i++) pen.arc(xOf(i), dy, dr, dr, 0.5 + (i % 3), 7 + (i % 3), DOT, { press: 0.86, wobble: 0.14, taper: 1, step: 0.7 });
      K.lay(fx, pen.out, 1, 1.15);
      /* the four buttons beside the strip are parted the same way */
      if (skip) {
        if (skl) skl.remove();
        var sw = skip.clientWidth, sh = skip.clientHeight, p2 = new K.Pen(77);
        skl = K.cv(sw, sh + 12); skl.className = 'prog-skl';
        for (x = 1; x < 4; x++) p2.line(sw * x / 4, 1, sw * x / 4, sh + 11, '4B', { press: 0.72, over: 0 });
        K.lay(K.cx(skl), p2.out, 1, 1.15); skip.appendChild(skl);
      }
      c = K.cv(W, HH); cc = K.cx(c); c.className = 'prog-fill'; bar.appendChild(c); bar.appendChild(f);
      mk = K.cv(W, HH); mc = K.cx(mk); mk.className = 'prog-marks'; bar.appendChild(mk);
      strokes = []; upto = 0; ready = false;
      /* The lettering is worked out and toned between frames, a cell at a time, ahead of whatever else is waiting to be drawn:
         each name is cut in and the dark that marks how far the drawing has come is made ready, then a first tone is laid. */
      var left = 6, first = [], second = [];
      SG.forEach(function (s, i) {
        var x0 = 2 + i * cw, cp = null;
        first.push(function () {
          cp = cellPlan(s, i, font, faceW, size, isz, cw, ch, named);
          var ox = x0 - cp.m, oy = PY - cp.m;
          K.lay(fx, moved(cp.lines, ox, oy), 1, 1); cp.extra.forEach(function (e) { K.lay(fx, moved(e.strokes, ox, oy), 1, e.tip); });
          /* each stroke of the dark knows how far along the six stages it lies */
          cp.dark.forEach(function (d) { strokes.push({ u: i + d.u, s: moved([d.s], ox, oy)[0] }); });
          if (--left === 0) { strokes.sort(function (p, q) { return p.u - q.u; }); ready = true; if (pend) { var q = pend; pend = null; fill(q.i, q.quick); } }
        });
        second.push(function () { if (cp) K.lay(fx, moved(cp.set, x0 - cp.m, PY - cp.m), 1, 1); });
      });
      first.concat(second).reverse().forEach(function (job) { K.defer(function () { if (tok === gen && f.isConnected) job(); }, true); });
      return true;
    }
    /* the dots: filled in for every step behind, and the open one marked in wine */
    function marks(i) {
      var pen = new K.Pen(9 + i), j, x, k = G.dr / 3;
      mc.clearRect(0, 0, mk.width, mk.height);
      for (j = 0; j < i; j++) pen.arc(xOf(j), G.dy, 1.3 * k, 1.3 * k, j, j + 6.6, '4B', { press: 1, wobble: 0.08, taper: 0.5, step: 0.5 });
      x = xOf(i);
      pen.arc(x, G.dy, 1.7, 1.7, 0, 6.6, WINE_DOT, { press: 1, wobble: 0.06, taper: 0.5, step: 0.5 });
      pen.arc(x, G.dy, G.wr, G.wr, 0.8, 7.3, WINE_DOT, { press: 0.95, wobble: 0.14, taper: 1, step: 0.7 });
      pen.arc(x, G.dy, G.wr + 0.3, G.wr + 0.3, 3.6, 9.6, WINE_DOT, { press: 0.6, wobble: 0.2, taper: 1.4, step: 0.7 });
      K.lay(mc, pen.out, 1, 1.1);
    }
    function say(b, t) { b.title = t; b.setAttribute('aria-label', t); }
    function label() {
      if (!pick) return;
      nowT.textContent = shortOf(L, L.pages[cur]); count.textContent = 'Step ' + (cur + 1) + ' of ' + N; openB.setAttribute('aria-label', 'Steps. Step ' + (cur + 1) + ' of ' + N + ', ' + shortOf(L, L.pages[cur]) + '. Show all the steps');
      var b = hop(-1), f = hop(1);
      sk.frew.disabled = sk.rew.disabled = cur === 0; sk.fwd.disabled = sk.ffwd.disabled = cur === N - 1;
      say(sk.rew, 'Back one step'); say(sk.fwd, 'Next step');
      say(sk.frew, 'Back to the start of ' + SG[stageOf(b)][1]); say(sk.ffwd, stageOf(f) === stageOf(cur) ? 'On to the last step' : 'Skip to ' + SG[stageOf(f)][1]);
      miniPic(); mark();
    }
    wrap.set = function (i, quick) {
      cur = i; label();
      if (!c && !build()) return;
      var si = stageOf(i);
      bar.setAttribute('aria-valuenow', String(i + 1)); bar.setAttribute('aria-valuetext', 'Step ' + (i + 1) + ' of ' + N + ', ' + shortOf(L, L.pages[i]) + ', ' + SG[si][1]);
      Array.prototype.forEach.call(names.children, function (e, j) { e.classList.toggle('now', j === si); });
      marks(i);
      /* until the dark has been worked out, the place to fill to is kept */
      if (!ready) { pend = { i: i, quick: quick }; return; }
      fill(i, quick);
    };
    function fill(i, quick) {
      var target = frac(i) * 6, list, tp = null;
      if (run) { run.skip(); run = null; }
      if (target < upto) { cc.clearRect(0, 0, c.width, c.height); upto = 0; quick = true; }
      list = strokes.filter(function (s) { return s.u >= upto && s.u < target; }).map(function (s) { return s.s; }); upto = target;
      /* a small pencil lays the new stretch of tone, then is gone */
      if (!quick && !K.reduce && SET.tool && list.length > 8 && list.length < 2400) {
        if (!pencil) { pencil = K.hand(0.17); pencil.take('b4'); pencil.show(false); bar.appendChild(pencil.el); }
        clearTimeout(hideT); var seen = false;
        /* its point is on the stroke being laid */
        tp = function (x, y, down, fin) { if (!pencil) return; if (fin) { hideT = setTimeout(function () { if (pencil) pencil.show(false); }, 160); return; } pencil.to(x, y, 0, HA, 1); if (!seen) { seen = true; pencil.show(true); } };
      }
      var sf = P.surface(cc, S, S, S);
      run = K.play(list, { dur: Math.min(950, 380 + list.length * 1.2), instant: quick, travel: 1, ease: 0.5, surf: function () { return sf; }, seed: Math.round(target * 100) + 1, tip: tp });
    }
    wrap.rebuild = function (i) { c = null; if (build()) wrap.set(i, true); };
    /* the label of the step menu as it will read on step j, worked out before it is wanted */
    wrap.ahead = function (j) {
      if (!pick || !openB.isConnected || !L.pages[j]) return;
      var a = nowT.textContent, b = count.textContent;
      nowT.textContent = shortOf(L, L.pages[j]); count.textContent = 'Step ' + (j + 1) + ' of ' + N;
      K.ahead(openB);
      nowT.textContent = a; count.textContent = b;
    };
    /* names set before their typeface had arrived are set again in it */
    K.onFonts(function () { if (c && face && wrap.isConnected && K.faceOf(face) !== faceW) wrap.rebuild(cur); });
    wrap.isOpen = function () { return isOpen; };
    wrap.close = function () { if (isOpen) toggle(false); };
    if (!pick) return wrap;

    /* ----- looking along the strip ----- */
    function picFor(i) { var p = L.pages[i]; return p.i != null ? p.i : p.id === 'finish' ? L.steps.length - 1 : -1; }
    function miniPic() { if (!pics) return; var j = picFor(cur); mini.width = pics.w; mini.height = pics.h; if (j >= 0) mini.getContext('2d').putImageData(new ImageData(pics.pics[j], pics.w, pics.h), 0, 0); mini.classList.add('on'); }
    function paintTiles() { if (!panel || !pics) return; tiles.forEach(function (b, i) { var cv2 = b._c, j = picFor(i); if (cv2._done) return; cv2._done = 1; if (j >= 0) putPic(cv2, pics.w, pics.h, pics.pics[j]); cv2.classList.add('in'); }); }
    function loadPics() { if (pics) { paintTiles(); return; } thumbsOf(L).then(function (r) { if (!r) return; pics = r; miniPic(); paintTiles(); if (tip && tipI >= 0) tipPic(tipI); }); }
    wrap.warm = loadPics;
    /* the small picture that goes with the pointer: the paper as it stands after the step under it */
    function tipPic(i) { var j = picFor(i), cv2 = tip._pic; tip._ic.hidden = L.pages[i].id !== 'grab'; if (!pics) return; if (j >= 0) putPic(cv2, pics.w, pics.h, pics.pics[j]); else { cv2.width = pics.w; cv2.height = pics.h; } }
    function makeTip() {
      var pic = el('canvas', { class: 'pt-pic', width: '4', height: '5', style: 'aspect-ratio:' + shape }), ic = K.icon('pencil', 26, '4B', 'st-ic'), w = el('span', { class: 'pt-pic-w' }, [pic, ic]), n = el('b'), t = el('span'), st = el('small');
      w.style.backgroundImage = paperCSS(L.paper); w.style.setProperty('--pw', Math.round(asp < 1 ? 86 * asp : 112) + 'px');
      tip = el('div', { class: 'prog-tip', 'aria-hidden': 'true' }, [w, el('span', { class: 'pt-txt' }, [el('span', { class: 'pt-cap' }, [n, t]), st])]);
      tip._pic = pic; tip._ic = ic; tip._n = n; tip._t = t; tip._s = st; strip.appendChild(tip);
      K.box(tip, { tool: '4B', press: 0.8, twice: true, drop: 4, still: true });
      /* the ring round the dot the pointer is at, and the frame round the stage it is on */
      var pen = new K.Pen(71);
      ring = K.cv(20, 20); ring.className = 'prog-ring'; pen.arc(10, 10, G.hr, G.hr, 0.3, 6.9, '4B', { press: 0.9, wobble: 0.2, taper: 1, step: 0.8 }); K.lay(K.cx(ring), pen.out, 1, 1.1); bar.appendChild(ring);
      pen = new K.Pen(72); hi = K.cv(G.cw + 12, G.ch + 12); hi.className = 'prog-hi'; pen.rect(6, 6, G.cw, G.ch, '4B', { press: 1, over: 3, twice: true }); K.lay(K.cx(hi), pen.out, 1, 1.5); bar.appendChild(hi);
    }
    /* show where a press would lead: step i, with the pointer at x. whole: it is on a stage's name. touch: a finger is on the
       strip, so the picture lies flat and goes over the strip, clear of the hand, wherever there is room for it there */
    function point(i, x, whole, touch) {
      if (!G) return;
      if (!tip || !ring) { if (tip) { tip.remove(); tip = null; } tipI = -1; makeTip(); }
      loadPics();
      tip.classList.toggle('flat', !!touch);
      if (i !== tipI) { tipI = i; tip._n.textContent = String(i + 1); tip._t.textContent = shortOf(L, L.pages[i]); tip._s.textContent = SG[stageOf(i)][1]; tip._s.style.visibility = tip._t.textContent === tip._s.textContent ? 'hidden' : ''; tipPic(i); }
      var tw = tip.offsetWidth || 148, th = tip.offsetHeight || 100, cx = whole ? 2 + G.cw * (stageOf(i) + 0.5) : x;
      tip.style.left = Math.round(P.clamp(cx - tw / 2, 0, Math.max(0, W - tw))) + 'px';
      if (touch && strip.getBoundingClientRect().top >= th + 10) { tip.style.top = 'auto'; tip.style.bottom = (strip.offsetHeight + 4) + 'px'; } else { tip.style.bottom = 'auto'; tip.style.top = (strip.offsetHeight + 5) + 'px'; }
      /* while the sheet of steps is open it shows every picture itself */
      tip.classList.toggle('on', !isOpen);
      ring.style.transform = 'translate(' + (xOf(i) - 10) + 'px,' + (G.dy - 10) + 'px)'; ring.classList.add('on');
      hi.style.transform = 'translate(' + (2 + G.cw * stageOf(i) - 6) + 'px,' + (PY - 6) + 'px)'; hi.classList.toggle('on', !!whole);
    }
    function unpoint() { if (tip) tip.classList.remove('on'); if (ring) ring.classList.remove('on'); if (hi) hi.classList.remove('on'); }
    /* where the pointer is along the strip, and whether it is on a stage's name or sign (whole) or among the dots */
    function at(e) { var r = bar.getBoundingClientRect(), y = e.clientY - r.top; return { x: e.clientX - r.left, whole: y < PY + G.ch + 3 || y > r.height }; }
    strip.addEventListener('pointerdown', function (e) {
      if (e.button || !G) return;
      var q = at(e); drag = { id: e.pointerId, x0: e.clientX, moved: false, touch: e.pointerType !== 'mouse' };
      try { strip.setPointerCapture(e.pointerId); } catch (x) {}
      point(stepAt(q.x, q.whole), q.x, q.whole, drag.touch);
    });
    strip.addEventListener('pointermove', function (e) {
      if (!G) return;
      var q = at(e);
      if (drag && e.pointerId === drag.id) { if (Math.abs(e.clientX - drag.x0) > 5) drag.moved = true; point(stepAt(q.x, q.whole && !drag.moved), q.x, q.whole && !drag.moved, drag.touch); }
      else if (!drag && e.pointerType === 'mouse') point(stepAt(q.x, q.whole), q.x, q.whole, false);
    });
    strip.addEventListener('pointerup', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var q = at(e), i = stepAt(q.x, q.whole && !drag.moved); drag = null; unpoint();
      if (i !== cur) pick(i);
    });
    strip.addEventListener('pointercancel', function () { drag = null; unpoint(); });
    strip.addEventListener('pointerleave', function () { if (!drag) unpoint(); });
    bar.addEventListener('keydown', function (e) {
      var j = e.key === 'Home' ? 0 : e.key === 'End' ? N - 1 : e.key === 'PageUp' ? hop(1) : e.key === 'PageDown' ? hop(-1) : e.key === 'ArrowUp' ? Math.min(N - 1, cur + 1) : e.key === 'ArrowDown' ? Math.max(0, cur - 1) : -1;
      if (j < 0) return;
      e.preventDefault(); if (j !== cur) pick(j, j < cur);
    });

    /* ----- the sheet of steps ----- */
    function mark() {
      tiles.forEach(function (b, i) {
        var on = i === cur; b.tabIndex = on ? 0 : -1; b.classList.toggle('done', i < cur);
        if (on) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
        K.box(b, on ? { tool: '4B', press: 0.95, twice: true, fill: 'tone', gap: 4.2, fp: 0.36, still: true } : { tool: 'HB', press: 0.4, hover: true, still: true });
      });
    }
    function makePanel() {
      panel = el('div', { class: 'steps', id: 'steps-panel', role: 'group', 'aria-label': 'All the steps of this ' + what });
      var grid = el('div', { class: 'steps-grid' });
      SG.forEach(function (s) {
        var list = el('div', { class: 'steps-tiles' });
        L.pages.forEach(function (p, i) {
          if (p.stage !== s[0]) return;
          var cv2 = el('canvas', { class: 'st-pic', width: '1', height: '1', style: 'aspect-ratio:' + shape });
          var mine = p.id !== 'grab' && ownOf(L, p);
          var pic = el('span', { class: 'st-pic-w' }, [cv2, p.id === 'grab' ? K.icon('pencil', 26, '4B', 'st-ic') : null, mine ? K.icon('fork', 18, '4B', 'st-own') : null]); pic.style.backgroundImage = paperCSS(L.paper);
          var b = el('button', { class: 'st-tile', type: 'button', style: '--i:' + i, tabindex: '-1', 'aria-label': 'Step ' + (i + 1) + ', ' + shortOf(L, p) + (mine ? ', with a choice of your own' : ''), onclick: function () { toggle(false); openB.focus(); pick(i); } }, [pic, el('span', { class: 'st-cap' }, [el('span', { class: 'st-n', text: String(i + 1) }), el('span', { text: shortOf(L, p) })])]);
          b._c = cv2; tiles[i] = b; list.appendChild(b);
        });
        if (list.firstChild) grid.appendChild(el('section', { class: 'steps-col' }, [el('h3', null, [K.icon(s[3] || s[0], 22), el('span', { text: s[1] })]), list]));
      });
      panel.appendChild(grid); wrap.appendChild(panel);
      K.box(panel, { tool: '4B', press: 0.8, twice: true, drop: true, still: true });
    }
    function outside(e) { if (!wrap.contains(e.target)) toggle(false); }
    function toggle(on, focusI) {
      if (on === isOpen) { if (on && focusI != null && tiles[focusI]) tiles[focusI].focus(); return; }
      isOpen = on;
      if (on) {
        if (!panel) makePanel();
        unpoint(); panel.hidden = false; mark(); loadPics(); sheetOpen(panel);
        requestAnimationFrame(function () { if (isOpen) panel.classList.add('open'); });
        openB.setAttribute('aria-expanded', 'true'); wrap.classList.add('is-open'); document.addEventListener('pointerdown', outside, true); chev._ico = 'up'; K.ask(openB);
        setTimeout(function () { var t = tiles[focusI == null ? cur : focusI]; if (isOpen && t) t.focus(); }, 70);
      } else {
        panel.classList.remove('open'); sheetShut(panel); openB.setAttribute('aria-expanded', 'false'); wrap.classList.remove('is-open'); document.removeEventListener('pointerdown', outside, true); chev._ico = 'down'; K.ask(openB);
      }
    }
    wrap.addEventListener('keydown', function (e) {
      if (!isOpen) return;
      var i = tiles.indexOf(document.activeElement), n = tiles.length, j = -1;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); toggle(false); openB.focus(); return; }
      if (i < 0) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') j = Math.min(n - 1, i + 1);
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') j = Math.max(0, i - 1);
      else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = n - 1;
      if (j >= 0) { e.preventDefault(); e.stopPropagation(); tiles[j].focus(); }
    });
    return wrap;
  }

  /* ---------- small parts ---------- */
  /* The main action is a block of dark tone with its words and signs left as bare paper. cut: 'mid' | 'firm' | 'dark' does the
     same for another button, in that tone. The words stay in the page for layout and for screen readers, unseen. */
  function btnBox(b, o, tone) { return K.box(b, o.primary ? { fill: 'dark', cut: true, hover: true, tool: '4B', press: 0.8, drop: 3 } : o.cut ? { cut: true, tone: tone || (o.cut === true ? 'mid' : o.cut), hover: true, tool: '4B', press: 0.78 } : { hover: true, tool: '4B', press: 0.78, shade: !o.small }); }
  function btn(label, o) {
    o = o || {};
    var cut = (o.primary || o.cut) && !(window.KM && window.KM.lang === 'km'), ic = function (n, sz) { return K.icon(n, sz, '2B', null, cut ? { ghost: true, lw: sz < 21 ? 1.9 : 2.2 } : null); };
    var b = el('button', { class: 'btn' + (o.primary ? ' primary' : '') + (o.small ? ' small' : '') + (o.cls ? ' ' + o.cls : ''), type: 'button', onclick: o.on, 'aria-label': o.aria || null, title: o.title || null }, [o.icon ? ic(o.icon, o.isz || (o.small ? 18 : 22)) : null, label ? el('span', { text: label }) : null, o.after ? ic(o.after, 22) : null]);
    btnBox(b, o);
    return b;
  }
  function option(label, sub, on, selected, extra) {
    var tick = K.icon('check', 18, '4B', 'opt-k');
    var b = el('button', { class: 'opt', type: 'button', onclick: on }, [extra ? el('span', { class: 'opt-x' }, [extra]) : null, el('span', { class: 'opt-t' }, [el('b', { text: label }), sub ? el('small', { text: sub }) : null]), tick]);
    /* mark(yes, fresh): shown as the one taken or not. With fresh, its tone is hatched in before the eye. */
    b.mark = function (sel, fresh) {
      tick.style.visibility = sel ? 'visible' : 'hidden'; b.classList.toggle('on', !!sel); b.setAttribute('aria-pressed', sel ? 'true' : 'false');
      K.box(b, sel ? { tool: '4B', press: 0.95, twice: true, fill: 'tone', gap: 4.4, fp: 0.4, fresh: !!fresh } : { tool: '2B', press: 0.62, hover: true });
    };
    b.mark(selected); return b;
  }
  function group(title, hint, kids, cls) { return el('section', { class: 'grp ' + (cls || '') }, [el('h3', { text: title }), hint ? el('p', { class: 'hint', text: hint }) : null, el('div', { class: 'grp-row' }, kids)]); }
  /* a heading drawn in pencil, word by word, so it wraps like text. Small ones are filled in solid so they read at a glance;
     page titles are blocks like the first word of the title. It is drawn when it first comes into view. */
  function lettered(text, xh, o) {
    o = o || {}; xh = xh || 30;
    var kh = window.KM && window.KM.tr(text);   /* the drawn alphabet is Latin only: Khmer is set in type */
    if (kh) return el('span', { class: 'lt km-lt', style: 'font-size:' + Math.max(16, Math.round(xh * 1.15)) + 'px', text: kh });
    var big = xh >= 28, host = el('span', { class: 'lt', role: 'img', 'aria-label': text, style: 'min-height:' + Math.round(xh * 1.86) + 'px;gap:' + Math.round(xh * 0.16) + 'px ' + Math.round(xh * (big ? 0.46 : 0.4)) + 'px' }), ws = [], seen = false, io = null;
    function go2(still) {
      if (seen) return; seen = true; if (io) io.disconnect();
      ws.forEach(function (c, i) { c.ready.then(function (k) { if (k && k.play && host.isConnected) setTimeout(function () { if (host.isConnected) k.play(K.reduce || still === true ? 0 : big ? 900 : 520); }, K.reduce || still === true ? 0 : i * (big ? 150 : 90)); }); });
    }
    text.split(' ').forEach(function (wd, i) {
      var c = K.word(wd, { face: o.face || (big ? 'title' : 'solid'), xh: xh, line: true, seed: K.hashStr(wd) + i, maxW: o.maxW || (main ? main.clientWidth : 0) || null, minXH: Math.min(128, Math.round(xh * S)), maxXH: 128, detail: S, bold: big ? 1.1 : xh >= 20 ? 1.3 : 1.2, guides: big ? undefined : false, rich: false, vpy: 2.6, htop: 2 });
      c.el.removeAttribute('role'); c.el.removeAttribute('aria-label'); c.el.setAttribute('aria-hidden', 'true'); host.appendChild(c.el); ws.push(c);
    });
    /* a heading that has not been reached after a while is drawn anyway, without the show, so none is ever left blank */
    if (window.IntersectionObserver && !K.reduce) { io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) go2(); }, { rootMargin: '0px 0px -6% 0px' }); io.observe(host); setTimeout(function () { go2(true); }, 4500); }
    else setTimeout(go2, 0);
    return host;
  }
  /* a label written by hand in ink: wr(text, size in px, weight, [ink color], [line height]) */
  var SOFT = [52, 59, 70];
  function wr(text, size, weight, rgb, lh) { return K.written(text, { size: size, weight: weight || 500, kind: 'ink', rgb: rgb || null, lh: lh || 1.3 }); }
  function title(text, xh, cls) { return el('h2', { class: 'ttl' + (cls ? ' ' + cls : '') }, [lettered(text, xh || 30)]); }
  /* a drawing made ahead of time. The picture is mid grey where the paper is bare, so laid over paper it becomes part of it.
     It comes onto the page from its top left corner, the way a drawing is shaded in; delay (ms) lets a row of them take turns. */
  var seeIO = window.IntersectionObserver && !K.reduce ? new IntersectionObserver(function (es) { es.forEach(function (e) { if (!e.isIntersecting) return; seeIO.unobserve(e.target); e.target._seen = 1; if (e.target._come) e.target._come(); }); }, { rootMargin: '0px 0px -5% 0px' }) : null;
  function baked(src, w, h, alt, eager, delay) {
    var im = el('img', { src: src, width: w, height: h, alt: alt || '', decoding: 'sync', fetchpriority: eager ? 'high' : 'low', draggable: 'false' }), host = el('span', { class: 'baked', style: 'width:' + w + 'px;height:' + h + 'px' + (delay ? ';--d:' + delay + 'ms' : '') }, [im]), ok = false;
    if (!seeIO) return host;
    /* held back until it is both loaded and in view; shown plainly if that takes too long, so a picture is never left out */
    function come() { if (ok && host._seen && host.classList.contains('pre')) { host.classList.remove('pre'); host.classList.add('in'); } }
    function loaded() { ok = true; come(); }
    host.classList.add('pre'); host._come = come;
    if (im.complete && im.naturalWidth) ok = true; else { im.addEventListener('load', loaded); im.addEventListener('error', function () { host.classList.remove('pre'); }); }
    im.addEventListener('animationend', function () { host.classList.add('set'); });
    seeIO.observe(host); setTimeout(function () { if (!host._seen) host.classList.remove('pre'); }, 5000);
    return host;
  }
  function toolPic(kind, rgb, len) {
    var sp = TOOLS.get(kind, rgb ? { rgb: rgb } : null), flat = kind === 'eraser', w = flat ? 56 : len || 150, h = flat ? 40 : 30, c = K.cv(w, h);
    K.defer(function () { var x = c.getContext('2d'); if (flat) TOOLS.place(x, sp, w / 2 * S, h * 0.78 * S, 0, S * 0.62, 0); else TOOLS.place(x, sp, 8 * S, h * 0.56 * S, Math.PI / 2 + 0.02, S * (w - 14) / sp.len, 0); c.classList.add('on'); });
    c.className = 'toolpic'; c.setAttribute('aria-hidden', 'true'); return c;
  }
  function filePick(cb, camera) { var i = el('input', { type: 'file', id: 'file-pick', accept: 'image/*', capture: camera ? 'environment' : null, class: 'vh', onchange: function () { var f = i.files && i.files[0]; i.remove(); if (f) cb(f); } }); document.body.appendChild(i); i.click(); }
  function fileImg(f) { return new Promise(function (res) { var u = URL.createObjectURL(f); loadImg(u).then(res); }); }

  /* a drawing made ahead of time in black pencil on white, shown in any pencil: the page tints it and lays it on its paper */
  function tinted(src, w, h, rgb, paper) {
    var host = el('span', { class: 'mini', style: 'width:' + w + 'px;height:' + h + 'px' }); host.style.backgroundImage = paperCSS(paper);
    host.appendChild(el('span', { class: 'tint', style: '--pig:rgb(' + rgb.join(',') + ')' }, [el('img', { src: src, alt: '', width: w, height: h, decoding: 'sync', draggable: 'false' })]));
    return host;
  }
  /* a clock face with the minutes shaded in, for a length of time */
  function clockPic(mins, size) {
    var c = K.cv(size, size); c.className = 'ico'; c.setAttribute('aria-hidden', 'true');
    K.defer(function () {
      var p = new K.Pen(40 + mins), i, a, r0, a1 = -Math.PI / 2 + mins / 60 * 2 * Math.PI, sweep = mins / 60 * 2 * Math.PI; p.gain = 1.5;
      p.arc(12, 12, 9.6, 9.6, 0.3, 6.8, '4B');
      for (i = 0; i < 12; i++) { a = i * Math.PI / 6; r0 = i % 3 ? 8.2 : 7.3; p.line(12 + Math.cos(a) * r0, 12 + Math.sin(a) * r0, 12 + Math.cos(a) * 9.3, 12 + Math.sin(a) * 9.3, 'HB', { over: 0, press: 0.6 }); }
      p.hatch({ x: 3, y: 3, w: 18, h: 18 }, 48, 1.15, '2B', { press: 0.74 }, function (x, y) { var dx = x - 12, dy = y - 12, r = Math.hypot(dx, dy), d; if (r > 7 || r < 0.4) return false; d = (Math.atan2(dy, dx) + Math.PI / 2 + 4 * Math.PI) % (2 * Math.PI); return d < sweep; });
      p.line(12, 12, 12, 4.4, '4B', { over: 0 }); p.line(12, 12, 12 + Math.cos(a1) * 7.6, 12 + Math.sin(a1) * 7.6, '4B', { over: 0 });
      K.lay(K.cx(c), p.out, size / 24, Math.max(0.84, Math.pow(size / 24, 0.5) * 0.9)); c.classList.add('on');
    });
    return c;
  }
  /* a patch of hatching in a pencil or an ink, to choose a color by */
  function patch(rgb, inked, w, h) {
    var c = K.cv(w, h); c.className = 'ico'; c.setAttribute('aria-hidden', 'true');
    K.defer(function () {
      var p = new K.Pen(rgb[0] + rgb[1] * 3 + rgb[2] * 7), t = inked ? { base: 'ink', rgb: rgb } : P.colored(rgb), b = { x: 3, y: 3, w: w - 6, h: h - 6 };
      p.hatch(b, 48, inked ? 2.6 : 1.9, t, { press: inked ? 0.8 : 0.86 }); p.hatch(b, -40, inked ? 3.4 : 2.6, t, { press: inked ? 0.7 : 0.6 }, function (x, y) { return (x - b.x) / b.w + (y - b.y) / b.h > 0.8; });
      K.lay(K.cx(c), p.out, 1, 1); c.classList.add('on');
    });
    return c;
  }
  function chip(name, pic, on, pickIt) {
    var b = el('button', { class: 'chip', type: 'button', role: 'radio', onclick: pickIt }, [pic, el('span', { text: name })]);
    b.mark = function (sel, fresh) { b.setAttribute('aria-checked', String(!!sel)); b.tabIndex = sel ? 0 : -1; K.box(b, sel ? { tool: '4B', press: 0.95, twice: true, fill: 'tone', gap: 4.4, fp: 0.36, fresh: !!fresh } : { tool: 'HB', press: 0.42, hover: true }); };
    b.mark(on); return b;
  }
  /* a row of chips of which one is taken; the arrow keys move the choice along */
  function radios(labelId, bs) {
    var g = el('div', { class: 'chips', role: 'radiogroup', 'aria-labelledby': labelId }, bs);
    g.addEventListener('keydown', function (e) { var i = bs.indexOf(document.activeElement), d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0; if (i < 0 || !d) return; e.preventDefault(); i = (i + d + bs.length) % bs.length; bs[i].focus(); bs[i].click(); });
    return g;
  }

  /* ---------- choosing by eye ----------
     A small finished drawing of the very photo in hand, in any medium and at any length of time. The photo is read once more at a
     small size, and each little drawing is planned and painted away from the page, a fraction of a second apiece. */
  var SK = {}, skKeys = [], skAN = {};
  function smallRead(sub) {
    var key = sub.id + ':s'; if (skAN[key]) return skAN[key];
    return (skAN[key] = photo(sub).then(function (r) { return K.work({ op: 'analyze', key: key, src: PLAN.read(r[0], r[1], 340) }); }).catch(function (e) { delete skAN[key]; throw e; }));
  }
  function sketchOf(sub, time, medium, color, ink) {
    var key = keyOf(sub, time, medium, color, ink); if (SK[key]) return SK[key];
    var opts = optsOf(time, medium, color, ink), inked = !!PLAN.MEDIA[medium].inked;
    function run(again) {
      return smallRead(sub).then(function () { return K.work({ op: 'sketch', key: sub.id + ':s', opts: opts, tw: 264, ss: 2, gb: 1.5, lb: 1.6, fb: 1.1, gf: inked ? 0.3 : null, boost: 1.3 }); }).catch(function (e) {
        if (!again && e && e.message === 'unread') { delete skAN[sub.id + ':s']; return run(true); }
        throw e;
      });
    }
    var p = run(false); SK[key] = p; skKeys.push(key); if (skKeys.length > 60) delete SK[skKeys.shift()];
    p.catch(function () { if (SK[key] === p) delete SK[key]; });
    return p;
  }
  /* put a sketch on a canvas when it is ready, unless the canvas has since been asked for another */
  function paintSketch(c, p, after) {
    var my = (c._tok = (c._tok || 0) + 1);
    p.then(function (r) { if (c._tok !== my) return; putPic(c, r.w, r.h, r.pic); c.classList.remove('in'); void c.offsetWidth; c.classList.add('in'); if (after) after(r); }).catch(function () {});
  }

  /* A drawn drop-down. The control shows the choice in hand with its picture; a press unrolls a sheet with every choice as a
     picture, to choose from by eye. o: { id, label, value, cols, ar (shape of the pictures), options: [{ key, name, hint, icon(), under(), more }],
     thumb(key) → element for the control, paint(key, canvas, tile), onpick(key) } */
  var pkOpen = null;
  /* A sheet that drops down from a control lies on top of the page and can reach past its foot. While it is open the page
     is made long enough to hold it, binding and all; shut, it takes no room. */
  function sheetOpen(sh) { sh.hidden = false; var need = Math.ceil(sh.getBoundingClientRect().bottom + window.scrollY + 40); document.body.style.minHeight = need > document.body.offsetHeight ? need + 'px' : ''; }
  function sheetShut(sh) { setTimeout(function () { if (!sh.classList.contains('open')) sh.hidden = true; if (!document.querySelector('.pk-pop.open, .steps.open')) document.body.style.minHeight = ''; }, 280); }
  function Picker(o) {
    var cur = o.value, open = false, pop = null, stale = false, tiles = {}, keys = o.options.map(function (x) { return x.key; }), me = {};
    /* the control: the answer in large type on a ruled pencil line, its instrument lying beside it, and what it asks for underneath */
    var pic = el('span', { class: 'pk-pic' }), nm = el('b', { id: o.id + '-v' }), hint = el('small', { class: 'pk-h', id: o.id + '-h' }), chev = el('span', { class: 'pk-chev' }, [K.icon('down', 22, '4B')]);
    var line = el('span', { class: 'pk-row' }, [nm, pic, chev]);
    var b = el('button', { class: 'pk-btn', type: 'button', id: o.id, 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-controls': o.id + '-pop', 'aria-labelledby': o.id + '-l ' + o.id + '-v', 'aria-describedby': o.id + '-h', onclick: function () { show(!open); } }, [line, hint]);
    var wrap = el('div', { class: 'pk' }, [el('h3', { class: 'pk-l', id: o.id + '-l', text: o.label }), b]);
    K.box(line, { under: true, tool: '4B', press: 0.86, hover: true });
    function opt(k) { for (var i = 0; i < o.options.length; i++) if (o.options[i].key === k) return o.options[i]; return o.options[0]; }
    function face() { var x = opt(cur), t; nm.textContent = x.name; hint.textContent = x.hint || ''; pic.textContent = ''; t = o.thumb(cur); if (t) pic.appendChild(t); }
    function mark() {
      keys.forEach(function (k) {
        var t = tiles[k], on = k === cur; if (!t) return;
        t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; t._k.style.visibility = on ? 'visible' : 'hidden';
        /* the choice in hand is the one picture with a frame ruled round it */
        K.box(t._f, on ? { tool: '4B', press: 0.95, twice: true, still: true } : { frame: false, still: true });
      });
    }
    function paintAll() { if (!pop) return; stale = false; keys.forEach(function (k) { o.paint(k, tiles[k]._c, tiles[k]); }); }
    function build() {
      /* an option that does not go with the other choices is left out of the sheet */
      var shown = o.options.filter(function (x) { return !(o.hide && o.hide(x.key)); }), cols = Math.min(o.cols || 4, shown.length);
      keys = shown.map(function (x) { return x.key; });
      pop = el('div', { class: 'pk-pop' + (o.list ? ' list' : ''), id: o.id + '-pop', role: 'listbox', 'aria-labelledby': o.id + '-l', style: '--cols:' + cols + ';--rows:' + Math.ceil(shown.length / cols) });
      shown.forEach(function (x, i) {
        var cv2 = el('canvas', { class: 'pk-c', width: '1', height: '1' }), frame = el('span', { class: 'pk-fr', style: 'aspect-ratio:' + o.ar }, [cv2]), fw = el('span', { class: 'pk-fw' }, [frame]), tick = K.icon('check', 22, '4B', 'pk-k');
        frame.style.backgroundImage = paperCSS(SET.paper);
        var t = el('button', { class: 'pk-o', type: 'button', role: 'option', id: o.id + '-' + x.key, style: '--i:' + i, onclick: function () { choose(x.key); } }, [fw,
          el('span', { class: 'pk-ot' }, [el('span', { class: 'pk-on' }, [x.num ? el('b', { class: 'pk-num' }, [x.num, el('span', { text: ' ' + x.unit })]) : el('b', { text: x.name }), tick]), el('small', { text: x.hint }), x.under ? x.under() : null])]);
        t._c = cv2; t._k = tick; t._f = fw; t._key = x.key; tiles[x.key] = t; pop.appendChild(t);
      });
      wrap.appendChild(pop); K.box(pop, { tool: '2B', press: 0.62, drop: 5, still: true });
      pop.addEventListener('keydown', onKey);
      paintAll();
    }
    function outside(e) { if (!wrap.contains(e.target)) show(false); }
    function show(on) {
      if (on === open) return; open = on;
      if (on) {
        if (pkOpen && pkOpen !== me) pkOpen.close(); pkOpen = me;
        if (!pop) build();
        else if (stale) { keys.forEach(function (k) { var c = tiles[k]._c; c.width = c.width; }); paintAll(); }   /* never yesterday's pictures: bare paper until today's are in */
        pop.hidden = false; mark(); pop.style.top = (b.offsetTop + b.offsetHeight + 18) + 'px'; sheetOpen(pop);
        requestAnimationFrame(function () { if (open) pop.classList.add('open'); });
        b.setAttribute('aria-expanded', 'true'); wrap.classList.add('is-open'); document.addEventListener('pointerdown', outside, true);
        setTimeout(function () { if (!open) return; if (tiles[cur]) tiles[cur].focus({ preventScroll: true }); var r = pop.getBoundingClientRect(); if (r.bottom > window.innerHeight - 8) window.scrollBy({ top: Math.min(r.bottom - window.innerHeight + 16, r.top - 90), behavior: K.reduce ? 'auto' : 'smooth' }); }, 80);
      } else {
        if (pkOpen === me) pkOpen = null;
        if (pop) { pop.classList.remove('open'); sheetShut(pop); } b.setAttribute('aria-expanded', 'false'); wrap.classList.remove('is-open'); document.removeEventListener('pointerdown', outside, true);
      }
    }
    function choose(k) { var ch = k !== cur; cur = k; face(); mark(); show(false); b.focus(); if (ch) o.onpick(k); }
    function onKey(e) {
      var i = keys.indexOf(document.activeElement && document.activeElement._key), n = keys.length, j = -1, dx, dy;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); show(false); b.focus(); return; }
      if (e.key === 'Tab') { show(false); return; }
      if (i < 0) return;
      dx = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; dy = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
      if (dx || dy) {
        /* the arrows go to the nearest picture that way, however the sheet is laid out */
        var r = tiles[keys[i]].getBoundingClientRect(), best = Infinity; j = i;
        keys.forEach(function (k, q) {
          var s = tiles[k].getBoundingClientRect(), along = dx ? (s.left - r.left) * dx : (s.top - r.top) * dy, across = dx ? Math.abs(s.top - r.top) : Math.abs(s.left - r.left);
          if (q !== i && along > 4 && along + across * 3 < best) { best = along + across * 3; j = q; }
        });
      } else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = n - 1;
      if (j >= 0) { e.preventDefault(); tiles[keys[j]].focus(); }
    }
    b.addEventListener('keydown', function (e) { if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !open) { e.preventDefault(); show(true); } });
    me.el = wrap; me.close = function () { show(false); }; me.value = function () { return cur; };
    me.set = function (k) { cur = k; face(); mark(); };
    /* the pictures are out of date: the control's now, the sheet's too if it has been made. With o.lazy a sheet that is shut keeps
       its pictures until it is next opened, so nothing is drawn for it while its owner is busy with something else. */
    me.refresh = function () { face(); if (o.lazy && !open) stale = !!pop; else paintAll(); };
    /* the sheet itself is out of date (the instruments under its pictures): it is made again the next time it is opened */
    me.rebuild = function () { show(false); if (pop) { pop.remove(); pop = null; tiles = {}; } };
    face();
    return me;
  }

  /* ---------- routing ---------- */
  /* a page transition takes a picture of every canvas on the page, which has brought Safari's engine down; a phone or iPad has no memory to spare for it */
  var SAFARI = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Edg/.test(navigator.userAgent);
  var main, bar, cleanup = null, ROUTES = {}, turning = false;
  function go(name) { if (location.hash === '#' + name) route(); else location.hash = name; }
  function render() {
    var name = (location.hash || '#home').slice(1); if (!ROUTES[name]) name = 'home';
    if ((name === 'start' || name === 'draw') && !CUR.sub) { var r = restore(load('da.ses', null)); if (r) CUR = r; else name = 'home'; }
    if (pkOpen) pkOpen.close();
    if (cleanup) { try { cleanup(); } catch (e) {} cleanup = null; }
    main.textContent = ''; window.scrollTo(0, 0); document.body.setAttribute('data-screen', name);
    topbar(name); cleanup = ROUTES[name](main) || null;
  }
  /* going from one screen to another: where the browser can, the old page gives way to the new one instead of being cut off */
  function route() {
    if (!document.startViewTransition || K.reduce || turning || coarse || SAFARI) { render(); return; }
    turning = true;
    try { var t = document.startViewTransition(render), end = function () { turning = false; }; t.finished.then(end, end); } catch (e) { turning = false; render(); }
  }
  /* the bar across the top is made once and stays put from screen to screen */
  var tb = null;
  /* which half of the product a screen belongs to: drawing, writing, or neither */
  function sectionOf(name) { return name === 'home' ? 'draw' : name === 'write' ? 'write' : name === 'start' || name === 'draw' ? (isHand(CUR.sub) ? 'write' : 'draw') : ''; }
  function topbar(name) {
    if (!tb) {
      /* the two halves, each a word lettered in pencil: the one that is open has a line ruled under it */
      var sec = function (label, to) { return el('button', { class: 'sec', type: 'button', onclick: function () { go(to); }, 'aria-label': label }, [lettered(label, window.innerWidth < 420 ? 13 : 15)]); };
      tb = { draw: sec('Draw', 'home'), write: sec('Write', 'write'), book: btn('My drawings', { icon: 'book', isz: 24, small: true, cut: 'mid', cls: 'tab', on: function () { go('book'); } }), kase: btn('Pencil case', { icon: 'case', isz: 24, small: true, cut: 'mid', cls: 'tab', on: function () { go('case'); } }) };
      bar.appendChild(el('button', { class: 'brand', type: 'button', onclick: function () { go('home'); }, 'aria-label': 'Draw anything, home', title: 'Home' }, [K.icon('logo', 44)]));
      bar.appendChild(el('nav', { class: 'secs', 'aria-label': 'Draw or write' }, [tb.draw, tb.write]));
      if (ACC) tb.acc = btn(OWNER ? 'Account' : 'Sign in', { icon: 'user', isz: 24, small: true, cls: 'acc', on: account });
      bar.appendChild(el('nav', { class: 'nav', 'aria-label': 'Yours' }, [tb.book, tb.kase, tb.acc, document.getElementById('lang')]));
      /* on a phone the four places are along the bottom, under the thumb */
      tb.low = [['draw', 'Draw', 'pencil', 'home'], ['write', 'Write', 'nib', 'write'], ['book', 'My drawings', 'book', 'book'], ['case', 'Pencil case', 'case', 'case']].map(function (x) {
        var b = el('button', { class: 'low', type: 'button', onclick: function () { go(x[3]); } }, [K.icon(x[2], 26), el('span', { text: x[1] })]); b._at = x[0]; return b;
      });
      document.body.appendChild(el('nav', { id: 'low', 'aria-label': 'Main' }, tb.low));
    }
    tb.low.forEach(function (b) { var on = b._at === (sectionOf(name) || name); b.classList.toggle('here', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    tb.book.querySelector('span').textContent = 'My drawings' + (BOOK.length ? ' (' + BOOK.length + ')' : '');
    var at = sectionOf(name);
    [['draw', tb.draw], ['write', tb.write]].forEach(function (x) { var on = at === x[0]; x[1].classList.toggle('here', on); if (on) x[1].setAttribute('aria-current', 'page'); else x[1].removeAttribute('aria-current'); K.box(x[1], on ? { under: true, twice: true, tool: '4B', press: 0.9 } : { frame: false }); });
    /* the one whose page is open is toned darker */
    [['book', tb.book], ['case', tb.kase]].forEach(function (x) { x[1].classList.toggle('here', name === x[0]); if (name === x[0]) x[1].setAttribute('aria-current', 'page'); else x[1].removeAttribute('aria-current'); btnBox(x[1], { cut: 'mid' }, name === x[0] ? 'dark' : 'mid'); });
  }
  /* o, for a lesson in writing: { way, hand, tool, word } to open it with. What is left out is as it was last time. */
  function pick(sub, o) {
    if (isHand(sub)) {
      o = o || {};
      CUR = { sub: sub, time: own(HTIMES, LAST.htime) ? LAST.htime : 'study', medium: 'graphite', color: SET.color, ink: SET.ink, page: 0,
        way: own(WAYS, o.way) ? o.way : own(WAYS, LAST.hway) ? LAST.hway : 'move', hand: own(KINDS, o.hand) ? o.hand : own(KINDS, LAST.hhand) ? LAST.hhand : 'italic',
        tool: own(HTOOLS, o.tool) ? o.tool : handChoice(), word: wordOf(o.word || LAST.word) };
      CUR.tool = toolFor(CUR.hand, CUR.tool); go('start'); return;
    }
    var c = choice(sub); CUR = { sub: sub, time: 'study', medium: c.medium, color: c.color, ink: c.ink, page: 0 }; go('start');
  }
  /* a pointer resting on a subject starts its plan, so the drawing is nearer ready when it is picked. One at a time. */
  var warming = false, warmT = 0;
  function warm(sub) { clearTimeout(warmT); warmT = setTimeout(function () { if (warming || !sub || sub.own) return; warming = true; var fin = function () { warming = false; }, c = choice(sub); getLesson(sub, 'study', c.medium, c.color, c.ink).then(fin, fin); }, 140); }
  function cool() { clearTimeout(warmT); }
  /* a photo of the person's own: what in it is to be drawn is settled before the page turns, so the first drawing shown is already of that alone */
  function ownPhoto(name) {
    filePick(function (f) { fileImg(f).then(function (im) {
      if (!im) return;
      var s = { id: 'own' + Date.now(), name: name || 'Your photo', noun: (name || 'subject').toLowerCase(), own: true, img: im, full: im, what: 'From your own photo', given: !!name };
        s.name0 = s.name; s.noun0 = s.noun;
      chooseSubject(s, function () { pick(s); }, true);
    }); });
  }

  /* What typed into the drawing page asks for writing, and which part of it: the first of these that any word of it begins
     with. true is the page of writing itself. */
  var HQ = [[/^italic/, { way: 'callig', hand: 'italic' }], [/^foundational/, { way: 'callig', hand: 'foundational' }], [/^uncial/, { way: 'callig', hand: 'uncial' }], [/^(gothic|blackletter|textura)/, { way: 'callig', hand: 'gothic' }],
    [/^(calligraph|caligraph|lettering)/, { way: 'callig' }], [/^(cursive|join)/, { way: 'joins' }], [/^spacing/, { way: 'spacing' }], [/^slant/, { way: 'slant' }], [/^(loops?|ovals?|drills?)$/, { way: 'move' }],
    [/^(handwriting|penmanship|writing|write|script|alphabet|letters|neat|legible)/, true]];
  function writeQuery(q) { var hit = -1; q.forEach(function (w) { HQ.forEach(function (h, i) { if (h[0].test(w) && (hit < 0 || i < hit)) hit = i; }); }); return hit < 0 ? null : HQ[hit][1]; }

  /* ---------- home ---------- */
  var TILT = [-1.5, 1.1, -0.7, 1.6, -1.1, 0.8, 1.4, -1.3, 0.6, -0.9, 1.2], PAUSE = 3400, ORDER = ['shaded', 'brick', 'carved', 'balloon', 'topo', 'circus', 'ticks', 'deco', 'wood', 'gothic', 'draft', 'shade'], HOME_SEEN = false;
  ROUTES.home = function (root) {
    var alive = true, timer = 0, t1 = 0, raf = 0, vw = root.clientWidth, phone = vw < 700, cur = null, nxt = null, leaving = null, fi = 0, onScreen = true, io = null, rulesRun = null, rz = 0, again = HOME_SEEN, jobs = [], busy = false;
    /* the title: two words on their own baselines, set out like a sign painter's layout, with the lines it was built on */
    var xhD = phone ? Math.min(66, vw * 0.168) : Math.min(140, vw * 0.108), capD = xhD * 1.406, wD = xhD * 4.9;
    var xhA = phone ? Math.min(54, vw * 0.14) : Math.min(106, vw * 0.083), wA = phone ? vw * 0.95 : Math.min(810, vw * 0.62);
    var bD = Math.round(14 + capD), bA = Math.round(bD + xhD * 0.32 + xhA * 1.42), heroH = Math.round(bA + xhA * 0.62), leftA = Math.round(vw * 0.335);
    var OX = phone ? 16 : 20, hero = el('h1', { class: 'hero', 'aria-label': 'Draw anything', style: 'height:' + heroH + 'px' }), rules = K.cv(vw + OX * 2, heroH + 24);
    rules.className = 'hero-rules'; rules.style.left = -OX + 'px'; rules.style.top = '-12px'; hero.appendChild(rules);
    function seat(c, left, base) { c.px = Math.round(left); c.py = Math.round(base - c.up); c.el.style.left = c.px + 'px'; c.el.style.top = c.py + 'px'; }
    /* The instruments that make the title: a wine pencil for the lines the first word is set out on, a soft graphite pencil
       for the letters, and an eraser. Each makes its own marks and no others, and the point of it is on the line it is
       drawing. Between times they lie on the page beside the title. */
    var sc = phone ? 0.27 : P.clamp(vw * 0.00066, 0.5, 0.8), pencil = K.hand(sc), liner = K.hand(sc), rubber = K.hand(sc), HA = SET.hand === 'left' ? -2.3 : 2.3, fo = K.follower(pencil, HA), fl = K.follower(liner, HA), anyOn = false, firstOn = false;
    var rx = Math.min(wD + 66, vw - 300), ry = bD - capD * 0.5;
    var restAt = phone ? [vw - 20, bD - 1, 0.06] : [rx, ry - 30 * sc, 1.37], lineAt = phone ? [vw - 8, bD - 4, 0.14] : [rx + 44 * sc, ry + 28 * sc, 1.46], rubAt = phone ? [vw - 44, bD - 3, 0.2] : [rx + 196 * sc, ry + 104 * sc, 0.5];
    pencil.take('b4'); pencil.rest(restAt[0], restAt[1], restAt[2], true); liner.take('guide', WINE); liner.rest(lineAt[0], lineAt[1], lineAt[2], true); rubber.take('eraser'); rubber.rest(rubAt[0], rubAt[1], rubAt[2], true);
    pencil.el.style.zIndex = liner.el.style.zIndex = rubber.el.style.zIndex = 5;
    /* one thing at a time is done to the title: the next waits until the last is finished */
    function stage(fn) { jobs.push(fn); nextJob(); }
    function nextJob() { if (busy || !alive || !jobs.length) return; busy = true; var ok = false; jobs.shift()(function () { if (ok) return; ok = true; busy = false; nextJob(); }); }
    /* how long an instrument takes to come over to a word from wherever it is */
    function reach(c, hd, f) { var a = hd.at(), d = a ? Math.hypot(c.px - a[0], c.py + c.up - a[1]) : 0; return (f.pick = Math.round(P.clamp(200 + d * 0.5, 240, 640))); }
    /* an instrument that is lying on the page is under any that is at work */
    function home(hd, at) { var a = hd.at(); hd.el.style.zIndex = 5; if (!a || Math.hypot(a[0] - at[0], a[1] - at[1]) > 2) hd.rest(at[0], at[1], at[2]); }
    /* an instrument at work on a word: its point is where the word says the mark is being made. When the work is done it is laid down. */
    function drive(c, hd, f, at, each) {
      return function (x, y, down, p, s, a) {
        if (!alive) return;
        if (!p) { f.reset(); home(hd, at); return; }
        if (each) each(p);
        hd.el.style.zIndex = hd === liner ? 7 : 6;
        f.go(c.px + x, c.py + y, down, a.air, a.w, a.lead);
      };
    }
    /* The three lines the first word stands between, ruled across the page by the wine pencil: the baseline from the right,
       the x-height back from the left, the cap line from the right again. It ends where the first letter begins. */
    function rule(done) {
      if (!alive) return;
      var pen = new K.Pen(31), X1 = vw + OX * 2, y0 = 12, pk = new P.Pack([WINE_TOOL]), sf = P.surface(K.cx(rules), S, S, S * 1.3), quick = K.reduce || again, ink = 0, air = 0, lx = 0, ly = 0, a = liner.at();
      [[X1, bD, 0, 0.66], [0, bD - xhD, X1 * 0.76, 0.5], [X1 * 0.62, bD - capD, 0, 0.44]].forEach(function (l, i) {
        pen.push(P.line(l[0], y0 + l[1], l[2], y0 + l[1]), WINE_TOOL, { press: l[3], wobble: 0.4, taper: 14 });
        var pts = pen.out[i].pts, j; pk.begin(0, 0); for (j = 0; j < pts.length; j += 3) pk.pt(pts[j], pts[j + 1], pts[j + 2]); pk.end();
        if (i) air += PLAN.hopMs(Math.hypot(l[0] - lx, l[1] - ly) / xhD); ink += Math.abs(l[2] - l[0]); lx = l[2]; ly = l[1];
      });
      pk.done();
      rulesRun = K.playPack(pk, [{ a: 0, b: 3, sf: sf, share: 1, exact: 1, swing: 0.75 }], { dur: quick ? 0 : air + ink / xhD / 30 * 1000, instant: quick, carry: function (u) { return PLAN.hopMs(u / xhD); }, exact: true,
        lead: quick ? 0 : (fl.pick = Math.round(P.clamp(200 + (a ? Math.hypot(X1 - OX - a[0], bD - a[1]) : 0) * 0.5, 240, 640))),
        tip: quick ? null : function (x, y, down, p, s, at) { if (!alive) return; if (!p) { fl.reset(); return; } liner.el.style.zIndex = 7; fl.go(x - OX, y - y0, down, at.air, at.w, at.lead); },
        done: function () { P.release(rules); done(); } });
    }
    /* The first word. The wine pencil sets out each letter in turn: the box it stands in, its diagonals, the lines its
       blocks run back along, then the letter blocked in with straight strokes and a first thought of its shading. The
       graphite pencil comes along behind: it draws the outline of each letter, then shades it. */
    var follow = null, dW, dG;
    var first = K.word('Draw', { face: 'title', xh: xhD, maxXH: 128, detail: phone ? 1.6 : 1, rich: true, seed: 3, vpx: 1.15, vpy: 2.4, wait: 1300, sweep: true, sect: 1, norule: true, pace: { sw: 13.5, rule: 52, cons: 60, edge: 50 }, lead: 600, wine: WINE,
      hand: function (x, y, down, p, s, a, slot) { (slot === 0 && first.passes && first.passes.length > 1 ? dW : dG)(x, y, down, p, s, a); },
      onMeasure: function (c) { seat(c, 0, bD); }, onReady: function () { if (!alive) return; firstOn = true; stage(drawFirst); if (!nxt && !anyOn) nxt = make(fi); } });
    dW = drive(first, liner, fl, lineAt, function () { if (follow) follow(); });
    dG = drive(first, pencil, fo, restAt);
    first.el.classList.add('hero-w'); hero.appendChild(first.el);
    function drawFirst(done) {
      if (!alive) return;
      function end() { HOME_SEEN = true; first.el.setAttribute('data-done', '1'); startAny(); done(); }
      var two = first.passes && first.passes.length > 1, F = 0.95, W0, G0, gap = 0, s;
      if (K.reduce) { first.play(0); end(); return; }
      if (!two) { first.play(null, end, reach(first, pencil, fo)); return; }
      /* come back to the page and the word is set out already: only the graphite goes over it again */
      if (again) { first.play(0, null, 0, 0); first.play(first.passes[1].ms * F, end, reach(first, pencil, fo), 1); return; }
      /* the graphite pencil never comes to a letter before the wine pencil has left it: it sets out as late as that takes */
      W0 = first.passes[0]; G0 = first.passes[1];
      for (s = 0; s < W0.secs.length; s++) gap = Math.max(gap, W0.secs[s].t1 - G0.secs[s].t0);
      gap = gap * F + 140;
      function second() { if (!follow || !alive) return; follow = null; first.play(G0.ms * F, end, reach(first, pencil, fo), 1); }
      follow = function () { var a = pencil.at(), lead = a ? P.clamp(200 + Math.hypot(first.px - a[0], first.py + first.up - a[1]) * 0.5, 240, 640) : 240; if ((first.prog[0] || 0) * W0.ms * F >= gap - lead) second(); };
      first.play(W0.ms * F, second, reach(first, liner, fl), 0);
    }
    function make(i) {
      var dr, w = K.word('anything', { face: ORDER[i % ORDER.length], xh: xhA, fitW: wA * 0.97, grow: 1.3, shrink: 0.84, maxW: wA, maxXH: 104, detail: phone ? 1.5 : 1, seed: 5 + i, rich: i % 2 === 0, wait: i ? 3000 : 1300, vpx: 0.5, vpy: 2.3, sweep: true, sect: 2, diag: false, pace: { sw: 19.5, rule: 52, cons: 60, edge: 50 }, lead: 600,
        hand: function (x, y, down, p, s, a) { dr(x, y, down, p, s, a); },
        onMeasure: function (c) { seat(c, phone ? vw - c.w - 2 : Math.min(leftA, vw - c.w - 2), bA); } });
      dr = drive(w, pencil, fo, restAt);
      w.el.classList.add('hero-w', 'any'); w.el.setAttribute('data-face', ORDER[i % ORDER.length]); return w;
    }
    function startAny() { if (anyOn || !alive) return; anyOn = true; clearTimeout(timer); stage(show); }
    /* The second word is drawn once on bare paper; after that every change of typeface rolls across it. The pencil works
       along it two letters at a time: it rules the lines those letters stand between, each in one stroke, draws the
       uprights of their boxes, then builds the letters in strokes up and down, every mark laid as the point passes. */
    function show(done) {
      if (!alive) return;
      var w = nxt || make(fi); nxt = null; fi++;
      w.ready.then(function (c) {
        if (!alive) return;
        if (!c || !c.play) { w.kill(); timer = setTimeout(function () { show(done); }, 240); return; }
        cur = w; hero.insertBefore(w.el, rubber.el);
        c.play(K.reduce ? 0 : c.ms * 0.88, function () { w.el.setAttribute('data-done', '1'); done(); if (K.reduce || !alive) return; nxt = make(fi); timer = setTimeout(turn, PAUSE); }, reach(c, pencil, fo));
      });
    }
    function turn() {
      if (!alive) return;
      if (document.hidden || !onScreen) { timer = setTimeout(turn, 900); return; }
      stage(function (done) {
        var old = cur, w = nxt || make(fi); nxt = null; fi++;
        w.ready.then(function (c) { if (!alive) return; if (!c || !c.play) { w.kill(); done(); timer = setTimeout(turn, 300); return; } roll(old, w, done); });
      });
    }
    /* One pass from left to right changes the word. The eraser goes ahead, working up and down the old letters, and each of
       their marks goes as it passes over it. It keeps one stretch of the word ahead of the pencil: the first two letters
       are cleared before the pencil starts, and while the pencil is at work on one pair the eraser clears the next.
       Between the two the word is half one typeface and half the next, and all of it is strokes. */
    function roll(old, w, done) {
      var lf = old && old.lift ? old.lift(0.95) : null, secs = w.passes && w.passes[0] ? w.passes[0].secs : null, over = w.xh * 0.3, x = 0, last = 0, fin = false, off = false, begun = false, ph = 0, vmax = 1, need = 0, lead = 0, p0;
      cur = w; leaving = old; hero.insertBefore(w.el, rubber.el);
      function gone() { if (off) return; off = true; rubber.el.style.zIndex = 5; rubber.rest(rubAt[0], rubAt[1], rubAt[2]); }
      /* how far the eraser should have got, in px from the left of the old word */
      function target() {
        var u = w.prog ? w.prog[0] : 0, n = secs ? secs.length : 0, T, s, xx;
        if (fin || !n) return lf.x1 + 4;
        if (!begun || !(u > 0)) xx = secs[0].x1;
        else {
          T = u * w.ms; s = 0; while (s < n - 1 && T >= secs[s].t1) s++;
          if (s >= n - 1) return lf.x1 + 4;
          xx = secs[s].x1 + (secs[s + 1].x1 - secs[s].x1) * P.clamp((T - secs[s].t0) / Math.max(1, secs[s].t1 - secs[s].t0) * 1.3, 0, 1);
        }
        return Math.min(lf.x1 + 4, w.px + xx + over - old.px);
      }
      function begin() {
        if (!alive || begun) return; begun = true;
        w.play(w.ms * 0.88, function () {
          fin = true; w.el.setAttribute('data-done', '1');
          /* what the eraser left of the old word, a ghost on the paper, goes as the page settles */
          if (old) { old.el.style.transition = 'opacity 1.1s ease .25s'; old.el.style.opacity = '0'; setTimeout(function () { old.kill(); old.el.remove(); if (leaving === old) leaving = null; }, 1500); }
          if (!lf) gone();
          done();
          if (!alive) return;
          nxt = make(fi); timer = setTimeout(turn, PAUSE);
        }, lead);
      }
      function step(t) {
        if (!alive || off) return;
        var dt = last ? Math.min(60, t - last) : 16, tg = target(), at; last = t;
        if (tg > x) x += Math.min((tg - x) * (1 - Math.exp(-dt / 140)), vmax * dt);
        at = lf.reach(x); ph += dt * 0.012;
        rubber.to(old.px + at.x, old.py + at.y, 0, 0.3 + 0.1 * Math.cos(ph), 1 - Math.exp(-dt / 22));
        /* the pencil sets out when the eraser is nearly through the first stretch, and gets there as it is done */
        if (!begun && x >= need - vmax * lead * 0.7) begin();
        if (lf.done >= lf.n) { if (!begun) begin(); gone(); return; }
        raf = requestAnimationFrame(step);
      }
      lead = reach(w, pencil, fo);
      if (!lf || !lf.n) { lf = null; if (old) old.el.style.opacity = '0.06'; begin(); return; }
      /* the eraser comes over to where the old word begins, and the work starts when it is there */
      x = lf.x0 - 2; vmax = 0.44 * old.xh / 125; need = secs ? Math.min(lf.x1, w.px + secs[0].x1 - old.px) : lf.x0;
      p0 = lf.start(); var a0 = rubber.at(), d = a0 ? Math.hypot(old.px + p0.x - a0[0], old.py + p0.y - a0[1]) : 0;
      rubber.el.style.zIndex = 6; rubber.rest(old.px + p0.x, old.py + p0.y, 0.3, false, 0.25);
      timer = setTimeout(function () { if (alive) raf = requestAnimationFrame(step); }, Math.round(Math.max(360, Math.min(780, 260 + d * 0.5)) * 0.8));
    }
    hero.appendChild(rubber.el); hero.appendChild(pencil.el); hero.appendChild(liner.el);   /* the wine pencil works ahead of the graphite one, so it lies over it */
    /* the wine pencil is taken up as soon as the page is there */
    stage(function (done) { if (K.reduce || again) K.defer(function () { rule(done); }); else t1 = setTimeout(function () { rule(done); }, 150); });
    timer = setTimeout(function () { if (!firstOn || K.reduce) startAny(); }, K.reduce ? 0 : 4200);   /* the second word waits for the first, but not for ever */
    if (window.IntersectionObserver) { io = new IntersectionObserver(function (es) { onScreen = es[es.length - 1].isIntersecting; }); io.observe(hero); }
    var beside = !phone && leftA > 380, lede = el('p', { class: 'lede' + (beside ? ' beside' : '') }, [wr('Pick a photo. Draw it on real paper, one step at a time.', phone ? 17 : 19, 500, null, 1.45)]);
    if (beside) { lede.style.top = Math.round(bD + xhD * 0.62) + 'px'; lede.style.width = Math.round(leftA - 70) + 'px'; }
    root.appendChild(el('div', { class: 'hero-box' }, [hero, lede]));
    root.appendChild(resumeLine(false));
    var tip = homeTip(); if (tip) root.appendChild(tip);

    /* what do you want to try */
    var input = el('input', { class: 'ask-in', type: 'text', id: 'ask', autocomplete: 'off', placeholder: 'a fox, a face, my own dog' }), msg = el('p', { class: 'ask-msg', 'aria-live': 'polite' });
    var inWrap = el('span', { class: 'ask-wrap' }, [input]);
    var form = el('form', { class: 'ask', onsubmit: function (e) {
      e.preventDefault(); var q = input.value.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter(function (w) { return w.length > 2; }), best = null, bs = 0, hq = writeQuery(q);
      /* asked for writing: that has a page of its own */
      if (hq) { if (hq === true) go('write'); else pick(HSUB, hq); return; }
      SUBJECTS.forEach(function (s) { var sc2 = 0; q.forEach(function (w) { if ((' ' + s.keys + ' ').indexOf(' ' + w + ' ') >= 0 || s.keys.indexOf(w.replace(/s$/, '')) >= 0) sc2++; }); if (sc2 > bs) { bs = sc2; best = s; } });
      if (best) { pick(best); return; }
      msg.textContent = ''; if (!q.length) { msg.textContent = 'Type what you would like to draw, or pick one below.'; return; }
      msg.appendChild(document.createTextNode('There is no photo of that here yet. Any photo of your own gets the same six stages. ')); msg.appendChild(btn('Use a photo of ' + input.value.trim().slice(0, 30), { icon: 'upload', small: true, on: function () { ownPhoto(input.value.trim().slice(0, 30)); } }));
    } }, [el('label', { for: 'ask', class: 'ask-l' }, [lettered('What do you want to try?', phone ? 17 : 22)]), el('div', { class: 'ask-row' }, [inWrap, btn('Start', { primary: true, after: 'next', on: function () { form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit', { cancelable: true })); } })]), msg]);
    root.appendChild(form); K.box(inWrap, { under: true, twice: true, tool: '2B', press: 0.7 });
    /* a pencilled note, as one is left in a margin: the drawings below are the other way in */
    var tight = phone || vw < 940, nc = K.cv(tight ? 44 : 120, tight ? 40 : 84); nc.setAttribute('aria-hidden', 'true');
    K.defer(function () {
      var pen = new K.Pen(23), pts = tight ? [[6, 6], [14, 20], [22, 34]] : [[96, 4], [104, 34], [70, 60], [14, 76]], a = pts[pts.length - 2], b = pts[pts.length - 1], an = Math.atan2(b[1] - a[1], b[0] - a[0]), hl = tight ? 9 : 13;
      pen.curve(pts, '2B', { press: 0.74, wobble: 0.5 });
      pen.line(b[0], b[1], b[0] - hl * Math.cos(an - 0.52), b[1] - hl * Math.sin(an - 0.52), '2B', { press: 0.8, over: 0 }); pen.line(b[0], b[1], b[0] - hl * Math.cos(an + 0.52), b[1] - hl * Math.sin(an + 0.52), '2B', { press: 0.8, over: 0 });
      K.lay(K.cx(nc), pen.out, 1, 1.3);
    });
    form.appendChild(el('p', { class: 'note' + (tight ? ' below' : '') }, [K.written('or start from one of these', { size: tight ? 14.5 : 15.5, weight: 600, kind: 'soft' }), nc]));

    /* the studies: finished drawings straight on the page, each in its own medium, each with the photo it came from taped to its corner */
    function study(sub, w, i, big) {
      var h = Math.round(w / sub.ar), pw = Math.round(Math.max(phone ? 38 : 50, w * (big ? 0.33 : 0.4) * Math.min(1, sub.ar * 1.1))), ph = Math.round(pw / sub.ar);
      return el('button', { class: 'study' + (big ? ' big' : ''), type: 'button', onclick: function () { pick(sub); }, onpointerenter: function () { warm(sub); }, onpointerleave: cool, onfocus: function () { warm(sub); }, 'aria-label': 'Draw the ' + sub.noun + ', ' + sub.how, style: '--tilt:' + TILT[i % TILT.length] + 'deg;--lift:' + (big && !phone ? [0, 30, 6, 40][i % 4] : !big && !phone ? [10, 0, 16, 4, 12, 0][i % 6] : 0) + 'px;--d:' + (80 + i * 110) + 'ms;width:' + w + 'px' }, [
        el('span', { class: 'study-pic', style: 'width:' + w + 'px;height:' + h + 'px' }, [baked(big && !phone ? sub.pic : sub.picS, w, h, '', big, 80 + i * 110), el('span', { class: 'study-photo', style: 'width:' + pw + 'px;height:' + ph + 'px' }, [el('img', { src: sub.thumb, alt: '', decoding: 'sync', width: pw, height: ph, draggable: 'false' }), el('span', { class: 'tape' })])]),
        el('span', { class: 'study-cap' }, [el('b', null, [wr(sub.name, big && !phone ? 18 : phone && big ? 16 : 15, 700)]), el('small', null, [wr(sub.what + ', ' + sub.how, big && !phone ? 13 : phone ? 11.5 : 12, 500, SOFT)])])]);
    }
    var cols = phone ? 2 : 4, gap = phone ? 20 : 34, bw = Math.floor((vw - gap * (cols - 1)) / cols) - (phone ? 8 : 13);
    root.appendChild(el('section', { class: 'studies', 'aria-label': 'Start with one of these', style: 'gap:' + (phone ? 26 : 30) + 'px ' + gap + 'px' }, SUBJECTS.filter(function (s) { return s.star; }).map(function (s, i) { return study(s, Math.round(s.ar > 1 ? bw + (phone ? 0 : 9) : bw * (phone ? 0.93 : 0.96)), i, true); })));
    root.appendChild(title('More to draw', phone ? 16 : 20, 'sec'));
    var mcols = phone ? 3 : 7, mgap = phone ? 16 : 26, mw = Math.floor((vw - mgap * (mcols - 1)) / mcols) - (phone ? 4 : 8);
    var more = SUBJECTS.filter(function (s) { return !s.star; }).map(function (s, i) { return study(s, Math.round(s.ar > 1.2 ? mw : mw * 0.94), i + 4, false); });
    var ownPic = el('span', { class: 'study-pic own-pic', style: 'width:' + Math.round(mw * 0.94) + 'px;height:' + Math.round(mw * 1.08) + 'px' }, [K.icon('photo', phone ? 40 : 54), K.icon('upload', phone ? 22 : 30)]);
    var up = el('button', { class: 'study own', type: 'button', onclick: function () { ownPhoto(''); }, style: '--tilt:0.7deg;--lift:' + (phone ? 0 : 8) + 'px;width:' + Math.round(mw * 0.94) + 'px' }, [ownPic, el('span', { class: 'study-cap' }, [el('b', null, [wr('Your own photo', 15, 700)]), el('small', null, [wr('Anything you can photograph', phone ? 11.5 : 12, 500, SOFT)])])]);
    K.box(ownPic, { tool: '2B', press: 0.72, hover: true, over: 6, twice: true });
    root.appendChild(el('section', { class: 'studies small', style: 'gap:' + (phone ? 24 : 28) + 'px ' + mgap + 'px' }, more.concat([up])));
    root.appendChild(el('p', { class: 'resume' }, [btn('Surprise me', { icon: 'shuffle', on: function () { pick(SUBJECTS[Math.floor(Math.random() * SUBJECTS.length)]); } })]));

    /* the six stages, shown on one drawing */
    root.appendChild(title('Every drawing goes through the same six stages', phone ? 16 : 20, 'sec'));
    var scols = phone ? 3 : 6, sgap = phone ? 14 : 24, sw = Math.floor((vw - sgap * (scols - 1)) / scols) - 2, fox = subject('fox');
    root.appendChild(el('ol', { class: 'stages', style: 'gap:' + (phone ? 22 : 24) + 'px ' + sgap + 'px;grid-template-columns:repeat(' + scols + ',minmax(0,1fr))' }, STAGES.map(function (s, i) {
      return el('li', { style: '--tilt:' + (i % 2 ? 0.9 : -0.8) + 'deg' }, [baked('img/stage-' + (i + 1) + '.jpg', sw, Math.round(sw / fox.ar), 'The fox after the ' + s[1].toLowerCase() + ' stage', false, i * 120), el('b', null, [K.icon(s[0], 24), wr((i + 1) + '. ' + s[1], phone ? 13.5 : 16, 700)]), el('span', null, [wr(s[2], phone ? 11.5 : 14, 500, SOFT)])]);
    })));
    var cr = el('details', { class: 'credits' }, [el('summary', { text: 'Photo credits' }), el('ul', null, SUBJECTS.map(function (s) { return el('li', null, [s.name + ': ' + s.by + '. ' + s.lic + '. ', el('a', { href: s.page, target: '_blank', rel: 'noopener', text: 'Wikimedia Commons' })]); }))]);
    root.appendChild(cr);
    function resize() { clearTimeout(rz); rz = setTimeout(function () { if (alive && Math.abs(root.clientWidth - vw) > 40) render(); }, 300); }
    window.addEventListener('resize', resize);
    return function () { alive = false; clearTimeout(timer); clearTimeout(rz); cancelAnimationFrame(raf); window.removeEventListener('resize', resize); if (io) io.disconnect(); clearTimeout(t1); first.kill(); if (cur) cur.kill(); if (nxt) nxt.kill(); if (leaving) leaving.kill(); if (rulesRun) rulesRun.stop(); pencil.stop(); liner.stop(); rubber.stop(); };
  };

  /* ---------- start ---------- */
  ROUTES.start = function (root) {
    if (isHand(CUR.sub)) return startHand(root);
    var sub = CUR.sub, alive = true, cmp = el('div', { class: 'cmp' }), side = el('div', { class: 'start-side' }), cw = root.clientWidth, wide = cw >= 900, curL = null, pos = 0.5, sheetC = null, token = 0, prev = null, waiting = false, pvSheet = null, warmS = 0;
    var W = Math.floor(Math.min(wide ? cw * 0.46 : cw, 620, Math.max(420, (window.innerHeight - 150) * (sub.ar || 0.83)))), wrap = el('div', { class: 'start' + (wide ? ' wide' : '') }, [el('div', { class: 'start-pic' }, [cmp]), side]);
    var crumb = el('p', { class: 'crumb' }, [btn('All subjects', { icon: 'back', small: true, on: function () { go('home'); } })]);
    root.appendChild(crumb); root.appendChild(wrap);
    var img = el('img', { src: sub.img ? sub.img.src : sub.src, alt: 'The reference photo', draggable: 'false' }), over = el('div', { class: 'cmp-draw' }), handle = el('button', { class: 'cmp-handle', type: 'button', role: 'slider', 'aria-label': 'Compare photo and drawing', 'aria-valuemin': '0', 'aria-valuemax': '100' }, [K.icon('flip', 26)]), note = el('span', { class: 'cmp-note', text: 'Sketching' });
    cmp.appendChild(img); cmp.appendChild(over); cmp.appendChild(handle); cmp.appendChild(note);
    function setPos(p) { pos = Math.max(0.02, Math.min(0.98, p)); over.style.clipPath = 'inset(0 0 0 ' + (pos * 100) + '%)'; handle.style.left = (pos * 100) + '%'; handle.setAttribute('aria-valuenow', String(Math.round(pos * 100))); }
    function drag(e) { var r = cmp.getBoundingClientRect(); setPos((e.clientX - r.left) / r.width); }
    cmp.addEventListener('pointerdown', function (e) { cmp.setPointerCapture(e.pointerId); drag(e); cmp.onpointermove = drag; });
    cmp.addEventListener('pointerup', function () { cmp.onpointermove = null; }); cmp.addEventListener('pointercancel', function () { cmp.onpointermove = null; });
    handle.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft') setPos(pos - 0.05); if (e.key === 'ArrowRight') setPos(pos + 0.05); });
    function fit(ar) { var h = Math.round(W / ar); cmp.style.width = W + 'px'; cmp.style.height = h + 'px'; return h; }
    /* plan the drawing for the choices as they stand, then put it in place of the one that was there */
    function redraw() {
      var my = ++token; note.hidden = false; note.textContent = waiting ? 'Sharpening pencils' : 'Sketching'; curL = null;
      getLesson(sub, CUR.time, CUR.medium, CUR.color, CUR.ink).then(function (L) {
        if (!alive || my !== token) return;
        curL = L; fit(L.w / L.h); needs(L);
        if (waiting) { waiting = false; preview(); return; }
        var sh = Sheet(L, W, { bare: true });
        sh.paint(L.steps.length, function () {
          if (!alive || my !== token) return;
          /* the new drawing fades in over the one that was there */
          var old = Array.prototype.slice.call(over.children); if (sheetC) sheetC.stop();
          sh.el.style.position = 'absolute'; sh.el.style.left = sh.el.style.top = '0'; if (old.length && !K.reduce) sh.el.classList.add('fadein');
          over.appendChild(sh.el); sheetC = sh; note.hidden = true; setPos(pos);
          setTimeout(function () { old.forEach(function (o) { if (o.parentNode === over) over.removeChild(o); }); }, 440);
        });
      }).catch(function () { if (alive && my === token) { note.hidden = false; note.textContent = 'This photo could not be read.'; } });
    }
    var head = el('div', { class: 'start-head' }, [title(sub.name, 32)]);
    var gNeed = el('div', { class: 'needs' }), gTint = el('div', { class: 'tints' });
    function needs(L) { gNeed.textContent = ''; gNeed.appendChild(el('h3', { text: 'What you need' })); gNeed.appendChild(el('ul', { class: 'need-list' }, kitOf(L).map(function (it) { return el('li', null, [toolPic(it[0], it[1]), el('span', null, [el('b', { text: it[2] }), el('small', { text: it[3] })])]); }).concat([el('li', null, [el('span', { class: 'swatch', style: 'background-image:url(' + K.paperURL(PAPERS[SET.paper].rgb) + ')' }), el('span', null, [el('b', { text: 'Paper' }), el('small', { text: paperNote(L) })])])]))); }

    /* the two choices, each a drop-down that shows this very photo drawn every way there is to choose */
    var ar = sub.ar || (sub.img && sub.img.naturalWidth ? sub.img.naturalWidth / sub.img.naturalHeight : 0.8);
    function sk(time, medium) { return sketchOf(sub, time, medium, CUR.color, CUR.ink); }
    var pkM = Picker({ id: 'pick-medium', label: 'What will you draw with?', value: CUR.medium, cols: 2, list: true, ar: ar,
      options: Object.keys(MEDIA).map(function (k) { return { key: k, name: MEDIA[k], hint: MHINT[k], under: function () { var t = toolKind(k, CUR.color, CUR.ink); return toolPic(t[0], t[1], 104); } }; }),
      thumb: function (k) { var t = toolKind(k, CUR.color, CUR.ink); return toolPic(t[0], t[1], 150); },
      paint: function (k, c) { paintSketch(c, sk(CUR.time, k)); },
      onpick: function (k) { CUR.medium = k; changed(); } });
    var pkT = Picker({ id: 'pick-time', label: 'How long do you have?', value: CUR.time, cols: 3, ar: ar,
      options: Object.keys(TIMES).map(function (k) { return { key: k, name: MINUTES[k] + ' minutes', num: String(MINUTES[k]), unit: 'minutes', hint: TIMES[k][1] }; }),
      thumb: function (k) { return clockPic(MINUTES[k], 34); },
      paint: function (k, c) { paintSketch(c, sk(k, CUR.medium)); },
      onpick: function (k) { CUR.time = k; changed(); } });
    /* a colored pencil comes in six colors and a pen in two inks: asked only when it matters */
    var tk = null;
    function tint() {
      var col = CUR.medium === 'color', pen = !!PLAN.MEDIA[CUR.medium].flat, set = col ? COLORS : INKS, kind = col ? 'c' : pen ? 'i' : '', bs;
      if (kind === tk) return; tk = kind; gTint.textContent = ''; gTint.hidden = !kind; if (!kind) return;
      bs = Object.keys(set).map(function (k) {
        var b = chip(set[k][0], patch(col ? set[k][1] : set[k][2], !col, 44, 30), k === (col ? CUR.color : CUR.ink), function () {
          if ((col ? CUR.color : CUR.ink) === k) return;
          if (col) CUR.color = k; else CUR.ink = k;
          bs.forEach(function (x) { x.mark(x === b, true); }); pkM.rebuild(); changed();
        });
        return b;
      });
      gTint.appendChild(el('h3', { id: 'tint-l', text: col ? 'Which pencil?' : 'Which ink?' })); gTint.appendChild(radios('tint-l', bs));
    }
    function changed() { tint(); redraw(); pkM.refresh(); pkT.refresh(); }
    var startB = btn('Start', { primary: true, after: 'next', on: function () { if (curL) preview(); else { waiting = true; note.hidden = false; note.textContent = 'Sharpening pencils'; } } });
    var goRow = el('div', { class: 'start-go' }, [startB, sub.own && sub.full ? btn('Choose the subject', { icon: 'lasso', on: choose }) : null, sub.own && !sub.cut ? btn('Crop the photo', { icon: 'grid', on: crop }) : null]);
    if (wide) { side.appendChild(head); side.appendChild(goRow); } else wrap.insertBefore(el('div', { class: 'start-top' }, [head, goRow]), wrap.firstChild);
    side.appendChild(el('div', { class: 'pickers' }, [pkM.el, pkT.el])); side.appendChild(gTint); side.appendChild(gNeed);
    /* the finished drawing made ahead of time stands in until the one for these choices is ready */
    var h0 = fit(ar), pre = PRESET[sub.id];
    if (sub.pic && pre && pre[0] === CUR.medium) over.appendChild(baked(sub.pic, W, h0, '', true));
    tint(); redraw();
    /* the small drawings are asked for once the real one is under way, so they are there when a drop-down is opened */
    warmS = setTimeout(function () { if (!alive) return; Object.keys(MEDIA).forEach(function (k) { sk(CUR.time, k).catch(function () {}); }); Object.keys(TIMES).forEach(function (k) { sk(k, CUR.medium).catch(function () {}); }); }, 700);

    function choose() { chooseSubject(sub, render); }
    /* choose part of your own photo */
    function crop() {
      var im = sub.full || sub.img; sub.full = im;
      var box = el('div', { class: 'crop' }), pic = el('img', { src: im.src, alt: 'Your photo', draggable: 'false' }), sel = el('div', { class: 'crop-sel' }), r = null, a = null;
      function use(ni) { sub.img = ni; sub.cut = null; sub.found = { kind: 'whole' }; sub.id = 'own' + Date.now(); dlg.close(); render(); }
      var dlg = dialog('Crop the photo', [el('p', { class: 'hint', text: 'Drag across the part you want to draw.' }), box, el('div', { class: 'row' }, [btn('Use this part', { primary: true, on: function () { if (!r || r.w < 0.08 || r.h < 0.08) { dlg.close(); return; } var iw = im.naturalWidth, ih = im.naturalHeight; toBlob(im, 1400, r.x * iw, r.y * ih, r.w * iw, r.h * ih).then(function (b) { if (!b) return; loadImg(URL.createObjectURL(b)).then(function (ni) { if (ni) use(ni); }); }); } }), btn('Whole photo', { on: function () { use(sub.full); } })])]);
      box.appendChild(pic); box.appendChild(sel);
      function at(e) { var b = pic.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)), Math.max(0, Math.min(1, (e.clientY - b.top) / b.height))]; }
      function upd(e) { var p = at(e); r = { x: Math.min(a[0], p[0]), y: Math.min(a[1], p[1]), w: Math.abs(p[0] - a[0]), h: Math.abs(p[1] - a[1]) }; sel.style.cssText = 'display:block;left:' + r.x * 100 + '%;top:' + r.y * 100 + '%;width:' + r.w * 100 + '%;height:' + r.h * 100 + '%'; }
      box.addEventListener('pointerdown', function (e) { box.setPointerCapture(e.pointerId); a = at(e); upd(e); box.onpointermove = upd; }); box.addEventListener('pointerup', function () { box.onpointermove = null; });
    }

    /* the whole drawing, once, in a few seconds: every line of it going down in the order it is drawn, with no instrument in the way */
    function preview() {
      var L = curL, w = Math.floor(Math.min((cw - 16) / 2, 460, (window.innerHeight - 250) * L.w / L.h)), sh = Sheet(L, w, { bare: true }), prog = Progress(L), capS = el('b'), cap = el('p', { class: 'pv-cap', 'aria-live': 'off' }, [capS]), ref = Ref(L, w), done = false, t = 0;
      pkM.close(); pkT.close(); wrap.hidden = true; crumb.hidden = true;
      prev = el('div', { class: 'pv' }, [prog, el('div', { class: 'pv-split' }, SET.hand === 'left' ? [sh.el, ref.el] : [ref.el, sh.el]), cap, el('div', { class: 'row center' }, [btn('Skip to step one', { after: 'next', on: end })])]);
      root.appendChild(prev); pvSheet = sh; sh.paint(0); prog.set(0, true); ref.step({ id: 'grab' });
      /* every stage gets its share of the time whatever it holds, so the bar moves at an even pace from the first mark to the last */
      var SHARE = { paper: 0.06, measure: 0.12, plan: 0.18, sketch: 0.24, fill: 0.27, polish: 0.13 }, cnt = {}, span = Math.min(3000, 1300 + L.steps.length * 90);
      L.steps.forEach(function (s) { if (s.b > s.a) cnt[s.stage] = (cnt[s.stage] || 0) + 1; });
      function end() { if (done) return; done = true; clearTimeout(t); sh.stop(); LAST.medium = CUR.medium; LAST.time = CUR.time; save('da.last', LAST); CUR.page = 0; keepSes(); go('draw'); }
      function fin() { if (!alive || done) return; capS.textContent = 'Now you.'; prog.set(L.pages.length - 1, true); t = setTimeout(end, K.reduce ? 1200 : 1000); }
      t = setTimeout(function () {
        if (!alive || done) return;
        if (K.reduce) { sh.paint(L.steps.length, fin); return; }
        sh.runAll(span / SET.speed, function (st) { return SHARE[st.stage] / cnt[st.stage]; }, function (i) { prog.set(i + 1, true); capS.textContent = STAGES[STAGE[L.steps[i].stage]][1]; }, fin);
      }, 420);
    }
    return function () { alive = false; token++; clearTimeout(warmS); pkM.close(); pkT.close(); if (sheetC) sheetC.stop(); if (pvSheet) pvSheet.stop(); };
  };

  /* ---------- write: the home of handwriting ----------
     Apart from drawing, with its own place in the bar across the top. The word written large, a word of the person's own to
     practice with, six things to practice and four hands of calligraphy, each shown on that very word. */
  var WSRC = [
    ['Push-pull strokes and ovals', 'the drills of the Palmer Method of business writing', [['Palmer Method on Wikipedia', 'https://en.wikipedia.org/wiki/Palmer_Method'], ['the book on Project Gutenberg', 'https://www.gutenberg.org/ebooks/66476']]],
    ['Shape, size, spacing and slant', 'the four Keys to Legibility of Zaner-Bloser handwriting', [['Zaner-Bloser', 'https://www.zaner-bloser.com/blog/ela/what-school-administrators-need-know-about-handwriting-instruction']]],
    ['The letters', 'a plain italic of the kind Getty and Dubay and Gunnlaugur SE Briem teach, drawn for this page and not theirs', [['Getty-Dubay Italic on Wikipedia', 'https://en.wikipedia.org/wiki/Getty-Dubay_Italic'], ['Briem, Handwriting Repair', 'https://www.briem.net/free-books/handwriting-repair']]],
    ['The calligraphy', 'italic, the foundational hand of Edward Johnston, uncial and a Gothic textura, each drawn for this page', [['Edward Johnston on Wikipedia', 'https://en.wikipedia.org/wiki/Edward_Johnston'], ['Italic hand on Wikipedia', 'https://en.wikipedia.org/wiki/Italic_hand']]],
    ['To read next', 'Improve Your Handwriting, by Rosemary Sassoon and Gunnlaugur SE Briem', []]
  ];
  /* about how many letters wide a word is, a space counting for less than a letter */
  function lettersIn(w) { return w.replace(/ /g, '').length + (w.split(' ').length - 1) * 0.7; }
  ROUTES.write = function (root) {
    var alive = true, vw = root.clientWidth, phone = vw < 700, mid = !phone && vw < 980, word = wordOf(LAST.word), typeT = 0, rz = 0, timers = [], live = [], fillTok = 0;
    function later(fn, ms) { timers.push(setTimeout(function () { if (alive) fn(); }, ms)); }
    function drop(wv) { var i = live.indexOf(wv); if (i >= 0) live.splice(i, 1); wv.stop(); wv.el.remove(); }

    /* the title: two words lettered, and the third written. It stands on the page as an unpracticed hand writes it; then the
       pencil comes and writes it with care, and the first try fades out from under it. */
    var W = Math.floor(phone ? vw : Math.min(vw * 0.62, 760)), UMAX = phone ? 9 : 15, u0 = P.clamp(W / (51.1 + 3.2), 3, UMAX), bigH = Math.ceil(16.8 * u0);
    var big = el('span', { class: 'wh-big', style: 'width:' + W + 'px;height:' + bigH + 'px' }), beside = !phone && vw - W >= 300;
    var lede = el('p', { class: 'lede wh-lede', style: beside ? 'margin-bottom:' + Math.round(5.9 * u0 - 7) + 'px' : '' }, [wr('Pick one thing to fix. Practice it on real paper, one step at a time.', phone ? 17 : 19, 500, null, 1.45)]);
    root.appendChild(el('div', { class: 'wh' + (beside ? ' beside' : '') }, [el('h1', { class: 'wh-h', 'aria-label': 'Improve your handwriting' }, [el('span', { class: 'wh-top' }, [lettered('Improve your', phone ? 24 : 34)]), big]), lede]));
    var heroO = { hand: 'script', word: 'handwriting', tool: 'mono', w: W, max: UMAX, seed: 5 };
    Promise.all([wordJob(Object.assign({ joined: true }, heroO)), K.reduce ? null : wordJob(Object.assign({ rough: 3, lines: false }, heroO)).catch(function () { return null; })]).then(function (r) {
      if (!alive) return;
      var neat = Writing(r[0]), rough = r[1] ? Writing(r[1], { pen: false }) : null;
      big.style.height = r[0].h + 'px'; big.appendChild(neat.el); live.push(neat);
      if (!rough) { neat.show(); return; }
      rough.el.classList.add('wh-ghost'); big.appendChild(rough.el); live.push(rough); rough.show();
      later(function () {
        rough.el.classList.add('faint');
        neat.play(5200 / SET.speed, function () { rough.el.classList.add('gone'); later(function () { drop(rough); }, 1300); });
      }, 1100);
    }).catch(function () {});

    /* the word to practice with */
    var input = el('input', { class: 'ask-in', type: 'text', id: 'wask', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: '24', enterkeyhint: 'go', placeholder: 'your name, or any word' }), msg = el('p', { class: 'ask-msg', 'aria-live': 'polite' });
    var inWrap = el('span', { class: 'ask-wrap' }, [input]);
    var form = el('form', { class: 'ask', onsubmit: function (e) {
      e.preventDefault(); var raw = input.value.trim(), w2 = cleanWord(raw);
      if (raw && !w2) { msg.textContent = 'Use the letters a to z.'; return; }
      pick(HSUB, { word: w2 || word });
    } }, [el('label', { for: 'wask', class: 'ask-l' }, [lettered('Which word do you want to write?', phone ? 17 : 22)]), el('div', { class: 'ask-row' }, [inWrap, btn('Start', { primary: true, after: 'next', on: function () { form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit', { cancelable: true })); } })]), msg]);
    root.appendChild(form); K.box(inWrap, { under: true, twice: true, tool: '2B', press: 0.7 });
    /* every picture below is of the word in the field: they are written again once the typing stops */
    input.addEventListener('input', function () { clearTimeout(typeT); msg.textContent = ''; typeT = setTimeout(function () { if (!alive) return; var w2 = cleanWord(input.value) || wordOf(LAST.word); if (w2 !== word) { word = w2; fill(); } }, 520); });

    /* what there is to practice: each a picture of the word with a name under it, straight on the page */
    var gap = phone ? 22 : 34, wcols = phone ? 1 : mid ? 2 : 3, hcols = phone ? 1 : mid ? 2 : 4, WMAX = phone ? 8.6 : 9, XHP = phone ? 36 : 34;
    var cwd = Math.floor(Math.min(420, (vw - gap * (wcols - 1)) / wcols)), hwd = Math.floor(Math.min(420, (vw - gap * (hcols - 1)) / hcols));
    function card(k, w, name, hint, on) {
      var pic = el('span', { class: 'way-pic' }), b = el('button', { class: 'way', type: 'button', style: 'width:' + w + 'px', 'aria-label': name + '. ' + hint, onclick: on }, [pic,
        el('span', { class: 'study-cap' }, [el('b', null, [wr(name, phone ? 17 : 18, 700)]), el('small', null, [wr(hint, phone ? 12.5 : 13, 500, SOFT, 1.38)])])]);
      b._k = k; b._pic = pic; b._tok = 0; b._w = null; b._busy = false;
      /* a pointer on it, and the pencil writes it again */
      b.addEventListener('pointerenter', function (e) {
        if (e.pointerType !== 'mouse' || K.reduce || !b._w || b._busy) return;
        var wv = b._w; b._busy = true; wv.clear(); wv.play(P.clamp(700 + 260 * lettersIn(word), 1500, 3600) / SET.speed, function () { if (b._w === wv) b._busy = false; });
      });
      return b;
    }
    var wayCards = Object.keys(WSTAGE).map(function (k) { return card(k, cwd, WAYS[k][0], WAYS[k][1], function () { pick(HSUB, { way: k, word: word }); }); });
    var handCards = Object.keys(KINDS).map(function (k) { return card(k, hwd, KINDS[k][0], KINDS[k][1], function () { pick(HSUB, { way: 'callig', hand: k, word: word }); }); });
    function put(b, opts, rgb) {
      var my = ++b._tok;
      return wordJob(opts).then(function (L) {
        if (!alive || my !== b._tok) return null;
        if (b._w) drop(b._w);
        var wv = Writing(L, { rgb: rgb || null }); b._w = wv; b._busy = false; b._pic.appendChild(wv.el); live.push(wv); wv.show();
        return L;
      }).catch(function () { return null; });
    }
    function fill() {
      var my = ++fillTok, n = lettersIn(word);
      /* room is kept for the pictures before they come, as near as it can be told from the length of the word */
      var e1 = Math.ceil(16.6 * Math.min(WMAX, cwd / (4.7 * n + 2.8))), e2 = Math.ceil(16.8 * Math.min(XHP / 5, hwd / (4.1 * n + 3.2)));
      wayCards.forEach(function (b) { if (!b._w) b._pic.style.height = e1 + 'px'; });
      handCards.forEach(function (b) { if (!b._w) b._pic.style.height = e2 + 'px'; });
      /* movement and letter shapes are shown by their drills, which are set a little larger */
      Promise.all(wayCards.map(function (b) { return put(b, { way: b._k, word: word, w: cwd, max: b._k === 'move' || b._k === 'shapes' ? WMAX * 1.25 : WMAX, seed: 5 }); })).then(function (Ls) {
        if (!alive || my !== fillTok) return; var h = 0;
        Ls.forEach(function (L) { if (L) h = Math.max(h, L.h); });
        wayCards.forEach(function (b, i) { if (Ls[i]) b._pic.style.height = (phone ? Ls[i].h : h) + 'px'; });
      });
      /* the four hands stand on one baseline, each with small letters about as tall as the next one's */
      Promise.all(handCards.map(function (b) { return put(b, { hand: b._k, word: word, tool: 'broad', ink: null, w: hwd, max: XHP / HAND.HANDS[b._k].x, seed: 5 }, INKS.black[2]); })).then(function (Ls) {
        if (!alive || my !== fillTok) return; var base = 0, h = 0;
        Ls.forEach(function (L) { if (L) base = Math.max(base, L.base); });
        Ls.forEach(function (L, i) { var top; if (!L) return; top = phone ? 0 : Math.round(base - L.base); handCards[i]._w.el.style.marginTop = top + 'px'; h = Math.max(h, top + L.h); });
        handCards.forEach(function (b, i) { if (Ls[i]) b._pic.style.height = (phone ? Ls[i].h : h) + 'px'; });
      });
    }
    root.appendChild(title('Six things to practice', phone ? 16 : 20, 'sec'));
    root.appendChild(el('section', { class: 'ways', 'aria-label': 'Six things to practice', style: 'gap:' + (phone ? 30 : 40) + 'px ' + gap + 'px' }, wayCards));
    root.appendChild(resumeLine(true));
    root.appendChild(title('Four calligraphy hands', phone ? 16 : 20, 'sec'));
    root.appendChild(el('p', { class: 'lede small wh-sub' }, [wr('Each with a broad pen, or two pencils taped side by side.', phone ? 14.5 : 16, 500, null, 1.45)]));
    root.appendChild(el('section', { class: 'ways hands', 'aria-label': 'Calligraphy', style: 'gap:' + (phone ? 30 : 40) + 'px ' + gap + 'px' }, handCards));
    fill();
    root.appendChild(el('details', { class: 'credits' }, [el('summary', { text: 'Where the exercises come from' }), el('ul', null, WSRC.map(function (s) {
      var li = el('li', null, [el('b', { text: s[0] + ': ' }), s[1] + '. ']);
      s[2].forEach(function (l, i) { if (i) li.appendChild(document.createTextNode(', ')); li.appendChild(el('a', { href: l[1], target: '_blank', rel: 'noopener', text: l[0] })); });
      return li;
    }))]));
    function resize() { clearTimeout(rz); rz = setTimeout(function () { if (alive && Math.abs(root.clientWidth - vw) > 40) render(); }, 300); }
    window.addEventListener('resize', resize);
    return function () { alive = false; fillTok++; clearTimeout(typeT); clearTimeout(rz); timers.forEach(clearTimeout); window.removeEventListener('resize', resize); live.forEach(function (w) { w.stop(); }); };
  };

  /* ---------- the start of a lesson in writing ---------- */
  function startHand(root) {
    var sub = CUR.sub, alive = true, cw = root.clientWidth, wide = cw >= 900, phone = cw < 700, token = 0, curL = null, waiting = false, pvSheet = null, cur = null, warmS = 0, typeT = 0;
    var W = Math.floor(Math.min(wide ? cw * 0.46 : cw, 620)), UMAX = wide ? 22 : phone ? 13 : 17, boxH = Math.ceil(16.8 * UMAX);
    function way() { return isWay(CUR.way); }
    /* the word in hand, written large as the choice in hand looks at it. It is written again whenever a choice changes, or it is pressed. */
    var stageW = el('button', { class: 'wr-stage', type: 'button', title: 'Write it again', style: 'width:' + W + 'px;height:' + boxH + 'px', onclick: function () { if (cur) { cur.stop(); cur.clear(); cur.play(pace()); } } });
    /* how long the word is watched being written: about half a second a letter */
    function pace() { return P.clamp(900 + 520 * CUR.word.replace(/ /g, '').length, 2200, 6000) / SET.speed; }
    var side = el('div', { class: 'start-side' }), wrap = el('div', { class: 'start writes' + (wide ? ' wide' : '') }, [el('div', { class: 'start-pic' }, [stageW]), side]);
    var crumb = el('p', { class: 'crumb' }, [btn('All exercises', { icon: 'back', small: true, on: function () { go('write'); } })]);
    root.appendChild(crumb); root.appendChild(wrap);
    function redraw() {
      var my = ++token; curL = null;
      stageW.setAttribute('aria-label', 'The word ' + CUR.word + (way() ? ', as it is practiced for ' + WAYS[CUR.way][0].toLowerCase() : ' in ' + KINDS[CUR.hand][0].toLowerCase() + ' calligraphy') + '. Press to see it written again');
      wordJob(shownAs(CUR, W, UMAX, true)).then(function (L) {
        if (!alive || my !== token) return;
        if (cur) { cur.stop(); cur.el.remove(); }
        cur = Writing(L, { rgb: INKS[CUR.ink][2] }); stageW.appendChild(cur.el); cur.play(pace());
      }).catch(function () {});
      lessonFor(CUR).then(function (L) {
        if (!alive || my !== token) return;
        curL = L; if (paperS) paperS.textContent = handPaper(needL());
        /* a word too long for the sheet is cut to what one line of it holds */
        if (L.word !== CUR.word && !wdMsg.textContent) wdMsg.textContent = 'Shortened to “' + L.word + '” to fit one line of the sheet.';
        if (waiting) { waiting = false; status.textContent = ''; preview(); }
      }).catch(function () { if (alive && my === token && waiting) { waiting = false; status.textContent = 'The lesson could not be made. Try another word.'; } });
    }
    var head = el('div', { class: 'start-head' }, [title(sub.name, 32)]), status = el('span', { class: 'hint', 'aria-live': 'polite' });
    var gNeed = el('div', { class: 'needs' }), gTint = el('div', { class: 'tints' }), paperS = null, kitKey = '';
    /* what is needed, as far as it can be told before the lesson is made: how long the word comes out is added when it is */
    function needL() { return { kind: 'hand', hand: CUR.hand, wayId: CUR.way, tool: way() ? 'mono' : CUR.tool, tid: CUR.time, ink: CUR.ink, word: CUR.word, ww: curL ? curL.ww : 0 }; }
    function needs() {
      var L = needL(), key = [L.wayId, L.tool, L.tid, L.tool === 'broad' ? L.ink : ''].join('|');
      if (key === kitKey && paperS) { paperS.textContent = handPaper(L); return; }
      kitKey = key; paperS = el('small', { text: handPaper(L) });
      gNeed.textContent = ''; gNeed.appendChild(el('h3', { text: 'What you need' }));
      gNeed.appendChild(el('ul', { class: 'need-list' }, handKit(L).map(function (it) { return el('li', null, [toolPic(it[0], it[1]), el('span', null, [el('b', { text: it[2] }), el('small', { text: it[3] })])]); }).concat([el('li', null, [el('span', { class: 'swatch', style: 'background-image:url(' + K.paperURL(PAPERS[SET.paper].rgb) + ')' }), el('span', null, [el('b', { text: 'Paper' }), paperS])])])));
    }
    /* the word: any word of small letters */
    var input = el('input', { class: 'ask-in', type: 'text', id: 'wd', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: '24', enterkeyhint: 'done' }), inWrap = el('span', { class: 'ask-wrap' }, [input]), wdMsg = el('p', { class: 'hint wd-msg', 'aria-live': 'polite' });
    input.value = CUR.word;
    /* tidy: the field is set to the word as it will be written, which is done when the field is left, not at every key */
    function setWord(tidy) {
      var raw = input.value, w2 = cleanWord(raw);
      if (!w2) { if (tidy) { input.value = CUR.word; wdMsg.textContent = raw.trim() ? 'Use the letters a to z.' : ''; } return; }
      if (tidy) { wdMsg.textContent = w2 !== raw.trim() ? 'Small letters and spaces only, 16 at most.' : ''; input.value = w2; }
      if (w2 === CUR.word) return;
      if (!tidy) wdMsg.textContent = '';
      CUR.word = w2; changed();
    }
    input.addEventListener('input', function () { clearTimeout(typeT); typeT = setTimeout(function () { if (alive) setWord(false); }, 520); });
    input.addEventListener('change', function () { clearTimeout(typeT); setWord(true); });
    var wdForm = el('form', { class: 'wd', onsubmit: function (e) { e.preventDefault(); clearTimeout(typeT); setWord(true); input.blur(); } }, [el('label', { for: 'wd', class: 'pk-l', text: 'Which word?' }), inWrap, wdMsg]);
    K.box(inWrap, { under: true, twice: true, tool: '2B', press: 0.7 });

    /* The choices, each a drop-down that shows this very word: as each thing to practice looks at it, in each hand, written
       with each tool, and as the sheet each length of lesson fills. */
    function short() { var w2 = CUR.word.split(' ')[0]; return w2.length > 8 ? w2.slice(0, 8) : w2; }
    function inkOf(tool) { return tool === 'broad' ? INKS[CUR.ink][1] : null; }
    var TW = phone ? 264 : 400;
    function wayPicOf(k) { return handPicOf(isWay(k) ? { emblem: { way: k, word: short(), w: 264, max: 9.8, seed: 5 }, tw: TW, th: Math.round(TW / 1.9) } : { word: { hand: CUR.hand, word: short(), tool: 'broad', ink: INKS[CUR.ink][1], w: 264, max: 9.8, seed: 5 }, tw: TW, th: Math.round(TW / 1.9) }); }
    function kindPicOf(k) { var t = toolFor(k, CUR.tool); return handPicOf({ word: { hand: k, word: short(), tool: t, ink: inkOf(t), w: 264, max: 9.8, seed: 5 }, tw: TW, th: Math.round(TW / 1.9) }); }
    /* a wide screen shows each of these 200 px across, so they are made 400 across, two device pixels to one as everything else here is;
       a phone shows them half as wide and keeps the smaller ones */
    function toolPicOf(k) { return handPicOf({ word: { hand: CUR.hand, word: short(), tool: k, ink: inkOf(k), w: 264, max: 9.8, seed: 5 }, tw: TW, th: Math.round(TW / 1.6) }); }
    function timePicOf(k) { return handPicOf({ sheet: handOpts(handPick({ way: CUR.way, hand: CUR.hand, time: k, tool: CUR.tool, word: CUR.word, ink: CUR.ink })), tw: phone ? 200 : 400, th: phone ? 322 : 800, top: true }); }
    /* a hand shown small in its control: three of its letters */
    function kindThumb(k) { var c = el('canvas', { class: 'pk-kind', width: '1', height: '1', 'aria-hidden': 'true' }); paintSketch(c, handPicOf({ word: { hand: k, word: 'abc', tool: 'broad', ink: null, w: 180, max: 44 / HAND.HANDS[k].x, pad: 0.6, lines: false, seed: 5 }, tw: 180, th: 100 })); return c; }
    var pkWay = Picker({ id: 'pick-way', label: 'What will you practice?', value: CUR.way, cols: 2, list: true, ar: 1.9, lazy: true,
      options: Object.keys(WAYS).map(function (k) { return { key: k, name: WAYS[k][0], hint: WAYS[k][1] }; }),
      thumb: function (k) { return K.icon(WICON[k], 34); },
      paint: function (k, c) { paintSketch(c, wayPicOf(k)); },
      onpick: function (k) { CUR.way = k; mode(); changed(); } });
    var pkKind = Picker({ id: 'pick-kind', label: 'Which hand?', value: CUR.hand, cols: 2, list: true, ar: 1.9, lazy: true,
      options: Object.keys(KINDS).map(function (k) { return { key: k, name: KINDS[k][0], hint: KINDS[k][1] }; }),
      thumb: kindThumb,
      paint: function (k, c) { paintSketch(c, kindPicOf(k)); },
      onpick: function (k) { CUR.hand = k; CUR.tool = toolFor(k, CUR.tool); pkTool.set(CUR.tool); pkTool.rebuild(); changed(); } });
    var pkTool = Picker({ id: 'pick-tool', label: 'What will you write with?', value: CUR.tool, cols: 3, ar: 1.6, lazy: true, hide: function (k) { return toolFor(CUR.hand, k) !== k; },
      options: Object.keys(HTOOLS).map(function (k) { return { key: k, name: HTOOLS[k][0], hint: HTOOLS[k][1], under: function () { var t = handKind(k, CUR.ink); return toolPic(t[0], t[1], 104); } }; }),
      thumb: function (k) { var t = handKind(k, CUR.ink); return toolPic(t[0], t[1], 150); },
      paint: function (k, c) { paintSketch(c, toolPicOf(k)); },
      onpick: function (k) { CUR.tool = k; changed(); } });
    var tOpts = Object.keys(HTIMES).map(function (k) { return { key: k, name: HMIN[k] + ' minutes', num: String(HMIN[k]), unit: 'minutes', hint: '' }; });
    var pkT = Picker({ id: 'pick-time', label: 'How long do you have?', value: CUR.time, cols: 3, ar: phone ? 0.62 : 0.5, lazy: true, options: tOpts,
      thumb: function (k) { return clockPic(HMIN[k], 34); },
      paint: function (k, c) { paintSketch(c, timePicOf(k)); },
      onpick: function (k) { CUR.time = k; changed(); } });
    /* Calligraphy asks which hand and which tool; everyday handwriting asks neither, and a length of lesson means something
       else in it. Seen to whenever the choice moves from one to the other. */
    var md = null;
    function mode() {
      var w = way(); if (w === md) return; md = w;
      pkKind.close(); pkTool.close(); pkKind.el.hidden = w; pkTool.el.hidden = w;
      tOpts.forEach(function (x) { x.hint = HTIMES[x.key][w ? 2 : 1]; }); pkT.rebuild();
    }
    /* a broad pen comes in two inks: asked only for that */
    var tk = null;
    function tint() {
      var on = !way() && CUR.tool === 'broad', bs; if (on === tk) return; tk = on; gTint.textContent = ''; gTint.hidden = !on; if (!on) return;
      bs = Object.keys(INKS).map(function (k) {
        var b = chip(INKS[k][0], patch(INKS[k][2], true, 44, 30), k === CUR.ink, function () { if (CUR.ink === k) return; CUR.ink = k; bs.forEach(function (x) { x.mark(x === b, true); }); pkTool.rebuild(); changed(); });
        return b;
      });
      gTint.appendChild(el('h3', { id: 'tint-l', text: 'Which ink?' })); gTint.appendChild(radios('tint-l', bs));
    }
    function changed() { keepSes(); tint(); redraw(); needs(); pkWay.refresh(); pkKind.refresh(); pkTool.refresh(); pkT.refresh(); warmSoon(); }
    var startB = btn('Start', { primary: true, after: 'next', on: function () { clearTimeout(typeT); setWord(true); if (curL) preview(); else { waiting = true; status.textContent = 'Ruling the lines'; } } });
    var goRow = el('div', { class: 'start-go' }, [startB, status]);
    if (wide) { side.appendChild(head); side.appendChild(goRow); } else wrap.insertBefore(el('div', { class: 'start-top' }, [head, goRow]), wrap.firstChild);
    side.appendChild(wdForm); side.appendChild(el('div', { class: 'pickers' }, [pkWay.el, pkKind.el, pkTool.el, pkT.el])); side.appendChild(gTint); side.appendChild(gNeed);
    mode(); pkT.refresh(); tint(); redraw(); needs();
    /* the small pictures are asked for once the page is up, and again once a change has settled, so they are there when a
       drop-down is opened and none is drawn while a word is still being typed */
    function warmSoon() {
      clearTimeout(warmS);
      warmS = setTimeout(function () {
        if (!alive) return;
        Object.keys(WAYS).forEach(function (k) { wayPicOf(k).catch(function () {}); });
        if (!way()) { Object.keys(KINDS).forEach(function (k) { kindPicOf(k).catch(function () {}); }); Object.keys(HTOOLS).forEach(function (k) { if (toolFor(CUR.hand, k) === k) toolPicOf(k).catch(function () {}); }); }
        Object.keys(HTIMES).forEach(function (k) { timePicOf(k).catch(function () {}); });
      }, 900);
    }
    warmSoon();

    /* the whole sheet, once, in a few seconds: every line and letter going down in the order it is written, with no instrument in the way */
    function preview() {
      var L = curL, w = Math.floor(Math.min(cw - 16, 440, (window.innerHeight - 250) * L.w / L.h)), sh = Sheet(L, w, { bare: true }), prog = Progress(L), capS = el('b'), cap = el('p', { class: 'pv-cap', 'aria-live': 'off' }, [capS]), done = false, t = 0;
      pkWay.close(); pkKind.close(); pkTool.close(); pkT.close(); wrap.hidden = true; crumb.hidden = true; if (cur) cur.stop();
      root.appendChild(el('div', { class: 'pv' }, [prog, el('div', { class: 'pv-split' }, [sh.el]), cap, el('div', { class: 'row center' }, [btn('Skip to step one', { after: 'next', on: end })])]));
      pvSheet = sh; sh.paint(0); prog.set(0, true);
      /* every stage gets its share of the time whatever it holds, so the bar moves at an even pace from the first line to the last */
      var SHARE = { paper: 0.14, measure: 0.1, plan: 0.14, sketch: 0.3, fill: 0.2, polish: 0.12 }, cnt = {}, span = Math.min(3400, 1500 + L.steps.length * 110);
      L.steps.forEach(function (s) { if (s.b > s.a) cnt[s.stage] = (cnt[s.stage] || 0) + 1; });
      function end() {
        if (done) return; done = true; clearTimeout(t); sh.stop();
        LAST.hway = CUR.way; LAST.htime = CUR.time; LAST.word = CUR.word; if (!way()) { LAST.hhand = CUR.hand; LAST.htool = CUR.tool; }
        save('da.last', LAST); CUR.page = 0; keepSes(); go('draw');
      }
      function fin() { if (!alive || done) return; capS.textContent = 'Now you.'; prog.set(L.pages.length - 1, true); t = setTimeout(end, K.reduce ? 1200 : 1000); }
      t = setTimeout(function () {
        if (!alive || done) return;
        if (K.reduce) { sh.paint(L.steps.length, fin); return; }
        sh.runAll(span / SET.speed, function (st) { return SHARE[st.stage] / (cnt[st.stage] || 1); }, function (i) { prog.set(i + 1, true); capS.textContent = L.stages[STAGE[L.steps[i].stage]][1]; }, fin);
      }, 420);
    }
    return function () { alive = false; token++; clearTimeout(warmS); clearTimeout(typeT); pkWay.close(); pkKind.close(); pkTool.close(); pkT.close(); if (cur) cur.stop(); if (pvSheet) pvSheet.stop(); };
  }

  /* a simple modal */
  function dialog(heading, kids, cls) {
    var back = el('div', { class: 'dlg-back' }), box = el('div', { class: 'dlg' + (cls ? ' ' + cls : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': heading }), last = document.activeElement;
    function close() { back.remove(); document.removeEventListener('keydown', key); if (last && last.focus) last.focus(); }
    function key(e) { if (e.key === 'Escape') close(); }
    box.appendChild(el('div', { class: 'dlg-head' }, [el('h2', { text: heading }), btn('', { icon: 'close', small: true, aria: 'Close', on: close })]));
    kids.forEach(function (k) { if (k) box.appendChild(k); });
    back.appendChild(box); back.addEventListener('pointerdown', function (e) { if (e.target === back) close(); }); document.addEventListener('keydown', key);
    document.body.appendChild(back); K.box(box, { tool: '2B', press: 0.7, twice: true });
    var f = box.querySelector('button'); if (f) f.focus();
    return { el: box, close: close };
  }

  /* ---------- a backup ----------
     Without an account the work is in this browser alone. A backup is one file with all of it, photos included: it can be sent to
     another device and opened there. Opening one only ever adds; nothing that is here is replaced by something older. */
  function dataURL(b) { return new Promise(function (res, rej) { var f = new FileReader(); f.onload = function () { res(f.result); }; f.onerror = rej; f.readAsDataURL(b); }); }
  function blobOf(u) {
    var m = typeof u === 'string' && u.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/), s, a, i; if (!m) return null;
    try { s = atob(m[2]); } catch (e) { return null; }
    a = new Uint8Array(s.length); for (i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    return new Blob([a], { type: m[1] });
  }
  /* put together photo by photo, so a long booklet is never held as one string */
  function makeBackup() {
    var ses = load('da.ses', null), ids = [], parts, n = 0, lost = 0, p = Promise.resolve(); if (ses && !ses.at) ses.at = 1;
    BOOK.forEach(function (e) { ids.push(e.id, e.id + 'r'); }); if (ses && ses.own) ids.push(ses.own.img, ses.own.cut);
    parts = ['{"app":"draw-anything","v":1,"book":' + JSON.stringify(BOOK) + ',"ses":' + JSON.stringify(ses) + ',"set":' + JSON.stringify(SET) + ',"files":{'];
    ids.filter(Boolean).forEach(function (id) { p = p.then(function () { return getBlob(id); }).then(function (b) { if (!b) { if (!/r$/.test(id)) lost++; return null; } return dataURL(b).then(function (u) { parts.push((n++ ? ',' : '') + JSON.stringify(id) + ':' + JSON.stringify(u)); }); }); });
    return p.then(function () { parts.push('}}'); return new File(parts, 'draw-anything-' + new Date().toISOString().slice(0, 10) + '.json', { type: 'application/json' }); }).then(function (f) { return { file: f, lost: lost }; });
  }
  function saveBackup() {
    var msg = el('p', { class: 'sgn-msg', role: 'status', text: 'Putting your work in one file' }), row = el('div', { class: 'row' });
    dialog('Save a backup', [el('p', { text: 'Keep this file somewhere safe, or send it to your other device and open it there from My drawings.' }), row, msg]);
    makeBackup().then(function (made) {
      var f = made.file, share = coarse && navigator.canShare && navigator.canShare({ files: [f] });
      msg.textContent = made.lost ? 'Some photos are no longer on this device, so they are not in this backup.' : '';
      /* the file is handed over on a press of its own: a phone only allows that straight after a touch */
      row.appendChild(btn('Save the file', { primary: true, on: function () {
        if (share) { navigator.share({ files: [f] }).then(function () { msg.textContent = 'The backup was saved.'; }, function (e) { if (!e || e.name !== 'AbortError') give(); }); return; }
        give();
      } }));
      function give() { var u = URL.createObjectURL(f), a = el('a', { href: u, download: f.name, class: 'vh' }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000); msg.textContent = 'The backup was saved.'; }
    }).catch(function () { msg.textContent = 'The backup could not be made. Try once more.'; });
  }
  /* resolves to how many drawings were added, and whether a lesson was; rejects when the file is not a backup */
  function readBackup(f) {
    return f.text().then(function (t) {
      var v = JSON.parse(t), files = v && v.files, have = {}, added = 0, full = false, p = Promise.resolve();
      if (!v || v.app !== 'draw-anything' || !Array.isArray(v.book) || !files || typeof files !== 'object') throw new Error('shape');
      function put(id) { var b = own(files, id) ? blobOf(files[id]) : null; return b ? putBlob(id, b).then(function (ok) { if (!ok) full = true; return ok; }) : Promise.resolve(false); }
      BOOK.forEach(function (e) { have[e.id] = e; });
      v.book.forEach(function (x) {
        var e = okEntry(x && String(x.id), x); if (!e) return;
        if (have[e.id]) { if (!have[e.id].note) have[e.id].note = e.note; return; }
        have[e.id] = e;
        p = p.then(function () { return put(e.id); }).then(function (ok) { if (!ok) return null; added++; BOOK.push(e); return e.sub ? null : put(e.id + 'r'); });
      });
      return p.then(function () {
        BOOK.sort(function (x, y) { return x.id < y.id ? 1 : x.id > y.id ? -1 : 0; }); save('da.book', BOOK); if (added) holdOn();
        takeSettings(v.set);
        var ses = okSes(v.ses, true), mine = load('da.ses', null), o = ses && ses.own; if (!ses || (mine && (mine.at || 1) >= ses.at)) return false;
        return Promise.all(o ? [put(o.img), o.cut && put(o.cut)] : []).then(function () { return takePlace(ses); });
      }).then(function (place) { return { n: added, place: place && load('da.ses', {}).page > 0, full: full }; });
    });
  }
  function openBackup() {
    var i = el('input', { type: 'file', id: 'file-backup', class: 'vh', onchange: function () {
      var f = i.files && i.files[0]; i.remove(); if (!f) return;
      readBackup(f).then(function (r) {
        render();
        dialog('Open a backup', [el('p', { role: 'status', text: r.full ? 'This device has no room for all of it. Free some space, then open the backup again.' : r.n ? (r.n === 1 ? '1 drawing was added.' : r.n + ' drawings were added.') : r.place ? 'Your lesson is here.' : 'Everything in this backup is already here.' }),
          r.place ? el('div', { class: 'row' }, [resumeLine(false)]) : null]);
        var c = document.querySelector('.dlg .carry .btn'); if (c) c.addEventListener('click', function () { document.querySelector('.dlg-head .btn').click(); });
      }).catch(function () { dialog('Open a backup', [el('p', { role: 'status', text: 'That file is not a backup from this app.' })]); });
    } });
    document.body.appendChild(i); i.click();
  }
  /* Safari clears what a page keeps when it is not opened for about a week; an app on the Home Screen is left alone. That app has
     a store of its own, so work already done in Safari has to be carried over in a backup. */
  function homeTip() {
    if (ACC || navigator.standalone !== false || load('da.tip', 0)) return null;
    var some = BOOK.length || (load('da.ses', {}) || {}).page > 0;
    var tip = el('div', { class: 'tip' }, [
      el('p', null, [el('b', { text: 'Keep your work safe on this device.' }), ' ', el('span', { text: 'Press Share in Safari, then Add to Home Screen, and always open the app from there.' })]),
      some ? el('p', { text: 'Work you have already done does not move by itself. Save a backup first, then open it in the new app.' }) : null,
      el('div', { class: 'row' }, [some ? btn('Save a backup', { small: true, icon: 'paper', on: saveBackup }) : null, btn('I have done it', { small: true, on: function () { save('da.tip', 1); tip.remove(); } })])
    ]);
    return tip;
  }

  /* ---------- the account ---------- */
  var SIGN_ERR = {
    'auth/invalid-phone-number': 'That phone number does not look right.', 'auth/missing-phone-number': 'That phone number does not look right.',
    'auth/invalid-verification-code': 'That code is not right. Check the message and try again.', 'auth/missing-verification-code': 'That code is not right. Check the message and try again.',
    'auth/code-expired': 'That code is too old. Ask for a new one.', 'auth/session-expired': 'That code is too old. Ask for a new one.',
    'auth/too-many-requests': 'Too many tries. Wait a while, then try again.', 'auth/quota-exceeded': 'No more messages can be sent today. Try again tomorrow.',
    'auth/network-request-failed': 'There is no connection. Check the internet and try again.', 'auth/user-disabled': 'This account has been closed.'
  };
  /* the project itself is not ready: nothing the person types will help */
  ['operation-not-allowed', 'billing-not-enabled', 'unauthorized-domain', 'invalid-app-credential', 'configuration-not-found', 'invalid-api-key', 'api-key-not-valid.-please-pass-a-valid-api-key.'].forEach(function (k) { SIGN_ERR['auth/' + k] = 'Messages cannot be sent from this app yet. Tell the person who runs it.'; });
  function signErr(e) { return SIGN_ERR[e && e.code] || (navigator.onLine === false ? SIGN_ERR['auth/network-request-failed'] : 'That did not work. Try once more.'); }
  function account() { if (OWNER) yourAccount(); else signIn(); }

  function signIn() {
    var body = el('div', { class: 'sgn' }), dlg = dialog('Sign in', [body]), home = (window.DA_CONFIG && window.DA_CONFIG.country) || 'KH', country = home, typed = '', tick = 0;
    /* a form of one field: go(value, say) returns a promise while it works, and the button waits for it */
    function field(input, wrap) { K.box(wrap, { under: true, twice: true, tool: '2B', press: 0.7 }); input.addEventListener('input', function () { input.removeAttribute('aria-invalid'); }); return wrap; }
    function working(b, msg, text, on) { b.disabled = on; body.setAttribute('aria-busy', String(on)); msg.textContent = text || ''; }
    function send(number, msg, b, then) {
      var holder = el('div'); body.appendChild(holder); working(b, msg, 'Sending the code', true);
      return ACC.watch(whoIs).then(function () { return ACC.sendCode(number, holder); }).then(function (check) { holder.remove(); if (body.isConnected) then(check); }, function (e) { holder.remove(); working(b, msg, signErr(e), false); });
    }
    function askNumber() {
      var sel = el('select', { id: 'sgn-c', autocomplete: 'tel-country-code', 'aria-label': 'Country' }, ACC.COUNTRIES.map(function (c) { return el('option', { value: c[0], text: '+' + c[1] + ' ' + c[2] }); }));
      var inp = el('input', { class: 'ask-in', id: 'sgn-n', type: 'tel', inputmode: 'tel', autocomplete: 'tel-national', placeholder: '012 345 678', 'aria-describedby': 'sgn-m' }), msg = el('p', { class: 'sgn-msg', id: 'sgn-m', role: 'status' }), b = btn('Send the code', { primary: true, after: 'next' });
      sel.value = country; inp.value = typed; b.type = 'submit';
      body.textContent = '';
      body.appendChild(el('form', { class: 'sgn-f', novalidate: true, onsubmit: function (ev) {
        ev.preventDefault(); if (b.disabled) return; country = sel.value; typed = inp.value;
        var code = ACC.COUNTRIES.filter(function (c) { return c[0] === country; })[0][1], number = ACC.phone(typed, code);
        if (!number) { inp.setAttribute('aria-invalid', 'true'); msg.textContent = SIGN_ERR['auth/invalid-phone-number']; inp.focus(); return; }
        send(number, msg, b, function (check) { askCode(number, check); });
      } }, [
        el('p', { text: 'Sign in with your phone number to keep your drawings and carry on with them on any phone, iPad or computer.' }),
        el('label', { for: 'sgn-n', text: 'Your phone number' }), el('div', { class: 'sgn-row' }, [field(sel, el('span', { class: 'sgn-c' }, [sel])), field(inp, el('span', { class: 'sgn-n' }, [inp]))]),
        msg, el('div', { class: 'row' }, [b]),
        el('p', { class: 'hint', text: 'A message with a code is sent to this number. Google sends it and keeps the number to prevent abuse. Your drawings, photos and notes are saved in your account.' })
      ]));
      inp.focus();
    }
    function askCode(number, check) {
      var inp = el('input', { class: 'ask-in sgn-code', id: 'sgn-k', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', 'aria-describedby': 'sgn-m' }), msg = el('p', { class: 'sgn-msg', id: 'sgn-m', role: 'status' }), b = btn('Sign in', { primary: true }), left = 30;
      b.type = 'submit';
      var more = btn('Send it again', { small: true, on: function () { send(number, msg, more, function (c) { check = c; inp.value = ''; msg.textContent = 'A new code was sent.'; body.setAttribute('aria-busy', 'false'); wait(); inp.focus(); }); } }), moreT = more.querySelector('span');
      function wait() { left = 30; more.disabled = true; clearInterval(tick); tick = setInterval(function () { left--; if (!more.isConnected) { clearInterval(tick); return; } if (left > 0) { moreT.textContent = 'Send it again in ' + left; return; } clearInterval(tick); moreT.textContent = 'Send it again'; more.disabled = false; }, 1000); }
      var form = el('form', { class: 'sgn-f', novalidate: true, onsubmit: function (ev) {
        ev.preventDefault(); if (b.disabled) return; var k = ACC.digits(inp.value).replace(/\D/g, '');
        if (k.length !== 6) { inp.setAttribute('aria-invalid', 'true'); msg.textContent = 'The code has six digits.'; inp.focus(); return; }
        working(b, msg, 'Checking the code', true);
        /* once it is right, whoIs opens the page again as this person */
        check(k).then(function () { msg.textContent = 'You are signed in.'; }, function (e) { working(b, msg, signErr(e), false); inp.setAttribute('aria-invalid', 'true'); inp.select(); });
      } }, [
        el('p', null, [el('span', { text: 'Type the six digits sent to' }), ' ', el('b', { class: 'sgn-to', text: number })]),
        el('label', { for: 'sgn-k', text: 'The code' }), field(inp, el('span', { class: 'sgn-n' }, [inp])), msg,
        el('div', { class: 'row' }, [b, more, btn('Change the number', { small: true, on: askNumber })])
      ]);
      inp.addEventListener('input', function () { if (ACC.digits(inp.value).replace(/\D/g, '').length === 6) form.requestSubmit ? form.requestSubmit() : b.click(); });
      body.textContent = ''; body.appendChild(form); wait(); inp.focus();
    }
    askNumber(); return dlg;
  }

  function allSent() {
    var sent = load('da.sent', {}), ses = load('da.ses', null);
    return !!cloud && !GONE.length && !BOOK.some(function (e) { return !e.shot || e.pend; }) && !(ses && ses.at && sent.ses !== ses.at) && !(SET.at && sent.set !== SET.at);
  }
  /* takes this person's work off this device. Only done when the account holds all of it. */
  function wipe() {
    var ids = [], ses = load('da.ses', null); BOOK.forEach(function (e) { ids.push(e.id, e.id + 'r'); }); if (ses && ses.own) ids.push(ses.own.img, ses.own.img + 'm');
    ['da.book', 'da.gone', 'da.ses', 'da.last', 'da.set', 'da.sent', 'da.asked'].forEach(function (k) { drop(k); });
    return Promise.all(ids.map(delBlob));
  }
  function yourAccount() {
    var u = ACC.user(), msg = el('p', { class: 'sgn-msg', role: 'status' }), sure = false;
    var out = btn('Sign out', { on: function () {
      out.disabled = true; msg.textContent = 'Saving your work first';
      (sure ? Promise.resolve() : Promise.race([sync().then(flushState), new Promise(function (res) { setTimeout(res, 12000); })])).then(function () {
        if (!sure && !allSent()) { sure = true; out.disabled = false; out.querySelector('span').textContent = 'Sign out anyway'; msg.textContent = 'Some work is not in your account yet. It stays on this device, and is copied when you sign in here again.'; return null; }
        /* what is wiped here is in the account, so nothing is lost if the sign-out itself then fails */
        return (allSent() ? wipe() : Promise.resolve()).then(ACC.signOut);
      }).catch(function () { out.disabled = false; msg.textContent = SIGN_ERR['auth/network-request-failed']; });
    } });

    dialog('Your account', [u && u.phone ? el('p', null, [el('span', { text: 'Signed in with' }), ' ', el('b', { class: 'sgn-to', text: u.phone })]) : null, el('p', { text: bookState() }), el('div', { class: 'row' }, [out, btn('My drawings', { icon: 'book', on: function () { document.querySelector('.dlg-head .btn').click(); go('book'); } })]), msg]);
  }
  /* Work done on this device before signing in belongs to nobody yet. On a shared iPad it may be someone else's, so it is asked about. */
  function offerGuest() {
    if (!OWNER) return;
    var book = load('da.book', [], ''), ses = load('da.ses', null, ''), going = ses && ses.page > 0, sig = book.length + ':' + (ses ? ses.at || ses.id : '');
    if ((!book.length && !going) || load('da.asked', '') === sig) return;
    var dlg = dialog('Is this your work?', [
      el('p', { text: 'There is work on this device that was done before you signed in. Add it to your account if it is yours.' }),
      el('p', { class: 'hint', text: [book.length ? (book.length === 1 ? '1 drawing' : book.length + ' drawings') : '', going ? '1 lesson in progress' : ''].filter(Boolean).join(', ') }),
      el('div', { class: 'row' }, [btn('Add it to my account', { primary: true, on: function () {
        var have = {}, mine = load('da.ses', null); BOOK.forEach(function (e) { have[e.id] = 1; });
        book.forEach(function (e) { if (have[e.id]) return; ['shot', 'ref', 'as', 'ar', 'pend'].forEach(function (k) { delete e[k]; }); BOOK.push(e); });
        BOOK.sort(function (x, y) { return x.id < y.id ? 1 : x.id > y.id ? -1 : 0; }); save('da.book', BOOK);
        if (going && (ses.at || 1) > ((mine && mine.at) || 0)) { ses.at = ses.at || 1; save('da.ses', ses); }
        ['da.book', 'da.gone', 'da.ses'].forEach(function (k) { drop(k, ''); });
        dlg.close(); loadOwn(load('da.ses', null)).then(function () { if (document.body.getAttribute('data-screen') !== 'draw') render(); synced = 0; sync().then(afterSync); });
      } }), btn('It is not mine', { on: function () { save('da.asked', sig); dlg.close(); } })])
    ]);
  }

  /* ---------- draw ---------- */
  var sampleP = null;
  function sampler() { if (sampleP) return sampleP; if (!(window.claude && window.claude.use)) return Promise.resolve(null); try { return (sampleP = Promise.resolve(window.claude.use('sample')).catch(function () { return null; })); } catch (e) { return Promise.resolve(null); } }
  function upper1(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  /* ---------- asking Claude where the subject is ---------- */
  /* a grid for a photo, eight cells along its longer side, each cell named by a letter for its column and a number for its row */
  function gridOf(iw, ih) { var L = Math.max(iw, ih); return { cols: Math.max(3, Math.round(8 * iw / L)), rows: Math.max(3, Math.round(8 * ih / L)) }; }
  function cellName(c, r) { return 'ABCDEFGHIJKL'.charAt(c) + (r + 1); }
  /* the photo with the grid ruled over it and every cell named in its corner */
  function gridBlob(im, g) {
    var iw = im.naturalWidth, ih = im.naturalHeight, k = Math.min(1, 1024 / Math.max(iw, ih)), c = document.createElement('canvas'), x, y, cw, ch, fs, t, tw;
    c.width = Math.round(iw * k); c.height = Math.round(ih * k); cw = c.width / g.cols; ch = c.height / g.rows; fs = Math.max(11, Math.round(Math.min(cw, ch) * 0.2));
    var cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height); cx.drawImage(im, 0, 0, c.width, c.height);
    function rule(color, wd) { cx.strokeStyle = color; cx.lineWidth = wd; cx.beginPath(); for (x = 1; x < g.cols; x++) { cx.moveTo(Math.round(x * cw) + 0.5, 0); cx.lineTo(Math.round(x * cw) + 0.5, c.height); } for (y = 1; y < g.rows; y++) { cx.moveTo(0, Math.round(y * ch) + 0.5); cx.lineTo(c.width, Math.round(y * ch) + 0.5); } cx.stroke(); }
    rule('rgba(0, 0, 0, .55)', 3); rule('rgba(255, 255, 255, .95)', 1);
    cx.font = '700 ' + fs + 'px "Libre Franklin", Arial, sans-serif'; cx.textBaseline = 'top';
    for (y = 0; y < g.rows; y++) for (x = 0; x < g.cols; x++) { t = cellName(x, y); tw = cx.measureText(t).width; cx.fillStyle = 'rgba(0, 0, 0, .72)'; cx.fillRect(Math.round(x * cw) + 2, Math.round(y * ch) + 2, tw + 6, fs + 5); cx.fillStyle = '#fff'; cx.fillText(t, Math.round(x * cw) + 5, Math.round(y * ch) + 4); }
    return new Promise(function (res) { try { c.toBlob(function (b) { res(b); }, 'image/jpeg', 0.88); } catch (e) { res(null); } });
  }
  function gridPrompt(g) {
    return 'Someone wants to learn to draw from the photo in image 1. Image 2 is the same photo under a grid of ' + g.cols + ' columns (A to ' + 'ABCDEFGHIJKL'.charAt(g.cols - 1) + ', left to right) and ' + g.rows + ' rows (1 to ' + g.rows + ', top to bottom). Each cell has its name in its top left corner: ' + cellName(0, 0) + ' is the top left cell and ' + cellName(g.cols - 1, g.rows - 1) + ' the bottom right.\n' +
      'First decide what the one main subject of the photo is: the person, animal, plant or thing the photo is of, together with what it wears or holds. The ground, floor, table, wall, sky, cast shadows and whatever stands behind it are not part of it.\n' +
      'Then go through the grid one cell at a time and sort the cells. "all": cells the subject fills completely, edge to edge, with no background showing. "some": cells that hold part of the subject and part of something else. Leave out every cell that holds none of the subject. When you are unsure between "all" and "some", choose "some".\n' +
      'If the photo has no single main subject (a landscape, a street, a crowd, a pattern), reply with empty lists.\n' +
      'Reply with JSON only, in this shape: {"subject": "what it is, in a few plain words, starting with a, an or the", "noun": "one or two plain lowercase words for it, such as dog, teapot or old man", "face": true if it is mainly a face or a head, of a person or an animal, and false otherwise, "all": ["B2", "B3"], "some": ["A2", "C4"]}';
  }
  /* Claude's answer as marks for the subject finder: 1 a cell that is all subject, 0 some of each, 2 none. Anything not in the shape asked for is
     turned away (null); an answer with no cells in it means no single subject ('none'). */
  function marksOf(v, g) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    var all = Array.isArray(v.all) ? v.all : v.all == null ? [] : null, some = Array.isArray(v.some) ? v.some : v.some == null ? [] : null, out = [], i, n = g.cols * g.rows, hit = 0, full = 0;
    if (!all || !some || all.length > n || some.length > n) return null;
    for (i = 0; i < n; i++) out.push(2);
    function put(list, val) { for (var j = 0; j < list.length; j++) { var m = typeof list[j] === 'string' ? /^\s*([A-La-l])\s*([0-9]{1,2})\s*$/.exec(list[j]) : null; if (!m) continue; var c = m[1].toUpperCase().charCodeAt(0) - 65, r = parseInt(m[2], 10) - 1; if (c < 0 || c >= g.cols || r < 0 || r >= g.rows) continue; out[r * g.cols + c] = val; } }
    put(all, 1); put(some, 0);
    for (i = 0; i < n; i++) { if (out[i] !== 2) hit++; if (out[i] === 1) full++; }
    if (!hit || full === n) return 'none';
    return { cols: g.cols, rows: g.rows, v: out };
  }
  /* the short name Claude gave the subject, when it is one to three plain words; otherwise nothing */
  function nounOf(v) {
    var t = v && typeof v.noun === 'string' ? v.noun.toLowerCase().replace(/[^a-z '-]/g, ' ').replace(/\s+/g, ' ').trim() : '';
    return t && t.length <= 24 && t.split(' ').length <= 3 && /^[a-z]/.test(t) ? t : '';
  }
  /* the photo with all but the subject of a reading faded back to the paper; with no reading, the photo as it is */
  function veiled(cv, im, r) {
    var c = cv.getContext('2d'), W = cv.width, H = cv.height, rgb = PAPERS[SET.paper].rgb, v, id, d, i, n, g;
    c.clearRect(0, 0, W, H); c.drawImage(im, 0, 0, W, H); if (!r) return;
    v = document.createElement('canvas'); v.width = r.w; v.height = r.h; n = r.w * r.h; id = v.getContext('2d').createImageData(r.w, r.h); d = id.data;
    for (i = 0; i < n; i++) { d[i * 4] = rgb[0]; d[i * 4 + 1] = rgb[1]; d[i * 4 + 2] = rgb[2]; d[i * 4 + 3] = (255 - r.mask[i]) * 0.9; }
    v.getContext('2d').putImageData(id, 0, 0); g = r.rg; c.fillStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.9)';
    var x0 = Math.round(g[0] * W), y0 = Math.round(g[1] * H), x1 = Math.round(g[2] * W), y1 = Math.round(g[3] * H);
    c.fillRect(0, 0, W, y0); c.fillRect(0, y1, W, H - y1); c.fillRect(0, y0, x0, y1 - y0); c.fillRect(x1, y0, W - x1, y1 - y0);
    c.imageSmoothingQuality = 'high'; c.drawImage(v, x0, y0, x1 - x0, y1 - y0);
  }
  /* Say what in a photo of one's own is to be drawn. The photo is read two ways (what stands out most; everything set apart from the background)
     and each reading is shown as a small picture to choose by eye, beside the whole photo. A line drawn round the subject gives new readings, and
     so does Claude when asked. done() is called once a choice has been put to use. first: the photo has only just arrived. */
  function chooseSubject(sub, done, first) {
    var im = sub.full, iw = im.naturalWidth, ih = im.naturalHeight, list = [], cur = null, auto = [], job = 0, pts = null, drawing = false, dpr = Math.min(2, window.devicePixelRatio || 1);
    var small = window.innerWidth < 560, bw = Math.round(Math.min(736, window.innerWidth - 60, window.innerHeight * (small ? 0.42 : 0.52) * iw / ih)), bh = Math.round(bw * ih / iw);
    var box = el('div', { class: 'sbj', style: 'width:' + bw + 'px;height:' + bh + 'px' }), cv = el('canvas', { role: 'img', 'aria-label': 'Your photo, with what will be drawn left clear' }), ink = el('canvas', { class: 'sbj-ink', 'aria-hidden': 'true' }), say = el('p', { class: 'sbj-say', role: 'status', text: 'Reading your photo' }), row = el('div', { class: 'sbj-row', role: 'radiogroup', 'aria-label': 'Readings of your photo' }), ask = el('span', { class: 'sbj-ask' });
    cv.width = ink.width = Math.round(bw * dpr); cv.height = ink.height = Math.round(bh * dpr); box.appendChild(cv); box.appendChild(ink); veiled(cv, im, null);
    function line(shut) {
      var c = ink.getContext('2d'), i; c.clearRect(0, 0, ink.width, ink.height); if (!pts || pts.length < 2) return;
      c.lineJoin = c.lineCap = 'round'; c.beginPath(); c.moveTo(pts[0][0] * ink.width, pts[0][1] * ink.height); for (i = 1; i < pts.length; i++) c.lineTo(pts[i][0] * ink.width, pts[i][1] * ink.height); if (shut) c.closePath();
      c.strokeStyle = 'rgba(236, 240, 244, .92)'; c.lineWidth = 5.5 * dpr; c.stroke(); c.strokeStyle = 'rgb(28, 32, 40)'; c.lineWidth = 2.2 * dpr; c.stroke();
    }
    function select(o) { cur = o; veiled(cv, im, o.whole ? null : o.r); list.forEach(function (x) { var on = x === o; x.tile.setAttribute('aria-checked', on ? 'true' : 'false'); x.tile.tabIndex = on ? 0 : -1; K.box(x.tile, on ? { tool: '4B', press: 0.95, twice: true, still: true } : { tool: '2B', press: 0.5, still: true, hover: true }); }); useB.disabled = false; }
    /* the readings there are to choose from, each as a small picture; the first is taken unless told otherwise */
    function offer(items, pickIt) {
      var th = small ? 58 : 78, tw = Math.round(th * iw / ih); list = items; row.textContent = '';
      items.forEach(function (o, i) {
        var c = el('canvas', { 'aria-hidden': 'true' }); c.width = Math.round(tw * dpr); c.height = Math.round(th * dpr); c.style.width = tw + 'px'; c.style.height = th + 'px'; veiled(c, im, o.whole ? null : o.r);
        o.tile = el('button', { class: 'sbj-tile', type: 'button', role: 'radio', 'aria-label': o.whole ? 'The whole photo' : o.by === 'line' ? 'Inside your line, reading ' + (i + 1) : o.by === 'guide' ? 'What Claude found' : 'The subject, reading ' + (i + 1), onclick: function () { select(o); } }, [c, o.whole ? el('span', { text: 'Whole photo' }) : null]);
        row.appendChild(o.tile);
      });
      select(pickIt || items[0]);
    }
    function withAuto(fresh) { return fresh.concat(auto).concat([{ whole: true }]); }
    function at(e) { var b = box.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)), Math.max(0, Math.min(1, (e.clientY - b.top) / b.height))]; }
    /* A line has been drawn. It is read twice. First by how far inside it the subject begins: next to nothing under a traced outline, some way
       in under a quick ring. Then as the outline itself, all the way round. Where the two differ both are offered. */
    function traced() {
      var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; }), my = ++job, loop = pts, step = Math.ceil(pts.length / 160);
      if (pts.length < 8 || Math.max.apply(null, xs) - Math.min.apply(null, xs) < 0.05 || Math.max.apply(null, ys) - Math.min.apply(null, ys) < 0.05) { pts = null; line(); say.textContent = 'Draw the line all the way round it.'; return; }
      if (step > 1) loop = pts.filter(function (p, i) { return i % step === 0; });
      line(true); say.textContent = 'Looking inside your line';
      Promise.all([loopJob(sub, loop, {}), loopJob(sub, loop, { gap: false })]).then(function (rs) {
        if (my !== job || !box.isConnected) return;
        var A = rs[0], B = rs[1], fresh = [];
        if (A.kind === 'subject') fresh.push({ r: A, by: 'line' });
        if (B.kind === 'subject' && (A.kind !== 'subject' || alike(A, B) < 0.85)) fresh.push({ r: B, by: 'line' });
        if (!fresh.length) { say.textContent = 'Nothing could be made out inside that line. Draw it closer to the edge of the thing.'; return; }
        say.textContent = ''; offer(withAuto(fresh));
      }).catch(function () { if (my === job && box.isConnected) say.textContent = 'That line could not be read. Try once more.'; });
    }
    box.addEventListener('pointerdown', function (e) { if (e.button) return; e.preventDefault(); try { box.setPointerCapture(e.pointerId); } catch (x) {} drawing = true; pts = [at(e)]; job++; });
    box.addEventListener('pointermove', function (e) { if (!drawing) return; var p = at(e), q = pts[pts.length - 1]; if (Math.hypot((p[0] - q[0]) * bw, (p[1] - q[1]) * bh) >= 3) { pts.push(p); line(false); } });
    function up() { if (!drawing) return; drawing = false; traced(); }
    box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
    row.addEventListener('keydown', function (e) { var i = list.indexOf(cur), d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0; if (i < 0 || !d) return; e.preventDefault(); i = (i + d + list.length) % list.length; select(list[i]); list[i].tile.focus(); });
    var useB = btn('Use this', { primary: true, on: function () {
      if (!cur) return; useB.disabled = true; say.textContent = 'One moment';
      var pick = cur;
      useReading(sub, pick.whole ? null : pick.r, pick.by).then(function () {
        /* what Claude called it names the lesson, unless the person named it; any other choice goes back to the name it came with */
        var nn = pick.by === 'guide' && !sub.given ? pick.noun : '';
        sub.noun = nn || sub.noun0; sub.name = nn ? upper1(nn) : sub.name0; sub.face = pick.by === 'guide' && !!pick.face;
        if (sub.found) { sub.found.noun = pick.noun || ''; sub.found.face = !!pick.face; }
        dlg.close(); done();
      }, function () { useB.disabled = false; say.textContent = 'That could not be used. Try once more.'; });
    } });
    useB.disabled = true;
    var dlg = dialog('Choose the subject', [el('p', { class: 'hint', text: 'Pick the picture that shows what you want to draw, or draw a line round it.' }), box, row, say, el('div', { class: 'row' }, [useB, ask])], 'dlg-sbj');
    /* the two readings made without help */
    Promise.all([cutJob(sub, {}), cutJob(sub, { read: 'closed' })]).then(function (rs) {
      if (!box.isConnected) return;
      var A = rs[0], B = rs[1], f = sub.found || {}, kept = [], items, pickIt = null;
      if (A.kind === 'subject') auto.push({ r: A, by: 'auto' });
      if (B.kind === 'subject' && (A.kind !== 'subject' || alike(A, B) < 0.8)) auto.push({ r: B, by: 'auto' });
      /* a choice made before with a line or with Claude's help is still on offer */
      if (!first && f.kind === 'subject' && f.by !== 'auto') kept.push({ r: f.r, by: f.by, noun: f.noun || '', face: !!f.face });
      items = withAuto(kept);
      if (!first) { if (f.kind === 'whole') pickIt = items[items.length - 1]; else if (f.kind === 'subject' && f.by === 'auto') auto.forEach(function (o) { if (!pickIt || alike(o.r, f.r) > alike(pickIt.r, f.r)) pickIt = o; }); }
      say.textContent = ''; offer(items, pickIt);
    }).catch(function () { if (!box.isConnected) return; say.textContent = ''; offer([{ whole: true }]); });
    /* Claude can see what the photo is of, which no measuring of color can. It is shown the photo under a coarse grid and sorts the cells;
       the cutting out is then done here as before. The photo is sent only when this is pressed. */
    sampler().then(function (sample) {
      if (!sample || !box.isConnected) return;
      var b = btn('Ask Claude to find it', { icon: 'eye', on: function () {
        var my = ++job, g = gridOf(iw, ih); b.disabled = true; pts = null; line(); say.textContent = 'Claude is looking at your photo';
        Promise.all([toBlob(im, 900), gridBlob(im, g)]).then(function (bl) {
          if (!bl[0] || !bl[1]) throw new Error('photo');
          return sample.json(gridPrompt(g), { images: [bl[0], bl[1]], modelTier: 'default' });
        }).then(function (v) {
          var mk = marksOf(v, g); if (!mk) throw new Error('shape');
          if (mk === 'none') { if (my === job && box.isConnected) { say.textContent = 'Claude sees no single subject in this photo.'; b.disabled = false; } return null; }
          return marksJob(sub, mk).then(function (r) {
            if (my !== job || !box.isConnected) return;
            b.disabled = false; var nm = typeof v.subject === 'string' ? v.subject.replace(/[^A-Za-z0-9 ,'-]/g, '').trim().slice(0, 60) : '';
            if (nm && !/^(a|an|the|some|two|three|four|several|many)\b/i.test(nm)) nm = 'the ' + nm;
            if (r.kind !== 'subject') { say.textContent = (nm ? 'Claude found ' + nm + ', which fills the photo.' : 'What Claude found fills the photo.') + ' The whole photo is the subject.'; select(list[list.length - 1]); return; }
            say.textContent = nm ? 'Claude found ' + nm + '.' : ''; offer(withAuto([{ r: r, by: 'guide', noun: nounOf(v), face: v.face === true }]));
          });
        }).catch(function (e) { if (my !== job || !box.isConnected) return; var off = e && e.code === 'not_granted'; say.textContent = (off ? 'Claude is not available here.' : 'Claude could not find it just now.') + ' Draw a line round it instead.'; b.disabled = off; });
      } });
      ask.appendChild(b);
    });
  }
  /* the page of a step known by its name, nearest to where it was; the number itself when the lesson has no such step */
  function pageAt(L, pid, page) { var best = -1; if (page > 0 && pid) L.pages.forEach(function (p, i) { if (p.id === pid && (best < 0 || Math.abs(i - page) < Math.abs(best - page))) best = i; }); return best > 0 ? best : page; }
  /* the phone lies beside the paper while they draw: its screen stays on for as long as a lesson is open */
  var awake = null, wantAwake = false;
  function stayAwake(on) {
    wantAwake = on;
    if (!on) { if (awake) { awake.release().catch(function () {}); awake = null; } return; }
    if (!navigator.wakeLock || awake || document.hidden) return;
    navigator.wakeLock.request('screen').then(function (l) { if (!wantAwake) { l.release().catch(function () {}); return; } awake = l; l.addEventListener('release', function () { if (awake === l) awake = null; }); }).catch(function () {});
  }
  ROUTES.draw = function (root) {
    var sub = CUR.sub, hw = isHand(sub), alive = true, L = null, sheet = null, ref = null, prog = null, flip = false, grid = false, big = false, squintB = null, rz = 0, lastW = root.clientWidth, warmT = 0, warmed = false, aheadT = 0;
    var whole = false, wholeB = null, fresh = true, figW = 320, figH = 220;
    var card = el('div', { class: 'step' }), body = el('div', { class: 'step-b' }), stage = el('div', { class: 'stage' }), backB, replayB, nextB, nav;
    root.appendChild(el('p', { class: 'loading', text: hw ? 'Ruling the lines' : 'Sharpening pencils' }));
    lessonFor(CUR).then(function (l) {
      if (!alive) return; L = l; CUR.page = pageAt(L, CUR.pid, Math.min(CUR.page || 0, L.pages.length - 1)); stayAwake(true); build(); show(CUR.page, false);
      /* the small pictures of every step are made once the page is up, so the sheet of steps opens with them in place */
      warmT = setTimeout(function () { if (alive && prog) { warmed = true; prog.warm(); } }, 700);
    }).catch(function () { if (!alive) return; root.textContent = ''; root.appendChild(el('p', { class: 'loading', text: hw ? 'The lesson could not be made. Go back and try another word.' : 'That photo could not be read. Go back and pick another.' })); });
    /* the three buttons under a step stay where they are from one step to the next */
    backB = btn('Back', { icon: 'back', on: function () { if (CUR.page > 0) show(CUR.page - 1, false); } });
    replayB = btn('Replay', { icon: 'replay', on: function () { show(CUR.page, true); } });
    nextB = btn('Next', { primary: true, after: 'next', on: function () { if (L && CUR.page < L.pages.length - 1) show(CUR.page + 1, true); } });
    nav = el('div', { class: 'step-nav' }, [backB, replayB, nextB]); card.appendChild(body);
    /* beside the paper the buttons belong to the step; under it they stay at the foot of the screen, always in reach */
    function dock(wide) { nav.className = 'step-nav' + (wide ? '' : ' dock'); (wide ? card : root).appendChild(nav); }
    /* A lesson in writing has no photo. The paper has the page to itself, seen through a window that follows the pen, and
       the step is beside it with a figure of what to write. */
    function buildHand() {
      var cw = root.clientWidth, vh = window.innerHeight, wide = cw >= 940, w = Math.floor(Math.min(620, wide ? cw - 360 - 36 : cw)), winH = Math.round(wide ? P.clamp(vh - 250, 320, 760) : P.clamp(vh * 0.44, 250, 460));
      prog = Progress(L, function (i, quiet) { show(i, !quiet); }); sheet = Sheet(L, w, { winH: winH }); ref = null; squintB = null; fresh = true;
      wholeB = sheet.win ? toggle('Whole sheet', 'paper', whole, function (on) { whole = on; sheet.whole(on); }) : null;
      var cam = btn(coarse ? 'Open camera' : 'Check my writing', { icon: 'camera', small: true, on: check });
      stage.className = 'stage writes' + (wide ? ' wide' : ''); stage.textContent = '';
      stage.appendChild(el('div', { class: 'panels' }, [el('figure', { class: 'panel' }, [sheet.el, el('figcaption', null, [wholeB || el('span'), cam])])]));
      stage.appendChild(card);
      root.appendChild(prog); root.appendChild(stage); dock(wide);
      figW = Math.round(P.clamp((body.clientWidth || 320), 220, 470));
      if (warmed) prog.warm();
    }
    function figFor(pg) { return figOf(L, pg.id, figW, 300); }
    /* the figure of a step: there at once when it was worked out ahead, else its place is kept until it is */
    function figBox(pg) {
      var p = figFor(pg), box = el('div', { class: 'fig-w' });
      function fill(f) { if (!f) { box.remove(); return; } figH = f.h; box.style.minHeight = f.h + 'px'; K.defer(function () { if (!box.isConnected) return; var e = figEl(f, figAlt(L, pg)); box.appendChild(e); requestAnimationFrame(function () { e.classList.add('on'); }); }, true); }
      if (p.ready) fill(p.now); else { box.style.minHeight = figH + 'px'; p.then(function (f) { if (alive && box.isConnected) fill(f); }); }
      return box;
    }
    function build() {
      if (prog) prog.close();
      root.textContent = '';
      if (hw) { buildHand(); return; }
      var cw = root.clientWidth, vh = window.innerHeight, wide = cw >= 900, stack = !wide && big, colW = wide ? Math.min(560, (cw - (cw < 1040 ? 290 : 340) - 52) / 2) : stack ? cw : (cw - 12) / 2, maxH = stack ? Math.max(260, vh - 130) : Math.max(230, vh - (wide ? 250 : 310)), w = Math.floor(Math.min(colW, maxH * L.w / L.h));
      prog = Progress(L, function (i, quiet) { show(i, !quiet); }); sheet = Sheet(L, w); ref = Ref(L, w);
      squintB = toggle('Squint', 'squint', false, function (on) { ref.squint = on ? true : null; ref.apply(); });
      var togs = [squintB, toggle('Grid', 'grid', grid, function (on) { grid = on; lay(); }), toggle('Flip', 'flip', flip, function (on) { flip = on; lay(); })];
      if (!wide) togs.push(toggle('Bigger', 'plus', big, function (on) { big = on; build(); show(CUR.page, false); }));
      var tools = el('div', { class: 'ref-tools' }, togs), cam = btn(coarse ? 'Open camera' : 'Check my drawing', { icon: 'camera', small: true, on: check });
      var gl = [0, 1].map(function () { var c = K.cv(w, sheet.h), p = new K.Pen(3), i; for (i = 1; i < 4; i++) { p.line(w * i / 4, 0, w * i / 4, sheet.h, i === 2 ? 'white' : 'HB', { press: i === 2 ? 0.7 : 0.6, over: 0 }); p.line(0, sheet.h * i / 4, w, sheet.h * i / 4, i === 2 ? 'white' : 'HB', { press: i === 2 ? 0.7 : 0.6, over: 0 }); } K.lay(K.cx(c), p.out, 1, 1); c.className = 'gridl'; c.hidden = true; return c; });
      ref.el.appendChild(gl[0]); sheet.el.insertBefore(gl[1], sheet.el.querySelector('.sheet-h'));
      function lay() { gl[0].hidden = gl[1].hidden = !grid; ref.el.classList.toggle('flipped', flip); sheet.el.classList.toggle('flipped', flip); }
      lay();
      var panels = [el('figure', { class: 'panel' }, [ref.el, el('figcaption', null, [el('span', { text: 'The photo' }), wide ? tools : null])]), el('figure', { class: 'panel' }, [sheet.el, el('figcaption', null, [el('span', { text: 'Your paper' }), wide ? cam : null])])];
      if (SET.hand === 'left') panels.reverse();
      stage.className = 'stage' + (wide ? ' wide' : ''); stage.textContent = ''; stage.appendChild(el('div', { class: 'panels' + (stack ? ' stack' : '') }, panels));
      /* on a phone what to do comes straight after the paper, and the ways of looking at the photo after that */
      var bar2 = wide ? null : el('div', { class: 'bar2' }, [tools, cam]), first = cw < 700;
      if (bar2 && !first) stage.appendChild(bar2);
      stage.appendChild(card);
      if (bar2 && first) stage.appendChild(bar2);
      root.appendChild(prog); root.appendChild(stage); dock(wide);
      if (warmed) prog.warm();
    }
    function toggle(label, ic, on, fn) {
      var b = el('button', { class: 'tog', type: 'button', title: label, onclick: function () { on = !on; paint(true); fn(on); } }, [K.icon(ic, 20), el('span', { text: label })]);
      function paint(fresh) { b.setAttribute('aria-pressed', String(!!on)); K.box(b, on ? { tool: '4B', press: 0.8, fill: 'tone', gap: 4, fresh: !!fresh } : { tool: 'HB', press: 0.5, hover: true }); }
      b.off = function () { if (on) { on = false; paint(); } };
      paint(); return b;
    }
    /* how long a step takes to watch: a few plan lines are quick, a pass of shading is thousands of strokes */
    function dur(st) { if (K.reduce) return 0; var n = st.n || 0; return (st.erase != null ? 2300 : st.ms || (st.path ? PLAN.fillMs(n) : st.role === 'guide' ? Math.min(5200, 1900 + n * 120) : st.role === 'line' ? Math.min(8200, 2400 + n * 26) : PLAN.fillMs(n))) / SET.speed; }
    function show(i, animate) {
      if (!L) return; CUR.page = i; CUR.pid = L.pages[i].id; keepSes();
      var pg = L.pages[i], tx = pageText(L, pg), n = 0, mn = pg.i != null ? L.mins[pg.i] : 0, last = i === L.pages.length - 1;
      prog.set(i, !animate); if (ref) { ref.squint = null; ref.step(pg); }
      if (squintB) squintB.off();
      if (hw && sheet.win) {
        /* the window goes to the rows this step works in; at the end it steps back to show the whole sheet */
        sheet.look(pg.i != null ? L.steps[pg.i].view : pg.id === 'finish' ? L.steps[L.steps.length - 1].view : null, fresh);
        sheet.whole(whole || pg.id === 'finish', fresh); if (wholeB) wholeB.style.visibility = pg.id === 'finish' ? 'hidden' : ''; fresh = false;
      }
      if (pg.id === 'grab') { sheet.paint(0); sheet.rest(kitOf(L)); }
      else if (pg.id === 'finish') sheet.paint(L.steps.length);
      else if (animate) sheet.play(pg.i, dur(L.steps[pg.i]));
      else sheet.paint(pg.i + 1);
      /* what the step says comes in a line at a time */
      body.textContent = ''; body.classList.remove('rise');
      function put(e) { e.style.setProperty('--i', n++); body.appendChild(e); }
      /* the title: a swatch of tone with the words left out of it */
      put(K.box(el('h2', { class: 'step-t', text: tx.title }), { cut: true, fill: 'swatch', frame: false, tone: 'dark', rag: 7, pad: 22 }));
      if (hw && figHas(L, pg)) put(figBox(pg));
      tx.body.forEach(function (p) { put(el('p', { text: p })); });
      if (tx.own) put(el('p', { class: 'own' }, [K.icon('fork', 22), el('span', { text: tx.own })]));
      if (tx.use) put(el('div', { class: 'use' }, [toolPic(tx.use.kind, tx.use.rgb, 120), el('span', { class: 'use-n' }, [el('b', { text: upper1(tx.use.name) }), tx.press ? el('small', { text: tx.press }) : null]), mn ? el('span', { class: 'use-t' }, [K.icon('clock', 18), el('small', { text: mn < 0.75 ? 'under a minute' : 'about ' + Math.max(1, Math.round(mn)) + ' min' })]) : null]));
      if (pg.id === 'finish') put(finish());
      if (!K.reduce) { void body.offsetWidth; body.classList.add('rise'); }
      backB.hidden = i === 0; replayB.hidden = pg.i == null; nextB.hidden = last;
      nextB.querySelector('span').textContent = nextLabel(i);
      nav.hidden = i === 0 && last;
      K.box(card, { tool: '2B', press: 0.74, twice: true, drop: true });
      /* While this step is being drawn on paper there is time to spare: the lettering of the next one is worked out in it,
         once this step has finished playing, so that Next has nothing to wait for. */
      clearTimeout(aheadT);
      if (!last) aheadT = setTimeout(function () { K.idle(function () { if (alive && CUR.page === i) { if (hw && figHas(L, L.pages[i + 1])) figFor(L.pages[i + 1]); aheadOf(i + 1, 0); } }); }, (animate && pg.i != null ? dur(L.steps[pg.i]) : 0) + 900);
    }
    function nextLabel(i) { return i === 0 ? 'I have my ' + (hw ? (L.tool === 'broad' ? 'pen' : L.tool === 'twin' ? 'pencils' : 'pencil') : L.medium.inked || L.mid === 'ink' ? 'pen' : L.mid === 'charcoal' ? 'charcoal' : 'pencil') : i === L.pages.length - 2 ? 'Finish' : 'Next'; }
    /* part 0: the title. part 1: the step menu. part 2: the button, where its word changes. Each is set to what it will say,
       measured, and set back at once. */
    function aheadOf(j, part) {
      var from = CUR.page, h, tn, sp, old;
      if (part === 0) {
        h = body.querySelector('h2.step-t'); tn = h && Array.prototype.filter.call(h.childNodes, function (n) { return n.nodeType === 3; })[0];
        if (tn) { old = tn.data; tn.data = pageText(L, L.pages[j]).title; K.ahead(h); tn.data = old; }
      } else if (part === 1) prog.ahead(j);
      else {
        sp = nextB.querySelector('span'); old = sp.textContent;
        if (!nextB.hidden && nextLabel(j) !== old) { sp.textContent = nextLabel(j); K.ahead(nextB); sp.textContent = old; }
        return;
      }
      K.idle(function () { if (alive && CUR.page === from) aheadOf(j, part + 1); });
    }
    /* what a way of practicing leads on to: each builds on the one before */
    var NEXTWAY = { move: 'shapes', shapes: 'size', size: 'spacing', spacing: 'slant', slant: 'joins', joins: 'callig' };
    function finish() {
      var out = el('div', { class: 'finish' }), status = el('p', { class: 'hint', 'aria-live': 'polite' }), nx = hw && isWay(CUR.way) ? NEXTWAY[CUR.way] : null;
      out.appendChild(el('div', { class: 'row' }, [btn(hw ? 'Photograph my writing' : 'Photograph my drawing', { icon: 'camera', primary: true, on: function () { filePick(function (f) { status.textContent = 'Saving'; fileImg(f).then(function (im) { return im ? toBlob(im, 1400) : null; }).then(function (b) { if (!b) { status.textContent = 'That photo could not be read.'; return; } keep(b).then(function () { status.textContent = stored ? 'Saved to My drawings.' : 'Saved for this visit. This browser will not keep it after you close the page.'; topbar('draw'); out.appendChild(el('div', { class: 'row' }, [btn('Open My drawings', { icon: 'book', on: function () { go('book'); } })])); }); }); }, true); } }), !hw ? btn('Draw something else', { on: function () { go('home'); } }) : nx ? btn('Next: ' + WAYS[nx][0], { after: 'next', on: function () { pick(HSUB, { way: nx, word: CUR.word }); } }) : btn('Write it again another way', { icon: 'pencil', on: function () { CUR.page = 0; keepSes(); go('start'); } })]));
      var again = [];
      if (hw) {
        if (CUR.time !== 'full') again.push(btn(CUR.time === 'quick' ? 'Write it again as a 20 minute lesson' : 'Write it again as a 45 minute lesson', { icon: 'replay', on: function () { CUR.time = CUR.time === 'quick' ? 'study' : 'full'; CUR.page = 0; keepSes(); go('start'); } }));
        again.push(btn('Practice something else', { on: function () { go('write'); } }));
        out.appendChild(el('div', { class: 'row' }, again)); out.appendChild(status); return out;
      }
      if (CUR.time !== 'full') again.push(btn(CUR.time === 'quick' ? 'Draw it again as a 15 minute study' : 'Draw it again as a 40 minute drawing', { icon: 'replay', on: function () { CUR.time = CUR.time === 'quick' ? 'study' : 'full'; CUR.page = 0; go('start'); } }));
      again.push(btn('Draw it again another way', { icon: 'pencil', on: function () { CUR.page = 0; go('start'); } }));
      out.appendChild(el('div', { class: 'row' }, again));
      out.appendChild(status); return out;
    }
    function keep(blob) {
      var id = 'd' + Date.now(), e = { id: id, sub: sub.own ? null : sub.id, name: sub.name, medium: hw ? null : CUR.medium, time: CUR.time, date: new Date().toISOString().slice(0, 10) };
      if (hw) { e.word = CUR.word; e.way = own(WAYS, CUR.way) ? CUR.way : 'callig'; if (isWay(e.way)) e.tool = 'mono'; else { e.tool = CUR.tool; e.hand = CUR.hand; } }
      var jobsP = [putBlob(id, blob)]; if (sub.own) jobsP.push(toBlob(sub.img, 700).then(function (b) { return b ? putBlob(id + 'r', b) : false; }));
      return Promise.all(jobsP).then(function () { BOOK.unshift(e); save('da.book', BOOK); cloudUp().then(function () { push(e); }); });
    }
    /* open camera: put your drawing next to what this step should look like */
    function check() {
      var pg = L.pages[CUR.page], tx = pageText(L, pg), mine = el('div', { class: 'chk-mine' }), snap, blob = null, res = el('div', { class: 'chk-res', 'aria-live': 'polite' }), ask = el('div', { class: 'row' });
      /* the picture to compare with shows this step finished, wherever the animation has got to */
      if (pg.id !== 'grab') sheet.paint(pg.id === 'finish' ? L.steps.length : pg.i + 1, null, true);
      snap = sheet.snapshot(hw ? (pg.i != null ? L.steps[pg.i].view : pg.id === 'finish' ? null : L.steps[0].view) : null);
      snap.className = 'chk-snap'; snap.style.width = '100%'; snap.style.height = 'auto';
      function choose(camera) { filePick(function (f) { fileImg(f).then(function (im) { if (!im) return; mine.textContent = ''; im.alt = hw ? 'Your writing' : 'Your drawing'; mine.appendChild(im); toBlob(im, 1100).then(function (b) { blob = b; offer(); }); }); }, camera); }
      mine.appendChild(el('div', { class: 'chk-empty' }, [K.icon('camera', 56), btn('Open camera', { primary: true, on: function () { choose(true); } }), btn('Choose a photo', { small: true, on: function () { choose(false); } })]));
      function offer() {
        sampler().then(function (sample) {
          ask.textContent = ''; if (!sample || !blob) return;
          var b = btn('Ask Claude for a second look', { icon: 'eye', on: function () {
            b.disabled = true; res.textContent = hw ? 'Looking at your writing' : 'Looking at your drawing';
            Promise.all([hw ? null : toBlob(sub.img, 800), new Promise(function (r) { snap.toBlob(r, 'image/jpeg', 0.85); })]).then(function (bl) {
              if (hw) return sample.json(handPrompt(L, pg, tx), { images: [blob, bl[1]].filter(Boolean), modelTier: 'default' });
              var prompt = (window.KM && window.KM.lang === 'km' ? 'Write every word of your reply to the learner in Khmer. ' : '') + 'You are a kind, exact drawing teacher. A beginner is copying a reference photo in stages, on real paper, with ' + howOf(L.mid, L.color).toLowerCase() + '.\nImage 1 is a phone photo of their drawing so far. Image 2 is the reference photo. Image 3 shows roughly what the drawing should look like at the end of this step.\nStage: ' + pg.stage + '. Step: ' + tx.title + '. What the step asks: ' + tx.body.join(' ') + (tx.own && pg.id !== 'grab' ? '\nThis step leaves one thing to the person drawing: ' + tx.own : '') + '\nJudge only what this step asks for. Mistakes are differences in proportion, placement and angle against the reference. Choices belong to the person drawing and are never mistakes: what they left out, where a line is left open, which way the strokes lean, how dark they went, where the darkest dark sits. If image 1 is not a drawing or cannot be read, say so in "fixes".\nReply with JSON only, in this shape: {"praise": "one sentence naming something specific that works", "fixes": ["up to three short, concrete corrections of mistakes, each saying where and by how much"], "yours": "one sentence naming a choice they have made in this drawing and what it does for it, or, if none shows yet, one choice open to them at this step", "next": "one sentence on what to do next"}';
              return sample.json(prompt, { images: [blob, bl[0], bl[1]].filter(Boolean), modelTier: 'default' });
            }).then(function (v) {
              res.textContent = ''; if (!v || typeof v !== 'object') throw new Error('shape');
              if (v.praise) res.appendChild(el('p', null, [el('b', { text: 'What works. ' }), String(v.praise)]));
              var fx = Array.isArray(v.fixes) ? v.fixes.slice(0, 3) : []; if (fx.length) { res.appendChild(el('b', { text: 'To fix' })); res.appendChild(el('ul', null, fx.map(function (s) { return el('li', { text: String(s) }); }))); }
              if (v.yours) res.appendChild(el('p', { class: 'own' }, [K.icon('fork', 22), el('span', null, [el('b', { text: 'Your call. ' }), String(v.yours)])]));
              if (v.next) res.appendChild(el('p', null, [el('b', { text: 'Next. ' }), String(v.next)]));
              b.disabled = false;
            }).catch(function (e) { res.textContent = e && e.code === 'not_granted' ? 'A second look is not available here. The checklist still works.' : 'No second look just now. The checklist still works.'; if (!(e && e.code === 'not_granted')) b.disabled = false; });
          } }); ask.appendChild(b);
        });
      }
      var list = el('ul', { class: 'chk-list' }, tx.checks.map(function (c, j) { var id = 'ck' + j; return el('li', null, [el('input', { type: 'checkbox', id: id }), el('label', { for: id, text: c })]); }));
      dialog(hw ? 'Check your writing' : 'Check your drawing', [el('p', { class: 'hint', text: 'Photograph your paper from straight above, then compare.' }), el('div', { class: 'chk' }, [el('figure', null, [mine, el('figcaption', { text: 'Yours' })]), el('figure', null, [snap, el('figcaption', { text: 'At the end of this step' })])]), tx.checks.length ? el('h3', { text: 'Look for' }) : null, list, ask, res]);
      if (coarse) choose(true);
    }
    /* the arrow keys go a step on or back; with Shift, a whole stage */
    function key(e) {
      if (!L || !prog || e.target.tagName === 'INPUT' || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('.dlg-back') || prog.isOpen()) return;
      var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, j;
      if (!d) return;
      j = e.shiftKey ? prog.hop(d) : CUR.page + d;
      if (j >= 0 && j < L.pages.length && j !== CUR.page) show(j, d > 0 || e.shiftKey);
    }
    function resize() { clearTimeout(rz); rz = setTimeout(function () { if (!alive || !L || Math.abs(root.clientWidth - lastW) < 24) return; lastW = root.clientWidth; build(); show(CUR.page, false); }, 250); }
    document.addEventListener('keydown', key); window.addEventListener('resize', resize);
    return function () { alive = false; stayAwake(false); clearTimeout(warmT); clearTimeout(rz); clearTimeout(aheadT); if (prog) prog.close(); if (sheet) sheet.stop(); document.removeEventListener('keydown', key); window.removeEventListener('resize', resize); };
  };

  /* ---------- my drawings ---------- */
  ROUTES.book = function (root) {
    root.appendChild(title('My drawings', 38)); var urls = [];
    root.appendChild(el('p', { class: 'lede small', text: BOOK.length ? 'Each drawing is kept next to the photo it came from.' : 'Nothing here yet. Finish a drawing, photograph it, and it is kept here next to its photo.' }));
    root.appendChild(el('div', { class: 'resume row' }, [btn('Add a drawing', { icon: 'plus', on: add })].concat(ACC ? [] : [btn('Save a backup', { small: true, icon: 'paper', on: saveBackup }), btn('Open a backup', { small: true, icon: 'upload', on: openBackup })])));
    var live = true, state = el('p', { class: 'hint bk-state', 'aria-live': 'polite', text: bookState() }), slow = 0; root.appendChild(state);
    if (hasCloud() && (!cloudDone || (cloud && Date.now() - synced > 20000))) {
      if (!cloudDone) { state.textContent = 'Looking for drawings saved to your account.'; state.dataset.wait = '1'; }
      slow = setTimeout(function () { if (live) state.textContent = 'Your account could not be reached just now. The drawings kept on this device are shown.'; }, 10000);
      sync().then(function (ch) { clearTimeout(slow); if (!live) return; delete state.dataset.wait; if (ch) afterSync(true); if (state.isConnected) state.textContent = bookState(); });
    }
    function url(b) { var u = URL.createObjectURL(b); urls.push(u); return u; }
    function lost(im, text) { im.replaceWith(el('p', { class: 'hint', text: text })); }
    function nice(d) { if (!d) return null; try { return new Date(d + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return d; } }
    /* log a drawing made away from this page: the photo it came from, and a photo of the drawing */
    function add() {
      var chosen = null, mine = null, mineB = null, picks = [], prev = el('div', { class: 'add-prev' }), status = el('span', { class: 'hint', 'aria-live': 'polite' }), ownNote = el('span', { class: 'hint' }), saveB, dlg;
      function mark(fresh) { picks.forEach(function (b) { var on = b._s === chosen; b.setAttribute('aria-pressed', String(on)); K.box(b, on ? { tool: '4B', press: 0.95, twice: true, fill: 'tone', gap: 4.4, fp: 0.4, fresh: !!fresh } : { tool: 'HB', press: 0.45, hover: true }); }); saveB.disabled = !((chosen || mine) && mineB); }
      SUBJECTS.forEach(function (s) { var b = el('button', { class: 'pick', type: 'button', onclick: function () { chosen = s; mine = null; ownNote.textContent = ''; mark(true); } }, [el('img', { src: s.thumb, alt: '' }), el('span', { text: s.name })]); b._s = s; picks.push(b); });
      function take(camera) { filePick(function (f) { fileImg(f).then(function (im) { if (!im) return; toBlob(im, 1400).then(function (b) { if (!b) return; mineB = b; prev.textContent = ''; im.alt = 'Your drawing'; prev.appendChild(im); mark(); }); }); }, camera); }
      saveB = btn('Save to My drawings', { primary: true, on: function () {
        saveB.disabled = true; status.textContent = 'Saving';
        var id = 'd' + Date.now(), e = { id: id, sub: chosen ? chosen.id : null, name: chosen ? chosen.name : 'Your photo', medium: null, time: null, date: new Date().toISOString().slice(0, 10) }, js = [putBlob(id, mineB)];
        if (mine) js.push(toBlob(mine, 700).then(function (b) { return b ? putBlob(id + 'r', b) : false; }));
        Promise.all(js).then(function () { BOOK.unshift(e); save('da.book', BOOK); dlg.close(); go('book'); cloudUp().then(function () { push(e); }); });
      } });
      dlg = dialog('Add a drawing', [el('h3', { text: 'The photo you drew from' }), el('div', { class: 'pick-row' }, picks), el('div', { class: 'row' }, [btn('Another photo', { icon: 'upload', small: true, on: function () { filePick(function (f) { fileImg(f).then(function (im) { if (!im) return; mine = im; chosen = null; ownNote.textContent = 'Using your own photo.'; mark(); }); }); } }), ownNote]), el('h3', { text: 'Your drawing' }), el('div', { class: 'row' }, [btn('Open camera', { icon: 'camera', on: function () { take(true); } }), btn('Choose a photo', { small: true, on: function () { take(false); } })]), prev, el('div', { class: 'row' }, [saveB, status])]);
      mark();
    }
    var wrapB = el('div', { class: 'book' });
    BOOK.forEach(function (e) {
      var s = e.sub && subject(e.sub), hd = isHand(s), refI = el('img', { alt: 'Reference photo', class: 'bk-ref' }), mineI = el('img', { alt: hd ? 'Your writing' : 'Your drawing of the ' + e.name.toLowerCase(), class: 'bk-mine' });
      /* writing kept before there was more than one kind of it is italic calligraphy */
      var wy = hd && isWay(e.way) ? e.way : 'callig', hn = hd && own(KINDS, e.hand) ? e.hand : 'italic', ht = toolFor(hn, own(HTOOLS, e.tool) ? e.tool : 'broad'), wd = wordOf(e.word), label = hd ? handName(wy, hn) : e.name;
      /* writing has no photo it came from: in its place, the word as the lesson wrote it, or marked up the way that was practiced */
      if (hd) {
        refI = el('canvas', { class: 'bk-ref bk-word', width: '1', height: '1', role: 'img', 'aria-label': wy === 'callig' ? 'The word ' + wd + ' in ' + label.toLowerCase() : label + ' practice, with the word ' + wd });
        paintSketch(refI, handPicOf(wy === 'callig' ? { word: { hand: hn, word: wd, tool: ht, ink: null, w: 500, max: 20, seed: 5 }, tw: 500, th: 336 } : { emblem: { way: wy, word: wd, w: 500, max: 20, seed: 5 }, tw: 500, th: 336 }));
      }
      else if (s) refI.src = s.src; else getBlob(e.id + 'r').then(function (b) { if (b) refI.src = url(b); else if (okId(e.ref)) remoteShot(refI, e.ref, e.id + 'r', url, function () { lost(refI, 'The photo could not be loaded just now.'); }); else lost(refI, 'The photo was not kept.'); });
      getBlob(e.id).then(function (b) { if (b) mineI.src = url(b); else if (okId(e.shot)) remoteShot(mineI, e.shot, e.id, url, function () { lost(mineI, 'This photo could not be loaded just now.'); }); else lost(mineI, 'This photo was not kept by the browser.'); });
      var rm = btn('Remove', { icon: 'trash', small: true, on: function () { if (rm.dataset.sure) { removeEntry(e); go('book'); } else { rm.dataset.sure = '1'; rm.querySelector('span').textContent = 'Remove for good?'; } } });
      var note = el('input', { class: 'bk-note', type: 'text', id: 'note-' + e.id, maxlength: '140', placeholder: 'Add a note', 'aria-label': 'Note for this drawing', onchange: function () { e.note = note.value.slice(0, 140); save('da.book', BOOK); saveNote(e); } }), noteW = el('span', { class: 'bk-note-w' }, [note]); note.value = e.note || '';
      var sp = el('article', { class: 'spread' }, [el('div', { class: 'pg left' }, [el('span', { class: 'tape' }), refI, el('p', { class: 'bk-cap' }, [el('b', { text: label }), el('small', { text: (hd ? [wd, wy === 'callig' ? HTOOLS[ht][0] : null, e.time && own(HTIMES, e.time) ? HTIMES[e.time][0] : null, nice(e.date)] : [e.medium && own(MEDIA, e.medium) ? MEDIA[e.medium] : null, e.time && own(TIMES, e.time) ? TIMES[e.time][0] : null, nice(e.date)]).filter(Boolean).join(', ') })]), noteW, el('div', { class: 'row' }, [s ? btn(hd ? 'Write it again' : 'Draw it again', { icon: 'replay', small: true, on: function () { pick(s, !hd ? null : wy === 'callig' ? { way: wy, hand: hn, tool: ht, word: wd } : { way: wy, word: wd }); } }) : null, rm])]), el('div', { class: 'pg right' }, [el('span', { class: 'tape' }), mineI])]);
      wrapB.appendChild(sp); K.box(sp, { tool: '2B', press: 0.6, twice: true, drop: true }); K.box(noteW, { under: true, tool: 'HB', press: 0.55 });
    });
    if (!BOOK.length) { var empty = el('div', { class: 'spread empty' }, [el('div', { class: 'pg left' }, [K.icon('photo', 70), el('p', { class: 'hint', text: 'The photo' })]), el('div', { class: 'pg right' }, [K.icon('pencil', 70), el('p', { class: 'hint', text: 'Your drawing' })])]); wrapB.appendChild(empty); K.box(empty, { tool: '2B', press: 0.6, twice: true }); }
    root.appendChild(wrapB); root.appendChild(el('p', { class: 'resume' }, [btn(BOOK.length ? 'Draw another' : 'Pick something to draw', { primary: true, after: 'next', on: function () { go('home'); } })]));
    return function () { live = false; clearTimeout(slow); urls.forEach(function (u) { URL.revokeObjectURL(u); }); };
  };

  /* ---------- pencil case ---------- */
  ROUTES['case'] = function (root) {
    root.appendChild(title('Pencil case', 38)); root.appendChild(el('p', { class: 'lede small', text: 'Set these once. Every drawing follows.' }));
    var body = el('div', { class: 'case' }), colorsAt = null; root.appendChild(body);
    function set(k, v) { SET[k] = v; SET.at = Date.now(); save('da.set', SET); sendState(); resetLessons(); }
    function swatch(key) { var p = PAPERS[key], c = K.cv(120, 76), x = K.cx(c), pen = new K.Pen(4); K.fillPaper(x, p.rgb, c.width, c.height); pen.hatch({ x: 10, y: 12, w: 46, h: 52 }, 48, 3, '2B', { press: 0.7 }); pen.hatch({ x: 10, y: 12, w: 46, h: 52 }, -40, 4, 'HB', { press: 0.5 }); if (p.v < 0.86) pen.hatch({ x: 66, y: 12, w: 44, h: 52 }, 48, 3, 'white', { press: 0.8 }); else pen.hatch({ x: 66, y: 12, w: 44, h: 52 }, 48, 4.5, 'HB', { press: 0.35 }); K.lay(x, pen.out, 1, 1); c.className = 'sw'; return c; }
    /* a row of choices for one setting. A press shades the new choice in and leaves the rest of the page as it is. */
    function choose(heading, hint, key, items, cls, after) {
      var bs = items.map(function (it) { var b = option(it[1], it[2], function () { if (SET[key] === it[0]) return; set(key, it[0]); bs.forEach(function (x) { x.mark(x === b, true); }); if (after) after(); }, SET[key] === it[0], it[3]); return b; });
      return group(heading, hint, bs, cls);
    }
    function colors() { var fox = subject('fox'); return choose('Colored pencil', 'The same fox in each pencil.', 'color', Object.keys(COLORS).map(function (k) { return [k, COLORS[k][0], null, tinted('img/fox-color.jpg', 132, Math.round(132 / fox.ar), COLORS[k][1], SET.paper)]; }), 'colors'); }
    body.appendChild(choose('What you have', 'Every drawing opens in a way you can make with it.', 'have', [['any', 'Whatever suits the drawing', 'Each subject opens in its own medium', el('span', { class: 'kit3' }, [toolPic('b4', null, 84), toolPic('pen', INKS.black[2], 84)])], ['pencil', 'Only a pencil', 'Any pencil, and an eraser', toolPic('hb', null, 110)], ['pen', 'Only a pen', 'A ballpoint or a fineliner', toolPic('pen', INKS[SET.ink][2], 110)]], 'have'));
    body.appendChild(choose('Paper', 'On toned paper the lights are drawn in white chalk. On white paper they are left empty.', 'paper', Object.keys(PAPERS).map(function (k) { return [k, PAPERS[k].name, PAPERS[k].v < 0.86 ? 'Toned, with white chalk' : 'White, no chalk', swatch(k)]; }), 'papers', function () { var n = colors(); body.replaceChild(n, colorsAt); colorsAt = n; }));
    body.appendChild(colorsAt = colors());
    body.appendChild(choose('Pen ink', null, 'ink', Object.keys(INKS).map(function (k) { return [k, INKS[k][0], null, patch(INKS[k][2], true, 96, 44)]; }), 'inks'));
    body.appendChild(choose('Plan lines', 'The plan gets erased. A second color keeps it apart from the drawing.', 'guide', Object.keys(GUIDES).map(function (k) { return [k, GUIDES[k].name, k === 'grey' ? 'One pencil for everything' : null, toolPic(k === 'grey' ? 'h2' : 'guide', GUIDES[k].rgb, 96)]; })));
    body.appendChild(choose('Drawing hand', 'Turns the hatching and puts the photo on the other side.', 'hand', [['right', 'Right hand'], ['left', 'Left hand']]));
    body.appendChild(choose('Speed of the demonstration', K.reduce ? 'Your device asks for less motion, so steps appear at once.' : null, 'speed', [[0.6, 'Slow'], [1, 'Normal'], [1.8, 'Fast']]));
    body.appendChild(choose('Pencil on the paper', null, 'tool', [[true, 'Show it'], [false, 'Hide it']]));
  };

  /* the wire binding down the left edge of the page: one turn of the wire through its hole, drawn once and repeated by the page */
  function binding() {
    var W = 50, H = 30, c = document.createElement('canvas'), x = c.getContext('2d'), hx = 30, hy = 16, ex = -8, ey = 9, dx = ex - hx, dy = ey - hy, dl = Math.sqrt(dx * dx + dy * dy), nx = -dy / dl, ny = dx / dl;
    if (ny > 0) { nx = -nx; ny = -ny; }
    c.width = Math.round(W * S); c.height = Math.round(H * S); x.scale(c.width / W, c.height / H); x.lineCap = 'round';
    function at(t, o) { return [hx + dx * t + nx * o, hy + dy * t + ny * o]; }
    function ln(a, b, col, lw) { x.strokeStyle = col; x.lineWidth = lw; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); }
    /* the hole, with the cut edge of the paper lit at its lower right */
    x.fillStyle = 'rgba(232, 238, 244, .46)'; x.beginPath(); x.ellipse(hx + 0.7, hy + 0.8, 5, 3.9, 0, 0, 6.3); x.fill();
    x.fillStyle = '#11151b'; x.beginPath(); x.ellipse(hx, hy, 4.8, 3.7, 0, 0, 6.3); x.fill();
    /* the shadow of the wire: on the paper where the wire goes in, further from it as the wire rises toward the edge */
    x.save(); x.shadowColor = 'rgba(10, 15, 22, .5)'; x.shadowBlur = 3 * S; x.shadowOffsetX = 400 * c.width / W;
    ln([hx - 400, hy + 0.8], [ex - 400 + 3.6, ey + 6.2], '#000', 3); x.restore();
    /* the wire, black coated steel, a little thicker where it is nearer the eye and lit along its upper side */
    var a0 = at(0, 1.55), a1 = at(1, 2.1), b1 = at(1, -2.1), b0 = at(0, -1.55);
    x.fillStyle = '#14181d'; x.beginPath(); x.moveTo(a0[0], a0[1]); x.lineTo(a1[0], a1[1]); x.lineTo(b1[0], b1[1]); x.lineTo(b0[0], b0[1]); x.closePath(); x.fill();
    x.beginPath(); x.arc(hx, hy, 1.55, 0, 6.3); x.fill();
    ln(at(0.12, 0.5), at(1, 0.7), '#39414b', 1.9);
    ln(at(0.22, 0.95), at(0.8, 1.2), 'rgba(182, 194, 207, .78)', 0.7);
    document.documentElement.style.setProperty('--bind', 'url(' + c.toDataURL() + ')');
  }

  /* ---------- go ---------- */
  function boot() {
    main = document.getElementById('main'); bar = document.getElementById('bar');
    window.addEventListener('hashchange', route); render(); offerGuest();
    K.defer(function () { try { binding(); } catch (e) {} });
    /* the two states of a drawn checkbox, made once the page is up */
    K.defer(function () {
      try {
        var c0 = K.cv(26, 26), c1 = K.cv(26, 26), p0 = new K.Pen(21), p1 = new K.Pen(21);
        p0.rect(4, 4, 18, 18, '4B', { press: 0.8, over: 1.5, twice: true }); K.lay(K.cx(c0), p0.out, 1, 1);
        p1.rect(4, 4, 18, 18, '4B', { press: 0.8, over: 1.5, twice: true }); p1.line(7, 13, 11.5, 18.5, '4B', { press: 1, over: 0.4 }); p1.line(11.5, 18.5, 22.5, 3.5, '4B', { press: 1, over: 0.4 }); K.lay(K.cx(c1), p1.out, 1, 1); K.lay(K.cx(c1), p1.out.slice(-2), 1, 1.2);
        document.documentElement.style.setProperty('--cb', 'url(' + c0.toDataURL() + ')'); document.documentElement.style.setProperty('--cbk', 'url(' + c1.toDataURL() + ')');
      } catch (e) {}
    });
    setTimeout(function () { sync().then(afterSync); }, 1200);
    window.addEventListener('online', function () { synced = 0; again(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) { flushState(); return; } again(); if (wantAwake) stayAwake(true); });
    window.addEventListener('pagehide', flushState);
  }
  /* a lesson from their own photo is fetched from where this browser keeps it before the first screen, which may be that lesson */
  Promise.race([loadOwn(load('da.ses', null)), new Promise(function (res) { setTimeout(res, 1500); })]).then(boot, boot);
})();
