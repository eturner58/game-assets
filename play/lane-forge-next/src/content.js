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

LF.ENEMIES = {
  grunt: { label: 'Grunt', strengthMult: 1, slow: false },
  brute: { label: 'Brute', strengthMult: 3, slow: true },
  archer: { label: 'Archer', strengthMult: 1, slow: false },
  shieldgob: { label: 'Shielded goblin', strengthMult: 1, slow: false },
  runner: { label: 'Runner', strengthMult: 0.5, slow: false, fast: true }
};

LF.POWER = {
  crossguard: 6, shieldWall: 6, pike: 6, volley: 6, mason: 6,
  phalanx: 4, phalanxPer: 2, bulwark: 4, warband: 3, quiver: 4, trample: 2, bannerBonus: 3,
  wallCap: 12, masonCap: 24, retort: 3, thrust: 2,
  mWallSoak: 3, mWallSpear: 4, mHordeStrike: 5, mHordeBonus: 4, mSquad: 6, mCavDmg: 4, mCavPass: 3, mBow: 2, mFortHalf: 2, mHero: 2, mHeroHp: 8, palisade: 2, trapDmg: 3, trapRow: 3,
  heroHp: 6, heroHeal: 3, heroCap: 12, heroStrike: 3, legendHp: 6, legendStrike: 6,
  shieldgobIgnore: 3
};

LF.DEFAULT_CONFIG = {
  type: 'gate', gateHp: 20, turns: 15, lives: 3,
  weights: {},
  melee: 'stick', ranged: 'rock',
  swordPower: 2, bowPower: 1, spearPower: 1, chargeBonus: 0, squadBonus: 0, gateBonus: 0, firstHalf: false, trample: 0,
  enemyBase: 3, enemyGrowth: 6, spawnEvery: 2, bruteEvery: 4, bruteFrom: 6, archerEvery: 3, archerFrom: 99,
  shieldFrom: 99, shieldEvery: 5, runnerFrom: 99, runnerEvery: 5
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
  stopsMin: 2, stopsMax: 3, threeChance: 0.25,
  eliteFrom: 4, campFrom: 3,
  eliteChance: 1, campChance: 0.35, diagChance: 0,
  depth: [
    { enemyBase: 2, enemyGrowth: 8, spawnEvery: 2, bruteFrom: 99, bruteEvery: 4, gateHp: 35, turns: 10 },
    { enemyBase: 4, enemyGrowth: 8, spawnEvery: 2, bruteFrom: 99, bruteEvery: 4, gateHp: 40, turns: 12 },
    { enemyBase: 7, enemyGrowth: 7, spawnEvery: 2, bruteFrom: 10, bruteEvery: 4, gateHp: 44, turns: 12 },
    { enemyBase: 11, enemyGrowth: 7, spawnEvery: 2, bruteFrom: 8, bruteEvery: 4, archerFrom: 99, archerEvery: 4, runnerFrom: 6, runnerEvery: 4, gateHp: 75, turns: 14 },
    { enemyBase: 12, enemyGrowth: 6, spawnEvery: 1, bruteFrom: 6, bruteEvery: 3, archerFrom: 6, archerEvery: 4, runnerFrom: 5, runnerEvery: 4, shieldFrom: 7, shieldEvery: 3, gateHp: 85, turns: 16 },
    { enemyBase: 16, enemyGrowth: 6, spawnEvery: 1, bruteFrom: 5, bruteEvery: 3, archerFrom: 5, archerEvery: 4, runnerFrom: 5, runnerEvery: 4, shieldFrom: 6, shieldEvery: 3, gateHp: 99, turns: 16 },
    { enemyBase: 18, enemyGrowth: 6, spawnEvery: 1, bruteFrom: 4, bruteEvery: 4, archerFrom: 5, archerEvery: 3, runnerFrom: 4, runnerEvery: 4, shieldFrom: 5, shieldEvery: 3, gateHp: 116, turns: 18 },
    { enemyBase: 19, enemyGrowth: 6, spawnEvery: 1, bruteFrom: 4, bruteEvery: 4, archerFrom: 4, archerEvery: 3, runnerFrom: 4, runnerEvery: 4, shieldFrom: 5, shieldEvery: 3, gateHp: 126, turns: 18 },
    { enemyBase: 22, enemyGrowth: 5, spawnEvery: 1, bruteFrom: 3, bruteEvery: 3, archerFrom: 4, archerEvery: 2, runnerFrom: 3, runnerEvery: 4, shieldFrom: 4, shieldEvery: 3, gateHp: 139, turns: 20 },
    { enemyBase: 23, enemyGrowth: 5, spawnEvery: 1, bruteFrom: 3, bruteEvery: 3, archerFrom: 3, archerEvery: 2, runnerFrom: 3, runnerEvery: 4, shieldFrom: 4, shieldEvery: 3, gateHp: 153, turns: 20 },
    { enemyBase: 23, enemyGrowth: 5, spawnEvery: 1, bruteFrom: 3, bruteEvery: 3, archerFrom: 3, archerEvery: 2, runnerFrom: 3, runnerEvery: 4, shieldFrom: 3, shieldEvery: 3, gateHp: 160, turns: 20 }
  ],
  elite: { enemyBase: 1, bruteSooner: 1, archerSooner: 1, archerFirst: 7, archerFirstEvery: 4, gateMult: 1.2, turns: 2 },
  boss: { type: 'gate', gateHp: 204, enemyBase: 24, enemyGrowth: 4, spawnEvery: 1, bruteFrom: 2, bruteEvery: 2, archerFrom: 3, archerEvery: 3 },
  campMend: 1
};

