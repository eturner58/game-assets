(function () {
'use strict';
var PP = LF.puppets;
var BASE = 'assets/';
var DPR = Math.min(3, window.devicePixelRatio || 1);
var IMGS = {};
var TILE_KINDS = ['soldier', 'stick', 'club', 'sword', 'rock', 'sling', 'bow', 'spear', 'shield', 'horse', 'hero'];

/* ---------- tuning ---------- */
var FIELD_Y = 24, CELL_W = 60, CELL_H = 36;
var H_SOLDIER = 32, H_GOBLIN = 28, H_RIDER = 44, BRUTE_SIZE = 92;
var CANVAS_H = 265;

/* ---------- scene ---------- */
function Scene(canvas, w, h) {
  this.cv = canvas; this.w = w; this.h = h;
  canvas.width = Math.round(w * DPR); canvas.height = Math.round(h * DPR);
  canvas.style.height = h + 'px';
  this.ctx = canvas.getContext('2d');
  this.actors = []; this.g = {}; this.fx = []; this.events = [];
}
Scene.prototype.add = function (group, a) { this.actors.push(a); (this.g[group] = this.g[group] || []).push(a); return a; };
Scene.prototype.at = function (t0, ms, fn) { this.events.push({ t: t0 + ms, fn: fn }); };
Scene.prototype.step = function (now) {
  var i, e;
  for (i = this.events.length - 1; i >= 0; i--) {
    e = this.events[i];
    if (now >= e.t) { this.events.splice(i, 1); e.fn(now); }
  }
  this.actors.forEach(function (a) { a.tweens(now); });
};
Scene.prototype.reset = function () {
  this.events.length = 0; this.fx.length = 0;
  this.actors.forEach(function (a) { a.reset(); });
};

function Actor(o) {
  this.spec = { figure: o.figure, held: o.held || 'none', extra: o.extra || null, anim: o.base || 'idle', t: 0, flip: !!o.flip };
  this.x = o.x; this.y = o.y; this.h = o.h; this.sheet = o.sheet || null;
  this.home = { x: o.x, y: o.y, base: o.base || 'idle' };
  this.base = this.home.base; this.phase = Math.random() * 900;
  this.ox = 0; this.oy = 0; this.rot = 0; this.alpha = 1; this.cur = null; this.tw = []; this.trail = null;
  this.sheetMode = 'idle'; this.sheetT0 = 0; this.sheetDur = 600;
}
Actor.prototype.play = function (name, t0) {
  var s = { figure: this.spec.figure, held: this.spec.held, extra: this.spec.extra, anim: name };
  var inf = PP.info(s);
  this.cur = { name: name, t0: t0, dur: inf.dur, hold: inf.hold, loop: inf.loop };
};
Actor.prototype.tween = function (prop, to, t0, dur, ease) { this.tw.push({ p: prop, from: null, to: to, t0: t0, dur: dur, e: ease || 'io' }); };
Actor.prototype.tweens = function (now) {
  var i, w, u, e;
  for (i = this.tw.length - 1; i >= 0; i--) {
    w = this.tw[i];
    if (now < w.t0) continue;
    if (w.from === null) w.from = this[w.p];
    u = Math.min(1, (now - w.t0) / w.dur);
    e = w.e === 'out' ? 1 - (1 - u) * (1 - u) : w.e === 'in' ? u * u : w.e === 'lin' ? u : u * u * (3 - 2 * u);
    this[w.p] = w.from + (w.to - w.from) * e;
    if (u >= 1) this.tw.splice(i, 1);
  }
};
Actor.prototype.reset = function () {
  this.cur = null; this.tw.length = 0; this.x = this.home.x; this.y = this.home.y; this.ox = 0; this.oy = 0;
  this.rot = 0; this.alpha = 1; this.base = this.home.base; this.trail = null; this.sheetMode = 'idle';
};
Actor.prototype.draw = function (ctx, now, ox, oy, alphaMul) {
  var c = this.cur, s = this.spec, u;
  if (this.sheet) { this.drawSheet(ctx, now, alphaMul); return; }
  if (c) {
    u = (now - c.t0) / c.dur;
    if (u >= 1 && !c.hold && !c.loop) { this.cur = null; c = null; }
  }
  if (c) { s.anim = c.name; s.t = c.loop ? now - c.t0 : Math.min(1, u); }
  else { s.anim = this.base; s.t = now + this.phase; }
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, this.alpha * alphaMul));
  ctx.translate(this.x + this.ox + ox, this.y + this.oy + oy);
  if (this.rot) ctx.rotate(this.rot * Math.PI / 180);
  PP.draw(ctx, s, 0, 0, this.h);
  ctx.restore();
};
Actor.prototype.drawSheet = function (ctx, now, alphaMul) {
  var row = 0, t = 0, bob = 0;
  if (this.sheetMode === 'attack' || this.sheetMode === 'death') {
    row = this.sheetMode === 'attack' ? 1 : 2;
    t = Math.max(0, Math.min(0.999, (now - this.sheetT0) / this.sheetDur));
  } else bob = Math.sin((now + this.phase) / 450) * 0.8;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, this.alpha * alphaMul));
  PP.drawSheet(ctx, 'brute', row, t, this.x + this.ox, this.y + this.oy + bob, this.h);
  ctx.restore();
};

