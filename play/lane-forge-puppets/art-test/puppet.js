(function () {
'use strict';

/* ================= DATA: one table per figure (part-pixel units, y down) =================
   piece: img, parent, pivot (point on the piece that sits at the joint), attach (point on the
   parent image where the joint is; for a root piece: figure space, origin = feet), z (draw order),
   rest (degrees), s (scale, inherited by children), fx (mirror about the pivot).            */

var SOLDIER = {
  face: 1, H: 214,
  pieces: {
    torso: { img: 'soldier-torso', pivot: [36, 76], attach: [0, -70], z: 5 },
    head:  { img: 'soldier-head', parent: 'torso', pivot: [50, 78], attach: [36, 10], z: 9 },
    armF:  { img: 'soldier-arm-front', parent: 'torso', pivot: [15, 15], attach: [56, 20], z: 8 },
    armB:  { img: 'soldier-arm-back', parent: 'torso', pivot: [14, 14], attach: [16, 22], z: 2 },
    legF:  { img: 'soldier-leg-front', parent: 'torso', pivot: [26, 10], attach: [42, 76], z: 4 },
    legB:  { img: 'soldier-leg-back', parent: 'torso', pivot: [28, 10], attach: [28, 76], z: 3 }
  }
};

/* what the front fist holds; rests for the arms are set per weapon */
var HELD = {
  none:   { rest: { armF: 0, armB: 0 } },
  sword:  { rest: { armF: -12, armB: 10 },
            add: { held: { img: 'sword', parent: 'armF', pivot: [21, 68], attach: [62, 66], z: 8.5, rest: -28 } } },
  bow:    { rest: { armF: -72, armB: -95 },
            add: { held:  { img: 'bow', parent: 'armF', pivot: [74, 48], attach: [62, 66], z: 8.5, rest: 72 },
                   arrow: { img: 'arrow', parent: 'torso', pivot: [71, 11], attach: [104, -3], z: 8.7, s: 0.72, rest: 0 } } },
  shield: { rest: { armF: -20, armB: 5 },
            add: { held: { img: 'shield', parent: 'armF', pivot: [58, 45], attach: [62, 66], z: 8.5, rest: 20 } } },
  spear:  { rest: { armF: -12, armB: 10 },
            add: { held: { img: 'spear', parent: 'armF', pivot: [70, 49], attach: [62, 66], z: 8.5, rest: -30 } } }
};

var GOBLIN = {
  face: -1, H: 205,
  pieces: {
    torso: { img: 'goblin-torso', pivot: [35, 76], attach: [0, -60], z: 5 },
    head:  { img: 'goblin-head', parent: 'torso', pivot: [68, 74], attach: [35, 8], z: 9 },
    armF:  { img: 'goblin-arm-front', parent: 'torso', pivot: [55, 12], attach: [24, 22], z: 8, rest: 25 },
    armB:  { img: 'goblin-arm-back', parent: 'torso', pivot: [8, 11], attach: [50, 22], z: 2, rest: 25, fx: true },
    legF:  { img: 'goblin-leg-front', parent: 'torso', pivot: [40, 10], attach: [26, 76], z: 4 },
    legB:  { img: 'goblin-leg-back', parent: 'torso', pivot: [21, 10], attach: [44, 76], z: 3, fx: true }
  }
};

var RIDER = {
  face: 1, H: 230,
  pieces: {
    body:  { img: 'horse-body', pivot: [100, 60], attach: [0, -92], z: 0 },
    bLegs: { img: 'horse-legs-back', parent: 'body', pivot: [52, 5], attach: [44, 76], z: -2 },
    fLegs: { img: 'horse-legs-front', parent: 'body', pivot: [55, 5], attach: [115, 70], z: -1 },
    tail:  { img: 'horse-tail', parent: 'body', pivot: [95, 10], attach: [16, 66], z: -0.5 },
    torso: { img: 'soldier-torso', parent: 'body', pivot: [36, 76], attach: [58, 72], z: 2, s: 0.8 },
    head:  { img: 'soldier-head', parent: 'torso', pivot: [50, 78], attach: [36, 10], z: 6 },
    armF:  { img: 'soldier-arm-front', parent: 'torso', pivot: [15, 15], attach: [56, 20], z: 5, rest: -10 },
    armB:  { img: 'soldier-arm-back', parent: 'torso', pivot: [14, 14], attach: [16, 22], z: 1, rest: 5 },
    legF:  { img: 'soldier-leg-front', parent: 'torso', pivot: [26, 10], attach: [42, 76], z: 3, rest: 40, s: 0.9 }
  }
};

function buildFig(base, heldKind) {
  var def = { face: base.face, H: base.H, pieces: {} }, k, h = heldKind && HELD[heldKind];
  for (k in base.pieces) def.pieces[k] = Object.assign({}, base.pieces[k]);
  if (h) {
    for (k in h.rest) def.pieces[k].rest = h.rest[k];
    for (k in (h.add || {})) def.pieces[k] = Object.assign({}, h.add[k]);
  }
  return def;
}

/* ================= ANIMATIONS: keyframes [t_ms, rot_deg, x, y, ease]; deltas on top of rest,
   authored as if the figure faces right (x forward, negative rot = forward/up) ================= */

var ANIMS = {
  idle: { dur: 900, loop: true, tracks: {
    root:  [[0, 0, 0, 0], [450, 0, 0, -5], [900, 0, 0, 0]],
    head:  [[0, 0], [450, -3], [900, 0]],
    armF:  [[0, 0], [450, 4], [900, 0]],
    armB:  [[0, 0], [450, -4], [900, 0]] } },
  walk: { dur: 520, loop: true, tracks: {
    root:  [[0, 0, 0, 0], [130, 0, 0, -6], [260, 0, 0, 0], [390, 0, 0, -6], [520, 0, 0, 0]],
    legF:  [[0, -30], [260, 30], [520, -30]],
    legB:  [[0, 30], [260, -30], [520, 30]],
    armF:  [[0, 14], [260, -14], [520, 14]],
    armB:  [[0, -14], [260, 14], [520, -14]] } },
  slash: { dur: 350, tracks: {
    root:  [[0, 0, 0, 0], [110, 0, -10, 0, 'out'], [165, 0, 24, 0, 'in'], [260, 0, 14, 0], [350, 0, 0, 0]],
    torso: [[0, 0], [110, -10], [165, 14], [350, 0]],
    head:  [[0, 0], [110, -6], [165, 6], [350, 0]],
    armF:  [[0, 0], [110, -60, 0, 0, 'out'], [165, 60, 0, 0, 'in'], [250, 35], [350, 0]],
    held:  [[0, 0], [110, -10], [165, 15], [350, 0]],
    armB:  [[0, 0], [110, -25], [165, 15], [350, 0]],
    legF:  [[0, 0], [110, -10], [165, 15], [350, 0]],
    legB:  [[0, 0], [165, -15], [350, 0]] } },
  thrust: { dur: 360, tracks: {
    root:  [[0, 0, 0, 0], [120, 0, -8, 0, 'out'], [190, 0, 30, 0, 'in'], [360, 0, 0, 0]],
    torso: [[0, 0], [120, -6], [190, 10], [360, 0]],
    armF:  [[0, 0], [120, 25], [190, -15], [360, 0]],
    held:  [[0, 0], [120, -15], [190, 63], [360, 0]],
    armB:  [[0, 0], [120, 15], [190, -10], [360, 0]],
    legF:  [[0, 0], [190, 15], [360, 0]],
    legB:  [[0, 0], [190, -15], [360, 0]] } },
  bash: { dur: 400, tracks: {
    root:  [[0, 0, 0, 0], [90, 0, -6, 0, 'out'], [160, 0, 22, 0, 'in'], [260, 0, 10, 0], [400, 0, 0, 0]],
    torso: [[0, 0], [90, -6], [160, 10], [400, 0]],
    armF:  [[0, 0], [90, 25], [160, -35], [300, -30], [400, 0]],
    held:  [[0, 0], [90, -25], [160, 35], [300, 30], [400, 0]],
    legF:  [[0, 0], [160, 12], [400, 0]] } },
  shoot: { dur: 440, tracks: {
    root:  [[0, 0, 0, 0], [150, 0, -3, 0], [230, 0, -6, 0, 'in'], [440, 0, 0, 0]],
    armB:  [[0, 0], [150, -55, 0, 0, 'out'], [225, 20, 0, 0, 'in'], [320, 0], [440, 0]],
    arrow: [[0, 0, 0, 0], [150, 0, -18, 0, 'out'], [440, 0, -18, 0]],
    torso: [[0, 0], [150, -4], [230, 3], [440, 0]] },
    hide: { arrow: [[230, 380]] } },
  flinch: { dur: 240, tracks: {
    root:  [[0, 0, 0, 0], [60, -8, -10, 0, 'out'], [240, 0, 0, 0]],
    torso: [[0, 0], [60, -10], [240, 0]],
    head:  [[0, 0], [60, -15], [240, 0]] } },
  strike: { dur: 300, tracks: {
    root:  [[0, 0, 0, 0], [90, 0, -8, 0, 'out'], [150, 0, 26, 0, 'in'], [300, 0, 0, 0]],
    torso: [[0, 0], [90, -8], [150, 10], [300, 0]],
    head:  [[0, 0], [150, 8], [300, 0]],
    armF:  [[0, 0], [90, 40], [150, -55], [300, 0]],
    armB:  [[0, 0], [90, 30], [150, -45], [300, 0]] } },
  fall: { dur: 300, hold: true, alpha: [[0, 1], [150, 1], [300, 0]], tracks: {
    root:  [[0, 0, 0, 0], [120, -35, -8, -6, 'out'], [300, -85, -16, 6, 'in']],
    armF:  [[0, 0], [150, -50]], armB: [[0, 0], [150, -40]] } },
  knock: { dur: 380, hold: true, alpha: [[0, 1], [200, 1], [380, 0]], tracks: {
    root:  [[0, 0, 0, 0], [140, -60, -6, -26, 'out'], [380, -150, -14, 0, 'in']],
    armF:  [[0, 0], [140, -60]], armB: [[0, 0], [140, -50]] } },
  gallop: { dur: 360, loop: true, tracks: {
    root:  [[0, 0, 0, 0], [90, -3, 0, -9], [180, 0, 0, 0], [270, 3, 0, -9], [360, 0, 0, 0]],
    fLegs: [[0, -38], [180, 38], [360, -38]],
    bLegs: [[0, 38], [180, -38], [360, 38]],
    tail:  [[0, -10], [180, 12], [360, -10]],
    torso: [[0, 6], [180, -2], [360, 6]],
    head:  [[0, 0], [180, 3], [360, 0]],
    armF:  [[0, -6], [180, 6], [360, -6]],
    armB:  [[0, 6], [180, -6], [360, 6]],
    legF:  [[0, -8], [180, 8], [360, -8]] } },
  rideidle: { dur: 1100, loop: true, tracks: {
    root: [[0, 0, 0, 0], [550, 0, 0, -3], [1100, 0, 0, 0]],
    tail: [[0, -4], [550, 5], [1100, -4]],
    head: [[0, 0], [550, -3], [1100, 0]] } }
};

/* ================= engine ================= */

var IMG = {}, MIPS = {};
var NAMES = ['soldier-head', 'soldier-torso', 'soldier-arm-front', 'soldier-arm-back', 'soldier-leg-front', 'soldier-leg-back',
  'sword', 'bow', 'arrow', 'shield', 'spear', 'goblin-head', 'goblin-torso', 'goblin-arm-front', 'goblin-arm-back',
  'goblin-leg-front', 'goblin-leg-back', 'horse-body', 'horse-legs-front', 'horse-legs-back', 'horse-tail'];

function loadAll(cb) {
  var left = NAMES.length + 1;
  function done() { if (--left === 0) cb(); }
  NAMES.forEach(function (n) {
    var im = new Image(); im.onload = done; im.onerror = function () { done(); };
    im.src = 'parts/' + n + '.png'; IMG[n] = im;
  });
  var b = new Image(); b.onload = done; b.onerror = done; b.src = '../assets/brute-sheet.png'; IMG.brute = b;
}

/* progressively halved copies so heavy downscales stay smooth */
function mip(name, level) {
  var key = name + ':' + level;
  if (MIPS[key]) return MIPS[key];
  var src = level === 1 ? IMG[name] : mip(name, level - 1);
  var w = Math.max(1, Math.round(src.width / 2)), h = Math.max(1, Math.round(src.height / 2));
  var c = document.createElement('canvas'); c.width = w; c.height = h;
  var x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  x.drawImage(src, 0, 0, w, h);
  return (MIPS[key] = c);
}

var EASE = {
  lin: function (u) { return u; },
  io: function (u) { return u * u * (3 - 2 * u); },
  out: function (u) { return 1 - (1 - u) * (1 - u); },
  in: function (u) { return u * u; }
};

function sample(keys, t) {
  if (!keys) return null;
  var n = keys.length, a, b, i;
  if (t <= keys[0][0]) return [keys[0][1] || 0, keys[0][2] || 0, keys[0][3] || 0];
  if (t >= keys[n - 1][0]) { b = keys[n - 1]; return [b[1] || 0, b[2] || 0, b[3] || 0]; }
  for (i = 0; i < n - 1; i++) if (t < keys[i + 1][0]) break;
  a = keys[i]; b = keys[i + 1];
  var u = (t - a[0]) / (b[0] - a[0]), e = EASE[b[4] || 'io'](u);
  return [(a[1] || 0) + ((b[1] || 0) - (a[1] || 0)) * e, (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * e, (a[3] || 0) + ((b[3] || 0) - (a[3] || 0)) * e];
}

function sampleAlpha(keys, t) {
  if (!keys) return 1;
  var s = sample(keys.map(function (k) { return [k[0], k[1]]; }), t);
  return s[0];
}

function mul(m, n) {
  return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
          m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
}
function T(x, y) { return [1, 0, 0, 1, x, y]; }
function R(deg) { var r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); return [c, s, -s, c, 0, 0]; }
function S(x, y) { return [x, 0, 0, y, 0, 0]; }

/* actor: a placed figure. pos = feet (canvas units). */
function Actor(o) {
  this.fig = o.fig; this.x = o.x; this.y = o.y; this.scale = o.scale; this.dir = o.dir || this.fig.face;
  this.ox = 0; this.oy = 0; this.rot = 0; this.alpha = 1;
  this.cur = null; this.base = o.base || 'idle'; this.phase = Math.random() * 900;
  this.tw = []; this.trail = null; this.sheet = o.sheet || null; this.hidden = false;
  this.home = { x: o.x, y: o.y };
}
Actor.prototype.play = function (name, t0, loop) { this.cur = { name: name, t0: t0, loop: !!loop }; };
Actor.prototype.setBase = function (name) { this.base = name; };
Actor.prototype.tween = function (prop, to, t0, dur, ease) {
  this.tw.push({ prop: prop, from: null, to: to, t0: t0, dur: dur, ease: ease || 'io' });
};
Actor.prototype.updateTweens = function (now) {
  for (var i = this.tw.length - 1; i >= 0; i--) {
    var w = this.tw[i];
    if (now < w.t0) continue;
    if (w.from === null) w.from = this[w.prop];
    var u = Math.min(1, (now - w.t0) / w.dur);
    this[w.prop] = w.from + (w.to - w.from) * EASE[w.ease](u);
    if (u >= 1) this.tw.splice(i, 1);
  }
};

/* returns {pose: {piece: [r,x,y]}, alpha, hide: {piece:true}} for the actor at time now */
Actor.prototype.pose = function (now) {
  var an, t, cur = this.cur, name, out = { tr: {}, alpha: 1, hide: {} };
  if (cur) {
    an = ANIMS[cur.name]; t = now - cur.t0;
    if (t >= an.dur && !cur.loop) {
      if (an.hold) t = an.dur; else { this.cur = null; cur = null; }
    }
  }
  if (!cur) { an = ANIMS[this.base]; t = now + this.phase; }
  if (an.loop) t = ((t % an.dur) + an.dur) % an.dur;
  var k;
  for (k in an.tracks) out.tr[k] = sample(an.tracks[k], t);
  out.alpha = sampleAlpha(an.alpha, t);
  if (an.hide) for (k in an.hide) an.hide[k].forEach(function (r) { if (t >= r[0] && t < r[1]) out.hide[k] = true; });
  return out;
};

function drawActor(ctx, k, a, now, px, py, alphaMul) {
  var fig = a.fig, P = fig.pieces, pose = a.pose(now), sgn = fig.face, flip = a.dir !== fig.face ? -1 : 1;
  var rt = pose.tr.root || [0, 0, 0];
  var sc = a.scale, dirSign = a.dir;
  var rotApplied = (rt[0] + a.rot) * dirSign;
  var base = mul(mul(mul(S(k, k), T(px + a.ox * 1 + rt[1] * sc * dirSign, py + a.oy + rt[2] * sc)), R(rotApplied)), S(sc * flip, sc));
  var mats = {}, list = [], name, p, m, par, r, d;
  var order = Object.keys(P);
  /* parents are always listed before children in the tables */
  order.forEach(function (n) {
    p = P[n]; d = pose.tr[n] || [0, 0, 0];
    if (!p.parent) {
      m = mul(base, T(p.attach[0], p.attach[1]));
    } else {
      par = P[p.parent];
      m = mul(mats[p.parent], T(p.attach[0] - par.pivot[0], p.attach[1] - par.pivot[1]));
    }
    r = (p.rest || 0) + d[0] * sgn;
    m = mul(m, R(r));
    if (p.s && p.s !== 1) m = mul(m, S(p.s, p.s));
    mats[n] = m;
    list.push({ n: n, p: p, m: m });
  });
  list.sort(function (x, y) { return x.p.z - y.p.z; });
  var eff = k * sc * Math.abs(flip);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, a.alpha * pose.alpha * (alphaMul === undefined ? 1 : alphaMul)));
  list.forEach(function (it) {
    if (pose.hide[it.n]) return;
    var p = it.p, m = it.m, e = eff * (p.s || 1) * (it.n === 'x' ? 1 : 1);
    var parentScale = 1, q = p;
    while (q.parent) { q = P[q.parent]; parentScale *= (q.s || 1); }
    e *= parentScale;
    var lvl = 0; while (e * Math.pow(2, lvl + 1) <= 1 && lvl < 6) lvl++;
    var im = lvl ? mip(p.img, lvl) : IMG[p.img], f = Math.pow(2, lvl);
    ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
    if (p.fx) ctx.scale(-1, 1);
    ctx.scale(f, f);
    ctx.drawImage(im, -p.pivot[0] / f, -p.pivot[1] / f);
  });
  ctx.restore();
}

