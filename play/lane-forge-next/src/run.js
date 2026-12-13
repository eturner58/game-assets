var LF = (typeof LF !== 'undefined' && LF) || (typeof globalThis !== 'undefined' && globalThis.LF) || {};
if (typeof globalThis !== 'undefined') globalThis.LF = LF;

LF.newRun = function (seed) {
  var d = LF.RUN_DEFAULTS;
  return {
    seed: seed, battle: 0, step: 0, pos: null, trail: [], map: LF.newMap(seed), lives: d.lives,
    weights: Object.assign({}, d.weights),
    swordPower: d.swordPower, bowPower: d.bowPower, spearPower: d.spearPower, chargeBonus: d.chargeBonus, squadBonus: d.squadBonus,
    squares: d.squares, maxLives: d.maxLives, melee: d.melee, ranged: d.ranged,
    crossguard: d.crossguard, shieldWall: d.shieldWall, pike: d.pike, stampede: d.stampede,
    volley: d.volley, phalanx: d.phalanx, horde: d.horde, startRelic: null, gateBonus: d.gateBonus, bruteDelay: d.bruteDelay,
    firstHalf: d.firstHalf, turnsCut: d.turnsCut, growthBonus: d.growthBonus,
    rubble: d.rubble, bulwark: d.bulwark, lancers: d.lancers, quiver: d.quiver, warband: d.warband,
    mason: d.mason, banner: d.banner, legend: d.legend, battlements: d.battlements,
    taken: [], relics: [], camps: [], over: false, won: false
  };
};

LF.currentStop = function (run) {
  return run.pos === null ? null : run.map.byId[run.pos];
};

LF.nextStops = function (run) {
  var cur = LF.currentStop(run);
  if (run.over) return [];
  if (cur === null) return run.map.steps[0].slice();
  return cur.next.map(function (id) { return run.map.byId[id]; });
};

LF.chooseStop = function (run, id) {
  var stop = LF.nextStops(run).filter(function (s) { return s.id === id; })[0];
  if (!stop) throw new Error('stop ' + id + ' is not reachable from here');
  run.pos = stop.id;
  run.trail.push(stop.id);
  run.step = stop.step;
  return stop;
};

LF.battleConfig = function (run) {
  var stop = LF.currentStop(run);
  if (!stop || stop.type === 'camp') throw new Error('no battle at this stop');
  var cfg = LF.mergeConfig(LF.stopBattle(stop));
  cfg.weights = {};
  LF.ALL_KINDS.forEach(function (k) { cfg.weights[k] = run.weights[k] || 0; });
  cfg.melee = run.melee;
  cfg.ranged = run.ranged;
  cfg.swordPower = run.swordPower + LF.MELEE[run.melee].power - LF.MELEE.stick.power;
  cfg.bowPower = run.bowPower;
  cfg.spearPower = run.spearPower;
  cfg.crossguard = run.crossguard;
  cfg.shieldWall = run.shieldWall;
  cfg.squareKinds = (run.shieldWall ? ['shield'] : []).concat(run.mason ? ['rubble'] : []);
  if (cfg.squareKinds.length === 0) cfg.squareKinds = null;
  cfg.palisade = run.rubble === 'palisade';
  cfg.traps = run.rubble === 'traps';
  cfg.mason = run.mason;
  cfg.battlements = run.battlements;
  cfg.shatter = true;
  cfg.mastery = LF.masteryOf(run);
  cfg.bulwark = run.bulwark;
  cfg.lancers = run.lancers;
  cfg.quiver = run.quiver;
  cfg.warband = run.warband;
  cfg.banner = run.banner;
  cfg.legend = run.legend;
  cfg.trample = LF.POWER.trample;
  cfg.pike = run.pike;
  cfg.stampede = run.stampede;
  cfg.volley = run.volley;
  cfg.phalanx = run.phalanx;
  cfg.horde = run.horde;
  cfg.chargeBonus = run.chargeBonus;
  cfg.squadBonus = run.squadBonus;
  cfg.squares = run.squares;
  cfg.gateBonus = run.gateBonus;
  cfg.firstHalf = run.firstHalf;
  cfg.bruteFrom += run.bruteDelay;
  cfg.enemyGrowth += run.growthBonus;
  if (cfg.type === 'survive') cfg.turns = Math.max(4, cfg.turns - run.turnsCut);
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
  if (LF.currentStop(run).type === 'boss') {
    run.over = true;
    run.won = true;
    return 'won';
  }
  return 'reward';
};