/* ---------- effects: pieces from the kit, plus a few plain strokes ---------- */
Scene.prototype.piece = function (kind, t0, dur, x, y, size, angle) {
  this.fx.push({ k: 'piece', kind: kind, t0: t0, dur: dur, x: x, y: y, size: size, angle: angle || 0 });
};
Scene.prototype.proj = function (kind, t0, dur, x0, y0, x1, y1, size, arc) {
  this.fx.push({ k: 'proj', kind: kind, t0: t0, dur: dur, x0: x0, y0: y0, x1: x1, y1: y1, size: size, arc: arc || 0 });
};
Scene.prototype.arc = function (t0, dur, x, y, r) { this.fx.push({ k: 'arc', t0: t0, dur: dur, x: x, y: y, r: r }); };
Scene.prototype.streak = function (t0, dur, x, y, dx, dy) { this.fx.push({ k: 'streak', t0: t0, dur: dur, x: x, y: y, dx: dx, dy: dy }); };
Scene.prototype.drawFx = function (ctx, now, ox, oy) {
  var live = [], i, f, u, x, y, e;
  for (i = 0; i < this.fx.length; i++) if (now < this.fx[i].t0 + this.fx[i].dur) live.push(this.fx[i]);
  this.fx = live;
  for (i = 0; i < live.length; i++) {
    f = live[i];
    if (now < f.t0) continue;
    u = (now - f.t0) / f.dur;
    if (f.k === 'piece') PP.effect(ctx, f.kind, u, f.x + ox, f.y + oy, f.size, f.angle);
    else if (f.k === 'proj') {
      x = f.x0 + (f.x1 - f.x0) * u; y = f.y0 + (f.y1 - f.y0) * u - f.arc * Math.sin(u * Math.PI);
      PP.effect(ctx, f.kind, f.kind === 'rock' ? u : 0.3, x + ox, y + oy, f.size, Math.atan2(f.y1 - f.y0, f.x1 - f.x0));
    } else if (f.k === 'arc') {
      ctx.save(); ctx.globalAlpha = (1 - u) * 0.95; ctx.lineCap = 'round';
      e = -2.6 + 3.1 * Math.min(1, u * 2.2);
      ctx.strokeStyle = 'rgba(59,47,34,0.5)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(f.x + ox, f.y + oy, f.r, e - 0.9, e); ctx.stroke();
      ctx.strokeStyle = '#fffbe8'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(f.x + ox, f.y + oy, f.r, e - 0.9, e); ctx.stroke();
      ctx.restore();
    } else if (f.k === 'streak') {
      ctx.save(); ctx.globalAlpha = (1 - u) * 0.55; ctx.strokeStyle = '#fffbe8'; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(f.x + ox, f.y + oy); ctx.lineTo(f.x + f.dx + ox, f.y + f.dy + oy); ctx.stroke(); ctx.restore();
    }
  }
};
Scene.prototype.render = function (now, ox, oy) {
  var ctx = this.ctx;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  if (this.bg) this.bg(ctx);
  var order = this.actors.slice().sort(function (a, b) { return (a.y + a.oy) - (b.y + b.oy) || a.x - b.x; });
  order.forEach(function (a) {
    var i;
    if (a.hidden) return;
    if (a.trail) for (i = a.trail.n; i >= 1; i--) a.draw(ctx, now - i * a.trail.dt, a.trail.vx * i, a.trail.vy * i, 0.3 / i);
    a.draw(ctx, now, 0, 0, 1);
  });
  this.drawFx(ctx, now, 0, 0);
};

