var LF = (typeof LF !== 'undefined' && LF) || (typeof globalThis !== 'undefined' && globalThis.LF) || {};
if (typeof globalThis !== 'undefined') globalThis.LF = LF;

LF.TILES = [
  { id: 'person', label: 'Soldier', tint: '#bfe3b0', colour: '#2e9e5b', sprite: 'person', weight: 4 },
  { id: 'sword', label: 'Sword', tint: '#b7cde6', colour: '#3f6fb0', sprite: 'sword', weight: 2 },
  { id: 'bow', label: 'Bow', tint: '#e6cf9c', colour: '#a8691e', sprite: 'bow', weight: 2 },
  { id: 'dragon', label: 'Horse', tint: '#cbb7e6', colour: '#7a4fc0', sprite: 'dragon', weight: 2 },
  { id: 'shield', label: 'Shield', tint: '#cdd0d6', colour: '#4b5563', sprite: 'shield', weight: 0 },
  { id: 'spear', label: 'Spear', tint: '#efb6d4', colour: '#b0306f', sprite: 'spear', weight: 0 },
  { id: 'rubble', label: 'Rubble', tint: '#d9d2c6', colour: '#7b6f5f', sprite: 'rubble', weight: 0 },
  { id: 'hero', label: 'Hero', tint: '#f3dc8c', colour: '#b8860b', sprite: 'hero', weight: 0 }
];

LF.ALL_KINDS = LF.TILES.map(function (t) { return t.id; });
LF.KINDS = LF.TILES.filter(function (t) { return t.weight > 0; }).map(function (t) { return t.id; });

// Every enemy kind belongs to one faction. A new kind or faction is a new row here, a row in LF.COUNTERS and a slot rule in LF.factionSlots.
// bone: slow, numerous, armoured attrition. imp: fast and evasive. The rubble thrower is a bone trait (`throws`), carried by bone kinds.
LF.ENEMIES = {
  grunt: { label: 'Skeleton', faction: 'bone', strengthMult: 1, slow: false },
  brute: { label: 'Bone giant', faction: 'bone', strengthMult: 3, slow: true },
  archer: { label: 'Skeleton archer', faction: 'bone', strengthMult: 1, slow: false },
  shieldgob: { label: 'Shield-bearer', faction: 'bone', strengthMult: 1, slow: false },
  imp: { label: 'Imp', faction: 'imp', strengthMult: 0.5, slow: false },
  runner: { label: 'Hound', faction: 'imp', strengthMult: 0.5, slow: false, fast: true },
  flyer: { label: 'Flyer', faction: 'imp', strengthMult: 0.7, slow: false, flies: true },
  demon: { label: 'Big demon', faction: 'imp', strengthMult: 2.5, slow: false }
};

LF.FACTIONS = {
  bone: { label: 'Bone', kinds: ['grunt', 'archer', 'shieldgob', 'brute'], text: 'Slow, numerous and armoured.' },
  imp: { label: 'Imps', kinds: ['imp', 'runner', 'flyer', 'demon'], text: 'Fast and evasive.' }
};

// The answer to each kind, and what the wrong tools do. One table the engine reads.
//  spearFirst: multiplier on spear first strikes. meleeBreak: multiplier on a sword or club holder's strike.
//  rangedMult: multiplier on volleys (arrows, sling). melee: false means squads and charges cannot touch it in the lane (a flyer).
//  passThrough: without spears in the squad it runs through the first squad it meets (hitting it for passHit of its strength).
//  volleyShieldDiv: a squad with a shield takes this fraction of a volley. chargeMult: multiplier on a charge. heroMult: multiplier on a hero's strike.
LF.COUNTERS = {
  grunt: { answer: 'anything' },
  imp: { answer: 'anything' },
  runner: { answer: 'spear', spearFirst: 4, passThrough: true, passHit: 3 },
  flyer: { answer: 'ranged', rangedMult: 3, melee: false },
  shieldgob: { answer: 'sword', meleeBreak: 3, unarmedIgnore: 12, rangedDiv: 2, chargeDiv: 3 },
  archer: { answer: 'shield', volleyShieldDiv: 4, chargeMult: 2 },
  brute: { answer: 'hero', spearFirst: 2, heroMult: 2 },
  demon: { answer: 'hero', spearFirst: 2, heroMult: 2 }
};

LF.counter = function (kind, key, dflt) {
  var c = LF.COUNTERS[kind];
  return c && c[key] !== undefined ? c[key] : dflt;
};