/* sheet-based 3D brute */
function drawBrute(ctx, k, a, now) {
  var sh = a.sheet, fw = 160, row, frame, t;
  if (sh.mode === 'attack' || sh.mode === 'death') {
    t = (now - sh.t0) / sh.fdur; frame = Math.max(0, Math.min(9, Math.floor(t)));
    row = sh.mode === 'attack' ? 1 : 2;
  } else { row = 0; frame = 0; }
  var bob = sh.mode === 'idle' ? Math.sin((now + a.phase) / 450) * 0.8 : 0;
  var sz = a.scale * 160;                      /* 92 px for scale 0.575 */
  var dx = a.x + a.ox, dy = a.y + a.oy;
  ctx.save();
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.globalAlpha = Math.max(0, Math.min(1, a.alpha));
  ctx.drawImage(IMG.brute, frame * fw, row * fw, fw, fw, dx - sz / 2, dy - 128 * a.scale + bob, sz, sz);
  ctx.restore();
}

/* ================= scenes ================= */

function Scene(canvas, w, h) {
  this.cv = canvas; this.w = w; this.h = h; this.ctx = canvas.getContext('2d');
  this.actors = []; this.g = {}; this.fx = []; this.events = []; this.k = 1; this.bg = null; this.mv = 1;
  this.busy = false;
}
Scene.prototype.add = function (group, a) { this.actors.push(a); (this.g[group] = this.g[group] || []).push(a); return a; };
Scene.prototype.at = function (t0, ms, fn) { this.events.push({ t: t0 + ms, fn: fn, done: false }); };
Scene.prototype.fit = function (cssW) {
  var dpr = window.devicePixelRatio || 1;
  this.cv.width = Math.round(cssW * dpr); this.cv.height = Math.round(cssW * dpr * this.h / this.w);
  this.k = this.cv.width / this.w;
};
Scene.prototype.step = function (now) {
  var i, e;
  for (i = 0; i < this.events.length; i++) {
    e = this.events[i];
    if (!e.done && now >= e.t) { e.done = true; e.fn(now); }
  }
  this.events = this.events.filter(function (x) { return !x.done; });
  this.actors.forEach(function (a) { a.updateTweens(now); });
};
Scene.prototype.render = function (now) {
  var ctx = this.ctx, k = this.k, self = this;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#f4ecd8'; ctx.fillRect(0, 0, this.cv.width, this.cv.height);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  if (this.bg) this.bg(ctx, k);
  var order = this.actors.slice().sort(function (a, b) { return (a.y + a.oy) - (b.y + b.oy) || a.x - b.x; });
  order.forEach(function (a) {
    if (a.hidden) return;
    if (a.sheet) { drawBrute(ctx, k, a, now); return; }
    if (a.trail) {
      for (var i = a.trail.n; i >= 1; i--)
        drawActor(ctx, k, a, now - i * a.trail.dt, a.x + a.trail.vx * i, a.y + a.trail.vy * i, 0.34 / i);
    }
    drawActor(ctx, k, a, now, a.x, a.y);
  });
  this.fx = this.fx.filter(function (f) { return now < f.t0 + f.dur; });
  this.fx.forEach(function (f) { if (now >= f.t0) self.drawFx(ctx, k, f, now); });
};
Scene.prototype.drawFx = function (ctx, k, f, now) {
  var u = (now - f.t0) / f.dur, x, y;
  ctx.save(); ctx.setTransform(k, 0, 0, k, 0, 0);
  if (f.type === 'flash') {
    ctx.globalAlpha = 1 - u; ctx.fillStyle = '#fff6c8';
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.4 + u * 0.9), 0, 6.283); ctx.fill();
    ctx.strokeStyle = '#ff9d2e'; ctx.lineWidth = Math.max(1, f.r * 0.12);
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.6 + u * 1.2), 0, 6.283); ctx.stroke();
  } else if (f.type === 'num') {
    ctx.globalAlpha = 1 - u * u; ctx.fillStyle = '#c4361f'; ctx.strokeStyle = '#fff'; ctx.lineWidth = f.size * 0.18;
    ctx.font = '700 ' + f.size + 'px system-ui, sans-serif'; ctx.textAlign = 'center';
    y = f.y - u * f.size * 1.6; ctx.strokeText(f.text, f.x, y); ctx.fillText(f.text, f.x, y);
  } else if (f.type === 'arc') {
    ctx.globalAlpha = (1 - u) * 0.9; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = f.w; ctx.lineCap = 'round';
    var e1 = f.a0 + (f.a1 - f.a0) * Math.min(1, u * 2.2), e0 = e1 - 0.9;
    ctx.strokeStyle = 'rgba(59,47,34,0.5)'; ctx.lineWidth = f.w + 1.4;
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r, e0, e1); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = f.w;
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r, e0, e1); ctx.stroke();
  } else if (f.type === 'arrow') {
    x = f.x0 + (f.x1 - f.x0) * u; y = f.y0 + (f.y1 - f.y0) * u;
    ctx.globalAlpha = u > 0.85 ? (1 - u) / 0.15 : 1;
    var e = f.scale * k, lvl = 0; while (e * Math.pow(2, lvl + 1) <= 1 && lvl < 6) lvl++;
    var im = lvl ? mip('arrow', lvl) : IMG.arrow, ff = Math.pow(2, lvl);
    ctx.setTransform(k, 0, 0, k, 0, 0); ctx.translate(x, y); ctx.rotate(f.ang); ctx.scale(f.scale * ff, f.scale * ff);
    ctx.drawImage(im, -71 / ff, -11 / ff);
  } else if (f.type === 'line') {
    ctx.globalAlpha = (1 - u) * 0.5; ctx.strokeStyle = '#3b2f22'; ctx.lineWidth = f.w; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x + f.dx, f.y + f.dy); ctx.stroke();
  }
  ctx.restore();
};