/* ---------- the battle scene ---------- */
var battle, board, big;
function feet(row) { return FIELD_Y + (row + 1) * CELL_H - 3; }
function mk(group, o) { return battle.add(group, new Actor(o)); }
function squad(group, col, row, n, o) {
  var i, a;
  for (i = 0; i < n; i++) {
    a = Object.assign({}, o, { x: col * CELL_W + 8 + i * 15 + (n < 4 ? 4 : 0), y: feet(row) + (i % 2 ? 1.5 : 0) });
    mk(group, a);
  }
}

function buildBattle(cv) {
  battle = new Scene(cv, 360, CANVAS_H);
  battle.bg = function (ctx) { ctx.drawImage(IMGS.bgBattle, 0, 0, 360, CANVAS_H); };
  var S = { figure: 'soldier', h: H_SOLDIER }, G = { figure: 'goblin', h: H_GOBLIN, flip: false }, i;
  /* lane 0: swords against grunts */
  squad('clashSold', 0, 4, 4, Object.assign({ held: 'sword' }, S));
  squad('clashGob', 0, 2, 3, Object.assign({ held: 'gsword' }, G));
  /* lane 1: archers against a grunt crowd */
  squad('archer', 1, 4, 3, Object.assign({ held: 'bow' }, S));
  for (i = 0; i < 6; i++)
    mk('volleyGob', Object.assign({ held: i % 2 ? 'gclub' : 'gsword', x: 60 + 7 + (i % 3) * 17 + (i < 3 ? 0 : 7), y: feet(2) - (i < 3 ? 8 : 0) }, G));
  /* lane 2: spear wall, goblins coming down */
  mk('wallShield', Object.assign({ held: 'shield', x: 128, y: feet(4) }, S));
  mk('wallSpear', Object.assign({ held: 'spear', x: 143, y: feet(4) + 1.5 }, S));
  mk('wallShield', Object.assign({ held: 'shield', x: 158, y: feet(4) }, S));
  mk('wallSpear', Object.assign({ held: 'spear', x: 173, y: feet(4) + 1.5 }, S));
  mk('wallGob', Object.assign({ held: 'gclub', x: 130, y: feet(0) }, G));
  mk('wallGob', Object.assign({ held: 'gsword', extra: 'bandana', base: 'walk', x: 148, y: feet(0) + 1.5 }, G));
  mk('wallGob', Object.assign({ held: 'gshield', x: 166, y: feet(0) }, G));
  /* lane 3: brute with soldiers, archers behind, palisade at the foot of the lane */
  mk('brute', { figure: 'goblin', sheet: true, x: 210, y: feet(2) + 3, h: BRUTE_SIZE });
  mk('bruteSold', Object.assign({ held: 'sword', x: 192, y: feet(3) }, S));
  mk('bruteSold', Object.assign({ held: 'spear', x: 210, y: feet(3) + 1.5 }, S));
  mk('bruteSold', Object.assign({ held: 'sword', x: 228, y: feet(3) }, S));
  mk('gArcher', Object.assign({ held: 'gbow', x: 195, y: feet(0) }, G));
  mk('gArcher', Object.assign({ held: 'gbow', x: 225, y: feet(0) + 1.5 }, G));
  /* lane 4: charge */
  var rd = mk('rider', { figure: 'rider', base: 'idle', x: 270, y: feet(5), h: H_RIDER });
  for (i = 0; i < 3; i++) mk('chargeGob', Object.assign({ held: 'gclub', x: 252 + i * 18, y: feet(3) + (i % 2 ? 1.5 : 0) }, G));
  for (i = 0; i < 3; i++) mk('chargeGob', Object.assign({ held: 'gsword', extra: i === 1 ? 'crown' : null, x: 254 + i * 16, y: feet(1) + (i % 2 ? 1.5 : 0) }, G));
  /* lane 5: stick, club, rock, sling */
  ['stick', 'club', 'rock', 'sling'].forEach(function (h, r) {
    for (var j = 0; j < 3; j++) mk('swing', Object.assign({ held: h, x: 300 + 8 + j * 17, y: feet(2 + r) + (j % 2 ? 1.5 : 0) }, S));
  });
  rd.home.y = rd.y;
}