LF.POWER = {
  crossguard: 6, shieldWall: 6, pike: 6, volley: 5,
  phalanx: 4, phalanxPer: 2, bulwark: 4, warband: 3, quiver: 2, trample: 2, bannerBonus: 3,
  stakeCap: 6, rockCap: 6, formCap: 9, masonCap: 3, mason: 3, retort: 4, thrust: 2,
  answerCut: 0.55, answerUp: 1.4, stakeDiv: 5, startKillCap: 1, sharpKill: 2, palisadeKill: 3, stoneHold: 2, brickHold: 3, advCap: 12, raidBonus: 2, raidGrace: 1, rubbleCap: 6, throwEvery: 3,
  mWallSoak: 3, mWallSpear: 5, mHordeStrike: 3, mHordeBonus: 2, mSquad: 8, mCavDmg: 8, mCavPass: 4, mBow: 1.5, mFortKill: 2, mFortHold: 1, mFortCap: 3, mHero: 2, mHeroHp: 8,
  heroHp: 10, heroHeal: 3, heroCap: 16, heroStrike: 5, legendHp: 6, legendStrike: 8, heroArrive: 14,
  echoDiv: 3
};

LF.POWER.shieldCharge = LF.COUNTERS.shieldgob.chargeDiv;
LF.POWER.shieldVolley = LF.COUNTERS.shieldgob.rangedDiv;
LF.POWER.shieldgobIgnore = LF.COUNTERS.shieldgob.unarmedIgnore;

LF.DEFAULT_CONFIG = {
  type: 'gate', gateHp: 20, turns: 15, yard: [6, 6, 6, 6, 6, 6], curse: 0, throw: null, raidBonus: 0,
  weights: {},
  melee: 'stick', ranged: 'rock', baseMelee: false, baseRanged: false, sharpStakes: false, stoneWall: false,
  swordPower: 2, bowPower: 1, spearPower: 1, chargeBonus: 0, squadBonus: 0, gateBonus: 0, firstHalf: false, trample: 0,
  enemyBase: 3, enemyGrowth: 6, spawnEvery: 2, bruteEvery: 4, bruteFrom: 6, archerEvery: 3, archerFrom: 99,
  shieldFrom: 99, shieldEvery: 5, runnerFrom: 99, runnerEvery: 5
};
LF.TILES.forEach(function (t) { if (t.weight > 0) LF.DEFAULT_CONFIG.weights[t.id] = t.weight; });

LF.MELEE = {
  stick: { label: 'Stick', power: 2, base: true, text: 'Each stick tile matched plants a stake on its lane\'s base.' },
  stakes: { label: 'Sharpened stakes', power: 2, base: true, text: 'Stakes plant as sticks do and each kills twice as much.' },
  palisade: { label: 'Spiked palisade', power: 2, base: true, text: 'Stakes kill three times as much and up to 12 stand.' },
  club: { label: 'Club', power: 2, text: 'A weapon: hits for 2; a surviving enemy is knocked back and loses its next move.' },
  sword: { label: 'Sword', power: 4, text: 'A holder hits for 4.' }
};

LF.RANGED = {
  rock: { label: 'Rock', base: true, text: 'Each rock tile matched piles a rock on its lane\'s base.' },
  wall: { label: 'Stone wall', base: true, text: 'Rocks pile as before and each holds a group two turns.' },
  bricks: { label: 'Quarried bricks', base: true, text: 'Rocks hold a group three turns and up to 12 stand.' },
  sling: { label: 'Sling', text: 'A weapon: hits an enemy 2 cells ahead; the lanes beside take half.' },
  bow: { label: 'Bow', power: 1, text: 'Shoots at 2 or 3 cells, nearest first, for 1 more per holder.' }
};

