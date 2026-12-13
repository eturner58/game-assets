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
  for (i = 0; i < LF.KINDS.length; i++) total += w[LF.KINDS[i]];
  x = rng() * total;
  for (i = 0; i < LF.KINDS.length; i++) {
    if (w[LF.KINDS[i]] <= 0) continue;
    last = LF.KINDS[i];
    x -= w[LF.KINDS[i]];
    if (x < 0) return last;
  }
  return last;
};

LF.copyGrid = function (grid) {
  return grid.map(function (row) { return row.slice(); });
};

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
      if (e - c + 1 >= 3) {
        var hrun = [];
        for (k = c; k <= e; k++) hrun.push({ r: r, c: k });
        runs.push(hrun);
      }
      c = e + 1;
    }
  }
  for (c = 0; c < cols; c++) {
    r = 0;
    while (r < rows) {
      e = r;
      while (e + 1 < rows && grid[e + 1][c] === grid[r][c]) e++;
      if (e - r + 1 >= 3) {
        var vrun = [];
        for (k = r; k <= e; k++) vrun.push({ r: k, c: c });
        runs.push(vrun);
      }
      r = e + 1;
    }
  }
  if (config && config.squares) {
    for (r = 0; r + 1 < rows; r++) {
      for (c = 0; c + 1 < cols; c++) {
        k = grid[r][c];
        if (grid[r][c + 1] === k && grid[r + 1][c] === k && grid[r + 1][c + 1] === k) {
          runs.push([{ r: r, c: c }, { r: r, c: c + 1 }, { r: r + 1, c: c }, { r: r + 1, c: c + 1 }]);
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
    var a = run[0].r * cols + run[0].c;
    marked[a] = true;
    run.forEach(function (cell) {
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
        groups[root] = { kind: grid[r][c], cells: [] };
        order.push(root);
      }
      groups[root].cells.push({ r: r, c: c });
    }
  }
  return order.map(function (root) {
    var g = groups[root];
    return g;
  });
};

LF.isLegalSwap = function (state, r1, c1, r2, c2) {
  var R = LF.ROWS, C = LF.COLS;
  if (state.over) return false;
  if (r1 < 0 || c1 < 0 || r1 >= R || c1 >= C) return false;
  if (r2 < 0 || c2 < 0 || r2 >= R || c2 >= C) return false;
  if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return false;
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

LF.makeUnit = function (n, S, B) {
  return { side: 'player', n: n, S: S || 0, B: B || 0 };
};

LF.resolveLanePoints = function (pts, waiting, config) {
  var cfg = LF.mergeConfig(config);
  var P = pts.P || 0, D = pts.D || 0, S = pts.S || 0, B = pts.B || 0;
  var poolS = S + (waiting.S || 0), poolB = B + (waiting.B || 0);
  var takeS, takeB, n0, bw, n, bonus;
  if (D > 0) {
    if (P > 0) {
      takeS = Math.min(P, poolS);
      bonus = 1 + (S > 0 ? 1 : 0);
      n = D + cfg.chargeBonus;
      return { squad: null, charge: { n: n, dmg: P + takeS + bonus, rider: true }, waiting: { S: poolS - takeS, B: poolB } };
    }
    return { squad: null, charge: { n: D + cfg.chargeBonus, dmg: 0, rider: false }, waiting: { S: poolS, B: poolB } };
  }
  if (P > 0) {
    n0 = P + cfg.squadBonus + (S > 0 ? 1 : 0);
    bw = (B > 0 && poolS < n0) ? 1 : 0;
    n = n0 + bw;
    takeS = Math.min(n, poolS);
    takeB = Math.min(n - takeS, poolB);
    return {
      squad: { n: n, S: takeS, B: takeB },
      charge: null,
      waiting: { S: poolS - takeS, B: poolB - takeB }
    };
  }
  return { squad: null, charge: null, waiting: { S: poolS, B: poolB } };
};

LF.runCharge = function (state, col, charge, events) {
  var L = state.lanes[col];
  var N = charge.n;
  var hits = [];
  var r, e, dmg, killed, gateDmg = 0;
  for (r = LF.ROWS - 1; r >= 0 && N > 0; r--) {
    e = L[r];
    if (!e || e.side !== 'enemy') continue;
    dmg = charge.rider ? charge.dmg : 0;
    e.n -= dmg;
    killed = e.n <= 0;
    if (killed) L[r] = null;
    else e.stun = true;
    N -= 1;
    hits.push({ row: r, dmg: dmg, killed: killed, stunned: !killed, nAfter: N });
  }
  events.push({ type: 'charge', phase: 0, col: col, rider: charge.rider, start: charge.n,
    hits: hits, end: N, gateDmg: gateDmg });
};

LF.collapse = function (g, rng, weights) {
  var moves = [];
  var c, r, i, j, k, e;
  for (c = 0; c < LF.COLS; c++) {
    var vals = [];
    for (r = LF.ROWS - 1; r >= 0; r--) if (g[r][c] !== null) vals.push({ kind: g[r][c], from: r });
    vals.reverse();
    k = LF.ROWS - vals.length;
    var fresh = [];
    for (i = 0; i < k; i++) fresh.push(LF.randomKind(rng, weights));
    for (j = 0; j < LF.ROWS; j++) {
      if (j < k) {
        g[j][c] = fresh[j];
        moves.push({ c: c, from: j - k, to: j, kind: fresh[j] });
      } else {
        e = vals[j - k];
        g[j][c] = e.kind;
        moves.push({ c: c, from: e.from, to: j, kind: e.kind });
      }
    }
  }
  return moves;
};

LF.tag = function (events, from, phase) {
  var i;
  for (i = from; i < events.length; i++) events[i].phase = phase;
};

LF.chooseTelegraphs = function (state) {
  var cfg = state.config;
  var T = state.turn + 1;
  var pending = {}, free = [], c, j, grunt, brute, n;
  if (!(cfg.spawnEvery === 1 || T % cfg.spawnEvery === 1)) return;
  state.telegraphs.forEach(function (t) { pending[t.col] = true; });
  for (c = 0; c < LF.COLS; c++) if (!pending[c]) free.push(c);
  if (free.length === 0) return;
  j = Math.floor(state.rng() * free.length);
  state.telegraphCount += 1;
  grunt = cfg.enemyBase + Math.floor(T / cfg.enemyGrowth);
  brute = T >= cfg.bruteFrom && state.telegraphCount % cfg.bruteEvery === 0;
  n = brute ? LF.ENEMIES.brute.strengthMult * grunt : grunt;
  if (cfg.firstHalf && state.telegraphCount === 1) n = Math.max(1, Math.ceil(n / 2));
  state.telegraphs.push({ col: free[j], n: n, kind: brute ? 'brute' : 'grunt' });
};

LF.randomBoard = function (rng, config) {
  var cfg = LF.mergeConfig(config);
  var r, c, k;
  function wouldMatch(g, r0, c0, kind) {
    if (c0 >= 2 && g[r0][c0 - 1] === kind && g[r0][c0 - 2] === kind) return true;
    if (r0 >= 2 && g[r0 - 1][c0] === kind && g[r0 - 2][c0] === kind) return true;
    if (cfg.squares && r0 >= 1 && c0 >= 1 && g[r0 - 1][c0 - 1] === kind && g[r0 - 1][c0] === kind && g[r0][c0 - 1] === kind) return true;
    return false;
  }
  for (;;) {
    var g = [];
    for (r = 0; r < LF.ROWS; r++) {
      g.push([]);
      for (c = 0; c < LF.COLS; c++) {
        do { k = LF.randomKind(rng, cfg.weights); } while (wouldMatch(g, r, c, k));
        g[r][c] = k;
      }
    }
    if (LF.legalMoves({ grid: g, over: false, config: cfg }).length > 0) return g;
  }
};

LF.newGame = function (seed, config) {
  var rng = LF.makeRng(seed);
  var cfg = LF.mergeConfig(config);
  var state = {
    grid: null, lanes: [], entrance: [], telegraphs: [],
    turn: 0, lives: cfg.lives, over: false, won: false, rng: rng, seed: seed,
    config: cfg, gateHp: cfg.type === 'gate' ? cfg.gateHp : null, telegraphCount: 0
  };
  var c, r;
  state.grid = LF.randomBoard(rng, cfg);
  for (c = 0; c < LF.COLS; c++) {
    var lane = [];
    for (r = 0; r < LF.LANE_LEN; r++) lane.push(null);
    state.lanes.push(lane);
    state.entrance.push({ S: 0, B: 0, body: null });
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
  }
};

LF.clash = function (squad, enemy, config) {
  var cfg = LF.mergeConfig(config);
  var fallen = 0, dealt = 0, cut;
  while (squad.n > 0 && enemy.n > 0) {
    if (squad.S > 0) {
      cut = Math.min(cfg.swordPower, enemy.n);
      squad.S -= 1;
    } else if (squad.n > squad.B) {
      cut = Math.min(1, enemy.n);
    } else {
      cut = Math.min(1, enemy.n);
      squad.B -= 1;
    }
    enemy.n -= cut;
    dealt += cut;
    squad.n -= 1;
    fallen += 1;
  }
  return { fallen: fallen, dealt: dealt };
};

LF.clashCells = function (state, col, rowSquad, rowEnemy, events, phase) {
  var L = state.lanes;
  var sq = L[col][rowSquad], en = L[col][rowEnemy];
  var res = LF.clash(sq, en, state.config);
  var killedA = sq.n <= 0, killedB = en.n <= 0;
  if (killedA) L[col][rowSquad] = null;
  if (killedB) L[col][rowEnemy] = null;
  events.push({ type: 'clash', phase: phase, col: col, rowA: rowSquad, rowB: rowEnemy,
    amount: res.dealt, fallen: res.fallen, squadAfter: { n: sq.n, S: sq.S, B: sq.B }, enemyAfter: en.n, killedA: killedA, killedB: killedB });
};

LF.damageGate = function (state, dmg) {
  if (state.gateHp === null || state.over) return;
  state.gateHp = Math.max(0, state.gateHp - dmg);
  if (state.gateHp === 0) {
    state.won = true;
    state.over = true;
  }
};

LF.resolveLanes = function (state, events) {
  var R = LF.ROWS, C = LF.COLS;
  var L = state.lanes;
  var cfg = state.config;
  var c, r, u, e1, e2, n, e, resting;
  var mark = events.length;

  for (c = 0; c < C; c++) {
    for (r = 0; r < R; r++) {
      u = L[c][r];
      if (!u || u.side !== 'player') continue;
      e1 = r - 1 >= 0 ? L[c][r - 1] : null;
      e2 = r - 2 >= 0 ? L[c][r - 2] : null;
      if (e1 && e1.side === 'enemy') {
        LF.clashCells(state, c, r, r - 1, events, 1);
      } else if (u.B > 0 && e2 && e2.side === 'enemy' && !e1) {
        LF.hitEnemy(state, c, r - 2, u.B * cfg.bowPower, r, events);
      } else if (r === 0) {
        L[c][0] = null;
        if (cfg.type === 'gate') {
          events.push({ type: 'gateHit', col: c, dmg: u.n + u.S + cfg.gateBonus });
          LF.damageGate(state, u.n + u.S + cfg.gateBonus);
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
  LF.tag(events, mark, 1);
  mark = events.length;

  for (c = 0; c < C; c++) {
    var ent = state.entrance[c];
    if (ent.body && !L[c][R - 1]) {
      L[c][R - 1] = ent.body;
      ent.body = null;
      events.push({ type: 'enter', col: c, row: R - 1 });
    }
  }
  LF.tag(events, mark, 2);
  mark = events.length;

  for (c = 0; c < C; c++) {
    for (r = R - 1; r >= 0; r--) {
      e = L[c][r];
      if (!e || e.side !== 'enemy') continue;
      resting = false;
      if (LF.ENEMIES[e.kind].slow) {
        resting = e.rest;
        e.rest = !e.rest;
      }
      if (e.stun) {
        e.stun = false;
        events.push({ type: 'unstun', col: c, row: r });
        continue;
      }
      if (resting) continue;
      if (r + 1 >= R) {
        L[c][r] = null;
        state.lives = Math.max(0, state.lives - 1);
        if (state.lives === 0 && !state.over) {
          state.over = true;
          state.won = false;
        }
        events.push({ type: 'breach', col: c, row: r, lives: state.lives });
        continue;
      }
      n = L[c][r + 1];
      if (n && n.side === 'player') {
        LF.clashCells(state, c, r + 1, r, events, 3);
      } else if (!n) {
        L[c][r + 1] = e;
        L[c][r] = null;
        events.push({ type: 'enemyStep', col: c, from: r, to: r + 1 });
      }
    }
  }
  LF.tag(events, mark, 3);
  mark = events.length;

  var keep = [];
  state.telegraphs.forEach(function (t) {
    if (!L[t.col][0]) {
      L[t.col][0] = { side: 'enemy', kind: t.kind, n: t.n, max: t.n, stun: false, rest: false };
      events.push({ type: 'spawn', col: t.col });
    } else {
      keep.push(t);
    }
  });
  state.telegraphs = keep;

  LF.tag(events, mark, 4);
  LF.chooseTelegraphs(state);
  return events;
};

LF.applyMove = function (state, r1, c1, r2, c2) {
  if (state.over || !LF.isLegalSwap(state, r1, c1, r2, c2)) return null;
  var events = [];
  var g = state.grid;
  var tmp = g[r1][c1];
  g[r1][c1] = g[r2][c2];
  g[r2][c2] = tmp;
  events.push({ type: 'swap', r1: r1, c1: c1, r2: r2, c2: c2 });

  var KEY = { person: 'P', dragon: 'D', sword: 'S', bow: 'B' };
  var pts = [], charges = [];
  var c, t, ent, res, u, b, cells, moves;
  for (c = 0; c < LF.COLS; c++) pts.push({ P: 0, D: 0, S: 0, B: 0 });
  var groups = LF.findMatches(g, state.config);

  while (groups.length > 0) {
    cells = [];
    groups.forEach(function (gr) {
      gr.cells.forEach(function (x) {
        pts[x.c][KEY[gr.kind]] += 1;
        cells.push({ r: x.r, c: x.c, kind: gr.kind });
        g[x.r][x.c] = null;
      });
    });
    events.push({ type: 'clear', cells: cells });
    moves = LF.collapse(g, state.rng, state.config.weights);
    events.push({ type: 'fall', moves: moves, grid: LF.copyGrid(g) });
    groups = LF.findMatches(g, state.config);
  }

  for (c = 0; c < LF.COLS; c++) {
    t = pts[c];
    if (t.P + t.D + t.S + t.B === 0) continue;
    ent = state.entrance[c];
    res = LF.resolveLanePoints(t, { S: ent.S, B: ent.B }, state.config);
    ent.S = res.waiting.S;
    ent.B = res.waiting.B;
    if (res.squad) {
      u = LF.makeUnit(res.squad.n, res.squad.S, res.squad.B);
      if (ent.body) {
        b = ent.body;
        ent.body = LF.makeUnit(b.n + u.n, b.S + u.S, b.B + u.B);
      } else {
        ent.body = u;
      }
      events.push({ type: 'unit', col: c, n: u.n, S: u.S, B: u.B });
    }
    if (res.charge) charges.push({ col: c, charge: res.charge });
  }
  charges.forEach(function (x) { LF.runCharge(state, x.col, x.charge, events); });

  state.turn += 1;
  LF.resolveLanes(state, events);

  if (state.config.type === 'survive' && !state.over && state.turn >= state.config.turns) {
    state.won = true;
    state.over = true;
  }
  if (!state.over && LF.legalMoves(state).length === 0) {
    state.grid = LF.randomBoard(state.rng, state.config);
    events.push({ type: 'reshuffle' });
  }
  return events;
};

if (typeof module !== 'undefined') module.exports = LF;