LF.relicFits = function (run, relic) {
  return (relic.needs || []).every(function (k) { return run.weights[k] > 0; });
};

LF.namedKinds = function (run) {
  var out = [];
  run.relics.forEach(function (id) {
    var relic = LF.RELICS.filter(function (x) { return x.id === id; })[0];
    LF.relicKinds(relic).forEach(function (k) { if (out.indexOf(k) < 0) out.push(k); });
  });
  return out;
};

LF.missingNamed = function (run) {
  return LF.namedKinds(run).filter(function (k) { return !(run.weights[k] > 0); });
};

LF.relicNamesHeld = function (run, relic) {
  var kinds = LF.relicKinds(relic);
  return kinds.length > 0 && kinds.every(function (k) { return run.weights[k] > 0; });
};

LF.relicNamesLacking = function (run, relic) {
  return LF.relicKinds(relic).some(function (k) { return !(run.weights[k] > 0); });
};

function takeRandom(list, rng) {
  return list.splice(Math.floor(rng() * list.length), 1)[0];
}

var START_KIT = ['person', 'sword', 'bow', 'rubble'];

LF.relicWeight = function (run, relic) {
  var w = 1;
  LF.relicKinds(relic).forEach(function (k) {
    if (run.weights[k] > 0 && START_KIT.indexOf(k) < 0) w += 5;
  });
  Object.keys(LF.FAMILIES).forEach(function (f) {
    if (LF.FAMILIES[f].indexOf(relic.id) < 0) return;
    w += LF.FAMILY_LEAN * LF.FAMILIES[f].filter(function (id) { return run.relics.indexOf(id) >= 0; }).length;
  });
  return w;
};

function takeWeighted(list, run, rng) {
  var total = 0, x, i;
  list.forEach(function (rl) { total += LF.relicWeight(run, rl); });
  x = rng() * total;
  for (i = 0; i < list.length; i++) {
    x -= LF.relicWeight(run, list[i]);
    if (x < 0) break;
  }
  return list.splice(Math.min(i, list.length - 1), 1)[0];
}

LF.relicChoices = function (run, rng, count) {
  var pool = LF.RELICS.filter(function (r) { return run.relics.indexOf(r.id) < 0; });
  var out = [], held, i, want = count || 3;
  held = pool.filter(function (r) { return LF.relicNamesHeld(run, r); });
  while (held.length > 0 && out.length < want - 1) {
    i = takeWeighted(held, run, rng);
    out.push(i);
    pool.splice(pool.indexOf(i), 1);
  }
  while (out.length < want && pool.length > 0) {
    i = takeWeighted(pool, run, rng);
    out.push(i);
  }
  return out;
};

LF.startRelicChoices = function (run, rng) {
  var pool = LF.RELICS.filter(function (r) { return run.relics.indexOf(r.id) < 0; });
  var held = pool.filter(function (r) { return LF.relicNamesHeld(run, r); });
  var lacking = pool.filter(function (r) { return LF.relicNamesLacking(run, r); });
  var out = [], x;
  while (out.length < 2 && held.length > 0) {
    x = takeWeighted(held, run, rng);
    out.push(x);
    pool.splice(pool.indexOf(x), 1);
  }
  if (lacking.length > 0) {
    x = takeRandom(lacking, rng);
    out.push(x);
    pool.splice(pool.indexOf(x), 1);
  }
  while (out.length < 3 && pool.length > 0) out.push(takeRandom(pool, rng));
  return out;
};

LF.applyStartRelic = function (run, id) {
  var relic = LF.RELICS.filter(function (r) { return r.id === id; })[0];
  if (!relic) throw new Error('unknown relic ' + id);
  if (run.relics.indexOf(id) >= 0) throw new Error('relic ' + id + ' already held');
  if (run.pos !== null) throw new Error('the starting relic is picked before the first stop');
  relic.apply(run);
  run.relics.push(id);
  run.startRelic = id;
  return relic;
};

