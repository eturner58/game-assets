(function () {
'use strict';

/* ================= DATA: one table per figure (part-pixel units, y down) =================
   piece: img, parent, pivot (point on the piece that sits at the joint), attach (point on the
   parent image where the joint is; for a root piece: figure space, origin = feet), z (draw order),
   rest (degrees), s (scale, inherited by children), fx (mirror about the pivot),
   abs (rest/track angle is measured in the figure frame, not relative to the parent),
   elbow / hand (arm pieces only: where the next joint / the fist sits on the piece, for the 2-bone solver).
   arms: shoulder points on the torso and the two pieces of each chain.                     */

var SOLDIER = {
  face: 1, H: 214,
  pieces: {
    torso: { img: 'soldier-torso', pivot: [36, 76], attach: [0, -70], z: 5 },
    head:  { img: 'soldier-head', parent: 'torso', pivot: [50, 78], attach: [36, 10], z: 9 },
    uarmF: { img: 'soldier-upper-arm-front', parent: 'torso', pivot: [12.5, 9], attach: [61, 27], z: 10, elbow: [10, 34] },
    farmF: { img: 'soldier-forearm-front', parent: 'uarmF', pivot: [10.5, 5], attach: [10, 34], z: 10.2, hand: [16.8, 35.4] },
    uarmB: { img: 'soldier-upper-arm-back', parent: 'torso', pivot: [12.5, 9], attach: [4, 31], z: 2, elbow: [10, 35] },
    farmB: { img: 'soldier-forearm-back', parent: 'uarmB', pivot: [10.5, 5], attach: [10, 35], z: 2.2, hand: [17.2, 36.1] },
    legF:  { img: 'soldier-leg-front', parent: 'torso', pivot: [26, 10], attach: [42, 76], z: 4 },
    legB:  { img: 'soldier-leg-back', parent: 'torso', pivot: [28, 10], attach: [28, 76], z: 3 }
  },
  arms: { F: { up: 'uarmF', fore: 'farmF' }, B: { up: 'uarmB', fore: 'farmB' } }
};

/* what the fists hold. hands = rest positions of the two fists in torso-image coordinates.
   held items attach at the fist (the hole in the soldier fist); abs = angle in the figure frame */
var HELD = {
  none:   { hands: { F: [74, 70], B: [18, 86] } },
  sword:  { hands: { F: [80, 50], B: [18, 86] },
            add: { held: { img: 'sword', parent: 'farmF', pivot: [21, 68], z: 10.1, rest: -40, abs: true } } },
  bow:    { hands: { F: [112, 8], B: [58, 14] },
            tweak: { uarmB: { z: 8 }, farmB: { z: 10.5 } },
            add: { held:  { img: 'bow', parent: 'farmF', pivot: [74, 48], z: 10.1, rest: 0, abs: true },
                   arrow: { img: 'arrow-thick', parent: 'torso', pivot: [3, 16], z: 10.3, follow: 'B', aim: 'F' } } },
  shield: { hands: { F: [76, 56], B: [18, 86] },
            add: { held: { img: 'shield', parent: 'farmF', pivot: [68, 45], z: 10.1, rest: 0, abs: true } } },
  spear:  { hands: { F: [80, 52], B: [18, 86] },
            add: { held: { img: 'spear', parent: 'farmF', pivot: [70, 49], z: 10.1, rest: -42, abs: true } } },
  stick:  { hands: { F: [80, 50], B: [18, 86] },
            add: { held: { img: 'stick', parent: 'farmF', pivot: [16, 12], z: 10.1, rest: -65, abs: true } } },
  club:   { hands: { F: [80, 50], B: [18, 86] },
            add: { held: { img: 'club', parent: 'farmF', pivot: [22, 19], z: 10.1, rest: -60, abs: true } } },
  rock:   { hands: { F: [76, 46], B: [18, 86] },
            add: { held: { img: 'rock', parent: 'farmF', pivot: [18, 15], z: 10.1, rest: 0, abs: true } } }
};

var GOBLIN = {
  face: -1, H: 205,
  pieces: {
    torso: { img: 'goblin-torso', pivot: [35, 76], attach: [0, -60], z: 5 },
    head:  { img: 'goblin-head', parent: 'torso', pivot: [68, 74], attach: [35, 8], z: 9 },
    uarmF: { img: 'goblin-upper-arm', parent: 'torso', pivot: [9, 8], attach: [18, 28], z: 10, elbow: [14, 34] },
    farmF: { img: 'goblin-forearm', parent: 'uarmF', pivot: [16, 6], attach: [14, 34], z: 10.2, hand: [11, 34] },
    uarmB: { img: 'goblin-upper-arm', parent: 'torso', pivot: [9, 8], attach: [58, 28], z: 2, elbow: [14, 34] },
    farmB: { img: 'goblin-forearm', parent: 'uarmB', pivot: [16, 6], attach: [14, 34], z: 2.2, hand: [11, 34] },
    legF:  { img: 'goblin-leg-front', parent: 'torso', pivot: [40, 10], attach: [26, 76], z: 4 },
    legB:  { img: 'goblin-leg-back', parent: 'torso', pivot: [21, 10], attach: [44, 76], z: 3, fx: true }
  },
  arms: { F: { up: 'uarmF', fore: 'farmF' }, B: { up: 'uarmB', fore: 'farmB' } },
  hands: { F: [4, 62], B: [76, 66] }
};
var GOBLIN_SWORD = { hands: { F: [6, 54], B: [76, 66] },
  add: { held: { img: 'goblin-sword', parent: 'farmF', pivot: [12, 30], z: 10.1, rest: 40, abs: true, fx: true } } };

var RIDER = {
  face: 1, H: 230,
  pieces: {
    body:  { img: 'horse-body', pivot: [100, 60], attach: [0, -92], z: 0 },
    bLegs: { img: 'horse-legs-back', parent: 'body', pivot: [52, 5], attach: [44, 76], z: -2 },
    fLegs: { img: 'horse-legs-front', parent: 'body', pivot: [55, 5], attach: [115, 70], z: -1 },
    tail:  { img: 'horse-tail', parent: 'body', pivot: [95, 10], attach: [16, 66], z: -0.5 },
    torso: { img: 'soldier-torso', parent: 'body', pivot: [36, 76], attach: [58, 72], z: 2, s: 0.8 },
    head:  { img: 'soldier-head', parent: 'torso', pivot: [50, 78], attach: [36, 10], z: 6 },
    uarmF: { img: 'soldier-upper-arm-front', parent: 'torso', pivot: [12.5, 9], attach: [61, 27], z: 5, elbow: [10, 34] },
    farmF: { img: 'soldier-forearm-front', parent: 'uarmF', pivot: [10.5, 5], attach: [10, 34], z: 5.2, hand: [16.8, 35.4] },
    uarmB: { img: 'soldier-upper-arm-back', parent: 'torso', pivot: [12.5, 9], attach: [9, 30], z: 1, elbow: [10, 35] },
    farmB: { img: 'soldier-forearm-back', parent: 'uarmB', pivot: [10.5, 5], attach: [10, 35], z: 1.2, hand: [17.2, 36.1] },
    legF:  { img: 'rider-leg', parent: 'torso', pivot: [18, 8], attach: [34, 72], z: 3, rest: 0 }
  },
  arms: { F: { up: 'uarmF', fore: 'farmF' }, B: { up: 'uarmB', fore: 'farmB' } },
  hands: { F: [84, 52], B: [64, 60] }
};

function buildFig(base, heldKind) {
  var def = { face: base.face, H: base.H, pieces: {}, arms: base.arms, hands: null }, k, h;
  for (k in base.pieces) def.pieces[k] = Object.assign({}, base.pieces[k]);
  h = typeof heldKind === 'object' ? heldKind : HELD[heldKind || 'none'];
  def.hands = (heldKind ? h.hands : null) || base.hands || HELD.none.hands;
  if (heldKind && h.add) for (k in h.add) def.pieces[k] = Object.assign({}, h.add[k]);
  if (heldKind && h.tweak) for (k in h.tweak) Object.assign(def.pieces[k], h.tweak[k]);
  return def;
}

/* ================= ANIMATIONS: keyframes [t_ms, rot_deg, x, y, ease]; deltas on top of rest,
   authored as if the figure faces right (x forward, y down, negative rot = forward/up).
   handF / handB: x,y move the fist (the arm solves its own elbow). held: rot adds to its angle. =============== */

var ANIMS = {
  idle: { dur: 900, loop: true, tracks: {
    root:  [[0, 0, 0, 0], [450, 0, 0, -11], [900, 0, 0, 0]],
    head:  [[0, 0], [450, -3], [900, 0]],
    handF: [[0, 0, 0, 0], [450, 0, 2, -7], [900, 0, 0, 0]],
    handB: [[0, 0, 0, 0], [450, 0, -1, -5], [900, 0, 0, 0]],
    held:  [[0, 0], [450, 7], [900, 0]] } },
  walk: { dur: 520, loop: true, tracks: {
    root:  [[0, 0, 0, 0], [130, 0, 0, -9], [260, 0, 0, 0], [390, 0, 0, -9], [520, 0, 0, 0]],
    legF:  [[0, -30], [260, 30], [520, -30]],
    legB:  [[0, 30], [260, -30], [520, 30]],
    handF: [[0, 0, 10, -2], [260, 0, -10, 0], [520, 0, 10, -2]],
    handB: [[0, 0, -10, 0], [260, 0, 10, -2], [520, 0, -10, 0]] } },
  slash: { dur: 350, tracks: {
    root:  [[0, 0, 0, 0], [110, 0, -10, 0, 'out'], [165, 0, 24, 0, 'in'], [260, 0, 14, 0], [350, 0, 0, 0]],
    torso: [[0, 0], [110, -10], [165, 14], [350, 0]],
    head:  [[0, 0], [110, -6], [165, 6], [350, 0]],
    handF: [[0, 0, 0, 0], [110, 0, 6, -34, 'out'], [165, 0, 24, -6, 'in'], [250, 0, 16, 4], [350, 0, 0, 0]],
    held:  [[0, 0], [110, -85, 0, 0, 'out'], [165, 65, 0, 0, 'in'], [250, 35], [350, 0]],
    handB: [[0, 0, 0, 0], [110, 0, -4, -10], [165, 0, 4, 4], [350, 0, 0, 0]],
    legF:  [[0, 0], [110, -10], [165, 15], [350, 0]],
    legB:  [[0, 0], [165, -15], [350, 0]] } },
  smash: { dur: 380, tracks: {
    root:  [[0, 0, 0, 0], [120, 0, -8, 0, 'out'], [190, 0, 22, 0, 'in'], [380, 0, 0, 0]],
    torso: [[0, 0], [120, -12], [190, 16], [380, 0]],
    handF: [[0, 0, 0, 0], [120, 0, 4, -76, 'out'], [190, 0, 26, 10, 'in'], [260, 0, 14, 8], [380, 0, 0, 0]],
    held:  [[0, 0], [120, -45, 0, 0, 'out'], [190, 100, 0, 0, 'in'], [260, 85], [380, 0]],
    handB: [[0, 0, 0, 0], [120, 0, -8, -12], [190, 0, 4, 6], [380, 0, 0, 0]],
    legF:  [[0, 0], [190, 14], [380, 0]],
    legB:  [[0, 0], [190, -12], [380, 0]] } },
  thrust: { dur: 360, tracks: {
    root:  [[0, 0, 0, 0], [120, 0, -8, 0, 'out'], [190, 0, 30, 0, 'in'], [360, 0, 0, 0]],
    torso: [[0, 0], [120, -6], [190, 10], [360, 0]],
    handF: [[0, 0, 0, 0], [120, 0, -18, 6], [190, 0, 32, -8], [360, 0, 0, 0]],
    held:  [[0, 0], [120, -8], [190, 45], [360, 0]],
    handB: [[0, 0, 0, 0], [120, 0, -4, -4], [190, 0, 8, -4], [360, 0, 0, 0]],
    legF:  [[0, 0], [190, 15], [360, 0]],
    legB:  [[0, 0], [190, -15], [360, 0]] } },
  bash: { dur: 400, tracks: {
    root:  [[0, 0, 0, 0], [90, 0, -6, 0, 'out'], [160, 0, 22, 0, 'in'], [260, 0, 10, 0], [400, 0, 0, 0]],
    torso: [[0, 0], [90, -6], [160, 10], [400, 0]],
    handF: [[0, 0, 0, 0], [90, 0, -10, 4], [160, 0, 22, -6], [300, 0, 16, -4], [400, 0, 0, 0]],
    handB: [[0, 0, 0, 0], [160, 0, 6, -4], [400, 0, 0, 0]],
    legF:  [[0, 0], [160, 12], [400, 0]] } },
  shoot: { dur: 520, tracks: {
    root:  [[0, 0, 0, 0], [180, 0, -3, 0], [260, 0, -6, 0, 'in'], [520, 0, 0, 0]],
    torso: [[0, 0], [180, -4], [260, 3], [520, 0]],
    handB: [[0, 0, 0, 0], [180, 0, -22, -20, 'out'], [235, 0, -22, -20], [265, 0, -36, -22, 'in'], [340, 0, -20, 0], [520, 0, 0, 0]],
    handF: [[0, 0, 0, 0], [180, 0, 2, 0], [265, 0, -5, 0], [520, 0, 0, 0]] },
    hide: { arrow: [[265, 440]] },
    zs: { farmB: [[110, 330, 10.5]] } },
  throw: { dur: 440, tracks: {
    root:  [[0, 0, 0, 0], [140, 0, -8, 0, 'out'], [200, 0, 14, 0, 'in'], [440, 0, 0, 0]],
    torso: [[0, 0], [140, -12], [200, 14], [440, 0]],
    handF: [[0, 0, 0, 0], [140, 0, 6, -72, 'out'], [200, 0, 30, -50, 'in'], [290, 0, 14, 14], [440, 0, 0, 0]],
    handB: [[0, 0, 0, 0], [140, 0, 4, -14], [200, 0, 4, -4], [440, 0, 0, 0]],
    legF:  [[0, 0], [200, 12], [440, 0]],
    legB:  [[0, 0], [200, -12], [440, 0]] },
    hide: { held: [[205, 380]] } },
  flinch: { dur: 240, tracks: {
    root:  [[0, 0, 0, 0], [60, -8, -10, 0, 'out'], [240, 0, 0, 0]],
    torso: [[0, 0], [60, -10], [240, 0]],
    head:  [[0, 0], [60, -15], [240, 0]] } },
  strike: { dur: 300, tracks: {
    root:  [[0, 0, 0, 0], [90, 0, -8, 0, 'out'], [150, 0, 26, 0, 'in'], [300, 0, 0, 0]],
    torso: [[0, 0], [90, -8], [150, 10], [300, 0]],
    head:  [[0, 0], [150, 8], [300, 0]],
    handF: [[0, 0, 0, 0], [90, 0, -16, -22], [150, 0, 30, 14], [300, 0, 0, 0]],
    held:  [[0, 0], [90, -60], [150, 70], [300, 0]],
    handB: [[0, 0, 0, 0], [90, 0, -8, -10], [150, 0, 20, 6], [300, 0, 0, 0]] } },
  fall: { dur: 300, hold: true, alpha: [[0, 1], [150, 1], [300, 0]], tracks: {
    root:  [[0, 0, 0, 0], [120, -35, -8, -6, 'out'], [300, -85, -16, 6, 'in']],
    handF: [[0, 0, 0, 0], [150, 0, 20, -30]], handB: [[0, 0, 0, 0], [150, 0, 20, -24]] } },
  knock: { dur: 380, hold: true, alpha: [[0, 1], [200, 1], [380, 0]], tracks: {
    root:  [[0, 0, 0, 0], [140, -60, -6, -26, 'out'], [380, -150, -14, 0, 'in']],
    handF: [[0, 0, 0, 0], [140, 0, 24, -34]], handB: [[0, 0, 0, 0], [140, 0, 24, -30]] } },
  gallop: { dur: 360, loop: true, tracks: {
    root:  [[0, 0, 0, 0], [90, -3, 0, -9], [180, 0, 0, 0], [270, 3, 0, -9], [360, 0, 0, 0]],
    fLegs: [[0, -38], [180, 38], [360, -38]],
    bLegs: [[0, 38], [180, -38], [360, 38]],
    tail:  [[0, -10], [180, 12], [360, -10]],
    torso: [[0, 6], [180, -2], [360, 6]],
    head:  [[0, 0], [180, 3], [360, 0]],
    handF: [[0, 0, 0, 0], [180, 0, 3, -5], [360, 0, 0, 0]],
    handB: [[0, 0, 0, 0], [180, 0, 3, -4], [360, 0, 0, 0]],
    legF:  [[0, -6], [180, 6], [360, -6]] } },
  rideidle: { dur: 1100, loop: true, tracks: {
    root: [[0, 0, 0, 0], [550, 0, 0, -6], [1100, 0, 0, 0]],
    tail: [[0, -4], [550, 5], [1100, -4]],
    head: [[0, 0], [550, -3], [1100, 0]] } }
};

/* ================= engine ================= */

var IMG = {}, MIPS = {};
var NAMES = ['soldier-head', 'soldier-torso', 'soldier-leg-front', 'soldier-leg-back',
  'sword', 'bow', 'arrow', 'shield', 'spear', 'goblin-head', 'goblin-torso',
  'goblin-leg-front', 'goblin-leg-back', 'horse-body', 'horse-legs-front', 'horse-legs-back', 'horse-tail',
  'soldier-upper-arm-front', 'soldier-forearm-front', 'soldier-upper-arm-back', 'soldier-forearm-back',
  'rider-leg', 'arrow-thick', 'rock', 'stick', 'club', 'goblin-upper-arm', 'goblin-forearm', 'goblin-sword'];

function loadAll(cb) {
  var left = NAMES.length + 1;
  function done() { if (--left === 0) cb(); }
  NAMES.forEach(function (n) {
    var im = new Image(); im.onload = done; im.onerror = done;
    im.src = 'parts/' + n + '.png'; IMG[n] = im;
  });
  var b = new Image(); b.onload = done; b.onerror = done; b.src = '../assets/brute-sheet.png'; IMG.brute = b;
}

/* progressively halved copies so heavy downscales stay smooth (level n = 1/2^n size) */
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
  return sample(keys.map(function (k) { return [k[0], k[1]]; }), t)[0];
}

function mul(m, n) {
  return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
          m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
}
function T(x, y) { return [1, 0, 0, 1, x, y]; }
function R(deg) { var r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); return [c, s, -s, c, 0, 0]; }
function S(x, y) { return [x, 0, 0, y, 0, 0]; }
var D2R = Math.PI / 180;

