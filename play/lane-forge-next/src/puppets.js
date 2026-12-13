/* LF.puppets - jointed cut-paper figures for the lane battle.
   Plain script, no modules. Attaches to a global LF.
   LF.puppets.load(basePath, done)            basePath is the folder that holds parts/ (e.g. 'assets/')
   LF.puppets.draw(ctx, spec, x, y, height)   feet at (x, y), height px tall
   LF.puppets.drawSheet(ctx, name, row, t, x, y, size)   filmed sheet, t 0..1 across the 10 frames
   LF.puppets.addSheet(name, url)
   LF.puppets.effect(ctx, kind, t, x, y, size, angle)
   LF.puppets.pixelScale   canvas pixels per drawing unit (defaults to devicePixelRatio); only picks the mip level */
var LF = window.LF || (window.LF = {});
(function () {
'use strict';

/* ======================= TUNING TABLES =======================
   piece: img, parent, pivot (the point of the piece that sits on the joint), attach (the joint point on the parent's
   image; for a root piece: figure space, origin = feet), z (draw order), rest (degrees), s (scale, inherited by
   children), fx (mirror about the pivot), abs (angle measured in the figure frame), elbow / hand (arm pieces),
   follow / aim (the arrow: sits on one fist, points at the other). */

var SOLDIER = {
  face: 1, H: 214,
  pieces: {
    torso: { img: 'soldier-torso', pivot: [36, 76], attach: [0, -70], z: 5 },
    head:  { img: 'soldier-head', parent: 'torso', pivot: [50, 78], attach: [36, 10], z: 9 },
    uarmF: { img: 'soldier-upper-arm-back', parent: 'torso', pivot: [15, 11], attach: [48, 30], z: 2, elbow: [12, 42] },
    farmF: { img: 'soldier-forearm-back', parent: 'uarmF', pivot: [13, 6], attach: [12, 42], z: 2.2, hand: [21, 43.2] },
    uarmB: { img: 'soldier-upper-arm-front', parent: 'torso', pivot: [15, 11], attach: [10, 32], z: 10, elbow: [12, 41] },
    farmB: { img: 'soldier-forearm-front', parent: 'uarmB', pivot: [13, 6], attach: [12, 41], z: 10.2, hand: [20.5, 43.2] },
    legF:  { img: 'soldier-leg-front', parent: 'torso', pivot: [26, 10], attach: [42, 76], z: 4 },
    legB:  { img: 'soldier-leg-back', parent: 'torso', pivot: [28, 10], attach: [28, 76], z: 3 }
  },
  arms: { F: { up: 'uarmF', fore: 'farmF' }, B: { up: 'uarmB', fore: 'farmB' } },
  hands: { F: [82, 78], B: [6, 78] }
};

var GOBLIN = {
  face: -1, H: 205,
  pieces: {
    torso: { img: 'goblin-torso', pivot: [35, 76], attach: [0, -60], z: 5 },
    head:  { img: 'goblin-head', parent: 'torso', pivot: [68, 74], attach: [35, 8], z: 9 },
    uarmF: { img: 'goblin-upper-arm', parent: 'torso', pivot: [9, 8], attach: [30, 28], z: 2, elbow: [14, 34] },
    farmF: { img: 'goblin-forearm', parent: 'uarmF', pivot: [16, 6], attach: [14, 34], z: 2.2, hand: [11, 34] },
    uarmB: { img: 'goblin-upper-arm', parent: 'torso', pivot: [9, 8], attach: [60, 28], z: 10, elbow: [14, 34] },
    farmB: { img: 'goblin-forearm', parent: 'uarmB', pivot: [16, 6], attach: [14, 34], z: 10.2, hand: [11, 34] },
    legF:  { img: 'goblin-leg-front', parent: 'torso', pivot: [40, 10], attach: [26, 76], z: 4 },
    legB:  { img: 'goblin-leg-back', parent: 'torso', pivot: [21, 10], attach: [44, 76], z: 3, fx: true }
  },
  arms: { F: { up: 'uarmF', fore: 'farmF' }, B: { up: 'uarmB', fore: 'farmB' } },
  hands: { F: [-2, 58], B: [72, 74] }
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
    uarmF: { img: 'soldier-upper-arm-back', parent: 'torso', pivot: [15, 11], attach: [48, 30], z: 1, elbow: [12, 42] },
    farmF: { img: 'soldier-forearm-back', parent: 'uarmF', pivot: [13, 6], attach: [12, 42], z: 1.2, hand: [21, 43.2] },
    uarmB: { img: 'soldier-upper-arm-front', parent: 'torso', pivot: [15, 11], attach: [10, 32], z: 5, elbow: [12, 41] },
    farmB: { img: 'soldier-forearm-front', parent: 'uarmB', pivot: [13, 6], attach: [12, 41], z: 5.2, hand: [20.5, 43.2] },
    legF:  { img: 'rider-leg', parent: 'torso', pivot: [18, 8], attach: [34, 72], z: 3, rest: 0 }
  },
  arms: { F: { up: 'uarmF', fore: 'farmF' }, B: { up: 'uarmB', fore: 'farmB' } },
  hands: { F: [90, 50], B: [70, 62] }
};

/* what the fists hold. hands = rest positions of the two fists in torso-image coordinates; add = extra pieces
   (a held item sits on the front forearm's fist). One table per figure type. */
var HELD = {
  soldier: {
    none:   { hands: { F: [82, 78], B: [6, 78] } },
    sword:  { hands: { F: [84, 52], B: [6, 78] },
              add: { held: { img: 'sword', parent: 'farmF', pivot: [21, 68], z: 8.5, rest: -40, abs: true } } },
    bow:    { hands: { F: [112, 24], B: [62, 22] },
              add: { held:  { img: 'bow', parent: 'farmF', pivot: [74, 48], z: 10.1, rest: 0, abs: true },
                     arrow: { img: 'arrow-thick', parent: 'torso', pivot: [3, 16], z: 10.3, follow: 'B', aim: 'F' } } },
    shield: { hands: { F: [82, 60], B: [6, 78] },
              add: { held: { img: 'shield', parent: 'farmF', pivot: [46, 45], z: 11, rest: 0, abs: true } } },
    spear:  { hands: { F: [86, 50], B: [6, 78] },
              add: { held: { img: 'spear', parent: 'farmF', pivot: [70, 49], z: 8.5, rest: -42, abs: true } } },
    stick:  { hands: { F: [84, 52], B: [6, 78] },
              add: { held: { img: 'stick', parent: 'farmF', pivot: [16, 12], z: 8.5, rest: -65, abs: true } } },
    club:   { hands: { F: [84, 52], B: [6, 78] },
              add: { held: { img: 'club', parent: 'farmF', pivot: [22, 19], z: 8.5, rest: -60, abs: true } } },
    rock:   { hands: { F: [84, 48], B: [6, 78] },
              add: { held: { img: 'rock', parent: 'farmF', pivot: [18, 15], z: 8.5, rest: 0, abs: true } } },
    sling:  { hands: { F: [84, 50], B: [6, 78] },
              add: { held: { img: 'sling', parent: 'farmF', pivot: [52, 58], z: 8.5, rest: -12, abs: true, s: 0.85 } } }
  },
  goblin: {
    none:   { hands: { F: [-2, 58], B: [72, 74] } },
    gsword: { hands: { F: [2, 52], B: [72, 74] },
              add: { held: { img: 'goblin-sword', parent: 'farmF', pivot: [12, 30], z: 8.5, rest: 40, abs: true, fx: true } } },
    gclub:  { hands: { F: [2, 52], B: [72, 74] },
              add: { held: { img: 'goblin-club', parent: 'farmF', pivot: [14, 26], z: 8.5, rest: 50, abs: true, fx: true, s: 0.9 } } },
    gshield: { hands: { F: [24, 68], B: [72, 74] },
              add: { held: { img: 'goblin-shield', parent: 'farmF', pivot: [38, 46], z: 11, rest: 0, abs: true, s: 1.35 } } },
    gbow:   { hands: { F: [-30, 36], B: [14, 34] },
              add: { held:  { img: 'goblin-bow', parent: 'farmF', pivot: [48, 34], z: 10.1, rest: 0, abs: true, fx: true },
                     arrow: { img: 'arrow-thick', parent: 'torso', pivot: [3, 16], z: 10.3, follow: 'B', aim: 'F', s: 0.8 } } }
  }
};
/* a one-handed weapon and a shield on one figure: weapon in the far hand, shield on the near arm. Never the bow (two hands). */
['stick', 'club', 'sword', 'spear'].forEach(function (w) {
  var base = HELD.soldier[w];
  HELD.soldier[w + '+shield'] = { hands: { F: base.hands.F, B: [54, 70] },
    add: { held: base.add.held, held2: { img: 'shield', parent: 'farmB', pivot: [46, 45], z: 11, rest: 0, abs: true, s: 0.85 } } };
});
/* a held name that belongs to the other figure type falls back to the nearest one */
var HELD_ALIAS = { goblin: { stick: 'gclub', club: 'gclub', sword: 'gsword', bow: 'gbow', shield: 'gshield' },
                   soldier: { gclub: 'club', gsword: 'sword', gbow: 'bow', gshield: 'shield' } };

/* head extras (parent is the head piece, positions in the head image) */
var EXTRA = {
  soldier: {
    crown:   { img: 'crown', parent: 'head', pivot: [24, 34], attach: [48, 10], z: 9.5, rest: 4 }
  },
  goblin: {
    crown:   { img: 'crown', parent: 'head', pivot: [24, 34], attach: [78, 16], z: 9.5, rest: 8 },
    bandana: { img: 'bandana', parent: 'head', pivot: [14, 24], attach: [56, 24], z: 9.5, rest: 4, s: 0.95 }
  }
};
EXTRA.rider = EXTRA.soldier;

/* ======================= ANIMATIONS =======================
   keyframes [t_ms, rot_deg, x, y, ease]; deltas on top of rest, authored as if the figure faces right
   (x forward, y down, negative rot = forward/up). handF / handB move the fist (the arm solves its own elbow);
   held: rot adds to the held item's angle. */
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
    handF: [[0, 0, 0, 0], [110, 0, -50, -62, 'out'], [165, 0, 24, -4, 'in'], [250, 0, 16, 4], [350, 0, 0, 0]],
    held:  [[0, 0], [110, -85, 0, 0, 'out'], [165, 65, 0, 0, 'in'], [250, 35], [350, 0]],
    handB: [[0, 0, 0, 0], [110, 0, -4, -10], [165, 0, 4, 4], [350, 0, 0, 0]],
    legF:  [[0, 0], [110, -10], [165, 15], [350, 0]],
    legB:  [[0, 0], [165, -15], [350, 0]] } },
  smash: { dur: 380, tracks: {
    root:  [[0, 0, 0, 0], [120, 0, -8, 0, 'out'], [190, 0, 22, 0, 'in'], [380, 0, 0, 0]],
    torso: [[0, 0], [120, -12], [190, 16], [380, 0]],
    handF: [[0, 0, 0, 0], [120, 0, 8, -70, 'out'], [190, 0, 26, 8, 'in'], [260, 0, 14, 8], [380, 0, 0, 0]],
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
    handB: [[0, 0, 0, 0], [180, 0, -22, -9, 'out'], [235, 0, -22, -9], [265, 0, -34, -8, 'in'], [340, 0, -16, -2], [520, 0, 0, 0]],
    handF: [[0, 0, 0, 0], [180, 0, 1, 0], [265, 0, -4, 0], [520, 0, 0, 0]] },
    hide: { arrow: [[265, 440]] } },
  throw: { dur: 440, tracks: {
    root:  [[0, 0, 0, 0], [140, 0, -8, 0, 'out'], [200, 0, 14, 0, 'in'], [440, 0, 0, 0]],
    torso: [[0, 0], [140, -12], [200, 14], [440, 0]],
    handF: [[0, 0, 0, 0], [140, 0, -54, -56, 'out'], [200, 0, 24, -48, 'in'], [290, 0, 14, 14], [440, 0, 0, 0]],
    handB: [[0, 0, 0, 0], [140, 0, 4, -14], [200, 0, 4, -4], [440, 0, 0, 0]],
    legF:  [[0, 0], [200, 12], [440, 0]],
    legB:  [[0, 0], [200, -12], [440, 0]] },
    hide: { held: [[205, 380]] } },
  sling: { dur: 520, tracks: {
    root:  [[0, 0, 0, 0], [150, 0, -8, 0, 'out'], [260, 0, 14, 0, 'in'], [520, 0, 0, 0]],
    torso: [[0, 0], [150, -12], [260, 14], [520, 0]],
    handF: [[0, 0, 0, 0], [150, 0, -30, -52, 'out'], [260, 0, 30, -46, 'in'], [360, 0, 18, 8], [520, 0, 0, 0]],
    handB: [[0, 0, 0, 0], [150, 0, 4, -14], [260, 0, 4, -4], [520, 0, 0, 0]],
    held:  [[0, 0], [150, -50, 0, 0, 'out'], [260, 70, 0, 0, 'in'], [360, 25], [520, 0]],
    legF:  [[0, 0], [260, 12], [520, 0]],
    legB:  [[0, 0], [260, -12], [520, 0]] } },
  brace: { dur: 300, hold: true, tracks: {
    root:  [[0, 0, 0, 0], [300, 0, -3, 4, 'out']],
    torso: [[0, 0], [300, -5]],
    handF: [[0, 0, 0, 0], [300, 0, 10, 4, 'out']],
    handB: [[0, 0, 0, 0], [300, 0, 4, 2]],
    legF:  [[0, 0], [300, 12]],
    legB:  [[0, 0], [300, -12]] } },
  bracespear: { dur: 300, hold: true, tracks: {
    root:  [[0, 0, 0, 0], [300, 0, -3, 4, 'out']],
    torso: [[0, 0], [300, -5]],
    handF: [[0, 0, 0, 0], [300, 0, 4, 12, 'out']],
    handB: [[0, 0, 0, 0], [300, 0, 14, -2]],
    held:  [[0, 0], [300, 38, 0, 0, 'out']],
    legF:  [[0, 0], [300, 12]],
    legB:  [[0, 0], [300, -12]] } },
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