LF.MAP = {
  steps: 12,
  stopsMin: 2, stopsMax: 3, threeChance: 0.25,
  eliteFrom: 4, campFrom: 3,
  eliteChance: 1, campChance: 0.35, diagChance: 0,
  depth: [
    { enemyBase: 2, enemyGrowth: 8, spawnEvery: 2, bruteFrom: 99, bruteEvery: 4, gateHp: 35, turns: 10 },
    { enemyBase: 4, enemyGrowth: 8, spawnEvery: 2, bruteFrom: 99, bruteEvery: 4, gateHp: 40, turns: 12 },
    { enemyBase: 7, enemyGrowth: 7, spawnEvery: 2, bruteFrom: 10, bruteEvery: 4, gateHp: 44, turns: 12 },
    { enemyBase: 9, enemyGrowth: 7, spawnEvery: 2, bruteFrom: 8, bruteEvery: 4, archerFrom: 99, archerEvery: 4, runnerFrom: 6, runnerEvery: 4, gateHp: 71, turns: 14 },
    { enemyBase: 10, enemyGrowth: 6, spawnEvery: 1, bruteFrom: 6, bruteEvery: 3, archerFrom: 6, archerEvery: 4, runnerFrom: 5, runnerEvery: 4, shieldFrom: 7, shieldEvery: 3, gateHp: 80, turns: 16 },
    { enemyBase: 12, enemyGrowth: 6, spawnEvery: 1, bruteFrom: 5, bruteEvery: 3, archerFrom: 5, archerEvery: 4, runnerFrom: 5, runnerEvery: 4, shieldFrom: 6, shieldEvery: 3, gateHp: 93, turns: 16 },
    { enemyBase: 14, enemyGrowth: 6, spawnEvery: 1, bruteFrom: 4, bruteEvery: 4, archerFrom: 5, archerEvery: 3, runnerFrom: 4, runnerEvery: 4, shieldFrom: 5, shieldEvery: 3, gateHp: 109, turns: 18 },
    { enemyBase: 16, enemyGrowth: 6, spawnEvery: 1, bruteFrom: 4, bruteEvery: 4, archerFrom: 4, archerEvery: 3, runnerFrom: 4, runnerEvery: 4, shieldFrom: 5, shieldEvery: 3, gateHp: 111, turns: 18 },
    { enemyBase: 19, enemyGrowth: 5, spawnEvery: 1, bruteFrom: 3, bruteEvery: 3, archerFrom: 4, archerEvery: 2, runnerFrom: 3, runnerEvery: 4, shieldFrom: 4, shieldEvery: 3, gateHp: 118, turns: 20 },
    { enemyBase: 20, enemyGrowth: 5, spawnEvery: 1, bruteFrom: 3, bruteEvery: 3, archerFrom: 3, archerEvery: 2, runnerFrom: 3, runnerEvery: 4, shieldFrom: 4, shieldEvery: 3, gateHp: 128, turns: 20 },
    { enemyBase: 21, enemyGrowth: 5, spawnEvery: 1, bruteFrom: 3, bruteEvery: 3, archerFrom: 3, archerEvery: 2, runnerFrom: 3, runnerEvery: 4, shieldFrom: 3, shieldEvery: 3, gateHp: 132, turns: 20 }
  ],
  elite: { enemyBase: 1, bruteSooner: 1, archerSooner: 1, archerFirst: 7, archerFirstEvery: 4, gateMult: 1.2, turns: 2 },
  boss: { type: 'gate', gateHp: 180, enemyBase: 24, enemyGrowth: 4, spawnEvery: 1, bruteFrom: 2, bruteEvery: 2, archerFrom: 3, archerEvery: 3 },
  campMend: 2, throwElite: 0.5
};

// Slot rules for a faction: the priority order in which a spawn slot becomes a kind. `by` is 'count' (every
// telegraph) or 'free' (every non-brute, non-archer plain slot). Built from the depth row's from/every numbers.
LF.factionSlots = function (faction, cfg) {
  var slots = [];
  function add(kind, from, every, by) { if (from < 99) slots.push({ kind: kind, from: from, every: every, by: by }); }
  if (faction === 'imp') {
    add('demon', cfg.bruteFrom, cfg.bruteEvery, 'count');
    add('flyer', cfg.archerFrom, cfg.archerEvery, 'count');
    add('runner', Math.min(cfg.runnerFrom, cfg.shieldFrom), 3, 'free');
    return { slots: slots, defaultKind: 'imp', double: true };
  }
  add('brute', cfg.bruteFrom, cfg.bruteEvery, 'count');
  if (faction === 'mixed') add('flyer', cfg.archerFrom + 1, 5, 'count');
  add('archer', cfg.archerFrom, cfg.archerEvery, 'count');
  add('shieldgob', cfg.shieldFrom, cfg.shieldEvery, 'free');
  if (faction === 'mixed') {
    add('runner', cfg.runnerFrom, cfg.runnerEvery, 'free');
  }
  return { slots: slots, defaultKind: 'grunt', double: false };
};

