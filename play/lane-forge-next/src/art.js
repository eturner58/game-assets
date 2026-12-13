/* LF.art - image loading with plain fallbacks, and the tables that map game kinds to art.
   Every table is keyed by a game id; an id that is missing falls back to a neutral entry, never an error. */
LF.art = (function () {
  var A = {};
  var imgs = {}, loaded = false, waiting = [];
  var BASE = 'assets/';

  A.SHEETS = { hero: 'hero-sheet', ogre: 'ogre-sheet', king: 'king-sheet' };

  /* kind of tile -> tile image name. A function gets the run so the weapon lines show their current form. */
  A.TILE_ART = {
    person: 'soldier',
    sword: function (run) { return run && run.melee ? run.melee : 'stick'; },
    bow: function (run) { return run && run.ranged ? run.ranged : 'rock'; },
    dragon: 'horse',
    shield: 'shield',
    spear: 'spear',
    rubble: function (run) { return run && run.rubble === 'palisade' ? 'palisade' : (run && run.rubble === 'traps' ? 'trap' : 'rubble'); },
    hero: 'hero'
  };

  /* strength tier of each tile form (1 quiet, 2 middle, 3 better); a form with no tier file falls back to the bright tile */
  A.TIER = { stick: 1, rock: 1, soldier: 1, rubble: 1, club: 2, sling: 2, shield: 2, spear: 2, horse: 2, palisade: 2, trap: 2, sword: 3, bow: 3, hero: 3 };
  /* tile kinds that go up to their elite (-t3) art when the run holds the kind's mastery or a relic that boosts the kind */
  A.ELITE_KINDS = { person: 1, shield: 1, spear: 1, dragon: 1 };
  A.MASTERY_KINDS = { wall: ['shield', 'spear'], horde: ['person'], cavalry: ['dragon'], skirmish: ['bow'], fort: ['rubble'], champion: ['hero'] };
  var eliteCache = { key: null, set: {} };

  /* simplest reliable test: a held relic lists the kind in its needs/kinds, or LF.masteryOf switches on a family whose core kinds include it */
  A.eliteSet = function (run) {
    var key, set = {}, m;
    if (!run || !run.relics) return set;
    key = run.relics.join(',') + '|' + run.weights.shield + run.weights.spear + run.weights.dragon + run.weights.person + run.weights.bow + run.weights.rubble + run.weights.hero + '|' + run.ranged + run.rubble;
    if (eliteCache.key === key) return eliteCache.set;
    LF.RELICS.forEach(function (r) {
      if (run.relics.indexOf(r.id) >= 0) LF.relicKinds(r).forEach(function (k) { set[k] = true; });
    });
    m = LF.masteryOf(run);
    Object.keys(A.MASTERY_KINDS).forEach(function (f) { if (m[f]) A.MASTERY_KINDS[f].forEach(function (k) { set[k] = true; }); });
    eliteCache = { key: key, set: set };
    return set;
  };

  A.formArt = function (form, elite) {
    var t = A.TIER[form];
    if (!t) return 'tiles/' + form;
    return 'tiles/' + form + '-t' + (elite && form !== 'hero' ? 3 : t);
  };

  /* the tile art a kind shows right now: tiered by form, elite where earned */
  A.tileArt = function (kind, run) {
    return A.formArt(A.tileName(kind, run), A.ELITE_KINDS[kind] && A.eliteSet(run)[kind]);
  };

  /* art with no file of its own stands in for the original bright tile; these two have only the generated rubble */
  A.brightOf = function (name) {
    if (name === 'tiles/palisade-t2' || name === 'tiles/trap-t2') return 'tiles/rubble';
    return name.replace(/-t\d$/, '');
  };

  /* kind of tile -> small icon name (same art as the tile, used in rows and badges) */
  A.ICON_ART = A.TILE_ART;

  A.RELIC_ICON = {
    sharp: 'relic-sharpening-stone', longbows: 'relic-longbow', warhorses: 'relic-war-saddle', veterans: 'relic-medal',
    hearth: 'relic-hearth', ram: 'relic-battering-ram', mud: 'relic-muddy-boots', scouts: 'relic-spyglass',
    watch: 'relic-hourglass', muster: 'relic-drum', crossguard: 'relic-crossguard', shieldwall: 'relic-shield-wall',
    pike: 'relic-pike-wall', stampede: 'relic-stampede', volley: 'relic-volley', phalanx: 'relic-phalanx', horde: 'relic-horde',
    /* no exact art for these: the nearest fitting icon stands in (listed in A.RELIC_ICON_NEAREST) */
    steadyaim: 'relic-spyglass', bulwark: 'shield', lancers: 'relic-pike-wall', quiver: 'relic-volley', warband: 'soldier',
    battlements: 'gate', mason: 'parts/palisade', banner: 'hero-helmet', legend: 'trophy'
  };
  A.RELIC_ICON_NEAREST = ['steadyaim', 'bulwark', 'lancers', 'quiver', 'warband', 'battlements', 'mason', 'banner', 'legend'];

  /* full art name of a relic's icon ('icons/...' unless the table names a path such as parts/palisade) */
  A.relicArt = function (id) {
    var n = A.RELIC_ICON[id] || 'relic-medal';
    return n.indexOf('/') >= 0 ? n : 'icons/' + n;
  };

  /* mastery family -> badge icon */
  A.MASTERY_ICON = { wall: 'icons/relic-shield-wall', horde: 'icons/relic-horde', cavalry: 'icons/relic-stampede', skirmish: 'icons/relic-volley', fort: 'parts/palisade', champion: 'tiles/hero' };

  /* relic id -> shape diagram: rows of tile kinds ('.' is empty) */
  A.RELIC_SHAPE = {
    crossguard: { kind: 'sword', rows: ['xxx', '.x.', '.x.'] },
    shieldwall: { kind: 'shield', rows: ['xx', 'xx'] },
    mason: { kind: 'rubble', rows: ['xx', 'xx'] },
    pike: { kind: 'spear', rows: ['x', 'x', 'x', 'x'] },
    stampede: { kind: 'dragon', rows: ['x.', 'x.', 'xx'] },
    volley: { kind: 'bow', rows: ['xxxx'] }
  };

  /* card kind -> corner symbol icon */
  A.CARD_SYMBOL = { fork: 'card-fork', new: 'card-lock', more: 'card-plus', trim: 'card-minus' };

  /* card id -> one or two words */
  A.CARD_WORD = {
    fork_club: 'Club', fork_sword: 'Sword', fork_sling: 'Sling', fork_bow: 'Bow',
    new_spear: 'Spears', new_shield: 'Shields', new_dragon: 'Horses', new_hero: 'Hero',
    fork_palisade: 'Palisade', fork_traps: 'Traps', more_rubble: 'Rubble', clear_rubble: 'No rubble',
    recruits: 'Soldiers', armoury: 'Melee', fletchers: 'Ranged', stables: 'Horses', more_shields: 'Shields', more_spears: 'Spears',
    trim_person: 'Soldiers', trim_sword: 'Melee', trim_bow: 'Ranged', trim_dragon: 'Horses', trim_shield: 'Shields', trim_spear: 'Spears'
  };
  A.RELIC_WORD = {
    sharp: 'Sharp', longbows: 'Longbows', warhorses: 'War horses', veterans: 'Veterans', hearth: 'Hearth', ram: 'Ram',
    mud: 'Muddy road', scouts: 'Scouts', watch: 'Short watch', muster: 'Slow muster', crossguard: 'Crossguard',
    shieldwall: 'Shield wall', pike: 'Pike', stampede: 'Stampede', volley: 'Volley', phalanx: 'Phalanx', horde: 'Horde',
    steadyaim: 'Steady aim', bulwark: 'Bulwark', lancers: 'Lancers', quiver: 'Quiver', warband: 'Warband',
    battlements: 'Battlements', mason: 'Mason', banner: 'Banner', legend: 'Legend'
  };

  /* card id -> art name where the default (tile of the card's kind, or the fork's weapon icon) is not the right picture */
  A.CARD_ICON = { fork_palisade: 'tiles/palisade-t2', fork_traps: 'tiles/trap-t2' };

  /* the art a card offers: a fork shows its new form's tier art, any other tile card the tile as the run now draws it */
  A.cardArt = function (card, run) {
    if (A.CARD_ICON[card.id]) return A.CARD_ICON[card.id];
    if (card.kind === 'fork' && card.id.indexOf('fork_') === 0) return A.formArt(card.id.slice(5), false);
    return A.tileArt(card.tile, run);
  };

  A.STOP_ICON = { gate: 'stop-battle', survive: 'stop-hold', elite: 'stop-elite', camp: 'stop-camp', boss: 'stop-boss' };
  A.BOSS = {
    ironhide: { sheet: 'ogre', icon: 'boss-ogre' },
    swarm: { sheet: 'king', icon: 'boss-goblin-king' },
    tower: { icon: 'boss-siege-tower' }
  };

  /* enemy kind -> how it is drawn. crowd: n goblins holding one of `helds`; sheet: one filmed figure. */
  A.ENEMY = {
    grunt: { icon: 'unit-grunt', helds: ['gsword', 'gclub'] },
    shieldgob: { icon: 'unit-shielded', helds: ['gshield'] },
    archer: { icon: 'unit-archer', helds: ['gbow'], hood: true },
    shielded: { icon: 'unit-shielded', helds: ['gshield', 'gsword'] },
    runner: { icon: 'unit-runner', helds: ['gsword'], lean: true },
    brute: { icon: 'unit-brute', helds: ['gclub'], big: 2.2, max: 1 }
  };
  A.ENEMY_FALLBACK = { icon: 'goblin-skull', helds: ['gsword'] };
  A.enemyOf = function (kind) { return A.ENEMY[kind] || A.ENEMY_FALLBACK; };

  /* figure held names for the squad's weapon slots; S and B follow the run's current forms */
  A.heldFor = function (slot, cfg) {
    if (slot === 'H') return 'shield';
    if (slot === 'L') return 'spear';
    if (slot === 'S') return (cfg && cfg.melee) || 'stick';
    if (slot === 'B') return (cfg && cfg.ranged) || 'rock';
    return 'none';
  };

  A.tileName = function (kind, run) {
    var t = A.TILE_ART[kind];
    return typeof t === 'function' ? t(run) : (t || kind);
  };

  /* art with no file: drawn once into a canvas in the cut-paper style, then used like any image */
  var GENERATED = {};
  var PAPER_INK = '#3b2f22';
  function paperBlob(cx, pts, fill) {
    var i;
    cx.beginPath();
    cx.moveTo(pts[0][0], pts[0][1]);
    for (i = 1; i < pts.length; i++) cx.lineTo(pts[i][0], pts[i][1]);
    cx.closePath();
    cx.fillStyle = fill;
    cx.fill();
    cx.lineWidth = 2.2;
    cx.lineJoin = 'round';
    cx.strokeStyle = PAPER_INK;
    cx.stroke();
  }
  function makeRubble() {
    var cv = document.createElement('canvas'), cx = cv.getContext('2d');
    cv.width = 160; cv.height = 150;
    paperBlob(cx, [[14, 138], [24, 96], [62, 82], [96, 98], [100, 138]], '#a89b86');
    paperBlob(cx, [[84, 140], [92, 84], [128, 66], [150, 98], [148, 140]], '#8f8372');
    paperBlob(cx, [[44, 92], [56, 46], [92, 34], [112, 66], [100, 94]], '#c3b7a0');
    paperBlob(cx, [[22, 100], [34, 82], [58, 86], [50, 104]], '#d7ccb6');
    cx.strokeStyle = 'rgba(59,47,34,0.45)';
    cx.lineWidth = 1.6;
    cx.beginPath();
    cx.moveTo(62, 82); cx.lineTo(70, 104); cx.moveTo(92, 84); cx.lineTo(84, 118); cx.moveTo(110, 70); cx.lineTo(118, 96);
    cx.stroke();
    return cv;
  }
  function makeTrap() {
    var cv = document.createElement('canvas'), cx = cv.getContext('2d'), i;
    cv.width = 160; cv.height = 160;
    paperBlob(cx, [[14, 130], [30, 98], [130, 98], [146, 130]], '#8a6a3c');
    for (i = 0; i < 4; i++) paperBlob(cx, [[26 + i * 30, 100], [40 + i * 30, 36], [54 + i * 30, 100]], '#d9d2c6');
    return cv;
  }
  GENERATED['tiles/rubble'] = makeRubble;
  GENERATED['icons/trap'] = makeTrap;
  var genUrl = {};
  A.generated = function (name) { return !!GENERATED[name]; };

  A.src = function (name) {
    if (GENERATED[name]) {
      if (!genUrl[name]) genUrl[name] = GENERATED[name]().toDataURL('image/png');
      return genUrl[name];
    }
    return BASE + name + '.png';
  };

  A.img = function (name) {
    var im = imgs[name];
    return im && im.complete && im.naturalWidth > 0 ? im : null;
  };

  /* draw an image, or a plain rounded block in `colour` when the image is missing */
  A.draw = function (ctx, name, x, y, w, h, colour) {
    var im = A.img(name) || (/-t\d$/.test(name) ? A.img(A.brightOf(name)) : null);
    if (im) {
      try { ctx.drawImage(im, x, y, w, h); return; } catch (e) { /* fall through to the plain shape */ }
    }
    ctx.fillStyle = colour || '#b9a98a';
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) / 2.4, 0, Math.PI * 2);
    ctx.fill();
  };

  A.tileColour = function (kind) {
    var t = LF.TILES.filter(function (x) { return x.id === kind; })[0];
    return t ? t.tint : '#d8ccb0';
  };

  function manifest() {
    var names = ['bg-battle', 'bg-board', 'bg-map', 'title'], k;
    ['starburst', 'ribbon', 'confetti-streamer', 'spark-star', 'confetti-chip-blue', 'confetti-chip-green', 'confetti-curl-pink', 'confetti-dot-gold', 'confetti-star-gold', 'spark-burst'].forEach(function (n) { names.push('fx/' + n); });
    Object.keys(A.TIER).forEach(function (f) {
      names.push('tiles/' + f + '-t' + A.TIER[f]);
      if (A.TIER[f] < 3 && (f === 'soldier' || f === 'shield' || f === 'spear' || f === 'horse')) names.push('tiles/' + f + '-t3');
    });
    ['stick', 'club', 'sword', 'rock', 'sling', 'bow', 'spear', 'shield', 'soldier', 'horse', 'hero'].forEach(function (n) { names.push('tiles/' + n); });
    names.push('tiles/rubble', 'icons/trap', 'parts/palisade');
    var icons = ['stick', 'club', 'sword', 'rock', 'sling', 'bow', 'spear', 'shield', 'soldier', 'horse', 'heart', 'campfire',
      'goblin-skull', 'gate', 'trophy', 'stop-battle', 'stop-hold', 'stop-elite', 'stop-camp', 'stop-boss', 'boss-ogre',
      'boss-goblin-king', 'boss-siege-tower', 'card-plus', 'card-minus', 'card-fork', 'card-lock', 'unit-grunt', 'unit-archer',
      'unit-brute', 'unit-runner', 'unit-shielded', 'hero-helmet'];
    for (k in A.RELIC_ICON) if (A.RELIC_ICON[k].indexOf('/') < 0) icons.push(A.RELIC_ICON[k]);
    icons.forEach(function (n) { if (names.indexOf('icons/' + n) < 0) names.push('icons/' + n); });
    return names;
  }

  /* kit icon names are used bare (e.g. 'heart'); files live under icons/ */
  A.icon = function (name) { return 'icons/' + name; };
  A.tile = function (name) { return 'tiles/' + name; };

  A.load = function (done) {
    var list = manifest(), left, finished = false;
    function finish() {
      if (finished) return;
      finished = true;
      loaded = true;
      waiting.forEach(function (f) { f(); });
      waiting = [];
    }
    left = list.length + 1 + Object.keys(A.SHEETS).length;
    function one() { if (--left === 0) finish(); }
    list.forEach(function (name) {
      var im = new Image();
      im.onload = one;
      im.onerror = one;
      im.src = A.src(name);
      imgs[name] = im;
    });
    Object.keys(A.SHEETS).forEach(function (key) {
      var im = LF.puppets.addSheet(key, A.src(A.SHEETS[key]));
      im.onload = one;
      im.onerror = one;
    });
    LF.puppets.load(BASE, one);
    setTimeout(finish, 10000);
    if (done) A.whenReady(done);
  };

  A.whenReady = function (fn) {
    if (loaded) fn();
    else waiting.push(fn);
  };

  A.ready = function () { return loaded; };

  /* true when every puppet part decoded; if not, figures fall back to plain shapes */
  A.partsOk = function () {
    var p = LF.puppets.parts, k;
    for (k in p) if (!(p[k].complete && p[k].naturalWidth > 0)) return false;
    return true;
  };

  return A;
})();
