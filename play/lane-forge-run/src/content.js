var LF = (typeof LF !== 'undefined' && LF) || (typeof globalThis !== 'undefined' && globalThis.LF) || {};
if (typeof globalThis !== 'undefined') globalThis.LF = LF;

LF.TILES = [
  { id: 'person', label: 'Soldier', tint: '#bfe3b0', colour: '#2e9e5b', sprite: 'person', weight: 4 },
  { id: 'sword', label: 'Sword', tint: '#b7cde6', colour: '#3f6fb0', sprite: 'sword', weight: 2 },
  { id: 'bow', label: 'Bow', tint: '#e6cf9c', colour: '#a8691e', sprite: 'bow', weight: 2 },
  { id: 'dragon', label: 'Horse', tint: '#cbb7e6', colour: '#7a4fc0', sprite: 'dragon', weight: 2 }
];

LF.KINDS = LF.TILES.map(function (t) { return t.id; });

LF.ENEMIES = {
  grunt: { label: 'Grunt', strengthMult: 1, slow: false },
  brute: { label: 'Brute', strengthMult: 3, slow: true }
};

LF.DEFAULT_CONFIG = {
  type: 'gate', gateHp: 20, turns: 15, lives: 3,
  weights: {},
  swordPower: 2, bowPower: 1, chargeBonus: 0, squadBonus: 0, gateBonus: 0, firstHalf: false,
  enemyBase: 3, enemyGrowth: 6, spawnEvery: 2, bruteEvery: 4, bruteFrom: 6
};
LF.TILES.forEach(function (t) { LF.DEFAULT_CONFIG.weights[t.id] = t.weight; });

LF.MAP = {
  steps: 12,
  stopsMin: 2, stopsMax: 3, threeChance: 0.7,
  eliteFrom: 4, campFrom: 3,
  eliteChance: 0.9, campChance: 0.35, diagChance: 0,
  depth: [
    { enemyBase: 2, enemyGrowth: 8, spawnEvery: 2, bruteFrom: 99, bruteEvery: 4, gateHp: 16, turns: 10 },
    { enemyBase: 2, enemyGrowth: 8, spawnEvery: 2, bruteFrom: 99, bruteEvery: 4, gateHp: 18, turns: 12 },
    { enemyBase: 3, enemyGrowth: 7, spawnEvery: 2, bruteFrom: 10, bruteEvery: 4, gateHp: 20, turns: 12 },
    { enemyBase: 3, enemyGrowth: 7, spawnEvery: 2, bruteFrom: 8, bruteEvery: 4, gateHp: 22, turns: 14 },
    { enemyBase: 4, enemyGrowth: 6, spawnEvery: 2, bruteFrom: 6, bruteEvery: 3, gateHp: 26, turns: 16 },
    { enemyBase: 4, enemyGrowth: 6, spawnEvery: 2, bruteFrom: 5, bruteEvery: 3, gateHp: 30, turns: 16 },
    { enemyBase: 5, enemyGrowth: 6, spawnEvery: 1, bruteFrom: 4, bruteEvery: 4, gateHp: 34, turns: 18 },
    { enemyBase: 5, enemyGrowth: 6, spawnEvery: 1, bruteFrom: 4, bruteEvery: 4, gateHp: 38, turns: 18 },
    { enemyBase: 6, enemyGrowth: 5, spawnEvery: 1, bruteFrom: 3, bruteEvery: 3, gateHp: 42, turns: 20 },
    { enemyBase: 6, enemyGrowth: 5, spawnEvery: 1, bruteFrom: 3, bruteEvery: 3, gateHp: 46, turns: 20 },
    { enemyBase: 7, enemyGrowth: 5, spawnEvery: 1, bruteFrom: 3, bruteEvery: 3, gateHp: 48, turns: 20 }
  ],
  elite: { enemyBase: 1, bruteSooner: 1, gateMult: 1.2, turns: 2 },
  boss: { type: 'gate', gateHp: 70, enemyBase: 7, enemyGrowth: 4, spawnEvery: 1, bruteFrom: 2, bruteEvery: 2 },
  campMend: 2
};