LF.stopBattle = function (stop) {
  var m = LF.MAP, row, cfg, e, fs;
  if (stop.type === 'boss') {
    cfg = Object.assign({}, LF.bossOf(stop.boss).battle);
    cfg.faction = LF.bossOf(stop.boss).faction;
    fs = LF.factionSlots(cfg.faction, LF.mergeConfig(cfg));
    cfg.slots = fs.slots;
    cfg.defaultKind = fs.defaultKind;
    return cfg;
  }
  row = m.depth[stop.step - 1];
  cfg = {
    type: stop.battle, enemyBase: row.enemyBase, enemyGrowth: row.enemyGrowth, spawnEvery: row.spawnEvery,
    bruteFrom: row.bruteFrom, bruteEvery: row.bruteEvery,
    archerFrom: row.archerFrom === undefined ? 99 : row.archerFrom, archerEvery: row.archerEvery || 3,
    shieldFrom: row.shieldFrom === undefined ? 99 : row.shieldFrom, shieldEvery: row.shieldEvery || 5,
    runnerFrom: row.runnerFrom === undefined ? 99 : row.runnerFrom, runnerEvery: row.runnerEvery || 5
  };
  if (stop.throw) cfg.throw = Object.assign({}, stop.throw);
  if (stop.battle === 'gate') cfg.gateHp = row.gateHp;
  else cfg.turns = row.turns;
  if (stop.type === 'elite') {
    e = m.elite;
    cfg.enemyBase += e.enemyBase;
    cfg.bruteFrom = Math.max(2, cfg.bruteFrom - e.bruteSooner);
    if (cfg.archerFrom >= 99) {
      cfg.archerFrom = e.archerFirst;
      cfg.archerEvery = e.archerFirstEvery;
    } else cfg.archerFrom = Math.max(2, cfg.archerFrom - e.archerSooner);
    if (cfg.shieldFrom < 99) cfg.shieldFrom = Math.max(2, cfg.shieldFrom - 1);
    if (cfg.runnerFrom < 99) cfg.runnerFrom = Math.max(2, cfg.runnerFrom - 1);
    if (stop.battle === 'gate') cfg.gateHp = Math.round(cfg.gateHp * e.gateMult);
    else cfg.turns += e.turns;
  }
  cfg.faction = stop.faction || 'bone';
  fs = LF.factionSlots(cfg.faction, cfg);
  cfg.slots = fs.slots;
  cfg.defaultKind = fs.defaultKind;
  if (fs.double) cfg.double = true;
  return cfg;
};

LF.BOSSES = [
  { id: 'ironhide', name: 'Iron Hide', faction: 'bone', text: 'Bone: ranged volleys do a sixth of their damage, and shield-bearers come in packs.',
    presses: ['shieldgob', 'brute'],
    battle: Object.assign({}, LF.MAP.boss, { rangedDiv: 6, throw: { from: 3, every: 3, count: 2 }, enemyBase: 28, archerFrom: 99, bruteFrom: 3, bruteEvery: 4, shieldFrom: 2, shieldEvery: 2 }) },
  { id: 'swarm', name: 'The Swarm', faction: 'imp', text: 'Imps: hounds and flyers, two a turn. Spears and ranged tiles answer them.',
    presses: ['runner', 'flyer', 'imp'],
    battle: { type: 'gate', double: true, gateHp: 153, enemyBase: 24, enemyGrowth: 3, spawnEvery: 1, bruteFrom: 99, bruteEvery: 4, archerFrom: 3, archerEvery: 3, runnerFrom: 3, runnerEvery: 2, shieldFrom: 99, throw: { from: 3, every: 2, count: 1 } } },
  { id: 'tower', name: 'The Tower', faction: 'bone', text: 'A gate twice as strong, a turn limit, and skeleton archers on the wall.',
    presses: ['archer', 'brute'],
    battle: Object.assign({}, LF.MAP.boss, { gateHp: Math.round(LF.MAP.boss.gateHp * 1.9), turnLimit: 26, throw: { from: 4, every: 4, count: 3 }, bruteFrom: 4, bruteEvery: 4, archerFrom: 2, archerEvery: 2, enemyBase: 28 }) }
];