/* ================= scenarios (work on any scene that supplies the named groups) ================= */

function revive(sc, actors, now, extra) {
  actors.forEach(function (a) {
    a.cur = null; a.rot = 0; a.tw = [];
    a.x = a.home.x; a.y = a.home.y; a.ox = 0; a.oy = 0; a.hidden = false; a.alpha = 0; a.trail = null;
    a.base = a.homeBase || a.base;
    a.tween('alpha', 1, now + (extra || 0), 220, 'lin');
  });
}

function scClash(sc, t0) {
  var sold = sc.g.clashSold, gobs = sc.g.clashGob, f = sc.fwd, m = sc.mv, i;
  sold.forEach(function (s, i) {
    var t = t0 + i * 80;
    s.play('walk', t, true);
    s.tween('ox', f[0] * 24 * m, t, 130, 'out'); s.tween('oy', f[1] * 24 * m, t, 130, 'out');
    sc.at(t, 130, function (n) { s.play('slash', n); });
    sc.at(t, 150, function (n) {
      sc.fx.push({ type: 'arc', t0: n + 40, dur: 170, x: s.x + s.ox + f[0] * 8 * m, y: s.y + s.oy - 14 * m * 1.0 + f[1] * 8 * m, r: 9 * m, a0: -2.6, a1: 0.5, w: 1.6 * m });
    });
  });
  gobs.forEach(function (g, j) {
    var t = t0 + 330 + j * 70;
    g.tween('ox', -f[0] * 18 * m, t - 40, 120, 'out'); g.tween('oy', -f[1] * 18 * m, t - 40, 120, 'out');
    sc.at(t, 0, function (n) { g.play('strike', n); });
  });
  var hitG = gobs[0], hitG2 = gobs[Math.min(2, gobs.length - 1)], hitS = sold[sold.length - 1];
  sc.at(t0, 420, function (n) {
    sc.fx.push({ type: 'flash', t0: n, dur: 180, x: hitG.x + hitG.ox, y: hitG.y + hitG.oy - 14 * m, r: 10 * m });
    sc.fx.push({ type: 'num', t0: n, dur: 420, x: hitG.x + hitG.ox, y: hitG.y + hitG.oy - 26 * m, size: 9 * m, text: '-3' });
  });
  sc.at(t0, 470, function (n) { hitG2.play('fall', n); });
  sc.at(t0, 560, function (n) {
    sc.fx.push({ type: 'flash', t0: n, dur: 180, x: hitS.x + hitS.ox, y: hitS.y + hitS.oy - 14 * m, r: 8 * m });
    sc.fx.push({ type: 'num', t0: n, dur: 380, x: hitS.x + hitS.ox, y: hitS.y + hitS.oy - 26 * m, size: 9 * m, text: '-2' });
  });
  sc.at(t0, 580, function (n) { hitS.play('fall', n); });
  sc.at(t0, 880, function (n) {
    sold.concat(gobs).forEach(function (a) { a.tween('ox', 0, n, 220, 'io'); a.tween('oy', 0, n, 220, 'io'); });
    sold.forEach(function (s) { s.play('idle', n, true); });
  });
  sc.at(t0, 1000, function (n) {
    sold.concat(gobs).forEach(function (a) { if (a.cur && a.cur.name === 'fall') { a.cur = null; a.alpha = 0; a.rot = 0; a.tween('alpha', 1, n, 200, 'lin'); } });
  });
  return 1250;
}

