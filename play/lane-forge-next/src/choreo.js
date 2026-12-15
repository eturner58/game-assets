/* LF.choreo - turns the event log of one move into staged beats for the lane field.
   Pure data plus small draw closures. LF.choreo.ACTS is keyed by event type: one entry stages one kind of event.
   LF.choreo.EVENTS says, for every event type the rules emit, which part of the front end shows it. */
LF.choreo = (function () {
  var C = {}, S = LF.stage, CW = S.CW, LH = S.LANE_H, ROWS = LF.ROWS, GRID_Y = S.GRID_Y, BCH = S.CH;
  var RELEASE = { bow: 265, rock: 205, sling: 260 };

  /* every duration of a turn, in ms at speed 1: the grid steps (read by render.js and match.js) and the lane beats.
     ?speed=N divides them all. */
  var T = {
    swap: 180, flash: 250, pop: 200, hold: 30, holdFast: 0, fallPerCell: 80, bounce: 60, settle: 40, fly: 380, puff: 260, shake: 160,
    reshuffle: 220, boost: 0.05, boostMax: 0.1,
    lanePrefix: 40, form: 100, armBeat: 440, armAt: 300, laneBudget: 2400, heroBeat: 480, heroDrop: 210, build: 280, freeze: 110,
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
  var MOVE_ONLY = { step: 1, enemyStep: 1, enter: 1, spawn: 1, leave: 1, unstun: 1, airStep: 1 };

  /* every event type the rules emit and where the front end shows it:
     act = a staged beat (ACTS); grid = the grid playback in render.js; form = the squad-forming beat; replay = applied to the picture silently */
  C.EVENTS = {
    swap: 'grid', clear: 'grid', fall: 'grid', reshuffle: 'grid',
    unit: 'form', arm: 'form', mountedShot: 'act (with its hit and kill)', heroArrive: 'act (with its hit and kill)', base: 'act',
    charge: 'act', hit: 'act', kill: 'act', clash: 'act', volley: 'act', passThrough: 'act',
    step: 'act', enemyStep: 'act', enter: 'act', spawn: 'act', leave: 'act', gateHit: 'act', airStep: 'act',
    cascade: 'grid', scrap: 'act', curse: 'act', fuse: 'act', graveRise: 'act', emberSpread: 'act', curseCleared: 'act',
    bossDriven: 'act', shiftTelegraph: 'act', laneShift: 'act', bossDown: 'act',
    stakes: 'act', mud: 'act', mudCatch: 'act', rockHold: 'act', breach: 'act', raiderClash: 'act', raiderHit: 'act (stake jab or scrap chip on the raider, damage number, strength drops)', raiderHeld: 'act (rock or mud lands on the raider, "Held" floats, marker with turns left)', raid: 'act', yardLost: 'act', rubbleThrown: 'act',
    shieldBreak: 'act', combo: 'act', shoulder: 'act',
    unstun: 'replay'
  };

  function cx(col) { return col * CW + CW / 2; }

  /* ---------- snapshots of the lane picture ---------- */
  function cloneObj(u) {
    var c = u ? Object.assign({}, u) : null;
    if (c && c.GX) c.GX = c.GX.slice();
    return c;
  }
  function cloneSnap(s) {
    return {
      lanes: s.lanes.map(function (col) { return col.map(cloneObj); }),
      air: (s.air || []).map(function (col) { return col.map(function (u) { return u ? Object.assign({}, u, { air: true }) : null; }); }),
      entrance: s.entrance.map(function (e) { return { S: e.S, B: e.B, H: e.H || 0, L: e.L || 0, xS: e.xS, xL: e.xL, xB: e.xB, xH: e.xH, body: cloneObj(e.body) }; }),
      telegraphs: s.telegraphs.map(function (t) { return Object.assign({}, t); }),
      gateHp: s.gateHp,
      base: (s.base || []).map(function (b) { return { stakes: b.stakes, rocks: b.rocks }; }),
      mud: (s.mud || []).map(function (col) { return col.slice(); }),
      raiders: (s.raiders || []).map(function (r) { return r && typeof r === 'object' ? r.n : (r || 0); }),
      raiderHold: (s.raiders || []).map(function (r, i) { return r && typeof r === 'object' ? (r.hold || 0) : ((s.raiderHold && s.raiderHold[i]) || 0); }),
      raiderHoldBy: (s.raiders || []).map(function (r, i) { return (s.raiderHoldBy && s.raiderHoldBy[i]) || heldBy[i] || 'rock'; })
    };
  }
  var heldBy = [];
  C.cloneSnap = cloneSnap;

  function heroHp() {
    var cfg = S.cfg || {}, P = LF.POWER;
    return P.heroHp + (cfg.legend ? P.legendHp : 0) + (cfg.mastery && cfg.mastery.champion ? P.mHeroHp : 0);
  }

  /* the heroes take the first falls, one hit point each: when the front hero's points run out the next one in GX steps up (as LF.fallFront does) */
  function applyHeroFalls(u, fallen) {
    var total, i;
    if (!u || (u.G || 0) <= 0 || fallen <= 0) return;
    total = u.G + (u.GX || []).reduce(function (a, b) { return a + b; }, 0);
    if (fallen >= total) { u.G = 0; u.GX = []; return; }
    for (i = 0; i < fallen; i++) {
      u.G -= 1;
      if (u.G === 0 && u.GX && u.GX.length) u.G = u.GX.shift();
    }
  }

  /* a squad with heroes: the soldiers shown exclude the heroes, and the heroes take the first falls */
  function heroSplit(obj, nAfter, fallen) {
    var g = obj && (obj.G || 0) > 0 ? obj.G : 0, after = { G: g, GX: obj && obj.GX ? obj.GX.slice() : [] }, cB = g > 0 ? LF.heroCount(obj) : 0, cA;
    applyHeroFalls(after, fallen);
    cA = after.G > 0 ? 1 + after.GX.length : 0;
    return { g: g, gA: after.G, cB: cB, cA: cA, nb: obj.n - cB, na: nAfter - cA };
  }

  function setSquad(t, a) {
    if (!t || !a) return;
    t.n = a.n; t.S = a.S; t.B = a.B; t.H = a.H; t.L = a.L; t.tough = a.tough || 0;
  }

  function layerOf(snap, air) { return air ? snap.air : snap.lanes; }
  function keyOf(col, row, air) { return (air ? 'a' : '') + col + ',' + row; }

  function replay(snap, ev) {
    var L = snap.lanes, E = snap.entrance, u, m, t, e, i, A = snap.air, lay;
    if (ev.type === 'unit') {
      if (!E[ev.col]) return;
      u = LF.makeUnit(ev.n, ev.S, ev.B, ev.H, ev.L, ev.tough);
      m = E[ev.col].body;
      E[ev.col].body = m ? LF.makeUnit(m.n + u.n, m.S + u.S, m.B + u.B, (m.H || 0) + u.H, (m.L || 0) + u.L, (m.tough || 0) + u.tough) : u;
      if (m) ['xS', 'xL', 'xB', 'xH'].forEach(function (k) { if (m[k] > 1) E[ev.col].body[k] = m[k]; });
      if (m && m.G) {
        E[ev.col].body.G = m.G; E[ev.col].body.GM = m.GM;
        if (m.GX && m.GX.length) E[ev.col].body.GX = m.GX.slice();
      }
      if (ev.hero) {
        if ((E[ev.col].body.G || 0) > 0) E[ev.col].body.GX = (E[ev.col].body.GX || []).concat([heroHp()]);
        else { E[ev.col].body.G = heroHp(); E[ev.col].body.GM = heroHp(); }
      }
    } else if (ev.type === 'arm') {
      m = E[ev.col] && E[ev.col].body;
      if (m) { m.S = (m.S || 0) + ev.S; m.B = (m.B || 0) + ev.B; m.H = (m.H || 0) + ev.H; m.L = (m.L || 0) + ev.L; }
    } else if (ev.type === 'base') {
      if (snap.base[ev.col]) snap.base[ev.col] = { stakes: ev.stakes, rocks: ev.rocks };
    } else if (ev.type === 'stakes') {
      e = L[ev.col] && L[ev.col][ev.row];
      if (snap.base[ev.col]) snap.base[ev.col].stakes = ev.stakes;
      if (e) { e.n = ev.nAfter; if (ev.killed) L[ev.col][ev.row] = null; }
    } else if (ev.type === 'rockHold') {
      e = L[ev.col] && L[ev.col][ev.row];
      if (snap.base[ev.col]) snap.base[ev.col].rocks = ev.rocks;
      if (e) { e.n = ev.nAfter; e.hold = ev.turnsLeft; if (ev.killed) L[ev.col][ev.row] = null; }
    } else if (ev.type === 'shieldBreak') {
      e = L[ev.col] && L[ev.col][ev.row];
      if (e) e.broken = true;
    } else if (ev.type === 'enter') {
      if (!E[ev.col] || !L[ev.col]) return;
      L[ev.col][LF.ROWS - 1] = E[ev.col].body;
      E[ev.col].body = null;
    } else if (ev.type === 'step' || ev.type === 'enemyStep') {
      if (!L[ev.col]) return;
      L[ev.col][ev.to] = L[ev.col][ev.from];
      L[ev.col][ev.from] = null;
    } else if (ev.type === 'airStep') {
      if (!A[ev.col]) return;
      A[ev.col][ev.to] = A[ev.col][ev.from];
      A[ev.col][ev.from] = null;
    } else if (ev.type === 'leave') {
      if (L[ev.col]) L[ev.col][ev.row] = null;
    } else if (ev.type === 'kill') {
      lay = layerOf(snap, ev.air);
      if (lay[ev.col]) lay[ev.col][ev.row] = null;
    } else if (ev.type === 'breach') {
      lay = layerOf(snap, ev.flyer);
      if (lay[ev.col]) lay[ev.col][ev.row] = null;
      snap.raiders[ev.col] = ev.raider;
    } else if (ev.type === 'raiderClash') {
      m = E[ev.col] && E[ev.col].body;
      if (m) {
        setSquad(m, ev.squadAfter);
        applyHeroFalls(m, ev.fallen);
        if (ev.killedA) E[ev.col].body = null;
      }
      if (ev.target === 'raider') {
        snap.raiders[ev.col] = ev.killedB ? 0 : ev.enemyAfter;
        if (ev.killedB) snap.raiderHold[ev.col] = 0;
      } else {
        e = L[ev.col] && L[ev.col][ROWS - 1];
        if (e) { e.n = ev.enemyAfter; if (ev.killedB) L[ev.col][ROWS - 1] = null; }
      }
    } else if (ev.type === 'raiderHit') {
      snap.raiders[ev.col] = ev.killed ? 0 : ev.left;
      if (ev.killed) snap.raiderHold[ev.col] = 0;
    } else if (ev.type === 'raiderHeld') {
      snap.raiderHold[ev.col] = (snap.raiderHold[ev.col] || 0) + ev.turns;
      snap.raiderHoldBy[ev.col] = heldBy[ev.col] = ev.by;
    } else if (ev.type === 'gateHit') {
      if (L[ev.col]) L[ev.col][0] = null;
      if (snap.gateHp !== null && snap.gateHp !== undefined) snap.gateHp = Math.max(0, snap.gateHp - ev.dmg);
    } else if (ev.type === 'hit') {
      t = layerOf(snap, ev.air)[ev.col] && layerOf(snap, ev.air)[ev.col][ev.row];
      if (t) t.n -= ev.dmg;
    } else if (ev.type === 'clash') {
      if (!L[ev.col]) return;
      t = L[ev.col][ev.rowA];
      e = L[ev.col][ev.rowB];
      applyHeroFalls(t, ev.fallen);
      setSquad(t, ev.squadAfter);
      if (e) e.n = ev.enemyAfter;
      if (ev.killedA) L[ev.col][ev.rowA] = null;
      if (ev.killedB) L[ev.col][ev.rowB] = null;
    } else if (ev.type === 'volley' || ev.type === 'passThrough') {
      t = L[ev.col] && L[ev.col][ev.rowB];
      applyHeroFalls(t, ev.fallen);
      setSquad(t, ev.squadAfter);
      if (ev.killed && L[ev.col]) L[ev.col][ev.rowB] = null;
    } else if (ev.type === 'charge') {
      (ev.hits || []).forEach(function (h) {
        e = L[ev.col] && L[ev.col][h.row];
        if (!e) return;
        if (h.killed) L[ev.col][h.row] = null;
        else { e.n -= h.dmg; e.stun = true; }
      });
    } else if (ev.type === 'mud' && typeof ev.patch === 'number') {
      if (snap.mud[ev.col]) snap.mud[ev.col][ev.patch] = ev.count;
    } else if (ev.type === 'mudCatch') {
      if (snap.mud[ev.col]) snap.mud[ev.col][ev.row] = ev.left;
      e = L[ev.col] && L[ev.col][ev.row];
      if (e) { e.stun = ev.turns > 0 ? ev.turns : true; e.mud = Math.max(1, ev.turns || 1); }
    } else if (ev.type === 'mud') {
      e = typeof ev.row === 'number' && L[ev.col] && L[ev.col][ev.row];
      if (e) { e.stun = ev.turns > 0 ? ev.turns : true; e.mud = Math.max(1, ev.turns || 1); }
    } else if (ev.type === 'unstun') {
      e = layerOf(snap, ev.air)[ev.col] && layerOf(snap, ev.air)[ev.col][ev.row];
      if (e) { e.stun = false; e.mud = 0; }
    } else if (ev.type === 'graveRise') {
      if (L[ev.col] && ev.row >= 0 && !L[ev.col][ev.row]) L[ev.col][ev.row] = { side: 'enemy', kind: 'grunt', n: ev.n, max: ev.n, stun: false, rest: false };
    } else if (ev.type === 'bossDriven') {
      if (L[ev.col] && ev.to !== ev.from) { L[ev.col][ev.to] = L[ev.col][ev.from]; L[ev.col][ev.from] = null; }
    } else if (ev.type === 'laneShift') {
      if (L[ev.from.col] && L[ev.to.col]) { L[ev.to.col][ev.to.row] = L[ev.from.col][ev.from.row]; L[ev.from.col][ev.from.row] = null; }
    } else if (ev.type === 'spawn') {
      for (i = 0; i < snap.telegraphs.length; i++) {
        if (snap.telegraphs[i].col === ev.col) {
          t = snap.telegraphs.splice(i, 1)[0];
          lay = layerOf(snap, ev.air);
          if (lay[ev.col]) lay[ev.col][0] = { side: 'enemy', kind: t.kind, n: t.n, max: t.n, stun: false, rest: false, air: !!ev.air, curse: t.curse };
          if (t.kind === 'greatshaman') [1, 2].forEach(function (gr) { if (!L[ev.col][gr]) L[ev.col][gr] = { side: 'enemy', kind: 'grunt', n: (S.cfg && S.cfg.enemyBase) || 3, max: (S.cfg && S.cfg.enemyBase) || 3, stun: false, rest: false }; });
          break;
        }
      }
    }
  }
  C.replay = replay;

  /* ---------- beat builder ---------- */
  var curGridPre = null;
  var curRiderKit = {};
  var THROW = 430;

  /* weapons taken by a squad waiting at the entrance: each kind's icon flies from the loose-weapon spot onto the squad */
  function armFlight(ev) {
    var out = [], j = 0, x = ev.col * CW, y = S.ENT_Y;
    ['H', 'S', 'L', 'B'].forEach(function (k) {
      var kind;
      if (!(ev[k] > 0)) return;
      kind = { H: 'shield', S: 'sword', L: 'spear', B: 'bow' }[k];
      out.push({ kind: 'bit', t0: 40 + j * 70, dur: T.armAt - 40, x0: x + 38, y0: y + 8, x1: x + 15, y1: y + 18, size: 16, what: 'img', name: 'icons/' + LF.art.iconName(LF.art.tileName(kind, window.RUN)), arc: 12, spin: 0 });
      out.push({ kind: 'ring', t0: T.armAt - 20 + j * 40, dur: 300, x: x + 15, y: y + 20, r: 22, colour: '#fff7dc' });
      j++;
    });
    return out;
  }

  function Builder(snap, moveOnly) {
    this.before = cloneSnap(snap);
    this.cur = snap;
    this.moveOnly = moveOnly;
    this.hide = {}; this.hideEnt = {}; this.hideTel = {}; this.hideBase = {}; this.hideRaider = {}; this.moved = {};
    this.tracks = {}; this.acts = []; this.overs = []; this.fx = []; this.marks = []; this.pend = []; this.weedHits = [];
    this.baseTl = {}; this.raiderTl = {}; this.mudAdj = {};
    this.end = 0; this.shooters = {}; this.skip = {}; this.hudT = null;
  }
  Builder.prototype.lag = function (col) { return col * (this.moveOnly ? 18 : 45); };
  Builder.prototype.endAt = function (t) { if (t > this.end) this.end = t; };
  Builder.prototype.track = function (col, row, air) {
    var key = keyOf(col, row, air);
    if (!this.tracks[key]) this.tracks[key] = S.newTrack(layerOf(this.before, air)[col][row] || layerOf(this.cur, air)[col][row]);
    return this.tracks[key];
  };
  Builder.prototype.trackAt = function (col, row, air) { return this.moved[keyOf(col, row, air)] || this.track(col, row, air); };
  Builder.prototype.hideCell = function (col, row, air) { this.hide[keyOf(col, row, air)] = true; };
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
  /* effects that must show over the grid (they cross the board): flagged top */
  Builder.prototype.topFx = function (f) { f.top = true; this.addFx(f); };
  Builder.prototype.mark = function (kind, t0, dur, extra) {
    this.marks.push({ kind: kind, t0: t0, dur: dur, v: extra });
    if ((kind === 'gate' || kind === 'yard') && (this.hudT === null || t0 < this.hudT)) this.hudT = t0 + dur * 0.4;
    this.endAt(t0 + dur);
  };

  /* the base square's stakes and rocks over time: one drawing for the whole beat, switched at the given times */
  Builder.prototype.baseTimeline = function (col) {
    var tl = this.baseTl[col], b, steps;
    if (tl) return tl;
    b = this.before.base[col] || { stakes: 0, rocks: 0 };
    steps = [{ t0: -1, stakes: b.stakes, rocks: b.rocks, pop: 0 }];
    tl = this.baseTl[col] = { steps: steps };
    this.hideBase[col] = true;
    function now(ms) {
      var cur = steps[0], i;
      for (i = 0; i < steps.length; i++) if (ms >= steps[i].t0) cur = steps[i];
      return cur;
    }
    this.acts.push(function (list, ms) {
      var cur = now(ms), k = cur.pop ? S.clamp((ms - cur.t0) / cur.pop, 0, 1) : 1;
      list.push({ y: -1000, fn: function (ctx) { S.drawBase(ctx, col, cur.stakes, cur.rocks, { k: k }); } });
    });

    return tl;
  };
  Builder.prototype.baseSet = function (col, t0, stakes, rocks, pop) {
    var tl = this.baseTimeline(col);
    tl.steps.push({ t0: t0, stakes: stakes, rocks: rocks, pop: pop || 0 });
    tl.steps.sort(function (a, b) { return a.t0 - b.t0; });
  };
  Builder.prototype.baseNow = function (col) {
    var steps = this.baseTimeline(col).steps;
    return steps[steps.length - 1];
  };

  /* the raider on the base square over time (n at a time; 0 fades it out) */
  Builder.prototype.raiderTimeline = function (col) {
    var tl = this.raiderTl[col], n0, steps;
    if (tl) return tl;
    n0 = this.before.raiders[col] || 0;
    steps = [{ t0: -1, n: n0, hold: this.before.raiderHold[col] || 0, by: this.before.raiderHoldBy[col] }];
    tl = this.raiderTl[col] = { steps: steps };
    this.hideRaider[col] = true;
    this.overs.push(function (ctx, ms, now) {
      var cur = steps[0], prev = steps[0], i, a = 1;
      for (i = 0; i < steps.length; i++) if (ms >= steps[i].t0) { prev = cur; cur = steps[i]; }
      if (cur.n <= 0) {
        a = 1 - S.clamp((ms - cur.t0) / 300, 0, 1);
        if (a > 0 && prev.n > 0) S.drawRaider(ctx, col, prev.n, now, { alpha: a });
      } else S.drawRaider(ctx, col, cur.n, now, { alpha: a, hold: cur.hold, by: cur.by });
    });
    return tl;
  };
  /* a change at t0 to the raider's strength (n) and/or the turns it is held (hold, with what holds it); the other value carries over */
  Builder.prototype.raiderSet = function (col, t0, n, hold, by) {
    var tl = this.raiderTimeline(col), last = tl.steps[0], i;
    for (i = 0; i < tl.steps.length; i++) if (tl.steps[i].t0 <= t0) last = tl.steps[i];
    tl.steps.push({ t0: t0, n: n === undefined ? last.n : n, hold: n === 0 ? 0 : (hold === undefined ? last.hold : hold), by: by || last.by });
    tl.steps.sort(function (a, b) { return a.t0 - b.t0; });
  };
  Builder.prototype.raiderNow = function (col) {
    var steps = this.raiderTimeline(col).steps;
    return steps[steps.length - 1];
  };

  /* the hero's hit points and film row follow the same beats as the soldiers' casualties */
  function heroTrack(tr, hs, t0) {
    if (hs.g <= 0) return;
    tr.sheet.push({ mode: 'attack', t0: t0, dur: 600 });
    tr.hp.push({ t0: t0 + 250, G: hs.gA, N: hs.cA });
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

  function clone(B, col, row, air) {
    var u = layerOf(B.cur, air)[col] && layerOf(B.cur, air)[col][row];
    return u ? Object.assign({}, u, air ? { air: true } : null) : null;
  }

  /* a group that walks between two points; the cell it left is hidden from the still picture */
  function mover(B, obj, col, p) {
    var t0 = p.t0, dur = p.dur, air = !!obj.air;
    if (!p.track && obj.side === 'enemy') p.track = S.newTrack(obj);
    if (p.track && p.toRow !== undefined) B.moved[keyOf(col, p.toRow, air)] = p.track;
    B.endAt(t0 + dur);
    B.acts.push(function (list, ms, now) {
      var k = S.ease((ms - t0) / dur), y = S.lerp(p.yA, p.yB, k), o = {
        moving: ms >= t0 && k < 1, s: S.lerp(p.s0 || 1, p.s1 || 1, k), dx: S.lerp(p.dx0 || 0, p.dx1 || 0, k),
        alpha: S.lerp(p.a0 === undefined ? 1 : p.a0, p.a1 === undefined ? 1 : p.a1, p.fadeLate ? S.clamp((k - 0.4) / 0.6, 0, 1) : k),
        track: p.track, ms: ms
      };
      list.push({ y: y + LH + (air ? 400 : 0), fn: function (ctx) { S.drawGroup(ctx, obj, col * CW, y, o, now); } });
    });
  }

  /* ---------- counters: the right kit lands hard, the wrong kit clinks ---------- */
  function weaponIcon(answer) {
    var cfg = S.cfg || {};
    if (answer === 'spear') return 'icons/spear';
    if (answer === 'sword') return 'icons/' + LF.art.iconName(cfg.melee || 'sword');
    if (answer === 'ranged') return 'icons/' + LF.art.iconName(cfg.ranged || 'bow');
    if (answer === 'shield') return 'icons/shield';
    if (answer === 'hero') return 'icons/hero-helmet';
    if (answer === 'horse') return 'icons/horse';
    return 'icons/soldier';
  }
  function answerOf(kind) { return LF.COUNTERS[kind] ? LF.COUNTERS[kind].answer : 'anything'; }

  /* a bigger impact, a short freeze frame, a small icon of the weapon that answered */
  function counterHit(B, t, x, y, answer) {
    B.piece('pow', t, 440, x, y, 44);
    B.piece('spark', t + 20, 300, x - 12, y - 4, 32);
    B.piece('spark', t + 50, 300, x + 12, y + 6, 28);
    B.addFx({ kind: 'ring', t0: t, dur: 440, x: x, y: y + 8, r: 36, colour: '#ffe27a' });
    B.addFx({ kind: 'icon', name: weaponIcon(answer), t0: t + 40, dur: 850, x: x + 17, y: y - 6, size: 22 });
    B.mark('freeze', t, T.freeze);
    B.mark('shake', t, 280, 3.2);
  }
  /* the wrong kit: a dull grey clink and nothing more */
  function clink(B, t, x, y) {
    B.piece('spark', t, 170, x, y, 13);
    B.float('clink', t + 30, x, y - 4, '#b9b3a6', 10);
  }

  var ACTS = C.ACTS = {};

  /* a figure reaches a lane cell: any weed standing there is trodden (the view layer plays its death) */
  function weedPass(B, col, row, t0) { B.weedHits.push({ col: col, row: row, t0: t0 }); }

  ACTS.step = function (B, ev) {
    var obj = clone(B, ev.col, ev.from), dist = ev.to - ev.from, t0 = B.lag(ev.col), fast = obj && obj.kind === 'runner' && dist > 1, x = cx(ev.col), wr;
    if (!obj) return;
    for (wr = Math.min(ev.from, ev.to); wr <= Math.max(ev.from, ev.to); wr++) if (wr !== ev.from) weedPass(B, ev.col, wr, t0 + 90 * Math.abs(wr - ev.from) / Math.max(1, Math.abs(dist)));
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
    var t0, x;
    if (ev.knock && B.skip['knock' + ev.col + ',' + ev.from]) return;
    ACTS.step(B, ev);
    if (ev.push) {
      t0 = B.lag(ev.col) + 40; x = cx(ev.col);
      B.piece('dust', t0, 320, x - 8, S.rowY(ev.from) + LH - 4, 18);
      B.piece('dust', t0 + 30, 320, x + 8, S.rowY(ev.from) + LH - 4, 18);
      B.endAt(t0 + 420);
    }
  };

  /* a flyer moves a cell on its own layer above the lane; passing over a squad throws a shadow across it */
  ACTS.airStep = function (B, ev) {
    var obj = clone(B, ev.col, ev.from, true), t0 = B.lag(ev.col), x = cx(ev.col);
    if (!obj) return;
    B.hideCell(ev.col, ev.from, true);
    mover(B, obj, ev.col, { t0: t0, dur: 200, yA: S.rowY(ev.from), yB: S.rowY(ev.to), toRow: ev.to });
    [-8, 0, 8].forEach(function (lx, i) {
      B.addFx({ kind: 'streak', t0: t0 + 30 + i * 25, dur: 170, x: x + lx, y: S.rowY(ev.from) - 6, dx: 0, dy: 12 });
    });
    if (ev.over) {
      B.addFx({ kind: 'flash', t0: t0 + 60, dur: 260, x: ev.col * CW + 8, y: S.rowY(ev.to), w: CW - 16, h: LH, rgb: '20,10,0' });
      B.float('over!', t0 + 80, x, S.rowY(ev.to) + 4, '#ffb0a0', 10);
    }
  };

  ACTS.enter = function (B, ev) {
    var ent = B.cur.entrance[ev.col], obj = ent && cloneObj(ent.body);
    if (!obj) return;
    B.hideEnt[ev.col] = true;
    weedPass(B, ev.col, LF.ROWS - 1, B.lag(ev.col) + 120);
    mover(B, obj, ev.col, { t0: B.lag(ev.col), dur: 180, yA: S.ENT_Y + 4, yB: S.rowY(LF.ROWS - 1), s0: 0.5, s1: 1, dx0: -15, dx1: 0, toRow: LF.ROWS - 1 });
  };

  ACTS.spawn = function (B, ev) {
    var tel = B.cur.telegraphs.filter(function (t) { return t.col === ev.col; })[0], obj;
    if (!tel) return;
    obj = { side: 'enemy', kind: tel.kind, n: tel.n, max: tel.n, stun: false, rest: false, air: !!ev.air };
    if (tel.throws) obj.throws = tel.throws;
    if (tel.curse) obj.curse = tel.curse;
    B.hideTel[ev.col] = true;
    weedPass(B, ev.col, 0, B.lag(ev.col) + 120);
    mover(B, obj, ev.col, { t0: B.lag(ev.col), dur: 180, yA: S.rowY(-1) + 2, yB: S.rowY(0), s0: 0.8, s1: 1, a0: 0.4, a1: 1, toRow: 0 });
  };

  ACTS.leave = function (B, ev) {
    var obj = clone(B, ev.col, ev.row);
    if (!obj) return;
    B.hideCell(ev.col, ev.row);
    mover(B, obj, ev.col, { t0: B.lag(ev.col), dur: 220, yA: S.rowY(ev.row), yB: S.rowY(-1), a1: 0, fadeLate: true });
  };

  /* a group (or a flyer) gets past the base: it drops onto the base square and becomes a raider. The lane flashes red. */
  ACTS.breach = function (B, ev) {
    var air = !!ev.flyer, obj = clone(B, ev.col, ev.row, air), t0 = B.lag(ev.col), dur = 260, col = ev.col, old = B.before.raiders[col] || 0, x = cx(col), yTo = S.ENT_Y - 6, yFrom = S.rowY(ev.row);
    if (!obj) return;
    B.hideCell(col, ev.row, air);
    B.hideRaider[col] = true;
    B.endAt(t0 + dur + 200);
    B.overs.push(function (ctx, ms, now) {
      var k = S.ease((ms - t0) / dur), o;
      if (ms < t0 + dur) {
        if (old > 0) S.drawRaider(ctx, col, old, now, {});
        o = { moving: ms >= t0, track: null, ms: ms, alpha: 1 };
        S.drawGroup(ctx, Object.assign({}, obj, { air: false }), col * CW, S.lerp(yFrom, yTo, k), o, now);
      } else S.drawRaider(ctx, col, ev.raider, now, {});
    });
    B.addFx({ kind: 'flash', t0: t0 + 150, dur: 460, x: col * CW, y: 0, w: CW, h: S.ENT_Y + S.ENT_H, rgb: '226,48,48' });
    B.addFx({ kind: 'ring', t0: t0 + 200, dur: 420, x: x, y: S.ENT_Y + 14, r: 30, colour: '#e0553a' });
    B.piece('dust', t0 + 190, 380, x - 8, S.ENT_Y + 16, 20);
    B.piece('pow', t0 + 190, 360, x + 6, S.ENT_Y + 8, 28);
    B.float('BREACH', t0 + 170, x, S.ENT_Y - 14, '#ff8a7a', 12);
    B.mark('shake', t0 + 170, 260, 3);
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
    var tr = B.track(ev.col, ev.row, ev.air), obj = layerOf(B.before, ev.air)[ev.col][ev.row] || tr.obj;
    if (tr.killed || !obj) return;
    tr.killed = true;
    if ((obj.G || 0) > 0) {
      casualties(tr, heroSplit(obj, 0, 1e9).nb, 0, 0, { gap: 30 });
      tr.sheet.push({ mode: 'death', t0: 0, dur: 600 });
      tr.hp.push({ t0: 0, G: 0, N: 0 });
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

  /* the hero's arrival: a gold ghost of the hero drops onto the nearest enemy group and smashes it. The biggest moment in a battle. */
  function heroSmash(B, ev, tgt) {
    var col = ev.col, row = ev.row, air = !!ev.air, t0 = B.lag(col) + 20, land = t0 + 300, x = cx(col), y = S.rowY(row), tr = B.track(col, row, air), nAfter = tgt.n - ev.dmg, killed = nAfter <= 0;
    var ht = S.newTrack({ G: 1 }), side = col < 3 ? 1 : -1, gx = x, gy = y + LH - 3 + (air ? -18 : 0), obj = { G: 1 };
    ht.sheet.push({ mode: 'attack', t0: land, dur: 600 });
    B.acts.push(function (list, ms, now) {
      var u = S.clamp((ms - t0) / (land - t0), 0, 1), fade = ms > land + 380 ? 1 - S.clamp((ms - land - 380) / 260, 0, 1) : 1;
      if (ms < t0 || fade <= 0) return;
      list.push({ y: y + LH + 500, fn: function (ctx) {
        ctx.save();
        ctx.globalAlpha = 0.45 * u * fade;
        ctx.fillStyle = '#1c120a';
        ctx.beginPath();
        ctx.ellipse(gx, y + LH - 4, 10 + 22 * u, 3 + 6 * u, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        S.drawHeroFig(ctx, obj, gx, gy - 150 * (1 - S.easeOut(u) * S.easeOut(u)), 92, { alpha: fade * S.clamp(u * 3, 0, 1) }, now, ht, ms);
      } });
    });
    B.piece('pow', land, 520, x, y + 6, 64);
    B.piece('spark', land + 10, 340, x - 16, y + 12, 36);
    B.piece('spark', land + 40, 340, x + 16, y + 18, 32);
    B.piece('dust', land + 20, 520, x - 14, y + LH - 2, 32);
    B.piece('dust', land + 50, 520, x + 14, y + LH - 2, 28);
    B.addFx({ kind: 'ring', t0: land, dur: 520, x: x, y: y + LH - 6, r: 60, colour: '#f2b705' });
    B.addFx({ kind: 'ring', t0: land + 80, dur: 520, x: x, y: y + LH - 6, r: 44, colour: '#fff7dc' });
    B.addFx({ kind: 'flash', t0: land, dur: 420, x: col * CW, y: S.LANE_TOP - 4, w: CW, h: S.ENT_Y - S.LANE_TOP + 4, rgb: '255,226,120' });
    B.addFx({ kind: 'chips', t0: land, dur: 460, x: x, y: y + LH - 8, n: 9, size: 5, speed: 42, spread: 3.2, colour: '#f2b705', colour2: '#fff3c4' });
    B.float('-' + ev.dmg, land + 40, x, y + 2, '#ffe27a', 20);
    B.float('SMASH', land + 20, x, y - 10, '#fff3c4', 13);
    B.mark('shake', land, 520, 6);
    B.mark('freeze', land, 150);
    tr.plays.push({ t0: land, anim: 'flinch', gap: 20 });
    tr.nums.push({ t0: land, n: Math.max(0, nAfter) });
    if (killed) {
      tr.killed = true;
      casualties(tr, tgt.n, 0, land, { gap: 25, anim: 'knock', dx: side * 30 });
    } else casualties(tr, tgt.n, nAfter, land, { gap: 25, anim: 'knock', dx: side * 30 });
    B.endAt(land + 760);
  }

  ACTS.hit = function (B, ev) {
    if (ev.side && ev.side !== 'enemy') return;
    var air = !!ev.air, tgt = clone(B, ev.col, ev.row, air), sh, t, held, release, tA, key, trS, trT, figs, i, n = 0, pos, nAfter, name, tx, ty, ans, kind;
    if (!tgt) return;
    if (ev.fromRow >= ROWS) { heroSmash(B, ev, tgt); return; }
    sh = findShooter(B, ev);
    t = B.lag(sh ? sh.col : ev.col);
    held = LF.art.heldFor('B', S.cfg);
    release = RELEASE[held] || 265;
    tA = t + release + 200;
    ty = S.rowY(ev.row) + LH * 0.55 + (air ? -16 : 0);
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
        B.proj(name, t + release + 50 * i, 200, sh.col * CW + pos.x, S.rowY(ev.fromRow) + pos.y - 15, tx, ty, name === 'arrow' ? 16 : 11, name === 'arrow' ? 0 : 10);
        n++;
      }
    }
    trT = B.track(ev.col, ev.row, air);
    nAfter = tgt.n - ev.dmg;
    trT.plays.push({ t0: tA, anim: 'flinch', gap: 20 });
    trT.nums.push({ t0: tA, n: Math.max(0, nAfter) });
    if (nAfter <= 0) {
      trT.killed = true;
      casualties(trT, tgt.n, 0, tA, { gap: 35 });
    } else casualties(trT, tgt.n, nAfter, tA + 30, { gap: 40 });
    kind = tgt.kind;
    ans = answerOf(kind);
    if (air && ans === 'ranged') counterHit(B, tA, cx(ev.col), ty, 'ranged');
    else {
      B.piece('spark', tA, 220, cx(ev.col), ty, 20);
      if (kind === 'shieldgob') clink(B, tA + 20, cx(ev.col) + 10, ty + 8);
    }
    B.float(ev.dmg > 0 ? '-' + ev.dmg : '0', tA, cx(ev.col), S.rowY(ev.row) + 6 + (air ? -16 : 0), '#ffe9a8', air && ans === 'ranged' ? 16 : 13);
    B.endAt(tA + 400);
  };

  /* every soldier strikes each round: the damage shows as one float per round of the squad's whole strike, the last one the remainder,
     so the floats add up to what the enemy lost */
  function strikeFloats(B, ev, t, x, y) {
    var left = ev.amount, k = 0, chunk;
    while (left > 0 && k < 3) {
      chunk = k === 2 || left <= ev.strike || !(ev.strike > 0) ? left : ev.strike;
      B.float('-' + chunk, t + k * 120, x + (k % 2 ? 9 : -9), y - k * 4, '#ffe9a8', 13);
      left -= chunk;
      k++;
    }
  }

  /* two squads meet: spear first strike, then a quick stagger of blows from both sides, sparks, the fallen tip over */
  ACTS.clash = function (B, ev, i, evs) {
    var sq = clone(B, ev.col, ev.rowA), en = clone(B, ev.col, ev.rowB), t = B.lag(ev.col), cs = t, tc, trA, trB, ds = 0, deadE, deadA, next;
    var figsA, mid, x, shields, hs, ans, bounced;
    if (!sq || !en) return;
    trA = B.track(ev.col, ev.rowA);
    trB = B.track(ev.col, ev.rowB);
    figsA = S.figList(sq);
    mid = S.rowY(ev.rowA);
    x = cx(ev.col);
    ans = answerOf(en.kind);
    bounced = !!ev.shielded && ev.amount === 0 && !(ev.spearDealt > 0);
    if (ev.spearDealt > 0) {
      tc = t + 190;
      trA.plays.push({ t0: t, anim: 'thrust', who: function (j, f) { return f.slot === 'L'; }, gap: 30, lunge: { dy: -9, dur: 300 } });
      trB.plays.push({ t0: tc, anim: 'flinch', gap: 20 });
      B.piece('spark', tc, 220, x + 4, mid - 6, 22);
      B.float('-' + ev.spearDealt, tc, x + 12, mid - 4, '#cfe4ff', 13);
      ds = casualties(trB, en.n, en.n - ev.spearDealt, tc + 20, { gap: 30 });
      if (ans === 'spear') counterHit(B, tc, x, mid - 2, 'spear');
      cs = t + 260;
    }
    if (!(ev.killedB && ev.amount === 0 && ev.fallen === 0 && ev.soaked === 0)) {
      trA.plays.push({ t0: cs, anim: 'strike', who: function (j, f) { return f.slot !== 'B' && f.slot !== 'L'; }, gap: 45, lunge: { dy: -10, dur: 280 } });
      trA.plays.push({ t0: cs, anim: 'bash', who: function (j, f) { return f.slot === 'B'; }, gap: 45, lunge: { dy: -10, dur: 280 } });
      if (ev.spearDealt <= 0) trA.plays.push({ t0: cs, anim: 'strike', who: function (j, f) { return f.slot === 'L'; }, gap: 45, lunge: { dy: -10, dur: 280 } });
      trB.plays.push({ t0: cs + 70, anim: 'strike', who: function (j, f) { return f.held !== 'gbow'; }, gap: 50, lunge: { dy: 7, dur: 260 } });
      trB.plays.push({ t0: cs + 70, anim: 'bash', who: function (j, f) { return f.held === 'gbow'; }, gap: 50, lunge: { dy: 7, dur: 260 } });
      if (!bounced) {
        B.piece('spark', cs + 110, 200, x - 14, mid - 2, 20);
        B.piece('spark', cs + 190, 200, x + 10, mid - 4, 18);
        B.piece('pow', cs + 150, 340, x, mid - 14, 24);
        B.piece('spark', cs + 270, 200, x - 2, mid - 6, 16);
        B.addFx({ kind: 'slash', t0: cs + 40, dur: 170, x: x - 8, y: mid + 6, r: 10 });
        B.addFx({ kind: 'slash', t0: cs + 120, dur: 170, x: x + 10, y: mid - 8, r: 10 });
      }
    }
    if (bounced) {
      clink(B, cs + 110, x + 8, S.rowY(ev.rowB) + LH * 0.55);
      clink(B, cs + 260, x - 6, S.rowY(ev.rowB) + LH * 0.4 + 14);
    } else if (ans === 'sword') {
      if (sq.S > 0 && ev.amount > 0) counterHit(B, cs + 150, x, mid - 6, 'sword');
      else if (!(sq.S > 0)) clink(B, cs + 150, x + 8, mid - 8);
    } else if (ans === 'hero' && (sq.G || 0) > 0) counterHit(B, cs + 150, x, mid - 6, 'hero');
    if (ev.soaked > 0) {
      shields = 0;
      figsA.forEach(function (f) { if ((f.slot === 'H' || f.shield)) shields++; });
      trA.plays.push({ t0: cs + 60, anim: 'brace', who: function (j, f) { return (f.slot === 'H' || f.shield); }, gap: 25, keep: true });
      trA.plays.push({ t0: cs + 460, anim: 'idle', who: function (j, f) { return (f.slot === 'H' || f.shield); } });
      B.piece('spark', cs + 100, 220, x - 6, mid + 6, 20);
      B.addFx({ kind: 'icon', name: 'icons/shield', t0: cs + 120, dur: 600, x: x + 14, y: mid + 14, size: 16 });
      if (!evs.some(function (e2) { return e2.type === 'combo' && e2.col === ev.col && e2.row === ev.rowA; })) B.float('+' + ev.soaked, cs + 160, x - 14, mid + 22, '#9fe8e0', 12);
    }
    hs = heroSplit(sq, ev.squadAfter.n, ev.fallen);
    deadA = casualties(trA, hs.nb, hs.na, cs + 250, { gap: 45 });
    heroTrack(trA, hs, cs);
    deadE = 0;
    trB.nums.push({ t0: cs + 230, n: Math.max(0, ev.enemyAfter) });
    deadE = casualties(trB, en.n - ev.spearDealt, ev.enemyAfter, cs + 230, { gap: 45 });
    if (ev.killedA) trA.killed = true;
    if (ev.killedB) trB.killed = true;
    if (ev.fallen > 0) B.float('-' + ev.fallen, cs + 250, x, S.rowY(ev.rowA) + 8, '#ff9a8a', 13);
    if (ev.amount > 0) strikeFloats(B, ev, cs + 190, x, S.rowY(ev.rowB) + 8);
    next = evs[i + 1];
    if (next && next.type === 'enemyStep' && next.knock && next.col === ev.col && next.from === ev.rowB) {
      B.skip['knock' + ev.col + ',' + ev.rowB] = true;
      trB.shifts.push({ t0: cs + 430, dur: 160, dy: -LH });
      B.endAt(cs + 600);
    }
    B.endAt(cs + 640);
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
      if ((sq.H || 0) > 0 && answerOf('archer') === 'shield') counterHit(B, tA, x, S.rowY(ev.rowB) + LH * 0.4, 'shield');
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

  /* a hound without a spear in its way runs through the squad: hits it on the way and carries on */
  /* the cell's group takes a thrown or shot hit at tA: it flinches, its count drops, the damage floats; its hit and kill events (the next
     one or two in the list) are staged here, so they are skipped when the list reaches them */
  function landHit(B, col, row, dmg, tA, i, evs) {
    var tgt = clone(B, col, row), nx = evs[i + 1], nk = evs[i + 2], tr, nAfter;
    if (!tgt) return;
    if (nx && nx.type === 'hit' && nx.col === col && nx.row === row) B.skip['done' + (i + 1)] = true;
    if (nk && nk.type === 'kill' && nk.col === col && nk.row === row) B.skip['done' + (i + 2)] = true;
    tr = B.track(col, row);
    nAfter = tgt.n - dmg;
    tr.plays.push({ t0: tA, anim: 'flinch', gap: 20 });
    tr.nums.push({ t0: tA, n: Math.max(0, nAfter) });
    if (nAfter <= 0) {
      tr.killed = true;
      casualties(tr, tgt.n, 0, tA, { gap: 35 });
    } else casualties(tr, tgt.n, nAfter, tA + 30, { gap: 40 });
    B.piece('spark', tA, 220, cx(col), S.rowY(row) + LH * 0.55, 20);
    B.float(dmg > 0 ? '-' + dmg : '0', tA, cx(col), S.rowY(row) + 6, '#ffe9a8', 13);
    B.endAt(tA + 400);
  }

  /* a rider with a bow shoots the enemy level with him in each neighbouring lane as he passes; its hit and kill are staged here */
  ACTS.mountedShot = function (B, ev, i, evs) {
    var t0 = B.chargeLag[ev.from] || 0, tF = t0 + 520 * (ROWS - ev.row + 0.3) / (ROWS + 0.5), y = S.rowY(ev.row) + LH * 0.55;
    if (!clone(B, ev.col, ev.row)) return;
    B.proj('arrow', tF, 190, cx(ev.from) + (ev.col > ev.from ? 8 : -8), y - 6, cx(ev.col) + (ev.col > ev.from ? -10 : 10), y, 16, 0);
    landHit(B, ev.col, ev.row, ev.dmg, tF + 190, i, evs);
  };

  ACTS.passThrough = function (B, ev) {
    var hd = clone(B, ev.col, ev.rowA), sq = clone(B, ev.col, ev.rowB), t = B.lag(ev.col) + 30, x = cx(ev.col), trS, hs, tH = t + 150, y = S.rowY(ev.rowB);
    if (!hd || !sq) return;
    trS = B.track(ev.col, ev.rowB);
    trS.plays.push({ t0: tH, anim: 'flinch', gap: 20 });
    [-12, -4, 4, 12].forEach(function (lx, j) {
      B.addFx({ kind: 'streak', t0: t + j * 25, dur: 200, x: x + lx, y: S.rowY(ev.rowA) + 4, dx: 0, dy: 2 * LH - 10 });
    });
    B.piece('spark', tH, 220, x, y + LH * 0.5, 22);
    B.piece('dust', tH + 30, 360, x + 6, y + LH - 4, 20);
    B.float('through!', t + 20, x, y - 6, '#ffb0a0', 11);
    if (ev.soaked > 0) {
      trS.plays.push({ t0: tH - 40, anim: 'brace', who: function (j, f) { return (f.slot === 'H' || f.shield); }, gap: 20, keep: true });
      trS.plays.push({ t0: tH + 380, anim: 'idle', who: function (j, f) { return (f.slot === 'H' || f.shield); } });
      B.addFx({ kind: 'icon', name: 'icons/shield', t0: tH, dur: 600, x: x + 14, y: y + 14, size: 16 });
      B.float('+' + ev.soaked, tH + 40, x - 14, y + 22, '#9fe8e0', 12);
    }
    if (ev.fallen > 0) {
      hs = heroSplit(sq, ev.squadAfter.n, ev.fallen);
      casualties(trS, hs.nb, hs.na, tH + 40, { gap: 40 });
      heroTrack(trS, hs, tH - 200);
      B.float('-' + ev.fallen, tH + 60, x, y + 8, '#ff9a8a', 13);
    }
    trS.nums.push({ t0: tH + 40, n: Math.max(0, ev.squadAfter.n) });
    if (ev.killed) trS.killed = true;
    B.endAt(tH + 480);
  };

  /* a horse charge: the rider streaks the whole lane, enemies are knocked aside */
  ACTS.charge = function (B, ev) {
    var t0 = B.chargeLag[ev.col] || 0, dur = 520, col = ev.col, hits = ev.hits || [], x = cx(col), side = 1, i;
    var kit = ev.rider ? curRiderKit[col] : null, kitIcons = [];
    if (kit) [['H', 'shield'], ['S', 'sword'], ['L', 'spear'], ['B', 'bow']].forEach(function (d) { if (kit[d[0]] > 0) kitIcons.push('icons/' + LF.art.iconName(LF.art.tileName(d[1], window.RUN))); });
    B.chargeLag[col] = t0 + dur + 40;
    B.endAt(t0 + dur);
    hits.forEach(function (h, idx) {
      var u = (ROWS - h.row + 0.3) / (ROWS + 0.5), tH = t0 + dur * u, tgt = clone(B, col, h.row), tr, nAfter, ans;
      if (!tgt) return;
      tr = B.track(col, h.row);
      side = idx % 2 ? 1 : -1;
      nAfter = tgt.n - h.dmg;
      ans = answerOf(tgt.kind);
      if (h.killed) {
        tr.killed = true;
        casualties(tr, tgt.n, 0, tH, { gap: 25, anim: 'knock', dx: side * 26 });
      } else {
        tr.plays.push({ t0: tH, anim: 'flinch', gap: 20 });
        tr.nums.push({ t0: tH, n: Math.max(0, nAfter) });
        casualties(tr, tgt.n, nAfter, tH, { gap: 25, anim: 'knock', dx: side * 26 });
      }
      B.piece('spark', tH, 200, x, S.rowY(h.row) + LH * 0.5, 22);
      B.piece('dust', tH + 40, 420, x + side * 8, S.rowY(h.row) + LH - 4, 22);
      if (idx === 0) B.piece('pow', tH, 340, x + 6, S.rowY(h.row) + 8, 26);
      if (tgt.kind === 'archer' && h.dmg > 0) counterHit(B, tH, x, S.rowY(h.row) + LH * 0.45, 'horse');
      else if (tgt.kind === 'shieldgob' && h.dmg > 0 && !ev.lance) clink(B, tH + 20, x + 10, S.rowY(h.row) + LH * 0.4);
      if (ev.rider && h.dmg > 0) B.float('-' + h.dmg, tH + 40, x, S.rowY(h.row) + 6, '#ffe9a8', 13);
      B.endAt(tH + 460);
    });
    for (i = ROWS - 1; i >= 0; i--) weedPass(B, ev.col, i, t0 + dur * (ROWS - i + 0.3) / (ROWS + 0.5));
    [-9, -3, 4, 10].forEach(function (lx, i) {
      B.addFx({ kind: 'streak', t0: t0 + 40 + i * 80, dur: 200, x: x + lx, y: S.rowY(ROWS - 1) + LH, dx: 0, dy: 16, colour: ev.lance ? S.COMBO.lance.colour : undefined, width: ev.lance ? 2.6 : undefined });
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
          S.drawRider(ctx, x, fy + 7 * i, ms - i * 38);
        }
        ctx.globalAlpha = 1;
        S.drawRider(ctx, x, fy, ms);
        if (ev.lance) LF.art.draw(ctx, 'icons/spear', x - 13, fy - 52, 24, 24, S.COMBO.lance.colour);
        S.text(ctx, String(n), x + 20, fy - 8, 12, '#fff7dc');
        if (kitIcons.length) {
          S.plate(ctx, x - 29, fy - 36, 13, 4 + kitIcons.length * 10, 0.85);
          kitIcons.forEach(function (ic, j) { LF.art.draw(ctx, ic, x - 27, fy - 34 + j * 10, 9, 9, '#fff7dc'); });
        }
      } });
    });
  };

  /* a shield-bearer's shield breaks: shards fly, the shield spins off, the group is drawn broken from that moment on */
  ACTS.shieldBreak = function (B, ev) {
    var col = ev.col, tgt = clone(B, col, ev.row), x = cx(col), y = S.rowY(ev.row), t, side = col < 3 ? 1 : -1;
    if (!tgt) return;
    if (ev.by === 'lance') t = (B.chargeLag[col] || 0) + 520 * (ROWS - ev.row + 0.3) / (ROWS + 0.5);
    else t = B.lag(col) + (ev.by === 'spear' ? 190 : 150);
    B.track(col, ev.row).breakAt = t;
    B.addFx({ kind: 'chips', t0: t, dur: 480, x: x + 12, y: y + LH * 0.45, n: 9, size: 5, speed: 40, spread: 3.4, colour: '#8f98a3', colour2: '#d6dce3' });
    B.addFx({ kind: 'bit', t0: t, dur: 460, x0: x + 12, y0: y + 10, x1: x + 24 * side, y1: y + LH, size: 16, what: 'img', name: 'icons/shield', arc: 20, spin: 8 });
    B.addFx({ kind: 'ring', t0: t, dur: 420, x: x, y: y + LH * 0.5, r: 30, colour: '#d6dce3' });
    B.piece('pow', t, 360, x, y + LH * 0.4, 26);
    B.piece('spark', t + 20, 260, x - 10, y + LH * 0.3, 20);
    if (ev.by !== 'lance') B.float('Broken', t + 30, x, y - 12, '#ffb36a', 11);
    B.mark('shake', t, 200, 2.4);
    B.endAt(t + 520);
  };

  /* a combo fires: its name flashes at the cell; a combo that came from a cascade is bigger and stays longer */
  ACTS.combo = function (B, ev) {
    var def = S.COMBO[ev.id], col = ev.col, big = ev.via === 'cascade', x, y, t, dur = big ? 1250 : 850, k = big ? 1.5 : 1;
    if (!def || typeof ev.row !== 'number') return;
    x = S.clamp(cx(col), 40 + 20 * k, 320 - 20 * k);
    y = S.rowY(ev.row) + (ev.id === 'lance' ? -17 : (big ? 23 : 17));
    t = ev.id === 'lance' ? Math.max(0, (B.chargeLag[col] || 0) + 520 * (ROWS - ev.row + 0.3) / (ROWS + 0.5) - 80) : B.lag(col) + 10;
    B.addFx({ kind: 'text', t0: t, dur: dur, x: x, y: y, str: def.name, fill: def.colour, size: 11, k: k, rise: 3 });
    B.addFx({ kind: 'ring', t0: t, dur: big ? 620 : 420, x: cx(col), y: S.rowY(ev.row) + LH * 0.5, r: big ? 46 : 28, colour: def.colour });
    if (big) {
      B.addFx({ kind: 'ring', t0: t + 120, dur: 620, x: cx(col), y: S.rowY(ev.row) + LH * 0.5, r: 34, colour: '#fff7dc' });
      B.addFx({ kind: 'flash', t0: t, dur: 520, x: col * CW, y: S.rowY(ev.row), w: CW, h: LH, rgb: def.rgb });
      B.addFx({ kind: 'chips', t0: t + 40, dur: 560, x: cx(col), y: S.rowY(ev.row) + LH * 0.5, n: 8, size: 4, speed: 34, spread: 3.2, colour: def.colour, colour2: '#fff7dc' });
      B.piece('spark', t + 30, 300, cx(col) - 12, S.rowY(ev.row) + 6, 26);
      B.piece('spark', t + 70, 300, cx(col) + 12, S.rowY(ev.row) + 10, 24);
    }
    B.endAt(t + (big ? 1000 : 700));
  };

  /* a shield-bearer at the base shoulders through the stakes and rocks: they are shoved aside and neither is used up */
  ACTS.shoulder = function (B, ev) {
    var col = ev.col, x = cx(col), t = B.lag(col) + 30, y = S.ENT_Y;
    B.addFx({ kind: 'chips', t0: t + 40, dur: 420, x: x - 10, y: y + 6, n: 5, size: 4, speed: 20, spread: 3, colour: '#a85d1f', colour2: '#e9b26a' });
    B.addFx({ kind: 'chips', t0: t + 40, dur: 420, x: x + 10, y: y + 10, n: 5, size: 4, speed: 20, spread: 3, colour: '#a89b86', colour2: '#d7ccb6' });
    B.piece('dust', t + 30, 340, x - 10, y + 16, 20);
    B.piece('dust', t + 60, 340, x + 10, y + 16, 20);
    B.float('Shoulders', t + 20, x, y - 34, '#e8c9a0', 11);
    B.endAt(t + 520);
  };

  /* ---------- the base: stakes and rocks ---------- */

  /* a stick or rock match plants stakes or piles rocks on the lane's base square (the product already flew there) */
  ACTS.base = function (B, ev) {
    var col = ev.col, old = B.cur.base[col] || { stakes: 0, rocks: 0 }, t0 = B.lag(col) + 40, x = cx(col), gainS = ev.stakes - old.stakes, gainR = ev.rocks - old.rocks;
    B.baseSet(col, t0, ev.stakes, ev.rocks, 220);
    if (gainS > 0) {
      B.float('+' + gainS, t0 + 60, x - 14, S.ENT_Y - 24, '#ffe9a8', 11);
    }
    if (gainR > 0) {
      B.float('+' + gainR, t0 + 60, x + 14, S.ENT_Y + 2, '#e8e2d2', 11);
    }
    B.endAt(t0 + 340);
  };

  /* a small burst at each item that is used up (the last ones drawn; a compact pile bursts at its icon) */
  function splinter(B, col, kind, from, to, t, o) {
    var i, p;
    for (i = Math.max(to, from - 3); i < from; i++) {
      p = S.baseItemPos(col, kind, from, i);
      B.addFx({ kind: 'chips', t0: t, dur: 380, x: p.x, y: p.y, n: 5, size: 3, speed: 16, spread: 3, colour: o.colour, colour2: o.colour2 });
    }
  }

  /* a patch lying in a lane changes count at time t0 (the lane picture keeps the count of the beat's start until then) */
  function mudCount(B, col, row, t0, count) {
    var key = col + ',' + row;
    (B.mudAdj[key] = B.mudAdj[key] || []).push({ t0: t0, count: count });
  }

  /* a group bogged down in mud: a splat grows under it and stays while it is stuck (the lane picture keeps it until the unstun) */
  function bog(B, col, row, turns, t0) {
    var x = cx(col), y = S.rowY(row);
    B.addFx({ kind: 'chips', t0: t0, dur: 420, x: x, y: y + LH - 6, n: 8, size: 4, speed: 22, spread: 3, colour: '#6b4a2a', colour2: '#8a6238' });
    B.float(turns > 1 ? 'x' + turns : 'stuck', t0 + 80, x, y + 8, '#e8c9a0', 11);
    B.acts.push(function (list, ms) {
      if (ms < t0) return;
      list.push({ y: y + LH - 0.5, fn: function (ctx) { S.drawMudSplat(ctx, x, y + LH - 3, S.clamp((ms - t0) / 180, 0, 1)); } });
    });
    B.endAt(t0 + 460);
  }

  /* mud thrown from the staging area: onto a group in range it bogs it; with none in range it lands as a patch at the range limit */
  ACTS.mud = function (B, ev) {
    var col = ev.col, row = ev.row, t0, land;
    if (typeof col !== 'number') return;
    B.mudSeen = B.mudSeen || {};
    t0 = B.lag(col) + 30 + 140 * (B.mudSeen[col] || 0);
    B.mudSeen[col] = (B.mudSeen[col] || 0) + 1;
    if (typeof ev.patch === 'number') {
      land = t0 + THROW;
      B.topFx({ kind: 'bit', t0: t0, dur: THROW, x0: cx(col), y0: S.ENT_Y + 12, x1: cx(col), y1: S.rowY(ev.patch) + LH * 0.62, size: 18, what: 'img', name: 'tiles/mud-t1', arc: 30, spin: 5 });
      B.addFx({ kind: 'chips', t0: land, dur: 420, x: cx(col), y: S.rowY(ev.patch) + LH - 6, n: 7, size: 4, speed: 20, spread: 3, colour: '#6b4a2a', colour2: '#8a6238' });
      B.piece('dust', land, 320, cx(col), S.rowY(ev.patch) + LH - 4, 18);
      mudCount(B, col, ev.patch, land, ev.count);
      B.endAt(land + 460);
      return;
    }
    if (typeof row !== 'number') return;
    B.topFx({ kind: 'bit', t0: t0, dur: THROW, x0: cx(col), y0: S.ENT_Y + 12, x1: cx(col), y1: S.rowY(row) + LH * 0.55, size: 18, what: 'img', name: 'tiles/mud-t1', arc: 30, spin: 5 });
    bog(B, col, row, ev.turns, t0 + THROW - 40);
  };

  /* a group steps onto a patch: it sinks in and is stuck, and the patch is used up (it stays when more than one lay there) */
  ACTS.mudCatch = function (B, ev) {
    var t0 = B.lag(ev.col) + 190;
    bog(B, ev.col, ev.row, ev.turns, t0);
    mudCount(B, ev.col, ev.row, t0, ev.left);
  };

  /* scrap: a metal chip is thrown from the staging area, arcing up the lane no further than the throw range. It nicks the nearest group
     in range (the hit shows the damage number) or lands short and fades without a number. */
  ACTS.scrap = function (B, ev, i, evs) {
    var k = (B.scrapSeen = B.scrapSeen || {}, B.scrapSeen[ev.col] = (B.scrapSeen[ev.col] || 0) + 1, B.scrapSeen[ev.col] - 1), t0 = B.lag(ev.col) + 30 + 70 * k,
      x = cx(ev.col), x0 = x + [-7, 5, -2, 8, 0][k % 5], arc = 24 + 9 * (k % 3), spin = (k % 2 ? -9 : 9), y, side = ev.col < 3 ? 1 : -1;
    if (ev.miss) {
      y = S.rowY(ev.landed) + LH * 0.62;
      B.topFx({ kind: 'bit', t0: t0, dur: THROW, x0: x0, y0: S.ENT_Y + 12, x1: x, y1: y, size: 20, what: 'img', name: 'tiles/scrap-t1', arc: arc, spin: spin });
      B.addFx({ kind: 'bit', t0: t0 + THROW, dur: 420, x0: x, y0: y, x1: x + 14 * side, y1: y - 5, size: 16, what: 'img', name: 'tiles/scrap-t1', arc: 12, spin: 6 });
      B.piece('dust', t0 + THROW, 340, x, S.rowY(ev.landed) + LH - 5, 18);
      B.piece('dust', t0 + THROW + 130, 300, x + 9 * side, S.rowY(ev.landed) + LH - 5, 14);
      B.endAt(t0 + THROW + 500);
      return;
    }
    if (typeof ev.row !== 'number') return;
    /* row ROWS is the base square: the chip aims at the raider there, and the raiderHit event shows the damage */
    y = ev.row >= ROWS ? S.ENT_Y - 6 - LH * 0.5 : S.rowY(ev.row);
    B.topFx({ kind: 'bit', t0: t0, dur: THROW, x0: x0, y0: S.ENT_Y + 12, x1: x, y1: y + LH * 0.5, size: 20, what: 'img', name: 'tiles/scrap-t1', arc: arc, spin: spin });
    if (ev.shielded) {
      clink(B, t0 + THROW - 30, x + 6, y + LH * 0.5);
      B.addFx({ kind: 'bit', t0: t0 + THROW, dur: 360, x0: x, y0: y + LH * 0.5, x1: x + 22 * side, y1: y + LH, size: 14, what: 'img', name: 'tiles/scrap-t1', arc: 18, spin: 12 });
    }
    B.endAt(t0 + (ev.shielded ? THROW + 370 : THROW + 40));
    if (!ev.shielded && ev.dmg > 0 && ev.row < ROWS) landHit(B, ev.col, ev.row, ev.dmg, t0 + THROW, i, evs);
  };

  /* stakes fire as a group steps onto the base square: spikes jump up at it, it loses strength, the used stakes are gone */
  ACTS.stakes = function (B, ev) {
    var col = ev.col, row = ev.row, tgt = clone(B, col, row), t0 = B.lag(col) + 40, x = cx(col), y = S.rowY(row), tr, nAfter, now = B.baseNow(col);
    B.baseSet(col, t0 + 140, ev.stakes, now.rocks, 0);
    splinter(B, col, 'stakes', now.stakes, ev.stakes, t0 + 140, { colour: '#a85d1f', colour2: '#e9b26a' });
    B.addFx({ kind: 'spikes', t0: t0 + 60, dur: 520, x: x, y: y + LH * 0.62, n: Math.max(2, Math.min(6, ev.used)), h: 20 });
    B.piece('spark', t0 + 150, 220, x, y + LH * 0.45, 22);
    B.piece('pow', t0 + 170, 320, x + 6, y + 10, 24);
    B.float('-' + ev.dmg, t0 + 190, x, y + 4, '#ffe9a8', 14);
    B.float('-' + ev.used, t0 + 120, x - 14, S.ENT_Y - 14, '#e0b878', 9);
    if (tgt) {
      tr = B.track(col, row);
      nAfter = tgt.n - ev.dmg;
      tr.plays.push({ t0: t0 + 150, anim: 'flinch', gap: 20 });
      tr.nums.push({ t0: t0 + 150, n: Math.max(0, ev.nAfter) });
      if (ev.killed) {
        tr.killed = true;
        casualties(tr, tgt.n, 0, t0 + 160, { gap: 30 });
      } else casualties(tr, tgt.n, ev.nAfter, t0 + 170, { gap: 30 });
    }
    B.endAt(t0 + 640);
  };

  /* rocks hold a group on the base square for a turn; a fresh hold uses one rock, which crumbles */
  ACTS.rockHold = function (B, ev) {
    var col = ev.col, row = ev.row, tgt = clone(B, col, row), t0 = B.lag(col) + 40, x = cx(col), y = S.rowY(row), tr, now = B.baseNow(col), land = t0 + 300;
    if (!tgt) return;
    tr = B.track(col, row);
    tr.plays.push({ t0: land - 60, anim: 'strike', gap: 30, lunge: { dy: 5, dur: 260 } });
    if (ev.fresh) {
      B.baseSet(col, t0 + 40, now.stakes, ev.rocks, 0);
      splinter(B, col, 'rocks', now.rocks, ev.rocks, t0 + 60, { colour: '#a89b86', colour2: '#d7ccb6' });
      B.addFx({ kind: 'bit', t0: t0 + 60, dur: 260, x0: x + 8, y0: S.ENT_Y + 4, x1: x, y1: y + LH * 0.72, size: 22, what: 'rocks', arc: 30, spin: 3 });
      B.addFx({ kind: 'chips', t0: land, dur: 420, x: x, y: y + LH - 8, n: 7, size: 4.5, speed: 26, spread: 3, colour: '#a89b86', colour2: '#d7ccb6' });
      B.piece('dust', land, 380, x + 6, y + LH - 4, 20);
      B.float('-1 rock', t0 + 60, x + 14, S.ENT_Y + 2, '#e8e2d2', 9);
    }
    B.acts.push(function (list, ms) {
      if (ms < land) return;
      list.push({ y: y + LH + 6, fn: function (ctx) { S.drawHeld(ctx, col * CW, y, ev.turnsLeft); } });
    });
    B.piece('spark', land, 200, x - 8, y + LH * 0.55, 18);
    if (ev.retort > 0) {
      B.float('-' + ev.retort, land + 80, x, y + 14, '#ffe9a8', 12);
      tr.nums.push({ t0: land + 80, n: Math.max(0, ev.nAfter) });
      if (ev.killed) {
        tr.killed = true;
        casualties(tr, tgt.n, 0, land + 100, { gap: 30 });
      } else casualties(tr, tgt.n, ev.nAfter, land + 100, { gap: 30 });
    }
    B.endAt(land + 520);
  };

  /* the raider takes a hit: stakes planted at the base jab it (they arrived with the match), or the scrap chip just thrown lands on it.
     Spikes, a damage number and a drop in its shown strength; a kill makes it fall and fade (as the raider clash's kill does). */
  ACTS.raiderHit = function (B, ev) {
    var col = ev.col, x = cx(col), y = S.ENT_Y - 6, t0, k;
    B.rhSeen = B.rhSeen || {};
    k = B.rhSeen[col] = (B.rhSeen[col] || 0) + 1;
    if (ev.by === 'scrap') t0 = B.lag(col) + 30 + 70 * ((B.scrapSeen && B.scrapSeen[col] || 1) - 1) + THROW;
    else {
      t0 = B.lag(col) + 40 + 220 * (k - 1);
      B.addFx({ kind: 'spikes', t0: t0, dur: 520, x: x, y: S.ENT_Y + 14, n: 4, h: 20 });
    }
    B.piece('spark', t0 + 20, 220, x - 6, y + 12, 22);
    B.piece('pow', t0 + 40, 320, x + 6, y + 6, 26);
    B.float('-' + ev.dmg, t0 + 40, x, y - 10, '#ffe9a8', 14);
    B.raiderSet(col, t0 + 60, ev.killed ? 0 : ev.left);
    if (ev.killed) {
      B.piece('dust', t0 + 120, 380, x, y + 20, 24);
      B.addFx({ kind: 'chips', t0: t0 + 120, dur: 420, x: x, y: y + 10, n: 8, size: 4, speed: 24, spread: 3, colour: '#e8e2d2', colour2: '#a89b86' });
    }
    B.endAt(t0 + 640);
  };

  /* a rock (or mud) lands on the raider: the stone pile or splat hits it, "Held" floats up, and the marker with the turns left is drawn beside it */
  ACTS.raiderHeld = function (B, ev) {
    var col = ev.col, x = cx(col), y = S.ENT_Y - 6, t0, land, k, now = B.raiderNow(col);
    B.rhSeen = B.rhSeen || {};
    k = B.rhSeen[col] = (B.rhSeen[col] || 0) + 1;
    if (ev.by === 'mud') {
      B.mudSeen = B.mudSeen || {};
      t0 = B.lag(col) + 30 + 140 * (B.mudSeen[col] || 0);
      B.mudSeen[col] = (B.mudSeen[col] || 0) + 1;
      land = t0 + THROW;
      B.topFx({ kind: 'bit', t0: t0, dur: THROW, x0: x, y0: S.ENT_Y + 12, x1: x, y1: y + 6, size: 18, what: 'img', name: 'tiles/mud-t1', arc: 30, spin: 5 });
      B.addFx({ kind: 'chips', t0: land, dur: 420, x: x, y: y + 16, n: 8, size: 4, speed: 22, spread: 3, colour: '#6b4a2a', colour2: '#8a6238' });
    } else {
      t0 = B.lag(col) + 40 + 220 * (k - 1);
      land = t0 + 260;
      B.addFx({ kind: 'bit', t0: t0, dur: 260, x0: x + 16, y0: S.ENT_Y + 12, x1: x, y1: y + 4, size: 22, what: 'rocks', arc: 26, spin: 3 });
      B.addFx({ kind: 'chips', t0: land, dur: 420, x: x, y: y + 16, n: 7, size: 4.5, speed: 26, spread: 3, colour: '#a89b86', colour2: '#d7ccb6' });
    }
    B.piece('dust', land, 360, x + 6, y + 20, 20);
    B.piece('spark', land, 200, x - 8, y + 8, 18);
    B.float('Held', land + 40, x, y - 10, '#e8e2d2', 13);
    B.raiderSet(col, land, undefined, (now.hold || 0) + ev.turns, ev.by);
    B.endAt(land + 600);
  };

  /* soldiers sent into a raided lane fight the raider (or an enemy standing at row 5) from the entrance first */
  ACTS.raiderClash = function (B, ev) {
    var col = ev.col, t = B.lag(col) + 40, x = cx(col), y = S.ENT_Y + 4, en = ev.target === 'lane' ? clone(B, col, ROWS - 1) : null, ans = ev.target === 'raider' ? 'anything' : (en ? answerOf(en.kind) : 'anything'), tr, sqS = (B.cur.entrance[col].body && B.cur.entrance[col].body.S) || 0;
    var enemyY = ev.target === 'lane' ? S.rowY(ROWS - 1) + LH * 0.6 : y + 8;
    B.piece('spark', t + 110, 200, x - 12, y + 2, 20);
    B.piece('spark', t + 190, 200, x + 12, y, 18);
    B.piece('pow', t + 150, 340, x, y - 8, 26);
    B.addFx({ kind: 'slash', t0: t + 40, dur: 170, x: x - 6, y: y + 8, r: 10 });
    B.addFx({ kind: 'slash', t0: t + 120, dur: 170, x: x + 8, y: y - 2, r: 10 });
    if (ev.spearDealt > 0) {
      B.float('-' + ev.spearDealt, t + 40, x + 12, enemyY - 8, '#cfe4ff', 12);
      if (ans === 'spear') counterHit(B, t + 60, x, enemyY, 'spear');
    }
    if (ev.amount > 0) B.float('-' + ev.amount, t + 220, x, enemyY, '#ffe9a8', 13);
    if (ev.fallen > 0) B.float('-' + ev.fallen, t + 240, x - 14, S.ENT_Y + 22, '#ff9a8a', 12);
    if (ev.soaked > 0) {
      B.addFx({ kind: 'icon', name: 'icons/shield', t0: t + 120, dur: 600, x: x + 14, y: S.ENT_Y + 12, size: 14 });
      B.float('+' + ev.soaked, t + 160, x - 14, S.ENT_Y + 24, '#9fe8e0', 11);
    }
    if (ans === 'sword' && sqS === 0) clink(B, t + 150, x + 10, enemyY);
    if (ev.target === 'raider') B.raiderSet(col, t + 260, ev.killedB ? 0 : ev.enemyAfter);
    else if (en) {
      tr = B.track(col, ROWS - 1);
      tr.plays.push({ t0: t + 70, anim: 'strike', gap: 30, lunge: { dy: 7, dur: 260 } });
      tr.nums.push({ t0: t + 230, n: Math.max(0, ev.enemyAfter) });
      casualties(tr, en.n - ev.spearDealt, ev.enemyAfter, t + 230, { gap: 40 });
      if (ev.killedB) tr.killed = true;
    }
    B.endAt(t + 620);
  };

  /* the damage moment: a raider reaches up its column, tears the top tile away, the space scorches. Heavy: shake, red flash, a freeze. */
  ACTS.raid = function (B, ev) {
    var col = ev.col, x = cx(col), gy = GRID_Y + ev.row * BCH + BCH / 2, t0 = B.lag(col) + 80, tear = t0 + 270, name, w = ev.tile ? (LF.art.tileArt(ev.tile, window.RUN)) : null;
    B.topFx({ kind: 'claw', t0: t0, dur: 560, x: x, y0: S.ENT_Y + 16, y1: gy });
    if (w) B.topFx({ kind: 'torn', t0: tear, dur: 560, x: x, y: gy, dx: col < 3 ? 46 : -46, size: 50, name: w });
    B.topFx({ kind: 'burn', t0: tear, dur: 620, x: x, y: gy, r: 36 });
    B.topFx({ kind: 'chips', t0: tear, dur: 460, x: x, y: gy, n: 9, size: 5, speed: 40, spread: 3.2, colour: '#4a2a18', colour2: '#d9532f' });
    B.topFx({ kind: 'flash', t0: tear, dur: 460, x: col * CW, y: 0, w: CW, h: 664, rgb: '226,40,40' });
    B.topFx({ kind: 'text', t0: tear + 30, dur: 800, x: x, y: gy + 4, str: 'LOST', fill: '#ff8a7a', size: 15 });
    B.addFx({ kind: 'flash', t0: tear, dur: 460, x: col * CW, y: 0, w: CW, h: S.ENT_Y + S.ENT_H, rgb: '226,48,48' });
    B.piece('pow', t0 + 20, 320, x, S.ENT_Y + 6, 26);
    B.mark('shake', tear, 520, 7);
    B.mark('freeze', tear, 130);
    B.mark('yard', tear, 700, col);
    if (curGridPre) B.pend.push({ kind: 'raid', col: col, row: ev.row, was: ev.tile, t0: tear });
    B.endAt(t0 + 760);
  };

  /* the run ends here: the whole screen goes red */
  ACTS.yardLost = function (B, ev) {
    var t0 = B.lag(ev.col) + 460;
    B.topFx({ kind: 'flash', t0: t0, dur: 1100, x: 0, y: 0, w: 360, h: 664, rgb: '170,16,16' });
    B.topFx({ kind: 'text', t0: t0 + 40, dur: 1100, x: 180, y: 300, str: 'YARD LOST', fill: '#ffb0a0', size: 28 });
    B.mark('shake', t0, 700, 9);
    B.endAt(t0 + 600);
  };

  /* an enemy hurls rubble: chunks arc down onto the board and live tiles turn into rubble tiles */
  ACTS.rubbleThrown = function (B, ev) {
    var col = ev.col, row = ev.row, tr = B.track(col, row), t0 = B.lag(col) + 30, x = cx(col), y = S.rowY(row);
    tr.plays.push({ t0: t0, anim: 'strike', gap: 30, lunge: { dy: -5, dur: 320 } });
    B.float('rubble!', t0 + 40, x, y + 2, '#d7ccb6', 11);
    (ev.cells || []).forEach(function (c, k) {
      var tx = c.c * CW + CW / 2, ty = GRID_Y + c.r * BCH + BCH / 2, ta = t0 + 240 + k * 110, land = ta + 440;
      B.topFx({ kind: 'bit', t0: ta, dur: 440, x0: x, y0: y + LH * 0.4, x1: tx, y1: ty, size: 26, what: 'img', name: 'tiles/rubble-t1', arc: 90, spin: 8 });
      B.topFx({ kind: 'piece', name: 'dust', t0: land, dur: 420, x: tx, y: ty + 12, size: 34, angle: 0 });
      B.topFx({ kind: 'chips', t0: land, dur: 400, x: tx, y: ty, n: 6, size: 4.5, speed: 26, spread: 3, colour: '#a89b86', colour2: '#d7ccb6' });
      if (curGridPre && curGridPre[c.r] && curGridPre[c.r][c.c]) B.pend.push({ kind: 'rubble', col: c.c, row: c.r, was: curGridPre[c.r][c.c], t0: land });
      B.endAt(land + 300);
    });
    B.mark('shake', t0 + 600, 300, 2);
  };

  /* ---------- curses: shamans, fuses, graves and embers ---------- */
  function tileXY(col, row) { return { x: col * CW + CW / 2, y: GRID_Y + row * BCH + BCH / 2 }; }

  /* where the shaman that cast stands: by id, else the first shaman in the lane or the lanes beside it */
  function findCaster(B, ev) {
    var cols = [ev.col, ev.col - 1, ev.col + 1], i, r, c, u;
    for (i = 0; i < cols.length; i++) {
      c = cols[i];
      if (!B.cur.lanes[c]) continue;
      for (r = 0; r < ROWS; r++) {
        u = B.cur.lanes[c][r];
        if (u && u.side === 'enemy' && (u.kind === 'shaman' || u.kind === 'greatshaman') && (ev.by === undefined || u.id === undefined || u.id === ev.by)) return { col: c, row: r };
      }
    }
    return null;
  }

  ACTS.curse = function (B, ev) {
    var src = findCaster(B, ev), to = tileXY(ev.col, ev.row), ember = ev.kind === 'ember', t0 = (src ? B.lag(src.col) : 0) + 30, ta = t0 + 140, land = ta + 380, x0 = src ? cx(src.col) : to.x, y0 = src ? S.rowY(src.row) + LH * 0.35 : S.ENT_Y;
    if (src) B.track(src.col, src.row).plays.push({ t0: t0, anim: 'strike', gap: 30 });
    B.topFx({ kind: 'bit', t0: ta, dur: 380, x0: x0, y0: y0, x1: to.x, y1: to.y, size: 30, what: 'img', name: ember ? 'fx/ember-wisp' : 'fx/curse-bolt', arc: 24, spin: 0 });
    B.topFx({ kind: 'chips', t0: land, dur: 400, x: to.x, y: to.y, n: 6, size: 4, speed: 22, spread: 3, colour: ember ? '#e0652a' : '#4f9a58', colour2: ember ? '#f2b705' : '#a8e0a0' });
    if (curGridPre) B.pend.push({ kind: ev.kind, col: ev.col, row: ev.row, was: curGridPre[ev.row][ev.col], t0: land });
    B.endAt(land + 300);
  };

  ACTS.fuse = function (B, ev) {
    var to = tileXY(ev.col, ev.row), t0 = B.lag(ev.col) + 20;
    B.topFx({ kind: 'ring', t0: t0, dur: 360, x: to.x, y: to.y + 8, r: 28, colour: ev.kind === 'ember' ? '#f2a03a' : '#8fe08a' });
    B.pend.push({ kind: 'pip', col: ev.col, row: ev.row, after: ev.turns, t0: t0 + 120 });
    B.endAt(t0 + 360);
  };

  ACTS.curseCleared = function (B, ev) {
    var to = tileXY(ev.col, ev.row), t0 = B.lag(ev.col) + 20;
    if (ev.reason === 'adjacent') return;
    B.topFx({ kind: 'icon', name: 'fx/curse-lifted', t0: t0, dur: 600, x: to.x, y: to.y + 10, size: 46 });
    if (curGridPre) B.pend.push({ kind: 'restore', col: ev.col, row: ev.row, was: curGridPre[ev.row][ev.col], t0: t0 + 120 });
    B.endAt(t0 + 600);
  };

  ACTS.graveRise = function (B, ev) {
    var from = tileXY(ev.col, ev.tileRow), t0 = B.lag(ev.col) + 40, x = cx(ev.col), obj;
    B.topFx({ kind: 'bit', t0: t0, dur: 340, x0: from.x, y0: from.y, x1: x, y1: S.ENT_Y, size: 26, what: 'img', name: 'fx/curse-bolt', arc: 10, spin: 0 });
    if (ev.row < 0) { B.endAt(t0 + 360); return; }
    obj = { side: 'enemy', kind: 'grunt', n: ev.n, max: ev.n, stun: false, rest: false };
    mover(B, obj, ev.col, { t0: t0 + 330, dur: 260, yA: S.rowY(ev.row) + 12, yB: S.rowY(ev.row), a0: 0, a1: 1, s0: 0.7, s1: 1, toRow: ev.row });
    B.piece('dust', t0 + 330, 380, x, S.rowY(ev.row) + LH - 4, 22);
    B.float('rises', t0 + 380, x, S.rowY(ev.row) + 4, '#a8e0a0', 10);
  };

  ACTS.emberSpread = function (B, ev) {
    var a = tileXY(ev.from.col, ev.from.row), b = tileXY(ev.to.col, ev.to.row), t0 = B.lag(ev.from.col) + 20, land = t0 + 320;
    B.topFx({ kind: 'bit', t0: t0, dur: 320, x0: a.x, y0: a.y, x1: b.x, y1: b.y, size: 26, what: 'img', name: 'fx/ember-wisp', arc: 20, spin: 0 });
    B.topFx({ kind: 'chips', t0: land, dur: 400, x: b.x, y: b.y, n: 6, size: 4, speed: 22, spread: 3, colour: '#e0652a', colour2: '#f2b705' });
    B.pend.push({ kind: 'pip', col: ev.from.col, row: ev.from.row, after: LF.POWER.curseFuse, t0: land });
    if (curGridPre) B.pend.push({ kind: 'ember', col: ev.to.col, row: ev.to.row, was: curGridPre[ev.to.row][ev.to.col], t0: land });
    B.endAt(land + 300);
  };

  /* the Great Shaman: driven back a cell by a hard hit, announces and makes a lane shift, falls */
  ACTS.bossDriven = function (B, ev) {
    var x = cx(ev.col), y = S.rowY(ev.from), t0 = B.lag(ev.col) + 200;
    if (ev.to !== ev.from) ACTS.step(B, { col: ev.col, from: ev.from, to: ev.to });
    B.float('DRIVEN BACK', t0, x, y + 2, '#ffe27a', 11);
    B.piece('pow', t0 - 60, 360, x + 6, y + 10, 30);
    B.mark('shake', t0 - 60, 260, 3);
    B.endAt(t0 + 520);
  };

  ACTS.shiftTelegraph = function (B, ev) {
    var x = ev.to.col * CW, t0 = B.lag(ev.to.col) + 20;
    B.addFx({ kind: 'flash', t0: t0, dur: 600, x: x + 4, y: S.rowY(ev.to.row), w: CW - 8, h: LH, rgb: '230,60,50' });
    B.float('NEXT', t0 + 60, cx(ev.to.col), S.rowY(ev.to.row) + 6, '#ff9a8a', 11);
    B.endAt(t0 + 640);
  };

  ACTS.laneShift = function (B, ev) {
    var obj = clone(B, ev.from.col, ev.from.row), t0 = B.lag(ev.from.col) + 20, row = ev.from.row;
    if (!obj) return;
    B.hideCell(ev.from.col, row);
    mover(B, obj, ev.from.col, { t0: t0, dur: 340, yA: S.rowY(row), yB: S.rowY(row), dx0: 0, dx1: (ev.to.col - ev.from.col) * CW });
    B.piece('dust', t0 + 300, 360, cx(ev.to.col), S.rowY(row) + LH - 4, 24);
    B.endAt(t0 + 700);
  };

  ACTS.bossDown = function (B, ev) {
    B.addFx({ kind: 'flash', t0: 0, dur: 700, x: 0, y: 0, w: 360, h: 664, rgb: '255,240,200' });
    B.float('DOWN', 60, 180, 120, '#ffe27a', 22);
    B.mark('shake', 0, 500, 5);
    B.endAt(800);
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
      before: B.before, after: cloneSnap(snapAfter), hide: B.hide, hideEnt: B.hideEnt, hideTel: B.hideTel, hideBase: B.hideBase, hideRaider: B.hideRaider, mudAdj: B.mudAdj,
      tracks: B.tracks, acts: B.acts, overs: B.overs, fx: B.fx, marks: B.marks, pend: B.pend, weedHits: B.weedHits, hudT: B.hudT,
      dur: Math.max(minDur, B.end), fixed: false
    };
  }

  function fixedBeat(before, after, dur, extra) {
    var b = { before: before, after: after, hide: {}, hideEnt: {}, hideTel: {}, hideBase: {}, hideRaider: {}, tracks: {}, acts: [], overs: [], fx: [], marks: [], pend: [], weedHits: [], hudT: null, dur: dur, fixed: true };
    return Object.assign(b, extra || {});
  }

  /* pre: snapshot before the move; events: from LF.applyMove; entFinal: the entrance spares after the move */
  C.build = function (pre, events, entFinal, opts) {
    var staged = !!(opts && opts.staged), armBefore = {}, armFx = [], mounted = [], fin = null, snap = cloneSnap(pre), beats = [], units = {}, heroCols = {}, heroFx = [], i, before, any = false, evs, groups, cur, fixedSum, scalable, scale, start, pend = [], weedHits = [], freezes = [], gridPre = null;
    events.forEach(function (ev) {
      if (ev.type === 'fall') gridPre = ev.grid;
      if (ev.type === 'reshuffle') gridPre = null;
    });
    curGridPre = events.some(function (ev) { return ev.type === 'reshuffle'; }) ? null : gridPre;
    beats.push(fixedBeat(cloneSnap(snap), cloneSnap(snap), T.lanePrefix));
    before = cloneSnap(snap);
    curRiderKit = {};
    events.forEach(function (ev) {
      if (ev.type === 'unit') {
        replay(snap, ev);
        units[ev.col] = true;
        any = true;
        if (ev.hero) heroCols[ev.col] = true;
        curRiderKit[ev.col] = { S: ev.S, B: ev.B, H: ev.H, L: ev.L };
      } else if (ev.type === 'arm') {
        if (snap.entrance[ev.col] && snap.entrance[ev.col].body) armBefore[ev.col] = cloneObj(snap.entrance[ev.col].body);
        replay(snap, ev);
        any = true;
        armFx = armFx.concat(armFlight(ev));
      }
    });
    snap.entrance.forEach(function (e, c) {
      var f = entFinal[c];
      if (!f) return;
      if (e.S !== f.S || e.B !== f.B || e.H !== f.H || e.L !== f.L) any = true;
      e.S = f.S; e.B = f.B; e.H = f.H; e.L = f.L;
      ['xS', 'xL', 'xB', 'xH'].forEach(function (k) { if (f[k] > 1) e[k] = f[k]; else delete e[k]; });
      if (units[c] && e.body && f.bodyX) ['xS', 'xL', 'xB', 'xH'].forEach(function (k) { if (f.bodyX[k] > 1) e.body[k] = f.bodyX[k]; });
    });
    if (staged) {
      events.forEach(function (ev) { if (ev.type === 'base') replay(snap, ev); });
      fin = cloneSnap(snap);
      fin = { entrance: fin.entrance, base: fin.base };
      beats[0].before.base = beats[0].after.base = before.base = fin.base.map(function (b) { return { stakes: b.stakes, rocks: b.rocks }; });
      fin.entrance.forEach(function (e, c) {
        if (heroCols[c]) return;
        beats[0].before.entrance[c] = Object.assign({}, e, { body: cloneObj(e.body) });
        beats[0].after.entrance[c] = Object.assign({}, e, { body: cloneObj(e.body) });
      });
    }
    Object.keys(heroCols).forEach(function (c) {
      var x = cx(+c);
      heroFx.push({ kind: 'ring', t0: T.heroDrop, dur: 420, x: x, y: S.ENT_Y + 24, r: 34, colour: '#f2b705' });
      heroFx.push({ kind: 'piece', name: 'dust', t0: T.heroDrop, dur: 440, x: x - 8, y: S.ENT_Y + 26, size: 24, angle: 0 });
      heroFx.push({ kind: 'piece', name: 'dust', t0: T.heroDrop + 40, dur: 440, x: x + 10, y: S.ENT_Y + 26, size: 20, angle: 0 });
      heroFx.push({ kind: 'text', t0: T.heroDrop + 30, dur: 650, x: x, y: S.ENT_Y - 4, str: 'HERO', fill: '#ffe27a', size: 15 });
    });
    if (any && !(staged && !heroFx.length && !armFx.length)) beats.push(fixedBeat(before, cloneSnap(snap), heroFx.length ? T.heroBeat : (armFx.length ? T.armBeat : T.form), { pop: staged ? heroCols : units, heroCols: heroCols, fx: heroFx.concat(armFx), armBefore: armBefore, armAt: T.armAt }));

    evs = events.filter(function (ev) { return ev.type === 'base' && !staged; });
    if (evs.length) {
      cur = runBeat(snap, evs, false);
      beats.push(beatFrom(cur, snap, T.build));
    }

    events.forEach(function (ev, k) {
      if (ev.type !== 'mountedShot') return;
      mounted.push(ev);
      if (events[k + 1] && events[k + 1].type === 'hit') mounted.push(events[k + 1]);
      if (events[k + 2] && events[k + 2].type === 'kill') mounted.push(events[k + 2]);
    });
    evs = events.filter(function (ev) { return ev.type === 'charge' || mounted.indexOf(ev) >= 0 || (ev.phase === undefined && (ev.type === 'shieldBreak' || ev.type === 'combo')); });
    if (evs.length) {
      cur = runBeat(snap, evs, false);
      beats.push(beatFrom(cur, snap, 200));
    }

    evs = events.filter(function (ev) { return mounted.indexOf(ev) < 0 && ev.phase === undefined && (ev.type === 'hit' || ev.type === 'kill' || ev.type === 'heroArrive' || ev.type === 'scrap' || ev.type === 'mud' || ev.type === 'raiderHit' || ev.type === 'raiderHeld' || ev.type === 'bossDriven' || ev.type === 'curseCleared'); });
    if (evs.length) {
      cur = runBeat(snap, evs, false);
      beats.push(beatFrom(cur, snap, 400));
    }

    groups = [];
    [1, 2, 3, 4, 5].forEach(function (phase) {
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
      b.weedHits.forEach(function (h) { weedHits.push({ col: h.col, row: h.row, at: b.start + h.t0 * b.scale, done: false }); });
      b.pend.forEach(function (p) { pend.push({ kind: p.kind, col: p.col, row: p.row, was: p.was, after: p.after, at: b.start + p.t0 * b.scale }); });
      b.marks.forEach(function (m) { if (m.kind === 'freeze') freezes.push({ at: b.start + m.t0 * b.scale, dur: m.dur }); });
    });
    pend.sort(function (a, b) { return a.at - b.at; });
    freezes.sort(function (a, b) { return a.at - b.at; });
    return { beats: beats, total: start, tail: 520, pend: pend, weedHits: weedHits, freezes: freezes, gridPre: curGridPre, fin: fin, heroCols: heroCols };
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