// Each build has one named weakness. A boss or enemy mix presses some weaknesses; a completed build
// that holds one of the weakness's patches (a card or relic taken in a normal offer) takes the pressure well.
LF.WEAKNESS = {
  wall: { id: 'flyer', title: 'Flyers', text: 'Shields and spears cannot touch a flyer: it needs ranged tiles or a hero.', patches: ['fork_sling', 'fork_bow', 'new_hero'] },
  horde: { id: 'archer', title: 'Open ranks', text: 'Skeleton archers shoot unshielded masses to pieces.', patches: ['new_shield', 'bulwark', 'shieldwall'] },
  cavalry: { id: 'shieldgob', title: 'Shield-bearers', text: 'Shield-bearers take a third of a charge: they need swords.', patches: ['fork_club', 'fork_sword', 'new_hero'] },
  skirmish: { id: 'runner', title: 'Hounds', text: 'Hounds run past volleys and through squads without spears.', patches: ['new_spear', 'phalanx', 'pike'] },
  fort: { id: 'brute', title: 'Giants', text: 'A bone giant or demon soaks up stakes and rocks: it needs the hero or massed spears.', patches: ['new_hero', 'new_spear', 'pike'] },
  champion: { id: 'imp', title: 'Imp swarms', text: 'One hero holds one lane; a swarm of imps goes round.', patches: ['new_dragon', 'fork_sling', 'stampede'] }
};

// Which enemy kind in a stop's mix presses which weakness (the weakness id is the kind's id).
LF.THREAT_WEAKNESS = { archer: 'archer', shieldgob: 'shieldgob', runner: 'runner', brute: 'brute', demon: 'brute', flyer: 'flyer', imp: 'imp' };

LF.bossOf = function (id) {
  return LF.BOSSES.filter(function (b) { return b.id === id; })[0] || LF.BOSSES[0];
};

// How many enemies of each kind a battle config spawns over a number of turns. Uses the same slot rule as the
// battle itself (LF.slotKind), so the threat shown on the map is what the battle will really spawn.
LF.threatCounts = function (cfg, horizon) {
  var out = { grunt: 0, brute: 0, archer: 0, shieldgob: 0, runner: 0, imp: 0, flyer: 0, demon: 0, thrower: 0 }, count = 0, free = 0, T, kind, rep;
  for (T = 1; T <= horizon; T++) {
    if (!(cfg.spawnEvery === 1 || T % cfg.spawnEvery === 1)) continue;
    for (rep = 0; rep < (cfg.double ? 2 : 1); rep++) {
      count += 1;
      kind = LF.slotKind(cfg, T, count, free + 1);
      if (LF.isFreeKind(cfg, kind)) free += 1;
      out[kind] += 1;
      if (cfg.throw && LF.ENEMIES[kind].faction === 'bone' && T >= cfg.throw.from && count % cfg.throw.every === 0) out.thrower += 1;
    }
  }
  return out;
};

LF.threatHorizon = function (stop) {
  var m = LF.MAP;
  if (stop.type === 'boss') return 20;
  return m.depth[stop.step - 1].turns + (stop.type === 'elite' ? m.elite.turns : 0);
};

LF.threatLevel = function (n) { return n === 0 ? 0 : (n <= 2 ? 1 : (n <= 5 ? 2 : 3)); };

// stop.threat: 0 (none) to 3 (many) for each enemy kind that presses a weakness.
LF.stopThreat = function (stop) {
  var cfg = LF.mergeConfig(LF.stopBattle(stop)), n = LF.threatCounts(cfg, LF.threatHorizon(stop));
  return { archer: LF.threatLevel(n.archer), shieldgob: LF.threatLevel(n.shieldgob), runner: LF.threatLevel(n.runner), brute: LF.threatLevel(n.brute), demon: LF.threatLevel(n.demon), flyer: LF.threatLevel(n.flyer), imp: LF.threatLevel(n.imp), rubble: LF.threatLevel(n.thrower) };
};

// stop.pressure: the weakness ids this stop's enemy mix presses (a boss uses its own list).
LF.stopPressure = function (stop) {
  var out = [], t;
  if (stop.type === 'camp') return out;
  if (stop.type === 'boss') return LF.bossOf(stop.boss).presses.slice();
  t = stop.threat || LF.stopThreat(stop);
  Object.keys(LF.THREAT_WEAKNESS).forEach(function (k) {
    if (t[k] >= 2 && out.indexOf(LF.THREAT_WEAKNESS[k]) < 0) out.push(LF.THREAT_WEAKNESS[k]);
  });
  return out;
};

LF.REWARD_OF = { gate: 'card', survive: 'card', elite: 'relic', camp: 'camp', boss: 'win' };

LF.TILE_FLOOR = { person: 3 };
LF.NEW_TILE_SOLDIERS = 10;
LF.SKIP_SOLDIERS = 2;
LF.DROP_SOLDIERS = 2;
LF.MAX_KINDS = 5;

