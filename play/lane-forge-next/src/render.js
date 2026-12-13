LF.ui = {};

(function () {
  var W = 360, H = 664, LANE_TOP = 50, LANE_BOTTOM = 264, LANE_H = (LANE_BOTTOM - LANE_TOP) / 6;
  var ENT_Y = 264, ENT_H = 28, GRID_Y = 292, CW = 60, CH = 58;
  var BG = '#f4ecd8', INK = '#3b2f22';
  var TINT = {};
  var COLOURS = { enemy: '#c23b3b' };
  LF.TILES.forEach(function (t) { TINT[t.id] = t.tint; COLOURS[t.id] = t.colour; });
  var canvas = document.getElementById('view');
  var ctx = canvas.getContext('2d');
  var sprites = {};
  LF.TILES.map(function (t) { return t.sprite; }).concat(['enemy']).forEach(function (name) {
    var img = new Image();
    img.onload = function () {
      sprites[name] = tintCopy(img, COLOURS[name]);
      if (name === 'bow') sprites.bowInk = tintCopy(img, INK);
    };
    img.src = 'assets/' + name + '.png';
  });

  var busy = false, steps = [], stepIdx = 0, stepT0 = 0, floats = [], sel = null, drag = null;
  var G = null;

  LF.ui.startBattleView = function (game) {
    G = game;
    busy = false;
    steps = [];
    floats = [];
    sel = null;
    drag = null;
  };

  function lerp(a, b, k) { return a + (b - a) * k; }

  function cloneLanes(lanes) {
    return lanes.map(function (col) {
      return col.map(function (u) { return u ? Object.assign({}, u) : null; });
    });
  }
  function cloneEnt(ent) {
    return ent.map(function (e) {
      return { S: e.S, B: e.B, H: e.H || 0, L: e.L || 0, body: e.body ? Object.assign({}, e.body) : null };
    });
  }
  function cloneTel(t) { return t.map(function (x) { return Object.assign({}, x); }); }

  function replayLane(snap, ev) {
    var L = snap.lanes, E = snap.entrance;
    var u, m, t, e, i;
    if (ev.type === 'unit') {
      u = LF.makeUnit(ev.n, ev.S, ev.B, ev.H, ev.L);
      m = E[ev.col].body;
      E[ev.col].body = m ? LF.makeUnit(m.n + u.n, m.S + u.S, m.B + u.B, (m.H || 0) + u.H, (m.L || 0) + u.L) : u;
    } else if (ev.type === 'enter') {
      L[ev.col][LF.ROWS - 1] = E[ev.col].body;
      E[ev.col].body = null;
    } else if (ev.type === 'step' || ev.type === 'enemyStep') {
      L[ev.col][ev.to] = L[ev.col][ev.from];
      L[ev.col][ev.from] = null;
    } else if (ev.type === 'leave' || ev.type === 'breach' || ev.type === 'kill') {
      L[ev.col][ev.row] = null;
    } else if (ev.type === 'gateHit') {
      L[ev.col][0] = null;
    } else if (ev.type === 'hit') {
      t = L[ev.col][ev.row];
      if (t) t.n -= ev.dmg;
    } else if (ev.type === 'clash') {
      t = L[ev.col][ev.rowA];
      e = L[ev.col][ev.rowB];
      if (t) { t.n = ev.squadAfter.n; t.S = ev.squadAfter.S; t.B = ev.squadAfter.B; t.H = ev.squadAfter.H; t.L = ev.squadAfter.L; }
      if (e) e.n = ev.enemyAfter;
      if (ev.killedA) L[ev.col][ev.rowA] = null;
      if (ev.killedB) L[ev.col][ev.rowB] = null;
    } else if (ev.type === 'volley') {
      t = L[ev.col][ev.rowB];
      if (t) { t.n = ev.squadAfter.n; t.S = ev.squadAfter.S; t.B = ev.squadAfter.B; t.H = ev.squadAfter.H; t.L = ev.squadAfter.L; }
      if (ev.killed) L[ev.col][ev.rowB] = null;
    } else if (ev.type === 'charge') {
      ev.hits.forEach(function (h) {
        e = L[ev.col][h.row];
        if (!e) return;
        if (h.killed) {
          L[ev.col][h.row] = null;
        } else {
          e.n -= h.dmg;
          e.stun = true;
        }
      });
    } else if (ev.type === 'unstun') {
      e = L[ev.col][ev.row];
      if (e) e.stun = false;
    } else if (ev.type === 'spawn') {
      for (i = 0; i < snap.telegraphs.length; i++) {
        if (snap.telegraphs[i].col === ev.col) {
          t = snap.telegraphs.splice(i, 1)[0];
          L[ev.col][0] = { side: 'enemy', kind: t.kind, n: t.n, max: t.n, stun: false, rest: false };
          break;
        }
      }
    }
  }

  function cloneSnap(s) {
    return { lanes: cloneLanes(s.lanes), entrance: cloneEnt(s.entrance), telegraphs: cloneTel(s.telegraphs) };
  }

  function chargeStep(ev, before) {
    return { dur: 420, view: function (t) {
      var p = LF.ROWS - (LF.ROWS + 0.5) * t;
      var lanesV = cloneLanes(before.lanes);
      var N = ev.start, texts = [], flash = [];
      ev.hits.forEach(function (h) {
        if (p > h.row) return;
        N = h.nAfter;
        flash.push({ col: ev.col, row: h.row, alpha: 0.5 });
        if (ev.rider && h.dmg > 0) {
          texts.push({ x: ev.col * CW + CW / 2, y: LANE_TOP + h.row * LANE_H + 6, text: '-' + h.dmg });
        }
        if (h.killed) {
          lanesV[ev.col][h.row] = null;
        } else if (lanesV[ev.col][h.row]) {
          lanesV[ev.col][h.row].n -= h.dmg;
          lanesV[ev.col][h.row].stun = true;
        }
      });
      return {
        grid: G.grid, lanes: lanesV, entrance: before.entrance, telegraphs: before.telegraphs,
        charge: { col: ev.col, row: p, rider: ev.rider, n: N }, flash: flash, texts: texts
      };
    } };
  }

  function startMove(r1, c1, r2, c2) {
    var pre = {
      grid: LF.copyGrid(G.grid), lanes: cloneLanes(G.lanes),
      entrance: cloneEnt(G.entrance), telegraphs: cloneTel(G.telegraphs)
    };
    var events = LF.applyMove(G, r1, c1, r2, c2);
    window.G = G;
    var cur = LF.copyGrid(pre.grid);
    var tmp = cur[r1][c1];
    cur[r1][c1] = cur[r2][c2];
    cur[r2][c2] = tmp;
    var list = [{ dur: 120, view: function (t) {
      return { grid: pre.grid, swap: { r1: r1, c1: c1, r2: r2, c2: c2, k: t },
        lanes: pre.lanes, entrance: pre.entrance, telegraphs: pre.telegraphs };
    } }];
    var snap = cloneSnap(pre);
    var chain = 0;
    events.forEach(function (ev) {
      if (ev.type === 'clear') {
        var before = LF.copyGrid(cur);
        var skip = {};
        ev.cells.forEach(function (x) { skip[x.r + ',' + x.c] = true; });
        list.push({ dur: chain === 0 ? 160 : 100, view: function (t) {
          return { grid: before, skip: skip, clearing: ev.cells, k: t,
            lanes: pre.lanes, entrance: pre.entrance, telegraphs: pre.telegraphs };
        } });
      } else if (ev.type === 'fall') {
        var moves = ev.moves;
        chain++;
        list.push({ dur: chain === 1 ? 180 : 120, view: function (t) {
          return { fallMoves: moves, k: 1 - (1 - t) * (1 - t),
            lanes: pre.lanes, entrance: pre.entrance, telegraphs: pre.telegraphs };
        } });
        cur = LF.copyGrid(ev.grid);
      } else if (ev.type === 'unit') {
        replayLane(snap, ev);
      }
    });
    snap.entrance.forEach(function (e, c) {
      e.S = G.entrance[c].S;
      e.B = G.entrance[c].B;
      e.H = G.entrance[c].H || 0;
      e.L = G.entrance[c].L || 0;
    });

    list.push({ dur: 120, view: {
      grid: G.grid, lanes: pre.lanes, telegraphs: pre.telegraphs,
      entrance: cloneEnt(snap.entrance)
    } });

    events.forEach(function (ev) {
      if (ev.type !== 'charge') return;
      list.push(chargeStep(ev, cloneSnap(snap)));
      replayLane(snap, ev);
    });

    [1, 2, 3, 4].forEach(function (phase) {
      var pe = events.filter(function (ev) { return ev.phase === phase; });
      if (pe.length === 0) return;
      var beforeLanes = cloneLanes(snap.lanes);
      var beforeEnt = cloneEnt(snap.entrance);
      var beforeTel = cloneTel(snap.telegraphs);
      var moving = [], flash = [], hits = [], beat = false;
      var fromCells = {}, spawnCols = {}, enterCols = {};
      pe.forEach(function (ev) {
        var tel;
        if (ev.type === 'step' || ev.type === 'enemyStep') {
          moving.push({ obj: beforeLanes[ev.col][ev.from], col: ev.col, from: ev.from, to: ev.to });
          fromCells[ev.col + ',' + ev.from] = true;
        } else if (ev.type === 'enter') {
          moving.push({ obj: beforeEnt[ev.col].body, col: ev.col, from: LF.ROWS, to: LF.ROWS - 1 });
          enterCols[ev.col] = true;
        } else if (ev.type === 'spawn') {
          tel = beforeTel.filter(function (x) { return x.col === ev.col; })[0];
          moving.push({ obj: { side: 'enemy', kind: tel.kind, n: tel.n, max: tel.n, stun: false, rest: false }, col: ev.col, from: -1, to: 0 });
          spawnCols[ev.col] = true;
        } else if (ev.type === 'leave' || ev.type === 'breach' || ev.type === 'kill') {
          moving.push({ obj: beforeLanes[ev.col][ev.row], col: ev.col, from: ev.row,
            to: ev.type === 'leave' ? -1 : (ev.type === 'breach' ? LF.ROWS : ev.row),
            still: ev.type === 'kill' });
          fromCells[ev.col + ',' + ev.row] = true;
        } else if (ev.type === 'hit') {
          flash.push({ col: ev.col, row: ev.row });
          hits.push(ev);
        } else if (ev.type === 'clash') {
          flash.push({ col: ev.col, row: ev.rowA });
          flash.push({ col: ev.col, row: ev.rowB });
          if (ev.spearDealt > 0) {
            flash.push({ col: ev.col, row: ev.rowB, rgb: '110,160,255' });
            beat = true;
          }
          hits.push(ev);
        } else if (ev.type === 'volley') {
          flash.push({ col: ev.col, row: ev.rowA, rgb: '255,150,60' });
          flash.push({ col: ev.col, row: ev.rowB });
          beat = true;
          hits.push(ev);
        } else if (ev.type === 'gateHit') {
          moving.push({ obj: beforeLanes[ev.col][0], col: ev.col, from: 0, to: -1 });
          fromCells[ev.col + ',0'] = true;
          hits.push(ev);
        }
        replayLane(snap, ev);
      });

      var staticLanes = cloneLanes(beforeLanes);
      Object.keys(fromCells).forEach(function (key) {
        var p = key.split(',');
        staticLanes[+p[0]][+p[1]] = null;
      });
      var staticEnt = cloneEnt(beforeEnt);
      Object.keys(enterCols).forEach(function (c) { staticEnt[c].body = null; });
      var staticTel = beforeTel.filter(function (x) { return !spawnCols[x.col]; });

      list.push({ dur: beat ? 320 : 160, hits: hits, view: function (t) {
        return {
          grid: G.grid, lanes: staticLanes, entrance: staticEnt, telegraphs: staticTel,
          moving: moving.map(function (m) {
            return { obj: m.obj, col: m.col, row: m.still ? m.from : lerp(m.from, m.to, t), alpha: 1 };
          }),
          flash: flash.map(function (f) { return { col: f.col, row: f.row, rgb: f.rgb, alpha: 0.5 * (1 - t) }; })
        };
      } });
    });

    var total = list.reduce(function (sum, st) { return sum + st.dur; }, 0);
    if (total > 1500) list.forEach(function (st) { st.dur = Math.max(60, st.dur * 1500 / total); });
    steps = list;
    stepIdx = 0;
    stepT0 = performance.now();
    floats = [];
    busy = true;
  }

  function startBounce(r1, c1, r2, c2) {
    steps = [{ dur: 240, view: function (t) {
      var k = t < 0.5 ? t * 2 : (1 - t) * 2;
      return { grid: G.grid, swap: { r1: r1, c1: c1, r2: r2, c2: c2, k: k },
        lanes: G.lanes, entrance: G.entrance, telegraphs: G.telegraphs };
    } }];
    stepIdx = 0;
    stepT0 = performance.now();
    busy = true;
  }

  function attemptSwap(r1, c1, r2, c2) {
    if (busy || G.over) return;
    if (LF.isLegalSwap(G, r1, c1, r2, c2)) startMove(r1, c1, r2, c2);
    else startBounce(r1, c1, r2, c2);
  }

  var BLOCK_COLOUR = '#1d6f6a', SPEAR_COLOUR = '#2a5db0';

  function addFloat(ev, now) {
    var cx;
    if (ev.type === 'hit') {
      floats.push({ x: ev.col * CW + CW / 2, y: LANE_TOP + ev.row * LANE_H + 6, text: '-' + ev.dmg, born: now });
    } else if (ev.type === 'clash') {
      cx = ev.col * CW + CW / 2;
      floats.push({ x: cx, y: LANE_TOP + ev.rowA * LANE_H + 6, text: '-' + ev.fallen, born: now });
      floats.push({ x: cx, y: LANE_TOP + ev.rowB * LANE_H + 6, text: '-' + ev.amount, born: now });
      if (ev.spearDealt > 0) {
        floats.push({ x: cx, y: LANE_TOP + ev.rowB * LANE_H + 19, text: 'spear -' + ev.spearDealt, born: now, colour: SPEAR_COLOUR });
      }
      if (ev.soaked > 0) {
        floats.push({ x: cx, y: LANE_TOP + ev.rowA * LANE_H + 19, text: 'block ' + ev.soaked, born: now, colour: BLOCK_COLOUR });
      }
    } else if (ev.type === 'volley') {
      cx = ev.col * CW + CW / 2;
      floats.push({ x: cx, y: LANE_TOP + ev.rowA * LANE_H + 19, text: 'volley ' + ev.hits, born: now, colour: '#a8531e' });
      if (ev.fallen > 0) floats.push({ x: cx, y: LANE_TOP + ev.rowB * LANE_H + 6, text: '-' + ev.fallen, born: now });
      if (ev.soaked > 0) floats.push({ x: cx, y: LANE_TOP + ev.rowB * LANE_H + 19, text: 'block ' + ev.soaked, born: now, colour: BLOCK_COLOUR });
    } else if (ev.type === 'gateHit') {
      floats.push({ x: ev.col * CW + CW / 2, y: LANE_TOP + 6, text: '-' + ev.dmg, born: now });
    }
  }

  function advance(now) {
    while (busy && now - stepT0 >= steps[stepIdx].dur) {
      stepT0 += steps[stepIdx].dur;
      stepIdx++;
      if (stepIdx >= steps.length) {
        busy = false;
        steps = [];
        if (G.over) LF.ui.onBattleEnd();
        break;
      }
      if (steps[stepIdx].hits) steps[stepIdx].hits.forEach(function (h) { addFloat(h, stepT0); });
    }
  }

  function drawSprite(name, x, y, size) {
    if (sprites[name]) ctx.drawImage(sprites[name], x, y, size, size);
  }

  function drawTile(kind, x, y, alpha) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = TINT[kind];
    ctx.fillRect(x + 2, y + 2, CW - 4, CH - 4);
    drawSprite(kind, x + (CW - 40) / 2, y + (CH - 40) / 2, 40);
    ctx.globalAlpha = 1;
  }

  function drawGrid(v) {
    var g = v.grid, r, c, key, k;
    if (v.fallMoves) {
      k = v.k;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, GRID_Y, W, H - GRID_Y);
      ctx.clip();
      v.fallMoves.forEach(function (m) {
        drawTile(m.kind, m.c * CW, GRID_Y + lerp(m.from, m.to, k) * CH, 1);
      });
      ctx.restore();
      return;
    }
    var moving = {};
    var skip = v.skip || {};
    if (v.swap) {
      moving[v.swap.r1 + ',' + v.swap.c1] = true;
      moving[v.swap.r2 + ',' + v.swap.c2] = true;
    }
    for (r = 0; r < LF.ROWS; r++) {
      for (c = 0; c < LF.COLS; c++) {
        key = r + ',' + c;
        if (moving[key] || skip[key]) continue;
        drawTile(g[r][c], c * CW, GRID_Y + r * CH, 1);
      }
    }
    if (v.clearing) {
      k = v.k;
      v.clearing.forEach(function (x) {
        var s = 1 - 0.6 * k;
        var cx = x.c * CW + CW / 2;
        var cy = GRID_Y + x.r * CH + CH / 2 + (ENT_Y + ENT_H / 2 - (GRID_Y + x.r * CH + CH / 2)) * k;
        var w = (CW - 4) * s, h = (CH - 4) * s;
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = TINT[x.kind];
        ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
        drawSprite(x.kind, cx - 20 * s, cy - 20 * s, 40 * s);
        ctx.globalAlpha = 1;
      });
    }
    if (v.swap) {
      var sw = v.swap;
      drawTile(g[sw.r1][sw.c1], lerp(sw.c1 * CW, sw.c2 * CW, sw.k), lerp(GRID_Y + sw.r1 * CH, GRID_Y + sw.r2 * CH, sw.k), 1);
      drawTile(g[sw.r2][sw.c2], lerp(sw.c2 * CW, sw.c1 * CW, sw.k), lerp(GRID_Y + sw.r2 * CH, GRID_Y + sw.r1 * CH, sw.k), 1);
    }
    if (sel && !busy) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.strokeRect(sel.c * CW + 2, GRID_Y + sel.r * CH + 2, CW - 4, CH - 4);
    }
  }

  function tintCopy(img, colour) {
    var cv = document.createElement('canvas');
    cv.width = img.naturalWidth;
    cv.height = img.naturalHeight;
    var cx = cv.getContext('2d');
    cx.drawImage(img, 0, 0);
    cx.globalCompositeOperation = 'source-in';
    cx.fillStyle = colour;
    cx.fillRect(0, 0, cv.width, cv.height);
    return cv;
  }

  function drawLaneObj(u, x, y) {
    var base = ctx.globalAlpha;
    if (u.side === 'enemy') {
      ctx.globalAlpha = base * (u.stun ? 0.55 : 1);
      ctx.fillStyle = u.kind === 'brute' ? 'rgba(200,60,60,0.6)' : 'rgba(200,60,60,0.35)';
      ctx.fillRect(x + 1, y + 1, CW - 2, LANE_H - 2);
      if (u.kind === 'brute') drawBrute(u, x, y);
      else drawGrunt(u, x, y);
      if (u.stun) {
        ctx.font = 'bold 9px Verdana, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillStyle = INK;
        ctx.fillText('stun', x + CW - 3, y + LANE_H - 3);
      }
    } else {
      ctx.fillStyle = 'rgba(70,150,90,0.22)';
      ctx.fillRect(x + 1, y + 1, CW - 2, LANE_H - 2);
      drawSquad(u, x, y);
    }
    ctx.globalAlpha = base;
  }

  function drawGrunt(u, x, y) {
    var i, px, py, archer = u.kind === 'archer';
    if (u.n > 8) {
      drawSprite('enemy', x + 3, y + (LANE_H - 16) / 2, 16);
      if (archer) drawSprite('bowInk', x + 10, y + (LANE_H - 16) / 2 + 6, 12);
      ctx.font = 'bold 16px Verdana, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = INK;
      ctx.fillText(String(u.n), x + 22, y + LANE_H / 2 + 6);
      return;
    }
    for (i = 0; i < u.n; i++) {
      px = x + 1 + (i % 4) * 14;
      py = y + 1 + Math.floor(i / 4) * 17;
      drawSprite('enemy', px, py, 16);
      if (archer) drawSprite('bowInk', px + 5, py + 5, 12);
    }
  }

  function drawBrute(u, x, y) {
    var frac = Math.max(0, Math.min(1, u.n / u.max));
    drawSprite('enemy', x + 2, y + (LANE_H - 24) / 2, 24);
    ctx.font = 'bold 14px Verdana, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.fillText(String(u.n), x + 30, y + 15);
    ctx.fillStyle = '#4a3b2c';
    ctx.fillRect(x + 30, y + 21, 26, 5);
    ctx.fillStyle = '#ffd9a0';
    ctx.fillRect(x + 30, y + 21, 26 * frac, 5);
    if (u.rest) {
      ctx.font = 'bold 9px Verdana, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = INK;
      ctx.fillText('zz', x + CW - 3, y + 10);
    }
  }

  function drawSquad(u, x, y) {
    var H = u.H || 0, L = u.L || 0;
    var plain = u.n - H - u.S - L - u.B;
    var entries, cx, cy, kinds, px, py, idx;
    if (u.n > 8) {
      entries = [['shield', H], ['sword', u.S], ['person', plain], ['spear', L], ['bow', u.B]].filter(function (e) { return e[1] > 0; });
      if (entries.length > 3) {
        ctx.font = 'bold 9px Verdana, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillStyle = INK;
        entries.forEach(function (e, i) {
          var sx = x + 2 + (i % 3) * 19.5, sy = y + 2 + Math.floor(i / 3) * 17;
          drawSprite('person', sx, sy, 10);
          if (e[0] !== 'person') drawSprite(e[0], sx + 3, sy + 3, 7);
          ctx.fillText(String(e[1]), sx + 10.5, sy + 9);
        });
        return;
      }
      cx = x + 3;
      cy = y + (LANE_H - 11) / 2;
      ctx.font = 'bold 11px Verdana, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = INK;
      entries.forEach(function (e) {
        var label = String(e[1]);
        drawSprite('person', cx, cy, 11);
        if (e[0] !== 'person') drawSprite(e[0], cx + 4, cy + 4, 8);
        ctx.fillText(label, cx + 13, cy + 9);
        cx += 13 + ctx.measureText(label).width + 4;
      });
      return;
    }
    kinds = [];
    for (idx = 0; idx < H; idx++) kinds.push('shield');
    for (idx = 0; idx < u.S; idx++) kinds.push('sword');
    for (idx = 0; idx < plain; idx++) kinds.push(null);
    for (idx = 0; idx < L; idx++) kinds.push('spear');
    for (idx = 0; idx < u.B; idx++) kinds.push('bow');
    kinds.forEach(function (k, i) {
      px = x + 1 + (i % 4) * 13.6;
      py = y + 1 + Math.floor(i / 4) * 17;
      drawSprite('person', px, py, 17);
      if (k) drawSprite(k, px + 6, py + 6, 10);
    });
  }

  function drawLanes(v) {
    var c, r, x, y, u;
    for (c = 0; c < LF.COLS; c++) {
      for (r = 0; r < LF.LANE_LEN; r++) {
        x = c * CW;
        y = LANE_TOP + r * LANE_H;
        ctx.fillStyle = 'rgba(59,47,34,0.06)';
        ctx.fillRect(x + 1, y + 1, CW - 2, LANE_H - 2);
        u = v.lanes[c][r];
        if (u) drawLaneObj(u, x, y);
      }
    }
    (v.moving || []).forEach(function (m) {
      ctx.globalAlpha = m.alpha;
      drawLaneObj(m.obj, m.col * CW, LANE_TOP + m.row * LANE_H);
      ctx.globalAlpha = 1;
    });
    (v.flash || []).forEach(function (f) {
      ctx.fillStyle = 'rgba(' + (f.rgb || '255,230,140') + ',' + f.alpha + ')';
      ctx.fillRect(f.col * CW + 1, LANE_TOP + f.row * LANE_H + 1, CW - 2, LANE_H - 2);
    });
    if (v.charge) {
      var ch = v.charge;
      var cx = ch.col * CW, cy = LANE_TOP + ch.row * LANE_H;
      drawSprite('dragon', cx + 4, cy + (LANE_H - 24) / 2, 24);
      if (ch.rider) drawSprite('person', cx + 2, cy - 4, 13);
      ctx.font = 'bold 16px Verdana, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = INK;
      ctx.fillText(String(ch.n), cx + 32, cy + LANE_H / 2 + 6);
    }
    (v.texts || []).forEach(function (tx) {
      ctx.font = 'bold 11px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#b03030';
      ctx.fillText(tx.text, tx.x, tx.y);
    });
    v.telegraphs.forEach(function (t) {
      var brute = t.kind === 'brute';
      var x0 = t.col * CW;
      ctx.fillStyle = 'rgba(200,60,60,0.18)';
      ctx.fillRect(x0 + 1, LANE_TOP - 27, CW - 2, 24);
      ctx.globalAlpha = brute ? 0.5 : 0.6;
      if (brute) drawSprite('enemy', x0 + 3, LANE_TOP - 25, 24);
      else drawSprite('enemy', x0 + 3, LANE_TOP - 22, 16);
      if (t.kind === 'archer') drawSprite('bowInk', x0 + 8, LANE_TOP - 17, 12);
      ctx.globalAlpha = 1;
      ctx.font = 'bold 11px Verdana, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = INK;
      ctx.fillText(String(t.n), x0 + (brute ? 30 : 22), LANE_TOP - 9);
    });
  }

  function drawEntrance(v) {
    var c, x, y, body, e, spares, sx, sy;
    for (c = 0; c < LF.COLS; c++) {
      x = c * CW;
      y = ENT_Y;
      ctx.fillStyle = 'rgba(59,47,34,0.1)';
      ctx.fillRect(x + 1, y + 1, CW - 2, ENT_H - 2);
      body = v.entrance[c].body;
      if (body) {
        drawSprite('person', x + 2, y + 5, 16);
        ctx.font = 'bold 10px Verdana, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillStyle = INK;
        ctx.fillText(String(body.n), x + 19, y + 17);
      }
      e = v.entrance[c];
      spares = [['shield', e.H || 0], ['sword', e.S], ['spear', e.L || 0], ['bow', e.B]].filter(function (sp) { return sp[1] > 0; });
      ctx.font = spares.length > 2 ? '9px Georgia' : '10px Georgia';
      ctx.textAlign = 'left';
      ctx.fillStyle = INK;
      spares.forEach(function (sp, i) {
        if (spares.length > 2) {
          sx = x + 32 + (i % 2) * 14;
          sy = y + 1 + Math.floor(i / 2) * 13;
          drawSprite(sp[0], sx, sy, 8);
          ctx.fillText(String(sp[1]), sx + 9, sy + 8);
        } else {
          sy = y + 1 + i * 13;
          drawSprite(sp[0], x + 33, sy, 12);
          ctx.fillText(String(sp[1]), x + 47, sy + 10);
        }
      });
    }
  }

  function drawLoadout() {
    var items = ['person', 'sword', 'bow', 'dragon', 'shield', 'spear']
      .filter(function (k) { return window.RUN.weights[k] > 0; })
      .map(function (k) { return [k, window.RUN.weights[k]]; });
    var spacing = (W - 60) / items.length;
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    items.forEach(function (it, i) {
      var x = 8 + i * spacing;
      drawSprite(it[0], x, 646, 14);
      ctx.font = 'bold 12px Georgia';
      ctx.fillText(String(it[1]), x + 18, 657);
    });
    ctx.font = '9px Georgia';
    ctx.textAlign = 'right';
    ctx.fillText(LF.MELEE[window.RUN.melee].label + ' \u00b7 ' + LF.RANGED[window.RUN.ranged].label, W - 6, 657);
  }

  function drawHud() {
    var i, shown = Math.min(9, G.config.lives);
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.font = '11px Georgia';
    ctx.fillText('Step ' + window.RUN.step + '/' + LF.MAP.steps + ' \u00b7 Turn ' + G.turn, 8, 17);
    if (G.config.type === 'gate') {
      ctx.fillText('Gate', 136, 17);
      ctx.fillStyle = '#4a3b2c';
      ctx.fillRect(160, 9, 60, 10);
      ctx.fillStyle = '#c23b3b';
      ctx.fillRect(160, 9, 60 * Math.max(0, G.gateHp) / G.config.gateHp, 10);
      ctx.fillStyle = INK;
      ctx.fillText(String(G.gateHp), 224, 17);
      if (G.config.turnLimit) ctx.fillText(Math.max(0, G.config.turnLimit - G.turn) + ' turns', 252, 17);
    } else {
      ctx.textAlign = 'center';
      ctx.fillText('Hold ' + Math.max(0, G.config.turns - G.turn) + ' more turns', 186, 17);
    }
    for (i = 0; i < shown; i++) {
      ctx.beginPath();
      ctx.arc(W - 12 - i * 13, 12, 5, 0, Math.PI * 2);
      if (i < G.lives) {
        ctx.fillStyle = INK;
        ctx.fill();
      } else {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
  }

  function drawFloats(now) {
    floats = floats.filter(function (f) { return now - f.born < 700; });
    floats.forEach(function (f) {
      var age = now - f.born;
      ctx.globalAlpha = 1 - age / 700;
      ctx.fillStyle = f.colour || '#8a1c1c';
      ctx.font = 'bold 13px Georgia';
      ctx.textAlign = 'center';
      ctx.fillText(f.text, f.x, f.y - age * 0.03);
    });
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    advance(now);
    var v;
    if (busy) {
      var st = steps[stepIdx];
      var t = Math.min(1, (now - stepT0) / st.dur);
      v = typeof st.view === 'function' ? st.view(t) : st.view;
    } else {
      v = { grid: G.grid, lanes: G.lanes, entrance: G.entrance, telegraphs: G.telegraphs };
    }
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);
    drawHud();
    drawLanes(v);
    drawEntrance(v);
    drawLoadout();
    drawGrid(v, now);
    drawFloats(now);
    requestAnimationFrame(frame);
  }

  function resize() {
    var dpr = window.devicePixelRatio || 1;
    var s = Math.min(window.innerWidth / W, window.innerHeight / H);
    canvas.style.width = Math.floor(W * s) + 'px';
    canvas.style.height = Math.floor(H * s) + 'px';
    canvas.width = Math.round(W * s * dpr);
    canvas.height = Math.round(H * s * dpr);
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

  canvas.addEventListener('pointerdown', function (e) {
    if (busy || G.over || LF.ui.panelShowing()) return;
    var p = toLogical(e);
    var cell = cellAt(p);
    if (!cell) return;
    drag = { r: cell.r, c: cell.c, x0: p.x, y0: p.y, done: false };
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', function (e) {
    if (!drag || drag.done || busy) return;
    var p = toLogical(e);
    var dx = p.x - drag.x0, dy = p.y - drag.y0;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < CW / 3) return;
    var nr = drag.r, nc = drag.c;
    if (Math.abs(dx) > Math.abs(dy)) nc += dx > 0 ? 1 : -1;
    else nr += dy > 0 ? 1 : -1;
    drag.done = true;
    if (nr < 0 || nr >= LF.ROWS || nc < 0 || nc >= LF.COLS) return;
    sel = null;
    attemptSwap(drag.r, drag.c, nr, nc);
  });

  canvas.addEventListener('pointerup', function () {
    var d = drag;
    drag = null;
    if (!d || d.done || busy || G.over) return;
    var cell = { r: d.r, c: d.c };
    if (sel && sel.r === cell.r && sel.c === cell.c) { sel = null; return; }
    if (sel && Math.abs(sel.r - cell.r) + Math.abs(sel.c - cell.c) === 1) {
      var s = sel;
      sel = null;
      attemptSwap(s.r, s.c, cell.r, cell.c);
      return;
    }
    sel = cell;
  });

  canvas.addEventListener('pointercancel', function () { drag = null; });

  window.addEventListener('resize', resize);
  resize();
  requestAnimationFrame(frame);
})();