function scVolley(sc, t0) {
  var arch = sc.g.archer, gobs = sc.g.volleyGob, f = sc.fwd, m = sc.mv;
  arch.forEach(function (a, i) {
    var t = t0 + i * 60;
    sc.at(t, 0, function (n) { a.play('shoot', n); });
    sc.at(t, 230, function (n) {
      sc.fx.push({ type: 'arrow', t0: n, dur: 190, scale: sc.arrowScale, ang: Math.atan2(f[1], f[0]),
        x0: a.x + f[0] * 14 * m, y0: a.y - sc.arrowY, x1: a.x + f[0] * (f[1] ? 0 : 130) + 0, y1: a.y - sc.arrowY + f[1] * 72 });
    });
  });
  gobs.forEach(function (g, j) {
    sc.at(t0, 430 + (j % 3) * 40, function (n) {
      g.play('flinch', n);
      sc.fx.push({ type: 'flash', t0: n, dur: 140, x: g.x + g.ox, y: g.y - 14 * m, r: 5 * m });
    });
  });
  sc.at(t0, 560, function (n) {
    var g = gobs[0];
    sc.fx.push({ type: 'num', t0: n, dur: 380, x: g.x, y: g.y - 26 * m, size: 8 * m, text: '-1' });
  });
  return 950;
}

