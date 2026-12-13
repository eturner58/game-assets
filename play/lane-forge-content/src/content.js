var LF = (typeof LF !== 'undefined' && LF) || (typeof globalThis !== 'undefined' && globalThis.LF) || {};
if (typeof globalThis !== 'undefined') globalThis.LF = LF;

LF.TILES = [
  { id: 'person', label: 'Soldier', tint: '#bfe3b0', colour: '#2e9e5b', sprite: 'person', weight: 4 },
  { id: 'sword', label: 'Sword', tint: '#b7cde6', colour: '#3f6fb0', sprite: 'sword', weight: 2 },
  { id: 'bow', label: 'Bow', tint: '#e6cf9c', colour: '#a8691e', sprite: 'bow', weight: 2 },
  { id: 'dragon', label: 'Horse', tint: '#cbb7e6', colour: '#7a4fc0', sprite: 'dragon', weight: 2 },
  { id: 'shield', label: 'Shield', tint: '#cdd0d6', colour: '#4b5563', sprite: 'shield', weight: 0 },
  { id: 'spear', label: 'Spear', tint: '#efb6d4', colour: '#b0306f', sprite: 'spear', weight: 0 }
];

LF.ALL_KINDS = LF.TILES.map(function (t) { return t.id; });
LF.KINDS = LF.TILES.filter(function (t) { return t.weight > 0; }).map(function (t) { return t.id; });

LF.ENEMIES = {
  grunt: { label: 'Grunt', strengthMult: 1, slow: false },
  brute: { label: 'Brute', strengthMult: 3, slow: true },
  archer: { label: 'Archer', strengthMult: 1, slow: false }
};

LF.DEFAULT_CONFIG = {
  type: 'gate', gateHp: 20, turns: 15, lives: 3,
  weights: {},
  swordPower: 2, bowPower: 1, spearPower: 1, chargeBonus: 0, squadBonus: 0,
  enemyBase: 3, enemyGrowth: 6, spawnEvery: 2, bruteEvery: 4, bruteFrom: 6, archerEvery: 3, archerFrom: 99
};
LF.TILES.forEach(function (t) { if (t.weight > 0) LF.DEFAULT_CONFIG.weights[t.id] = t.weight; });

LF.BATTLES = [
  { type: 'survive', turns: 12, enemyBase: 2, enemyGrowth: 8, spawnEvery: 2, bruteFrom: 99 },
  { type: 'gate', gateHp: 20, enemyBase: 3, enemyGrowth: 7, spawnEvery: 2, bruteFrom: 8, bruteEvery: 4 },
  { type: 'survive', turns: 16, enemyBase: 4, enemyGrowth: 6, spawnEvery: 2, bruteFrom: 4, bruteEvery: 3 },
  { type: 'gate', gateHp: 32, enemyBase: 5, enemyGrowth: 6, spawnEvery: 1, bruteFrom: 4, bruteEvery: 4, archerFrom: 3, archerEvery: 3 },
  { type: 'survive', turns: 20, enemyBase: 6, enemyGrowth: 5, spawnEvery: 1, bruteFrom: 3, bruteEvery: 3, archerFrom: 4, archerEvery: 4 },
  { type: 'gate', gateHp: 48, enemyBase: 7, enemyGrowth: 5, spawnEvery: 1, bruteFrom: 3, bruteEvery: 3, archerFrom: 3, archerEvery: 2 }
];

LF.bumpWeight = function (key, by) {
  return function (run) { run.weights[key] += by; };
};

LF.addTile = function (key) {
  return function (run) { run.weights[key] = run.weights[key] ? run.weights[key] + 1 : 2; };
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
  { id: 'shieldwrights', title: 'Shieldwrights', text: 'Shield tiles join the board: each shield bearer soaks one hit.', apply: LF.addTile('shield') },
  { id: 'spearmakers', title: 'Spearmakers', text: 'Spear tiles join the board: spearmen strike first in a clash.', apply: LF.addTile('spear') },
  { id: 'fewer_swords', title: 'Fewer swords', text: 'Fewer sword tiles on the board.', can: LF.canCut('sword'), apply: LF.cutWeight('sword') },
  { id: 'fewer_bows', title: 'Fewer bows', text: 'Fewer bow tiles on the board.', can: LF.canCut('bow'), apply: LF.cutWeight('bow') },
  { id: 'fewer_horses', title: 'Fewer horses', text: 'Fewer horse tiles on the board.', can: LF.canCut('dragon'), apply: LF.cutWeight('dragon') },
  { id: 'fewer_shields', title: 'Fewer shields', text: 'Fewer shield tiles on the board.', can: LF.canCut('shield'), apply: LF.cutWeight('shield') },
  { id: 'fewer_spears', title: 'Fewer spears', text: 'Fewer spear tiles on the board.', can: LF.canCut('spear'), apply: LF.cutWeight('spear') },
  { id: 'sharp', title: 'Sharper swords', text: 'Each sword holder takes out one more enemy.', apply: function (run) { run.swordPower += 1; } },
  { id: 'longbows', title: 'Longbows', text: 'Each archer shoots for one more.', apply: function (run) { run.bowPower += 1; } },
  { id: 'warhorses', title: 'War horses', text: 'Every charge passes 2 more enemies.', apply: function (run) { run.chargeBonus += 2; } },
  { id: 'veterans', title: 'Veterans', text: 'Every new squad gets one extra soldier.', apply: function (run) { run.squadBonus += 1; } },
  { id: 'squares', title: 'Squares', text: 'A 2 by 2 block of the same tile also counts as a match.', can: function (run) { return !run.squares; }, apply: function (run) { run.squares = true; } },
  { id: 'mend', title: 'Mend', text: 'Regain 2 lives.', apply: function (run) { run.lives += 2; } }
];

LF.RUN_DEFAULTS = {
  lives: 5, weights: {},
  swordPower: 2, bowPower: 1, chargeBonus: 0, squadBonus: 0, squares: false
};
LF.TILES.forEach(function (t) { if (t.weight > 0) LF.RUN_DEFAULTS.weights[t.id] = t.weight; });

if (typeof module !== 'undefined') module.exports = LF;