function runClash(sc, t0) {
  var sold = sc.g.clashSold, gobs = sc.g.clashGob;
  sold.forEach(function (s, i) {
    var t = t0 + i * 80;
    s.base = 'walk';
    s.tween('oy', -24, t, 130, 'out');
    sc.at(t, 130, function (n) { s.play('strike', n); });
    sc.at(t, 150, function (n) { sc.arc(n + 40, 170, s.x + 6, s.y + s.oy - 14, 9); });
  });
  gobs.forEach(function (g, j) {
    var t = t0 + 330 + j * 70;
    g.tween('oy', 18, t - 40, 120, 'out');
    sc.at(t, 0, function (n) { g.play('strike', n); });
  });
  var hg = gobs[0], hg2 = gobs[2], hs = sold[sold.length - 1];
  sc.at(t0, 420, function (n) {
    sc.piece('spark', n, 220, hg.x, hg.y + hg.oy - 16, 24);
    sc.piece('pow', n + 40, 360, hg.x + 4, hg.y + hg.oy - 30, 24);
  });
  sc.at(t0, 470, function (n) { hg2.play('fall', n); sc.piece('dust', n + 120, 400, hg2.x, hg2.y + hg2.oy - 4, 22); });
  sc.at(t0, 560, function (n) { sc.piece('spark', n, 200, hs.x, hs.y + hs.oy - 16, 20); });
  sc.at(t0, 580, function (n) { hs.play('fall', n); });
  sc.at(t0, 880, function (n) {
    sold.concat(gobs).forEach(function (a) { a.tween('oy', 0, n, 220, 'io'); });
    sold.forEach(function (s) { s.base = 'idle'; });
  });
  sc.at(t0, 1000, function (n) {
    sold.concat(gobs).forEach(function (a) { if (a.cur && a.cur.name === 'fall') { a.cur = null; a.alpha = 0; a.tween('alpha', 1, n, 200, 'lin'); } });
  });
  /* brute and the lane 5 swings and the goblin archers all go at the same moment */
  var b = sc.g.brute[0], bs = sc.g.bruteSold;
  b.sheetMode = 'attack'; b.sheetT0 = t0 + 100; b.sheetDur = 600; b.tween('oy', 4, t0 + 100, 200, 'out');
  sc.at(t0, 340, function (n) {
    bs.forEach(function (s, i) { s.play('flinch', n + i * 30); });
    sc.piece('pow', n, 300, bs[1].x, bs[1].y - 22, 30);
    sc.piece('dust', n + 80, 380, bs[1].x, bs[1].y - 4, 24);
  });
  sc.at(t0, 430, function (n) { bs[2].play('fall', n); });
  sc.at(t0, 750, function (n) { b.oy = 0; b.sheetMode = 'death'; b.sheetT0 = n; b.sheetDur = 700; });
  sc.at(t0, 1500, function (n) { b.tween('alpha', 0, n, 200, 'lin'); });
  sc.at(t0, 1750, function (n) {
    b.sheetMode = 'idle'; b.alpha = 0; b.tween('alpha', 1, n, 250, 'lin');
    bs[2].cur = null; bs[2].alpha = 0; bs[2].tween('alpha', 1, n, 250, 'lin');
  });
  sc.g.swing.forEach(function (s, i) {
    sc.at(t0, 60 + (i % 3) * 80 + Math.floor(i / 3) * 40, function (n) {
      s.play('strike', n);
      if (s.spec.held === 'stick') sc.arc(n + 150, 170, s.x + 6, s.y - 14, 9);
      else if (s.spec.held === 'club') sc.piece('spark', n + 190, 180, s.x + 8, s.y - 10, 14);
      else if (s.spec.held === 'rock' || s.spec.held === 'sling') sc.at(n, 210, function (n2) {
        sc.proj('rock', n2, 240, s.x + 9, s.y - 20, s.x + 12, s.y - 80, 10, 8);
      });
    });
  });
  sc.g.gArcher.forEach(function (a, i) {
    sc.at(t0, 200 + i * 90, function (n) {
      a.play('shoot', n);
      sc.at(n, 265, function (n2) { sc.proj('arrow', n2, 260, a.x + 2, a.y - 14, a.x + 4, a.y + 70, 16); });
    });
  });
  return 2050;
}