function scCharge(sc, t0) {
  var r = sc.g.rider[0], gobs = sc.g.chargeGob, m = sc.mv, up = sc.chargeVec;
  var dur = sc.chargeMs;
  r.play('gallop', t0, true); r.setBase('gallop');
  r.rot = sc.chargeRot;
  r.trail = { n: 3, dt: 38, vx: sc.trailV[0], vy: sc.trailV[1] };
  if (up) {
    r.tween('oy', up, t0, dur, 'in');
    gobs.forEach(function (g, i) {
      var dist = (g.y - (r.home.y)) / (up || -1);        /* fraction along the run */
      var hitT = Math.max(0.1, Math.min(0.95, (r.home.y - 12 - g.y) / (-up)));
      var side = (i % 2 ? 1 : -1);
      /* easeIn: position = u^2, so time fraction = sqrt(position fraction) */
      var tt = Math.sqrt(hitT) * dur;
      sc.at(t0, tt, function (n) {
        g.play('knock', n);
        g.tween('ox', side * 26 * m, n, 380, 'out'); g.tween('oy', g.oy - 8 * m, n, 380, 'out');
        sc.fx.push({ type: 'flash', t0: n, dur: 150, x: g.x, y: g.y - 12 * m, r: 7 * m });
        if (i === 0) sc.fx.push({ type: 'num', t0: n, dur: 380, x: g.x, y: g.y - 26 * m, size: 9 * m, text: '-4' });
      });
    });
  } else {
    gobs.forEach(function (g, i) {
      var tt = 200 + i * 130, side = (i % 2 ? 1 : -1);
      sc.at(t0, tt, function (n) {
        g.play('knock', n);
        g.tween('ox', side * 26 * m, n, 380, 'out');
        sc.fx.push({ type: 'flash', t0: n, dur: 150, x: g.x, y: g.y - 12 * m, r: 7 * m });
      });
    });
  }
  /* streak lines */
  var lines = [-9, -3, 4, 10];
  lines.forEach(function (lx, i) {
    sc.at(t0, 60 + i * 90, function (n) {
      sc.fx.push({ type: 'line', t0: n, dur: 200, x: r.x + r.ox + lx * m + (sc.chargeVec ? 0 : -30 * m), y: r.y + r.oy + (sc.chargeVec ? 6 * m : lx * m - 12 * m), dx: sc.chargeVec ? 0 : -14 * m, dy: sc.chargeVec ? 14 * m : 0, w: 1.2 * m });
    });
  });
  sc.at(t0, dur + 60, function (n) {
    r.setBase('rideidle'); r.cur = null; r.trail = null; r.rot = 0; r.alpha = 0; r.ox = 0; r.oy = 0; r.tw = [];
    r.tween('alpha', 1, n + 150, 250, 'lin');
    gobs.forEach(function (g) { g.cur = null; g.ox = 0; g.oy = 0; g.tw = []; g.alpha = 0; g.rot = 0; g.tween('alpha', 1, n + 150, 250, 'lin'); });
  });
  return dur + 500;
}

