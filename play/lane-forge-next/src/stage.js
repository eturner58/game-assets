/* LF.stage - geometry, figures and effects for the lane battlefield.
   Drawing only; no game rules. Figures come from LF.puppets, filmed characters from its sheets. */
LF.stage = (function () {
  var S = {};
  var PP = LF.puppets;
  var CW = 60, LANE_TOP = 50, LANE_H = (264 - 50) / 6, ENT_Y = 264, ENT_H = 28;
  var MAXFIG = 3, H_SOLDIER = 34, H_GOBLIN = 30, INK = '#3b2f22';
  S.CW = CW; S.LANE_TOP = LANE_TOP; S.LANE_H = LANE_H; S.ENT_Y = ENT_Y; S.ENT_H = ENT_H; S.INK = INK;
  S.MAXFIG = MAXFIG;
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

  S.drawFig = function (ctx, f, x, y, h, anim, t) {
    var lean = f.lean && anim === 'walk';
    if (lean) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.12);
      ctx.translate(-x, -y);
    }
    if (S.partsGood && PP.ready) {
      spec.figure = f.figure; spec.held = f.held; spec.extra = null; spec.hood = !!f.hood; spec.anim = anim; spec.t = t; spec.flip = false;
      try { PP.draw(ctx, spec, x, y, h); if (lean) ctx.restore(); return; } catch (e) { S.partsGood = false; }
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
        out.push({ figure: 'goblin', held: (art.helds || ['gsword'])[i % (art.helds || ['gsword']).length], slot: 'E', lean: !!art.lean, hood: !!art.hood });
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
    if (label > n && n > 0 && !o.noNumber) {
      var rightX = 0, bigE = enemy && big > 1;
      order.forEach(function (it) { rightX = Math.max(rightX, it.x); });
      S.badge(ctx, label, x + Math.min(CW - 8, rightX + (bigE ? 20 : 11)) + (o.dx || 0), y + (bigE ? 30 - h + 7 : 9) + (o.dy || 0));
    }
    if (obj.stun && !o.noNumber) S.text(ctx, 'zz', x + CW - 10, y + 9, 9, '#cfe8ff');
    ctx.globalAlpha = 1;
  };

  /* ---------- base-square defences: a paper palisade on the lane's last square, a trap on its trap row ---------- */
  var WALL_CAP = 12;
  S.drawWall = function (ctx, c, wall, o) {
    o = o || NO;
    var w = 46 + 12 * S.clamp(wall / WALL_CAP, 0, 1), cx = c * CW + CW / 2 + (o.shake || 0), by = ENT_Y - 2, grow = o.k === undefined ? 1 : o.k, im = PP.parts.palisade, h = (im && im.naturalWidth ? w * im.naturalHeight / im.naturalWidth : w * 0.36) * 1.5;
    if (wall <= 0 || grow <= 0) return;
    ctx.save();
    ctx.globalAlpha *= o.alpha === undefined ? 1 : o.alpha;
    ctx.translate(cx, by);
    ctx.scale(o.sx || 1, grow * 1.5);
    ctx.translate(-cx, -by);
    if (o.layer === 'number') { /* the number is drawn on its own, over the units */ }
    else if (PP.ready && im && im.naturalWidth) {
      ctx.shadowColor = 'rgba(40,28,18,0.9)';
      ctx.shadowBlur = 3;
      PP.drawPart(ctx, 'palisade', cx, by, w);
    } else {
      ctx.fillStyle = '#c9772e';
      ctx.fillRect(cx - w / 2, by - h / 1.5, w, h / 1.5);
      ctx.strokeStyle = INK;
      ctx.strokeRect(cx - w / 2, by - h / 1.5, w, h / 1.5);
    }
    ctx.restore();
    if (o.noNumber || o.layer === 'body') return;
    S.plate(ctx, cx - 12, by - h - 8, 24, 14, 0.88);
    S.text(ctx, String(Math.round(o.value === undefined ? wall : o.value)), cx, by - h + 3, 11, '#fff7dc');
  };

  S.drawTrap = function (ctx, c, o) {
    o = o || NO;
    var cx = c * CW + CW / 2, by = S.rowY(LF.POWER.trapRow) + LANE_H - 5, k = o.k === undefined ? 1 : o.k, up = o.up || 0, w = 26 * (1 + 0.15 * up), h = 22 * (1 + 0.5 * up);
    if (k <= 0) return;
    ctx.save();
    ctx.globalAlpha *= (o.alpha === undefined ? 1 : o.alpha);
    LF.art.draw(ctx, 'icons/trap', cx - w / 2 * k, by - h * k + 3 - (1 - k) * 14, w * k, h * k, '#8a6a3c');
    ctx.restore();
  };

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
    /* one wall piece (a palisade stake) flying in an arc, used for the rubble that shatters */
    stake: function (ctx, f, u) {
      var x = f.x0 + (f.x1 - f.x0) * S.ease(u), y = f.y0 + (f.y1 - f.y0) * S.ease(u) - 28 * Math.sin(u * Math.PI);
      ctx.save();
      ctx.globalAlpha = u > 0.85 ? (1 - u) / 0.15 : 1;
      ctx.translate(x, y);
      ctx.rotate(u * 6);
      LF.art.draw(ctx, 'parts/palisade', -f.size / 2, -f.size * 0.18, f.size, f.size * 0.36, '#c9772e');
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