function runVolley(sc, t0) {
  var arch = sc.g.archer, gobs = sc.g.volleyGob;
  arch.forEach(function (a, i) {
    sc.at(t0, i * 60, function (n) {
      a.play('shoot', n);
      sc.at(n, 265, function (n2) { sc.proj('arrow', n2, 230, a.x + 4, a.y - 18, a.x + 8, a.y - 130, 16); });
    });
  });
  gobs.forEach(function (g, j) {
    sc.at(t0, 480 + (j % 3) * 40, function (n) {
      g.play('flinch', n);
      sc.piece('spark', n, 200, g.x, g.y - 14, 16);
    });
  });
  sc.at(t0, 640, function (n) { sc.piece('pow', n, 340, gobs[0].x + 3, gobs[0].y - 26, 24); });
  return 1100;
}

function runCharge(sc, t0) {
  var r = sc.g.rider[0], gobs = sc.g.chargeGob, dur = 650, up = -270;
  r.play('gallop', t0); r.cur.loop = true; r.base = 'gallop';
  r.rot = -35;
  r.trail = { n: 3, dt: 38, vx: 0, vy: 7 };
  r.tween('oy', up, t0, dur, 'in');
  gobs.forEach(function (g, i) {
    var hitT = Math.max(0.1, Math.min(0.95, (r.home.y - 12 - g.y) / (-up)));
    var side = i % 2 ? 1 : -1, tt = Math.sqrt(hitT) * dur;
    sc.at(t0, tt, function (n) {
      g.play('knock', n);
      g.tween('ox', side * 26, n, 380, 'out'); g.tween('oy', g.oy - 8, n, 380, 'out');
      sc.piece('spark', n, 180, g.x, g.y - 12, 18);
      if (i % 2 === 0) sc.piece('dust', n + 60, 420, g.x, g.y - 2, 22);
      if (i === 0) sc.piece('pow', n, 340, g.x + 4, g.y - 28, 26);
    });
  });
  [-9, -3, 4, 10].forEach(function (lx, i) {
    sc.at(t0, 60 + i * 90, function (n) { sc.streak(n, 200, r.x + lx, r.y + r.oy + 6, 0, 14); });
  });
  sc.at(t0, dur + 60, function (n) {
    r.base = 'idle'; r.cur = null; r.trail = null; r.rot = 0; r.alpha = 0; r.ox = 0; r.oy = 0; r.tw.length = 0;
    r.tween('alpha', 1, n + 150, 250, 'lin');
    gobs.forEach(function (g) { g.cur = null; g.ox = 0; g.oy = 0; g.tw.length = 0; g.alpha = 0; g.tween('alpha', 1, n + 150, 250, 'lin'); });
  });
  return dur + 500;
}