/* two-bone solver in torso-image coordinates. returns rotations (degrees) for the upper piece
   (relative to the torso) and the forearm (relative to the upper piece). */
function solveArm(P, arm, target, face) {
  var U = P[arm.up], F = P[arm.fore];
  var vu = [U.elbow[0] - U.pivot[0], U.elbow[1] - U.pivot[1]];
  var vf = [F.hand[0] - F.pivot[0], F.hand[1] - F.pivot[1]];
  var L1 = Math.hypot(vu[0], vu[1]), L2 = Math.hypot(vf[0], vf[1]);
  var a1 = Math.atan2(vu[1], vu[0]), a2 = Math.atan2(vf[1], vf[0]);
  var sx = U.attach[0], sy = U.attach[1];
  var dx = target[0] - sx, dy = target[1] - sy, d = Math.hypot(dx, dy);
  var dmax = L1 + L2 - 0.5, dmin = Math.abs(L1 - L2) + 0.5;
  if (d > dmax) { dx *= dmax / d; dy *= dmax / d; d = dmax; }
  if (d < dmin) { dx *= dmin / d; dy *= dmin / d; d = dmin; }
  var al = Math.atan2(dy, dx), A = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
  var best = null, bestScore = -1e9, sgn, th1, ex, ey, score;
  for (sgn = -1; sgn <= 1; sgn += 2) {
    th1 = al + sgn * A; ex = Math.cos(th1) * L1; ey = Math.sin(th1) * L1;
    score = ex * (-0.5 * face) + ey * 1;
    if (score > bestScore) { bestScore = score; best = th1; }
  }
  var tx = sx + dx, ty = sy + dy;
  var ex2 = sx + Math.cos(best) * L1, ey2 = sy + Math.sin(best) * L1;
  var th2 = Math.atan2(ty - ey2, tx - ex2);
  var R1 = best - a1, R2 = th2 - a2;
  return { up: R1 / D2R, fore: (R2 - R1) / D2R };
}