function scBrute(sc, t0) {
  var b = sc.g.brute[0], sold = sc.g.bruteSold, m = sc.mv;
  b.sheet.mode = 'attack'; b.sheet.t0 = t0; b.sheet.fdur = 60;
  b.tween('oy', 4 * m, t0, 200, 'out');
  sc.at(t0, 240, function (n) {
    sold.forEach(function (s, i) { s.play('flinch', n + i * 30); });
    sc.fx.push({ type: 'flash', t0: n, dur: 200, x: sold[1].x, y: sold[1].y - 14 * m, r: 13 * m });
    sc.fx.push({ type: 'num', t0: n, dur: 420, x: sold[1].x, y: sold[1].y - 26 * m, size: 10 * m, text: '-5' });
  });
  sc.at(t0, 330, function (n) { sold[2].play('fall', n); });
  sc.at(t0, 600, function (n) { b.oy = 0; b.sheet.mode = 'death'; b.sheet.t0 = n; b.sheet.fdur = 70; });
  sc.at(t0, 1450, function (n) {
    b.tween('alpha', 0, n, 200, 'lin');
  });
  sc.at(t0, 1700, function (n) {
    b.sheet.mode = 'idle'; b.alpha = 0; b.tween('alpha', 1, n, 250, 'lin');
    sold[2].cur = null; sold[2].alpha = 0; sold[2].tween('alpha', 1, n, 250, 'lin');
  });
  return 2050;
}

