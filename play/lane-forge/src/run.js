var LF = (typeof LF !== 'undefined' && LF) || (typeof globalThis !== 'undefined' && globalThis.LF) || {};
if (typeof globalThis !== 'undefined') globalThis.LF = LF;

LF.newRun = function (seed) {
  var d = LF.RUN_DEFAULTS;
  return {
    seed: seed, battle: 0, lives: d.lives,
    weights: Object.assign({}, d.weights),
    swordPower: d.swordPower, bowPower: d.bowPower, chargeBonus: d.chargeBonus, squadBonus: d.squadBonus,
    squares: d.squares, taken: [], over: false, won: false
  };
};

LF.battleConfig = function (run) {
  var cfg = LF.mergeConfig(LF.BATTLES[run.battle]);
  cfg.weights = Object.assign({}, run.weights);
  cfg.swordPower = run.swordPower;
  cfg.bowPower = run.bowPower;
  cfg.chargeBonus = run.chargeBonus;
  cfg.squadBonus = run.squadBonus;
  cfg.squares = run.squares;
  cfg.lives = run.lives;
  return cfg;
};

LF.startBattle = function (run) {
  return LF.newGame(run.seed * 1000 + run.battle, LF.battleConfig(run));
};

LF.finishBattle = function (run, state) {
  if (!state.won) {
    run.over = true;
    return 'lost';
  }
  run.lives = state.lives;
  if (run.battle === LF.BATTLES.length - 1) {
    run.over = true;
    run.won = true;
    return 'won';
  }
  return 'reward';
};

LF.rewardChoices = function (run, rng) {
  var pool = LF.REWARDS.filter(function (r) { return !r.can || r.can(run); });
  var out = [], i;
  while (out.length < 3 && pool.length > 0) {
    i = Math.floor(rng() * pool.length);
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
};

LF.applyReward = function (run, id) {
  var found = LF.REWARDS.filter(function (r) { return r.id === id; })[0];
  if (!found) throw new Error('unknown reward ' + id);
  found.apply(run);
  run.taken.push(id);
  run.battle += 1;
  return found;
};

if (typeof module !== 'undefined') module.exports = LF;
