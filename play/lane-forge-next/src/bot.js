var LF = (typeof LF !== 'undefined' && LF) || (typeof globalThis !== 'undefined' && globalThis.LF) || {};
if (typeof globalThis !== 'undefined') globalThis.LF = LF;

LF.BOT_TURN_CAP = 200;

// greedy: lane-aware (scores enemy strength removed, gate damage, yard kept, soldiers and base built). cascade: takes the move that clears the most tiles. random: any legal move.
LF.botLevels = ['random', 'greedy', 'cascade'];

LF.botCloneState = function (state, rngSeed) {
  var c = {}, k;
  for (k in state) c[k] = state[k];
  c.grid = LF.copyGrid(state.grid);
  c.lanes = JSON.parse(JSON.stringify(state.lanes));
  c.entrance = JSON.parse(JSON.stringify(state.entrance));
  c.telegraphs = JSON.parse(JSON.stringify(state.telegraphs));
  c.base = JSON.parse(JSON.stringify(state.base));
  c.heights = state.heights.slice();
  c.fuse = JSON.parse(JSON.stringify(state.fuse));
  c.air = JSON.parse(JSON.stringify(state.air));
  c.raiders = JSON.parse(JSON.stringify(state.raiders));
  c.rng = LF.makeRng(rngSeed);
  if (state.next) {
    c.next = state.next.slice();
    c.previewRng = LF.makeRng(rngSeed + 1);
  }
  return c;
};

LF.botEnemyDanger = function (state) {
  var total = 0, c, r, u;
  for (c = 0; c < LF.COLS; c++) {
    for (r = 0; r < LF.LANE_LEN; r++) {
      u = state.lanes[c][r];
      if (u && u.side === 'enemy') total += u.n * (1 + r / 3);
      u = state.air && state.air[c][r];
      if (u) total += u.n * (1 + r / 3);
    }
    if (state.raiders && state.raiders[c]) total += state.raiders[c].n * 3;
  }
  return total;
};

LF.botWall = function (state) {
  var total = 0, c;
  var kill = LF.stakeKillOf(state);
  var r, u, near;
  for (c = 0; c < LF.COLS; c++) {
    near = 0;
    for (r = 0; r < LF.LANE_LEN; r++) {
      u = state.lanes[c][r];
      if (u && u.side === 'enemy') near += u.n;
    }
    state.telegraphs.forEach(function (t) { if (t.col === c) near += t.n; });
    total += (state.base[c].stakes * kill + state.base[c].rocks * 2) * Math.min(4, 0.2 + near / 4);
  }
  return total;
};

LF.botArms = function (u) {
  return (u.H || 0) * 0.6 + (u.L || 0) * 0.5 + u.S * 0.3 + u.B * 0.3 + (u.G || 0) * 0.2;
};

LF.botSquadStrength = function (state) {
  var total = 0, c, r, u, ent;
  for (c = 0; c < LF.COLS; c++) {
    for (r = 0; r < LF.LANE_LEN; r++) {
      u = state.lanes[c][r];
      if (u && u.side === 'player') total += u.n + LF.botArms(u);
    }
    ent = state.entrance[c];
    if (ent.body) total += ent.body.n + LF.botArms(ent.body);
    total += LF.botArms({ H: ent.H, L: ent.L, S: ent.S, B: ent.B });
  }
  return total;
};

// Score of a position after a move, relative to the position before it:
// enemy strength removed (enemies nearer the grid count up to 2.7 times a far one)
// + gate damage done + 12 per life kept (-12 per life lost) + 0.3 per soldier on the board
// + 60 for winning the battle, -60 for losing it.
LF.botScore = function (before, after) {
  var s = LF.botEnemyDanger(before) - LF.botEnemyDanger(after);
  if (before.gateHp !== null) s += before.gateHp - after.gateHp;
  s += 14 * (LF.yardTotal(after.heights) - LF.yardTotal(before.heights));
  s += 0.3 * (LF.botSquadStrength(after) - LF.botSquadStrength(before));
  s += 0.25 * (LF.botWall(after) - LF.botWall(before));
  if (after.over) s += after.won ? 60 : -60;
  return s;
};

LF.botMove = function (state, level) {
  var moves = LF.legalMoves(state);
  var best = null, bestScore = -Infinity, i, mv, copy, score, seed;
  if (moves.length === 0) return null;
  if (level === 'random') return moves[Math.floor(state.rng() * moves.length)];
  if (level === 'cascade') {
    seed = state.seed * 7919 + state.turn;
    for (i = 0; i < moves.length; i++) {
      mv = moves[i];
      if (mv.r1 > mv.r2 || (mv.r1 === mv.r2 && mv.c1 > mv.c2)) continue;
      copy = LF.botCloneState(state, seed);
      score = LF.applyMove(copy, mv.r1, mv.c1, mv.r2, mv.c2).filter(function (e) { return e.type === 'clear'; })
        .reduce(function (n, e) { return n + e.cells.length; }, 0);
      if (score > bestScore) {
        bestScore = score;
        best = mv;
      }
    }
    return best;
  }
  if (level !== 'greedy') throw new Error('unknown bot level ' + level);
  seed = state.seed * 7919 + state.turn;
  for (i = 0; i < moves.length; i++) {
    mv = moves[i];
    if (mv.r1 > mv.r2 || (mv.r1 === mv.r2 && mv.c1 > mv.c2)) continue;
    copy = LF.botCloneState(state, seed);
    LF.applyMove(copy, mv.r1, mv.c1, mv.r2, mv.c2);
    score = LF.botScore(state, copy);
    if (score > bestScore) {
      bestScore = score;
      best = mv;
    }
  }
  return best;
};

LF.botBattle = function (state, level, cap) {
  var limit = cap || LF.BOT_TURN_CAP, startYard = LF.yardTotal(state.heights), turns = 0, mv;
  while (!state.over && turns < limit) {
    mv = LF.botMove(state, level);
    if (!mv) break;
    LF.applyMove(state, mv.r1, mv.c1, mv.r2, mv.c2);
    turns += 1;
  }
  return { won: state.won, turns: turns, yardLost: startYard - LF.yardTotal(state.heights) };
};

if (typeof module !== 'undefined') module.exports = LF;