/* actor: a placed figure. x, y = feet (canvas units). */
function Actor(o) {
  this.fig = o.fig; this.x = o.x; this.y = o.y; this.scale = o.scale; this.dir = o.dir || this.fig.face;
  this.ox = 0; this.oy = 0; this.rot = 0; this.alpha = 1;
  this.cur = null; this.base = o.base || 'idle'; this.phase = Math.random() * 900;
  this.tw = []; this.trail = null; this.sheet = o.sheet || null; this.hidden = false;
  this.home = { x: o.x, y: o.y }; this.homeBase = this.base;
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
Actor.prototype.reset = function () {
  this.cur = null; this.tw = []; this.x = this.home.x; this.y = this.home.y; this.ox = 0; this.oy = 0;
  this.rot = 0; this.alpha = 1; this.hidden = false; this.trail = null; this.base = this.homeBase;
  if (this.sheet) { this.sheet.mode = 'idle'; }
};

Actor.prototype.pose = function (now) {
  var an, t, cur = this.cur, out = { tr: {}, alpha: 1, hide: {}, zs: {} }, k;
  if (cur) {
    an = ANIMS[cur.name]; t = now - cur.t0;
    if (t >= an.dur && !cur.loop) {
      if (an.hold) t = an.dur; else { this.cur = null; cur = null; }
    }
  }
  if (!cur) { an = ANIMS[this.base]; t = now + this.phase; }
  if (an.loop) t = ((t % an.dur) + an.dur) % an.dur;
  for (k in an.tracks) out.tr[k] = sample(an.tracks[k], t);
  out.alpha = sampleAlpha(an.alpha, t);
  if (an.hide) for (k in an.hide) an.hide[k].forEach(function (r) { if (t >= r[0] && t < r[1]) out.hide[k] = true; });
  if (an.zs) for (k in an.zs) an.zs[k].forEach(function (r) { if (t >= r[0] && t < r[1]) out.zs[k] = r[2]; });
  return out;
};

function drawActor(ctx, k, a, now, px, py, alphaMul, dbg) {
  var fig = a.fig, P = fig.pieces, pose = a.pose(now), sgn = fig.face, flip = a.dir !== fig.face ? -1 : 1;
  var rt = pose.tr.root || [0, 0, 0], sc = a.scale, dirSign = a.dir;
  var base = mul(mul(mul(S(k, k), T(px + a.ox + rt[1] * sc * dirSign, py + a.oy + rt[2] * sc)), R((rt[0] + a.rot) * dirSign)), S(sc * flip, sc));
  var mats = {}, cum = {}, list = [], solved = {}, targets = {}, side, arm, tr;
  if (fig.arms) for (side in fig.arms) {
    arm = fig.arms[side]; tr = pose.tr['hand' + side] || [0, 0, 0];
    targets[side] = [fig.hands[side][0] + tr[1] * sgn, fig.hands[side][1] + tr[2]];
    solved[arm.up] = solveArm(P, arm, targets[side], sgn);
    solved[arm.fore] = { rel: true, v: solved[arm.up].fore };
  }
  var order = Object.keys(P);
  order.forEach(function (n) {
    var p = P[n], d = pose.tr[n] || [0, 0, 0], m, r, pc = p.parent ? cum[p.parent] : 0, par;
    if (!p.parent) {
      m = mul(base, T(p.attach[0], p.attach[1]));
    } else if (p.follow) {
      var tg = targets[p.follow];
      m = mul(mats[p.parent], T(tg[0] - P[p.parent].pivot[0], tg[1] - P[p.parent].pivot[1]));
    } else {
      par = P[p.parent];
      var at = p.attach;
      if (!at) {                       /* held items sit at the fist */
        at = par.hand;
      }
      m = mul(mats[p.parent], T(at[0] - par.pivot[0], at[1] - par.pivot[1]));
    }
    if (solved[n] && !solved[n].rel) r = solved[n].up + d[0] * sgn;
    else if (solved[n]) r = solved[n].v + d[0] * sgn;
    else if (p.aim) {
      var tf = targets[p.aim], tb = targets[p.follow];
      r = Math.atan2(tf[1] - tb[1], tf[0] - tb[0]) / D2R - pc;
    } else if (p.abs) r = (p.rest || 0) + d[0] * sgn - pc;
    else r = (p.rest || 0) + d[0] * sgn;
    cum[n] = pc + r;
    m = mul(m, R(r));
    if (p.s && p.s !== 1) m = mul(m, S(p.s, p.s));
    mats[n] = m;
    list.push({ n: n, p: p, m: m, z: pose.zs[n] !== undefined ? pose.zs[n] : p.z });
  });
  list.sort(function (x, y) { return x.z - y.z; });
  var eff = k * sc;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, a.alpha * pose.alpha * (alphaMul === undefined ? 1 : alphaMul)));
  list.forEach(function (it) {
    if (pose.hide[it.n]) return;
    var p = it.p, m = it.m, e = eff * (p.s || 1), q = p;
    while (q.parent) { q = P[q.parent]; e *= (q.s || 1); }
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
  var bob = sh.mode === 'idle' ? Math.sin((now + a.phase) / 450) * 0.8 * (a.scale / 0.575) : 0;
  var sz = a.scale * 160;
  ctx.save();
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.globalAlpha = Math.max(0, Math.min(1, a.alpha));
  ctx.drawImage(IMG.brute, frame * fw, row * fw, fw, fw, a.x + a.ox - sz / 2, a.y + a.oy - 128 * a.scale + bob, sz, sz);
  ctx.restore();
}

/* ================= scenes ================= */

function Scene(canvas, w, h) {
  this.cv = canvas; this.w = w; this.h = h; this.ctx = canvas.getContext('2d');
  this.actors = []; this.g = {}; this.fx = []; this.events = []; this.k = 1; this.bg = null; this.mv = 1;
}
Scene.prototype.add = function (group, a) { this.actors.push(a); (this.g[group] = this.g[group] || []).push(a); return a; };
Scene.prototype.at = function (t0, ms, fn) { this.events.push({ t: t0 + ms, fn: fn, done: false }); };
Scene.prototype.reset = function () {
  this.events = []; this.fx = [];
  this.actors.forEach(function (a) { a.reset(); });
};
Scene.prototype.fit = function (cssW) {
  var dpr = window.devicePixelRatio || 1;
  this.cv.width = Math.round(cssW * dpr); this.cv.height = Math.round(cssW * dpr * this.h / this.w);
  this.k = this.cv.width / this.w;
};
Scene.prototype.step = function (now) {
  var i, e, evs = this.events;
  for (i = 0; i < evs.length; i++) {
    e = evs[i];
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
    ctx.globalAlpha = (1 - u) * 0.9; ctx.lineCap = 'round';
    var e1 = f.a0 + (f.a1 - f.a0) * Math.min(1, u * 2.2), e0 = e1 - 0.9;
    ctx.strokeStyle = 'rgba(59,47,34,0.5)'; ctx.lineWidth = f.w + 1.4;
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r, e0, e1); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = f.w;
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r, e0, e1); ctx.stroke();
  } else if (f.type === 'proj') {
    x = f.x0 + (f.x1 - f.x0) * u; y = f.y0 + (f.y1 - f.y0) * u - (f.arc || 0) * Math.sin(u * Math.PI);
    ctx.globalAlpha = u > 0.85 ? (1 - u) / 0.15 : 1;
    var e = f.scale * k, lvl = 0; while (e * Math.pow(2, lvl + 1) <= 1 && lvl < 6) lvl++;
    var im = lvl ? mip(f.img, lvl) : IMG[f.img], ff = Math.pow(2, lvl);
    ctx.translate(x, y); ctx.rotate(f.spin ? f.ang + u * f.spin : f.ang); ctx.scale(f.scale * ff, f.scale * ff);
    ctx.drawImage(im, -f.px / ff, -f.py / ff);
  } else if (f.type === 'line') {
    ctx.globalAlpha = (1 - u) * 0.5; ctx.strokeStyle = '#3b2f22'; ctx.lineWidth = f.w; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x + f.dx, f.y + f.dy); ctx.stroke();
  }
  ctx.restore();
};

