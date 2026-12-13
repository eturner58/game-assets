/* LF.match - what a match shows while the grid resolves: tiles that flash and swell, paper confetti, the product
   (soldier or weapon) that appears large and flies to its lane, the combo counter and a light screen shake.
   Effects are timed overlays on the absolute clock; every draw is guarded so an unknown tile kind falls back to a plain disc. */
LF.match = (function () {
  var M = {}, S = LF.stage, A = LF.art, W = 360, CW = S.CW, GRID_Y = 292, CH = 58, ENT_Y = S.ENT_Y, ENT_H = S.ENT_H;
  var list = [], shakes = [];

  M.reset = function () { list = []; shakes = []; };

  function key(x) { return x.r + ',' + x.c; }

  /* the matches inside one clear: from LF.findMatches on the grid that was cleared, else rebuilt from the cells */
  /* a stick or rock match in its base form builds the base: its product is stakes or rocks, not a weapon */
  var G_CFG = null;
  function baseOf(kind, cfg) {
    if (!cfg) return null;
    if (kind === 'sword' && cfg.baseMelee) return 'stakes';
    if (kind === 'bow' && cfg.baseRanged) return 'rocks';
    return null;
  }

  M.matches = function (grid, cells, cfg) {
    var groups = null, total = 0, out, shards = [];
    G_CFG = cfg;
    try {
      groups = LF.findMatches(grid, cfg);
      groups.forEach(function (g) { total += g.cells.length; });
      if (total !== cells.length) {
        /* rubble next to a match crumbles without being matched: the cells no group claims are the shattered ones */
        shards = cells.filter(function (x) { return !groups.some(function (g) { return g.cells.some(function (y) { return key(y) === key(x); }); }); });
        if (!(shards.length > 0 && total + shards.length === cells.length && shards.every(function (x) { return x.kind === 'rubble'; }))) groups = null;
      }
    } catch (e) { groups = null; }
    if (groups) {
      out = groups.map(function (g) {
        var mult = 1;
        try { mult = LF.groupMultiplier(g, cfg) || 1; } catch (e) { mult = 1; }
        return { kind: g.kind, cells: g.cells, shape: g.shape || 'mixed', count: g.cells.length * mult, base: baseOf(g.kind, cfg) };
      });
      shards.forEach(function (x) { out.push({ kind: 'rubble', cells: [x], shape: 'shatter', count: 1, shatter: true }); });
    } else out = components(cells);
    out.forEach(function (m) {
      var sr = 0, sc = 0;
      m.cells.forEach(function (x) { sr += x.r; sc += x.c; });
      m.cx = (sc / m.cells.length) * CW + CW / 2;
      m.cy = GRID_Y + (sr / m.cells.length) * CH + CH / 2;
      m.col = Math.max(0, Math.min(LF.COLS - 1, Math.round(sc / m.cells.length)));
      m.big = !m.shatter && (m.cells.length >= 4 || (m.shape !== 'line3' && m.shape !== 'mixed'));
    });
    return out;
  };

  function components(cells) {
    var seen = {}, out = [];
    cells.forEach(function (s) {
      var stack = [s], comp = [];
      if (seen[key(s)]) return;
      seen[key(s)] = true;
      while (stack.length) {
        var x = stack.pop();
        comp.push(x);
        cells.forEach(function (y) {
          if (!seen[key(y)] && y.kind === x.kind && Math.abs(y.r - x.r) + Math.abs(y.c - x.c) === 1) { seen[key(y)] = true; stack.push(y); }
        });
      }
      out.push({ kind: s.kind, cells: comp, shape: 'mixed', count: comp.length, base: baseOf(s.kind, G_CFG) });
    });
    return out;
  }

  function easeBack(u) { var c = 2.2; u = S.clamp(u, 0, 1) - 1; return 1 + (c + 1) * u * u * u + c * u * u; }

  function add(t0, t1, fn) { list.push({ t0: t0, t1: t1, fn: fn }); }

  /* confetti: small paper rectangles in the tile colour */
  function confetti(t0, m, step, o) {
    var colour = A.tileColour(m.kind), parts = [], per = Math.round((m.big ? 14 : 8) * (o.fire ? Math.min(2.2, 1 + 0.3 * step) : 0.6)), life = 620 * (o.fire ? 1 : 0.6);
    m.cells.forEach(function (x) {
      var px = x.c * CW + CW / 2, py = GRID_Y + x.r * CH + CH / 2, i, a, v;
      for (i = 0; i < per; i++) {
        a = Math.random() * Math.PI * 2;
        v = (0.07 + Math.random() * 0.12) * (m.big ? 1.3 : 1);
        parts.push({ x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.1, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 0.02, w: 4 + Math.random() * 4, h: 3 + Math.random() * 3, light: Math.random() < 0.4 });
      }
    });
    add(t0, t0 + life, function (ctx, k, now) {
      var e = now - t0;
      parts.forEach(function (p) {
        var x = p.x + p.vx * e, y = p.y + p.vy * e + 0.00028 * e * e;
        ctx.save();
        ctx.globalAlpha = 1 - k;
        ctx.translate(x, y);
        ctx.rotate(p.rot + p.spin * e);
        ctx.fillStyle = p.light ? '#fff7dc' : colour;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.strokeStyle = 'rgba(40,28,18,0.55)';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });
    });
  }

  function ring(t0, m, step) {
    var dur = 340, r1 = (m.cells.length >= 5 ? 96 : 70) + 14 * step;
    add(t0, t0 + dur, function (ctx, k) {
      ctx.save();
      ctx.globalAlpha = 0.85 * (1 - k);
      ctx.strokeStyle = '#fff7dc';
      ctx.lineWidth = 5 * (1 - k) + 1;
      ctx.beginPath();
      ctx.arc(m.cx, m.cy, 14 + r1 * S.easeOut(k), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });
  }

  /* bright outline of the matched cells while they swell, so the shape reads */
  function shapeFlash(t0, t1, m) {
    add(t0, t1, function (ctx, k) {
      ctx.save();
      ctx.strokeStyle = '#fff7dc';
      ctx.shadowColor = '#ffe27a';
      ctx.shadowBlur = 10;
      ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(k * Math.PI * 3));
      ctx.lineWidth = 3;
      m.cells.forEach(function (x) { ctx.strokeRect(x.c * CW + 3, GRID_Y + x.r * CH + 3, CW - 6, CH - 6); });
      ctx.restore();
    });
  }

  function drawProduct(ctx, kind, x, y, size, now, base) {
    var name = A.tileArt(kind, window.RUN);
    if (base) {
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = '#fff7dc';
      ctx.beginPath();
      ctx.arc(x, y, size * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = S.INK;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      S.drawBaseIcon(ctx, base, x, y - size * 0.02, size * 0.78);
      return;
    }
    if (kind === 'person') {
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#fff7dc';
      ctx.beginPath();
      ctx.arc(x, y, size * 0.52, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = S.INK;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      S.drawSoldier(ctx, 'bare', x, y + size * 0.42, size * 0.95);
      return;
    }
    A.draw(ctx, name, x - size / 2, y - size * 0.48, size, size * 0.96, A.tileColour(kind));
  }

  /* the product: grows with an overshoot, holds, flies in an arc to the lane, lands with a puff */
  function product(t0, m, T, o) {
    var grow = T.pop, hold = o.hold, fly = T.fly, puff = T.puff, tx = m.col * CW + CW / 2, ty = m.base ? ENT_Y + 2 : ENT_Y + ENT_H / 2;
    var end = t0 + grow + hold + fly + puff, PS = m.psize || 76;
    add(t0, end, function (ctx, k, now) {
      var e = now - t0, u, s, x = m.cx, y = m.cy, size, a = 1;
      if (e < grow) {
        s = easeBack(e / grow);
        size = PS * s;
      } else if (e < grow + hold) {
        size = PS * (1 + 0.04 * Math.sin((e - grow) / 40));
      } else if (e < grow + hold + fly) {
        u = S.ease((e - grow - hold) / fly);
        x = S.lerp(m.cx, tx, u);
        y = S.lerp(m.cy, ty, u) - Math.sin(u * Math.PI) * 34;
        size = S.lerp(PS, 34, u);
      } else {
        u = (e - grow - hold - fly) / puff;
        ctx.save();
        ctx.globalAlpha = 0.75 * (1 - u);
        ctx.fillStyle = '#fff7dc';
        [-1, 0, 1].forEach(function (d) {
          ctx.beginPath();
          ctx.arc(tx + d * 14 * (0.4 + u), ty + 8 - 6 * u, 5 + 7 * u, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();
        return;
      }
      ctx.save();
      ctx.globalAlpha = a;
      drawProduct(ctx, m.kind, x, y, size, now, m.base);
      ctx.restore();
    });
  }

  /* rubble that crumbles beside a match: a small crumble of grey paper */
  function shatter(t0, m) {
    list.push({ t0: t0, t1: t0 + 420, fn: function (ctx, k) {
      var i, a, e = k * 420;
      ctx.save();
      ctx.globalAlpha = 1 - k;
      for (i = 0; i < 7; i++) {
        a = -Math.PI / 2 + (i / 6 - 0.5) * 3;
        ctx.save();
        ctx.translate(m.cx + Math.cos(a) * 0.09 * e, m.cy + Math.sin(a) * 0.09 * e + 0.0004 * e * e);
        ctx.rotate(i + e * 0.01);
        ctx.fillStyle = i % 2 ? '#a89b86' : '#d7ccb6';
        ctx.fillRect(-4, -3, 8, 6);
        ctx.strokeStyle = 'rgba(59,47,34,0.6)';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(-4, -3, 8, 6);
        ctx.restore();
      }
      ctx.restore();
    } });
  }

  /* one cascade step: popAt is the absolute time the tiles pop; flashAt when they start to swell */
  M.spawnStep = function (matches, step, flashAt, popAt, endAt, T, o) {
    matches.forEach(function (m) {
      if (m.shatter) { shatter(popAt, m); return; }
      if (m.kind === 'weeds') return;
      if (m.big) shapeFlash(flashAt, popAt, m);
      confetti(popAt, m, step, o);
      if (m.big || (o.fire && step >= 1)) ring(popAt, m, o.fire ? step : 0);
      if (m.kind === 'hero' || m.cells.length < 2) product(popAt, m, T, o);
      else m.cells.forEach(function (x) {
        product(popAt, Object.assign({}, m, { cells: [x], cx: x.c * CW + CW / 2, cy: GRID_Y + x.r * CH + CH / 2, col: x.c, count: 1, big: false, psize: 56 }), T, o);
      });
    });
    if (step >= 1) {
      add(flashAt, endAt, function (ctx, k, now) {
        var e = now - flashAt, size = Math.min(70, 20 + 7 * step) * (1 + 0.35 * Math.max(0, 1 - e / 260));
        ctx.save();
        ctx.globalAlpha = k > 0.85 ? (1 - k) / 0.15 : 1;
        S.text(ctx, 'x' + (step + 1), 322, GRID_Y + 26, size, step >= 4 ? '#ff9f5a' : '#ffe27a', 'center');
        ctx.restore();
      });
    }
    if (o.fire && step >= 2) {
      add(flashAt, endAt, function (ctx, k, now) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, 0.45 + 0.12 * step) * (0.75 + 0.25 * Math.sin(now / 70)) * (k > 0.8 ? (1 - k) / 0.2 : 1);
        ctx.strokeStyle = '#ffe27a';
        ctx.shadowColor = '#ffb23a';
        ctx.shadowBlur = 8 + 4 * step;
        ctx.lineWidth = 4;
        ctx.strokeRect(2, GRID_Y + 2, W - 4, CH * LF.ROWS - 4);
        ctx.restore();
      });
    }
    if (o.fire && step >= 4) {
      add(popAt, popAt + 260, function (ctx, k) {
        ctx.save();
        ctx.globalAlpha = 0.6 * (1 - k);
        ctx.fillStyle = '#fffbe8';
        ctx.fillRect(0, 0, W, 664);
        ctx.restore();
      });
    }
    if (step >= 2) shakes.push({ t0: popAt, dur: T.shake * (step >= 4 ? 1.6 : 1), amp: o.fire ? (step >= 4 ? 5 : step >= 3 ? 3.5 : 2) : 2 });
  };

  M.shake = function (now) {
    var x = 0, y = 0;
    shakes = shakes.filter(function (s) { return now - s.t0 < s.dur; });
    shakes.forEach(function (s) {
      var e = now - s.t0, k;
      if (e < 0) return;
      k = 1 - e / s.dur;
      x += s.amp * k * Math.sin(e * 0.09);
      y += s.amp * k * Math.cos(e * 0.11);
    });
    return { x: x, y: y };
  };

  M.draw = function (ctx, now) {
    list = list.filter(function (o) { return now < o.t1; });
    list.forEach(function (o) {
      if (now < o.t0) return;
      try { o.fn(ctx, S.clamp((now - o.t0) / (o.t1 - o.t0), 0, 1), now); } catch (e) { o.t1 = 0; }
    });
  };

  return M;
})();