function runWall(sc, t0) {
  var sh = sc.g.wallShield, sp = sc.g.wallSpear, gb = sc.g.wallGob;
  sh.forEach(function (s, i) { sc.at(t0, i * 50, function (n) { s.play('brace', n); }); });
  sp.forEach(function (s, i) { s.base = 'idle'; });
  gb.forEach(function (g, i) {
    g.tween('oy', 82 + i * 3, t0 + 120, 560, 'lin');
    g.base = 'walk';
  });
  /* spears thrust from behind the shields as the goblins arrive */
  sp.forEach(function (s, i) {
    sc.at(t0, 520 + i * 70, function (n) {
      s.play('strike', n);
      sc.piece('spark', n + 170, 200, s.x + 8, s.y - 30 - i * 3, 16);
    });
  });
  gb.forEach(function (g, i) {
    sc.at(t0, 700 + i * 60, function (n) {
      g.base = 'idle'; g.play('flinch', n);
    });
  });
  sc.at(t0, 780, function (n) { sc.piece('pow', n, 340, sp[0].x + 10, sp[0].y - 50, 26); });
  sc.at(t0, 860, function (n) { gb[0].play('fall', n); sc.piece('dust', n + 100, 400, gb[0].x, gb[0].y + gb[0].oy - 3, 20); });
  sc.at(t0, 1500, function (n) {
    sh.forEach(function (s) { s.cur = null; });
    gb.forEach(function (g) { g.cur = null; g.tw.length = 0; g.oy = 0; g.alpha = 0; g.base = g.home.base; g.tween('alpha', 1, n + 100, 250, 'lin'); });
  });
  return 1900;
}

/* ---------- board ---------- */
function buildBoard(cv) {
  board = new Scene(cv, 360, 348);
  var rng = 11, grid = [], r, c;
  function rand() { rng = (rng * 1103515245 + 12345) & 0x7fffffff; return rng / 0x7fffffff; }
  for (r = 0; r < 6; r++) { grid.push([]); for (c = 0; c < 6; c++) grid[r].push(TILE_KINDS[Math.floor(rand() * TILE_KINDS.length)]); }
  board.bg = function (ctx) {
    ctx.drawImage(IMGS.bgBoard, 0, 0, 360, 348);
    for (var y = 0; y < 6; y++) for (var x = 0; x < 6; x++) ctx.drawImage(IMGS['tile-' + grid[y][x]], x * 60, y * 58, 60, 58);
  };
}

/* ---------- cards and stops ---------- */
function buildCards() {
  var el = document.getElementById('cards');
  [['relic-longbow', 'card-plus', 'Longbow'], ['relic-battering-ram', 'card-fork', 'Battering Ram'], ['relic-spyglass', 'card-lock', 'Spyglass']].forEach(function (c) {
    var d = document.createElement('div'); d.className = 'card';
    d.innerHTML = '<img class="big" src="assets/icons/' + c[0] + '.png" alt=""><img class="sym" src="assets/icons/' + c[1] + '.png" alt=""><b>' + c[2] + '</b>';
    el.appendChild(d);
  });
  var st = document.getElementById('stops');
  ['stop-battle', 'stop-hold', 'stop-elite', 'stop-camp', 'stop-boss', 'boss-ogre', 'boss-goblin-king', 'boss-siege-tower'].forEach(function (n) {
    var i = document.createElement('img'); i.src = 'assets/icons/' + n + '.png'; i.alt = ''; st.appendChild(i);
  });
}