/* public animation name -> internal animation, by what is held */
var STRIKE_BY_HELD = { none: 'strike', stick: 'slash', sword: 'slash', gsword: 'slash', club: 'smash', gclub: 'smash',
  spear: 'thrust', rock: 'throw', sling: 'sling', shield: 'bash', gshield: 'bash', bow: 'shoot', gbow: 'shoot' };
var SHOOT_BY_HELD = { rock: 'throw', sling: 'sling', bow: 'shoot', gbow: 'shoot' };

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
var PART_FILES = ['soldier-head', 'soldier-torso', 'soldier-leg-front', 'soldier-leg-back', 'sword', 'bow', 'arrow',
  'shield', 'spear', 'goblin-head', 'goblin-torso', 'goblin-leg-front', 'goblin-leg-back', 'horse-body',
  'horse-legs-front', 'horse-legs-back', 'horse-tail', 'soldier-upper-arm-front', 'soldier-forearm-front',
  'soldier-upper-arm-back', 'soldier-forearm-back', 'rider-leg', 'arrow-thick', 'rock', 'stick', 'club',
  'goblin-upper-arm', 'goblin-forearm', 'goblin-sword', 'goblin-bow', 'sling', 'goblin-shield', 'bandana',
  'goblin-club', 'goblin-head-hood', 'crown', 'arrow-flight', 'rock-thrown', 'fx-spark', 'fx-dust', 'fx-pow', 'palisade'];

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
var D2R = Math.PI / 180;

