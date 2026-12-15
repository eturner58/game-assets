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
  function snapSize(size) { return size <= 11.5 ? 11 : (size <= 14 ? 13 : (size <= 22 ? 15 : size)); }

  S.text = function (ctx, str, x, y, size, fill, align) {
    size = snapSize(size);
    ctx.font = 'bold ' + size + 'px Verdana, sans-serif';
    ctx.textAlign = align || 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(40,28,18,0.92)';
    ctx.strokeText(str, x, y);
    ctx.fillStyle = fill || '#fff7dc';
    ctx.fillText(str, x, y);
  };

  /* the check behind the badge layout: while S.audit is an array, every plate, badge and combo dot drawn inside a lane or entrance cell
     records its screen rectangle with that cell (S.cell); the page test reports overlaps and rectangles outside their cell */
  S.audit = null;
  S.cell = null;
  function note(kind, x, y, w, h) { if (S.audit && S.cell) S.audit.push({ kind: kind, x: x, y: y, w: w, h: h, cell: S.cell }); }
  S.note = note;

  S.plate = function (ctx, x, y, w, h, alpha) {
    note('plate', x, y, w, h);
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
    drawRim(ctx, pose, x + dx, y + dy, h, sx, sy);
    return A.drawPose(ctx, pose, x + dx, y + dy, h, sx, sy);
  }

  /* a 1 px light rim round a figure: the sprite is drawn far off canvas and its zero-blur shadow lands round the real one, offset a pixel each way */
  var RIM_FAR = 4000, RIM_STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  function drawRim(ctx, pose, x, y, h, sx, sy) {
    var k = ctx.getTransform().a;
    if (!A.ready1(pose)) return;
    ctx.save();
    ctx.shadowColor = 'rgba(255,247,220,0.95)';
    ctx.shadowBlur = 0;
    RIM_STEPS.forEach(function (o) {
      ctx.shadowOffsetX = (RIM_FAR + o[0]) * k;
      ctx.shadowOffsetY = o[1] * k;
      A.drawPose(ctx, pose, x - RIM_FAR, y, h, sx, sy);
    });
    ctx.restore();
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
    best = groups.filter(function (g) { return g.shield || g.slot === 'H'; })[0];
    if (best) groups.splice(0, 0, groups.splice(groups.indexOf(best), 1)[0]);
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
  function later(fn) {
    var cell = S.cell, run = function () { var keep = S.cell; S.cell = cell; fn(); S.cell = keep; };
    if (plateQueue) plateQueue.push(run); else run();
  }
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

  /* the heroes alive in the squad at this time (a beat's hp entries carry N once a hero falls) */
  function heroesAt(track, ms, n) {
    var k, v = n;
    if (!track) return n;
    for (k = 0; k < track.hp.length; k++) if (ms >= track.hp[k].t0 && track.hp[k].N !== undefined) v = track.hp[k].N;
    return v;
  }

  /* a second hero standing slightly behind and to the right of the front one (heroes beyond two show only in the count) */
  S.drawHeroBehind = function (ctx, obj, cx, fy, size, o, now) {
    if (LF.heroCount(obj) < 2) return;
    S.drawHeroFig(ctx, { G: obj.GX[0] }, cx + size * 0.17, fy - size * 0.04, size * 0.96, o, now, null, 0);
  };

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

  /* the hero's hit points: a heart and the number on a plate, its top left corner (or, with right set, its top right corner) at (x, y) */
  /* with count above 1 (heroes in the squad) a small x2 / x3 follows the front hero's hit points on the same plate */
  function heroHpWidth(ctx, hp, count) {
    var w = Math.ceil(textWidth(ctx, String(Math.max(0, hp)))) + 14;
    if (count > 1) {
      ctx.font = 'bold 9px Verdana, sans-serif';
      w += Math.ceil(ctx.measureText('x' + count).width) + 1;
    }
    return w;
  }
  S.drawHeroHp = function (ctx, x, y, hp, right, count) {
    var str = String(Math.max(0, hp)), w = heroHpWidth(ctx, hp, count), tw = textWidth(ctx, str), cs = count > 1 ? 'x' + count : '', cw;
    if (right) x -= w;
    if (cs) {
      /* the wider plate with a count is a little shorter and sits half a pixel higher, so it stays clear of a weapon picture above the bottom row */
      y -= 0.5;
      S.plate(ctx, x, y, w, CHIPH - 1.5, 0.88);
      LF.art.draw(ctx, 'icons/heart', x + 1.5, y + 0.5, 9, 9, '#d94a4a');
      ctx.font = 'bold 9px Verdana, sans-serif';
      cw = Math.ceil(ctx.measureText(cs).width);
      S.text(ctx, str, x + 12 + tw / 2, y + CHIPH - 3, 11, '#fff7dc');
      S.text(ctx, cs, x + w - 1.5 - cw / 2, y + CHIPH - 3.5, 9, '#ffd36a');
      return w;
    }
    S.plate(ctx, x, y, w, CHIPH, 0.88);
    LF.art.draw(ctx, 'icons/heart', x + 1.5, y + 1, 10, 10, '#d94a4a');
    S.text(ctx, str, x + w - 1.5 - tw / 2, y + CHIPH - 2, 11, '#fff7dc');
    return w;
  };

  /* count badge: a dark disc with a light rim, centred on (x, y) */
  /* the three combos: the name flashed when one fires, its colour (hex and rgb) and the steady marker's colour */
  S.COMBO = {
    shieldsword: { name: 'Shield wall', colour: '#8ec5ff', rgb: '142,197,255' },
    lance: { name: 'Lance', colour: '#ffe27a', rgb: '255,226,122' },
    cover: { name: 'Cover fire', colour: '#9fe8a8', rgb: '159,232,168' }
  };

  /* which combos a squad (or the staging area's pieces) already has assembled, from its own kit */
  S.comboIds = function (u) {
    var ids = [];
    if (!u || !S.cfg || !S.cfg.combos) return ids;
    if ((u.H || 0) > 0 && (u.S || 0) > 0) ids.push('shieldsword');
    if (((u.H || 0) > 0 && (u.B || 0) > 0) || u.covered) ids.push('cover');
    return ids;
  };

  /* ---------- badges: one compact row per squad, inside its own cell ---------- */
  /* Bottom row, in three fixed slots from the left edge: soldiers, strike per clash round, toughness. Top row: combo dots at the left,
     the weapon multiplier after them, the hero's hit points at the right. A faint weapon or heart picture sits behind the strike and
     toughness numbers so two-digit late-run numbers still fit the 60 px cell. */
  var CHIPH = 12, SLOT = 19.3;
  S.CHIPH = CHIPH;
  function textWidth(ctx, str) { ctx.font = 'bold 11px Verdana, sans-serif'; return ctx.measureText(str).width; }
  function shown(v) { return String(Math.min(99, Math.round(v))); }

  /* one chip with its left edge at x: a dark plate and the number; returns its width. With an icon, a small picture of the weapon or
     heart sits just above the number (the row has no room beside it for two-digit numbers). */
  S.chip = function (ctx, str, x, y, colour, icon, inside) {
    var w = Math.min(SLOT - 0.5, Math.ceil(textWidth(ctx, str)) + 3);
    S.plate(ctx, x, y, w, CHIPH, 0.88);
    if (icon && inside) {
      ctx.save();
      ctx.globalAlpha *= 0.55;
      A.draw(ctx, icon, x + w / 2 - 5, y + 1, 10, 10, colour);
      ctx.restore();
    } else if (icon) {
      note('icon', x + w / 2 - 4, y - 7, 8, 8);
      A.draw(ctx, icon, x + w / 2 - 4, y - 7, 8, 8, colour);
    }
    S.text(ctx, str, x + w / 2, y + CHIPH - 2, 11, colour);
    return w;
  };

  S.drawComboPips = function (ctx, ids, x, y) {
    ids.forEach(function (id, j) {
      note('pip', x + j * 10 - 5, y - 5, 10, 10);
      ctx.beginPath();
      ctx.arc(x + j * 10, y, 4, 0, Math.PI * 2);
      ctx.fillStyle = S.COMBO[id].colour;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(40,28,18,0.92)';
      ctx.stroke();
    });
  };

  /* the bottom row for a squad or a waiting squad whose cell has its top left corner at (x, y) and the given height */
  S.drawBadgeRow = function (ctx, u, x, y, h, count, strike, blocked, inside) {
    var by = y + h - CHIPH - 0.5;
    if (count > 0) S.chip(ctx, shown(count), x + 1, by, '#fff7dc');
    if ((strike > 1 && strike !== count) || blocked) S.chip(ctx, blocked ? '0' : shown(strike), x + 1 + SLOT, by, blocked ? '#ff9a8a' : '#ffe9a8', 'icons/' + A.iconName((S.cfg && S.cfg.melee) || 'stick'), inside);
    if ((u.tough || 0) > 0) S.chip(ctx, shown(u.tough), x + 1 + 2 * SLOT, by, '#8ec5ff', 'icons/heart', inside);
  };

  /* the top row from the left edge up to `right`: combo dots first, then (waiting squads only) the hero's hit points, then the weapon
     multiplier; an item that does not fit before `right` is left out, so nothing ever overlaps */
  S.drawTopRow = function (ctx, u, ids, x, y, right, hp, heroes) {
    var tx = x + 1, m = Math.max(u.xS || 1, u.xL || 1, u.xB || 1, u.xH || 1), w, shownIds = ids.filter(function (id, j) { return tx + (j + 1) * 10 <= right; });
    S.drawComboPips(ctx, shownIds, tx + 5, y + 6);
    tx += shownIds.length * 10 + (shownIds.length ? 1 : 0);
    if (hp > 0) {
      w = heroHpWidth(ctx, hp, heroes);
      if (tx + w <= right) tx += S.drawHeroHp(ctx, tx, y + 1, hp, false, heroes) + 1;
    }
    if (m > 1) {
      w = Math.ceil(textWidth(ctx, 'x' + m)) + 3;
      if (tx + w <= right) S.chip(ctx, 'x' + m, tx, y + 0.5, '#ffd36a');
    }
  };

  /* draw one lane object (a squad or an enemy group) with its top-left corner at (x, y).
     o: { s scale, alpha, moving, dx, dy, track, ms, noNumber, noHero, row, grounded } */
  S.drawGroup = function (ctx, obj, x, y, o, now) {
    o = o || NO;
    if (obj.air && !o.grounded) { S.drawAir(ctx, obj, x, y, o, now); return; }
    if (obj.side === 'enemy') drawEnemy(ctx, obj, x, y, o, now);
    else drawSquad(ctx, obj, x, y, o, now);
    S.cell = null;
  };

  /* the badges of a waiting squad and its loose weapons, in the entrance cell whose top left corner is (x, y): the same bottom row as a
     squad in the lane, combo dots, multiplier and the hero's hit points on the top left, loose weapons (a faint picture behind each
     number) on the top right */
  S.drawWaiting = function (ctx, x, y, body, e, ids, hp, heroes) {
    var m, spares, row1 = [], row2 = [], used = 0;
    S.cell = { x: x, y: y, w: CW, h: ENT_H };
    if (body && body.n > 0) S.drawBadgeRow(ctx, body, x, y, ENT_H, body.n, S.cfg ? LF.squadStrike(body, S.cfg) : 0, false, true);
    spares = [['H', e.H || 0, 'shield'], ['S', e.S || 0, 'sword'], ['L', e.L || 0, 'spear'], ['B', e.B || 0, 'bow']].filter(function (sp) { return sp[1] > 0; });
    spares.forEach(function (sp) {
      var item = { kind: sp[2], str: shown(sp[1]), w: Math.ceil(textWidth(ctx, shown(sp[1]))) + 12 };
      if (used + item.w + 1 <= CW - 2) { row1.push(item); used += item.w + 1; } else if (!(body && body.n > 0)) row2.push(item);
    });
    [[row1, y + 1], [row2, y + 2 + CHIPH]].forEach(function (rw) {
      var tot = rw[0].reduce(function (t, it) { return t + it.w + 1; }, 0), sx = x + CW - tot;
      rw[0].forEach(function (it) {
        S.plate(ctx, sx, rw[1], it.w, CHIPH, 0.88);
        A.draw(ctx, 'icons/' + A.iconName(A.tileName(it.kind, window.RUN)), sx + 2, rw[1] + 2, 8, 8, A.tileColour(it.kind));
        S.text(ctx, it.str, sx + it.w - 1.5 - textWidth(ctx, it.str) / 2, rw[1] + CHIPH - 2, 11, '#fff7dc');
        sx += it.w + 1;
      });
    });
    m = { xS: Math.max((body && body.xS) || 1, e.xS || 1), xL: Math.max((body && body.xL) || 1, e.xL || 1), xB: Math.max((body && body.xB) || 1, e.xB || 1), xH: Math.max((body && body.xH) || 1, e.xH || 1) };
    S.drawTopRow(ctx, m, ids, x, y, x + CW - used - 1, hp, heroes);
    S.cell = null;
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
    S.cell = { x: x + (o.dx || 0), y: y + (o.dy || 0), w: CW, h: LANE_H };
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
    if (hero) S.drawHeroBehind(ctx, obj, x + 20 * sc + (o.dx || 0), y + LANE_H - 4 + (o.dy || 0), 80 * sc, o, now);
    if (hero) hpNow = S.drawHeroFig(ctx, obj, x + 20 * sc + (o.dx || 0), y + LANE_H - 4 + (o.dy || 0), 80 * sc, o, now, track, ms);
    label = numAt(track, ms, obj.n);
    if (!o.noNumber) {
      later((function (bx, by, lab, hp, calm, heroes) {
        return function () {
          var right = bx + CW - 1;
          ctx.save();
          ctx.globalAlpha = alpha;
          if (lab > 0 && n > 0) S.drawBadgeRow(ctx, obj, bx, by, LANE_H, lab, calm ? LF.squadStrike(obj, S.cfg) : 0, o.blocked);
          if (hp > 0) right -= S.drawHeroHp(ctx, right, by + 0.5, hp, true, heroes) + 1;
          S.drawTopRow(ctx, obj, S.comboIds(obj), bx, by, right);
          ctx.restore();
        };
      })(x + (o.dx || 0), y + (o.dy || 0), label, hero ? hpNow : 0, !!S.cfg && !(track && track.dead > 0), hero ? heroesAt(track, ms, LF.heroCount(obj)) : 0));
    }
    if (obj.stun && !o.noNumber) S.text(ctx, 'zz', x + CW - 10, y + 9, 9, '#cfe8ff');
    ctx.globalAlpha = 1;
  }

  function mudTurns(obj) { return Math.max(obj.mud || 0, typeof obj.stun === 'number' ? obj.stun : 0); }
  function inMud(obj) { return obj.mud > 0 || obj.bogged || typeof obj.stun === 'number'; }

  /* the mud a bogged group stands in: a brown puddle under its feet, k 0..1 grows it in */
  S.drawMudSplat = function (ctx, cx, fy, k) {
    ctx.save();
    ctx.fillStyle = '#6b4a2a';
    ctx.beginPath();
    ctx.ellipse(cx, fy - 1, 17 * k, 5.5 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a6238';
    ctx.beginPath();
    ctx.ellipse(cx - 3, fy - 2, 9 * k, 2.6 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  /* a mud patch lying on a lane cell: the splat flat on the ground, with its count when more than one is stacked and nobody stands on it */
  S.drawMudPatch = function (ctx, col, row, count, occupied) {
    var x = col * CW + CW / 2, fy = S.rowY(row) + LANE_H - 3;
    S.drawMudSplat(ctx, x, fy, 1);
    if (count > 1 && !occupied) S.text(ctx, 'x' + count, x, fy - 4, 11, '#e8c9a0');
  };

  /* a shield-bearer's shield: a bright badge while it holds, a dimmed crossed-out one once it is broken (the art has no shieldless pose);
     it keeps the top right corner of the cell */
  function drawShieldMark(ctx, x, y, broken, alpha) {
    var sx = x + CW - 16, sy = y + 2;
    ctx.save();
    ctx.globalAlpha = alpha;
    S.plate(ctx, sx - 1, sy - 1, 15, 15, broken ? 0.55 : 0.72);
    if (broken) {
      ctx.globalAlpha = alpha * 0.5;
      A.draw(ctx, 'icons/shield', sx, sy, 13, 13, '#9aa3ad');
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(40,28,18,0.92)';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(sx + 1, sy + 12); ctx.lineTo(sx + 12, sy + 1); ctx.stroke();
      ctx.strokeStyle = '#ff6a4a';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    } else A.draw(ctx, 'icons/shield', sx, sy, 13, 13, '#9aa3ad');
    ctx.restore();
  }

  /* an enemy group is one sprite of its kind (the rubble thrower has its own) with the group's count on a plate */
  function drawEnemy(ctx, obj, x, y, o, now) {
    var spr = A.enemySprite(obj), track = o.track, ms = o.ms || 0, sh = shifted(o, x, y), st, alpha, n, cx, fy, i, total, dead = false, k, d, bodyH;
    x = sh.x; y = sh.y;
    S.cell = { x: x + (o.dx || 0), y: y + (o.dy || 0), w: CW, h: LANE_H };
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
    if (inMud(obj)) S.drawMudSplat(ctx, cx, fy, 1);
    bodyH = H_SOLDIER * (o.s || 1) * (obj.kind === 'greatshaman' ? 0.75 : 1);
    if (!spr || !drawFigure(ctx, spr, { anim: st.anim, t: st.t, dead: dead, dx: st.dx, dy: st.dy }, cx, fy, bodyH, { enemy: true, moving: o.moving, noShadow: o.noShadow }, now, x)) blockFig(ctx, cx, fy, bodyH, true);
    ctx.restore();
    if (o.noNumber || obj.kind === 'greatshaman') return;
    if (LF.counter(obj.kind, 'shield', false) && !dead) drawShieldMark(ctx, x, y, !!obj.broken || (track && track.breakAt !== undefined && ms >= track.breakAt), alpha);
    if (!obj.fixedLabel) {
      var px0 = x, py0 = y, num = Math.max(0, n);
      later(function () {
        var str = shown(num), w = Math.min(SLOT - 0.5, Math.ceil(textWidth(ctx, str)) + 3);
        S.chip(ctx, str, px0 + CW - 1 - w, py0 + LANE_H - CHIPH - 0.5, '#fff7dc');
      });
    }
    if (obj.stun && !inMud(obj)) S.text(ctx, 'zz', x + 17, y + 9, 9, '#cfe8ff');
    if (inMud(obj)) {
      var lab = mudTurns(obj) > 1 ? 'x' + mudTurns(obj) : 'stuck';
      note('label', x + 17 - textWidth(ctx, lab) / 2, y - 1, textWidth(ctx, lab), 11);
      S.text(ctx, lab, x + 17, y + 9, 11, '#e8c9a0');
    }
    if (obj.fixedLabel && n > 0) S.chip(ctx, shown(n), x + 1, y + 1, '#ffb0a0');
    if (typeof obj.hold === 'number' && o.row === LF.ROWS - 1) drawHeld(ctx, x, y, obj.hold);
  }

  /* a group held by the base's rocks: a stone pile under its feet with the turns it still holds */
  function drawHeld(ctx, x, y, turns) {
    var lab = turns > 0 ? 'hold ' + (turns + 1) : 'held', w = Math.ceil(textWidth(ctx, lab)) + 4;
    S.drawBaseIcon(ctx, 'rocks', x + 11, y + LANE_H - 7, 17);
    S.plate(ctx, x + 1, y + 1, w, CHIPH, 0.78);
    S.text(ctx, lab, x + 1 + w / 2, y + CHIPH - 1, 11, '#e8e2d2');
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

  /* ---------- the lane's edge: stakes (upper row) and rocks (lower row), drawn in groups of five ---------- */
  /* a full five is one roped bundle of posts or one pyramid of stones (3 under 2); the rest stand loose to the right.
     Up to 15 are drawn literally; past 15 three groups stay and a count plate sits beside them. */
  var STAKE_BASE = ENT_Y - 10, ROCK_BASE = ENT_Y + 8, SHOW = 15, X0 = 1, FIT = 58, SS = 4, PLATE_H = 12;
  var shapes = {};
  S.baseLimit = SHOW;

  /* style at scale f (1 = full size: stake 20 px tall, stone 9.6 px wide); gw is one five-bundle's width */
  function postStyle(f) {
    var c = S.cfg || {}, st;
    if (c.palisade) st = { form: 'palisade', h: 21, w: 5 };
    else if (c.sharpStakes) st = { form: 'sharp', h: 22, w: 4.5 };
    else st = { form: 'stakes', h: 20, w: 4.8 };
    st.h *= f; st.w *= f; st.gw = 16.3 * f; st.gap = 2.1 * f; st.lp = 6.9 * f; st.f = f;
    st.pitch = (st.gw - st.w) / 4;
    return st;
  }

  function stoneStyle(f) {
    var c = S.cfg || {}, form = c.bricks ? 'bricks' : (c.stoneWall ? 'wall' : 'pile'), w = (form === 'bricks' ? 10.2 : 9.6) * f,
      h = w * (form === 'bricks' ? 0.8 : (form === 'wall' ? 0.95 : 1.045)), pitch = w * 0.88;
    return { form: form, w: w, h: h, pitch: pitch, gw: w + 2 * pitch, gap: 2.1 * f, lp: w * 0.8, f: f };
  }

  function styleAt(kind, f) { return kind === 'stakes' ? postStyle(f) : stoneStyle(f); }

  function rowWidth(st, m) {
    var G = Math.floor(m / 5), L = m - G * 5;
    return G * st.gw + Math.max(0, G - 1) * st.gap + (L > 0 ? (G > 0 ? st.gap : 0) + (L - 1) * st.lp + st.w : 0);
  }

  /* the style a row of n uses: full size while it fits the lane, shrunk (not below half) as the count grows */
  function rowStyle(kind, n) {
    var m = Math.min(n, SHOW), w1 = rowWidth(styleAt(kind, 1), m), f = Math.max(0.5, Math.min(1, FIT / w1));
    return styleAt(kind, Math.round(f * 50) / 50);
  }

  /* pre-render one shape (feet at the origin) into an offscreen canvas, once per key */
  function shape(key, w, h, fn) {
    var s = shapes[key], c, g;
    if (s) return s;
    c = document.createElement('canvas');
    c.width = Math.ceil((w + 4) * SS);
    c.height = Math.ceil((h + 4) * SS);
    g = c.getContext('2d');
    g.scale(SS, SS);
    g.translate(2, h + 2);
    fn(g);
    s = shapes[key] = { c: c, ox: 2, oy: h + 2, w: c.width / SS, h: c.height / SS };
    return s;
  }

  function drawShape(ctx, s, x, yb, k) {
    ctx.save();
    ctx.translate(x, yb);
    ctx.scale(1, Math.max(0.05, k));
    ctx.drawImage(s.c, -s.ox, -s.oy, s.w, s.h);
    ctx.restore();
  }

  /* a band of rope across x..x+w at height y (up from the feet) */
  function rope(g, x, w, y) {
    var i;
    g.fillStyle = '#3f2410';
    g.fillRect(x - 0.9, y - 2, w + 1.8, 4);
    g.fillStyle = '#e0c48c';
    g.fillRect(x - 0.1, y - 1.1, w + 0.2, 2.2);
    g.fillStyle = '#a98450';
    for (i = x + 1.2; i < x + w - 0.4; i += 2.2) g.fillRect(i, y - 1.1, 0.5, 2.2);
  }

  function stakeShape(st, bundle) {
    var img = A.img('base/post-tall'), w = bundle ? st.gw + 2 : st.w + 2, i;
    if (!img) return null;
    return shape('stake-' + st.form + st.f + (bundle ? '-b' : '-l'), w, st.h, function (g) {
      if (bundle) {
        for (i = 0; i < 5; i++) g.drawImage(img, i * st.pitch, -st.h, st.w, st.h);
        rope(g, 0, st.gw, -st.h * 0.4);
        if (st.form === 'palisade') rope(g, 0, st.gw, -st.h * 0.78);
      } else {
        g.drawImage(img, 0, -st.h, st.w, st.h);
        if (st.form === 'palisade') rope(g, 0, st.w, -st.h * 0.45);
      }
    });
  }

  /* one stone centred on xc, resting on yb */
  function drawStone(g, xc, yb, w, h, form, j) {
    var pile = ['#a39d90', '#b6b0a2', '#938d81'], wall = ['#8794a2', '#98a4b0', '#7a8693'], brick = ['#c99f70', '#d6b084', '#bb9162'],
      cols = form === 'pile' ? pile : (form === 'wall' ? wall : brick), r = form === 'pile' ? h * 0.42 : (form === 'wall' ? 0.9 : 0.5);
    g.beginPath();
    if (g.roundRect) g.roundRect(xc - w / 2, yb - h, w, h, r); else g.rect(xc - w / 2, yb - h, w, h);
    g.fillStyle = cols[j % 3];
    g.fill();
    g.lineWidth = 0.7;
    g.strokeStyle = INK;
    g.stroke();
    g.fillStyle = form === 'bricks' ? 'rgba(255,240,205,0.65)' : 'rgba(255,255,255,0.4)';
    g.fillRect(xc - w / 2 + 1, yb - h + 0.9, w * 0.45, 0.9);
    if (form === 'wall') { g.fillStyle = 'rgba(40,28,18,0.45)'; g.fillRect(xc - 0.25, yb - h + 2, 0.5, h - 2.6); }
    if (form === 'bricks') { g.fillStyle = 'rgba(70,45,20,0.55)'; g.fillRect(xc - w / 2 + 0.8, yb - h * 0.5, w - 1.6, 0.6); }
  }

  function stoneShape(st, pyramid) {
    var w = pyramid ? st.gw : st.w;
    return shape('stone-' + st.form + st.f + (pyramid ? '-b' : '-l'), w, st.h * 2, function (g) {
      var i;
      if (pyramid) {
        for (i = 0; i < 3; i++) drawStone(g, st.w / 2 + i * st.pitch, 0, st.w, st.h, st.form, i);
        for (i = 0; i < 2; i++) drawStone(g, st.w / 2 + st.pitch / 2 + i * st.pitch, -(st.h - 0.6), st.w, st.h, st.form, i + 1);
      } else drawStone(g, st.w / 2, 0, st.w, st.h, st.form, 1);
    });
  }

  /* centre of item i (0-based, groups first then loose) in a row of n; past 15 the row shows 15 */
  S.baseItemPos = function (col, kind, n, i) {
    var m = Math.min(n, SHOW), G = Math.floor(m / 5), x0 = col * CW + X0, st = rowStyle(kind, n), x, j;
    i = Math.max(0, Math.min(i, m - 1));
    if (i < G * 5) {
      j = i % 5;
      x = x0 + Math.floor(i / 5) * (st.gw + st.gap) + (kind === 'stakes' ? st.w / 2 + j * st.pitch : (j < 3 ? st.w / 2 + j * st.pitch : st.w / 2 + st.pitch / 2 + (j - 3) * st.pitch));
    } else x = x0 + G * (st.gw + st.gap) + (i - G * 5) * st.lp + st.w / 2;
    return { x: x, y: kind === 'stakes' ? STAKE_BASE - st.h * 0.35 : ROCK_BASE - st.h * 0.6 };
  };

  function countPlate(ctx, col, n, yMid, yAbove, st) {
    var txt = String(n), pw = Math.max(18, txt.length * 7.8 + 3), px = col * CW + CW - 0.5 - pw, py = yMid - PLATE_H / 2;
    if (px < col * CW + X0 + 3 * st.gw + 2 * st.gap + 0.5) py = yAbove - PLATE_H - 1;
    S.plate(ctx, px, py, pw, PLATE_H, 0.95);
    S.text(ctx, txt, px + pw / 2, py + 9.6, 11, '#ffffff');
  }

  function drawRow(ctx, col, n, k, kind) {
    var st = rowStyle(kind, n), base = kind === 'stakes' ? STAKE_BASE : ROCK_BASE, m = Math.min(n, SHOW), G = Math.floor(m / 5), L = m - G * 5,
      x0 = col * CW + X0, gs = kind === 'stakes' ? stakeShape(st, true) : stoneShape(st, true), ls = kind === 'stakes' ? stakeShape(st, false) : stoneShape(st, false), i;
    if (!gs || !ls) return;
    for (i = 0; i < G; i++) drawShape(ctx, gs, x0 + i * (st.gw + st.gap), base, k);
    for (i = 0; i < L; i++) drawShape(ctx, ls, x0 + G * (st.gw + st.gap) + i * st.lp, base, k);
    if (n > SHOW) countPlate(ctx, col, n, kind === 'stakes' ? STAKE_BASE - st.h * 0.35 : ROCK_BASE - st.h * 0.6, kind === 'stakes' ? STAKE_BASE - st.h : ROCK_BASE - st.h * 2, st);
  }

  /* the lane's two rows. o.k below 1 scales the items in (planting) */
  S.drawBase = function (ctx, col, stakes, rocks, o) {
    o = o || NO;
    var k = o.k === undefined ? 1 : o.k;
    if (stakes > 0) drawRow(ctx, col, stakes, k, 'stakes');
    if (rocks > 0) drawRow(ctx, col, rocks, k, 'rocks');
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
    if (o.hold > 0) {
      ctx.save();
      ctx.globalAlpha = o.alpha === undefined ? 1 : o.alpha;
      if (o.by === 'mud') A.draw(ctx, 'tiles/mud-t1', x + CW - 25, ENT_Y - 22, 18, 18, '#6b4a2a');
      else drawBaseIconAt(ctx, x + CW - 16, ENT_Y - 22);
      S.plate(ctx, x + CW - 25, ENT_Y - 6, 22, CHIPH, 0.78);
      S.text(ctx, 'x' + o.hold, x + CW - 14, ENT_Y + CHIPH - 7, 11, '#e8e2d2');
      ctx.restore();
    }
  };
  function drawBaseIconAt(ctx, x, y) { S.drawBaseIcon(ctx, 'rocks', x, y, 15); }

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
      if (f.k) {
        ctx.save();
        ctx.translate(f.x, f.y - (f.rise === undefined ? 14 : f.rise) * S.easeOut(u));
        ctx.scale(f.k * (u < 0.15 ? 0.6 + 0.4 * u / 0.15 : 1), f.k * (u < 0.15 ? 0.6 + 0.4 * u / 0.15 : 1));
        S.text(ctx, f.str, 0, 0, f.size || 13, f.fill || '#ffe9a8');
        ctx.restore();
      } else S.text(ctx, f.str, f.x, f.y - 14 * S.easeOut(u), f.size || 13, f.fill || '#ffe9a8');
      ctx.globalAlpha = 1;
    },
    streak: function (ctx, f, u) {
      ctx.save();
      ctx.globalAlpha = (1 - u) * 0.65;
      ctx.strokeStyle = f.colour || '#fffbe8';
      ctx.lineWidth = f.width || 1.6;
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
