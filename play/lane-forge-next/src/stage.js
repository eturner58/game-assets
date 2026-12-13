/* LF.stage - geometry, figures and effects for the lane battlefield.
   Drawing only; no game rules. Figures are single sprites (LF.art sprite sets) animated in code; effects come from LF.puppets. */
LF.stage = (function () {
  var S = {};
  var PP = LF.puppets;
  var A = LF.art;
  var CW = 60, LANE_TOP = 50, LANE_H = (234 - 50) / 6, ENT_Y = 264, ENT_H = 28;
  var MAXFIG = 3, H_SOLDIER = 31, INK = '#3b2f22';
  S.CW = CW; S.LANE_TOP = LANE_TOP; S.LANE_H = LANE_H; S.ENT_Y = ENT_Y; S.ENT_H = ENT_H; S.INK = INK;
  S.MAXFIG = MAXFIG;
  S.H_SOLDIER = H_SOLDIER;
  S.GRID_Y = 292; S.CH = 58;
  S.cfg = null;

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

  /* ---------- animation: a beat names an action, the sprite shows a pose and code moves it ---------- */
  var ANIM = { strike: { dur: 360 }, bash: { dur: 400 }, thrust: { dur: 360 }, shoot: { dur: 420 }, flinch: { dur: 260 }, brace: { dur: 300, hold: true }, fall: { dur: 320 }, knock: { dur: 380 } };
  var ATTACK = { strike: 1, bash: 1, thrust: 1, shoot: 1 };
  var HURT = { flinch: 1, knock: 1 };

  function animT(anim, ms) {
    var inf = ANIM[anim];
    if (!inf) return { t: ms, dur: 0, hold: false, loop: true };
    return { t: S.clamp(ms / inf.dur, 0, 1), dur: inf.dur, hold: !!inf.hold, loop: false };
  }

  /* one sprite figure with its feet at (x, y), h px of body. st: { anim, t, dead, dx, dy } from figState.
     Pose by action (attack, hit); motion in code: idle bob, marching bob, recoil, squash on death. */
  function drawFigure(ctx, set, st, x, y, h, o, now, seed) {
    var P = set.poses, pose = P.idle, dx = st.dx || 0, dy = st.dy || 0, sx = 1, sy = 1;
    if (st.dead) {
      pose = P.hit || pose;
      sy = 1 - 0.85 * st.t;
      sx = 1 + 0.45 * st.t;
    } else if (ATTACK[st.anim]) {
      pose = P.attack || pose;
      if (!st.dy) dy += (o.enemy ? 6 : -6) * Math.sin(st.t * Math.PI);
    } else if (HURT[st.anim]) {
      pose = P.hit || pose;
      dx += Math.sin(st.t * Math.PI * 4) * 2.5 * (1 - st.t);
      dy -= 2 * Math.sin(st.t * Math.PI);
    } else if (st.anim === 'brace') {
      sy = 0.96;
    } else {
      dy += Math.sin((now + seed) / 300) * 1.4;
      if (o.moving) dy -= Math.abs(Math.sin(now / 110 + seed)) * 3;
    }
    if (!o.noShadow) A.drawShadow(ctx, x + dx, y - 1, h * 1.05, st.dead ? 0.6 * (1 - st.t) : 0.6);
    return A.drawPose(ctx, pose, x + dx, y + dy, h, sx, sy);
  }

  /* a plain block stands in only while a sprite file has not loaded */
  function blockFig(ctx, x, y, h, enemy) {
    ctx.fillStyle = enemy ? '#b8b0a0' : '#3f6fb0';
    ctx.fillRect(x - h * 0.17, y - h * 0.62, h * 0.34, h * 0.5);
    ctx.beginPath();
    ctx.arc(x, y - h * 0.75, h * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }

  /* a rider on the charge: gallop frames alternate; (x, fy) is the feet */
  S.drawRider = function (ctx, x, fy, ms, h) {
    var set = A.SOLDIER_SPRITES.rider, pose;
    if (!set) return;
    pose = set.poses[Math.floor(ms / 110) % 2 ? 'gallop2' : 'gallop1'];
    A.drawShadow(ctx, x, fy - 1, (h || H_SOLDIER) * 1.2, 0.5);
    A.drawPose(ctx, pose, x, fy, h || H_SOLDIER, 1, 1);
  };

  /* an idle soldier of a variant, feet at (x, y) */
  S.drawSoldier = function (ctx, variant, x, y, h) {
    var set = A.SOLDIER_SPRITES[variant];
    if (set) A.drawPose(ctx, set.poses.idle, x, y, h, 1, 1);
  };

  /* ---------- what a squad shows ---------- */
  /* what the squad is made of: a shield is carried by a weapon soldier (sword, club or bare hands first, then spear); shields beyond the
     weapon soldiers are soldiers of their own. Counts are soldiers, hero left out. */
  function squadCounts(u) {
    var H = u.H || 0, L = u.L || 0, S1 = u.S || 0, B = u.B || 0, pS = Math.min(H, S1), pL = Math.min(H - pS, L), P = LF.plainOf(u);
    return { SH: pS, LH: pL, S: S1 - pS, L: L - pL, H: H - pS - pL, B: B, P: Math.max(0, P) };
  }

  /* At most MAXFIG figures for the squad's real kit: every kind that exists gets a figure (biggest first, unarmed last), and spare places go
     to the kinds with the most soldiers left over. A figure is { slot, shield }; slot is the weapon (S melee, L spear, B ranged, H shield only, P bare). */
  function pick(c) {
    var out = [], groups = [], total = 0, used = 0, best;
    [['S', true, c.SH], ['L', true, c.LH], ['H', false, c.H], ['S', false, c.S], ['L', false, c.L], ['B', false, c.B], ['P', false, c.P]].forEach(function (d) {
      total += d[2];
      if (d[2] > 0) groups.push({ slot: d[0], shield: d[1], w: d[2], f: 0, plain: d[0] === 'P' });
    });
    groups.sort(function (a, b) { return (a.plain ? 1 : 0) - (b.plain ? 1 : 0) || b.w - a.w; });
    if (total <= MAXFIG) {
      groups.forEach(function (g) { g.f = g.w; });
    } else {
      groups.slice(0, MAXFIG).forEach(function (g) { g.f = 1; used++; });
      while (used < MAXFIG) {
        best = null;
        groups.forEach(function (g) {
          if (g.f > 0 && g.w - g.f > 0 && (!best || g.w - g.f > best.w - best.f)) best = g;
        });
        if (!best) break;
        best.f++;
        used++;
      }
    }
    groups.forEach(function (g) { var i; for (i = 0; i < g.f; i++) out.push({ slot: g.slot, shield: g.shield }); });
    return out;
  }

  S.shownCount = function (n) { return n <= 0 ? 0 : Math.min(n, MAXFIG); };

  /* the figures a lane object shows: a squad up to MAXFIG, an enemy group one sprite (its length only sizes volleys and casualties) */
  S.figList = function (obj) {
    var out = [], i;
    if (obj.side === 'enemy') {
      for (i = 0; i < S.shownCount(obj.n); i++) out.push({ slot: 'E' });
      return out;
    }
    pick(squadCounts(obj)).forEach(function (p) {
      out.push({ slot: p.slot, shield: p.shield || p.slot === 'H', variant: A.soldierVariant(p.slot, p.shield, S.cfg) });
    });
    out.sort(function (a, b) { return (b.shield ? 1 : 0) - (a.shield ? 1 : 0); });
    return out.slice(0, MAXFIG);
  };

  /* slot position inside a cell: x from the cell's left edge, y of the feet from its top */
  S.slot = function (i, cnt, enemy) {
    var step = cnt <= 2 ? 22 : 19, w = (cnt - 1) * step;
    return { x: CW / 2 - w / 2 + i * step, y: cnt === 3 && i === 1 ? 28.5 : 31 };
  };

  var NO = {};
  /* enemy count plates wait until every figure of the lanes is down, so a squad drawn later never covers one */
  var plateQueue = null;
  function later(fn) { if (plateQueue) plateQueue.push(fn); else fn(); }
  S.beginPlates = function () { plateQueue = []; };
  S.flushPlates = function () { var q = plateQueue; plateQueue = null; if (q) q.forEach(function (fn) { fn(); }); };

  /* figure state under a track of beat modifiers (see choreo.js) at beat time ms */
  function figState(track, i, f, ms, now, n) {
    var st = { anim: null, t: 0, dead: false, alpha: 1, dy: 0, dx: 0 }, k, p, start, inf, u, d, died = false;
    if (track) {
      for (k = track.deaths.length - 1; k >= 0; k--) {
        d = track.deaths[k];
        if (i >= d.from && i < d.to) {
          start = d.t0 + d.gap * (i - d.from);
          if (ms >= start) {
            inf = animT('fall', ms - start);
            st.anim = 'fall'; st.t = inf.t; st.dead = true;
            if (ms - start >= inf.dur) st.alpha = 0;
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
          inf = animT(p.anim, ms - start);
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

  /* the hero sprite, 1.6 soldier heights tall: cx is the figure's centre, fy its feet, size the old lane size (80 in a lane).
     track.sheet marks attack and death beats. Returns the hero's hit points at this time. */
  S.drawHeroFig = function (ctx, obj, cx, fy, size, o, now, track, ms) {
    var e = sheetRow(track, ms), alpha = o.alpha === undefined ? 1 : o.alpha, hp = hpAt(track, ms, obj.G), set = A.SOLDIER_SPRITES.hero, st, t, h = size * 0.68 / 1.6;
    if (e && e.mode === 'attack') { t = S.clamp((ms - e.t0) / e.dur, 0, 0.999); st = { anim: t < 0.6 ? 'strike' : 'idle', t: t / 0.6, dx: 0, dy: 0 }; }
    else if (e && e.mode === 'death') {
      t = S.clamp((ms - e.t0) / e.dur, 0, 1);
      st = { anim: 'fall', t: S.clamp(t * 2, 0, 1), dead: true, dx: 0, dy: 0 };
      if (ms - e.t0 > e.dur) alpha *= S.clamp(1 - (ms - e.t0 - e.dur) / 160, 0, 1);
    } else st = { anim: 'idle', t: 0, dx: 0, dy: 0 };
    if (alpha <= 0) return hp;
    ctx.save();
    ctx.globalAlpha *= alpha;
    if (!set || !drawFigure(ctx, set, st, cx, fy + (o.dy || 0), h, o, now, cx)) blockFig(ctx, cx, fy, h * 1.6, false);
    ctx.restore();
    return hp;
  };

  S.drawHeroHp = function (ctx, x, y, hp) {
    S.plate(ctx, x, y, 27, 13, 0.82);
    LF.art.draw(ctx, 'icons/heart', x + 2, y + 1, 11, 11, '#d94a4a');
    S.text(ctx, String(Math.max(0, hp)), x + 20, y + 10.5, 10, '#fff7dc');
  };

  /* count badge: a dark disc with a light rim, centred on (x, y) */
  S.badge = function (ctx, n, x, y, k) {
    k = k || 1;
    ctx.fillStyle = '#17140f';
    ctx.beginPath();
    ctx.arc(x, y, 7 * k, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff7dc';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.font = 'bold ' + (9.5 * k) + 'px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff7dc';
    ctx.fillText(String(n), x, y + 3.4 * k);
  };

  /* draw one lane object (a squad or an enemy group) with its top-left corner at (x, y).
     o: { s scale, alpha, moving, dx, dy, track, ms, noNumber, noHero, row, grounded } */
  S.drawGroup = function (ctx, obj, x, y, o, now) {
    o = o || NO;
    if (obj.air && !o.grounded) { S.drawAir(ctx, obj, x, y, o, now); return; }
    if (obj.side === 'enemy') drawEnemy(ctx, obj, x, y, o, now);
    else drawSquad(ctx, obj, x, y, o, now);
  };

  function shifted(o, x, y) {
    var track = o.track, ms = o.ms || 0, out = { x: x, y: y };
    if (track && track.shifts.length) {
      track.shifts.forEach(function (sf) {
        var k2 = S.ease((ms - sf.t0) / sf.dur);
        out.x += (sf.dx || 0) * k2;
        out.y += (sf.dy || 0) * k2;
      });
    }
    return out;
  }

  function drawSquad(ctx, obj, x, y, o, now) {
    var figs, n, i, f, p, st, fs, order = [], sc = o.s || 1, track = o.track, ms = o.ms || 0, h, alpha = o.alpha === undefined ? 1 : o.alpha;
    var hero = (obj.G || 0) > 0 && !o.noHero, hs = hero ? 0.85 : 1, hx = hero ? 9 * sc : 0, kk = 0, deadTotal, pos, q, label, hpNow, cx0, cy0, sh = shifted(o, x, y);
    x = sh.x; y = sh.y;
    figs = S.figList(obj);
    n = figs.length;
    if (n === 0 && !hero) return;
    fs = (n >= 3 ? 0.9 : 1) * (o.rear ? 0.84 : 1);
    if (o.rear) alpha *= 0.78;
    if (!o.noNumber) {
      ctx.globalAlpha = alpha * 0.16;
      ctx.fillStyle = '#1f5fa8';
      ctx.fillRect(x + 3 + CW / 2 * (1 - sc), y + 2, (CW - 6) * sc, (LANE_H - 3) * sc);
      ctx.globalAlpha = alpha;
    }
    if (track && track.close) kk = S.ease((ms - track.close.t0) / track.close.dur);
    deadTotal = track ? track.dead : 0;
    for (i = 0; i < n; i++) {
      f = figs[i];
      st = figState(track, i, f, ms, now, n);
      if (st.alpha <= 0) continue;
      if (deadTotal > 0 && i >= deadTotal && kk > 0) {
        p = S.slot(i, n, false); q = S.slot(i - deadTotal, n - deadTotal, false);
        pos = { x: S.lerp(p.x, q.x, kk), y: S.lerp(p.y, q.y, kk) };
      } else pos = S.slot(i, n, false);
      order.push({ i: i, f: f, st: st, x: pos.x, y: pos.y });
    }
    order.sort(function (a, b) { return a.y - b.y; });
    cx0 = x + CW / 2 * (1 - sc);
    cy0 = y;
    order.forEach(function (it) {
      var px = cx0 + hx + (it.x - CW / 2) * sc * hs + CW / 2 * sc + (o.dx || 0) + it.st.dx, py = cy0 + it.y * sc + (o.dy || 0), set = A.SOLDIER_SPRITES[it.f.variant];
      h = H_SOLDIER * sc * hs * fs;
      ctx.globalAlpha = alpha * it.st.alpha;
      if (!set || !drawFigure(ctx, set, { anim: it.st.anim, t: it.st.t, dead: it.st.dead, dx: 0, dy: it.st.dy }, px, py, h, o, now, it.i * 90)) blockFig(ctx, px, py, h, false);
    });
    ctx.globalAlpha = alpha;
    if (hero) {
      hpNow = S.drawHeroFig(ctx, obj, x + 20 * sc + (o.dx || 0), y + LANE_H - 4 + (o.dy || 0), 80 * sc, o, now, track, ms);
      if (!o.noNumber && hpNow > 0) S.drawHeroHp(ctx, x + 32, y - 12, hpNow);
    }
    label = numAt(track, ms, obj.n);
    if (label > n && label > 3 && n > 0 && !o.noNumber && !obj.fixedLabel) {
      S.badge(ctx, label, x + CW - 5 + (o.dx || 0), y - 1 + (o.dy || 0), o.rear ? 0.85 : 1);
    }
    if (obj.stun && !o.noNumber) S.text(ctx, 'zz', x + CW - 10, y + 9, 9, '#cfe8ff');
    ctx.globalAlpha = 1;
  }

  /* an enemy group is one sprite of its kind (the rubble thrower has its own) with the group's count on a plate */
  function drawEnemy(ctx, obj, x, y, o, now) {
    var spr = A.enemySprite(obj), track = o.track, ms = o.ms || 0, sh = shifted(o, x, y), st, alpha, n, cx, fy, i, total, dead = false, k, d;
    x = sh.x; y = sh.y;
    st = figState(track, 0, { slot: 'E' }, ms, now, 1);
    if (st.dead) {
      total = S.shownCount(obj.n);
      for (k = 0; k < track.deaths.length; k++) {
        d = track.deaths[k];
        if (d.to >= total && ms >= d.t0) dead = true;
      }
      if (!dead) st = figState({ deaths: [], plays: track.plays }, 0, { slot: 'E' }, ms, now, 1);
    }
    alpha = (o.alpha === undefined ? 1 : o.alpha) * (dead ? st.alpha : 1) * (obj.stun ? 0.7 : 1);
    n = numAt(track, ms, obj.n);
    cx = x + CW / 2 + (o.dx || 0);
    fy = y + LANE_H - 3 + (o.dy || 0);
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    if (obj.mud > 0 || obj.bogged) {
      ctx.fillStyle = '#6b4a2a';
      ctx.beginPath();
      ctx.ellipse(cx, fy - 1, 16, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8a6238';
      ctx.beginPath();
      ctx.ellipse(cx - 3, fy - 2, 9, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (!spr || !drawFigure(ctx, spr, { anim: st.anim, t: st.t, dead: dead, dx: st.dx, dy: st.dy }, cx, fy, H_SOLDIER * (o.s || 1), { enemy: true, moving: o.moving, noShadow: o.noShadow }, now, x)) blockFig(ctx, cx, fy, H_SOLDIER * (o.s || 1), true);
    ctx.restore();
    if (o.noNumber) return;
    if (!obj.fixedLabel) {
      var px0 = x, py0 = y, num = Math.max(0, n);
      later(function () {
        S.plate(ctx, px0 + CW - 25, py0 + LANE_H - 15, 24, 15, 0.8);
        S.text(ctx, String(num), px0 + CW - 13, py0 + LANE_H - 3.5, 11, '#fff7dc');
      });
    }
    if (obj.stun) S.text(ctx, 'zz', x + CW - 10, y + 9, 9, '#cfe8ff');
    if (obj.mud > 0 || obj.bogged) S.text(ctx, 'stuck', x + 17, y + 9, 8, '#e8c9a0');
    if (obj.fixedLabel && n > 0) {
      S.plate(ctx, x + 2, y + 6, 24, 15, 0.82);
      S.text(ctx, String(n), x + 14, y + 17.5, 11, '#ffb0a0');
    }
    if (typeof obj.hold === 'number' && o.row === LF.ROWS - 1) drawHeld(ctx, x, y, obj.hold);
  }

  /* a group held by the base's rocks: a stone pile under its feet with the turns it still holds */
  function drawHeld(ctx, x, y, turns) {
    S.drawBaseIcon(ctx, 'rocks', x + 11, y + LANE_H - 7, 17);
    S.plate(ctx, x + 2, y + 1, 30, 11, 0.7);
    S.text(ctx, turns > 0 ? 'hold ' + (turns + 1) : 'held', x + 17, y + 9.5, 8, '#e8e2d2');
  }
  S.drawHeld = drawHeld;

  /* ---------- the base square: stakes or a palisade, rocks or a wall, the raider that gnaws it, flyers ---------- */
  /* the base prop a count shows: size 1, 3 (two or three) or 6 (four or more) */
  function propKey(kind, n) {
    var cfg = S.cfg || {}, name;
    if (kind === 'stakes') name = cfg.melee === 'palisade' ? 'palisade' : 'stakes';
    else name = cfg.ranged === 'wall' || cfg.ranged === 'bricks' ? 'wall' : 'rocks';
    return name + '-' + (n <= 1 ? 1 : (n <= 3 ? 3 : 6));
  }

  /* one small picture of the stakes or rocks, centred on (x, y), fitted into `size` px */
  S.drawBaseIcon = function (ctx, kind, x, y, size) {
    var p = A.BASE_SPRITES[propKey(kind, 3)], k;
    if (!p || !A.ready1(p)) return;
    k = size * 1.25 / Math.max(p.w, p.h);
    ctx.drawImage(p.im, x - p.ax * k, y + size * 0.5 - p.ay * k, p.w * k, p.h * k);
  };

  /* ---------- the lane's edge: two rows under the lanes, stakes (upper) and rocks (lower), one item per count ---------- */
  var GROUND = ENT_Y, STAKE_BASE = ENT_Y - 14, ROCK_BASE = ENT_Y - 0.5, LIMIT = 6, SPAN = CW - 4;

  function postStyle() {
    var c = S.cfg || {};
    if (c.palisade) return { h: 16, w: 9.2, rope: true };
    if (c.sharpStakes) return { h: 18, w: 7.6, rope: false };
    return { h: 15, w: 8.8, rope: false };
  }

  function rockStyle() {
    var c = S.cfg || {};
    return c.bricks ? 'bricks' : (c.stoneWall ? 'wall' : 'pile');
  }

  /* where item i of n sits in the lane: evenly spaced, centred */
  function itemX(col, n, i) {
    var pitch = Math.min(16, SPAN / n);
    return col * CW + CW / 2 + (i - (n - 1) / 2) * pitch;
  }
  S.baseItemPos = function (col, kind, n, i) {
    var x = n > LIMIT ? col * CW + 15 : itemX(col, n, i);
    return { x: x, y: kind === 'stakes' ? STAKE_BASE - 6 : ROCK_BASE - 5 };
  };
  S.baseLimit = LIMIT;

  function scaled(ctx, x, yb, k, fn) {
    ctx.save();
    ctx.translate(x, yb);
    ctx.scale(1, Math.max(0.05, k));
    fn();
    ctx.restore();
  }

  /* one wooden post, feet at (x, yb) */
  function drawPost(ctx, x, yb, w, h, k) {
    scaled(ctx, x, yb, k, function () { A.draw(ctx, 'base/post-tall', -w / 2, -h, w, h, '#b8702c'); });
  }

  /* one stone, feet at (x, yb), w wide */
  function drawStone(ctx, x, yb, w, h, form, j, k) {
    var pile = ['#a39d90', '#b6b0a2', '#938d81'], wall = ['#8794a2', '#98a4b0', '#7a8693'], brick = ['#c99f70', '#d6b084', '#bb9162'], cols = form === 'pile' ? pile : (form === 'wall' ? wall : brick), r = form === 'pile' ? h * 0.42 : (form === 'wall' ? 1.2 : 0.8);
    scaled(ctx, x, yb, k, function () {
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-w / 2, -h, w, h, r); else ctx.rect(-w / 2, -h, w, h);
      ctx.fillStyle = cols[j % 3];
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.fillStyle = form === 'bricks' ? 'rgba(255,240,205,0.65)' : 'rgba(255,255,255,0.4)';
      ctx.fillRect(-w / 2 + 1.5, -h + 1.2, w * 0.5, form === 'pile' ? 1.5 : 1.8);
      if (form === 'wall') { ctx.fillStyle = 'rgba(40,28,18,0.45)'; ctx.fillRect(-0.4, -h + 3, 0.8, h - 3.6); }
      if (form === 'bricks') { ctx.fillStyle = 'rgba(70,45,20,0.55)'; ctx.fillRect(-w / 2 + 1, -h * 0.52, w - 2, 0.9); }
    });
  }

  function drawPlate(ctx, x0, yTop, n, tint) {
    var pw = String(n).length > 1 ? 18 : 13, px = x0 + CW - 2 - pw;
    S.plate(ctx, px, yTop, pw, 12, 0.9);
    S.text(ctx, String(n), px + pw / 2, yTop + 10.4, 11, tint);
  }

  function drawStakeRow(ctx, col, n, k) {
    var st = postStyle(), i, x, xs, x0 = col * CW, h = st.h;
    if (n > LIMIT) {
      x = x0 + 15;
      drawPost(ctx, x - 5.5, STAKE_BASE, st.w, h - 2, k);
      drawPost(ctx, x + 5.5, STAKE_BASE, st.w, h - 2, k);
      drawPost(ctx, x, STAKE_BASE, st.w, h + 1, k);
      drawPlate(ctx, x0, STAKE_BASE - 12.5, n, '#ffe9a8');
      return;
    }
    for (i = 0; i < n; i++) drawPost(ctx, itemX(col, n, i), STAKE_BASE, st.w, h, k);
    if (st.rope && n > 1) {
      xs = [itemX(col, n, 0) - st.w / 2, itemX(col, n, n - 1) + st.w / 2];
      ctx.fillStyle = '#3f2410';
      ctx.fillRect(xs[0], STAKE_BASE - h * 0.5, xs[1] - xs[0], 2.2 * Math.max(0.3, k));
      ctx.fillStyle = '#d9a05a';
      ctx.fillRect(xs[0], STAKE_BASE - h * 0.5, xs[1] - xs[0], 0.7);
    }
  }

  function drawRockRow(ctx, col, n, k) {
    var form = rockStyle(), h = form === 'bricks' ? 8.5 : 10, i, pitch, w, x0 = col * CW, x;
    if (n > LIMIT) {
      x = x0 + 15;
      drawStone(ctx, x - 4.8, ROCK_BASE, 9.4, 6.4, form, 0, k);
      drawStone(ctx, x + 4.8, ROCK_BASE, 9.4, 6.4, form, 1, k);
      drawStone(ctx, x, ROCK_BASE - 6, 9.4, 6.4, form, 2, k);
      drawPlate(ctx, x0, ROCK_BASE - 11.5, n, '#e8e2d2');
      return;
    }
    pitch = Math.min(16, SPAN / n);
    w = Math.min(10.5, pitch - 0.6);
    for (i = 0; i < n; i++) drawStone(ctx, itemX(col, n, i), ROCK_BASE, w, h, form, i, k);
  }

  /* the lane's two rows. o.k below 1 scales the items in (planting) */
  S.drawBase = function (ctx, col, stakes, rocks, o) {
    o = o || NO;
    var k = o.k === undefined ? 1 : o.k;
    if (stakes > 0) drawStakeRow(ctx, col, stakes, k);
    if (rocks > 0) drawRockRow(ctx, col, rocks, k);
  };

  /* a raider on the base square: a bone group gnawing at the ground, claw marks in front of it */
  var gnaw = null;
  S.drawRaider = function (ctx, col, n, now, o) {
    o = o || NO;
    var obj = { side: 'enemy', kind: 'grunt', n: n, max: n, fixedLabel: true, raider: true }, x = col * CW + (o.dx || 0), i;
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
    drawEnemy(ctx, obj, x, ENT_Y - 6, { track: gnaw, ms: now % 900, alpha: o.alpha }, now);
  };

  /* a flyer: the sprite hovers above the lane, its shadow on the ground below */
  S.drawAir = function (ctx, obj, x, y, o, now) {
    var cx = x + CW / 2 + (o.dx || 0), gy = y + LANE_H - 4 + (o.dy || 0), al = o.alpha === undefined ? 1 : o.alpha, o2;
    ctx.save();
    ctx.globalAlpha = al;
    A.drawShadow(ctx, cx, gy, 34, 1);
    ctx.restore();
    o2 = Object.assign({}, o, { grounded: true, noShadow: true, dy: (o.dy || 0) - 20 + Math.sin(now / 210 + x * 0.1) * 2.5 });
    S.drawGroup(ctx, obj, x, y, o2, now);
  };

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