LF.stopBattle = function (stop) {
  var m = LF.MAP, row, cfg, e;
  if (stop.type === 'boss') return Object.assign({}, LF.bossOf(stop.boss).battle);
  row = m.depth[stop.step - 1];
  cfg = {
    type: stop.battle, enemyBase: row.enemyBase, enemyGrowth: row.enemyGrowth, spawnEvery: row.spawnEvery,
    bruteFrom: row.bruteFrom, bruteEvery: row.bruteEvery,
    archerFrom: row.archerFrom === undefined ? 99 : row.archerFrom, archerEvery: row.archerEvery || 3,
    shieldFrom: row.shieldFrom === undefined ? 99 : row.shieldFrom, shieldEvery: row.shieldEvery || 5,
    runnerFrom: row.runnerFrom === undefined ? 99 : row.runnerFrom, runnerEvery: row.runnerEvery || 5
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
    if (cfg.shieldFrom < 99) cfg.shieldFrom = Math.max(2, cfg.shieldFrom - 1);
    if (cfg.runnerFrom < 99) cfg.runnerFrom = Math.max(2, cfg.runnerFrom - 1);
    if (stop.battle === 'gate') cfg.gateHp = Math.round(cfg.gateHp * e.gateMult);
    else cfg.turns += e.turns;
  }
  return cfg;
};

LF.BOSSES = [
  { id: 'ironhide', name: 'Iron Hide', text: 'Enemies take no damage from ranged volleys.',
    battle: Object.assign({}, LF.MAP.boss, { noRanged: true }) },
  { id: 'swarm', name: 'The Swarm', text: 'Grunts and runners, large and one every turn.',
    battle: { type: 'gate', gateHp: 153, enemyBase: 25, enemyGrowth: 3, spawnEvery: 1, bruteFrom: 99, bruteEvery: 4, archerFrom: 99, archerEvery: 3, runnerFrom: 3, runnerEvery: 3 } },
  { id: 'tower', name: 'The Tower', text: 'A gate twice as strong, and a turn limit.',
    battle: Object.assign({}, LF.MAP.boss, { gateHp: Math.round(LF.MAP.boss.gateHp * 1.9), turnLimit: 38 }) }
];

LF.bossOf = function (id) {
  return LF.BOSSES.filter(function (b) { return b.id === id; })[0] || LF.BOSSES[0];
};

LF.TILE_FLOOR = { person: 3 };
LF.NEW_TILE_SOLDIERS = 10;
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

LF.forkCard = function (line, form, label, text) {
  var tile = line === 'melee' ? 'sword' : 'bow';
  var from = line === 'melee' ? 'stick' : 'rock';
  return { id: 'fork_' + form, kind: 'fork', tile: tile, title: label, text: text,
    can: function (run) { return run[line] === from; },
    apply: function (run) { run[line] = form; } };
};

LF.newTileCard = function (tile, title, text, weight, soldiers) {
  return { id: 'new_' + tile, kind: 'new', tile: tile, title: title, text: text,
    can: function (run) { return !(run.weights[tile] > 0) && LF.slotKinds(run).length < LF.MAX_KINDS; },
    apply: function (run) { run.weights[tile] = weight || 2; run.weights.person += soldiers === undefined ? LF.NEW_TILE_SOLDIERS : soldiers; } };
};

