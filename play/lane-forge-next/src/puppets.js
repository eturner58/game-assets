/* LF.puppets - effect pieces (spark, dust, pow, arrow, rock) and filmed boss sheets for the lane battle.
   Plain script, no modules. Attaches to a global LF. Lane figures are sprites (see stage.js), not drawn here.
   LF.puppets.load(basePath, done)            basePath is the folder that holds parts/ (e.g. 'assets/')
   LF.puppets.drawSheet(ctx, name, row, t, x, y, size)   filmed sheet, t 0..1 across the 10 frames
   LF.puppets.addSheet(name, url)
   LF.puppets.effect(ctx, kind, t, x, y, size, angle)
   LF.puppets.pixelScale   canvas pixels per drawing unit (defaults to devicePixelRatio); only picks the mip level */
var LF = window.LF || (window.LF = {});
(function () {
'use strict';

/* flying pieces and effects: img, source size in px, how they animate */
var EFFECTS = {
  spark: { img: 'fx-spark', w: 96, spin: 0.35, grow: [0.45, 1.0], fade: 0.5 },
  dust:  { img: 'fx-dust', w: 96, spin: 0, grow: [0.5, 1.25], fade: 0.15, rise: 0.3 },
  pow:   { img: 'fx-pow', w: 96, spin: 0.25, grow: [0.3, 1.1], fade: 0.7, pop: 0.3 },
  arrow: { img: 'arrow-flight', w: 110, spin: 0, grow: [1, 1], fade: 0.9 },
  rock:  { img: 'rock-thrown', w: 40, spin: 9, grow: [1, 1], fade: 0.9 }
};

var SHEET = { cell: 160, frames: 10, feetY: 0.8 };      /* feet sit at 80% of the cell height */
var MIP_MAX = 6;
var PART_FILES = ['arrow-flight', 'rock-thrown', 'fx-spark', 'fx-dust', 'fx-pow'];

/* ======================= ENGINE ======================= */

var P = LF.puppets = {
  ready: false,
  pixelScale: window.devicePixelRatio || 1,
  parts: {},
  sheets: {}
};

var MIPS = {};              /* name -> [full, 1/2, 1/4 ...] canvases, filled on first use */
var EASE = {
  lin: function (u) { return u; },
  io: function (u) { return u * u * (3 - 2 * u); },
  out: function (u) { return 1 - (1 - u) * (1 - u); },
  'in': function (u) { return u * u; }
};

P.load = function (basePath, done) {
  var left = PART_FILES.length, i;
  P.ready = false;
  function one() { if (--left === 0) { P.ready = true; if (done) done(); } }
  for (i = 0; i < PART_FILES.length; i++) (function (n) {
    var im = new Image();
    im.onload = one; im.onerror = one;
    im.src = basePath + 'parts/' + n + '.png';
    P.parts[n] = im;
  })(PART_FILES[i]);
};

P.addSheet = function (name, url) {
  var im = new Image();
  im.src = url;
  P.sheets[name] = im;
  return im;
};

function mipImage(name, level) {
  var arr = MIPS[name] || (MIPS[name] = [P.parts[name]]), i, src, c, w, h, x;
  for (i = arr.length; i <= level; i++) {
    src = arr[i - 1];
    w = Math.max(1, Math.round(src.width / 2)); h = Math.max(1, Math.round(src.height / 2));
    c = document.createElement('canvas'); c.width = w; c.height = h;
    x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, w, h);
    arr[i] = c;
  }
  return arr[level];
}

function levelFor(eff) {
  var lvl = 0, e = eff;
  while (e * 0.5 >= 0.5 && lvl < MIP_MAX) { lvl++; e *= 0.5; }
  return lvl;
}

P.drawSheet = function (ctx, name, row, t, x, y, size) {
  var im = P.sheets[name], f, c = SHEET.cell;
  if (!im || !im.complete || !im.width) return;
  f = Math.max(0, Math.min(SHEET.frames - 1, Math.floor(t * SHEET.frames)));
  ctx.drawImage(im, f * c, row * c, c, c, x - size / 2, y - size * SHEET.feetY, size, size);
};

P.effect = function (ctx, kind, t, x, y, size, angle) {
  var fx = EFFECTS[kind], im, u = Math.max(0, Math.min(1, t)), sc, al, rot = (angle || 0), lvl, f, a0;
  if (!fx || !P.ready) return;
  im = P.parts[fx.img];
  sc = (size / fx.w) * (fx.grow[0] + (fx.grow[1] - fx.grow[0]) * EASE.out(u));
  if (fx.pop) sc *= u < fx.pop ? 0.6 + 0.4 * EASE.out(u / fx.pop) : 1;
  al = u < fx.fade ? 1 : 1 - (u - fx.fade) / (1 - fx.fade);
  if (fx.fade >= 0.9) al = u < 0.9 ? 1 : (1 - u) / 0.1;
  rot += fx.spin * (kind === 'rock' ? u : u - 0.5) * (kind === 'rock' ? 6.2832 : 1);
  if (fx.rise) y -= size * fx.rise * u;
  lvl = levelFor(sc * P.pixelScale); f = 1 << lvl;
  im = lvl ? mipImage(fx.img, lvl) : im;
  a0 = ctx.globalAlpha;
  ctx.globalAlpha = a0 * Math.max(0, al);
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc * f, sc * f);
  ctx.drawImage(im, -im.width / 2, -im.height / 2);
  ctx.restore();
  ctx.globalAlpha = a0;
};

})();
