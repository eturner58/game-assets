/* LF.choreo - turns the event log of one move into staged beats for the lane field.
   Pure data plus small draw closures. LF.choreo.ACTS is keyed by event type: one entry stages one kind of event.
   An event type with no entry is replayed into the picture silently and given no beat of its own. */
LF.choreo = (function () {
  var C = {}, S = LF.stage, CW = S.CW, LH = S.LANE_H, ROWS = LF.ROWS;
  var RELEASE = { bow: 265, rock: 205, sling: 260 };

  /* every duration of a turn, in ms at speed 1: the grid steps (read by render.js and match.js) and the lane beats.
     ?speed=N divides them all. */
  var T = {
    swap: 180, flash: 250, pop: 200, hold: 30, holdFast: 0, fallPerCell: 80, bounce: 60, settle: 40, fly: 380, puff: 260, shake: 160,
    reshuffle: 220, boost: 0.05, boostMax: 0.1,
    lanePrefix: 40, form: 100, laneBudget: 2200, heroBeat: 480, heroDrop: 210, build: 280,
    gridSpeed: 1, laneSpeed: 1, mode: 0,
    modes: [{ name: 'Full', grid: 1, lane: 1 }, { name: 'Quick', grid: 1, lane: 2.2 }, { name: 'Fast', grid: 2.5, lane: 4 }]
  };
  C.setMode = function (i) {
    T.mode = Math.max(0, Math.min(T.modes.length - 1, i));
    T.gridSpeed = T.modes[T.mode].grid;
    T.laneSpeed = T.modes[T.mode].lane;
    try { localStorage.setItem('lf-speed', String(T.mode)); } catch (e) { /* storage may be blocked */ }
  };
  (function () {
    var saved = 0, asked = /[?&]speed=([0-9.]+)/.exec(typeof location !== 'undefined' ? location.search : '');
    try { saved = parseInt(localStorage.getItem('lf-speed'), 10) || 0; } catch (e) { saved = 0; }
    T.mode = Math.max(0, Math.min(T.modes.length - 1, saved));
    T.gridSpeed = T.modes[T.mode].grid;
    T.laneSpeed = T.modes[T.mode].lane;
    if (asked && +asked[1] > 0) { T.gridSpeed = T.laneSpeed = Math.min(8, Math.max(0.25, +asked[1])); }
  })();
  C.T = T;
  var MOVE_ONLY = { step: 1, enemyStep: 1, enter: 1, spawn: 1, leave: 1, unstun: 1 };

  function cx(col) { return col * CW + CW / 2; }

  /* ---------- snapshots of the lane picture ---------- */
  function cloneObj(u) { return u ? Object.assign({}, u) : null; }
  function cloneSnap(s) {
    return {
      lanes: s.lanes.map(function (col) { return col.map(cloneObj); }),
      entrance: s.entrance.map(function (e) { return { S: e.S, B: e.B, H: e.H || 0, L: e.L || 0, body: cloneObj(e.body) }; }),
      telegraphs: s.telegraphs.map(function (t) { return Object.assign({}, t); }),
      lives: s.lives, gateHp: s.gateHp,
      base: (s.base || []).map(function (b) { return { wall: b.wall, trap: !!b.trap }; })
    };
  }
  C.cloneSnap = cloneSnap;

  function heroHp() {
    var cfg = S.cfg || {}, P = LF.POWER;
    return P.heroHp + (cfg.legend ? P.legendHp : 0) + (cfg.mastery && cfg.mastery.champion ? P.mHeroHp : 0);
  }

  /* where the hero stands in a lane or its entrance: { obj, row } (row -1 is the entrance body) */
  function findHeroIn(snap, col) {
    var r, u;
    for (r = 0; r < ROWS; r++) {
      u = snap.lanes[col] && snap.lanes[col][r];
      if (u && u.side === 'player' && (u.G || 0) > 0) return { obj: u, row: r };
    }
    u = snap.entrance[col] && snap.entrance[col].body;
    return u && (u.G || 0) > 0 ? { obj: u, row: -1 } : null;
  }

  /* what a barricade hit costs the attacker besides the wall: mirrors LF.hitBarricade */
  function retort(before) {
    var cfg = S.cfg || {}, fort = cfg.mastery && cfg.mastery.fort;
    return (cfg.palisade ? 1 : 0) + ((cfg.battlements || fort) ? Math.ceil(before / LF.POWER.retort) : 0);
  }

  /* a squad with a hero: the soldiers shown exclude the hero, and the hero takes the first falls */
  function heroSplit(obj, nAfter, fallen) {
    var g = obj && (obj.G || 0) > 0 ? obj.G : 0, gA = g ? Math.max(0, g - fallen) : 0;
    return { g: g, gA: gA, nb: obj.n - (g > 0 ? 1 : 0), na: nAfter - (gA > 0 ? 1 : 0) };
  }

  function setSquad(t, a) {
    if (!t || !a) return;
    t.n = a.n; t.S = a.S; t.B = a.B; t.H = a.H; t.L = a.L;
  }

  function replay(snap, ev) {
    var L = snap.lanes, E = snap.entrance, u, m, t, e, i;
    if (ev.type === 'unit') {
      if (!E[ev.col]) return;
      u = LF.makeUnit(ev.n, ev.S, ev.B, ev.H, ev.L);
      m = E[ev.col].body;
      E[ev.col].body = m ? LF.makeUnit(m.n + u.n, m.S + u.S, m.B + u.B, (m.H || 0) + u.H, (m.L || 0) + u.L) : u;
      if (m && m.G) { E[ev.col].body.G = m.G; E[ev.col].body.GM = m.GM; }
      if (ev.hero) { E[ev.col].body.G = heroHp(); E[ev.col].body.GM = heroHp(); }
    } else if (ev.type === 'heroHeal') {
      m = findHeroIn(snap, ev.col);
      if (m) { m.obj.G = ev.G; m.obj.GM = ev.G; }
    } else if (ev.type === 'wall') {
      if (snap.base[ev.col]) snap.base[ev.col].wall = ev.wall;
    } else if (ev.type === 'trapLaid') {
      if (snap.base[ev.col]) snap.base[ev.col].trap = true;
    } else if (ev.type === 'trap') {
      if (snap.base[ev.col]) snap.base[ev.col].trap = false;
      e = L[ev.col] && L[ev.col][ev.row];
      if (e) { e.n -= ev.dmg; if (ev.killed) L[ev.col][ev.row] = null; }
    } else if (ev.type === 'barricade') {
      e = L[ev.col] && L[ev.col][ev.row];
      if (e && snap.base[ev.col]) e.n -= retort(snap.base[ev.col].wall);
      if (snap.base[ev.col]) snap.base[ev.col].wall = ev.wall;
      if (e && ev.killed) L[ev.col][ev.row] = null;
    } else if (ev.type === 'enter') {
      if (!E[ev.col] || !L[ev.col]) return;
      L[ev.col][LF.ROWS - 1] = E[ev.col].body;
      E[ev.col].body = null;
    } else if (ev.type === 'step' || ev.type === 'enemyStep') {
      if (!L[ev.col]) return;
      L[ev.col][ev.to] = L[ev.col][ev.from];
      L[ev.col][ev.from] = null;
    } else if (ev.type === 'leave' || ev.type === 'kill') {
      if (L[ev.col]) L[ev.col][ev.row] = null;
    } else if (ev.type === 'breach') {
      if (L[ev.col]) L[ev.col][ev.row] = null;
      snap.lives = ev.lives;
    } else if (ev.type === 'gateHit') {
      if (L[ev.col]) L[ev.col][0] = null;
      if (snap.gateHp !== null && snap.gateHp !== undefined) snap.gateHp = Math.max(0, snap.gateHp - ev.dmg);
    } else if (ev.type === 'hit') {
      t = L[ev.col] && L[ev.col][ev.row];
      if (t) t.n -= ev.dmg;
    } else if (ev.type === 'clash') {
      if (!L[ev.col]) return;
      t = L[ev.col][ev.rowA];
      e = L[ev.col][ev.rowB];
      if (t && (t.G || 0) > 0) t.G = Math.max(0, t.G - ev.fallen);
      setSquad(t, ev.squadAfter);
      if (e) e.n = ev.enemyAfter;
      if (ev.killedA) L[ev.col][ev.rowA] = null;
      if (ev.killedB) L[ev.col][ev.rowB] = null;
    } else if (ev.type === 'volley') {
      t = L[ev.col] && L[ev.col][ev.rowB];
      if (t && (t.G || 0) > 0) t.G = Math.max(0, t.G - ev.fallen);
      setSquad(t, ev.squadAfter);
      if (ev.killed && L[ev.col]) L[ev.col][ev.rowB] = null;
    } else if (ev.type === 'charge') {
      (ev.hits || []).forEach(function (h) {
        e = L[ev.col] && L[ev.col][h.row];
        if (!e) return;
        if (h.killed) L[ev.col][h.row] = null;
        else { e.n -= h.dmg; e.stun = true; }
      });
    } else if (ev.type === 'unstun') {
      e = L[ev.col] && L[ev.col][ev.row];
      if (e) e.stun = false;
    } else if (ev.type === 'spawn') {
      for (i = 0; i < snap.telegraphs.length; i++) {
        if (snap.telegraphs[i].col === ev.col) {
          t = snap.telegraphs.splice(i, 1)[0];
          if (L[ev.col]) L[ev.col][0] = { side: 'enemy', kind: t.kind, n: t.n, max: t.n, stun: false, rest: false };
          break;
        }
      }
    }
  }
  C.replay = replay;

  /* ---------- beat builder ---------- */
  function Builder(snap, moveOnly) {
    this.before = cloneSnap(snap);
    this.cur = snap;
    this.moveOnly = moveOnly;
    this.hide = {}; this.hideEnt = {}; this.hideTel = {}; this.hideWall = {}; this.hideTrap = {}; this.moved = {};
    this.tracks = {}; this.acts = []; this.fx = []; this.marks = [];
    this.end = 0; this.shooters = {}; this.skip = {}; this.hudT = null;
  }
  Builder.prototype.lag = function (col) { return col * (this.moveOnly ? 18 : 45); };
  Builder.prototype.endAt = function (t) { if (t > this.end) this.end = t; };
  Builder.prototype.track = function (col, row) {
    var key = col + ',' + row;
    if (!this.tracks[key]) this.tracks[key] = S.newTrack(this.before.lanes[col][row] || this.cur.lanes[col][row]);
    return this.tracks[key];
  };
  Builder.prototype.trackAt = function (col, row) { return this.moved[col + ',' + row] || this.track(col, row); };
  Builder.prototype.hideCell = function (col, row) { this.hide[col + ',' + row] = true; };
  Builder.prototype.addFx = function (f) { this.fx.push(f); this.endAt(f.t0 + Math.min(f.dur, 320)); };
  Builder.prototype.piece = function (name, t0, dur, x, y, size, angle) {
    this.addFx({ kind: 'piece', name: name, t0: t0, dur: dur, x: x, y: y, size: size, angle: angle });
  };
  Builder.prototype.proj = function (name, t0, dur, x0, y0, x1, y1, size, arc) {
    this.addFx({ kind: 'proj', name: name, t0: t0, dur: dur, x0: x0, y0: y0, x1: x1, y1: y1, size: size, arc: arc });
  };
  Builder.prototype.float = function (str, t0, x, y, fill, size) {
    this.addFx({ kind: 'text', t0: t0, dur: 650, x: x, y: y, str: str, fill: fill, size: size });
  };
  Builder.prototype.mark = function (kind, t0, dur, extra) {
    this.marks.push({ kind: kind, t0: t0, dur: dur, v: extra });
    if (this.hudT === null || t0 < this.hudT) this.hudT = t0 + dur * 0.4;
    this.endAt(t0 + dur);
  };

  /* the hero's hit points and film row follow the same beats as the soldiers' casualties */
  function heroTrack(tr, hs, t0) {
    if (hs.g <= 0) return;
    tr.sheet.push({ mode: 'attack', t0: t0, dur: 600 });
    tr.hp.push({ t0: t0 + 250, G: hs.gA });
    if (hs.gA === 0) tr.sheet.push({ mode: 'death', t0: t0 + 250, dur: 600 });
  }

  /* record casualties on a track: the next `count` figures from the front fall at t0 */
  function casualties(tr, nBefore, nAfter, t0, o) {
    var dead = S.shownCount(nBefore) - S.shownCount(Math.max(0, nAfter)), from = tr.dead;
    o = o || {};
    if (dead <= 0) return 0;
    tr.deaths.push({ t0: t0, from: from, to: from + dead, gap: o.gap === undefined ? 40 : o.gap, anim: o.anim, dx: o.dx });
    tr.dead = from + dead;
    if (nAfter > 0) tr.close = { t0: t0 + 280, dur: 140 };
    return dead;
  }

  function clone(B, col, row) { return cloneObj(B.cur.lanes[col] && B.cur.lanes[col][row]); }

  /* a group that walks between two points; the cell it left is hidden from the still picture */
  function mover(B, obj, col, p) {
    var t0 = p.t0, dur = p.dur;
    if (!p.track && obj.side === 'enemy') p.track = S.newTrack(obj);
    if (p.track && p.toRow !== undefined) B.moved[col + ',' + p.toRow] = p.track;
    B.endAt(t0 + dur);
    B.acts.push(function (list, ms, now) {
      var k = S.ease((ms - t0) / dur), y = S.lerp(p.yA, p.yB, k), o = {
        moving: ms >= t0 && k < 1, s: S.lerp(p.s0 || 1, p.s1 || 1, k), dx: S.lerp(p.dx0 || 0, p.dx1 || 0, k),
        alpha: S.lerp(p.a0 === undefined ? 1 : p.a0, p.a1 === undefined ? 1 : p.a1, p.fadeLate ? S.clamp((k - 0.4) / 0.6, 0, 1) : k),
        track: p.track, ms: ms
      };
      list.push({ y: y + LH, fn: function (ctx) { S.drawGroup(ctx, obj, col * CW, y, o, now); } });
    });
  }

  var ACTS = C.ACTS = {};

  ACTS.step = function (B, ev) {
    var obj = clone(B, ev.col, ev.from), dist = ev.to - ev.from, t0 = B.lag(ev.col), fast = obj && obj.kind === 'runner' && dist > 1, x = cx(ev.col);
    if (!obj) return;
    B.hideCell(ev.col, ev.from);
    mover(B, obj, ev.col, { t0: t0, dur: fast ? 250 : 180, yA: S.rowY(ev.from), yB: S.rowY(ev.to), toRow: ev.to });
    if (fast) {
      [-14, -5, 5, 14].forEach(function (lx, i) {
        B.addFx({ kind: 'streak', t0: t0 + 30 + i * 30, dur: 190, x: x + lx, y: S.rowY(ev.from) + 4, dx: 0, dy: 15 });
      });
      B.piece('dust', t0 + 20, 300, x + 4, S.rowY(ev.from) + LH - 6, 16);
    }
  };
  ACTS.enemyStep = function (B, ev) {
    if (ev.knock && B.skip['knock' + ev.col + ',' + ev.from]) return;
    ACTS.step(B, ev);
  };

  ACTS.enter = function (B, ev) {
    var ent = B.cur.entrance[ev.col], obj = ent && cloneObj(ent.body);
    if (!obj) return;
    B.hideEnt[ev.col] = true;
    mover(B, obj, ev.col, { t0: B.lag(ev.col), dur: 180, yA: S.ENT_Y + 9, yB: S.rowY(LF.ROWS - 1), s0: 0.5, s1: 1, dx0: -15, dx1: 0, toRow: LF.ROWS - 1 });
  };

  ACTS.spawn = function (B, ev) {
    var tel = B.cur.telegraphs.filter(function (t) { return t.col === ev.col; })[0], obj;
    if (!tel) return;
    obj = { side: 'enemy', kind: tel.kind, n: tel.n, max: tel.n, stun: false, rest: false };
    B.hideTel[ev.col] = true;
    mover(B, obj, ev.col, { t0: B.lag(ev.col), dur: 180, yA: S.rowY(-1) + 2, yB: S.rowY(0), s0: 0.8, s1: 1, a0: 0.4, a1: 1, toRow: 0 });
  };

  ACTS.leave = function (B, ev) {
    var obj = clone(B, ev.col, ev.row);
    if (!obj) return;
    B.hideCell(ev.col, ev.row);
    mover(B, obj, ev.col, { t0: B.lag(ev.col), dur: 220, yA: S.rowY(ev.row), yB: S.rowY(-1), a1: 0, fadeLate: true });
  };

  ACTS.breach = function (B, ev) {
    var obj = clone(B, ev.col, ev.row), t0 = B.lag(ev.col);
    if (!obj) return;
    B.hideCell(ev.col, ev.row);
    mover(B, obj, ev.col, { t0: t0, dur: 240, yA: S.rowY(ev.row), yB: S.rowY(ROWS) + 6, a1: 0, fadeLate: true });
    B.addFx({ kind: 'flash', t0: t0 + 150, dur: 420, x: 0, y: 0, w: 360, h: 292, rgb: '226,48,48' });
    B.addFx({ kind: 'icon', name: 'icons/heart', t0: t0 + 150, dur: 650, x: cx(ev.col), y: S.rowY(ROWS - 1) + 10, size: 24 });
    B.mark('life', t0 + 150, 450, ev.lives);
  };

  ACTS.gateHit = function (B, ev) {
    var obj = clone(B, ev.col, 0), t0 = B.lag(ev.col), tr;
    if (!obj) return;
    B.hideCell(ev.col, 0);
    tr = S.newTrack(obj);
    tr.plays.push({ t0: t0 + 130, anim: 'strike', gap: 30 });
    mover(B, obj, ev.col, { t0: t0, dur: 170, yA: S.rowY(0), yB: S.rowY(-0.5), a1: 0, fadeLate: true, track: tr });
    B.piece('pow', t0 + 220, 340, cx(ev.col), S.rowY(-0.5) + 8, 26);
    B.piece('spark', t0 + 190, 240, cx(ev.col) - 8, S.rowY(-0.5) + 14, 18);
    B.float('-' + ev.dmg, t0 + 230, cx(ev.col), S.rowY(0) - 2, '#ffe9a8', 14);
    B.mark('gate', t0 + 220, 320, ev.dmg);
    B.endAt(t0 + 480);
  };

  ACTS.kill = function (B, ev) {
    var tr = B.track(ev.col, ev.row), obj = B.before.lanes[ev.col][ev.row] || tr.obj;
    if (tr.killed || !obj) return;
    tr.killed = true;
    if (S.sheetOf(obj)) tr.sheet.push({ mode: 'death', t0: 0, dur: 600 });
    else if ((obj.G || 0) > 0) {
      casualties(tr, heroSplit(obj, 0, 1e9).nb, 0, 0, { gap: 30 });
      tr.sheet.push({ mode: 'death', t0: 0, dur: 600 });
      tr.hp.push({ t0: 0, G: 0 });
    } else casualties(tr, obj.n, 0, 0, { gap: 30 });
    B.endAt(700);
  };

  /* ranged shot from a squad: the archers draw and loose, the missile flies, the target is struck */
  function findShooter(B, ev) {
    var order = [ev.col, ev.col - 1, ev.col + 1], i, c, u;
    for (i = 0; i < order.length; i++) {
      c = order[i];
      u = B.cur.lanes[c] && B.cur.lanes[c][ev.fromRow];
      if (u && u.side === 'player' && u.B > 0) return { col: c, obj: u };
    }
    return null;
  }

  ACTS.hit = function (B, ev) {
    if (ev.side && ev.side !== 'enemy') return;
    var tgt = clone(B, ev.col, ev.row), sh = findShooter(B, ev), t, held, release, tA, key, trS, trT, figs, i, n = 0, pos, nAfter, name, tx, ty;
    if (!tgt) return;
    t = B.lag(sh ? sh.col : ev.col);
    held = LF.art.heldFor('B', S.cfg);
    release = RELEASE[held] || 265;
    tA = t + release + 200;
    if (sh) {
      key = sh.col + ',' + ev.fromRow;
      trS = B.track(sh.col, ev.fromRow);
      if (!B.shooters[key]) {
        B.shooters[key] = true;
        trS.plays.push({ t0: t, anim: 'shoot', who: function (j, f) { return f.slot === 'B'; }, gap: 50 });
      }
      figs = S.figList(sh.obj);
      name = held === 'bow' ? 'arrow' : 'rock';
      for (i = 0; i < figs.length && n < 4; i++) {
        if (figs[i].slot !== 'B') continue;
        pos = S.slot(i, figs.length, false);
        tx = cx(ev.col) + ((n % 3) - 1) * 8;
        ty = S.rowY(ev.row) + LH * 0.55;
        B.proj(name, t + release + 50 * i, 200, sh.col * CW + pos.x, S.rowY(ev.fromRow) + pos.y - 15, tx, ty, name === 'arrow' ? 16 : 11, name === 'arrow' ? 0 : 10);
        n++;
      }
    }
    trT = B.track(ev.col, ev.row);
    nAfter = tgt.n - ev.dmg;
    trT.plays.push({ t0: tA, anim: 'flinch', gap: 20 });
    trT.nums.push({ t0: tA, n: Math.max(0, nAfter) });
    if (nAfter <= 0) {
      trT.killed = true;
      if (S.sheetOf(tgt)) trT.sheet.push({ mode: 'death', t0: tA, dur: 600 });
      else casualties(trT, tgt.n, 0, tA, { gap: 35 });
    } else casualties(trT, tgt.n, nAfter, tA + 30, { gap: 40 });
    B.piece('spark', tA, 220, cx(ev.col), S.rowY(ev.row) + LH * 0.5, 20);
    B.float(ev.dmg > 0 ? '-' + ev.dmg : '0', tA, cx(ev.col), S.rowY(ev.row) + 6, '#ffe9a8', 13);
    B.endAt(tA + 400);
  };

  /* two squads meet: spear first strike, then a quick stagger of blows from both sides, sparks, the fallen tip over */
  ACTS.clash = function (B, ev, i, evs) {
    var sq = clone(B, ev.col, ev.rowA), en = clone(B, ev.col, ev.rowB), t = B.lag(ev.col), cs = t, tc, trA, trB, ds = 0, deadE, deadA, next;
    var figsA, mid, x, shields, k, sheet, hs;
    if (!sq || !en) return;
    trA = B.track(ev.col, ev.rowA);
    trB = B.track(ev.col, ev.rowB);
    figsA = S.figList(sq);
    mid = S.rowY(ev.rowA);
    x = cx(ev.col);
    sheet = S.sheetOf(en);
    if (ev.spearDealt > 0) {
      tc = t + 190;
      trA.plays.push({ t0: t, anim: 'thrust', who: function (j, f) { return f.slot === 'L'; }, gap: 30, lunge: { dy: -9, dur: 300 } });
      trB.plays.push({ t0: tc, anim: 'flinch', gap: 20 });
      B.piece('spark', tc, 220, x + 4, mid - 6, 22);
      B.float('-' + ev.spearDealt, tc, x + 12, mid - 4, '#cfe4ff', 13);
      if (!sheet) ds = casualties(trB, en.n, en.n - ev.spearDealt, tc + 20, { gap: 30 });
      else trB.nums.push({ t0: tc, n: Math.max(0, en.n - ev.spearDealt) });
      cs = t + 260;
    }
    if (!(ev.killedB && ev.amount === 0 && ev.fallen === 0 && ev.soaked === 0)) {
      trA.plays.push({ t0: cs, anim: 'strike', who: function (j, f) { return f.slot !== 'B' && f.slot !== 'L'; }, gap: 45, lunge: { dy: -10, dur: 280 } });
      trA.plays.push({ t0: cs, anim: 'bash', who: function (j, f) { return f.slot === 'B'; }, gap: 45, lunge: { dy: -10, dur: 280 } });
      if (ev.spearDealt <= 0) trA.plays.push({ t0: cs, anim: 'strike', who: function (j, f) { return f.slot === 'L'; }, gap: 45, lunge: { dy: -10, dur: 280 } });
      trB.plays.push({ t0: cs + 70, anim: 'strike', who: function (j, f) { return f.held !== 'gbow'; }, gap: 50, lunge: { dy: 7, dur: 260 } });
      trB.plays.push({ t0: cs + 70, anim: 'bash', who: function (j, f) { return f.held === 'gbow'; }, gap: 50, lunge: { dy: 7, dur: 260 } });
      if (sheet) {
        trB.sheet.push({ mode: 'attack', t0: cs + 70, dur: 600 });
        trB.plays.push({ t0: cs + 200, anim: 'flinch' });
      }
      B.piece('spark', cs + 110, 200, x - 14, mid - 2, 20);
      B.piece('spark', cs + 190, 200, x + 10, mid - 4, 18);
      B.piece('pow', cs + 150, 340, x, mid - 14, 24);
      B.piece('spark', cs + 270, 200, x - 2, mid - 6, 16);
      B.addFx({ kind: 'slash', t0: cs + 40, dur: 170, x: x - 8, y: mid + 6, r: 10 });
      B.addFx({ kind: 'slash', t0: cs + 120, dur: 170, x: x + 10, y: mid - 8, r: 10 });
    }
    if (ev.soaked > 0) {
      shields = 0;
      figsA.forEach(function (f) { if ((f.slot === 'H' || f.shield)) shields++; });
      trA.plays.push({ t0: cs + 60, anim: 'brace', who: function (j, f) { return (f.slot === 'H' || f.shield); }, gap: 25, keep: true });
      trA.plays.push({ t0: cs + 460, anim: 'idle', who: function (j, f) { return (f.slot === 'H' || f.shield); } });
      B.piece('spark', cs + 100, 220, x - 6, mid + 6, 20);
      B.addFx({ kind: 'icon', name: 'icons/shield', t0: cs + 120, dur: 600, x: x + 14, y: mid + 14, size: 16 });
      B.float('+' + ev.soaked, cs + 160, x - 14, mid + 22, '#9fe8e0', 12);
    }
    hs = heroSplit(sq, ev.squadAfter.n, ev.fallen);
    deadA = casualties(trA, hs.nb, hs.na, cs + 250, { gap: 45 });
    heroTrack(trA, hs, cs);
    deadE = 0;
    trB.nums.push({ t0: cs + 230, n: Math.max(0, ev.enemyAfter) });
    if (sheet) {
      if (ev.killedB) trB.sheet.push({ mode: 'death', t0: cs + 420, dur: 700 });
    } else {
      deadE = casualties(trB, en.n - ev.spearDealt, ev.enemyAfter, cs + 230, { gap: 45 });
    }
    if (ev.killedA) trA.killed = true;
    if (ev.killedB) trB.killed = true;
    if (ev.fallen > 0) B.float('-' + ev.fallen, cs + 250, x, S.rowY(ev.rowA) + 8, '#ff9a8a', 13);
    if (ev.amount > 0) B.float('-' + ev.amount, cs + 220, x, S.rowY(ev.rowB) + 8, '#ffe9a8', 13);
    next = evs[i + 1];
    if (next && next.type === 'enemyStep' && next.knock && next.col === ev.col && next.from === ev.rowB) {
      B.skip['knock' + ev.col + ',' + ev.rowB] = true;
      trB.shifts.push({ t0: cs + 430, dur: 160, dy: -LH });
      B.endAt(cs + 600);
    }
    k = sheet && ev.killedB ? 1200 : 640;
    B.endAt(cs + k);
  };

  /* enemy archers loose a volley at the squad two cells below */
  ACTS.volley = function (B, ev) {
    var ar = clone(B, ev.col, ev.rowA), sq = clone(B, ev.col, ev.rowB), t = B.lag(ev.col), figs, i, n = 0, pos, tA, trE, trS, x = cx(ev.col), shields = 0, hs;
    if (!ar || !sq) return;
    trE = B.track(ev.col, ev.rowA);
    trS = B.track(ev.col, ev.rowB);
    trE.plays.push({ t0: t, anim: 'shoot', gap: 40 });
    figs = S.figList(ar);
    for (i = 0; i < figs.length && n < 4; i++) {
      pos = S.slot(i, figs.length, true);
      B.proj('arrow', t + 265 + 40 * i, 230, ev.col * CW + pos.x, S.rowY(ev.rowA) + pos.y - 14, x + ((n % 3) - 1) * 9, S.rowY(ev.rowB) + LH * 0.45, 16, 0);
      n++;
    }
    tA = t + 265 + 230;
    if (ev.soaked > 0) {
      trS.plays.push({ t0: tA - 80, anim: 'brace', who: function (j, f) { return (f.slot === 'H' || f.shield); }, gap: 20, keep: true });
      trS.plays.push({ t0: tA + 380, anim: 'idle', who: function (j, f) { return (f.slot === 'H' || f.shield); } });
      B.addFx({ kind: 'icon', name: 'icons/shield', t0: tA, dur: 600, x: x + 14, y: S.rowY(ev.rowB) + 14, size: 16 });
      B.float('+' + ev.soaked, tA + 40, x - 14, S.rowY(ev.rowB) + 22, '#9fe8e0', 12);
    }
    if (ev.fallen > 0) {
      trS.plays.push({ t0: tA, anim: 'flinch', gap: 20 });
      hs = heroSplit(sq, ev.squadAfter.n, ev.fallen);
      casualties(trS, hs.nb, hs.na, tA + 40, { gap: 40 });
      heroTrack(trS, hs, tA - 200);
      B.float('-' + ev.fallen, tA + 60, x, S.rowY(ev.rowB) + 8, '#ff9a8a', 13);
    }
    trS.nums.push({ t0: tA + 40, n: Math.max(0, ev.squadAfter.n) });
    if (ev.killed) trS.killed = true;
    B.piece('spark', tA, 220, x, S.rowY(ev.rowB) + LH * 0.45, 20);
    B.endAt(tA + 420);
  };

  /* a horse charge: the rider streaks the whole lane, enemies are knocked aside */
  ACTS.charge = function (B, ev) {
    var t0 = B.chargeLag[ev.col] || 0, dur = 520, col = ev.col, hits = ev.hits || [], x = cx(col), side = 1;
    B.chargeLag[col] = t0 + dur + 40;
    B.endAt(t0 + dur);
    hits.forEach(function (h, idx) {
      var u = (ROWS - h.row + 0.3) / (ROWS + 0.5), tH = t0 + dur * u, tgt = clone(B, col, h.row), tr, nAfter;
      if (!tgt) return;
      tr = B.track(col, h.row);
      side = idx % 2 ? 1 : -1;
      nAfter = tgt.n - h.dmg;
      if (h.killed) {
        tr.killed = true;
        if (S.sheetOf(tgt)) tr.sheet.push({ mode: 'death', t0: tH, dur: 600 });
        else casualties(tr, tgt.n, 0, tH, { gap: 25, anim: 'knock', dx: side * 26 });
      } else {
        tr.plays.push({ t0: tH, anim: 'flinch', gap: 20 });
        tr.nums.push({ t0: tH, n: Math.max(0, nAfter) });
        casualties(tr, tgt.n, nAfter, tH, { gap: 25, anim: 'knock', dx: side * 26 });
      }
      B.piece('spark', tH, 200, x, S.rowY(h.row) + LH * 0.5, 22);
      B.piece('dust', tH + 40, 420, x + side * 8, S.rowY(h.row) + LH - 4, 22);
      if (idx === 0) B.piece('pow', tH, 340, x + 6, S.rowY(h.row) + 8, 26);
      if (ev.rider && h.dmg > 0) B.float('-' + h.dmg, tH + 40, x, S.rowY(h.row) + 6, '#ffe9a8', 13);
      B.endAt(tH + 460);
    });
    [-9, -3, 4, 10].forEach(function (lx, i) {
      B.addFx({ kind: 'streak', t0: t0 + 40 + i * 80, dur: 200, x: x + lx, y: S.rowY(ROWS - 1) + LH, dx: 0, dy: 16 });
    });
    B.acts.push(function (list, ms, now) {
      var u = (ms - t0) / dur, p, fy, n = ev.start, g, i, a;
      if (u < 0 || u > 1) return;
      p = ROWS - (ROWS + 0.5) * u;
      fy = S.rowY(p) + LH * 0.85;
      hits.forEach(function (h) { if (p <= h.row - 0.3) n = h.nAfter; });
      list.push({ y: fy + 40, fn: function (ctx) {
        for (i = 3; i >= 1; i--) {
          ctx.globalAlpha = 0.28 / i;
          S.drawFig(ctx, { figure: 'rider', held: 'none' }, x, fy + 7 * i, 38, 'gallop', ms - i * 38);
        }
        ctx.globalAlpha = 1;
        S.drawFig(ctx, { figure: 'rider', held: 'none' }, x, fy, 38, 'gallop', ms);
        S.text(ctx, String(n), x + 20, fy - 8, 12, '#fff7dc');
      } });
    });
  };

  /* ---------- base-square defences and the hero ---------- */
  function baseX(col) { return cx(col); }

  /* rubble cleared next to a match builds the palisade: the stakes rise, the number counts up */
  ACTS.wall = function (B, ev) {
    var old = B.cur.base[ev.col] ? B.cur.base[ev.col].wall : 0, t0 = B.lag(ev.col) + 80, dur = 300, col = ev.col, nw = ev.wall, x = baseX(col);
    B.hideWall[col] = true;
    B.acts.push(function (list, ms) {
      var u = S.clamp((ms - t0) / dur, 0, 1), k = old > 0 ? 1 : S.easeOut(u), v = old + (nw - old) * S.ease(u), pop = 1 + 0.14 * Math.sin(u * Math.PI);
      list.push({ y: S.ENT_Y + 12, fn: function (ctx) { S.drawWall(ctx, col, ms < t0 ? old : v, { k: ms < t0 ? (old > 0 ? 1 : 0) : k, sx: pop, value: ms < t0 ? old : v }); } });
    });
    B.piece('dust', t0 + 40, 360, x - 10, S.ENT_Y - 2, 18);
    B.piece('dust', t0 + 90, 360, x + 12, S.ENT_Y - 2, 16);
    B.addFx({ kind: 'chips', t0: t0 + 20, dur: 380, x: x, y: S.ENT_Y - 14, n: 5, size: 4.5, speed: 20, spread: 2.8, colour: '#a8691e', colour2: '#e0a15a' });
    if (nw > old) B.float('+' + (nw - old), t0 + 120, x, S.ENT_Y - 22, '#ffe9a8', 13);
    B.endAt(t0 + dur + 120);
  };

  /* a trap is laid: it drops onto the lane's trap row and snaps flat */
  ACTS.trapLaid = function (B, ev) {
    var col = ev.col, t0 = B.lag(col) + 120, dur = 260, y = S.rowY(LF.POWER.trapRow) + LH * 0.7;
    B.hideTrap[col] = true;
    B.acts.push(function (list, ms) {
      var u = S.clamp((ms - t0) / dur, 0, 1);
      list.push({ y: S.rowY(LF.POWER.trapRow) + 2, fn: function (ctx) { S.drawTrap(ctx, col, { k: ms < t0 ? 0 : 0.5 + 0.5 * S.easeOut(u), alpha: ms < t0 ? 0 : S.clamp(u * 3, 0, 1) }); } });
    });
    B.piece('dust', t0 + dur * 0.6, 340, cx(col), y, 18);
    B.float('trap', t0 + 60, cx(col), y - 12, '#ffe9a8', 11);
    B.endAt(t0 + dur + 200);
  };

  /* an enemy walks onto the trap: the spikes spring up, it takes the hit */
  ACTS.trap = function (B, ev) {
    var col = ev.col, t0 = B.lag(col) + 180, tr = B.trackAt(col, ev.row), obj = B.cur.lanes[col] && B.cur.lanes[col][ev.row], y = S.rowY(ev.row), dur = 340, nAfter;
    B.hideTrap[col] = true;
    B.acts.push(function (list, ms) {
      var u = S.clamp((ms - t0) / dur, 0, 1);
      list.push({ y: y + 2, fn: function (ctx) { S.drawTrap(ctx, col, { up: ms < t0 ? 0 : S.easeOut(Math.min(1, u * 3)), alpha: u < 0.6 ? 1 : 1 - (u - 0.6) / 0.4 }); } });
    });
    B.piece('spark', t0, 220, cx(col), y + LH * 0.6, 22);
    B.piece('pow', t0 + 20, 340, cx(col) + 6, y + 6, 24);
    B.float('-' + ev.dmg, t0 + 40, cx(col), y + 6, '#ffe9a8', 13);
    if (obj) {
      nAfter = obj.n - ev.dmg;
      tr.plays.push({ t0: t0, anim: 'flinch', gap: 20 });
      tr.nums.push({ t0: t0, n: Math.max(0, nAfter) });
      casualties(tr, obj.n, Math.max(0, nAfter), t0 + 20, { gap: 30, anim: ev.killed ? undefined : 'knock', dx: ev.killed ? 0 : 0 });
      if (ev.killed) tr.killed = true;
    }
    B.endAt(t0 + dur + 120);
  };

  /* an enemy hits the palisade: it lunges, the wall shakes, the number drops; at zero the wall breaks in pieces */
  ACTS.barricade = function (B, ev) {
    var col = ev.col, row = ev.row, moved = !!B.moved[col + ',' + row], t0 = B.lag(col) + (moved ? 180 : 0), tH = t0 + 170, tr = B.trackAt(col, row);
    var obj = B.cur.lanes[col] && B.cur.lanes[col][row], base = B.cur.base[col], old = base ? base.wall : 0, x = baseX(col), back, nAfter, broken = ev.wall <= 0;
    B.hideWall[col] = true;
    tr.plays.push({ t0: t0, anim: 'strike', gap: 30, lunge: { dy: 9, dur: 280 } });
    B.acts.push(function (list, ms) {
      var u = S.clamp((ms - tH) / 360, 0, 1), after = ms >= tH, shake = after && u < 1 ? Math.sin(u * 30) * 3 * (1 - u) : 0, v = after ? ev.wall : old;
      var k = broken && after ? 1 - S.easeOut(S.clamp((ms - tH - 60) / 220, 0, 1)) : 1;
      list.push({ y: S.ENT_Y + 12, fn: function (ctx) { S.drawWall(ctx, col, Math.max(old, 1) * (broken && after ? 1 : 1), { value: v, shake: shake, k: k, alpha: k }); } });
    });
    B.piece('spark', tH, 220, x - 8, S.ENT_Y - 10, 20);
    B.piece('pow', tH + 20, 340, x + 6, S.ENT_Y - 16, 24);
    B.float('-' + ev.dmg, tH + 30, x, S.ENT_Y - 24, '#ff9a8a', 13);
    B.addFx({ kind: 'chips', t0: tH, dur: 380, x: x, y: S.ENT_Y - 12, n: broken ? 9 : 4, size: broken ? 6 : 4, speed: broken ? 34 : 20, spread: 3, colour: '#a8691e', colour2: '#e0a15a' });
    if (broken) B.piece('dust', tH + 60, 420, x, S.ENT_Y - 4, 26);
    back = obj ? retort(old) : 0;
    if (obj) {
      nAfter = obj.n - back;
      tr.plays.push({ t0: tH, anim: 'flinch', gap: 20 });
      if (back > 0) {
        tr.nums.push({ t0: tH, n: Math.max(0, nAfter) });
        B.float('-' + back, tH + 70, x, S.rowY(row) + 6, '#ffe9a8', 12);
      }
      if (ev.killed) {
        tr.killed = true;
        casualties(tr, obj.n, 0, tH + 60, { gap: 30 });
      } else casualties(tr, obj.n, nAfter, tH + 60, { gap: 30 });
    }
    B.endAt(tH + 480);
  };

  /* a match of heroes with a hero already on the field: heals him */
  ACTS.heroHeal = function (B, ev) {
    var h = findHeroIn(B.cur, ev.col), t0 = B.lag(ev.col) + 60, x = cx(ev.col), y, tr, gain;
    if (!h) return;
    gain = ev.G - h.obj.G;
    y = h.row >= 0 ? S.rowY(h.row) + LH * 0.5 : S.ENT_Y + 14;
    if (h.row >= 0) {
      tr = B.track(ev.col, h.row);
      tr.hp.push({ t0: t0 + 120, G: ev.G });
    }
    B.addFx({ kind: 'icon', name: 'icons/heart', t0: t0, dur: 650, x: x - 8, y: y, size: 18 });
    B.addFx({ kind: 'ring', t0: t0, dur: 420, x: x, y: y + LH * 0.3, r: 26, colour: '#9fe8a8' });
    if (gain > 0) B.float('+' + gain, t0 + 60, x + 6, y - 8, '#9fe8a8', 13);
    B.endAt(t0 + 440);
  };

  /* ---------- turn assembly ---------- */
  function movementOnly(evs) {
    return evs.every(function (e) { return MOVE_ONLY[e.type] && !e.knock; });
  }

  function runBeat(snap, evs, moveOnly) {
    var B = new Builder(snap, moveOnly), i, h;
    B.chargeLag = {};
    for (i = 0; i < evs.length; i++) {
      h = ACTS[evs[i].type];
      if (h && !B.skip['done' + i]) {
        try { h(B, evs[i], i, evs); } catch (err) { /* an event that cannot be staged is still replayed below */ }
      }
      replay(snap, evs[i]);
    }
    return B;
  }

  function beatFrom(B, snapAfter, minDur) {
    return {
      before: B.before, after: cloneSnap(snapAfter), hide: B.hide, hideEnt: B.hideEnt, hideTel: B.hideTel, hideWall: B.hideWall, hideTrap: B.hideTrap,
      tracks: B.tracks, acts: B.acts, fx: B.fx, marks: B.marks, hudT: B.hudT,
      dur: Math.max(minDur, B.end), fixed: false
    };
  }

  function fixedBeat(before, after, dur, extra) {
    var b = { before: before, after: after, hide: {}, hideEnt: {}, hideTel: {}, hideWall: {}, hideTrap: {}, tracks: {}, acts: [], fx: [], marks: [], hudT: null, dur: dur, fixed: true };
    return Object.assign(b, extra || {});
  }

  /* pre: snapshot before the move; events: from LF.applyMove; entFinal: the entrance spares after the move */
  C.build = function (pre, events, entFinal) {
    var snap = cloneSnap(pre), beats = [], units = {}, heroCols = {}, heroFx = [], i, before, any = false, evs, groups, cur, fixedSum, scalable, scale, start;
    beats.push(fixedBeat(cloneSnap(snap), cloneSnap(snap), T.lanePrefix));
    before = cloneSnap(snap);
    events.forEach(function (ev) {
      if (ev.type === 'unit') {
        replay(snap, ev);
        units[ev.col] = true;
        any = true;
        if (ev.hero) heroCols[ev.col] = true;
      }
    });
    snap.entrance.forEach(function (e, c) {
      var f = entFinal[c];
      if (!f) return;
      if (e.S !== f.S || e.B !== f.B || e.H !== f.H || e.L !== f.L) any = true;
      e.S = f.S; e.B = f.B; e.H = f.H; e.L = f.L;
    });
    Object.keys(heroCols).forEach(function (c) {
      var x = cx(+c);
      heroFx.push({ kind: 'ring', t0: T.heroDrop, dur: 420, x: x, y: S.ENT_Y + 24, r: 34, colour: '#f2b705' });
      heroFx.push({ kind: 'piece', name: 'dust', t0: T.heroDrop, dur: 440, x: x - 8, y: S.ENT_Y + 26, size: 24, angle: 0 });
      heroFx.push({ kind: 'piece', name: 'dust', t0: T.heroDrop + 40, dur: 440, x: x + 10, y: S.ENT_Y + 26, size: 20, angle: 0 });
      heroFx.push({ kind: 'text', t0: T.heroDrop + 30, dur: 650, x: x, y: S.ENT_Y - 4, str: 'HERO', fill: '#ffe27a', size: 15 });
    });
    if (any) beats.push(fixedBeat(before, cloneSnap(snap), heroFx.length ? T.heroBeat : T.form, { pop: units, heroCols: heroCols, fx: heroFx }));

    evs = events.filter(function (ev) { return ev.type === 'wall' || ev.type === 'trapLaid' || ev.type === 'heroHeal'; });
    if (evs.length) {
      cur = runBeat(snap, evs, false);
      beats.push(beatFrom(cur, snap, T.build));
    }

    evs = events.filter(function (ev) { return ev.type === 'charge'; });
    if (evs.length) {
      cur = runBeat(snap, evs, false);
      beats.push(beatFrom(cur, snap, 200));
    }

    groups = [];
    [1, 2, 3, 4].forEach(function (phase) {
      var pe = events.filter(function (ev) { return ev.phase === phase; }), last = groups[groups.length - 1];
      if (pe.length === 0) return;
      if (last && last.move && movementOnly(pe)) last.evs = last.evs.concat(pe);
      else groups.push({ evs: pe, move: movementOnly(pe) });
    });
    groups.forEach(function (g) {
      var B = runBeat(snap, g.evs, g.move);
      beats.push(beatFrom(B, snap, g.move ? 140 : 220));
    });

    fixedSum = 120;
    scalable = 0;
    beats.forEach(function (b) { if (b.fixed) fixedSum += b.dur; else scalable += b.dur; });
    scale = scalable > 0 ? Math.min(1, (T.laneBudget - fixedSum) / scalable) : 1;
    start = 0;
    beats.forEach(function (b) {
      b.scale = b.fixed ? 1 : scale;
      b.start = start;
      b.span = b.dur * b.scale;
      start += b.span;
    });
    return { beats: beats, total: start, tail: 420 };
  };

  /* which beat is on stage at lt ms into the lane timeline; ms is that beat's own unscaled clock */
  C.at = function (turn, lt) {
    var i, b;
    for (i = 0; i < turn.beats.length; i++) {
      b = turn.beats[i];
      if (lt < b.start + b.span || i === turn.beats.length - 1) return { index: i, beat: b, ms: (lt - b.start) / b.scale };
    }
    return null;
  };

  return C;
})();