LF.heldKinds = function (run) {
  return LF.ALL_KINDS.filter(function (k) { return run.weights[k] > 0; });
};

LF.slotKinds = function (run) {
  return LF.heldKinds(run).filter(function (k) { return k !== 'rubble'; });
};

LF.tileLabel = function (k) {
  return LF.TILES.filter(function (t) { return t.id === k; })[0].label;
};

LF.forkCard = function (line, form, label, text, from) {
  var tile = line === 'melee' ? 'sword' : 'bow';
  return { id: 'fork_' + form, kind: 'fork', tile: tile, title: label, text: text,
    can: function (run) { return run[line] === from; },
    apply: function (run) { run[line] = form; } };
};

LF.newTileCard = function (tile, title, text, weight, soldiers) {
  return { id: 'new_' + tile, kind: 'new', tile: tile, title: title, text: text,
    can: function (run) { return !(run.weights[tile] > 0) && LF.slotKinds(run).length < LF.MAX_KINDS; },
    apply: function (run) { run.weights[tile] = weight || 2; run.weights.person += soldiers === undefined ? LF.NEW_TILE_SOLDIERS : soldiers; } };
};

LF.moreCard = function (id, tile, title, text) {
  return { id: id, kind: 'more', tile: tile, title: title, text: text,
    can: function (run) { return run.weights[tile] > 0; },
    apply: function (run) { run.weights[tile] += 1; } };
};

LF.trimCard = function (tile) {
  var floor = LF.TILE_FLOOR[tile] || 1;
  return { id: 'trim_' + tile, kind: 'trim', tile: tile, title: 'Fewer ' + LF.tileLabel(tile).toLowerCase() + 's',
    text: 'One fewer ' + LF.tileLabel(tile).toLowerCase() + ' tile on the board.',
    can: function (run) { return run.weights[tile] > floor; },
    apply: function (run) { run.weights[tile] -= 1; } };
};

LF.CARDS = [
  LF.forkCard('melee', 'club', 'Club', 'Sticks become a weapon (and stop planting stakes): survivors of a clash are knocked back.', 'stick'),
  LF.forkCard('melee', 'stakes', 'Sharpened stakes', 'Sticks stay base builders: each stake kills twice as much.', 'stick'),
  LF.forkCard('melee', 'palisade', 'Spiked palisade', 'Sharpened stakes grow into a palisade: each stake kills three times as much, up to 12 stand.', 'stakes'),
  LF.forkCard('melee', 'sword', 'Sword', 'Club becomes a sword: a holder hits for 4.', 'club'),
  LF.forkCard('ranged', 'sling', 'Sling', 'Rocks become a weapon (and stop piling): volleys also hit the lanes beside.', 'rock'),
  LF.forkCard('ranged', 'wall', 'Stone wall', 'Rocks stay base builders: each rock holds a group two turns.', 'rock'),
  LF.forkCard('ranged', 'bricks', 'Quarried bricks', 'Stone wall becomes quarried bricks: each rock holds a group three turns, up to 12 stand.', 'wall'),
  LF.forkCard('ranged', 'bow', 'Bow', 'Sling becomes a bow: shoots at 2 or 3 cells.', 'sling'),
  LF.newTileCard('spear', 'Spears', 'Spear tiles join the board: spearmen strike first.'),
  LF.newTileCard('shield', 'Shields', 'Shield tiles join the board: each bearer soaks a hit.'),
  LF.newTileCard('dragon', 'Horses', 'Horse tiles join the board: they charge the lane.', 2, 10),
  LF.newTileCard('hero', 'Hero', 'A few hero tiles join the board: a match calls a hero.', 1, 0),
  LF.moreCard('recruits', 'person', 'More soldiers', 'One more soldier tile on the board.'),
  LF.moreCard('armoury', 'sword', 'More melee', 'One more melee tile on the board.'),
  LF.moreCard('fletchers', 'bow', 'More ranged', 'One more ranged tile on the board.'),
  LF.moreCard('stables', 'dragon', 'More horses', 'One more horse tile on the board.'),
  LF.moreCard('more_shields', 'shield', 'More shields', 'One more shield tile on the board.'),
  LF.moreCard('more_spears', 'spear', 'More spears', 'One more spear tile on the board.')
].concat(['person', 'sword', 'bow', 'dragon', 'shield', 'spear'].map(LF.trimCard));