/* ================= scenarios (work on any scene that supplies the named groups) ================= */

function scClash(sc, t0) {
  var sold = sc.g.clashSold, gobs = sc.g.clashGob, f = sc.fwd, m = sc.mv;
  sold.forEach(function (s, i) {
    var t = t0 + i * 80;
    s.play('walk', t, true);
    s.tween('ox', f[0] * 24 * m, t, 130, 'out'); s.tween('oy', f[1] * 24 * m, t, 130, 'out');
    sc.at(t, 130, function (n) { s.play('slash', n); });
    sc.at(t, 150, function (n) {
      sc.fx.push({ type: 'arc', t0: n + 40, dur: 170, x: s.x + s.ox + f[0] * 8 * m, y: s.y + s.oy - 14 * m + f[1] * 8 * m, r: 9 * m, a0: -2.6, a1: 0.5, w: 1.6 * m });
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
    sc.at(t, 265, function (n) {
      sc.fx.push({ type: 'proj', img: 'arrow-thick', px: 3, py: 16, t0: n, dur: 190, scale: sc.arrowScale, ang: Math.atan2(f[1], f[0]),
        x0: a.x + f[0] * 10 * m, y0: a.y - sc.arrowY, x1: a.x + f[0] * (f[1] ? 0 : 130), y1: a.y - sc.arrowY + f[1] * 72 });
    });
  });
  gobs.forEach(function (g, j) {
    sc.at(t0, 480 + (j % 3) * 40, function (n) {
      g.play('flinch', n);
      sc.fx.push({ type: 'flash', t0: n, dur: 140, x: g.x + g.ox, y: g.y - 14 * m, r: 5 * m });
    });
  });
  sc.at(t0, 600, function (n) {
    var g = gobs[0];
    sc.fx.push({ type: 'num', t0: n, dur: 380, x: g.x, y: g.y - 26 * m, size: 8 * m, text: '-1' });
  });
  return 1000;
}

function scSwing(sc, t0) {
  var sticks = sc.g.swingStick, clubs = sc.g.swingClub, rocks = sc.g.swingRock, f = sc.fwd, m = sc.mv;
  sticks.forEach(function (s, i) {
    sc.at(t0, i * 80, function (n) {
      s.play('slash', n);
      sc.fx.push({ type: 'arc', t0: n + 150, dur: 170, x: s.x + f[0] * 8 * m, y: s.y - 14 * m + f[1] * 8 * m, r: 9 * m, a0: -2.6, a1: 0.5, w: 1.4 * m });
    });
  });
  clubs.forEach(function (s, i) {
    sc.at(t0, 120 + i * 80, function (n) {
      s.play('smash', n);
      sc.fx.push({ type: 'flash', t0: n + 190, dur: 150, x: s.x + f[0] * 12 * m, y: s.y - 4 * m + f[1] * 12 * m, r: 6 * m });
    });
  });
  (sc.g.spear || []).forEach(function (s, i) { sc.at(t0, 60 + i * 90, function (n) { s.play('thrust', n); }); });
  (sc.g.shield || []).forEach(function (s, i) { sc.at(t0, 20 + i * 90, function (n) { s.play('bash', n); }); });
  rocks.forEach(function (s, i) {
    sc.at(t0, 240 + i * 80, function (n) {
      s.play('throw', n);
      sc.at(n, 200, function (n2) {
        sc.fx.push({ type: 'proj', img: 'rock', px: 18, py: 15, t0: n2, dur: 230, scale: sc.rockScale, ang: 0, spin: 9, arc: 10 * m,
          x0: s.x + f[0] * 8 * m, y0: s.y - sc.arrowY, x1: s.x + f[0] * (f[1] ? 0 : 110) + 0, y1: s.y - sc.arrowY + f[1] * 60 });
      });
    });
  });
  return 1000;
}

function scCharge(sc, t0) {
  var r = sc.g.rider[0], gobs = sc.g.chargeGob, m = sc.mv, up = sc.chargeVec, dur = sc.chargeMs;
  r.play('gallop', t0, true); r.setBase('gallop');
  r.rot = sc.chargeRot;
  r.trail = { n: 3, dt: 38, vx: sc.trailV[0], vy: sc.trailV[1] };
  if (up) {
    r.tween('oy', up, t0, dur, 'in');
    gobs.forEach(function (g, i) {
      var hitT = Math.max(0.1, Math.min(0.95, (r.home.y - 12 - g.y) / (-up)));
      var side = (i % 2 ? 1 : -1), tt = Math.sqrt(hitT) * dur;
      sc.at(t0, tt, function (n) {
        g.play('knock', n);
        g.tween('ox', side * 26 * m, n, 380, 'out'); g.tween('oy', g.oy - 8 * m, n, 380, 'out');
        sc.fx.push({ type: 'flash', t0: n, dur: 150, x: g.x, y: g.y - 12 * m, r: 7 * m });
        if (i === 0) sc.fx.push({ type: 'num', t0: n, dur: 380, x: g.x, y: g.y - 26 * m, size: 9 * m, text: '-4' });
      });
    });
  } else {
    gobs.forEach(function (g, i) {
      var side = (i % 2 ? 1 : -1);
      sc.at(t0, 200 + i * 130, function (n) {
        g.play('knock', n);
        g.tween('ox', side * 26 * m, n, 380, 'out');
        sc.fx.push({ type: 'flash', t0: n, dur: 150, x: g.x, y: g.y - 12 * m, r: 7 * m });
      });
    });
  }
  [-9, -3, 4, 10].forEach(function (lx, i) {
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
  var b = sc.g.brute[0], sold = sc.g.bruteSold || [], m = sc.mv;
  b.sheet.mode = 'attack'; b.sheet.t0 = t0; b.sheet.fdur = 60;
  b.tween('oy', 4 * m, t0, 200, 'out');
  sc.at(t0, 240, function (n) {
    if (!sold.length) return;
    sold.forEach(function (s, i) { s.play('flinch', n + i * 30); });
    sc.fx.push({ type: 'flash', t0: n, dur: 200, x: sold[1].x, y: sold[1].y - 14 * m, r: 13 * m });
    sc.fx.push({ type: 'num', t0: n, dur: 420, x: sold[1].x, y: sold[1].y - 26 * m, size: 10 * m, text: '-5' });
  });
  sc.at(t0, 330, function (n) { if (sold.length) sold[2].play('fall', n); });
  sc.at(t0, 600, function (n) { b.oy = 0; b.sheet.mode = 'death'; b.sheet.t0 = n; b.sheet.fdur = 70; });
  sc.at(t0, 1450, function (n) { b.tween('alpha', 0, n, 200, 'lin'); });
  sc.at(t0, 1700, function (n) {
    b.sheet.mode = 'idle'; b.alpha = 0; b.tween('alpha', 1, n, 250, 'lin');
    if (sold.length) { sold[2].cur = null; sold[2].alpha = 0; sold[2].tween('alpha', 1, n, 250, 'lin'); }
  });
  return 2050;
}

/* ================= building the two scenes ================= */

var K32 = 32 / 214, K28 = 28 / 205;
var strip, big;
var FIGS = {};

function mk(sc, group, figDef, o) { return sc.add(group, new Actor(Object.assign({ fig: figDef }, o))); }

function buildFigs() {
  var A = SOLDIER;
  FIGS.none = buildFig(A, 'none');
  ['sword', 'bow', 'shield', 'spear', 'stick', 'club', 'rock'].forEach(function (k) { FIGS[k] = buildFig(A, k); });
  FIGS.gob = buildFig(GOBLIN, GOBLIN_SWORD);
  FIGS.rider = buildFig(RIDER);
}

function buildStrip(cv) {
  var sc = new Scene(cv, 360, 216);
  sc.fwd = [0, -1]; sc.mv = 1; sc.arrowScale = 0.3; sc.arrowY = 18; sc.rockScale = 0.22;
  sc.chargeVec = -270; sc.chargeRot = -35; sc.trailV = [0, 7]; sc.chargeMs = 650;
  sc.bg = function (ctx, k) {
    ctx.fillStyle = 'rgba(59,47,34,0.06)';
    for (var c = 0; c < 6; c++) for (var r = 0; r < 6; r++) ctx.fillRect((c * 60 + 1) * k, (r * 36 + 1) * k, 58 * k, 34 * k);
  };
  function feet(row) { return (row + 1) * 36 - 3; }
  function rowOf(group, fig, col, row, n) {
    for (var i = 0; i < n; i++)
      mk(sc, group, fig, { x: col * 60 + 8 + i * 15 + (n < 4 ? 4 : 0), y: feet(row) + (i % 2 ? 1.5 : 0), scale: K32, dir: 1 });
  }
  var i, g;
  rowOf('clashSold', FIGS.sword, 0, 4, 4);                                   /* lane 0: swords vs 3 grunts */
  for (i = 0; i < 3; i++) mk(sc, 'clashGob', FIGS.gob, { x: 10 + i * 20, y: feet(2) + (i % 2 ? 1.5 : 0), scale: K28, dir: -1 });
  rowOf('archer', FIGS.bow, 1, 4, 3);                                        /* lane 1: archers vs 6 grunts */
  for (i = 0; i < 6; i++)
    mk(sc, 'volleyGob', FIGS.gob, { x: 60 + 7 + (i % 3) * 17 + (i < 3 ? 0 : 7), y: feet(2) - (i < 3 ? 8 : 0), scale: K28, dir: -1 });
  mk(sc, 'shield', FIGS.shield, { x: 128, y: feet(4), scale: K32, dir: 1 });  /* lane 2: 2 shield + 2 spear */
  mk(sc, 'spear', FIGS.spear, { x: 143, y: feet(4) + 1.5, scale: K32, dir: 1 });
  mk(sc, 'shield', FIGS.shield, { x: 158, y: feet(4), scale: K32, dir: 1 });
  mk(sc, 'spear', FIGS.spear, { x: 173, y: feet(4) + 1.5, scale: K32, dir: 1 });
  mk(sc, 'brute', FIGS.gob, { x: 210, y: feet(2) + 3, scale: 92 / 160, dir: -1, sheet: { mode: 'idle', t0: 0, fdur: 60 } });  /* lane 3 */
  for (i = 0; i < 3; i++) mk(sc, 'bruteSold', i === 1 ? FIGS.spear : FIGS.sword, { x: 192 + i * 18, y: feet(3) + (i % 2 ? 1.5 : 0), scale: K32, dir: 1 });
  var rd = mk(sc, 'rider', FIGS.rider, { x: 270, y: feet(5), scale: 0.15, dir: 1, base: 'rideidle' });   /* lane 4 */
  rd.home = { x: rd.x, y: rd.y };
  for (i = 0; i < 3; i++) mk(sc, 'chargeGob', FIGS.gob, { x: 252 + i * 18, y: feet(3) + (i % 2 ? 1.5 : 0), scale: K28, dir: -1 });
  for (i = 0; i < 3; i++) mk(sc, 'chargeGob', FIGS.gob, { x: 254 + i * 16, y: feet(1) + (i % 2 ? 1.5 : 0), scale: K28, dir: -1 });
  for (i = 0; i < 3; i++) {                                                  /* lane 5: stick, club, rock */
    g = 300 + 8 + i * 17;
    mk(sc, 'swingStick', FIGS.stick, { x: g, y: feet(3) + (i % 2 ? 1.5 : 0), scale: K32, dir: 1 });
    mk(sc, 'swingClub', FIGS.club, { x: g, y: feet(4) + (i % 2 ? 1.5 : 0), scale: K32, dir: 1 });
    mk(sc, 'swingRock', FIGS.rock, { x: g, y: feet(5) + (i % 2 ? 1.5 : 0), scale: K32, dir: 1 });
  }
  return sc;
}

function buildBig(cv) {
  var sc = new Scene(cv, 360, 1260);
  sc.fwd = [1, 0]; sc.mv = 1.4; sc.arrowScale = 0.9; sc.arrowY = 88; sc.rockScale = 0.6;
  sc.chargeVec = 0; sc.chargeRot = 0; sc.trailV = [-14, 0]; sc.chargeMs = 650;
  sc.bg = function (ctx, k) {
    ctx.fillStyle = 'rgba(59,47,34,0.06)';
    for (var c = 0; c < 2; c++) for (var r = 0; r < 5; r++) ctx.fillRect((c * 180 + 2) * k, (r * 180 + 2) * k, 176 * k, 176 * k);
    ctx.fillRect(2 * k, (900 + 2) * k, 356 * k, 356 * k);
  };
  var K = K32 * 4, KG = K28 * 4;
  mk(sc, 'clashSold', FIGS.sword, { x: 60, y: 160, scale: K, dir: 1 });
  mk(sc, 'archer', FIGS.bow, { x: 235, y: 160, scale: K, dir: 1 });
  mk(sc, 'shield', FIGS.shield, { x: 60, y: 340, scale: K, dir: 1 });
  mk(sc, 'spear', FIGS.spear, { x: 235, y: 340, scale: K, dir: 1 });
  mk(sc, 'swingStick', FIGS.stick, { x: 60, y: 520, scale: K, dir: 1 });
  mk(sc, 'swingClub', FIGS.club, { x: 235, y: 520, scale: K, dir: 1 });
  mk(sc, 'swingRock', FIGS.rock, { x: 60, y: 700, scale: K, dir: 1 });
  mk(sc, 'plain', FIGS.none, { x: 235, y: 700, scale: K, dir: 1 });
  var gb = mk(sc, 'clashGob', FIGS.gob, { x: 100, y: 880, scale: KG, dir: -1 });
  var rd = mk(sc, 'rider', FIGS.rider, { x: 255, y: 880, scale: 0.6, dir: 1, base: 'rideidle' });
  rd.home = { x: rd.x, y: rd.y };
  sc.g.volleyGob = [gb]; sc.g.chargeGob = [gb];
  mk(sc, 'brute', FIGS.gob, { x: 180, y: 900 + 280, scale: 0.575 * 3.8, dir: -1, sheet: { mode: 'idle', t0: 0, fdur: 60 } });
  return sc;
}

/* ================= clock, loop, UI ================= */

var manual = null, wall0 = performance.now();
function clock() { return manual !== null ? manual : performance.now() - wall0; }

var running = false, loopOn = false, loopIdx = 0;
var ORDER = ['clash', 'volley', 'swing', 'charge', 'brute'];
var FNS = { clash: scClash, volley: scVolley, charge: scCharge, brute: scBrute, swing: scSwing };

function run(which, done) {
  if (running && manual === null) return 0;
  var now = clock(), d1 = FNS[which](strip, now), d2 = which === 'swing' || which !== 'brute' ? FNS[which](big, now) : FNS.brute(big, now);
  var total = Math.max(d1, d2);
  if (manual === null) {
    running = true;
    setTimeout(function () { running = false; if (done) done(); }, total);
  }
  return total;
}

function loopNext() {
  if (!loopOn) return;
  run(ORDER[loopIdx++ % ORDER.length], function () { setTimeout(loopNext, 250); });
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
  buildFigs();
  strip = buildStrip(document.getElementById('strip'));
  big = buildBig(document.getElementById('big'));
  resize(); window.addEventListener('resize', resize);
  function bind(id, which) {
    document.getElementById(id).addEventListener('click', function () {
      loopOn = false; document.getElementById('loop').classList.remove('on'); run(which);
    });
  }
  bind('b-clash', 'clash'); bind('b-volley', 'volley'); bind('b-swing', 'swing'); bind('b-charge', 'charge'); bind('b-brute', 'brute');
  document.getElementById('loop').addEventListener('click', function () {
    loopOn = !loopOn; this.classList.toggle('on', loopOn);
    if (loopOn) loopNext();
  });
  window.ART = {
    strip: strip, big: big, run: run, frame: frame, resize: resize,
    reset: function () { strip.reset(); big.reset(); running = false; },
    freeze: function (t) { manual = t; }, time: clock
  };
  tick();
}

loadAll(init);
})();
