var LF = (typeof LF !== 'undefined' && LF) || (typeof globalThis !== 'undefined' && globalThis.LF) || {};
if (typeof globalThis !== 'undefined') globalThis.LF = LF;

LF.ROWS = 6;
LF.COLS = 6;
LF.LANE_LEN = 6;

LF.makeRng = function (seed) {
  var a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

LF.defaultConfig = function () {
  var d = LF.DEFAULT_CONFIG, out = {}, k;
  for (k in d) out[k] = d[k];
  out.weights = Object.assign({}, d.weights);
  return out;
};

LF.mergeConfig = function (c) {
  var d = LF.defaultConfig();
  var out = {}, k;
  c = c || {};
  for (k in d) if (k !== 'weights') out[k] = d[k];
  for (k in c) if (k !== 'weights') out[k] = c[k];
  out.weights = Object.assign({}, d.weights, c.weights || {});
  return out;
};

LF.randomKind = function (rng, weights) {
  var w = weights || LF.defaultConfig().weights;
  var total = 0, i, x, last = null;
  for (i = 0; i < LF.ALL_KINDS.length; i++) total += w[LF.ALL_KINDS[i]] || 0;
  x = rng() * total;
  for (i = 0; i < LF.ALL_KINDS.length; i++) {
    if (!(w[LF.ALL_KINDS[i]] > 0)) continue;
    last = LF.ALL_KINDS[i];
    x -= w[LF.ALL_KINDS[i]];
    if (x < 0) return last;
  }
  return last;
};

LF.copyGrid = function (grid) {
  return grid.map(function (row) { return row.slice(); });
};

LF.isCurse = function (k) { return k === 'grave' || k === 'ember'; };
LF.inert = function (k) { return k === null || k === undefined || k === 'rubble' || k === 'grave' || k === 'ember'; };

LF.findMatches = function (grid, config) {
  var rows = grid.length;
  var cols = grid[0].length;
  var runs = [];
  var r, c, e, k;
  for (r = 0; r < rows; r++) {
    c = 0;
    while (c < cols) {
      e = c;
      while (e + 1 < cols && grid[r][e + 1] === grid[r][c]) e++;
      if (e - c + 1 >= 3 && !LF.inert(grid[r][c])) {
        var hrun = [];
        for (k = c; k <= e; k++) hrun.push({ r: r, c: k });
        runs.push({ dir: 'h', cells: hrun });
      }
      c = e + 1;
    }
  }
  for (c = 0; c < cols; c++) {
    r = 0;
    while (r < rows) {
      e = r;
      while (e + 1 < rows && grid[e + 1][c] === grid[r][c]) e++;
      if (e - r + 1 >= 3 && !LF.inert(grid[r][c])) {
        var vrun = [];
        for (k = r; k <= e; k++) vrun.push({ r: k, c: c });
        runs.push({ dir: 'v', cells: vrun });
      }
      r = e + 1;
    }
  }
  if (config && (config.squares || (config.squareKinds && config.squareKinds.length))) {
    for (r = 0; r + 1 < rows; r++) {
      for (c = 0; c + 1 < cols; c++) {
        k = grid[r][c];
        if (LF.inert(k)) continue;
        if (!config.squares && config.squareKinds.indexOf(k) < 0) continue;
        if (grid[r][c + 1] === k && grid[r + 1][c] === k && grid[r + 1][c + 1] === k) {
          runs.push({ dir: 's', cells: [{ r: r, c: c }, { r: r, c: c + 1 }, { r: r + 1, c: c }, { r: r + 1, c: c + 1 }] });
        }
      }
    }
  }
  var parent = [];
  var marked = [];
  var i;
  for (i = 0; i < rows * cols; i++) { parent[i] = i; marked[i] = false; }
  function find(x) {
    while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
    return x;
  }
  runs.forEach(function (run) {
    var a = run.cells[0].r * cols + run.cells[0].c;
    marked[a] = true;
    run.cells.forEach(function (cell) {
      var b = cell.r * cols + cell.c;
      marked[b] = true;
      parent[find(b)] = find(a);
    });
  });
  var groups = {};
  var order = [];
  for (r = 0; r < rows; r++) {
    for (c = 0; c < cols; c++) {
      i = r * cols + c;
      if (!marked[i]) continue;
      var root = find(i);
      if (!groups[root]) {
        groups[root] = { kind: grid[r][c], cells: [], runs: [] };
        order.push(root);
      }
      groups[root].cells.push({ r: r, c: c });
    }
  }
  runs.forEach(function (run) {
    groups[find(run.cells[0].r * cols + run.cells[0].c)].runs.push(run);
  });
  return order.map(function (root) {
    var g = groups[root];
    LF.describeShape(g);
    delete g.runs;
    return g;
  });
};

LF.describeShape = function (g) {
  var rs = g.runs, h, v, i, j, hr, vr, corner, other, endH, endV;
  g.shape = 'mixed';
  if (rs.length === 1) {
    if (rs[0].dir === 's') g.shape = 'square';
    else {
      g.dir = rs[0].dir;
      g.len = rs[0].cells.length;
      g.shape = g.len >= 5 ? 'line5' : 'line' + g.len;
    }
    return;
  }
  if (rs.length !== 2 || rs[0].dir === rs[1].dir || rs[0].dir === 's' || rs[1].dir === 's') return;
  hr = rs[0].dir === 'h' ? rs[0].cells : rs[1].cells;
  vr = rs[0].dir === 'h' ? rs[1].cells : rs[0].cells;
  for (i = 0; i < hr.length; i++) {
    for (j = 0; j < vr.length; j++) {
      if (hr[i].r === vr[j].r && hr[i].c === vr[j].c) { h = i; v = j; }
    }
  }
  if (h === undefined) return;
  endH = h === 0 || h === hr.length - 1;
  endV = v === 0 || v === vr.length - 1;
  if (endH && endV) {
    corner = hr[h];
    other = h === 0 ? hr[hr.length - 1] : hr[0];
    g.shape = 'L';
    g.corner = { r: corner.r, c: corner.c };
    g.foot = other.c > corner.c ? 1 : -1;
  } else if (endH || endV) {
    g.shape = 'T';
  } else {
    g.shape = 'cross';
  }
};

LF.isLegalSwap = function (state, r1, c1, r2, c2) {
  var R = LF.ROWS, C = LF.COLS;
  if (state.over) return false;
  if (r1 < 0 || c1 < 0 || r1 >= R || c1 >= C) return false;
  if (r2 < 0 || c2 < 0 || r2 >= R || c2 >= C) return false;
  if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return false;
  if (state.grid[r1][c1] === null || state.grid[r2][c2] === null) return false;
  var g = LF.copyGrid(state.grid);
  var t = g[r1][c1];
  g[r1][c1] = g[r2][c2];
  g[r2][c2] = t;
  return LF.findMatches(g, state.config).length > 0;
};

LF.legalMoves = function (state) {
  var moves = [];
  var R = LF.ROWS, C = LF.COLS;
  var r, c;
  function pair(ra, ca, rb, cb) {
    if (LF.isLegalSwap(state, ra, ca, rb, cb)) {
      moves.push({ r1: ra, c1: ca, r2: rb, c2: cb });
      moves.push({ r1: rb, c1: cb, r2: ra, c2: ca });
    }
  }
  for (r = 0; r < R; r++) {
    for (c = 0; c < C; c++) {
      if (c + 1 < C) pair(r, c, r, c + 1);
      if (r + 1 < R) pair(r, c, r + 1, c);
    }
  }
  return moves;
};

LF.makeUnit = function (n, S, B, H, L, tough) {
  return { side: 'player', n: n, S: S || 0, B: B || 0, H: H || 0, L: L || 0, tough: tough || 0 };
};

// Hits a squad shrugs off before a soldier falls (one icon, one result: bonuses make squads tougher, not bigger).
LF.useTough = function (u, hits) {
  var used = Math.min(u.tough || 0, hits);
  if (used > 0) u.tough -= used;
  return used;
};

// Living heroes in a squad: G is the front hero's hit points, GX the hit points of the heroes behind it.
LF.heroCount = function (u) {
  return (u.G || 0) > 0 ? 1 + (u.GX ? u.GX.length : 0) : 0;
};

LF.plainOf = function (u) {
  return u.n - (u.S || 0) - (u.L || 0) - u.B - LF.heroCount(u) - Math.max(0, (u.H || 0) - (u.S || 0) - (u.L || 0));
};

// Shield bearers stand at the front and take the hits first (round 15, Evan's ruling): a bearer with only a shield falls first, then a
// bearer with a weapon, taking it with him (bearers hold swords, then spears, first). After the bearers:
// holdLine (runs): plain soldiers stand in front of every other armed soldier and fall first, so weapon holders keep striking behind the line.
LF.fallFront = function (u, holdLine) {
  if ((u.G || 0) > 0) {
    u.G -= 1;
    if (u.G === 0) {
      u.n -= 1;
      if (u.GX && u.GX.length) u.G = u.GX.shift();
    }
    return;
  }
  if ((u.H || 0) > 0) {
    if (u.H <= (u.S || 0) + (u.L || 0)) {
      if (u.S > 0) u.S -= 1;
      else u.L -= 1;
    }
    u.H -= 1;
    u.n -= 1;
    return;
  }
  if (holdLine && LF.plainOf(u) > 0) {
    u.n -= 1;
    return;
  }
  if (u.S > 0) u.S -= 1;
  else if (LF.plainOf(u) <= 0) {
    if ((u.L || 0) > 0) u.L -= 1;
    else u.B -= 1;
  }
  u.n -= 1;
};

LF.resolveLanePoints = function (pts, waiting, config) {
  var cfg = LF.mergeConfig(config);
  var P = pts.P || 0, D = pts.D || 0, S = pts.S || 0, B = pts.B || 0;
  var pool = {
    H: (pts.H || 0) + (waiting.H || 0), S: S + (waiting.S || 0),
    L: (pts.L || 0) + (waiting.L || 0), B: B + (waiting.B || 0)
  };
  var fresh = { H: pts.H || 0, S: S, L: pts.L || 0, B: B };
  var n, assigned, take, charge = null, m = cfg.mastery || {}, Pw = LF.POWER;
  function left(p) {
    var w = { S: p.S, B: p.B };
    if (p.H) w.H = p.H;
    if (p.L) w.L = p.L;
    return w;
  }
  if (D > 0) {
    if (P > 0) {
      // Riders are the soldiers matched with the horses (round 15): they take their kit as any new squad does, charge with it, and keep it
      // when they dismount. The damage is set below, once the kit is known.
      charge = { n: D + cfg.chargeBonus + (m.cavalry ? Pw.mCavPass : 0), dmg: 0, rider: true };
    } else {
      return { squad: null, charge: { n: D + cfg.chargeBonus + (m.cavalry ? Pw.mCavPass : 0), dmg: cfg.trample * (m.cavalry ? Pw.mCavDmg : 1), rider: false }, waiting: left(pool) };
    }
  }
  if (P > 0) {
    n = P;
    // Each mastery held makes every new squad mSquad tougher; Swarm adds mHordeBonus on top (round 15: it no longer replaces the common bonus).
    var tough = cfg.squadBonus + Object.keys(LF.FAMILIES).filter(function (f) { return m[f]; }).length * Pw.mSquad + (m.horde ? Pw.mHordeBonus : 0);
    assigned = 0;
    take = { H: 0, S: 0, L: 0, B: 0 };
    ['H', 'S', 'L', 'B'].forEach(function (k) {
      var room;
      if (fresh[k] > 0 && (k === 'H' || assigned < n)) tough += 1;
      room = k === 'H' ? n : (k === 'B' ? Math.min(n - assigned, n - take.H) : n - assigned);
      take[k] = Math.max(0, Math.min(room, pool[k]));
      if (k !== 'H') assigned += take[k];
      pool[k] -= take[k];
    });
    if (cfg.horde && n >= 6) tough += 2;
    if (charge) {
      charge.dmg = LF.chargeDamage(Object.assign({ n: n }, take), cfg);
      if (take.B > 0) charge.bows = take.B;
    }
    return {
      squad: Object.assign({ n: n, tough: tough }, left(take)),
      charge: charge,
      waiting: left(pool)
    };
  }
  return { squad: null, charge: charge, waiting: left(pool) };
};

LF.runCharge = function (state, col, charge, events) {
  var L = state.lanes[col];
  var N = charge.n + (charge.lance ? LF.POWER.lancePass : 0);
  var hits = [];
  var r, e, dmg, killed, gateDmg = 0, broke = [];
  for (r = LF.ROWS - 1; r >= 0 && N > 0; r--) {
    if (charge.bows > 0) LF.mountedShots(state, col, r, charge.bows, events);
    e = L[r];
    if (!e || e.side !== 'enemy') continue;
    dmg = charge.dmg || 0;
    if (charge.lance && LF.shielded(e)) {
      e.broken = true;
      broke.push(r);
      events.push({ type: 'shieldBreak', col: col, row: r, by: 'lance' });
    }
    if (dmg > 0 && LF.shielded(e) && LF.counter(e.kind, 'chargeDiv', 1) > 1) dmg = Math.max(1, Math.ceil(dmg / LF.counter(e.kind, 'chargeDiv', 1)));
    if (dmg > 0) dmg *= LF.counter(e.kind, 'chargeMult', 1);
    e.n -= dmg;
    killed = e.n <= 0;
    if (killed) L[r] = null;
    else e.stun = true;
    N -= 1;
    hits.push({ row: r, dmg: dmg, killed: killed, stunned: !killed, nAfter: N });
    if (!killed) LF.noteHit(state, col, r, Infinity, events, true);
  }
  LF.applyDrives(state, events);
  if (charge.lance && hits.length > 0) events.push({ type: 'combo', id: 'lance', col: col, row: broke.length > 0 ? broke[0] : hits[0].row, via: charge.lance, rows: broke });
  events.push({ type: 'charge', phase: 0, col: col, rider: charge.rider, start: charge.n + (charge.lance ? LF.POWER.lancePass : 0),
    hits: hits, end: N, gateDmg: gateDmg, lance: charge.lance || null });
};

// Mounted archers (round 15): at every cell the charge reaches, each rider with a bow shoots the enemy level with it in each neighbouring
// lane, if there is one, for the run's bow power (shield-bearers and armour still divide it as for any shot).
LF.mountedShots = function (state, col, r, bows, events) {
  var cfg = state.config, d, cc, e, dmg;
  for (d = -1; d <= 1; d += 2) {
    cc = col + d;
    if (cc < 0 || cc >= LF.COLS) continue;
    e = state.lanes[cc][r];
    if (!e || e.side !== 'enemy') continue;
    dmg = Math.ceil(bows * cfg.bowPower * (cfg.mastery && cfg.mastery.skirmish ? LF.POWER.mBow : 1));
    if (cfg.rangedDiv > 1) dmg = Math.max(1, Math.ceil(dmg / cfg.rangedDiv));
    if (LF.shielded(e) && LF.counter(e.kind, 'rangedDiv', 1) > 1) dmg = Math.max(1, Math.ceil(dmg / LF.counter(e.kind, 'rangedDiv', 1)));
    dmg *= LF.counter(e.kind, 'rangedMult', 1);
    events.push({ type: 'mountedShot', col: cc, row: r, from: col, bows: bows, dmg: dmg });
    LF.hitEnemy(state, cc, r, dmg, r, events);
  }
};

// A shield-bearer keeps its shield until a club, sword or spear hit breaks it (e.broken).
LF.shielded = function (e) {
  return !!e && LF.counter(e.kind, 'shield', false) && !e.broken;
};

// preview (optional, a battle state with state.next): the first fresh tile into column c is state.next[c], then a new one is drawn.
LF.collapse = function (g, rng, weights, heights, preview) {
  var moves = [];
  var c, r, i, j, k, e, top, live;
  for (c = 0; c < LF.COLS; c++) {
    top = LF.ROWS - (heights ? heights[c] : LF.ROWS);
    live = LF.ROWS - top;
    var vals = [];
    for (r = LF.ROWS - 1; r >= top; r--) if (g[r][c] !== null) vals.push({ kind: g[r][c], from: r });
    vals.reverse();
    k = live - vals.length;
    var fresh = [];
    if (preview && k > 0) {
      for (i = 0; i < k - 1; i++) fresh.push(LF.randomKind(rng, weights));
      fresh.push(preview.next[c]);
      preview.next[c] = LF.randomKind(preview.previewRng, weights);
    } else {
      for (i = 0; i < k; i++) fresh.push(LF.randomKind(rng, weights));
    }
    if (preview && live <= 0) preview.next[c] = null;
    for (j = 0; j < live; j++) {
      if (j < k) {
        g[top + j][c] = fresh[j];
        moves.push(preview && j === k - 1 ? { c: c, from: j - k, to: top + j, kind: fresh[j], preview: true } : { c: c, from: j - k, to: top + j, kind: fresh[j] });
      } else {
        e = vals[j - k];
        g[top + j][c] = e.kind;
        moves.push({ c: c, from: e.from, to: top + j, kind: e.kind });
      }
    }
  }
  return moves;
};

// Would this kind complete a line of three through the cell?
LF.completesLine = function (g, r, c, kind) {
  var n, i;
  n = 1;
  for (i = c - 1; i >= 0 && g[r][i] === kind; i--) n += 1;
  for (i = c + 1; i < LF.COLS && g[r][i] === kind; i++) n += 1;
  if (n >= 3) return true;
  n = 1;
  for (i = r - 1; i >= 0 && g[i][c] === kind; i--) n += 1;
  for (i = r + 1; i < LF.ROWS && g[i][c] === kind; i++) n += 1;
  return n >= 3;
};

// A cluttered board refills calmly: with chance cfg.calmFill a fresh tile that would complete a line is redrawn (up to 12 times). Fewer kinds held, less calm.
LF.calmRefill = function (g, moves, rng, cfg) {
  moves.forEach(function (m) {
    var tries = 0, k;
    if (m.from >= 0 || m.preview || !LF.completesLine(g, m.to, m.c, m.kind) || rng() >= cfg.calmFill) return;
    do {
      k = LF.randomKind(rng, cfg.weights);
      tries += 1;
    } while (tries < 12 && LF.completesLine(g, m.to, m.c, k));
    g[m.to][m.c] = k;
    m.kind = k;
  });
};

LF.tag = function (events, from, phase) {
  var i;
  for (i = from; i < events.length; i++) events[i].phase = phase;
};

LF.isFreeKind = function (cfg, kind) {
  var i;
  if (cfg.slots) {
    for (i = 0; i < cfg.slots.length; i++) if (cfg.slots[i].kind === kind) return cfg.slots[i].by === 'free';
    return kind === (cfg.defaultKind || 'grunt');
  }
  return kind === 'grunt' || kind === 'shieldgob' || kind === 'runner';
};

LF.slotKind = function (cfg, T, count, free) {
  var i, sl;
  if (cfg.slots) {
    for (i = 0; i < cfg.slots.length; i++) {
      sl = cfg.slots[i];
      if (T >= sl.from && (sl.by === 'free' ? free : count) % sl.every === 0) return sl.kind;
    }
    return cfg.defaultKind || 'grunt';
  }
  if (T >= cfg.bruteFrom && count % cfg.bruteEvery === 0) return 'brute';
  if (T >= cfg.archerFrom && count % cfg.archerEvery === 0) return 'archer';
  if (T >= cfg.shieldFrom && free % cfg.shieldEvery === 0) return 'shieldgob';
  if (T >= cfg.runnerFrom && free % cfg.runnerEvery === 0) return 'runner';
  return 'grunt';
};

LF.chooseTelegraphs = function (state) {
  var cfg = state.config, i;
  if (!(cfg.spawnEvery === 1 || (state.turn + 1) % cfg.spawnEvery === 1)) return;
  for (i = 0; i < (cfg.double ? 2 : 1); i++) LF.chooseTelegraph(state);
};

LF.chooseTelegraph = function (state) {
  var cfg = state.config;
  var T = state.turn + 1;
  var pending = {}, free = [], c, j, grunt, kind, n, behind, curse = null, pick, great = false;
  state.telegraphs.forEach(function (t) { pending[t.col] = true; if (t.kind === 'greatshaman') great = true; });
  for (c = 0; c < LF.COLS; c++) if (!pending[c]) free.push(c);
  if (free.length === 0) return;
  if (cfg.great && !state.greatSpawned && !great) {
    pick = free[Math.floor(state.rng() * free.length)];
    state.telegraphs.push({ col: pick, n: cfg.great.hp, kind: 'greatshaman', throws: 0, curse: 'grave' });
    free.splice(free.indexOf(pick), 1);
    if (free.length === 0) return;
  }
  j = Math.floor(state.rng() * free.length);
  state.telegraphCount += 1;
  grunt = cfg.enemyBase + Math.floor(T / cfg.enemyGrowth);
  kind = LF.slotKind(cfg, T, state.telegraphCount, state.freeCount + 1);
  if (kind === 'shaman') {
    curse = cfg.faction === 'imp' ? 'ember' : (cfg.faction === 'mixed' && state.telegraphCount % 2 === 0 ? 'ember' : 'grave');
    behind = free.filter(function (cc) { return state.lanes[cc].some(function (u) { return u && u.side === 'enemy'; }); });
    if (behind.length > 0) j = free.indexOf(behind[Math.floor(state.rng() * behind.length)]);
  }
  if (LF.isFreeKind(cfg, kind)) state.freeCount += 1;
  n = Math.ceil(LF.ENEMIES[kind].strengthMult * grunt * (kind === 'shieldgob' ? (cfg.shieldMult || 1) : 1));
  if (cfg.firstHalf && state.telegraphCount === 1) n = Math.max(1, Math.ceil(n / 2));
  state.telegraphs.push({ col: free[j], n: n, kind: kind, curse: curse, throws: cfg.throw && LF.ENEMIES[kind].faction === 'bone' && T >= cfg.throw.from && state.telegraphCount % cfg.throw.every === 0 ? cfg.throw.count : 0 });
};

// Place n rubble tiles on random live cells (the board stays free of ready matches because rubble never matches).
LF.placeRubble = function (g, rng, n) {
  var cells = [], r, c, i, x;
  for (r = 0; r < LF.ROWS; r++) for (c = 0; c < LF.COLS; c++) if (g[r][c] !== null && g[r][c] !== 'rubble') cells.push([r, c]);
  for (i = 0; i < n && cells.length > 0; i++) {
    x = cells.splice(Math.floor(rng() * cells.length), 1)[0];
    g[x[0]][x[1]] = 'rubble';
  }
};

LF.randomBoard = function (rng, config, heights, rubble) {
  var cfg = LF.mergeConfig(config);
  var h = heights || cfg.yard, nRub = rubble === undefined ? (cfg.curse || 0) : rubble, tries = 0;
  var r, c, k;
  function wouldMatch(g, r0, c0, kind) {
    if (c0 >= 2 && g[r0][c0 - 1] === kind && g[r0][c0 - 2] === kind) return true;
    if (r0 >= 2 && g[r0 - 1][c0] === kind && g[r0 - 2][c0] === kind) return true;
    if ((cfg.squares || (cfg.squareKinds && cfg.squareKinds.indexOf(kind) >= 0)) && r0 >= 1 && c0 >= 1 && g[r0 - 1][c0 - 1] === kind && g[r0 - 1][c0] === kind && g[r0][c0 - 1] === kind) return true;
    return false;
  }
  for (;;) {
    var g = [];
    tries += 1;
    for (r = 0; r < LF.ROWS; r++) {
      g.push([]);
      for (c = 0; c < LF.COLS; c++) {
        if (r < LF.ROWS - h[c]) { g[r][c] = null; continue; }
        do { k = LF.randomKind(rng, cfg.weights); } while (wouldMatch(g, r, c, k));
        g[r][c] = k;
      }
    }
    LF.placeRubble(g, rng, nRub);
    if (LF.legalMoves({ grid: g, over: false, config: cfg }).length > 0 || tries > 400) return g;
  }
};

LF.boardRubble = function (g) {
  var n = 0;
  g.forEach(function (row) { row.forEach(function (k) { if (k === 'rubble') n += 1; }); });
  return n;
};

LF.emptyFuse = function () {
  var f = [], r, c;
  for (r = 0; r < LF.ROWS; r++) {
    f.push([]);
    for (c = 0; c < LF.COLS; c++) f[r].push(null);
  }
  return f;
};

LF.newGame = function (seed, config) {
  var rng = LF.makeRng(seed);
  var cfg = LF.mergeConfig(config);
  var state = {
    grid: null, lanes: [], entrance: [], telegraphs: [],
    turn: 0, over: false, won: false, rng: rng, seed: seed,
    config: cfg, gateHp: cfg.type === 'gate' ? cfg.gateHp : null, telegraphCount: 0, freeCount: 0, base: [],
    heights: cfg.yard.slice(), raiders: [], air: [], unitId: 0, fuse: LF.emptyFuse(), mud: [], greatSpawned: false, shiftPlan: null, stakeKill: Math.max(1, Math.ceil(cfg.enemyBase / LF.POWER.stakeDiv))
  };
  var c, r;
  state.grid = LF.randomBoard(rng, cfg, state.heights, cfg.curse || 0);
  if (cfg.preview) {
    state.previewRng = LF.makeRng(seed * 7919 + 17);
    state.next = state.heights.map(function (h) { return h > 0 ? LF.randomKind(state.previewRng, cfg.weights) : null; });
  }
  for (c = 0; c < LF.COLS; c++) {
    var lane = [];
    for (r = 0; r < LF.LANE_LEN; r++) lane.push(null);
    state.lanes.push(lane);
    state.entrance.push({ S: 0, B: 0, H: 0, L: 0, body: null });
    state.base.push({ stakes: 0, rocks: 0 });
    state.raiders.push(null);
    state.air.push(lane.slice());
    state.mud.push(new Array(LF.ROWS).fill(0));
  }
  LF.chooseTelegraphs(state);
  return state;
};

LF.hitEnemy = function (state, col, row, dmg, fromRow, events) {
  var L = state.lanes;
  var e = L[col][row];
  e.n -= dmg;
  events.push({ type: 'hit', side: 'enemy', col: col, fromRow: fromRow, row: row, dmg: dmg });
  if (e.n <= 0) {
    L[col][row] = null;
    events.push({ type: 'kill', side: 'enemy', col: col, row: row });
  } else LF.noteHit(state, col, row, dmg, events, false);
};

// behind (optional): the squad directly behind this one (one cell nearer the base, or waiting at the entrance behind row 5);
// its sword holders complete the shield and sword combo for this squad's shields.
// What a squad strikes for in one clash round (round 15: every soldier strikes): each sword or club holder the melee form's value
// (times a Crossguard multiplier), each spearman a thrust when spears are weapons, every other soldier 1 (3 with the Swarm mastery);
// Warband adds 1 per sword, club or spear holder; the Iron wall mastery adds 1 per shield bearer. The hero strikes on his own.
LF.squadStrike = function (squad, cfg) {
  var P = LF.POWER, m = cfg.mastery || {}, soldiers = Math.max(0, squad.n - LF.heroCount(squad));
  var s = Math.min(squad.S || 0, soldiers), l = Math.min(squad.L || 0, soldiers - s), rest = soldiers - s - l;
  var unarmed = m.horde ? P.mHordeStrike : 1, spearArmed = cfg.spearPower > 1;
  var out = s * cfg.swordPower * (squad.xS || 1) + l * (spearArmed ? Math.max(P.thrust, unarmed) : unarmed) + rest * unarmed;
  if (cfg.warband) out += (s + (spearArmed ? l : 0)) * P.warband;
  if (m.wall) out += squad.H || 0;
  return out;
};

// A charge with riders (round 15): each rider hits with his weapon, as he strikes on foot (LF.squadStrike), plus 1 for the horses;
// Lancers adds P.lancers per spear rider; the Thunder mastery multiplies it.
LF.chargeDamage = function (riders, cfg) {
  var m = cfg.mastery || {}, P = LF.POWER;
  return (LF.squadStrike(riders, cfg) + 1 + (cfg.lancers ? (riders.L || 0) * P.lancers : 0)) * (m.cavalry ? P.mCavDmg : 1);
};

// The kit a squad's soldiers can still take (round 15): each soldier carries a shield and one one-handed weapon (sword, club or spear),
// or a bow alone. H0: bearers with only a shield; W0: weapon holders with no shield; plain: soldiers with nothing.
LF.freeHands = function (u) {
  var paired = Math.min(u.H || 0, (u.S || 0) + (u.L || 0));
  return { H0: (u.H || 0) - paired, W0: (u.S || 0) + (u.L || 0) - paired, plain: LF.plainOf(u) };
};

// A squad waiting at the entrance takes the weapons waiting there (round 15, Evan: weapons wait in the staging area for soldiers).
// Shields go to weapon holders without one, then to plain soldiers; swords and spears to shield-only bearers, then plain soldiers; bows to
// plain soldiers. Returns what it took. Once a squad steps into the lane its kit is fixed.
LF.armBody = function (body, ent) {
  var f = LF.freeHands(body), took = { H: 0, S: 0, L: 0, B: 0 }, k, x, fromH0;
  x = Math.min(ent.H || 0, f.W0 + f.plain);
  f.plain -= Math.max(0, x - f.W0);
  f.H0 += Math.max(0, x - f.W0);
  took.H = x;
  ['S', 'L'].forEach(function (kk) {
    var y = Math.min(ent[kk] || 0, f.H0 + f.plain);
    fromH0 = Math.min(y, f.H0);
    f.H0 -= fromH0;
    f.plain -= y - fromH0;
    took[kk] = y;
  });
  took.B = Math.min(ent.B || 0, f.plain);
  for (k in took) {
    if (!took[k]) continue;
    body[k] = (body[k] || 0) + took[k];
    ent[k] -= took[k];
    if ((ent['x' + k] || 1) > 1) body['x' + k] = Math.max(body['x' + k] || 1, ent['x' + k]);
  }
  return took;
};

// The combos a squad waiting at the entrance really holds (for the entrance marker): never counted with loose weapons.
LF.entranceCombos = function (ent) {
  var u = ent.body;
  if (!u) return [];
  return Object.keys(LF.COMBOS).filter(function (id) {
    var pc = LF.COMBOS[id].pieces;
    return pc.indexOf('D') < 0 && pc.every(function (k) { return (u[k] || 0) > 0; });
  });
};

// Hits a squad's shields soak before anyone falls, the same in a clash, against a volley and against a hound passing (round 15: one
// number everywhere, in runs and hand-built battles): shieldSoak per bearer, times Bulwark, the Iron wall mastery and a shape multiplier.
LF.shieldSoaks = function (u, cfg) {
  var m = cfg.mastery || {}, P = LF.POWER;
  return (u.H || 0) * (cfg.shieldSoak || 1) * (cfg.bulwark ? P.bulwark : 1) * (m.wall ? P.mWallSoak : 1) * (u.xH || 1);
};

LF.clash = function (squad, enemy, config, behind) {
  var cfg = LF.mergeConfig(config), P = LF.POWER;
  var fallen = 0, dealt = 0, cut, spearDealt = 0, soaked = 0, base, hero, soldiers, armed, broke = null, extra, swRounds = 0, swFrom = null;
  var heroMult = LF.counter(enemy.kind, 'heroMult', 1);
  var m = cfg.mastery || {};
  var soaks = LF.shieldSoaks(squad, cfg);
  var spearStrike = (squad.L || 0) * cfg.spearPower * (cfg.phalanx && (squad.H || 0) > 0 ? P.phalanx + ((squad.H || 0) - 1) * P.phalanxPer : 1) * (m.wall ? P.mWallSpear : 1) * (squad.xL || 1);
  if (cfg.combos && (squad.H || 0) > 0) {
    if (squad.S > 0) swFrom = 'own';
    else if (behind && behind.S > 0) swFrom = 'follow';
  }
  spearStrike *= LF.counter(enemy.kind, 'spearFirst', 1);
  if (spearStrike > 0) {
    if (LF.shielded(enemy)) {
      enemy.broken = true;
      broke = 'spear';
    }
    spearDealt = Math.min(spearStrike, enemy.n);
    enemy.n -= spearDealt;
  }
  while (squad.n > 0 && enemy.n > 0) {
    hero = LF.heroCount(squad);
    soldiers = squad.n - hero;
    armed = squad.S > 0 || ((squad.L || 0) > 0 && cfg.spearPower > 1);
    base = LF.squadStrike(squad, cfg);
    extra = 0;
    if ((squad.H || 0) > 0 && soldiers > 0 && ((swFrom === 'own' && squad.S > 0) || (swFrom === 'follow' && behind.S > 0))) {
      extra = cfg.swordPower * (swFrom === 'own' ? Math.min(squad.S, soldiers) * (squad.xS || 1) : behind.S * (behind.xS || 1));
      swRounds += 1;
      if (LF.shielded(enemy)) {
        enemy.broken = true;
        broke = broke || 'melee';
      }
    }
    if (LF.shielded(enemy)) {
      if (armed && soldiers > 0) {
        enemy.broken = true;
        broke = broke || (squad.S > 0 ? 'melee' : 'spear');
      } else base = 0;
    }
    cut = (soldiers > 0 ? base : 0) + extra + hero * (cfg.legend ? P.legendStrike : P.heroStrike) * (m.champion ? P.mHero : 1) * heroMult;
    cut = Math.min(cut, enemy.n);
    enemy.n -= cut;
    dealt += cut;
    if (soaks > 0) {
      soaks -= 1;
      soaked += 1;
    } else if (LF.useTough(squad, 1) > 0) {
      soaked += 1;
    } else {
      LF.fallFront(squad, cfg.holdLine);
      fallen += 1;
    }
  }
  var out = { fallen: fallen, dealt: dealt, spearDealt: spearDealt, soaked: soaked };
  if (broke) out.broke = broke;
  if (swRounds > 0) {
    out.swRounds = swRounds;
    out.swFrom = swFrom;
  }
  return out;
};

// Can the squad at row r of lane c (r = LF.ROWS: the entrance) hurt this enemy in a clash? Only a shielded shield-bearer is out of reach:
// it needs a sword or club holder, a spearman, a hero, or the shield and sword combo with sword holders directly behind. A squad that cannot
// hurt it does not attack it; the shield-bearer clashes with it and the squad loses one soldier a clash round (round 15).
LF.canHurt = function (state, u, e, c, r) {
  var behind;
  if (!LF.shielded(e)) return true;
  if (u.S > 0 || (u.L || 0) > 0 || (u.G || 0) > 0) return true;
  behind = r < LF.ROWS ? LF.behindOf(state, c, r) : null;
  return !!(state.config.combos && (u.H || 0) > 0 && behind && behind.S > 0);
};

// The squad directly behind the one at row r of lane c: the next cell nearer the base, or the entrance squad behind row 5.
LF.behindOf = function (state, c, r) {
  var u = r + 1 < LF.ROWS ? state.lanes[c][r + 1] : (r + 1 === LF.ROWS ? state.entrance[c].body : null);
  return u && u.side === 'player' ? u : null;
};

// Shield break and combo events after a clash (via: the squad's own assembly route, or follow when the piece came from the squad behind).
LF.clashEvents = function (state, col, rowSquad, rowEnemy, sq, res, events) {
  if (res.broke) events.push({ type: 'shieldBreak', col: col, row: rowEnemy, by: res.broke });
  if (res.swRounds > 0) events.push({ type: 'combo', id: 'shieldsword', col: col, row: rowSquad, via: res.swFrom === 'follow' ? 'follow' : LF.viaOf(sq, 'shieldsword'), strikes: res.swRounds });
};

LF.viaOf = function (u, id) {
  return (u.via && u.via[id]) || 'staging';
};

LF.clashCells = function (state, col, rowSquad, rowEnemy, events, phase) {
  var L = state.lanes;
  var sq = L[col][rowSquad], en = L[col][rowEnemy];
  var hadSword = sq.S > 0, strike = LF.squadStrike(sq, LF.mergeConfig(state.config)), wasShielded = LF.shielded(en);
  var res = LF.clash(sq, en, state.config, LF.behindOf(state, col, rowSquad));
  if (wasShielded && !res.broke) strike = 0;
  var killedA = sq.n <= 0, killedB = en.n <= 0;
  if (killedA) L[col][rowSquad] = null;
  if (killedB) L[col][rowEnemy] = null;
  LF.clashEvents(state, col, rowSquad, rowEnemy, sq, res, events);
  events.push({ type: 'clash', phase: phase, col: col, rowA: rowSquad, rowB: rowEnemy,
    amount: res.dealt, fallen: res.fallen, spearDealt: res.spearDealt, soaked: res.soaked,
    squadAfter: { n: sq.n, S: sq.S, B: sq.B, H: sq.H || 0, L: sq.L || 0, tough: sq.tough || 0 }, enemyAfter: en.n, killedA: killedA, killedB: killedB, shielded: LF.shielded(en), strike: strike });
  if (state.config.melee === 'club' && hadSword && !killedB && rowEnemy - 1 >= 0 && !L[col][rowEnemy - 1]) {
    L[col][rowEnemy - 1] = en;
    L[col][rowEnemy] = null;
    en.dazed = true;
    if (phase === 3) en.held = true;
    events.push({ type: 'enemyStep', col: col, from: rowEnemy, to: rowEnemy - 1, knock: true });
  }
};

LF.shotTarget = function (state, c, r) {
  var L = state.lanes[c], e1 = r - 1 >= 0 ? L[r - 1] : null, e2 = r - 2 >= 0 ? L[r - 2] : null, e3 = r - 3 >= 0 ? L[r - 3] : null;
  if (e1) return -1;
  if (e2 && e2.side === 'enemy') return r - 2;
  if (state.config.ranged === 'bow' && !e2 && e3 && e3.side === 'enemy') return r - 3;
  return -1;
};

// unit (optional): the shooting squad when it is not at state.lanes[c][r] (an entrance squad, r = LF.ROWS).
LF.shoot = function (state, c, r, tr, events, unit) {
  var cfg = state.config, u = unit || state.lanes[c][r], dmg = Math.ceil(u.B * cfg.bowPower * (u.xB || 1) * (cfg.mastery && cfg.mastery.skirmish ? LF.POWER.mBow : 1));
  var d, cc, nb;
  var armour = function (e, amount) {
    if (amount > 0 && cfg.rangedDiv > 1) amount = Math.max(1, Math.ceil(amount / cfg.rangedDiv));
    if (amount > 0 && LF.shielded(e) && LF.counter(e.kind, 'rangedDiv', 1) > 1) amount = Math.max(1, Math.ceil(amount / LF.counter(e.kind, 'rangedDiv', 1)));
    if (amount > 0) amount *= LF.counter(e.kind, 'rangedMult', 1);
    return amount;
  };
  var base = dmg;
  dmg = armour(state.lanes[c][tr], base);
  if (tr !== LF.firstEnemyRow(state, c, r) && LF.counter(state.lanes[c][tr].kind, 'pastDiv', 1) > 1) dmg = Math.max(1, Math.ceil(dmg / LF.counter(state.lanes[c][tr].kind, 'pastDiv', 1)));
  LF.hitEnemy(state, c, tr, dmg, r, events);
  if (cfg.ranged === 'sling' && dmg > 0) {
    for (d = -1; d <= 1; d += 2) {
      cc = c + d;
      if (cc < 0 || cc >= LF.COLS) continue;
      nb = state.lanes[cc][tr];
      if (nb && nb.side === 'enemy') LF.hitEnemy(state, cc, tr, armour(nb, Math.ceil(base / 2)), r, events);
    }
  }
};

// Flyers live in a second layer above the lane (state.air[c][r]); only volleys and a hero's arrival reach them.
LF.airTarget = function (state, c, r) {
  var A = state.air[c];
  if (r - 1 >= 0 && A[r - 1]) return r - 1;
  if (r - 2 >= 0 && A[r - 2]) return r - 2;
  if (state.config.ranged === 'bow' && r - 3 >= 0 && A[r - 3]) return r - 3;
  return -1;
};

// The first enemy group above a squad at row r (nearest the squad), or -1.
LF.firstEnemyRow = function (state, c, r) {
  var i;
  for (i = r - 1; i >= 0; i--) if (state.lanes[c][i] && state.lanes[c][i].side === 'enemy') return i;
  return -1;
};

// A shaman standing behind a front group within reach (bows 4 cells, slings 3, else 2): bows and slings may pick it over the front group.
LF.shamanTarget = function (state, c, r) {
  var reach = state.config.ranged === 'bow' ? LF.POWER.shamanReach : (state.config.ranged === 'sling' ? 3 : 2), i, e, front = LF.firstEnemyRow(state, c, r);
  if (front < 0 || state.lanes[c][r - 1]) return -1;
  for (i = r - 2; i >= 0 && i >= r - reach; i--) {
    e = state.lanes[c][i];
    if (e && e.side === 'enemy' && LF.counter(e.kind, 'pastDiv', 1) > 1 && i < front) return i;
  }
  return -1;
};

LF.canShoot = function (state, c, r) {
  return LF.shotTarget(state, c, r) >= 0 || LF.airTarget(state, c, r) >= 0;
};

LF.hitAir = function (state, col, row, dmg, fromRow, events) {
  var e = state.air[col][row];
  e.n -= dmg;
  events.push({ type: 'hit', side: 'enemy', air: true, col: col, fromRow: fromRow, row: row, dmg: dmg });
  if (e.n <= 0) {
    state.air[col][row] = null;
    events.push({ type: 'kill', side: 'enemy', air: true, col: col, row: row });
  }
};

LF.shootAir = function (state, c, r, tr, events) {
  var cfg = state.config, u = state.lanes[c][r], dmg = Math.ceil(u.B * cfg.bowPower * (u.xB || 1) * (cfg.mastery && cfg.mastery.skirmish ? LF.POWER.mBow : 1));
  var e = state.air[c][tr], d, cc, nb, base = dmg;
  function armour(x, amount) {
    if (amount > 0 && cfg.rangedDiv > 1) amount = Math.max(1, Math.ceil(amount / cfg.rangedDiv));
    return amount * LF.counter(x.kind, 'rangedMult', 1);
  }
  LF.hitAir(state, c, tr, armour(e, base), r, events);
  if (cfg.ranged === 'sling') {
    for (d = -1; d <= 1; d += 2) {
      cc = c + d;
      if (cc < 0 || cc >= LF.COLS) continue;
      nb = state.air[cc][tr];
      if (nb) LF.hitAir(state, cc, tr, armour(nb, Math.ceil(base / 2)), r, events);
    }
  }
};

LF.groupMultiplier = function (gr, cfg) {
  var line = gr.shape && gr.shape.indexOf('line') === 0, P = LF.POWER;
  if (cfg.crossguard && gr.kind === 'sword' && gr.shape === 'T') return P.crossguard;
  if (cfg.shieldWall && gr.kind === 'shield' && gr.shape === 'square') return P.shieldWall;
  if (cfg.mason && gr.shape === 'square' && ((gr.kind === 'sword' && cfg.baseMelee) || (gr.kind === 'bow' && cfg.baseRanged))) return P.mason;
  if (cfg.pike && gr.kind === 'spear' && line && gr.dir === 'v' && gr.len >= 4) return P.pike;
  if (cfg.volley && gr.kind === 'bow' && line && gr.dir === 'h' && gr.len >= 4) return P.volley;
  return 1;
};

LF.volley = function (state, col, rowArcher, rowSquad, events) {
  var L = state.lanes;
  var sq = L[col][rowSquad], ar = L[col][rowArcher];
  var hits = ar.n * LF.ENEMIES.archer.strengthMult;
  if ((sq.H || 0) > 0) hits = Math.ceil(hits / LF.counter('archer', 'volleyShieldDiv', 1));
  var soaked = Math.min(LF.shieldSoaks(sq, state.config), hits);
  soaked += LF.useTough(sq, hits - soaked);
  var fallen = Math.min(sq.n, hits - soaked), i;
  for (i = 0; i < fallen; i++) LF.fallFront(sq, state.config.holdLine);
  var killed = sq.n <= 0;
  if (killed) L[col][rowSquad] = null;
  events.push({ type: 'volley', col: col, rowA: rowArcher, rowB: rowSquad, hits: hits, soaked: soaked, fallen: fallen,
    squadAfter: { n: sq.n, S: sq.S, B: sq.B, H: sq.H || 0, L: sq.L || 0, tough: sq.tough || 0 }, killed: killed });
};

LF.damageGate = function (state, dmg) {
  if (state.gateHp === null || state.over) return;
  state.gateHp = Math.max(0, state.gateHp - dmg);
  if (state.gateHp === 0) {
    state.won = true;
    state.over = true;
  }
};

LF.stakeKillOf = function (state) {
  var cfg = state.config, P = LF.POWER, m = cfg.mastery || {};
  var k = cfg.palisade ? state.stakeKill * P.palisadeKill : (cfg.sharpStakes ? state.stakeKill * P.sharpKill : (cfg.baseMelee ? Math.min(state.stakeKill, P.startKillCap) : state.stakeKill));
  return k * (m.fort ? P.mFortKill : 1) * (cfg.mason ? P.masonKill : 1);
};

// Turns one rock holds a group or a raider: 1, 2 with the stone wall, 3 with bricks, plus the Stronghold mastery and Mason.
LF.rockTurns = function (state) {
  var cfg = state.config, P = LF.POWER, m = cfg.mastery || {};
  return (cfg.bricks ? P.brickHold : (cfg.stoneWall ? P.stoneHold : 1)) + (m.fort ? P.mFortHold : 0) + (cfg.mason ? 1 : 0);
};

// Stakes then rocks that land at lane c's base while a raider sits there (round 20): each stake strikes it for the stake kill and is used up,
// each rock holds it rockTurns and is used up. A shielded raider shrugs both off (nothing is used). Returns the stakes and rocks left to stand.
LF.landOnRaider = function (state, c, stakes, rocks, events) {
  var rd = state.raiders[c], kill, used, dmg, turns;
  if (!rd || LF.shielded(rd)) return { stakes: stakes, rocks: rocks };
  if (stakes > 0) {
    kill = LF.stakeKillOf(state);
    used = Math.min(stakes, Math.ceil(rd.n / kill));
    dmg = Math.min(rd.n, used * kill);
    rd.n -= dmg;
    stakes -= used;
    if (rd.n <= 0) state.raiders[c] = null;
    events.push({ type: 'raiderHit', col: c, dmg: dmg, left: Math.max(0, rd.n), killed: rd.n <= 0, by: 'stake' });
  }
  if (rocks > 0 && state.raiders[c]) {
    turns = rocks * LF.rockTurns(state);
    rd.hold = (rd.hold || 0) + turns;
    events.push({ type: 'raiderHeld', col: c, turns: turns, by: 'rock' });
    rocks = 0;
  }
  return { stakes: stakes, rocks: rocks };
};

// What one stick (K) or rock (Q) tile adds to its own lane's base: always 1 (one icon, one result).
LF.baseYield = function () {
  return 1;
};

// An enemy at row r of lane c tries to step onto the base square: stakes fire, rocks hold, then it breaks through.
// A shielded shield-bearer shoulders through: stakes do not fire on it and rocks do not hold it (neither is used up).
LF.reachBase = function (state, c, r, events) {
  var L = state.lanes[c], e = L[r], b = state.base[c], cfg = state.config, P = LF.POWER, m = cfg.mastery || {};
  var kill = LF.stakeKillOf(state), used, dmg, turns, rd, shield = LF.shielded(e);
  if (shield && b.stakes + b.rocks > 0) events.push({ type: 'shoulder', col: c, row: r, stakes: b.stakes, rocks: b.rocks });
  if (b.stakes > 0 && !shield) {
    used = Math.min(b.stakes, Math.ceil(e.n / kill));
    dmg = Math.min(e.n, used * kill);
    e.n -= dmg;
    b.stakes -= used;
    events.push({ type: 'stakes', col: c, row: r, used: used, dmg: dmg, stakes: b.stakes, nAfter: e.n, killed: e.n <= 0 });
    if (e.n <= 0) {
      L[r] = null;
      return 'gone';
    }
  }
  if (e.hold > 0 && !shield) {
    e.hold -= 1;
    events.push({ type: 'rockHold', col: c, row: r, rocks: b.rocks, turnsLeft: e.hold, nAfter: e.n, fresh: false });
    return 'stopped';
  }
  if (b.rocks > 0 && !shield) {
    b.rocks -= 1;
    turns = LF.rockTurns(state);
    e.hold = turns - 1;
    if ((cfg.battlements || m.fort) && !shield) {
      rd = Math.ceil(e.n / P.retort);
      e.n -= rd;
    }
    events.push({ type: 'rockHold', col: c, row: r, rocks: b.rocks, turnsLeft: e.hold, nAfter: Math.max(0, e.n), fresh: true, retort: rd || 0, killed: e.n <= 0 });
    if (e.n <= 0) {
      L[r] = null;
      return 'gone';
    }
    return 'stopped';
  }
  L[r] = null;
  if (state.raiders[c]) state.raiders[c].n += e.n;
  else state.raiders[c] = { n: e.n, kind: 'grunt', fresh: true };
  if (LF.shielded(e)) {
    state.raiders[c].kind = e.kind;
    state.raiders[c].broken = false;
  }
  if (e.kind === 'greatshaman') state.raiders[c].great = true;
  events.push({ type: 'breach', col: c, row: r, n: e.n, raider: state.raiders[c].n });
  return 'gone';
};

LF.enemyStepOnce = function (state, c, r, events) {
  var L = state.lanes[c], e = L[r], n;
  if (r + 1 >= LF.ROWS) return LF.reachBase(state, c, r, events);
  n = L[r + 1];
  if (n && n.side === 'player' && LF.counter(e.kind, 'passThrough', false) && !(n.L > 0) && r + 2 <= LF.ROWS && (r + 2 >= LF.ROWS || !L[r + 2])) {
    LF.passThrough(state, c, r, events);
    return L[r] === e ? 'stopped' : 'moved';
  }
  if (n && n.side === 'player') {
    LF.clashCells(state, c, r + 1, r, events, 3);
    if (L[r] === e && !L[r + 1] && LF.shielded(e)) {
      L[r + 1] = e;
      L[r] = null;
      events.push({ type: 'enemyStep', col: c, from: r, to: r + 1, push: true });
      LF.mudCatch(state, c, r + 1, e, events);
      return 'moved';
    }
    return 'stopped';
  }
  if (n) return 'stopped';
  L[r + 1] = e;
  L[r] = null;
  events.push({ type: 'enemyStep', col: c, from: r, to: r + 1 });
  LF.mudCatch(state, c, r + 1, e, events);
  return 'moved';
};

// A hound without a spearman in the squad it meets runs through it, hitting it on the way (shields soak), and carries on.
LF.passThrough = function (state, c, r, events) {
  var L = state.lanes[c], e = L[r], sq = L[r + 1], hits = Math.ceil(e.n / LF.counter(e.kind, 'passHit', 3)), soaked, fallen, i, killed;
  soaked = Math.min(LF.shieldSoaks(sq, state.config), hits);
  soaked += LF.useTough(sq, hits - soaked);
  fallen = Math.min(sq.n, hits - soaked);
  for (i = 0; i < fallen; i++) LF.fallFront(sq, state.config.holdLine);
  killed = sq.n <= 0;
  if (killed) L[r + 1] = null;
  events.push({ type: 'passThrough', col: c, rowA: r, rowB: r + 1, hits: hits, soaked: soaked, fallen: fallen,
    squadAfter: { n: sq.n, S: sq.S, B: sq.B, H: sq.H || 0, L: sq.L || 0, tough: sq.tough || 0 }, killed: killed });
  if (r + 2 >= LF.ROWS) {
    LF.reachBase(state, c, r, events);
    return;
  }
  L[r + 2] = e;
  L[r] = null;
  events.push({ type: 'enemyStep', col: c, from: r, to: r + 2, pass: true });
  LF.mudCatch(state, c, r + 2, e, events);
};

LF.enemyAct = function (state, c, r, events) {
  var e = state.lanes[c][r], res, mark, rr, where = -1;
  mark = events.length;
  res = LF.enemyStepOnce(state, c, r, events);
  if (res === 'moved' && LF.ENEMIES[e.kind].curser) LF.layCurse(state, c, e, events);
  if (res === 'moved' && e.kind === 'runner' && !e.stun) {
    for (rr = r + 1; rr < LF.ROWS; rr++) if (state.lanes[c][rr] === e) where = rr;
    if (where < 0) return;
    LF.enemyStepOnce(state, c, where, events);
    if (events[mark + 1] && events[mark + 1].type === 'enemyStep' && events[mark].type === 'enemyStep' && !events[mark].pass && !events[mark + 1].pass) {
      events[mark].to = events[mark + 1].to;
      events.splice(mark + 1, 1);
    }
  }
};

LF.resolveLanes = function (state, events) {
  var R = LF.ROWS, C = LF.COLS;
  var L = state.lanes;
  var cfg = state.config;
  var c, r, u, e1, e2, e, resting, shots;
  var mark = events.length;

  if (cfg.combos) LF.coverShots(state, events);
  for (c = 0; c < C; c++) {
    for (r = 0; r < R; r++) {
      u = L[c][r];
      if (!u || u.side !== 'player') continue;
      e1 = r - 1 >= 0 ? L[c][r - 1] : null;
      e2 = r - 2 >= 0 ? L[c][r - 2] : null;
      if (e1 && e1.side === 'enemy' && !LF.canHurt(state, u, e1, c, r)) {
        u.covered = false;
      } else if (e1 && e1.side === 'enemy') {
        LF.clashCells(state, c, r, r - 1, events, 1);
      } else if (u.covered) {
        u.covered = false;
      } else if (u.B > 0 && (LF.canShoot(state, c, r) || LF.shamanTarget(state, c, r) >= 0)) {
        for (shots = cfg.quiver ? LF.POWER.quiver : 1; shots > 0 && (LF.canShoot(state, c, r) || LF.shamanTarget(state, c, r) >= 0); shots--) {
          if (LF.shamanTarget(state, c, r) >= 0) LF.shoot(state, c, r, LF.shamanTarget(state, c, r), events);
          else if (LF.shotTarget(state, c, r) >= 0) LF.shoot(state, c, r, LF.shotTarget(state, c, r), events);
          else LF.shootAir(state, c, r, LF.airTarget(state, c, r), events);
        }
      } else if (r === 0) {
        L[c][0] = null;
        if (cfg.type === 'gate') {
          events.push({ type: 'gateHit', col: c, dmg: u.n + u.S + (u.L || 0) + cfg.gateBonus });
          LF.damageGate(state, u.n + u.S + (u.L || 0) + cfg.gateBonus);
        } else {
          events.push({ type: 'leave', col: c, row: 0 });
        }
      } else if (!e1) {
        L[c][r - 1] = u;
        L[c][r] = null;
        events.push({ type: 'step', col: c, from: r, to: r - 1 });
      }
    }
  }
  for (c = 0; c < C; c++) {
    for (r = 0; r < R; r++) if (L[c][r] && L[c][r].covered) L[c][r].covered = false;
    if (state.entrance[c].body) state.entrance[c].body.covered = false;
  }
  LF.tag(events, mark, 1);
  mark = events.length;

  for (c = 0; c < C; c++) {
    var ent = state.entrance[c];
    if (ent.body && state.raiders[c] && LF.canHurt(state, ent.body, state.raiders[c], c, R)) LF.entranceClash(state, c, state.raiders[c], 'raider', events);
    if (ent.body && L[c][R - 1] && L[c][R - 1].side === 'enemy' && LF.canHurt(state, ent.body, L[c][R - 1], c, R)) LF.entranceClash(state, c, L[c][R - 1], 'lane', events);
    if (ent.body && !L[c][R - 1]) {
      L[c][R - 1] = ent.body;
      ent.body = null;
      events.push({ type: 'enter', col: c, row: R - 1 });
    }
  }
  LF.tag(events, mark, 2);
  mark = events.length;

  LF.tickFuses(state, events);
  for (c = 0; c < C; c++) {
    for (r = R - 1; r >= 0; r--) {
      e = L[c][r];
      if (!e || e.side !== 'enemy') continue;
      if (e.held) {
        e.held = false;
        continue;
      }
      resting = false;
      if (LF.ENEMIES[e.kind].slow) {
        resting = e.rest;
        e.rest = !e.rest;
      }
      if (e.stun) {
        e.stun = e.stun === true ? false : (e.stun > 1 ? e.stun - 1 : false);
        events.push({ type: 'unstun', col: c, row: r });
        continue;
      }
      if (e.dazed) {
        e.dazed = false;
        events.push({ type: 'unstun', col: c, row: r });
        continue;
      }
      if (resting) continue;
      if (e.throws) {
        e.acts = e.acts || 0;
        e.acts += 1;
        if ((e.acts - 1) % LF.POWER.throwEvery === 0) {
          LF.throwRubble(state, c, r, e.throws, events);
          continue;
        }
      }
      if (e.kind === 'archer' && r + 2 < R && !L[c][r + 1] && L[c][r + 2] && L[c][r + 2].side === 'player') {
        LF.volley(state, c, r, r + 2, events);
        continue;
      }
      LF.enemyAct(state, c, r, events);
    }
  }
  LF.airPhase(state, events);
  LF.greatPhase(state, events);
  for (c = 0; c < C; c++) for (r = 0; r < R; r++) if (L[c][r] && L[c][r].held) L[c][r].held = false;
  LF.tag(events, mark, 3);
  mark = events.length;

  LF.sweepCurses(state, events);
  if (state.config.type === 'hunt' && state.greatSpawned && !state.over && !LF.findUnit(state, function (u) { return u.kind === 'greatshaman'; }) && !state.raiders.some(function (x) { return x && x.great; })) {
    state.won = true;
    state.over = true;
    events.push({ type: 'bossDown' });
  }
  var keep = [];
  state.telegraphs.forEach(function (t) {
    var layer = LF.ENEMIES[t.kind].flies ? state.air[t.col] : L[t.col], en;
    if (!layer[0]) {
      en = { side: 'enemy', kind: t.kind, n: t.n, max: t.n, stun: false, rest: false, id: ++state.unitId };
      if (t.throws) en.throws = t.throws;
      if (t.curse) en.curse = t.curse;
      layer[0] = en;
      events.push({ type: 'spawn', col: t.col, air: !!LF.ENEMIES[t.kind].flies });
      if (t.kind === 'greatshaman') {
        state.greatSpawned = true;
        [1, 2].forEach(function (gr) {
          if (!L[t.col][gr]) L[t.col][gr] = { side: 'enemy', kind: 'grunt', n: state.config.enemyBase, max: state.config.enemyBase, stun: false, rest: false, id: ++state.unitId };
        });
      }
    } else {
      keep.push(t);
    }
  });
  state.telegraphs = keep;

  LF.tag(events, mark, 4);
  mark = events.length;
  LF.raidPhase(state, events);
  LF.tag(events, mark, 5);
  if (!state.over) LF.chooseTelegraphs(state);
  return events;
};

// Shield and bow combo (covered archers), before the squads act: archers in a squad with shield bearers shoot the enemy adjacent to it;
// archers in the squad directly behind a squad with shield bearers shoot over it at the enemy adjacent to that squad. The entrance squad
// counts as standing behind row 5. A covered squad does not shoot again this phase.
LF.coverShots = function (state, events) {
  var c, r, u, front, tr, via, L;
  for (c = 0; c < LF.COLS; c++) {
    L = state.lanes[c];
    for (r = 0; r <= LF.ROWS; r++) {
      u = r < LF.ROWS ? L[r] : state.entrance[c].body;
      if (!u || u.side !== 'player' || !(u.B > 0)) continue;
      tr = -1;
      front = r - 1 >= 0 ? L[r - 1] : null;
      if ((u.H || 0) > 0 && front && front.side === 'enemy') {
        tr = r - 1;
        via = LF.viaOf(u, 'cover');
      } else if (front && front.side === 'player' && (front.H || 0) > 0 && r - 2 >= 0 && L[r - 2] && L[r - 2].side === 'enemy') {
        tr = r - 2;
        via = 'follow';
      }
      if (tr < 0) continue;
      events.push({ type: 'combo', id: 'cover', col: c, row: r, via: via, target: tr });
      LF.shoot(state, c, r, tr, events, u);
      u.covered = true;
    }
  }
};

// A squad waiting at the entrance fights the raider on the base square, or an enemy standing at row 5.
LF.entranceClash = function (state, c, target, where, events) {
  var ent = state.entrance[c], sq = ent.body, res = LF.clash(sq, target, state.config, null);
  var killedA = sq.n <= 0, killedB = target.n <= 0;
  LF.clashEvents(state, c, LF.ROWS, where === 'raider' ? LF.ROWS : LF.ROWS - 1, sq, res, events);
  if (killedA) ent.body = null;
  if (killedB) {
    if (where === 'raider') state.raiders[c] = null;
    else state.lanes[c][LF.ROWS - 1] = null;
  }
  events.push({ type: 'raiderClash', col: c, target: where, amount: res.dealt, fallen: res.fallen, spearDealt: res.spearDealt, soaked: res.soaked,
    squadAfter: { n: sq.n, S: sq.S, B: sq.B, H: sq.H || 0, L: sq.L || 0, tough: sq.tough || 0 }, enemyAfter: Math.max(0, target.n), killedA: killedA, killedB: killedB });
};

// End of turn: every raider that is not fresh takes the top cell of its column.
LF.raidPhase = function (state, events) {
  var c, rd, top, tile;
  for (c = 0; c < LF.COLS; c++) {
    rd = state.raiders[c];
    if (!rd || state.over) continue;
    if (rd.fresh && LF.POWER.raidGrace > 0) {
      rd.fresh = false;
      continue;
    }
    if (rd.hold > 0) {
      rd.hold -= 1;
      continue;
    }
    top = LF.ROWS - state.heights[c];
    tile = state.grid[top][c];
    state.grid[top][c] = null;
    state.fuse[top][c] = null;
    state.heights[c] -= 1;
    if (state.next && state.heights[c] <= 0) state.next[c] = null;
    events.push({ type: 'raid', col: c, row: top, tile: tile, height: state.heights[c], n: rd.n });
    if (state.heights[c] <= 0) {
      state.over = true;
      state.won = false;
      events.push({ type: 'yardLost', col: c });
    }
  }
};

// A thrower turns n random live tiles into rubble (never more than the cap on the board at once).
LF.throwRubble = function (state, c, r, n, events) {
  var g = state.grid, cells = [], rr, cc, room, hit = [], x;
  for (rr = 0; rr < LF.ROWS; rr++) for (cc = 0; cc < LF.COLS; cc++) if (g[rr][cc] !== null && g[rr][cc] !== 'rubble' && !LF.isCurse(g[rr][cc])) cells.push({ r: rr, c: cc });
  room = LF.POWER.rubbleCap - LF.boardRubble(g);
  while (hit.length < n && hit.length < room && cells.length > 0) {
    x = cells.splice(Math.floor(state.rng() * cells.length), 1)[0];
    g[x.r][x.c] = 'rubble';
    hit.push(x);
  }
  events.push({ type: 'rubbleThrown', col: c, row: r, cells: hit });
};

// Flyers move one cell a phase over whatever stands below them, and become raiders when they reach the base.
LF.airPhase = function (state, events) {
  var c, r, e, A, rd;
  for (c = 0; c < LF.COLS; c++) {
    A = state.air[c];
    for (r = LF.ROWS - 1; r >= 0; r--) {
      e = A[r];
      if (!e) continue;
      if (e.stun) {
        e.stun = false;
        events.push({ type: 'unstun', col: c, row: r, air: true });
        continue;
      }
      if (r + 1 >= LF.ROWS) {
        A[r] = null;
        if (state.raiders[c]) state.raiders[c].n += e.n;
        else state.raiders[c] = { n: e.n, kind: 'grunt', fresh: true };
        events.push({ type: 'breach', col: c, row: r, n: e.n, raider: state.raiders[c].n, flyer: true });
        continue;
      }
      if (A[r + 1]) continue;
      A[r + 1] = e;
      A[r] = null;
      events.push({ type: 'airStep', col: c, from: r, to: r + 1, over: !!state.lanes[c][r + 1] });
    }
  }
};

LF.findHero = function (state, c) {
  var r, u;
  for (r = 0; r < LF.ROWS; r++) {
    u = state.lanes[c][r];
    if (u && u.side === 'player' && (u.G || 0) > 0) return u;
  }
  u = state.entrance[c].body;
  return u && (u.G || 0) > 0 ? u : null;
};

LF.callHero = function (state, c, events) {
  var P = LF.POWER, cfg = state.config, ent = state.entrance[c], hp;
  hp = P.heroHp + (cfg.legend ? P.legendHp : 0) + (cfg.mastery && cfg.mastery.champion ? P.mHeroHp : 0);
  if (ent.body) {
    ent.body.n += 1;
  } else {
    ent.body = LF.makeUnit(1, 0, 0, 0, 0);
  }
  if ((ent.body.G || 0) > 0) {
    ent.body.GX = (ent.body.GX || []).concat([hp]);
  } else {
    ent.body.G = hp;
    ent.body.GM = hp;
  }
  events.push({ type: 'unit', col: c, n: 1, S: 0, B: 0, H: 0, L: 0, hero: true, heroes: LF.heroCount(ent.body) });
  LF.heroArrive(state, c, events);
};

LF.heroArrive = function (state, c, events) {
  var L = state.lanes[c], r, e, dmg = LF.POWER.heroArrive, killed;
  for (r = LF.ROWS - 1; r >= 0; r--) {
    e = state.air[c][r];
    if (e && (!L[r] || L[r].side !== 'enemy')) {
      killed = e.n <= dmg;
      LF.hitAir(state, c, r, dmg, LF.ROWS, events);
      if (!killed) e.stun = true;
      events.push({ type: 'heroArrive', col: c, row: r, dmg: dmg, killed: killed, air: true });
      return;
    }
    e = L[r];
    if (!e || e.side !== 'enemy') continue;
    killed = e.n <= dmg;
    LF.hitEnemy(state, c, r, dmg, LF.ROWS, events);
    if (!killed) e.stun = true;
    events.push({ type: 'heroArrive', col: c, row: r, dmg: dmg, killed: killed });
    return;
  }
};

// After tiles fall, every fuse travels with its tile (moves lists every live cell: from its old row, or from above the board for a fresh tile).
LF.moveFuse = function (state, moves) {
  var old = state.fuse, nf = LF.emptyFuse();
  moves.forEach(function (m) { if (m.from >= 0 && old[m.from][m.c]) nf[m.to][m.c] = old[m.from][m.c]; });
  state.fuse = nf;
};

LF.findUnit = function (state, test) {
  var c, r;
  for (c = 0; c < LF.COLS; c++) for (r = 0; r < LF.ROWS; r++) {
    if (state.lanes[c][r] && state.lanes[c][r].side === 'enemy' && test(state.lanes[c][r])) return { unit: state.lanes[c][r], col: c, row: r };
    if (state.air[c][r] && test(state.air[c][r])) return { unit: state.air[c][r], col: c, row: r };
  }
  return null;
};

LF.cursedCount = function (state) {
  var n = 0;
  state.grid.forEach(function (row) { row.forEach(function (k) { if (LF.isCurse(k)) n += 1; }); });
  return n;
};

// Curse the topmost live tile of column cc that is not rubble or already cursed. Returns the cell or null.
LF.curseTile = function (state, cc, kind, by, events) {
  var top, r, g = state.grid;
  if (cc < 0 || cc >= LF.COLS || LF.cursedCount(state) >= LF.POWER.curseCap) return null;
  top = LF.ROWS - state.heights[cc];
  for (r = top; r < LF.ROWS; r++) {
    if (g[r][cc] !== null && g[r][cc] !== 'rubble' && !LF.isCurse(g[r][cc])) {
      g[r][cc] = kind;
      state.fuse[r][cc] = { turns: LF.POWER.curseFuse, by: by };
      events.push({ type: 'curse', col: cc, row: r, kind: kind, turns: LF.POWER.curseFuse, by: by });
      return { r: r, c: cc };
    }
  }
  return null;
};

// A shaman that advanced a cell curses one tile in its own column (the Great Shaman three, in the columns either side too).
LF.layCurse = function (state, c, e, events) {
  var cols = e.kind === 'greatshaman' ? [c - 1, c, c + 1] : [c], batch = [];
  cols.forEach(function (cc) {
    var cell = LF.curseTile(state, cc, e.curse || 'grave', e.id, events);
    if (cell) batch.push(cell);
  });
  if (e.kind === 'greatshaman') {
    e.batches = e.batches || [];
    e.batches.push(batch);
  }
};

// A lifted curse becomes an ordinary tile that never completes a line (the board stays free of ready matches).
LF.restoreTile = function (state, r, c, reason, events) {
  var k = LF.randomKind(state.rng, state.config.weights), tries = 0, w = state.config.weights;
  state.grid[r][c] = null;
  while (LF.completesLine(state.grid, r, c, k) && tries < 12) {
    k = LF.randomKind(state.rng, w);
    tries += 1;
  }
  if (LF.completesLine(state.grid, r, c, k)) k = LF.ALL_KINDS.filter(function (x) { return w[x] > 0 && !LF.completesLine(state.grid, r, c, x); })[0] || k;
  state.grid[r][c] = k;
  state.fuse[r][c] = null;
  events.push({ type: 'curseCleared', col: c, row: r, reason: reason, tile: state.grid[r][c] });
};

// Every fuse burns one turn. Grave: the tile clears and a skeleton rises on the base square of its lane. Ember: spreads to a neighbour and resets.
LF.tickFuses = function (state, events) {
  var cells = [], r, c, f, kind, n, row, e, g = state.grid, nb, d, grunt;
  for (r = 0; r < LF.ROWS; r++) for (c = 0; c < LF.COLS; c++) if (state.fuse[r][c]) cells.push({ r: r, c: c });
  cells.forEach(function (x) {
    f = state.fuse[x.r][x.c];
    kind = g[x.r][x.c];
    f.turns -= 1;
    if (f.turns > 0) {
      events.push({ type: 'fuse', col: x.c, row: x.r, turns: f.turns, kind: kind });
      return;
    }
    if (kind === 'grave') {
      LF.restoreTile(state, x.r, x.c, 'grave', events);
      grunt = state.config.enemyBase + Math.floor(state.turn / state.config.enemyGrowth);
      n = Math.max(1, Math.ceil(LF.POWER.graveMult * LF.ENEMIES.grunt.strengthMult * grunt));
      for (row = LF.ROWS - 1; row >= 0; row--) if (!state.lanes[x.c][row]) break;
      if (row >= 0) {
        e = { side: 'enemy', kind: 'grunt', n: n, max: n, stun: false, rest: false, id: ++state.unitId, held: true };
        state.lanes[x.c][row] = e;
      }
      events.push({ type: 'graveRise', col: x.c, row: row, tileRow: x.r, n: n });
    } else {
      f.turns = LF.POWER.curseFuse;
      nb = [];
      [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (dd) {
        var rr = x.r + dd[0], cc = x.c + dd[1];
        if (rr >= 0 && cc >= 0 && rr < LF.ROWS && cc < LF.COLS && g[rr][cc] !== null && g[rr][cc] !== 'rubble' && !LF.isCurse(g[rr][cc])) nb.push([rr, cc]);
      });
      if (nb.length > 0 && LF.cursedCount(state) < LF.POWER.curseCap) {
        d = nb[Math.floor(state.rng() * nb.length)];
        g[d[0]][d[1]] = 'ember';
        state.fuse[d[0]][d[1]] = { turns: LF.POWER.curseFuse, by: f.by };
        events.push({ type: 'emberSpread', from: { col: x.c, row: x.r }, to: { col: d[1], row: d[0] }, by: f.by });
      } else {
        events.push({ type: 'fuse', col: x.c, row: x.r, turns: f.turns, kind: kind });
      }
    }
  });
};

// A curse whose shaman is gone lifts: the tile is a normal tile again.
LF.sweepCurses = function (state, events) {
  var alive = {}, r, c;
  for (c = 0; c < LF.COLS; c++) for (r = 0; r < LF.ROWS; r++) {
    if (state.lanes[c][r] && state.lanes[c][r].id) alive[state.lanes[c][r].id] = true;
    if (state.air[c][r] && state.air[c][r].id) alive[state.air[c][r].id] = true;
  }
  for (r = 0; r < LF.ROWS; r++) for (c = 0; c < LF.COLS; c++) {
    if (state.fuse[r][c] && state.fuse[r][c].by && !alive[state.fuse[r][c].by]) LF.restoreTile(state, r, c, 'shamanDead', events);
  }
};

// A hard hit on the Great Shaman (any charge that reaches it, or a hit of greatHard or more) drives it back a cell and lifts its latest curses.
LF.noteHit = function (state, col, row, dmg, events, defer) {
  var e = state.lanes[col][row];
  if (!e || e.kind !== 'greatshaman' || dmg < LF.POWER.greatHard) return;
  state.drives = state.drives || [];
  state.drives.push({ col: col, row: row });
  if (!defer) LF.applyDrives(state, events);
};

LF.applyDrives = function (state, events) {
  var list = state.drives || [];
  state.drives = [];
  list.forEach(function (d) {
    var L = state.lanes[d.col], e = L[d.row], batch, n = 0, to = d.row;
    if (!e || e.kind !== 'greatshaman') return;
    if (d.row - 1 >= 0 && !L[d.row - 1]) {
      L[d.row - 1] = e;
      L[d.row] = null;
      to = d.row - 1;
    }
    batch = (e.batches || []).pop() || [];
    batch.forEach(function (x) {
      if (state.fuse[x.r][x.c] && state.fuse[x.r][x.c].by === e.id) {
        LF.restoreTile(state, x.r, x.c, 'driven', events);
        n += 1;
      }
    });
    events.push({ type: 'bossDriven', col: d.col, from: d.row, to: to, cleared: n });
  });
};

// The Great Shaman shifts to another lane every few turns, announced one turn ahead.
LF.greatPhase = function (state, events) {
  var g = LF.findUnit(state, function (u) { return u.kind === 'greatshaman'; }), plan = state.shiftPlan, t, lanes = [], c, L;
  if (!g || state.config.type !== 'hunt') return;
  if (plan && plan.at <= state.turn) {
    state.shiftPlan = null;
    L = state.lanes;
    if (!L[plan.to][g.row]) {
      L[plan.to][g.row] = g.unit;
      L[g.col][g.row] = null;
      events.push({ type: 'laneShift', from: { col: g.col, row: g.row }, to: { col: plan.to, row: g.row } });
    }
    return;
  }
  if (!plan && state.turn % LF.POWER.greatShift === 0) {
    for (c = 0; c < LF.COLS; c++) if (c !== g.col && !state.lanes[c][g.row]) lanes.push(c);
    if (lanes.length === 0) return;
    t = lanes[Math.floor(state.rng() * lanes.length)];
    state.shiftPlan = { to: t, at: state.turn + 1 };
    events.push({ type: 'shiftTelegraph', from: { col: g.col, row: g.row }, to: { col: t, row: g.row }, at: state.turn + 1 });
  }
};

// The lane that takes a match's whole yield: the one holding most of its tiles, ties to the lane nearest the middle, then the left.
LF.groupLane = function (gr) {
  var inLane = {}, best = null, mean = 0;
  gr.cells.forEach(function (x) { inLane[x.c] = (inLane[x.c] || 0) + 1; mean += x.c / gr.cells.length; });
  Object.keys(inLane).forEach(function (k) {
    k = Number(k);
    if (best === null || inLane[k] > inLane[best] || (inLane[k] === inLane[best] && Math.abs(k - mean) < Math.abs(best - mean))) best = k;
  });
  return best;
};

// One scrap chip (round 18): it hits the enemy group nearest the base within P.throwRange cells of the entrance in lane c, as the lane
// stands now, for P.scrapDmg; a shielded shield-bearer shrugs it off; with none in range it lands at the range limit and misses.
LF.scrapChip = function (state, c, events) {
  var L = state.lanes[c], r, pick = -1, far = LF.ROWS - LF.POWER.throwRange, rd = state.raiders[c];
  if (rd) {
    if (LF.shielded(rd)) {
      events.push({ type: 'scrap', col: c, row: LF.ROWS, dmg: 0, shielded: true });
      return;
    }
    events.push({ type: 'scrap', col: c, row: LF.ROWS, dmg: LF.POWER.scrapDmg });
    rd.n -= LF.POWER.scrapDmg;
    if (rd.n <= 0) state.raiders[c] = null;
    events.push({ type: 'raiderHit', col: c, dmg: LF.POWER.scrapDmg, left: Math.max(0, rd.n), killed: rd.n <= 0, by: 'scrap' });
    return;
  }
  for (r = LF.ROWS - 1; r >= far; r--) if (L[r] && L[r].side === 'enemy') { pick = r; break; }
  if (pick < 0) {
    events.push({ type: 'scrap', col: c, row: null, dmg: 0, landed: far, miss: true });
    return;
  }
  if (LF.shielded(L[pick])) {
    events.push({ type: 'scrap', col: c, row: pick, dmg: 0, shielded: true });
    return;
  }
  events.push({ type: 'scrap', col: c, row: pick, dmg: LF.POWER.scrapDmg });
  LF.hitEnemy(state, c, pick, LF.POWER.scrapDmg, pick, events);
};

// One scrap or mud tile, thrown from its lane's entrance up to P.throwRange cells (round 16). Scrap throws P.scrapChips chips (round 18),
// each hitting the enemy group nearest the base in range, as it stands when the chip lands, for P.scrapDmg; with none in range a chip
// lands at the range limit and misses (LF.scrapChip). Mud bogs a group in range (groups first, then extra lost moves); with none in range it lies as a patch at the range limit until a group steps onto it (LF.mudCatch). Flyers are not touched.
// bogged: the groups this move's mud has already bogged.
LF.weakTile = function (state, x, events, bogged) {
  var L = state.lanes[x.col], r, i, near = -1, pick = -1, e, far = LF.ROWS - LF.POWER.throwRange;
  if (x.kind === 'scrap') {
    for (i = 0; i < LF.POWER.scrapChips; i++) LF.scrapChip(state, x.col, events);
    return;
  }
  var rd = state.raiders[x.col];
  if (rd) {
    near = LF.ROWS;
    if (bogged.indexOf(rd) < 0) pick = LF.ROWS;
  }
  for (r = LF.ROWS - 1; pick < 0 && r >= far; r--) {
    if (!L[r] || L[r].side !== 'enemy') continue;
    if (near < 0) near = r;
    if (pick < 0 && bogged.indexOf(L[r]) < 0) { pick = r; break; }
  }
  if (near < 0) {
    state.mud[x.col][far] += 1;
    events.push({ type: 'mud', col: x.col, row: null, turns: 0, patch: far, count: state.mud[x.col][far] });
    return;
  }
  if (pick < 0) pick = near;
  if (pick === LF.ROWS) {
    rd.hold = (rd.hold || 0) + 1;
    if (bogged.indexOf(rd) < 0) bogged.push(rd);
    events.push({ type: 'raiderHeld', col: x.col, turns: 1, by: 'mud' });
    return;
  }
  e = L[pick];
  e.stun = (e.stun === true ? 1 : (e.stun || 0)) + 1;
  if (bogged.indexOf(e) < 0) bogged.push(e);
  events.push({ type: 'mud', col: x.col, row: pick, turns: e.stun });
};

// A mud patch waits on its cell: the first enemy group to step onto it toward the base loses one move and uses one patch (round 16).
// Returns true when it caught the group.
LF.mudCatch = function (state, c, r, e, events) {
  if (!state.mud || !(state.mud[c][r] > 0)) return false;
  state.mud[c][r] -= 1;
  e.stun = (e.stun === true ? 1 : (e.stun || 0)) + 1;
  events.push({ type: 'mudCatch', col: c, row: r, turns: e.stun, left: state.mud[c][r] });
  return true;
};

// How a squad at the entrance assembled each combo it holds (squad.via = {shieldsword, cover}): kept from the squad that was already
// waiting if it held both pieces; 'staging' if a piece was waiting at the entrance (spare weapons or the waiting squad); else 'cascade'
// (both pieces landed in the lane during this move). The route never changes a number.
LF.squadVia = function (body, u, before, wait) {
  Object.keys(LF.COMBOS).forEach(function (id) {
    var pc = LF.COMBOS[id].pieces, waited;
    if (pc.indexOf('D') >= 0) return;
    if (!(body[pc[0]] > 0 && body[pc[1]] > 0)) return;
    if (before && before[pc[0]] > 0 && before[pc[1]] > 0) {
      body.via = Object.assign({}, body.via);
      body.via[id] = LF.viaOf(before, id);
      return;
    }
    waited = pc.some(function (k) { return (before && before[k] > 0) || (wait[k] > 0 && u[k] > 0); });
    body.via = Object.assign({}, body.via);
    body.via[id] = waited ? 'staging' : 'cascade';
  });
};

LF.applyMove = function (state, r1, c1, r2, c2) {
  if (state.over || !LF.isLegalSwap(state, r1, c1, r2, c2)) return null;
  var events = [];
  var g = state.grid;
  var tmp = g[r1][c1];
  g[r1][c1] = g[r2][c2];
  g[r2][c2] = tmp;
  events.push({ type: 'swap', r1: r1, c1: c1, r2: r2, c2: c2 });

  var KEY = { person: 'P', dragon: 'D', sword: 'S', bow: 'B', shield: 'H', spear: 'L', hero: 'G' };
  var pts = [], charges = [];
  var c, t, ent, res, u, b, cells, cleared, moves, mult, cfgLane, hero, cfgAll = state.config, key, waitBefore, bodyBefore, front, armBefore, armed, left;
  for (c = 0; c < LF.COLS; c++) pts.push({ P: 0, D: 0, S: 0, B: 0, H: 0, L: 0, G: 0, K: 0, Q: 0 });
  var groups = LF.findMatches(g, state.config);
  var wave = 0, extras = [], xm = [], stampCols = [];
  for (c = 0; c < LF.COLS; c++) xm.push({ S: 1, L: 1, B: 1, H: 1 });

  while (groups.length > 0) {
    cells = [];
    wave += 1;
    groups.forEach(function (gr) {
      mult = LF.groupMultiplier(gr, state.config);
      key = KEY[gr.kind];
      if (gr.kind === 'sword' && cfgAll.baseMelee) key = 'K';
      if (gr.kind === 'bow' && cfgAll.baseRanged) key = 'Q';
      gr.cells.forEach(function (x) {
        if (key) pts[x.c][key] += 1;
        if (mult > 1 && xm[x.c][key]) xm[x.c][key] = Math.max(xm[x.c][key], mult);
        if (state.config.stampede && gr.kind === 'dragon' && gr.shape === 'L' && stampCols.indexOf(x.c) < 0) stampCols.push(x.c);
        if (gr.kind === 'scrap' || gr.kind === 'mud') extras.push({ kind: gr.kind, col: x.c });
        cells.push({ r: x.r, c: x.c, kind: gr.kind });
        g[x.r][x.c] = null;
      });
    });
    {
      cleared = cells.slice();
      cleared.forEach(function (x) {
        [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) {
          var rr = x.r + d[0], cc = x.c + d[1];
          if (rr < 0 || cc < 0 || rr >= LF.ROWS || cc >= LF.COLS || (g[rr][cc] !== 'rubble' && !LF.isCurse(g[rr][cc]))) return;
          if (state.fuse[rr][cc]) {
            state.fuse[rr][cc] = null;
            events.push({ type: 'curseCleared', col: cc, row: rr, reason: 'adjacent' });
          }
          cells.push({ r: rr, c: cc, kind: g[rr][cc] });
          g[rr][cc] = null;
        });
      });
    }
    events.push({ type: 'clear', cells: cells });
    moves = state.next ? LF.collapse(g, state.rng, state.config.weights, state.heights, state) : LF.collapse(g, state.rng, state.config.weights, state.heights);
    if (state.config.calmFill > 0) LF.calmRefill(g, moves, state.rng, state.config);
    LF.moveFuse(state, moves);
    events.push(state.next ? { type: 'fall', moves: moves, grid: LF.copyGrid(g), next: state.next.slice() } : { type: 'fall', moves: moves, grid: LF.copyGrid(g) });
    groups = LF.findMatches(g, state.config);
  }
  events.push({ type: 'cascade', steps: wave });
  var movedL = pts.some(function (p) { return p.L > 0; });

  for (c = 0; c < LF.COLS; c++) {
    t = pts[c];
    if (t.K > 0 || t.Q > 0) {
      left = LF.landOnRaider(state, c, t.K, t.Q, events);
      if (left.stakes > 0 || left.rocks > 0) {
        state.base[c].stakes += left.stakes;
        state.base[c].rocks += left.rocks;
        events.push({ type: 'base', col: c, stakes: state.base[c].stakes, rocks: state.base[c].rocks });
      }
    }
    if (t.P + t.D + t.S + t.B + t.H + t.L + t.G === 0) continue;
    ent = state.entrance[c];
    cfgLane = state.config;
    if (state.config.banner && LF.findHero(state, c)) cfgLane = Object.assign({}, state.config, { squadBonus: state.config.squadBonus + LF.POWER.bannerBonus });
    ['S', 'L', 'B', 'H'].forEach(function (k) { if (xm[c][k] > 1 && t[k] > 0) ent['x' + k] = Math.max(ent['x' + k] || 1, xm[c][k]); });
    waitBefore = { S: ent.S || 0, B: ent.B || 0, H: ent.H || 0, L: ent.L || 0 };
    bodyBefore = ent.body;
    res = LF.resolveLanePoints(t, { S: ent.S, B: ent.B, H: ent.H || 0, L: ent.L || 0 }, cfgLane);
    if (cfgAll.combos && res.charge) {
      front = state.lanes[c].some(function (x) { return x && x.side === 'player' && x.L > 0; });
      if (movedL) res.charge.lance = 'cascade';
      else if (waitBefore.L > 0 || (bodyBefore && bodyBefore.L > 0)) res.charge.lance = 'staging';
      else if (front) res.charge.lance = 'follow';
    }
    ent.S = res.waiting.S;
    ent.B = res.waiting.B;
    ent.H = res.waiting.H || 0;
    ent.L = res.waiting.L || 0;
    if (res.squad) {
      u = LF.makeUnit(res.squad.n, res.squad.S, res.squad.B, res.squad.H, res.squad.L, res.squad.tough + (state.raiders[c] ? state.config.raidBonus : 0));
      ['S', 'L', 'B', 'H'].forEach(function (k) { if ((ent['x' + k] || 1) > 1 && u[k] > 0) u['x' + k] = ent['x' + k]; });
      if (ent.body) {
        b = ent.body;
        ent.body = LF.makeUnit(b.n + u.n, b.S + u.S, b.B + u.B, (b.H || 0) + u.H, (b.L || 0) + u.L, (b.tough || 0) + u.tough);
        ['S', 'L', 'B', 'H'].forEach(function (k) { if ((b['x' + k] || 1) > 1 || (u['x' + k] || 1) > 1) ent.body['x' + k] = Math.max(b['x' + k] || 1, u['x' + k] || 1); });
        if (b.G) {
          ent.body.G = b.G;
          ent.body.GM = b.GM;
          if (b.GX) ent.body.GX = b.GX;
        }
      } else {
        ent.body = u;
      }
      if (cfgAll.combos) LF.squadVia(ent.body, u, bodyBefore, waitBefore);
      events.push({ type: 'unit', col: c, n: u.n, S: u.S, B: u.B, H: u.H, L: u.L, tough: u.tough, via: ent.body.via || null });
      if (res.charge && res.charge.rider) res.charge.dmg = LF.chargeDamage(u, LF.mergeConfig(cfgLane));
    }
    if (ent.body) {
      armBefore = { n: ent.body.n, S: ent.body.S, B: ent.body.B, H: ent.body.H || 0, L: ent.body.L || 0, via: ent.body.via };
      armed = LF.armBody(ent.body, ent);
      if (armed.H + armed.S + armed.L + armed.B > 0) {
        if (cfgAll.combos) LF.squadVia(ent.body, armed, armBefore, waitBefore);
        events.push({ type: 'arm', col: c, S: armed.S, B: armed.B, H: armed.H, L: armed.L, via: ent.body.via || null });
      }
    }
    ['S', 'L', 'B', 'H'].forEach(function (k) { if (!(ent[k] > 0)) delete ent['x' + k]; });
    if (res.charge && stampCols.indexOf(c) >= 0) res.charge.dmg *= LF.POWER.stampede;
    if (res.charge) charges.push({ col: c, charge: res.charge });
    if (t.G > 0) LF.callHero(state, c, events);
  }
  var bogged = [];
  extras.forEach(function (x) { LF.weakTile(state, x, events, bogged); });
  charges.forEach(function (x) { LF.runCharge(state, x.col, x.charge, events); });

  state.turn += 1;
  LF.resolveLanes(state, events);

  if (state.config.type === 'survive' && !state.over && state.turn >= state.config.turns) {
    state.won = true;
    state.over = true;
  }
  if (state.config.type === 'gate' && state.config.turnLimit && !state.over && state.turn >= state.config.turnLimit) {
    state.won = false;
    state.over = true;
  }
  if (!state.over && LF.legalMoves(state).length === 0) {
    var keepCurses = [];
    state.grid.forEach(function (row, rr) { row.forEach(function (k, cc) { if (LF.isCurse(k)) keepCurses.push([rr, cc, k]); }); });
    state.grid = LF.randomBoard(state.rng, state.config, state.heights, LF.boardRubble(state.grid));
    keepCurses.forEach(function (x) { if (state.grid[x[0]][x[1]] !== null) state.grid[x[0]][x[1]] = x[2]; });
    events.push({ type: 'reshuffle' });
  }
  return events;
};

if (typeof module !== 'undefined') module.exports = LF;