/* ================= building the two scenes ================= */

var K32 = 32 / 214, K28 = 28 / 205;
var strip, big;

function mk(sc, group, figDef, o) { return sc.add(group, new Actor(Object.assign({ fig: figDef }, o))); }

function buildStrip(cv) {
  var sc = new Scene(cv, 360, 216), A = SOLDIER;
  var fSword = buildFig(A, 'sword'), fBow = buildFig(A, 'bow'), fShield = buildFig(A, 'shield'), fSpear = buildFig(A, 'spear');
  var fG = buildFig(GOBLIN), fR = buildFig(RIDER);
  sc.fwd = [0, -1]; sc.mv = 1; sc.arrowScale = 0.25; sc.arrowY = 18; sc.chargeVec = -270; sc.chargeRot = -35; sc.trailV = [0, 7]; sc.chargeMs = 650;
  sc.bg = function (ctx, k) {
    ctx.fillStyle = 'rgba(59,47,34,0.06)';
    for (var c = 0; c < 6; c++) for (var r = 0; r < 6; r++) ctx.fillRect((c * 60 + 1) * k, (r * 36 + 1) * k, 58 * k, 34 * k);
  };
  function feet(row) { return (row + 1) * 36 - 3; }
  function row4(group, fig, col, row, n, extra) {
    for (var i = 0; i < n; i++) {
      var a = mk(sc, group, fig, { x: col * 60 + 8 + i * 15 + (n < 4 ? 4 : 0), y: feet(row) + (i % 2 ? 1.5 : 0), scale: K32, dir: 1 });
      a.homeBase = 'idle'; if (extra) extra(a, i);
    }
  }
  /* lane 0: 4 swords vs 3 grunts (Clash) */
  row4('clashSold', fSword, 0, 4, 4);
  for (var i = 0; i < 3; i++) { var g = mk(sc, 'clashGob', fG, { x: 10 + i * 20, y: feet(2) + (i % 2 ? 1.5 : 0), scale: K28, dir: -1 }); }
  /* lane 1: 3 archers vs 6 grunts (Volley) */
  row4('archer', fBow, 1, 4, 3);
  for (i = 0; i < 6; i++) {
    mk(sc, 'volleyGob', fG, { x: 60 + 7 + (i % 3) * 17 + (i < 3 ? 0 : 7), y: feet(2) - (i < 3 ? 8 : 0), scale: K28, dir: -1 });
  }
  /* lane 2: 2 shield + 2 spear */
  mk(sc, 'shield', fShield, { x: 120 + 8, y: feet(4), scale: K32, dir: 1 });
  mk(sc, 'spear', fSpear, { x: 120 + 23, y: feet(4) + 1.5, scale: K32, dir: 1 });
  mk(sc, 'shield', fShield, { x: 120 + 38, y: feet(4), scale: K32, dir: 1 });
  mk(sc, 'spear', fSpear, { x: 120 + 53, y: feet(4) + 1.5, scale: K32, dir: 1 });
  /* lane 3: 3D brute over 3 soldiers */
  var br = mk(sc, 'brute', fG, { x: 180 + 30, y: feet(2) + 3, scale: 92 / 160, dir: -1, sheet: { mode: 'idle', t0: 0, fdur: 60 } });
  for (i = 0; i < 3; i++) { var s = mk(sc, 'bruteSold', i === 1 ? fSpear : fSword, { x: 180 + 12 + i * 18, y: feet(3) + (i % 2 ? 1.5 : 0), scale: K32, dir: 1 }); s.homeBase = 'idle'; }
  /* lane 4: rider + grunts (Charge) */
  var rd = mk(sc, 'rider', fR, { x: 240 + 30, y: feet(5), scale: 0.15, dir: 1, base: 'rideidle' });
  rd.home = { x: rd.x, y: rd.y };
  for (i = 0; i < 3; i++) mk(sc, 'chargeGob', fG, { x: 240 + 12 + i * 18, y: feet(3) + (i % 2 ? 1.5 : 0), scale: K28, dir: -1 });
  for (i = 0; i < 3; i++) mk(sc, 'chargeGob', fG, { x: 240 + 14 + i * 16, y: feet(1) + (i % 2 ? 1.5 : 0), scale: K28, dir: -1 });
  return sc;
}

