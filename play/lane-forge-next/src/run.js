var LF = (typeof LF !== 'undefined' && LF) || (typeof globalThis !== 'undefined' && globalThis.LF) || {};
if (typeof globalThis !== 'undefined') globalThis.LF = LF;

LF.newRun = function (seed) {
  var d = LF.RUN_DEFAULTS;
  return {
    seed: seed, battle: 0, step: 0, pos: null, trail: [], map: LF.newMap(seed), yard: d.yard.slice(), curse: d.curse, campBonus: d.campBonus,
    weights: Object.assign({}, d.weights),
    swordPower: d.swordPower, bowPower: d.bowPower, spearPower: d.spearPower, chargeBonus: d.chargeBonus, squadBonus: d.squadBonus,
    squares: d.squares, melee: d.melee, ranged: d.ranged,
    crossguard: d.crossguard, shieldWall: d.shieldWall, pike: d.pike, stampede: d.stampede,
    volley: d.volley, phalanx: d.phalanx, horde: d.horde, startRelic: null, gateBonus: d.gateBonus, bruteDelay: d.bruteDelay,
    firstHalf: d.firstHalf, turnsCut: d.turnsCut, growthBonus: d.growthBonus,
    bulwark: d.bulwark, lancers: d.lancers, quiver: d.quiver, warband: d.warband,
    mason: d.mason, banner: d.banner, legend: d.legend, battlements: d.battlements,
    taken: [], relics: [], camps: [], skips: 0, over: false, won: false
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
  cfg.bowPower = run.bowPower + (LF.RANGED[run.ranged].power || 0);
  cfg.spearPower = run.spearPower;
  cfg.crossguard = run.crossguard;
  cfg.shieldWall = run.shieldWall;
  cfg.squareKinds = run.shieldWall ? ['shield'] : [];
  cfg.baseMelee = !!LF.MELEE[run.melee].base;
  cfg.baseRanged = !!LF.RANGED[run.ranged].base;
  cfg.sharpStakes = run.melee === 'stakes' || run.melee === 'palisade';
  cfg.palisade = run.melee === 'palisade';
  cfg.stoneWall = run.ranged === 'wall' || run.ranged === 'bricks';
  cfg.bricks = run.ranged === 'bricks';
  cfg.advanced = cfg.palisade || cfg.bricks;
  cfg.mason = run.mason && cfg.advanced;
  cfg.battlements = run.battlements && cfg.advanced;
  cfg.squareKinds = cfg.squareKinds || [];
  if (cfg.mason) {
    if (cfg.baseMelee) cfg.squareKinds.push('sword');
    if (cfg.baseRanged) cfg.squareKinds.push('bow');
  }
  if (cfg.squareKinds.length === 0) cfg.squareKinds = null;
  cfg.raidBonus = LF.POWER.raidBonus;
  cfg.curse = run.curse;
  cfg.yard = run.yard.slice();
  cfg.echo = true;
  cfg.calmFill = LF.CALM_FILL[LF.weakHeld(run).length] || 0;
  cfg.preview = !!run.preview;
  cfg.mastery = LF.masteryOf(run);
  cfg.bulwark = run.bulwark;
  cfg.lancers = run.lancers;
  cfg.quiver = run.quiver;
  cfg.warband = run.warband;
  cfg.banner = run.banner;
  cfg.legend = run.legend;
  cfg.trample = LF.POWER.trample;
  cfg.shieldSoak = LF.POWER.shieldSoak;
  cfg.combos = true;
  cfg.holdLine = true;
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
  // The spawn slots were built from the stop's numbers before the relic: Muddy road moves the giant (and demon) slots too.
  if (cfg.slots && run.bruteDelay) cfg.slots = cfg.slots.map(function (sl) { return sl.kind === 'brute' || sl.kind === 'demon' ? Object.assign({}, sl, { from: sl.from + run.bruteDelay }) : sl; });
  cfg.enemyGrowth += run.growthBonus;
  if (cfg.type === 'survive') cfg.turns = Math.max(4, cfg.turns - run.turnsCut);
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
  run.yard = state.heights.slice();
  if (LF.currentStop(run).type === 'elite' && LF.currentStop(run).curse) run.curse = Math.min(LF.CURSE_CAP, run.curse + LF.currentStop(run).curse);
  if (LF.currentStop(run).type === 'boss') {
    run.over = true;
    run.won = true;
    return 'won';
  }
  return 'reward';
};

// A relic is offered only when it does something for the run as it stands (relic.req: kinds held now,
// a melee or ranged weapon form, or an advanced base form; an empty req is a general relic).
LF.relicEligible = function (run, relic) {
  var req = relic.req || {};
  if ((req.kinds || []).some(function (k) { return !(run.weights[k] > 0); })) return false;
  if (req.melee === 'weapon' && LF.MELEE[run.melee].base) return false;
  if (req.ranged === 'weapon' && LF.RANGED[run.ranged].base) return false;
  if (req.advanced && !(run.melee === 'palisade' || run.ranged === 'bricks')) return false;
  return true;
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

var START_KIT = ['person', 'sword', 'bow', 'weeds', 'scrap', 'mud'];

LF.relicWeight = function (run, relic) {
  var w = 1;
  LF.relicKinds(relic).forEach(function (k) {
    if (run.weights[k] > 0 && START_KIT.indexOf(k) < 0) w += 2;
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
  var pool = LF.RELICS.filter(function (r) { return run.relics.indexOf(r.id) < 0 && LF.relicEligible(run, r); });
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
  var pool = LF.RELICS.filter(function (r) { return run.relics.indexOf(r.id) < 0 && LF.relicEligible(run, r); });
  var held = pool.filter(function (r) { return LF.relicNamesHeld(run, r); });
  var out = [], x;
  while (out.length < 2 && held.length > 0) {
    x = takeWeighted(held, run, rng);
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

// The build family the run leans to: most relics held, then a core kind beyond the start kit.
LF.leadBuild = function (run) {
  var best = null, bestScore = 0;
  Object.keys(LF.FAMILIES).forEach(function (f) {
    var score = 3 * LF.FAMILIES[f].filter(function (id) { return run.relics.indexOf(id) >= 0; }).length +
      (f !== 'horde' && LF.FAMILY_CORE[f](run) ? 1 : 0);
    if (score > bestScore) { best = f; bestScore = score; }
  });
  return best;
};

// Weakness ids pressed on this run: the boss's, plus those of the stops on offer next.
LF.pressedWeaknesses = function (run) {
  var out = [], boss = run.map.steps[LF.MAP.steps - 1][0];
  function add(list) { list.forEach(function (w) { if (out.indexOf(w) < 0) out.push(w); }); }
  add(LF.bossOf(boss.boss).presses);
  LF.nextStops(run).forEach(function (s) { add(s.pressure || []); });
  return out;
};

// Does the run hold an answer card or relic for the weakness this enemy kind presses?
LF.answeredKind = function (run, kind) {
  return Object.keys(LF.WEAKNESS).some(function (b) { return LF.WEAKNESS[b].id === LF.THREAT_WEAKNESS[kind] && LF.patched(run, b); });
};

LF.patchIds = function (build) { return LF.WEAKNESS[build].patches; };

// Has the run a patch for this build's weakness?
LF.patched = function (run, build) {
  return LF.WEAKNESS[build].patches.some(function (id) { return run.taken.indexOf(id) >= 0 || run.relics.indexOf(id) >= 0; });
};

// A card offer of three, with a role per slot (offer.roles): 'lean' leans to what the run holds,
// 'answer' is a patch for a weakness this seed presses, 'wild' is an off-build tile or fork.
LF.cardChoices = function (run, rng) {
  var pool = LF.CARDS.filter(function (c) { return !c.clear && c.can(run); });
  var named = LF.namedKinds(run), held = LF.slotKinds(run), weak = LF.weakHeld(run).filter(function (k) { return LF.CARDS.some(function (c) { return c.id === 'clear_' + k && c.can(run); }); });
  var out = [], roles = [], i, k, tmp, cand, lead = LF.leadBuild(run), pressed = LF.pressedWeaknesses(run), ids = [], second;
  function weighted(list, liked) {
    var bag = [];
    list.forEach(function (c) { for (k = 0; k < (liked(c) ? 3 : 1); k++) bag.push(c); });
    return bag[Math.floor(rng() * bag.length)];
  }
  function add(c, role) {
    out.push(c);
    roles.push(role);
    pool.splice(pool.indexOf(c), 1);
  }
  function free(list) { return list.filter(function (c) { return !LF.cardsConflict(c, out); }); }
  if (lead && pressed.indexOf(LF.WEAKNESS[lead].id) >= 0) ids = LF.WEAKNESS[lead].patches;
  else Object.keys(LF.WEAKNESS).forEach(function (b) { if (pressed.indexOf(LF.WEAKNESS[b].id) >= 0) ids = ids.concat(LF.WEAKNESS[b].patches); });
  cand = free(pool.filter(function (c) { return ids.indexOf(c.id) >= 0; }));
  if (cand.length > 0) add(weighted(cand, function (c) { return c.kind === 'new' || c.kind === 'fork'; }), 'answer');
  cand = free(pool.filter(function (c) { return c.kind === 'new' && LF.missingNamed(run).indexOf(c.tile) >= 0; }));
  if (cand.length === 0) cand = free(pool.filter(function (c) { return (c.kind === 'more' || c.kind === 'fork') && (held.indexOf(c.tile) >= 0 || named.indexOf(c.tile) >= 0); }));
  if (cand.length === 0) cand = free(pool.filter(function (c) { return c.kind === 'more' || c.kind === 'fork'; }));
  if (cand.length > 0) add(weighted(cand, function (c) { return named.indexOf(c.tile) >= 0; }), 'lean');
  cand = free(pool.filter(function (c) { return (c.kind === 'new' || c.kind === 'fork') && held.indexOf(c.tile) < 0 && named.indexOf(c.tile) < 0; }));
  if (cand.length > 0) add(weighted(cand, function (c) { return c.kind === 'new' && LF.missingNamed(run).indexOf(c.tile) >= 0; }), 'wild');
  while (out.length < 3) {
    cand = free(pool);
    if (cand.length === 0) break;
    add(weighted(cand, function () { return false; }), 'free');
  }
  if (out.length > 0 && !out.some(function (c) { return c.kind === 'new' || c.kind === 'fork'; })) {
    cand = pool.filter(function (c) { return (c.kind === 'new' || c.kind === 'fork') && out.every(function (o, n) { return roles[n] === 'lean' || !(o.tile === c.tile && !(o.kind === 'fork' && c.kind === 'fork')); }); });
    if (cand.some(function (c) { return c.kind === 'fork'; })) cand = cand.filter(function (c) { return c.kind === 'fork'; });
    if (cand.length > 0) {
      i = roles.indexOf('free') >= 0 ? roles.lastIndexOf('free') : (roles.indexOf('lean') >= 0 ? roles.indexOf('lean') : out.length - 1);
      out[i] = weighted(cand, function () { return false; });
    }
  }
  second = (run.melee === 'stakes' ? 'fork_palisade' : null) || (run.ranged === 'wall' ? 'fork_bricks' : null);
  if (run.melee === 'stakes' && run.ranged === 'wall') second = rng() < 0.5 ? 'fork_palisade' : 'fork_bricks';
  if (second && rng() < 0.5 && !out.some(function (o) { return o.id === second; })) {
    cand = pool.filter(function (c) { return c.id === second; });
    if (cand.length > 0 && !LF.cardsConflict(cand[0], out.filter(function (o, n) { return roles[n] === 'answer'; }))) {
      i = roles.indexOf('free') >= 0 ? roles.lastIndexOf('free') : (roles.indexOf('wild') >= 0 ? roles.indexOf('wild') : roles.indexOf('lean'));
      if (i >= 0) { out[i] = cand[0]; roles[i] = 'lean'; }
    }
  }
  // While a weak starter is held, one slot clears the first of them: a free slot, else the lean slot, keeping a fork or new tile card if there is one.
  if (weak.length > 0) {
    tmp = LF.CARDS.filter(function (c) { return c.id === 'clear_' + weak[0]; })[0];
    if (out.length < 3) { out.push(tmp); roles.push('clear'); } else {
      i = -1;
      ['free', 'lean', 'answer', 'wild'].forEach(function (role) {
        out.forEach(function (o, n) { if (i < 0 && roles[n] === role && o.kind !== 'new' && o.kind !== 'fork') i = n; });
      });
      ['wild', 'free', 'answer', 'lean'].forEach(function (role) { if (i < 0) i = roles.indexOf(role); });
      if (i < 0) i = out.length - 1;
      out[i] = tmp;
      roles[i] = 'clear';
    }
  }
  for (k = out.length - 1; k > 0; k--) {
    i = Math.floor(rng() * (k + 1));
    tmp = out[k]; out[k] = out[i]; out[i] = tmp;
    tmp = roles[k]; roles[k] = roles[i]; roles[i] = tmp;
  }
  out.roles = roles;
  return out;
};

// Skip a card offer for a small consolation: restore 1 yard space, else 2 soldier weight when the yard is whole.
LF.canSkip = function (run) {
  var cur = LF.currentStop(run);
  if (!cur || run.over || cur.type === 'camp' || cur.type === 'boss') return false;
  if (cur.type === 'elite' && LF.relicChoices(run, LF.makeRng(1), 1).length > 0) return false;
  return true;
};

LF.skipReward = function (run) {
  if (!LF.canSkip(run)) throw new Error('this reward cannot be skipped');
  var out = { yard: 0, soldiers: 0 };
  out.yard = LF.restoreYard(run, 1);
  if (out.yard === 0) {
    run.weights.person += LF.SKIP_SOLDIERS;
    out.soldiers = LF.SKIP_SOLDIERS;
  }
  run.skips += 1;
  run.battle += 1;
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

// replaceKind: for a new tile card on a full board, the kind that leaves (one of LF.replaceChoices; the first if omitted).
LF.applyReward = function (run, id, replaceKind) {
  var found = LF.CARDS.filter(function (r) { return r.id === id; })[0];
  var relic = found ? null : LF.RELICS.filter(function (r) { return r.id === id; })[0];
  if (!found && !relic) throw new Error('unknown reward ' + id);
  if (relic) {
    if (run.relics.indexOf(id) >= 0) throw new Error('relic ' + id + ' already held');
    relic.apply(run);
    run.relics.push(id);
  } else {
    if (!found.can(run)) throw new Error('card ' + id + ' is not possible now');
    if (found.kind === 'new') {
      var out = LF.replaceChoices(run);
      if (out.length > 0) {
        if (replaceKind === undefined) replaceKind = out[0];
        if (out.indexOf(replaceKind) < 0) throw new Error('cannot replace ' + replaceKind);
        run.weights[replaceKind] = 0;
        run.replaced = (run.replaced || []).concat(replaceKind);
      }
    }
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

// Kinds a camp can drop: any held kind but soldiers, while at least three kinds stay on the board.
LF.dropKinds = function (run) {
  var out = run.curse > 0 ? ['rubble'] : [];
  if (LF.heldKinds(run).length <= 3) return out;
  return out.concat(LF.heldKinds(run).filter(function (k) { return k !== 'person'; }));
};

LF.campChoices = function (run) {
  var out = ['mend'];
  if (LF.drillKinds(run).length > 0) out.push('drill');
  if (LF.dropKinds(run).length > 0) out.push('drop');
  return out;
};

LF.applyCamp = function (run, choice, kind) {
  var cur = LF.currentStop(run);
  if (!cur || cur.type !== 'camp') throw new Error('not at a camp');
  if (choice === 'mend') {
    LF.restoreYard(run, LF.MAP.campMend + run.campBonus);
  } else if (choice === 'drill') {
    if (LF.drillKinds(run).indexOf(kind) < 0) throw new Error('cannot drill ' + kind);
    run.weights[kind] -= 1;
  } else if (choice === 'drop') {
    if (LF.dropKinds(run).indexOf(kind) < 0) throw new Error('cannot drop ' + kind);
    if (kind === 'rubble') run.curse = 0;
    else {
      run.weights.person += Math.min(run.weights[kind], LF.DROP_SOLDIERS);
      run.weights[kind] = 0;
    }
  } else {
    throw new Error('unknown camp choice ' + choice);
  }
  run.camps.push(choice === 'drill' || choice === 'drop' ? choice + ':' + kind : 'mend');
  run.battle += 1;
};

if (typeof module !== 'undefined') module.exports = LF;