/* ---------- 4x figures ---------- */
function buildBig(cv) {
  big = new Scene(cv, 360, 620);
  var S = { figure: 'soldier', h: 128 }, G = { figure: 'goblin', h: 112 };
  var rows = [['sword', 'bow', 'shield', 'spear'], ['stick', 'club', 'rock', 'sling']], r, c;
  big.single = [];
  rows.forEach(function (row, ri) {
    row.forEach(function (h, ci) { big.add('s', new Actor(Object.assign({ held: h, x: 45 + ci * 90, y: 150 + ri * 150 }, S))); });
  });
  [['gsword', 'bandana'], ['gclub', null], ['gbow', 'crown'], ['gshield', null]].forEach(function (g, ci) {
    big.add('s', new Actor(Object.assign({ held: g[0], extra: g[1], x: 45 + ci * 90, y: 450 }, G)));
  });
  big.add('s', new Actor({ figure: 'rider', x: 100, y: 600, h: 140, base: 'idle' }));
  big.add('s', new Actor({ figure: 'goblin', sheet: true, x: 270, y: 610, h: 190 }));
  big.bg = function (ctx) { ctx.fillStyle = '#d9cfa8'; ctx.fillRect(0, 0, 360, 620); };
}

/* ---------- clock and buttons ---------- */
var manual = null, running = false, loopOn = false, loopIdx = 0, wall0 = performance.now();
function clock() { return manual !== null ? manual : performance.now() - wall0; }
var FNS = { clash: runClash, volley: runVolley, charge: runCharge, wall: runWall };
var ORDER = ['clash', 'volley', 'charge', 'wall'];

function run(which, done) {
  if (running && manual === null) return 0;
  var d = FNS[which](battle, clock());
  /* the 4x figures strike together as a quick look at every held item */
  big.actors.forEach(function (a, i) { if (!a.sheet) big.at(clock(), i * 40, function (n) { a.play(a.spec.figure === 'rider' ? 'strike' : 'strike', n); }); });
  if (manual === null) { running = true; setTimeout(function () { running = false; if (done) done(); }, d); }
  return d;
}
function loopNext() { if (loopOn) run(ORDER[loopIdx++ % ORDER.length], function () { setTimeout(loopNext, 250); }); }

function frame() {
  var now = clock();
  battle.step(now); big.step(now);
  battle.render(now); board.render(now); big.render(now);
}
function tick() { frame(); requestAnimationFrame(tick); }

function init() {
  PP.pixelScale = DPR;
  PP.addSheet('brute', 'assets/brute-sheet.png');
  buildBattle(document.getElementById('battle'));
  buildBoard(document.getElementById('board'));
  buildBig(document.getElementById('big'));
  buildCards();
  ['clash', 'volley', 'charge', 'wall'].forEach(function (k) {
    document.getElementById('b-' + k).addEventListener('click', function () {
      loopOn = false; document.getElementById('b-loop').classList.remove('on'); run(k);
    });
  });
  document.getElementById('b-loop').addEventListener('click', function () {
    loopOn = !loopOn; this.classList.toggle('on', loopOn); if (loopOn) loopNext();
  });
  window.DEMO = { run: run, frame: frame, freeze: function (t) { manual = t; }, time: clock, battle: battle, big: big,
    reset: function () { battle.reset(); big.reset(); running = false; } };
  tick();
}

function loadImages(done) {
  var list = { bgBattle: 'assets/bg-battle.png', bgBoard: 'assets/bg-board.png' }, left = 0, k;
  TILE_KINDS.forEach(function (t) { list['tile-' + t] = 'assets/tiles/' + t + '.png'; });
  for (k in list) left++;
  for (k in list) (function (key) {
    var im = new Image(); im.onload = im.onerror = function () { if (--left === 0) done(); };
    im.src = list[key]; IMGS[key] = im;
  })(k);
}

loadImages(function () { PP.load(BASE, init); });
})();