function buildBig(cv) {
  var sc = new Scene(cv, 360, 540), A = SOLDIER;
  sc.fwd = [1, 0]; sc.mv = 1.4; sc.arrowScale = 0.6; sc.arrowY = 88; sc.chargeVec = 0; sc.chargeRot = 0; sc.trailV = [-14, 0]; sc.chargeMs = 650;
  sc.bg = function (ctx, k) {
    ctx.fillStyle = 'rgba(59,47,34,0.06)';
    for (var c = 0; c < 2; c++) for (var r = 0; r < 3; r++) ctx.fillRect((c * 180 + 2) * k, (r * 180 + 2) * k, 176 * k, 176 * k);
  };
  var K = K32 * 4, KG = K28 * 4;
  var sw = mk(sc, 'clashSold', buildFig(A, 'sword'), { x: 60, y: 160, scale: K, dir: 1 });
  var bo = mk(sc, 'archer', buildFig(A, 'bow'), { x: 235, y: 160, scale: K, dir: 1 });
  var sh = mk(sc, 'shield', buildFig(A, 'shield'), { x: 60, y: 340, scale: K, dir: 1 });
  var sp = mk(sc, 'spear', buildFig(A, 'spear'), { x: 235, y: 340, scale: K, dir: 1 });
  var gb = mk(sc, 'clashGob', buildFig(GOBLIN), { x: 90, y: 520, scale: KG, dir: -1 });
  var rd = mk(sc, 'rider', buildFig(RIDER), { x: 270, y: 520, scale: 0.6, dir: 1, base: 'rideidle' });
  rd.home = { x: rd.x, y: rd.y };
  sc.g.volleyGob = [gb]; sc.g.chargeGob = [gb];
  return sc;
}

/* ================= clock, loop, UI ================= */

var manual = null, wall0 = performance.now();
function clock() { return manual !== null ? manual : performance.now() - wall0; }

var running = false, loopOn = false, loopIdx = 0;
var ORDER = ['clash', 'volley', 'charge', 'brute'];

function run(which, done) {
  if (running) return;
  running = true;
  var now = clock(), d1 = 0, d2 = 0;
  var fns = { clash: scClash, volley: scVolley, charge: scCharge, brute: scBrute };
  d1 = fns[which](strip, now);
  if (which !== 'brute') d2 = fns[which](big, now);
  var total = Math.max(d1, d2);
  setTimeout(function () { running = false; if (done) done(); }, manual !== null ? 0 : total);
  if (manual !== null) { running = false; }
  return total;
}

function loopNext() {
  if (!loopOn) return;
  run(ORDER[loopIdx++ % 4], function () { setTimeout(loopNext, 250); });
}

function frame() {
  var now = clock();
  strip.step(now); big.step(now);
  strip.render(now); big.render(now);
}
function tick() { frame(); requestAnimationFrame(tick); }

function resize() {
  var w = Math.min(window.innerWidth, 480);
  strip.fit(w); big.fit(w);
}

function init() {
  strip = buildStrip(document.getElementById('strip'));
  big = buildBig(document.getElementById('big'));
  /* start all idle loops */
  strip.actors.concat(big.actors).forEach(function (a) { if (!a.sheet) { a.cur = null; } });
  resize(); window.addEventListener('resize', resize);
  function bind(id, which) {
    document.getElementById(id).addEventListener('click', function () { loopOn = false; document.getElementById('loop').classList.remove('on'); run(which); });
  }
  bind('b-clash', 'clash'); bind('b-volley', 'volley'); bind('b-charge', 'charge'); bind('b-brute', 'brute');
  document.getElementById('loop').addEventListener('click', function () {
    loopOn = !loopOn; this.classList.toggle('on', loopOn);
    if (loopOn) loopNext();
  });
  window.ART = {
    strip: strip, big: big, run: run, frame: frame, resize: resize,
    freeze: function (t) { manual = t; }, setTime: function (t) { manual = t; }, time: clock
  };
  if (/debug/.test(location.search)) window.ART.debug = true;
  tick();
}

loadAll(init);
})();