P.load = function (basePath, done) {
  var left = PART_FILES.length, i;
  P.ready = false;
  function one() { if (--left === 0) { buildInk(); P.ready = true; if (done) done(); } }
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

/* one even dark outline per figure and a soft ground shadow, both made once when the parts finish loading.
   Each part gets a flat-colour silhouette grown by r source pixels; drawing every silhouette first and every part on
   top leaves a single outline round the whole figure with no lines where limbs overlap. Three radii cover the sizes
   figures are drawn at; the one whose on-screen weight is nearest INK_PX is picked per piece. */
var INK_PX = 1.3, INK_R = [4, 8, 14], INK_COL = { s: '#14213d', g: '#14100d' };
var INK_SKIP = { 'fx-spark': 1, 'fx-dust': 1, 'fx-pow': 1, 'arrow-flight': 1, 'rock-thrown': 1, palisade: 1 };
var INK = {};              /* 'name|col|r' -> [full, 1/2, 1/4 ...] canvases */
function buildInk() {
  var i, n, im, ci, ri, r, c, x, a, ring, cv, cols = Object.keys(INK_COL), sh, g;
  for (i = 0; i < PART_FILES.length; i++) {
    n = PART_FILES[i]; im = P.parts[n];
    if (INK_SKIP[n] || !im || !im.naturalWidth) continue;
    for (ci = 0; ci < cols.length; ci++) for (ri = 0; ri < INK_R.length; ri++) {
      r = INK_R[ri];
      cv = document.createElement('canvas'); cv.width = im.naturalWidth + 2 * r; cv.height = im.naturalHeight + 2 * r;
      x = cv.getContext('2d');
      for (ring = 1; ring <= 2; ring++) for (a = 0; a < 16; a++) {
        x.drawImage(im, r + Math.cos(a * Math.PI / 8) * r * ring / 2, r + Math.sin(a * Math.PI / 8) * r * ring / 2);
      }
      x.globalCompositeOperation = 'source-in';
      x.fillStyle = INK_COL[cols[ci]];
      x.fillRect(0, 0, cv.width, cv.height);
      INK[n + '|' + cols[ci] + '|' + r] = [cv];
    }
  }
  sh = document.createElement('canvas'); sh.width = 64; sh.height = 24;
  x = sh.getContext('2d');
  x.translate(32, 12); x.scale(1, 0.375);
  g = x.createRadialGradient(0, 0, 0, 0, 0, 32);
  g.addColorStop(0, 'rgba(10,18,8,0.55)'); g.addColorStop(0.6, 'rgba(10,18,8,0.32)'); g.addColorStop(1, 'rgba(10,18,8,0)');
  x.fillStyle = g; x.beginPath(); x.arc(0, 0, 32, 0, Math.PI * 2); x.fill();
  P.shadow = sh;
}

function inkImage(name, col, r, level) {
  var arr = INK[name + '|' + col + '|' + r], i, src, c, w, h, x;
  if (!arr) return null;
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

function inkRadius(eff) {
  var want = INK_PX / Math.max(eff, 0.001), best = INK_R[0], i;
  for (i = 1; i < INK_R.length; i++) if (Math.abs(INK_R[i] - want) < Math.abs(best - want)) best = INK_R[i];
  return best;
}

/* ---- compiled figures: arrays instead of objects, matrices preallocated ---- */
var FIGS = {};

function compile(base, heldDef, extraDef) {
  var names = Object.keys(base.pieces), pieces = {}, k, i, fig = { face: base.face, H: base.H, n: 0, names: [], p: [],
    nameIdx: {}, order: [], hands: null, arms: {}, animSlots: {}, hasHeld: false };
  for (k in base.pieces) pieces[k] = Object.assign({}, base.pieces[k]);
  fig.hands = (heldDef && heldDef.hands) || base.hands;
  if (heldDef && heldDef.add) for (k in heldDef.add) pieces[k] = Object.assign({}, heldDef.add[k]);
  if (extraDef) pieces.extra = Object.assign({}, extraDef);
  names = Object.keys(pieces);
  /* parents first so one pass works: sort by dependency depth */
  function depth(n) { var d = 0, q = pieces[n]; while (q.parent) { d++; q = pieces[q.parent]; } return d; }
  names.sort(function (a, b) { return depth(a) - depth(b); });
  names.forEach(function (n, idx) { fig.names.push(n); fig.nameIdx[n] = idx; });
  fig.n = names.length;
  for (i = 0; i < fig.n; i++) {
    var q = pieces[names[i]];
    var s = q.s || 1, par = q.parent ? fig.nameIdx[q.parent] : -1, e = s;
    if (q.parent) { var pp = par; while (pp >= 0) { e *= (fig.p[pp].s || 1); pp = fig.p[pp].pi; } }
    fig.p.push({
      img: q.img, pi: par, pivot: q.pivot, attach: q.attach || null, z: q.z, rest: q.rest || 0, s: q.s || 0, fx: !!q.fx,
      abs: !!q.abs, follow: q.follow || null, aim: q.aim || null, elbow: q.elbow || null, hand: q.hand || null,
      chain: e, m: new Float64Array(6), cum: 0, rot: 0
    });
  }
  fig.order = fig.names.map(function (n, idx) { return idx; }).sort(function (a, b) { return fig.p[a].z - fig.p[b].z; });
  for (k in base.arms) fig.arms[k] = { up: fig.nameIdx[base.arms[k].up], fore: fig.nameIdx[base.arms[k].fore] };
  fig.hasHeld = fig.nameIdx.held !== undefined;
  fig.animMap = {};
  fig.tgt = [new Float64Array(2), new Float64Array(2)];
  fig.solved = [new Float64Array(2), new Float64Array(2)];
  fig.armOf = new Int8Array(fig.n).fill(-1);       /* 0 = up piece of arm F, 1 = fore F, 2 = up B, 3 = fore B */
  fig.armOf[fig.arms.F.up] = 0; fig.armOf[fig.arms.F.fore] = 1; fig.armOf[fig.arms.B.up] = 2; fig.armOf[fig.arms.B.fore] = 3;
  return fig;
}

function figFor(spec) {
  var key = spec.figure + '|' + (spec.held || 'none') + '|' + (spec.extra || '') + (spec.hood ? '|hood' : ''), fig = FIGS[key], type, held, base, hd, ex;
  if (fig) return fig;
  type = spec.figure === 'goblin' ? 'goblin' : 'soldier';
  base = spec.figure === 'goblin' ? GOBLIN : spec.figure === 'rider' ? RIDER : SOLDIER;
  held = spec.held || 'none';
  if (!HELD[type][held]) held = HELD_ALIAS[type][held] || 'none';
  hd = spec.figure === 'rider' ? null : HELD[type][held];
  ex = spec.extra ? (EXTRA[spec.figure] || {})[spec.extra] : null;
  fig = compile(base, hd, ex);
  fig.heldKey = held;
  fig.inkKey = spec.figure === 'goblin' ? 'g' : 's';
  fig.shadowW = spec.figure === 'rider' ? 1.5 : (spec.figure === 'goblin' ? 0.85 : 0.75);
  if (spec.hood && fig.nameIdx.head !== undefined) fig.p[fig.nameIdx.head].img = 'goblin-head-hood';
  FIGS[key] = fig;
  return fig;
}

function animFor(fig, spec) {
  var a = spec.anim || 'idle', id = a, held = (fig.heldKey || 'none').split('+')[0], r = spec.figure === 'rider';
  if (fig.animMap[a]) return fig.animMap[a];
  if (a === 'idle') id = r ? 'rideidle' : 'idle';
  else if (a === 'walk') id = r ? 'gallop' : 'walk';
  else if (a === 'gallop') id = r ? 'gallop' : 'walk';
  else if (a === 'strike') id = r ? 'bash' : (STRIKE_BY_HELD[held] || 'strike');
  else if (a === 'shoot') id = SHOOT_BY_HELD[held] || STRIKE_BY_HELD[held] || 'strike';
  else if (a === 'brace') id = held === 'spear' ? 'bracespear' : 'brace';
  else if (!ANIMS[a]) id = 'idle';
  var an = ANIMS[id];
  if (!an.names) {
    an.names = Object.keys(an.tracks);
    an.hideNames = an.hide ? Object.keys(an.hide) : [];
  }
  /* which piece (or special slot) each track drives, for this figure */
  var slots = an.names.map(function (n) {
    return n === 'root' ? -1 : n === 'handF' ? -2 : n === 'handB' ? -3 : (fig.nameIdx[n] === undefined ? -9 : fig.nameIdx[n]);
  });
  var hides = an.hideNames.map(function (n) { return fig.nameIdx[n] === undefined ? -9 : fig.nameIdx[n]; });
  return (fig.animMap[a] = { an: an, slots: slots, hides: hides });
}

/* ---- sampling without allocation ---- */
var POSE_D = new Float64Array(3 * 32);   /* rot, x, y per piece index */
var ROOT = new Float64Array(3), HF = new Float64Array(3), HB = new Float64Array(3), TMP = new Float64Array(3);
var HIDE = new Uint8Array(32);

function sampleInto(keys, t, out) {
  var n = keys.length, a, b, i, u, e;
  if (t <= keys[0][0]) { a = keys[0]; out[0] = a[1] || 0; out[1] = a[2] || 0; out[2] = a[3] || 0; return; }
  if (t >= keys[n - 1][0]) { a = keys[n - 1]; out[0] = a[1] || 0; out[1] = a[2] || 0; out[2] = a[3] || 0; return; }
  for (i = 0; i < n - 1; i++) if (t < keys[i + 1][0]) break;
  a = keys[i]; b = keys[i + 1];
  u = (t - a[0]) / (b[0] - a[0]); e = EASE[b[4] || 'io'](u);
  out[0] = (a[1] || 0) + ((b[1] || 0) - (a[1] || 0)) * e;
  out[1] = (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * e;
  out[2] = (a[3] || 0) + ((b[3] || 0) - (a[3] || 0)) * e;
}

function sampleAlpha(keys, t) {
  var n = keys.length, i, a, b;
  if (t <= keys[0][0]) return keys[0][1];
  if (t >= keys[n - 1][0]) return keys[n - 1][1];
  for (i = 0; i < n - 1; i++) if (t < keys[i + 1][0]) break;
  a = keys[i]; b = keys[i + 1];
  return a[1] + (b[1] - a[1]) * EASE.io((t - a[0]) / (b[0] - a[0]));
}

/* matrices: [a b c d e f] in typed arrays */
function mulInto(o, m, n) {
  var a = m[0] * n[0] + m[2] * n[1], b = m[1] * n[0] + m[3] * n[1], c = m[0] * n[2] + m[2] * n[3], d = m[1] * n[2] + m[3] * n[3],
      e = m[0] * n[4] + m[2] * n[5] + m[4], f = m[1] * n[4] + m[3] * n[5] + m[5];
  o[0] = a; o[1] = b; o[2] = c; o[3] = d; o[4] = e; o[5] = f;
}
var MT = new Float64Array(6), MR = new Float64Array(6), MS = new Float64Array(6), MB = new Float64Array(6), MW = new Float64Array(6);
function setT(o, x, y) { o[0] = 1; o[1] = 0; o[2] = 0; o[3] = 1; o[4] = x; o[5] = y; }
function setR(o, deg) { var r = deg * D2R, c = Math.cos(r), s = Math.sin(r); o[0] = c; o[1] = s; o[2] = -s; o[3] = c; o[4] = 0; o[5] = 0; }
function setS(o, x, y) { o[0] = x; o[1] = 0; o[2] = 0; o[3] = y; o[4] = 0; o[5] = 0; }

/* two-bone solver in torso-image coordinates; writes [upper rotation, forearm rotation relative] in degrees */
function solveArm(fig, arm, tx, ty, face, out) {
  var U = fig.p[arm.up], F = fig.p[arm.fore];
  var vux = U.elbow[0] - U.pivot[0], vuy = U.elbow[1] - U.pivot[1], vfx = F.hand[0] - F.pivot[0], vfy = F.hand[1] - F.pivot[1];
  var L1 = Math.hypot(vux, vuy), L2 = Math.hypot(vfx, vfy), a1 = Math.atan2(vuy, vux), a2 = Math.atan2(vfy, vfx);
  var sx = U.attach[0], sy = U.attach[1], dx = tx - sx, dy = ty - sy, d = Math.hypot(dx, dy);
  var dmax = L1 + L2 - 0.5, dmin = Math.abs(L1 - L2) + 0.5;
  if (d > dmax) { dx *= dmax / d; dy *= dmax / d; d = dmax; }
  if (d < dmin) { dx *= dmin / d; dy *= dmin / d; d = dmin; }
  var al = Math.atan2(dy, dx), A = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
  var best = 0, bestScore = -1e9, sgn, th1, score;
  for (sgn = -1; sgn <= 1; sgn += 2) {
    th1 = al + sgn * A;
    score = Math.cos(th1) * L1 * (-0.5 * face) + Math.sin(th1) * L1;
    if (score > bestScore) { bestScore = score; best = th1; }
  }
  var ex2 = sx + Math.cos(best) * L1, ey2 = sy + Math.sin(best) * L1;
  var th2 = Math.atan2(sy + dy - ey2, sx + dx - ex2);
  var R1 = best - a1, R2 = th2 - a2;
  out[0] = R1 / D2R; out[1] = (R2 - R1) / D2R;
}

function drawFigure(ctx, fig, pa, t, x, y, height, flip) {
  var an = pa.an, tt, i, j, p, sc = height / fig.H, dir = flip ? -fig.face : fig.face, fl = dir !== fig.face ? -1 : 1;
  var sgn = fig.face, pose_alpha = 1, k;
  if (an.loop) tt = ((t % an.dur) + an.dur) % an.dur;
  else tt = Math.max(0, Math.min(1, t)) * an.dur;
  ROOT[0] = ROOT[1] = ROOT[2] = 0; HF[0] = HF[1] = HF[2] = 0; HB[0] = HB[1] = HB[2] = 0;
  POSE_D.fill(0, 0, fig.n * 3);
  for (i = 0; i < pa.slots.length; i++) {
    j = pa.slots[i];
    if (j === -9) continue;
    sampleInto(an.tracks[an.names[i]], tt, TMP);
    if (j === -1) { ROOT[0] = TMP[0]; ROOT[1] = TMP[1]; ROOT[2] = TMP[2]; }
    else if (j === -2) { HF[0] = TMP[0]; HF[1] = TMP[1]; HF[2] = TMP[2]; }
    else if (j === -3) { HB[0] = TMP[0]; HB[1] = TMP[1]; HB[2] = TMP[2]; }
    else { POSE_D[j * 3] = TMP[0]; POSE_D[j * 3 + 1] = TMP[1]; POSE_D[j * 3 + 2] = TMP[2]; }
  }
  if (an.alpha) pose_alpha = sampleAlpha(an.alpha, tt);
  HIDE.fill(0, 0, fig.n);
  for (i = 0; i < pa.hides.length; i++) {
    j = pa.hides[i];
    if (j < 0) continue;
    var rngs = an.hide[an.hideNames[i]];
    for (k = 0; k < rngs.length; k++) if (tt >= rngs[k][0] && tt < rngs[k][1]) HIDE[j] = 1;
  }
  /* root matrix: feet position, root offset, root rotation, scale */
  setT(MT, x + ROOT[1] * sc * dir, y + ROOT[2] * sc);
  setR(MR, ROOT[0] * dir);
  setS(MS, sc * fl, sc);
  mulInto(MW, MT, MR); mulInto(MB, MW, MS);
  /* fist targets and arm solves */
  fig.tgt[0][0] = fig.hands.F[0] + HF[1] * sgn; fig.tgt[0][1] = fig.hands.F[1] + HF[2];
  fig.tgt[1][0] = fig.hands.B[0] + HB[1] * sgn; fig.tgt[1][1] = fig.hands.B[1] + HB[2];
  solveArm(fig, fig.arms.F, fig.tgt[0][0], fig.tgt[0][1], sgn, fig.solved[0]);
  solveArm(fig, fig.arms.B, fig.tgt[1][0], fig.tgt[1][1], sgn, fig.solved[1]);
  var tracksHeld = fig.nameIdx.held;
  for (i = 0; i < fig.n; i++) {
    p = fig.p[i];
    var rot, pc = p.pi >= 0 ? fig.p[p.pi].cum : 0, at, par, dRot = POSE_D[i * 3] * sgn;
    if (p.pi < 0) {
      setT(MT, p.attach[0], p.attach[1]);
      mulInto(p.m, MB, MT);
    } else if (p.follow) {
      par = fig.p[p.pi];
      var tg = fig.tgt[p.follow === 'F' ? 0 : 1];
      setT(MT, tg[0] - par.pivot[0], tg[1] - par.pivot[1]);
      mulInto(p.m, par.m, MT);
    } else {
      par = fig.p[p.pi];
      at = p.attach || par.hand;
      setT(MT, at[0] - par.pivot[0], at[1] - par.pivot[1]);
      mulInto(p.m, par.m, MT);
    }
    j = fig.armOf[i];
    if (j === 0 || j === 2) rot = fig.solved[j >> 1][0] + dRot;
    else if (j === 1 || j === 3) rot = fig.solved[j >> 1][1] + dRot;
    else if (p.aim) {
      var tf = fig.tgt[p.aim === 'F' ? 0 : 1], tb = fig.tgt[p.follow === 'F' ? 0 : 1];
      rot = Math.atan2(tf[1] - tb[1], tf[0] - tb[0]) / D2R - pc;
    } else if (p.abs) rot = p.rest + dRot - pc;
    else rot = p.rest + dRot;
    p.cum = pc + rot;
    setR(MR, rot); mulInto(MT, p.m, MR); p.m.set(MT);
    if (p.s) { setS(MS, p.s, p.s); mulInto(MT, p.m, MS); p.m.set(MT); }
  }
  var a0 = ctx.globalAlpha, eff = sc * P.pixelScale, base = pose_alpha;
  ctx.globalAlpha = a0 * base;
  if (P.shadow) {
    var sw = height * fig.shadowW;
    ctx.globalAlpha = a0 * base * 0.9;
    ctx.drawImage(P.shadow, x - sw / 2, y - sw * 0.17, sw, sw * 0.375);
    ctx.globalAlpha = a0 * base;
  }
  for (k = 0; k < fig.n; k++) {
    i = fig.order[k];
    if (HIDE[i]) continue;
    p = fig.p[i];
    var r = inkRadius(eff * p.chain), ilvl = levelFor(eff * p.chain), ig = inkImage(p.img, fig.inkKey, r, ilvl), fi = 1 << ilvl;
    if (!ig) continue;
    m = p.m;
    ctx.save();
    ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
    if (p.fx) ctx.scale(-1, 1);
    ctx.scale(fi, fi);
    ctx.drawImage(ig, -(p.pivot[0] + r) / fi, -(p.pivot[1] + r) / fi);
    ctx.restore();
  }
  for (k = 0; k < fig.n; k++) {
    i = fig.order[k];
    if (HIDE[i]) continue;
    p = fig.p[i];
    var lvl = levelFor(eff * p.chain), f = 1 << lvl, im = lvl ? mipImage(p.img, lvl) : P.parts[p.img], m = p.m;
    ctx.save();
    ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
    if (p.fx) ctx.scale(-1, 1);
    ctx.scale(f, f);
    ctx.drawImage(im, -p.pivot[0] / f, -p.pivot[1] / f);
    ctx.restore();
  }
  ctx.globalAlpha = a0;
}

/* spec: { figure, held, extra, anim, t, flip } */
P.draw = function (ctx, spec, x, y, height) {
  if (!P.ready) return;
  var fig = figFor(spec), pa = animFor(fig, spec);
  drawFigure(ctx, fig, pa, spec.t || 0, x, y, height, !!spec.flip);
};

/* {dur, loop, hold} of the animation this spec resolves to, so a caller can run one-shot t from 0 to 1 */
P.info = function (spec) {
  var fig = figFor(spec), an = animFor(fig, spec).an;
  return { dur: an.dur, loop: !!an.loop, hold: !!an.hold };
};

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

/* a part by name, for static scenery such as the palisade: draws it with its bottom centre at (x, y), width w */
P.drawPart = function (ctx, name, x, y, w) {
  var im = P.parts[name], s, lvl, f, m;
  if (!im || !P.ready) return;
  s = w / im.width; lvl = levelFor(s * P.pixelScale); f = 1 << lvl; m = lvl ? mipImage(name, lvl) : im;
  ctx.drawImage(m, x - w / 2, y - im.height * s, w, im.height * s);
};

})();
