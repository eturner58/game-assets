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
  melee: 'stick', ranged: 'rock',
  swordPower: 2, bowPower: 1, spearPower: 1, chargeBonus: 0, squadBonus: 0, gateBonus: 0, firstHalf: false,
  enemyBase: 3, enemyGrowth: 6, spawnEvery: 2, bruteEvery: 4, bruteFrom: 6, archerEvery: 3, archerFrom: 99
};
LF.TILES.forEach(function (t) { if (t.weight > 0) LF.DEFAULT_CONFIG.weights[t.id] = t.weight; });

LF.MELEE = {
  stick: { label: 'Stick', power: 2, text: 'A holder hits for 2.' },
  club: { label: 'Club', power: 2, text: 'Hits for 2; a surviving enemy is knocked back and loses its next move.' },
  sword: { label: 'Sword', power: 4, text: 'A holder hits for 4.' }
};

LF.RANGED = {
  rock: { label: 'Rock', text: 'Hits an enemy 2 cells ahead.' },
  sling: { label: 'Sling', text: 'As a rock; the lanes beside take half.' },
  bow: { label: 'Bow', text: 'Shoots at 2 or 3 cells, nearest first.' }
};

LF.MAP = {
  steps: 12,
  stopsMin: 2, stopsMax: 3, threeChance: 0.7,
  eliteFrom: 4, campFrom: 3,
  eliteChance: 0.9, campChance: 0.35, diagChance: 0,
  depth: [
    { enemyBase: 2, enemyGrowth: 8, spawnEvery: 2, bruteFrom: 99, bruteEvery: 4, gateHp: 16, turns: 10 },
    { enemyBase: 2, enemyGrowth: 8, spawnEvery: 2, bruteFrom: 99, bruteEvery: 4, gateHp: 18, turns: 12 },
    { enemyBase: 3, enemyGrowth: 7, spawnEvery: 2, bruteFrom: 10, bruteEvery: 4, gateHp: 20, turns: 12 },
    { enemyBase: 3, enemyGrowth: 7, spawnEvery: 2, bruteFrom: 8, bruteEvery: 4, archerFrom: 99, archerEvery: 4, gateHp: 22, turns: 14 },
    { enemyBase: 7, enemyGrowth: 6, spawnEvery: 2, bruteFrom: 6, bruteEvery: 3, archerFrom: 6, archerEvery: 4, gateHp: 36, turns: 16 },
    { enemyBase: 7, enemyGrowth: 6, spawnEvery: 2, bruteFrom: 5, bruteEvery: 3, archerFrom: 5, archerEvery: 4, gateHp: 42, turns: 16 },
    { enemyBase: 8, enemyGrowth: 6, spawnEvery: 1, bruteFrom: 4, bruteEvery: 4, archerFrom: 5, archerEvery: 3, gateHp: 48, turns: 18 },
    { enemyBase: 8, enemyGrowth: 6, spawnEvery: 1, bruteFrom: 4, bruteEvery: 4, archerFrom: 4, archerEvery: 3, gateHp: 53, turns: 18 },
    { enemyBase: 9, enemyGrowth: 5, spawnEvery: 1, bruteFrom: 3, bruteEvery: 3, archerFrom: 4, archerEvery: 2, gateHp: 59, turns: 20 },
    { enemyBase: 9, enemyGrowth: 5, spawnEvery: 1, bruteFrom: 3, bruteEvery: 3, archerFrom: 3, archerEvery: 2, gateHp: 64, turns: 20 },
    { enemyBase: 10, enemyGrowth: 5, spawnEvery: 1, bruteFrom: 3, bruteEvery: 3, archerFrom: 3, archerEvery: 2, gateHp: 67, turns: 20 }
  ],
  elite: { enemyBase: 1, bruteSooner: 1, archerSooner: 1, archerFirst: 7, archerFirstEvery: 4, gateMult: 1.2, turns: 2 },
  boss: { type: 'gate', gateHp: 90, enemyBase: 10, enemyGrowth: 4, spawnEvery: 1, bruteFrom: 2, bruteEvery: 2, archerFrom: 3, archerEvery: 3 },
  campMend: 2
};