LF.stopBattle = function (stop) {
  var m = LF.MAP, row, cfg, e;
  if (stop.type === 'boss') return Object.assign({}, m.boss);
  row = m.depth[stop.step - 1];
  cfg = {
    type: stop.battle, enemyBase: row.enemyBase, enemyGrowth: row.enemyGrowth, spawnEvery: row.spawnEvery,
    bruteFrom: row.bruteFrom, bruteEvery: row.bruteEvery
  };
  if (stop.battle === 'gate') cfg.gateHp = row.gateHp;
  else cfg.turns = row.turns;
  if (stop.type === 'elite') {
    e = m.elite;
    cfg.enemyBase += e.enemyBase;
    cfg.bruteFrom = Math.max(2, cfg.bruteFrom - e.bruteSooner);
    if (stop.battle === 'gate') cfg.gateHp = Math.round(cfg.gateHp * e.gateMult);
    else cfg.turns += e.turns;
  }
  return cfg;
};

LF.bumpWeight = function (key, by) {
  return function (run) { run.weights[key] += by; };
};

LF.cutWeight = function (key) {
  return function (run) { run.weights[key] -= 1; };
};

LF.canCut = function (key) {
  return function (run) { return run.weights[key] > 1; };
};

LF.REWARDS = [
  { id: 'recruits', title: 'Recruits', text: 'More soldier tiles on the board.', apply: LF.bumpWeight('person', 2) },
  { id: 'armoury', title: 'Armoury', text: 'More sword tiles on the board.', apply: LF.bumpWeight('sword', 2) },
  { id: 'fletchers', title: 'Fletchers', text: 'More bow tiles on the board.', apply: LF.bumpWeight('bow', 2) },
  { id: 'stables', title: 'Stables', text: 'More horse tiles on the board.', apply: LF.bumpWeight('dragon', 2) },
  { id: 'fewer_swords', title: 'Fewer swords', text: 'Fewer sword tiles on the board.', can: LF.canCut('sword'), apply: LF.cutWeight('sword') },
  { id: 'fewer_bows', title: 'Fewer bows', text: 'Fewer bow tiles on the board.', can: LF.canCut('bow'), apply: LF.cutWeight('bow') },
  { id: 'fewer_horses', title: 'Fewer horses', text: 'Fewer horse tiles on the board.', can: LF.canCut('dragon'), apply: LF.cutWeight('dragon') },
  { id: 'mend', title: 'Mend', text: 'Regain 2 lives.', apply: function (run) { run.lives += 2; } }
];

LF.RELICS = [
  { id: 'sharp', relic: true, title: 'Sharper swords', text: 'Each sword holder takes 2 more off an enemy.', apply: function (run) { run.swordPower += 2; } },
  { id: 'longbows', relic: true, title: 'Longbows', text: 'Each archer shoots for 2 more.', apply: function (run) { run.bowPower += 2; } },
  { id: 'warhorses', relic: true, title: 'War horses', text: 'Every charge passes 2 more enemies.', apply: function (run) { run.chargeBonus += 2; } },
  { id: 'veterans', relic: true, title: 'Veterans', text: 'Every new squad gets 1 extra soldier.', apply: function (run) { run.squadBonus += 1; } },
  { id: 'squares', relic: true, title: 'Squares', text: 'A 2 by 2 block of the same tile also counts as a match.', apply: function (run) { run.squares = true; } },
  { id: 'hearth', relic: true, title: 'Hearth', text: 'Life cap rises by 1 and you regain 1 life.', apply: function (run) { run.maxLives += 1; run.lives += 1; } },
  { id: 'ram', relic: true, title: 'Battering ram', text: 'Gates take 2 more from each squad that reaches them.', apply: function (run) { run.gateBonus += 2; } },
  { id: 'mud', relic: true, title: 'Muddy road', text: 'Brutes arrive 3 turns later.', apply: function (run) { run.bruteDelay += 3; } },
  { id: 'scouts', relic: true, title: 'Scouts', text: 'The first enemy of each battle is half strength.', apply: function (run) { run.firstHalf = true; } },
  { id: 'watch', relic: true, title: 'Short watch', text: 'Hold-the-line battles last 3 turns fewer.', apply: function (run) { run.turnsCut += 3; } },
  { id: 'muster', relic: true, title: 'Slow muster', text: 'Enemy strength grows 3 turns more slowly.', apply: function (run) { run.growthBonus += 3; } }
];

LF.RUN_DEFAULTS = {
  lives: 5, maxLives: 5, weights: {},
  swordPower: 2, bowPower: 1, chargeBonus: 0, squadBonus: 0, squares: false,
  gateBonus: 0, bruteDelay: 0, firstHalf: false, turnsCut: 0, growthBonus: 0
};
LF.TILES.forEach(function (t) { LF.RUN_DEFAULTS.weights[t.id] = t.weight; });

if (typeof module !== 'undefined') module.exports = LF;
