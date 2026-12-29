/* pencil.js
   Graphite on toothy paper, laid down in numbers.
   The paper has one fixed height field (its tooth). A stroke is rasterised into a plane of
   floats, one plane per pigment, and every pixel it touches takes pigment according to the
   pressure there: light strokes catch only the peaks of the tooth, heavy strokes fill the
   valleys. The same grain is hit by every stroke, which is what makes shading read as
   pencil instead of noise.
   Nothing here needs a document until a canvas is handed in, so the core also runs in a
   worker and under node. Exposes PENCIL on the global object. */
(function (G) {
  'use strict';
  var DOC = typeof document !== 'undefined' ? document : null;

  /* ---------- small maths ---------- */
  function rng(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function noise1(seed) {
    var r = rng(seed), g = new Float32Array(256), i;
    for (i = 0; i < 256; i++) g[i] = r() * 2 - 1;
    return function (x) {
      var k = Math.floor(x), f = x - k, a = g[k & 255], b = g[(k + 1) & 255], u = f * f * (3 - 2 * f);
      return a + (b - a) * u;
    };
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function sstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

  /* ---------- paper tooth ---------- */
  var SOFT = 0.2, NT = 512, MT = NT - 1, paperCache = {};
  function gaussWrap(src, N, sigma) {
    var R = Math.max(1, Math.ceil(sigma * 2.6)), k = new Float32Array(2 * R + 1), s = 0, i, x, y, j, acc;
    for (i = -R; i <= R; i++) { k[i + R] = Math.exp(-(i * i) / (2 * sigma * sigma)); s += k[i + R]; }
    for (i = 0; i < k.length; i++) k[i] /= s;
    var tmp = new Float32Array(N * N), out = new Float32Array(N * N), m = N - 1;
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      acc = 0; for (j = -R; j <= R; j++) acc += src[y * N + ((x + j) & m)] * k[j + R];
      tmp[y * N + x] = acc;
    }
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      acc = 0; for (j = -R; j <= R; j++) acc += tmp[((y + j) & m) * N + x] * k[j + R];
      out[y * N + x] = acc;
    }
    return out;
  }
  function unit(a) {
    var n = a.length, m = 0, v = 0, i;
    for (i = 0; i < n; i++) m += a[i]; m /= n;
    for (i = 0; i < n; i++) { a[i] -= m; v += a[i] * a[i]; }
    v = Math.sqrt(v / n) || 1;
    for (i = 0; i < n; i++) a[i] /= v;
    return a;
  }
  /* spread the heights evenly from 0 to 1, so "the tooth above t" is always a share 1 - t of the paper */
  function equalize(a) {
    var n = a.length, lo = Infinity, hi = -Infinity, i, B = 4096, h = new Uint32Array(B);
    for (i = 0; i < n; i++) { if (a[i] < lo) lo = a[i]; if (a[i] > hi) hi = a[i]; }
    var sc = (B - 1) / (hi - lo || 1);
    for (i = 0; i < n; i++) h[(a[i] - lo) * sc | 0]++;
    var cdf = new Float32Array(B), c = 0;
    for (i = 0; i < B; i++) { c += h[i]; cdf[i] = c / n; }
    for (i = 0; i < n; i++) a[i] = cdf[(a[i] - lo) * sc | 0];
    return a;
  }
  /* One paper per device scale. scale = device px per CSS px. */
  function paper(scale) {
    var key = Math.round((scale || 1) * 4) / 4;
    if (paperCache[key]) return paperCache[key];
    var N = NT, r = rng(90210), i, n = N * N, x, y;
    var w1 = new Float32Array(n), w2 = new Float32Array(n);
    for (i = 0; i < n; i++) { w1[i] = r(); w2[i] = r(); }
    /* fine tooth, a clumping octave, and a slow drift so tone is never flat */
    var fine = unit(gaussWrap(w1, N, Math.max(0.6, 0.5 * key)));
    var clump = unit(gaussWrap(w2, N, Math.max(1.0, 1.05 * key)));
    var D = 32, dg = new Float32Array(D * D), h = new Float32Array(n), cell = N / D;
    for (i = 0; i < D * D; i++) dg[i] = r() * 2 - 1;
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      var gx = x / cell, gy = y / cell, x0 = gx | 0, y0 = gy | 0, fx = gx - x0, fy = gy - y0, x1 = (x0 + 1) % D, y1 = (y0 + 1) % D;
      fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      var dr = lerp(lerp(dg[y0 * D + x0], dg[y0 * D + x1], fx), lerp(dg[y1 * D + x0], dg[y1 * D + x1], fx), fy);
      i = y * N + x; h[i] = fine[i] * 0.86 + clump[i] * 0.34 + dr * 0.16;
    }
    equalize(h);
    return (paperCache[key] = { N: N, h: h, scale: key });
  }

  /* ---------- tools ----------
     tip: diameter in CSS px at full pressure; thin: fraction of it at zero pressure
     flow: opacity of one pass at full pressure; cov: share of the tooth reached at p=0 and p=1
     film: share laid down regardless of tooth (lets layers build); hard: core of a broad tip
     space: set on broad tips (the side of the lead), which have a soft edge */
  var TOOLS = {
    '2H': { rgb: [40, 41, 46], tip: 1.5, thin: 0.6, flow: 0.8, cov: [0.2, 0.8], film: 0.03, hard: 0.5, gamma: 1.25 },
    'HB': { rgb: [40, 41, 46], tip: 1.9, thin: 0.55, flow: 0.86, cov: [0.26, 0.94], film: 0.04, hard: 0.42, gamma: 1.15 },
    '2B': { rgb: [40, 41, 46], tip: 2.3, thin: 0.5, flow: 0.9, cov: [0.3, 0.98], film: 0.05, hard: 0.36, gamma: 1.05 },
    '4B': { rgb: [40, 41, 46], tip: 2.9, thin: 0.5, flow: 0.93, cov: [0.34, 1], film: 0.06, hard: 0.3, gamma: 1.0 },
    /* a sharp point held lightly, for the fine hatching that goes over the tone */
    'HBf': { rgb: [40, 41, 46], tip: 1.9, thin: 0.55, flow: 0.6, cov: [0.2, 0.94], film: 0.04, hard: 0.42, gamma: 1.1 },
    '2Bf': { rgb: [40, 41, 46], tip: 2.3, thin: 0.5, flow: 0.7, cov: [0.24, 0.98], film: 0.05, hard: 0.36, gamma: 1.05 },
    'charF': { rgb: [22, 22, 25], tip: 2.6, thin: 0.5, flow: 0.7, cov: [0.2, 0.96], film: 0.05, hard: 0.34, gamma: 1.0 },
    /* a slightly blunt point for laying tone: soft-edged, translucent, so tone is built in layers */
    'HBs': { rgb: [40, 41, 46], tip: 3.0, thin: 0.7, flow: 0.56, cov: [0.14, 0.93], film: 0.03, hard: 0.35, gamma: 1.0, space: 0.14 },
    '2Bs': { rgb: [40, 41, 46], tip: 3.3, thin: 0.68, flow: 0.66, cov: [0.18, 0.98], film: 0.04, hard: 0.38, gamma: 1.0, space: 0.14 },
    'charS': { rgb: [22, 22, 25], tip: 4.4, thin: 0.7, flow: 0.62, cov: [0.12, 0.95], film: 0.05, hard: 0.3, gamma: 0.95, space: 0.13 },
    'whiteS': { rgb: [250, 250, 246], tip: 3.4, thin: 0.7, flow: 0.6, cov: [0.12, 0.9], film: 0.04, hard: 0.38, gamma: 1.0, space: 0.14 },
    /* the side of the lead, for tone */
    'side': { rgb: [44, 45, 50], tip: 15, thin: 0.8, flow: 0.24, cov: [0.14, 0.72], film: 0.03, hard: 0.55, gamma: 1.0, space: 0.14 },
    'side4B': { rgb: [26, 27, 32], tip: 18, thin: 0.8, flow: 0.34, cov: [0.18, 0.95], film: 0.05, hard: 0.5, gamma: 1.0, space: 0.14 },
    /* charcoal: broad, dark, dusty */
    'char': { rgb: [20, 20, 23], tip: 4.2, thin: 0.45, flow: 0.9, cov: [0.16, 0.96], film: 0.05, hard: 0.3, gamma: 0.95 },
    'charFine': { rgb: [22, 22, 25], tip: 2.6, thin: 0.5, flow: 0.9, cov: [0.2, 0.96], film: 0.05, hard: 0.34, gamma: 1.0 },
    'charSide': { rgb: [22, 22, 25], tip: 26, thin: 0.8, flow: 0.36, cov: [0.12, 0.92], film: 0.06, hard: 0.5, gamma: 0.95, space: 0.13 },
    /* ink: no tooth, a steady black line */
    'ink': { rgb: [16, 17, 22], tip: 1.35, thin: 0.78, flow: 0.985, cov: [1.2, 1.2], film: 0.0, hard: 0.7, gamma: 0.5, plain: 1 },
    'inkFine': { rgb: [16, 17, 22], tip: 0.95, thin: 0.8, flow: 0.98, cov: [1.2, 1.2], film: 0.0, hard: 0.7, gamma: 0.5, plain: 1 },
    'inkBold': { rgb: [16, 17, 22], tip: 2.3, thin: 0.7, flow: 0.985, cov: [1.2, 1.2], film: 0.0, hard: 0.7, gamma: 0.5, plain: 1 },
    /* chalks for toned paper */
    'white': { rgb: [250, 250, 246], tip: 2.4, thin: 0.6, flow: 0.9, cov: [0.26, 0.95], film: 0.05, hard: 0.4, gamma: 1.1 },
    'whiteSide': { rgb: [250, 250, 246], tip: 15, thin: 0.8, flow: 0.3, cov: [0.14, 0.84], film: 0.04, hard: 0.55, gamma: 1.0, space: 0.14 },
    'sanguine': { rgb: [160, 62, 38], tip: 2.0, thin: 0.55, flow: 0.84, cov: [0.26, 0.93], film: 0.05, hard: 0.42, gamma: 1.1 },
    'sanguineSoft': { rgb: [158, 60, 38], tip: 2.0, thin: 0.6, flow: 0.8, cov: [0.26, 0.9], film: 0.05, hard: 0.45, gamma: 1.1 },
    'sanguineSide': { rgb: [160, 62, 38], tip: 15, thin: 0.8, flow: 0.24, cov: [0.14, 0.76], film: 0.04, hard: 0.55, gamma: 1.0, space: 0.14 },
    /* kept for marks on white sheets */
    'blue': { rgb: [58, 138, 206], tip: 1.6, thin: 0.6, flow: 0.72, cov: [0.3, 0.9], film: 0.05, hard: 0.45, gamma: 1.1 },
    'red': { rgb: [201, 40, 45], tip: 1.8, thin: 0.6, flow: 0.84, cov: [0.3, 0.94], film: 0.05, hard: 0.42, gamma: 1.1 }
  };
  /* a waxy coloured pencil of any colour */
  function colored(rgb, side) {
    return side === 'soft' ? { rgb: rgb, tip: 3.1, thin: 0.7, flow: 0.58, cov: [0.16, 0.95], film: 0.05, hard: 0.36, gamma: 1.0, space: 0.14 }
      : side ? { rgb: rgb, tip: 13, thin: 0.8, flow: 0.26, cov: [0.16, 0.86], film: 0.05, hard: 0.55, gamma: 1.0, space: 0.14 }
      : { rgb: rgb, tip: 2.1, thin: 0.55, flow: 0.84, cov: [0.3, 0.96], film: 0.06, hard: 0.42, gamma: 1.1 };
  }
  var WK = 0.38;   /* a pointed tool's line is this share of its tip across, either side of the middle */
  var toolId = 0, toolCache = {};
  function prep(o) {
    var i, p, r = new Float32Array(257), a = new Float32Array(257), th = new Float32Array(257);
    for (i = 0; i <= 256; i++) {
      p = i / 256;
      r[i] = o.tip * lerp(o.thin, 1, p) * (o.space ? 0.5 : WK);
      a[i] = clamp(o.flow * Math.pow(p, o.gamma), 0, 0.985);
      th[i] = 1 - lerp(o.cov[0], o.cov[1], p);
    }
    o._id = ++toolId; o._r = r; o._a = a; o._th = th; o._soft = o.space ? Math.max(0.05, 1 - o.hard) : 0;
    o._key = o.rgb[0] + ',' + o.rgb[1] + ',' + o.rgb[2];
    return o;
  }
  function tool(t) {
    var o, k;
    if (!t) o = TOOLS.HB;
    else if (typeof t === 'string') o = TOOLS[t] || TOOLS.HB;
    else if (t._id) return t;
    else {
      var key = JSON.stringify(t);
      o = toolCache[key];
      if (!o) {
        var base = TOOLS[t.base || 'HB']; o = {};
        for (k in base) if (k.charAt(0) !== '_') o[k] = base[k];
        for (k in t) if (k !== 'base') o[k] = t[k];
        toolCache[key] = o;
      }
    }
    return o._id ? o : prep(o);
  }

  /* ---------- a layer: one plane of floats per pigment ---------- */
  var TB = 5, TS = 1 << TB;   /* what has changed is kept as tiles this many px square, so a frame of scattered strokes redraws little */
  function Layer(w, h) { this.w = w; this.h = h; this.inks = []; this.map = {}; this.tw = (w + TS - 1) >> TB; this.th = (h + TS - 1) >> TB; this.tile = new Uint8Array(this.tw * this.th); this.x1 = -1; this.clean(); }
  Layer.prototype.clean = function () { if (this.x1 >= 0) this.tile.fill(0); this.x0 = this.w; this.y0 = this.h; this.x1 = -1; this.y1 = -1; };
  /* note a changed box of px, inclusive and already inside the layer */
  Layer.prototype.touch = function (x0, y0, x1, y1) {
    var T = this.tile, tw = this.tw, a = x0 >> TB, b = x1 >> TB, c = y0 >> TB, d = y1 >> TB, x, y;
    for (y = c; y <= d; y++) for (x = a; x <= b; x++) T[y * tw + x] = 1;
    if (x0 < this.x0) this.x0 = x0; if (y0 < this.y0) this.y0 = y0; if (x1 > this.x1) this.x1 = x1; if (y1 > this.y1) this.y1 = y1;
  };
  Layer.prototype.ink = function (rgb, key) {
    var k = this.map[key]; if (k) return k;
    k = this.map[key] = { rgb: rgb, a: new Float32Array(this.w * this.h), lum: rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11 };
    this.inks.push(k); this.inks.sort(function (p, q) { return p.lum - q.lum; });   /* light pigments sit on top */
    return k;
  };
  /* straight RGBA for a rectangle, written into out (w * h * 4). hh: the paper, used to dither the faintest tones */
  Layer.prototype.rgba = function (x0, y0, w, h, out, hh) {
    var W = this.w, inks = this.inks, n = inks.length, x, y, i, o = 0, k, al, pr, pg, pb, pa, q, d;
    if (!n) { out.fill(0); return out; }
    if (n === 1) {
      var A = inks[0].a, r = inks[0].rgb[0], g = inks[0].rgb[1], b = inks[0].rgb[2];
      for (y = y0; y < y0 + h; y++) for (x = x0, i = y * W + x0; x < x0 + w; x++, i++, o += 4) {
        al = A[i];
        if (al > 0) { d = hh ? hh[((y & MT) << 9) | (x & MT)] : 0.5; out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = (al * 255 + d) | 0; }
        else out[o + 3] = 0;
      }
      return out;
    }
    for (y = y0; y < y0 + h; y++) for (x = x0, i = y * W + x0; x < x0 + w; x++, i++, o += 4) {
      pr = pg = pb = pa = 0;
      for (k = 0; k < n; k++) { al = inks[k].a[i]; if (al > 0) { q = inks[k].rgb; pr = q[0] * al + pr * (1 - al); pg = q[1] * al + pg * (1 - al); pb = q[2] * al + pb * (1 - al); pa = al + pa * (1 - al); } }
      if (pa > 0) { d = hh ? hh[((y & MT) << 9) | (x & MT)] : 0.5; out[o] = pr / pa; out[o + 1] = pg / pa; out[o + 2] = pb / pa; out[o + 3] = (pa * 255 + d) | 0; }
      else out[o + 3] = 0;
    }
    return out;
  };
  /* the same marks laid over straight RGBA that is already in out. Says whether anything changed. */
  Layer.prototype.over = function (x0, y0, w, h, out, hh) {
    var W = this.w, inks = this.inks, n = inks.length, x, y, i, o = 0, k, al, pr, pg, pb, pa, q, d, sa, da, ra, f, any = false;
    if (!n) return false;
    var A = inks[0].a, r = inks[0].rgb[0], g = inks[0].rgb[1], b = inks[0].rgb[2];
    for (y = y0; y < y0 + h; y++) for (x = x0, i = y * W + x0; x < x0 + w; x++, i++, o += 4) {
      if (n === 1) { pa = A[i]; if (pa <= 0) continue; pr = r; pg = g; pb = b; }
      else {
        pr = pg = pb = pa = 0;
        for (k = 0; k < n; k++) { al = inks[k].a[i]; if (al > 0) { q = inks[k].rgb; pr = q[0] * al + pr * (1 - al); pg = q[1] * al + pg * (1 - al); pb = q[2] * al + pb * (1 - al); pa = al + pa * (1 - al); } }
        if (pa <= 0) continue; pr /= pa; pg /= pa; pb /= pa;
      }
      d = hh ? hh[((y & MT) << 9) | (x & MT)] : 0.5; sa = (pa * 255 + d) | 0; if (!sa) continue;
      any = true; da = out[o + 3];
      if (!da) { out[o] = pr; out[o + 1] = pg; out[o + 2] = pb; out[o + 3] = sa; continue; }
      sa /= 255; f = da / 255 * (1 - sa); ra = sa + f;
      out[o] = (pr * sa + out[o] * f) / ra; out[o + 1] = (pg * sa + out[o + 1] * f) / ra; out[o + 2] = (pb * sa + out[o + 2] * f) / ra; out[o + 3] = ra * 255;
    }
    return any;
  };
  Layer.prototype.wipe = function (x0, y0, w, h) {
    var W = this.w, k, y;
    if (x0 == null) { for (k = 0; k < this.inks.length; k++) this.inks[k].a.fill(0); return; }
    for (k = 0; k < this.inks.length; k++) for (y = y0; y < y0 + h; y++) this.inks[k].a.fill(0, y * W + x0, y * W + x0 + w);
  };
  /* take off a share k of everything inside a box, as a kneaded eraser does */
  Layer.prototype.lift = function (k, x0, y0, x1, y1) {
    var W = this.w, q, x, y, A;
    x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(this.w, Math.ceil(x1)); y1 = Math.min(this.h, Math.ceil(y1));
    for (q = 0; q < this.inks.length; q++) { A = this.inks[q].a; for (y = y0; y < y1; y++) for (x = x0; x < x1; x++) A[y * W + x] *= 1 - k; }
    if (x1 > x0 && y1 > y0) this.touch(x0, y0, x1 - 1, y1 - 1);
  };

  /* ---------- the rasteriser ----------
     Every pixel remembers which stroke last touched it and how strongly, so a stroke that crosses
     itself, or whose pieces overlap at a joint, darkens a pixel once. */
  var SID = new Int32Array(0), SV = new Float32Array(0), stamp = 1;
  function need(n) { if (SID.length < n) { SID = new Int32Array(n); SV = new Float32Array(n); } }
  function nextId() { if (stamp > 2000000000) { stamp = 1; SID.fill(0); } return ++stamp; }

  /* one piece of a stroke from (x0,y0) to (x1,y1), in device px. Radius r, opacity a and tooth threshold t run evenly from end to end. */
  function seg(L, A, Hh, id, soft, film, x0, y0, r0, a0, t0, x1, y1, r1, a1, t1) {
    var W = L.w, Hn = L.h, dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy;
    var rm = (r0 > r1 ? r0 : r1) + 0.5, R2 = rm * rm, ax = dx < 0 ? -dx : dx, ay = dy < 0 ? -dy : dy, inv = L2 > 1e-9 ? 1 / L2 : 0, invS = 1 / SOFT;
    var xa = (x0 < x1 ? x0 : x1) - rm, xb = (x0 > x1 ? x0 : x1) + rm, ya = (y0 < y1 ? y0 : y1) - rm, yb = (y0 > y1 ? y0 : y1) + rm;
    var ix0 = xa < 0 ? 0 : xa | 0, ix1 = xb > W - 1 ? W - 1 : xb | 0, iy0 = ya < 0 ? 0 : ya | 0, iy1 = yb > Hn - 1 ? Hn - 1 : yb | 0;
    if (ix1 < ix0 || iy1 < iy0) return;
    var ix, iy, px, py, t, ex, ey, d, r, c, v, i, cv, e, lo, hi, cen, ext, len = Math.sqrt(L2);
    if ((ix1 >> TB) - (ix0 >> TB) < 2 || (iy1 >> TB) - (iy0 >> TB) < 2) L.touch(ix0, iy0, ix1, iy1);
    else {   /* a long slanted piece: note the tiles along it, not the whole box round it */
      e = Math.ceil(len / 16); ext = rm + 8;
      for (i = 0; i <= e; i++) {
        px = x0 + dx * i / e; py = y0 + dy * i / e;
        lo = px - ext; hi = px + ext; cen = py - ext; c = py + ext;
        if (lo < ix0) lo = ix0; if (hi > ix1) hi = ix1; if (cen < iy0) cen = iy0; if (c > iy1) c = iy1;
        if (hi >= lo && c >= cen) L.touch(lo | 0, cen | 0, hi | 0, c | 0);
      }
    }
    var da = a1 - a0, dr = r1 - r0, dt = t1 - t0, film1 = 1 - film;
    if (ax >= ay) {
      ext = ax > 1e-6 ? rm * len / ax : rm;
      for (ix = ix0; ix <= ix1; ix++) {
        px = ix + 0.5;
        if (ax > 1e-6) { t = (px - x0) / dx; t = t < 0 ? 0 : t > 1 ? 1 : t; cen = y0 + t * dy; } else cen = y0;
        lo = cen - ext; hi = cen + ext; if (lo < iy0) lo = iy0; if (hi > iy1) hi = iy1;
        for (iy = lo | 0; iy <= hi; iy++) {
          py = iy + 0.5;
          t = ((px - x0) * dx + (py - y0) * dy) * inv; if (t < 0) t = 0; else if (t > 1) t = 1;
          ex = px - x0 - t * dx; ey = py - y0 - t * dy; d = ex * ex + ey * ey; if (d >= R2) continue; d = Math.sqrt(d); r = r0 + dr * t;
          if (soft) { c = (r - d) / (r * soft + 0.75); if (c <= 0) continue; if (c > 1) c = 1; c = c * c * (3 - 2 * c); }
          else { c = r + 0.5 - d; if (c <= 0) continue; if (c > 1) c = 1; e = r + r; if (c > e) c = e; }
          cv = (Hh[((iy & MT) << 9) | (ix & MT)] - t0 - dt * t) * invS + 0.5; if (cv < 0) cv = 0; else if (cv > 1) cv = 1;
          v = (a0 + da * t) * c * (film + film1 * cv); if (v < 0.003) continue;
          i = iy * W + ix;
          if (SID[i] !== id) { SID[i] = id; SV[i] = v; A[i] += v * (1 - A[i]); }
          else if (v > SV[i]) { e = (v - SV[i]) / (1 - SV[i]); SV[i] = v; A[i] += e * (1 - A[i]); }
        }
      }
    } else {
      ext = rm * len / ay;
      for (iy = iy0; iy <= iy1; iy++) {
        py = iy + 0.5;
        t = (py - y0) / dy; t = t < 0 ? 0 : t > 1 ? 1 : t; cen = x0 + t * dx;
        lo = cen - ext; hi = cen + ext; if (lo < ix0) lo = ix0; if (hi > ix1) hi = ix1;
        for (ix = lo | 0; ix <= hi; ix++) {
          px = ix + 0.5;
          t = ((px - x0) * dx + (py - y0) * dy) * inv; if (t < 0) t = 0; else if (t > 1) t = 1;
          ex = px - x0 - t * dx; ey = py - y0 - t * dy; d = ex * ex + ey * ey; if (d >= R2) continue; d = Math.sqrt(d); r = r0 + dr * t;
          if (soft) { c = (r - d) / (r * soft + 0.75); if (c <= 0) continue; if (c > 1) c = 1; c = c * c * (3 - 2 * c); }
          else { c = r + 0.5 - d; if (c <= 0) continue; if (c > 1) c = 1; e = r + r; if (c > e) c = e; }
          cv = (Hh[((iy & MT) << 9) | (ix & MT)] - t0 - dt * t) * invS + 0.5; if (cv < 0) cv = 0; else if (cv > 1) cv = 1;
          v = (a0 + da * t) * c * (film + film1 * cv); if (v < 0.003) continue;
          i = iy * W + ix;
          if (SID[i] !== id) { SID[i] = id; SV[i] = v; A[i] += v * (1 - A[i]); }
          else if (v > SV[i]) { e = (v - SV[i]) / (1 - SV[i]); SV[i] = v; A[i] += e * (1 - A[i]); }
        }
      }
    }
  }

  /* ---------- surfaces ----------
     A Surface draws on a canvas (strokes gather in a layer, and flush() lays what has gathered over
     the canvas) or straight into a Layer that the caller keeps (no canvas, nothing to flush).
     scale: device px per unit. toothScale: the paper's grain. tipScale: how thick tools are, if not scale. */
  var LAYERS = typeof WeakMap !== 'undefined' ? new WeakMap() : null, scratch = null, scx = null;
  function layerFor(cv) {
    var L = LAYERS.get(cv);
    if (!L || L.w !== cv.width || L.h !== cv.height) { L = new Layer(cv.width, cv.height); LAYERS.set(cv, L); }
    return L;
  }
  function release(cv) { if (LAYERS && cv) LAYERS.delete(cv.canvas || cv); }
  function Surface(target, scale, toothScale, tipScale) {
    this.s = scale; this.ts = tipScale || scale; this.pp = paper(toothScale || scale);
    if (target instanceof Layer) { this.L = target; this.ctx = null; } else { this.ctx = target; this.L = layerFor(target.canvas); }
    need(this.L.w * this.L.h);
  }
  Surface.prototype._layer = function () {
    if (this.ctx) { var c = this.ctx.canvas; if (this.L.w !== c.width || this.L.h !== c.height || LAYERS.get(c) !== this.L) { this.L = layerFor(c); need(this.L.w * this.L.h); } }
    return this.L;
  };
  /* an open stroke, fed a point at a time */
  Surface.prototype.begin = function (t, seed) { return new Stroker(this, t, seed); };
  /* a whole stroke: [{x,y,p}] or a flat [x,y,p, x,y,p ...] */
  Surface.prototype.stroke = function (pts, t, seed) {
    var st = new Stroker(this, t, seed), i;
    if (typeof pts[0] === 'number') for (i = 0; i < pts.length; i += 3) st.add(pts[i], pts[i + 1], pts[i + 2]);
    else for (i = 0; i < pts.length; i++) st.add(pts[i].x, pts[i].y, pts[i].p);
    st.end();
  };
  /* many strokes at once from a pack (see Pack below): strokes [from, to), optionally only those on one layer */
  Surface.prototype.pack = function (pk, from, to, only) {
    var L = this._layer(), Hh = this.pp.h, k = this.s / 16, ts = this.ts, xy = pk.xy, pr = pk.pr, off = pk.off, tl = pk.tool, ly = pk.layer;
    var q, i, a, b, t = null, ti = -1, A = null, id, x0, y0, r0, a0, t0, x1, y1, r1, a1, t1, p, soft = 0, film = 0, R, AL, TH;
    if (to > pk.n) to = pk.n;
    for (q = from || 0; q < to; q++) {
      if (only != null && ly[q] !== only) continue;
      if (tl[q] !== ti) { ti = tl[q]; t = tool(pk.tools[ti]); A = L.ink(t.rgb, t._key).a; soft = t._soft; film = t.film; R = t._r; AL = t._a; TH = t._th; }
      id = nextId(); a = off[q]; b = off[q + 1];
      p = pr[a]; x0 = xy[a * 2] * k; y0 = xy[a * 2 + 1] * k; r0 = R[p] * ts; if (r0 < 0.3) r0 = 0.3; a0 = AL[p]; t0 = TH[p];
      if (b - a === 1) { seg(L, A, Hh, id, soft, film, x0, y0, r0, a0, t0, x0, y0, r0, a0, t0); continue; }
      for (i = a + 1; i < b; i++) {
        p = pr[i]; x1 = xy[i * 2] * k; y1 = xy[i * 2 + 1] * k; r1 = R[p] * ts; if (r1 < 0.3) r1 = 0.3; a1 = AL[p]; t1 = TH[p];
        seg(L, A, Hh, id, soft, film, x0, y0, r0, a0, t0, x1, y1, r1, a1, t1);
        x0 = x1; y0 = y1; r0 = r1; a0 = a1; t0 = t1;
      }
    }
  };
  /* part of one stroke of a pack: the pieces between its points k0 and k1. Passing the same id for every part of a stroke
     keeps a stroke that is drawn over several frames from darkening its own joints. */
  Surface.prototype.part = function (pk, q, k0, k1, id) {
    var L = this._layer(), Hh = this.pp.h, k = this.s / 16, ts = this.ts, xy = pk.xy, pr = pk.pr, a = pk.off[q], m = pk.off[q + 1] - a;
    var t = tool(pk.tools[pk.tool[q]]), A = L.ink(t.rgb, t._key).a, R = t._r, AL = t._a, TH = t._th, i, p, x0, y0, r0, a0, t0, x1, y1, r1, a1, t1;
    if (k1 > m - 1) k1 = m - 1;
    p = pr[a + k0]; x0 = xy[(a + k0) * 2] * k; y0 = xy[(a + k0) * 2 + 1] * k; r0 = R[p] * ts; if (r0 < 0.3) r0 = 0.3; a0 = AL[p]; t0 = TH[p];
    if (m === 1) { seg(L, A, Hh, id, t._soft, t.film, x0, y0, r0, a0, t0, x0, y0, r0, a0, t0); return; }
    for (i = a + k0 + 1; i <= a + k1; i++) {
      p = pr[i]; x1 = xy[i * 2] * k; y1 = xy[i * 2 + 1] * k; r1 = R[p] * ts; if (r1 < 0.3) r1 = 0.3; a1 = AL[p]; t1 = TH[p];
      seg(L, A, Hh, id, t._soft, t.film, x0, y0, r0, a0, t0, x1, y1, r1, a1, t1);
      x0 = x1; y0 = y1; r0 = r1; a0 = a1; t0 = t1;
    }
  };
  /* lay what has gathered over the canvas: the whole changed box when most of it changed, else only the tiles that did.
     The canvas's own pixels are read, the new marks are laid over them here, and they are written back, so no second
     canvas has to be copied for every piece. */
  function put(sf, L, ctx, x, y, w, h) {
    if (x + w > L.w) w = L.w - x; if (y + h > L.h) h = L.h - y; if (w <= 0 || h <= 0) return;
    var id = ctx.getImageData(x, y, w, h);
    if (L.over(x, y, w, h, id.data, sf.pp.h)) ctx.putImageData(id, x, y);
    L.wipe(x, y, w, h);
  }
  Surface.prototype.flush = function () {
    var L = this.L; if (!this.ctx || L.x1 < L.x0 || !DOC) return;
    var ctx = this.ctx, T = L.tile, tw = L.tw, a = L.x0 >> TB, b = L.x1 >> TB, c = L.y0 >> TB, d = L.y1 >> TB, n = 0, x, y, i, j, r, open = [], next, runs, hit;
    for (y = c; y <= d; y++) for (x = a; x <= b; x++) if (T[y * tw + x]) n++;
    if (n * 3 >= (b - a + 1) * (d - c + 1) * 2 || (b - a + 1) * (d - c + 1) <= 4) put(this, L, ctx, L.x0, L.y0, L.x1 - L.x0 + 1, L.y1 - L.y0 + 1);
    else {
      for (y = c; y <= d + 1; y++) {   /* runs of changed tiles in each row, joined down the rows where they line up */
        runs = [];
        if (y <= d) for (x = a; x <= b; x++) if (T[y * tw + x]) { i = x; while (x < b && T[y * tw + x + 1]) x++; runs.push(i, x); }
        next = [];
        for (i = 0; i < open.length; i++) {
          r = open[i]; hit = false;
          for (j = 0; j < runs.length; j += 2) if (runs[j] === r[0] && runs[j + 1] === r[1]) { runs[j] = -1; hit = true; break; }
          if (hit) next.push(r); else put(this, L, ctx, r[0] << TB, r[2] << TB, (r[1] - r[0] + 1) << TB, (y - r[2]) << TB);
        }
        for (j = 0; j < runs.length; j += 2) if (runs[j] >= 0) next.push([runs[j], runs[j + 1], y]);
        open = next;
      }
    }
    L.clean();
  };

  var TREM = noise1(77);
  function Stroker(sf, t, seed) {
    this.sf = sf; this.t = tool(t); this.id = nextId();
    var r = rng((seed || 1) * 7919 + 13);
    this.wj = 0.92 + 0.16 * r(); this.aj = 0.9 + 0.2 * r(); this.ph = r() * 300;
    this.len = 0; this.n = 0; this.x = 0; this.y = 0;
    this.px = 0; this.py = 0; this.pr = 0; this.pa = 0; this.pt = 0;
    this.L = sf._layer(); this.A = this.L.ink(this.t.rgb, this.t._key).a;
  }
  Stroker.prototype.add = function (x, y, p) {
    var sf = this.sf, s = sf.s, t = this.t, X = x * s, Y = y * s;
    p = p == null ? 0.6 : p < 0 ? 0 : p > 1 ? 1 : p;
    if (this.n) this.len += Math.hypot(X - this.px, Y - this.py);
    /* a slow tremor in pressure, as a hand has */
    var pm = p * (1 + 0.11 * TREM(this.ph + this.len / (26 * s))), k = pm <= 0 ? 0 : pm >= 1 ? 256 : pm * 256 | 0;
    var r = t._r[k] * sf.ts * this.wj, a = t._a[k] * this.aj, th = t._th[k];
    if (r < 0.3) r = 0.3; if (a > 0.985) a = 0.985;
    if (this.n) {
      if (sf.L !== this.L) { this.L = sf._layer(); this.A = this.L.ink(t.rgb, t._key).a; }
      seg(this.L, this.A, sf.pp.h, this.id, t._soft, t.film, this.px, this.py, this.pr, this.pa, this.pt, X, Y, r, a, th);
    }
    this.px = X; this.py = Y; this.pr = r; this.pa = a; this.pt = th; this.n++; this.x = x; this.y = y;
  };
  Stroker.prototype.end = function () {
    if (this.n === 1) seg(this.L, this.A, this.sf.pp.h, this.id, this.t._soft, this.t.film, this.px, this.py, this.pr, this.pa, this.pt, this.px, this.py, this.pr, this.pa, this.pt);
  };
  Stroker.prototype.flush = function () {};

  /* draw one whole stroke now: pts = [{x,y,p}] in CSS px */
  function draw(ctx, scale, pts, t, seed) {
    var sf = new Surface(ctx, scale);
    sf.stroke(pts, t, seed); sf.flush();
  }

  /* ---------- packs: a great many strokes, kept as numbers ----------
     xy: Int16 pairs in sixteenths of a unit; pr: pressure 0..255 per point; off: where each stroke starts;
     tool: index into tools[]; layer: 0 guide, 1 drawing, 2 lights. */
  /* wide: places are kept in 32 bits, for a sheet more than 2047 px high or across; without it, in 16 */
  function Pack(tools, wide) {
    this.tools = tools || []; this.n = 0; this.np = 0; this.max = wide ? 2147483647 : 32767;
    this.off = new Uint32Array(2048); this.xy = wide ? new Int32Array(16384) : new Int16Array(16384); this.pr = new Uint8Array(8192);
    this.tool = new Uint8Array(2048); this.layer = new Uint8Array(2048); this.len = 0;
  }
  function grow(a, n) { var b = new a.constructor(Math.max(n, a.length * 2)); b.set(a); return b; }
  Pack.prototype.toolIndex = function (t) { var i = this.tools.indexOf(t); if (i < 0) { i = this.tools.length; this.tools.push(t); } return i; };
  Pack.prototype.begin = function (ti, layer) {
    if (this.n + 2 > this.off.length) { this.off = grow(this.off, this.n + 2); this.tool = grow(this.tool, this.n + 2); this.layer = grow(this.layer, this.n + 2); }
    this.off[this.n] = this.np; this.tool[this.n] = ti; this.layer[this.n] = layer == null ? 1 : layer;
  };
  Pack.prototype.pt = function (x, y, p) {
    if (this.np + 1 > this.pr.length) { this.pr = grow(this.pr, this.np + 1); this.xy = grow(this.xy, (this.np + 1) * 2); }
    var X = Math.round(x * 16), Y = Math.round(y * 16), M = this.max;
    this.xy[this.np * 2] = X < -M - 1 ? -M - 1 : X > M ? M : X; this.xy[this.np * 2 + 1] = Y < -M - 1 ? -M - 1 : Y > M ? M : Y;
    this.pr[this.np] = p <= 0 ? 0 : p >= 1 ? 255 : p * 255 + 0.5 | 0; this.np++;
  };
  Pack.prototype.end = function () { if (this.np > this.off[this.n]) { this.n++; this.off[this.n] = this.np; } };
  Pack.prototype.done = function () {
    this.off = this.off.slice(0, this.n + 1); this.tool = this.tool.slice(0, this.n); this.layer = this.layer.slice(0, this.n);
    this.xy = this.xy.slice(0, this.np * 2); this.pr = this.pr.slice(0, this.np);
    return this;
  };
  /* where stroke q starts and ends, and its middle, in units */
  Pack.prototype.mid = function (q) { var a = this.off[q], b = this.off[q + 1] - 1, m = (a + b) >> 1; return [this.xy[m * 2] / 16, this.xy[m * 2 + 1] / 16]; };

  /* ---------- the hand: turns ideal geometry into something a person drew ---------- */
  var handSeed = 1;
  /* resample a polyline at an even step, keeping corners */
  function resample(pts, step) {
    var out = [], i, a, b, d, acc = 0, t;
    if (!pts.length) return out;
    out.push({ x: pts[0].x, y: pts[0].y });
    for (i = 1; i < pts.length; i++) {
      a = pts[i - 1]; b = pts[i]; d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d < 1e-6) continue;
      t = step - acc;
      while (t <= d) { out.push({ x: a.x + (b.x - a.x) * t / d, y: a.y + (b.y - a.y) * t / d }); t += step; }
      acc = (acc + d) % step;
    }
    var L = pts[pts.length - 1], q = out[out.length - 1];
    if (Math.hypot(L.x - q.x, L.y - q.y) > step * 0.3) out.push({ x: L.x, y: L.y });
    return out;
  }
  function pathLength(pts) { var L = 0, i; for (i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); return L; }

  /* opts: wobble px, wave px, press 0..1, taper px, seed, over px (overshoot both ends), bow px, noise */
  function human(ideal, opts) {
    opts = opts || {};
    var seed = opts.seed || (handSeed += 17), step = opts.step || 2.2;
    var pts = resample(ideal, step), n = pts.length, out = [], i;
    if (n < 2) return pts.map(function (p) { return { x: p.x, y: p.y, p: opts.press || 0.6 }; });
    var L = pathLength(pts), wob = opts.wobble == null ? 0.55 : opts.wobble, wave = opts.wave || 70;
    /* noise: three noise functions to use for every stroke of a batch, which saves making three tables for each */
    var nz = opts.noise, n1 = nz ? nz[0] : noise1(seed), n2 = nz ? nz[1] : noise1(seed + 101), n3 = nz ? nz[2] : noise1(seed + 211), r = rng(seed + 5);
    var press = opts.press == null ? 0.62 : opts.press, taper = opts.taper == null ? 7 : opts.taper;
    var ph1 = r() * 100, ph2 = r() * 100, ph3 = r() * 100, s = 0, bow = opts.bow || 0;
    var over = opts.over || 0;
    if (over) {
      var a0 = pts[0], a1 = pts[1], b0 = pts[n - 1], b1 = pts[n - 2];
      var d0 = Math.hypot(a0.x - a1.x, a0.y - a1.y) || 1, d1 = Math.hypot(b0.x - b1.x, b0.y - b1.y) || 1, o0 = over * (0.5 + r()), o1 = over * (0.5 + r());
      pts.unshift({ x: a0.x + (a0.x - a1.x) / d0 * o0, y: a0.y + (a0.y - a1.y) / d0 * o0 });
      pts.push({ x: b0.x + (b0.x - b1.x) / d1 * o1, y: b0.y + (b0.y - b1.y) / d1 * o1 });
      n = pts.length; L += o0 + o1;
    }
    for (i = 0; i < n; i++) {
      var a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      var dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d;
      if (i) s += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      var off = wob * (0.72 * n1(ph1 + s / wave) + 0.28 * n2(ph2 + s / (wave * 0.27)));
      if (bow) off += bow * Math.sin(Math.PI * s / L);
      var tp = 1;
      if (taper > 0) tp = Math.min(1, 0.35 + 0.65 * Math.min(s, L - s) / taper);
      out.push({
        x: pts[i].x + nx * off, y: pts[i].y + ny * off,
        p: clamp(press * tp * (1 + 0.13 * n3(ph3 + s / 50)), 0.02, 1)
      });
    }
    return out;
  }

  /* shape helpers: each returns an ideal polyline in CSS px */
  function line(x1, y1, x2, y2) { return [{ x: x1, y: y1 }, { x: x2, y: y2 }]; }
  function arc(cx, cy, rx, ry, a0, a1, rot) {
    var out = [], n = Math.max(8, Math.ceil(Math.abs(a1 - a0) * Math.max(rx, ry) / 2.2)), i, a, c = Math.cos(rot || 0), s = Math.sin(rot || 0), x, y;
    for (i = 0; i <= n; i++) {
      a = a0 + (a1 - a0) * i / n; x = Math.cos(a) * rx; y = Math.sin(a) * ry;
      out.push({ x: cx + x * c - y * s, y: cy + x * s + y * c });
    }
    return out;
  }
  function bezier(p0, p1, p2, p3) {
    var out = [], n = 28, i, t, u;
    for (i = 0; i <= n; i++) {
      t = i / n; u = 1 - t;
      out.push({
        x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
        y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y
      });
    }
    return out;
  }
  /* a smooth curve through points (Catmull-Rom), closed or open */
  function spline(pts, closed, per) {
    var out = [], n = pts.length, i, j, p0, p1, p2, p3, t, t2, t3, sg = per || 14;
    if (n < 3) return pts.slice();
    var last = closed ? n : n - 1;
    for (i = 0; i < last; i++) {
      p0 = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)]; p1 = pts[i % n];
      p2 = pts[(i + 1) % n]; p3 = pts[closed ? (i + 2) % n : Math.min(n - 1, i + 2)];
      for (j = 0; j < sg; j++) {
        t = j / sg; t2 = t * t; t3 = t2 * t;
        out.push({
          x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
          y: 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3)
        });
      }
    }
    out.push(closed ? { x: out[0].x, y: out[0].y } : { x: pts[n - 1].x, y: pts[n - 1].y });
    return out;
  }

  /* parallel hatching clipped to a test function inside(x,y). Returns ideal segments. */
  function hatch(box, angle, gap, inside, opts) {
    opts = opts || {};
    var r = rng(opts.seed || 3), c = Math.cos(angle), s = Math.sin(angle), nx = -s, ny = c;
    var cx = box.x + box.w / 2, cy = box.y + box.h / 2, R = Math.hypot(box.w, box.h) / 2 + 2, segs = [], o, t, on, sx, sy, x, y, step = opts.step || 1.5;
    for (o = -R; o <= R; o += gap * (1 + (r() - 0.5) * (opts.uneven == null ? 0.3 : opts.uneven))) {
      on = false;
      for (t = -R; t <= R; t += step) {
        x = cx + nx * o + c * t; y = cy + ny * o + s * t;
        var ins = x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h && (!inside || inside(x, y));
        if (ins && !on) { on = true; sx = x; sy = y; }
        else if (!ins && on) { on = false; if (Math.hypot(x - sx, y - sy) > (opts.min || 3)) segs.push([{ x: sx, y: sy }, { x: x - c * step, y: y - s * step }]); }
      }
      if (on) segs.push([{ x: sx, y: sy }, { x: x, y: y }]);
    }
    return segs;
  }

  /* ---------- a sheet's worth of plain paper, as a canvas for CSS ---------- */
  function paperTile(size, seed, tint) {
    var cv = DOC.createElement('canvas'); cv.width = cv.height = size;
    var cx = cv.getContext('2d'), id = cx.createImageData(size, size), d = id.data, r = rng(seed || 4), i, v;
    var n = size * size, a = new Float32Array(n), b = new Float32Array(n);
    for (i = 0; i < n; i++) { a[i] = r(); b[i] = r(); }
    a = unit(gaussWrap(a, size, 0.9)); b = unit(gaussWrap(b, size, 5));
    tint = tint || [250, 250, 247];
    for (i = 0; i < n; i++) {
      v = a[i] * 2.4 + b[i] * 1.9;
      d[i * 4] = clamp(tint[0] + v, 0, 255); d[i * 4 + 1] = clamp(tint[1] + v, 0, 255); d[i * 4 + 2] = clamp(tint[2] + v * 0.9, 0, 255); d[i * 4 + 3] = 255;
    }
    cx.putImageData(id, 0, 0);
    /* a few fibres, light and dark, never loud enough to show the tile */
    cx.lineWidth = 0.7;
    for (i = 0; i < size / 5; i++) {
      var x = r() * size, y = r() * size, L = 4 + r() * 16, an = r() * Math.PI;
      cx.strokeStyle = r() < 0.55 ? 'rgba(20,24,30,0.045)' : 'rgba(255,255,255,0.075)';
      cx.beginPath(); cx.moveTo(x, y);
      cx.quadraticCurveTo(x + Math.cos(an) * L * 0.5 + (r() - 0.5) * 5, y + Math.sin(an) * L * 0.5 + (r() - 0.5) * 5, x + Math.cos(an) * L, y + Math.sin(an) * L);
      cx.stroke();
    }
    return cv;
  }

  G.PENCIL = {
    rng: rng, noise1: noise1, clamp: clamp, lerp: lerp, sstep: sstep,
    paper: paper, tool: tool, TOOLS: TOOLS, colored: colored, Layer: Layer, Pack: Pack, Surface: Surface,
    surface: function (target, scale, tooth, tip) { return new Surface(target, scale, tooth, tip); }, release: release, nextId: nextId, draw: draw, ctxOpt: { willReadFrequently: true },
    human: human, resample: resample, pathLength: pathLength,
    line: line, arc: arc, bezier: bezier, spline: spline, hatch: hatch, paperTile: paperTile
  };
})(typeof self !== 'undefined' ? self : typeof globalThis !== 'undefined' ? globalThis : this);
/* plan.js
   Turns a photograph into a drawing lesson: the same six stages a person works through
   (paper, measure, plan, sketch, fill, polish), each one a run of pencil strokes.
   The shading is laid the way a draftsman lays it: a pass of hatching, a look at what is on the
   paper so far, then another pass where it is still lighter than the photo, each stroke pressed
   as hard as that spot needs.
   Nothing here needs a document except read(), so lessons are planned in a worker.
   Needs pencil.js. Exposes PLAN on the global object.
*/
(function (G) {
  'use strict';
  var P = G.PENCIL, clamp = P.clamp, lerp = P.lerp, sstep = P.sstep;
  var LONG = 620;                      /* the sheet's long side, in design px: photos are read at this size too */
  /* how thick each kind of stroke is drawn, as a share of the scale */
  var TIPS = { guide: 1.5, line: 1.2, fill: 0.82 };

  /* ---------- small image tools ---------- */
  function boxBlur(src, dst, w, h, r) {
    var x, y, i, acc, n = 2 * r + 1, tmp = new Float32Array(w * h);
    for (y = 0; y < h; y++) {
      i = y * w; acc = 0;
      for (x = -r; x <= r; x++) acc += src[i + clamp(x, 0, w - 1)];
      for (x = 0; x < w; x++) { tmp[i + x] = acc / n; acc += src[i + Math.min(w - 1, x + r + 1)] - src[i + Math.max(0, x - r)]; }
    }
    for (x = 0; x < w; x++) {
      acc = 0;
      for (y = -r; y <= r; y++) acc += tmp[clamp(y, 0, h - 1) * w + x];
      for (y = 0; y < h; y++) { dst[y * w + x] = acc / n; acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; }
    }
    return dst;
  }
  function blur(src, w, h, sigma) {
    var r = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2)), a = new Float32Array(w * h), b = new Float32Array(w * h);
    boxBlur(src, a, w, h, r); boxBlur(a, b, w, h, r); boxBlur(b, a, w, h, r);
    return a;
  }
  /* a blur that only listens to the subject, so the background does not leak into it */
  function mblur(v, M, w, h, sigma) {
    var n = w * h, a = new Float32Array(n), i, b;
    for (i = 0; i < n; i++) a[i] = v[i] * M[i];
    a = blur(a, w, h, sigma); b = blur(M, w, h, sigma);
    for (i = 0; i < n; i++) a[i] = b[i] > 0.03 ? a[i] / b[i] : v[i];
    return a;
  }
  function percentiles(v, sel, ps) {
    var hist = new Uint32Array(256), n = 0, i, k;
    for (i = 0; i < v.length; i++) if (!sel || sel[i] > 0.5) { hist[clamp(v[i] * 255 | 0, 0, 255)]++; n++; }
    return ps.map(function (p) { var acc = 0; for (k = 0; k < 256; k++) { acc += hist[k]; if (acc >= p * n) return k / 255; } return 1; });
  }
  function otsu(v, sel) {
    var B = 64, hist = new Float64Array(B), n = 0, i, k, sum = 0;
    for (i = 0; i < v.length; i++) if (sel[i] > 0.5) { k = clamp(v[i] * B | 0, 0, B - 1); hist[k]++; n++; sum += k; }
    var wB = 0, sB = 0, best = 0, bt = B / 2, mB, mF, between;
    for (k = 0; k < B; k++) {
      wB += hist[k]; if (!wB) continue; if (wB === n) break;
      sB += k * hist[k]; mB = sB / wB; mF = (sum - sB) / (n - wB);
      between = wB * (n - wB) * (mB - mF) * (mB - mF);
      if (between > best) { best = between; bt = k + 1; }
    }
    return bt / B;
  }
  function at(f, w, h, x, y) { x = x < 0 ? 0 : x > w - 1 ? w - 1 : x | 0; y = y < 0 ? 0 : y > h - 1 ? h - 1 : y | 0; return f[y * w + x]; }

  /* iso-lines of a field, as closed loops (the field is treated as empty beyond its edge) */
  function loops(f, w, h, level) {
    var W = w + 2, H = h + 2, g = new Float32Array(W * H).fill(-1), x, y;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) g[(y + 1) * W + x + 1] = f[y * w + x] - level;
    for (x = 0; x < W * H; x++) if (g[x] === 0) g[x] = 1e-6;
    var segA = [], segB = [], pts = {}, adj = {};
    function edgePoint(id) {
      if (pts[id]) return pts[id];
      var vert = id & 1, c = id >> 1, cx = c % W, cy = (c / W) | 0, a = g[c], b = vert ? g[c + W] : g[c + 1], t = a / (a - b);
      return (pts[id] = vert ? [cx - 1, cy + t - 1] : [cx + t - 1, cy - 1]);
    }
    function seg(a, b) { var i = segA.length; segA.push(a); segB.push(b); (adj[a] = adj[a] || []).push(i); (adj[b] = adj[b] || []).push(i); }
    for (y = 0; y < H - 1; y++) for (x = 0; x < W - 1; x++) {
      var c = y * W + x, a = g[c] > 0, b = g[c + 1] > 0, d = g[c + W] > 0, e = g[c + W + 1] > 0, k = (a ? 1 : 0) | (b ? 2 : 0) | (e ? 4 : 0) | (d ? 8 : 0);
      if (k === 0 || k === 15) continue;
      var T = c * 2, R = (c + 1) * 2 + 1, B = (c + W) * 2, L = c * 2 + 1;
      switch (k) {
        case 1: case 14: seg(L, T); break;
        case 2: case 13: seg(T, R); break;
        case 3: case 12: seg(L, R); break;
        case 4: case 11: seg(R, B); break;
        case 6: case 9: seg(T, B); break;
        case 7: case 8: seg(L, B); break;
        case 5: seg(L, T); seg(R, B); break;
        case 10: seg(T, R); seg(L, B); break;
      }
    }
    var used = new Uint8Array(segA.length), out = [], i, cur, e2, loop, s, guard;
    for (i = 0; i < segA.length; i++) {
      if (used[i]) continue;
      loop = []; s = i; cur = segA[i]; guard = 0;
      while (s >= 0 && !used[s] && guard++ < 1e6) {
        used[s] = 1; loop.push(edgePoint(cur));
        cur = segA[s] === cur ? segB[s] : segA[s];
        e2 = adj[cur]; s = -1;
        for (var q = 0; q < e2.length; q++) if (!used[e2[q]]) { s = e2[q]; break; }
      }
      if (loop.length > 5) out.push(loop);
    }
    return out;
  }
  function area(lp) { var a = 0, i, n = lp.length; for (i = 0; i < n; i++) a += lp[i][0] * lp[(i + 1) % n][1] - lp[(i + 1) % n][0] * lp[i][1]; return a / 2; }
  /* Douglas-Peucker on an open run of points */
  function dp(pts, eps) {
    var n = pts.length; if (n < 3) return pts.slice();
    var keep = new Uint8Array(n), st = [0, n - 1], a, b, i, d, md, mi, ax, ay, bx, by, L;
    keep[0] = keep[n - 1] = 1;
    while (st.length) {
      b = st.pop(); a = st.pop(); if (b - a < 2) continue;
      ax = pts[a][0]; ay = pts[a][1]; bx = pts[b][0] - ax; by = pts[b][1] - ay; L = Math.hypot(bx, by) || 1e-9; md = 0; mi = -1;
      for (i = a + 1; i < b; i++) { d = Math.abs((pts[i][0] - ax) * by - (pts[i][1] - ay) * bx) / L; if (d > md) { md = d; mi = i; } }
      if (md > eps) { keep[mi] = 1; st.push(a, mi, mi, b); }
    }
    var out = []; for (i = 0; i < n; i++) if (keep[i]) out.push(pts[i]);
    return out;
  }
  function dpClosed(lp, eps) {
    var n = lp.length, i, far = 0, md = 0, d;
    for (i = 1; i < n; i++) { d = Math.hypot(lp[i][0] - lp[0][0], lp[i][1] - lp[0][1]); if (d > md) { md = d; far = i; } }
    var a = dp(lp.slice(0, far + 1), eps), b = dp(lp.slice(far).concat([lp[0]]), eps);
    return a.slice(0, -1).concat(b.slice(0, -1));
  }
  function hull(pts) {
    var p = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }), lo = [], up = [], i;
    function cr(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    for (i = 0; i < p.length; i++) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p[i]) <= 0) lo.pop(); lo.push(p[i]); }
    for (i = p.length - 1; i >= 0; i--) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p[i]) <= 0) up.pop(); up.push(p[i]); }
    lo.pop(); up.pop(); return lo.concat(up);
  }
  function resampleLoop(lp, step, closed) {
    var out = [], n = lp.length, i, a, b, d, carry = 0, t, m = closed ? n : n - 1;
    for (i = 0; i < m; i++) {
      a = lp[i]; b = lp[(i + 1) % n]; d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < 1e-6) continue;
      for (t = carry; t < d; t += step) out.push([a[0] + (b[0] - a[0]) * t / d, a[1] + (b[1] - a[1]) * t / d]);
      carry = t - d;
    }
    if (!closed) out.push(lp[n - 1]);
    return out;
  }
  function smoothLoop(lp, passes, closed) {
    var n = lp.length, i, k, o;
    for (k = 0; k < passes; k++) {
      o = new Array(n);
      for (i = 0; i < n; i++) {
        if (!closed && (i === 0 || i === n - 1)) { o[i] = lp[i]; continue; }
        var a = lp[(i - 1 + n) % n], b = lp[i], c = lp[(i + 1) % n];
        o[i] = [(a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4];
      }
      lp = o;
    }
    return lp;
  }

  /* ---------- reading the photo ---------- */
  /* img: anything drawImage accepts. mask: same, white where the subject is, or null for the whole picture.
     The only part that needs a document: it hands back plain numbers that analyze() can take anywhere. */
  function read(img, mask, size) {
    var iw = img.naturalWidth || img.videoWidth || img.width, ih = img.naturalHeight || img.videoHeight || img.height;
    var k = (size || LONG) / Math.max(iw, ih), w = Math.max(8, Math.round(iw * k)), h = Math.max(8, Math.round(ih * k)), n = w * h, i;
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var cx = cv.getContext('2d', { willReadFrequently: true });
    cx.drawImage(img, 0, 0, w, h);
    var d = cx.getImageData(0, 0, w, h).data, L = new Float32Array(n), M = null;
    for (i = 0; i < n; i++) L[i] = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255;
    if (mask) {
      M = new Float32Array(n); cx.clearRect(0, 0, w, h); cx.drawImage(mask, 0, 0, w, h);
      d = cx.getImageData(0, 0, w, h).data;
      for (i = 0; i < n; i++) M[i] = d[i * 4] / 255 * (d[i * 4 + 3] / 255);
    }
    return { w: w, h: h, L: L, M: M };
  }
  /* src: { w, h, L: brightness 0..1, M: 1 where the subject is, or null for the whole picture } */
  function analyze(src) {
    var w = src.w, h = src.h, n = w * h, L = src.L, M = src.M, i, x, y, whole = !M;
    if (whole) {
      /* no subject cut out: draw the whole picture and let it fade toward the frame */
      M = new Float32Array(n);
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        var ex = Math.min(x, w - 1 - x) / (w * 0.07), ey = Math.min(y, h - 1 - y) / (h * 0.07);
        M[y * w + x] = clamp(Math.min(ex, ey), 0, 1);
      }
    }
    var sc = Math.max(w, h) / 400;
    /* a cut-out is rarely tight: pull its edge in a little, so the background's rim is not drawn as part of the subject */
    if (!whole) { var Me = blur(M, w, h, 1.5 * sc); M = new Float32Array(n); for (i = 0; i < n; i++) M[i] = sstep(0.6, 0.9, Me[i]); }
    /* the darkest fiftieth of a light subject is its eyes and nose: measuring from there would crush every tone below them, so the dark end sits lower */
    var Lb = blur(L, w, h, 0.8 * sc), pr = percentiles(Lb, M, [0.003, 0.02, 0.98]), lo = lerp(pr[0], pr[1], 0.35), hi = Math.max(pr[2], lo + 0.08);
    var V = new Float32Array(n), E = new Float32Array(n), Dd = new Float32Array(n), Ld = new Float32Array(n);
    for (i = 0; i < n; i++) V[i] = clamp((Lb[i] - lo) / (hi - lo), 0, 1);
    var V0 = new Float32Array(V);
    /* Small things that are darker or lighter than what is around them are the features. A draftsman flattens the big
       differences of light a little and sharpens the small ones, so the features read inside a shadow as well as in the light. */
    var lg = Math.max(w, h), Vn = mblur(V, M, w, h, lg * 0.014), Vw = mblur(V, M, w, h, lg * 0.05), Vt = mblur(V, M, w, h, lg * 0.0075), loc;
    for (i = 0; i < n; i++) {
      Dd[i] = clamp((Vt[i] - V[i]) * 3.4 - 0.05, 0, 1); Ld[i] = clamp((V[i] - Vn[i]) * 2.6 - 0.06, 0, 1);
      loc = clamp(0.5 + (V[i] - Vw[i]) * 1.7, 0, 1); E[i] = 0.45 * V[i] + 0.55 * loc;
      V[i] = clamp(0.5 + (Vw[i] - 0.5) * 0.74 + (Vn[i] - Vw[i]) * 1.2 + (V[i] - Vn[i]) * 1.4, 0, 1);
    }
    var A = { w: w, h: h, K: 1, sc: sc, L: L, M: M, V: V, V0: V0, E: E, Dd: Dd, Ld: Ld, whole: whole, Mb: blur(M, w, h, 2.4 * sc) };
    A.W = w * A.K; A.H = h * A.K;
    shape(A); lines(A);
    return A;
  }

  /* the silhouette and what can be measured from it */
  function shape(A) {
    var w = A.w, h = A.h, M = A.M, x, y, i, n = 0, sx = 0, sy = 0, x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (M[y * w + x] > 0.5) { n++; sx += x; sy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (!n) { x0 = y0 = 0; x1 = w - 1; y1 = h - 1; n = 1; sx = w / 2; sy = h / 2; }
    var cx = sx / n, cy = sy / n, sxx = 0, syy = 0, sxy = 0;
    for (y = 0; y < h; y += 2) for (x = 0; x < w; x += 2) if (M[y * w + x] > 0.5) { sxx += (x - cx) * (x - cx); syy += (y - cy) * (y - cy); sxy += (x - cx) * (y - cy); }
    var th = 0.5 * Math.atan2(2 * sxy, sxx - syy), tr = sxx + syy, det = sxx * syy - sxy * sxy, l1 = tr / 2 + Math.sqrt(Math.max(0, tr * tr / 4 - det)), l2 = tr / 2 - Math.sqrt(Math.max(0, tr * tr / 4 - det));
    A.box = [x0, y0, x1 + 1, y1 + 1]; A.cen = [cx, cy]; A.axis = th; A.elong = Math.sqrt(l1 / Math.max(1e-6, l2)); A.share = n / (w * h);
    /* which sides the subject runs off */
    A.bleed = { l: x0 <= 1, t: y0 <= 1, r: x1 >= w - 2, b: y1 >= h - 2 };
    var ls = loops(M, w, h, 0.5).map(function (l) { return { l: l, a: Math.abs(area(l)) }; }).sort(function (a, b) { return b.a - a.a; });
    A.loops = ls.filter(function (o, j) { return j === 0 || o.a > ls[0].a * 0.04; }).slice(0, 4).map(function (o) {
      var sm = smoothLoop(resampleLoop(o.l, 1.5, true), 5, true), key = dpClosed(sm, Math.max(w, h) * 0.0045);
      if (key.length < 6) return sm;
      var sp = P.spline(key.map(function (p) { return { x: p[0], y: p[1] }; }), true, 10).map(function (p) { return [p.x, p.y]; });
      sp.pop();
      return resampleLoop(sp, 1.5, true);
    });
    var main = A.loops[0] || [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], long = Math.max(w, h), eps, hv, bl;
    /* the envelope: the fewest straight lines that hold the whole thing */
    hv = hull(main); eps = long * 0.02;
    do { A.hull = dpClosed(hv, eps); eps *= 1.3; } while (A.hull.length > 7 && eps < long);
    /* the block-in: straight lines only, corner to corner */
    eps = long * 0.024;
    do { bl = dpClosed(main, eps); eps *= 1.18; } while (bl.length > 22 && eps < long);
    A.block = bl;
    /* extreme points, for the first marks */
    var top = main[0], bot = main[0], lef = main[0], rig = main[0];
    for (i = 0; i < main.length; i++) { var p = main[i]; if (p[1] < top[1]) top = p; if (p[1] > bot[1]) bot = p; if (p[0] < lef[0]) lef = p; if (p[0] > rig[0]) rig = p; }
    A.ext = { t: top, b: bot, l: lef, r: rig };
  }

  /* connected crest pixels as lines: keep the strong ones and what hangs on to them, then walk each end to end */
  function trace(nms, w, h, hiFrac, minLen, floor) {
    var n = w * h, vals = [], i, q;
    for (i = 0; i < n; i++) if (nms[i] > 0) vals.push(nms[i]);
    vals.sort(function (a, b) { return a - b; });
    var hiT = vals.length ? vals[Math.floor(vals.length * hiFrac)] : 1, loT; if (G.__dbgT) G.__dbgT.push([hiT, vals.length]); if (floor && hiT < floor) hiT = floor; loT = hiT * 0.5;
    var E = new Uint8Array(n), st = [];
    for (i = 0; i < n; i++) if (nms[i] >= hiT && !E[i]) { E[i] = 1; st.push(i); while (st.length) { var c = st.pop(); for (q = 0; q < 8; q++) { var j = c + N8[q](w); if (j > 0 && j < n && !E[j] && nms[j] >= loT) { E[j] = 1; st.push(j); } } } }
    var seen = new Uint8Array(n), chains = [];
    function walk(s) {
      var out = [s], c = s, best, bm, q, j, guard = 0;
      while (guard++ < 5000) {
        best = -1; bm = 0;
        for (q = 0; q < 8; q++) { j = c + N8[q](w); if (j > 0 && j < n && E[j] && !seen[j] && nms[j] + (q < 4 ? 0.001 : 0) > bm) { bm = nms[j] + (q < 4 ? 0.001 : 0); best = j; } }
        if (best < 0) break;
        seen[best] = 1; out.push(best); c = best;
      }
      return out;
    }
    for (i = 0; i < n; i++) if (E[i] && !seen[i]) {
      seen[i] = 1; var f = walk(i), b = walk(i); b.shift(); b.reverse();
      var ch = b.concat(f); if (ch.length < minLen) continue;
      var sm = 0; for (q = 0; q < ch.length; q++) sm += nms[ch[q]];
      chains.push({ pts: ch.map(function (c) { return [c % w + 0.5, (c / w | 0) + 0.5]; }), len: ch.length, str: sm / ch.length });
    }
    var ss = chains.map(function (c) { return c.str; }).sort(function (a, b) { return a - b; }), ms = ss.length ? ss[Math.floor((ss.length - 1) * 0.85)] : 1;
    chains.forEach(function (c) { c.str = Math.min(1, c.str / (ms || 1)); });
    return chains;
  }

  /* the lines worth drawing inside the subject: thin dark things (lash lines, nostrils, creases, whiskers) and the edges between tones */
  function lines(A) {
    var w = A.w, h = A.h, n = w * h, sc = A.sc, V = blur(A.E, w, h, 1.3 * sc), M = A.M, Mb = A.Mb, x, y, i, q;
    var mag = new Float32Array(n), dir = new Uint8Array(n), jxx = new Float32Array(n), jyy = new Float32Array(n), jxy = new Float32Array(n);
    for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
      i = y * w + x;
      var gx = V[i - w + 1] + 2 * V[i + 1] + V[i + w + 1] - V[i - w - 1] - 2 * V[i - 1] - V[i + w - 1];
      var gy = V[i + w - 1] + 2 * V[i + w] + V[i + w + 1] - V[i - w - 1] - 2 * V[i - w] - V[i - w + 1];
      mag[i] = Math.hypot(gx, gy); jxx[i] = gx * gx; jyy[i] = gy * gy; jxy[i] = gx * gy;
      var a = Math.atan2(gy, gx) * 4 / Math.PI; dir[i] = ((Math.round(a) % 4) + 4) % 4;
    }
    var sg = Math.max(w, h) * 0.014; jxx = blur(jxx, w, h, sg); jyy = blur(jyy, w, h, sg); jxy = blur(jxy, w, h, sg);
    A.ori = new Float32Array(n); A.coh = new Float32Array(n); A.tex = new Float32Array(n);
    var en = [];
    for (i = 0; i < n; i++) {
      A.ori[i] = 0.5 * Math.atan2(2 * jxy[i], jxx[i] - jyy[i]) + Math.PI / 2;
      A.coh[i] = Math.sqrt((jxx[i] - jyy[i]) * (jxx[i] - jyy[i]) + 4 * jxy[i] * jxy[i]) / (jxx[i] + jyy[i] + 1e-4);
      if (i % 7 === 0 && M[i] > 0.5) en.push(jxx[i] + jyy[i]);
    }
    en.sort(function (a, b) { return a - b; });
    var e90 = en.length ? en[Math.floor(en.length * 0.9)] : 1;
    /* how busy the surface is: fur and hair are, skin and cloth are not */
    for (i = 0; i < n; i++) A.tex[i] = Math.sqrt(clamp((jxx[i] + jyy[i]) / (e90 + 1e-6), 0, 1));
    var nms = new Float32Array(n), OFF = [1, w + 1, w, w - 1], inner = A.whole ? 0.5 : 0.9, o;
    for (y = 2; y < h - 2; y++) for (x = 2; x < w - 2; x++) {
      i = y * w + x; if (Mb[i] < inner || M[i] < 0.5) continue;
      o = OFF[dir[i]]; if (mag[i] >= mag[i + o] && mag[i] > mag[i - o]) nms[i] = mag[i];
    }
    var edges = trace(nms, w, h, 0.83, Math.round(12 * sc));
    /* valleys of the light: where the picture is darker than both sides */
    var g = blur(A.L, w, h, 1.25 * sc), rv = new Float32Array(n), rd = new Uint8Array(n), rn = new Float32Array(n);
    for (y = 2; y < h - 2; y++) for (x = 2; x < w - 2; x++) {
      i = y * w + x; if (Mb[i] < inner || M[i] < 0.5) continue;
      var lxx = g[i + 1] - 2 * g[i] + g[i - 1], lyy = g[i + w] - 2 * g[i] + g[i - w], lxy = (g[i + w + 1] - g[i + w - 1] - g[i - w + 1] + g[i - w - 1]) / 4;
      var l1 = (lxx + lyy) / 2 + Math.sqrt((lxx - lyy) * (lxx - lyy) / 4 + lxy * lxy);
      if (l1 < 0.0035) continue;
      rv[i] = l1; a = 0.5 * Math.atan2(2 * lxy, lxx - lyy) * 4 / Math.PI; rd[i] = ((Math.round(a) % 4) + 4) % 4;
    }
    for (y = 2; y < h - 2; y++) for (x = 2; x < w - 2; x++) {
      i = y * w + x; if (!rv[i]) continue;
      o = OFF[rd[i]]; if (rv[i] >= rv[i + o] && rv[i] > rv[i - o]) rn[i] = rv[i];
    }
    var ridges = trace(rn, w, h, 0.68, Math.round(8 * sc), 0.0135);   /* a crease has to be a crease: on a smooth thing the faintest wrinkles of its skin are left out */
    /* an edge that runs along a dark line says the same thing twice: keep the line */
    var occ = new Uint8Array(n);
    ridges.forEach(function (c) { c.kind = 1; c.pts.forEach(function (p) { var px = p[0] | 0, py = p[1] | 0, u, v; for (v = -2; v <= 2; v++) for (u = -2; u <= 2; u++) if (px + u >= 0 && px + u < w && py + v >= 0 && py + v < h) occ[(py + v) * w + px + u] = 1; }); });
    edges = edges.filter(function (c) { var k = 0; c.pts.forEach(function (p) { if (occ[(p[1] | 0) * w + (p[0] | 0)]) k++; }); c.kind = 0; return k < c.len * 0.5; });
    var all = ridges.concat(edges);
    /* a short line that curls back on itself and is not among the darkest is the grain of a surface, a speckle or a pore: it is left out */
    all = all.filter(function (c) {
      var p = c.pts, L = 0, i; for (i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
      c.tau = L > 0 ? Math.hypot(p[p.length - 1][0] - p[0][0], p[p.length - 1][1] - p[0][1]) / L : 1;
      return !(c.tau < 0.66 && L < 64 * sc && c.str < 0.82);
    });
    all.forEach(function (c) {
      c.score = c.len / sc * (0.35 + c.str) * (c.kind ? 1.5 : 1);
      var d = dp(c.pts, 0.7); c.pts = smoothLoop(d.length > 2 ? resampleLoop(d, 2, false) : c.pts, 3, false);
    });
    all.sort(function (a, b) { return b.score - a.score; });
    A.lines = all.slice(0, 470);
  }
  var N8 = [function () { return 1; }, function () { return -1; }, function (w) { return w; }, function (w) { return -w; }, function (w) { return w + 1; }, function (w) { return w - 1; }, function (w) { return -w + 1; }, function (w) { return -w - 1; }];

  /* ---------- making strokes ---------- */
  function strokeLen(a) { var L = 0, i; for (i = 3; i < a.length; i += 3) L += Math.hypot(a[i] - a[i - 3], a[i + 1] - a[i - 2]); return L; }
  /* put one stroke ([{x,y,p}]) into the pack */
  function emit(S, pts, tool, layer) {
    var pk = S.pk, i; pk.begin(pk.toolIndex(tool), layer == null ? 1 : layer);
    for (i = 0; i < pts.length; i++) pk.pt(pts[i].x, pts[i].y, pts[i].p);
    pk.end();
  }
  /* a hand-drawn straight line in design px, a little past both ends */
  /* A pen cannot be rubbed out, so a plan in pen is a row of short touches instead of a line. pts: a stroke as human() made it. */
  function touches(S, pts, tool) {
    var i = 0, n = pts.length, a, run, lim;
    while (i < n - 1) {
      run = [pts[i]]; a = 0; lim = S.dash * (0.3 + 0.3 * S.r());
      while (i < n - 1 && a < lim) { i++; a += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); run.push(pts[i]); }
      if (run.length > 1) emit(S, run, tool, 0);
      a = 0; lim = S.dash * (1.3 + 0.8 * S.r());
      while (i < n - 1 && a < lim) { i++; a += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); }
    }
  }
  function ruled(S, x1, y1, x2, y2, o) {
    var L = Math.hypot(x2 - x1, y2 - y1) || 1, ov = o.over == null ? 0 : o.over, ux = (x2 - x1) / L, uy = (y2 - y1) / L;
    var pts = P.human(P.line(x1 - ux * ov, y1 - uy * ov, x2 + ux * ov, y2 + uy * ov), { press: o.press, wobble: o.wobble == null ? 0.55 : o.wobble, taper: o.taper || 9, bow: (S.r() - 0.5) * L * 0.012, seed: S.seed++, step: S.dash ? 1.6 : 3 });
    if (S.dash && !o.layer) touches(S, pts, o.tool); else emit(S, pts, o.tool, o.layer || 0);
  }
  function curve(S, ideal, o) {
    if (ideal.length < 2) return;
    var pts = P.human(ideal, { press: o.press, wobble: o.wobble == null ? 0.4 : o.wobble, taper: o.taper || 6, seed: S.seed++, step: 2 }), i, mx = 0;
    if (o.weight) for (i = 0; i < pts.length; i++) { pts[i].p = clamp(pts[i].p * o.weight(pts[i].x, pts[i].y), 0.03, 1); if (pts[i].p > mx) mx = pts[i].p; }
    if (o.weight && mx < (o.floor || 0)) return;
    if (S.dash && o.layer === 0) touches(S, pts, o.tool); else emit(S, pts, o.tool, o.layer == null ? 1 : o.layer);
  }

  /* the outline as a run of separate strokes: lifted at corners, left out where the subject leaves the page */
  function outline(S, A, lp, o) {
    var w = A.w, h = A.h, K = A.K, n = lp.length, i, edge = new Uint8Array(n), any = -1, k = 4;
    for (i = 0; i < n; i++) { edge[i] = lp[i][0] < 3.2 || lp[i][1] < 3.2 || lp[i][0] > w - 3.2 || lp[i][1] > h - 3.2 ? 1 : 0; if (edge[i] && any < 0) any = i; }
    var turn = new Float32Array(n);
    for (i = 0; i < n; i++) {
      var a = lp[(i - k + n) % n], b = lp[i], c = lp[(i + k) % n];
      turn[i] = Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])));
    }
    var start = any >= 0 ? any : 0, run = [], maxLen = (o.maxLen || 150) / K / 1.5, count = 0;
    function close() {
      if (run.length >= 4) { curve(S, run.map(function (p) { return { x: p[0] * K, y: p[1] * K }; }), o); count++; }
      run = [];
    }
    for (var j = 0; j <= n; j++) {
      i = (start + j) % n;
      if (edge[i]) { close(); continue; }
      run.push(lp[i]);
      var corner = turn[i] > 0.95 && turn[i] >= turn[(i + 1) % n] && turn[i] >= turn[(i - 1 + n) % n];
      if (run.length > 5 && (corner || run.length > maxLen * (0.7 + 0.6 * S.r()))) { var last = lp[i]; close(); run.push(last); }
    }
    close();
    return count;
  }

  /* ---------- tone, laid in strokes ---------- */
  /* How dark a tool makes the paper when it hatches at a given spacing, for 16 pressures. Measured by doing it. */
  var TAB = {};
  function toneTable(t, gap, tip) {
    t = P.tool(t); tip = tip || TIPS.fill;
    var key = t._id + ':' + Math.round(gap * 20) + ':' + Math.round(tip * 100); if (TAB[key]) return TAB[key];
    var N = 56, L = new P.Layer(N, N), sf = P.surface(L, 1, 1, tip), tab = new Float32Array(17), pk, i, o, a, s, x, y, c = 0.5, sn = 0.866;
    for (i = 1; i <= 16; i++) {
      pk = new P.Pack([t]); L.wipe();
      for (o = -N; o < N; o += gap) { pk.begin(0, 1); pk.pt(N / 2 - sn * o - c * N, N / 2 + c * o - sn * N, i / 16); pk.pt(N / 2 - sn * o + c * N, N / 2 + c * o + sn * N, i / 16); pk.end(); }
      sf.pack(pk, 0, pk.n); a = L.inks[0].a; s = 0;
      for (y = 12; y < 44; y++) for (x = 12; x < 44; x++) s += a[y * N + x];
      tab[i] = s / 1024;
    }
    return (TAB[key] = tab);
  }
  /* the pressure that gives a wanted tone */
  function pressFor(tab, a) {
    var i; if (a <= tab[1]) return a / (tab[1] || 1e-6) / 16;
    for (i = 2; i <= 16; i++) if (a <= tab[i]) return (i - 1 + (a - tab[i - 1]) / (tab[i] - tab[i - 1] || 1e-6)) / 16;
    return 1;
  }

  /* The easel: the sheet as the planner sees it. F holds the fields strokes are steered by:
     w, h, M (where strokes may go), ori (which way the surface runs), coh (how surely), tex (how busy). */
  function Easel(F, pk, r) {
    var n = F.w * F.h;
    this.w = F.w; this.h = F.h; this.F = F; this.pk = pk; this.r = r; this.occ = new Int32Array(n); this.ser = 1;
    this.L = new P.Layer(F.w, F.h); this.done = pk.n; this.want = new Float32Array(n);
    this.sf = { line: P.surface(this.L, 1, 1, TIPS.line), fill: P.surface(this.L, 1, 1, TIPS.fill) };
  }
  /* put the strokes made since last time on the easel's own sheet (or pass over them) */
  Easel.prototype.lay = function (role) { var pk = this.pk; if (role && role !== 'guide' && pk.n > this.done) this.sf[role].pack(pk, this.done, pk.n); this.done = pk.n; };
  /* how dark (or how chalked) the sheet is now, a little out of focus */
  Easel.prototype.tone = function (light) {
    var n = this.w * this.h, out = new Float32Array(n), inks = this.L.inks, k, i, a, any = false;
    for (k = 0; k < inks.length; k++) {
      if ((inks[k].lum > 128) !== !!light) continue; a = inks[k].a;
      if (!any) { out.set(a); any = true; } else for (i = 0; i < n; i++) out[i] += a[i] * (1 - out[i]);
    }
    return any ? blur(out, this.w, this.h, 1.25) : out;
  };

  /* One pass of hatching. want: the share of the paper this pass should cover at each pixel.
     o: tool, angle (degrees), gap (px between strokes), len [shortest, longest], flow (how far strokes turn to follow the surface, 0..1),
        dev (how far, in radians, a stroke may turn from the pass's own angle: 1.6 lets it follow the surface whichever way that runs),
        thr (start a stroke where want is above this), even (one fixed pressure, for a flat tone), pmin, pmax, layer, min (shortest stroke kept), tip */
  var DEV = 1.0, ST = 1.25;
  function hatchTone(E, want, o) {
    var F = E.F, w = E.w, h = E.h, M = o.mask || F.M, ori = F.ori, coh = F.coh, tex = F.tex, r = E.r, pk = E.pk, occ = E.occ;
    var th = o.angle * Math.PI / 180, dx = Math.cos(th), dy = -Math.sin(th), nx = -dy, ny = dx, gap = o.gap, base = Math.atan2(dy, dx);
    var tab = toneTable(o.tool, gap, o.tip), ti = pk.toolIndex(o.tool), layer = o.layer == null ? 1 : o.layer;
    var thr = o.thr == null ? 0.04 : o.thr, stopAt = thr * 0.5, Lmin = o.len[0], Lmax = o.len[1], minLen = o.min || 4, fl = ori ? o.flow || 0 : 0, mth = o.inside == null ? 0.5 : o.inside;
    var pmin = o.pmin == null ? 0.03 : o.pmin, pmax = o.pmax == null ? 1 : o.pmax, even = o.even || 0, tl = o.taper || 5, dev = o.dev || DEV, turn = o.turn || 0.5;
    var rho = gap * 0.5, R = Math.ceil(rho), ou = [], ov = [], u, v, i, li = 0;
    for (v = -R; v <= R; v++) for (u = -R; u <= R; u++) if (u * u + v * v <= rho * rho + 0.01) { ou.push(u); ov.push(v); }
    var X = [], Y = [], Q = [], off = [0], keys = [], no = ou.length;
    var cs = [[0, 0], [w, 0], [0, h], [w, h]], omin = 1e9, omax = -1e9, tmin = 1e9, tmax = -1e9;
    for (i = 0; i < 4; i++) { var oo = cs[i][0] * nx + cs[i][1] * ny, tt = cs[i][0] * dx + cs[i][1] * dy; omin = Math.min(omin, oo); omax = Math.max(omax, oo); tmin = Math.min(tmin, tt); tmax = Math.max(tmax, tt); }
    /* the order of work: the sheet in patches a few strokes long, rows of patches there and back, and inside a patch
       the strokes side by side, so the hand shades one small area and moves on to the one beside it */
    var cw = o.patch || Math.max(Lmax * 2.4, Math.max(w, h) * 0.07), chh = cw * 0.8, ncx = Math.ceil(w / cw) + 1, pat;
    occ.fill(0);
    for (var of = omin + gap * (0.3 + 0.4 * r()); of < omax; of += gap, li++) {
      var jo = of + (r() - 0.5) * gap * 0.3, t = tmin, x, y, pi, ser, L, s, d, fx, fy, n0, k, wv, dl, wg, tg, ab, ix, iy, q, cnt, len, pj, tp, p, sx, sy, ex, ey, cyi, cxi, a2;
      while (t <= tmax) {
        x = nx * jo + dx * t; y = ny * jo + dy * t;
        if (x < 0 || y < 0 || x >= w || y >= h) { t += 1; continue; }
        pi = (y | 0) * w + (x | 0);
        if (M[pi] <= mth || want[pi] < thr || occ[pi]) { t += 1; continue; }
        ser = ++E.ser; L = lerp(Lmin, Lmax, r()); s = 0; ab = (r() - 0.5) * 0.09; d = base + ab; fx = x; fy = y; n0 = X.length; k = 0;
        for (;;) {
          if (fx < 0 || fy < 0 || fx >= w || fy >= h) break;
          ix = fx | 0; iy = fy | 0; pi = iy * w + ix; wv = want[pi];
          if (k > 0 && (M[pi] <= mth || wv < stopAt || (occ[pi] && occ[pi] !== ser))) break;
          X.push(fx); Y.push(fy); Q.push(wv);
          for (q = 0; q < no; q++) { u = ix + ou[q]; v = iy + ov[q]; if (u >= 0 && v >= 0 && u < w && v < h) occ[v * w + u] = ser; }
          if (s >= L) break;
          if (fl) {
            dl = ori[pi] - base; dl -= Math.PI * Math.round(dl / Math.PI); wg = coh[pi] * 1.6; if (wg > 1) wg = 1;
            tg = base + ab + (dl < -dev ? -dev : dl > dev ? dev : dl) * wg * fl * (tex ? 0.35 + 0.65 * sstep(0.2, 0.6, tex[pi]) : 1);
            if (k === 0 && o.dev) d = tg; else d += (tg - d) * turn;
          }
          fx += Math.cos(d) * ST; fy += Math.sin(d) * ST; s += ST; k++;
        }
        cnt = X.length - n0; len = (cnt - 1) * ST;
        if (len < minLen) { X.length = n0; Y.length = n0; Q.length = n0; t += 1.5; continue; }
        pj = 0.9 + 0.2 * r(); sx = X[n0]; sy = Y[n0]; ex = X[n0 + cnt - 1]; ey = Y[n0 + cnt - 1];
        /* thin the points to one every two steps, and turn wanted tone into pressure */
        a2 = n0;
        for (k = 0; k < cnt; k++) {
          if (k % 2 && k !== cnt - 1) continue;
          s = k * ST; tp = 0.42 + Math.min(s, len - s) / tl; if (tp > 1) tp = 1;
          p = even ? even : pressFor(tab, Q[n0 + k]); if (p < pmin) p = pmin; else if (p > pmax) p = pmax;
          X[a2] = X[n0 + k]; Y[a2] = Y[n0 + k]; Q[a2] = p * tp * pj; a2++;
        }
        X.length = a2; Y.length = a2; Q.length = a2; off.push(a2);
        cyi = ((sy + ey) / 2 / chh) | 0; cxi = ((sx + ex) / 2 / cw) | 0; pat = cyi * ncx + (cyi % 2 ? ncx - 1 - cxi : cxi);
        keys.push(pat * 1e9 + (pat % 2 ? 9999 - li : li) * 1e5 + (li % 2 ? tmax - t : t - tmin));
        t = Math.max(t + 1, ex * dx + ey * dy + r() * 2.4 - 0.6);
      }
    }
    var ns = keys.length, order = new Uint32Array(ns), K = F.K || 1, j, a, b;
    for (i = 0; i < ns; i++) order[i] = i;
    Array.prototype.sort.call(order, function (p1, p2) { return keys[p1] - keys[p2]; });
    for (i = 0; i < ns; i++) {
      j = order[i]; a = off[j]; b = off[j + 1]; pk.begin(ti, layer);
      for (k = a; k < b; k++) pk.pt(X[k] * K, Y[k] * K, Q[k]);
      pk.end();
    }
    return ns;
  }

  /* One pass of dots, for a pen: more of them where more dark is wanted, none where there is enough.
     o: tool, thr (leave alone what wants less than this), mask */
  function dotTone(E, want, o) {
    var F = E.F, w = E.w, h = E.h, M = o.mask || F.M, r = E.r, pk = E.pk, ti = pk.toolIndex(o.tool), K = F.K || 1, layer = o.layer == null ? 1 : o.layer;
    var rad = P.tool(o.tool)._r[256] * TIPS.fill, per = Math.PI * rad * rad, g = Math.max(0.8, rad * 2.05), ca = g * g * 0.87, thr = o.thr == null ? 0.03 : o.thr;
    var X = [], Y = [], Q = [], keys = [], x, y, px, py, i, v, row = 0, cw = Math.max(w, h) * 0.07, chh = cw * 0.8, ncx = Math.ceil(w / cw) + 1, cyi, cxi, pat, ns, order, j;
    for (y = g / 2; y < h; y += g * 0.87, row++) for (x = (row % 2) * g / 2 + g / 4; x < w; x += g) {
      i = (y | 0) * w + (x | 0); v = want[i]; if (v < thr || M[i] <= 0.5) continue;
      if (r() > v * ca / per) continue;
      px = x + (r() - 0.5) * g * 0.86; py = y + (r() - 0.5) * g * 0.86; if (px < 0 || py < 0 || px >= w || py >= h) continue;
      cyi = (py / chh) | 0; cxi = (px / cw) | 0; pat = cyi * ncx + (cyi % 2 ? ncx - 1 - cxi : cxi);
      X.push(px); Y.push(py); Q.push(0.72 + 0.28 * r()); keys.push(pat * 1e9 + row * 1e5 + (row % 2 ? w - px : px));
    }
    ns = X.length; order = new Uint32Array(ns);
    for (i = 0; i < ns; i++) order[i] = i;
    Array.prototype.sort.call(order, function (p1, p2) { return keys[p1] - keys[p2]; });
    for (i = 0; i < ns; i++) { j = order[i]; pk.begin(ti, layer); pk.pt(X[j] * K, Y[j] * K, Q[j]); pk.end(); }
    return ns;
  }

  /* ---------- the order the marks of a step are made in ----------
     Marks are planned a tone or a line at a time and come out scattered over the sheet. A hand does not work that way: it
     makes a mark, then the one beside it, back and forth over a patch, and moves on when the patch is done. So the marks
     [a, b) of a pack are put in an order in which each begins near where the last one ended, and a mark is turned end for
     end where that end is the nearer. Only marks of one pigment on one layer change places with each other: they darken
     the paper alike in whatever order they are made, so the finished drawing does not change.
     top: begin with the mark highest on the sheet (shading), not with the first one planned (lines, the most telling first).
     at: where the point was before, [x, y]: the work begins beside it. → where the point is at the end. */
  /* marks [a, b) of a pack: how long they are in all from end to end, the length a quarter of them exceed, and how much paper
     they cover, counted in squares */
  function measure(pk, a, b) {
    var off = pk.off, xy = pk.xy, n = b - a, ln = new Float32Array(n), i, j, k, l, sum = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, CS = 6, gw, seen, area = 0, st, u, v, q, ax, ay, bx, by;
    for (i = 0; i < n; i++) { j = off[a + i]; k = off[a + i + 1] - 1; ax = xy[j * 2] / 16; ay = xy[j * 2 + 1] / 16; bx = xy[k * 2] / 16; by = xy[k * 2 + 1] / 16; sum += ln[i] = Math.hypot(bx - ax, by - ay); x0 = Math.min(x0, ax, bx); y0 = Math.min(y0, ay, by); x1 = Math.max(x1, ax, bx); y1 = Math.max(y1, ay, by); }
    gw = Math.floor((x1 - x0) / CS) + 1; seen = new Uint8Array(gw * (Math.floor((y1 - y0) / CS) + 1));
    for (i = 0; i < n; i++) { j = off[a + i]; k = off[a + i + 1] - 1; ax = xy[j * 2] / 16; ay = xy[j * 2 + 1] / 16; bx = xy[k * 2] / 16; by = xy[k * 2 + 1] / 16; st = Math.max(1, Math.ceil(ln[i] / 4)); for (l = 0; l <= st; l++) { u = Math.floor((ax + (bx - ax) * l / st - x0) / CS); v = Math.floor((ay + (by - ay) * l / st - y0) / CS); q = v * gw + u; if (!seen[q]) { seen[q] = 1; area += CS * CS; } } }
    ln.sort();
    return { ink: sum, len75: n ? ln[(n * 0.75) | 0] : 0, area: area };
  }
  /* how long a step of n shading marks is played for, in ms, at the usual speed */
  function fillMs(n) { return Math.min(11500, 3400 + Math.sqrt(n) * 62); }
  function tour(pk, a, b, top, at, S) {
    var n = b - a, i, t, ky, g, gi, groups = [], gkey = {}, cache = {}, w = 0;
    if (n < 3 && !S) return at;
    for (i = a; i < b; i++) { t = pk.tool[i]; ky = pk.layer[i] + '|' + (cache[t] || (cache[t] = P.tool(pk.tools[t])._key)); g = gkey[ky]; if (!g) { g = gkey[ky] = []; groups.push(g); } g.push(i); }
    var ord = new Int32Array(n), rv = new Uint8Array(n);
    /* marks too many to be followed one by one are laid in lanes; where the point can be seen to make each mark, they are walked */
    for (gi = 0; gi < groups.length; gi++) { if (S) lanes(pk, groups[gi], ord, rv, w, S); else at = walk(pk, groups[gi], ord, rv, w, at, top); w += groups[gi].length; }
    /* the marks, written back in that order */
    var off = pk.off, xy = pk.xy, p0 = off[a], p1 = off[b], X = xy.slice(p0 * 2, p1 * 2), Pr = pk.pr.slice(p0, p1), O = off.slice(a, b + 1), Tl = pk.tool.slice(a, b), Ly = pk.layer.slice(a, b), z, za, zb;
    w = p0;
    for (t = 0; t < n; t++) {
      i = ord[t] - a; za = O[i] - p0; zb = O[i + 1] - p0; off[a + t] = w; pk.tool[a + t] = Tl[i]; pk.layer[a + t] = Ly[i];
      if (rv[t]) for (z = zb - 1; z >= za; z--) { xy[w * 2] = X[z * 2]; xy[w * 2 + 1] = X[z * 2 + 1]; pk.pr[w] = Pr[z]; w++; }
      else for (z = za; z < zb; z++) { xy[w * 2] = X[z * 2]; xy[w * 2 + 1] = X[z * 2 + 1]; pk.pr[w] = Pr[z]; w++; }
    }
    return at;
  }
  /* ---------- shading in lanes ----------
     Where a step has more marks than the point can be seen to make one by one, the hand does what it does on paper when it
     shades fast: it runs along its own strokes, a few of them at a time. The sheet is cut into lanes that lie the way the
     strokes run, each a few strokes wide. The point goes up one lane and down the next, and every mark in a lane grows as
     the point passes along it, so nothing appears anywhere but beside the point.
     Lengths here are in the plan's own units, for a photo read at 900 on its long side (S.u is 1; less for a smaller one).
     On a desk such a unit is about 0.65 px.
     Marks idx of a pack are put in that order, written as walk writes them. S gathers the way for the whole step: wr (how wide
     a lane is), gap (how long a bare stretch ends a run), path (length so far, x, y, down), ta and tb (the length at which each
     mark begins and ends), len (the length so far), at (where the point is), u (see above). */
  var LOPT = typeof process !== 'undefined' && process.env && process.env.LOPT ? JSON.parse(process.env.LOPT) : {};
  function lanes(pk, idx, ord, rv, w, S) {
    var n = idx.length, off = pk.off, xy = pk.xy, i, j, q, t, l, a2, C = 0, Sn = 0, d, best, bc, u, v, k, p, e;
    var ax = new Float32Array(n), ay = new Float32Array(n), bx = new Float32Array(n), by = new Float32Array(n), ua = new Float32Array(n), ub = new Float32Array(n), lat = new Float32Array(n), lo = new Float32Array(n), hi = new Float32Array(n);
    for (i = 0; i < n; i++) {
      j = off[idx[i]]; ax[i] = xy[j * 2] / 16; ay[i] = xy[j * 2 + 1] / 16; j = off[idx[i] + 1] - 1; bx[i] = xy[j * 2] / 16; by[i] = xy[j * 2 + 1] / 16;
      l = Math.hypot(bx[i] - ax[i], by[i] - ay[i]);
      if (l > 0.5) { a2 = 2 * Math.atan2(by[i] - ay[i], bx[i] - ax[i]); C += l * Math.cos(a2); Sn += l * Math.sin(a2); }
    }
    /* the way most of the strokes run: the lanes lie that way */
    var th = S.th == null ? Math.atan2(Sn, C) / 2 : S.th, dx = Math.cos(th), dy = Math.sin(th), s0 = 1e9, Wr = S.wr, G = S.gap, U = S.u;
    for (i = 0; i < n; i++) {
      ua[i] = ax[i] * dx + ay[i] * dy; ub[i] = bx[i] * dx + by[i] * dy; lat[i] = ((ay[i] + by[i]) * dx - (ax[i] + bx[i]) * dy) / 2;
      lo[i] = Math.min(ua[i], ub[i]); hi[i] = Math.max(ua[i], ub[i]); if (lat[i] < s0) s0 = lat[i];
    }
    var li = new Int32Array(n), order = new Int32Array(n);
    for (i = 0; i < n; i++) { li[i] = Math.floor((lat[i] - s0) / Wr); order[i] = i; }
    Array.prototype.sort.call(order, function (p1, p2) { return li[p1] - li[p2] || lo[p1] - lo[p2]; });
    /* a lane is cut into runs where the shading stops for a stretch */
    var rs = [0], reach = hi[order[0]], R;
    for (t = 1; t < n; t++) { i = order[t]; if (li[i] !== li[order[t - 1]] || lo[i] - reach > G) { rs.push(t); reach = hi[i]; } else if (hi[i] > reach) reach = hi[i]; }
    R = rs.length; rs.push(n);
    /* each run: how far it reaches along the lane, and where in the lane's width its two ends lie */
    var U0 = new Float32Array(R), U1 = new Float32Array(R), X0 = new Float32Array(R), Y0 = new Float32Array(R), X1 = new Float32Array(R), Y1 = new Float32Array(R), l0, l1, c0, c1;
    for (q = 0; q < R; q++) {
      u = 1e9; v = -1e9; for (t = rs[q]; t < rs[q + 1]; t++) { i = order[t]; if (lo[i] < u) u = lo[i]; if (hi[i] > v) v = hi[i]; }
      l0 = l1 = c0 = c1 = 0; for (t = rs[q]; t < rs[q + 1]; t++) { i = order[t]; if (lo[i] < u + 15 * U) { l0 += lat[i]; c0++; } if (hi[i] > v - 15 * U) { l1 += lat[i]; c1++; } }
      l0 /= c0; l1 /= c1; U0[q] = u; U1[q] = v; X0[q] = u * dx - l0 * dy; Y0[q] = u * dy + l0 * dx; X1[q] = v * dx - l1 * dy; Y1[q] = v * dy + l1 * dx;
    }
    /* the runs in turn, each begun from the end nearer to where the last one stopped */
    var used = new Uint8Array(R), sq = [], sr = [], cx, cy, r2, da, db;
    if (S.at) { cx = S.at[0]; cy = S.at[1]; }
    else { bc = 1e18; for (q = 0; q < R; q++) { d = Y0[q] + 0.35 * X0[q]; if (d < bc) { bc = d; cx = X0[q]; cy = Y0[q]; } d = Y1[q] + 0.35 * X1[q]; if (d < bc) { bc = d; cx = X1[q]; cy = Y1[q]; } } }
    for (r2 = 0; r2 < R; r2++) {
      best = -1; bc = 1e18;
      for (q = 0; q < R; q++) { if (used[q]) continue; da = Math.hypot(X0[q] - cx, Y0[q] - cy); db = Math.hypot(X1[q] - cx, Y1[q] - cy); if (da < bc) { bc = da; best = q * 2; } if (db < bc) { bc = db; best = q * 2 + 1; } }
      q = best >> 1; used[q] = 1; sq.push(q); sr.push(best & 1); if (best & 1) { cx = X0[q]; cy = Y0[q]; } else { cx = X1[q]; cy = Y1[q]; }
    }
    /* a run, or a few together, left behind and gone back for is put in where the way passes nearest to it */
    function inX(z) { return sr[z] ? X1[sq[z]] : X0[sq[z]]; } function inY(z) { return sr[z] ? Y1[sq[z]] : Y0[sq[z]]; }
    function exX(z) { return sr[z] ? X0[sq[z]] : X1[sq[z]]; } function exY(z) { return sr[z] ? Y0[sq[z]] : Y1[sq[z]]; }
    function hop(z1, z2) { return Math.hypot(inX(z2) - exX(z1), inY(z2) - exY(z1)); }
    var far = Wr * 2.5 + 15 * U, pass, moved, gain, base, fw, bw, bk, bdir, cq, cr, guard = R * 3 + 20;
    if (R > 2 && R < 4000 && LOPT.mend !== 0) for (pass = 0; pass < 3; pass++) {
      moved = 0;
      for (p = 1; p < R && guard > 0; p++) {
        if (hop(p - 1, p) < far) continue;
        e = p; while (e + 1 < R && e - p < 7 && hop(e, e + 1) < far) e++;
        gain = hop(p - 1, p) + (e + 1 < R ? hop(e, e + 1) - hop(p - 1, e + 1) : 0);
        if (gain < 2) continue; bc = gain - 1; bk = -1;
        for (k = 0; k < R; k++) {
          if (k >= p - 1 && k <= e) continue;
          base = k + 1 < R ? hop(k, k + 1) : 0;
          fw = Math.hypot(inX(p) - exX(k), inY(p) - exY(k)) + (k + 1 < R ? Math.hypot(inX(k + 1) - exX(e), inY(k + 1) - exY(e)) : 0) - base;
          bw = Math.hypot(exX(e) - exX(k), exY(e) - exY(k)) + (k + 1 < R ? Math.hypot(inX(k + 1) - inX(p), inY(k + 1) - inY(p)) : 0) - base;
          if (fw < bc) { bc = fw; bk = k; bdir = 0; } if (bw < bc) { bc = bw; bk = k; bdir = 1; }
        }
        if (bk < 0) continue;
        cq = sq.splice(p, e - p + 1); cr = sr.splice(p, e - p + 1);
        if (bdir) { cq.reverse(); cr.reverse(); for (k = 0; k < cr.length; k++) cr[k] ^= 1; }
        k = bk < p ? bk + 1 : bk + 1 - cq.length;
        Array.prototype.splice.apply(sq, [k, 0].concat(cq)); Array.prototype.splice.apply(sr, [k, 0].concat(cr));
        moved++; guard--;
      }
      if (!moved) break;
    }
    /* the way along each run, and when each of its marks is begun and ended */
    var DU = 6, EZ = S.ez != null ? S.ez : LOPT.ez == null ? 1.1 : LOPT.ez, JT = (S.jit != null ? S.jit : LOPT.jit == null ? 6 : LOPT.jit) * U, HC = S.hc != null ? S.hc : LOPT.hc == null ? 9 : LOPT.hc, HK = S.hk != null ? S.hk : LOPT.hk || 0.5, DW = S.dwell != null ? S.dwell : LOPT.dwell == null ? 3 : LOPT.dwell, c = 0, mk, nv, du, sum, cnt, cl, dir, vx, vy, px, py, fx, f0, hl, us, ue, z, z0, z1, pos, lr, zn, wx, jt;
    function at(uu) { pos = du > 0 ? (dir > 0 ? uu - U0[q] : U1[q] - uu) / du : 0; pos = pos < 0 ? 0 : pos > nv - 1 ? nv - 1 : pos; z = Math.min(nv - 2, Math.floor(pos)); return cl[z] + (cl[z + 1] - cl[z]) * (pos - z); }
    for (r2 = 0; r2 < R; r2++) {
      q = sq[r2]; dir = sr[r2] ? -1 : 1; mk = Array.prototype.slice.call(order, rs[q], rs[q + 1]);
      if (dir < 0) mk.sort(function (p1, p2) { return hi[p2] - hi[p1]; });
      nv = Math.max(2, Math.ceil((U1[q] - U0[q]) / DU) + 1); du = (U1[q] - U0[q]) / (nv - 1); sum = new Float32Array(nv); cnt = new Float32Array(nv); cl = new Float32Array(nv);
      for (t = 0; t < mk.length; t++) { i = mk[t]; z0 = du > 0 ? Math.max(0, Math.floor((lo[i] - 4 - U0[q]) / du)) : 0; z1 = du > 0 ? Math.min(nv - 1, Math.ceil((hi[i] + 4 - U0[q]) / du)) : nv - 1; for (z = z0; z <= z1; z++) { sum[z] += lat[i]; cnt[z]++; } }
      for (z = 0, fx = NaN; z < nv; z++) { if (cnt[z]) fx = sum[z] /= cnt[z]; else sum[z] = fx; } for (z = nv - 1, fx = NaN; z >= 0; z--) { if (sum[z] === sum[z]) fx = sum[z]; else sum[z] = fx; }
      for (k = 0; k < 2; k++) for (z = 1, f0 = sum[0]; z < nv - 1; z++) { fx = sum[z]; sum[z] = (f0 + 2 * fx + sum[z + 1]) / 4; f0 = fx; }
      /* the point slows into the end of a run and gathers pace out of the start of one, as a hand does when it turns:
         over the first and last stretch of the way (zn long) the going takes up to EZ times as long */
      lr = (U1[q] - U0[q]); zn = Math.min((S.zn || LOPT.zn || 34) * U, lr / 2); wx = 0;
      for (z = 0; z < nv; z++) {
        v = dir > 0 ? z : nv - 1 - z; u = U0[q] + du * v; vx = u * dx - sum[v] * dy; vy = u * dy + sum[v] * dx;
        if (!z) {
          if (S.at) {
            hl = Math.hypot(vx - S.at[0], vy - S.at[1]); S.len += hl < 2 ? 0 : HC * U + HK * hl;
            if (S.path.length && hl < Math.min(2 * Wr + 9 * U, (LOPT.dn || 46) * U)) S.path[S.path.length - 1] = 1;   /* to the lane beside this one the point is not lifted */
          }
          cl[0] = 0;
        } else {
          d = Math.hypot(vx - px, vy - py); wx += d;
          k = zn > 1 ? (wx - d / 2 < zn ? 1 - (wx - d / 2) / zn : lr - (wx - d / 2) < zn ? 1 - (lr - (wx - d / 2)) / zn : 0) : 0;
          cl[z] = cl[z - 1] + d * (1 + EZ * (k > 0 ? k * k : 0));
        }
        S.path.push(S.len + cl[z], vx, vy, z < nv - 1 ? 1 : 0); px = vx; py = vy;
      }
      for (t = 0; t < mk.length; t++) {
        i = mk[t]; us = dir > 0 ? lo[i] : hi[i]; ue = dir > 0 ? hi[i] : lo[i];
        /* the marks of a lane do not all keep level with the point: each is a touch behind it, by its own amount */
        jt = JT * (((idx[i] * 2654435761) >>> 0) % 1000) / 1000;
        ord[w + c] = idx[i]; rv[w + c] = (dir > 0) === (ua[i] <= ub[i]) ? 0 : 1; S.ta.push(S.len + at(us) + jt); S.tb.push(S.len + at(ue) + jt); c++;
      }
      S.len += cl[nv - 1] + DW * U; S.at = [px, py]; S.runs++; S.along += cl[nv - 1];
    }
    if (LOPT.log > 1) console.log('  group n', n, 'runs', R, 'angle', (th * 180 / Math.PI).toFixed(0), 'coherence', (Math.hypot(C, Sn) / (function () { var t2 = 0; for (i = 0; i < n; i++) t2 += hi[i] - lo[i]; return t2 || 1; })()).toFixed(2));
  }
  /* marks idx of a pack, in the order a hand would make them: written into ord (which mark) and rv (turned end for end) from w on */
  function walk(pk, idx, ord, rv, w, at, top) {
    var n = idx.length, off = pk.off, xy = pk.xy, i, j, t, l, en;
    var ax = new Float32Array(n), ay = new Float32Array(n), bx = new Float32Array(n), by = new Float32Array(n), dx = new Float32Array(n), dy = new Float32Array(n);
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, LD = 6;
    for (i = 0; i < n; i++) {
      j = off[idx[i]]; ax[i] = xy[j * 2] / 16; ay[i] = xy[j * 2 + 1] / 16; j = off[idx[i] + 1] - 1; bx[i] = xy[j * 2] / 16; by[i] = xy[j * 2 + 1] / 16;
      l = Math.hypot(bx[i] - ax[i], by[i] - ay[i]); if (l > 0.01) { dx[i] = (bx[i] - ax[i]) / l; dy[i] = (by[i] - ay[i]) / l; }
      x0 = Math.min(x0, ax[i], bx[i]); y0 = Math.min(y0, ay[i], by[i]); x1 = Math.max(x1, ax[i], bx[i]); y1 = Math.max(y1, ay[i], by[i]);
    }
    var o = new Int32Array(n), r = new Uint8Array(n), best = 0, bc, d;
    /* where to begin: beside where the point was, else at the top of the sheet, else with the first mark planned */
    if (at) { bc = 1e18; for (en = 0; en < 2 * n; en++) { i = en >> 1; d = Math.hypot((en & 1 ? bx[i] : ax[i]) - at[0], (en & 1 ? by[i] : ay[i]) - at[1]); if (d < bc) { bc = d; best = en; } } }
    else if (top) { bc = 1e18; for (en = 0; en < 2 * n; en++) { i = en >> 1; d = (en & 1 ? by[i] : ay[i]) + 0.35 * (en & 1 ? bx[i] : ax[i]); if (d < bc) { bc = d; best = en; } } }
    if (n < 3) { for (t = 0; t < n; t++) { o[t] = t; r[t] = 0; } if (n) { i = best >> 1; if (i) { o[0] = i; o[i] = 0; } r[0] = best & 1; } }
    else {
      /* both ends of every mark, in the squares of a grid, so the nearest free end is found without looking at them all */
      var c = clamp(Math.sqrt((x1 - x0 + 1) * (y1 - y0 + 1) / (2 * n)) * 1.6, 3, 40), gw = Math.floor((x1 - x0) / c) + 1, gh = Math.floor((y1 - y0) / c) + 1;
      var cnt = new Int32Array(gw * gh + 1), cel = new Int32Array(2 * n), pos = new Int32Array(2 * n), ends = new Int32Array(2 * n), fill, cx = 0, cy = 0, px = 0, py = 0, cost, rr, gx, gy, xx, yy, q, edge, cc, last, oo;
      for (en = 0; en < 2 * n; en++) { i = en >> 1; gx = Math.floor(((en & 1 ? bx[i] : ax[i]) - x0) / c); gy = Math.floor(((en & 1 ? by[i] : ay[i]) - y0) / c); cel[en] = (gy > gh - 1 ? gh - 1 : gy) * gw + (gx > gw - 1 ? gw - 1 : gx); cnt[cel[en] + 1]++; }
      for (i = 0; i < gw * gh; i++) cnt[i + 1] += cnt[i];
      fill = cnt.slice(0, gw * gh);
      for (en = 0; en < 2 * n; en++) { pos[en] = fill[cel[en]]; ends[fill[cel[en]]++] = en; }
      for (t = 0; t < n; t++) {
        if (t) {
          gx = Math.floor((cx - x0) / c); gy = Math.floor((cy - y0) / c); gx = gx > gw - 1 ? gw - 1 : gx; gy = gy > gh - 1 ? gh - 1 : gy; best = -1; bc = 1e18;
          for (rr = 0; rr < gw + gh; rr++) {
            if ((rr - 1) * c > bc) break;
            for (yy = gy - rr; yy <= gy + rr; yy++) {
              if (yy < 0 || yy >= gh) continue; edge = yy === gy - rr || yy === gy + rr;
              for (xx = gx - rr; xx <= gx + rr; xx += edge ? 1 : 2 * rr || 1) {
                if (xx < 0 || xx >= gw) continue; cc = yy * gw + xx;
                for (q = cnt[cc]; q < fill[cc]; q++) {
                  en = ends[q]; i = en >> 1; d = Math.hypot((en & 1 ? bx[i] : ax[i]) - cx, (en & 1 ? by[i] : ay[i]) - cy);
                  cost = d + LD * (1 - Math.abs(dx[i] * px + dy[i] * py));   /* of two marks as near, the one that runs the way the last one did */
                  if (cost < bc) { bc = cost; best = en; }
                }
              }
            }
          }
        }
        i = best >> 1; o[t] = i; r[t] = best & 1;
        for (en = i * 2; en < i * 2 + 2; en++) { cc = cel[en]; last = --fill[cc]; oo = ends[last]; ends[pos[en]] = oo; pos[oo] = pos[en]; }
        if (best & 1) { cx = ax[i]; cy = ay[i]; } else { cx = bx[i]; cy = by[i]; } px = dx[i]; py = dy[i];
      }
      mend(n, o, r, ax, ay, bx, by, top ? 10 : 6);
    }
    for (t = 0; t < n; t++) { ord[w + t] = idx[o[t]]; rv[w + t] = r[t]; }
    i = o[n - 1]; return r[n - 1] ? [ax[i], ay[i]] : [bx[i], by[i]];
  }
  /* A walk from each mark to the nearest leaves a few behind and has to go back for them. Every stretch of the walk that is
     reached by a long move is put in where the walk passes nearest to it, and two long moves are swapped for two short
     ones where turning the stretch between them round does that. The mark the work begins with stays first. */
  function mend(n, o, r, ax, ay, bx, by, far, most) {
    var sx = new Float32Array(n + 1), sy = new Float32Array(n + 1), ex = new Float32Array(n + 1), ey = new Float32Array(n + 1), hp = new Float32Array(n + 1), longs = [], pass, moved, guard, li, i0, j0, len, g, k, base, fw, bw, bc, bk, bdir, t, u, lo, hi, dl, tO, tR, i, w, v;
    function fresh() {
      longs.length = 0;
      for (t = 0; t < n; t++) { i = o[t]; if (r[t]) { sx[t] = bx[i]; sy[t] = by[i]; ex[t] = ax[i]; ey[t] = ay[i]; } else { sx[t] = ax[i]; sy[t] = ay[i]; ex[t] = bx[i]; ey[t] = by[i]; } hp[t] = t ? Math.hypot(sx[t] - ex[t - 1], sy[t] - ey[t - 1]) : 0; if (hp[t] > far) longs.push(t); }
      hp[n] = 0;
    }
    function turn(lo2, hi2) { for (u = lo2, v = hi2; u <= v; u++, v--) { w = o[u]; o[u] = o[v]; o[v] = w; w = r[u]; r[u] = r[v] ^ 1; if (u !== v) r[v] = w ^ 1; } }
    for (pass = 0; pass < 4; pass++) {
      fresh(); moved = 0; guard = longs.length * 2 + 40;
      if (!longs.length) break;
      /* a stretch between two long moves, taken out and put in where it fits */
      for (li = 1; li <= longs.length && guard > 0; li++) {
        i0 = longs[li - 1]; j0 = (li < longs.length ? longs[li] : n) - 1; len = j0 - i0 + 1;
        if (len > (most || 40)) continue;
        g = hp[i0] + hp[j0 + 1] - (j0 + 1 < n ? Math.hypot(sx[j0 + 1] - ex[i0 - 1], sy[j0 + 1] - ey[i0 - 1]) : 0);
        if (g < 1) continue; bc = g - 0.5; bk = -1;
        for (k = 0; k < n; k++) {
          if (k >= i0 - 1 && k <= j0) continue;
          base = hp[k + 1];
          fw = Math.hypot(sx[i0] - ex[k], sy[i0] - ey[k]) - base; bw = Math.hypot(ex[j0] - ex[k], ey[j0] - ey[k]) - base;
          if (k + 1 < n) { fw += Math.hypot(sx[k + 1] - ex[j0], sy[k + 1] - ey[j0]); bw += Math.hypot(sx[k + 1] - sx[i0], sy[k + 1] - sy[i0]); }
          if (fw < bc) { bc = fw; bk = k; bdir = 0; } if (bw < bc) { bc = bw; bk = k; bdir = 1; }
        }
        if (bk < 0) continue;
        if (bdir) turn(i0, j0);
        tO = o.slice(i0, j0 + 1); tR = r.slice(i0, j0 + 1);
        if (bk < i0) { o.copyWithin(bk + 1 + len, bk + 1, i0); r.copyWithin(bk + 1 + len, bk + 1, i0); o.set(tO, bk + 1); r.set(tR, bk + 1); }
        else { o.copyWithin(i0, j0 + 1, bk + 1); r.copyWithin(i0, j0 + 1, bk + 1); o.set(tO, bk + 1 - len); r.set(tR, bk + 1 - len); }
        moved++; guard--; fresh(); li--;
      }
      /* two long moves for two short ones */
      for (li = 0; li < longs.length && guard > 0; li++) {
        t = longs[li]; bc = -0.5; bk = -1;
        for (u = 1; u <= n; u++) {
          if (u === t) continue; lo = t < u ? t : u; hi = t < u ? u : t;
          dl = Math.hypot(ex[hi - 1] - ex[lo - 1], ey[hi - 1] - ey[lo - 1]) - hp[lo] - hp[hi]; if (hi < n) dl += Math.hypot(sx[hi] - sx[lo], sy[hi] - sy[lo]);
          if (dl < bc) { bc = dl; bk = u; }
        }
        if (bk > 0) { turn(t < bk ? t : bk, (t < bk ? bk : t) - 1); moved++; guard--; fresh(); li--; }
      }
      if (!moved) break;
    }
  }

  /* ---------- the lesson ---------- */
  var MEDIA = {
    graphite: { name: 'Graphite pencil', guide: 'sanguineSoft', frame: '2H', line: 'HB', fine: 'HB', tone: 'HB', deep: '2B', soft: 'HBs', softDeep: '2Bs', toneF: 'HBf', deepF: '2Bf', accent: '4B', chalk: 'white', chalkSoft: 'whiteS', gk: 1, kit: ['hb', 'b4', 'eraser', 'white'] },
    charcoal: { name: 'Charcoal', guide: 'sanguineSoft', frame: '2H', line: 'charFine', fine: 'charFine', tone: 'charFine', deep: 'charFine', soft: 'charS', softDeep: 'charS', toneF: 'charF', deepF: 'charF', accent: 'char', chalk: 'white', chalkSoft: 'whiteS', gk: 1.3, kit: ['charcoal', 'eraser', 'white'], heavy: 1 },
    /* one pencil and nothing else: its plan is the same pencil held lightly, its lights are the paper */
    pencil: { name: 'One pencil', guide: '2H', frame: '2H', line: '2B', fine: 'HB', tone: 'HB', deep: '2B', soft: 'HBs', softDeep: '2Bs', toneF: 'HBf', deepF: '2Bf', accent: '4B', chalk: null, gk: 1, kit: ['hb', 'eraser'] },
    /* one pen and nothing else: nothing can be rubbed out, so the plan is short touches that stay in the drawing */
    pen: { name: 'One pen', guide: 'inkFine', frame: 'inkFine', line: 'ink', fine: 'inkFine', tone: 'inkFine', deep: 'inkFine', soft: 'inkFine', softDeep: 'inkFine', toneF: 'inkFine', deepF: 'inkFine', accent: 'ink', chalk: null, gk: 1.08, kit: ['pen'], flat: 1, dash: 4.2, inked: 1 },
    /* the same pen, shading with dots alone */
    dots: { name: 'Pen, in dots', guide: 'inkFine', frame: 'inkFine', line: 'inkFine', fine: 'inkFine', tone: 'ink', deep: 'ink', soft: 'ink', softDeep: 'ink', toneF: 'ink', deepF: 'ink', accent: 'inkBold', chalk: null, gk: 1, kit: ['pen'], flat: 1, dash: 4.2, inked: 1, dots: 1 },
    ink: { name: 'Ink pen', guide: '2H', frame: '2H', line: 'ink', fine: 'inkFine', tone: 'inkFine', deep: 'inkFine', soft: 'inkFine', softDeep: 'inkFine', toneF: 'inkFine', deepF: 'inkFine', accent: 'ink', chalk: null, gk: 1.3, kit: ['hb', 'pen', 'eraser'], flat: 1, wipe: 0.06 },
    color: { name: 'Colored pencil', guide: '2H', frame: '2H', line: null, fine: null, tone: null, deep: null, accent: null, chalk: 'white', chalkSoft: 'whiteS', gk: 1, kit: ['color', 'eraser', 'white'] }
  };
  var TIMES = {
    quick: { name: 'Quick sketch', minutes: 5, lines: 64, bands: 1, firm: 0.2 },    /* firm: how much harder the lines are pressed. A drawing with little tone leans on its lines. */
    study: { name: 'Study', minutes: 15, lines: 160, bands: 3, firm: 0.09, dense: 0.92 },
    full: { name: 'Finished drawing', minutes: 40, lines: 440, bands: 4, firm: 0, dense: 0.84 }   /* dense: how close the hatching is laid */
  };
  /* where the subject runs off the picture, the drawing thins out before it gets there */
  function bleedFade(A) {
    var w = A.w, h = A.h, f = new Float32Array(w * h).fill(1), b = A.bleed, R = Math.max(w, h) * 0.2, x, y, v;
    if (A.whole || !(b.l || b.r || b.t || b.b)) return f;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      v = 1; if (b.l) v *= sstep(0, R, x); if (b.r) v *= sstep(0, R, w - 1 - x); if (b.t) v *= sstep(0, R, y); if (b.b) v *= sstep(0, R, h - 1 - y);
      f[y * w + x] = v;
    }
    return f;
  }

  /* opts: time 'quick'|'study'|'full', medium, paper value 0..1 (how light the paper is), hand 'right'|'left', color [r,g,b], seed */
  function build(A, opts) {
    opts = opts || {};
    var T = TIMES[opts.time] || TIMES.study, med = MEDIA[opts.medium] || MEDIA.graphite, w = A.w, h = A.h, K = A.K, n = w * h, i;
    var m = {}; for (i in med) m[i] = med[i];
    if (opts.guide && (m.guide === 'sanguineSoft' || m.guide === '2H')) m.guide = opts.guide;   /* the plan in the pencil that was asked for; a pen plans in itself */
    if (m.flat && opts.ink) ['line', 'fine', 'tone', 'deep', 'soft', 'softDeep', 'toneF', 'deepF', 'accent'].concat(m.inked ? ['guide', 'frame'] : []).forEach(function (k) { m[k] = { base: m[k], rgb: opts.ink }; });
    if (opts.medium === 'color') { var c = P.colored(opts.color || [40, 62, 110]); m.line = m.fine = m.tone = m.deep = c; m.soft = m.softDeep = P.colored(c.rgb, 'soft'); m.toneF = m.deepF = { base: 'HB', rgb: c.rgb, tip: 2.1, flow: 0.64, cov: [0.26, 0.96], film: 0.06 }; m.accent = { base: 'HB', rgb: c.rgb, tip: 2.5, flow: 0.95, cov: [0.4, 1], film: 0.07 }; }
    /* Tone is a sum of lines that can each be seen: every pencil is kept sharp, so a stroke lands whole and not as a scatter of
       grains, and nothing is laid with the side of the lead. A pen already draws that way. */
    function sharp(t, tip) {
      if (!t) return t; var o = {}, k;
      if (typeof t === 'string') o.base = t; else for (k in t) if (k.charAt(0) !== '_') o[k] = t[k];
      o.film = 0.6; o.cov = [0.44, 1]; if (tip) o.tip = tip; return o;
    }
    if (!m.flat) {
      m.soft = sharp(m.tone); m.softDeep = sharp(m.deep);
      ['tone', 'deep', 'toneF', 'deepF', 'accent', 'guide', 'frame'].forEach(function (k) { m[k] = sharp(m[k]); });
      m.line = sharp(m.line, opts.medium === 'charcoal' ? 2.0 : 1.6); m.fine = sharp(m.fine, opts.medium === 'charcoal' ? 1.6 : 1.25);
      if (m.chalk) { m.chalk = sharp(m.chalk, 2.1); m.chalkSoft = sharp(m.chalk, 1.9); }
    }
    var toned = (opts.paper == null ? 0.62 : opts.paper) < 0.86, pcs = percentiles(A.V, A.M, [0.55, 0.8]);
    var pv = toned ? clamp(lerp(0.7, pcs[0], 0.3), 0.5, 0.82) : 0.97, wl = Math.min(0.92, clamp(percentiles(A.V0, A.M, [0.7])[0], pv + 0.07, pv + 0.17));
    if (!toned) m.chalk = null;
    var flip = opts.hand === 'left' ? -1 : 1, ang = function (a) { return flip > 0 ? a : 180 - a; };

    /* how much dark the finished drawing has at every point, and where chalk goes */
    var D = new Float32Array(n), Tg = new Float32Array(n), Tw = new Float32Array(n), V = A.V, M = A.M, mi, fade = bleedFade(A), Amax = m.flat ? 0.95 : 0.86, d0, dv, vw, Gl = new Float32Array(n), Gm = new Float32Array(n), Vv = new Float32Array(n), gl, hl;
    for (i = 0; i < n; i++) {
      mi = sstep(0.5, 0.98, M[i]) * fade[i];           /* a subject that thins out (a vignette) is drawn lighter there */
      d0 = Math.pow(clamp((pv - V[i]) / pv, 0, 1), 0.9); D[i] = mi * d0;
      dv = clamp(d0 + 0.3 * A.Dd[i] - (V[i] > pv - 0.04 ? 0 : 0.3 * A.Ld[i]), 0, 1);   /* features are pushed a little darker than the photo has them, as a draftsman does */
      Tg[i] = Amax * mi * (0.56 * dv + 0.44 * dv * dv * dv);                              /* and the whole drawing is keyed lighter than the photo, with the full dark kept for the accents */
      vw = 0.45 * V[i] + 0.55 * A.V0[i];        /* chalk goes where the subject is light as a whole, and never right on its edge */
      Vv[i] = vw; Gl[i] = gl = mi * sstep(0.55, 0.92, A.Mb[i]) * clamp((vw - wl) / (1 - wl) + (vw > pv ? 0.25 * A.Ld[i] : 0), 0, 1); Gm[i] = gl > 0.02 ? 1 : 0;
    }
    /* Chalk is a veil over everything light, and bright only on what is lighter than the lights around it: a brow, a cheekbone, the top of a pear. */
    var Vl = mblur(Vv, Gm, w, h, Math.max(w, h) * 0.06);
    for (i = 0; i < n; i++) { gl = Gl[i]; if (gl <= 0) continue; hl = sstep(0.4, 0.84, 0.5 + (Vv[i] - Vl[i]) * 5 + 0.5 * A.Ld[i]); Tw[i] = 0.2 * Math.pow(gl, 0.8) + 0.6 * Math.pow(gl, 1.4) * hl; }
    var long = Math.max(w, h), Ds = blur(D, w, h, long * 0.009), Dm = blur(D, w, h, long * 0.028), Dc = blur(Tg, w, h, long * 0.0045);
    /* four levels of dark, each sure to have some of the subject in it */
    var sel = new Float32Array(n); for (i = 0; i < n; i++) sel[i] = M[i] > 0.5 && Ds[i] > 0.04 ? 1 : 0;
    var qd = percentiles(Ds, sel, [0.42, 0.7, 0.9]);
    var t0 = 0.05, t1 = Math.max(lerp(0.26, qd[0], 0.5), 0.14), t2 = Math.max(lerp(0.5, qd[1], 0.5), t1 + 0.1), t3 = Math.min(0.92, Math.max(lerp(0.74, qd[2], 0.5), t2 + 0.1));
    var pk = new P.Pack([]), S = { pk: pk, r: P.rng(opts.seed || 7), seed: (opts.seed || 7) * 131, dash: m.dash ? m.dash * Math.max(1, A.sc / 2.25) : 0 }, steps = [], E = new Easel(A, pk, S.r);
    var cuts = [];   /* where each pass of the step being planned ends in the pack */
    function step(id, stage, role, fn, extra) {
      var a = pk.n, k; fn(); E.lay(role);
      /* the plan is drawn in the order it is taught; everything else in the order a hand would take, one pass of shading at a time */
      var S = null, ms, fr, c0, at = null, sT, wr, ar = 0, it, v, lu = A.sc / 2.25, w0 = (LOPT.wmin || 12) * lu, w1 = 37 * lu, heavy, shade = role === 'fill' || id === 'mass';   /* shade: with a pen the shadows are massed in pencil, as part of the plan, and they are shading all the same */   /* lu: the lengths below are for a photo read at 900; they shrink with a smaller one */
      function passes(fn2) { c0 = a; cuts.forEach(function (c1) { if (c1 > c0) { fn2(c0, c1); c0 = c1; } }); }
      if ((role !== 'guide' || shade) && opts.tour !== false) {
        cuts.push(pk.n);
        /* Shading with more ink to a frame than a point can be seen to lay is done in lanes. They are as wide as lets the point go
           along them at a drawing pace, slower for short marks than for long ones: the way is laid out, its length is looked at,
           and the lanes are made wider or narrower once or twice until it fits. Lighter shading is done in lanes too where it
           lies in them: where most of the way is along strokes and the step needs no longer for it. Marks scattered about the
           sheet are walked, one after another. */
        if (shade && pk.n - a > 7 && opts.lanes !== false && LOPT.off !== 1) {
          ms = measure(pk, a, pk.n); fr = fillMs(pk.n - a) / 16.7; heavy = (ms.ink + 3 * (pk.n - a)) / fr > (LOPT.ipf || 43) * lu;
          if (heavy || (pk.n - a > (LOPT.nmin || 60) && LOPT.light !== 0)) {
            sT = lerp(LOPT.s0 || 23, LOPT.s1 || 29, sstep(8, 24, ms.len75)) * lu; w1 = lerp(LOPT.wd || 62, LOPT.wl || 37, sstep(8, 24, ms.len75)) * lu;   /* short marks: wider lanes, gone along more slowly */
            passes(function (p0, p1) { ar += measure(pk, p0, p1).area; });
            wr = clamp(ar / (sT * fr * 0.8), w0, w1);
            for (it = 0; it < 3; it++) {
              S = { wr: wr, u: lu, gap: (LOPT.gap || 43) * lu, path: [], ta: [], tb: [], len: 0, at: null, runs: 0, along: 0 };
              passes(function (p0, p1) { tour(pk, p0, p1, true, null, S); });
              v = S.len / fr;
              if (it === 2 || (v <= sT * 1.1 && v >= sT * 0.85) || (v > sT && wr >= w1 - 0.01) || (v < sT && wr <= w0 + 0.01)) break;
              wr = clamp(wr * v / sT, w0, w1);
            }
            if (LOPT.log && !heavy) console.log('light', id, 'n', pk.n - a, 'wr', S.wr.toFixed(1), 'per frame', (S.len / fr).toFixed(1), 'wanted', sT.toFixed(1), 'along%', (100 * S.along / S.len).toFixed(0), 'n/run', ((pk.n - a) / S.runs).toFixed(1));
            if (!heavy && (S.len / fr > sT * 1.1 || S.along < (LOPT.share || 0.6) * S.len)) S = null;
          }
        }
        if (!S) passes(function (p0, p1) { at = tour(pk, p0, p1, shade, at, null); });
      }
      cuts.length = 0;
      var st = { id: id, stage: stage, role: role, a: a, b: pk.n, n: pk.n - a };
      if (S && S.len > 0) {
        /* where even the widest lanes leave the point too far to go, the step is given a little longer */
        if (S.len / fr > sT * 1.1) st.ms = Math.round(Math.min(1.3, S.len / fr / (sT * 1.1)) * fillMs(st.n));
        st.path = new Float32Array(S.path); st.t0 = new Float32Array(S.ta); st.t1 = new Float32Array(S.tb);
        for (k = 0; k < st.path.length; k += 4) st.path[k] /= S.len;
        for (k = 0; k < st.t0.length; k++) { st.t0[k] /= S.len; st.t1[k] /= S.len; }
        if (LOPT.log) console.log('lanes', id, 'n', st.n, 'wr', S.wr.toFixed(1), 'tries', it + 1, 'way', S.len.toFixed(0), 'per frame', (S.len / fr).toFixed(1), 'wanted', sT.toFixed(1), 'len75', ms.len75.toFixed(1), 'area', ar, 'runs', S.runs, 'along', (S.along || 0).toFixed(0), 'ms', st.ms || fillMs(st.n), 'px/frame then', (S.len / ((st.ms || fillMs(st.n)) / 16.7)).toFixed(1));
      }
      for (k in extra) st[k] = extra[k];
      steps.push(st);
    }
    var bx = A.box, X0 = bx[0] * K, Y0 = bx[1] * K, X1 = bx[2] * K, Y1 = bx[3] * K, BW = X1 - X0, BH = Y1 - Y0, W = A.W, H = A.H;
    var G1 = { tool: m.guide, press: 0.6, layer: 0 }, G2 = { tool: m.guide, press: 0.74, layer: 0 };
    function g(o, extra) { var q = {}, k; for (k in o) q[k] = o[k]; for (k in extra) q[k] = extra[k]; return q; }
    var inset = 6, uk = Math.max(1, A.sc / 2.25);   /* ticks and crosses grow with the sheet */

    /* PAPER: the edges of the picture */
    step('frame', 'paper', 'guide', function () {
      var f = { tool: m.frame, press: 0.5, layer: 0, over: 5, wobble: 0.5 };
      ruled(S, inset, inset, W - inset, inset, f); ruled(S, W - inset, inset, W - inset, H - inset, f);
      ruled(S, W - inset, H - inset, inset, H - inset, f); ruled(S, inset, H - inset, inset, inset, f);
      /* corner to corner: a box has the photo's proportion when its diagonal leans the same way, and the crossing is the middle of the picture */
      var dg = { tool: m.frame, press: 0.34, layer: 0, over: 0, wobble: 0.6 };
      ruled(S, inset, inset, W - inset, H - inset, dg); ruled(S, W - inset, inset, inset, H - inset, dg);
    }, { tool: 'guide', press: 'light' });

    var shadow = loops(Dm, w, h, t1).filter(function (l) { return Math.abs(area(l)) > n * 0.004; }).map(function (l) { return dpClosed(l, long * 0.014); });
    var ink = m.flat, gk = (m.gk || 1) * (T.dense || 1) * (opts.gap || 1.16), lk = Math.max(1, Math.sqrt(A.sc / 2.25));   /* on a big sheet the strokes are a little longer, so they stay strokes */
    var flat = T.bands > 1 ? clamp(0.82 * t1 * Amax, 0.12, 0.3) : clamp(1.2 * t1 * Amax, 0.2, 0.4);   /* with one tone only, it is laid a shade darker */

    /* MEASURE: the furthest points, the halves, then a plumb line and a level */
    if (!A.whole) {
      step('extremes', 'measure', 'guide', function () {
        var e = A.ext, tk = 15 * uk;
        if (!A.bleed.t) { ruled(S, e.t[0] * K - tk, Y0, e.t[0] * K + tk, Y0, G2); }
        if (!A.bleed.b) { ruled(S, e.b[0] * K - tk, Y1, e.b[0] * K + tk, Y1, G2); }
        if (!A.bleed.l) { ruled(S, X0, e.l[1] * K - tk, X0, e.l[1] * K + tk, G2); }
        if (!A.bleed.r) { ruled(S, X1, e.r[1] * K - tk, X1, e.r[1] * K + tk, G2); }
        var b = g(G1, { over: 9, press: 0.4 });
        ruled(S, X0, Y0, X1, Y0, b); ruled(S, X1, Y0, X1, Y1, b); ruled(S, X1, Y1, X0, Y1, b); ruled(S, X0, Y1, X0, Y0, b);
      }, { tool: 'guide', press: 'light' });
    }
    step('halves', 'measure', 'guide', function () {
      var mx = A.whole ? W / 2 : (X0 + X1) / 2, my = A.whole ? H / 2 : (Y0 + Y1) / 2, l = A.whole ? inset : X0, t = A.whole ? inset : Y0, rr = A.whole ? W - inset : X1, b = A.whole ? H - inset : Y1;
      var c = g(G1, { press: 0.42, over: 6 });
      ruled(S, mx, t, mx, b, c); ruled(S, l, my, rr, my, c);
      ruled(S, mx - 7 * uk, my - 7 * uk, mx + 7 * uk, my + 7 * uk, G2); ruled(S, mx - 7 * uk, my + 7 * uk, mx + 7 * uk, my - 7 * uk, G2);
      if (T.bands > 1 && !A.whole && A.elong > 1.6) {
        var ca = Math.cos(A.axis), sa = Math.sin(A.axis), R = Math.min(Math.hypot(BW, BH) * 0.46, 0.5 * Math.min(BW / Math.max(0.05, Math.abs(ca)), BH / Math.max(0.05, Math.abs(sa))));
        ruled(S, A.cen[0] * K - ca * R, A.cen[1] * K - sa * R, A.cen[0] * K + ca * R, A.cen[1] * K + sa * R, g(G2, { over: 10 }));
      }
      if (T.bands > 2 && !A.whole) {
        /* swing the short side onto the long side: how many times does it fit? */
        var sh = Math.min(BW, BH), tall = BH >= BW;
        curve(S, P.arc(X0, Y0, sh, sh, tall ? 0 : Math.PI / 2, tall ? Math.PI / 2 : 0), g(G1, { press: 0.38, layer: 0, wobble: 0.6 }));
      }
    }, { tool: 'guide', press: 'light' });
    if (T.bands > 1 && !A.whole) step('landmarks', 'measure', 'guide', function () {
      var e = A.ext, c = g(G1, { press: 0.42, over: 8 }), d = 6 * uk, big = shadow.slice().sort(function (a, b) { return Math.abs(area(b)) - Math.abs(area(a)); }).slice(0, 5);
      /* a plumb line dropped from the highest point and a level line from the furthest point at the side: what does each pass through? */
      if (!A.bleed.t) ruled(S, e.t[0] * K, Y0, e.t[0] * K, Y1, c);
      if (!A.bleed.l) ruled(S, X0, e.l[1] * K, X1, e.l[1] * K, c); else if (!A.bleed.r) ruled(S, X0, e.r[1] * K, X1, e.r[1] * K, c);
      /* and a small cross in the middle of each big dark shape */
      big.forEach(function (lp) { var sx = 0, sy = 0; lp.forEach(function (p) { sx += p[0]; sy += p[1]; }); sx = sx / lp.length * K; sy = sy / lp.length * K; ruled(S, sx - d, sy - d, sx + d, sy + d, G2); ruled(S, sx - d, sy + d, sx + d, sy - d, G2); });
    }, { tool: 'guide', press: 'light' });

    /* PLAN: the envelope, then straight-line block-in, then the shadow shapes and a first breath of tone inside them */
    function side(p) { return p[0] < 3.2 || p[1] < 3.2 || p[0] > w - 3.2 || p[1] > h - 3.2; }
    function poly(lp, o, skipEdge) {
      var j, a, b;
      for (j = 0; j < lp.length; j++) {
        a = lp[j]; b = lp[(j + 1) % lp.length];
        if (side(a) && side(b)) continue;
        var mxp = (a[0] + b[0]) / 2, myp = (a[1] + b[1]) / 2; if (mxp < 5 || myp < 5 || mxp > w - 5 || myp > h - 5) continue;
        if (skipEdge && at(A.Mb, w, h, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) < 0.8) continue;
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) * K < 5) continue;
        ruled(S, a[0] * K, a[1] * K, b[0] * K, b[1] * K, o);
      }
    }
    if (!A.whole) {
      if (T.bands > 1) step('envelope', 'plan', 'guide', function () { poly(A.hull, g(G1, { over: 16, press: 0.46 })); }, { tool: 'guide', press: 'light' });
      step('blockin', 'plan', 'guide', function () { A.loops.forEach(function (lp, j) { poly(j ? dpClosed(lp, long * 0.03) : A.block, g(G2, { over: 7, press: 0.6, wobble: 0.45 })); }); }, { tool: 'guide', press: 'light' });
    }
    if (T.bands > 1 || A.whole) step('shadowmap', 'plan', 'guide', function () { shadow.forEach(function (lp) { poly(lp, g(G1, { over: 3, press: 0.44, wobble: 0.6 }), !A.whole); }); }, { tool: 'guide', press: 'light' });
    /* the shadows massed in, as light as the tool goes: the pattern of light and dark is there to judge before any detail is */
    if (T.bands > 1) {
      var pencilPlan = opts.medium === 'ink', mt = clamp(0.62 * flat, 0.07, 0.18), massTool = pencilPlan ? '2H' : m.soft;
      step('mass', 'plan', pencilPlan ? 'guide' : 'fill', function () {
        var want = E.want, q;
        for (q = 0; q < n; q++) want[q] = M[q] > 0.5 && Ds[q] > t1 ? mt * (0.4 + 0.6 * fade[q]) : 0;
        if (m.dots) dotTone(E, want, { tool: m.soft });
        else hatchTone(E, want, { tool: massTool, angle: ang(48), gap: (m.inked ? 4.6 : 3.3) * gk, len: [26 * lk, 62 * lk], even: m.inked ? 0.6 : clamp(pressFor(toneTable(massTool, 3.3 * gk), mt), 0.12, 0.5), thr: 0.02, flow: 0.15, layer: pencilPlan ? 0 : 1 });
      }, { tool: pencilPlan ? 'guide' : 'tone', press: 'light' });
    }

    /* SKETCH: the real outline, then the lines inside it */
    function fd(x, y) { return 0.25 + 0.75 * at(fade, w, h, x / K, y / K); }
    function weight(x, y) { return (0.72 + 0.62 * at(Ds, w, h, x / K, y / K)) * fd(x, y); }
    function edgeWeight(x, y) {
      var px = x / K, py = y / K, best = 0, a, v, rr = 4 * A.sc;
      for (a = 0; a < 6.28; a += 0.785) { if (at(M, w, h, px + Math.cos(a) * rr, py + Math.sin(a) * rr) > 0.5) { v = at(Ds, w, h, px + Math.cos(a) * rr, py + Math.sin(a) * rr); if (v > best) best = v; } }
      return (0.6 + 0.85 * best) * (0.25 + 0.75 * sstep(0.5, 0.98, at(A.Mb, w, h, px, py) * 1.6)) * fd(x, y);
    }
    if (!A.whole) step('contour', 'sketch', 'line', function () { A.loops.forEach(function (lp) { outline(S, A, lp, { tool: m.line, press: 0.62 + T.firm, weight: edgeWeight, wobble: 0.3, maxLen: 130 }); }); }, { tool: 'line', press: 'medium' });
    var nl = Math.min(A.lines.length, T.lines), half = T.bands > 1 ? Math.ceil(nl * 0.35) : nl;
    function inside(a, b) { for (var j = a; j < b; j++) { var c = A.lines[j]; curve(S, c.pts.map(function (p) { return { x: p[0] * K, y: p[1] * K }; }), { tool: c.kind || j < 8 ? m.line : m.fine, press: (c.kind ? 0.5 : 0.36) + 0.34 * c.str + T.firm * 0.8, weight: weight, wobble: 0.22, taper: 5 }); } }
    step('features', 'sketch', 'line', function () { inside(0, half); }, { tool: 'line', press: 'medium' });
    if (nl > half) step('details', 'sketch', 'line', function () { inside(half, nl); }, { tool: 'fine', press: 'light' });
    if (!m.inked) steps.push({ id: 'erase', stage: 'sketch', role: 'guide', a: pk.n, b: pk.n, n: 0, erase: m.wipe == null ? 0.3 : m.wipe, tool: 'eraser', box: [X0, Y0, X1, Y1] });

    /* FILL and POLISH: tone in passes. Before each pass the easel is looked at, and strokes go only where it is still too light. */
    var Cg = E.tone(false), Cw = null;
    function pass(o) {
      var chalk = o.chalk, Tt = chalk ? Tw : Tg, C = chalk ? (Cw || (Cw = E.tone(true))) : Cg, want = E.want, reg = o.region, rt = o.rt || 0, gain = o.gain == null ? 0.85 : o.gain, cap = o.cap == null ? 1 : o.cap, q, v;
      o.gap *= gk; o.angle = ang(o.angle); if (lk > 1) o.len = [o.len[0] * lk, o.len[1] * lk];
      if (!chalk && o.wide) o.gap *= ink ? o.wide : 1 + (o.wide - 1) * 0.6;   /* a light tone is made by spacing the lines: a pen cannot press lightly, and a pencil line pressed too lightly is no line */
      if (ink && !chalk && !m.dots) { o.even = o.even || 0.66; o.thr = toneTable(o.tool, o.gap)[Math.round(o.even * 16)] * (o.inkAt || 0.7); o.flow = (o.flow || 0) * 0.6; }
      /* a pencil line is never so faint that it is only a breath on the paper: where less tone is wanted than the lightest line gives, the paper is left */
      if (!ink || chalk) { if (o.even) o.even = Math.max(o.even, 0.3); else o.pmin = Math.max(o.pmin || 0, chalk ? 0.34 : 0.28); o.thr = Math.max(o.thr || 0.04, toneTable(o.tool, o.gap, o.tip)[Math.round((o.even || o.pmin) * 16)] * (o.lineAt || 0.55)); }
      for (q = 0; q < n; q++) { v = Tt[q] - C[q]; if (v <= 0 || (reg && reg[q] <= rt)) { want[q] = 0; continue; } v = v / (1 - C[q] + 1e-3) * gain; want[q] = v > cap ? cap : v; }
      if (m.dots && !chalk) dotTone(E, want, { tool: o.tool, thr: o.dotThr }); else hatchTone(E, want, o);
      E.lay('fill'); cuts.push(pk.n);
      if (chalk) Cw = E.tone(true); else Cg = E.tone(false);
    }
    var tT = toneTable(m.soft, 2.4 * gk);
    step('shadow', 'fill', 'fill', function () { pass({ tool: m.soft, angle: 48, gap: 2.4, len: [22, 54], even: clamp(pressFor(tT, flat), 0.2, 0.62), thr: 0.02, region: Ds, rt: t1, flow: 0.3, inkAt: 0.3, cap: m.dots ? flat * 1.3 : 1 }); }, { tool: 'tone', press: 'light' });
    if (T.bands > 1) step('core', 'fill', 'fill', function () { pass({ tool: m.softDeep, angle: ink ? -42 : 66, gap: 2.2, len: [14, 40], region: Dc, rt: t2 * Amax, gain: 0.8, pmax: 0.88, thr: 0.06, flow: 0.85, min: 3 }); }, { tool: 'deep', press: 'medium' });
    if (T.bands > 2) step('halftone', 'fill', 'fill', function () { pass({ tool: m.soft, angle: 30, gap: 2.4, len: [18, 48], gain: 0.9, cap: ink ? 1 : T.bands > 3 ? 0.34 : 0.6, thr: 0.035, flow: 0.7, wide: 1.9, inkAt: 0.5 }); }, { tool: 'tone', press: 'light' });
    if (T.bands > 3) {
      step('cross', 'fill', 'fill', function () { pass({ tool: m.softDeep, angle: -38, gap: 2.2, len: [12, 36], gain: 0.85, thr: 0.07, flow: 0.5, min: 3 }); }, { tool: 'deep', press: 'medium' });
      step('model', 'fill', 'fill', function () {
        pass({ tool: m.toneF, angle: 100, gap: 1.8, len: [7, 24], gain: 0.95, thr: 0.04, flow: 1, min: 3, taper: 4 });
        pass({ tool: m.deepF, angle: 12, gap: 1.8, len: [6, 20], gain: 1, thr: 0.06, flow: 1, min: 2.5, taper: 4 });
      }, { tool: 'tone', press: 'medium' });
    }

    var veil = { tool: m.chalkSoft, chalk: 1, layer: 2, angle: 48, gap: 2.3, len: [14, 38], gain: 0.85, thr: 0.035, flow: 0.8, min: 3 };
    /* on toned paper the lights go in with the tone, so light and dark are judged together; only the brightest spots wait for the end */
    if (m.chalk && T.bands > 1) step('veil', 'fill', 'fill', function () { pass(veil); }, { tool: 'chalk', press: 'light' });

    /* POLISH: the darkest accents, a heavier edge on the shadow side, then the brightest lights */
    step('accents', 'polish', 'fill', function () {
      if (T.bands === 1 && !ink) pass({ tool: m.softDeep, angle: -40, gap: 2.3, len: [12, 34], region: Dc, rt: t2 * Amax, gain: 0.8, cap: 0.55, thr: 0.07, flow: 0.5, min: 3 });   /* a quick sketch has two tones: the darker half is hatched across the first */
      pass({ tool: m.accent, angle: ink ? 84 : 54, gap: T.bands > 1 ? 1.6 : 1.9, len: [4, 16], region: Dc, rt: t3 * Amax, gain: 1, thr: 0.08, pmin: T.bands > 1 ? 0.4 : 0.32, flow: 1, min: 2, taper: 3, even: ink ? 0.8 : 0, inkAt: 0.4 });
      if (T.bands === 3 && !ink) pass({ tool: m.softDeep, angle: -36, gap: 2.1, len: [10, 30], gain: 0.8, thr: 0.09, flow: 0.6, min: 3 });   /* a study has no cross-hatching step, so its darks are brought up here */
      if (T.bands > 3 && !ink) pass({ tool: m.accent, angle: -30, gap: 1.6, len: [3, 12], region: Dc, rt: t3 * Amax, gain: 1, thr: 0.1, pmin: 0.45, flow: 1, min: 2, taper: 3 });
      /* say the sharpest dark lines once more, firmly */
      if (!m.dots) A.lines.slice(0, nl).forEach(function (c) { if (c.kind && c.str > 0.4) curve(S, c.pts.map(function (p) { return { x: p[0] * K, y: p[1] * K }; }), { tool: m.accent, press: 0.36 + 0.4 * c.str, weight: weight, wobble: 0.2, taper: 5 }); });
      if (!A.whole && !m.dots) A.loops.forEach(function (lp) { outline(S, A, lp, { tool: m.accent, press: 0.5, wobble: 0.25, maxLen: 90, floor: 0.2, weight: function (x, y) { var v = edgeWeight(x, y); return v > 0.7 + 0.7 * t1 ? 0.8 + (v - 0.7) : 0; } }); });
    }, { tool: 'accent', press: 'firm' });
    if (m.chalk) step('lights', 'polish', 'fill', function () {
      if (T.bands > 1) pass({ tool: m.chalk, chalk: 1, layer: 2, angle: -30, gap: 2.0, len: [5, 18], gain: 1, thr: 0.14, flow: 0.8, min: 2.5 }); else pass(veil);
    }, { tool: 'chalk', press: 'medium' });

    pk.done();
    if (opts.debug) opts.debug({ Tg: Tg, Tw: Tw, Cg: Cg, Cw: Cw || E.tone(true), M: M, w: w, h: h });
    return {
      w: W, h: H, steps: steps, pack: { tools: pk.tools, n: pk.n, np: pk.np, off: pk.off, xy: pk.xy, pr: pk.pr, tool: pk.tool, layer: pk.layer }, strokes: pk.n, time: T, medium: m, toned: toned,
      facts: facts(A, { t1: t1, shadowShare: share(Ds, M, t1), lightShare: share(Tw, M, 0.25), D: Dm }),
      geo: { box: [bx[0] / w, bx[1] / h, bx[2] / w, bx[3] / h], hull: norm(A.hull, w, h), block: norm(A.block, w, h), shadow: shadow.map(function (l) { return norm(l, w, h); }), axis: A.axis, cen: [A.cen[0] / w, A.cen[1] / h], elong: A.elong, whole: A.whole, bleed: A.bleed, levels: [t0, t1, t2, t3], pv: pv,
        /* the plumb line, the level line and the middles of the big dark shapes, for whoever shows them on the photo */
        marks: A.whole ? null : { px: A.bleed.t ? null : A.ext.t[0] / w, ly: !A.bleed.l ? A.ext.l[1] / h : !A.bleed.r ? A.ext.r[1] / h : null, mids: shadow.slice().sort(function (a, b) { return Math.abs(area(b)) - Math.abs(area(a)); }).slice(0, 5).map(function (lp) { var sx = 0, sy = 0; lp.forEach(function (p) { sx += p[0]; sy += p[1]; }); return [sx / lp.length / w, sy / lp.length / h]; }) } }
    };
  }
  function norm(lp, w, h) { return lp.map(function (p) { return [p[0] / w, p[1] / h]; }); }
  function share(f, M, t) { var a = 0, b = 0, i; for (i = 0; i < f.length; i++) if (M[i] > 0.5) { b++; if (f[i] > t) a++; } return b ? a / b : 0; }

  /* plain facts a step can talk about */
  function facts(A, x) {
    var w = A.w, h = A.h, bx = A.box, bw = bx[2] - bx[0], bh = bx[3] - bx[1], D = x.D, M = A.M, i, px, py;
    var q = [0, 0, 0, 0], qn = [0, 0, 0, 0];   /* darkness by quarter: left, right, top, bottom */
    for (py = bx[1]; py < bx[3]; py += 2) for (px = bx[0]; px < bx[2]; px += 2) {
      i = py * w + px; if (M[i] < 0.5) continue;
      var lr = px < (bx[0] + bx[2]) / 2 ? 0 : 1, tb = py < (bx[1] + bx[3]) / 2 ? 2 : 3;
      q[lr] += D[i]; qn[lr]++; q[tb] += D[i]; qn[tb]++;
    }
    for (i = 0; i < 4; i++) q[i] /= qn[i] || 1;
    var deg = A.axis * 180 / Math.PI;   /* 0 = lying flat, +-90 = upright */
    var lean = Math.abs(deg) > 45 ? (deg > 0 ? deg - 90 : deg + 90) : deg;
    return {
      ratio: Math.max(bw, bh) / Math.max(1, Math.min(bw, bh)), tall: bh >= bw, upright: Math.abs(deg) > 45, lean: -lean, elong: A.elong,
      lightFrom: (q[0] - q[1] > 0.04 ? 'right' : q[1] - q[0] > 0.04 ? 'left' : '') , lightTop: q[3] - q[2] > 0.04,
      shadow: x.shadowShare, lights: x.lightShare, sides: A.hull.length, corners: A.block.length, bleed: A.bleed, whole: A.whole, share: A.share
    };
  }


  /* ---------- drawing a lesson ---------- */
  /* the surfaces a lesson is painted with. target: { guide: ctx or Layer or null, draw: ctx or Layer }. scale: device px per design px. bold: how much heavier the plan is drawn */
  function surfaces(target, scale, tooth, bold) {
    tooth = tooth || scale;
    return { guide: target.guide ? P.surface(target.guide, scale, tooth, scale * TIPS.guide * (bold || 1)) : null, line: P.surface(target.draw, scale, tooth, scale * TIPS.line), fill: P.surface(target.draw, scale, tooth, scale * TIPS.fill) };
  }
  /* which surface a step is drawn on */
  function surfOf(sfs, st) { return st.role === 'guide' ? sfs.guide : sfs[st.role]; }
  /* paint strokes [a, b) of step i (all of it when a and b are left out) */
  function paintStep(lesson, sfs, i, a, b) {
    var st = lesson.steps[i], sf = surfOf(sfs, st); a = a == null ? st.a : a; b = b == null ? st.b : b;
    if (sf && b > a) sf.pack(lesson.pack, a, b);
  }
  function paint(lesson, sfs, from, to) {
    for (var i = from || 0; i < (to == null ? lesson.steps.length : to); i++) paintStep(lesson, sfs, i);
    if (sfs.guide) sfs.guide.flush(); sfs.line.flush(); sfs.fill.flush();
  }
  /* the buffers of a lesson, for handing it from a worker without copying */
  function buffers(lesson) { var p = lesson.pack, l = [p.off.buffer, p.xy.buffer, p.pr.buffer, p.tool.buffer, p.layer.buffer]; lesson.steps.forEach(function (st) { if (st.path) l.push(st.path.buffer, st.t0.buffer, st.t1.buffer); }); return l; }

  /* ---------- a hand that shades goes up and down a strip of the paper and along it at the same time ----------
     Given where the marks are, this plans that path and says when the point passes each mark, so that every mark can be
     laid as the point reaches it and none appears where the point has not been.
     n marks, the middle of each at mx[i], my[i]. o: ds (how far along one stroke up or down carries the hand), ang (how
     the strokes lean, radians from the level), y0 (any level line to measure height from), ex, ey, ne (the points the
     strokes of the hand must reach: every point of the marks that matter, left out to use the middles of all), core
     (under 1: at each place the hand works over the shortest stretch that holds this share of those points), pad, vmin (the shortest stroke the hand makes), tmin (a
     stroke takes at least as long as one this long would), air (how much faster bare paper is crossed).
     → { t: when each mark is passed, 0..1; out: how far each mark lies beyond the stroke that passes it; path: [t, x, y, down] one after another, down saying whether the point is on
         the paper from there to the next; len: how far the point goes in all; n: how many strokes up or down;
         timeAt(x): when the hand has got as far along as x; at(t, out): where the point is } */
  function zigzag(n, mx, my, o) {
    var ds = o.ds, ang = o.ang == null ? 1.2 : o.ang, c = Math.cos(ang), sn = Math.sin(ang), y0 = o.y0 || 0, pad = o.pad == null ? ds * 0.12 : o.pad, vmin = o.vmin || ds * 0.7, tmin = o.tmin || ds * 1.6, air = o.air || 2.5;
    var ex = o.ex || mx, ey = o.ey || my, ne = o.ex ? o.ne : n, i, j, v, s, smin = 1e9, smax = -1e9, t = new Float32Array(n);
    for (i = 0; i < ne; i++) { s = ex[i] - (y0 - ey[i]) / sn * c; if (s < smin) smin = s; if (s > smax) smax = s; }
    for (i = 0; i < n; i++) { s = mx[i] - (y0 - my[i]) / sn * c; if (s < smin) smin = s; if (s > smax) smax = s; }
    if (!n || smax < smin) return { t: t, out: new Float32Array(n), path: new Float32Array(0), len: 0, time: 0, n: 0, s0: 0, s1: 0, timeAt: function () { return 1; }, at: function (tt, out) { out.x = out.y = 0; out.down = 0; return out; } };
    var nS = Math.max(1, Math.ceil((smax - smin + 0.01) / ds)), lo = new Float32Array(nS).fill(1e9), hi = new Float32Array(nS).fill(-1e9), t0 = new Float32Array(nS), t1 = new Float32Array(nS), fr = new Float32Array(nS), to = new Float32Array(nS);
    function slab(ss) { var k = Math.floor((ss - smin) / ds); return k < 0 ? 0 : k > nS - 1 ? nS - 1 : k; }
    /* how far up and down the hand goes at each place is set by ex, ey (the marks that matter); only where none of those
       is does it go as far as the other marks there */
    var cnt = new Uint32Array(nS + 1), at2, vs, kk, w0, best, core = o.core || 1, m2;
    for (i = 0; i < ne; i++) cnt[slab(ex[i] - (y0 - ey[i]) / sn * c) + 1]++;
    for (j = 0; j < nS; j++) cnt[j + 1] += cnt[j];
    at2 = cnt.slice(0, nS); vs = new Float32Array(ne);
    for (i = 0; i < ne; i++) { v = (y0 - ey[i]) / sn; vs[at2[slab(ex[i] - v * c)]++] = v; }
    for (j = 0; j < nS; j++) {
      m2 = cnt[j + 1] - cnt[j]; if (!m2) continue;
      var seg = vs.subarray(cnt[j], cnt[j + 1]); seg.sort();
      /* the stretch the hand works over: the shortest that holds nearly all the marks there, so a thin line trailing off does not carry it away */
      kk = core < 1 && m2 >= 16 ? Math.ceil(core * m2) : m2; best = 0;
      if (kk < m2) for (w0 = 1; w0 + kk <= m2; w0++) if (seg[w0 + kk - 1] - seg[w0] < seg[best + kk - 1] - seg[best]) best = w0;
      lo[j] = seg[best]; hi[j] = seg[best + kk - 1];
    }
    var bare = new Uint8Array(nS); for (j = 0; j < nS; j++) bare[j] = hi[j] < lo[j] ? 1 : 0;
    for (i = 0; i < n; i++) { v = (y0 - my[i]) / sn; j = slab(mx[i] - v * c); if (!bare[j]) continue; if (v < lo[j]) lo[j] = v; if (v > hi[j]) hi[j] = v; }
    var path = [], T = 0, pv = null, ps = 0, a, b, md, f, e, s0, d, dir = 1, legs = 0, len = 0, far, lt;
    for (j = 0; j < nS; j++) {
      if (hi[j] < lo[j]) { t0[j] = t1[j] = -1; continue; }
      a = lo[j] - pad; b = hi[j] + pad; if (b - a < vmin) { md = (a + b) / 2; a = md - vmin / 2; b = md + vmin / 2; }
      s0 = smin + j * ds;
      if (pv != null) dir = Math.abs(pv - a) <= Math.abs(pv - b) ? 1 : -1;   /* each stroke starts from the end the last one left off nearer to */
      f = dir > 0 ? a : b; e = dir > 0 ? b : a;
      if (pv != null) {
        d = Math.hypot(s0 - ps + (f - pv) * c, (f - pv) * sn); far = d > ds * 2.4;
        path[path.length - 1] = far ? 0 : 1; T += d / (far ? air : 1); len += d;
      }
      lt = Math.max(Math.abs(e - f), tmin);
      t0[j] = T; path.push(T, s0 + f * c, y0 - f * sn, 1);
      T += lt; t1[j] = T; fr[j] = f; to[j] = e; path.push(T, s0 + ds + e * c, y0 - e * sn, 1);
      len += Math.hypot(ds + (e - f) * c, (e - f) * sn); pv = e; ps = s0 + ds; legs++;
    }
    for (j = 0; j < nS; j++) if (t0[j] >= 0) { t0[j] /= T; t1[j] /= T; }
    for (i = 0; i < path.length; i += 4) path[i] /= T;
    var out = new Float32Array(n);
    for (i = 0; i < n; i++) {
      v = (y0 - my[i]) / sn; j = slab(mx[i] - v * c);
      f = (v - fr[j]) / (to[j] - fr[j] || 1); t[i] = t0[j] + (f < 0 ? 0 : f > 1 ? 1 : f) * (t1[j] - t0[j]);
      out[i] = f < 0 ? -f * Math.abs(to[j] - fr[j]) : f > 1 ? (f - 1) * Math.abs(to[j] - fr[j]) : 0;   /* how far beyond the stroke of the hand this mark lies */
    }
    path = new Float32Array(path);
    return { t: t, out: out, path: path, len: len, time: T, n: legs, s0: smin, s1: smin + nS * ds,
      /* when the hand has worked its way along as far as x (measured on the level line) */
      timeAt: function (x) {
        if (x <= smin) return 0; if (x >= smin + nS * ds) return 1;
        var k = slab(x), q;
        if (t0[k] < 0) { for (q = k + 1; q < nS; q++) if (t0[q] >= 0) return t0[q]; return 1; }
        return t0[k] + (x - smin - k * ds) / ds * (t1[k] - t0[k]);
      },
      at: function (tt, out) { return pathAt(path, tt, out); } };
  }
  /* where the point is on such a path at time tt (0..1) */
  function pathAt(path, tt, out) {
    var nP = path.length >> 2, a = 0, b = nP - 1, m2, i, u;
    out.air = 0; out.w = 1;
    if (!nP) { out.x = out.y = 0; out.down = 0; return out; }
    if (tt <= path[0]) { out.x = path[1]; out.y = path[2]; out.down = path[3]; return out; }
    if (tt >= path[b * 4]) { out.x = path[b * 4 + 1]; out.y = path[b * 4 + 2]; out.down = path[b * 4 + 3]; return out; }
    while (b - a > 1) { m2 = (a + b) >> 1; if (path[m2 * 4] <= tt) a = m2; else b = m2; }
    i = a * 4; u = (tt - path[i]) / (path[i + 4] - path[i] || 1);
    out.x = path[i + 1] + (path[i + 5] - path[i + 1]) * u; out.y = path[i + 2] + (path[i + 6] - path[i + 2]) * u; out.down = path[i + 3];
    if (!out.down) { out.air = Math.hypot(path[i + 5] - path[i + 1], path[i + 6] - path[i + 2]); out.w = u; }   /* carried across: how far, and how much of the way it has come */
    return out;
  }

  /* how many ms the point of a pencil takes through the air between two marks of a piece of lettering that lie d apart
     (d in x-heights of the lettering). quick: between the strokes of an outline, which follow on from one another. */
  function hopMs(d, quick) { return quick ? Math.min(110, d < 0.12 ? d * 14 : 2 + 30 * d) : d < 0.03 ? 0 : Math.min(150, 14 + 44 * d); }

  G.PLAN = { LONG: LONG, TIPS: TIPS, read: read, analyze: analyze, build: build, surfaces: surfaces, surfOf: surfOf, paintStep: paintStep, paint: paint, buffers: buffers, fillMs: fillMs, MEDIA: MEDIA, TIMES: TIMES,
    Easel: Easel, hatchTone: hatchTone, dotTone: dotTone, toneTable: toneTable, pressFor: pressFor, blur: blur, loops: loops, dpClosed: dpClosed, area: area, strokeLen: strokeLen, percentiles: percentiles, zigzag: zigzag, pathAt: pathAt, hopMs: hopMs, lanes: lanes };
})(typeof self !== 'undefined' ? self : typeof globalThis !== 'undefined' ? globalThis : this);
/* cut.js
   Finds the subject of a photograph and cuts it out of its background, so any photo can be taught the way the ones that
   came with the page are: measured, enclosed, blocked in, outlined and shaded as one thing standing on bare paper.
   How it looks at a photo:
     1. the photo is broken into a few hundred small patches of one color each;
     2. a patch that reaches the frame of the photo easily, through patches of its own color, is background; one that is
        walled off from the frame is the subject (after Zhu, Liang, Wei and Sun, 2014);
     3. what is sharp where the frame is soft counts for the subject too;
     4. the colors of each side are learned and every patch is asked which side it looks like, while the border between
        the two is pulled onto the strongest edges (the cut GrabCut makes);
     5. the border is settled pixel by pixel in a narrow band, then feathered along the edges of the photo itself.
   A loop drawn round the subject, or a point on it, takes the place of the frame in step 2.
   Nothing here needs a document. Exposes CUT on the global object. */
(function (G) {
  'use strict';
  var GAM = new Float32Array(256), gi;
  for (gi = 0; gi < 256; gi++) { var gc = gi / 255; GAM[gi] = gc <= 0.04045 ? gc / 12.92 : Math.pow((gc + 0.055) / 1.055, 2.4); }
  function fl(t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* straight RGBA → three planes of Lab, where equal steps look equal */
  function toLab(d, n) {
    var L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n), i, r, g, b, x, y, z;
    for (i = 0; i < n; i++) {
      r = GAM[d[i * 4]]; g = GAM[d[i * 4 + 1]]; b = GAM[d[i * 4 + 2]];
      x = fl((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047); y = fl(0.2126 * r + 0.7152 * g + 0.0722 * b); z = fl((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
      L[i] = 116 * y - 16; A[i] = 500 * (x - y); B[i] = 200 * (y - z);
    }
    return [L, A, B];
  }
  /* the picture made f times smaller, each new pixel the mean of f by f old ones */
  function shrink(d, w, h, f) {
    if (f <= 1) return { d: d, w: w, h: h };
    var W = Math.floor(w / f), H = Math.floor(h / f), o = new Uint8ClampedArray(W * H * 4), x, y, u, v, c, s, i, q = 1 / (f * f);
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) for (c = 0; c < 4; c++) {
      s = 0; for (v = 0; v < f; v++) { i = ((y * f + v) * w + x * f) * 4 + c; for (u = 0; u < f; u++) s += d[i + u * 4]; }
      o[(y * W + x) * 4 + c] = s * q;
    }
    return { d: o, w: W, h: H };
  }
  function boxBlur(src, w, h, r) {
    var n = 2 * r + 1, tmp = new Float32Array(w * h), dst = new Float32Array(w * h), x, y, i, acc;
    for (y = 0; y < h; y++) { i = y * w; acc = 0; for (x = -r; x <= r; x++) acc += src[i + clamp(x, 0, w - 1)]; for (x = 0; x < w; x++) { tmp[i + x] = acc / n; acc += src[i + Math.min(w - 1, x + r + 1)] - src[i + Math.max(0, x - r)]; } }
    for (x = 0; x < w; x++) { acc = 0; for (y = -r; y <= r; y++) acc += tmp[clamp(y, 0, h - 1) * w + x]; for (y = 0; y < h; y++) { dst[y * w + x] = acc / n; acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; } }
    return dst;
  }

  /* ---------- 1. patches ---------- */
  /* SLIC: every pixel joins the nearest of a grid of centers, near in color and in place; the centers move to the middle of what joined them; again */
  function slic(L, A, B, w, h, K, m) {
    var n = w * h, S = Math.max(5, Math.round(Math.sqrt(n / K))), gx = Math.max(1, Math.round(w / S)), gy = Math.max(1, Math.round(h / S)), k = gx * gy, x, y, i, c, it;
    var cx = new Float32Array(k), cy = new Float32Array(k), cl = new Float32Array(k), ca = new Float32Array(k), cb = new Float32Array(k), cn = new Float32Array(k);
    for (y = 0; y < gy; y++) for (x = 0; x < gx; x++) { c = y * gx + x; cx[c] = (x + 0.5) * w / gx; cy[c] = (y + 0.5) * h / gy; i = (cy[c] | 0) * w + (cx[c] | 0); cl[c] = L[i]; ca[c] = A[i]; cb[c] = B[i]; }
    var lab = new Int32Array(n), dist = new Float32Array(n), q = m * m / (S * S), R = Math.ceil(Math.max(w / gx, h / gy)) + 1, x0, x1, y0, y1, d, dl, da, db, dx, dy;
    for (it = 0; it < 7; it++) {
      dist.fill(Infinity);
      for (c = 0; c < k; c++) {
        x0 = Math.max(0, Math.floor(cx[c] - R)); x1 = Math.min(w - 1, Math.ceil(cx[c] + R)); y0 = Math.max(0, Math.floor(cy[c] - R)); y1 = Math.min(h - 1, Math.ceil(cy[c] + R));
        for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) {
          i = y * w + x; dl = L[i] - cl[c]; da = A[i] - ca[c]; db = B[i] - cb[c]; dx = x - cx[c]; dy = y - cy[c];
          d = dl * dl + da * da + db * db + (dx * dx + dy * dy) * q;
          if (d < dist[i]) { dist[i] = d; lab[i] = c; }
        }
      }
      cx.fill(0); cy.fill(0); cl.fill(0); ca.fill(0); cb.fill(0); cn.fill(0);
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) { i = y * w + x; c = lab[i]; cx[c] += x; cy[c] += y; cl[c] += L[i]; ca[c] += A[i]; cb[c] += B[i]; cn[c]++; }
      for (c = 0; c < k; c++) if (cn[c]) { cx[c] /= cn[c]; cy[c] /= cn[c]; cl[c] /= cn[c]; ca[c] /= cn[c]; cb[c] /= cn[c]; }
    }
    /* a patch must be one piece: stray bits join the patch beside them */
    var out = new Int32Array(n).fill(-1), list = new Int32Array(n), cnt = 0, minSz = (S * S) >> 2, adj, sp, top, p, px, py, ol;
    for (i = 0; i < n; i++) if (out[i] < 0) {
      ol = lab[i]; sp = 0; list[sp++] = i; out[i] = cnt;
      adj = i % w > 0 && out[i - 1] >= 0 ? out[i - 1] : i >= w && out[i - w] >= 0 ? out[i - w] : -1;
      for (top = 0; top < sp; top++) {
        p = list[top]; px = p % w; py = (p / w) | 0;
        if (px > 0 && out[p - 1] < 0 && lab[p - 1] === ol) { out[p - 1] = cnt; list[sp++] = p - 1; }
        if (px < w - 1 && out[p + 1] < 0 && lab[p + 1] === ol) { out[p + 1] = cnt; list[sp++] = p + 1; }
        if (py > 0 && out[p - w] < 0 && lab[p - w] === ol) { out[p - w] = cnt; list[sp++] = p - w; }
        if (py < h - 1 && out[p + w] < 0 && lab[p + w] === ol) { out[p + w] = cnt; list[sp++] = p + w; }
      }
      if (sp < minSz && adj >= 0) { for (top = 0; top < sp; top++) out[list[top]] = adj; } else cnt++;
    }
    return { lab: out, k: cnt, S: S };
  }
  /* what is known of each patch, and which patches touch: how long a border they share and how hard an edge runs along it */
  function regions(sl, L, A, B, w, h, keep) {
    var k = sl.k, lab = sl.lab, x, y, i, c, j, R = { k: k, S: sl.S, n: new Float32Array(k), l: new Float32Array(k), a: new Float32Array(k), b: new Float32Array(k), x: new Float32Array(k), y: new Float32Array(k), rim: new Float32Array(k), sides: [new Float32Array(k), new Float32Array(k), new Float32Array(k), new Float32Array(k)], in: new Float32Array(k) };
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x; c = lab[i]; R.n[c]++; R.l[c] += L[i]; R.a[c] += A[i]; R.b[c] += B[i]; R.x[c] += x; R.y[c] += y;
      if (x === 0) R.sides[0][c]++; if (y === 0) R.sides[1][c]++; if (x === w - 1) R.sides[2][c]++; if (y === h - 1) R.sides[3][c]++;
      if (!keep || keep[i]) R.in[c]++;
    }
    for (c = 0; c < k; c++) { R.l[c] /= R.n[c]; R.a[c] /= R.n[c]; R.b[c] /= R.n[c]; R.x[c] /= R.n[c]; R.y[c] /= R.n[c]; R.in[c] /= R.n[c]; }
    var M = new Map(), key, e, d;
    function add(p, q) {
      var u = lab[p], v = lab[q]; if (u === v) return;
      key = u < v ? u * k + v : v * k + u; e = M.get(key); if (!e) { e = [0, 0]; M.set(key, e); }
      d = Math.sqrt((L[p] - L[q]) * (L[p] - L[q]) + (A[p] - A[q]) * (A[p] - A[q]) + (B[p] - B[q]) * (B[p] - B[q])); e[0]++; e[1] += d;
    }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) { i = y * w + x; if (x < w - 1) add(i, i + 1); if (y < h - 1) add(i, i + w); }
    var eu = [], ev = [], el = [], ed = [];
    M.forEach(function (e, key) { eu.push(Math.floor(key / k)); ev.push(key % k); el.push(e[0]); ed.push(e[1] / e[0]); });
    R.eu = eu; R.ev = ev; R.el = el; R.ed = ed;
    R.nb = []; for (c = 0; c < k; c++) R.nb.push([]);
    for (j = 0; j < eu.length; j++) { R.nb[eu[j]].push(ev[j]); R.nb[ev[j]].push(eu[j]); }
    return R;
  }

  /* ---------- 2 and 3. which patches are background ---------- */
  /* the cheapest way from every patch to every other, paying their difference in color at each step (less the little any two neighbors differ by) */
  function ways(R) {
    var k = R.k, D = new Float32Array(k * k), i, j, e, d, minN = new Float32Array(k).fill(Infinity), clip = 0, cn = 0;
    for (i = 0; i < k; i++) for (j = i + 1; j < k; j++) { d = Math.sqrt((R.l[i] - R.l[j]) * (R.l[i] - R.l[j]) + (R.a[i] - R.a[j]) * (R.a[i] - R.a[j]) + (R.b[i] - R.b[j]) * (R.b[i] - R.b[j])); D[i * k + j] = D[j * k + i] = d; }
    for (e = 0; e < R.eu.length; e++) { i = R.eu[e]; j = R.ev[e]; d = D[i * k + j]; if (d < minN[i]) minN[i] = d; if (d < minN[j]) minN[j] = d; }
    for (i = 0; i < k; i++) if (minN[i] < Infinity) { clip += minN[i]; cn++; }
    clip = cn ? clip / cn : 0;
    var Gm = new Float32Array(k * k), heap = new Int32Array(k * 8 + 16), hd = new Float32Array(k * 8 + 16), hn, src, u, v, du, nd, row, nb, q, p, c, t, tn;
    for (src = 0; src < k; src++) {
      row = src * k; for (i = 0; i < k; i++) Gm[row + i] = Infinity; Gm[row + src] = 0; hn = 0; heap[hn] = src; hd[hn++] = 0;
      while (hn) {
        u = heap[0]; du = hd[0]; hn--;
        if (hn) { t = heap[hn]; tn = hd[hn]; p = 0; for (;;) { c = 2 * p + 1; if (c >= hn) break; if (c + 1 < hn && hd[c + 1] < hd[c]) c++; if (hd[c] >= tn) break; heap[p] = heap[c]; hd[p] = hd[c]; p = c; } heap[p] = t; hd[p] = tn; }
        if (du > Gm[row + u]) continue;
        nb = R.nb[u];
        for (q = 0; q < nb.length; q++) {
          v = nb[q]; nd = du + Math.max(0, D[u * k + v] - clip);
          if (nd < Gm[row + v]) { Gm[row + v] = nd; if (hn < heap.length) { p = hn++; while (p > 0) { c = (p - 1) >> 1; if (hd[c] <= nd) break; heap[p] = heap[c]; hd[p] = hd[c]; p = c; } heap[p] = v; hd[p] = nd; } }
        }
      }
    }
    return { D: D, G: Gm, clip: clip };
  }
  /* rim[c]: how much of patch c lies on the rim of the search (in pixels): the frame of the photo, or a loop drawn round the subject.
     A patch that reaches the rim easily through patches of its own color is background. fg: 0..1 per patch, other signs of the subject (focus).
     Answers { s: 0..1 how surely subject, bg: 0..1 how surely background, bc } */
  function salient(R, Wy, rim, w, h, fg, sure) {
    var k = R.k, S = R.S, D = Wy.D, Gm = Wy.G, i, j, v, ik;
    var gs = clamp(3 * Wy.clip, 5, 10), g2 = 1 / (2 * gs * gs), bc = new Float32Array(k), bg = new Float32Array(k), area, len, wg;
    for (i = 0; i < k; i++) {
      area = 0; len = 0;
      for (j = 0; j < k; j++) { v = Gm[i * k + j]; if (v === Infinity) continue; wg = Math.exp(-v * v * g2); area += wg * R.n[j] / (S * S); len += wg * rim[j] / S; }
      bc[i] = len / Math.sqrt(area || 1); bg[i] = 1 - Math.exp(-bc[i] * bc[i] / 2);
      if (sure && sure[i]) bg[i] = 1; else if (fg) bg[i] *= 1 - 0.8 * fg[i];
    }
    /* a patch stands out when it differs from the patches that are background, the near ones most */
    var ctr = new Float32Array(k), lo = Infinity, hi = -Infinity, sx = 1 / Math.max(w, h), ds;
    for (i = 0; i < k; i++) {
      v = 0;
      for (j = 0; j < k; j++) { ds = ((R.x[i] - R.x[j]) * (R.x[i] - R.x[j]) + (R.y[i] - R.y[j]) * (R.y[i] - R.y[j])) * sx * sx; v += D[i * k + j] * Math.exp(-ds / (2 * 0.4 * 0.4)) * bg[j] * R.n[j] / (S * S); }
      ctr[i] = v; if (v < lo) lo = v; if (v > hi) hi = v;
    }
    for (i = 0; i < k; i++) ctr[i] = (ctr[i] - lo) / (hi - lo + 1e-9);
    var th = otsu(ctr, R.n); for (i = 0; i < k; i++) { if (ctr[i] < th) ctr[i] = 0; if (fg) ctr[i] = Math.max(ctr[i], 0.85 * fg[i]); if (sure && sure[i]) ctr[i] = 0; }
    /* then every patch is made to agree with neighbors of its own color: one answer per thing, not per patch */
    var ns = clamp(3 * Wy.clip, 5, 10), n2 = 1 / (2 * ns * ns), nbs = [], nws = [], dg = new Float32Array(k), nn, a, b, q, seen = new Int32Array(k).fill(-1), wv;
    for (i = 0; i < k; i++) {
      nbs.push([]); nws.push([]); nn = R.nb[i]; seen[i] = i;
      for (a = 0; a < nn.length; a++) { q = R.nb[nn[a]]; for (b = -1; b < q.length; b++) { j = b < 0 ? nn[a] : q[b]; if (seen[j] === i) continue; seen[j] = i; wv = Math.exp(-D[i * k + j] * D[i * k + j] * n2) + 0.1; nbs[i].push(j); nws[i].push(wv); dg[i] += wv; } }
    }
    var s = new Float32Array(k), bw = new Float32Array(k), it, acc;
    for (i = 0; i < k; i++) { bw[i] = ((sure && sure[i]) || (bc[i] > 3 && !(fg && fg[i] > 0.5)) ? 1000 : bg[i]) * 5; s[i] = ctr[i]; }
    for (it = 0; it < 90; it++) for (i = 0; i < k; i++) { acc = ctr[i]; nn = nbs[i]; q = nws[i]; for (j = 0; j < nn.length; j++) acc += q[j] * s[nn[j]]; s[i] = acc / (dg[i] + bw[i] + ctr[i] + 1e-9); }
    lo = Infinity; hi = -Infinity; for (i = 0; i < k; i++) { if (s[i] < lo) lo = s[i]; if (s[i] > hi) hi = s[i]; }
    for (i = 0; i < k; i++) s[i] = (s[i] - lo) / (hi - lo + 1e-9);
    return { s: s, bg: bg, bc: bc };
  }
  /* the threshold that best parts a set of weighted values in two */
  function otsu(v, wt) {
    var Bn = 64, hist = new Float64Array(Bn), n = 0, i, b, sum = 0;
    for (i = 0; i < v.length; i++) { b = clamp(v[i] * Bn | 0, 0, Bn - 1); hist[b] += wt ? wt[i] : 1; n += wt ? wt[i] : 1; sum += b * (wt ? wt[i] : 1); }
    var wB = 0, sB = 0, best = -1, bt = Bn / 2, mB, mF, bet;
    for (b = 0; b < Bn; b++) { wB += hist[b]; if (!wB) continue; if (wB >= n) break; sB += b * hist[b]; mB = sB / wB; mF = (sum - sB) / (n - wB); bet = wB * (n - wB) * (mB - mF) * (mB - mF); if (bet > best) { best = bet; bt = b + 1; } }
    return bt / Bn;
  }
  /* how sharp each patch is: the fine detail in it, on a scale where each step is about 2.7 times more */
  function sharpness(L, w, h, sl, R) {
    var n = w * h, k = R.k, bl = boxBlur(L, w, h, 1), e = new Float32Array(n), i, c, f = new Float32Array(k);
    for (i = 0; i < n; i++) e[i] = Math.abs(L[i] - bl[i]);
    e = boxBlur(e, w, h, Math.max(2, Math.round(R.S * 0.8)));
    for (i = 0; i < n; i++) f[sl.lab[i]] += e[i];
    for (c = 0; c < k; c++) f[c] = Math.log(1e-3 + f[c] / R.n[c]);
    return f;
  }
  /* how much sharper each patch is than the rim: a subject in focus before a soft background shows up at once.
     Answers null when the photo is as sharp at its rim as anywhere, and the cue has nothing to say. */
  function focusOf(sh, R, rim) {
    var k = R.k, fr = [], all = [], lo, hi, c, f = new Float32Array(k);
    for (c = 0; c < k; c++) { all.push(sh[c]); if (rim[c] > 0) fr.push(sh[c]); }
    if (fr.length < 4) return null;
    fr.sort(function (a, b) { return a - b; }); all.sort(function (a, b) { return a - b; });
    lo = fr[fr.length >> 1]; hi = all[Math.floor(all.length * 0.92)];
    if (hi - lo < 0.9) return null;                     /* under about two and a half times sharper: not a soft background */
    lo += (hi - lo) * 0.25;
    for (c = 0; c < k; c++) f[c] = clamp((sh[c] - lo) / (hi - lo), 0, 1);
    return f;
  }

  /* ---------- 4. the cut ---------- */
  /* Dinic's largest flow on a small graph. add(u, v, cap, back) lays a pipe; run(s, t) fills them; side(s) says which nodes the source still reaches. */
  function Flow(n) {
    var head = new Int32Array(n).fill(-1), to = [], cap = [], nxt = [], lvl = new Int32Array(n), itr = new Int32Array(n), qu = new Int32Array(n);
    function add(u, v, c, r) { to.push(v); cap.push(c); nxt.push(head[u]); head[u] = to.length - 1; to.push(u); cap.push(r || 0); nxt.push(head[v]); head[v] = to.length - 1; }
    function bfs(s, t) {
      lvl.fill(-1); lvl[s] = 0; var a = 0, b = 0, u, e; qu[b++] = s;
      while (a < b) { u = qu[a++]; for (e = head[u]; e >= 0; e = nxt[e]) if (cap[e] > 1e-9 && lvl[to[e]] < 0) { lvl[to[e]] = lvl[u] + 1; qu[b++] = to[e]; } }
      return lvl[t] >= 0;
    }
    function run(s, t) {
      var total = 0, st = new Int32Array(n + 1), pe = new Int32Array(n + 1), sp, u, e, v, f, i, found;
      while (bfs(s, t)) {
        for (i = 0; i < n; i++) itr[i] = head[i];
        for (;;) {
          /* one path at a time down the levels, without recursion */
          sp = 0; st[0] = s; found = false;
          while (sp >= 0) {
            u = st[sp]; if (u === t) { found = true; break; }
            for (e = itr[u]; e >= 0; e = nxt[e]) { if (cap[e] > 1e-9 && lvl[to[e]] === lvl[u] + 1) break; }
            itr[u] = e;
            if (e < 0) { lvl[u] = -1; sp--; continue; }
            pe[sp + 1] = e; st[++sp] = to[e];
          }
          if (!found) break;
          f = Infinity; for (i = 1; i <= sp; i++) if (cap[pe[i]] < f) f = cap[pe[i]];
          for (i = 1; i <= sp; i++) { cap[pe[i]] -= f; cap[pe[i] ^ 1] += f; }
          total += f;
        }
      }
      return total;
    }
    return { add: add, run: run, reach: function (s) { lvl.fill(-1); lvl[s] = 0; var a = 0, b = 0, u, e; qu[b++] = s; while (a < b) { u = qu[a++]; for (e = head[u]; e >= 0; e = nxt[e]) if (cap[e] > 1e-9 && lvl[to[e]] < 0) { lvl[to[e]] = 1; qu[b++] = to[e]; } } return lvl; } };
  }
  /* how likely a color is under each side's colors: every patch that belongs to a side vouches for the colors near its own.
     wf, wb: how much each patch vouches for the subject and for the background */
  function density(R, D, wf, wb, hb) {
    var k = R.k, pf = new Float32Array(k), pb = new Float32Array(k), i, j, sf = 0, sb = 0, g, h2 = 1 / (2 * hb * hb);
    for (j = 0; j < k; j++) { sf += R.n[j] * wf[j]; sb += R.n[j] * wb[j]; }
    for (j = 0; j < k; j++) { if (!wf[j] && !wb[j]) continue; for (i = 0; i < k; i++) { g = D[i * k + j]; g = Math.exp(-g * g * h2) * R.n[j]; pf[i] += g * wf[j]; pb[i] += g * wb[j]; } }
    for (i = 0; i < k; i++) { pf[i] /= sf || 1; pb[i] /= sb || 1; }
    return [pf, pb];
  }
  /* lab: a first guess, 1 subject. hard: 1 surely subject, 2 surely background, 0 open. pi: how far each patch leans to the subject before
     color is asked (log odds, per pixel). wf0, wb0: the patches each side's colors are first learned from. */
  function cutPatches(R, D, lab, hard, pi, wf0, wb0, o) {
    var k = R.k, it, i, e, den, pf, pb, uf, ub, fl2, lv, changed, be = 0, bn = 0, BIG = 1e9, wf = new Float32Array(k), wb = new Float32Array(k);
    for (e = 0; e < R.eu.length; e++) { be += R.ed[e] * R.ed[e] * R.el[e]; bn += R.el[e]; }
    be = 1 / (2 * be / (bn || 1) + 1e-9);
    for (it = 0; it < o.iters; it++) {
      if (it === 0 && wf0) den = density(R, D, wf0, wb0, o.hb);
      else { for (i = 0; i < k; i++) { wf[i] = lab[i]; wb[i] = 1 - lab[i]; } den = density(R, D, wf, wb, o.hb); }
      pf = den[0]; pb = den[1]; fl2 = Flow(k + 2);
      for (i = 0; i < k; i++) {
        uf = R.n[i] * (-Math.log(pf[i] + 1e-4) + (pi[i] < 0 ? -pi[i] : 0)); ub = R.n[i] * (-Math.log(pb[i] + 1e-4) + (pi[i] > 0 ? pi[i] : 0));
        if (hard[i] === 1) { ub = BIG; uf = 0; } else if (hard[i] === 2) { uf = BIG; ub = 0; }
        fl2.add(k, i, ub); fl2.add(i, k + 1, uf);        /* cutting a patch from the source costs what it would cost to call it background */
      }
      for (e = 0; e < R.eu.length; e++) { lv = o.gamma * R.el[e] * Math.exp(-be * R.ed[e] * R.ed[e]); fl2.add(R.eu[e], R.ev[e], lv, lv); }
      fl2.run(k, k + 1); lv = fl2.reach(k); changed = 0;
      for (i = 0; i < k; i++) { e = lv[i] >= 0 ? 1 : 0; if (e !== lab[i]) { lab[i] = e; changed++; } }
      if (!changed && it > 0) break;
    }
    return lab;
  }

  /* ---------- 5. the border, pixel by pixel ---------- */
  function dilate(M, w, h, r, val) {       /* every pixel within r of a pixel equal to val becomes val (square brush) */
    var a = new Float32Array(w * h), i; for (i = 0; i < w * h; i++) a[i] = M[i] === val ? 1 : 0;
    a = boxBlur(a, w, h, r); var o = new Uint8Array(M); for (i = 0; i < w * h; i++) if (a[i] > 1e-6) o[i] = val; return o;
  }
  function cutBand(M, L, A, B, w, h, R, D2, labK, hardPx, o) {
    var n = w * h, r = o.band, near1 = dilate(M, w, h, r, 1), near0 = dilate(M, w, h, r, 0), id = new Int32Array(n).fill(-1), cnt = 0, i, x, y, j, k = R.k, c;
    for (i = 0; i < n; i++) if (near1[i] === 1 && near0[i] === 0 && !(hardPx && hardPx[i])) id[i] = cnt++;
    if (!cnt || cnt > 60000) return M;
    /* each side's colors, from its own patches */
    var fs = [], bs = [], fw = 0, bw = 0; for (c = 0; c < k; c++) { if (labK[c]) { fs.push(c); fw += R.n[c]; } else { bs.push(c); bw += R.n[c]; } }
    /* how far each pixel lies inside its own side. The further in, the more it costs to change it: the border may slide a few pixels onto an edge,
       but a thin limb, all of which lies near a border, is not argued away by the colors of the larger shapes */
    var inv = new Uint8Array(n); for (i = 0; i < n; i++) inv[i] = M[i] ? 0 : 1;
    var dIn = depthOf(M, w, h, true), dOut = depthOf(inv, w, h, true), hold = o.hold == null ? 0.9 : o.hold, hb2;
    var h2 = 1 / (2 * o.hb * o.hb), fl2 = Flow(cnt + 2), s = cnt, t = cnt + 1, pf, pb, d, q, be = 0, bn = 0, BIG = 1e9, nb, wv, dd;
    for (i = 0; i < n; i++) if (id[i] >= 0) { x = i % w; if (x < w - 1 && id[i + 1] >= 0) { d = (L[i] - L[i + 1]) * (L[i] - L[i + 1]) + (A[i] - A[i + 1]) * (A[i] - A[i + 1]) + (B[i] - B[i + 1]) * (B[i] - B[i + 1]); be += d; bn++; } }
    be = 1 / (2 * be / (bn || 1) + 1e-9);
    var OFF = [[1, 0, 1], [0, 1, 1], [1, 1, 0.7071], [-1, 1, 0.7071]];
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x; if (id[i] < 0) continue;
      pf = 0; pb = 0;
      for (q = 0; q < fs.length; q++) { c = fs[q]; d = (L[i] - R.l[c]) * (L[i] - R.l[c]) + (A[i] - R.a[c]) * (A[i] - R.a[c]) + (B[i] - R.b[c]) * (B[i] - R.b[c]); if (d * h2 < 12) pf += Math.exp(-d * h2) * R.n[c]; }
      for (q = 0; q < bs.length; q++) { c = bs[q]; d = (L[i] - R.l[c]) * (L[i] - R.l[c]) + (A[i] - R.a[c]) * (A[i] - R.a[c]) + (B[i] - R.b[c]) * (B[i] - R.b[c]); if (d * h2 < 12) pb += Math.exp(-d * h2) * R.n[c]; }
      pf = -Math.log(pf / (fw || 1) + 1e-4); pb = -Math.log(pb / (bw || 1) + 1e-4);
      hb2 = hold * Math.min(4, (M[i] ? dIn[i] : dOut[i]) - 0.5); if (hb2 > 0) { if (M[i]) pb += hb2; else pf += hb2; }
      fl2.add(s, id[i], pb); fl2.add(id[i], t, pf);
      for (q = 0; q < 4; q++) {
        var xx = x + OFF[q][0], yy = y + OFF[q][1]; if (xx < 0 || xx >= w || yy >= h) continue; j = yy * w + xx;
        dd = (L[i] - L[j]) * (L[i] - L[j]) + (A[i] - A[j]) * (A[i] - A[j]) + (B[i] - B[j]) * (B[i] - B[j]); wv = o.gamma * OFF[q][2] * Math.exp(-be * dd);
        if (id[j] >= 0) fl2.add(id[i], id[j], wv, wv);
        else if (M[j]) fl2.add(s, id[i], wv); else fl2.add(id[i], t, wv);     /* the band's rim is held by what lies beyond it */
      }
      for (q = 0; q < 4; q++) {            /* and the neighbors behind, when they are beyond the band */
        xx = x - OFF[q][0]; yy = y - OFF[q][1]; if (xx < 0 || xx >= w || yy < 0) continue; j = yy * w + xx; if (id[j] >= 0) continue;
        dd = (L[i] - L[j]) * (L[i] - L[j]) + (A[i] - A[j]) * (A[i] - A[j]) + (B[i] - B[j]) * (B[i] - B[j]); wv = o.gamma * OFF[q][2] * Math.exp(-be * dd);
        if (M[j]) fl2.add(s, id[i], wv); else fl2.add(id[i], t, wv);
      }
    }
    fl2.run(s, t); nb = fl2.reach(s);
    var out = new Uint8Array(M); for (i = 0; i < n; i++) if (id[i] >= 0) out[i] = nb[id[i]] >= 0 ? 1 : 0;
    return out;
  }
  /* keep the big pieces, close the pinholes */
  function tidy(M, w, h, o) {
    var n = w * h, lab = new Int32Array(n).fill(-1), list = new Int32Array(n), sizes = [], touch = [], i, p, sp, top, x, y, c = 0, v, big = 0;
    function flood(i0, val) {
      sp = 0; list[sp++] = i0; lab[i0] = c; var tb = false;
      for (top = 0; top < sp; top++) {
        p = list[top]; x = p % w; y = (p / w) | 0; if (x === 0 || y === 0 || x === w - 1 || y === h - 1) tb = true;
        if (x > 0 && lab[p - 1] < 0 && M[p - 1] === val) { lab[p - 1] = c; list[sp++] = p - 1; }
        if (x < w - 1 && lab[p + 1] < 0 && M[p + 1] === val) { lab[p + 1] = c; list[sp++] = p + 1; }
        if (y > 0 && lab[p - w] < 0 && M[p - w] === val) { lab[p - w] = c; list[sp++] = p - w; }
        if (y < h - 1 && lab[p + w] < 0 && M[p + w] === val) { lab[p + w] = c; list[sp++] = p + w; }
      }
      sizes.push(sp); touch.push(tb); c++;
    }
    for (i = 0; i < n; i++) if (lab[i] < 0) { v = M[i]; flood(i, v); if (v && sizes[c - 1] > big) big = sizes[c - 1]; }
    var out = new Uint8Array(n);
    for (i = 0; i < n; i++) { v = M[i]; c = lab[i]; out[i] = v ? (sizes[c] >= o.piece * big ? 1 : 0) : (!touch[c] && sizes[c] < o.hole * n ? 1 : 0); }
    return out;
  }
  /* a guided filter (He, Sun and Tang): the mask is feathered, and its edge slides onto the edges of the photo's own light and dark */
  function feather(M, Gd, w, h, r, eps) {
    var n = w * h, p = new Float32Array(n), i, Ip = new Float32Array(n), II = new Float32Array(n);
    for (i = 0; i < n; i++) { p[i] = M[i]; Ip[i] = Gd[i] * M[i]; II[i] = Gd[i] * Gd[i]; }
    var mI = boxBlur(Gd, w, h, r), mp = boxBlur(p, w, h, r), mIp = boxBlur(Ip, w, h, r), mII = boxBlur(II, w, h, r), a = new Float32Array(n), b = new Float32Array(n);
    for (i = 0; i < n; i++) { a[i] = (mIp[i] - mI[i] * mp[i]) / (mII[i] - mI[i] * mI[i] + eps); b[i] = mp[i] - a[i] * mI[i]; }
    a = boxBlur(a, w, h, r); b = boxBlur(b, w, h, r);
    for (i = 0; i < n; i++) p[i] = clamp(a[i] * Gd[i] + b[i], 0, 1);
    return p;
  }
  function grow(M, w, h, W, H) {          /* a small mask laid over a larger picture, soft between its pixels */
    var o = new Float32Array(W * H), x, y, fx, fy, x0, y0, x1, y1, a, b;
    for (y = 0; y < H; y++) { fy = clamp((y + 0.5) * h / H - 0.5, 0, h - 1); y0 = fy | 0; y1 = Math.min(h - 1, y0 + 1); fy -= y0;
      for (x = 0; x < W; x++) { fx = clamp((x + 0.5) * w / W - 0.5, 0, w - 1); x0 = fx | 0; x1 = Math.min(w - 1, x0 + 1); fx -= x0; a = M[y0 * w + x0] * (1 - fx) + M[y0 * w + x1] * fx; b = M[y1 * w + x0] * (1 - fx) + M[y1 * w + x1] * fx; o[y * W + x] = a * (1 - fy) + b * fy; } }
    return o;
  }

  /* ---------- the whole reading ---------- */
  /* What can be known of a photo before anyone points at it: its patches, how they connect, how sharp each is. Kept between readings of the same photo.
     src: { w, h, d: straight RGBA }, long side about 480. */
  function prep(src, o) {
    o = o || {};
    var W = src.w, H = src.h, f = Math.max(1, Math.round(Math.max(W, H) / (o.size || 240))), sm = shrink(src.d, W, H, f), w = sm.w, h = sm.h, n = w * h;
    var lab3 = toLab(sm.d, n), sl = slic(lab3[0], lab3[1], lab3[2], w, h, o.patches || 420, o.compact || 12), R = regions(sl, lab3[0], lab3[1], lab3[2], w, h, null);
    return { W: W, H: H, f: f, w: w, h: h, L: lab3[0], A: lab3[1], B: lab3[2], sl: sl, R: R, Wy: ways(R), sh: sharpness(lab3[0], w, h, sl, R), d: src.d, big: null };
  }
  /* a closed line drawn over the photo (points in 0..1), filled: 1 inside */
  function loopMask(pts, w, h) {
    var M = new Uint8Array(w * h), y, i, j, xs, x, n = pts.length, yy, a, b, k;
    for (y = 0; y < h; y++) {
      yy = (y + 0.5) / h; xs = [];
      for (i = 0, j = n - 1; i < n; j = i++) { a = pts[i]; b = pts[j]; if ((a[1] > yy) !== (b[1] > yy)) xs.push((a[0] + (yy - a[1]) / (b[1] - a[1]) * (b[0] - a[0])) * w); }
      xs.sort(function (p, q) { return p - q; });
      for (k = 0; k + 1 < xs.length; k += 2) for (x = Math.max(0, Math.ceil(xs[k] - 0.5)); x < Math.min(w, xs[k + 1] - 0.5); x++) M[y * w + x] = 1;
    }
    return M;
  }
  /* a closed line as m points evenly spaced along it, in pixels, with the direction that points into the loop at each */
  function along(pts, m, w, h) {
    var n = pts.length, len = [], tot = 0, i, j, a, b, d, t, s, seg = 0, acc = 0, ar = 0, tx, ty, l, o = { x: new Float32Array(m), y: new Float32Array(m), nx: new Float32Array(m), ny: new Float32Array(m), len: 0 };
    for (i = 0; i < n; i++) { a = pts[i]; b = pts[(i + 1) % n]; d = Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) * w * w + (b[1] - a[1]) * (b[1] - a[1]) * h * h); len.push(d); tot += d; }
    for (j = 0; j < m; j++) { s = tot * j / m; while (seg < n - 1 && acc + len[seg] < s) { acc += len[seg]; seg++; } a = pts[seg]; b = pts[(seg + 1) % n]; t = len[seg] ? (s - acc) / len[seg] : 0; o.x[j] = (a[0] + (b[0] - a[0]) * t) * w; o.y[j] = (a[1] + (b[1] - a[1]) * t) * h; }
    for (j = 0; j < m; j++) { i = (j + 1) % m; ar += o.x[j] * o.y[i] - o.x[i] * o.y[j]; }
    for (j = 0; j < m; j++) { a = (j + m - 2) % m; b = (j + 2) % m; tx = o.x[b] - o.x[a]; ty = o.y[b] - o.y[a]; l = Math.sqrt(tx * tx + ty * ty) || 1; o.nx[j] = (ar > 0 ? -ty : ty) / l; o.ny[j] = (ar > 0 ? tx : -tx) / l; }
    o.len = tot; return o;
  }
  /* How far inside a drawn line the subject begins, at each point along the line (pixels). A line traced along the outline leaves almost
     no gap; a quick ring round the whole thing leaves a wide one. wall: 1 for each pixel that is walled off from what lies outside the line.
     From each point of the line, the nearest walled-off pixel straight ahead (within 40 degrees of straight in) is where the subject begins.
     Where nothing is found, because the subject there is the color of its background, the gap is carried over from the stretches on both
     sides. */
  function gapOf(loop, wall, w, h, tol) {
    var m = 96, ln = along(loop, m, w, h), x0 = w, x1 = 0, y0 = h, y1 = 0, j, i, x, y, px = [], py = [], dx, dy, dot, d2, best;
    for (j = 0; j < m; j++) { if (ln.x[j] < x0) x0 = ln.x[j]; if (ln.x[j] > x1) x1 = ln.x[j]; if (ln.y[j] < y0) y0 = ln.y[j]; if (ln.y[j] > y1) y1 = ln.y[j]; }
    for (y = 0; y < h; y += 2) for (x = 0; x < w; x += 2) if (wall[y * w + x]) { px.push(x); py.push(y); }
    var far = 0.3 * Math.min(x1 - x0, y1 - y0), far2 = far * far, W = new Float32Array(m), ok = new Uint8Array(m), nOk = 0, g = new Float32Array(m), sx, sy, nx, ny;
    for (j = 0; j < m; j++) {
      sx = clamp(ln.x[j], 0, w - 1); sy = clamp(ln.y[j], 0, h - 1); nx = ln.nx[j]; ny = ln.ny[j]; best = far2;
      for (i = 0; i < px.length; i++) { dx = px[i] - sx; dy = py[i] - sy; d2 = dx * dx + dy * dy; if (d2 >= best) continue; dot = dx * nx + dy * ny; if (dot > 0 && dot * dot >= 0.587 * d2) best = d2; else if (d2 < 4) best = d2; }
      if (best < far2) { W[j] = Math.sqrt(best); ok[j] = 1; nOk++; }
    }
    if (nOk < 0.15 * m) return { g: g, ln: ln, found: nOk / m, usual: 0 };
    var srt = []; for (j = 0; j < m; j++) if (ok[j]) srt.push(W[j]); srt.sort(function (p, q) { return p - q; });
    /* one part of a line is not much looser than the rest: a wall found more than two and a half times the usual gap away belongs to
       another part of the subject, and counts as nothing found */
    var usual = srt[srt.length >> 1], cap = Math.max(2.5 * usual, tol), a, b, n2, t, left = 0;
    for (j = 0; j < m; j++) { if (ok[j] && W[j] > cap) ok[j] = 0; if (ok[j]) { g[j] = W[j]; left++; } }
    if (!left) return { g: g, ln: ln, found: 0, usual: usual };
    /* stretches with nothing found: a straight carry from one end to the other */
    for (j = 0; j < m; j++) if (ok[j] && !ok[(j + 1) % m]) { a = j; n2 = 1; while (!ok[(a + n2) % m]) n2++; b = (a + n2) % m; for (i = 1; i < n2; i++) { t = i / n2; g[(a + i) % m] = W[a] * (1 - t) + W[b] * t; } }
    /* then the odd one out is dropped (middle of five) and the rest eased (mean of five) */
    var g2 = new Float32Array(m), five = [0, 0, 0, 0, 0];
    for (j = 0; j < m; j++) { for (i = 0; i < 5; i++) five[i] = g[(j + i - 2 + m) % m]; five.sort(function (p, q) { return p - q; }); g2[j] = five[2]; }
    for (j = 0; j < m; j++) { t = 0; for (i = -2; i <= 2; i++) t += g2[(j + i + m) % m]; g[j] = t / 5; }
    return { g: g, ln: ln, found: nOk / m, usual: usual };
  }
  /* how far inside a shape each of its pixels lies, in pixels (two sweeps, straight and diagonal steps) */
  function depthOf(M, w, h, open) {
    var d = new Float32Array(w * h), x, y, i, v, BIG = 1e6, E = open ? BIG : 1;      /* open: the frame of the photo is not an edge of the shape */
    for (i = 0; i < w * h; i++) d[i] = M[i] ? BIG : 0;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) { i = y * w + x; if (!d[i]) continue; v = d[i]; if (x > 0) v = Math.min(v, d[i - 1] + 1); else v = Math.min(v, E); if (y > 0) { v = Math.min(v, d[i - w] + 1); if (x > 0) v = Math.min(v, d[i - w - 1] + 1.414); if (x < w - 1) v = Math.min(v, d[i - w + 1] + 1.414); } else v = Math.min(v, E); d[i] = v; }
    for (y = h - 1; y >= 0; y--) for (x = w - 1; x >= 0; x--) { i = y * w + x; if (!d[i]) continue; v = d[i]; if (x < w - 1) v = Math.min(v, d[i + 1] + 1); else v = Math.min(v, E); if (y < h - 1) { v = Math.min(v, d[i + w] + 1); if (x > 0) v = Math.min(v, d[i + w - 1] + 1.414); if (x < w - 1) v = Math.min(v, d[i + w + 1] + 1.414); } else v = Math.min(v, E); d[i] = v; }
    return d;
  }
  /* the border at full size: the small mask is laid over the large picture and settled along its light and dark */
  function finish(P, M) {
    var W = P.W, H = P.H, w = P.w, h = P.h, i;
    if (!P.big) { P.big = toLab(P.d, W * H)[0]; for (i = 0; i < W * H; i++) P.big[i] /= 100; }
    var g = grow(M, w, h, W, H), soft = feather(g, P.big, W, H, Math.max(2, Math.round(P.f * 2.2)), 0.0012), mask = new Uint8Array(W * H);
    for (i = 0; i < W * H; i++) mask[i] = clamp((soft[i] - 0.5) * 2.6 + 0.5, 0, 1) * 255;
    return mask;
  }
  function extent(M, w, h) {
    var share = 0, x0 = w, y0 = h, x1 = -1, y1 = -1, onRim = 0, x, y, i;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) { i = y * w + x; if (M[i]) { share++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (x === 0 || y === 0 || x === w - 1 || y === h - 1) onRim++; } }
    return { share: share / (w * h), box: x1 < 0 ? [0, 0, 1, 1] : [x0 / w, y0 / h, (x1 + 1) / w, (y1 + 1) / h], rim: onRim / (2 * (w + h)) };
  }
  /* a subject already found, on this photo at another size or on a wider view of it: its border is settled again here, a few pixels either way */
  function settle(P, guide, o) {
    var w = P.w, h = P.h, n = w * h, R = P.R, k = R.k, sl = P.sl, M = new Uint8Array(n), gF = new Float32Array(k), labK = new Uint8Array(k), x, y, i, c, gx, gy;
    for (y = 0; y < h; y++) { gy = Math.min(guide.h - 1, (y + 0.5) / h * guide.h | 0); for (x = 0; x < w; x++) { gx = Math.min(guide.w - 1, (x + 0.5) / w * guide.w | 0); i = y * w + x; M[i] = guide.m[gy * guide.w + gx] > 127 ? 1 : 0; gF[sl.lab[i]] += M[i]; } }
    for (c = 0; c < k; c++) labK[c] = gF[c] / R.n[c] >= 0.5 ? 1 : 0;
    M = cutBand(M, P.L, P.A, P.B, w, h, R, null, labK, null, { band: o.band || 4, hb: o.hb || 6, gamma: o.gamma2 || 14 }); M = tidy(M, w, h, { piece: 0.08, hole: 0.02 });
    var e = extent(M, w, h);
    return { w: P.W, h: P.H, mask: finish(P, M), box: e.box, share: e.share, conf: 1, raw: 1, kind: e.share >= 0.025 ? 'subject' : 'whole', why: '', dbg: o.debug ? { w: w, h: h, lab: sl.lab, s: new Float32Array(k), bg: new Float32Array(k), bc: new Float32Array(k), labK: labK, foc: null, sep: 0, dist: 0, small: M } : null };
  }
  /* P: from prep. o.loop: [[x, y], ...] in 0..1, a line drawn round the subject: what is outside it is background for certain, and where the photo
     has nothing to say the cut follows the line. o.box: [x0, y0, x1, y1] in 0..1, a box round the subject, treated as a loop.
     o.sides: how far each side of the frame is trusted to be background [left, top, right, bottom].
     Answers { w, h, mask: Uint8Array 0..255 (soft), box: [x0, y0, x1, y1] in 0..1, share, conf: 0..1, kind: 'subject' | 'whole', why } */
  function solve(P, o) {
    o = o || {};
    var W = P.W, H = P.H, f = P.f, w = P.w, h = P.h, n = w * h, L = P.L, A = P.A, B = P.B, sl = P.sl, R = P.R, k = R.k, D = P.Wy.D, i, x, y, c, j;
    var keep = null, dep = null, inF = new Float32Array(k), dp = new Float32Array(k), loop = o.loop;
    if (!loop && o.box) loop = [[o.box[0], o.box[1]], [o.box[2], o.box[1]], [o.box[2], o.box[3]], [o.box[0], o.box[3]]];
    if (loop && loop.length > 2) {
      keep = loopMask(loop, w, h); dep = depthOf(keep, w, h);
      for (i = 0; i < n; i++) { c = sl.lab[i]; if (keep[i]) { inF[c]++; dp[c] += dep[i]; } }
      for (c = 0; c < k; c++) { dp[c] = inF[c] ? dp[c] / inF[c] : 0; inF[c] /= R.n[c]; }
    }
    /* o.marks: a coarse grid laid over the photo, one number per cell: 1 the cell is all subject, 2 it holds none of it, 0 some of each.
       A guide who can see what the photo shows, and cannot draw a clean outline, can still fill this in. */
    var marks = o.marks && o.marks.v && o.marks.v.length === o.marks.cols * o.marks.rows ? o.marks : null, mS = new Float32Array(k), mB = new Float32Array(k), dS = new Float32Array(k), dB = new Float32Array(k);
    if (marks) {
      var mc = marks.cols, mr = marks.rows, mv = marks.v, deep = new Uint8Array(mc * mr), gx, gy, ux, uy, same, t;
      for (gy = 0; gy < mr; gy++) for (gx = 0; gx < mc; gx++) {
        t = mv[gy * mc + gx]; if (!t) continue; same = 1;
        for (uy = -1; uy <= 1 && same; uy++) for (ux = -1; ux <= 1; ux++) { if (gx + ux < 0 || gx + ux >= mc || gy + uy < 0 || gy + uy >= mr) continue; if (mv[(gy + uy) * mc + gx + ux] !== t) { same = 0; break; } }
        deep[gy * mc + gx] = same;
      }
      for (y = 0; y < h; y++) { gy = Math.min(mr - 1, (y + 0.5) / h * mr | 0); for (x = 0; x < w; x++) { gx = Math.min(mc - 1, (x + 0.5) / w * mc | 0); t = mv[gy * mc + gx]; c = sl.lab[y * w + x]; if (t === 1) { mS[c]++; if (deep[gy * mc + gx]) dS[c]++; } else if (t === 2) { mB[c]++; if (deep[gy * mc + gx]) dB[c]++; } } }
      for (c = 0; c < k; c++) { mS[c] /= R.n[c]; mB[c] /= R.n[c]; dS[c] /= R.n[c]; dB[c] /= R.n[c]; }
    }
    /* o.guide: { w, h, m: 0..255 } the subject as it was found on a smaller or wider copy of this photo. Only its border is settled again, at this size. */
    var guide = o.guide && o.guide.m && o.guide.m.length === o.guide.w * o.guide.h ? o.guide : null;
    if (guide) return settle(P, guide, o);
    /* The rim of the search is the frame of the photo, and with a line drawn, everything outside the line as well. People, animals and things
       on tables run off the bottom of the frame, so the bottom is trusted least; a patch on the frame that is in sharp focus, or of a color the
       rest of the rim hardly has, is trusted less to be background too. What lies outside a drawn line is background for certain. */
    var rim = new Float32Array(k), hard = new Uint8Array(k), sure = new Uint8Array(k), SIDE = o.sides || [1, 1, 1, 0.6], foc, fq = new Float32Array(k), fqm = 0, tot = 0, v;
    for (c = 0; c < k; c++) {
      rim[c] = R.sides[0][c] * SIDE[0] + R.sides[1][c] * SIDE[1] + R.sides[2][c] * SIDE[2] + R.sides[3][c] * SIDE[3];
      if (keep && inF[c] < 0.5) { rim[c] = Math.max(rim[c], Math.sqrt(R.n[c])); sure[c] = 1; if (inF[c] < 0.25) hard[c] = 2; }
      if (marks && mB[c] >= 0.6) { rim[c] = Math.max(rim[c], Math.sqrt(R.n[c])); sure[c] = 1; if (dB[c] >= 0.75) hard[c] = 2; }
      if (marks && dS[c] >= 0.75) hard[c] = 1;
      tot += rim[c];
    }
    foc = o.focus === false ? null : focusOf(P.sh, R, rim);
    for (c = 0; c < k; c++) if (rim[c] > 0) { v = 0; for (j = 0; j < k; j++) if (rim[j] > 0) v += rim[j] * Math.exp(-D[c * k + j] * D[c * k + j] / (2 * 8 * 8)); fq[c] = v / (tot || 1); if (fq[c] > fqm) fqm = fq[c]; }
    for (c = 0; c < k; c++) if (rim[c] > 0 && !sure[c]) rim[c] *= (foc ? 1 - 0.85 * foc[c] : 1) * Math.pow(fq[c] / (fqm || 1), o.rare == null ? 0.7 : o.rare);
    var sal = salient(R, P.Wy, rim, w, h, foc, keep || marks ? sure : null), s = sal.s, labK = new Uint8Array(k), th = clamp(otsu(s, R.n), 0.2, 0.7), pi = new Float32Array(k), wf0 = new Float32Array(k), wb0 = new Float32Array(k), pr, den;
    var ld = o.lean == null ? 1.5 : o.lean;
    var q = null, gap = null;
    if (marks) {
      /* With cells marked, what is known to be background is the rim, so how walled off from it a patch is says more than how much it stands
         out: q, 0..1. The marked cells teach each side its colors; where no cell is all subject, the most walled-off patches do. */
      var ms = o.mark == null ? 2.5 : o.mark, ml = o.mlam == null ? 1.2 : o.mlam, anyS = 0; q = new Float32Array(k);
      for (c = 0; c < k; c++) { q[c] = sure[c] ? 0 : 1 - sal.bg[c]; if (mS[c] >= 0.75) anyS++; }
      for (c = 0; c < k; c++) {
        v = mS[c] - mB[c]; pr = clamp(q[c], 0.06, 0.94);
        labK[c] = hard[c] === 2 ? 0 : hard[c] === 1 ? 1 : v > 0.2 ? 1 : v < -0.2 ? 0 : q[c] > 0.5 ? 1 : 0;
        wf0[c] = mS[c] >= 0.75 ? 1 : v > -0.2 && q[c] > 0.6 ? (anyS ? 0.6 : 1) * q[c] : 0; wb0[c] = mB[c] >= 0.75 ? 1 : v < 0.2 && q[c] < 0.15 ? 0.5 : 0;
        pi[c] = ms * v + (1 - Math.abs(v)) * ml * Math.log(pr / (1 - pr));
      }
    } else if (keep && ld > 0) {
      /* A line drawn round the subject. Everything outside it is background. Inside it, the subject begins where the photo first shows a
         wall, which under a traced outline is at the line and under a quick ring is some way in (gapOf). Between the line and that wall
         a patch leans to the background; past it, to the subject, and stays so unless its color plainly belongs outside. Where the photo
         shows no wall at all, the line itself is the outline. o.gap false: the line is taken for the outline all the way round. */
      var tol = (o.tol || 0.04) * Math.max(w, h), gc = new Float32Array(k), wallPx, gj, gd, gb;
      if (o.gap !== false) {
        wallPx = new Uint8Array(n); for (i = 0; i < n; i++) wallPx[i] = keep[i] && !sure[sl.lab[i]] && sal.bg[sl.lab[i]] < 0.5 ? 1 : 0;
        gap = gapOf(loop, wallPx, w, h, tol);
        for (c = 0; c < k; c++) { if (inF[c] < 0.5) continue; gb = Infinity; gj = 0; for (j = 0; j < gap.g.length; j++) { gd = (gap.ln.x[j] - R.x[c]) * (gap.ln.x[j] - R.x[c]) + (gap.ln.y[j] - R.y[c]) * (gap.ln.y[j] - R.y[c]); if (gd < gb) { gb = gd; gj = j; } } gc[c] = gap.g[gj]; }
      }
      for (c = 0; c < k; c++) {
        v = (dp[c] - gc[c]) / tol; pr = clamp(Math.abs(v), 0, 1); pr = pr * pr * (3 - 2 * pr);
        labK[c] = hard[c] === 2 ? 0 : inF[c] >= 0.5 && v >= 0 ? 1 : 0;
        wf0[c] = inF[c] >= 0.75 && v >= 0 ? 1 : 0; wb0[c] = inF[c] < 0.5 ? 1 : v < 0 ? 0.5 * pr : 0;
        pi[c] = inF[c] >= 0.5 ? (v >= 0 ? ld * pr : -0.5 * ld * pr) : -1;
      }
    } else {
      /* no line, or a loose one: each side's colors are first learned from the patches it is surest of, and a patch that looks like the heart of
         the subject never teaches the background */
      /* o.read 'closed': a second reading of the same photo. The subject is everything walled off from the rim, however plain it is,
         where the first reading takes what stands out most. A white pot with a painted pattern is all pot in this one. */
      if (o.read === 'closed') { for (c = 0; c < k; c++) s[c] = sure[c] ? 0 : 1 - sal.bg[c]; th = 0.5; }
      for (c = 0; c < k; c++) { labK[c] = hard[c] === 2 ? 0 : s[c] > th ? 1 : 0; wf0[c] = hard[c] !== 2 && s[c] > th ? clamp((s[c] - th) / (1 - th) * 1.6, 0, 1) : 0; wb0[c] = hard[c] === 2 ? 1 : s[c] < th ? clamp((th - s[c]) / th * 1.6, 0, 1) * (0.25 + 0.75 * sal.bg[c]) : 0; }
      den = density(R, D, wf0, wb0, o.hb || 6);
      for (c = 0; c < k; c++) { if (wb0[c] && hard[c] !== 2 && den[0][c] > 0.6 * den[1][c]) wb0[c] *= 0.05; }
      var lam = o.lam == null ? 0.7 : o.lam;
      for (c = 0; c < k; c++) { pr = clamp(0.5 + (s[c] - th) * 0.9, 0.06, 0.94); pi[c] = lam * Math.log(pr / (1 - pr)); }
    }
    cutPatches(R, D, labK, hard, pi, wf0, wb0, { gamma: o.gamma || 6, hb: o.hb || 6, iters: 7 });
    if (marks) {
      /* a cell marked as holding some of the subject must hold some: where the cut left one empty, its most walled-off patch is taken for
         subject and the cut is made again, so a pale leg is not lost for being unlike the dark dress the colors were learned from */
      var cellOf = new Int32Array(k), round, added, cs, ct, best, bq;
      for (c = 0; c < k; c++) cellOf[c] = Math.min(mr - 1, R.y[c] / h * mr | 0) * mc + Math.min(mc - 1, R.x[c] / w * mc | 0);
      for (round = 0; round < 3; round++) {
        added = 0;
        for (j = 0; j < mc * mr; j++) {
          if (mv[j] !== 0) continue; cs = 0; ct = 0; best = -1; bq = 0.25;
          for (c = 0; c < k; c++) if (cellOf[c] === j) { ct += R.n[c]; if (labK[c]) cs += R.n[c]; else if (hard[c] !== 2 && q[c] > bq) { bq = q[c]; best = c; } }
          if (ct && cs / ct < 0.04 && best >= 0) { hard[best] = 1; labK[best] = 1; added++; }
        }
        if (!added) break;
        cutPatches(R, D, labK, hard, pi, null, null, { gamma: o.gamma || 6, hb: o.hb || 6, iters: 5 });
      }
    }
    var M = new Uint8Array(n); for (i = 0; i < n; i++) M[i] = labK[sl.lab[i]];
    M = tidy(M, w, h, { piece: 0.08, hole: 0.02 });
    var hardPx = null; if (keep) { hardPx = new Uint8Array(n); for (i = 0; i < n; i++) hardPx[i] = keep[i] ? 0 : 1; }
    if (o.band !== 0) { M = cutBand(M, L, A, B, w, h, R, null, labK, hardPx, { band: o.band || 4, hb: o.hb || 6, gamma: o.gamma2 || 14 }); M = tidy(M, w, h, { piece: 0.08, hole: 0.02 }); }
    /* measures of how far to trust it */
    var ext = extent(M, w, h), share = ext.share, sf = 0, sb = 0, nf = 0, nb2 = 0, wf = new Float32Array(k), wb = new Float32Array(k);
    for (c = 0; c < k; c++) { wf[c] = labK[c]; wb[c] = 1 - labK[c]; if (labK[c]) { sf += s[c] * R.n[c]; nf += R.n[c]; } else { sb += s[c] * R.n[c]; nb2 += R.n[c]; } }
    var sep = (nf ? sf / nf : 0) - (nb2 ? sb / nb2 : 0), dist2 = 0, dn = 0; den = density(R, D, wf, wb, o.hb || 6);
    for (c = 0; c < k; c++) { dist2 += R.n[c] * Math.abs(den[0][c] - den[1][c]) / (den[0][c] + den[1][c] + 1e-6); dn += R.n[c]; }
    dist2 /= dn || 1;
    var conf = clamp((sep - 0.25) / 0.45, 0, 1) * 0.5 + clamp((dist2 - 0.45) / 0.4, 0, 1) * 0.5, why = '', raw;
    var least = keep || marks ? 0.004 : 0.025;
    if (share < least) { conf = 0; why = 'small'; } else if (share > 0.9) { conf = 0; why = 'all'; } else if (ext.rim > 0.62) { conf *= 0.4; why = 'rim'; }
    raw = conf; if (keep || marks) conf = Math.max(conf, 0.6);
    return { w: W, h: H, mask: finish(P, M), box: ext.box, share: share, conf: conf, raw: raw, kind: (keep || marks || conf >= (o.trust || 0.3)) && share >= least && share <= 0.9 ? 'subject' : 'whole', why: why,
      dbg: o.debug ? { w: w, h: h, lab: sl.lab, s: q || s, bg: sal.bg, bc: sal.bc, labK: labK, foc: foc, sep: sep, dist: dist2, small: M, gap: gap } : null };
  }
  function find(src, o) { return solve(prep(src, o), o); }

  G.CUT = { find: find, prep: prep, solve: solve };
})(typeof self !== 'undefined' ? self : typeof globalThis !== 'undefined' ? globalThis : this);
/* letters.js
   Draws words the way a sign painter plans them: guidelines, letter boxes, outline, tone, polish.
   A word is set in a real typeface and read back as a shape. From the shape a piece of lettering is worked out
   (blocks in perspective, a fat face shaded like a sign, capitals cut with a chisel, a hill mapped in contours,
   balloons on strings, a wall of brick, and so on) and that piece is drawn stroke by stroke with the engine that
   draws the photographs: in graphite pencil alone, the paper left bare for the lights.
   read() needs a document; plan() does not, so words are planned in a worker.
   Needs pencil.js and plan.js. Exposes LETTERS on the global object.
*/
(function (G) {
  'use strict';
  var P = G.PENCIL, PL = G.PLAN, clamp = P.clamp, sstep = P.sstep, blur = PL.blur, PI = Math.PI;

  /* resolves when the typeface can draw the word, or when ms have gone by without it. The word is named because a
     typeface cut down to a few letters is only fetched when one of those letters is asked for. */
  function ready(family, weight, ms, text) {
    if (typeof document === 'undefined' || !document.fonts || !document.fonts.load) return Promise.resolve();
    var css = G.FONTS_CSS || Promise.resolve();
    return Promise.race([css.then(function () { return document.fonts.load((weight || 400) + ' 64px ' + family, (text || '') + 'xdhlgypDH'); }).catch(function () {}), new Promise(function (r) { setTimeout(r, ms || 1800); })]);
  }

  /* set the word in type and read it back as a field: 1 inside the letters, 0 outside. XH: the x-height to read it at, in px
     (for a word set all in capitals, caps, the height of the capitals) */
  function read(text, family, weight, XH, caps) {
    XH = XH || 62;
    var PAD = Math.round(XH * 0.6), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), f = function (s) { return weight + ' ' + s + 'px ' + family; };
    x.font = f(100);
    var xm = x.measureText(caps ? 'H' : 'x'), fs = 100 * XH / (xm.actualBoundingBoxAscent || 52);
    x.font = f(fs);
    var m = x.measureText(text), tall = x.measureText('dhl'), low = x.measureText('gyp'), cap = x.measureText('D');
    var asc = Math.max(m.actualBoundingBoxAscent || fs * 0.75, tall.actualBoundingBoxAscent || 0), desc = Math.max(m.actualBoundingBoxDescent || 0, 2);
    var left = m.actualBoundingBoxLeft || 0, w = Math.ceil(Math.max(m.width, (m.actualBoundingBoxRight || m.width) + left) + PAD * 2), h = Math.ceil(asc + desc + PAD * 2), base = PAD + asc, i;
    c.width = w; c.height = h; x.font = f(fs); x.fillStyle = '#fff'; x.textBaseline = 'alphabetic';
    x.fillText(text, PAD + left, base);
    var d = x.getImageData(0, 0, w, h).data, M = new Float32Array(w * h);
    for (i = 0; i < w * h; i++) M[i] = d[i * 4 + 3] / 255;
    var xs = [];
    for (i = 0; i <= text.length; i++) xs.push(PAD + left + x.measureText(text.slice(0, i)).width);
    return { text: text, w: w, h: h, M: M, base: base, xh: XH, pad: PAD, asc: tall.actualBoundingBoxAscent || asc, cap: cap.actualBoundingBoxAscent || asc, desc: low.actualBoundingBoxDescent || desc, hasDesc: /[gjpqy]/.test(text), xs: xs };
  }

  /* distance, in px, from every pixel inside the shape to its edge (or, with inv, from every pixel outside it) */
  function edt(M, w, h, inv) {
    var INF = 1e20, n = w * h, f = new Float64Array(n), i, x, y, q, k, s, mx = Math.max(w, h), g = new Float64Array(mx), d = new Float64Array(mx), v = new Int32Array(mx), z = new Float64Array(mx + 1), out = new Float32Array(n);
    for (i = 0; i < n; i++) f[i] = ((M[i] > 0.5) !== !!inv) ? INF : 0;
    function d1(len) {
      k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
      for (q = 1; q < len; q++) {
        s = ((g[q] + q * q) - (g[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
        while (s <= z[k] && k > 0) { k--; s = ((g[q] + q * q) - (g[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
        k++; v[k] = q; z[k] = s; z[k + 1] = INF;
      }
      k = 0;
      for (q = 0; q < len; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + g[v[k]]; }
    }
    for (x = 0; x < w; x++) { for (y = 0; y < h; y++) g[y] = f[y * w + x]; d1(h); for (y = 0; y < h; y++) f[y * w + x] = d[y]; }
    for (y = 0; y < h; y++) { for (x = 0; x < w; x++) g[x] = f[y * w + x]; d1(w); for (x = 0; x < w; x++) out[y * w + x] = Math.sqrt(Math.min(d[x], 1e12)); }
    return out;
  }
  function hash2(a, b) { var t = Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663); t = Math.imul(t ^ t >>> 13, 1274126177); return ((t ^ t >>> 16) >>> 0) / 4294967296; }
  /* how far a point is outside a box with rounded corners (negative inside) */
  function sdBox(px, py, ax, ay, bx, by, rad) { var dx = Math.abs(px - (ax + bx) / 2) - ((bx - ax) / 2 - rad), dy = Math.abs(py - (ay + by) / 2) - ((by - ay) / 2 - rad); return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - rad; }

  /* Everything is drawn in graphite: a hard pencil for the construction, HB, 2B and 4B for the letters. The lights are
     the paper itself, left alone. No ink, no chalk, no second color. */

  /* m: what read() gave. style: one of the styles below. o: seed, guides (false to leave them out), rich (more construction lines), guide (tool) */
  function plan(m, style, o) {
    o = o || {};
    var w = m.w, h = m.h, M = m.M, n = w * h, XH = m.xh, u = XH / 62, i, x, y, q, j, text = m.text;
    var pk = new P.Pack([]), r = P.rng(o.seed || 3), S = { r: r, seed: (o.seed || 3) * 977 }, ph = [];
    var guide = o.guide || '2H', top = m.base - Math.max(m.asc, m.cap), bot = m.base + (m.hasDesc ? m.desc : 0);
    var D = new Float32Array(n), F = { w: w, h: h, M: M, ori: null, coh: null, tex: null, K: 1 }, E = new PL.Easel(F, pk, r);
    /* PX: how many of these units one px of the screen is, so that lines stay apart on the screen whatever size the word is planned at.
       RULED: the second way of drawing all this, every line laid with a rule and none let go. */
    var PX = 1 / (o.k || 1), RULED = o.look === 'rule', FLICK = RULED ? 0 : 0.85, HAND = RULED ? 0.7 : 1.5, GMIN = (o.gmin || (RULED ? 2.2 : 2.5)) * PX;
    var LX = -0.52, LY = -0.62, LZ = 0.59, wx0 = m.xs[0], wx1 = m.xs[m.xs.length - 1], cxw = (wx0 + wx1) / 2, measure = false, STEPS = [], grid = 0, slant = false, vx = 0, vy = 0;
    function field(v) { var a = new Float32Array(n); if (v) a.fill(v); return a; }
    function inb(px, py) { return px >= 0 && py >= 0 && px < w && py < h; }
    function vv(yy) { return clamp((yy - top) / (bot - top), 0, 1); }
    function qi(px, py) { var a = px | 0, b = py | 0; return (b < 0 ? 0 : b >= h ? h - 1 : b) * w + (a < 0 ? 0 : a >= w ? w - 1 : a); }
    function smp(A, px, py) { var a = px | 0, b = py | 0, fx, fy, k; if (px < 0 || py < 0 || a >= w - 1 || b >= h - 1) return 0; fx = px - a; fy = py - b; k = b * w + a; return (A[k] * (1 - fx) + A[k + 1] * fx) * (1 - fy) + (A[k + w] * (1 - fx) + A[k + w + 1] * fx) * fy; }
    function cp(a, b, c) { var d = {}, k; for (k in a) d[k] = a[k]; for (k in b) d[k] = b[k]; for (k in c) d[k] = c[k]; return d; }
    /* pencils kept sharp, so a line is a line and not a scatter of grains: most of every stroke lands whatever the tooth of the paper */
    var FILM = 0.62, COV = [0.46, 1], CRISP = {};
    function sharp(base, tip, more) { var t = { base: base, film: FILM, cov: COV }; if (tip) t.tip = tip; return more ? cp(t, more) : t; }
    ['2H', 'HB', '2B', '4B'].forEach(function (b) { CRISP[b] = sharp(b); });
    function tix(t) { return pk.toolIndex(typeof t === 'string' && CRISP[t] ? CRISP[t] : t); }
    /* what kind of line each stroke is, for whoever puts the work in order: 1 a line drawn along an edge, 2 a straight stroke that blocks an edge in */
    var TAG = [];
    function tag(from, v) { for (var z = from; z < pk.n; z++) TAG[z] = v; }
    function emit(pts, tool, layer) { var z; pk.begin(tix(tool), layer == null ? 1 : layer); for (z = 0; z < pts.length; z++) pk.pt(pts[z].x, pts[z].y, pts[z].p); pk.end(); }
    function rule(x1, y1, x2, y2, tool, press, over, layer, wob) {
      var L = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / L, uy = (y2 - y1) / L; over = (over || 0) * u;
      emit(P.human(P.line(x1 - ux * over, y1 - uy * over, x2 + ux * over, y2 + uy * over), { press: press, wobble: (wob == null ? 0.45 : wob) * u, taper: 8 * u, seed: S.seed++, step: 3 }), tool, layer == null ? 1 : layer);
    }
    function path(pts, tool, press, layer, wob) {
      if (pts.length < 2) return;
      emit(P.human(pts.map(function (p) { return { x: p[0], y: p[1] }; }), { press: press, wobble: (wob == null ? 0.3 : wob) * Math.sqrt(u), taper: 3.5 * u, seed: S.seed++, step: 2 }), tool, layer == null ? 1 : layer);
    }
    /* a stroke given point by point: [x, y, pressure] */
    function pen(pts, tool, layer) { var z; pk.begin(tix(tool), layer == null ? 1 : layer); for (z = 0; z < pts.length; z++) pk.pt(pts[z][0], pts[z][1], pts[z][2] < 0.02 ? 0.02 : pts[z][2] > 1 ? 1 : pts[z][2]); pk.end(); }
    function dot(px, py, tool, press, layer) { pk.begin(tix(tool), layer == null ? 1 : layer); pk.pt(px, py, press); pk.end(); }
    function circle(cx, cy, rad, tool, press, layer, a0, a1) { var pts = [], a, st = Math.max(0.1, 2.2 / Math.max(2, rad)); for (a = a0 || 0; a <= (a1 == null ? 6.5 : a1); a += st) pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]); path(pts, tool, press, layer, 0.12); }
    /* a broken line, as a centre line is drawn: long, gap, (dot, gap) */
    function dashed(x1, y1, x2, y2, tool, press, layer, on, gap, dotted) {
      var L = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / L, uy = (y2 - y1) / L, t = 0, a;
      while (t < L) { a = Math.min(L, t + on); rule(x1 + ux * t, y1 + uy * t, x1 + ux * a, y1 + uy * a, tool, press, 0, layer, 0.1); t = a + gap; if (dotted && t + 1.6 * u < L) { rule(x1 + ux * t, y1 + uy * t, x1 + ux * (t + 1.6 * u), y1 + uy * (t + 1.6 * u), tool, press, 0, layer, 0); t += 1.6 * u + gap; } }
    }
    function arrow(x1, y1, x2, y2, tool, press, layer) {
      var a = Math.atan2(y2 - y1, x2 - x1), hl = 4.6 * u, k; rule(x1, y1, x2, y2, tool, press, 0, layer, 0.1);
      for (k = -3; k <= 3; k++) rule(x2, y2, x2 - hl * Math.cos(a + k * 0.085), y2 - hl * Math.sin(a + k * 0.085), tool, press, 0, layer, 0);
    }
    /* one stretch of the work: who does it (role), how much of the time it gets (share), what is in the hand (kind), whether the hand shades */
    function phase(role, fn, share, kind, shd) { var a = pk.n; fn(); E.lay(measure ? role : null); if (pk.n > a) ph.push({ a: a, b: pk.n, role: role, share: share, kind: kind || null, shade: shd == null ? null : shd }); }
    function step(role, kind, wt, shd, fn) { STEPS.push({ role: role, kind: kind, wt: wt, shd: shd, fn: fn }); }

    /* the shape measured: how deep inside each pixel is, how far outside, and which way the nearest edge lies */
    var dIn = null, dOut = null, ds = null, sd = null, ns = null, gx = null, gy = null, gm = null, Rm = 0;
    function dist() {
      if (dIn) return; dIn = edt(M, w, h, false); dOut = edt(M, w, h, true); ds = blur(dIn, w, h, 1.1 * u);
      var a, b, l, t = field(); gx = field(); gy = field(); gm = field();
      for (q = 0; q < n; q++) t[q] = dOut[q] - dIn[q];
      sd = blur(t, w, h, 0.9 * u); ns = field(); for (q = 0; q < n; q++) ns[q] = -sd[q];   /* ns: for lines that stand off the letters; its loops close round them */
      for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) { q = y * w + x; a = ds[q + 1] - ds[q - 1]; b = ds[q + w] - ds[q - w]; l = Math.hypot(a, b); gm[q] = l; l = l || 1; gx[q] = a / l; gy[q] = b / l; if (dIn[q] > Rm) Rm = dIn[q]; }
    }
    /* how squarely a raised edge at this pixel faces the light: 1 toward it, -1 away */
    function litAt(k) { return 0.643 * gx[k] + 0.766 * gy[k]; }
    /* the same for a point on the outline itself: 1 where the edge looks down and to the right, away from the light */
    function facing(px, py) { var k = qi(px, py), a = sd[k + 1] - sd[k - 1], b = sd[k + w] - sd[k - w], l = Math.hypot(a, b) || 1; return (a * 0.643 + b * 0.766) / l; }
    /* a rounded form: how much light a pixel of a fat, round-backed letter catches, and how near it is to a highlight */
    function round(q2) {
      var t = Math.min(1, dIn[q2] / (Rm * 0.98)), k = 1 - t, nz = Math.sqrt(Math.max(0, 1 - k * k)), nx = -gx[q2] * k, ny = -gy[q2] * k;
      var I = nx * LX + ny * LY + nz * LZ, sp = nx * (LX * 0.56) + ny * (LY * 0.56) + nz * 0.89;
      return [I < 0 ? 0 : I, sp, k];
    }
    /* the shadow a shape throws on the page: the shape again, moved and out of focus */
    function cast(src, ox, oy, sig) {
      var sh = field(), yy, xx; ox = Math.round(ox); oy = Math.round(oy);
      for (yy = Math.max(0, oy); yy < h; yy++) for (xx = Math.max(0, ox); xx < w; xx++) if (src[(yy - oy) * w + xx - ox] > 0.5) sh[yy * w + xx] = 1;
      return blur(sh, w, h, sig);
    }
    /* the shade a letter throws when it stands off the page: the shape slid along (ox, oy), all the way (block) or only
       where it comes to rest (drop), and kept clear of the letter by gap */
    function shade(ox, oy, gap, block) {
      var a = field(), N = block ? Math.max(1, Math.ceil(Math.hypot(ox, oy) / 0.8)) : 1, k, v, best, c;
      for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
        q = y * w + x; c = gap > 0 ? clamp(dOut[q] - gap + 0.5, 0, 1) : 1 - M[q];
        if (c <= 0) continue; best = 0;
        for (k = block ? 1 : N; k <= N; k++) { v = smp(M, x - ox * k / N, y - oy * k / N); if (v > best) { best = v; if (v > 0.98) break; } }
        a[q] = best * c;
      }
      return a;
    }
    /* the widest stretch of the line of writing where rows ya..yb are empty: room for something small */
    function freeSpan(ya, yb) {
      var best = null, a = -1, xx, yy, any; ya = Math.max(0, Math.round(ya)); yb = Math.min(h - 1, Math.round(yb));
      for (xx = Math.round(wx0); xx <= Math.round(wx1) + 1; xx++) {
        any = xx > wx1; if (!any) for (yy = ya; yy <= yb; yy++) if (M[yy * w + xx] > 0.5) { any = true; break; }
        if (!any) { if (a < 0) a = xx; } else { if (a >= 0 && (!best || xx - a > best[1] - best[0])) best = [a, xx]; a = -1; }
      }
      return best;
    }

    /* the outlines of the letters, left to right, each knowing its box and whether it is the hole of another */
    var lps = PL.loops(M, w, h, 0.5).map(function (l) { return PL.dpClosed(l, 0.42); }).filter(function (l) { return l.length > 3; });
    lps.forEach(function (l) { var a = 1e9, b = -1e9, c = 1e9, d = -1e9; l.forEach(function (p) { if (p[0] < a) a = p[0]; if (p[0] > b) b = p[0]; if (p[1] < c) c = p[1]; if (p[1] > d) d = p[1]; }); l.x0 = a; l.x1 = b; l.y0 = c; l.y1 = d; });
    lps.forEach(function (l) { l.hole = lps.some(function (k) { return k !== l && k.x0 < l.x0 && k.x1 > l.x1 && k.y0 < l.y0 && k.y1 > l.y1; }); });
    lps.sort(function (a, b) { return a.x0 - b.x0; });
    function loopsOf(A, lv) { return PL.loops(A, w, h, lv == null ? 0.5 : lv).filter(function (l) { return l.length > 6; }).map(function (l) { return PL.dpClosed(l, 0.32); }).filter(function (l) { return l.length > 3; }); }
    function turnAt(l, k) { var a = l[(k - 1 + l.length) % l.length], b = l[k], c = l[(k + 1) % l.length]; return Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]))); }
    function fromCorner(l) { var s = 0, best = 0, k, t; for (k = 0; k < l.length; k++) { t = turnAt(l, k); if (t > best) { best = t; s = k; } } return l.slice(s).concat(l.slice(0, s)); }

    /* ---------- ways of putting ink down ---------- */
    /* A line drawn along a path, as heavy at each point as pf says, and broken wherever pf falls under cut.
       c: cut, step, wob, corners (lift the pen at sharp corners), taper (points over which a stroke thins at its ends), min,
          seg [a, b] (lift the pen every so many points), put (take the strokes instead of drawing them) */
    function trace(pts, tool, pf, layer, c) {
      c = c || {};
      var cut = c.cut == null ? 0.06 : c.cut, st = c.step || 2.2, wob = c.wob == null ? 0.14 : c.wob, fn = typeof pf === 'function' ? pf : null, put = c.put, ti = put ? 0 : tix(tool), ly = layer == null ? 1 : layer, n00 = pk.n;
      var k, a, b, d, nn, e, px, py, p, run = [], cnt = 0, s = 0, ph1 = r() * 9, c2, nx, ny, t1, t2, tr, lapN = c.lap && !RULED ? c.lap : 0, tap = c.seg && !lapN ? 0 : c.taper, sg = c.seg, nb, lim = sg ? 3 * Math.round(sg[0] + (sg[1] - sg[0]) * r()) : 0, lx, ly, lp;
      function flush() {
        var z, m2 = run.length / 3, f;
        if (m2 >= (c.min || 3)) {
          if (tap) for (z = 0; z < m2; z++) { f = Math.min(z, m2 - 1 - z) / tap; if (f < 1) run[z * 3 + 2] *= 0.5 + 0.5 * f; }
          if (put) put(run); else { pk.begin(ti, ly); for (z = 0; z < run.length; z += 3) pk.pt(run[z], run[z + 1], run[z + 2]); pk.end(); }
          cnt++;
        }
        run = [];
      }
      for (k = 0; k < pts.length - 1; k++) {
        a = pts[k]; b = pts[k + 1]; d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < 1e-3) continue;
        nn = Math.max(1, Math.round(d / st)); nx = -(b[1] - a[1]) / d; ny = (b[0] - a[0]) / d;
        for (e = 0; e <= nn; e++) {
          if (e === nn && k < pts.length - 2) break;   /* the joint belongs to the next piece */
          t1 = e / nn; px = a[0] + (b[0] - a[0]) * t1; py = a[1] + (b[1] - a[1]) * t1; p = fn ? fn(px, py, s + d * t1) : pf;
          if (p < cut) { flush(); continue; }
          c2 = wob * Math.sin((s + d * t1) / 15 + ph1); run.push(px + nx * c2, py + ny * c2, p > 1 ? 1 : p);
          /* a long line is drawn as a hand draws it: a stretch, a lift, and on from where it stopped */
          if (lim && run.length >= lim) {
            if (lapN) { nb = 3 * Math.min((run.length / 3) | 0, lapN + ((r() * 3) | 0)); lx = run.slice(run.length - nb); flush(); run = lx; ph1 = r() * 9; }   /* the next stretch starts back over the end of the last, a hair off it */
            else { lx = run[run.length - 3]; ly = run[run.length - 2]; lp = run[run.length - 1]; flush(); run.push(lx, ly, lp); }
            lim = 3 * Math.round(sg[0] + (sg[1] - sg[0]) * r()) + (lapN ? nb : 0);
          }
        }
        s += d;
        if (c.corners && k < pts.length - 2 && run.length > 24) {
          t2 = pts[k + 2]; tr = Math.abs(Math.atan2((b[0] - a[0]) * (t2[1] - b[1]) - (b[1] - a[1]) * (t2[0] - b[0]), (b[0] - a[0]) * (t2[0] - b[0]) + (b[1] - a[1]) * (t2[1] - b[1])));
          if (tr > 0.85) { p = fn ? fn(b[0], b[1], s) : pf; if (p >= cut) run.push(b[0], b[1], p > 1 ? 1 : p); flush(); }
        }
      }
      flush();
      if (!put) tag(n00, 1);
      return cnt;
    }
    /* the outline of a set of loops, a little heavier (p1) on the side away from the light */
    function contour(ls, tool, p0, p1, layer, c) { ls.forEach(function (l) { l = fromCorner(l); trace(l.concat([l[0]]), tool, p1 ? function (px, py) { return p0 + p1 * Math.max(0, facing(px, py)); } : p0, layer, cp({ corners: 1, taper: 2 }, c)); }); }
    /* Lines that run round a shape one inside the next: every level of a field, each as heavy as pf says where it is.
       Worked a patch of the word at a time, the way an engraver finishes one letter before the next. */
    function rings(fld, levels, tool, pf, layer, c) {
      var all = [], ti = tix(tool), ly = layer == null ? 1 : layer, cw = 56 * u, fn = typeof pf === 'function';
      levels.forEach(function (lv, li) {
        PL.loops(fld, w, h, lv).forEach(function (l) {
          if (l.length < 7) return; l = PL.dpClosed(l, 0.3); if (l.length < 4) return;
          trace(l.concat([l[0]]), null, fn ? function (px, py) { return pf(px, py, lv, li); } : pf, ly, cp({ seg: [9, 24] }, c, { put: function (run) { all.push({ k: ((run[0] / cw) | 0) * 1e6 + li * 1e3 + (all.length % 1000), p: run }); } }));
        });
      });
      all.sort(function (a, b) { return a.k - b.k; });
      all.forEach(function (s) { var p = s.p, z; pk.begin(ti, ly); for (z = 0; z < p.length; z += 3) pk.pt(p[z], p[z + 1], p[z + 2]); pk.end(); });
      return all.length;
    }
    /* Ruled lines: straight, side by side at an even spacing, each cut off cleanly where it leaves the shape.
       c: mask (inside where it is over a half) or inside(x, y) > 0; angle (degrees), or fan [x, y] with a0, a1, da, r0, r1 for lines that all aim at one point;
          gap; phase (where between 0 and 1 the first line falls); tool; layer; press: a number, or (x, y) -> 0..1, and where that falls under cut the line stops;
          seg [a, b]: lay each line as strokes this long (null for one stroke a line); min; taper; wob; box [x0, y0, x1, y1]; patch */
    function ruled(c) {
      var Mk = c.mask, ins = c.inside || function (px, py) { return smp(Mk, px, py) - 0.5; }, pf = typeof c.press === 'function' ? c.press : null, pc = pf ? 0 : (c.press == null ? 0.9 : c.press), cut = c.cut == null ? 0.05 : c.cut;
      var ti = tix(c.tool), layer = c.layer == null ? 1 : c.layer, bx = c.box || [1, 1, w - 2, h - 2], seg = c.seg === undefined ? (RULED ? [7 * u, 20 * u] : [Math.max(5 * u, 9 * PX), Math.max(14 * u, 24 * PX)]) : c.seg, minL = c.min == null ? 1.4 : c.min, tl = c.taper || 0, wob = c.wob == null ? 0.22 : c.wob, cw = c.patch || 64 * u, st = c.step || 3.2, out = [], li = 0, ord = 0, hj = (c.hand == null ? 1 : c.hand) * HAND;
      var fk = c.flick == null ? FLICK : RULED ? 0 : c.flick, lap = (c.lap == null ? 1.7 : c.lap) * PX;
      function val(ox, oy, dx, dy, t) { var px = ox + dx * t, py = oy + dy * t, v; if (px < bx[0] || py < bx[1] || px > bx[2] || py > bx[3]) return -1; v = ins(px, py); return v > 0 && pf && pf(px, py) < cut ? -1 : v; }
      function run(ox, oy, dx, dy, a, b) {
        if (b - a < minL) return;
        /* drawn by hand: each line a hair off true, starting and stopping where the hand happens to, pressed a little more or less */
        var tm = (a + b) / 2, jt = (r() - 0.5) * 0.05 * hj, cj = Math.cos(jt), sj = Math.sin(jt), pxm = ox + dx * tm, pym = oy + dy * tm, pj = 1 - 0.16 * hj + 0.26 * hj * r();
        ox = pxm; oy = pym; pxm = dx * cj - dy * sj; dy = dx * sj + dy * cj; dx = pxm; a = a - tm + (r() - 0.62) * 1.3 * hj * PX; b = b - tm + (r() - 0.4) * 1.5 * hj * PX;
        var s = a, e, pts, t, px, py, p, k, nn, bw = (r() - 0.5) * 2 * wob, phs = r() * 6, c2, s2, aj, oj, ca, sa, mid, tt, pjs, L2, first = fk > 0 && seg;
        while (s < b - 0.01) {
          /* the first stroke of a line is any length, so the joins of one line do not fall beside those of the next */
          e = seg ? s + (seg[0] + (seg[1] - seg[0]) * r()) * (first ? 0.3 + 0.7 * r() : 1) : b; if (e > b - (seg ? seg[0] * 0.6 : 0)) e = b; first = false;
          /* every stroke its own: begun back over the end of the last or short of it, a hair off the line and off its angle, pressed in and let go */
          s2 = fk && s > a ? s - lap * (1.5 * r() - 0.4) : s; aj = fk ? (r() - 0.5) * 0.06 * hj : 0; oj = fk ? (r() - 0.5) * 0.5 * hj * PX : 0; ca = Math.cos(aj); sa = Math.sin(aj); mid = (s2 + e) / 2; pjs = fk ? 0.86 + 0.28 * r() : 1; L2 = e - s2;
          nn = Math.max(1, Math.ceil(L2 / st)); pts = [];
          for (k = 0; k <= nn; k++) {
            tt = k / nn; t = s2 + L2 * tt; px = ox + dx * t; py = oy + dy * t; p = (pf ? pf(px, py) : pc) * pj * pjs;
            if (tl) { c2 = Math.min(t - a, b - t) / tl; if (c2 < 1) p *= 0.25 + 0.75 * c2; }
            if (fk) { p *= 1 - fk + fk * Math.min(1, 0.5 + tt / 0.16) * (1 - 0.6 * Math.pow(tt, 1.7)); px = ox + dx * mid + (t - mid) * (dx * ca - dy * sa); py = oy + dy * mid + (t - mid) * (dy * ca + dx * sa); }
            c2 = bw * Math.sin(t / 19 + phs) + oj; pts.push(px - dy * c2, py + dx * c2, p < 0.02 ? 0.02 : p > 1 ? 1 : p);
          }
          out.push({ k: (((ox + dx * (s + e) / 2) / cw) | 0) * 1e8 + li * 1e4 + ((li & 1) ? 9999 - ord : ord), rev: li & 1, p: pts }); ord++;
          s = e;
        }
      }
      function line(ox, oy, dx, dy, t0, t1) {
        var t, a = null, v0 = val(ox, oy, dx, dy, t0), v1, lo, hi, md, k, t2; ord = 0;
        if (v0 > 0) a = t0;
        for (t = t0; t < t1; t = t2) {
          t2 = Math.min(t1, t + 1); v1 = val(ox, oy, dx, dy, t2);
          if ((v0 > 0) !== (v1 > 0)) {
            lo = t; hi = t2; for (k = 0; k < 4; k++) { md = (lo + hi) / 2; if ((val(ox, oy, dx, dy, md) > 0) === (v0 > 0)) lo = md; else hi = md; }
            md = (lo + hi) / 2; if (v1 > 0) a = md; else { run(ox, oy, dx, dy, a, md); a = null; }
          }
          v0 = v1;
        }
        if (a != null) run(ox, oy, dx, dy, a, t1);
        li++;
      }
      if (c.fan) { var aa; for (aa = c.a0; aa <= c.a1; aa += c.da) line(c.fan[0], c.fan[1], Math.cos(aa), Math.sin(aa), c.r0 || 0, c.r1); }
      else {
        var th = c.angle * PI / 180, dx = Math.cos(th), dy = -Math.sin(th), nx = -dy, ny = dx, cs = [[bx[0], bx[1]], [bx[2], bx[1]], [bx[0], bx[3]], [bx[2], bx[3]]], omin = 1e9, omax = -1e9, tmin = 1e9, tmax = -1e9, of, oo, tt, z;
        for (z = 0; z < 4; z++) { oo = cs[z][0] * nx + cs[z][1] * ny; tt = cs[z][0] * dx + cs[z][1] * dy; if (oo < omin) omin = oo; if (oo > omax) omax = oo; if (tt < tmin) tmin = tt; if (tt > tmax) tmax = tt; }
        for (of = omin + c.gap * (c.phase == null ? 0.5 : c.phase); of < omax; of += c.gap * (1 + (r() - 0.5) * 0.3 * Math.min(1.4, hj))) line(nx * of, ny * of, dx, dy, tmin, tmax);
      }
      out.sort(function (a, b) { return a.k - b.k; });
      out.forEach(function (s) { var p = s.p, k; pk.begin(ti, layer); if (s.rev) for (k = p.length - 3; k >= 0; k -= 3) pk.pt(p[k], p[k + 1], p[k + 2]); else for (k = 0; k < p.length; k += 3) pk.pt(p[k], p[k + 1], p[k + 2]); pk.end(); });
      return out.length;
    }
    /* a shape filled in flat: close strokes one way, a looser set across them */
    function solid(mask, tool, c) {
      ruled(cp({ mask: mask, angle: 56, gap: 1.3, tool: tool || '4B', press: 0.9, seg: [6 * u, 18 * u] }, c));
      ruled(cp({ mask: mask, angle: -32, gap: 2.2, tool: tool || '4B', press: 0.8, seg: [5 * u, 14 * u] }, c));
    }
    /* small made things: a shape with corners, a lozenge, a star, a glint, a pen flourish, a rule with a lozenge at its middle */
    function inPoly(v, px, py) { var c = false, a, b, k; for (k = 0; k < v.length; k++) { a = v[k]; b = v[(k + 1) % v.length]; if ((a[1] > py) !== (b[1] > py) && px < (b[0] - a[0]) * (py - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
    function poly(v, tool, fillTool, layer) {
      var a = 1e9, b = -1e9, c = 1e9, d = -1e9; v.forEach(function (p) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[1]); });
      if (fillTool) ruled({ inside: function (px, py) { return inPoly(v, px, py) ? 1 : -1; }, box: [a, c, b, d], angle: 58, gap: 1.15, tool: fillTool, layer: layer, press: 0.9, wob: 0.05, min: 0.6, hand: 0.5 });
      if (tool) trace(v.concat([v[0]]), tool, 0.82, layer, { corners: 1, wob: 0.08 });
    }
    function diamond(cx, cy, a, b, tool, fillTool, layer) { poly([[cx, cy - b], [cx + a, cy], [cx, cy + b], [cx - a, cy]], tool, fillTool, layer); }
    function star(cx, cy, R, tool, fillTool, layer) { var v = [], k, a; for (k = 0; k < 10; k++) { a = -PI / 2 + k * PI / 5; v.push([cx + Math.cos(a) * (k % 2 ? R * 0.42 : R), cy + Math.sin(a) * (k % 2 ? R * 0.42 : R)]); } poly(v, tool, fillTool, layer); }
    function sparkle(cx, cy, s, tool, layer) {
      var k, a, L, pts, t;
      for (k = 0; k < 8; k++) { a = k * PI / 4; L = k % 2 ? s * 0.3 : (k % 4 ? s : s * 0.78); pts = []; for (t = 0; t <= 1.001; t += 0.1) pts.push([cx + Math.cos(a) * L * t, cy + Math.sin(a) * L * t, Math.pow(1 - t, 1.5)]); pen(pts, tool, layer); }
      dot(cx, cy, tool, 1, layer);
    }
    function flourish(cx, yy, half, R, tool) {
      [-1, 1].forEach(function (sg) {
        var pts = [], xa = cx + sg * 8 * u, xb = cx + sg * (half - R), k, N = 30, t, a, rad, A = 2.55 * PI, yc;
        for (k = 0; k <= N; k++) { t = k / N; pts.push([xa + (xb - xa) * t, yy - 1.1 * u * Math.sin(t * PI), 0.16 + 0.84 * Math.pow(Math.sin(Math.min(1, t * 1.25) * PI * 0.5), 1.5) * (1 - 0.5 * sstep(0.7, 1, t))]); }
        for (a = 0.1; a <= A; a += 0.1) { rad = R * Math.pow(1 - a / (A * 1.12), 1.15); pts.push([xb + sg * Math.sin(a) * rad, yy - R + Math.cos(a) * rad, 0.3 + 0.62 * Math.exp(-Math.pow((a - 1.5) / 0.75, 2)) - 0.14 * a / A]); }
        pen(pts, tool); dot(pts[pts.length - 1][0], pts[pts.length - 1][1], tool, 0.6);
        /* a second, lighter stroke that leaves the first and curls the other way */
        pts = []; xa = cx + sg * half * 0.3; xb = cx + sg * half * 0.78; yc = yy + 4.8 * u + R * 0.52;
        for (k = 0; k <= 18; k++) { t = k / 18; pts.push([xa + (xb - xa) * t, yy + 1.4 * u + 3.4 * u * t * Math.sin(t * PI * 0.5), 0.12 + 0.5 * Math.sin(t * PI)]); }
        for (a = 0.12; a <= 1.9 * PI; a += 0.12) { rad = R * 0.52 * (1 - a / (2.3 * PI)); pts.push([xb + sg * Math.sin(a) * rad, yc - Math.cos(a) * rad, 0.2 + 0.3 * Math.exp(-Math.pow((a - 1.5) / 0.8, 2))]); }
        pen(pts, tool);
      });
      diamond(cx, yy - 0.4 * u, 2.2 * u, 3.2 * u, '2B', '4B');
      dot(cx - 5.4 * u, yy - 0.4 * u, '4B', 0.9); dot(cx + 5.4 * u, yy - 0.4 * u, '4B', 0.9);
    }
    function ornRule(xa, xb, yy, dir) {
      var c = (xa + xb) / 2;
      rule(xa, yy, c - 7 * u, yy, '2B', 0.8, 1.5, 1, 0.14); rule(c + 7 * u, yy, xb, yy, '2B', 0.8, 1.5, 1, 0.14);
      rule(xa + 5 * u, yy + dir * 2 * u, c - 10 * u, yy + dir * 2 * u, 'HB', 0.6, 1, 1, 0.14); rule(c + 10 * u, yy + dir * 2 * u, xb - 5 * u, yy + dir * 2 * u, 'HB', 0.6, 1, 1, 0.14);
      diamond(c, yy + dir * u, 2.4 * u, 3.4 * u, '2B', '4B'); dot(c - 5 * u, yy + dir * u, '4B', 0.8); dot(c + 5 * u, yy + dir * u, '4B', 0.8);
      [xa, xb].forEach(function (e) { diamond(e, yy, 1.2 * u, 1.7 * u, '2B', '4B'); });
    }
    /* runs of the outline whose outward side faces (fx, fy), pulled inward by off */
    function edges(efx, efy, off, cb) {
      lps.forEach(function (l0) {
        var l = [], k, a, b, run = [], d, st, kk2, p, tx, ty, tl, nx, ny, ix, iy;
        for (k = 0; k < l0.length; k++) { a = l0[k]; b = l0[(k + 1) % l0.length]; d = Math.hypot(b[0] - a[0], b[1] - a[1]); st = Math.max(1, Math.round(d / 2.5)); for (kk2 = 0; kk2 < st; kk2++) l.push([a[0] + (b[0] - a[0]) * kk2 / st, a[1] + (b[1] - a[1]) * kk2 / st]); }
        for (k = 0; k <= l.length; k++) {
          a = l[(k - 1 + l.length) % l.length]; b = l[(k + 1) % l.length]; p = l[k % l.length];
          tx = b[0] - a[0]; ty = b[1] - a[1]; tl = Math.hypot(tx, ty) || 1; nx = ty / tl; ny = -tx / tl;
          ix = Math.round(p[0] + nx * 2.2); iy = Math.round(p[1] + ny * 2.2);
          if (ix >= 0 && iy >= 0 && ix < w && iy < h && M[iy * w + ix] > 0.5) { nx = -nx; ny = -ny; }
          if (nx * efx + ny * efy > 0.55 && k < l.length) run.push([p[0] - nx * off, p[1] - ny * off]);
          else { if (run.length > 3) cb(run); run = []; }
        }
      });
    }

    /* ---------- pencil tone, pass by pass, each one measured before the next ---------- */
    var A1 = { tool: HF, angle: 52, gap: GMIN * 1.1, len: [8 * u, 22 * u], gain: 0.9, thr: 0.05, pmin: 0.3 }, A2 = { tool: BF, angle: -36, gap: GMIN * 1.1, len: [7 * u, 18 * u], gain: 0.9, thr: 0.12, pmin: 0.34 };
    var A4 = { tool: B4, angle: 80, gap: GMIN, len: [4 * u, 12 * u], gain: 1, thr: 0.12, pmin: 0.45, dark: 0.55, min: 2 };
    /* the same for the big words, in more and shorter strokes: a soft first tone, a sharper point across it where it is darker,
       a third set closer still, and the softest pencil for the deepest darks. The lights are the paper, left alone. */
    var T1 = { tool: HF, angle: 52, gap: GMIN * 1.1, len: [6 * u, 16 * u], gain: 0.85, thr: 0.05, pmin: 0.3 }, T2 = { tool: BF, angle: -34, gap: GMIN * 1.1, len: [5 * u, 13 * u], gain: 0.9, thr: 0.16, pmin: 0.34 };
    var T3 = { tool: BF, angle: 78, gap: GMIN, len: [4 * u, 11 * u], gain: 0.95, thr: 0.3, pmin: 0.4 }, T4 = { tool: B4, angle: 14, gap: GMIN * 0.9, len: [3 * u, 9 * u], gain: 1, thr: 0.14, pmin: 0.45, dark: 0.62, min: 2 };
    /* pencils kept sharp, for hatching laid line by line: a hard one, an HB, a 2B and a soft 4B */
    var H2 = sharp('2H', 1.3), HF = sharp('HB', 1.55), BF = sharp('2B', 1.9), B4 = sharp('4B', 2.5), B5 = sharp('4B', 3.0, { thin: 0.42 });
    /* the same for lines, which are drawn with a broader hand than hatching is: a light one to find a shape with, one to draw it, a soft one to say it again */
    var LH = sharp('HB', 1.15), LN = sharp('2B', 1.7), L4 = sharp('4B', 2.0);
    /* a pencil the colour of wine, for the first sketch of a word that asks for one */
    var WINE = o.wine ? { base: 'HB', rgb: o.wine, tip: 1.4, film: 0.64, cov: COV, flow: 0.9, gamma: 0.9 } : null;
    if (WINE && !o.guide) guide = cp(WINE, { tip: 1.25 });
    function lay(o2) {
      E.lay(null);
      var C = E.tone(false), want = E.want, k, v, gain = o2.gain == null ? 0.85 : o2.gain;
      for (k = 0; k < n; k++) { v = D[k] - C[k]; if (v <= 0 || (o2.dark && D[k] < o2.dark)) { want[k] = 0; continue; } v = v / (1 - C[k] + 1e-3) * gain; want[k] = v > 1 ? 1 : v; }
      PL.hatchTone(E, want, o2); E.lay('fill');
    }
    function tone(list, mask, more) { list.forEach(function (p) { lay(cp(p, mask ? { mask: mask } : null, more)); }); }
    /* one set of hatching: lines side by side at an even spacing (gap, in units of the letter), as heavy at every point as press says */
    function hatch(mask, angle, gap, tool, press, c) { return ruled(cp({ mask: mask, angle: angle, gap: Math.max(gap * u, GMIN * (c && c.gf || 1)), tool: tool, press: press }, c)); }
    /* Tone as a draftsman builds it: one set of strokes for the lightest tone, a second across it where it is darker, a third
       and a fourth for the darks, every line kept apart from its neighbours so each can be seen. T(x, y): how dark, 0..1.
       c: a (the angles), g (the gaps, in units of the letter), tools, top (how many sets at most), seg, more (passed on to each set) */
    function shadeBy(mask, T, c) {
      c = c || {};
      var A = c.a || [52, -36, 82, 16, -68], g = c.g || [1.45, 1.45, 1.35, 1.25, 1.15], tl = c.tools || [HF, BF, BF, B4, B4], top = c.top || 5, sg = c.seg || [Math.max(4.5 * u, 8 * PX), Math.max(12 * u, 21 * PX)], more = c.more;
      function f(lo, hi, add, mul) { return function (px, py) { var v = T(px, py); return v <= lo ? 0 : add + mul * sstep(lo, hi, v); }; }
      hatch(mask, A[0], g[0], tl[0], f(0.05, 0.5, 0.38, 0.5), cp({ cut: 0.1, seg: sg }, more));
      if (top > 1) hatch(mask, A[1], g[1], tl[1], f(0.26, 0.7, 0.4, 0.5), cp({ cut: 0.1, seg: [sg[0] * 0.9, sg[1] * 0.9] }, more));
      if (top > 2) hatch(mask, A[2], g[2], tl[2], f(0.46, 0.86, 0.46, 0.5), cp({ cut: 0.1, gf: 0.9, seg: [sg[0] * 0.8, sg[1] * 0.8] }, more));
      if (top > 3) hatch(mask, A[3], g[3], tl[3], f(0.64, 0.96, 0.5, 0.46), cp({ cut: 0.1, gf: 0.86, seg: [sg[0] * 0.7, sg[1] * 0.7] }, more));
      if (top > 4) hatch(mask, A[4], g[4], tl[4], f(0.82, 1, 0.6, 0.4), cp({ cut: 0.1, gf: 0.8, seg: [sg[0] * 0.6, sg[1] * 0.6] }, more));
    }
    /* The same tone in lines that can each be told apart: one set drawn firmly with a soft pencil, with paper left between
       every two lines; a lighter set across it where the tone is darker; a third only in the deepest dark. The first set
       carries the tone by how hard it is pressed. c: a (angles), g (gaps in px of the screen), tools, top, seg, more */
    function shadeClear(mask, T, c) {
      c = c || {};
      var A = c.a || [52, -36, 84], g = c.g || [2.75, 3.6, 3.6], tl = c.tools || [B5, HF, BF], top = c.top || 3, sg = c.seg || [Math.max(8 * u, 13 * PX), Math.max(22 * u, 36 * PX)], more = cp({ hand: 0.6, lap: 0.8 }, c.more), lo = c.lo || [0.04, 0.34, 0.74];
      function f(a, b, add, mul) { return function (px, py) { var v = T(px, py); return v <= a ? 0 : add + mul * sstep(a, b, v); }; }
      function hz(i, pr, k) { ruled(cp({ mask: mask, angle: A[i], gap: Math.max(1.5 * u, g[i] * PX), tool: tl[i], press: pr, cut: 0.1, seg: [sg[0] * k, sg[1] * k] }, more)); }
      hz(0, f(lo[0], 0.7, 0.4, 0.6), 1);
      if (top > 1) hz(1, f(lo[1], 0.9, 0.42, 0.4), 0.85);
      if (top > 2) hz(2, f(lo[2], 1, 0.5, 0.4), 0.7);
    }
    /* the letters, a hair inside their outline, so hatching stops short of the line */
    function inset(d) { var a = field(), k; for (k = 0; k < n; k++) a[k] = clamp(dIn[k] - d + 0.5, 0, 1); return a; }
    /* The outline found first, the way a shape is blocked in: light straight strokes from corner to corner that run on past
       the corners. They stay under the finished line. */
    function search(ls, press, eps) {
      var n00 = pk.n;
      ls.forEach(function (l0) {
        var l = PL.dpClosed(l0, (eps || 1.25) * u), k, a, b, d;
        if (l.length < 3) return;
        for (k = 0; k < l.length; k++) {
          a = l[k]; b = l[(k + 1) % l.length]; d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < 2.5 * u) continue;
          rule(a[0], a[1], b[0], b[1], WINE || LH, press * (0.7 + 0.6 * r()) * (WINE ? 1.25 : 1), Math.min(7, 1.6 + d / u * 0.16) * (0.4 + r()), 1, 0.5);
          /* a long side is felt for twice */
          if (!RULED && d > 9 * u && r() < 0.6) rule(a[0] + (r() - 0.5) * 1.2 * PX, a[1] + (r() - 0.5) * 1.2 * PX, b[0] + (r() - 0.5) * 1.2 * PX, b[1] + (r() - 0.5) * 1.2 * PX, WINE || LH, press * (0.5 + 0.5 * r()) * (WINE ? 1.25 : 1), Math.min(6, 1.2 + d / u * 0.12) * (0.3 + r()), 1, 0.6);
        }
      });
      tag(n00, 2);
    }
    /* then drawn: a line that is light where the edge meets the light and firm where it turns from it, laid in stretches */
    function outline(p0, p1, c, ls) {
      p0 = p0 == null ? 0.5 : p0; p1 = p1 == null ? 0.42 : p1;
      if (RULED) { contour(ls || lps, LN, p0, p1, 1, cp({ wob: 0.2, seg: [16, 44] }, c)); return; }
      /* in stretches that start back over one another, and a second time, a hair off the first, where the edge turns from the light */
      contour(ls || lps, LN, p0, p1 * 0.8, 1, cp({ wob: 0.3 * PX, seg: [9, 24], lap: 2, taper: 3 }, c));
      (ls || lps).forEach(function (l) { l = fromCorner(l); trace(l.concat([l[0]]), LN, function (px, py) { var f = facing(px, py); return f > 0.12 ? p0 * 0.56 + p1 * 1.25 * f : 0; }, 1, cp({ corners: 1, wob: 0.5 * PX, seg: [7, 18], lap: 2, taper: 3, cut: 0.1 }, c)); });
    }
    /* and gone over once more with a soft pencil along the edges that look down and to the right */
    function underEdge(pr) { edges(0.707, 0.707, 0.35 * u, function (run) { path(run, L4, pr || 0.8, 1, 0.2); }); }
    /* the outline of a shade or a side, drawn only where it stands clear of the letters */
    function clearLine(ls, tool, press, gap) { ls.forEach(function (l) { l = fromCorner(l); trace(l.concat([l[0]]), tool, function (px, py) { return dOut[qi(px, py)] > (gap || 1.4) * u ? press : 0; }, 1, { corners: 1, taper: 2, wob: 0.2 }); }); }

    /* ---------- the faces: every one a pencil drawing in graphite, the paper left bare for the lights ---------- */
    /* Blocks seen from below, running back to a vanishing point. Every side is shaded with lines that aim at that point,
       crossed where a side turns right under; the fronts are left to the paper, with a line let in and a little tone
       toward the foot; and the blocks throw a shadow on the page. */
    function fBlock() {
      dist(); vx = o.vpx == null ? cxw : o.vpx; vy = m.base + XH * (o.vpy || 2.3);
      var N = 18, del = (1 / 0.9 - 1) / N, EXT = field(), TN = field(), U = field(), GRS = field(), FR = inset(4.2 * u), k2, qx, qy, k, a, d, a0 = 9, a1 = -9, d0 = 1e9, d1 = 0, SHD, da;
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        q = y * w + x;
        if (M[q] > 0.5) { U[q] = 1; continue; }
        for (k2 = 1; k2 <= N; k2++) {
          qx = Math.round(vx + (x - vx) * (1 + k2 * del)); qy = Math.round(vy + (y - vy) * (1 + k2 * del));
          if (!inb(qx, qy)) break; k = qy * w + qx;
          if (M[k] > 0.5) {
            TN[q] = clamp(0.26 + 0.56 * Math.max(0, -gy[k]) + 0.2 * Math.max(0, -gx[k]) + 0.2 * k2 / N, 0, 1); U[q] = 1; EXT[q] = 1;
            a = Math.atan2(y - vy, x - vx); d = Math.hypot(x - vx, y - vy); if (a < a0) a0 = a; if (a > a1) a1 = a; if (d < d0) d0 = d; if (d > d1) d1 = d; break;
          }
        }
      }
      SHD = cast(U, 6 * u, 8 * u, 3 * u);
      for (q = 0; q < n; q++) GRS[q] = U[q] > 0.5 ? 0 : SHD[q] * clamp(dOut[q] - 0.5, 0, 1);
      da = Math.max(1.55 * u, GMIN) / ((d0 + d1) / 2);
      var UL = loopsOf(U);
      step('line', null, 0.1, false, function () { search(lps, 0.42); search(UL, 0.3, 1.7); });
      if (WINE) step('line', null, 0.08, true, function () {
        /* the first thought of the shading, in the same pencil the word was set out with: a few loose strokes where the dark will be */
        var wf = cp(WINE, { tip: 1.0 });
        hatch(EXT, 34, 3.4, wf, function (px, py) { return 0.3 + 0.4 * TN[qi(px, py)]; }, { seg: [9 * u, 24 * u], hand: 1.3 });
        ruled({ inside: function (px, py) { return smp(GRS, px, py) - 0.3; }, angle: 62, gap: Math.max(3.6 * u, GMIN * 2), tool: wf, press: 0.4, seg: [9 * u, 22 * u], hand: 1.3 });
      });
      step('line', null, 0.16, false, function () {
        outline(0.7, 0.3);
        clearLine(UL, LN, 0.74, 1.6);
        /* the edges that run back from every corner of a front */
        lps.forEach(function (l) {
          var z, c;
          for (z = 0; z < l.length; z++) {
            if (turnAt(l, z) < 0.5) continue; c = l[z];
            trace([c, [c[0] + (vx - c[0]) * 0.1, c[1] + (vy - c[1]) * 0.1]], LN, function (px, py) { var e = qi(px, py); return M[e] > 0.5 ? 0 : EXT[e] > 0.5 ? 0.62 : 0; }, 1, { wob: 0.08, min: 2, step: 1.6 });
          }
        });
      });
      step('fill', null, 0.3, true, function () {
        ruled({ mask: EXT, fan: [vx, vy], a0: a0 - da, a1: a1 + da, da: da, r0: Math.max(0, d0 - 3), r1: d1 + 3, tool: BF, press: function (px, py) { return 0.36 + 0.56 * TN[qi(px, py)]; }, seg: [5 * u, 15 * u] });
        hatch(EXT, 6, 1.4, BF, function (px, py) { var v = TN[qi(px, py)]; return v < 0.48 ? 0 : 0.4 + 1.1 * (v - 0.48); }, { cut: 0.12 });
        ruled({ mask: EXT, fan: [vx, vy], a0: a0 - da * 0.5, a1: a1 + da, da: da, r0: Math.max(0, d0 - 3), r1: d1 + 3, tool: B4, cut: 0.14, press: function (px, py) { var v = TN[qi(px, py)]; return v < 0.6 ? 0 : 0.5 + 1.2 * (v - 0.6); }, seg: [4 * u, 12 * u] });
        hatch(EXT, -52, 1.3, B4, function (px, py) { var v = TN[qi(px, py)]; return v < 0.78 ? 0 : 0.56 + 1.6 * (v - 0.78); }, { cut: 0.12, seg: [4 * u, 10 * u] });
      });
      step('fill', null, 0.14, true, function () {
        ruled({ inside: function (px, py) { return smp(GRS, px, py) - 0.14; }, angle: 24, gap: Math.max(1.7 * u, GMIN * 1.1), tool: HF, press: function (px, py) { return 0.3 + 0.5 * smp(GRS, px, py); } });
        ruled({ inside: function (px, py) { return smp(GRS, px, py) - 0.5; }, angle: -52, gap: Math.max(2.1 * u, GMIN * 1.2), tool: HF, press: function (px, py) { return 0.28 + 0.5 * smp(GRS, px, py); } });
      });
      step('fill', null, 0.2, true, function () {
        rings(ds, [2.7 * u], HF, 0.5, 1, { wob: 0.16, corners: 1 });
        if (RULED) {
          hatch(FR, 0, 1.45, HF, function (px, py) { return 0.66 * Math.pow(sstep(0.36, 1, vv(py)), 1.3); }, { cut: 0.07, seg: [8 * u, 24 * u] });
          hatch(FR, 0, 1.45, BF, function (px, py) { return 0.7 * sstep(0.74, 1, vv(py)); }, { cut: 0.1, phase: 0.02, seg: [8 * u, 24 * u] });
        } else {
          /* the fronts: bare at the head, a first set of strokes from the middle down, crossed toward the foot */
          hatch(FR, 52, 1.7, HF, function (px, py) { var v = vv(py); return v < 0.5 ? 0 : 0.3 + 0.36 * sstep(0.5, 1, v); }, { cut: 0.1 });
          hatch(FR, -38, 1.8, HF, function (px, py) { var v = vv(py); return v < 0.84 ? 0 : 0.3 + 0.3 * sstep(0.84, 1, v); }, { cut: 0.1 });
        }
      });
      step('line', null, 0.06, false, function () { underEdge(0.82); });
    }
    /* A fat face shaded as a sign writer shades it: hatching that deepens from the head of each letter to its foot, a shade
       in one set of slanted lines standing clear of the letter, and a flourish drawn under the word. */
    function fShaded() {
      dist();
      var SH = shade(4.4 * u, 4.4 * u, 1.5 * u, true), fy0 = Math.min(h - 13 * u, bot + 13.5 * u), cy = m.base - XH * 0.5, SL = loopsOf(SH), nb = sharp('4B', 4.6, { thin: 0.16 }), IN = inset(0.5 * u);
      step('line', null, 0.08, false, function () { search(lps, 0.4); });
      step('line', null, 0.1, false, function () {
        flourish(cxw, fy0, (wx1 - wx0) * 0.36, 6 * u, nb);
        [[wx0 - 11 * u, -1], [wx1 + 11 * u, 1]].forEach(function (e) { diamond(e[0], cy, 2 * u, 3 * u, '2B', '4B'); rule(e[0] + e[1] * 4 * u, cy - 0.9 * u, e[0] + e[1] * 15 * u, cy - 0.9 * u, '2B', 0.7, 0, 1, 0.12); rule(e[0] + e[1] * 4 * u, cy + 0.9 * u, e[0] + e[1] * 11 * u, cy + 0.9 * u, 'HB', 0.6, 0, 1, 0.12); });
      });
      step('line', null, 0.14, false, function () { outline(0.6, 0.34); clearLine(SL, LH, 0.6, 1.2); });
      step('fill', null, 0.14, true, function () { hatch(SH, 45, 1.4, HF, 0.6); });
      step('fill', null, 0.34, true, function () { shadeClear(IN, function (px, py) { return 0.12 + 0.88 * Math.pow(vv(py), 1.1); }, { lo: [0.04, 0.42, 0.78] }); });
      step('line', null, 0.06, false, function () { underEdge(0.8); });
    }
    /* Capitals cut into stone with a chisel, so every stroke goes down to a line at its middle. The side of each cut
       that the light cannot reach is hatched, closer where it turns right away; the side that faces the light is left bare. */
    function fCarved() {
      dist();
      var SF = field(), DK = field(), l, SLAB = field(), sx0 = wx0 - 7 * u, sx1 = wx1 + 7 * u, sy0 = top - 4.6 * u, sy1 = bot + 4.6 * u;
      for (q = 0; q < n; q++) if (M[q] > 0.5) { l = litAt(q); SF[q] = sstep(0.0, 0.16, l) * clamp(dIn[q] - 0.2 * u, 0, 1); DK[q] = sstep(0.5, 0.8, l) * clamp(dIn[q] - 0.2 * u, 0, 1); }
      SF = blur(SF, w, h, 0.7 * u);
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) { q = y * w + x; SLAB[q] = x > sx0 && x < sx1 && y > sy0 && y < sy1 ? clamp(dOut[q] - 1.2 * u, 0, 1) : 0; }
      step('line', null, 0.1, false, function () { ornRule(wx0 - 2 * u, wx1 + 2 * u, top - 7.5 * u, -1); ornRule(wx0 - 2 * u, wx1 + 2 * u, bot + 7.5 * u, 1); });
      step('line', null, 0.08, false, function () { search(lps, 0.36); });
      step('line', null, 0.16, false, function () {
        outline(0.7, 0.1);
        /* the line at the bottom of every cut */
        loopsOf(SF).forEach(function (l2) { l2 = PL.dpClosed(l2, 0.8 * u); if (l2.length > 2) trace(l2.concat([l2[0]]), LH, function (px, py) { return dIn[qi(px, py)] > 2.3 * u ? 0.6 : 0; }, 1, { wob: 0.12, corners: 1 }); });
      });
      step('fill', null, 0.4, true, function () {
        hatch(SF, 58, 1.2, B5, function (px, py) { return 0.56 + 0.44 * clamp(litAt(qi(px, py)), 0, 1); }, { seg: [4 * u, 12 * u], hand: 0.6, gf: 1.06 });
        hatch(DK, -30, 1.3, BF, 0.8, { seg: [4 * u, 12 * u], hand: 0.6, gf: 1.3 });
      });
      /* the face of the stone itself, in long strokes that keep clear of every letter, a little closer under each one */
      step('fill', null, 0.3, true, function () {
        hatch(SLAB, 4, 2.6, HF, function (px, py) { return 0.26 + 0.14 * hash2(px / (30 * u) | 0, py / (9 * u) | 0); }, { seg: [10 * u, 30 * u], gf: 1.5 });
      });
      step('line', null, 0.06, false, function () { edges(-0.707, -0.707, 0.3 * u, function (run) { path(run, L4, 0.74, 1, 0.2); }); });
    }
    /* Black letter, built as a scribe builds it on lines ruled at the angle of the pen: hatched close and dark, with a line
       of bare paper let into every thick stroke on the side of the light, a shade in lighter lines thrown down and to the
       right, and lozenges to open and close the word. */
    function fGothic() {
      dist(); slant = true;
      var RS = shade(3.8 * u, 4.6 * u, 1.2 * u, false), cy = m.base - XH * 0.5, BODY = field(), d;
      for (q = 0; q < n; q++) if (M[q] > 0.5) { d = dIn[q]; BODY[q] = Rm > 3.2 * u && litAt(q) > 0.25 && d > 1.5 * u && d < 3.5 * u ? 0 : 1; }
      step('line', null, 0.08, false, function () { search(lps, 0.4); });
      step('line', null, 0.16, false, function () { outline(0.66, 0.24); });
      step('fill', null, 0.46, true, function () {
        shadeClear(BODY, function (px, py) { return 0.66 + 0.34 * vv(py); }, { a: [-48, 40, 86] });
      });
      step('fill', null, 0.16, true, function () { hatch(RS, 48, 1.4, HF, 0.6); });
      step('line', null, 0.1, false, function () {
        [wx0 - 9 * u, wx1 + 9 * u].forEach(function (e) { diamond(e, cy, 2.2 * u, 3.2 * u, '2B', '4B'); diamond(e, cy - 7.4 * u, 1.1 * u, 1.6 * u, '2B', '4B'); diamond(e, cy + 7.4 * u, 1.1 * u, 1.6 * u, '2B', '4B'); });
      });
    }
    /* Mapped as a hill is, in contour lines drawn one inside the next: each is firm where the slope looks away from the
       sun and faint where it looks at it. Round the hills, the sea in fine lines; a mark at every summit; a scale and north. */
    function fTopo() {
      dist(); grid = XH / 2;
      var N = 9, lv = [], k; for (k = 1; k < N; k++) lv.push(0.5 + (Rm - 0.8) * Math.pow(k / N, 1.45));
      step('line', null, 0.1, false, function () { rings(ns, [-3.4 * u, -7.6 * u, -12.6 * u], LH, function (px, py, l2, li) { return [0.56, 0.42, 0.3][li]; }, 1, { wob: 0.45 }); });
      step('line', null, 0.08, false, function () { search(lps, 0.36); });
      step('fill', null, 0.6, false, function () {
        outline(0.72, 0.36);
        rings(ds, lv, BF, function (px, py) { return clamp(0.54 - 0.8 * litAt(qi(px, py)), 0.34, 1); }, 1, { wob: 0.24 });
      });
      step('line', null, 0.14, false, function () {
        /* a small triangle on the highest point of every letter */
        lps.forEach(function (l) {
          if (l.hole || l.x1 - l.x0 < 6 * u) return; var bx = 0, by = 0, bd = 0, xx, yy, d, s = 1.9 * u;
          for (yy = Math.round(l.y0); yy <= l.y1; yy += 2) for (xx = Math.round(l.x0); xx <= l.x1; xx += 2) { d = dIn[yy * w + xx]; if (d > bd) { bd = d; bx = xx; by = yy; } }
          if (bd < 3 * u) return;
          poly([[bx, by - s * 1.2], [bx + s, by + s * 0.7], [bx - s, by + s * 0.7]], '2B', '4B');
        });
        /* the scale, where there is room under the line */
        var L, x0s, ys, sg, c;
        if (h - bot > 24 * u) {
          L = 64 * u; x0s = wx1 - 4 * u - L; ys = bot + 17.5 * u; sg = L / 4;
          rule(x0s, ys, x0s + L, ys, '2B', 0.74, 1, 1, 0.12); rule(x0s, ys + 2.6 * u, x0s + L, ys + 2.6 * u, '2B', 0.74, 1, 1, 0.12);
          for (c = 0; c <= 4; c++) rule(x0s + sg * c, ys - 1.6 * u, x0s + sg * c, ys + 2.6 * u, '2B', 0.74, 0.6, 1, 0);
          for (c = 0; c < 4; c += 2) poly([[x0s + sg * c, ys], [x0s + sg * (c + 1), ys], [x0s + sg * (c + 1), ys + 2.6 * u], [x0s + sg * c, ys + 2.6 * u]], null, '4B');
        }
        /* north, where there is room above the small letters */
        if (w - wx1 > 28 * u) {
          var nx0 = wx1 + 22 * u, yb = m.base - XH * 0.08, yt = m.base - XH * 0.9, hl = 5 * u;
          rule(nx0, yb, nx0, yt + hl * 0.6, '2B', 0.8, 0, 1, 0.1); poly([[nx0, yt - 1.5 * u], [nx0 + 2.8 * u, yt + hl], [nx0, yt + hl * 0.62]], '2B', '4B'); poly([[nx0, yt - 1.5 * u], [nx0 - 2.8 * u, yt + hl], [nx0, yt + hl * 0.62]], '2B', null);
          circle(nx0, (yb + yt) / 2 + 3 * u, 3.2 * u, 'HB', 0.66, 1); rule(nx0 - 4.6 * u, (yb + yt) / 2 + 3 * u, nx0 + 4.6 * u, (yb + yt) / 2 + 3 * u, 'HB', 0.66, 0, 1, 0.1);
        }
      });
    }
    /* Nothing but short strokes, thousands of them, each laid across the round of the letter the way a form is turned with
       the point of a pencil: crowded and crossed where it turns from the light, thinning to none where it faces it, and a
       scatter of them for the shadow on the page. */
    function fTicks() {
      measure = true; dist();
      var sh = cast(M, 5 * u, 6.5 * u, 2.6 * u), a, oriA = field(), oriB = field(), GR = field();
      for (q = 0; q < n; q++) {
        if (M[q] > 0.5) { a = round(q); D[q] = clamp(Math.max(0.05 + 0.9 * Math.pow(1 - a[0], 1.45), 0.5 * Math.pow(a[2], 5)) * (1 - 0.92 * sstep(0.9, 0.975, a[1])), 0, 0.9); oriA[q] = Math.atan2(gy[q], gx[q]); oriB[q] = Math.atan2(-gx[q], gy[q]); }
        else GR[q] = sh[q] * clamp(dOut[q] - 1.6 * u, 0, 1);
      }
      F.coh = field(1);
      step('line', null, 0.08, false, function () { search(lps, 0.3); });
      step('line', null, 0.1, false, function () { outline(0.4, 0.4); });
      step('fill', null, 0.6, true, function () {
        var sl = [Math.max(2.6 * u, 5 * PX), Math.max(6.5 * u, 12 * PX)];
        F.ori = oriA;
        lay({ tool: HF, angle: 52, gap: GMIN * 0.95, len: sl, gain: 0.9, thr: 0.07, flow: 1, dev: 1.6, pmin: 0.34, min: 2.5, taper: 3 });
        lay({ tool: BF, angle: -36, gap: GMIN * 0.95, len: sl, gain: 0.9, thr: 0.2, flow: 1, dev: 1.6, pmin: 0.4, min: 2.5, taper: 3 });
        F.ori = oriB;
        lay({ tool: BF, angle: 80, gap: GMIN * 0.9, len: sl, gain: 0.95, thr: 0.26, flow: 1, dev: 1.6, pmin: 0.44, min: 2.5, taper: 3 });
        F.ori = null; lay(cp(T4, { dark: 0.6, len: sl }));
      });
      step('fill', null, 0.2, true, function () {
        ruled({ inside: function (px, py) { return smp(GR, px, py) - 0.16; }, angle: 28, gap: Math.max(1.7 * u, GMIN * 1.1), tool: HF, press: function (px, py) { return 0.3 + 0.44 * smp(GR, px, py); }, seg: [Math.max(3 * u, 6 * PX), Math.max(8 * u, 14 * PX)] });
      });
      step('line', null, 0.05, false, function () { underEdge(0.7); });
    }
    /* A working drawing: the outline, section lines across every letter at one even spacing, centre lines in a hard
       pencil, the dimensions with their arrows and witness lines, and the centre of every round marked and circled. */
    function fDraft() {
      dist();
      var IN = inset(1.3 * u), t = LH;
      step('line', null, 0.1, false, function () { search(lps, 0.4, 1.1); });
      step('line', null, 0.22, false, function () {
        var yd = top - 9 * u, xd = wx0 - 9 * u, cy = m.base - XH / 2;
        /* the length of the word */
        rule(wx0, top - 2 * u, wx0, yd - 4 * u, t, 0.6, 0, 1, 0.1); rule(wx1, top - 2 * u, wx1, yd - 4 * u, t, 0.6, 0, 1, 0.1);
        arrow((wx0 + wx1) / 2, yd, wx0, yd, t, 0.72, 1); arrow((wx0 + wx1) / 2, yd, wx1, yd, t, 0.72, 1);
        for (i = 1; i < m.xs.length - 1; i++) rule(m.xs[i], yd - 1.6 * u, m.xs[i], yd + 1.6 * u, t, 0.6, 0, 1, 0);
        /* the height of the small letters */
        rule(wx0 - 2 * u, m.base, xd - 4 * u, m.base, t, 0.6, 0, 1, 0.1); rule(wx0 - 2 * u, m.base - XH, xd - 4 * u, m.base - XH, t, 0.6, 0, 1, 0.1);
        arrow(xd, cy, xd, m.base, t, 0.72, 1); arrow(xd, cy, xd, m.base - XH, t, 0.72, 1);
      });
      step('line', null, 0.16, false, function () {
        var cy = m.base - XH / 2, cx, rc = H2;
        /* centre lines: one through the line of writing, one down every letter */
        dashed(wx0 - 12 * u, cy, wx1 + 12 * u, cy, rc, 0.7, 1, 13 * u, 2.4 * u, true);
        for (i = 0; i < text.length; i++) if (text[i] !== ' ') { cx = (m.xs[i] + m.xs[i + 1]) / 2; dashed(cx, top - 5 * u, cx, bot + 5 * u, rc, 0.6, 1, 8 * u, 2 * u, true); }
        /* the centre of every round, marked and circled */
        lps.forEach(function (l) { if (!l.hole) return; var hx = (l.x0 + l.x1) / 2, hy = (l.y0 + l.y1) / 2; circle(hx, hy, 2.2 * u, t, 0.6, 1); rule(hx - 3.8 * u, hy, hx + 3.8 * u, hy, t, 0.6, 0, 1, 0); rule(hx, hy - 3.8 * u, hx, hy + 3.8 * u, t, 0.6, 0, 1, 0); });
      });
      step('line', null, 0.2, false, function () { outline(0.78, 0.14, { seg: [20, 50] }); });
      step('fill', null, 0.3, true, function () { hatch(IN, 45, 2.3, BF, 0.8, { seg: null, taper: 2 * u, flick: 0, hand: 0.4 }); });
      step('line', null, 0.05, false, function () { underEdge(0.8); });
    }
    /* Letters that are not drawn at all: only the shade each would throw is, close and dark, and the eye fills in the
       rest. A thin line holds the edges the shade leaves open. */
    function fShade() {
      dist();
      var SH = shade(5 * u, 5.8 * u, 0, true), SL = loopsOf(SH);
      step('line', null, 0.1, false, function () { search(lps, 0.42); search(SL, 0.3, 1.7); });
      step('line', null, 0.16, false, function () {
        clearLine(SL, LN, 0.7, 1.4);
        contour(lps, LN, 0.2, 0.62, 1, { wob: 0.2, seg: [12, 30], lap: 2, taper: 3, cut: 0.24 });
      });
      step('fill', null, 0.6, true, function () { shadeClear(SH, function (px, py) { return 0.6 + 0.4 * clamp(dOut[qi(px, py)] / (5 * u), 0, 1); }, { a: [-52, 38, 84], g: [2.5, 3.3, 3.6] }); });
    }
    /* Blown up like balloons and drawn softly: tone that follows the swell of each letter round its dark side, a window
       left bare where the light sits, a knot under every one, and all of them on strings gathered in one hand. */
    function fBalloon() {
      measure = true; dist();
      var HL = field(), a, oriT = field();
      for (q = 0; q < n; q++) if (M[q] > 0.5) { a = round(q); HL[q] = sstep(0.945, 0.972, a[1]); }
      HL = blur(HL, w, h, 0.8);
      for (q = 0; q < n; q++) if (M[q] > 0.5) { a = round(q); D[q] = clamp(0.07 + 0.84 * Math.pow(1 - a[0], 1.6), 0, 0.88) * (1 - HL[q]) * (1 - 0.34 * sstep(0.84, 1, a[2]) * (litAt(q) < -0.2 ? 1 : 0)); oriT[q] = Math.atan2(-gx[q], gy[q]); }
      F.coh = field(1);
      step('line', null, 0.14, false, function () {
        var gxp = cxw + 8 * u, gyp = Math.min(h - 10 * u, bot + 24 * u);
        lps.forEach(function (l) {
          if (l.hole) return; var b = l[0], sway, k0; l.forEach(function (p) { if (p[1] > b[1]) b = p; });
          if (b[1] < m.base - XH * 0.6) return;   /* the dot of an i floats free */
          poly([[b[0] - 1.7 * u, b[1] + 2.8 * u], [b[0], b[1] - 0.3 * u], [b[0] + 1.7 * u, b[1] + 2.8 * u]], '2B', '4B');
          k0 = [b[0], b[1] + 2.8 * u]; sway = (r() - 0.5) * 14 * u;
          emit(P.human(P.spline([{ x: k0[0], y: k0[1] }, { x: k0[0] + sway * 0.4, y: k0[1] + 7 * u }, { x: (k0[0] + gxp) / 2 + sway, y: (k0[1] + gyp) / 2 + 3 * u }, { x: gxp + (r() - 0.5) * 2 * u, y: gyp }], false, 10), { press: 0.62, wobble: 0.2 * u, taper: 5 * u, seed: S.seed++, step: 2 }), 'HB', 1);
        });
        path([[gxp, gyp], [gxp + 1.6 * u, gyp + 3.6 * u], [gxp - 1.2 * u, gyp + 7.5 * u]], '2B', 0.8, 1, 0.3);
      });
      step('line', null, 0.08, false, function () { search(lps, 0.34); });
      step('line', null, 0.14, false, function () { outline(0.5, 0.44); });
      step('fill', null, 0.56, true, function () {
        F.ori = oriT;
        lay({ tool: HF, angle: 52, gap: GMIN * 1.05, len: [5 * u, 15 * u], gain: 0.9, thr: 0.06, flow: 1, dev: 1.6, pmin: 0.3 });
        lay({ tool: BF, angle: -36, gap: GMIN * 1.05, len: [4 * u, 12 * u], gain: 0.9, thr: 0.2, flow: 1, dev: 1.6, pmin: 0.36 });
        F.ori = null; lay(T3); lay(cp(T4, { dark: 0.66 }));
      });
      step('line', null, 0.05, false, function () { underEdge(0.7); });
    }
    /* Sawn from a plank: the grain drawn line by line, each its own weight, parting round the knots; the thickness of the
       plank dark below and to the right; nailed up, with the shadow of the whole on the page. */
    function fWood() {
      dist();
      var p1 = r() * 6, p2 = r() * 6, kn = [], it, gl0, gl1, run, yy2, tt, ph2, SIDE = shade(3.4 * u, 4.6 * u, 0, true), SHD, U = field(), GRS = field(), nails = [], grain = [], IN = inset(0.6 * u);
      for (j = 0; j < 7; j++) { for (it = 0; it < 30; it++) { x = Math.round(wx0 + (wx1 - wx0) * ((j + r()) / 7)); y = Math.round(m.base - XH * (0.12 + 0.8 * r())); if (dIn[y * w + x] > 4.5 * u) break; } if (it < 30) kn.push([x, y, (4 + 2.5 * r()) * u]); }
      var wave = function (yy) { return 2.2 * u * Math.sin(yy / (30 * u) + p1) + 1.0 * u * Math.sin(yy / (11 * u) + p2); };
      var push = function (yy, xx) { var s2 = 0, d, t2, c2, z; for (z = 0; z < kn.length; z++) { d = yy - kn[z][1]; t2 = xx - kn[z][0]; c2 = kn[z][2]; s2 += 1.5 * c2 * t2 / Math.sqrt(t2 * t2 + c2 * c2 * 0.5) * Math.exp(-d * d / (2 * c2 * c2 * 3.4) - t2 * t2 / (2 * c2 * c2 * 9)); } return s2; };
      for (q = 0; q < n; q++) U[q] = M[q] > 0.5 || SIDE[q] > 0.5 ? 1 : 0;
      SHD = cast(U, 6 * u, 8 * u, 3 * u);
      for (q = 0; q < n; q++) GRS[q] = U[q] > 0.5 ? 0 : SHD[q];
      /* the grain itself, one line at a time, running up the letters */
      gl0 = wx0 - 8 * u; gl1 = wx1 + 8 * u;
      while (gl0 < gl1) {
        run = []; ph2 = r();
        for (y = Math.max(1, Math.round(top - 6 * u)); y < Math.min(h - 1, bot + 6 * u); y += 2) {
          yy2 = gl0 - wave(y); for (it = 0; it < 3; it++) yy2 = gl0 - wave(y) + push(y, yy2);
          tt = Math.round(yy2);
          if (tt > 0 && tt < w - 1 && M[y * w + tt] > 0.5 && dIn[y * w + tt] > 0.9 * u) run.push([yy2, y]);
          else { if (run.length > 2) grain.push({ pts: run, wt: ph2 }); run = []; }
        }
        if (run.length > 2) grain.push({ pts: run, wt: ph2 });
        gl0 += Math.max((1.2 + 1.5 * r()) * u, GMIN * (0.8 + 0.5 * r()));
      }
      for (i = 0; i < text.length; i++) if (text[i] !== ' ') { x = Math.round((m.xs[i] + m.xs[i + 1]) / 2); for (it = 0; it < 3; it++) { for (y = Math.round(top); y < m.base; y++) if (dIn[y * w + x] > 3.6 * u) break; if (y < m.base) { nails.push([x, y + 1.5 * u]); break; } x += Math.round(5 * u); } }
      var UL = loopsOf(U);
      step('line', null, 0.08, false, function () { search(lps, 0.4); });
      step('line', null, 0.14, false, function () { outline(0.6, 0.32); clearLine(UL, LN, 0.7, 1.4); });
      step('fill', null, 0.2, true, function () { shadeClear(SIDE, function () { return 0.84; }, { a: [-54, 36, 84], g: [2.4, 3.2, 3.6], top: 2, seg: [4 * u, 11 * u] }); });
      step('fill', null, 0.36, false, function () {
        grain.forEach(function (g) { trace(g.pts, g.wt > 0.6 ? BF : HF, function (px, py, s) { return clamp(0.2 + 0.66 * g.wt * g.wt + 0.16 * Math.sin(s / (9 * u) + g.wt * 40), 0.1, 1); }, 1, { wob: 0.16, step: 3, seg: [10, 30] }); });
        kn.forEach(function (k3) { [0.26, 0.5, 0.74].forEach(function (f3) { var a3, pts = []; for (a3 = 0; a3 <= 6.4; a3 += 0.25) pts.push([k3[0] + Math.cos(a3) * k3[2] * 0.8 * f3, k3[1] + Math.sin(a3) * k3[2] * 1.5 * f3]); trace(pts, BF, function (px, py) { return M[qi(px, py)] > 0.5 ? 0.6 : 0; }, 1, { wob: 0.2 }); }); dot(k3[0], k3[1], '4B', 0.9); });
        nails.forEach(function (p) { circle(p[0], p[1], 1.7 * u, '2B', 0.8, 1); dot(p[0] + 0.4 * u, p[1] + 0.4 * u, '4B', 0.95); });
      });
      step('fill', null, 0.1, true, function () { hatch(IN, 30, 2.0, HF, function (px, py) { var v = vv(py); return v < 0.45 ? 0 : 0.3 + 0.3 * sstep(0.45, 1, v); }, { cut: 0.1 }); });
      step('fill', null, 0.14, true, function () {
        ruled({ inside: function (px, py) { return smp(GRS, px, py) - 0.14; }, angle: 24, gap: Math.max(1.7 * u, GMIN * 1.1), tool: HF, press: function (px, py) { return 0.3 + 0.46 * smp(GRS, px, py); } });
      });
    }
    /* A poster face: dark letters with a belt of bare paper round the middle, a block shade in lighter lines thrown down
       and to the right, and a star at either end. */
    function fCircus() {
      dist();
      var SH = shade(4.2 * u, 4.8 * u, 0, true), by = m.base - XH * 0.5, bh = 2.1 * u, BODY = field(), d, SL = loopsOf(SH);
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) { q = y * w + x; if (M[q] <= 0.5) continue; d = Math.abs(y - by); BODY[q] = clamp(d - bh - 1.2 * u + 0.5, 0, 1); }
      step('line', null, 0.08, false, function () { search(lps, 0.4); });
      step('line', null, 0.18, false, function () {
        outline(0.64, 0.28); clearLine(SL, LH, 0.6, 1.2);
        [wx0 - 12.5 * u, wx1 + 12.5 * u].forEach(function (e, k) { star(e, by, 5.6 * u, '2B', '4B'); dot(e + (k ? 9 : -9) * u, by, '4B', 0.9); dot(e + (k ? -9 : 9) * u, by, '4B', 0.9); });
        /* the belt: two lines, and a row of small rings between them */
        trace([[wx0, by - bh - 1.2 * u], [wx1, by - bh - 1.2 * u]], LH, function (px, py) { return M[qi(px, py)] > 0.5 ? 0.6 : 0; }, 1, { wob: 0.1 });
        trace([[wx0, by + bh + 1.2 * u], [wx1, by + bh + 1.2 * u]], LH, function (px, py) { return M[qi(px, py)] > 0.5 ? 0.6 : 0; }, 1, { wob: 0.1 });
        var bx2; for (bx2 = wx0 + 2.6 * u; bx2 < wx1; bx2 += 5.2 * u) if (dIn[qi(bx2, by)] > 2.2 * u) circle(bx2, by, 1.05 * u, LH, 0.62, 1);
      });
      step('fill', null, 0.2, true, function () { hatch(SH, 48, 1.4, HF, 0.6); });
      step('fill', null, 0.46, true, function () { shadeClear(BODY, function (px, py) { return 0.64 + 0.36 * vv(py); }); });
    }
    /* A playbill of the thirties: dark letters with a line of bare paper let into every fat stroke and a fine line standing
       off them all round, in front of a sun whose rays swell as they leave it and stop short of the letters. */
    function fDeco() {
      dist();
      var cx = cxw, cy = m.base + 2.5 * u, rx = (wx1 - wx0) / 2 + 26 * u, ry = (cy - top) + 22 * u, oy = cy + rx * 0.42, da = PI / 150, a0 = PI + Math.atan2(oy - cy, rx), nbr = sharp('2B', 3.6, { thin: 0.16 }), d, BODY = field();
      function arc(k) { var pts = [], a; for (a = PI; a <= 2 * PI + 0.001; a += 0.02) pts.push([cx + Math.cos(a) * (rx + k), cy + Math.sin(a) * (ry + k)]); return pts; }
      function clear(px, py) { return sd[qi(px, py)] > 3.4 * u; }
      for (q = 0; q < n; q++) if (M[q] > 0.5) { d = Math.abs(dIn[q] - 2.6 * u); BODY[q] = Rm > 3.4 * u ? sstep(0.9 * u, 1.5 * u, d) : 1; }
      step('line', null, 0.3, false, function () {
        ruled({ fan: [cx, oy], a0: a0 + da * 0.5, a1: 3 * PI - a0, da: da, r0: oy - cy, r1: Math.hypot(rx, oy - cy + ry) + 4, tool: nbr, cut: 0.03, min: 3, patch: 1e9, seg: null, hand: 0.4,
          inside: function (px, py) { var ex = (px - cx) / rx, ey = (py - cy) / ry; return ex * ex + ey * ey < 1 && py < cy - 0.5 && clear(px, py) ? 1 : -1; },
          press: function (px, py) { var a = Math.atan2(py - oy, px - cx), k = Math.round((a + 2 * PI - a0 - da * 0.5) / da), ex = (px - cx) / rx, ey = (py - cy) / ry, t = Math.sqrt(ex * ex + ey * ey); return k % 2 ? 0.14 + 0.8 * t * t : 0.16; } });
        trace(arc(0), LN, function (px, py) { return clear(px, py) ? 0.8 : 0; }, 1, { wob: 0.12, seg: [20, 50] }); trace(arc(2.4 * u), LH, function (px, py) { return clear(px, py) ? 0.6 : 0; }, 1, { wob: 0.12, seg: [20, 50] });
        trace([[cx - rx - 2.4 * u, cy], [cx + rx + 2.4 * u, cy]], LN, function (px, py) { return clear(px, py) ? 0.8 : 0; }, 1, { wob: 0.12 });
        trace([[cx - rx + 6 * u, cy + 2.2 * u], [cx + rx - 6 * u, cy + 2.2 * u]], LH, function (px, py) { return clear(px, py) ? 0.6 : 0; }, 1, { wob: 0.12 });
      });
      step('line', null, 0.08, false, function () { search(lps, 0.36); });
      step('line', null, 0.14, false, function () { outline(0.66, 0.22); rings(ns, [-2.5 * u], LH, 0.6, 1, { corners: 1, wob: 0.2 }); });
      step('fill', null, 0.42, true, function () { shadeClear(BODY, function (px, py) { return 0.64 + 0.36 * vv(py); }, { a: [76, -14, 30] }); });
    }
    /* Built of brick, course on course: every brick hatched on its own, some one way and some another, some pressed
       harder; the joints between them left to the paper; the thickness of the wall dark below and to the right. */
    function fBrick() {
      dist();
      var ch = XH / 6, bl = ch * 2.5, mg = 0.6 * u, IN = inset(1.0 * u), SIDE = shade(3.2 * u, 4.2 * u, 0, true), U = field(), row, r0 = Math.ceil((m.base - top) / ch) + 1, r1 = -Math.ceil((bot - m.base) / ch) - 1, bricks = [], off, yb, xb, cw = 60 * u;
      for (q = 0; q < n; q++) U[q] = M[q] > 0.5 || SIDE[q] > 0.5 ? 1 : 0;
      for (row = r1; row < r0; row++) {
        yb = m.base - (row + 1) * ch; off = (((row % 2) + 2) % 2) ? bl / 2 : 0;
        for (xb = wx0 - bl + off - 4 * u; xb < wx1 + 4 * u; xb += bl) bricks.push([xb + mg, yb + mg, xb + bl - mg, yb + ch - mg, r(), r()]);
      }
      bricks.sort(function (a, b) { return (((a[0] / cw) | 0) - ((b[0] / cw) | 0)) || (a[1] - b[1]) || (a[0] - b[0]); });
      function inB(px, py) { return smp(IN, px, py) - 0.5; }
      var UL = loopsOf(U);
      step('line', null, 0.08, false, function () { search(lps, 0.4); });
      step('line', null, 0.14, false, function () { outline(0.62, 0.3); clearLine(UL, LN, 0.7, 1.4); });
      step('fill', null, 0.18, true, function () { shadeClear(SIDE, function () { return 0.84; }, { a: [-54, 36, 84], g: [2.4, 3.2, 3.6], top: 2, seg: [4 * u, 11 * u] }); });
      step('fill', null, 0.5, true, function () {
        bricks.forEach(function (b) {
          var t = b[4], ang = t < 0.4 ? 52 : t < 0.75 ? -38 : 6, pr = 0.34 + 0.5 * b[5], bx = [b[0], b[1], b[2], b[3]];
          if (!ruled({ inside: inB, box: bx, angle: ang, gap: Math.max(1.15 * u, GMIN * 0.9), tool: HF, press: pr + 0.06, seg: null, min: 1.2 })) return;
          if (b[5] > 0.6) ruled({ inside: inB, box: bx, angle: ang + 86, gap: Math.max(1.6 * u, GMIN), tool: BF, press: 0.36 + 0.5 * (b[5] - 0.6) / 0.4, seg: null, min: 1.2 });
          /* the under and the right edge of each brick, where it throws a hair of shadow into the joint */
          trace([[b[0], b[3]], [b[2], b[3]], [b[2], b[1]]], BF, function (px, py) { return smp(IN, px, py) > 0.5 ? 0.6 : 0; }, 1, { wob: 0.08, min: 2, step: 1.6 });
        });
      });
      step('line', null, 0.05, false, function () { underEdge(0.8); });
    }
    /* small lettering and plain hatching, in pencil, as the headings of the pages are done */
    function outlineP(ls, tool, press, wob) {
      ls.forEach(function (l) {
        var s = 0, k, bestT = 0, run, len = 0, p, t;
        for (k = 0; k < l.length; k++) { t = turnAt(l, k); if (t > bestT) { bestT = t; s = k; } }
        run = [l[s]];
        for (k = 1; k <= l.length; k++) {
          p = l[(s + k) % l.length]; len += Math.hypot(p[0] - run[run.length - 1][0], p[1] - run[run.length - 1][1]); run.push(p);
          if ((turnAt(l, (s + k) % l.length) > 0.9 && len > 14 * u) || k === l.length) { path(run, tool, press * (0.9 + 0.2 * r()), 1, wob); run = [p]; len = 0; }
        }
      });
    }
    function fPlain(dark) {
      step('line', null, 0.2, false, function () { outlineP(lps, LN, dark ? 0.9 : 0.84, 0.3); });
      step('fill', null, 0.38, true, function () { shadeBy(M, dark ? function (px, py) { return 0.7 + 0.3 * vv(py); } : function (px, py) { return 0.3 + 0.52 * vv(py); }, { top: o.htop || (dark ? 4 : 3) }); });
      step('fill', null, 0.07, false, function () { edges(0.707, 0.707, 0.4 * u, function (run) { path(run, B4, 0.8, 1, 0.2); }); });
    }
    var MAKE = { block: fBlock, shaded: fShaded, carved: fCarved, gothic: fGothic, topo: fTopo, ticks: fTicks, draft: fDraft, shade: fShade, balloon: fBalloon, wood: fWood, circus: fCircus, deco: fDeco, brick: fBrick };
    if (MAKE[style]) MAKE[style](); else fPlain(style === 'solid');

    /* ---- guidelines, then a box for every letter ---- */
    var x0 = wx0 - 16 * u, x1 = wx1 + 16 * u;
    if (o.guides !== false) {
      phase('guide', function () {
        /* the lines the word stands on, unless the page it is on has them ruled already */
        if (!o.norule) {
          rule(x0, m.base, x1, m.base, guide, 0.62, 12, 0); rule(x0, m.base - XH, x1, m.base - XH, guide, 0.5, 12, 0);
          if (m.base - XH - top > 2 * u) rule(x0, top, x1, top, guide, 0.42, 12, 0);
          if (m.hasDesc) rule(x0, m.base + m.desc, x1, m.base + m.desc, guide, 0.36, 12, 0);
        }
        /* where a pencil is to be seen ruling every one of these lines, there are half as many */
        var wide = o.sweep ? 2 : 1;
        if (slant) { var sx; for (sx = wx0 - 14 * u - (bot - top); sx < wx1 + 14 * u; sx += XH * 0.5 * wide) rule(sx, bot + 4 * u, sx + (bot - top) + 8 * u, top - 4 * u, guide, 0.22, 0, 0, 0.2); }
        if (grid) {
          /* a ruled sheet under the word */
          var g0 = top - 12 * u, g1 = bot + 12 * u, gg, G2 = grid * wide, own = function (yy) { return !o.norule && (Math.abs(yy - m.base) < 2 * u || Math.abs(yy - m.base + XH) < 2 * u || Math.abs(yy - top) < 2 * u); };
          for (gg = wx0 - 12 * u; gg <= wx1 + 12 * u; gg += G2) rule(gg, g0, gg, g1, guide, 0.24, 0, 0, 0.2);
          for (gg = m.base; gg >= g0; gg -= G2) if (!own(gg)) rule(wx0 - 12 * u, gg, wx1 + 12 * u, gg, guide, 0.24, 0, 0, 0.2);
          for (gg = m.base + G2; gg <= g1; gg += G2) if (!own(gg)) rule(wx0 - 12 * u, gg, wx1 + 12 * u, gg, guide, 0.24, 0, 0, 0.2);
        }
      }, 0.07, 'guide');
      phase('guide', function () {
        var gx0, cx, cy, lx, rx, ty2, t, tk;
        for (i = 0; i < m.xs.length; i++) { gx0 = m.xs[i] + (i === 0 ? -1 : i === m.xs.length - 1 ? 1 : 0); rule(gx0, top - 5 * u, gx0, bot + 5 * u, guide, 0.34, 3, 0); }
        for (i = 0; i < text.length; i++) if (text[i] !== ' ') { cx = (m.xs[i] + m.xs[i + 1]) / 2; cy = m.base - XH / 2; rule(cx - 4 * u, cy, cx + 4 * u, cy, guide, 0.5, 0, 0); rule(cx, cy - 4 * u, cx, cy + 4 * u, guide, 0.5, 0, 0); }
        if (o.rich) {
          if (o.diag !== false) for (i = 0; i < text.length; i++) if (text[i] !== ' ') { lx = m.xs[i] + 1; rx = m.xs[i + 1] - 1; ty2 = /[A-Zbdfhklt]/.test(text[i]) ? top : m.base - XH; rule(lx, ty2, rx, m.base, guide, 0.3, 2, 0); rule(rx, ty2, lx, m.base, guide, 0.3, 2, 0); }
          /* the line of writing stepped off with dividers: a tick every quarter of the letter height, a longer one at each whole */
          for (tk = 0, cx = wx0; cx <= wx1 + 1; cx += XH / 4, tk++) rule(cx, m.base, cx, m.base + (tk % 4 ? 2.2 : 4.6) * u, guide, 0.46, 0, 0, 0);
        }
        if (style === 'block') {
          /* the lines the blocks run back along, toward a point below the page */
          for (i = 0; i < m.xs.length; i++) { t = Math.min(1, (h - 3 - m.base) / (vy - m.base)); rule(m.xs[i], m.base, m.xs[i] + (vx - m.xs[i]) * t, m.base + (vy - m.base) * t, guide, 0.32, 0, 0, 0.3); }
          [x0 + 14 * u, x1 - 14 * u].forEach(function (ex) { t = Math.min(1, (h - 3 - top) / (vy - top)); rule(ex, top, ex + (vx - ex) * t, top + (vy - top) * t, guide, 0.26, 0, 0, 0.3); });
        }
      }, 0.09, 'guide');
    }
    /* ---- then the work itself, stretch by stretch ---- */
    var tot = 0, room = o.guides === false ? 1 : 0.84; STEPS.forEach(function (s) { tot += s.wt; });
    STEPS.forEach(function (s) { phase(s.role, s.fn, s.wt / tot * room, s.kind, s.shd); });
    pk.done();
    /* The order of the work, for a hand that every mark can be seen to come from.
       A word is worked in sections from left to right, a few letters each. In a section the pencil first rules its stretch
       of every long line the word stands on, then draws each construction line there in one go, and the point is on the
       line the whole way. Then it works over the section in strokes up and down, the way a hand shades, and everything
       the letters are made of is laid as the point passes over it. Last, whatever runs the length of the word. A word
       drawn in two pencils is gone over once with each: all of the first, then all of the second.
       Marks of one pigment darken the paper alike in any order.
       Each stretch says how long it takes (share, in ms) at the pace the word was planned for. */
    var passes = null, msAll = 0, secX = null;
    if (o.sweep && ph.length) (function () {
      var nL = m.xs.length - 1, N = pk.n, off = pk.off, xy = pk.xy, pr = pk.pr, lw = (wx1 - wx0) / Math.max(1, nL), LMIN = 0.3 * XH, ROLE = { guide: 0, line: 1, fill: 2 };
      var SECT = o.sect || 0, nS = SECT ? Math.max(1, Math.ceil(nL / SECT)) : 1, XB = [], ANG = 1.22, CT = Math.cos(ANG) / Math.sin(ANG), PACE = o.pace || {}, VR = PACE.rule || 34, VC = PACE.cons || 40, VF = PACE.fin || 40, VS = PACE.sw || 12.5;
      var q2, k2, a, b, j2, lo, hi, L, xx, gd, pi2, key, md, s0, sc, sn2, flat;
      for (k2 = 0; k2 <= nS; k2++) XB.push(k2 === 0 ? -1e9 : k2 === nS ? 1e9 : m.xs[k2 * SECT]);
      function secOf(x) { var s = 0; while (s < nS - 1 && x > XB[s + 1]) s++; return s; }
      var phOf = new Int16Array(N), len = new Float32Array(N), keys = [], psOf = new Uint8Array(N);
      for (pi2 = 0; pi2 < ph.length; pi2++) for (q2 = ph[pi2].a; q2 < ph[pi2].b; q2++) phOf[q2] = pi2;
      /* which pencil each stroke is drawn with: one pass over the word for each, in the order they are first used */
      for (q2 = 0; q2 < N; q2++) { key = P.tool(pk.tools[pk.tool[q2]])._key; k2 = keys.indexOf(key); if (k2 < 0) { k2 = keys.length; keys.push(key); } psOf[q2] = k2; }
      var nP = keys.length, exact = [], raw = [], fin = [], LB = [];
      for (k2 = 0; k2 < nP; k2++) { exact.push([]); raw.push([]); fin.push([]); LB.push(0); for (j2 = 0; j2 < nS; j2++) exact[k2].push({ rules: [], cons: [] }); }
      /* every stroke is a rule (a long level line of the construction: ruled a section at a time), a construction line
         (drawn whole), a piece of the body of the word, or kept for the end */
      for (q2 = 0; q2 < N; q2++) {
        a = off[q2]; b = off[q2 + 1]; if (b <= a) continue; lo = 1e9; hi = -1e9; L = 0;
        for (j2 = a; j2 < b; j2++) { xx = xy[j2 * 2] / 16; if (xx < lo) lo = xx; if (xx > hi) hi = xx; if (j2 > a) L += Math.hypot(xy[j2 * 2] - xy[j2 * 2 - 2], xy[j2 * 2 + 1] - xy[j2 * 2 - 1]) / 16; }
        gd = ph[phOf[q2]].role === 'guide'; len[q2] = L; pi2 = psOf[q2];
        if (gd && L >= LMIN && b - a > 2) {
          flat = Math.abs(xy[(b - 1) * 2 + 1] - xy[a * 2 + 1]) / 16 < 0.05 * L && hi - lo > 2.6 * lw;
          if (flat && nS > 1) {
            s0 = a; sc = secOf(xy[a * 2] / 16);
            for (j2 = a + 1; j2 < b - 1; j2++) { sn2 = secOf(xy[j2 * 2] / 16); if (sn2 !== sc) { exact[pi2][sc].rules.push({ q: q2, a: s0, b: j2 + 1, c0: s0 > a ? 1 : 0, c1: 1 }); s0 = j2; sc = sn2; } }
            exact[pi2][sc].rules.push({ q: q2, a: s0, b: b, c0: s0 > a ? 1 : 0, c1: 0 });
          } else if (flat) exact[pi2][0].rules.push({ q: q2, a: a, b: b, c0: 0, c1: 0 });
          else { md = (a + b - 1) >> 1; exact[pi2][secOf(xy[md * 2] / 16 - 0.04 * XH)].cons.push({ q: q2, a: a, b: b, c0: 0, c1: 0 }); }
          continue;
        }
        /* a line of the drawing as long as the word is not part of the body */
        if (!gd && hi - lo > 2.6 * lw) { fin[pi2].push({ q: q2, a: a, b: b, c0: 0, c1: 0 }); continue; }
        raw[pi2].push(q2); LB[pi2] += L;
      }
      /* The lines of the letters themselves. A line that follows an edge is drawn in one go with the point on it: the
         outline of each letter, loop by loop. A second line a hair off one already drawn, and a straight stroke that
         blocked the same edge in, are laid as the point passes them. In a pass with no drawn outline (the first sketch,
         in another pencil) the straight strokes that block the letters in are the lines that are traced. */
      var EDGE = [], VE = PACE.edge || 84, LNI = pk.tools.indexOf(LN);
      for (pi2 = 0; pi2 < nP; pi2++) (function (ps) {
        var per = [], sp = [], keep = [], rest = [], G = {}, CELL = 0.18 * XH, R1 = 0.09 * XH, R2 = 0.17 * XH, has1 = false, hit = { si: 0, dx: 0, dy: 0 }, i2;
        for (i2 = 0; i2 < nS; i2++) per.push([]);
        EDGE.push(per);
        if (o.edges === false) return;
        /* the outline is what was drawn along an edge with the pencil kept for outlines: not the grain of a board or the courses of a wall */
        function own(q) { return has1 ? TAG[q] === 1 && pk.tool[q] === LNI : TAG[q] === 2; }
        raw[ps].forEach(function (q) { if (TAG[q] === 1 && pk.tool[q] === LNI && len[q] >= 0.1 * XH && off[q + 1] - off[q] > 2) has1 = true; });
        function index(si, q) {
          var a2 = off[q], b2 = off[q + 1], z, z0, z1, dx, dy, d, k3, arr;
          for (z = a2; z < b2; z += 2) {
            z0 = Math.max(a2, z - 2); z1 = Math.min(b2 - 1, z + 2); dx = xy[z1 * 2] - xy[z0 * 2]; dy = xy[z1 * 2 + 1] - xy[z0 * 2 + 1]; d = Math.hypot(dx, dy) || 1;
            k3 = Math.floor(xy[z * 2] / 16 / CELL) + ',' + Math.floor(xy[z * 2 + 1] / 16 / CELL); arr = G[k3] || (G[k3] = []);
            arr.push(xy[z * 2] / 16, xy[z * 2 + 1] / 16, si, dx / d, dy / d);
          }
        }
        function near(z, R) {
          var x = xy[z * 2] / 16, y = xy[z * 2 + 1] / 16, cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), bd = R * R, found = false, ix, iy, arr, e, dx, dy, d2;
          for (iy = cy - 1; iy <= cy + 1; iy++) for (ix = cx - 1; ix <= cx + 1; ix++) {
            arr = G[ix + ',' + iy]; if (!arr) continue;
            for (e = 0; e < arr.length; e += 5) { dx = arr[e] - x; dy = arr[e + 1] - y; d2 = dx * dx + dy * dy; if (d2 < bd) { bd = d2; hit.si = arr[e + 2]; hit.dx = arr[e + 3]; hit.dy = arr[e + 4]; found = true; } }
          }
          return found;
        }
        function dir(q) { var a2 = off[q], b2 = off[q + 1] - 1, dx = xy[b2 * 2] - xy[a2 * 2], dy = xy[b2 * 2 + 1] - xy[a2 * 2 + 1], d = Math.hypot(dx, dy) || 1; return [dx / d, dy / d]; }
        /* first the lines that are traced */
        raw[ps].forEach(function (q) {
          var a2 = off[q], b2 = off[q + 1], md = (a2 + b2 - 1) >> 1, u2, s1, sM, s3, dm;
          if (!own(q) || len[q] < 0.1 * XH || b2 - a2 < 3) { rest.push(q); return; }
          u2 = dir(q);
          s1 = near(a2, R1) ? hit.si : -1; sM = near(md, R1) ? hit.si : -1; dm = sM >= 0 ? Math.abs(u2[0] * hit.dx + u2[1] * hit.dy) : 0; s3 = near(b2 - 1, R1) ? hit.si : -1;
          if (s1 >= 0 && sM >= 0 && s3 >= 0 && dm > 0.8) { sp[Math.max(s1, sM, s3)].att.push(q); return; }
          sp.push({ q: q, att: [] }); index(sp.length - 1, q);
        });
        /* then what is laid as the point passes */
        rest.forEach(function (q) {
          var a2 = off[q], b2 = off[q + 1], md = (a2 + b2 - 1) >> 1, u2, s1, sM, s3;
          if (!has1 || TAG[q] !== 2 || !sp.length || b2 - a2 < 3) { keep.push(q); return; }
          u2 = dir(q);
          if (!near(md, R2) || Math.abs(u2[0] * hit.dx + u2[1] * hit.dy) < 0.75) { keep.push(q); return; }
          sM = hit.si; s1 = near(a2, R2) ? hit.si : -1; s3 = near(b2 - 1, R2) ? hit.si : -1;
          sp[Math.max(s1, sM, s3)].att.push(q);
        });
        if (!sp.length) return;
        sp.forEach(function (e) { var q = e.q, md = (off[q] + off[q + 1] - 1) >> 1; LB[ps] -= len[q]; e.att.forEach(function (q3) { LB[ps] -= len[q3]; }); per[secOf(xy[md * 2] / 16 - 0.04 * XH)].push(e); });
        raw[ps] = keep;
      })(pi2);
      /* the body of each pass: cut into pieces, and the path of the hand over them */
      var BD = [], ZZ = [], DSs = [], VSs = [], HT = [], SLANT = PACE.slant == null ? 2.18 : PACE.slant;
      for (pi2 = 0; pi2 < nP; pi2++) (function (ps) {
        /* a loose first sketch is gone over faster and in wider strokes than close shading */
        var thin = LB[ps] / Math.max(1, (wx1 - wx0) * XH) < 0.36, DS = (thin ? 0.4 : o.ds || 0.32) * XH, body = [], nP2, per, acc, made, cut, i2, it, nB, mx, my, ex, ey, e2, ne, Z = null, pass, far, tot2, moved;
        DSs.push(DS); VSs.push(thin ? VS * 1.7 : VS);
        raw[ps].forEach(function (q) {
          var a2 = off[q], b2 = off[q + 1], L2 = len[q], j3, s1;
          /* a line is cut shorter than a mark of the shading, so it grows close behind the point */
          cut = DS * (ph[phOf[q]].role === 'fill' ? 1.15 : 0.72);
          if (L2 <= cut || b2 - a2 < 3) { body.push({ q: q, a: a2, b: b2, c0: 0, c1: 0 }); return; }
          nP2 = Math.ceil(L2 / cut); per = L2 / nP2; acc = 0; s1 = a2; made = 0;
          for (j3 = a2 + 1; j3 < b2; j3++) {
            acc += Math.hypot(xy[j3 * 2] - xy[j3 * 2 - 2], xy[j3 * 2 + 1] - xy[j3 * 2 - 1]) / 16;
            if (acc >= per * (made + 1) - 0.01 && j3 < b2 - 1 && made < nP2 - 1) { body.push({ q: q, a: s1, b: j3 + 1, c0: s1 > a2 ? 1 : 0, c1: 1 }); s1 = j3; made++; }
          }
          body.push({ q: q, a: s1, b: b2, c0: s1 > a2 ? 1 : 0, c1: 0 });
        });
        /* The hand goes as far up and down as the letters do. A line of the drawing that lies clear of them, a string let
           down from a letter or an ornament under the word, is left for the end and drawn then in one go. */
        for (pass = 0; pass < 2; pass++) {
          nB = body.length; mx = new Float32Array(nB); my = new Float32Array(nB); ne = 0; e2 = 0;
          for (i2 = 0; i2 < nB; i2++) if (ph[phOf[body[i2].q]].role !== 'guide') ne += body[i2].b - body[i2].a;
          ex = new Float32Array(ne); ey = new Float32Array(ne);
          for (i2 = 0; i2 < nB; i2++) { it = body[i2]; md = (it.a + it.b - 1) >> 1; mx[i2] = xy[md * 2] / 16; my[i2] = xy[md * 2 + 1] / 16; if (ph[phOf[it.q]].role !== 'guide') for (j2 = it.a; j2 < it.b; j2++) { ex[e2] = xy[j2 * 2] / 16; ey[e2] = xy[j2 * 2 + 1] / 16; e2++; } }
          Z = PL.zigzag(nB, mx, my, { ds: DS, ang: ANG, y0: m.base, ex: ex, ey: ey, ne: ne, core: 0.96, vmin: DS * 0.7, tmin: XH * 0.42 });
          if (pass) break;
          far = new Uint16Array(N); tot2 = new Uint16Array(N); moved = 0;
          for (i2 = 0; i2 < nB; i2++) { tot2[body[i2].q]++; if (Z.out[i2] > 0.25 * XH) far[body[i2].q]++; }
          body = body.filter(function (b2) { return !(far[b2.q] * 2 > tot2[b2.q] && ph[phOf[b2.q]].role !== 'guide'); });
          raw[ps].forEach(function (q) { if (far[q] * 2 > tot2[q] && ph[phOf[q]].role !== 'guide') { fin[ps].push({ q: q, a: off[q], b: off[q + 1], c0: 0, c1: 0 }); moved++; } });
          if (!moved) break;
          fin[ps].sort(function (f1, f2) { return f1.q - f2.q; });
        }
        BD.push(body); ZZ.push(Z);
        if (PACE.zig) { HT.push(null); return; }
        /* The body is hatched in lanes (see hatch). The lanes lie the way the lines of the hatching run, so first: which ways
           they run. Up to three, each with a fair share of the ink. */
        var kept = [], lastq = -1, HB = 36, hist = new Float32Array(HB), sm = new Float32Array(HB), dirs = [], totL = 0, nb = [], g, bj, z, mass, C2, S2, an, th, dx, dy, d, bd, WR = (PACE.wr || 0.3) * XH, CUT = (PACE.cut || 0.7) * WR * 16, cx, sy, s1, l0, lt, j3, a2, b2, sec = [], vxy, voff;
        body.forEach(function (b3) { if (b3.q !== lastq) { kept.push(b3.q); lastq = b3.q; } });
        for (i2 = 0; i2 < kept.length; i2++) {
          a2 = off[kept[i2]]; b2 = off[kept[i2] + 1] - 1; dx = xy[b2 * 2] - xy[a2 * 2]; dy = xy[b2 * 2 + 1] - xy[a2 * 2 + 1];
          if (Math.hypot(dx, dy) < 24) continue;   /* a dot runs no way */
          an = Math.atan2(dy, dx); if (an < 0) an += Math.PI; if (an >= Math.PI) an -= Math.PI;
          hist[Math.min(HB - 1, Math.floor(an / Math.PI * HB))] += len[kept[i2]]; totL += len[kept[i2]];
        }
        for (g = 0; g < 3; g++) {
          for (j2 = 0; j2 < HB; j2++) sm[j2] = hist[(j2 + HB - 2) % HB] + 2 * hist[(j2 + HB - 1) % HB] + 3 * hist[j2] + 2 * hist[(j2 + 1) % HB] + hist[(j2 + 2) % HB];
          bj = 0; for (j2 = 1; j2 < HB; j2++) if (sm[j2] > sm[bj]) bj = j2;
          mass = C2 = S2 = 0;
          for (j2 = -3; j2 <= 3; j2++) { z = (bj + j2 + HB) % HB; mass += hist[z]; an = (bj + j2 + 0.5) / HB * Math.PI * 2; C2 += hist[z] * Math.cos(an); S2 += hist[z] * Math.sin(an); }
          if (!(mass > 0) || (g && mass < (PACE.dmin || 0.08) * totL)) break;
          th = Math.atan2(S2, C2) / 2; if (th < 0) th += Math.PI; dirs.push(th);
          for (j2 = -6; j2 <= 6; j2++) hist[(bj + j2 + HB) % HB] = 0;
        }
        if (!dirs.length) dirs.push(Math.PI - ANG);
        /* The word is gone over once, in strokes that all run one way, as a hand keeps to one slant when it hatches. Of the
           ways the lines run, the strokes take the one nearest the slant of a right hand, up to the right: those lines are
           seen to be drawn, and the lines that cross them are laid with them. */
        bd = 9; bj = 0;
        for (g = 0; g < dirs.length; g++) { d = Math.abs(dirs[g] - SLANT); if (d > Math.PI / 2) d = Math.PI - d; if (d < bd) { bd = d; bj = g; } }
        th = dirs[bj];
        /* a line is cut where it has strayed most of a lane's width across the lanes, so that each piece lies in one lane; a line
           that runs along the lanes is left whole */
        cx = Math.cos(th); sy = Math.sin(th);
        for (i2 = 0; i2 < kept.length; i2++) {
          q2 = kept[i2]; a2 = off[q2]; b2 = off[q2 + 1];
          if (b2 - a2 < 3) { nb.push({ q: q2, a: a2, b: b2, c0: 0, c1: 0 }); continue; }
          s1 = a2; l0 = xy[a2 * 2 + 1] * cx - xy[a2 * 2] * sy;
          for (j3 = a2 + 1; j3 < b2 - 1; j3++) {
            lt = xy[j3 * 2 + 1] * cx - xy[j3 * 2] * sy;
            if (Math.abs(lt - l0) > CUT) { nb.push({ q: q2, a: s1, b: j3 + 1, c0: s1 > a2 ? 1 : 0, c1: 1 }); s1 = j3; l0 = lt; }
          }
          nb.push({ q: q2, a: s1, b: b2, c0: s1 > a2 ? 1 : 0, c1: 0 });
        }
        vxy = new Int16Array(nb.length * 4); voff = new Uint32Array(nb.length + 1);
        for (i2 = 0; i2 < nS; i2++) sec.push([]);
        for (i2 = 0; i2 < nb.length; i2++) {
          it = nb[i2]; md = (it.a + it.b - 1) >> 1; voff[i2] = i2 * 2;
          vxy[i2 * 4] = xy[it.a * 2]; vxy[i2 * 4 + 1] = xy[it.a * 2 + 1]; vxy[i2 * 4 + 2] = xy[(it.b - 1) * 2]; vxy[i2 * 4 + 3] = xy[(it.b - 1) * 2 + 1];
          sec[secOf(xy[md * 2] / 16 - 0.04 * XH)].push(i2);
        }
        voff[nb.length] = nb.length * 2;
        BD[ps] = nb;
        HT.push({ view: { off: voff, xy: vxy }, sec: sec, th: th, wr: WR, u: XH / 120, v: (PACE.ln || VS * 1.15) * (thin ? (PACE.thin || 1.7) : 1) });
      })(pi2);
      var N2 = 0, np = 0;
      function count(it2) { N2++; np += it2.b - it2.a; }
      for (pi2 = 0; pi2 < nP; pi2++) { BD[pi2].forEach(count); fin[pi2].forEach(count); exact[pi2].forEach(function (e) { e.rules.forEach(count); e.cons.forEach(count); }); EDGE[pi2].forEach(function (es) { es.forEach(function (e) { count({ a: off[e.q], b: off[e.q + 1] }); e.att.forEach(function (q3) { count({ a: off[q3], b: off[q3 + 1] }); }); }); }); }
      var off2 = new Uint32Array(N2 + 1), xy2 = new Int16Array(np * 2), pr2 = new Uint8Array(np), tool2 = new Uint8Array(N2), layer2 = new Uint8Array(N2), role2 = new Uint8Array(N2), kk = 0, n2 = 0, parts = [], cur = null, clock = 0, secs = null;
      /* when the pencil comes into a section and when it has done with it, in ms from the start of the pass */
      function seen(s, t0, t1) { var e = secs[s]; if (e.t0 < 0 || t0 < e.t0) e.t0 = t0; if (t1 > e.t1) e.t1 = t1; }
      function put(it2, rev, cut0, cut1) {
        var a2 = it2.a, b2 = it2.b, z, f0 = kk;
        off2[n2] = kk;
        if (rev) for (z = b2 - 1; z >= a2; z--) { xy2[kk * 2] = xy[z * 2]; xy2[kk * 2 + 1] = xy[z * 2 + 1]; pr2[kk] = pr[z]; kk++; }
        else for (z = a2; z < b2; z++) { xy2[kk * 2] = xy[z * 2]; xy2[kk * 2 + 1] = xy[z * 2 + 1]; pr2[kk] = pr[z]; kk++; }
        /* where a line was cut the pencil eases off, so the two pieces meet as two strokes do and leave no knot */
        if (cut0) pr2[f0] = Math.max(1, Math.round(pr2[f0] * 0.62)); if (cut1) pr2[kk - 1] = Math.max(1, Math.round(pr2[kk - 1] * 0.62));
        tool2[n2] = pk.tool[it2.q]; layer2[n2] = pk.layer[it2.q]; role2[n2] = ROLE[ph[phOf[it2.q]].role] || 0; n2++;
      }
      function xMax(it2) { var z, v = -1e9; for (z = it2.a; z < it2.b; z++) if (xy[z * 2] > v) v = xy[z * 2]; return v / 16; }
      /* lines drawn each in one go, one after another, each from the end the point is nearer: the first is the one highest on the sheet */
      function lines(list, V, swing, band, ps, sec, role) {
        if (!list.length) return;
        var left = list.slice(), n0 = n2, ink = 0, air = 0, x1 = -1e9, bi, br, bd, i2, it, ax, ay, bx, by, dA, dB, d, sh;
        while (left.length) {
          bi = 0; br = false; bd = 1e18;
          for (i2 = 0; i2 < left.length; i2++) {
            it = left[i2]; ax = xy[it.a * 2] / 16; ay = xy[it.a * 2 + 1] / 16; bx = xy[(it.b - 1) * 2] / 16; by = xy[(it.b - 1) * 2 + 1] / 16;
            if (cur) { dA = Math.hypot(ax - cur.x, ay - cur.y); dB = Math.hypot(bx - cur.x, by - cur.y); } else { dA = ay * 3 + ax; dB = by * 3 + bx; }
            d = dA <= dB ? dA : dB; if (d < bd) { bd = d; bi = i2; br = dB < dA; }
          }
          it = left.splice(bi, 1)[0];
          if (cur) air += PL.hopMs(bd / XH);
          put(it, br, br ? it.c1 : it.c0, br ? it.c0 : it.c1);
          for (i2 = it.a + 1; i2 < it.b; i2++) ink += Math.hypot(xy[i2 * 2] - xy[i2 * 2 - 2], xy[i2 * 2 + 1] - xy[i2 * 2 - 1]) / 16;
          d = xMax(it); if (d > x1) x1 = d;
          cur = { x: xy2[kk * 2 - 2] / 16, y: xy2[kk * 2 - 1] / 16 };
        }
        sh = air + ink / XH / V * 1000; if (band < 2) seen(sec, clock, clock + sh); clock += sh;
        parts.push({ a: n0, b: n2, role: role, kind: role === 'guide' ? 'guide' : null, shade: false, band: band, share: sh, exact: 1, swing: swing, pass: ps, sec: sec, x1: x1 });
      }
      /* The outline of a section. Its lines lie in runs, one starting where the last stopped, as the outline of a letter was
         drawn; each run is traced in one go and the nearest run is taken next. What was set aside to be laid in passing
         (skip) takes no time and the point does not go to it. */
      function edge(list, V, ps, sec) {
        if (!list.length) return;
        var runs = [], n0 = n2, ink = 0, air = 0, x1 = -1e9, skip = [], r2 = null, i2, j3, e, q, a2, b2, sx, sy, bi, bd, d, sh;
        for (i2 = 0; i2 < list.length; i2++) {
          e = list[i2]; q = e.q; a2 = off[q]; b2 = off[q + 1] - 1; sx = xy[a2 * 2] / 16; sy = xy[a2 * 2 + 1] / 16;
          if (r2 && Math.hypot(sx - r2.ex, sy - r2.ey) < 0.14 * XH) r2.es.push(e); else { r2 = { es: [e], x: sx, y: sy, ex: 0, ey: 0 }; runs.push(r2); }
          r2.ex = xy[b2 * 2] / 16; r2.ey = xy[b2 * 2 + 1] / 16;
        }
        while (runs.length) {
          bi = 0; bd = 1e18;
          for (i2 = 0; i2 < runs.length; i2++) { r2 = runs[i2]; d = cur ? Math.hypot(r2.x - cur.x, r2.y - cur.y) : r2.y * 3 + r2.x; if (d < bd) { bd = d; bi = i2; } }
          r2 = runs.splice(bi, 1)[0];
          for (i2 = 0; i2 < r2.es.length; i2++) {
            e = r2.es[i2]; q = e.q; a2 = off[q]; b2 = off[q + 1];
            if (cur) air += PL.hopMs(Math.hypot(xy[a2 * 2] / 16 - cur.x, xy[a2 * 2 + 1] / 16 - cur.y) / XH, 1);
            put({ q: q, a: a2, b: b2 }, false, 0, 0); skip.push(0); ink += len[q];
            cur = { x: xy[(b2 - 1) * 2] / 16, y: xy[(b2 - 1) * 2 + 1] / 16 };
            for (j3 = 0; j3 < e.att.length; j3++) { put({ q: e.att[j3], a: off[e.att[j3]], b: off[e.att[j3] + 1] }, false, 0, 0); skip.push(1); }
            d = xMax({ a: a2, b: b2 }); if (d > x1) x1 = d;
          }
        }
        sh = air + ink / XH / V * 1000; seen(sec, clock, clock + sh); clock += sh;
        parts.push({ a: n0, b: n2, role: 'line', kind: null, shade: false, band: 3, share: sh, exact: 1, swing: 0, pass: ps, sec: sec, x1: x1, skip: new Uint8Array(skip), quick: 1 });
      }
      /* the strokes up and down over sections [sa, sb) of a pass, and the pieces laid as the point passes them */
      function sweep(ps, la, lb, sa, order, lg, sLeg) {
        var Z = ZZ[ps], body = BD[ps], P8 = Z.path, zt = Z.t, Ta = P8[la * 8], Tb = P8[(lb - 1) * 8 + 4], dT = Tb - Ta || 1e-6, sw = dT * Z.time / XH / VSs[ps] * 1000, hop = cur ? Math.hypot(P8[la * 8 + 1] - cur.x, P8[la * 8 + 2] - cur.y) : 0, cm = cur ? PL.hopMs(hop / XH) : 0, tau = cm / (cm + sw), n0 = n2, x1 = -1e9, tm = [], path = [], i2, it, d, l2;
        if (cur) path.push(0, cur.x, cur.y, 0);
        for (l2 = la; l2 < lb; l2++) { path.push(tau + (1 - tau) * (P8[l2 * 8] - Ta) / dT, P8[l2 * 8 + 1], P8[l2 * 8 + 2], 1, tau + (1 - tau) * (P8[l2 * 8 + 4] - Ta) / dT, P8[l2 * 8 + 5], P8[l2 * 8 + 6], l2 < lb - 1 ? P8[l2 * 8 + 7] : 1); }
        for (i2 = 0; i2 < order.length; i2++) {
          if (lg[order[i2]] < la || lg[order[i2]] >= lb) continue;
          it = body[order[i2]]; put(it, false, it.c0, it.c1); d = (zt[order[i2]] - Ta) / dT; tm.push(tau + (1 - tau) * (d < 0 ? 0 : d > 1 ? 1 : d));
          d = xMax(it); if (d > x1) x1 = d;
        }
        if (n2 === n0) return;
        tm[tm.length - 1] = 1;
        for (l2 = la; l2 < lb; l2++) seen(sLeg[l2], clock + cm + sw * (P8[l2 * 8] - Ta) / dT, clock + cm + sw * (P8[l2 * 8 + 4] - Ta) / dT);
        clock += cm + sw;
        cur = { x: P8[(lb - 1) * 8 + 5], y: P8[(lb - 1) * 8 + 6] };
        parts.push({ a: n0, b: n2, role: 'fill', kind: null, shade: true, band: 1, share: cm + sw, tm: new Float32Array(tm), path: new Float32Array(path), legs: lb - la, pass: ps, sec: sa, x1: x1 });
      }
      /* The body of a section, hatched as a hand hatches: the point runs along the lines of the hatching, a few of them at a
         time, up one lane and down the next, and each line grows as the point passes along it. The lines that cross them
         were cut to the lanes and are laid lane by lane with the rest. */
      function hatch(ps, s) {
        var H = HT[ps], body = BD[ps], list = H.sec[s], n = list.length;
        if (!n) return;
        var n0 = n2, x1 = -1e9, ord = new Int32Array(n), rv = new Uint8Array(n), i2, c, d, it, L, sw, path, t0, t1;
        var S = { wr: H.wr, u: H.u, gap: (PACE.gap || 0.2) * XH, ez: PACE.ez == null ? 0.6 : PACE.ez, zn: PACE.zn || 15, hc: PACE.hc == null ? 4 : PACE.hc, hk: PACE.hk || 0.3, dwell: PACE.dwell == null ? 2 : PACE.dwell, jit: PACE.jit, path: [], ta: [], tb: [], len: 0, at: cur ? [cur.x, cur.y] : null, runs: 0, along: 0, th: H.th };
        PL.lanes(H.view, list, ord, rv, 0, S);
        L = S.len || 1; sw = L / XH / H.v * 1000; path = cur ? [0, cur.x, cur.y, 0] : []; t0 = new Float32Array(n); t1 = new Float32Array(n);
        for (i2 = 0; i2 < S.path.length; i2 += 4) path.push(S.path[i2] / L, S.path[i2 + 1], S.path[i2 + 2], S.path[i2 + 3]);
        for (c = 0; c < n; c++) {
          it = body[ord[c]]; put(it, !!rv[c], rv[c] ? it.c1 : it.c0, rv[c] ? it.c0 : it.c1);
          t0[c] = Math.min(1, S.ta[c] / L); t1[c] = Math.min(1, Math.max(S.ta[c], S.tb[c]) / L);
          d = xMax(it); if (d > x1) x1 = d;
        }
        seen(s, clock, clock + sw); clock += sw;
        cur = { x: S.at[0], y: S.at[1] };
        parts.push({ a: n0, b: n2, role: 'fill', kind: null, shade: true, band: 1, share: sw, t0: t0, t1: t1, path: new Float32Array(path), runs: S.runs, way: L, pass: ps, sec: s, x1: x1 });
      }
      /* whether any of sections [s0, s1] of a pass has lines that are drawn each in one go */
      function lined(ps, s0, s1) { var s2; for (s2 = s0; s2 <= s1 && s2 < nS; s2++) if (exact[ps][s2].rules.length || exact[ps][s2].cons.length || EDGE[ps][s2].length) return true; return false; }
      passes = [];
      for (pi2 = 0; pi2 < nP; pi2++) (function (ps) {
        var Z = ZZ[ps], body = BD[ps], nB = HT[ps] ? 0 : body.length, P8 = Z.path, nLg = P8.length >> 3, zt = Z.t, order = new Uint32Array(nB), lg = new Uint16Array(nB), sLeg = new Uint8Array(nLg), p0 = parts.length, i2, lo2, hi2, mid, l2, s, la, e;
        for (i2 = 0; i2 < nB; i2++) order[i2] = i2;
        Array.prototype.sort.call(order, function (p1, p2) { return zt[p1] - zt[p2] || p1 - p2; });
        /* which stroke of the hand lays each piece, and which section each stroke of the hand belongs to */
        for (i2 = 0; i2 < nB; i2++) { lo2 = 0; hi2 = nLg - 1; while (lo2 < hi2) { mid = (lo2 + hi2 + 1) >> 1; if (P8[mid * 8] <= zt[i2]) lo2 = mid; else hi2 = mid - 1; } lg[i2] = lo2; }
        for (l2 = 0; l2 < nLg; l2++) sLeg[l2] = secOf(P8[l2 * 8 + 1] - (m.base - P8[l2 * 8 + 2]) * CT + DSs[ps] / 2 + 0.5 * XH * CT);
        cur = null; l2 = 0; clock = 0; secs = [];
        for (s = 0; s < nS; s++) secs.push({ t0: -1, t1: -1 });
        for (s = 0; s < nS; s++) {
          e = exact[ps][s];
          lines(e.rules, VR, 0.7, 0, ps, s, 'guide'); lines(e.cons, VC, 0.5, 0, ps, s, 'guide'); edge(EDGE[ps][s], VE, ps, s);
          if (HT[ps]) { hatch(ps, s); continue; }
          /* the strokes of the hand as far as the next section that has lines to be drawn first */
          la = l2; while (l2 < nLg && (sLeg[l2] <= s || !lined(ps, s + 1, sLeg[l2]))) l2++;
          if (l2 > la) sweep(ps, la, l2, s, order, lg, sLeg);
        }
        if (!HT[ps] && l2 < nLg) sweep(ps, l2, nLg, nS - 1, order, lg, sLeg);
        lines(fin[ps], VF, 0.3, 2, ps, nS - 1, 'line');
        for (s = 0; s < nS; s++) { if (secs[s].t0 < 0) secs[s].t0 = s ? secs[s - 1].t1 : 0; if (secs[s].t1 < secs[s].t0) secs[s].t1 = secs[s].t0; }
        passes.push({ a: p0, b: parts.length, ms: clock, secs: secs });
        msAll += clock;
      })(pi2);
      off2[N2] = kk;
      secX = []; for (k2 = 0; k2 <= nS; k2++) secX.push(k2 === 0 ? wx0 : k2 === nS ? wx1 : XB[k2]);
      ph = parts;
      pk.off = off2; pk.xy = xy2; pk.pr = pr2; pk.tool = tool2; pk.layer = layer2; pk.role = role2; pk.n = N2; pk.np = kk;
    })();
    return { text: text, style: style, w: w, h: h, base: m.base, xh: XH, strokes: pk.n, ph: ph, passes: passes, ms: msAll, secX: secX, pack: { tools: pk.tools, n: pk.n, np: pk.np, off: pk.off, xy: pk.xy, pr: pk.pr, tool: pk.tool, layer: pk.layer, role: pk.role || null } };
  }

  /* the faces the title cycles through: a typeface and what the letters are made of */
  var SANS = ', "Arial Black", "Helvetica Neue", Arial, sans-serif', SERIF = ', Georgia, "Times New Roman", serif';
  var FACES = [
    { id: 'title', family: '"Libre Franklin"' + SANS, weight: 900, style: 'block' },
    { id: 'grotesque', family: '"Libre Franklin"' + SANS, weight: 900, style: 'hatch' },
    { id: 'solid', family: '"Libre Franklin"' + SANS, weight: 800, style: 'solid' },
    { id: 'shaded', family: '"Abril Fatface"' + SERIF, weight: 400, style: 'shaded' },
    { id: 'carved', family: '"Cinzel"' + SERIF, weight: 900, style: 'carved', caps: true },
    { id: 'gothic', family: '"UnifrakturCook"' + SERIF, weight: 700, style: 'gothic' },
    { id: 'topo', family: '"Bowlby One"' + SANS, weight: 400, style: 'topo' },
    { id: 'ticks', family: '"Titan One"' + SANS, weight: 400, style: 'ticks' },
    { id: 'draft', family: '"Libre Franklin"' + SANS, weight: 800, style: 'draft' },
    { id: 'shade', family: '"Rubik"' + SANS, weight: 900, style: 'shade' },
    { id: 'balloon', family: '"Fredoka"' + SANS, weight: 700, style: 'balloon' },
    { id: 'wood', family: '"Ultra"' + SERIF, weight: 400, style: 'wood' },
    { id: 'circus', family: '"Sancreek"' + SERIF, weight: 400, style: 'circus' },
    { id: 'deco', family: '"Limelight"' + SERIF, weight: 400, style: 'deco' },
    { id: 'brick', family: '"Archivo Black"' + SANS, weight: 400, style: 'brick' }
  ];
  function buffers(W) { var p = W.pack, l = [p.off.buffer, p.xy.buffer, p.pr.buffer, p.tool.buffer, p.layer.buffer]; if (p.role) l.push(p.role.buffer); W.ph.forEach(function (h) { if (h.tm) l.push(h.tm.buffer); if (h.t0) l.push(h.t0.buffer, h.t1.buffer); if (h.path) l.push(h.path.buffer); if (h.skip) l.push(h.skip.buffer); }); return l; }
  G.LETTERS = { read: read, plan: plan, ready: ready, FACES: FACES, buffers: buffers, edt: edt };
})(typeof self !== 'undefined' ? self : typeof globalThis !== 'undefined' ? globalThis : this);
/* hand.js
   Calligraphy. A hand is its letters as the strokes of a pen, in the order and the direction they are written, set on
   lines so many widths of the nib apart. A broad nib held at one angle writes them: a stroke is as wide as the nib
   where the pen moves across its edge and a hairline where it moves along it, so thick and thin fall where they do in
   real writing and no outline is ever drawn. Two pencils taped together write the same strokes as two lines, and one
   pencil writes the path of the pen alone.
   Needs pencil.js. Exposes HAND on the global object. */
(function (G) {
  'use strict';
  var P = G.PENCIL, RAD = Math.PI / 180;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

  /* ---------- lines through nodes ----------
     A stroke is written down as the places the pen passes and the way it is heading at each: [x, y, heading in degrees,
     pull in, pull out, 's' for a serif]. Units are widths of the nib, y up from the baseline, letters upright: the slant
     is put on afterwards. '|' between two nodes is a corner, where the pen stops and sets off another way.
     Between two nodes the line is one curve that leaves the first along its heading and comes into the second along
     its own. Its handles reach a set share of the way to where the two headings cross, which makes a quarter turn a
     quarter of an ellipse and a slight bend a slight bend. */
  function rho(th) { th = Math.abs(th); return th < 0.03 ? 2 / 3 : (4 / 3) * Math.tan(th / 4) / Math.tan(th / 2); }
  /* a stroke written with the pen turned to another angle than the hand's own (degrees): put on last, after cat */
  function held(deg, def) { def.pa = deg; return def; }
  function cat() { var out = [], i, j, a; for (i = 0; i < arguments.length; i++) { a = arguments[i]; if (a === '|' || typeof a[0] === 'number') out.push(a); else for (j = 0; j < a.length; j++) out.push(a[j]); } return out; }
  function curveTo(a, b, step, X, Y, F) {
    var a0 = a[2] * RAD, a1 = b[2] * RAD, d0x = Math.cos(a0), d0y = Math.sin(a0), d1x = Math.cos(a1), d1y = Math.sin(a1), dx = b[0] - a[0], dy = b[1] - a[1], ch = Math.hypot(dx, dy), det = d0x * d1y - d1x * d0y, h0 = ch / 3, h1 = ch / 3, s, u, r, n, i, t, m, f = a[5] === 's' && b[5] === 's' ? 1 : 0;
    if (ch < 1e-6) return;
    if (Math.abs(det) > 0.06) { s = (dx * d1y - d1x * dy) / det; u = (d0x * dy - dx * d0y) / det; if (s > 0 && u > 0) { r = rho(Math.acos(clamp(d0x * d1x + d0y * d1y, -1, 1))); h0 = Math.min(s * r, ch * 0.95); h1 = Math.min(u * r, ch * 0.95); } }
    h0 *= a[4] == null ? 1 : a[4]; h1 *= b[3] == null ? 1 : b[3];
    var x1 = a[0] + d0x * h0, y1 = a[1] + d0y * h0, x2 = b[0] - d1x * h1, y2 = b[1] - d1y * h1;
    n = Math.max(6, Math.ceil((ch + h0 + h1) / step));
    for (i = X.length ? 1 : 0; i <= n; i++) { t = i / n; m = 1 - t; X.push(m * m * m * a[0] + 3 * m * m * t * x1 + 3 * m * t * t * x2 + t * t * t * b[0]); Y.push(m * m * m * a[1] + 3 * m * m * t * y1 + 3 * m * t * t * y2 + t * t * t * b[1]); F.push(f); }
  }
  /* one stroke as written down → { x, y, f: 1 where it is serif, c: where its corners are } */
  function trace(def, step) {
    var X = [], Y = [], F = [], C = [], run = [], i, j, nd, pv, nx;
    function flush() {
      if (run.length < 2) { run = []; return; }
      for (j = 0; j < run.length; j++) if (run[j][2] == null) { pv = run[Math.max(0, j - 1)]; nx = run[Math.min(run.length - 1, j + 1)]; run[j] = run[j].slice(); run[j][2] = Math.atan2(nx[1] - pv[1], nx[0] - pv[0]) / RAD; }
      if (X.length) C.push(X.length - 1);
      for (j = 0; j < run.length - 1; j++) curveTo(run[j], run[j + 1], step, X, Y, F);
      run = [];
    }
    for (i = 0; i < def.length; i++) { nd = def[i]; if (nd === '|') flush(); else run.push(nd); }
    flush();
    return { x: X, y: Y, f: F, c: C };
  }

  /* ---------- the hands ---------- */
  /* Italic, written with the nib at 45 degrees. Five widths of the nib between the baseline and the waistline, five more
     for the tall letters and five for the tails, the letters leaning a little to the right and about half as wide as
     they are high. Nearly every letter is one of a few strokes: a straight downstroke, the arch that springs from it
     (n), the same arch turned over (u), the bowl made from that (a), and the oval (o). */
  function italic(m) {
    var X = m.x, I = m.inset, B = I, T = X - I, AT = X + m.asc - I, DB = -m.desc + I, W = m.w, yb = m.branch, ba = m.lean, ax = 0.66, ar = 1.25, L = {};
    function ent(x, y) { return [[x - 0.88, y - 0.54, 45, 1, 1, 's'], [x - 0.4, y - 0.06, 45, 1, 1, 's'], [x, y - 0.36, -90]]; }
    function ext(x) { return [[x, B + 0.52, -90], [x + 0.78, B + 0.13, 45, 1, 1, 's'], [x + 1.2, B + 0.55, 45, 1, 1, 's']]; }
    function arch(x0, x1) { return ['|', [x0, yb, ba], [x0 + (x1 - x0) * ax, T, 0], [x1, T - ar, -90]]; }
    function cup(x0, x1) { return [[x0, B + ar, -90], [x0 + (x1 - x0) * (1 - ax), B, 0], [x1, X - yb, ba], '|', [x1, X - yb, 90]]; }
    function bowl(x0, x1) { return cat([[x1, T - 0.16, 172], [x0 + (x1 - x0) * 0.46, T, 180], [x0, T - 1.35, -90]], cup(x0, x1), [[x1, T, 90]]); }
    function tail(x) { return [[x, DB + 1.6, -90], [x - 1.2, DB, 180], [x - 1.95, DB + 0.09, 168]]; }
    function dot(x) { return [[x - 0.2, X + 1.95, -45], [x + 0.2, X + 1.55, -45]]; }
    var rx = W / 2, ry = (T - B) / 2, ph = Math.atan2(ry, -rx), ox = rx + rx * Math.cos(ph), oy = X / 2 + ry * Math.sin(ph), px = W - ox, py = X - oy;
    var Wm = W * 0.86, Ws = W * 0.78, Wv = W * 0.9;
    L.a = [cat(bowl(0, W), '|', [[W, T, -90]], ext(W))];
    L.b = [cat(ent(0, AT), [[0, B, -90]], '|', [[0, B, 90], [0, yb, 90]], arch(0, W), [[W, B + 1.35, -90], [W * 0.54, B, 180], [0, B + 0.16, 172]])];
    L.c = [[[W * 0.56, T, 180], [0, X / 2, -90], [W * 0.5, B, 0], [W * 0.93, B + 0.6, 48]], [[W * 0.56, T, 0], [W * 0.94, T - 0.48, -42]]];
    L.d = [bowl(0, W), cat(ent(W, AT), ext(W))];
    L.e = [[[W * 0.56, T, 180], [0, X / 2, -90], [W * 0.5, B, 0], [W * 0.93, B + 0.6, 48]], [[W * 0.56, T, 0], [W * 0.97, T - 1.02, -90], [0.14, 2.3, 212]]];
    L.f = [[[1.05, AT, 180], [0, AT - 1.15, -90], [0, B, -90]], [[1.05, AT, 0], [1.85, AT - 0.5, -42]], [[-0.95, T, 0], [1.3, T, 0]]];
    L.g = [bowl(0, W), cat([[W, T, -90]], tail(W))];
    L.h = [cat(ent(0, AT), [[0, B, -90]], '|', [[0, B, 90], [0, yb, 90]], arch(0, W), ext(W))];
    L.i = [cat(ent(0, T), ext(0)), dot(0)];
    L.j = [cat(ent(0, T), tail(0)), dot(0)];
    L.k = [cat(ent(0, AT), [[0, B, -90]]), [[0, yb + 0.2, ba], [W * 0.5, T - 0.05, 0], [W * 0.84, T - 0.95, -90], [0.3, 2.25, 200], '|', [0.3, 2.25, -50], [W * 0.86, B + 0.25, -48], [W * 1.08, B + 0.22, 30, 1, 1, 's']]];
    L.l = [cat(ent(0, AT), ext(0))];
    L.m = [cat(ent(0, T), [[0, B, -90]], '|', [[0, B, 90], [0, yb, 90]], arch(0, Wm), [[Wm, B, -90]], '|', [[Wm, B, 90], [Wm, yb, 90]], arch(Wm, Wm * 2), ext(Wm * 2))];
    L.n = [cat(ent(0, T), [[0, B, -90]], '|', [[0, B, 90], [0, yb, 90]], arch(0, W), ext(W))];
    L.o = [[[ox, oy, 225], [0, X / 2, -90], [rx, B, 0], [px, py, 45]], [[ox, oy, 45], [rx, T, 0], [W, X / 2, -90], [px, py, 225]]];
    L.p = [cat(ent(0, T), [[0, DB, -90]]), cat([[0, B + 0.3, 90], [0, yb, 90]], arch(0, W), [[W, B + 1.35, -90], [W * 0.54, B, 180], [0, B + 0.16, 172]])];
    L.q = [bowl(0, W), [[W, T, -90], [W, DB, -90]]];
    L.r = [cat(ent(0, T), [[0, B, -90]], '|', [[0, B, 90], [0, yb, 90]], '|', [[0, yb, ba], [W * 0.6, T - 0.03, 6], [W * 0.8, T - 0.22, -42]])];
    L.s = [[[Ws * 0.55, T, 180], [Ws * 0.08, T - 1.05, -90], [Ws * 0.5, X / 2 + 0.05, -42], [Ws * 0.93, B + 1.1, -90], [Ws * 0.45, B, 180], [Ws * 0.2, B + 0.12, 162]],
      [[0, B + 0.74, -62], [Ws * 0.2, B + 0.12, -24]], [[Ws * 0.55, T, 0], [Ws * 0.96, T - 0.6, -55]]];
    L.t = [[[0, X + 0.85, -90], [0, B + 0.56, -90], [0.86, B + 0.13, 45, 1, 1, 's'], [1.34, B + 0.61, 45, 1, 1, 's']], [[-0.95, T, 0], [1.3, T, 0]]];
    L.u = [cat(ent(0, T), cup(0, W), [[W, T, 90]], '|', [[W, T, -90]], ext(W))];
    L.v = [[[-0.78, T - 0.5, 45, 1, 1, 's'], [-0.34, T - 0.06, 45, 1, 1, 's'], [0.1, T - 0.42, -76], [Wv * 0.5, B, -76], '|', [Wv * 0.5, B, 74], [Wv * 0.98, T - 0.7, 80], [Wv, T, 92]]];
    L.w = [[[-0.78, T - 0.5, 45, 1, 1, 's'], [-0.34, T - 0.06, 45, 1, 1, 's'], [0.1, T - 0.42, -76], [Wv * 0.44, B, -76], '|', [Wv * 0.44, B, 75], [Wv * 0.86, T, 76], '|', [Wv * 0.86, T, -76], [Wv * 1.3, B, -76], '|', [Wv * 1.3, B, 74], [Wv * 1.72, T - 0.7, 80], [Wv * 1.74, T, 92]]];
    L.x = [[[-0.05, T, -61], [W * 0.95, B, -61]], [[W * 0.98, T, 241], [0.02, B, 241]]];
    L.y = [cat(ent(0, T), cup(0, W), [[W, T, 90]], '|', [[W, T, -90]], tail(W))];
    L.z = [[[0.05, T, 0], [W * 0.92, T, 0], '|', [W * 0.92, T, 241], [0, B, 241], '|', [0, B, 0], [W * 0.98, B, 0]]];
    L.stem = [cat(ent(0, T), ext(0))];
    /* the drill that finds the angle: up along the edge of the nib, the thinnest line it makes, and down along the slant */
    var zx = (T - B) * (1 - m.sl), zz = [[0, B, null]], q;
    for (q = 0; q < 3; q++) zz.push([zx * (q + 1), T, null], '|', [zx * (q + 1), T, null], [zx * (q + 1), B, null], '|', [zx * (q + 1), B, null]);
    zz.pop(); zz.pop();
    L.zig = [zz];
    /* The drills of handwriting practice, in the same strokes as the letters. They are made only when a lesson asks. */
    L.more = function () {
      var D = {}, a, pp, ov, rv, st, k2;
      function poly(pts) { var out = [pts[0]], i2; for (i2 = 1; i2 < pts.length; i2++) out.push(pts[i2], '|', pts[i2]); out.pop(); out.pop(); return out; }
      /* push and pull: straight lines down and up, each a little further along */
      pp = []; for (q = 0; q <= 34; q++) pp.push([q * 0.23, q % 2 ? B : T, null]); D.push = [poly(pp)];
      /* ovals one over the next: round to the left as o is written, and round to the right */
      ov = []; rv = []; for (q = 0; q <= 108; q++) { a = q * Math.PI / 6; ov.push([rx + 0.6 * q / 12 - rx * Math.sin(a), X / 2 + ry * Math.cos(a), null]); rv.push([rx + 0.6 * q / 12 + rx * Math.sin(a), X / 2 + ry * Math.cos(a), null]); }
      D.ovals = [ov]; D.rovals = [rv];
      /* arches without a lift, and cups without a lift */
      st = cat(ent(0, T), [[0, B, -90]]); for (q = 0; q < 4; q++) st = cat(st, '|', [[q * Wm, B, 90], [q * Wm, yb, 90]], arch(q * Wm, (q + 1) * Wm), q < 3 ? [[(q + 1) * Wm, B, -90]] : ext((q + 1) * Wm));
      D.arcade = [st];
      st = ent(0, T); for (q = 0; q < 4; q++) st = cat(st, cup(q * Wm, (q + 1) * Wm), [[(q + 1) * Wm, T, 90]], '|', [[(q + 1) * Wm, T, -90]]);
      D.garland = [cat(st, ext(4 * Wm))];
      /* downstrokes side by side: short ones, the same a set distance apart, and tall ones and long ones */
      D.downs = []; for (q = 0; q < 6; q++) D.downs.push([[q * 1.5, X - 0.2, -90], [q * 1.5, 0.2, -90]]);
      D.fence = []; for (q = 0; q < 8; q++) D.fence.push([[q * 1.62, X - 0.2, -90], [q * 1.62, 0.2, -90]]);
      D.talls = []; for (q = 0; q < 7; q++) { k2 = q % 2; D.talls.push([[q * 1.7, k2 ? X - 0.2 : X + m.asc - 0.2, -90], [q * 1.7, k2 ? -m.desc + 0.2 : 0.2, -90]]); }
      /* the movement of a join: down, then up on a slope to the top of the next downstroke */
      pp = []; for (q = 0; q <= 10; q++) pp.push([Math.floor(q / 2) * 2.05, q % 2 ? B : T, null]); D.saw = [poly(pp)];
      return D;
    };
    /* The letters as one pencil joins them. Each is its strokes, with where a join may come in and where one may go out.
       i, how a join comes in: 'top' to the top of a downstroke | 'over' along the top to the far side, and the letter comes back
       over it | 'back' to where the letter starts, and the letter sets off the other way | 'mid' it runs on into the letter |
       'vee' to the top of a diagonal. o, how one goes out: 'd' from the foot, up on a slope | 'h' from the top, across.
       s(jin, jout): the strokes; a join comes into the first and goes out of the last. dot: written when the joined run is done.
       up: the top stands above the waistline, so nothing joins to it from the top. Tall letters, f and z start afresh. */
    L.joins = function () {
      var J = {};
      function E(j, x, y) { return j ? [[x, y - 0.1, -90]] : ent(x, y); }
      function O(j, x) { return j ? [[x, B + 0.52, -90], [x + 0.5, B + 0.03, 28]] : ext(x); }
      function leg(x, y) { return [[x, B, -90], '|', [x, B, 90], [x, y || yb, 90]]; }
      function vee(j) { return j ? [[0.1, T - 0.12, -76]] : [[-0.78, T - 0.5, 45, 1, 1, 's'], [-0.34, T - 0.06, 45, 1, 1, 's'], [0.1, T - 0.42, -76]]; }
      var cOut = [W * 0.86, B + 0.28, 40], cEnd = [W * 0.93, B + 0.6, 48];
      J.a = { i: 'over', o: 'd', s: function (i, o) { return [cat(bowl(0, W), '|', [[W, T, -90]], O(o, W))]; } };
      J.b = { s: function () { return L.b; } };
      J.c = { i: 'over', o: 'd', s: function (i, o) { return [[[W * 0.94, T - 0.48, 138], [W * 0.56, T, 180], [0, X / 2, -90], [W * 0.5, B, 0], o ? cOut : cEnd]]; } };
      J.d = { i: 'over', o: 'd', s: function (i, o) { return [cat(bowl(0, W), [[W, AT - 0.2, 90]], '|', [[W, AT - 0.2, -90]], O(o, W))]; } };
      J.e = { i: 'mid', o: 'd', s: function (i, o) { return [[[0.12, 2.2, 28], [W * 0.95, T - 1.08, 90], [W * 0.56, T, 180], [0, X / 2, -90], [W * 0.5, B, 0], o ? cOut : cEnd]]; } };
      J.f = { o: 'h', s: function (i, o) { return [[[1.85, AT - 0.5, 138], [1.05, AT, 180], [0, AT - 1.15, -90], [0, B, -90]], [[-0.95, T, 0], o ? [0.75, T, 0] : [1.3, T, 0]]]; } };
      J.g = { i: 'over', s: function () { return [cat(bowl(0, W), '|', [[W, T, -90]], tail(W))]; } };
      J.h = { o: 'd', s: function (i, o) { return [cat(ent(0, AT), leg(0), arch(0, W), O(o, W))]; } };
      J.i = { i: 'top', o: 'd', s: function (i, o) { return [cat(E(i, 0, T), O(o, 0))]; }, dot: dot(0) };
      J.j = { i: 'top', s: function (i) { return [cat(E(i, 0, T), tail(0))]; }, dot: dot(0) };
      J.k = { o: 'd', s: function (i, o) { return [cat(ent(0, AT), leg(0, yb + 0.2), '|', [[0, yb + 0.2, ba], [W * 0.5, T - 0.05, 0], [W * 0.84, T - 0.95, -90], [0.3, 2.25, 200]], '|', [[0.3, 2.25, -50]], o ? [[W * 0.8, B + 0.42, -48], [W * 1.0, B + 0.05, 25]] : [[W * 0.86, B + 0.25, -48], [W * 1.08, B + 0.22, 30, 1, 1, 's']])]; } };
      J.l = { o: 'd', s: function (i, o) { return [cat(ent(0, AT), O(o, 0))]; } };
      J.m = { i: 'top', o: 'd', s: function (i, o) { return [cat(E(i, 0, T), leg(0), arch(0, Wm), leg(Wm), arch(Wm, Wm * 2), O(o, Wm * 2))]; } };
      J.n = { i: 'top', o: 'd', s: function (i, o) { return [cat(E(i, 0, T), leg(0), arch(0, W), O(o, W))]; } };
      J.o = { i: 'back', o: 'h', s: function (i, o) { return [cat([[rx * 0.62, T - 0.15, 214], [0, X / 2, -90], [rx, B, 0], [W, X / 2, 90], [rx, T, 180], [rx * 0.62, T - 0.15, 214]], o ? ['|', [rx * 0.62, T - 0.15, 34], [rx + 0.35, T - 0.03, -8]] : [])]; } };
      J.p = { i: 'top', s: function (i) { return [cat(E(i, 0, T), [[0, DB, -90]]), cat([[0, B + 0.3, 90], [0, yb, 90]], arch(0, W), [[W, B + 1.35, -90], [W * 0.54, B, 180], [0, B + 0.16, 172]])]; } };
      J.q = { i: 'over', s: function () { return [cat(bowl(0, W), '|', [[W, T, -90], [W, DB, -90]])]; } };
      J.r = { i: 'top', o: 'h', s: function (i, o) { return [cat(E(i, 0, T), leg(0), '|', o ? [[0, yb, ba], [W * 0.5, T - 0.02, 0], [W * 0.72, T - 0.12, -22]] : [[0, yb, ba], [W * 0.6, T - 0.03, 6], [W * 0.8, T - 0.22, -42]])]; } };
      J.s = { s: function () { return [[[Ws * 0.96, T - 0.6, 125], [Ws * 0.55, T, 180], [Ws * 0.08, T - 1.05, -90], [Ws * 0.5, X / 2 + 0.05, -42], [Ws * 0.93, B + 1.1, -90], [Ws * 0.45, B, 180], [Ws * 0.03, B + 0.5, 118]]]; } };
      J.t = { i: 'top', o: 'h', up: 1, s: function (i, o) { return [[[0, X + 0.85, -90], [0, B + 0.56, -90], [0.86, B + 0.13, 45, 1, 1, 's'], [1.34, B + 0.61, 45, 1, 1, 's']], [[-0.95, T, 0], o ? [0.75, T, 0] : [1.3, T, 0]]]; } };
      J.u = { i: 'top', o: 'd', s: function (i, o) { return [cat(E(i, 0, T), cup(0, W), [[W, T, 90]], '|', [[W, T, -90]], O(o, W))]; } };
      J.v = { i: 'vee', o: 'h', s: function (i, o) { return [cat(vee(i), [[Wv * 0.5, B, -76]], '|', [[Wv * 0.5, B, 74], [Wv * 0.98, T - 0.7, 80], [Wv, T, 92]], o ? ['|', [Wv, T, -28]] : [])]; } };
      J.w = { i: 'vee', o: 'h', s: function (i, o) { return [cat(vee(i), [[Wv * 0.44, B, -76]], '|', [[Wv * 0.44, B, 75], [Wv * 0.86, T, 76]], '|', [[Wv * 0.86, T, -76], [Wv * 1.3, B, -76]], '|', [[Wv * 1.3, B, 74], [Wv * 1.72, T - 0.7, 80], [Wv * 1.74, T, 92]], o ? ['|', [Wv * 1.74, T, -28]] : [])]; } };
      J.x = { i: 'vee', s: function () { return [[[-0.05, T, -61], [W * 0.95, B, -61]], [[W * 0.98, T, 241], [0.02, B, 241]]]; } };
      J.y = { i: 'top', s: function (i) { return [cat(E(i, 0, T), cup(0, W), [[W, T, 90]], '|', [[W, T, -90]], tail(W))]; } };
      J.z = { s: function () { return L.z; } };
      /* the line of a join, from where one letter is left (a) to where the next begins (b): [the places it passes, whether
         the pen then stops and sets off another way], or null where the two do not join */
      function joint(ok, ik, a, b, up) {
        var ch = Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD;
        if (ik === 'mid') return [[[b[0], b[1], b[2]]], 0];
        if (ok === 'd') return ik === 'over' ? [[[b[0] - W * 0.62, b[1] - 0.3, 38], [b[0], b[1], 2]], 1] : [[[b[0], b[1], ch + 7]], 1];
        if (up) return null;
        return [[[b[0], b[1], ik === 'over' ? 4 : 14]], 1];
      }
      return { J: J, joint: joint };
    };
    return L;
  }
  /* Foundational, the round hand Edward Johnston built from a tenth-century English psalter. The nib is held at 30
     degrees. Four widths of the nib between the baseline and the waistline, three more for the tall letters and three
     for the tails, the letters upright. The middle of the nib goes round a circle to write the o, which leaves a leaning
     oval of white inside. The left side of that o is c, e, d and q, its right side is b and p, and its top is the arch of
     n, m, h and r. A stem begins with a small hook from the left and ends with one to the right. */
  function foundational(m) {
    var X = m.x, I = m.inset, B = I, T = X - I, AT = X + m.asc - I, DB = -m.desc + I, PD = m.pa / RAD, ca = Math.cos(m.pa), sa = Math.sin(m.pa), L = {};
    /* the round: the path of the pen is a circle whose ink touches both lines. R: how far out from its middle the pen goes */
    var R = X / 2 - I, CY = X / 2;
    /* a place on a round with its middle at (cx, cy), sx times as wide and sy times as high as the o: th degrees round
       from the thin place at the upper left, clockwise. dir: 1 for the pen going clockwise, -1 for the other way. */
    function ro(cx, cy, sx, sy, th, dir) {
      var t = th * RAD - m.pa, c = Math.cos(t), sn = Math.sin(t);
      return [cx + R * sn * sx, cy + R * c * sy, Math.atan2(-sn * dir * sy, c * dir * sx) / RAD];
    }
    /* its left side, from the thin place at the top round to the thin place at the bottom, and its right side */
    function lft(cx, cy, sx, sy) { return [ro(cx, cy, sx, sy, 0, -1), ro(cx, cy, sx, sy, PD - 90, -1), ro(cx, cy, sx, sy, PD - 135, -1), ro(cx, cy, sx, sy, PD - 180, -1), ro(cx, cy, sx, sy, -180, -1)]; }
    function rgt(cx, cy, sx, sy, from) { return [ro(cx, cy, sx, sy, from || 0, 1), ro(cx, cy, sx, sy, PD, 1), ro(cx, cy, sx, sy, PD + 45, 1), ro(cx, cy, sx, sy, PD + 90, 1), ro(cx, cy, sx, sy, 180, 1)]; }
    /* the hook a stem begins with: a hairline up along the edge of the nib, turned over into the downstroke */
    var HD = 0.3, HC = 0.6, HH = 0.0114, HL = m.hook;
    function ent(x, y) { return [[x - HD - HL * ca, y - HH - HL * sa, PD, 1, 1, 's'], [x - HD, y - HH, PD, 1, 1, 's'], [x, y - HC, -90]]; }
    /* the hook it ends with, the same one turned round: len is how far the hairline runs on */
    function ext(x, len, y) { y = y == null ? B : y; len = len == null ? HL : len; var o = [[x, y + HC, -90], [x + HD, y + HH, PD, 1, 1, 's']]; if (len > 0.01) o.push([x + HD + len * ca, y + HH + len * sa, PD, 1, 1, 's']); return o; }
    function foot(x, y) { return ext(x, 0, y); }
    /* the arch is the top of the o with a stem standing inside the round: it leaves the stem where the stroke of the round
       is thin, comes over the top and is upright half way down. An arch narrower than that of n is the same, drawn in. */
    var AX = 0.14, WN = m.wn, WM = WN * 0.9;
    function arch(x0, x1) {
      var s = (x1 - x0) / WN, cx = x1 - R * s, th = PD + Math.asin((x0 + AX - cx) / (R * s)) / RAD;
      return [ro(cx, CY, s, 1, th, 1), ro(cx, CY, s, 1, PD, 1), ro(cx, CY, s, 1, PD + 45, 1), ro(cx, CY, s, 1, PD + 90, 1)];
    }
    /* the same turned over, for u */
    function cup(x0, x1) { return arch(x0, x1).reverse().map(function (n) { return [x0 + x1 - n[0], X - n[1], n[2]]; }); }
    function dot(x) { return [[x - 0.09, X + 1.5, -60], [x + 0.09, X + 1.19, -60]]; }
    function tail(x) { return [[x, DB + 1.3, -90], [x - 0.5, DB + 0.33, 222], [x - 0.95, DB, PD + 180]]; }
    /* the stem of b, d, p and q stands inside the round, by the bowl of the entry. WD: from the far side of the round to
       that stem. CB: the middle of the round of b and p, whose stem is at 0. WA, SA: how wide a is, and its head */
    var WA = 2.6, SA = 0.8, WD = 2 * R - m.bowl, CB = WD - R, th, q;

    L.i = [cat(ent(0, T), ext(0)), dot(0)];
    L.j = [cat(ent(0, T), tail(0)), dot(0)];
    L.l = [cat(ent(0, AT), ext(0, HL + 0.1))];
    L.t = [[[0, X + 0.42, -90], [0, B + 0.95, -90], [0.92, B, 0], [1.5, B + 0.3, PD]], [[-0.78, T, 0], [1.28, T, 0]]];
    /* f: its top is a small round, begun at its thin place as the o is: down into the stem first, then over to the right */
    var RF = 0.92, SF = RF / R;
    L.f = [cat([ro(RF, AT - RF, SF, SF, 0, -1), ro(RF, AT - RF, SF, SF, PD - 90, -1)], foot(0)), [ro(RF, AT - RF, SF, SF, 0, 1), ro(RF, AT - RF, SF, SF, PD, 1), [RF + 0.68, AT - 0.3, -36]], [[-0.72, T, 0], [1.3, T, 0]]];
    L.n = [cat(ent(0, T), foot(0)), cat(arch(0, WN), ext(WN))];
    L.m = [cat(ent(0, T), foot(0)), cat(arch(0, WM), foot(WM)), cat(arch(WM, WM * 2), ext(WM * 2))];
    L.h = [cat(ent(0, AT), foot(0)), cat(arch(0, WN), ext(WN))];
    q = arch(0, WN);
    L.r = [cat(ent(0, T), foot(0)), [q[0], q[1], [q[1][0] + 0.62, T - 0.3, -40]]];
    L.u = [cat(ent(0, T), cup(0, WN)), cat(ent(WN, T), ext(WN))];
    /* a: its head is an arch that begins thin, out in the open, and its bowl hangs from the stem */
    q = WA - R * SA;
    L.a = [cat([ro(q, CY, SA, 1, PD - Math.atan(SA * sa / ca) / RAD, 1), ro(q, CY, SA, 1, PD, 1), ro(q, CY, SA, 1, PD + 45, 1), ro(q, CY, SA, 1, PD + 90, 1)], ext(WA)),
      [[WA - 0.08, 2.4, 207], [0, 1.24, -90], [WA * 0.42, B, 0], [WA - 0.1, B + 0.5, 38]]];
    L.o = [lft(R, CY, 1, 1), rgt(R, CY, 1, 1)];
    /* c and e: the left side of the o, run on a little at the foot, and a top that is flatter than the round */
    function cee() { var q = ro(R, CY, 1, 1, -180, -1); return cat(lft(R, CY, 1, 1), [[q[0] + 0.32 * ca, q[1] + 0.32 * sa, PD]]); }
    L.c = [cee(), [ro(R, CY, 1, 1, 0, 1), ro(R, CY, 1, 1, PD, 1), [R + 0.98, T - 0.36, -30]]];
    th = ro(R, CY, 1, 1, 109, 1);
    L.e = [cee(), [ro(R, CY, 1, 1, 0, 1), ro(R, CY, 1, 1, PD, 1), ro(R, CY, 1, 1, 70, 1), th], [[0.1, th[1], 0], [th[0], th[1], 0]]];
    /* d and q: the left side of the o, run on into the stem as a hairline, and its top as far as the stem */
    function dee() {
      var q = ro(R, CY, 1, 1, -180, -1);
      return [cat(lft(R, CY, 1, 1), [[WD - 0.08, q[1] + (WD - 0.08 - q[0]) * sa / ca, PD]]), [ro(R, CY, 1, 1, 0, 1), ro(R, CY, 1, 1, PD, 1), ro(R, CY, 1, 1, PD + Math.asin((WD - 0.1 - R) / R) / RAD, 1)]];
    }
    L.d = dee().concat([cat(ent(WD, AT), ext(WD))]);
    L.q = dee().concat([cat([[WD, T, -90]], foot(WD, DB))]);
    /* b and p: the right side of the o, leaving the stem as the arch does, and a foot that turns into its base */
    th = PD + Math.asin((AX - CB) / R) / RAD;
    L.b = [cat(ent(0, AT), [[0, B + CB, -90], ro(CB, CY, 1, 1, PD - 180, -1), ro(CB, CY, 1, 1, -180, -1)]), rgt(CB, CY, 1, 1, th)];
    L.p = [cat(ent(0, T), foot(0, DB)), rgt(CB, CY, 1, 1, th), [ro(CB, CY, 1, 1, PD - 180 - Math.asin((0.05 - CB) / R) / RAD, -1), ro(CB, CY, 1, 1, PD - 180, -1), ro(CB, CY, 1, 1, -180, -1)]];
    /* g: a small o, a neck that turns under it into a round wider than the o above, written as the o is from one thin
       place to the other, and an ear */
    var SG = 0.72, GX = 0.2 + R * SG, GY = T - R * SG;
    L.g = [lft(GX, GY, SG, SG), rgt(GX, GY, SG, SG),
      [[0.86, 1.34, 236], [0.685, 0.77, -90], [1.2, 0.21, -14], [1.858, 0.046, -14], [2.95, -1.33, -90], [2.236, DB + 0.196, PD + 180]],
      [[0.74, 0.45, 228], [0.05, -1.33, -90], [1.5, DB, 0], [2.236, DB + 0.196, PD]],
      [[GX + 0.66, T - 0.1, 14], [GX + 1.42, T - 0.04, -4]]];
    /* s: two flattened rounds, the lower one a little larger. The middle stroke goes from the thin place of the upper one
       round its left side, straight across, and round the right side of the lower one to its thin place. */
    L.s = [[[0.554, T - 0.146, PD + 180], [0.16, T - 0.76, -90], [0.585, T - 1.391, -28], [1.741, B + 1.5, -28], [2.2, B + 0.82, -90], [1.774, B + 0.158, PD + 180]],
      [[0.554, T - 0.146, PD], [1.12, T, 0], [1.95, T - 0.33, -38]],
      [[0.12, B + 0.41, -42], [1.16, B, 0], [1.774, B + 0.158, PD]]];
    L.k = [cat(ent(0, AT), foot(0)), [[1.96, T, 232], [0.36, 1.72, 232], '|', [0.36, 1.72, -38], [1.82, 0.58, -38], [2.3, B + HH + 0.03, 6, 1, 1, 's'], [2.3 + 0.24 * ca, B + HH + 0.03 + 0.24 * sa, PD, 1, 1, 's']]];
    /* v, w and y are written with the pen turned steeper, to 40 degrees: the stroke going down to the right is then little
       heavier than a stem, and the one going down to the left is thin without being a hairline. I5: how far inside the
       lines the middle of a nib held like that stays. x and k keep the angle of the hand; the slant of z has the pen
       turned nearly flat, which makes it thick. */
    var VP = 40, I5 = 0.5 * Math.sin(VP * RAD), T5 = X - I5, B5 = I5, WV = 2.9, WW = 2.3, c5 = Math.cos(VP * RAD), s5 = Math.sin(VP * RAD);
    function vin(x) { return [[x - 0.24 - 0.3 * c5, T5 - 0.02 - 0.3 * s5, VP, 1, 1, 's'], [x - 0.24, T5 - 0.02, VP, 1, 1, 's']]; }
    L.v = [held(VP, cat(vin(0), [[0.14, T5 - 0.34, -66], [WV / 2, B5, -66]])), held(VP, [[WV, T5, 246], [WV / 2 + 0.1, B5 + 0.06, 246]])];
    L.w = [held(VP, cat(vin(0), [[0.14, T5 - 0.34, -70], [WW / 2, B5, -70]])), held(VP, [[WW, T5, 250], [WW / 2 + 0.1, B5 + 0.06, 250]]),
      held(VP, [[WW, T5, -70], [WW * 1.5, B5, -70]]), held(VP, [[WW * 2, T5, 250], [WW * 1.5 + 0.1, B5 + 0.06, 250]])];
    L.y = [held(VP, cat(vin(0), [[0.14, T5 - 0.34, -66], [WV / 2, B5 + 0.1, -66]])), held(VP, [[WV, T5, 246], [WV - (T5 + m.desc - I5) / Math.tan(66 * RAD), -m.desc + I5, 246]])];
    L.x = [cat([[-0.2 - 0.3 * ca, T - 0.02 - 0.3 * sa, PD, 1, 1, 's'], [-0.2, T - 0.02, PD, 1, 1, 's']], [[0.16, T - 0.3, -52], [2.52, B + 0.28, -52], [2.8, B + 0.02, PD, 1, 1, 's'], [2.8 + 0.16 * ca, B + 0.02 + 0.16 * sa, PD, 1, 1, 's']]), [[2.72, T, 232], [0.1, B, 232]]];
    L.z = [[[0.02, T, 0], [2.5, T, 0]], held(8, [[2.05, T - 0.03, 245], [0.46, B + 0.05, 245]]), [[0, B, 0], [2.62, B, 0]]];
    L.stem = [cat(ent(0, T), ext(0))];
    return L;
  }
  /* Uncial, written with the nib held flat, at about 20 degrees. One case of letters, four widths of the nib high, round
     and wide: the o is a little wider than it is tall, and most letters are a stem, a part of that o, or both. Tall strokes
     and tails are short. Every stroke is pulled, down or to the right, and round letters are two or three such strokes that
     start and end where the nib leaves a hairline. Stems start with a small wedge: the pen comes in level from the left
     and turns down. The pen is turned to 45 degrees for the uprights of n and for the whole of v, w and y, and held level
     for the diagonal of z, as scribes turn it. m.w is how wide the path of the o is. */
  function uncial(m) {
    var X = m.x, I = m.inset, B = I, T = X - I, AT = X + m.asc - I, DB = -m.desc + I, W = m.w, pd = m.pa / RAD, tn = Math.tan(m.pa), cy = X / 2, ry = (T - B) / 2, rx = W / 2, L = {};
    /* how far the edge of the nib reaches above and below the path of the pen when it is held at deg degrees */
    function ins(deg) { return 0.5 * Math.sin(deg * RAD); }
    /* the way from one place to another, in degrees */
    function dir(a, b) { return Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD; }
    /* a round: its middle and its two half widths */
    function round(x, y, a, b) { return { x: x, y: y, rx: a, ry: b }; }
    /* a place on a round, t degrees round from its right side, and the way the pen is heading there: against the clock, or with it (cw) */
    function on(c, t, cw) { var a = t * RAD; return [c.x + c.rx * Math.cos(a), c.y + c.ry * Math.sin(a), Math.atan2(c.ry * Math.cos(a), -c.rx * Math.sin(a)) / RAD + (cw ? 180 : 0)]; }
    /* where on a round the pen runs along its own edge and leaves a hairline: the upper left of the two places, in degrees */
    function thin(c) { return Math.atan2(c.ry * Math.cos(m.pa), -c.rx * Math.sin(m.pa)) / RAD; }
    /* the highest and the lowest place on the path of a stroke */
    function top(def) { var tr = trace(def, 0.02), q, v = -1e9; for (q = 0; q < tr.y.length; q++) if (tr.y[q] > v) v = tr.y[q]; return v; }
    function low(def) { var tr = trace(def, 0.02), q, v = 1e9; for (q = 0; q < tr.y.length; q++) if (tr.y[q] < v) v = tr.y[q]; return v; }
    function lift(def, dy) { return def.map(function (n) { if (n === '|') return n; var c = n.slice(); c[1] += dy; return c; }); }
    /* the wedge a stroke starts with: the pen comes in level from the left, a thin stroke LW long, and turns into the stroke.
       x, y: where the top of the stroke is. hd: the way the stroke then heads. */
    var LW = 0.38, LA = 4;
    function lead(x, y, hd) {
      hd = hd == null ? -90 : hd;
      var a = hd * RAD, def = [[x - LW, 0, LA, 1, 1, 's'], [x - 0.1, 0.1 * Math.tan(LA * RAD), LA, 1, 1, 's'], [x + 0.32 * Math.cos(a) + (hd === -90 ? 0 : 0.14), 0.32 * Math.sin(a), hd]];
      return lift(def, y - top(def));
    }
    function ent(x, y) { return lead(x, y, -90); }
    /* the foot a stem ends with at the right of a letter: round the bottom and out along the edge of the nib */
    var XD = (function () { var def = [[0, 0.44, -90], [0.42, 0, pd, 1, 1, 's'], [0.66, 0.24 * tn, pd, 1, 1, 's']]; return -low(def); })();
    function ext(x) { return [[x, B + 0.44 + XD, -90], [x + 0.42, B + XD, pd, 1, 1, 's'], [x + 0.66, B + 0.24 * tn + XD, pd, 1, 1, 's']]; }
    /* the right side of an o springing from a stem at x0, w wide: the arch of h and m, curling in at the foot */
    function arch(x0, w) { var c = round(x0 + w / 2, cy, w / 2, ry); return [[x0 + 0.05, T - 0.8, 48], on(c, 90, true), on(c, 0, true), on(c, -57, true)]; }

    var O = round(rx, cy, rx, ry), th = thin(O);
    /* the left side of the o, from its hairline at the top round to a place low on the right */
    function left(c, to) { var t = thin(c); return [on(c, t), on(c, 180), on(c, 270), on(c, to == null ? t - 180 : to)]; }
    /* the start of the stroke that closes a round: from the same hairline over the top */
    function over(c) { return [on(c, thin(c), true), on(c, 90, true)]; }

    L.o = [left(O), cat(over(O), [on(O, 0, true), on(O, th - 180, true)])];
    /* the open letters end low on the right in the point the nib leaves when it runs out along its own edge */
    var tip = on(O, th - 180), jaw = cat(left(O), [[tip[0] + 0.3, tip[1] + 0.3 * tn, pd]]), beak = cat(over(O), [[W * 0.9, T - 0.56, -46]]);
    L.c = [jaw, beak];
    L.e = [jaw, cat(over(O), [[W * 0.985, cy + 0.62, -88], [W * 0.93, cy + 0.14, -118]]), [[0.04, cy + 0.12, 0], [W + 0.12, cy + 0.12, 0]]];
    /* g is c with its lip carried higher, and a short tail pulled down from the end of the lip and hooked to the left */
    var lip = on(O, -38);
    L.g = [left(O, -38), beak, [[lip[0], lip[1], -90], [lip[0], DB + 0.8, -90], [lip[0] - 0.72, DB, 180], [lip[0] - 1.2, DB + 0.08, 170]]];
    /* d: the bowl, then one stroke from the top of the tall line, swept in from the left, over the bowl and down its right side */
    L.d = [left(O), [[-0.2, AT, -14], on(O, 58, true), on(O, 0, true), on(O, th - 180, true)]];
    /* q, like u, carries its bowl up into the stem */
    var wq = W * 0.92, Q = round(wq / 2, cy, wq / 2, ry);
    L.q = [[on(Q, thin(Q)), on(Q, 180), on(Q, 270), [wq, B + 0.95, 52]], cat(over(Q), [[wq, T - 1.25, -90], [wq, DB, -90]])];

    /* no dot on i or j */
    L.i = [cat(ent(0, T), ext(0))];
    L.stem = [cat(ent(0, T), ext(0))];
    L.j = [cat(ent(0, T), [[0, DB + 0.85, -90], [-0.8, DB, 180], [-1.3, DB + 0.08, 170]])];
    var wl = 1.9;
    L.l = [cat(ent(0, AT), [[0, B + 0.85, -90], [0.85, B, 0], [wl - 0.35, B, 0], [wl + 0.1, B + 0.13, pd]])];
    /* f hangs below the line: its arm is at the top line and its bar on the baseline */
    var wf = 2.55;
    L.f = [cat(ent(0, T), [[0, DB, -90]]), [[0, T, 0], [wf * 0.6, T, 0], [wf, T - 0.3, -40]], [[0.04, B, 0], [wf * 0.82, B, 0]]];
    /* t: a bar along the top line, and under it a round stroke like the left of the o */
    var wt = 3.5;
    L.t = [[[0, T, 0], [wt, T, 0]], [[wt * 0.47, T, -122], [0.78, cy - 0.15, -90], [wt * 0.54, B, 0], [wt * 0.78, B + 0.14, pd], [wt * 0.88, B + 0.14 + wt * 0.1 * tn, pd]]];

    L.h = [cat(ent(0, AT), [[0, B, -90]]), arch(0, W * 0.94)];
    /* m: a round on the left, the middle stem pulled over from the same hairline, and the arch of h on the right */
    var wm = W * 0.8, M1 = round(wm * 0.44, cy, wm * 0.44, ry);
    L.m = [left(M1), cat([on(M1, thin(M1), true), [wm * 0.5, T, 0], [wm, T - 1.0, -90], [wm, B, -90]]), arch(wm, wm)];
    var wu = W * 0.86, U = round(wu / 2, cy, wu / 2, ry);
    L.u = [cat(ent(0, T), [on(U, 180), on(U, 270), [wu, B + 0.95, 52]]), cat(ent(wu, T), ext(wu))];

    /* the bowls of p, b and r start inside the stem near its top and run back into it as a thin stroke */
    var wp = W * 0.82, yb = B + 0.72, PB = round(wp / 2, (T + yb) / 2, wp / 2, (T - yb) / 2);
    L.p = [cat(ent(0, T), [[0, DB, -90]]), [[0.05, T - 0.7, 48], on(PB, 90, true), on(PB, 0, true), on(PB, -90, true), [0.06, yb + 0.1, 170]]];
    var mid = cy + 0.28, w1 = W * 0.6, w2 = W * 0.8, B1 = round(w1 / 2, (T + mid) / 2, w1 / 2, (T - mid) / 2), B2 = round(w2 / 2, (mid + B) / 2, w2 / 2, (mid - B) / 2);
    var t2 = thin(B2) - 180;
    L.b = [cat(ent(0, T), [[0, B + 0.8, -90], [0.8, B, 0], on(B2, t2)]),
      [[0.05, T - 0.5, 46], on(B1, 90, true), on(B1, 0, true), on(B1, -90, true), [0.06, mid, 180]],
      [[0.06, mid, 0], on(B2, 90, true), on(B2, 0, true), on(B2, t2, true)]];
    var wr = W * 0.7, mr = cy - 0.12, RB = round(wr / 2, (T + mr) / 2, wr / 2, (T - mr) / 2);
    L.r = [cat(ent(0, T), [[0, B, -90]]),
      [[0.05, T - 0.55, 46], on(RB, 90, true), on(RB, 0, true), on(RB, -90, true), [0.06, mr + 0.05, 174]],
      [[0.85, mr + 0.02, -44], [wr + 0.3, B + 0.42, -46], [wr + 0.72, B + 0.02, 6], [wr + 1.0, B + 0.12, pd, 1, 1, 's']]];

    /* a: a thick diagonal with a small foot, and a pointed bowl hung from it on the left */
    var wa = 3.3, a0 = [0.95, T - 0.32], a1 = [wa - 0.42, B + 0.56], ad = dir(a0, a1);
    function onA(f) { return [a0[0] + (a1[0] - a0[0]) * f, a0[1] + (a1[1] - a0[1]) * f]; }
    var j1 = onA(0.36), j2 = onA(0.84);
    L.a = [cat(lead(0.72, T, ad), [[a1[0], a1[1], ad], [wa + 0.16, B + 0.02, 6], [wa + 0.5, B + 0.14, pd, 1, 1, 's']]),
      [[j1[0], j1[1], 200], [0, B + 1.12, -90], [0.78, B, 0], [j2[0], j2[1], 31]]];
    /* k: the thin arm is pulled down into the stem, and the leg starts on the arm */
    var wk = 2.6, k0 = [wk, T - 0.02], k1 = [0.06, cy - 0.25], ka = dir(k0, k1), kj = [k1[0] + (k0[0] - k1[0]) * 0.2, k1[1] + (k0[1] - k1[1]) * 0.2];
    L.k = [cat(ent(0, AT), [[0, B, -90]]), [[k0[0], k0[1], ka], [k1[0], k1[1], ka]],
      [[kj[0], kj[1], -44], [wk + 0.1, B + 0.42, -46], [wk + 0.52, B + 0.02, 6], [wk + 0.8, B + 0.12, pd, 1, 1, 's']]];
    /* the pen is turned to va for the uprights of n and for the whole of v, w and y; strokes written that way start plain */
    var va = 45, i3 = ins(va), wn = 3.25;
    L.n = [held(va, [[0, X - i3, -90], [0, i3, -90]]), [[-0.08, T, -48], [wn + 0.08, B, -48]], held(va, [[wn, X - i3, -90], [wn, i3, -90]])];
    /* s: the spine first, from the hairline at the top round the small upper bowl, across, and round the lower bowl to its
       hairline; then the bottom from its beak, and the top to its beak. The upper bowl is a little smaller than the lower. */
    var ws = W * 0.64, su = 0.8, sl = 0.86, SU = round(0.1 + ws * 0.46, T - su, ws * 0.46, su), SL = round(ws * 0.5, B + sl, ws * 0.5, sl), tu = thin(SU), tl = thin(SL);
    L.s = [[on(SU, tu), on(SU, 180).concat([1, 1.4]), [ws * 0.5 + 0.02, cy + 0.06, -24], on(SL, 0, true).concat([1.4, 1]), on(SL, tl - 180, true)],
      [[0, B + 0.5, -50], [ws * 0.42, B, 0], on(SL, tl - 180)],
      [on(SU, tu, true), [0.1 + ws * 0.5, T, 0], [ws * 0.95, T - 0.5, -50]]];
    var wv = 3.3;
    /* a v, the whole of it with the pen turned to va: the thick stroke down to the right, a little hollow, and the thin one
       down to the same place. x: where it starts. w: how wide. */
    function vee(x, w) { var a = [x, X - i3], b = [x + w, X - i3], f = [x + w * 0.5 - 0.1, i3], d = dir(a, f), e = dir(b, f); return [held(va, [[a[0], a[1], d - 5], [f[0], f[1], d + 5]]), held(va, [[b[0], b[1], e], [f[0], f[1], e]])]; }
    L.v = vee(0, wv);
    var w3 = wv * 0.84;
    L.w = vee(0, w3).concat(vee(w3, w3));
    /* x: both strokes with the pen at its own angle */
    var wx = 3.15, x0 = [wx - 0.05, T], x1 = [0.05, B], xd = dir(x0, x1);
    L.x = [cat(lead(0, T, -48), [[wx, B, -48]]), [[x0[0], x0[1], xd], [x1[0], x1[1], xd]]];
    /* y: the thick stroke stops on the thin one, which runs on below the line as the tail */
    var wy = 3.3, y0 = [wy, X - i3], y1 = [wy * 0.5 - 0.42, -0.45], ya = dir(y0, y1), yf = (y0[1] - 0.95) / (y0[1] - y1[1]), yj = [y0[0] + (y1[0] - y0[0]) * yf, 0.95], yd = dir([0, X - i3], yj);
    L.y = [held(va, [[0, X - i3, yd - 5], [yj[0], yj[1], yd + 5]]), held(va, [[y0[0], y0[1], ya], [y1[0], y1[1], ya], [wy * 0.5 - 1.25, -m.desc + i3, 214]])];
    /* z: the two bars, and between them the diagonal with the pen held level, which makes it thick. It starts and ends inside the bars. */
    var wz = 3.3, z0 = [wz - 0.5, T], z1 = [0.5, B], zd = dir(z0, z1);
    L.z = [[[0.1, T, 0], [wz, T, 0]], held(0, [[z0[0], z0[1], zd], [z1[0], z1[1], zd]]), [[0, B, 0], [wz + 0.15, B, 0]]];
    return L;
  }
  /* Gothic: textura quadrata, the upright book hand of the late Middle Ages, written with the nib at 45 degrees. Five
     widths of the nib between the baseline and the waistline, two more for the tall letters and two for the tails.
     There are no curves to speak of. A letter is upright stems a stem's width apart, each begun and ended with a diamond,
     the short stroke the nib makes when it is pulled square to its own edge. Where two stems belong together the diamond
     of one reaches into the other: at the top (n), at the foot (u) or at both (o). Where they do not, it stops short.
     Thin lines are the nib sliding along its own edge, or turned onto it. */
  function gothic(m) {
    var X = m.x, I = m.inset, ex = Math.cos(m.pa), ey = Math.sin(m.pa), tn = ey / ex, PEN = m.pa / RAD, AT = X + m.asc, DB = -m.desc + I,
      S = ex, P = m.pitch * S, D = m.diamond, J = m.lap, dx = D * ey, dy = D * ex, yb = dy + I, lo = (S - J) * tn, L = {};
    /* S: the width of an upright stem. P: from the middle of one stem to the middle of the next. dx, dy: how far the nib
       travels in a diamond. yb: where a stem ends above a diamond that touches the baseline. lo: how much sooner a stem ends
       when the diamond of its neighbor closes it, so that its slanted end lies on the edge of that diamond. */
    /* where a stem begins under a diamond whose point touches the line `top` */
    function yt(top) { return top - I - dy; }
    /* straight strokes through points, the pen stopping at each; a point marked 's' makes its strokes serifs for the spacing */
    function poly(p) { var o = [], i, f; for (i = 0; i < p.length - 1; i++) { if (i) o.push('|'); f = p[i][2] === 's' || p[i + 1][2] === 's' ? 's' : undefined; o.push([p[i][0], p[i][1], null, 1, 1, f], [p[i + 1][0], p[i + 1][1], null, 1, 1, f]); } return o; }
    /* the diamond that begins a free stem */
    function head(x, top) { return [[x - dx, yt(top) + dy, 's'], [x, yt(top)]]; }
    /* the way into a stroke that grows out of the stem at 0: the nib is set on the stem and slides up its own edge until its
       corner is on the line `top`. The slide adds no ink: it lies inside the stem and the diamond that follows. */
    function lead(top) { return [[0, top - I - lo], [S - J, top - I]]; }
    /* the diamond that reaches back into the stem before: the way in, then the pull into the stem at x */
    function shld(x, top) { return [[x - P, top - I - lo], [x - P + S - J, top - I], [x, yt(top)]]; }
    /* the diamond that ends a free stem */
    function foot(x) { return [[x, yb], [x + dx, yb - dy, 's']]; }
    /* the diamond that reaches on toward a stem after (fjoin), and the same with the nib then slid up its own edge to the
       place where that stem ends (fjn) */
    function fjoin(x) { return [[x, yb], [x + P - S + J, I]]; }
    function fjn(x) { return fjoin(x).concat([[x + P, I + lo]]); }
    function minim(x) { return poly(head(x, X).concat(foot(x))); }
    /* A thin line from a to b: the nib slid along its own edge. The edge is a width long, so its middle goes half a width
       less far at each end. A line no longer than the edge is the edge set down and barely moved. */
    function hair(a, b) { var d = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / d, uy = (b[1] - a[1]) / d, h = Math.min(0.5, d / 2 - 0.02); return [[a[0] + ux * h, a[1] + uy * h], [b[0] - ux * h, b[1] - uy * h]]; }
    /* the thin slanted tick over i and j */
    function tick(x) { return poly(hair([x - 0.28, X + 0.72], [x - 0.28 + 1.06 * ex, X + 0.72 + 1.06 * ey])); }
    /* a stem carried below the baseline and swung away to the left, thinning as it turns onto the edge of the nib */
    function tail(x, y0) { return ['|', [x, y0, -90], [x, -0.25, -90], [x - 0.9, DB + 0.02, 180 + PEN]]; }
    /* a flag: one diamond hung on the right of the stem at 0, at the line `top` */
    function flag(top) { return poly(lead(top).concat([[S - J + dx, top - I - dy]])); }
    /* the bar of t and f, under the waistline: a short reach to the left of the stem and a longer one to the right */
    function bar() { return poly([[-m.barl, X - I, 's'], [m.barr, X - I, 's']]); }
    /* the left side of the box, ending in the air (c) or closed by the right side (o); and the right side */
    var cL = poly([[0, X - I - lo]].concat(fjoin(0))), oL = poly([[0, X - I - lo]].concat(fjn(0))), oR = poly(shld(P, X).concat([[P, I + lo]]));
    var ya = 0.55 * X, ys = 0.63 * X, yk = 0.51 * X;

    L.stem = [minim(0)];
    L.dia = [poly([[-dx / 2, I + dy], [dx / 2, I]])];

    /* straight letters */
    L.i = [minim(0), tick(0)];
    L.l = [poly(head(0, AT).concat(foot(0)))];
    L.j = [cat(poly(head(0, X)), tail(0, yt(X))), tick(0)];

    /* letters with a bar. t begins a little above the waistline with a slanted cut; f carries r's flag at the ascender line.
       z is two bars with the thin diagonal the nib makes between them. */
    L.t = [poly([[0, X + 0.62 - I]].concat(fjoin(0))), bar()];
    L.f = [poly([[0, AT - I - lo]].concat(foot(0))), flag(AT), bar()];
    L.z = [poly([[-0.1, X - I], [1.35, X - I], [0.1, I], [1.5, I]])];

    /* joined at the top */
    L.n = [minim(0), poly(shld(P, X).concat(foot(P)))];
    L.m = [minim(0), poly(shld(P, X).concat(foot(P))), poly(shld(2 * P, X).concat(foot(2 * P)))];
    L.h = [poly(head(0, AT).concat(foot(0))), cat(poly(shld(P, X)), ['|', [P, yt(X), -90], [P, 1.15, -90], [P - 0.78, -0.62, 180 + PEN]])];
    L.r = [minim(0), flag(X)];
    /* k: a small eye under the waistline, closed by a thin line back to the stem, and a low arch for the leg */
    L.k = [poly(head(0, AT).concat(foot(0))), (function () { var xh = S - J + 0.72, yh = X - I - 0.62, t = xh - 0.06; return poly(lead(X).concat([[xh, yh], [xh - t, yh - t * tn]])); })(), poly([[0, ys - lo], [S - J, ys], [P, yk]].concat(foot(P)))];
    /* x: r, crossed by a thin line that ends in a small diamond */
    L.x = [minim(0), flag(X), poly([[1.05, X - 1.1], [1.05 - 1.9 / tn, X - 3], [1.05 - 1.9 / tn + 0.3, X - 3.3]])];

    /* joined at the foot. v and w lean in with a longer diamond, its point on the waistline, and are closed at the foot like o. */
    L.u = [poly(head(0, X).concat(fjn(0))), minim(P)];
    L.y = [poly(head(0, X).concat(fjn(0))), cat(poly(head(P, X)), tail(P, yt(X)))];
    L.v = [poly([[-1.5 * dx, X - I, 's'], [0, X - I - 1.5 * dy]].concat(fjn(0))), poly(head(P, X).concat([[P, I + lo]]))];
    L.w = [poly([[-1.5 * dx, X - I, 's'], [0, X - I - 1.5 * dy]].concat(fjn(0))), poly(head(P, X).concat(fjn(P))), poly(head(2 * P, X).concat([[2 * P, I + lo]]))];
    /* a: the stem under a sloping roof; a low bowl hung from the stem by a thin line and joined to it at the foot; and the
       thin upright line that closes the upper story, written with the nib turned upright */
    L.a = [poly([[0.15, X - I], [P, X - I - (P - 0.15) * 0.4]].concat(foot(P))), poly([[P - 0.09, ya + (P - 0.09) * tn], [0, ya]].concat(fjn(0))), held(90, poly([[-0.2, X - 2 * I - 0.46], [-0.2, ya]]))];

    /* joined at the top and at the foot */
    L.o = [oL, oR];
    L.b = [poly(head(0, AT).concat(fjn(0))), oR];
    L.p = [poly(head(0, X).concat([[0, DB]])), oR, poly(fjn(0))];
    /* d: the round d, its top leaning back over the box and standing a little lower than the other tall letters */
    L.d = [poly([[0.33, X - 0.12], [0, X - 0.45]].concat(fjn(0))), (function () { var ytd = X - 1.45, yd = X + 1.3 - I, xd = P - (yd - ytd) / Math.tan(52 * RAD); return poly([[xd, yd], [P, ytd], [P, I + lo]]); })()];
    L.q = [oL, poly(shld(P, X).concat([[P, DB]]))];
    /* g: the box of o, its right stem carried down to the descender line; then from the foot of the box the nib slides down
       its own edge to the left and is pulled back to the right into the end of the stem, which closes a second box */
    L.g = [oL, poly(shld(P, X).concat([[P, DB]])), (function () { var c = fjoin(0)[1], t = 1.35; return poly([c, [c[0] - t, c[1] - t * tn], [P, DB]]); })()];

    /* open on the right */
    L.c = [cL, poly(lead(X).concat([[S - J + 0.86, X - I - 0.3]]))];
    L.e = [cL, (function () { var xh = P - 0.04, yh = yt(X) + 0.03, t = xh - 0.06; return poly(lead(X).concat([[xh, yh], [xh - t, yh - t * tn]])); })()];
    /* s: the short s. A spine that steps to the right, then the top stroke of c and a foot that closes on the spine. */
    L.s = [poly([[0, X - I - lo], [0, ys], [P, X - ys], [P, I + lo]]), poly(lead(X).concat([[P + 0.06, yt(X) + 0.04]])), poly([[-0.06, yb + 0.04], [P - S + J, I], [P, I + lo]])];
    return L;
  }
  /* What the planner needs to know of a hand besides its letters. fams: the families of letters, in the order they are
     learned; the first letter of each is the one the rest are made from. merge: the families gathered for a shorter lesson.
     keys: the strokes the alphabet is made of, after the downstroke; also: families that call for a key besides its own.
     names: what those strokes are called. zones: a tall letter, a short one and one with a tail are picked from these. */
  var FAMS = [['straight', 'iltjf'], ['arch', 'nmhrk'], ['cup', 'uy'], ['bowl', 'adgq'], ['lobe', 'bp'], ['oval', 'oces'], ['diagonal', 'vwxz']];
  var MERGE = [['straight'], ['arch', 'cup'], ['bowl', 'lobe'], ['oval', 'diagonal']];
  /* A hand with of and point is another hand written with one point, a pencil or an everyday pen. Its letters are that
     hand's, drawn so that the line itself stands on the ruled lines where the edge of a nib did, and the tall strokes and
     the tails are as long as a small letter is high: three equal spaces. */
  var HANDS = {
    script: { id: 'script', name: 'Everyday italic', of: 'italic', point: true },
    italic: { id: 'italic', name: 'Italic', pen: 45, x: 5, asc: 5, desc: 5, slant: 7, w: 2.45, branch: 1.6, lean: 70, gap: 1.6, near: 0.56, touch: 0.24, space: 3.1, letters: italic,
      fams: FAMS, merge: MERGE, keys: ['n', 'u', 'a', 'o'], also: { n: ['lobe'] }, names: { stem: 'downstroke', n: 'arch', u: 'cup', a: 'bowl', o: 'oval' }, zones: { tall: 'bdhkl', small: 'aceimnorsuvwxz', tail: 'gjpqy' } }
  };
  HANDS.foundational = { id: 'foundational', name: 'Foundational', pen: 30, x: 4, asc: 3, desc: 3, slant: 0, wn: 2.8, bowl: 0.5, hook: 0.3, gap: 1.6, near: 0.55, touch: 0.2, space: 2.6, letters: foundational,
    fams: [['straight', 'iljtf'], ['round', 'ocedq'], ['lobe', 'bp'], ['arch', 'nmhrua'], ['diagonal', 'vwxyzk'], ['spine', 'sg']],
    merge: [['straight'], ['round', 'lobe'], ['arch'], ['diagonal', 'spine']],
    /* the stem and bowl letters and the double curves have no stroke of their own: they are built on the round */
    keys: ['o', 'n', 'v'], also: { o: ['lobe', 'spine'] }, names: { stem: 'downstroke', o: 'round', n: 'arch', v: 'diagonal' } };
  HANDS.uncial = { id: 'uncial', name: 'Uncial', pen: 20, x: 4, asc: 1.5, desc: 1.5, slant: 0, w: 3.56, gap: 1.4, near: 0.5, touch: 0.2, space: 3.4, letters: uncial,
    fams: [['straight', 'iljf'], ['round', 'ocetdqgs'], ['arch', 'hmu'], ['bowl', 'prb'], ['diagonal', 'vwyxznka']],
    merge: [['straight'], ['round'], ['arch', 'bowl'], ['diagonal']],
    keys: ['o', 'h', 'p', 'v'], names: { stem: 'downstroke', o: 'round', h: 'arch', p: 'bowl', v: 'diagonals' } };
  /* pitch: stem to stem, in stem widths. diamond: how far the nib is pulled in a diamond, in nib widths. lap: how far a
     joining diamond reaches into the stem it joins. barl, barr: the reach of the bar of t and f to the left and right of the
     stem's middle. Free diamonds and the bar are serifs for the spacing, so touch sets the white between two minims
     (0.80 of a nib) and gap the white between two flat sides (0.79). */
  HANDS.gothic = { id: 'gothic', name: 'Gothic', pen: 45, x: 5, asc: 2, desc: 2, slant: 0, pitch: 2.1, diamond: 0.85, lap: 0.15, barl: 0.3, barr: 1.05, gap: 1.08, near: 0.2, touch: 0.2, space: 1.9, letters: gothic,
    fams: [['straight', 'ilj'], ['bar', 'tfz'], ['arch', 'nmhrkx'], ['cup', 'uyvwa'], ['box', 'obpdqg'], ['open', 'ces']],
    merge: [['straight', 'bar'], ['arch'], ['cup'], ['box', 'open']],
    keys: ['dia', 'n', 'u', 'o'],
    names: { stem: 'downstroke', dia: 'diamond', n: 'arch', u: 'cup', o: 'box' } };
  /* The drill that finds the angle of the pen, for any angle: up along the edge of the nib, the thinnest line it makes,
     and straight down. As many turns as a row has room for. */
  function zigOf(m) {
    var B = m.inset, T = m.x - m.inset, zx = m.zx, nz = m.zn, zz = [[0, B, null]], q;
    for (q = 0; q < nz; q++) zz.push([zx * (q + 1), T, null], '|', [zx * (q + 1), T, null], [zx * (q + 1), B, null], '|', [zx * (q + 1), B, null]);
    zz.pop(); zz.pop();
    return [zz];
  }
  /* which letters of a hand are tall, which short and which have tails, read off the letters themselves */
  function zonesOf(m, g) {
    var z = { tall: '', small: '', tail: '' }, i, c, gl;
    for (i = 0; i < 26; i++) { c = String.fromCharCode(97 + i); gl = g[c]; if (!gl) continue; if (gl.y0 < -0.5 * m.desc) z.tail += c; else if (gl.y1 - m.x > 0.5 * m.asc) z.tall += c; else z.small += c; }
    return z;
  }
  /* a hand made ready: its measures and its letters traced */
  var READY = {};
  function hand(id) {
    if (READY[id]) return READY[id];
    var h0 = HANDS[id] || HANDS.italic, h = h0.of ? HANDS[h0.of] : h0, m = {}, k, defs, g = {}, K = 1;
    for (k in h) m[k] = h[k];
    for (k in h0) m[k] = h0[k];
    m.pa = h.pen * RAD; m.ex = Math.cos(m.pa); m.ey = Math.sin(m.pa); m.inset = 0.5 * m.ey; m.sl = Math.tan(h.slant * RAD);
    if (h0.point) m.asc = m.desc = m.x - 2 * m.inset;
    defs = h.letters(m); m.more = defs.more || null; delete defs.more; m.joins = defs.joins || null; delete defs.joins;
    /* from here on the letters are drawn larger, from the line they stand on: see glyph */
    if (h0.point) { m.b0 = m.inset; m.k = K = m.x / (m.x - 2 * m.inset); m.asc = m.desc = m.x; m.gap *= K; m.near *= K; m.touch *= K; m.space *= K; }
    /* how far one turn of the zigzag runs, and how many turns there are */
    m.zx = (m.x - 2 * m.inset) * (h.pen === 45 ? 1 - m.sl : 1 / Math.tan(m.pa) - m.sl); m.zn = defs.zig ? 3 : clamp(Math.floor(16.5 / m.zx), 2, 3);
    if (!defs.zig) defs.zig = zigOf(m);
    for (k in defs) g[k] = glyph(m, defs[k]);
    if (!m.zones) m.zones = zonesOf(m, g);
    /* a plus sign is drawn square to the page, whatever the slant: at 45 degrees its two strokes come out equally thick */
    g.plus = glyph(m, [[[0, m.x * 0.82, -90], [0, m.x * 0.18, -90]], [[-m.x * 0.32, m.x / 2, 0], [m.x * 0.32, m.x / 2, 0]]], true);
    m.g = g;
    return (READY[id] = m);
  }
  /* the drills of a hand, traced the first time a lesson needs them */
  function more(m) { var d, k; if (m.more && !m.moreDone) { d = m.more(); for (k in d) m.g[k] = glyph(m, d[k]); m.moreDone = true; } return m; }
  /* Where the straight downstrokes of a letter stand: [x on the baseline with the slant taken off, its lowest y, its highest y].
     A stroke counts where it runs along the slant for half the height of a small letter or more. */
  function stemsOf(m, g) {
    var raw = [], out = [], nrm = Math.hypot(1, m.sl), i, j, st, dx, dy, d, on, j0, a, b, sx, cnt, lo, hi, q, hit;
    for (i = 0; i < g.st.length; i++) {
      st = g.st[i]; j0 = -1;
      for (j = 1; j <= st.n; j++) {
        on = false;
        if (j < st.n) { dx = st.pts[j * 2] - st.pts[j * 2 - 2]; dy = st.pts[j * 2 + 1] - st.pts[j * 2 - 1]; d = Math.hypot(dx, dy); on = d > 1e-9 && Math.abs(dx - dy * m.sl) / (d * nrm) < 0.1 && !st.f[j]; }
        if (on && j0 < 0) j0 = j - 1;
        if (!on && j0 >= 0) {
          a = st.pts[j0 * 2 + 1]; b = st.pts[(j - 1) * 2 + 1]; lo = Math.min(a, b); hi = Math.max(a, b);
          if (hi - lo >= 0.5 * m.x) { sx = 0; cnt = 0; for (q = j0; q < j; q++) { sx += st.pts[q * 2] - st.pts[q * 2 + 1] * m.sl; cnt++; } raw.push([sx / cnt, lo, hi]); }
          j0 = -1;
        }
      }
    }
    raw.forEach(function (r) { hit = null; out.forEach(function (o2) { if (Math.abs(o2[0] - r[0]) < 0.4) hit = o2; }); if (hit) { hit[1] = Math.min(hit[1], r[1]); hit[2] = Math.max(hit[2], r[2]); } else out.push(r.slice()); });
    return out;
  }
  /* a letter: its strokes as points with the slant on (widths of the nib, y up), and how far its ink reaches to the left
     and to the right at each height between the baseline and the waistline, the serifs left out */
  var NR = 16;
  function glyph(m, def, square) {
    var st = [], Lp = new Float32Array(NR), Rp = new Float32Array(NR), La = new Float32Array(NR), Ra = new Float32Array(NR), i, j, k, tr, n, pts, x, y, t, px, py, r, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, len, ex, ey, pa, K = m.k || 1, B0 = m.b0 || 0;
    for (i = 0; i < NR; i++) { Lp[i] = La[i] = 1e9; Rp[i] = Ra[i] = -1e9; }
    for (i = 0; i < def.length; i++) {
      tr = trace(def[i], 0.05); n = tr.x.length; pts = new Float32Array(n * 2); len = 0;
      pa = def[i].pa == null ? null : def[i].pa * RAD; ex = (pa == null ? m.ex : Math.cos(pa)) * K; ey = (pa == null ? m.ey : Math.sin(pa)) * K;
      for (j = 0; j < n; j++) {
        y = (tr.y[j] - B0) * K; x = tr.x[j] * K + (square ? 0 : y * m.sl); pts[j * 2] = x; pts[j * 2 + 1] = y;
        if (j) len += Math.hypot(x - pts[j * 2 - 2], y - pts[j * 2 - 1]);
        if (x - ex / 2 < x0) x0 = x - ex / 2; if (x + ex / 2 > x1) x1 = x + ex / 2; if (y - ey / 2 < y0) y0 = y - ey / 2; if (y + ey / 2 > y1) y1 = y + ey / 2;
        for (k = -4; k <= 4; k++) { t = k / 8; px = x + t * ex; py = y + t * ey; r = Math.floor(py / m.x * NR); if (r >= 0 && r < NR) { if (px < La[r]) La[r] = px; if (px > Ra[r]) Ra[r] = px; if (!tr.f[j]) { if (px < Lp[r]) Lp[r] = px; if (px > Rp[r]) Rp[r] = px; } } }
      }
      st.push({ pts: pts, n: n, f: tr.f, c: tr.c, len: len, pa: pa });
    }
    var lm = 1e9, rm = -1e9; for (i = 0; i < NR; i++) { if (Lp[i] < lm) lm = Lp[i]; if (Rp[i] > rm) rm = Rp[i]; }
    return { st: st, L: Lp, R: Rp, La: La, Ra: Ra, lm: lm, rm: rm, x0: x0, x1: x1, y0: y0, y1: y1 };
  }
  /* A word set out: where each letter stands, in widths of the nib from the first one. The white between two letters is
     measured at every height and its average is made the same for every pair, which is how the eye spaces letters:
     two straight sides stand furthest apart, two round ones nearest. A side that opens or falls away counts only so deep. */
  function setWord(m, text) {
    var out = [], x = 0, prev = null, i, ch, g, r, q, sum, cnt, a, b, mn, ms, d, CAP = 0.85 * (m.k || 1), x0 = 1e9, x1 = -1e9, y0 = 0, y1 = m.x, sp = 0;
    for (i = 0; i < text.length; i++) {
      ch = text.charAt(i); g = m.g[ch];
      if (!g) { if (prev) sp += m.space; continue; }
      if (prev) {
        sum = 0; cnt = 0; mn = 1e9; ms = 1e9;
        for (r = 0; r < NR; r++) {
          a = Math.max(prev.g.R[r], prev.g.rm - CAP); b = Math.min(g.L[r], g.lm + CAP); sum += a - b; cnt++;
          if (prev.g.R[r] > -1e8 && g.L[r] < 1e8) { d = g.L[r] - prev.g.R[r]; if (d < mn) mn = d; }
          for (q = Math.max(0, r - 1); q <= Math.min(NR - 1, r + 1); q++) if (prev.g.Ra[r] > -1e8 && g.La[q] < 1e8) { d = g.La[q] - prev.g.Ra[r]; if (d < ms) ms = d; }
        }
        d = m.gap + sum / cnt; if (mn < 1e8 && d + mn < m.near) d = m.near - mn; if (ms < 1e8 && d + ms < m.touch) d = m.touch - ms;
        x = prev.x + d + sp;
      }
      prev = { ch: ch, x: x, g: g, sp: sp > 0 }; sp = 0; out.push(prev);
      if (x + g.x0 < x0) x0 = x + g.x0; if (x + g.x1 > x1) x1 = x + g.x1; if (g.y0 < y0) y0 = g.y0; if (g.y1 > y1) y1 = g.y1;
    }
    return { list: out, x0: out.length ? x0 : 0, x1: out.length ? x1 : 0, y0: y0, y1: y1 };
  }

  /* ---------- the pen on the paper ---------- */
  /* One stroke as the pen moves through it: points an equal time apart, so a line that grows a point at a time grows as
     the pen goes. The pen starts gently, slows into a tight turn and nearly stops at a corner.
     pts: n points in px. c: where the corners are. u: px to a width of the nib. v: widths of the nib a second.
     → { xy: Float32Array, n, ms } */
  function paced(pts, n, c, u, v, step) {
    var s = new Float32Array(n), k = new Float32Array(n), T = new Float32Array(n), i, j, L, a0, a1, d, e, sp, ci, m, out, tt, q, f;
    for (i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1]);
    L = s[n - 1];
    for (i = 2; i < n - 2; i++) {
      a0 = Math.atan2(pts[i * 2 + 1] - pts[i * 2 - 3], pts[i * 2] - pts[i * 2 - 4]); a1 = Math.atan2(pts[i * 2 + 5] - pts[i * 2 + 1], pts[i * 2 + 4] - pts[i * 2]);
      d = a1 - a0; if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
      k[i] = Math.abs(d) / Math.max(1e-6, (s[i + 2] - s[i - 2]) / 2 / u);   /* how fast it is turning, radians to a width of the nib */
    }
    for (i = 1; i < n; i++) {
      j = i - 1; e = (s[i] + s[j]) / 2;
      sp = 0.34 + 0.66 * sstep(0, 1.1 * u, Math.min(e, L - e));
      for (ci = 0; ci < c.length; ci++) { d = Math.abs(e - s[c[ci]]); sp *= 0.3 + 0.7 * sstep(0, 0.9 * u, d); }
      sp /= 1 + 0.42 * Math.min(4, (k[i] + k[j]) / 2);
      T[i] = T[j] + (s[i] - s[j]) / (v * u / 1000 * sp);
    }
    m = Math.max(2, Math.round(L / step) + 1); out = new Float32Array(m * 2); q = 0;
    for (i = 0; i < m; i++) {
      tt = T[n - 1] * i / (m - 1); while (q < n - 2 && T[q + 1] < tt) q++;
      f = T[q + 1] > T[q] ? (tt - T[q]) / (T[q + 1] - T[q]) : 0; f = clamp(f, 0, 1);
      out[i * 2] = pts[q * 2] + (pts[q * 2 + 2] - pts[q * 2]) * f; out[i * 2 + 1] = pts[q * 2 + 1] + (pts[q * 2 + 3] - pts[q * 2 + 1]) * f;
    }
    return { xy: out, n: m, ms: Math.max(70, T[n - 1]) };
  }
  /* What a tool leaves when it is taken along a stroke. broad: the edge of the nib swept along it, as fine lines of ink
     side by side with no paper between them. twin: the two points of two pencils, one at each end of that edge. mono: one point.
     pk: the pack. xy, n: the stroke in px. o: { kind, nib: its width in px, pa: the angle it is held at, tool, press, layer, fine: px between the lines of ink } */
  function lay(pk, xy, n, o) {
    var ex = Math.cos(o.pa), ey = -Math.sin(o.pa), K = o.kind === 'broad' ? Math.max(2, Math.ceil(o.nib / (o.fine || 0.7)) + 1) : o.kind === 'twin' ? 2 : 1, ti = pk.toolIndex(o.tool), j, i, d, p = o.press == null ? 1 : o.press, q0 = pk.n;
    for (j = 0; j < K; j++) {
      d = K === 1 ? 0 : (j / (K - 1) - 0.5) * o.nib;
      pk.begin(ti, o.layer == null ? 1 : o.layer);
      for (i = 0; i < n; i++) pk.pt(xy[i * 2] + ex * d, xy[i * 2 + 1] + ey * d, p);
      pk.end();
    }
    return pk.n - q0;
  }
  /* A scribe writes strokes one after another and keeps the time: where the pen is at every moment, on the paper or
     carried across to the next stroke, and when each line it leaves is begun and done. */
  function Scribe(pk) { this.pk = pk; this.path = []; this.ta = []; this.tb = []; this.t = 0; this.at = null; this.a = pk.n; }
  Scribe.prototype.hop = function (x, y, u) {
    if (this.at) { var d = Math.hypot(x - this.at[0], y - this.at[1]) / u, ms = d < 0.05 ? 0 : Math.min(520, 130 + 34 * d); this.t += ms; }
  };
  /* pts: a stroke in px (n points, any spacing). c: its corners. o: see lay, and u (px to a nib width), v (nib widths a second), step (px between points) */
  Scribe.prototype.stroke = function (pts, n, c, o) {
    var pc = paced(pts, n, c || [], o.u, o.v || 10, o.step || 2.2), i, k, t0, t1;
    this.hop(pc.xy[0], pc.xy[1], o.u);
    t0 = this.t; t1 = t0 + pc.ms;
    for (i = 0; i < pc.n; i++) this.path.push(t0 + pc.ms * i / (pc.n - 1), pc.xy[i * 2], pc.xy[i * 2 + 1], i < pc.n - 1 ? 1 : 0);
    k = lay(this.pk, pc.xy, pc.n, o);
    for (i = 0; i < k; i++) { this.ta.push(t0); this.tb.push(t1); }
    this.t = t1; this.at = [pc.xy[pc.n * 2 - 2], pc.xy[pc.n * 2 - 1]];
    return pc;
  };
  /* One stroke of a letter shaded in pencil. The point is carried along the middle of the stroke, and where it passes it
     leaves the short lines of the shading, each from one edge of the stroke to the other, so the shading lies the way the
     nib would have lain. pts, n, c: as for stroke. o: { u, v, pa, tool, press, every: px between the lines } */
  Scribe.prototype.shade = function (pts, n, c, o) {
    var pc = paced(pts, n, c || [], o.u, o.v || 16, 2.2), ex = Math.cos(o.pa) * o.u / 2, ey = -Math.sin(o.pa) * o.u / 2, every = o.every || 0.16 * o.u, ti = this.pk.toolIndex(o.tool), s = 1, acc = every, i, j, x, y, px = 0, py = 0, t0, tm, h;
    this.hop(pc.xy[0], pc.xy[1], o.u);
    t0 = this.t;
    for (i = 0; i < pc.n; i++) {
      x = pc.xy[i * 2]; y = pc.xy[i * 2 + 1]; tm = t0 + pc.ms * i / (pc.n - 1);
      this.path.push(tm, x, y, i < pc.n - 1 ? 1 : 0);
      if (i) acc += Math.hypot(x - px, y - py); px = x; py = y;
      if (acc < every && i < pc.n - 1) continue; acc = 0;
      this.sd = (this.sd || 300) + 1;
      h = P.human([{ x: x - s * ex, y: y - s * ey }, { x: x + s * ex, y: y + s * ey }], { press: o.press, wobble: 0.2, taper: 3, seed: this.sd, step: 2.6 });
      this.pk.begin(ti, 1); for (j = 0; j < h.length; j++) this.pk.pt(h[j].x, h[j].y, h[j].p); this.pk.end();
      this.ta.push(tm); this.tb.push(tm); s = -s;   /* each line is laid whole as the point comes to it */
    }
    this.t = t0 + pc.ms; this.at = [px, py];
  };
  Scribe.prototype.rest = function (ms) { this.t += ms; };
  /* what a step of a lesson needs to play it: the way of the pen and the times of its lines, as shares of the whole */
  Scribe.prototype.done = function () {
    var T = this.t || 1, n = this.ta.length, path = new Float32Array(this.path.length), t0 = new Float32Array(n), t1 = new Float32Array(n), i;
    for (i = 0; i < this.path.length; i += 4) { path[i] = this.path[i] / T; path[i + 1] = this.path[i + 1]; path[i + 2] = this.path[i + 2]; path[i + 3] = this.path[i + 3]; }
    for (i = 0; i < n; i++) { t0[i] = this.ta[i] / T; t1[i] = this.tb[i] / T; }
    return { a: this.a, b: this.pk.n, path: path, t0: t0, t1: t1, ms: T };
  };
  /* write one letter with its origin at (ox, base), px. sc: the scribe. o: see Scribe.stroke */
  function writeGlyph(sc, g, ox, base, o) {
    var i, j, st, q, o2, k;
    for (i = 0; i < g.st.length; i++) {
      st = g.st[i]; q = new Float32Array(st.n * 2);
      for (j = 0; j < st.n; j++) { q[j * 2] = ox + st.pts[j * 2] * o.u; q[j * 2 + 1] = base - st.pts[j * 2 + 1] * o.u; }
      /* a stroke that asks for the pen to be turned gets it turned */
      if (st.pa != null && o.kind !== 'mono') { o2 = {}; for (k in o) o2[k] = o[k]; o2.pa = st.pa; } else o2 = o;
      sc.stroke(q, st.n, st.c, o2);
    }
  }
  /* write a word set by setWord, its first letter's origin at (ox, base) */
  function writeWord(sc, set, ox, base, o) { for (var i = 0; i < set.list.length; i++) writeGlyph(sc, set.list[i].g, ox + set.list[i].x * o.u, base, o); }

  /* The white between letter i of a set word and the one before it, as lines of hatching a set distance apart:
     emit(x1, y1, x2, y2), in widths of the nib from the word's origin, y up. Nothing where a space stands between the two. */
  function gapLines(m, set, i, every, emit) {
    var CAP = 0.85, X = m.x, pr = set.list[i - 1], nx = set.list[i], c, r2, run, xa, xb, yc, gx;
    if (nx.x - pr.x > 7) return;
    for (c = pr.x + pr.g.rm - X - 1; c < nx.x + nx.g.lm + CAP + 1; c += every) {
      run = null;
      for (r2 = 0; r2 <= NR; r2++) {
        yc = (r2 + 0.5) * X / NR; gx = c + yc;
        xa = r2 < NR ? pr.x + Math.max(pr.g.R[r2], pr.g.rm - CAP) + 0.2 : 1e9; xb = r2 < NR ? nx.x + Math.min(nx.g.L[r2], nx.g.lm + CAP) - 0.2 : -1e9;
        if (gx > xa && gx < xb) { if (!run) run = [gx, yc]; run[2] = gx; run[3] = yc; }
        else if (run) { if (run[3] - run[1] > 0.4) emit(run[0], run[1], run[2], run[3]); run = null; }
      }
    }
  }
  /* ---------- a lesson ----------
     The practice sheet a lesson fills, row by row, as a teacher sets it: the lines ruled from the width of the nib, the
     drills that find the pen angle, the few strokes the letters are made of, the letters of the word in their families,
     then the word. o: { hand, word, tool: 'broad' a broad pen | 'twin' two pencils | 'mono' one pencil, time: 'quick' | 'study' | 'full', ink: rgb, seed }
     → { w, h, steps, pack, ... } as PLAN.build gives, so the page plays it the same way. Each step also says which rows
     of the sheet it works in (view), and the steps written with the pen carry the way of the pen (path, t0, t1). */
  var WS = 620, INK = { base: 'ink', tip: 1.5 }, GUIDE = '2H', UMIN = 9, UMINP = 7.5;   /* the fewest px to a width of the nib, with a nib and with one point */
  /* how long a lesson takes on paper, ruling the lines included */
  var TIMES = { quick: { minutes: 10 }, study: { minutes: 20 }, full: { minutes: 45 } };
  function famOf(ch, m) { var F = m && m.fams ? m.fams : FAMS, i; for (i = 0; i < F.length; i++) if (F[i][1].indexOf(ch) >= 0) return i; return -1; }
  function clean(word, m) { var t = String(word == null ? '' : word).toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').replace(/^ | $/g, ''), out = '', i; for (i = 0; i < t.length && out.length < 16; i++) if (t.charAt(i) === ' ' || m.g[t.charAt(i)]) out += t.charAt(i); return out.replace(/ $/, ''); }
  /* The word a lesson is made for: small letters and spaces, 16 at most, and no wider than the sheet shows at the smallest
     size its writing goes down to. o: { hand, way, word } */
  function wordFor(o) {
    o = o || {};
    var pt = !!WAYS[o.way], m = hand(pt ? 'script' : o.hand), w = clean(o.word, m), lim = WS / (pt ? UMINP : UMIN) - 3, set;
    while (w.length > 1) { set = setWord(m, w); if (set.x1 - set.x0 <= lim) break; w = w.slice(0, -1).replace(/ $/, ''); }
    return w;
  }
  function ruled(pk, x1, y1, x2, y2, press, seed) {
    var pts = P.human(P.line(x1, y1, x2, y2), { press: press, wobble: 0.14, taper: 10, seed: seed, step: 4, wave: 130 }), i;
    pk.begin(pk.toolIndex(GUIDE), 0); for (i = 0; i < pts.length; i++) pk.pt(pts[i].x, pts[i].y, pts[i].p); pk.end();
  }
  function penOf(kind, u, m, ink) { return kind === 'broad' ? { kind: 'broad', nib: u, pa: m.pa, tool: ink ? { base: 'ink', tip: 1.5, rgb: ink } : INK, press: 1, u: u, v: 9, step: 2.2, fine: 0.7 } : { kind: kind, nib: u, pa: m.pa, tool: '2B', press: 0.86, u: u, v: 9, step: 2.2 }; }
  function build(o) {
    o = o || {};
    var m = hand(o.hand), kind = o.tool === 'twin' || o.tool === 'mono' ? o.tool : 'broad', tid = TIMES[o.time] ? o.time : 'study', word = wordFor({ hand: o.hand, word: o.word }) || 'anything';
    var pk = new P.Pack([], true), steps = [], seed = (o.seed || 5) * 131 + 7, set = setWord(m, word), MX = 1.5, u = clamp(WS / (Math.max(set.x1 - set.x0, 32.8) + MX * 2), UMIN, 21), rowW = WS / u - MX * 2;
    var pen = penOf(kind, u, m, o.ink);
    var role = kind === 'broad' ? 'fill' : 'line', rows = [], y = 0.8 * u, X = m.x, i, j, k, sc, part, rw, g, x, ch;
    function with_(a, b) { var c = {}, q; for (q in a) c[q] = a[q]; for (q in b) c[q] = b[q]; return c; }
    function row(four) { var top = four ? m.asc + 0.95 : 1.3, bot = four ? m.desc + 0.95 : 1.3, r = { four: four, y0: y, base: y + (top + X) * u, y1: y + (top + X + bot) * u, x: 0, n: rows.length }; rows.push(r); y = r.y1; return r; }
    /* the lines of a row: 0 baseline, 1 waistline, 2 the line for tall letters, 3 the line for tails, 4 the leaning lines */
    function lines(r, which) {
      var x0 = MX * u * 0.55, x1 = WS - MX * u * 0.55, top = r.four ? X + m.asc : X + 0.9, bot = r.four ? m.desc : 0.9, q;
      if (which === 0) ruled(pk, x0, r.base, x1, r.base, 0.6, seed++);
      if (which === 1) ruled(pk, x0, r.base - X * u, x1, r.base - X * u, 0.6, seed++);
      if (which === 2 && r.four) ruled(pk, x0, r.base - (X + m.asc) * u, x1, r.base - (X + m.asc) * u, 0.42, seed++);
      if (which === 3 && r.four) ruled(pk, x0, r.base + m.desc * u, x1, r.base + m.desc * u, 0.42, seed++);
      if (which === 4 && m.sl > 0.01) for (q = MX + 4.6; q < rowW + MX - 1; q += 6.4) ruled(pk, (q - bot * m.sl) * u, r.base + bot * u, (q + top * m.sl) * u, r.base - top * u, 0.34, seed++);
    }
    function step(id, stage, rl, a, extra) { var st = { id: id, stage: stage, role: rl, a: a, b: pk.n, n: pk.n - a }, q; for (q in extra) st[q] = extra[q]; steps.push(st); return st; }
    function view(a, b) { return [rows[a].y0, rows[b == null ? a : b].y1]; }
    /* a step written with the pen: what the scribe wrote, and how long it is watched */
    function penned(id, stage, sc2, extra, cap) { var p2 = sc2.done(), e = { ms: Math.min(cap || 15000, Math.max(900, p2.ms)), path: p2.path, t0: p2.t0, t1: p2.t1, tool: 'pen' }, q; for (q in extra) e[q] = extra[q]; return step(id, stage, role, p2.a, e); }
    /* put a thing the pen writes on a row, its ink starting at the row's cursor; → where its origin is, or null if the row is full */
    function place(r, gl, gapAfter) { if (r.x + (gl.x1 - gl.x0) > rowW + 0.01) return null; var ox = (MX + r.x - gl.x0) * u; r.x += gl.x1 - gl.x0 + gapAfter; return ox; }

    /* the rows: drills, strokes, letters, the word, and in a long lesson the word again */
    var rowA = row(false), rowS = null, rowS2 = null;
    var have = [], fams = [], groups = [], keys, F = m.fams, XN = Math.round(X);
    for (i = 0; i < word.length; i++) { ch = word.charAt(i); if (ch !== ' ' && have.indexOf(ch) < 0) have.push(ch); }
    for (i = 0; i < F.length; i++) {
      var list = F[i][1].split('').filter(function (c) { return have.indexOf(c) >= 0; });
      if (list.length && tid === 'full' && list[0] !== F[i][1].charAt(0)) list.unshift(F[i][1].charAt(0));
      fams.push(list);
    }
    function used(id) { for (var q = 0; q < F.length; q++) if (F[q][0] === id && fams[q].length) return true; return false; }
    if (tid === 'quick') groups = [{ fam: 'all', list: [].concat.apply([], fams) }];
    else if (tid === 'study') m.merge.forEach(function (mg) { var l = [], nm = []; mg.forEach(function (f) { for (var q = 0; q < F.length; q++) if (F[q][0] === f && fams[q].length) { l = l.concat(fams[q]); nm.push(f); } }); if (l.length) groups.push({ fam: nm.join('+'), list: l }); });
    else fams.forEach(function (l, q) { if (l.length) groups.push({ fam: F[q][0], list: l }); });
    /* which of the strokes the alphabet is made of this word needs: the downstroke always, then the first letter of each family it uses */
    keys = ['stem', 'stem', 'stem'];
    m.keys.forEach(function (c2) { var f = famOf(c2, m), need = f < 0 || tid !== 'quick' || fams[f].length || ((m.also && m.also[c2]) || []).some(used); if (need) keys.push(c2); });
    /* a stroke that is tall or has a tail takes a row of four lines */
    var k4 = keys.some(function (c2) { return m.g[c2].y1 > X + 0.75 || m.g[c2].y0 < -0.75; });
    rowS = row(k4);
    /* they are set well apart; when one row will not hold them so, they take two */
    var KG = 1.5, kw = 0; keys.forEach(function (c2, q) { kw += m.g[c2].x1 - m.g[c2].x0 + (q ? (c2 === 'stem' ? 0.5 : KG) : 0); });
    if (kw > rowW + 0.01) rowS2 = row(k4);
    /* letters set out in rows, a wider gap between families. REPS: how many times each is written; RG: the gap between two of the same */
    var REPS = tid === 'quick' ? 1 : tid === 'study' ? 2 : 3, RG = 0.8, LG = REPS > 1 ? 1.5 : 1.7;
    var lr = row(true), firstL = lr.n;
    groups.forEach(function (gr, gi) {
      gr.spots = [];
      /* a family stays on one row where it can: when what is left of the row will not hold it and a whole row will, it starts a new one */
      var nL = gr.list.length, wsum = 0, lg = LG, per = nL, need;
      gr.list.forEach(function (c2) { wsum += (m.g[c2].x1 - m.g[c2].x0) * REPS + RG * (REPS - 1); });
      need = wsum + LG * (nL - 1);
      /* Where each letter is written once, none is left alone on a row of its own: a set a little too long for one row
         is spaced a little closer, and one much too long is shared out evenly over the rows it takes. */
      if (REPS === 1 && need > rowW + 0.01 && nL > 1) {
        var fit = (rowW - wsum) / (nL - 1);
        if (fit >= 1.05) { lg = fit - 0.004; need = wsum + lg * (nL - 1); }
        else per = Math.ceil(nL / Math.ceil(need / rowW));
      }
      if (lr.x > 0 && lr.x + need > rowW + 0.01 && (need <= rowW + 0.01 || per < nL)) lr = row(true);
      gr.list.forEach(function (c2, ci) {
        /* each letter is written as many times as the lesson asks, side by side, and those stay on one row */
        var gl = m.g[c2], wd = (gl.x1 - gl.x0) * REPS + RG * (REPS - 1), r2, ox;
        if (lr.x > 0 && (lr.x + wd > rowW + 0.01 || (per < nL && ci && ci % per === 0))) lr = row(true);
        for (r2 = 0; r2 < REPS; r2++) {
          ox = place(lr, gl, r2 < REPS - 1 ? RG : lg);
          if (ox == null) { lr = row(true); ox = place(lr, gl, r2 < REPS - 1 ? RG : lg); }
          gr.spots.push({ ch: c2, ox: ox, row: lr.n, rep: r2 });
        }
      });
      lr.x += 1.9;
    });
    var rowW_ = row(true), rowC = tid === 'full' ? row(true) : null, H = Math.ceil(y + 0.8 * u);

    /* 1. a baseline, then as many widths of the nib as a letter is high stacked on it, then the other lines from that */
    var a0 = pk.n; lines(rowA, 0);
    step('base', 'paper', 'guide', a0, { tool: 'pencil', ms: 1500, view: view(0) });
    if (kind !== 'mono') {
      sc = new Scribe(pk);
      for (i = 0; i < XN; i++) { x = (MX + 0.4 + (i % 2)) * u; var yy = rowA.base - (i + 0.5) * u; sc.stroke(new Float32Array([x, yy, x + u, yy]), 2, [], with_(pen, { pa: Math.PI / 2, v: 4 })); sc.rest(120); }
      penned('ladder', 'paper', sc, { view: view(0) });
    }
    a0 = pk.n; lines(rowA, 1); lines(rowA, 4);
    var shown = pk.n; lines(rows[firstL], 0); lines(rows[firstL], 1); lines(rows[firstL], 2); lines(rows[firstL], 3); lines(rows[firstL], 4);
    var seen = pk.n;
    for (i = 1; i < rows.length; i++) if (i !== firstL) for (j = 0; j < 5; j++) lines(rows[i], j);
    var skip = new Uint8Array(pk.n - a0); for (i = seen - a0; i < skip.length; i++) skip[i] = 1;
    step('lines', 'paper', 'guide', a0, { tool: 'pencil', ms: 900 + (seen - a0) * 520, skip: skip, view: view(0, firstL), shown: seen - a0 });

    /* 2. the angle of the pen */
    sc = new Scribe(pk); rowA.x = 3.4;
    if (kind === 'mono') {
      /* one point has no angle to hold: what is practised is the lean, eight downstrokes side by side */
      for (i = 0; i < 8; i++) { x = (MX + rowA.x + i * 1.5) * u; sc.stroke(new Float32Array([x + (X - 0.2) * m.sl * u, rowA.base - (X - 0.2) * u, x + 0.2 * m.sl * u, rowA.base - 0.2 * u]), 2, [], pen); }
      rowA.x += 8 * 1.5 + 1.2;
    }
    g = m.g.zig; x = place(rowA, g, 2.2); writeGlyph(sc, g, x, rowA.base, pen); var zigAt = x;
    var plusAt = [];
    if (kind !== 'mono') for (i = 0; i < 2; i++) { g = m.g.plus; x = place(rowA, g, 1.3); if (x != null) { writeGlyph(sc, g, x, rowA.base, pen); plusAt.push(x); } }
    penned('angle', 'measure', sc, { view: view(0), zig: zigAt, plus: plusAt });

    /* 3. the strokes */
    sc = new Scribe(pk); var keyAt = [];
    var kr = rowS, half = 0, kg;
    /* over two rows, the second starts where it leaves the two most alike in length */
    if (rowS2) { var acc2 = 0, best = 1e9; keys.forEach(function (c2, q) { acc2 += m.g[c2].x1 - m.g[c2].x0 + KG; if (c2 !== 'stem' && Math.abs(acc2 - kw / 2) < best && acc2 <= rowW + KG) { best = Math.abs(acc2 - kw / 2); half = q + 1; } }); }
    kg = rowS2 ? KG + 0.5 : Math.min(2.4, KG + (rowW - kw) / Math.max(1, keys.length - 3));
    keys.forEach(function (c2, q) {
      if (rowS2 && q === half) kr = rowS2;
      var gl = m.g[c2], gp = c2 === 'stem' && keys[q + 1] === 'stem' ? 0.5 : kg, ox = place(kr, gl, gp);
      if (ox == null && rowS2 && kr !== rowS2) { kr = rowS2; ox = place(kr, gl, gp); }
      if (ox != null) { writeGlyph(sc, gl, ox, kr.base, pen); keyAt.push({ ch: c2, ox: ox, row: kr.n }); }
    });
    penned('strokes', 'plan', sc, { view: view(rowS.n, (rowS2 || rowS).n), spots: keyAt });

    /* 4. the letters, a family at a time */
    var again = with_(pen, { v: 20 });
    groups.forEach(function (gr, gi) {
      sc = new Scribe(pk);
      /* the first of each letter is written at the pace it is learned at, and the ones after it at the pace of practice */
      gr.spots.forEach(function (sp) { writeGlyph(sc, m.g[sp.ch], sp.ox, rows[sp.row].base, sp.rep ? again : pen); sc.rest(sp.rep ? 90 : 160); });
      penned('fam' + gi, 'sketch', sc, { view: view(gr.spots[0].row, gr.spots[gr.spots.length - 1].row), spots: gr.spots, fam: gr.fam });
    });

    /* 5. the word */
    var wx = (MX - set.x0) * u, fast = with_(pen, { v: 11 });
    sc = new Scribe(pk); writeWord(sc, set, wx, rowW_.base, fast);
    penned('word', 'fill', sc, { view: view(rowW_.n), ox: wx, row: rowW_.n }, 16000);
    if (tid === 'full') {
      /* the white between the letters, shaded so that it can be compared */
      a0 = pk.n;
      for (i = 1; i < set.list.length; i++) gapLines(m, set, i, 0.42, function (x1, y1, x2, y2) { ruled(pk, wx + x1 * u, rowW_.base - y1 * u, wx + x2 * u, rowW_.base - y2 * u, 0.4, seed++); });
      step('gaps', 'fill', 'guide', a0, { tool: 'pencil', ms: 2600, view: view(rowW_.n) });
      sc = new Scribe(pk); writeWord(sc, set, wx, rowC.base, fast);
      penned('copy', 'polish', sc, { view: view(rowC.n), ox: wx, row: rowC.n }, 16000);
    }
    var lastR = rowC || rowW_;
    /* two pencils leave the two edges of every stroke: shading between them shows the letter a broad pen would have written */
    if (kind === 'twin' && tid !== 'quick') {
      sc = new Scribe(pk);
      set.list.forEach(function (it) { it.g.st.forEach(function (st) {
        var q2 = new Float32Array(st.n * 2), j2; for (j2 = 0; j2 < st.n; j2++) { q2[j2 * 2] = wx + (it.x + st.pts[j2 * 2]) * u; q2[j2 * 2 + 1] = lastR.base - st.pts[j2 * 2 + 1] * u; }
        sc.shade(q2, st.n, st.c, { u: u, v: 17, pa: st.pa == null ? m.pa : st.pa, tool: '2B', press: 0.5 });
      }); });
      part = sc.done();
      step('shade', 'polish', 'fill', part.a, { tool: 'shade', ms: Math.min(12000, Math.max(900, part.ms)), path: part.path, t0: part.t0, t1: part.t1, view: view(lastR.n) });
    }
    /* ink can have its pencil lines rubbed out from under it; writing in pencil cannot. Only the rows of the word are cleaned. */
    if (kind === 'broad' && tid !== 'quick') steps.push({ id: 'erase', stage: 'polish', role: 'guide', a: pk.n, b: pk.n, n: 0, erase: 0.1, tool: 'eraser', view: view(rowW_.n, lastR.n), box: [0, rowW_.y0, WS, lastR.y1] });
    /* how long each step takes on paper: by what it asks for, then made to add up to the minutes of the lesson */
    var wt = { base: 0.5, ladder: 0.6, lines: 0.45 * rows.length, angle: 1.4, strokes: 1.6, word: 1.6, gaps: 1.2, copy: 2.4, erase: 0.4, shade: 1.2 }, tot = 0, reps = REPS;
    steps.forEach(function (st) { st.wt = wt[st.id] != null ? wt[st.id] * (st.id === 'word' ? 0.6 + set.list.length * 0.14 : 1) : 0.5 + st.spots.length * 0.34; tot += st.wt; });
    steps.forEach(function (st) { st.min = st.wt / tot * (TIMES[tid].minutes - 0.6); delete st.wt; });
    return { w: WS, h: H, steps: steps, pack: pk.done(), strokes: pk.n, kind: 'hand', hand: m.id, tool: kind, time: tid, word: word, nib: u, pen: m.pa, slant: m.sl, x: X, asc: m.asc, desc: m.desc,
      rows: rows.map(function (r3) { return { y0: r3.y0, y1: r3.y1, base: r3.base, four: r3.four }; }), groups: groups.map(function (gr) { return { fam: gr.fam, list: gr.list }; }), keys: keys, reps: reps, mx: MX, wordAt: wx, wordRow: rowW_.n, zones: m.zones, ww: set.x1 - set.x0 };
  }


  /* ---------- a lesson in handwriting ----------
     Everyday writing with one pencil or pen, practised one quality at a time, as handwriting teachers set it: a first line
     written as always, the drills of the day, the letters, the word, a check, and the line written again to compare.
     o: { way: 'move' | 'shapes' | 'size' | 'spacing' | 'slant' | 'joins', word, time, seed }
     → as build gives. A step that has a figure says what it shows (fig). */
  var WAYS = { move: 1, shapes: 1, size: 1, spacing: 1, slant: 1, joins: 1 }, SMALL = 0.56;
  function practice(o) {
    o = o || {};
    var m = more(hand('script')), way = WAYS[o.way] ? o.way : 'move', tid = TIMES[o.time] ? o.time : 'study', word = wordFor({ way: way, word: o.word }) || 'anything';
    var pk = new P.Pack([], true), steps = [], seed = (o.seed || 5) * 131 + 7, set = setWord(m, word), MX = 1.5, u = clamp(WS / (Math.max(set.x1 - set.x0, 32.8) + MX * 2), UMINP, 21), rowW = WS / u - MX * 2;
    var pen = penOf('mono', u, m, null), rows = [], y = 0.8 * u, X = m.x, Q = tid === 'quick', FULL = tid === 'full', todo = [], i, a0;
    /* leaning lines are ruled where the lean is what is practised, closer together where it is the whole lesson */
    var lean = way === 'slant' ? 3.2 : way === 'shapes' || way === 'joins' ? 6.4 : 0;
    function with_(a, b) { var c = {}, q; for (q in a) c[q] = a[q]; for (q in b) c[q] = b[q]; return c; }
    /* a row of the sheet. kind: 1 one line, for writing of one's own; 2 the two lines small letters stand between; 4 all four.
       k: how large its writing is beside the rest. bare: only its baseline is ruled. */
    function row(kind, k, bare) {
      k = k || 1; var uu = u * k, top = kind === 4 ? m.asc + 0.95 : kind === 1 ? 3.6 : 1.3, bot = kind === 4 ? m.desc + 0.95 : kind === 1 ? 1.6 : 1.3;
      var r = { kind: kind, four: kind === 4, k: k, u: uu, bare: !!bare || kind === 1, y0: y, base: y + (top + X) * uu, y1: y + (top + X + bot) * uu, x: 0, n: rows.length, W: (WS - MX * 2 * u) / uu };
      rows.push(r); y = r.y1; return r;
    }
    function rule(r) {
      var x0 = MX * u * 0.55, x1 = WS - MX * u * 0.55, top = r.four ? X + m.asc : X + 0.9, bot = r.four ? m.desc : 0.9, uu = r.u, q;
      ruled(pk, x0, r.base, x1, r.base, 0.6, seed++);
      if (r.bare) return;
      ruled(pk, x0, r.base - X * uu, x1, r.base - X * uu, 0.6, seed++);
      if (r.four) { ruled(pk, x0, r.base - (X + m.asc) * uu, x1, r.base - (X + m.asc) * uu, 0.42, seed++); ruled(pk, x0, r.base + m.desc * uu, x1, r.base + m.desc * uu, 0.42, seed++); }
      if (lean) for (q = MX + 3.4; q < rowW + MX - 1; q += lean) ruled(pk, (q - bot * m.sl) * uu, r.base + bot * uu, (q + top * m.sl) * uu, r.base - top * uu, 0.34, seed++);
    }
    function step(id, stage, rl, a, extra) { var st = { id: id, stage: stage, role: rl, a: a, b: pk.n, n: pk.n - a }, q; for (q in extra) st[q] = extra[q]; steps.push(st); return st; }
    function view(a, b) { return [rows[a].y0, rows[b == null ? a : b].y1]; }
    function penned(id, stage, sc2, extra, cap) { var p2 = sc2.done(), e = { ms: Math.min(cap || 15000, Math.max(900, p2.ms)), path: p2.path, t0: p2.t0, t1: p2.t1, tool: 'pen' }, q; for (q in extra) e[q] = extra[q]; return step(id, stage, 'line', p2.a, e); }
    function place(r, gl, gapAfter) { if (r.x + (gl.x1 - gl.x0) > r.W + 0.01) return null; var ox = MX * u + (r.x - gl.x0) * r.u; r.x += gl.x1 - gl.x0 + gapAfter; return ox; }
    function penFor(r, v) { return r.k === 1 && !v ? pen : with_(pen, { u: r.u, nib: r.u, v: v || pen.v }); }
    /* things set out along rows of one kind, a new row begun when one is full: [{ g: a letter or drill | set: a word, gap, ch }] → where each goes */
    function flow(items, kind) {
      var r = row(kind), out = [];
      items.forEach(function (it) { var gl = it.g || it.set, ox = place(r, gl, it.gap); if (ox == null && r.x > 0) { r = row(kind); ox = place(r, gl, it.gap); } if (ox != null) out.push({ it: it, ch: it.ch, ox: ox, row: r.n }); });
      return out;
    }
    function write(sc2, sp, v, joinIt) { var r = rows[sp.row], p2 = penFor(r, v); if (sp.it.g) writeGlyph(sc2, sp.it.g, sp.ox, r.base, p2); else if (joinIt && sp.it.set.joined) writeStrokes(sc2, sp.it.set.joined, sp.ox, r.base, p2); else writeWord(sc2, sp.it.set, sp.ox, r.base, p2); }
    function rowsOf(spots) { return view(spots[0].row, spots[spots.length - 1].row); }
    /* a drill: the same thing as many times as a row holds, on one row, or on two in a long lesson */
    function drill(id, stage, key, o2) {
      o2 = o2 || {};
      var g = m.g[key], gw = g.x1 - g.x0, gap = o2.gap || 2.2, n = Math.max(1, Math.min(o2.max || 9, Math.floor((rowW + gap) / (gw + gap)))) * (FULL && !o2.once ? 2 : 1), items = [], q, spots;
      for (q = 0; q < n; q++) items.push({ g: g, gap: gap, ch: key });
      spots = flow(items, o2.four ? 4 : 2);
      todo.push(function () {
        var sc2 = new Scribe(pk);
        spots.forEach(function (sp) { write(sc2, sp, o2.v); sc2.rest(240); });
        penned(id, stage, sc2, { view: rowsOf(spots), spots: spots.map(function (sp) { return { ch: sp.ch, ox: sp.ox, row: sp.row }; }), fig: { t: 'keys', keys: [key] } });
      });
    }
    /* Short words side by side on four lines. The row of them is written so many times, each time on a row of its own.
       o2.most: the most rows one writing of them may take, and a word there is no room for is left out. o2.gap: between two. */
    function wordsRow(id, stage, list, reps, fig, joinIt, o2) {
      o2 = o2 || {};
      var gap = o2.gap || 2.6, lines = [[]], x = 0, spots = [], q, used = [];
      list.forEach(function (t) {
        var s2 = setWord(m, t), w = s2.x1 - s2.x0, ln = lines[lines.length - 1];
        if (w > rowW + 0.01) return;
        if (ln.length && x + w > rowW + 0.01) { if (lines.length >= (o2.most || 1)) return; ln = []; lines.push(ln); x = 0; }
        if (joinIt) s2.joined = joinUp(m, s2);
        ln.push({ set: s2, ch: t }); x += w + gap; used.push(t);
      });
      /* the words of a row are spread along it, though never further apart than reads as one row */
      lines.forEach(function (ln) { var sum = 0; ln.forEach(function (it) { sum += it.set.x1 - it.set.x0; }); ln.gap = ln.length > 1 ? Math.min(5.2, Math.max(gap, (rowW - sum) / (ln.length - 1))) : gap; });
      for (q = 0; q < reps; q++) lines.forEach(function (ln) { if (!ln.length) return; var r = row(4); ln.forEach(function (it) { var ox = place(r, it.set, ln.gap); if (ox == null) ox = place(r, it.set, 0); if (ox != null) spots.push({ it: it, ch: it.ch, ox: ox, row: r.n, rep: q }); }); });
      if (spots.length) todo.push(function () {
        var sc2 = new Scribe(pk), again = with_(pen, { v: 16 });
        spots.forEach(function (sp) { write(sc2, sp, sp.rep ? 16 : null, joinIt); sc2.rest(200); });
        penned(id, stage, sc2, { view: rowsOf(spots), spots: spots.map(function (sp) { return { ch: sp.ch, ox: sp.ox, row: sp.row }; }), fig: fig });
      });
      return used;
    }
    /* Letters in groups, each written so many times, side by side. A group there is no room left for starts a new row, and
       one too long for a row is shared out over the rows it takes, as evenly as it will go, so no letter is left alone. */
    function lettersRows(groups, REPS) {
      var RG = 0.8, LG = REPS > 1 ? 1.5 : 1.7, lr = row(4);
      groups.forEach(function (gr) {
        gr.spots = [];
        var nL = gr.list.length, ws = gr.list.map(function (c2) { return (m.g[c2].x1 - m.g[c2].x0) * REPS + RG * (REPS - 1); }), need = 0, R = 1, acc = 0, per = [], ri = 0, inRow = 0, q;
        ws.forEach(function (w, q2) { need += w + (q2 ? LG : 0); });
        if (lr.x > 0 && lr.x + need > rowW + 0.01) lr = row(4);
        ws.forEach(function (w) { if (acc > 0 && acc + w > rowW + 0.01) { R++; acc = 0; } acc += w + LG; });
        for (q = 0; q < R; q++) per.push(Math.floor(nL / R) + (q < nL % R ? 1 : 0));
        gr.list.forEach(function (c2, ci) {
          var gl = m.g[c2], r2, ox;
          if (lr.x > 0 && ((R > 1 && inRow >= per[ri]) || lr.x + ws[ci] > rowW + 0.01)) { lr = row(4); ri = Math.min(R - 1, ri + 1); inRow = 0; }
          for (r2 = 0; r2 < REPS; r2++) { ox = place(lr, gl, r2 < REPS - 1 ? RG : LG); if (ox == null) { lr = row(4); ox = place(lr, gl, r2 < REPS - 1 ? RG : LG); } gr.spots.push({ ch: c2, ox: ox, row: lr.n, rep: r2 }); }
          inRow++;
        });
        lr.x += 1.9;
      });
      todo.push(function () {
        var again = with_(pen, { v: 20 });
        groups.forEach(function (gr, gi) {
          var sc2 = new Scribe(pk);
          gr.spots.forEach(function (sp) { writeGlyph(sc2, m.g[sp.ch], sp.ox, rows[sp.row].base, sp.rep ? again : pen); sc2.rest(sp.rep ? 90 : 160); });
          penned('fam' + gi, 'sketch', sc2, { view: view(gr.spots[0].row, gr.spots[gr.spots.length - 1].row), spots: gr.spots, fam: gr.fam });
        });
      });
    }
    /* the letters of the word, each once, in the order of their families */
    var have = [], fams = [], Fm = m.fams, groups = [], keys = null, ch;
    for (i = 0; i < word.length; i++) { ch = word.charAt(i); if (ch !== ' ' && have.indexOf(ch) < 0) have.push(ch); }
    for (i = 0; i < Fm.length; i++) fams.push(Fm[i][1].split('').filter(function (c) { return have.indexOf(c) >= 0; }));
    function used(id) { for (var q = 0; q < Fm.length; q++) if (Fm[q][0] === id && fams[q].length) return true; return false; }
    function byFamily(lead) {
      var out = [];
      if (Q) return [{ fam: 'all', list: [].concat.apply([], fams) }];
      if (!FULL) { m.merge.forEach(function (mg) { var l = [], nm = []; mg.forEach(function (f) { for (var q = 0; q < Fm.length; q++) if (Fm[q][0] === f && fams[q].length) { l = l.concat(fams[q]); nm.push(f); } }); if (l.length) out.push({ fam: nm.join('+'), list: l }); }); return out; }
      fams.forEach(function (l, q) { if (!l.length) return; l = l.slice(); if (lead && l[0] !== Fm[q][1].charAt(0)) l.unshift(Fm[q][1].charAt(0)); out.push({ fam: Fm[q][0], list: l }); });
      return out;
    }
    function pick3() { var Z = m.zones, f = function (cs, d) { for (var z = 0; z < word.length; z++) if (cs.indexOf(word.charAt(z)) >= 0) return word.charAt(z); return d; }; return [f(Z.tall, 'd'), f(Z.small, 'a'), f(Z.tail, 'g')]; }

    /* the rows, top to bottom: the line written as always, the drills, the letters, the word, and the word again */
    var rB = row(1), reps = Q ? 1 : 2, pairs = [], lifts = [], t3;
    if (way === 'move') {
      drill('push', 'measure', 'push', { v: 17, max: 3 }); drill('ovals', 'measure', 'ovals', { v: 17, max: 3 });
      if (!Q) drill('rovals', 'measure', 'rovals', { v: 17, max: 3, once: true });
      drill('arcade', 'plan', 'arcade', { v: 12, max: 3, gap: 2.4 }); drill('garland', 'plan', 'garland', { v: 12, max: 3, gap: 2.4 });
      groups = FULL ? byFamily(false) : [{ fam: 'all', list: [].concat.apply([], fams) }]; lettersRows(groups, reps);
    } else if (way === 'shapes') {
      drill('downs', 'measure', 'downs', { max: 2, gap: 3, once: true });
      keys = ['stem', 'stem', 'stem']; m.keys.forEach(function (c2) { var f = famOf(c2, m); if (!Q || fams[f].length || ((m.also && m.also[c2]) || []).some(used)) keys.push(c2); });
      var kit = keys.map(function (c2, q) { return { g: m.g[c2], gap: c2 === 'stem' && keys[q + 1] === 'stem' ? 0.5 : 2, ch: c2 }; }), kw = 0, ksp, kh = 0, ka = 0, kb = 1e9;
      kit.forEach(function (it, q) { kw += it.g.x1 - it.g.x0 + (q < kit.length - 1 ? it.gap : 0); });
      if (kw <= rowW + 0.01) ksp = flow(kit, 2);
      else { kit.forEach(function (it, q) { ka += it.g.x1 - it.g.x0 + it.gap; if (it.ch !== 'stem' && q < kit.length - 1 && Math.abs(ka - kw / 2) < kb) { kb = Math.abs(ka - kw / 2); kh = q + 1; } }); ksp = flow(kit.slice(0, kh), 2).concat(flow(kit.slice(kh), 2)); }
      todo.push(function () { var sc2 = new Scribe(pk); ksp.forEach(function (sp) { write(sc2, sp); }); penned('strokes', 'plan', sc2, { view: rowsOf(ksp), spots: ksp.map(function (sp) { return { ch: sp.ch, ox: sp.ox, row: sp.row }; }) }); });
      groups = byFamily(true); lettersRows(groups, Q ? 1 : FULL ? 3 : 2);
    } else if (way === 'size') {
      t3 = pick3();
      wordsRow('trio', 'measure', [t3.join(''), t3.join('')], FULL ? 2 : 1, { t: 'zones', keys: t3 }, false, { gap: 2.2 });
      wordsRow('bodies', 'plan', ['adg', 'adg'], FULL ? 2 : 1, { t: 'keys', keys: ['a', 'd', 'g'] }, false, { gap: 2.2 });
      var Z = m.zones; [['small', Z.small], ['tall', Z.tall + 'ft'], ['tail', Z.tail]].forEach(function (z) { var l = have.filter(function (c) { return z[1].indexOf(c) >= 0; }); if (l.length) groups.push({ fam: z[0], list: l }); });
      lettersRows(groups, Q ? 1 : FULL ? 3 : 2);
    } else if (way === 'spacing') {
      drill('fence', 'measure', 'fence', { max: 2, gap: 3.2, once: true });
      /* two straight sides, a straight and a round, two round: the three kinds of pair. Then a word that is all downstrokes. */
      pairs = ['il', 'no', 'oc']; wordsRow('pairs', 'plan', pairs, FULL ? 3 : reps, { t: 'words', words: pairs }, false, { gap: 4.2 });
      wordsRow('rhythm', 'sketch', ['minim'], FULL ? 3 : reps, { t: 'words', words: ['minim'] });
    } else if (way === 'slant') {
      drill('downs', 'measure', 'downs', { max: 3, gap: 2.4 }); drill('talls', 'plan', 'talls', { max: 2, gap: 3, four: true });
      groups = FULL ? byFamily(false) : [{ fam: 'all', list: [].concat.apply([], fams) }]; lettersRows(groups, reps);
    } else {
      drill('saw', 'measure', 'saw', { v: 12, max: 2, gap: 3 });
      /* from the foot up on a slope: to a downstroke, over the top of a bowl, into the middle of e. Then from the top, across. */
      wordsRow('jd', 'plan', ['in', 'ia', 'ie', 'un', 'ha'], reps, { t: 'joined', words: ['in', 'ia', 'ie'] }, true, { most: FULL ? 2 : 1 });
      wordsRow('jh', 'plan', ['on', 'vi', 're', 'ti', 'wa'], reps, { t: 'joined', words: ['on', 'vi', 're'] }, true, { most: FULL ? 2 : 1 });
      /* the pairs of this word that join, each once */
      var js = joinUp(m, set), seenP = {}, mine = []; js.pairs.forEach(function (pr) { if (!seenP[pr]) { seenP[pr] = 1; mine.push(pr); } });
      lifts = js.lifts.filter(function (pr, q) { return js.lifts.indexOf(pr) === q; });
      if (!mine.length) mine = ['an', 'di', 'on'];
      pairs = wordsRow('own', 'sketch', mine, reps, { t: 'joined', words: mine.slice(0, 3) }, true, { most: FULL ? 2 : 1 });
    }
    var joinIt = way === 'joins', rW = row(4), rA = row(4), rS = Q ? null : row(4, SMALL, true), wx = (MX - set.x0) * u, fast = with_(pen, { v: 11 });
    if (joinIt) set.joined = joinUp(m, set);
    function writeIt(sc2, r) { var p2 = r.k === 1 ? fast : with_(fast, { u: r.u, nib: r.u }); if (joinIt) writeStrokes(sc2, set.joined, wx, r.base, p2); else writeWord(sc2, set, MX * u - set.x0 * r.u, r.base, p2); }

    /* 1. the line written as always, then the rows ruled */
    a0 = pk.n; rule(rB);
    step('before', 'paper', 'guide', a0, { tool: 'pencil', ms: 1500, view: view(0) });
    var r4 = null, seen; rows.forEach(function (r) { if (!r4 && r.four && !r.bare && r.n > 1) r4 = r; });
    a0 = pk.n; rule(rows[1]); if (r4) rule(r4); seen = pk.n;
    rows.forEach(function (r, q) { if (q > 1 && r !== r4) rule(r); });
    var skip = new Uint8Array(pk.n - a0); for (i = seen - a0; i < skip.length; i++) skip[i] = 1;
    step('lines', 'paper', 'guide', a0, { tool: 'pencil', ms: Math.min(9000, 900 + (seen - a0) * 520), skip: skip, view: view(1, r4 ? r4.n : 1), shown: seen - a0, fig: { t: 'lines' } });
    /* 2. the drills and the letters */
    todo.forEach(function (f) { f(); });
    /* 3. the word, and what it is checked by */
    var sc = new Scribe(pk); writeIt(sc, rW);
    penned('word', 'fill', sc, { view: view(rW.n), ox: wx, row: rW.n, fig: way === 'spacing' ? { t: 'words', words: [word] } : way === 'slant' ? { t: 'through' } : way === 'joins' ? { t: 'joined', words: [word], whole: true } : null }, 16000);
    if (way === 'spacing') {
      a0 = pk.n;
      for (i = 1; i < set.list.length; i++) gapLines(m, set, i, 0.42, function (x1, y1, x2, y2) { ruled(pk, wx + x1 * u, rW.base - y1 * u, wx + x2 * u, rW.base - y2 * u, 0.4, seed++); });
      step('gaps', 'fill', 'guide', a0, { tool: 'pencil', ms: 2600, view: view(rW.n), fig: { t: 'words', words: [word] } });
    }
    if (way === 'slant') {
      a0 = pk.n;
      set.list.forEach(function (it) { stemsOf(m, it.g).forEach(function (sm) { var ya = Math.min(sm[1], 0) - 1.4, yb = Math.max(sm[2], X) + 1.4; ruled(pk, wx + (it.x + sm[0] + ya * m.sl) * u, rW.base - ya * u, wx + (it.x + sm[0] + yb * m.sl) * u, rW.base - yb * u, 0.5, seed++); }); });
      step('through', 'fill', 'guide', a0, { tool: 'pencil', ms: Math.min(6000, 900 + (pk.n - a0) * 420), view: view(rW.n), fig: { t: 'through' } });
    }
    /* 4. the same line again, and once more at the size of everyday writing */
    sc = new Scribe(pk); writeIt(sc, rA);
    penned('after', 'polish', sc, { view: view(rA.n), ox: wx, row: rA.n }, 16000);
    if (rS) { sc = new Scribe(pk); writeIt(sc, rS); penned('small', 'polish', sc, { view: view(rS.n), ox: wx, row: rS.n }, 9000); }

    var H = Math.ceil(y + 0.8 * u), wt = { before: 0.9, lines: 0.3 * rows.length, word: 1.6, gaps: 1.2, through: 1.1, after: 1.9, small: 1.2, strokes: 1.6 }, tot = 0;
    steps.forEach(function (st) { st.wt = wt[st.id] != null ? wt[st.id] * (st.id === 'word' || st.id === 'after' ? 0.6 + set.list.length * 0.14 : 1) : /^fam/.test(st.id) ? 0.5 + st.spots.length * 0.34 : 0.7 + (st.spots ? st.spots.length * 0.3 : 0.6); tot += st.wt; });
    steps.forEach(function (st) { st.min = st.wt / tot * (TIMES[tid].minutes - 0.6); delete st.wt; });
    return { w: WS, h: H, steps: steps, pack: pk.done(), strokes: pk.n, kind: 'hand', hand: m.id, way: way, tool: 'mono', time: tid, word: word, nib: u, pen: m.pa, slant: m.sl, x: X, asc: m.asc, desc: m.desc,
      rows: rows.map(function (r3) { return { y0: r3.y0, y1: r3.y1, base: r3.base, four: r3.four, kind: r3.kind, k: r3.k }; }), groups: groups.map(function (gr) { return { fam: gr.fam, list: gr.list }; }), keys: keys || ['stem'], reps: reps, mx: MX, wordAt: wx, wordRow: rW.n, pairs: pairs, lifts: lifts, trio: t3 || null, lean: lean, zones: m.zones, ww: set.x1 - set.x0 };
  }
  /* strokes already set out along a line (see joinUp), written with their first origin at (ox, base) */
  function writeStrokes(sc, js, ox, base, o) {
    js.st.forEach(function (st) { var q = new Float32Array(st.n * 2), j; for (j = 0; j < st.n; j++) { q[j * 2] = ox + st.pts[j * 2] * o.u; q[j * 2 + 1] = base - st.pts[j * 2 + 1] * o.u; } sc.stroke(q, st.n, st.c, o); });
  }
  /* A word set by setWord, written joined: the same letters in the same places, each pair that joins written without a lift.
     → { st: the strokes in the order they are written (as a letter's are, the slant on), pairs: the pairs that join,
     marks: the line of each join by itself, lifts: the pairs between which the pen is lifted } */
  function joinUp(m, set) {
    var JS = m.joined || (m.joined = m.joins ? m.joins() : null), st = [], pairs = [], marks = [], lifts = [], cur = null, dots = [];
    function shift(def, x) { return def.map(function (nd) { if (nd === '|') return nd; var c = nd.slice(); c[0] += x; return c; }); }
    function last(def) { var q = def.length - 1; while (def[q] === '|') q--; return def[q]; }
    function flush() { if (cur) st.push(cur); cur = null; dots.forEach(function (d) { st.push(d); }); dots = []; }
    var K = m.k || 1, B0 = m.b0 || 0;
    function done(def) { var tr = trace(def, 0.05), n = tr.x.length, pts = new Float32Array(n * 2), j, y; for (j = 0; j < n; j++) { y = (tr.y[j] - B0) * K; pts[j * 2] = tr.x[j] * K + y * m.sl; pts[j * 2 + 1] = y; } return { pts: pts, n: n, c: tr.c, f: tr.f }; }
    if (!JS) { set.list.forEach(function (it) { it.g.st.forEach(function (s2) { var q = new Float32Array(s2.n * 2), j; for (j = 0; j < s2.n; j++) { q[j * 2] = it.x + s2.pts[j * 2]; q[j * 2 + 1] = s2.pts[j * 2 + 1]; } st.push({ pts: q, n: s2.n, c: s2.c, f: s2.f }); }); }); return { st: st, pairs: pairs, marks: marks }; }
    /* which pairs join: neither a space between them, nor a letter that is left with a lift or begun afresh */
    function how(q) {
      var a = set.list[q], b = set.list[q + 1], A, B2, s1, s2, jn;
      if (!a || !b || b.sp) return null;
      A = JS.J[a.ch]; B2 = JS.J[b.ch]; if (!A || !B2 || !A.o || !B2.i) return null;
      s1 = A.s(false, true); s2 = B2.s(true, false);
      jn = JS.joint(A.o, B2.i, last(shift(s1[s1.length - 1], a.x / K)), shift([s2[0][0]], b.x / K)[0], B2.up);
      return jn;
    }
    var hows = set.list.map(function (it, q) { return how(q); });
    hows.forEach(function (hw, q) { var b = set.list[q + 1]; if (!hw && b && !b.sp) lifts.push(set.list[q].ch + b.ch); });
    set.list.forEach(function (it, q) {
      var sp = JS.J[it.ch], jin = q > 0 ? hows[q - 1] : null, jout = hows[q], ss, k, a;
      if (!sp) { flush(); it.g.st.forEach(function (s2) { var d = [], j; for (j = 0; j < s2.n; j++) d.push([(it.x + s2.pts[j * 2] - s2.pts[j * 2 + 1] * m.sl) / K, s2.pts[j * 2 + 1] / K + B0, null]); st.push(d); }); return; }
      ss = sp.s(!!jin, !!jout).map(function (d) { return shift(d, it.x / K); });
      if (jin && cur) {
        a = last(cur); marks.push([a].concat(jin[0])); pairs.push(set.list[q - 1].ch + it.ch);
        cur = jin[1] ? cat(cur, jin[0], '|', ss[0]) : cat(cur, jin[0], ss[0]);
      } else { flush(); cur = ss[0]; }
      for (k = 1; k < ss.length; k++) { flush(); cur = ss[k]; }
      if (sp.dot) dots.push(shift(sp.dot, it.x / K));
      if (!jout) flush();
    });
    flush();
    return { st: st.map(done), pairs: pairs, marks: marks.map(done), lifts: lifts };
  }

  /* ---------- a line of writing by itself ----------
     A word on its four lines, for a card in the library or to choose a tool by. o: { hand, word, tool, ink, w: px across,
     pad: widths of the nib left clear at each side, max: the widest nib in px, lines: false for none | 'base' for the
     baseline alone, joined: written joined where the hand has joins, rough: a number, for the word as an unpractised hand
     writes it, seed }
     → as build gives, in two steps: the lines, then the word with the way of the pen. */
  function sample(o) {
    o = o || {};
    var m = hand(o.hand), kind = o.tool === 'twin' || o.tool === 'mono' ? o.tool : 'broad', word = clean(o.word, m) || 'anything', set = setWord(m, word), W = o.w || 360, MX = o.pad == null ? 1.6 : o.pad;
    var u = clamp(W / (set.x1 - set.x0 + MX * 2), 3, o.max || 40), X = m.x, top = m.asc + 0.9, bot = m.desc + 0.9, base = (top + X) * u, H = Math.ceil((top + X + bot) * u), pk = new P.Pack([]), seed = (o.seed || 3) * 71 + 5, steps = [], q, x0 = 0.5 * u, x1 = W - 0.5 * u, sc, wx, p2;
    if (o.lines === 'base') ruled(pk, x0, base, x1, base, 0.6, seed++);
    else if (o.lines !== false) {
      ruled(pk, x0, base, x1, base, 0.6, seed++); ruled(pk, x0, base - X * u, x1, base - X * u, 0.6, seed++);
      ruled(pk, x0, base - (X + m.asc) * u, x1, base - (X + m.asc) * u, 0.42, seed++); ruled(pk, x0, base + m.desc * u, x1, base + m.desc * u, 0.42, seed++);
      if (m.sl > 0.01) for (q = 2.6; q < W / u - 1; q += 6.4) ruled(pk, (q - (m.desc + 0.5) * m.sl) * u, base + (m.desc + 0.5) * u, (q + (X + m.asc + 0.5) * m.sl) * u, base - (X + m.asc + 0.5) * u, 0.34, seed++);
    }
    steps.push({ id: 'lines', stage: 'paper', role: 'guide', a: 0, b: pk.n, n: pk.n });
    sc = new Scribe(pk); wx = (W - (set.x1 - set.x0) * u) / 2 - set.x0 * u;
    if (o.rough) writeRough(sc, m, set, wx, base, penOf(kind, u, m, o.ink), o.rough, { w: W / u - 1.4, up: X + m.asc + 0.6, down: m.desc + 0.6 });
    else if (o.joined && m.joins) writeStrokes(sc, joinUp(m, set), wx, base, penOf(kind, u, m, o.ink));
    else writeWord(sc, set, wx, base, penOf(kind, u, m, o.ink));
    p2 = sc.done();
    steps.push({ id: 'word', stage: 'fill', role: kind === 'broad' ? 'fill' : 'line', a: p2.a, b: p2.b, n: p2.b - p2.a, ms: p2.ms, path: p2.path, t0: p2.t0, t1: p2.t1, tool: 'pen' });
    return { w: W, h: H, steps: steps, pack: pk.done(), strokes: pk.n, kind: 'hand', hand: m.id, tool: kind, word: word, nib: u, pen: m.pa, base: base, ww: set.x1 - set.x0 };
  }
  /* A word as an unpractised hand writes it: each letter a little too large or too small, off the line and leaning its own
     way, the gaps between them uneven, and the line climbing. The letters are the hand's own; only how they sit is off,
     which is what practice puts right. seed: which such hand. lim: { w, up, down }, the room there is for it in nib widths:
     across, above the baseline and below it. It is made smaller as a whole when it would not fit. */
  function writeRough(sc, m, set, ox, base, o, seed, lim) {
    var r = P.rng(seed * 977 + 31), n = set.list.length, at = [], x = 0, rise = 0, x0 = 1e9, x1 = -1e9, up = 0, down = 0, f = 1, i, it, sy, sx, sh, dy, st, q, j, px, py, k, o2, off;
    for (i = 0; i < n; i++) {
      it = set.list[i];
      sy = 0.8 + r() * 0.46; sx = sy * (0.86 + r() * 0.3); sh = (r() - 0.4) * 0.34; rise += (r() - 0.36) * 0.2; dy = (r() - 0.5) * 0.7 + rise;
      if (i) x += (it.x - set.list[i - 1].x) * (0.86 + r() * 0.46);
      at.push({ x: x, sx: sx, sy: sy, sh: sh, dy: dy });
      x0 = Math.min(x0, x + it.g.x0 * sx); x1 = Math.max(x1, x + it.g.x1 * sx + 0.6);
      it.g.st.forEach(function (s2) { for (j = 0; j < s2.n; j++) { py = s2.pts[j * 2 + 1] * sy + dy; if (py > up) up = py; if (-py > down) down = -py; } });
    }
    if (lim) f = Math.min(1, lim.w / (x1 - x0), up > 0 ? lim.up / up : 1, down > 0 ? lim.down / down : 1);
    if (f < 1) { for (i = 0; i < n; i++) { k = at[i]; k.x *= f; k.sx *= f; k.sy *= f; k.dy *= f; } x0 *= f; x1 *= f; }
    /* it takes the place the word itself would, by its middle */
    off = (set.x0 + set.x1) / 2 - (x0 + x1) / 2;
    for (i = 0; i < n; i++) {
      it = set.list[i]; k = at[i];
      it.g.st.forEach(function (s2) {
        q = new Float32Array(s2.n * 2);
        for (j = 0; j < s2.n; j++) { py = s2.pts[j * 2 + 1]; px = s2.pts[j * 2] - py * m.sl; q[j * 2] = ox + (off + k.x + px * k.sx + py * k.sy * (m.sl + k.sh)) * o.u; q[j * 2 + 1] = base - (py * k.sy + k.dy) * o.u; }
        if (s2.pa != null && o.kind !== 'mono') { o2 = {}; for (st in o) o2[st] = o[st]; o2.pa = s2.pa; } else o2 = o;
        sc.stroke(q, s2.n, s2.c, o2);
      });
    }
  }

  /* ---------- a way of practising, shown small ----------
     The word as that way looks at it, to choose a way by eye. o: { way, word, w: px across, max: the most px to a unit, seed }
     → as sample gives, in three steps: the lines, the writing with the way of the pencil, and what is marked on it in wine. */
  function emblem(o) {
    o = o || {};
    var way = WAYS[o.way] ? o.way : 'move', m = more(hand('script')), word = clean(o.word, m) || 'anything', W = o.w || 264, X = m.x, pk = new P.Pack([]), seed = (o.seed || 3) * 53 + 11, steps = [], set = setWord(m, word), PD = o.pad == null ? 1.4 : o.pad;
    var drill = way === 'move' ? ['push', 'ovals', 'arcade'] : way === 'shapes' ? ['stem', 'n', 'u', 'a', 'o'] : null, items = [], wd = 0, u, base, H, top, bot, ox, a0, sc, pen, p2, js = null, i, nrm = Math.hypot(1, m.sl);
    if (drill) { drill.forEach(function (k, q) { var g = m.g[k]; items.push({ g: g, x: wd - g.x0 }); wd += g.x1 - g.x0 + (q < drill.length - 1 ? (way === 'move' ? 2.6 : 1.7) : 0); }); top = 1.5; bot = 1.5; }
    else { wd = set.x1 - set.x0 + (way === 'size' ? 2.2 : 0); top = m.asc + 0.8; bot = m.desc + 0.8; }
    u = clamp(W / (wd + PD * 2), 2.5, o.max || 12); base = (top + X) * u; H = Math.ceil((top + X + bot) * u);
    ruled(pk, 0.4 * u, base, W - 0.4 * u, base, 0.6, seed++); ruled(pk, 0.4 * u, base - X * u, W - 0.4 * u, base - X * u, 0.6, seed++);
    if (!drill) { ruled(pk, 0.4 * u, base - (X + m.asc) * u, W - 0.4 * u, base - (X + m.asc) * u, 0.42, seed++); ruled(pk, 0.4 * u, base + m.desc * u, W - 0.4 * u, base + m.desc * u, 0.42, seed++); }
    steps.push({ id: 'lines', stage: 'paper', role: 'guide', a: 0, b: pk.n, n: pk.n });
    ox = (W - wd * u) / 2 + (drill ? 0 : (way === 'size' ? 2.2 * u : 0) - set.x0 * u);
    sc = new Scribe(pk); pen = penOf('mono', u, m, null);
    if (drill) items.forEach(function (it) { writeGlyph(sc, it.g, ox + it.x * u, base, pen); });
    else if (way === 'joins') { js = joinUp(m, set); writeStrokes(sc, js, ox, base, pen); }
    else writeWord(sc, set, ox, base, pen);
    p2 = sc.done();
    steps.push({ id: 'word', stage: 'fill', role: 'line', a: p2.a, b: p2.b, n: p2.b - p2.a, ms: p2.ms, path: p2.path, t0: p2.t0, t1: p2.t1, tool: 'pen' });
    a0 = pk.n;
    function wl(x1, y1, x2, y2, press) { var pts = P.human(P.line(x1, y1, x2, y2), { press: press || 0.7, wobble: 0.08, taper: 2, seed: seed++, step: 1.6 }), q; pk.begin(pk.toolIndex(WINE), 1); for (q = 0; q < pts.length; q++) pk.pt(pts[q].x, pts[q].y, pts[q].p); pk.end(); }
    function arrow(x, y, dx, dy, hh) { var d = Math.hypot(dx, dy) || 1, nx; dx /= d; dy /= d; nx = -dy; wl(x, y, x - dx * hh + nx * hh * 0.55, y - dy * hh + dx * hh * 0.55, 0.9); wl(x, y, x - dx * hh - nx * hh * 0.55, y - dy * hh - dx * hh * 0.55, 0.9); }
    if (way === 'spacing') for (i = 1; i < set.list.length; i++) gapLines(m, set, i, 0.5, function (x1, y1, x2, y2) { wl(ox + x1 * u, base - y1 * u, ox + x2 * u, base - y2 * u, 0.6); });
    if (way === 'slant') set.list.forEach(function (it) { stemsOf(m, it.g).forEach(function (sm) { var ya = Math.min(sm[1], 0) - 1.2, yb = Math.max(sm[2], X) + 1.2; wl(ox + (it.x + sm[0] + ya * m.sl) * u, base - ya * u, ox + (it.x + sm[0] + yb * m.sl) * u, base - yb * u, 0.62); }); });
    if (way === 'joins') js.marks.forEach(function (st) { var q; pk.begin(pk.toolIndex(WINE), 1); for (q = 0; q < st.n; q++) pk.pt(ox + st.pts[q * 2] * u, base - st.pts[q * 2 + 1] * u, 0.92); pk.end(); });
    if (way === 'size') {
      /* the three heights, measured off beside the word */
      var xm = ox + (set.x0 - 1.5) * u, at = [-m.desc, 0, X, X + m.asc];
      wl(xm - m.desc * m.sl * u, base + m.desc * u, xm + (X + m.asc) * m.sl * u, base - (X + m.asc) * u, 0.7);
      at.forEach(function (v) { wl(xm + v * m.sl * u - 0.55 * u, base - v * u, xm + v * m.sl * u + 0.55 * u, base - v * u, 0.85); });
    }
    if (drill) items.forEach(function (it) { it.g.st.forEach(function (st) { var n = st.n, bx = ox + (it.x + st.pts[n * 2 - 2]) * u, by = base - st.pts[n * 2 - 1] * u, k = Math.max(0, n - 5); if (it.g.st.length > 3) return; arrow(bx, by, st.pts[n * 2 - 2] - st.pts[k * 2], -(st.pts[n * 2 - 1] - st.pts[k * 2 + 1]), Math.max(4, 0.8 * u)); }); });
    steps.push({ id: 'marks', stage: 'fill', role: 'line', a: a0, b: pk.n, n: pk.n - a0 });
    return { w: W, h: H, steps: steps, pack: pk.done(), strokes: pk.n, kind: 'hand', hand: m.id, way: way, tool: 'mono', word: word, nib: u, pen: m.pa, base: base, ww: set.x1 - set.x0 };
  }

  /* ---------- the figure of a step ----------
     What a step is about, drawn large beside its words: the letters with the order and the direction of their strokes,
     the lines with their names, the nib at its angle. The letters are in graphite, the way of the pen in a wine pencil.
     L: a lesson. id: the step. W: px across. Hmax: the most px it may be high.
     → { w, h, pack, parts: [{ role: 'guide' | 'body' | 'line' | 'mark', a, b }], labels: [{ x, y, t, al: 'l' | 'r' | 'c' }] }, or null for a step with no figure. */
  var WINE = { base: 'HB', rgb: [110, 24, 46], tip: 1.6, film: 0.62, cov: [0.46, 1], flow: 0.9, gamma: 0.9 };
  /* the numbers the strokes are given, as lines: each in a box 1 wide and 1.5 high. [curved, points] */
  var DIGIT = {
    1: [[0, [[0.22, 0.42], [0.56, 0.04], [0.56, 1.5]]]],
    2: [[1, [[0.1, 0.38], [0.3, 0.08], [0.62, 0.04], [0.86, 0.3], [0.78, 0.66], [0.1, 1.5]]], [0, [[0.1, 1.5], [0.95, 1.5]]]],
    3: [[1, [[0.12, 0.22], [0.46, 0.03], [0.82, 0.24], [0.76, 0.58], [0.4, 0.72]]], [1, [[0.4, 0.72], [0.82, 0.9], [0.86, 1.24], [0.5, 1.5], [0.08, 1.3]]]],
    4: [[0, [[0.72, 1.5], [0.72, 0.04], [0.05, 1.06], [0.98, 1.06]]]],
    5: [[0, [[0.86, 0.05], [0.24, 0.05], [0.16, 0.66]]], [1, [[0.16, 0.66], [0.5, 0.54], [0.86, 0.82], [0.82, 1.28], [0.46, 1.5], [0.1, 1.32]]]]
  };
  function figure(L, id, W, Hmax) {
    var m = hand(L.hand), kind = L.tool, X = m.x, pk = new P.Pack([]), parts = [], labels = [], role = null, a0 = 0, seed = 911, st = null, i, h = 0, wy = WAYS[L.way] ? L.way : null, fg;
    for (i = 0; i < L.steps.length; i++) if (L.steps[i].id === id) st = L.steps[i];
    if (!st) return null;
    if (wy) more(m);
    fg = st.fig || null;
    function to(r) { if (r === role) return; if (role && pk.n > a0) parts.push({ role: role, a: a0, b: pk.n }); role = r; a0 = pk.n; }
    function mk(pts, tool, press, o) { o = o || {}; var hm = P.human(pts, { press: press, wobble: o.wob == null ? 0.12 : o.wob, taper: o.taper == null ? 3 : o.taper, seed: seed++, step: o.step || 1.8 }), q; pk.begin(pk.toolIndex(tool), 1); for (q = 0; q < hm.length; q++) pk.pt(hm[q].x, hm[q].y, hm[q].p); pk.end(); }
    function ln(x1, y1, x2, y2, tool, press, o) { mk(P.line(x1, y1, x2, y2), tool, press, o); }
    function rule(x1, y1, x2, y2, press) { to('guide'); ruled(pk, x1, y1, x2, y2, press, seed++); }
    function dashed(x1, y1, x2, y2, press) { var d = Math.hypot(x2 - x1, y2 - y1), n = Math.max(1, Math.round(d / 13)), q; for (q = 0; q < n; q++) rule(x1 + (x2 - x1) * q / n, y1 + (y2 - y1) * q / n, x1 + (x2 - x1) * (q + 0.56) / n, y1 + (y2 - y1) * (q + 0.56) / n, press); }
    function label(x, y, t, al) { labels.push({ x: x, y: y, t: t, al: al || 'l' }); }
    /* a letter as the tool leaves it, in pencil: a broad nib's stroke as hatching that runs along it */
    function mark(q, n, u, pa) {
      if (kind === 'broad') { to('body'); lay(pk, q, n, { kind: 'broad', nib: u, pa: pa == null ? m.pa : pa, tool: 'HB', press: 0.6, fine: 2.5 }); }
      else { to('line'); lay(pk, q, n, { kind: kind, nib: u, pa: pa == null ? m.pa : pa, tool: '2B', press: 0.8 }); }
    }
    function body(g, ox, base, u) {
      g.st.forEach(function (s2) { var q = new Float32Array(s2.n * 2), j; for (j = 0; j < s2.n; j++) { q[j * 2] = ox + s2.pts[j * 2] * u; q[j * 2 + 1] = base - s2.pts[j * 2 + 1] * u; } mark(q, s2.n, u, s2.pa); });
    }
    function head(x, y, dx, dy, hh) { var nx = -dy, ny = dx; ln(x, y, x - dx * hh + nx * hh * 0.52, y - dy * hh + ny * hh * 0.52, WINE, 0.9, { taper: 1, wob: 0.04, step: 1.2 }); ln(x, y, x - dx * hh - nx * hh * 0.52, y - dy * hh - ny * hh * 0.52, WINE, 0.9, { taper: 1, wob: 0.04, step: 1.2 }); }
    function digit(n, cx, cy, s) { (DIGIT[n] || []).forEach(function (sg) { var pts = sg[1].map(function (p2) { return { x: cx + (p2[0] - 0.5) * s, y: cy + (p2[1] - 0.75) * s }; }); mk(sg[0] ? P.spline(pts, false, 7) : pts, WINE, 0.95, { taper: 1, wob: 0.03, step: 1.1 }); }); }
    /* the way of the pen through a letter: a line down the middle of each stroke, from a dot where it starts to an arrow where it ends */
    function way(g, ox, base, u, numbered) {
      to('mark');
      var all = [], placed = [], j;
      g.st.forEach(function (s2) { for (j = 0; j < s2.n; j += 5) all.push(ox + s2.pts[j * 2] * u, base - s2.pts[j * 2 + 1] * u); });
      g.st.forEach(function (s2, si) {
        var n = s2.n, pts = [], len = 0, cum = [0], x, y, px = 0, py = 0, k, q, best = null, ang, cx, cy, md, sc2, d0x, d0y, dl;
        for (j = 0; j < n; j++) { x = ox + s2.pts[j * 2] * u; y = base - s2.pts[j * 2 + 1] * u; if (j) { len += Math.hypot(x - px, y - py); cum.push(len); } px = x; py = y; pts.push({ x: x, y: y }); }
        if (kind !== 'mono') mk(pts, WINE, 0.6, { taper: 2, wob: 0.04, step: 1.6 });
        mk(P.arc(pts[0].x, pts[0].y, 0.12 * u, 0.12 * u, 0, 6.6), WINE, 0.95, { taper: 0, wob: 0, step: 0.9 });
        (len > 8 * u ? [0.3, 0.68, 1] : len > 3.6 * u ? [0.55, 1] : [1]).forEach(function (f) {
          var tgt = f * len, a, b, d; k = 0; while (k < n - 1 && cum[k] < tgt) k++; k = Math.max(3, Math.min(n - 1, k));
          if (f < 1 && s2.c.some(function (c) { return Math.abs(cum[c] - tgt) < 0.9 * u; })) return;
          a = pts[Math.max(0, k - 4)]; b = pts[k]; d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
          head(b.x, b.y, (b.x - a.x) / d, (b.y - a.y) / d, (f === 1 ? 0.5 : 0.42) * u);
        });
        if (!numbered) return;
        /* its number goes beside where it starts, in whichever place is clearest of the letter and of the other numbers */
        q = pts[Math.min(n - 1, 6)]; d0x = q.x - pts[0].x; d0y = q.y - pts[0].y; dl = Math.hypot(d0x, d0y) || 1;
        for (k = 0; k < 12; k++) {
          ang = k * Math.PI / 6; cx = pts[0].x + Math.cos(ang) * 1.05 * u; cy = pts[0].y + Math.sin(ang) * 1.05 * u; md = 1e9;
          for (q = 0; q < all.length; q += 2) md = Math.min(md, Math.hypot(all[q] - cx, all[q + 1] - cy));
          placed.forEach(function (pp) { md = Math.min(md, Math.hypot(pp[0] - cx, pp[1] - cy) * 0.7); });
          sc2 = Math.min(md, 1.25 * u) - 0.22 * u * (Math.cos(ang) * d0x + Math.sin(ang) * d0y) / dl;
          if (!best || sc2 > best[0]) best = [sc2, cx, cy];
        }
        placed.push([best[1], best[2]]); digit(si + 1, best[1], best[2], 0.6 * u);
      });
    }
    /* letters set out in rows, as large as the room allows */
    function fit(keys, gap, lab) {
      var u, rows, k, g, wA, hT, PAD = 8, lo, hi, md, r2, q;
      function wrap(lim) {
        var rs = [], r = null, gw;
        for (k = 0; k < keys.length; k++) {
          g = m.g[keys[k]]; gw = g.x1 - g.x0;
          if (!r || r.w + gap + gw > lim) { if (gw > lim) return null; r = { items: [], w: -gap, top: 1.3, bot: 0.6 }; rs.push(r); }
          r.items.push({ key: keys[k], g: g, x: r.w + gap - g.x0 }); r.w += gap + gw;
          r.top = Math.max(r.top, g.y1 - X + 1.35); r.bot = Math.max(r.bot, -g.y0 + 0.5);
        }
        return rs;
      }
      for (u = Math.min(34, W / 6); u >= 5; u -= 0.5) {
        wA = (W - PAD * 2) / u; rows = wrap(wA);
        if (!rows) continue;
        /* the same number of rows, as alike in length as they will go */
        if (rows.length > 1) { lo = 0; hi = wA; for (q = 0; q < 12; q++) { md = (lo + hi) / 2; r2 = wrap(md); if (r2 && r2.length <= rows.length) { hi = md; rows = r2; } else lo = md; } }
        hT = 0; rows.forEach(function (r3) { r3.h = (r3.top + X + r3.bot) * u + (lab ? 22 : 0); hT += r3.h; });
        if (hT <= Hmax) return { u: u, rows: rows, h: hT };
      }
      return null;
    }
    function letters(keys, numbered, names) {
      var f = fit(keys, 1.9, !!names), y = 0; if (!f) return 0;
      f.rows.forEach(function (r) {
        var u = f.u, ox0 = (W - r.w * u) / 2, base = y + (r.top + X) * u, xa = Math.max(3, ox0 - 0.9 * u), xb = Math.min(W - 3, ox0 + (r.w + 0.9) * u);
        rule(xa, base, xb, base, 0.6); rule(xa, base - X * u, xb, base - X * u, 0.6);
        if (r.top > 0.6 * m.asc) rule(xa, base - (X + m.asc) * u, xb, base - (X + m.asc) * u, 0.4);
        if (r.bot > 0.6 * m.desc) rule(xa, base + m.desc * u, xb, base + m.desc * u, 0.4);
        r.items.forEach(function (it) { body(it.g, ox0 + it.x * u, base, u); });
        r.items.forEach(function (it) { way(it.g, ox0 + it.x * u, base, u, numbered && it.g.st.length > 1); if (names && names[it.key]) label(ox0 + (it.x + (it.g.x0 + it.g.x1) / 2) * u, base + r.bot * u + 11, names[it.key], 'c'); });
        y += r.h;
      });
      return y;
    }
    function uniq(a) { return a.filter(function (v, q) { return a.indexOf(v) === q; }); }
    var u, base, x0, k, xx, yy, q, set, g, n2, e1x, e1y, dxx, dyy, ox;
    /* Words side by side on their lines, and what is looked at in them marked in the wine pencil. how: 'gaps' the white between
       the letters shaded | 'through' a line through every downstroke | 'joined' the words written joined, each join marked. */
    function words(list, how) {
      var sets = list.map(function (t) { var s2 = setWord(m, t); if (how === 'joined') s2.js = joinUp(m, s2); return s2; }), GP = 3.2, wd = 0, tall = false, deep = false, top, bot, u2, base2, x2, ext = how === 'through' ? 1.3 : 0;
      sets.forEach(function (s2, q2) { wd += s2.x1 - s2.x0 + (q2 ? GP : 0); if (s2.y1 > X + 3) tall = true; if (s2.y0 < -3) deep = true; });
      top = Math.max((tall ? m.asc : 2.2) + 0.5, ext ? (tall ? m.asc : 0) + ext + 0.4 : 0); bot = Math.max((deep ? m.desc : 0.7) + 0.5, ext ? (deep ? m.desc : 0) + ext + 0.4 : 0);
      u2 = Math.min(26, (W - 16) / (wd + 1), Hmax / (top + X + bot)); base2 = (top + X) * u2; x2 = (W - wd * u2) / 2;
      rule(4, base2, W - 4, base2, 0.6); rule(4, base2 - X * u2, W - 4, base2 - X * u2, 0.6);
      if (how !== 'gaps' && tall) rule(4, base2 - (X + m.asc) * u2, W - 4, base2 - (X + m.asc) * u2, 0.4);
      if (how !== 'gaps' && deep) rule(4, base2 + m.desc * u2, W - 4, base2 + m.desc * u2, 0.4);
      sets.forEach(function (s2) {
        var o2 = x2 - s2.x0 * u2;
        if (s2.js) s2.js.st.forEach(function (s3) { var q3 = new Float32Array(s3.n * 2), j; for (j = 0; j < s3.n; j++) { q3[j * 2] = o2 + s3.pts[j * 2] * u2; q3[j * 2 + 1] = base2 - s3.pts[j * 2 + 1] * u2; } mark(q3, s3.n, u2, null); });
        else s2.list.forEach(function (it) { body(it.g, o2 + it.x * u2, base2, u2); });
        s2.ox = o2; x2 += (s2.x1 - s2.x0 + GP) * u2;
      });
      to('mark');
      sets.forEach(function (s2) {
        var o2 = s2.ox, j;
        if (how === 'gaps') for (j = 1; j < s2.list.length; j++) gapLines(m, s2, j, 0.36, function (x1, y1, xb, yb2) { ln(o2 + x1 * u2, base2 - y1 * u2, o2 + xb * u2, base2 - yb2 * u2, WINE, 0.62, { taper: 1.5, wob: 0.08, step: 1.6 }); });
        if (how === 'through') s2.list.forEach(function (it) { stemsOf(m, it.g).forEach(function (sm) { var ya = Math.min(sm[1], 0) - ext, yb2 = Math.max(sm[2], X) + ext; ln(o2 + (it.x + sm[0] + ya * m.sl) * u2, base2 - ya * u2, o2 + (it.x + sm[0] + yb2 * m.sl) * u2, base2 - yb2 * u2, WINE, 0.66, { taper: 2, wob: 0.05 }); }); });
        if (how === 'joined') s2.js.marks.forEach(function (s3) {
          var pts = [], n3 = s3.n, a, b, d;
          for (j = 0; j < n3; j++) pts.push({ x: o2 + s3.pts[j * 2] * u2, y: base2 - s3.pts[j * 2 + 1] * u2 });
          mk(pts, WINE, 0.9, { taper: 1, wob: 0.03, step: 1.4 });
          a = pts[Math.max(0, n3 - 6)]; b = pts[n3 - 1]; d = Math.hypot(b.x - a.x, b.y - a.y) || 1; head(b.x, b.y, (b.x - a.x) / d, (b.y - a.y) / d, 0.5 * u2);
        });
      });
      return base2 + bot * u2;
    }
    if (fg && fg.t === 'keys') h = letters(uniq(fg.keys), fg.keys.length > 1, null);
    else if (fg && (fg.t === 'words' || fg.t === 'through' || fg.t === 'joined')) h = words(fg.words || [L.word], fg.t === 'words' ? 'gaps' : fg.t);
    else if (id === 'strokes') h = letters(uniq(L.keys), true, m.names);
    else if (/^fam/.test(id)) h = letters(uniq(st.spots.map(function (sp) { return sp.ch; })), true, null);
    else if (id === 'ladder') {
      /* as many widths of the nib as a letter is high, stacked on the baseline */
      var XN = Math.round(X);
      u = Math.min(26, W / 13, Hmax / (XN + 2.3)); base = (XN + 1.2) * u; x0 = 10 + 0.5 * u;
      rule(6, base, W - 6, base, 0.6); dashed(6, base - XN * u, W - 6, base - XN * u, 0.5);
      for (k = 0; k < XN; k++) { xx = x0 + (k % 2) * u; yy = base - (k + 0.5) * u; n2 = Math.max(4, Math.ceil(u / 1.6)); q = new Float32Array(n2 * 2); for (i = 0; i < n2; i++) { q[i * 2] = xx + u * i / (n2 - 1); q[i * 2 + 1] = yy; } mark(q, n2, u, Math.PI / 2); }
      to('mark'); ln(x0 - 0.1 * u, base - (XN + 0.5) * u, x0 + 1.5 * u, base - (XN + 0.5) * u, WINE, 0.7, { taper: 2, wob: 0.05 }); head(x0 + 1.5 * u, base - (XN + 0.5) * u, 1, 0, 0.42 * u);
      to('line'); xx = x0 + 2.7 * u; ln(xx, base, xx, base - XN * u, '2B', 0.7, { taper: 2 }); for (k = 0; k <= XN; k++) ln(xx - (k % XN ? 0.16 : 0.3) * u, base - k * u, xx + (k % XN ? 0.16 : 0.3) * u, base - k * u, '2B', 0.7, { taper: 1 });
      label(xx + 0.55 * u, base - XN / 2 * u, XN + ' nib widths', 'l'); label(W - 8, base - XN * u - 11, 'waistline', 'r'); label(W - 8, base - 11, 'baseline', 'r');
      h = base + 0.9 * u;
    } else if (id === 'lines' || (fg && fg.t === 'zones')) {
      /* the four lines a row of letters stands between, with a tall letter, a short one and one with a tail */
      var pickOf = function (cs, d) { for (var z = 0; z < L.word.length; z++) if (cs.indexOf(L.word.charAt(z)) >= 0) return L.word.charAt(z); return d; };
      var Z = m.zones, dflt = function (cs, d) { return cs.indexOf(d) >= 0 || !cs ? d : cs.charAt(0); };
      set = setWord(m, fg && fg.keys ? fg.keys.join('') : pickOf(Z.tall, dflt(Z.tall, 'd')) + pickOf(Z.small, dflt(Z.small, 'o')) + pickOf(Z.tail, dflt(Z.tail, 'g')));
      var LW = 116, NW = wy || kind === 'mono' ? 44 : 26; u = Math.min(24, (W - LW - NW - 8) / (set.x1 - set.x0 + 6.2), (Hmax - 16) / (m.asc + X + m.desc + 2.3)); base = 16 + 1.4 * u + (m.asc + X) * u;
      var xa = NW, xb = W - LW; ox = xa + 1.5 * u - set.x0 * u;
      [[0, 0.62, 'baseline'], [X, 0.62, 'waistline'], [X + m.asc, 0.45, 'ascender line'], [-m.desc, 0.45, 'descender line']].forEach(function (l) { rule(xa, base - l[0] * u, xb, base - l[0] * u, l[1]); label(xb + 9, base - l[0] * u, l[2], 'l'); });
      /* a tick at every width of the nib, a longer one where a line is. One pencil has no nib to measure with: its lines are
         ruled by the ruler, small letters 1 cm tall, and the gaps are given as lengths */
      var at4 = [-m.desc, 0, X, X + m.asc], tk = at4.slice(), one = !wy && kind === 'mono', len = function (v) { var r = Math.round(v * 20 / X) / 2; return r === 10 ? '1 cm' : r + ' mm'; };
      if (!wy && !one) for (k = Math.ceil(-m.desc); k <= X + m.asc; k++) if (tk.indexOf(k) < 0) tk.push(k);
      tk.sort(function (a2, b2) { return a2 - b2; }).forEach(function (v) { rule(xa - (at4.indexOf(v) >= 0 ? 9 : 5), base - v * u, xa - 1, base - v * u, 0.55); });
      [[-m.desc / 2, m.desc], [X / 2, X], [X + m.asc / 2, m.asc]].forEach(function (v) { label(xa - 12, base - v[0] * u, wy ? v[1] + ' mm' : one ? len(v[1]) : String(v[1]), 'r'); });
      /* the lean, against an upright: where it is ruled */
      if (m.sl > 0.01 && (!wy || (L.lean && !(fg && fg.t === 'zones')))) {
        xx = xb - 2.4 * u - (X + m.asc) * m.sl * u; yy = (X + m.asc + 0.9) * u;
        dashed(xx, base, xx, base - yy, 0.62); to('mark'); ln(xx - (m.desc + 0.5) * m.sl * u, base + (m.desc + 0.5) * u, xx + yy * m.sl, base - yy, WINE, 0.62, { taper: 2, wob: 0.05 });
        label(xx + yy * m.sl / 2, base - yy - 10, Math.round(Math.atan(m.sl) / RAD) + '°', 'c');
      }
      set.list.forEach(function (it) { body(it.g, ox + it.x * u, base, u); });
      /* where each of the three touches its lines */
      if (fg && fg.t === 'zones') {
        to('mark');
        set.list.forEach(function (it, q2) {
          var hi = -1e9, lo = 1e9, hx = 0, lx = 0, cxm = ox + (it.x + (it.g.lm + it.g.rm) / 2) * u, tick = function (x9, y9) { ln(x9 - 0.95 * u, base - y9 * u, x9 + 0.95 * u, base - y9 * u, WINE, 0.9, { taper: 1, wob: 0.04 }); };
          it.g.st.forEach(function (s2) { for (var j = 0; j < s2.n; j++) { if (s2.f[j]) continue; if (s2.pts[j * 2 + 1] > hi) { hi = s2.pts[j * 2 + 1]; hx = s2.pts[j * 2]; } if (s2.pts[j * 2 + 1] < lo) { lo = s2.pts[j * 2 + 1]; lx = s2.pts[j * 2]; } } });
          if (q2 === 0) { tick(ox + (it.x + hx) * u, X + m.asc); tick(cxm, 0); }
          else if (q2 === 1) { tick(cxm + X * m.sl * u, X); tick(cxm, 0); }
          else { tick(cxm + X * m.sl * u, X); tick(ox + (it.x + lx) * u, -m.desc); }
        });
      }
      h = base + (m.desc + 0.9) * u;
    } else if (id === 'angle' && kind === 'mono') {
      /* one point has no angle to hold: the figure is the lean */
      u = Math.min(24, W / 15, (Hmax - 18) / 6.8); base = 18 + 6 * u; x0 = 14 + 2 * u; yy = (X + 0.8) * u;
      rule(6, base, W - 6, base, 0.6); rule(6, base - X * u, W - 6, base - X * u, 0.6);
      /* an upright hand has no lean to show: only the downstrokes, side by side */
      if (m.sl > 0.01) { dashed(x0, base, x0, base - yy, 0.62); to('mark'); ln(x0, base, x0 + yy * m.sl, base - yy, WINE, 0.62, { taper: 2, wob: 0.05 }); label(x0 + yy * m.sl / 2, base - yy - 10, Math.round(Math.atan(m.sl) / RAD) + '°', 'c'); }
      for (k = 0; k < 8; k++) { xx = x0 + ((m.sl > 0.01 ? 2.7 : 1.2) + k * 1.22) * u; to('line'); ln(xx + (X - 0.2) * m.sl * u, base - (X - 0.2) * u, xx + 0.2 * m.sl * u, base - 0.2 * u, '2B', 0.82, { taper: 3 }); to('mark'); head(xx + 0.2 * m.sl * u, base - 0.2 * u, -m.sl / Math.hypot(1, m.sl), 1 / Math.hypot(1, m.sl), 0.42 * u); }
      h = base + 0.8 * u;
    } else if (id === 'angle') {
      /* the nib on the baseline at its angle, and the zigzag it makes: thinnest going up along its own edge, thickest coming down */
      g = m.g.zig; u = Math.min(28, (W - 16 - 50) / (g.x1 - g.x0 + 6.6), Hmax / 9.1); base = 5.8 * u; x0 = 12 + 0.4 * u; ox = x0 + 5.6 * u - g.x0 * u;
      e1x = Math.cos(m.pa); e1y = -Math.sin(m.pa); dxx = Math.sin(m.pa); dyy = Math.cos(m.pa);
      var at = function (a, b) { return { x: x0 + (a + 0.5) * u * e1x + b * u * dxx, y: base + (a + 0.5) * u * e1y + b * u * dyy }; };
      rule(6, base, W - 6, base, 0.6); rule(ox + (g.x0 - 0.6) * u, base - X * u, W - 6, base - X * u, 0.6);
      to('line');
      if (kind === 'twin') {
        /* two pencils side by side, their points a width apart */
        [-0.5, 0.5].forEach(function (c) {
          mk([at(c - 0.5, 1.5), at(c, 0), at(c + 0.5, 1.5)], '2B', 0.8, { taper: 0, wob: 0.05 }); mk([at(c - 0.5, 1.5), at(c - 0.5, 4.4)], '2B', 0.78, { taper: 6 }); mk([at(c + 0.5, 1.5), at(c + 0.5, 4.4)], '2B', 0.78, { taper: 6 });
          mk(P.spline([at(c - 0.5, 1.5), at(c - 0.17, 1.3), at(c, 1.5), at(c + 0.17, 1.3), at(c + 0.5, 1.5)], false, 6), 'HB', 0.6, { taper: 1 });
          mk([at(c - 0.14, 0.42), at(c, 0), at(c + 0.14, 0.42)], '4B', 0.95, { taper: 0, wob: 0 });
          for (k = 0; k < 4; k++) mk([at(c + 0.14 + k * 0.09, 1.56 + k * 0.02), at(c + 0.14 + k * 0.09, 4.0)], 'HB', 0.36, { taper: 6 });
        });
        mk([at(-1, 2.5), at(1, 2.5)], '2B', 0.8, { taper: 0 }); mk([at(-1, 3.15), at(1, 3.15)], '2B', 0.8, { taper: 0 });
        for (k = 0; k < 9; k++) mk([at(-0.92 + k * 0.23, 2.56), at(-0.92 + k * 0.23 + 0.1, 3.1)], 'HB', 0.5, { taper: 0 });
      } else {
        mk([at(-0.5, 0), at(0.5, 0), at(0.74, 1.25), at(0.6, 3.0), at(-0.6, 3.0), at(-0.74, 1.25), at(-0.5, 0)], '2B', 0.82, { taper: 0, wob: 0.06 });
        mk([at(-0.5, 0), at(0.5, 0)], '4B', 0.98, { taper: 0, wob: 0 });
        mk([at(0, 0.06), at(0, 1.8)], '2B', 0.8, { taper: 1 }); q = at(0, 1.98); mk(P.arc(q.x, q.y, 0.17 * u, 0.17 * u, 0, 6.5), '2B', 0.8, { taper: 0, wob: 0, step: 1 });
        mk([at(-0.6, 3.0), at(-0.74, 4.5)], '2B', 0.78, { taper: 7 }); mk([at(0.6, 3.0), at(0.74, 4.5)], '2B', 0.78, { taper: 7 }); mk([at(-0.64, 3.24), at(0.64, 3.24)], 'HB', 0.6, { taper: 1 });
        for (k = 0; k < 5; k++) mk([at(0.16 + k * 0.1, 0.16 + k * 0.2), at(0.16 + k * 0.1, 2.9)], 'HB', 0.36, { taper: 5 });
        for (k = 0; k < 4; k++) mk([at(0.2 + k * 0.12, 3.34), at(0.22 + k * 0.13, 4.3)], 'HB', 0.34, { taper: 6 });
      }
      /* the angle: the baseline, the line of the edge carried on, and the arc between them */
      to('mark'); q = at(-0.5, 0); mk([at(0.5, 0), { x: q.x + 2.7 * u * e1x, y: q.y + 2.7 * u * e1y }], WINE, 0.6, { taper: 2, wob: 0.05 });
      mk(P.arc(q.x, q.y, 1.9 * u, 1.9 * u, 0, -m.pa), WINE, 0.75, { taper: 1, wob: 0.03 });
      label(q.x + 2.75 * u * Math.cos(m.pa / 2), q.y - 2.75 * u * Math.sin(m.pa / 2), Math.round(m.pa / RAD) + '°', 'c');
      body(g, ox, base, u); way(g, ox, base, u, false);
      var zx = m.zx, mid = X / 2;
      label(ox + (zx / 2 + mid * m.sl - 0.75) * u, base - (mid + 0.55) * u, 'thin', 'r'); label(ox + (m.zn * zx + mid * m.sl + 0.95) * u, base - mid * u, 'thick', 'l');
      h = base + 3.5 * u;
    } else if (id === 'word' || id === 'gaps') {
      /* the word, with the white between its letters shaded: every patch the same size */
      set = setWord(m, L.word); var top = (set.y1 > X + 3 ? m.asc : 2.2) + 0.5, bot = (set.y0 < -3 ? m.desc : 0.7) + 0.5;
      u = Math.min(26, (W - 16) / (set.x1 - set.x0 + 1), Hmax / (top + X + bot)); base = (top + X) * u; ox = (W - (set.x1 - set.x0) * u) / 2 - set.x0 * u;
      rule(4, base, W - 4, base, 0.6); rule(4, base - X * u, W - 4, base - X * u, 0.6);
      set.list.forEach(function (it) { body(it.g, ox + it.x * u, base, u); });
      to('mark'); for (i = 1; i < set.list.length; i++) gapLines(m, set, i, 0.36, function (x1, y1, x2, y2) { ln(ox + x1 * u, base - y1 * u, ox + x2 * u, base - y2 * u, WINE, 0.62, { taper: 1.5, wob: 0.08, step: 1.6 }); });
      h = base + bot * u;
    } else return null;
    to(null);
    if (!h) return null;
    return { w: W, h: Math.ceil(h), pack: pk.done(), parts: parts, labels: labels };
  }

  /* the buffers of a lesson, for handing it from a worker without copying */
  function buffers(L) { var p = L.pack, l = [p.off.buffer, p.xy.buffer, p.pr.buffer, p.tool.buffer, p.layer.buffer]; L.steps.forEach(function (st) { if (st.path) l.push(st.path.buffer, st.t0.buffer, st.t1.buffer); if (st.skip) l.push(st.skip.buffer); }); return l; }

  G.HAND = { HANDS: HANDS, hand: hand, setWord: setWord, trace: trace, Scribe: Scribe, lay: lay, paced: paced, writeGlyph: writeGlyph, writeWord: writeWord, cat: cat, held: held, build: build, practice: practice, wordFor: wordFor, WAYS: WAYS, more: more, stemsOf: stemsOf, joinUp: joinUp, writeStrokes: writeStrokes, sample: sample, emblem: emblem, figure: figure, buffers: buffers, TIMES: TIMES, FAMS: FAMS, famOf: famOf, clean: clean, WS: WS };
})(typeof self !== 'undefined' ? self : typeof globalThis !== 'undefined' ? globalThis : this);
/* jobs.js
   The slow thinking, as plain functions of data: reading a photo into a plan, and planning a drawn word.
   The page runs these in a worker so it never stalls; where a worker is not allowed they run on the page itself.
   Needs pencil.js, plan.js, cut.js, letters.js, hand.js. Exposes JOBS on the global object. */
(function (G) {
  'use strict';
  var AN = {}, order = [], small = [];
  /* a photo read at a small size, for the little sketches a choice is made by, is kept apart from the full readings and costs next to nothing */
  function keep(key, A) { var list = /:s$/.test(key) ? small : order, max = list === small ? 4 : 2; AN[key] = A; list.push(key); while (list.length > max) delete AN[list.shift()]; }
  /* what was learned of a photo before anyone pointed at its subject (see CUT.prep), kept for the last two photos looked at */
  var CP = {}, cpo = [];
  G.JOBS = {
    /* Finds the subject of a photo. m.key: a name for the photo. m.src: { w, h, d: straight RGBA }, long side about 480.
       m.o: see CUT.solve (a line drawn round the subject, a marked grid, or a subject already found to settle again).
       Answers { w, h, mask: 0..255 per pixel, box, share, conf, raw, kind, why }. */
    cut: function (m) {
      var P = CP[m.key];
      if (!P || P.W !== m.src.w || P.H !== m.src.h) { P = G.CUT.prep(m.src, m.o || {}); CP[m.key] = P; cpo = cpo.filter(function (k) { return k !== m.key; }); cpo.push(m.key); while (cpo.length > 2) delete CP[cpo.shift()]; }
      var r = G.CUT.solve(P, m.o || {});
      return { out: { w: r.w, h: r.h, mask: r.mask, box: r.box, share: r.share, conf: r.conf, raw: r.raw, kind: r.kind, why: r.why }, tr: [r.mask.buffer] };
    },
    /* m.key: a name for the photo. m.src: { w, h, L, M } from PLAN.read. Kept here so each new lesson of the same photo starts from it. */
    analyze: function (m) {
      if (!AN[m.key]) keep(m.key, G.PLAN.analyze(m.src));
      return { out: { ok: true } };
    },
    /* m.key, m.opts: see PLAN.build. Answers with the lesson; its stroke buffers are handed over, not copied. */
    build: function (m) {
      var A = AN[m.key]; if (!A) throw new Error('unread');
      var L = G.PLAN.build(A, m.opts);
      return { out: L, tr: G.PLAN.buffers(L) };
    },
    /* m.m: a word as LETTERS.read gave it. m.style, m.o: see LETTERS.plan */
    word: function (m) { var W = G.LETTERS.plan(m.m, m.style, m.o); return { out: W, tr: G.LETTERS.buffers(W) }; },
    /* A small finished drawing, for choosing a medium or a length of time by eye. m.key: a photo already read (at a small size).
       m.opts: see PLAN.build. m.tw, m.ss, m.gb, m.lb, m.fb: as for thumbs. m.gf: how much of the plan is left showing.
       Answers { w, h, pic, steps, strokes }. */
    sketch: function (m) {
      var A = AN[m.key]; if (!A) throw new Error('unread');
      var L = G.PLAN.build(A, m.opts), r = G.JOBS.thumbs({ L: L, tw: m.tw, ss: m.ss, gb: m.gb, lb: m.lb, fb: m.fb, gf: m.gf, boost: m.boost, last: true }).out;
      return { out: { w: r.w, h: r.h, pic: r.pics[0], steps: L.steps.length, strokes: L.strokes }, tr: [r.pics[0].buffer] };
    },
    /* A lesson in writing: the practice sheet for a word. m.opts: see HAND.build, or with a way of practising handwriting, HAND.practice.
       Its stroke buffers are handed over, not copied. */
    hand: function (m) { var L = m.opts && G.HAND.WAYS[m.opts.way] ? G.HAND.practice(m.opts) : G.HAND.build(m.opts); return { out: L, tr: G.HAND.buffers(L) }; },
    /* A word written on its lines, with the way of the pen. m.opts: see HAND.sample, or with a way of practising, HAND.emblem */
    handWord: function (m) { var L = m.opts && G.HAND.WAYS[m.opts.way] ? G.HAND.emblem(m.opts) : G.HAND.sample(m.opts); return { out: L, tr: G.HAND.buffers(L) }; },
    /* The figure that goes with a step of a lesson in writing. m.L: { hand, tool, word, keys, way, lean, steps: [{ id, spots, fig }] }. m.step, m.w, m.hmax: see HAND.figure */
    handFig: function (m) { var f = G.HAND.figure(m.L, m.step, m.w, m.hmax), p; if (!f) return { out: null }; p = f.pack; return { out: f, tr: [p.off.buffer, p.xy.buffer, p.pr.buffer, p.tool.buffer, p.layer.buffer] }; },
    /* A small picture of a practice sheet (m.sheet: see HAND.build and HAND.practice), of a written word (m.word: see HAND.sample)
       or of a way of practising (m.emblem: see HAND.emblem), to choose by eye.
       It is fitted into m.tw by m.th px and set in the middle, or at the top with m.top. m.ss, m.gb, m.lb, m.fb, m.gf, m.boost: as for thumbs.
       Answers { w, h, pic, rows: how many rows the sheet has }. */
    handPic: function (m) {
      var L = m.sheet ? (G.HAND.WAYS[m.sheet.way] ? G.HAND.practice(m.sheet) : G.HAND.build(m.sheet)) : m.emblem ? G.HAND.emblem(m.emblem) : G.HAND.sample(m.word), tw = Math.max(8, m.tw | 0), th = Math.max(8, m.th | 0), iw = Math.max(8, Math.min(tw, Math.floor(th * L.w / L.h)));
      var r = G.JOBS.thumbs({ L: L, tw: iw, ss: m.ss, gb: m.gb, lb: m.lb, fb: m.fb, gf: m.gf, boost: m.boost, last: true }).out, o = new Uint8ClampedArray(tw * th * 4), h = Math.min(th, r.h), ox = (tw - r.w) >> 1, oy = m.top ? 0 : (th - h) >> 1, y;
      for (y = 0; y < h; y++) o.set(r.pics[0].subarray(y * r.w * 4, (y + 1) * r.w * 4), ((oy + y) * tw + ox) * 4);
      return { out: { w: tw, h: th, pic: o, rows: L.rows ? L.rows.length : 1 }, tr: [o.buffer] };
    },
    /* A small picture of the sheet as it stands after every step of a lesson, for choosing a step by eye.
       m.L: { w, h, steps: [{ role, a, b, erase, box, view }], pack }. m.tw: width of each picture in px. m.ss: how many times finer it is drawn first.
       m.last: only the finished sheet. m.gf: how much of the plan shows on it. m.boost: over 1, faint marks are made to tell at this size.
       m.crop: each picture shows only this much of the sheet's height (in the lesson's own px), the part its step works in (view): for a
       sheet far taller than it is wide. An eraser that works in a box (box: [x0, y0, x1, y1]) fades the plan in those rows alone.
       Answers { w, h, pics }: straight RGBA, clear where the paper is bare. The lesson is painted once, from first stroke to last. */
    thumbs: function (m) {
      var P = G.PENCIL, PLAN = G.PLAN, L = m.L, tw = Math.max(8, m.tw | 0), fh = Math.max(8, Math.round(tw * L.h / L.w)), crop = m.crop && m.crop < L.h ? m.crop : 0, th = crop ? Math.max(8, Math.min(fh, Math.round(tw * crop / L.w))) : fh, ss = m.ss || 2, W = tw * ss, H = fh * ss, sc = W / L.w, ts = Math.max(0.5, Math.min(2, sc));
      var g = new P.Layer(W, H), d = new P.Layer(W, H), hh = P.paper(ts).h, pg = new Uint8ClampedArray(W * H * 4), pd = new Uint8ClampedArray(W * H * 4), n4 = W * H * 4, by0 = -1, by1 = -1, bf = 1, oy = 0, yy, gq;
      /* lines are drawn broader than life, or at this size they would not be there at all */
      var sfs = { guide: P.surface(g, sc, ts, sc * PLAN.TIPS.guide * (m.gb || 2.3)), line: P.surface(d, sc, ts, sc * PLAN.TIPS.line * (m.lb || 1.9)), fill: P.surface(d, sc, ts, sc * PLAN.TIPS.fill * (m.fb || 1.2)) };
      var pics = [], tr = [], gf = 1, i, st, o, x, y, u, v, j, q, ag, ad, a, sr, sg, sb, sa, inv = 1 / (ss * ss), dg = true, dd = true, bo = m.boost || 1;
      for (i = 0; i < n4; i++) { pg[i] = 0; pd[i] = 0; }
      for (i = 0; i < L.steps.length; i++) {
        st = L.steps[i];
        if (st.erase != null) { if (st.box) { by0 = st.box[1] * sc; by1 = st.box[3] * sc; bf = st.erase < 0.2 ? st.erase : 0.34; } else gf = st.erase < 0.2 ? st.erase : 0.34; }
        else if (st.b > st.a) { PLAN.paintStep(L, sfs, i); if (st.role === 'guide') dg = true; else dd = true; }
        if (m.last) { if (i < L.steps.length - 1) continue; if (m.gf != null) gf = Math.min(gf, m.gf); }
        if (dg) { g.rgba(0, 0, W, H, pg, hh); dg = false; }
        if (dd) { d.rgba(0, 0, W, H, pd, hh); dd = false; }
        /* the part of a tall sheet this step works in: all of it where it fits, else from its top */
        if (crop) { oy = st.view ? (st.view[1] - st.view[0] <= crop ? (st.view[0] + st.view[1] - crop) / 2 : st.view[0] - 6) : 0; oy = Math.round(Math.max(0, Math.min(L.h - crop, oy)) * sc); if (oy + th * ss > H) oy = Math.max(0, H - th * ss); }
        o = new Uint8ClampedArray(tw * th * 4);
        for (y = 0; y < th; y++) for (x = 0; x < tw; x++) {
          sr = sg = sb = sa = 0;
          for (v = 0; v < ss; v++) for (u = 0; u < ss; u++) {
            yy = oy + y * ss + v; if (yy >= H) continue; gq = yy >= by0 && yy < by1 ? gf * bf : gf;
            j = (yy * W + x * ss + u) * 4; ag = pg[j + 3] / 255 * gq; ad = pd[j + 3] / 255; q = ag * (1 - ad); a = ad + q;
            if (a > 0) { sr += pd[j] * ad + pg[j] * q; sg += pd[j + 1] * ad + pg[j + 1] * q; sb += pd[j + 2] * ad + pg[j + 2] * q; sa += a; }
          }
          j = (y * tw + x) * 4;
          if (sa > 0) { o[j] = sr / sa; o[j + 1] = sg / sa; o[j + 2] = sb / sa; a = sa * inv; o[j + 3] = (bo === 1 ? a : 1 - Math.pow(1 - (a > 1 ? 1 : a), bo)) * 255; }
        }
        pics.push(o); tr.push(o.buffer);
      }
      return { out: { w: tw, h: th, pics: pics }, tr: tr };
    }
  };
})(typeof self !== 'undefined' ? self : typeof globalThis !== 'undefined' ? globalThis : this);