LF.RELICS = [
  { id: 'sharp', relic: true, kinds: ['sword'], title: 'Sharper swords', text: 'Each melee holder hits for 2 more.', apply: function (run) { run.swordPower += 2; } },
  { id: 'longbows', relic: true, needs: ['bow'], title: 'Longbows', text: 'Each ranged holder shoots for 1 more.', apply: function (run) { run.bowPower += 1; } },
  { id: 'warhorses', relic: true, needs: ['dragon'], title: 'War horses', text: 'Every charge passes 2 more enemies.', apply: function (run) { run.chargeBonus += 2; } },
  { id: 'veterans', relic: true, kinds: [], title: 'Veterans', text: 'Every new squad gets 1 extra soldier.', apply: function (run) { run.squadBonus += 1; } },
  { id: 'hearth', relic: true, kinds: [], title: 'Hearth', text: 'Restore 3 yard spaces now; every camp restores 1 more.', apply: function (run) { LF.restoreYard(run, 3); run.campBonus += 1; } },
  { id: 'ram', relic: true, kinds: [], title: 'Battering ram', text: 'Gates take 2 more from each squad that reaches them.', apply: function (run) { run.gateBonus += 2; } },
  { id: 'mud', relic: true, kinds: [], title: 'Muddy road', text: 'Brutes arrive 3 turns later.', apply: function (run) { run.bruteDelay += 3; } },
  { id: 'scouts', relic: true, kinds: [], title: 'Scouts', text: 'The first enemy of each battle is half strength.', apply: function (run) { run.firstHalf = true; } },
  { id: 'watch', relic: true, kinds: [], title: 'Short watch', text: 'Hold-the-line battles last 3 turns fewer.', apply: function (run) { run.turnsCut += 3; } },
  { id: 'muster', relic: true, kinds: [], title: 'Slow muster', text: 'Enemy strength grows 3 turns more slowly.', apply: function (run) { run.growthBonus += 3; } },
  { id: 'crossguard', relic: true, kinds: ['sword'], title: 'Crossguard', text: 'A T of melee tiles gives quadruple melee points.', apply: function (run) { run.crossguard = true; } },
  { id: 'shieldwall', relic: true, needs: ['shield'], title: 'Shield wall', text: 'A 2 by 2 of shields matches and gives quadruple shield points.', apply: function (run) { run.shieldWall = true; } },
  { id: 'pike', relic: true, needs: ['spear'], title: 'Pike', text: 'A vertical line of 4 or more spears gives quadruple spear points.', apply: function (run) { run.pike = true; } },
  { id: 'stampede', relic: true, needs: ['dragon'], title: 'Stampede', text: 'An L of horses also charges the lane on its foot side.', apply: function (run) { run.stampede = true; } },
  { id: 'steadyaim', relic: true, needs: ['bow'], title: 'Steady aim', text: 'Each ranged holder shoots for 1 more.', apply: function (run) { run.bowPower += 1; } },
  { id: 'volley', relic: true, needs: ['bow'], title: 'Volley', text: 'A level line of 4 or more ranged tiles gives quadruple ranged points.', apply: function (run) { run.volley = true; } },
  { id: 'phalanx', relic: true, needs: ['spear', 'shield'], title: 'Phalanx', text: 'Spearmen with a shield bearer in the squad strike first four times.', apply: function (run) { run.phalanx = true; } },
  { id: 'horde', relic: true, kinds: ['person'], title: 'Horde', text: 'Every squad of 6 or more soldiers gets 2 more soldiers.', apply: function (run) { run.horde = true; } },
  { id: 'bulwark', relic: true, needs: ['shield'], title: 'Bulwark', text: 'Each shield bearer soaks three hits.', apply: function (run) { run.bulwark = true; } },
  { id: 'lancers', relic: true, needs: ['dragon', 'spear'], title: 'Lancers', text: 'Riders on a charge take spears as well as swords.', apply: function (run) { run.lancers = true; } },
  { id: 'quiver', relic: true, needs: ['bow'], title: 'Quiver', text: 'Archers shoot three times when no enemy is adjacent.', apply: function (run) { run.quiver = true; } },
  { id: 'warband', relic: true, kinds: ['person'], title: 'Warband', text: 'Unarmed soldiers hit for 3.', apply: function (run) { run.warband = true; } },
  { id: 'battlements', relic: true, kinds: ['bow'], title: 'Battlements', text: 'A rock that holds a group also knocks a quarter off it.', apply: function (run) { run.battlements = true; } },
  { id: 'mason', relic: true, kinds: ['sword', 'bow'], title: 'Mason', text: 'A 2 by 2 of sticks or of rocks matches and gives triple.', apply: function (run) { run.mason = true; } },
  { id: 'banner', relic: true, needs: ['hero'], title: 'Champion\'s banner', text: 'Squads in the hero\'s lane get 2 more soldiers.', apply: function (run) { run.banner = true; } },
  { id: 'legend', relic: true, needs: ['hero'], title: 'Legend', text: 'Heroes gain 6 hit points and strike for 6.', apply: function (run) { run.legend = true; } }
];