LF.cardsConflict = function (card, offer) {
  return offer.some(function (o) { return o.tile === card.tile && !(o.kind === 'fork' && card.kind === 'fork'); });
};

LF.cardChoices = function (run, rng) {
  var pool = LF.CARDS.filter(function (c) { return c.can(run); });
  var named = LF.namedKinds(run), missing = LF.missingNamed(run);
  var out = [], i, k, tmp, lack, lean, rest;
  function weighted(list, liked) {
    var bag = [];
    list.forEach(function (c) { for (k = 0; k < (liked(c) ? 6 : 1); k++) bag.push(c); });
    return bag[Math.floor(rng() * bag.length)];
  }
  function add(c) {
    out.push(c);
    pool.splice(pool.indexOf(c), 1);
  }
  lack = pool.filter(function (c) { return c.kind === 'new' && missing.indexOf(c.tile) >= 0; });
  if (lack.length === 0) lack = pool.filter(function (c) { return c.kind === 'new' || c.kind === 'fork'; });
  if (lack.length > 0) add(weighted(lack, function (c) { return named.indexOf(c.tile) >= 0; }));
  lean = pool.filter(function (c) { return (c.kind === 'more' || c.kind === 'fork') && !LF.cardsConflict(c, out); });
  if (lean.length > 0) add(weighted(lean, function (c) { return named.indexOf(c.tile) >= 0; }));
  while (out.length < 3) {
    rest = pool.filter(function (c) { return !LF.cardsConflict(c, out); });
    if (rest.length === 0) break;
    add(weighted(rest, function (c) { return c.kind === 'new' && missing.indexOf(c.tile) >= 0; }));
  }
  for (k = out.length - 1; k > 0; k--) {
    i = Math.floor(rng() * (k + 1));
    tmp = out[k];
    out[k] = out[i];
    out[i] = tmp;
  }
  return out;
};

LF.rewardChoices = function (run, rng) {
  var cur = LF.currentStop(run);
  var out;
  if (cur !== null && cur.type === 'elite') {
    out = LF.relicChoices(run, rng, 3);
    if (out.length > 0) return out;
  }
  return LF.cardChoices(run, rng);
};

LF.applyReward = function (run, id) {
  var found = LF.CARDS.filter(function (r) { return r.id === id; })[0];
  var relic = found ? null : LF.RELICS.filter(function (r) { return r.id === id; })[0];
  if (!found && !relic) throw new Error('unknown reward ' + id);
  if (relic) {
    if (run.relics.indexOf(id) >= 0) throw new Error('relic ' + id + ' already held');
    relic.apply(run);
    run.relics.push(id);
  } else {
    if (!found.can(run)) throw new Error('card ' + id + ' is not possible now');
    found.apply(run);
    run.taken.push(id);
  }
  run.battle += 1;
  return found || relic;
};

LF.drillKinds = function (run) {
  return ['sword', 'bow', 'dragon', 'shield', 'spear'].filter(function (k) { return run.weights[k] > 1; });
};

LF.drillChoices = function (run, rng) {
  var pool = LF.drillKinds(run), out = [], i;
  if (pool.length <= 3) return pool;
  while (out.length < 3) {
    i = Math.floor(rng() * pool.length);
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
};

LF.applyCamp = function (run, choice, kind) {
  var cur = LF.currentStop(run);
  if (!cur || cur.type !== 'camp') throw new Error('not at a camp');
  if (choice === 'mend') {
    run.lives = Math.max(run.lives, Math.min(run.maxLives, run.lives + LF.MAP.campMend));
  } else if (choice === 'drill') {
    if (LF.drillKinds(run).indexOf(kind) < 0) throw new Error('cannot drill ' + kind);
    run.weights[kind] -= 1;
  } else {
    throw new Error('unknown camp choice ' + choice);
  }
  run.camps.push(choice === 'drill' ? 'drill:' + kind : 'mend');
  run.battle += 1;
};

if (typeof module !== 'undefined') module.exports = LF;
