/* LF.stage - geometry, figures and effects for the lane battlefield.
   Drawing only; no game rules. Figures come from LF.puppets, filmed characters from its sheets. */
LF.stage = (function () {
  var S = {};
  var PP = LF.puppets;
  var CW = 60, LANE_TOP = 50, LANE_H = (264 - 50) / 6, ENT_Y = 264, ENT_H = 28;
  var MAXFIG = 3, H_SOLDIER = 34, H_GOBLIN = 30, INK = '#3b2f22';
  S.CW = CW; S.LANE_TOP = LANE_TOP; S.LANE_H = LANE_H; S.ENT_Y = ENT_Y; S.ENT_H = ENT_H; S.INK = INK;
  S.MAXFIG = MAXFIG;
  S.GRID_Y = 292; S.CH = 58;
  S.cfg = null;
  S.partsGood = false;

  S.rowY = function (row) { return LANE_TOP + row * LANE_H; };
  S.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  S.ease = function (u) { u = S.clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  S.easeOut = function (u) { u = S.clamp(u, 0, 1); return 1 - (1 - u) * (1 - u); };
  S.lerp = function (a, b, k) { return a + (b - a) * k; };

  /* ---------- text with an outline so it reads over any background ---------- */
  S.text = function (ctx, str, x, y, size, fill, align) {
    ctx.font = 'bold ' + size + 'px Verdana, sans-serif';
    ctx.textAlign = align || 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2.5, size / 3.4);
    ctx.strokeStyle = 'rgba(40,28,18,0.92)';
    ctx.strokeText(str, x, y);
    ctx.fillStyle = fill || '#fff7dc';
    ctx.fillText(str, x, y);
  };

  S.plate = function (ctx, x, y, w, h, alpha) {
    ctx.fillStyle = 'rgba(40,28,18,' + (alpha === undefined ? 0.72 : alpha) + ')';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, Math.min(6, h / 2)); else ctx.rect(x, y, w, h);
    ctx.fill();
  };

  /* ---------- figures ---------- */
  var spec = { figure: 'soldier', held: 'none', extra: null, anim: 'idle', t: 0, flip: false };
  var infoCache = {};

  function animT(f, anim, ms) {
    var key = f.figure + '|' + f.held + '|' + anim, inf = infoCache[key];
    if (!inf) {
      spec.figure = f.figure; spec.held = f.held; spec.extra = null; spec.anim = anim;
      try { inf = PP.info(spec); } catch (e) { inf = { dur: 400, loop: true, hold: false }; }
      infoCache[key] = inf;
    }
    if (inf.loop) return { t: ms, dur: 0, hold: false, loop: true };
    return { t: S.clamp(ms / inf.dur, 0, 1), dur: inf.dur, hold: inf.hold, loop: false };
  }
  S.animInfo = function (f, anim) { return animT(f, anim, 0); };

  function fallbackFig(ctx, f, x, y, h) {
    var enemy = f.figure === 'goblin';
    ctx.fillStyle = enemy ? '#7da83a' : '#3f6fb0';
    ctx.fillRect(x - h * 0.17, y - h * 0.62, h * 0.34, h * 0.45);
    ctx.beginPath();
    ctx.arc(x, y - h * 0.75, h * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }

  /* imp-faction figures are the same cut-paper goblins tinted red: drawn into a small canvas, then washed with red */
  var tintCv = null;
  function drawTinted(ctx, x, y, h) {
    var ps = PP.pixelScale || 1, cw = 110, ch = 120, ox = 55, oy = 100, w = Math.ceil(cw * ps), hh = Math.ceil(ch * ps), t2;
    if (!tintCv) tintCv = document.createElement('canvas');
    if (tintCv.width !== w || tintCv.height !== hh) { tintCv.width = w; tintCv.height = hh; }
    t2 = tintCv.getContext('2d');
    t2.setTransform(1, 0, 0, 1, 0, 0);
    t2.clearRect(0, 0, w, hh);
    t2.globalCompositeOperation = 'source-over';
    t2.setTransform(ps, 0, 0, ps, 0, 0);
    PP.draw(t2, spec, ox, oy, h);
    t2.setTransform(1, 0, 0, 1, 0, 0);
    t2.globalCompositeOperation = 'source-atop';
    t2.fillStyle = 'rgba(214,48,48,0.5)';
    t2.fillRect(0, 0, w, hh);
    t2.globalCompositeOperation = 'source-over';
    ctx.drawImage(tintCv, x - ox, y - oy, cw, ch);
  }

  /* a flyer's wings: two paper fans behind the figure, flapping */
  function drawWings(ctx, x, y, h) {
    var flap = Math.sin(performance.now() / 90) * 0.35, side;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = INK;
    ctx.fillStyle = '#8f2a2a';
    for (side = -1; side <= 1; side += 2) {
      ctx.beginPath();
      ctx.moveTo(x + side * 3, y - h * 0.6);
      ctx.lineTo(x + side * h * 0.95, y - h * (1.0 + flap));
      ctx.lineTo(x + side * h * 0.85, y - h * (0.55 + flap * 0.4));
      ctx.lineTo(x + side * h * 0.45, y - h * (0.5 - flap * 0.2));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  S.drawFig = function (ctx, f, x, y, h, anim, t) {
    var lean = f.lean && anim === 'walk';
    if (f.wings) drawWings(ctx, x, y, h);
    if (lean) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.12);
      ctx.translate(-x, -y);
    }
    if (S.partsGood && PP.ready) {
      spec.figure = f.figure; spec.held = f.held; spec.extra = null; spec.hood = !!f.hood; spec.anim = anim; spec.t = t; spec.flip = false;
      try {
        if (f.tint) drawTinted(ctx, x, y, h); else PP.draw(ctx, spec, x, y, h);
        if (lean) ctx.restore();
        return;
      } catch (e) { S.partsGood = false; }
    }
    fallbackFig(ctx, f, x, y, h);
    if (lean) ctx.restore();
  };

  /* what the squad is made of, front first: shields, weapons, unarmed, spears, archers; at most 8 figures */
  function squadCounts(u) {
    var H = u.H || 0, L = u.L || 0, S1 = u.S || 0, B = u.B || 0;
    var plain = Math.max(0, u.n - H - L - S1 - B - ((u.G || 0) > 0 ? 1 : 0));
    return [['H', H], ['S', S1], ['P', plain], ['L', L], ['B', B]];
  }

  /* at most MAXFIG figures. Each kind of kit gets a figure (biggest first); spare places go to the biggest kinds.
     When there are more kinds than places, a shield shares a figure with a one-handed weapon (shield on the near arm,
     weapon in the far hand); the bow is two-handed and never pairs. Unarmed soldiers are dropped before any kit. */
  function pick(counts, total) {
    var cnt = {}, kinds, out = [], left = MAXFIG, i, w, plain;
    counts.forEach(function (c) { cnt[c[0]] = c[1]; });
    if (total <= MAXFIG) {
      counts.forEach(function (c) { for (i = 0; i < c[1]; i++) out.push({ slot: c[0], shield: false }); });
      return out;
    }
    kinds = counts.filter(function (c) { return c[1] > 0 && c[0] !== 'P'; }).map(function (c) { return c[0]; });
    plain = cnt.P > 0;
    if (kinds.length + (plain ? 1 : 0) > MAXFIG && cnt.H > 0 && (cnt.S > 0 || cnt.L > 0)) {
      w = (cnt.L || 0) > (cnt.S || 0) ? 'L' : 'S';
      out.push({ slot: w, shield: true });
      left--;
      kinds = kinds.filter(function (k) { return k !== 'H' && k !== w; });
      cnt[w] -= 1; cnt.H -= 1;
      if (cnt[w] > 0) kinds.push(w);
      if (cnt.H > 0) kinds.push('H');
    }
    kinds.sort(function (a, b) { return cnt[b] - cnt[a]; });
    if (kinds.length < left && plain) kinds.push('P');
    kinds.slice(0, left).forEach(function (k) { out.push({ slot: k, shield: false }); });
    while (out.length < MAXFIG) {
      w = null;
      out.forEach(function (o) {
        var used = out.filter(function (q) { return q.slot === o.slot && !q.shield; }).length, spare = cnt[o.slot] - used;
        if (!o.shield && spare > 0 && (!w || spare > w.spare)) w = { slot: o.slot, spare: spare };
      });
      if (!w) break;
      out.push({ slot: w.slot, shield: false });
    }
    return out;
  }

  S.sheetOf = function (obj) {
    if (obj.side === 'enemy') {
      var a = LF.art.enemyOf(obj.kind);
      return a.sheet ? { name: a.sheet, size: a.size || 66 } : null;
    }
    return null;
  };

  S.shownCount = function (n) { return n <= 0 ? 0 : Math.min(n, MAXFIG); };

  S.figList = function (obj) {
    var out = [], i, counts, art;
    if (obj.side === 'enemy') {
      art = LF.art.enemyOf(obj.kind);
      for (i = 0; i < Math.min(S.shownCount(obj.n), art.max || MAXFIG); i++) {
        out.push({ figure: 'goblin', held: (art.helds || ['gsword'])[i % (art.helds || ['gsword']).length], slot: 'E', lean: !!art.lean, hood: !!art.hood,
          tint: obj.tintRed || (LF.ENEMIES[obj.kind] && LF.ENEMIES[obj.kind].faction === 'imp'), wings: !!art.wings });
      }
      return out;
    }
    counts = squadCounts(obj);
    pick(counts, obj.n).forEach(function (p) {
      var held = p.slot === 'P' ? 'none' : LF.art.heldFor(p.slot, S.cfg);
      out.push({ figure: 'soldier', held: p.shield ? held + '+shield' : held, slot: p.slot, shield: p.shield || p.slot === 'H' });
    });
    out.sort(function (a, b) { return (b.shield ? 1 : 0) - (a.shield ? 1 : 0); });
    return out.slice(0, MAXFIG);
  };

  /* slot position inside a cell: x from the cell's left edge, y of the feet from its top */
  S.slot = function (i, cnt, enemy) {
    var step = cnt <= 2 ? 20 : 18, w = (cnt - 1) * step;
    return { x: CW / 2 - w / 2 + i * step, y: cnt === 3 && i === 1 ? 27.5 : 30 };
  };

  var NO = {};

  /* figure state under a track of beat modifiers (see choreo.js) at beat time ms */
  function figState(track, i, f, ms, now, n) {
    var st = { anim: null, t: 0, dead: false, alpha: 1, dy: 0, dx: 0 }, k, p, start, inf, u, d, died = false;
    if (track) {
      for (k = track.deaths.length - 1; k >= 0; k--) {
        d = track.deaths[k];
        if (i >= d.from && i < d.to) {
          start = d.t0 + d.gap * (i - d.from);
          if (ms >= start) {
            inf = animT(f, d.anim || 'fall', ms - start);
            st.anim = d.anim || 'fall'; st.t = inf.t; st.dead = true;
            if (inf.dur && ms - start >= inf.dur && !inf.hold) st.alpha = 0;
            if (d.dx) st.dx = d.dx * S.easeOut((ms - start) / 380);
            died = true;
          }
          break;
        }
      }
      if (!died) {
        for (k = track.plays.length - 1; k >= 0; k--) {
          p = track.plays[k];
          if (p.who && !p.who(i, f)) continue;
          start = p.t0 + (p.gap || 0) * i;
          if (ms < start) continue;
          inf = animT(f, p.anim, ms - start);
          if (inf.loop || ms - start < inf.dur || inf.hold || p.keep) {
            st.anim = p.anim; st.t = inf.t;
            if (p.lunge && inf.dur) {
              u = (ms - start) / (p.lunge.dur || inf.dur);
              if (u >= 0 && u <= 1) st.dy = p.lunge.dy * Math.sin(u * Math.PI);
            }
            break;
          }
        }
      }
    }
    if (!st.anim) { st.anim = 'idle'; st.t = now + i * 137 + n * 53; }
    return st;
  }

  function sheetRow(track, ms) {
    var k, e;
    if (track) {
      for (k = track.sheet.length - 1; k >= 0; k--) {
        e = track.sheet[k];
        if (ms >= e.t0) return e;
      }
    }
    return null;
  }

  function numAt(track, ms, n) {
    var k, v = n;
    if (!track) return n;
    for (k = 0; k < track.nums.length; k++) if (ms >= track.nums[k].t0) v = track.nums[k].n;
    return v;
  }

  S.newTrack = function (obj) {
    return { obj: obj, plays: [], deaths: [], close: null, shifts: [], nums: [], sheet: [], hp: [], dead: 0, dyOff: 0 };
  };

  function hpAt(track, ms, g) {
    var k, v = g;
    if (!track) return g;
    for (k = 0; k < track.hp.length; k++) if (ms >= track.hp[k].t0) v = track.hp[k].G;
    return v;
  }

  /* the hero: a filmed figure, much larger than a soldier, on a gold paper disc; cx is the figure's centre, fy its feet */
  S.drawHeroFig = function (ctx, obj, cx, fy, size, o, now, track, ms) {
    var e = sheetRow(track, ms), row = 0, t = 0, bob = 0, alpha = o.alpha === undefined ? 1 : o.alpha, hp = hpAt(track, ms, obj.G);
    if (e && e.mode === 'attack') { row = 1; t = S.clamp((ms - e.t0) / e.dur, 0, 0.999); }
    else if (e && e.mode === 'death') {
      row = 2; t = S.clamp((ms - e.t0) / e.dur, 0, 0.999);
      if (ms - e.t0 > e.dur) alpha *= S.clamp(1 - (ms - e.t0 - e.dur) / 160, 0, 1);
    } else if (o.moving) { row = 0; t = (now % 600) / 600; }
    else bob = Math.sin((now + cx) / 450) * 0.8;
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.fillStyle = '#f2b705';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(cx, fy - 1, size * 0.3, size * 0.075, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    try { PP.drawSheet(ctx, 'hero', row, t, cx, fy + bob + (o.dy || 0), size); } catch (err) { /* plain disc stays */ }
    ctx.restore();
    return hp;
  };

  S.drawHeroHp = function (ctx, x, y, hp) {
    S.plate(ctx, x, y, 27, 13, 0.82);
    LF.art.draw(ctx, 'icons/heart', x + 2, y + 1, 11, 11, '#d94a4a');
    S.text(ctx, String(Math.max(0, hp)), x + 20, y + 10.5, 10, '#fff7dc');
  };

  /* count badge: a dark disc with a light rim, centred on (x, y) */
  S.badge = function (ctx, n, x, y) {
    ctx.fillStyle = '#17140f';
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff7dc';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.font = 'bold 10.5px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff7dc';
    ctx.fillText(String(n), x, y + 3.7);
  };

  function drawSheetObj(ctx, obj, sh, x, y, o, now) {
    var track = o.track, ms = o.ms || 0, e = sheetRow(track, ms), row = 0, t = 0, bob = 0, alpha = o.alpha === undefined ? 1 : o.alpha;
    var jitter = 0, n = numAt(track, ms, obj.n), frac, cx = x + CW / 2, fy = y + LANE_H - 3 + (o.dy || 0), k, s;
    if (e && e.mode === 'attack') { row = 1; t = S.clamp((ms - e.t0) / e.dur, 0, 0.999); }
    else if (e && e.mode === 'death') {
      row = 2; t = S.clamp((ms - e.t0) / e.dur, 0, 0.999);
      if (ms - e.t0 > e.dur) alpha *= S.clamp(1 - (ms - e.t0 - e.dur) / 160, 0, 1);
    } else if (o.moving) { row = 0; t = (now % 600) / 600; }
    else bob = Math.sin((now + x) / 450) * 0.8;
    if (track) {
      for (k = 0; k < track.plays.length; k++) {
        s = track.plays[k];
        if (s.anim === 'flinch' && ms >= s.t0 && ms < s.t0 + 240) jitter = Math.sin((ms - s.t0) / 240 * Math.PI * 4) * 2.5;
      }
    }
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha *= alpha * (obj.stun ? 0.7 : 1);
    ctx.translate(o.dx || 0, 0);
    if (o.flip) { ctx.translate(cx * 2 + jitter, 0); ctx.scale(-1, 1); }
    try { PP.drawSheet(ctx, sh.name, row, t, cx + (o.flip ? 0 : jitter), fy + bob, sh.size * (o.s || 1)); } catch (err) { /* plain badge below */ }
    ctx.restore();
    if (o.noNumber) return;
    frac = obj.max ? S.clamp(n / obj.max, 0, 1) : 1;
    S.plate(ctx, x + CW - 25, y + LANE_H - 15, 24, 15, 0.8);
    S.text(ctx, String(Math.max(0, n)), x + CW - 13, y + LANE_H - 3.5, 11, '#fff7dc');
    ctx.fillStyle = '#4a3b2c';
    ctx.fillRect(x + CW - 25, y + LANE_H + 1, 24, 4);
    ctx.fillStyle = '#e0553a';
    ctx.fillRect(x + CW - 25, y + LANE_H + 1, 24 * frac, 4);
    if (obj.rest || obj.stun) S.text(ctx, 'zz', x + CW - 13, y + 8, 9, '#cfe8ff');
  }

  function art_big(obj) { return obj.side === 'enemy' ? (LF.art.enemyOf(obj.kind).big || 1) : 1; }

  /* draw one lane object (a squad or an enemy group) with its top-left corner at (x, y).
     o: { s scale, alpha, moving, dx, dy, track, ms, flip } */
  S.drawGroup = function (ctx, obj, x, y, o, now) {
    var spr;
    o = o || NO;
    if (obj.air && !o.grounded) { S.drawAir(ctx, obj, x, y, o, now); return; }
    spr = obj.side === 'enemy' ? LF.art.spriteOf(obj.kind) : null;
    if (spr) { drawSpriteObj(ctx, obj, spr, x, y, o, now); return; }
    drawGroupBody(ctx, obj, x, y, o, now);
  };

  function drawGroupBody(ctx, obj, x, y, o, now) {
    o = o || NO;
    var sh = S.sheetOf(obj), figs, n, i, f, p, st, order = [], enemy = obj.side === 'enemy';
    var sc = o.s || 1, track = o.track, ms = o.ms || 0, h, drawn = 0, big = art_big(obj), alpha = o.alpha === undefined ? 1 : o.alpha;
    var cx0, cy0, deadTotal = 0, kk = 0, pos, q, label, hero = obj.side === 'player' && (obj.G || 0) > 0 && !o.noHero, hs = hero ? 0.85 : 1, hx = hero ? 9 * sc : 0, art = enemy ? LF.art.enemyOf(obj.kind) : null, hpNow;
    if (track && track.shifts.length) {
      track.shifts.forEach(function (sf) {
        var k2 = S.ease((ms - sf.t0) / sf.dur);
        x += (sf.dx || 0) * k2;
        y += (sf.dy || 0) * k2;
      });
    }
    if (sh) { drawSheetObj(ctx, obj, sh, x, y, o, now); return; }
    figs = S.figList(obj);
    n = figs.length;
    if (n === 0 && !hero) return;
    if (!o.noNumber) {
      ctx.globalAlpha = alpha * 0.16;
      ctx.fillStyle = enemy ? '#c23b3b' : '#1f5fa8';
      ctx.fillRect(x + 3 + CW / 2 * (1 - sc), y + 2, (CW - 6) * sc, (LANE_H - 3) * sc);
      ctx.globalAlpha = alpha;
    }
    if (art && art.lean && !o.noNumber) {
      ctx.save();
      ctx.strokeStyle = '#fffbe8';
      ctx.lineCap = 'round';
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = alpha * (o.moving ? 0.85 : 0.5);
      [14, 26, 38, 49].forEach(function (lx, j) {
        var ly = y + 2 + (j % 2) * 3 - (o.moving ? 5 : 0);
        ctx.beginPath();
        ctx.moveTo(x + lx, ly);
        ctx.lineTo(x + lx, ly + (o.moving ? 11 : 7));
        ctx.stroke();
      });
      ctx.restore();
    }
    if (track && track.close) kk = S.ease((ms - track.close.t0) / track.close.dur);
    deadTotal = track ? track.dead : 0;
    for (i = 0; i < n; i++) {
      f = figs[i];
      st = figState(big > 1 && track && numAt(track, ms, obj.n) > 0 ? { deaths: [], plays: track.plays } : track, i, f, ms, now, n);
      if (st.alpha <= 0) continue;
      if (deadTotal > 0 && i >= deadTotal && kk > 0) {
        p = S.slot(i, n, enemy); q = S.slot(i - deadTotal, n - deadTotal, enemy);
        pos = { x: S.lerp(p.x, q.x, kk), y: S.lerp(p.y, q.y, kk) };
      } else pos = S.slot(i, n, enemy);
      order.push({ i: i, f: f, st: st, x: pos.x, y: pos.y });
    }
    order.sort(function (a, b) { return a.y - b.y; });
    cx0 = x + CW / 2 * (1 - sc);
    cy0 = y;
    order.forEach(function (it) {
      var px = cx0 + hx + (it.x - CW / 2) * sc * hs + CW / 2 * sc + (o.dx || 0) + it.st.dx, py = cy0 + it.y * sc + (o.dy || 0) + it.st.dy;
      var anim = it.st.anim, t = it.st.t;
      if (o.moving && anim === 'idle') { anim = 'walk'; t = now + it.i * 90; }
      h = (enemy ? H_GOBLIN : H_SOLDIER) * sc * hs * big;
      ctx.globalAlpha = alpha * it.st.alpha;
      S.drawFig(ctx, it.f, px, py, h, anim, t);
      drawn++;
    });
    ctx.globalAlpha = alpha;
    if (hero) {
      hpNow = S.drawHeroFig(ctx, obj, x + 20 * sc + (o.dx || 0), y + LANE_H - 4 + (o.dy || 0), 80 * sc, o, now, track, ms);
      if (!o.noNumber && hpNow > 0) S.drawHeroHp(ctx, x + 1, y + 1, hpNow);
    }
    label = numAt(track, ms, obj.n);
    if (label > n && n > 0 && !o.noNumber && !obj.fixedLabel) {
      var rightX = 0, bigE = enemy && big > 1;
      order.forEach(function (it) { rightX = Math.max(rightX, it.x); });
      S.badge(ctx, label, x + Math.min(CW - 8, rightX + (bigE ? 20 : 11)) + (o.dx || 0), y + (bigE ? 30 - h + 7 : 9) + (o.dy || 0));
    }
    if (obj.stun && !o.noNumber) S.text(ctx, 'zz', x + CW - 10, y + 9, 9, '#cfe8ff');
    if (enemy && !o.noNumber && typeof obj.hold === 'number' && o.row === LF.ROWS - 1) drawHeld(ctx, x, y, obj.hold);
    if (obj.fixedLabel && label > 0) {
      S.plate(ctx, x + 2, y + 6, 24, 15, 0.82);
      S.text(ctx, String(label), x + 14, y + 17.5, 11, '#ffb0a0');
    }
    ctx.globalAlpha = 1;
  }

  /* a group held by the base's rocks: a stone pile under its feet with the turns it still holds */
  function drawHeld(ctx, x, y, turns) {
    S.drawBaseIcon(ctx, 'rocks', x + 11, y + LANE_H - 7, 17);
    S.plate(ctx, x + 2, y + 1, 30, 11, 0.7);
    S.text(ctx, turns > 0 ? 'hold ' + (turns + 1) : 'held', x + 17, y + 9.5, 8, '#e8e2d2');
  }
  S.drawHeld = drawHeld;

  /* ---------- the base square: stakes and rocks, the raider that gnaws it, flyers, sprites ---------- */
  function tier(n) { return n <= 0 ? 0 : (n === 1 ? 1 : (n <= 3 ? 2 : (n <= 6 ? 3 : 4))); }

  function stakePath(ctx, x, y, w, h) {
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.lineTo(x - w / 2, y - h * 0.72);
    ctx.lineTo(x, y - h);
    ctx.lineTo(x + w / 2, y - h * 0.72);
    ctx.lineTo(x + w / 2, y);
    ctx.closePath();
    ctx.fillStyle = '#c8934a';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  function rockPath(ctx, x, y, r) {
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.82, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#b9b09d';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x - r * 0.25, y - r * 0.3, r * 0.4, r * 0.25, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,247,220,0.5)';
    ctx.fill();
  }

  /* one small picture of a bundle of stakes or a pile of rocks, centred on (x, y) */
  S.drawBaseIcon = function (ctx, kind, x, y, size) {
    var w = size * 0.26, b = y + size * 0.45;
    if (kind === 'stakes') {
      stakePath(ctx, x - size * 0.3, b, w, size * 0.8);
      stakePath(ctx, x + size * 0.3, b, w, size * 0.8);
      stakePath(ctx, x, b, w, size);
    } else {
      rockPath(ctx, x - size * 0.26, b - size * 0.16, size * 0.27);
      rockPath(ctx, x + size * 0.26, b - size * 0.16, size * 0.27);
      rockPath(ctx, x, b - size * 0.5, size * 0.27);
    }
  };

  /* the lane's base square: a cluster of stakes (left) and a pile of rocks (right), each sized by its count (1, 2-3, 4-6, 7+) with a small number.
     o.k below 1 scales the newest stake and rock in (planting) */
  S.drawBase = function (ctx, col, stakes, rocks, o) {
    o = o || NO;
    var x0 = col * CW, yb = ENT_Y + ENT_H - 2, k = o.k === undefined ? 1 : o.k, ts = tier(stakes), tr = tier(rocks), n, i, r, cx, rows, j, rr, px;
    if (ts > 0 || tr > 0) {
      ctx.fillStyle = 'rgba(20,12,6,0.55)';
      ctx.fillRect(x0 + 2, ENT_Y + 17, CW - 4, ENT_H - 19);
    }
    if (ts > 0) {
      n = [0, 1, 3, 5, 7][ts];
      for (i = 0; i < n; i++) {
        px = x0 + 5 + i * 3.3;
        ctx.save();
        if (i === n - 1 && k < 1) { ctx.translate(px, yb); ctx.scale(1, Math.max(0.05, k)); ctx.translate(-px, -yb); }
        stakePath(ctx, px, yb, 3.2, 6 + ts * 1.3 + (i % 2) * 1.5);
        ctx.restore();
      }
      S.text(ctx, String(stakes), x0 + 9 + n * 3.3, yb - 0.5, 8, '#ffe9a8');
    }
    if (tr > 0) {
      cx = x0 + 42;
      rr = tr >= 4 ? 3.4 : 3;
      rows = tr === 1 ? [1] : (tr === 2 ? [2, 1] : (tr === 3 ? [3, 2, 1] : [3, 3, 2]));
      for (j = 0; j < rows.length; j++) {
        for (i = 0; i < rows[j]; i++) {
          ctx.save();
          px = cx + (i - (rows[j] - 1) / 2) * rr * 1.9;
          if (j === rows.length - 1 && k < 1) { ctx.translate(px, yb); ctx.scale(Math.max(0.05, k), Math.max(0.05, k)); ctx.translate(-px, -yb); }
          rockPath(ctx, px, yb - rr * 0.8 - j * rr * 1.2, rr);
          ctx.restore();
        }
      }
      S.text(ctx, String(rocks), x0 + 55, yb - 0.5, 8, '#e8e2d2');
    }
  };

  /* a raider on the base square: a red-washed group gnawing at the ground, claw marks in front of it */
  var gnaw = null;
  S.drawRaider = function (ctx, col, n, now, o) {
    o = o || NO;
    var obj = { side: 'enemy', kind: 'grunt', n: n, max: n, tintRed: true, fixedLabel: true, raider: true }, x = col * CW + (o.dx || 0), i;
    if (!gnaw) { gnaw = S.newTrack(obj); gnaw.plays.push({ t0: 0, anim: 'strike', gap: 110 }); }
    ctx.save();
    ctx.globalAlpha = o.alpha === undefined ? 1 : o.alpha;
    ctx.strokeStyle = 'rgba(150,30,30,0.85)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    for (i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(x + 14 + i * 4, ENT_Y + 3);
      ctx.lineTo(x + 20 + i * 4, ENT_Y + 12);
      ctx.stroke();
    }
    ctx.restore();
    drawGroupBody(ctx, obj, x, ENT_Y - 6, { track: gnaw, ms: now % 900 }, now);
  };

  /* a flyer: drawn above the lane with its shadow on the ground below */
  S.drawAir = function (ctx, obj, x, y, o, now) {
    var cx = x + CW / 2 + (o.dx || 0), gy = y + LANE_H - 4 + (o.dy || 0), al = o.alpha === undefined ? 1 : o.alpha, o2;
    ctx.save();
    ctx.globalAlpha = 0.32 * al;
    ctx.fillStyle = '#1c120a';
    ctx.beginPath();
    ctx.ellipse(cx, gy, 16, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    o2 = Object.assign({}, o, { grounded: true, dy: (o.dy || 0) - 20 + Math.sin(now / 210 + x * 0.1) * 2.5 });
    S.drawGroup(ctx, obj, x, y, o2, now);
  };

  /* an enemy kind with sprite files (assets/enemies/<faction>/<kind>-idle|attack|hit.png): one sprite, animated in code */
  function drawSpriteObj(ctx, obj, spr, x, y, o, now) {
    var track = o.track, ms = o.ms || 0, st = figState(track, 0, { figure: 'goblin', held: 'none' }, ms, now, 1), im = spr.idle, dx = 0, dy = 0, sx = 1, sy = 1;
    var alpha = (o.alpha === undefined ? 1 : o.alpha) * st.alpha * (obj.stun ? 0.7 : 1), size = spr.size * (o.s || 1), n = numAt(track, ms, obj.n), aspect, cx = x + CW / 2 + (o.dx || 0), fy = y + LANE_H - 3 + (o.dy || 0);
    if (st.dead) {
      sy = 1 - 0.85 * st.t;
      sx = 1 + 0.45 * st.t;
      alpha *= 1 - 0.6 * st.t;
      if (spr.hit && spr.hit.complete && spr.hit.naturalWidth > 0) im = spr.hit;
    } else if (st.anim === 'strike' || st.anim === 'bash' || st.anim === 'thrust') {
      if (spr.attack && spr.attack.complete && spr.attack.naturalWidth > 0) im = spr.attack;
      dy = 7 * Math.sin(st.t * Math.PI);
    } else if (st.anim === 'flinch') {
      if (spr.hit && spr.hit.complete && spr.hit.naturalWidth > 0) im = spr.hit;
      dx = Math.sin(st.t * Math.PI * 4) * 3 * (1 - st.t);
      dy = -2 * Math.sin(st.t * Math.PI);
    } else {
      dy = Math.sin((now + x) / 300) * 1.5;
      if (o.moving) dy -= Math.abs(Math.sin(now / 110)) * 3;
    }
    if (alpha <= 0) return;
    aspect = im.naturalWidth / im.naturalHeight;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx + dx, fy + dy);
    ctx.scale(sx, sy);
    ctx.drawImage(im, -size * aspect / 2, -size, size * aspect, size);
    ctx.restore();
    if (o.noNumber) return;
    S.plate(ctx, x + CW - 25, y + LANE_H - 15, 24, 15, 0.8);
    S.text(ctx, String(Math.max(0, n)), x + CW - 13, y + LANE_H - 3.5, 11, '#fff7dc');
    if (obj.stun) S.text(ctx, 'zz', x + CW - 10, y + 9, 9, '#cfe8ff');
    if (typeof obj.hold === 'number' && o.row === LF.ROWS - 1) drawHeld(ctx, x, y, obj.hold);
  }
  /* ---------- effects, keyed by kind: each entry draws one effect at progress u (0..1) ---------- */
  S.FX = {
    piece: function (ctx, f, u) { try { PP.effect(ctx, f.name, u, f.x, f.y, f.size, f.angle || 0); } catch (e) { /* skip */ } },
    proj: function (ctx, f, u) {
      var x = f.x0 + (f.x1 - f.x0) * u, y = f.y0 + (f.y1 - f.y0) * u - (f.arc || 0) * Math.sin(u * Math.PI);
      try { PP.effect(ctx, f.name, f.name === 'rock' ? u : 0.3, x, y, f.size, f.angle === undefined ? Math.atan2(f.y1 - f.y0, f.x1 - f.x0) : f.angle); } catch (e) { /* skip */ }
    },
    text: function (ctx, f, u) {
      ctx.globalAlpha = u < 0.7 ? 1 : (1 - u) / 0.3;
      S.text(ctx, f.str, f.x, f.y - 14 * S.easeOut(u), f.size || 13, f.fill || '#ffe9a8');
      ctx.globalAlpha = 1;
    },
    streak: function (ctx, f, u) {
      ctx.save();
      ctx.globalAlpha = (1 - u) * 0.65;
      ctx.strokeStyle = '#fffbe8';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(f.x + f.dx, f.y + f.dy);
      ctx.stroke();
      ctx.restore();
    },
    slash: function (ctx, f, u) {
      var e = -2.6 + 3.1 * Math.min(1, u * 2.2);
      ctx.save();
      ctx.globalAlpha = (1 - u) * 0.95;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(59,47,34,0.5)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, e - 0.9, e); ctx.stroke();
      ctx.strokeStyle = '#fffbe8'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, e - 0.9, e); ctx.stroke();
      ctx.restore();
    },
    icon: function (ctx, f, u) {
      ctx.globalAlpha = u < 0.6 ? 1 : (1 - u) / 0.4;
      LF.art.draw(ctx, f.name, f.x - f.size / 2, f.y - f.size / 2 - 16 * S.easeOut(u), f.size, f.size, '#e0553a');
      ctx.globalAlpha = 1;
    },
    ring: function (ctx, f, u) {
      ctx.save();
      ctx.globalAlpha = 0.85 * (1 - u);
      ctx.strokeStyle = f.colour || '#fff7dc';
      ctx.lineWidth = 4 * (1 - u) + 1;
      ctx.beginPath();
      ctx.ellipse(f.x, f.y, 6 + f.r * S.easeOut(u), (6 + f.r * S.easeOut(u)) * 0.38, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    },
    /* paper bits that fly out and fall: rubble crumbs, splinters of a broken wall */
    chips: function (ctx, f, u) {
      var i, a, v, px, py;
      ctx.save();
      ctx.globalAlpha = u < 0.7 ? 1 : (1 - u) / 0.3;
      for (i = 0; i < f.n; i++) {
        a = -Math.PI / 2 + ((i / Math.max(1, f.n - 1)) - 0.5) * (f.spread || 2.4);
        v = (f.speed || 26) * (0.7 + ((i * 37) % 10) / 16);
        px = f.x + Math.cos(a) * v * u;
        py = f.y + Math.sin(a) * v * u + 38 * u * u;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(i * 1.3 + u * 5);
        ctx.fillStyle = i % 2 ? (f.colour || '#a89b86') : (f.colour2 || '#d7ccb6');
        ctx.fillRect(-f.size / 2, -f.size / 3, f.size, f.size * 0.66);
        ctx.strokeStyle = 'rgba(59,47,34,0.7)';
        ctx.lineWidth = 0.9;
        ctx.strokeRect(-f.size / 2, -f.size / 3, f.size, f.size * 0.66);
        ctx.restore();
      }
      ctx.restore();
    },
    /* an icon (stakes, rocks or a picture) flying in an arc */
    bit: function (ctx, f, u) {
      var e = S.ease(u), x = f.x0 + (f.x1 - f.x0) * e, y = f.y0 + (f.y1 - f.y0) * e - (f.arc === undefined ? 26 : f.arc) * Math.sin(u * Math.PI);
      ctx.save();
      ctx.globalAlpha = u > 0.88 ? (1 - u) / 0.12 : 1;
      ctx.translate(x, y);
      ctx.rotate((f.spin || 0) * u);
      if (f.what === 'img') LF.art.draw(ctx, f.name, -f.size / 2, -f.size / 2, f.size, f.size, '#a89b86');
      else S.drawBaseIcon(ctx, f.what, 0, 0, f.size);
      ctx.restore();
    },
    /* stakes thrust up out of the ground at a point */
    spikes: function (ctx, f, u) {
      var i, h = (f.h || 18) * S.easeOut(Math.min(1, u * 2.4)), px;
      ctx.save();
      ctx.globalAlpha = u < 0.6 ? 1 : (1 - u) / 0.4;
      for (i = 0; i < f.n; i++) {
        px = f.x + (i - (f.n - 1) / 2) * 7;
        stakePath(ctx, px, f.y + 8, 5, h * (0.8 + 0.2 * ((i * 5) % 3) / 2));
      }
      ctx.restore();
    },
    /* the raider's claw reaches up a column to the tile it will tear away */
    claw: function (ctx, f, u) {
      var reach = S.ease(Math.min(1, u / 0.5)), close = S.clamp((u - 0.45) / 0.2, 0, 1), pull = S.clamp((u - 0.65) / 0.35, 0, 1), y = S.lerp(f.y0, f.y1, reach) - 16 * S.easeOut(pull), k, tx, ty;
      ctx.save();
      ctx.globalAlpha = pull > 0.6 ? 1 - (pull - 0.6) / 0.4 : 1;
      ctx.lineCap = 'round';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y0 + 24);
      ctx.lineTo(f.x, y + 12);
      ctx.stroke();
      ctx.strokeStyle = '#7a1f1f';
      ctx.lineWidth = 7.5;
      ctx.stroke();
      for (k = -1; k <= 1; k++) {
        tx = f.x + k * 4 * (1 - close * 0.85);
        ty = y - 18 + close * 6;
        ctx.beginPath();
        ctx.moveTo(f.x + k * 6, y + 8);
        ctx.quadraticCurveTo(f.x + k * 13 * (1 - close * 0.7), y - 6, tx, ty);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.strokeStyle = '#d24a4a';
        ctx.lineWidth = 3.4;
        ctx.stroke();
      }
      ctx.restore();
    },
    /* the tile that was torn away: tossed up and off, spinning */
    torn: function (ctx, f, u) {
      var x = f.x + f.dx * u, y = f.y - 52 * S.easeOut(u) + 34 * u * u, size = f.size * (1 - 0.4 * u);
      ctx.save();
      ctx.globalAlpha = 1 - u * u;
      ctx.translate(x, y);
      ctx.rotate(u * 7 * (f.dx < 0 ? -1 : 1));
      LF.art.draw(ctx, f.name, -size / 2, -size * 0.48, size, size * 0.96, '#8a6a4a');
      ctx.restore();
    },
    /* a scorched, smouldering patch opening where a tile was */
    burn: function (ctx, f, u) {
      var r = f.r * (0.4 + 0.6 * S.easeOut(Math.min(1, u * 2)));
      ctx.save();
      ctx.globalAlpha = 0.85 * (1 - u * u);
      ctx.fillStyle = '#ff7a2a';
      ctx.beginPath();
      ctx.ellipse(f.x, f.y, r, r * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2a160c';
      ctx.beginPath();
      ctx.ellipse(f.x, f.y, r * 0.7, r * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },
    flash: function (ctx, f, u) {
      ctx.fillStyle = 'rgba(' + (f.rgb || '255,230,140') + ',' + (0.45 * (1 - u)) + ')';
      ctx.fillRect(f.x, f.y, f.w, f.h);
    }
  };

  S.drawFx = function (ctx, f, ms) {
    var u = (ms - f.t0) / f.dur, fn;
    if (u < 0 || u > 1) return;
    fn = S.FX[f.kind];
    if (fn) fn(ctx, f, u);
  };

  return S;
})();