LF.stopBattle = function (stop) {
  var m = LF.MAP, row, cfg, e;
  if (stop.type === 'boss') return Object.assign({}, LF.bossOf(stop.boss).battle);
  row = m.depth[stop.step - 1];
  cfg = {
    type: stop.battle, enemyBase: row.enemyBase, enemyGrowth: row.enemyGrowth, spawnEvery: row.spawnEvery,
    bruteFrom: row.bruteFrom, bruteEvery: row.bruteEvery,
    archerFrom: row.archerFrom === undefined ? 99 : row.archerFrom, archerEvery: row.archerEvery || 3
  };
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
    if (stop.battle === 'gate') cfg.gateHp = Math.round(cfg.gateHp * e.gateMult);
    else cfg.turns += e.turns;
  }
  return cfg;
};

LF.BOSSES = [
  { id: 'ironhide', name: 'Iron Hide', text: 'Enemies take no damage from ranged volleys.',
    battle: Object.assign({}, LF.MAP.boss, { noRanged: true }) },
  { id: 'swarm', name: 'The Swarm', text: 'Grunts only, large and one every turn.',
    battle: { type: 'gate', gateHp: 60, enemyBase: 11, enemyGrowth: 3, spawnEvery: 1, bruteFrom: 99, bruteEvery: 4, archerFrom: 99, archerEvery: 3 } },
  { id: 'tower', name: 'The Tower', text: 'A gate twice as strong, and a turn limit.',
    battle: Object.assign({}, LF.MAP.boss, { gateHp: LF.MAP.boss.gateHp * 2, turnLimit: 34 }) }
];

LF.bossOf = function (id) {
  return LF.BOSSES.filter(function (b) { return b.id === id; })[0] || LF.BOSSES[0];
};

LF.TILE_FLOOR = { person: 3 };
LF.NEW_TILE_SOLDIERS = 4;
LF.MAX_KINDS = 5;

LF.heldKinds = function (run) {
  return LF.ALL_KINDS.filter(function (k) { return run.weights[k] > 0; });
};

LF.tileLabel = function (k) {
  return LF.TILES.filter(function (t) { return t.id === k; })[0].label;
};

LF.forkCard = function (line, form, label, text) {
  var tile = line === 'melee' ? 'sword' : 'bow';
  var from = line === 'melee' ? 'stick' : 'rock';
  return { id: 'fork_' + form, kind: 'fork', tile: tile, title: label, text: text,
    can: function (run) { return run[line] === from; },
    apply: function (run) { run[line] = form; } };
};

LF.newTileCard = function (tile, title, text) {
  return { id: 'new_' + tile, kind: 'new', tile: tile, title: title, text: text,
    can: function (run) { return !(run.weights[tile] > 0) && LF.heldKinds(run).length < LF.MAX_KINDS; },
    apply: function (run) { run.weights[tile] = 2; run.weights.person += LF.NEW_TILE_SOLDIERS; } };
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
  LF.forkCard('melee', 'club', 'Club', 'Melee form: survivors of a clash are knocked back.'),
  LF.forkCard('melee', 'sword', 'Sword', 'Melee form: a holder hits for 4.'),
  LF.forkCard('ranged', 'sling', 'Sling', 'Ranged form: volleys also hit the lanes beside.'),
  LF.forkCard('ranged', 'bow', 'Bow', 'Ranged form: shoots at 2 or 3 cells.'),
  LF.newTileCard('spear', 'Spears', 'Spear tiles join the board: spearmen strike first.'),
  LF.newTileCard('shield', 'Shields', 'Shield tiles join the board: each bearer soaks a hit.'),
  LF.newTileCard('dragon', 'Horses', 'Horse tiles join the board: they charge the lane.'),
  LF.moreCard('recruits', 'person', 'More soldiers', 'One more soldier tile on the board.'),
  LF.moreCard('armoury', 'sword', 'More melee', 'One more melee tile on the board.'),
  LF.moreCard('fletchers', 'bow', 'More ranged', 'One more ranged tile on the board.'),
  LF.moreCard('stables', 'dragon', 'More horses', 'One more horse tile on the board.'),
  LF.moreCard('more_shields', 'shield', 'More shields', 'One more shield tile on the board.'),
  LF.moreCard('more_spears', 'spear', 'More spears', 'One more spear tile on the board.')
].concat(['person', 'sword', 'bow', 'dragon', 'shield', 'spear'].map(LF.trimCard));