LF.rubbleFork = function (form, title, text) {
  return { id: 'fork_' + form, kind: 'fork', tile: 'rubble', title: title, text: text,
    can: function (run) { return run.weights.rubble > 0 && run.rubble === 'pile'; },
    apply: function (run) { run.rubble = form; } };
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

LF.clearRubbleCard = {
  id: 'clear_rubble', kind: 'trim', tile: 'rubble', title: 'Clear the rubble',
  text: 'Remove rubble from the board and free its slot.',
  can: function (run) { return run.weights.rubble > 0; },
  apply: function (run) { run.weights.rubble = 0; }
};

LF.CARDS = [
  LF.forkCard('melee', 'club', 'Club', 'Melee form: survivors of a clash are knocked back.'),
  LF.forkCard('melee', 'sword', 'Sword', 'Melee form: a holder hits for 4.'),
  LF.forkCard('ranged', 'sling', 'Sling', 'Ranged form: volleys also hit the lanes beside.'),
  LF.forkCard('ranged', 'bow', 'Bow', 'Ranged form: shoots at 2 or 3 cells.'),
  LF.newTileCard('spear', 'Spears', 'Spear tiles join the board: spearmen strike first.'),
  LF.newTileCard('shield', 'Shields', 'Shield tiles join the board: each bearer soaks a hit.'),
  LF.newTileCard('dragon', 'Horses', 'Horse tiles join the board: they charge the lane.', 2, 10),
  LF.newTileCard('hero', 'Hero', 'A few hero tiles join the board: a match calls a hero.', 1, 0),
  LF.rubbleFork('palisade', 'Palisade', 'Rubble forks: each point builds 2 wall, and attackers take 1.'),
  LF.rubbleFork('traps', 'Traps', 'Rubble forks: a match of 3 or more lays a trap in the lane.'),
  LF.moreCard('more_rubble', 'rubble', 'More rubble', 'One more rubble tile on the board.'),
  LF.moreCard('recruits', 'person', 'More soldiers', 'One more soldier tile on the board.'),
  LF.moreCard('armoury', 'sword', 'More melee', 'One more melee tile on the board.'),
  LF.moreCard('fletchers', 'bow', 'More ranged', 'One more ranged tile on the board.'),
  LF.moreCard('stables', 'dragon', 'More horses', 'One more horse tile on the board.'),
  LF.moreCard('more_shields', 'shield', 'More shields', 'One more shield tile on the board.'),
  LF.moreCard('more_spears', 'spear', 'More spears', 'One more spear tile on the board.')
].concat(['person', 'sword', 'bow', 'dragon', 'shield', 'spear'].map(LF.trimCard)).concat([LF.clearRubbleCard]);

LF.RELICS = [
  { id: 'sharp', relic: true, kinds: ['sword'], title: 'Sharper swords', text: 'Each melee holder hits for 2 more.', apply: function (run) { run.swordPower += 2; } },
  { id: 'longbows', relic: true, needs: ['bow'], title: 'Longbows', text: 'Each ranged holder shoots for 2 more.', apply: function (run) { run.bowPower += 2; } },
  { id: 'warhorses', relic: true, needs: ['dragon'], title: 'War horses', text: 'Every charge passes 2 more enemies.', apply: function (run) { run.chargeBonus += 2; } },
  { id: 'veterans', relic: true, kinds: [], title: 'Veterans', text: 'Every new squad gets 1 extra soldier.', apply: function (run) { run.squadBonus += 1; } },
  { id: 'hearth', relic: true, kinds: [], title: 'Hearth', text: 'Life cap rises by 1 and you regain 1 life.', apply: function (run) { run.maxLives += 1; run.lives += 1; } },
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
  { id: 'battlements', relic: true, needs: ['rubble'], title: 'Battlements', text: 'An enemy that hits a barricade takes a third of its strength back.', apply: function (run) { run.battlements = true; } },
  { id: 'mason', relic: true, needs: ['rubble'], title: 'Mason', text: 'A 2 by 2 of rubble matches and gives quadruple wall.', apply: function (run) { run.mason = true; } },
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

LF.FAMILY_LEAN = 8;

LF.FAMILY_CORE = {
  wall: function (run) { return run.weights.shield > 0 && run.weights.spear > 0; },
  horde: function (run) { return run.weights.person > 0; },
  cavalry: function (run) { return run.weights.dragon > 0; },
  skirmish: function (run) { return run.weights.bow > 0 && run.ranged !== 'rock'; },
  fort: function (run) { return run.weights.rubble > 0 && run.rubble !== 'pile'; },
  champion: function (run) { return run.weights.hero > 0; }
};

LF.MASTERY = {
  wall: { title: 'Iron wall', text: 'Shield bearers soak twice as many hits and spearmen strike first twice as hard.' },
  horde: { title: 'Swarm', text: 'Every squad gets 2 more soldiers and unarmed soldiers hit for 5.' },
  cavalry: { title: 'Thunder', text: 'Charges hit twice as hard and pass 3 more enemies.' },
  skirmish: { title: 'Rain of arrows', text: 'Every ranged holder shoots for double.' },
  fort: { title: 'Stronghold', text: 'Barricades take half damage from each enemy, hit back, and hold up to 24.' },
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
  lives: 5, maxLives: 5, weights: { person: 4, sword: 2, bow: 2, rubble: 2 },
  melee: 'stick', ranged: 'rock', rubble: 'pile',
  swordPower: 2, bowPower: 1, spearPower: 3, chargeBonus: 0, squadBonus: 0, squares: false,
  gateBonus: 0, bruteDelay: 0, firstHalf: false, turnsCut: 0, growthBonus: 0,
  crossguard: false, shieldWall: false, pike: false, stampede: false, volley: false, phalanx: false, horde: false,
  bulwark: false, lancers: false, quiver: false, warband: false, mason: false, banner: false, legend: false, battlements: false
};

if (typeof module !== 'undefined') module.exports = LF;
