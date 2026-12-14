LF.ui = {};

(function () {
  var S = LF.stage, A = LF.art, C = LF.choreo, PP = LF.puppets, M = LF.match, T = C.T;
  var W = 360, H = 664, CW = S.CW, LH = S.LANE_H, LANE_TOP = S.LANE_TOP, ENT_Y = S.ENT_Y, ENT_H = S.ENT_H;
  var GRID_Y = 292, CH = 58, INK = S.INK;
  var canvas = document.getElementById('view');
  var ctx = canvas.getContext('2d');
  var G = null;

  var bBusy = false, bsteps = [], bIdx = 0, bT0 = 0, bStart = 0, bClears = 0, bItem = null, gv = 0, lastNow = 0, sel = null, drag = null;
  var laneQ = [], tails = [], endPending = false, boss = null, masteries = [], weeds = [];
  LF.ui.turnLog = [];
  LF.ui.gridLog = [];

  LF.ui.startBattleView = function (game) {
    var stop = window.RUN ? LF.currentStop(window.RUN) : null;
    G = game;
    M.reset();
    bItem = null; lastNow = 0;
    bBusy = false; bsteps = []; laneQ = []; tails = []; sel = null; drag = null; endPending = false; weeds = [];
    S.cfg = G.config;
    masteries = Object.keys(LF.FAMILIES).filter(function (f) { return G.config.mastery && G.config.mastery[f]; });
    boss = stop && stop.type === 'boss' ? (A.BOSS[LF.bossOf(stop.boss).id] || { icon: 'stop-boss' }) : null;
  };
  LF.ui.idle = function () { return !bBusy && laneQ.length === 0; };

  function lerp(a, b, k) { return a + (b - a) * k; }

  /* ---------- starting a move: board steps now, lane beats queued behind any still playing ---------- */
  /* ---------- field weeds: scenery that sprouts where weeds are matched and swoons when anything walks over it.
     State lives here, seeded from the move (run seed, turn, match, tile), so a replay of the same log puts the same weeds in the same spots. ---------- */
  var WEED_K = 0.2, WEED_CELL_CAP = 4, WEED_FIELD_CAP = 12;
  function weedImg(name) { return A.img('fx/' + name); }
  function weedFast() { return T.laneSpeed >= 4; }

  function sproutWeeds(rng, pre, cells, bornAt) {
    cells.forEach(function (x) {
      var col = x.c, rows = [], r, row, n, w;
      if (weeds.length >= WEED_FIELD_CAP) return;
      for (r = 0; r < LF.LANE_LEN; r++) {
        n = weeds.filter(function (q) { return q.col === col && q.row === r; }).length;
        if (!pre.lanes[col][r] && n < WEED_CELL_CAP) rows.push(r);
      }
      if (!rows.length) return;
      row = rows[Math.floor(rng() * rows.length)];
      w = { col: col, row: row, x: col * CW + 9 + rng() * (CW - 18), y: S.rowY(row) + LH * (0.55 + rng() * 0.4), born: bornAt, phase: rng() * 6.28, abrupt: rng() < 0.25, side: rng() < 0.5 ? -1 : 1, jitter: rng(), die: null };
      weeds.push(w);
    });
  }

  function stompWeeds(col, row, now) {
    var k = 0;
    weeds.forEach(function (w) {
      if (w.col !== col || w.row !== row || w.die !== null) return;
      if (weedFast()) { w.gone = true; return; }
      w.die = now + (k * 110 + w.jitter * 90) / T.laneSpeed;
      k++;
    });
  }

  function weedTick(now) {
    var head = laneQ[0];
    if (head && head.gridDone) {
      head.turn.weedHits.forEach(function (p) {
        if (!p.done && p.at <= head.lt) { p.done = true; stompWeeds(p.col, p.row, now); }
      });
    }
    weeds = weeds.filter(function (w) { return !w.gone && !(w.die !== null && (now - w.die) * T.laneSpeed > 1250); });
  }

  function weedPart(name, x, y, sx, sy, rot, alpha) {
    var im = weedImg(name), w, h;
    if (!im) return;
    w = im.naturalWidth * WEED_K;
    h = im.naturalHeight * WEED_K;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(sx, sy);
    ctx.drawImage(im, -w / 2, -h, w, h);
    ctx.restore();
  }

  function drawWeed(w, now) {
    var age = now - w.born, e, u, s, x = w.x, y = w.y;
    if (age < 0) return;
    if (w.die === null || now < w.die) {
      if (age < 300) {
        u = age / 300;
        s = 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2);
        weedPart('weed-sprout', x, y, s, s, 0, 1);
      } else weedPart('weed-idle', x, y, 1, 1, Math.sin(now / 650 + w.phase) * 0.07, 1);
      return;
    }
    e = (now - w.die) * T.laneSpeed;
    if (e < 180) {
      u = e / 180;
      weedPart('weed-gasp', x + Math.sin(e / 14) * 2.2, y, 1 - 0.12 * u, 1 + 0.5 * Math.sin(u * Math.PI / 2), 0, 1);
    } else if (w.abrupt) {
      u = (e - 180) / 380;
      weedPart('weed-squashed', x, y, 1, 1, 0, e > 800 ? Math.max(0, 1 - (e - 800) / 450) : 1);
      if (u < 1) PP.effect(ctx, 'dust', u, x, y - 3, 16, 0);
    } else if (e < 530) {
      u = (e - 180) / 350;
      weedPart('weed-death-1', x, y, 1, 1.5 - 0.5 * u, w.side * 1.4 * Math.pow(u, 2.6), 1);
    } else if (e < 750) {
      u = (e - 530) / 220;
      weedPart('weed-death-2', x, y - 9 * Math.abs(Math.sin(u * Math.PI * 1.5)) * (1 - u), 1 + 0.15 * (1 - u), 1 - 0.2 * Math.sin(u * Math.PI) * (1 - u), 0, 1);
      if (u < 0.3) weedPart('weed-death-1', x, y, 1, 1, w.side * 1.4, 1 - u / 0.3);
    } else {
      u = (e - 750) / 300;
      weedPart('weed-death-2', x, y, 1, 1, 0, e > 900 ? Math.max(0, 1 - (e - 900) / 350) : 1);
      if (u < 1) {
        ctx.save();
        ctx.globalAlpha = 1 - u;
        s = 0.5 + 0.6 * S.easeOut(u);
        weedPart('petal-burst', x, y + 4, s, s, 0, 1);
        ctx.restore();
      }
    }
  }

  var STAGE_KINDS = { person: 1, sword: 1, bow: 1, dragon: 1, shield: 1, spear: 1, hero: 1 };

  function mix(a, b, f) { return Math.round(a + (b - a) * f); }

  /* the band under the lanes while the grid is still resolving: each match's gain is in as its product lands, so the picture
     reaches the final state with the last step. Null when the move is not staged (an earlier turn is still playing) or the grid is done. */
  function stagedBand() {
    var st = bItem && bItem.stage, accE = [0, 0, 0, 0, 0, 0], accB = [0, 0, 0, 0, 0, 0], ent = [], base = [], c, p, q, e, pb, qb, n, fe, fb, ps, qs;
    if (!st || bItem.gridDone) return null;
    st.ev.forEach(function (x) { if (x.t <= gv) (x.b ? accB : accE)[x.lane] += x.w; });
    for (c = 0; c < LF.COLS; c++) {
      p = st.pre.entrance[c];
      q = st.fin.entrance[c];
      fe = st.totE[c] > 0 ? Math.min(1, accE[c] / st.totE[c]) : 1;
      if (st.hero[c]) ent.push(p);
      else {
        e = { S: mix(p.S, q.S, fe), B: mix(p.B, q.B, fe), H: mix(p.H, q.H, fe), L: mix(p.L, q.L, fe), xS: q.xS, xL: q.xL, xB: q.xB, xH: q.xH, body: p.body };
        pb = p.body;
        qb = q.body;
        if (qb) {
          n = mix(pb ? pb.n : 0, qb.n, fe);
          if (n > 0) e.body = Object.assign({}, qb, { n: n, S: mix(pb ? pb.S : 0, qb.S, fe), B: mix(pb ? pb.B : 0, qb.B, fe), H: mix(pb ? pb.H : 0, qb.H, fe), L: mix(pb ? pb.L : 0, qb.L, fe), tough: mix(pb ? pb.tough || 0 : 0, qb.tough || 0, fe) });
        }
        ent.push(e);
      }
      ps = st.pre.base[c];
      qs = st.fin.base[c];
      fb = st.totB[c] > 0 ? Math.min(1, accB[c] / st.totB[c]) : 1;
      base.push({ stakes: mix(ps.stakes, qs.stakes, fb), rocks: mix(ps.rocks, qs.rocks, fb) });
    }
    return { entrance: ent, base: base };
  }

  function startMove(r1, c1, r2, c2) {
    var now = performance.now();
    var pre = C.cloneSnap(G);
    var preGrid = LF.copyGrid(G.grid);
    var nextNow = G.next ? G.next.slice() : null, turn0 = G.turn, fuseNow = turnsOf(G.fuse);
    var events = LF.applyMove(G, r1, c1, r2, c2);
    window.G = G;
    if (G.over) endPending = true;
    var entFinal = G.entrance.map(function (e, c) {
      var b = e.body, i, u, o = { S: e.S, B: e.B, H: e.H || 0, L: e.L || 0, xS: e.xS, xL: e.xL, xB: e.xB, xH: e.xH };
      if (!b) for (i = 0; i < LF.LANE_LEN && !b; i++) { u = G.lanes[c][i]; if (u && u.side === 'player') b = u; }
      if (b) o.bodyX = { xS: b.xS, xL: b.xL, xB: b.xB, xH: b.xH };
      return o;
    });
    var cur = LF.copyGrid(preGrid), tmp = cur[r1][c1], step = 0, list = [], turn, at = gv;
    var fire = T.gridSpeed < 2, holdMs = fire ? T.hold : T.holdFast;
    var staged = laneQ.length === 0 && !bBusy, stageEv = [], totE = [0, 0, 0, 0, 0, 0], totB = [0, 0, 0, 0, 0, 0];
    var clears = events.filter(function (ev) { return ev.type === 'clear'; }).length;
    cur[r1][c1] = cur[r2][c2];
    cur[r2][c2] = tmp;
    function push(ms, view) {
      var nx = nextNow;
      if (ms <= 0) return;
      var fz = fuseNow;
      list.push({ dur: ms, view: function (t, e) { var v = view(t, e); v.next = nx; v.fuse = fz; return v; } });
      at += ms;
    }
    M.reset();
    push(T.swap, function (t) { return { grid: preGrid, swap: { r1: r1, c1: c1, r2: r2, c2: c2, k: S.ease(t) } }; });
    events.forEach(function (ev, i) {
      var before, keys, matches, f, flashAt, popAt, fell, maxDist, nextIsClear, j;
      if (ev.type === 'clear') {
        before = LF.copyGrid(cur);
        keys = {};
        ev.cells.forEach(function (x) { keys[x.r + ',' + x.c] = true; });
        matches = M.matches(before, ev.cells, G.config);
        f = 1 - Math.min(T.boostMax, T.boost * step);
        fell = null;
        for (j = i + 1; j < events.length && !fell; j++) if (events[j].type === 'fall') fell = events[j];
        maxDist = fell ? fell.moves.reduce(function (m, x) { return Math.max(m, x.to - x.from); }, 0) : 0;
        flashAt = at;
        push(T.flash * f, function (t) { return { grid: before, swell: { keys: keys, k: t } }; });
        popAt = at;
        M.spawnStep(matches, step, flashAt, popAt, popAt + (T.pop + holdMs + maxDist * T.fallPerCell + T.bounce + T.settle) * f, T, { hold: holdMs * f, fire: fire });
        matches.forEach(function (m) {
          if (m.kind === 'weeds' && !m.shatter) sproutWeeds(LF.makeRng(((window.RUN ? window.RUN.seed : 1) * 977 + turn0 * 131 + step * 17 + m.cells[0].c * 7 + m.cells[0].r * 13 + 1) >>> 0), pre, m.cells, performance.now() + Math.max(0, popAt + T.pop - gv) / T.gridSpeed);
        });
        matches.forEach(function (m) {
          var land = popAt + T.pop + holdMs * f + T.fly, lane;
          if (m.shatter) return;
          if (m.base) {
            m.cells.forEach(function (x) {
              stageEv.push({ t: land, b: true, lane: x.c, w: 1 });
              totB[x.c] += 1;
            });
          } else if (STAGE_KINDS[m.kind]) {
            m.cells.forEach(function (x) {
              stageEv.push({ t: land, b: false, lane: x.c, w: 1 });
              totE[x.c] += 1;
            });
          }
        });
        push(T.pop * f, function (t) { return { grid: before, skip: keys, bursting: { cells: ev.cells, k: t } }; });
        push(holdMs * f, function () { return { grid: before, skip: keys }; });
        ev.stepF = f;
      } else if (ev.type === 'fall') {
        if (ev.next) nextNow = ev.next.slice();
        fuseNow = fallFuse(fuseNow, ev.moves);
        f = events[i - 1] && events[i - 1].stepF || 1;
        maxDist = ev.moves.reduce(function (m, x) { return Math.max(m, x.to - x.from); }, 0);
        (function (moves, fall, bounce, dist) {
          push(fall + bounce, function (t, ms) { return { fallMoves: moves, ms: ms, per: dist ? fall / dist : 0, bounce: bounce }; });
        })(ev.moves, maxDist * T.fallPerCell * f, T.bounce * f, maxDist);
        step++;
        cur = LF.copyGrid(ev.grid);
        nextIsClear = events.slice(i + 1).some(function (e2) { return e2.type === 'clear'; });
        if (nextIsClear) (function (grid) { push(T.settle * f, function () { return { grid: grid }; }); })(cur);
      } else if (ev.type === 'reshuffle') {
        push(T.reshuffle, function (t) { return { grid: G.grid, pop: t }; });
      }
    });
    var fuseGrid = fuseNow;
    list.push({ dur: 1, view: function () { return { grid: G.grid, next: G.next, fuse: fuseGrid }; } });
    turn = C.build(pre, events, entFinal, { staged: staged });
    bItem = { turn: turn, lt: 0, began: now, gridDone: false, fi: 0, freeze: 0, fuseGrid: fuseGrid };
    if (staged && turn.fin) bItem.stage = { pre: pre, fin: turn.fin, hero: turn.heroCols, ev: stageEv, totE: totE, totB: totB };
    laneQ.push(bItem);
    bsteps = list;
    bIdx = 0;
    bT0 = gv;
    bStart = now;
    bClears = clears;
    bBusy = true;
  }

  function startBounce(r1, c1, r2, c2) {
    bsteps = [{ dur: 240, view: function (t) {
      var k = t < 0.5 ? t * 2 : (1 - t) * 2;
      return { grid: G.grid, swap: { r1: r1, c1: c1, r2: r2, c2: c2, k: k } };
    } }];
    bIdx = 0;
    bT0 = gv;
    bItem = null;
    bStart = performance.now();
    bClears = 0;
    bBusy = true;
  }

  function attemptSwap(r1, c1, r2, c2) {
    if (bBusy || G.over || laneQ.length >= 2) return;
    if (LF.isLegalSwap(G, r1, c1, r2, c2)) startMove(r1, c1, r2, c2);
    else startBounce(r1, c1, r2, c2);
  }

  /* two virtual clocks: the grid clock and the lane clock each run at the speed setting's rate, so a change applies at once */
  function advance(now) {
    var dt = lastNow ? Math.min(250, Math.max(0, now - lastNow)) : 0, head, i, step, fz;
    lastNow = now;
    gv += dt * T.gridSpeed;
    while (bBusy && gv - bT0 >= bsteps[bIdx].dur) {
      bT0 += bsteps[bIdx].dur;
      bIdx++;
      if (bIdx >= bsteps.length) {
        bBusy = false;
        bsteps = [];
        if (bItem) bItem.gridDone = true;
        LF.ui.gridLog.push({ clears: bClears, wall: now - bStart });
        break;
      }
    }
    head = laneQ[0];
    if (head && head.gridDone) {
      if (head.freeze > 0) head.freeze -= dt;
      else {
        step = dt * T.laneSpeed;
        fz = head.turn.freezes[head.fi];
        if (fz && fz.at <= head.lt + step) {
          head.lt = Math.max(head.lt, fz.at);
          head.freeze = fz.dur / Math.min(2, T.laneSpeed);
          head.fi += 1;
        } else head.lt += step;
      }
      if (head.lt >= head.turn.total && head.freeze <= 0) {
        laneQ.shift();
        tails.push({ turn: head.turn, age: 0 });
        LF.ui.turnLog.push({ own: now - head.began, total: now - head.began });
      }
    }
    for (i = 0; i < tails.length; i++) tails[i].age += dt * T.laneSpeed;
    tails = tails.filter(function (t) { return t.age < t.turn.tail; });
    if (endPending && !bBusy && laneQ.length === 0 && LF.ui.onBattleEnd) {
      endPending = false;
      LF.ui.onBattleEnd();
    }
  }

  /* ---------- the board ---------- */
  function drawTile(kind, x, y, alpha, scale) {
    var name = A.tileArt(kind, window.RUN), w = CW * (scale || 1), h = CH * (scale || 1), im = A.img(name) || A.img(A.brightOf(name));
    ctx.globalAlpha = alpha;
    if (im) {
      try { ctx.drawImage(im, x + (CW - w) / 2, y + (CH - h) / 2, w, h); } catch (e) { im = null; }
    }
    if (!im) {
      ctx.fillStyle = A.tileColour(kind);
      ctx.fillRect(x + 4, y + 4, CW - 8, CH - 8);
      ctx.fillStyle = INK;
      ctx.font = 'bold 18px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(kind).charAt(0).toUpperCase(), x + CW / 2, y + CH / 2 + 6);
    }
    ctx.globalAlpha = 1;
  }

  /* the Spyglass: the next tile of each column, small and faint, peeking over the board's top edge (the board is painted over its lower part) */
  function drawPeek(next) {
    var c;
    if (!next) return;
    ctx.save();
    for (c = 0; c < LF.COLS; c++) {
      if (!next[c]) continue;
      ctx.globalAlpha = 0.7;
      drawTile(next[c], c * CW, GRID_Y - 6 - CH / 2, 0.7, 0.4);
    }
    ctx.restore();
  }

  /* the fuse countdowns as plain numbers by cell, and how a fall carries them (the same rule as LF.moveFuse) */
  function turnsOf(fz) {
    return fz.map(function (row) { return row.map(function (f) { return f ? f.turns : null; }); });
  }
  function fallFuse(old, moves) {
    var nf = old.map(function (row) { return row.map(function () { return null; }); });
    moves.forEach(function (m) { if (m.from >= 0 && old[m.from][m.c] !== null) nf[m.to][m.c] = old[m.from][m.c]; });
    return nf;
  }

  /* the countdowns on the lane clock: the grid's values until each fuse event, new curse or lifted curse plays, so a pip changes on its own beat */
  function laneFuse() {
    var head = laneQ[0], arr;
    if (!head || !head.fuseGrid) return turnsOf(G.fuse);
    arr = head.fuseGrid.map(function (row) { return row.slice(); });
    head.turn.pend.forEach(function (p) {
      if (p.at > head.lt) return;
      if (p.kind === 'pip') arr[p.row][p.col] = p.after;
      else if (p.kind === 'grave' || p.kind === 'ember') arr[p.row][p.col] = LF.POWER.curseFuse;
      else if (p.kind === 'restore') arr[p.row][p.col] = null;
    });
    return arr;
  }

  /* the countdown badge on a cursed tile: how many turns until it goes off */
  function drawFuse(x, y, turns) {
    var cx0 = x + CW - 13, cy0 = y + 13;
    ctx.fillStyle = '#14100c';
    ctx.beginPath();
    ctx.arc(cx0, cy0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff7dc';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    S.text(ctx, String(Math.max(1, Math.min(3, turns))), cx0, cy0 + 5, 15, '#fff7dc');
  }

  function drawSwell(kind, c, r, k) {
    var s = 1 + 0.2 * S.easeOut(k), glow = Math.abs(Math.sin(k * Math.PI * 3));
    drawTile(kind, c * CW, GRID_Y + r * CH, 1, s);
    ctx.fillStyle = 'rgba(255,247,220,' + (0.55 * glow).toFixed(3) + ')';
    ctx.fillRect(c * CW + CW * (1 - s) / 2 + 4, GRID_Y + r * CH + CH * (1 - s) / 2 + 4, CW * s - 8, CH * s - 8);
  }

  /* the board as the lane beats have played it so far: raids and thrown rubble that have not happened yet still show the old tile.
     Returns the per-cell override, the number of raids still to land per column, and whether a cell shows live. */
  var over = { cells: {}, raids: [0, 0, 0, 0, 0, 0] };
  function boardState() {
    var i, j, t, lt, p, key, o = {}, raids = [0, 0, 0, 0, 0, 0];
    for (i = 0; i < laneQ.length; i++) {
      t = laneQ[i];
      lt = i === 0 ? t.lt : -1;
      if (!t.turn.gridPre) continue;
      for (j = 0; j < t.turn.pend.length; j++) {
        p = t.turn.pend[j];
        if (p.kind === 'pip') continue;
        key = p.row + ',' + p.col;
        if (!(key in o)) o[key] = t.turn.gridPre[p.row][p.col];
        if (p.at <= lt) o[key] = p.kind === 'raid' ? null : (p.kind === 'restore' ? undefined : p.kind);
        else if (p.kind === 'raid') raids[p.col] += 1;
      }
    }
    over.cells = o;
    over.raids = raids;
  }

  function viewHeights() {
    return G.heights.map(function (h, c) { return h + over.raids[c]; });
  }

  /* a lost space of the yard: scorched bare ground with a mark, never a tile */
  function drawLost(c, r) {
    var x = c * CW, y = GRID_Y + r * CH, gr = ctx.createRadialGradient(x + CW / 2, y + CH / 2, 3, x + CW / 2, y + CH / 2, CW * 0.7), i;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 2, CW - 4, CH - 4, 5);
    gr.addColorStop(0, 'rgba(82,36,16,0.96)');
    gr.addColorStop(1, 'rgba(16,8,4,0.97)');
    ctx.fillStyle = gr;
    ctx.fill();
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(150,50,30,0.7)';
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(214,84,36,0.75)';
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    for (i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(x + 10 + i * 11, y + 46 - (i % 2) * 6);
      ctx.lineTo(x + 14 + i * 11, y + 38 - (i % 2) * 4);
      ctx.stroke();
    }
    if ((c + r) % 2) {
      ctx.strokeStyle = '#9c9484';
      ctx.lineWidth = 2.6;
      for (i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(x + 21 + i * 8, y + 14);
        ctx.quadraticCurveTo(x + 24 + i * 8, y + 26, x + 20 + i * 8, y + 38);
        ctx.stroke();
      }
    } else {
      ctx.globalAlpha = 0.7;
      A.draw(ctx, 'icons/goblin-skull', x + CW / 2 - 13, y + CH / 2 - 17, 26, 26, '#9c9484');
    }
    ctx.restore();
  }

  function drawGrid(v) {
    var g = v.grid, r, c, key, k, moving = {}, skip = v.skip || {}, ov = over.cells, anyOv = false, pips = v.fuse || laneFuse();
    for (key in ov) { anyOv = true; break; }
    if (anyOv && !v.fallMoves) {
      g = g.map(function (row) { return row.slice(); });
      for (key in ov) {
        r = +key.split(',')[0];
        c = +key.split(',')[1];
        if (ov[key] !== undefined) g[r][c] = ov[key];
      }
    }
    for (r = 0; r < LF.ROWS; r++) {
      for (c = 0; c < LF.COLS; c++) {
        if (G.grid[r][c] === null && !(ov[r + ',' + c] !== undefined && ov[r + ',' + c] !== null)) drawLost(c, r);
      }
    }
    if (v.fallMoves) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, GRID_Y, W, H - GRID_Y);
      ctx.clip();
      v.fallMoves.forEach(function (m) {
        var dist = m.to - m.from, dur = dist * v.per, y = m.to, b;
        if (dist > 0) {
          if (v.ms < dur) y = m.from + dist * Math.pow(v.ms / dur, 2);
          else {
            b = Math.min(1, (v.ms - dur) / Math.max(1, v.bounce));
            y = m.to - 0.1 * Math.sin(b * Math.PI) * (1 - b);
          }
        }
        drawTile(m.kind, m.c * CW, GRID_Y + y * CH, 1);
      });
      ctx.restore();
      return;
    }
    if (v.swap) {
      moving[v.swap.r1 + ',' + v.swap.c1] = true;
      moving[v.swap.r2 + ',' + v.swap.c2] = true;
    }
    for (r = 0; r < LF.ROWS; r++) {
      for (c = 0; c < LF.COLS; c++) {
        key = r + ',' + c;
        if (moving[key] || skip[key] || g[r][c] === null) continue;
        if (v.swell && v.swell.keys[key]) { drawSwell(g[r][c], c, r, v.swell.k); continue; }
        drawTile(g[r][c], c * CW, GRID_Y + r * CH, v.pop === undefined ? 1 : v.pop, v.pop === undefined ? 1 : 0.7 + 0.3 * v.pop);
        if (LF.isCurse(g[r][c]) && pips[r][c]) drawFuse(c * CW, GRID_Y + r * CH, pips[r][c]);
      }
    }
    if (v.raiders) {
      v.raiders.forEach(function (n, col) {
        var top = LF.ROWS - viewHeights()[col], pulse;
        if (n > 0 && top < LF.ROWS) {
          pulse = 0.55 + 0.45 * Math.sin(performance.now() / 160);
          ctx.strokeStyle = 'rgba(230,50,40,' + pulse.toFixed(2) + ')';
          ctx.lineWidth = 3;
          ctx.strokeRect(col * CW + 2, GRID_Y + top * CH + 2, CW - 4, CH - 4);
        }
      });
    }
    if (v.bursting) {
      k = v.bursting.k;
      v.bursting.cells.forEach(function (x) { drawTile(x.kind, x.c * CW, GRID_Y + x.r * CH, 1 - k, 1.18 + 0.45 * k); });
    }
    if (v.swap) {
      var sw = v.swap;
      drawTile(g[sw.r1][sw.c1], lerp(sw.c1 * CW, sw.c2 * CW, sw.k), lerp(GRID_Y + sw.r1 * CH, GRID_Y + sw.r2 * CH, sw.k), 1);
      drawTile(g[sw.r2][sw.c2], lerp(sw.c2 * CW, sw.c1 * CW, sw.k), lerp(GRID_Y + sw.r2 * CH, GRID_Y + sw.r1 * CH, sw.k), 1);
    }
    if (sel && !bBusy) {
      ctx.strokeStyle = '#fff7dc';
      ctx.lineWidth = 3;
      ctx.strokeRect(sel.c * CW + 3, GRID_Y + sel.r * CH + 3, CW - 6, CH - 6);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.strokeRect(sel.c * CW + 1.5, GRID_Y + sel.r * CH + 1.5, CW - 3, CH - 3);
    }
  }

  /* ---------- the battlefield ---------- */
  function drawBoss(now, gateHp) {
    var boot = boss, set, dead, bob = Math.sin(now / 480) * 0.8;
    if (!boot || G.config.type === 'hunt') return;
    set = boot.sprite && A.ENEMY_SPRITES[boot.sprite];
    if (set && A.ready1(set.poses.idle)) {
      dead = (G.config.type === 'gate' && gateHp !== null && gateHp <= 0) || (G.config.type === 'hunt' && G.won);
      if (dead) ctx.globalAlpha = 0.6;
      A.drawShadow(ctx, 180, 119 + bob, 90, 0.5);
      A.drawPose(ctx, dead && set.poses.hit ? set.poses.hit : set.poses.idle, 180, 118 + bob, 48);
      ctx.globalAlpha = 1;
    } else {
      A.draw(ctx, 'icons/' + boot.icon, 150, 2, 60, 60, '#8a4a4a');
    }
  }

  /* the Great Shaman's hit points as they stand in the lane picture on stage (0 once it is gone) */
  function greatHp(snap) {
    var c, r, u;
    for (c = 0; c < LF.COLS; c++) for (r = 0; r < LF.LANE_LEN; r++) {
      u = snap.lanes[c][r];
      if (u && u.kind === 'greatshaman') return u.n;
    }
    for (c = 0; c < snap.telegraphs.length; c++) if (snap.telegraphs[c].kind === 'greatshaman') return snap.telegraphs[c].n;
    return 0;
  }

  function snapView(now) {
    var head = laneQ[0], lt, info;
    if (!head) {
      return { snap: C.cloneSnap(G), beat: null, ms: 0, turn: null, lt: 0 };
    }
    lt = Math.max(0, head.lt);
    info = C.at(head.turn, lt);
    return { snap: info.beat.before, beat: info.beat, ms: info.ms, turn: head.turn, lt: lt };
  }

  function drawFxOf(turn, lt, top) {
    turn.beats.forEach(function (b) {
      var ms;
      if (lt < b.start) return;
      ms = (lt - b.start) / b.scale;
      b.fx.forEach(function (f) { if (!!f.top === !!top) S.drawFx(ctx, f, ms); });
    });
  }

  /* the camera shake of the beat on stage (counter hits, raids, the hero's smash) */
  function laneShake(v) {
    var x = 0, y = 0;
    if (!v.turn) return { x: 0, y: 0 };
    v.turn.beats.forEach(function (b) {
      b.marks.forEach(function (m) {
        var ml = (v.lt - b.start) / b.scale - m.t0, k;
        if (m.kind !== 'shake' || ml < 0 || ml >= m.dur) return;
        k = 1 - ml / m.dur;
        x += m.v * k * Math.sin(ml * 0.09);
        y += m.v * k * Math.cos(ml * 0.11);
      });
    });
    return { x: x, y: y };
  }

  function activeMark(v, kind) {
    var out = null;
    if (!v.turn) return null;
    v.turn.beats.forEach(function (b) {
      b.marks.forEach(function (m) {
        var ml = (v.lt - b.start) / b.scale - m.t0;
        if (m.kind === kind && ml >= 0 && ml < m.dur) out = { amp: 1 - ml / m.dur, v: m.v };
      });
    });
    return out;
  }

  function hudValues(v) {
    var out = { gate: v.snap.gateHp }, i, b, at;
    if (!v.turn) return out;
    for (i = 0; i < v.turn.beats.length; i++) {
      b = v.turn.beats[i];
      at = b.start + (b.hudT !== null && b.hudT !== undefined ? b.hudT * b.scale : b.span);
      if (v.lt < at) break;
      out = { gate: b.after.gateHp };
    }
    return out;
  }

  function markAmp(v, kind) {
    var amp = 0;
    if (!v.turn) return 0;
    v.turn.beats.forEach(function (b) {
      b.marks.forEach(function (m) {
        var ml = (v.lt - b.start) / b.scale - m.t0;
        if (m.kind === kind && ml >= 0 && ml < m.dur) amp = Math.max(amp, 1 - ml / m.dur);
      });
    });
    return amp;
  }

  /* a squad facing a shield-bearer it cannot hurt: its blows do nothing until a weapon breaks the shield */
  function cannotHurt(snap, c, r, u) {
    var e = r > 0 ? snap.lanes[c][r - 1] : null;
    if (u.side === 'enemy' || u.air || !e || e.side !== 'enemy' || !LF.shielded(e)) return false;
    return !LF.canHurt({ lanes: snap.lanes, entrance: snap.entrance, config: G.config }, u, e, c, r);
  }

  function drawLanes(v, now) {
    var snap = v.snap, beat = v.beat, list = [], c, r, u, key, pop, ent, band = stagedBand(), baseNow = band ? band.base : (snap.base || []);
    for (c = 0; c < LF.COLS; c++) {
      for (r = 0; r < LF.LANE_LEN; r++) {
        u = snap.lanes[c][r];
        key = c + ',' + r;
        if (!u || (beat && beat.hide[key])) continue;
        (function (obj, col, row, track, rear, blocked) {
          list.push({ y: S.rowY(row) + LH, fn: function () { S.drawGroup(ctx, obj, col * CW, S.rowY(row), { track: track, ms: v.ms, row: row, rear: rear, blocked: blocked }, now); } });
        })(u, c, r, beat ? beat.tracks[key] : null, u.side !== 'enemy' && !u.air && !!snap.lanes[c][r + 1] && snap.lanes[c][r + 1].side !== 'enemy', cannotHurt(snap, c, r, u));
      }
      for (r = 0; r < LF.LANE_LEN; r++) {
        u = snap.air && snap.air[c][r];
        key = 'a' + c + ',' + r;
        if (!u || (beat && beat.hide[key])) continue;
        (function (obj, col, row, track) {
          list.push({ y: S.rowY(row) + LH + 400, fn: function () { S.drawGroup(ctx, obj, col * CW, S.rowY(row), { track: track, ms: v.ms, row: row }, now); } });
        })(u, c, r, beat ? beat.tracks[key] : null);
      }
    }
    weeds.forEach(function (w) { list.push({ y: w.y, fn: function () { drawWeed(w, now); } }); });
    if (beat) beat.acts.forEach(function (a) { a(list, v.ms, now); });
    list.sort(function (a, b) { return a.y - b.y; });
    baseNow.forEach(function (b, col) {
      if (!(beat && beat.hideBase && beat.hideBase[col])) list.unshift({ y: -1000, fn: function () { S.drawBase(ctx, col, b.stakes, b.rocks, {}); } });
    });
    list.sort(function (a, b) { return a.y - b.y; });
    S.beginPlates();
    list.forEach(function (it) { it.fn(ctx); });
    S.flushPlates();
    ctx.globalAlpha = 1;

    ent = band ? band.entrance : snap.entrance;
    pop = beat && beat.pop ? beat : null;
    if (pop) ent = beat.after.entrance;
    drawEntrance(ent, beat, pop ? S.ease(v.ms / beat.dur) : 1, pop ? pop.pop : null, now, v.ms);
    (snap.base || []).forEach(function (b, col) {
    });
    (snap.raiders || []).forEach(function (n, col) {
      if (n > 0 && !(beat && beat.hideRaider && beat.hideRaider[col])) S.drawRaider(ctx, col, n, now, {});
    });
    if (beat && beat.overs) beat.overs.forEach(function (fn) { fn(ctx, v.ms, now); });
    ctx.globalAlpha = 1;
    if (v.turn) drawFxOf(v.turn, v.lt, false);
    tails.forEach(function (t) { drawFxOf(t.turn, t.turn.total + t.age, false); });
    drawShiftMark(now);
    drawTelegraphs(snap.telegraphs, beat);
  }

  /* the defensive line: trodden earth under the base, fading up into the grass, resting on the board's edge */
  function drawGround() {
    var y0 = ENT_Y - 30, y1 = ENT_Y + ENT_H, g = ctx.createLinearGradient(0, y0, 0, y1), c, i;
    g.addColorStop(0, 'rgba(112,86,52,0)');
    g.addColorStop(0.3, 'rgba(112,86,52,0.9)');
    g.addColorStop(1, '#6a4f2e');
    ctx.fillStyle = g;
    ctx.fillRect(0, y0, W, y1 - y0);
    ctx.fillStyle = 'rgba(60,40,22,0.22)';
    for (i = 0; i < 46; i++) ctx.fillRect(((i * 97) % 351) + 3, ENT_Y - 14 + ((i * 53) % 40), 2 + (i % 3), 1.2);
    ctx.fillStyle = 'rgba(176,146,98,0.2)';
    for (i = 0; i < 34; i++) ctx.fillRect(((i * 61) % 349) + 5, ENT_Y - 12 + ((i * 37) % 38), 3, 1);
    ctx.fillStyle = 'rgba(50,34,18,0.16)';
    for (c = 1; c < LF.COLS; c++) ctx.fillRect(c * CW - 0.5, ENT_Y - 18, 1, ENT_H + 18);
    ctx.fillStyle = 'rgba(30,20,10,0.5)';
    ctx.fillRect(0, y1 - 1.5, W, 1.5);
  }

  function drawEntrance(ent, beat, popK, popCols, now, ms) {
    var c, x, y = ENT_Y, e, body, spares, i, sx, sy, tags;
    for (c = 0; c < LF.COLS; c++) {
      x = c * CW;
      e = ent[c];
      body = beat && beat.hideEnt[c] ? null : e.body;
      if (body && beat && beat.armBefore && beat.armBefore[c] && ms < beat.armAt) body = beat.armBefore[c];
      if (body) {
        var k = popCols && popCols[c] ? popK : 1, landing = beat && beat.heroCols && beat.heroCols[c] && (body.G || 0) > 0, drop = 0;
        if (landing) {
          k = 1;
          drop = ms < T.heroDrop ? -34 * (1 - S.easeOut(ms / T.heroDrop)) : -5 * Math.sin(S.clamp((ms - T.heroDrop) / 150, 0, 1) * Math.PI);
        }
        ctx.globalAlpha = k;
        S.drawGroup(ctx, body, x - 15, y + 4, { s: 0.5 * (0.6 + 0.4 * k), noNumber: true, noHero: true }, now);
        if ((body.G || 0) > 0) {
          S.drawHeroFig(ctx, body, x + 15, y + 21 + drop, 38, { alpha: k }, now, null, 0);
          S.drawHeroHp(ctx, x + 32, y + 8, body.G);
        }
        ctx.globalAlpha = 1;
        if (body.n > S.MAXFIG) S.text(ctx, String(body.n), x + 15, y + 21, 11, '#fff7dc');
      }
      spares = [['H', e.H || 0], ['S', e.S || 0], ['L', e.L || 0], ['B', e.B || 0]].filter(function (sp) { return sp[1] > 0; });
      spares.forEach(function (sp, j) {
        var kind = { H: 'shield', S: 'sword', L: 'spear', B: 'bow' }[sp[0]];
        sx = x + 32 + (j % 2) * 14;
        sy = y + 2 + Math.floor(j / 2) * 13;
        A.draw(ctx, 'icons/' + A.iconName(A.tileName(kind, window.RUN)), sx, sy, 12, 12, A.tileColour(kind));
        S.text(ctx, String(sp[1]), sx + 10, sy + 12, 11, '#fff7dc');
      });
      if (S.cfg && S.cfg.combos) S.drawComboPips(ctx, LF.entranceCombos({ body: body }), x + 8, y + ENT_H - 4);
      tags = { tough: body ? body.tough : 0 };
      ['xS', 'xL', 'xB', 'xH'].forEach(function (k) { tags[k] = Math.max(body && body[k] || 1, e[k] || 1); });
      S.drawTags(ctx, tags, x + 17, y - 4);
    }
  }

  /* the lane the Great Shaman will move to next turn: a red patch and a pale ghost of it at the row it stands on */
  function drawShiftMark(now) {
    var plan = G.shiftPlan, c, r, u, row = -1, set, x, y, pulse;
    if (!plan || G.over) return;
    for (c = 0; c < LF.COLS && row < 0; c++) for (r = 0; r < LF.LANE_LEN; r++) {
      u = G.lanes[c][r];
      if (u && u.kind === 'greatshaman') { row = r; break; }
    }
    if (row < 0) return;
    x = plan.to * CW;
    y = S.rowY(row);
    pulse = 0.55 + 0.45 * Math.sin(now / 160);
    ctx.save();
    ctx.fillStyle = 'rgba(226,48,48,' + (0.22 + 0.16 * pulse).toFixed(2) + ')';
    ctx.beginPath();
    ctx.roundRect(x + 3, y + 2, CW - 6, LH - 4, 6);
    ctx.fill();
    set = A.ENEMY_SPRITES['boss-shaman'];
    if (set) {
      ctx.globalAlpha = 0.4;
      A.drawPose(ctx, set.poses.idle, x + CW / 2, y + LH - 3, S.H_SOLDIER * 2.9);
    }
    ctx.restore();
    S.text(ctx, '!', x + CW / 2, y + 16, 16, '#ff9a8a');
  }

  function drawTelegraphs(tels, beat) {
    tels.forEach(function (t) {
      var x0 = t.col * CW, imp = LF.ENEMIES[t.kind] && LF.ENEMIES[t.kind].faction === 'imp';
      if (beat && beat.hideTel[t.col]) return;
      ctx.fillStyle = imp ? 'rgba(120,24,24,0.78)' : 'rgba(40,28,18,0.6)';
      ctx.beginPath();
      ctx.roundRect(x0 + 3, LANE_TOP - 28, CW - 6, 24, 6);
      ctx.fill();
      if (!A.drawEnemyFit(ctx, t.kind, t.throws, x0 + 5, LANE_TOP - 27, 26, 22, t.curse)) A.draw(ctx, 'icons/goblin-skull', x0 + 5, LANE_TOP - 27, 22, 22, '#c23b3b');
      if (imp) A.draw(ctx, 'icons/horns', x0 + CW - 14, LANE_TOP - 31, 12, 12, '#d9443a');
      S.text(ctx, String(t.n), x0 + 44, LANE_TOP - 11, 13, '#fff7dc');
    });
  }

  function drawHud(v) {
    var i, vals = hudValues(v), run = window.RUN, shake = markAmp(v, 'gate'), yard = activeMark(v, 'yard'), hts = viewHeights(), bx, bh, col;
    var turnsLeft, gx = 124;
    S.plate(ctx, 3, 3, 116, 18, 0.7);
    S.text(ctx, run.step + '/' + LF.MAP.steps + ' · Turn ' + G.turn, 61, 16, 11, '#fff7dc');
    S.plate(ctx, gx, 3, 118, 18, 0.7);
    if (G.config.type === 'gate') {
      A.draw(ctx, 'icons/gate', gx + 3 + Math.sin(shake * 40) * shake * 3, 4 + (shake > 0 ? 1 : 0), 16, 16, '#8a6d1c');
      ctx.fillStyle = '#4a3b2c';
      ctx.fillRect(gx + 22, 9, 46, 8);
      ctx.fillStyle = '#e0553a';
      ctx.fillRect(gx + 22, 9, 46 * Math.max(0, vals.gate) / G.config.gateHp, 8);
      S.text(ctx, String(Math.max(0, vals.gate)), gx + 84, 16.5, 10.5, '#fff7dc');
      if (G.config.turnLimit) {
        turnsLeft = Math.max(0, G.config.turnLimit - G.turn);
        A.draw(ctx, 'icons/relic-hourglass', gx + 95, 4, 12, 14, '#cfa13a');
        S.text(ctx, String(turnsLeft), gx + 112, 16.5, 10, '#fff7dc');
      }
    } else if (G.config.type === 'hunt') {
      A.draw(ctx, 'icons/stop-boss', gx + 3, 4, 16, 16, '#8a1c1c');
      ctx.fillStyle = '#4a3b2c';
      ctx.fillRect(gx + 22, 9, 46, 8);
      ctx.fillStyle = '#7ec8a0';
      ctx.fillRect(gx + 22, 9, 46 * Math.min(1, greatHp(v.snap) / G.config.great.hp), 8);
      S.text(ctx, String(Math.max(0, greatHp(v.snap))), gx + 86, 16.5, 10.5, '#fff7dc');
    } else {
      A.draw(ctx, 'icons/relic-hourglass', gx + 22, 3, 16, 16, '#cfa13a');
      S.text(ctx, String(Math.max(0, G.config.turns - G.turn)), gx + 52, 16.5, 12, '#fff7dc');
    }
    /* the yard: one small bar per column, how many of its six spaces are left */
    S.plate(ctx, 247, 3, 110, 18, 0.7);
    S.text(ctx, 'YARD', 263, 16, 8, '#e8d9b0');
    for (i = 0; i < LF.COLS; i++) {
      bx = 283 + i * 12.5;
      bh = 12 * hts[i] / 6;
      col = hts[i] >= 4 ? '#7cc04a' : (hts[i] >= 2 ? '#e6b030' : '#e0553a');
      ctx.fillStyle = '#4a3b2c';
      ctx.fillRect(bx, 6, 9, 12);
      ctx.fillStyle = col;
      ctx.fillRect(bx, 18 - bh, 9, bh);
      if (yard && yard.v === i) {
        ctx.strokeStyle = 'rgba(255,90,70,' + yard.amp.toFixed(2) + ')';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx - 1.5, 4.5, 12, 15);
      }
      if (hts[i] <= 0) S.text(ctx, 'x', bx + 4.5, 16, 9, '#fff7dc');
    }
  }

  function drawLoadout() {
    var kinds = LF.ALL_KINDS.filter(function (k) { return window.RUN.weights[k] > 0; }), bw = masteries.length * 20, spacing = Math.min(50, (W - 66 - bw) / Math.max(1, kinds.length));
    ctx.fillStyle = 'rgba(40,28,18,0.9)';
    ctx.fillRect(0, GRID_Y + CH * LF.ROWS, W, H - (GRID_Y + CH * LF.ROWS));
    masteries.forEach(function (f, i) {
      var bx = 5 + i * 20;
      ctx.fillStyle = '#f2b705';
      ctx.beginPath();
      ctx.arc(bx + 9, 653, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff7dc';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      A.draw(ctx, A.MASTERY_ICON[f] || 'icons/relic-medal', bx + 2, 646, 14, 14, '#7a5a10');
    });
    kinds.forEach(function (k, i) {
      var x = 8 + bw + i * spacing;
      A.draw(ctx, A.tileArt(k, window.RUN), x, 644, 18, 17.4, A.tileColour(k));
      S.text(ctx, String(window.RUN.weights[k]), x + 28, 658, 12, '#fff7dc');
    });
  }

  /* the speed button: one to three chevrons, bottom right, tapped with the thumb */
  var BTN = { x: 304, y: 641, w: 50, h: 22 };
  function drawSpeedButton() {
    var i, n = T.mode + 1, cx = BTN.x + BTN.w / 2, cy = BTN.y + BTN.h / 2;
    ctx.fillStyle = 'rgba(255,247,220,0.18)';
    ctx.strokeStyle = '#fff7dc';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(BTN.x, BTN.y, BTN.w, BTN.h, 7);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    for (i = 0; i < n; i++) {
      var x = cx + (i - (n - 1) / 2) * 11;
      ctx.beginPath();
      ctx.moveTo(x - 3, cy - 5);
      ctx.lineTo(x + 3, cy);
      ctx.lineTo(x - 3, cy + 5);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }

  function frame(now) {
    if (!G) { requestAnimationFrame(tick); return; }
    if (!A.ready()) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#2a1d12';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      requestAnimationFrame(tick);
      return;
    }
    advance(now);
    weedTick(now);
    var v = snapView(now), vb;
    var sh = M.shake(gv), ls = laneShake(v);
    boardState();
    sh = { x: sh.x + ls.x, y: sh.y + ls.y };
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, sh.x * canvas.width / W, sh.y * canvas.height / H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#6f8f3a';
    ctx.fillRect(0, 0, W, ENT_Y);
    A.draw(ctx, 'bg-battle', 0, 0, W, ENT_Y, '#6f8f3a');
    if (bBusy) {
      var st = bsteps[bIdx];
      vb = st.view(Math.max(0, Math.min(1, (gv - bT0) / st.dur)), gv - bT0);
    } else vb = { grid: G.grid };
    vb.raiders = v.snap.raiders;
    drawBoss(now, hudValues(v).gate);
    drawGround();
    drawLanes(v, now);
    drawHud(v);
    drawPeek(vb.next || G.next);
    ctx.fillStyle = '#5b3d24';
    ctx.fillRect(0, GRID_Y, W, H - GRID_Y);
    A.draw(ctx, 'bg-board', 0, GRID_Y, W, 348, '#5b3d24');
    drawGrid(vb);
    drawLoadout();
    drawSpeedButton();
    M.draw(ctx, gv);
    if (v.turn) drawFxOf(v.turn, v.lt, true);
    tails.forEach(function (t) { drawFxOf(t.turn, t.turn.total + t.age, true); });
    requestAnimationFrame(tick);
  }

  function tick() { frame(performance.now()); }

  function resize() {
    var dpr = window.devicePixelRatio || 1;
    var s = Math.min(window.innerWidth / W, window.innerHeight / H);
    canvas.style.width = Math.floor(W * s) + 'px';
    canvas.style.height = Math.floor(H * s) + 'px';
    canvas.width = Math.round(W * s * dpr);
    canvas.height = Math.round(H * s * dpr);
    PP.pixelScale = canvas.width / W;
  }

  function toLogical(e) {
    var rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) * W / rect.width, y: (e.clientY - rect.top) * H / rect.height };
  }

  function cellAt(p) {
    if (p.y < GRID_Y || p.x < 0 || p.x >= W) return null;
    var r = Math.floor((p.y - GRID_Y) / CH), c = Math.floor(p.x / CW);
    if (r < 0 || r >= LF.ROWS || c < 0 || c >= LF.COLS) return null;
    return { r: r, c: c };
  }

  function locked() { return bBusy || G.over || laneQ.length >= 2; }

  canvas.addEventListener('pointerdown', function (e) {
    if (LF.ui.panelShowing()) return;
    var p = toLogical(e), cell;
    if (p.x >= BTN.x - 6 && p.y >= GRID_Y + 6 * CH) { C.setMode((T.mode + 1) % T.modes.length); return; }
    if (locked()) return;
    cell = cellAt(p);
    if (!cell || G.grid[cell.r][cell.c] === null) return;
    drag = { r: cell.r, c: cell.c, x0: p.x, y0: p.y, done: false };
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', function (e) {
    if (!drag || drag.done || locked()) return;
    var p = toLogical(e), dx = p.x - drag.x0, dy = p.y - drag.y0, nr = drag.r, nc = drag.c;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < CW / 3) return;
    if (Math.abs(dx) > Math.abs(dy)) nc += dx > 0 ? 1 : -1;
    else nr += dy > 0 ? 1 : -1;
    drag.done = true;
    if (nr < 0 || nr >= LF.ROWS || nc < 0 || nc >= LF.COLS || G.grid[nr][nc] === null) return;
    sel = null;
    attemptSwap(drag.r, drag.c, nr, nc);
  });

  canvas.addEventListener('pointerup', function () {
    var d = drag, cell, s;
    drag = null;
    if (!d || d.done || locked()) return;
    cell = { r: d.r, c: d.c };
    if (sel && sel.r === cell.r && sel.c === cell.c) { sel = null; return; }
    if (sel && Math.abs(sel.r - cell.r) + Math.abs(sel.c - cell.c) === 1) {
      s = sel;
      sel = null;
      attemptSwap(s.r, s.c, cell.r, cell.c);
      return;
    }
    sel = cell;
  });

  canvas.addEventListener('pointercancel', function () { drag = null; });

  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(tick);
})();