LF.RELICS = [
  { id: 'sharp', relic: true, title: 'Sharper swords', text: 'Each melee holder hits for 2 more.', apply: function (run) { run.swordPower += 2; } },
  { id: 'longbows', relic: true, needs: ['bow'], title: 'Longbows', text: 'Each ranged holder shoots for 2 more.', apply: function (run) { run.bowPower += 2; } },
  { id: 'warhorses', relic: true, needs: ['dragon'], title: 'War horses', text: 'Every charge passes 2 more enemies.', apply: function (run) { run.chargeBonus += 2; } },
  { id: 'veterans', relic: true, title: 'Veterans', text: 'Every new squad gets 1 extra soldier.', apply: function (run) { run.squadBonus += 1; } },
  { id: 'hearth', relic: true, title: 'Hearth', text: 'Life cap rises by 1 and you regain 1 life.', apply: function (run) { run.maxLives += 1; run.lives += 1; } },
  { id: 'ram', relic: true, title: 'Battering ram', text: 'Gates take 2 more from each squad that reaches them.', apply: function (run) { run.gateBonus += 2; } },
  { id: 'mud', relic: true, title: 'Muddy road', text: 'Brutes arrive 3 turns later.', apply: function (run) { run.bruteDelay += 3; } },
  { id: 'scouts', relic: true, title: 'Scouts', text: 'The first enemy of each battle is half strength.', apply: function (run) { run.firstHalf = true; } },
  { id: 'watch', relic: true, title: 'Short watch', text: 'Hold-the-line battles last 3 turns fewer.', apply: function (run) { run.turnsCut += 3; } },
  { id: 'muster', relic: true, title: 'Slow muster', text: 'Enemy strength grows 3 turns more slowly.', apply: function (run) { run.growthBonus += 3; } },
  { id: 'crossguard', relic: true, title: 'Crossguard', text: 'A T of melee tiles gives double melee points.', apply: function (run) { run.crossguard = true; } },
  { id: 'shieldwall', relic: true, needs: ['shield'], title: 'Shield wall', text: 'A 2 by 2 of shields matches and gives double shield points.', apply: function (run) { run.shieldWall = true; } },
  { id: 'pike', relic: true, needs: ['spear'], title: 'Pike', text: 'A vertical line of 4 or more spears gives double spear points.', apply: function (run) { run.pike = true; } },
  { id: 'stampede', relic: true, needs: ['dragon'], title: 'Stampede', text: 'An L of horses also charges the lane on its foot side.', apply: function (run) { run.stampede = true; } },
  { id: 'volley', relic: true, needs: ['bow'], title: 'Volley', text: 'A level line of 4 or more ranged tiles gives double ranged points.', apply: function (run) { run.volley = true; } },
  { id: 'phalanx', relic: true, needs: ['spear', 'shield'], title: 'Phalanx', text: 'Spearmen in a squad with a shield bearer strike first twice.', apply: function (run) { run.phalanx = true; } },
  { id: 'horde', relic: true, title: 'Horde', text: 'Every squad of 6 or more soldiers gets 2 more soldiers.', apply: function (run) { run.horde = true; } }
];

LF.RUN_DEFAULTS = {
  lives: 5, maxLives: 5, weights: { person: 4, sword: 2, bow: 2 },
  melee: 'stick', ranged: 'rock',
  swordPower: 2, bowPower: 1, spearPower: 2, chargeBonus: 0, squadBonus: 0, squares: false,
  gateBonus: 0, bruteDelay: 0, firstHalf: false, turnsCut: 0, growthBonus: 0,
  crossguard: false, shieldWall: false, pike: false, stampede: false, volley: false, phalanx: false, horde: false
};

if (typeof module !== 'undefined') module.exports = LF;
