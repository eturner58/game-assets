/* LF.art - image loading with plain fallbacks, and the tables that map game kinds to art.
   Every table is keyed by a game id; an id that is missing falls back to a neutral entry, never an error. */
LF.art = (function () {
  var A = {};
  var imgs = {}, loaded = false, waiting = [];
  var BASE = 'assets/';

  A.SHEETS = { hero: 'hero-sheet' };

  /* kind of tile -> tile image name. A function gets the run so the weapon lines show their current form. */
  A.TILE_ART = {
    person: 'soldier',
    sword: function (run) { return run && run.melee ? run.melee : 'stick'; },
    bow: function (run) { return run && run.ranged ? run.ranged : 'rock'; },
    dragon: 'horse',
    shield: 'shield',
    spear: 'spear',
    rubble: 'rubble',
    hero: 'hero'
  };

  /* starter tile kinds whose -t1 art may be absent: named in PRESENT_TILES once the file is in assets/tiles, otherwise the bright-tile / disc fallback draws */
  A.OPTIONAL_TILES = { weeds: 1, scrap: 1, mud: 1, grave: 1, ember: 1 };
  A.PRESENT_TILES = ['weeds', 'scrap', 'mud', 'grave', 'ember'];

  /* strength tier of each tile form (1 quiet, 2 middle, 3 better); a form with no tier file falls back to the bright tile */
  A.TIER = { weeds: 1, scrap: 1, mud: 1, grave: 1, ember: 1, stick: 1, rock: 1, soldier: 1, rubble: 1, club: 2, sling: 2, shield: 2, spear: 2, horse: 2, stakes: 2, palisade: 2, wall: 2, bricks: 3, sword: 3, bow: 3, hero: 3 };
  /* tile kinds that go up to their elite (-t3) art when the run holds the kind's mastery or a relic that boosts the kind */
  A.ELITE_KINDS = { person: 1, shield: 1, spear: 1, dragon: 1 };
  A.MASTERY_KINDS = { wall: ['shield', 'spear'], horde: ['person'], cavalry: ['dragon'], skirmish: ['bow'], fort: ['sword', 'bow'], champion: ['hero'] };
  var eliteCache = { key: null, set: {} };

  /* simplest reliable test: a held relic lists the kind in its needs/kinds, or LF.masteryOf switches on a family whose core kinds include it */
  A.eliteSet = function (run) {
    var key, set = {}, m;
    if (!run || !run.relics) return set;
    key = run.relics.join(',') + '|' + run.weights.shield + run.weights.spear + run.weights.dragon + run.weights.person + run.weights.bow + run.weights.hero + '|' + run.ranged + run.melee;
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

  /* art with no file of its own stands in for the original bright tile */
  A.brightOf = function (name) {
    return name.replace(/-t\d$/, '');
  };

  /* base forms have tile art but no small icon: the stick and rock icons stand in (fallbacks: stakes, palisade -> stick; wall, bricks -> rock) */
  A.ICON_FALLBACK = { stakes: 'stick', palisade: 'stick', wall: 'rock', bricks: 'rock' };
  A.iconName = function (name) { return A.ICON_FALLBACK[name] || name; };

  /* kind of tile -> small icon name (same art as the tile, used in rows and badges) */
  A.ICON_ART = A.TILE_ART;

  A.RELIC_ICON = {
    sharp: 'relic-sharpening-stone', longbows: 'relic-longbow', warhorses: 'relic-war-saddle', veterans: 'relic-medal',
    hearth: 'relic-hearth', spyglass: 'relic-spyglass', ram: 'relic-battering-ram', mud: 'relic-muddy-boots', scouts: 'goblin-skull',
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
    mason: { kind: 'sword', rows: ['xx', 'xx'] },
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
    fork_stakes: 'Stakes', fork_palisade: 'Palisade', fork_wall: 'Wall', fork_bricks: 'Bricks',
    recruits: 'Soldiers', armoury: 'Melee', fletchers: 'Ranged', stables: 'Horses', more_shields: 'Shields', more_spears: 'Spears',
    clear_weeds: 'Clear weeds', clear_mud: 'Clear mud', clear_scrap: 'Clear scrap',
    trim_person: 'Soldiers', trim_sword: 'Melee', trim_bow: 'Ranged', trim_dragon: 'Horses', trim_shield: 'Shields', trim_spear: 'Spears'
  };
  A.RELIC_WORD = {
    sharp: 'Sharp', longbows: 'Longbows', warhorses: 'War horses', veterans: 'Veterans', hearth: 'Hearth', ram: 'Ram',
    mud: 'Muddy road', spyglass: 'Spyglass', scouts: 'Scouts', watch: 'Short watch', muster: 'Slow muster', crossguard: 'Crossguard',
    shieldwall: 'Shield wall', pike: 'Pike', stampede: 'Stampede', volley: 'Volley', phalanx: 'Phalanx', horde: 'Horde',
    steadyaim: 'Steady aim', bulwark: 'Bulwark', lancers: 'Lancers', quiver: 'Quiver', warband: 'Warband',
    battlements: 'Battlements', mason: 'Mason', banner: 'Banner', legend: 'Legend'
  };

  /* card id -> art name where the default (tile of the card's kind, or the fork's weapon icon) is not the right picture */
  A.CARD_ICON = {};

  /* the art a card offers: a fork shows its new form's tier art, any other tile card the tile as the run now draws it */
  A.cardArt = function (card, run) {
    if (A.CARD_ICON[card.id]) return A.CARD_ICON[card.id];
    if (card.kind === 'fork' && card.id.indexOf('fork_') === 0) return A.formArt(card.id.slice(5), false);
    return A.tileArt(card.tile, run);
  };

  A.REWARD_ICON = { card: 'icons/reward-card', relic: 'icons/relic-medal', camp: 'icons/campfire', win: 'icons/trophy' };
  A.STOP_ICON = { gate: 'stop-battle', survive: 'stop-hold', elite: 'stop-elite', camp: 'stop-camp', boss: 'stop-boss' };
  A.BOSS = {
    ironhide: { sprite: 'boss-ironhide', icon: 'boss-ogre' },
    swarm: { sprite: 'boss-swarm', icon: 'boss-goblin-king' },
    tower: { sprite: 'boss-tower', icon: 'boss-siege-tower' },
    greatshaman: { sprite: 'boss-shaman', icon: 'stop-boss' }
  };

  /* ---------- sprites: one picture per pose, drawn at body height / 192 so a weapon taller than the body keeps its size ---------- */
  var BODY = 192;
  A.BODY = BODY;
  A.ENEMY_SPRITES = {};
  A.SOLDIER_SPRITES = {};
  A.BASE_SPRITES = {};
  A.SHADOW = null;

  function poseOf(dir, file, size, anchor) {
    var im = new Image();
    im.src = BASE + dir + file;
    return { im: im, w: size[0], h: size[1], ax: anchor[0], ay: anchor[1] };
  }
  function figSet(dir, def) {
    var set = { faction: def.faction || null, poses: {}, files: def.files };
    Object.keys(def.files).forEach(function (pose) { set.poses[pose] = poseOf(dir, def.files[pose], def.size[pose], def.foot_anchor[pose]); });
    return set;
  }
  A.ready1 = function (p) { return !!(p && p.im.complete && p.im.naturalWidth > 0); };

  /* the art kind of an enemy: the rubble thrower has its own figure; a kind with no sprite uses its faction's plain one */
  A.enemyArtKind = function (kind, throws, curse) {
    var f;
    if (kind === 'shaman') return curse === 'ember' ? 'shaman-imp' : 'shaman';
    if (kind === 'greatshaman') return 'boss-shaman';
    if (throws) return 'rubbler';
    if (kind === 'rubble') return 'rubbler';
    if (A.ENEMY_SPRITES[kind]) return kind;
    f = LF.ENEMIES[kind] && LF.ENEMIES[kind].faction;
    return f === 'imp' ? 'imp' : 'grunt';
  };
  A.enemySprite = function (obj) {
    var s = A.ENEMY_SPRITES[A.enemyArtKind(obj.kind, obj.throws, obj.curse)];
    return s && A.ready1(s.poses.idle) ? s : null;
  };
  /* png name (no extension) of an enemy's idle picture, for img elements */
  A.enemyIdleName = function (kind, throws) {
    var s = A.ENEMY_SPRITES[A.enemyArtKind(kind, throws)];
    return s ? 'enemies/' + s.files.idle.replace(/\.png$/, '') : 'icons/goblin-skull';
  };

  /* the soldier variant a squad figure shows: weapon form and shield. slot H is a shield with no weapon, P an unarmed soldier */
  A.soldierVariant = function (slot, shield, cfg) {
    var m = (cfg && cfg.melee) || 'stick', r = (cfg && cfg.ranged) || 'rock', v;
    if (slot === 'H') return 'shield';
    if (slot === 'P') return 'bare';
    if (slot === 'L') v = 'spear';
    else if (slot === 'B') return r === 'bow' ? 'bow' : 'sling';
    else v = m === 'sword' ? 'sword' : (m === 'club' ? 'club' : 'bare');
    if (!shield) return v;
    return v === 'bare' ? 'shield' : v + '-shield';
  };

  /* count an image once its load settles; a failed load is retried once with a cache-busting query before it counts */
  function settle(im, one) {
    var retried = false;
    im.onload = one;
    im.onerror = function () {
      var url = im.src;
      if (retried || !url) { one(); return; }
      retried = true;
      im.src = url + (url.indexOf('?') < 0 ? '?' : '&') + 'retry=' + Date.now();
    };
  }

  function loadSprites(done) {
    var left = 1, finished = false;
    function one() { if (--left === 0 && !finished) { finished = true; done(); } }
    function track(im) { left++; settle(im, one); }
    function index(dir, each) {
      left++;
      fetch(BASE + dir + 'index.json').then(function (r) { return r.json(); }).then(function (m) { each(m); one(); }).catch(one);
    }
    index('enemies/', function (m) {
      Object.keys(m).forEach(function (kind) {
        var set = figSet('enemies/', m[kind]);
        Object.keys(set.poses).forEach(function (p) { track(set.poses[p].im); });
        A.ENEMY_SPRITES[kind] = set;
      });
      A.SHADOW = new Image();
      track(A.SHADOW);
      A.SHADOW.src = BASE + 'enemies/shadow.png';
    });
    index('soldiers/', function (m) {
      Object.keys(m).forEach(function (kind) {
        var set = figSet('soldiers/', m[kind]);
        Object.keys(set.poses).forEach(function (p) { track(set.poses[p].im); });
        A.SOLDIER_SPRITES[kind] = set;
      });
    });
    index('base/', function (m) {
      Object.keys(m).forEach(function (key) {
        var d = m[key], p = poseOf('base/', d.file, d.size, d.foot_anchor);
        track(p.im);
        A.BASE_SPRITES[key] = p;
      });
    });
    one();
  }

  /* draw one pose with its feet at (x, y). The files already hold each figure's relative size (a hero is 1.6 bodies tall, a giant 2.2),
     so one scale of body / 192 fits them all. Returns false when the picture is not loaded */
  A.drawPose = function (ctx, p, x, y, body, sx, sy) {
    var k = body / BODY;
    if (!A.ready1(p)) return false;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx || 1, sy || 1);
    ctx.drawImage(p.im, -p.ax * k, -p.ay * k, p.w * k, p.h * k);
    ctx.restore();
    return true;
  };
  /* an enemy's idle picture fitted into a w by h box at (x, y), for small marks */
  A.drawEnemyFit = function (ctx, kind, throws, x, y, w, h, curse) {
    var set = A.ENEMY_SPRITES[A.enemyArtKind(kind, throws, curse)], p = set && set.poses.idle, k;
    if (!A.ready1(p)) return false;
    k = Math.min(w / p.w, h / p.h);
    ctx.drawImage(p.im, x + (w - p.w * k) / 2, y + (h - p.h * k), p.w * k, p.h * k);
    return true;
  };
  A.drawShadow = function (ctx, x, y, w, alpha) {
    var im = A.SHADOW, h;
    if (!im || !im.complete || im.naturalWidth <= 0) return;
    h = w * im.naturalHeight / im.naturalWidth;
    ctx.save();
    ctx.globalAlpha *= alpha === undefined ? 0.6 : alpha;
    ctx.drawImage(im, x - w / 2, y - h / 2, w, h);
    ctx.restore();
  };

  /* figure held names for the squad's weapon slots; S and B follow the run's current forms */
  A.heldFor = function (slot, cfg) {
    if (slot === 'H') return 'shield';
    if (slot === 'L') return 'spear';
    if (slot === 'S') return A.iconName((cfg && cfg.melee) || 'stick');
    if (slot === 'B') return A.iconName((cfg && cfg.ranged) || 'rock');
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
  /* tile art for the base forms that have no file: sharpened stakes, a stone wall, quarried bricks (cut-paper, drawn once) */
  function tileBase(cx, fill) {
    paperBlob(cx, [[8, 20], [152, 20], [152, 140], [8, 140]], fill);
  }
  function makeStakes() {
    var cv = document.createElement('canvas'), cx = cv.getContext('2d'), i;
    cv.width = 160; cv.height = 150;
    tileBase(cx, '#c9a96a');
    for (i = 0; i < 5; i++) {
      paperBlob(cx, [[24 + i * 24, 128], [24 + i * 24, 58 + (i % 2) * 10], [34 + i * 24, 26 + (i % 2) * 10], [44 + i * 24, 58 + (i % 2) * 10], [44 + i * 24, 128]], i % 2 ? '#8a5a2b' : '#a8723a');
    }
    return cv;
  }
  function makeWall() {
    var cv = document.createElement('canvas'), cx = cv.getContext('2d'), r, c, x;
    cv.width = 160; cv.height = 150;
    tileBase(cx, '#b8b2a4');
    for (r = 0; r < 4; r++) for (c = 0; c < 3; c++) {
      x = 18 + c * 42 + (r % 2 ? 20 : 0);
      paperBlob(cx, [[x, 34 + r * 26], [x + 38, 34 + r * 26], [x + 38, 58 + r * 26], [x, 58 + r * 26]], (r + c) % 2 ? '#8f8a7e' : '#a39d8f');
    }
    return cv;
  }
  function makeBricks() {
    var cv = document.createElement('canvas'), cx = cv.getContext('2d'), r, c, x;
    cv.width = 160; cv.height = 150;
    tileBase(cx, '#c2907a');
    for (r = 0; r < 4; r++) for (c = 0; c < 3; c++) {
      x = 14 + c * 44 + (r % 2 ? 22 : 0);
      paperBlob(cx, [[x, 32 + r * 26], [x + 40, 32 + r * 26], [x + 40, 54 + r * 26], [x, 54 + r * 26]], (r + c) % 2 ? '#a8523a' : '#c0654a');
    }
    paperBlob(cx, [[10, 20], [150, 20], [150, 30], [10, 30]], '#f2b705');
    return cv;
  }
  GENERATED['tiles/rubble'] = makeRubble;
  GENERATED['tiles/stakes-t2'] = makeStakes;
  GENERATED['tiles/wall-t2'] = makeWall;
  GENERATED['tiles/bricks-t3'] = makeBricks;
  GENERATED['icons/horns'] = function () {
    var cv = document.createElement('canvas'), cx = cv.getContext('2d');
    cv.width = 80; cv.height = 80;
    paperBlob(cx, [[14, 70], [10, 40], [18, 10], [36, 36], [40, 60]], '#d9443a');
    paperBlob(cx, [[66, 70], [70, 40], [62, 10], [44, 36], [40, 60]], '#d9443a');
    paperBlob(cx, [[26, 74], [40, 50], [54, 74]], '#7a1f1a');
    return cv;
  };
  var genUrl = {};
  A.generated = function (name) { return !!GENERATED[name]; };

  A.src = function (name) {
    if (GENERATED[name]) {
      if (!genUrl[name]) genUrl[name] = GENERATED[name]().toDataURL('image/png');
      return genUrl[name];
    }
    return BASE + name + '.png';
  };

  /* hostile tiles whose icon sat too close to its own face: the face colour is recoloured in code (texture kept) so the icon reads at 3:1 or better */
  var FACE_TINT = {
    'tiles/rubble-t1': { face: [191, 162, 141], to: [238, 226, 210] },
    'tiles/grave-t1': { face: [68, 58, 74], to: [32, 26, 38] },
    'tiles/scrap-t1': { face: [157, 65, 52], to: [92, 36, 28] }
  };
  var tinted = {};

  function tintFace(im, spec) {
    var cv = document.createElement('canvas'), g, d, i, f = spec.face, t = spec.to, dist, w, k;
    cv.width = im.naturalWidth;
    cv.height = im.naturalHeight;
    g = cv.getContext('2d');
    try {
      g.drawImage(im, 0, 0);
      d = g.getImageData(0, 0, cv.width, cv.height);
    } catch (e) { return im; }
    for (i = 0; i < d.data.length; i += 4) {
      if (d.data[i + 3] === 0) continue;
      dist = Math.sqrt(Math.pow(d.data[i] - f[0], 2) + Math.pow(d.data[i + 1] - f[1], 2) + Math.pow(d.data[i + 2] - f[2], 2));
      w = dist <= 22 ? 1 : (dist >= 52 ? 0 : (52 - dist) / 30);
      if (w === 0) continue;
      for (k = 0; k < 3; k++) d.data[i + k] = Math.max(0, Math.min(255, d.data[i + k] + w * (d.data[i + k] * t[k] / f[k] - d.data[i + k])));
    }
    g.putImageData(d, 0, 0);
    return cv;
  }

  A.img = function (name) {
    var im = imgs[name];
    if (!(im && im.complete && im.naturalWidth > 0)) return null;
    if (FACE_TINT[name]) {
      if (!tinted[name]) tinted[name] = tintFace(im, FACE_TINT[name]);
      return tinted[name];
    }
    return im;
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
    ['fuse-3', 'fuse-2', 'fuse-1', 'curse-bolt', 'ember-wisp', 'curse-lifted', 'weed-idle', 'weed-sprout', 'weed-gasp', 'weed-squashed', 'weed-death-1', 'weed-death-2', 'petal-burst'].forEach(function (n) { names.push('fx/' + n); });
    ['starburst', 'ribbon', 'confetti-streamer', 'spark-star', 'confetti-chip-blue', 'confetti-chip-green', 'confetti-curl-pink', 'confetti-dot-gold', 'confetti-star-gold', 'spark-burst'].forEach(function (n) { names.push('fx/' + n); });
    Object.keys(A.TIER).forEach(function (f) {
      if (A.generated('tiles/' + f + '-t' + A.TIER[f]) || (A.OPTIONAL_TILES[f] && A.PRESENT_TILES.indexOf(f) < 0)) return;
      names.push('tiles/' + f + '-t' + A.TIER[f]);
      if (A.TIER[f] < 3 && (f === 'soldier' || f === 'shield' || f === 'spear' || f === 'horse')) names.push('tiles/' + f + '-t3');
    });
    ['stick', 'club', 'sword', 'rock', 'sling', 'bow', 'spear', 'shield', 'soldier', 'horse', 'hero'].forEach(function (n) { names.push('tiles/' + n); });
    names.push('base/post-tall', 'base/post-short', 'tiles/rubble', 'tiles/stakes-t2', 'tiles/wall-t2', 'tiles/bricks-t3', 'icons/horns', 'parts/palisade');
    var icons = ['stick', 'club', 'sword', 'rock', 'sling', 'bow', 'spear', 'shield', 'soldier', 'horse', 'heart', 'campfire',
      'goblin-skull', 'gate', 'trophy', 'stop-battle', 'stop-hold', 'stop-elite', 'stop-camp', 'stop-boss', 'boss-ogre',
      'boss-goblin-king', 'boss-siege-tower', 'card-plus', 'card-minus', 'card-fork', 'card-lock', 'hero-helmet'];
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
    left = list.length + 2 + Object.keys(A.SHEETS).length;
    function one() { if (--left === 0) finish(); }
    list.forEach(function (name) {
      var im = new Image();
      settle(im, one);
      im.src = A.src(name);
      imgs[name] = im;
    });
    Object.keys(A.SHEETS).forEach(function (key) {
      var im = LF.puppets.addSheet(key, A.src(A.SHEETS[key]));
      settle(im, one);
    });
    LF.puppets.load(BASE, one);
    loadSprites(one);
    setTimeout(finish, 10000);
    if (done) A.whenReady(done);
  };

  A.whenReady = function (fn) {
    if (loaded) fn();
    else waiting.push(fn);
  };

  A.ready = function () { return loaded; };

  return A;
})();