LF.FAMILIES = {
  wall: ['phalanx', 'bulwark', 'pike', 'shieldwall'],
  horde: ['horde', 'warband', 'veterans'],
  cavalry: ['stampede', 'warhorses', 'lancers', 'crossguard'],
  skirmish: ['volley', 'quiver', 'longbows', 'steadyaim'],
  fort: ['mason', 'battlements', 'bulwark', 'shieldwall'],
  champion: ['banner', 'legend', 'sharp', 'crossguard']
};

LF.FAMILY_LEAN = 6;

LF.FAMILY_CORE = {
  wall: function (run) { return run.weights.shield > 0 && run.weights.spear > 0; },
  horde: function (run) { return run.weights.person > 0; },
  cavalry: function (run) { return run.weights.dragon > 0; },
  skirmish: function (run) { return run.weights.bow > 0 && (run.ranged === 'sling' || run.ranged === 'bow'); },
  fort: function (run) { return run.weights.sword > 0 && run.weights.bow > 0 && (run.melee === 'palisade' || run.ranged === 'bricks'); },
  champion: function (run) { return run.weights.hero > 0; }
};

LF.MASTERY = {
  wall: { title: 'Iron wall', text: 'Shield bearers soak twice as many hits and spearmen strike first twice as hard.' },
  horde: { title: 'Swarm', text: 'Every squad gets 2 more soldiers and unarmed soldiers hit for 5.' },
  cavalry: { title: 'Thunder', text: 'Charges hit twice as hard and pass 3 more enemies.' },
  skirmish: { title: 'Rain of arrows', text: 'Every ranged holder shoots for double.' },
  fort: { title: 'Stronghold', text: 'Stakes kill twice as much again, rocks hold a turn longer and hit back, and the caps are higher.' },
  champion: { title: 'Legend made flesh', text: 'Heroes strike twice as hard and have 6 more hit points.' }
};

LF.masteryOf = function (run) {
  var out = {};
  Object.keys(LF.FAMILIES).forEach(function (f) {
    out[f] = LF.FAMILIES[f].filter(function (id) { return run.relics.indexOf(id) >= 0; }).length >= 2 &&
      LF.FAMILY_CORE[f](run);
  });
  out.any = Object.keys(LF.FAMILIES).some(function (f) { return out[f]; });
  return out;
};

LF.relicKinds = function (relic) {
  return relic.needs || relic.kinds || [];
};

LF.RUN_DEFAULTS = {
  yard: [6, 6, 6, 6, 6, 6], curse: 0, campBonus: 0, weights: { person: 4, sword: 2, bow: 2 },
  melee: 'stick', ranged: 'rock',
  swordPower: 2, bowPower: 1, spearPower: 3, chargeBonus: 0, squadBonus: 0, squares: false,
  gateBonus: 0, bruteDelay: 0, firstHalf: false, turnsCut: 0, growthBonus: 0,
  crossguard: false, shieldWall: false, pike: false, stampede: false, volley: false, phalanx: false, horde: false,
  bulwark: false, lancers: false, quiver: false, warband: false, mason: false, banner: false, legend: false, battlements: false
};

LF.YARD_MAX = 6;
LF.CURSE_CAP = 4;

// Put back n yard spaces, the most damaged column first (lowest index on a tie). Returns how many were restored.
LF.restoreYard = function (run, n) {
  var done = 0, c, best;
  while (n > 0) {
    best = -1;
    for (c = 0; c < run.yard.length; c++) if (run.yard[c] < LF.YARD_MAX && (best < 0 || run.yard[c] < run.yard[best])) best = c;
    if (best < 0) break;
    run.yard[best] += 1;
    n -= 1;
    done += 1;
  }
  return done;
};

LF.yardTotal = function (yard) {
  return yard.reduce(function (a, b) { return a + b; }, 0);
};

if (typeof module !== 'undefined') module.exports = LF;
