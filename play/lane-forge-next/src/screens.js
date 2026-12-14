(function () {
  var A = LF.art;
  var panel = document.getElementById('panel');
  var panelCard = panel.querySelector('.card');
  var params = new URLSearchParams(location.search);

  var seedParam = params.get('seed');
  var seed = (seedParam !== null && seedParam.trim() !== '' && isFinite(Number(seedParam)))
    ? Number(seedParam) : Math.floor(Math.random() * 1e9);
  var autoParam = params.get('auto');
  var auto = (autoParam === 'greedy' || autoParam === 'random') ? autoParam : null;
  var RUN = LF.newRun(seed);
  if (params.get('kit') === 'all') {
    RUN.weights.dragon = 2;
    RUN.weights.shield = 2;
    RUN.weights.spear = 2;
    LF.MAP.depth.forEach(function (row) { row.archerFrom = 2; row.archerEvery = 2; });
    Object.assign(LF.MAP.elite, { archerSooner: 0, archerFirst: 2, archerFirstEvery: 2 });
    Object.assign(LF.MAP.boss, { archerFrom: 2, archerEvery: 2 });
  }
  window.RUN = RUN;
  var G = LF.newGame(seed, { type: 'survive' });
  window.G = G;
  LF.ui.startBattleView(G);

  var ROW_H = 84, STOP_H = 52, MAP_PAD = 104, MAP_W = 340, MAP_TAIL = 190;
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var PLAIN = 'data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 10 10%27%3E%3Ccircle cx=%275%27 cy=%275%27 r=%274%27 fill=%27%23b9a98a%27/%3E%3C/svg%3E';

  function panelShowing() { return panel.classList.contains('show'); }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /* an image that shows a plain disc instead of erroring when its file is missing */
  function img(name, cls) {
    var im = el('img', cls || '');
    im.alt = '';
    im.onerror = function () {
      var alt = /-t\d$/.test(name) ? A.brightOf(name) : null;
      im.onerror = function () { im.onerror = null; im.src = PLAIN; };
      if (alt) im.src = A.src(alt); else im.src = PLAIN;
    };
    im.src = A.src(name);
    return im;
  }
  function icon(name, cls) { return img('icons/' + name, cls); }
  function tileIcon(kind, cls) { return img(A.tileArt(kind, RUN), cls); }

  function button(id, label, onTap, cls) {
    var b = el('button', 'btn' + (cls ? ' ' + cls : ''), label);
    b.id = id;
    b.type = 'button';
    b.addEventListener('click', onTap);
    return b;
  }

  function goButton(id, onTap) {
    var b = button(id, '', onTap);
    b.setAttribute('aria-label', 'Continue');
    b.appendChild(el('span', 'go'));
    return b;
  }

  function showCard(nodes, cardClass, panelClass) {
    while (panelCard.firstChild) panelCard.removeChild(panelCard.firstChild);
    panelCard.className = cardClass ? 'card ' + cardClass : 'card';
    panel.className = 'show' + (panelClass ? ' ' + panelClass : '');
    panel.style.backgroundImage = panelClass === 'title' ? 'url(' + A.src('title') + ')' : '';
    nodes.forEach(function (node) { panelCard.appendChild(node); });
    panelCard.scrollTop = 0;
  }

  function beginBattle() { panel.classList.remove('show'); }

  function head(name) {
    var h = el('div', 'head');
    h.appendChild(icon(name));
    return h;
  }

  function stat(iconName, text) {
    var s = el('span', 'stat');
    s.appendChild(icon(iconName));
    s.appendChild(el('span', '', text));
    return s;
  }

  /* the yard: six small column bars, one per lane, each as tall as the spaces it has left; hot marks the column that was lost */
  function yardRow(heights, hot) {
    var row = el('div', 'yard');
    heights.forEach(function (h, i) {
      var bar = el('span', 'ybar' + (h <= 0 ? ' zero' : (h <= 2 ? ' low' : '')) + (i === hot ? ' hot' : '')), fill = el('i');
      fill.style.height = Math.max(0, Math.min(100, h / LF.YARD_MAX * 100)) + '%';
      bar.appendChild(fill);
      row.appendChild(bar);
    });
    row.appendChild(el('b', '', String(LF.yardTotal(heights))));
    return row;
  }

  var IMP_KINDS = { imp: 1, flyer: 1, runner: 1, demon: 1 };
  /* the enemy kind a card answers: the weakness this seed presses that lists the card as a patch */
  function answerKind(card) {
    var pressed = LF.pressedWeaknesses(RUN), found = null;
    Object.keys(LF.WEAKNESS).forEach(function (b) {
      var w = LF.WEAKNESS[b];
      if (w.patches.indexOf(card.id) < 0) return;
      if (!found || pressed.indexOf(w.id) >= 0) found = w.id;
    });
    return found;
  }
  /* a round mark showing the enemy's sprite (the head for the two giants); kind 'rubble' is the rubble thrower */
  function enemyMark(kind, cls) {
    var m = el('span', 'emark ' + (cls || '') + (IMP_KINDS[kind] ? ' imp' : '') + (kind === 'brute' || kind === 'demon' ? ' head' : ''));
    m.style.backgroundImage = 'url(' + A.src(A.enemyIdleName(kind)) + ')';
    return m;
  }

  /* ---------- mastery: a family switches on when two of its relics are held and the board matches its core ---------- */
  function masterySet() {
    var m = LF.masteryOf(RUN), out = {};
    Object.keys(LF.FAMILIES).forEach(function (f) { out[f] = !!m[f]; });
    return out;
  }

  function showMasteryBanner(family) {
    var info = LF.MASTERY[family], b, old = document.getElementById('mastery-banner');
    if (!info) return;
    if (old) old.remove();
    b = el('div', 'mastery-banner');
    b.id = 'mastery-banner';
    b.appendChild(img(A.MASTERY_ICON[family] || 'icons/relic-medal'));
    b.appendChild(el('b', '', 'Mastery: ' + info.title));
    b.appendChild(el('span', '', info.text));
    document.body.appendChild(b);
    setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 3200);
  }
  LF.ui.masteryBanner = showMasteryBanner;

  /* ---------- a tile kind changes form: the old tile flips, a starburst opens, the new tile lands in confetti (about 1.2 s at Full speed) ---------- */
  var REVEAL_BITS = ['confetti-chip-blue', 'confetti-chip-green', 'confetti-curl-pink', 'confetti-dot-gold', 'confetti-star-gold', 'confetti-streamer', 'spark-star'];

  function artSnapshot() {
    var out = {};
    LF.heldKinds(RUN).forEach(function (k) { out[k] = A.tileArt(k, RUN); });
    return out;
  }

  function artChange(before) {
    var kinds = Object.keys(before), i;
    for (i = 0; i < kinds.length; i++) if (A.tileArt(kinds[i], RUN) !== before[kinds[i]]) return { from: before[kinds[i]], to: A.tileArt(kinds[i], RUN) };
    return null;
  }

  function showReveal(from, to, done) {
    var k = 1 / Math.max(0.25, LF.choreo.T.laneSpeed), stage = el('div', 'reveal'), oldT = img(from, 'rt old'), newT = img(to, 'rt new'), burst = img('fx/starburst', 'burst'), i, bit, a, finished = false;
    function anim(node, name, dur, delay) {
      node.style.animationName = name;
      node.style.animationDuration = (dur * k).toFixed(3) + 's';
      node.style.animationDelay = (delay * k).toFixed(3) + 's';
    }
    anim(burst, 'rv-burst', 0.9, 0.25);
    anim(oldT, 'rv-flip', 0.3, 0);
    anim(newT, 'rv-land', 0.5, 0.3);
    stage.appendChild(burst);
    stage.appendChild(oldT);
    stage.appendChild(newT);
    for (i = 0; i < 18; i++) {
      bit = img('fx/' + REVEAL_BITS[i % REVEAL_BITS.length], 'bit');
      a = i / 18 * Math.PI * 2 + (i % 3) * 0.2;
      bit.style.setProperty('--dx', Math.round(Math.cos(a) * (80 + (i % 4) * 14)) + 'px');
      bit.style.setProperty('--dy', Math.round(Math.sin(a) * (70 + (i % 3) * 14) + 40) + 'px');
      bit.style.setProperty('--r', (i * 47 % 360) + 'deg');
      anim(bit, 'rv-bit', 0.8, 0.42);
      stage.appendChild(bit);
    }
    function finish() {
      if (finished) return;
      finished = true;
      done();
    }
    stage.addEventListener('click', finish);
    showCard([stage], 'bare reveal-card');
    setTimeout(finish, 1200 * k + 250);
  }
  LF.ui.tileReveal = function (from, to, done) { showReveal(from, to, done || function () {}); };

  function afterPick(before, art0) {
    var change = artChange(art0);
    if (change) showReveal(change.from, change.to, function () { showMap(); announceNew(before); });
    else { showMap(); announceNew(before); }
  }

  function announceNew(before) {
    var now = masterySet(), fresh = Object.keys(now).filter(function (f) { return now[f] && !before[f]; });
    if (fresh.length) showMasteryBanner(fresh[0]);
  }

  /* ---------- upgrade cards: icon first, a corner symbol, at most two words, one line behind "?" or a long press ---------- */
  function twoWords(text) { return String(text).split(' ').slice(0, 2).join(' '); }

  function cardView(card) {
    var v = { kind: card.relic ? 'relic' : card.kind, text: card.text };
    if (card.clear) v.text = LF.tileLabel(card.tile) + ' tiles leave the board for good, and ' + LF.CLEAR_SOLDIERS + ' more soldier tiles join.';
    if (card.relic) {
      v.iconName = A.relicArt(card.id);
      v.word = A.RELIC_WORD[card.id] || twoWords(card.title);
      v.shape = A.RELIC_SHAPE[card.id] || null;
    } else {
      v.iconName = A.cardArt(card, RUN);
      v.sym = A.CARD_SYMBOL[card.kind] || null;
      v.word = A.CARD_WORD[card.id] || twoWords(card.title);
    }
    return v;
  }

  function shapeNode(shape) {
    var g = el('div', 'shape'), maxW = 0;
    shape.rows.forEach(function (r) { maxW = Math.max(maxW, r.length); });
    g.style.gridTemplateColumns = 'repeat(' + maxW + ', 13px)';
    shape.rows.forEach(function (r) {
      var i;
      for (i = 0; i < maxW; i++) g.appendChild(r.charAt(i) === 'x' ? tileIcon(shape.kind) : el('span', 'gap'));
    });
    return g;
  }

  function pickCard(card, id, onTap, answers) {
    var v = cardView(card), b = el('button', 'icard ' + v.kind + (answers ? ' answer' : '')), held = false, timer = null, why, tip;
    b.id = id;
    b.type = 'button';
    b.appendChild(img(v.iconName, 'big'));
    if (v.sym) b.appendChild(icon(v.sym, 'sym'));
    b.appendChild(el('span', 'word', v.word));
    if (v.shape) b.appendChild(shapeNode(v.shape));
    if (answers) b.appendChild(enemyMark(answers, 'ans'));
    why = el('span', 'why', '?');
    why.setAttribute('role', 'button');
    tip = el('div', 'tip', answers ? v.text + ' Answers: ' + ((LF.ENEMIES[answers] && LF.ENEMIES[answers].label) || answers) + '.' : v.text);
    b.appendChild(why);
    b.appendChild(tip);
    function hideTip() { b.classList.remove('tipping'); }
    b.addEventListener('pointerdown', function (e) {
      if (e.target === why) return;
      held = false;
      timer = setTimeout(function () { held = true; b.classList.add('tipping'); }, 420);
    });
    function release() {
      clearTimeout(timer);
      if (held) hideTip();
    }
    b.addEventListener('pointerup', release);
    b.addEventListener('pointerleave', release);
    b.addEventListener('pointercancel', release);
    why.addEventListener('click', function (e) {
      e.stopPropagation();
      b.classList.toggle('tipping');
      if (b.classList.contains('tipping')) setTimeout(hideTip, 3500);
    });
    b.addEventListener('click', function () {
      if (held) { held = false; return; }
      if (b.classList.contains('tipping')) { hideTip(); return; }
      onTap();
    });
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    return b;
  }

  /* fork cards of one weapon line sit together as a pair under a signpost */
  function offerRow(choices, idOf, onPick) {
    var row = el('div', 'icards'), done = {};
    function ans(i) { return choices.roles && choices.roles[i] === 'answer' ? answerKind(choices[i]) : null; }
    choices.forEach(function (card, i) {
      var mate, pair;
      if (done[i]) return;
      if (card.kind === 'fork' && !card.relic) {
        mate = -1;
        choices.forEach(function (o, j) { if (j > i && !done[j] && o.kind === 'fork' && o.tile === card.tile) mate = j; });
        if (mate >= 0) {
          done[mate] = true;
          pair = el('div', 'pair');
          pair.appendChild(icon('card-fork', 'sign'));
          pair.appendChild(pickCard(card, idOf(i), function () { onPick(card); }, ans(i)));
          pair.appendChild(pickCard(choices[mate], idOf(mate), function () { onPick(choices[mate]); }, ans(mate)));
          row.appendChild(pair);
          return;
        }
      }
      row.appendChild(pickCard(card, idOf(i), function () { onPick(card); }, ans(i)));
    });
    return row;
  }

  /* ---------- title and start ---------- */
  function showTitle() {
    var name = el('h1', 'name');
    name.appendChild(document.createTextNode('Lane'));
    name.appendChild(el('br'));
    name.appendChild(document.createTextNode('Forge'));
    showCard([name, button('start-run', 'Start', showStartRelic, 'start'), button('open-sandbox', 'Sandbox', showSandbox, 'corner')], 'bare', 'title');
  }

  /* ---------- sandbox: feel one of three key moments from a stored snapshot, with a chosen build ---------- */
  var SB = null;
  var MOMENT_INFO = [
    { id: 'early', name: 'Early', target: 'I’m learning, and it works.' },
    { id: 'climax', name: 'Climax', target: 'My build is being tested.' },
    { id: 'end', name: 'End', target: 'Everything I built goes off.' }
  ];
  var rawApplyMove = LF.applyMove;
  LF.applyMove = function (state) {
    var ev = rawApplyMove.apply(this, arguments), steps = 0;
    if (SB && SB.live && state === G && ev) {
      SB.tally.turns += 1;
      ev.forEach(function (e) {
        if (e.type === 'combo') SB.tally.combos += 1;
        else if (e.type === 'clear') steps += 1;
      });
      SB.tally.cascade = Math.max(SB.tally.cascade, steps);
      if (SB.tally.firstHit === null && LF.yardTotal(G.heights) < SB.startYard) SB.tally.firstHit = SB.tally.turns;
    }
    return ev;
  };

  function momentInfo(id) { return MOMENT_INFO.filter(function (m) { return m.id === id; })[0]; }

  function showSandbox() {
    var list = el('div', 'sb-moments'), back = button('sandbox-title', 'Title', showTitle, 'small');
    SB = SB || {};
    SB.live = false;
    MOMENT_INFO.forEach(function (m) {
      var b = el('button', 'sb-moment ' + m.id);
      b.id = 'moment-' + m.id;
      b.type = 'button';
      b.appendChild(el('b', '', m.name));
      b.appendChild(el('span', '', m.target));
      b.addEventListener('click', function () { showSandboxBuilds(m.id); });
      list.appendChild(b);
    });
    showCard([el('h2', 'sb-title', 'Sandbox'), el('p', 'sb-sub', 'Pick a moment of a run.'), list, back], 'sb-card');
  }

  function snapIcon(snap, kind) { return img(A.tileArt(kind, snap)); }

  function feelCell(label, value, span) {
    var c = el('span', 'fc s' + span);
    c.appendChild(el('i', '', label));
    c.appendChild(el('b', '', value));
    return c;
  }

  function feelGrid(f) {
    var g = el('div', 'feel');
    g.appendChild(feelCell('Wins', f.win + '%', 4));
    g.appendChild(feelCell('Yard lost', String(f.lost), 4));
    g.appendChild(feelCell('Close calls', f.close + '%', 4));
    g.appendChild(feelCell('Yard lost (worst 10%)', String(f.lostWorst), 6));
    g.appendChild(feelCell('First yard hit', f.firstHitShare === 0 ? 'never' : 'turn ' + f.firstHitTurn + ' (' + f.firstHitShare + '%)', 6));
    g.appendChild(feelCell('Combos per battle', f.combosMean.toFixed(2), 6));
    g.appendChild(feelCell('Battles with a combo', f.comboShare + '%', 6));
    g.appendChild(feelCell('Biggest cascade', String(f.cascade), 6));
    g.appendChild(feelCell('Soldiers per turn', String(f.soldiersPerTurn), 6));
    g.appendChild(feelCell('Peak foes in lanes', String(f.peakFoes), 6));
    g.appendChild(feelCell('Peak soldiers on field', String(f.peakSoldiers), 6));
    return g;
  }

  function buildRow(momentId, policy) {
    var d = LF.MOMENTS.moments[momentId][policy.id], b = el('button', 'sb-row'), tiles = [], relics;
    b.id = 'build-' + policy.id.replace(/[^a-z]/g, '');
    b.type = 'button';
    b.appendChild(el('b', 'sb-name', d.label));
    LF.heldKinds(d.snap).forEach(function (k) {
      var chip = el('span', 'chip');
      chip.appendChild(snapIcon(d.snap, k));
      chip.appendChild(el('b', '', String(d.snap.weights[k])));
      tiles.push(chip);
    });
    b.appendChild(chipsRow('tiles', tiles));
    relics = d.snap.relics.map(function (id) { return img(A.relicArt(id)); });
    if (relics.length) b.appendChild(chipsRow('relics', relics));
    b.appendChild(feelGrid(d.feel));
    b.appendChild(el('span', 'sb-typical', 'Typical runs of this build: ' + d.population.win + '% win here'));
    b.addEventListener('click', function () { sandboxStart(momentId, policy.id); });
    return b;
  }

  function showSandboxBuilds(momentId) {
    var info = momentInfo(momentId), list = el('div', 'sb-list'), back = button('builds-back', 'Moments', showSandbox, 'small');
    SB = SB || {};
    SB.live = false;
    LF.MOMENTS.policies.forEach(function (p) {
      if (LF.MOMENTS.moments[momentId][p.id]) list.appendChild(buildRow(momentId, p));
    });
    showCard([el('h2', 'sb-title', info.name), el('p', 'sb-sub', info.target), list, back], 'sb-card sb-tall');
    list.scrollTop = 0;
  }

  /* start the stored battle; a new seed (Again) plays the same snapshot as a different random battle */
  function sandboxStart(momentId, policyId, newSeed) {
    var d = LF.MOMENTS.moments[momentId][policyId];
    SB = { moment: momentId, policy: policyId, data: d, tally: { turns: 0, combos: 0, cascade: 0, firstHit: null }, live: true };
    RUN = JSON.parse(JSON.stringify(d.snap));
    window.RUN = RUN;
    G = newSeed === undefined ? LF.startBattle(RUN) : LF.newGame(newSeed, LF.battleConfig(RUN));
    window.G = G;
    SB.startYard = LF.yardTotal(G.heights);
    LF.ui.startBattleView(G);
    if (auto) {
      LF.botBattle(G, auto);
      showSandboxResult();
    } else {
      beginBattle();
    }
  }

  function resultRow(label, mine, bots) {
    var r = el('div', 'sb-rrow');
    r.appendChild(el('span', 'rl', label));
    r.appendChild(el('b', '', String(mine)));
    r.appendChild(el('span', 'rb', String(bots)));
    return r;
  }

  function showSandboxResult() {
    var d = SB.data, f = d.feel, t = SB.tally, lost = SB.startYard - LF.yardTotal(G.heights), table = el('div', 'sb-res'), btns = el('div', 'sb-btns'), headRow = el('div', 'sb-rrow hd');
    SB.live = false;
    headRow.appendChild(el('span', 'rl', ''));
    headRow.appendChild(el('b', '', 'This play'));
    headRow.appendChild(el('span', 'rb', 'Bots'));
    table.appendChild(headRow);
    table.appendChild(resultRow('Turns', t.turns, f.turns));
    table.appendChild(resultRow('First yard hit', t.firstHit === null ? 'never' : t.firstHit, f.firstHitShare === 0 ? 'never' : f.firstHitTurn + ' (' + f.firstHitShare + '%)'));
    table.appendChild(resultRow('Yard lost', lost, f.lost));
    table.appendChild(resultRow('Combos fired', t.combos, f.combosMean.toFixed(2)));
    table.appendChild(resultRow('Biggest cascade', t.cascade, f.cascade));
    btns.appendChild(button('sb-again', 'Again', function () { sandboxStart(SB.moment, SB.policy, Math.floor(Math.random() * 1e9)); }, 'small'));
    btns.appendChild(button('sb-builds', 'Builds', function () { showSandboxBuilds(SB.moment); }, 'small'));
    btns.appendChild(button('sb-moments', 'Moments', showSandbox, 'small'));
    showCard([head(G.won ? 'trophy' : 'goblin-skull'), el('h2', 'sb-title', G.won ? 'Won' : 'Lost'), el('p', 'sb-sub', momentInfo(SB.moment).name + ' · ' + d.label), table, btns], 'sb-card');
  }

  function showStartRelic() {
    var choices = LF.startRelicChoices(RUN, LF.makeRng(RUN.seed * 57 + 3));
    showCard([head('hero-helmet'), offerRow(choices, function (i) { return 'start-relic-' + i; }, function (relic) {
      var before = masterySet(), art0 = artSnapshot();
      LF.applyStartRelic(RUN, relic.id);
      afterPick(before, art0);
    })]);
  }

  /* ---------- the map ---------- */
  function svgEl(tag, attrs) {
    var node = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    return node;
  }

  function stopCentre(stop) {
    var n = RUN.map.steps[stop.step - 1].length;
    return 100 * (stop.index + 0.5) / n;
  }

  function stopTop(stop) { return MAP_PAD + (LF.MAP.steps - stop.step) * ROW_H; }

  function stopIcon(stop) {
    if (stop.type === 'boss') return (A.BOSS[LF.bossOf(stop.boss).id] || { icon: 'stop-boss' }).icon;
    return A.STOP_ICON[stop.type] || 'stop-battle';
  }

  function chipsRow(cls, nodes) {
    var row = el('div', 'chips ' + cls);
    nodes.forEach(function (n) { row.appendChild(n); });
    return row;
  }

  /* how many steps ahead each stop is, counting from the stops that can be chosen now; unreachable stops have no entry */
  function mapDistances() {
    var dist = {}, queue = LF.nextStops(RUN).slice(), cur;
    queue.forEach(function (st) { dist[st.id] = 1; });
    while (queue.length) {
      cur = queue.shift();
      cur.next.forEach(function (id) {
        if (dist[id] === undefined) { dist[id] = dist[cur.id] + 1; queue.push(RUN.map.byId[id]); }
      });
    }
    return dist;
  }

  /* the goal, pinned at the top of the map panel whatever the strip's scroll */
  function bossHeader() {
    var boss = LF.MAP && RUN.map.steps[LF.MAP.steps - 1][0], info = LF.bossOf(boss.boss), b = el('div', 'bosshead');
    b.appendChild(icon((A.BOSS[info.id] || { icon: 'stop-boss' }).icon, 'bossimg'));
    b.appendChild(el('b', '', info.name));
    return b;
  }

  /* one line under the map for the stops that can be chosen now (at most three, left to right): a word and up to two small icons */
  var CAP_WORD = { gate: 'Battle', survive: 'Hold', elite: 'Elite', camp: 'Camp', boss: 'Boss' };
  function mapCaptions(open) {
    var bar = el('div', 'mapcaps');
    open.slice().sort(function (a, b) { return stopCentre(a) - stopCentre(b); }).slice(0, 3).forEach(function (st) {
      var cap = el('span', 'cap ' + st.type);
      cap.appendChild(el('b', '', CAP_WORD[st.type] || st.type));
      if (st.faction && st.type !== 'camp') cap.appendChild(factionMark(st));
      if (st.reward) cap.appendChild(img(A.REWARD_ICON[st.reward], 'rw'));
      bar.appendChild(cap);
    });
    return bar;
  }

  function glideMap(view, target, factor) {
    var cancelled = false, t0 = 0, from = 0, dur = 1200 / factor;
    function stop() { cancelled = true; }
    function frameStep(now) {
      var u;
      if (cancelled || !view.isConnected) return;
      u = Math.min(1, (now - t0) / dur);
      view.scrollTop = from + (target - from) * (u * u * (3 - 2 * u));
      if (u < 1) requestAnimationFrame(frameStep);
    }
    view.scrollTop = 0;
    view.addEventListener('pointerdown', function (e) {
      stop();
      if (!(e.target.closest && e.target.closest('.stop'))) view.scrollTop = target;
    }, { once: true });
    setTimeout(function () {
      if (cancelled || !view.isConnected) return;
      t0 = performance.now();
      from = view.scrollTop;
      requestAnimationFrame(frameStep);
    }, 300 / factor);
  }

  function showMap() {
    var M = LF.MAP, reach = {}, trail = {}, height = MAP_PAD + M.steps * ROW_H - (ROW_H - STOP_H) + 70 + MAP_TAIL, openNode = null, dist = mapDistances();
    var openTops = [], view, wrap, openStops = [];
    LF.nextStops(RUN).forEach(function (s) { reach[s.id] = true; });
    RUN.trail.forEach(function (id) { trail[id] = true; });
    function look(stop) {
      if (trail[stop.id] || RUN.pos === stop.id || stop.type === 'boss') return 'clear';
      if (dist[stop.id] === undefined) return 'dead';
      return dist[stop.id] <= 2 ? 'clear' : 'far';
    }
    var box = el('div', 'map');
    box.style.height = height + 'px';
    box.style.backgroundImage = 'url(' + A.src('bg-map') + ')';
    var svg = svgEl('svg', { viewBox: '0 0 ' + MAP_W + ' ' + height, preserveAspectRatio: 'none', width: '100%', height: String(height) });
    svg.setAttribute('class', 'map-lines');
    RUN.map.steps.forEach(function (row) {
      row.forEach(function (stop) {
        stop.next.forEach(function (id) {
          var to = RUN.map.byId[id], used = trail[stop.id] && trail[id], open = RUN.pos === stop.id, lk = look(to), op = 0.7, w = 2;
          if (used || open) w = 4;
          else if (lk === 'dead' || look(stop) === 'dead') op = 0.12;
          else if (lk === 'far' || look(stop) === 'far') op = 0.3;
          svg.appendChild(svgEl('line', {
            x1: stopCentre(stop) * MAP_W / 100, y1: stopTop(stop) + STOP_H / 2, x2: stopCentre(to) * MAP_W / 100, y2: stopTop(to) + STOP_H / 2,
            stroke: used ? '#3b2f22' : (open ? '#f2b705' : 'rgba(255,247,220,' + op + ')'), 'stroke-width': w,
            'stroke-dasharray': used || open ? '' : '5 4', 'vector-effect': 'non-scaling-stroke'
          }));
        });
      });
    });
    box.appendChild(svg);
    RUN.map.steps.forEach(function (row) {
      row.forEach(function (stop) {
        var cls = 'stop ' + stop.type + ' ' + look(stop), dark = look(stop) !== 'clear';
        if (dark) cls += ' dark';
        if (RUN.pos === stop.id) cls += ' here';
        else if (trail[stop.id]) cls += ' done';
        else if (reach[stop.id]) cls += ' open';
        var b = el('button', cls);
        b.id = 'stop-' + stop.id;
        b.type = 'button';
        if (!dark) b.appendChild(icon(stopIcon(stop)));
        b.style.top = stopTop(stop) + 'px';
        b.style.left = stopCentre(stop) + '%';
        if (!dark) holdToInspect(b, stop);
        if (reach[stop.id]) {
          b.addEventListener('click', function () { if (b.dataset.held) { delete b.dataset.held; return; } pickStop(stop.id); });
          if (!openNode) openNode = b;
          openTops.push(stopTop(stop));
          openStops.push(stop);
        } else {
          b.setAttribute('aria-disabled', 'true');
        }
        box.appendChild(b);
      });
    });
    var start = el('div', 'start' + (RUN.pos ? '' : ' here'));
    start.style.top = (MAP_PAD + M.steps * ROW_H - 8) + 'px';
    start.appendChild(icon('hero-helmet'));
    box.appendChild(start);
    var held = RUN.relics.map(function (id) { return img(A.relicArt(id)); });
    var badges = Object.keys(LF.FAMILIES).filter(function (f) { return LF.masteryOf(RUN)[f]; }).map(function (f) {
      var b = el('span', 'mbadge');
      b.title = LF.MASTERY[f].title;
      b.appendChild(img(A.MASTERY_ICON[f]));
      return b;
    });
    var tiles = LF.heldKinds(RUN).map(function (k) {
      var chip = el('span', 'chip');
      chip.appendChild(tileIcon(k));
      chip.appendChild(el('b', '', String(RUN.weights[k])));
      return chip;
    });
    var bar = el('div', 'mapbar');
    bar.appendChild(yardRow(RUN.yard));
    if (badges.length) bar.appendChild(chipsRow('mastery', badges));
    if (held.length) bar.appendChild(chipsRow('relics', held));
    bar.appendChild(chipsRow('tiles', tiles));
    view = el('div', 'mapview');
    view.appendChild(box);
    wrap = el('div', 'mapwrap');
    wrap.appendChild(view);
    wrap.appendChild(bossHeader());
    if (openStops.length) wrap.appendChild(mapCaptions(openStops));
    showCard([bar, wrap], 'map-card');
    var maxTop = height - view.clientHeight, here = RUN.pos ? stopTop(RUN.map.byId[RUN.pos]) + STOP_H / 2 : MAP_PAD + M.steps * ROW_H + 14;
    var target = Math.max(0, Math.min(maxTop, here - view.clientHeight * 0.75));
    if (!RUN.pos && !RUN.mapGlided && !auto) {
      RUN.mapGlided = true;
      glideMap(view, target, LF.choreo.T.laneSpeed);
    } else {
      RUN.mapGlided = true;
      view.scrollTop = target;
    }
  }

  var THREAT_ORDER = ['demon', 'flyer', 'runner', 'brute', 'shieldgob', 'archer', 'imp', 'rubble'];

  function factionMark(stop) {
    var fac = el('span', 'sfaction fc-' + stop.faction);
    if (stop.faction === 'bone' || stop.faction === 'mixed') fac.appendChild(icon('mark-bone'));
    if (stop.faction === 'imp' || stop.faction === 'mixed') fac.appendChild(icon('mark-imp'));
    return fac;
  }

  /* press and hold a stop: a small panel names its enemy kinds with their sprites, until the finger lifts */
  function holdToInspect(b, stop) {
    var timer = null, tip = null;
    function hide() {
      clearTimeout(timer);
      if (tip) { tip.remove(); tip = null; }
    }
    function show() {
      var kinds = [], list;
      if (stop.faction === 'bone' || stop.faction === 'mixed') kinds.push('grunt');
      if (stop.faction === 'imp') kinds.push('imp');
      stopThreatsAll(stop).forEach(function (k) { if (kinds.indexOf(k) < 0) kinds.push(k); });
      tip = el('div', 'inspect');
      tip.id = 'stop-inspect';
      tip.appendChild(el('b', '', ({ bone: 'Bone', imp: 'Imp', mixed: 'Bone and imp' })[stop.faction] || 'Enemies'));
      kinds.forEach(function (k) {
        var row = el('div', 'irow'), n = stop.threat ? stop.threat[k] : 0, i, dots = el('span', 'dots');
        row.appendChild(enemyMark(k, 'tmark'));
        row.appendChild(el('span', 'nm', k === 'rubble' ? 'Rubble thrower' : (LF.ENEMIES[k] ? LF.ENEMIES[k].label : k)));
        for (i = 0; i < n; i++) dots.appendChild(el('u'));
        row.appendChild(dots);
        tip.appendChild(row);
      });
      panel.appendChild(tip);
    }
    b.addEventListener('pointerdown', function () {
      hide();
      timer = setTimeout(function () { b.dataset.held = '1'; show(); }, 420);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { b.addEventListener(ev, hide); });
    b.addEventListener('click', function () {
      if (b.classList.contains('open')) return;
      hide();
      show();
      timer = setTimeout(hide, 2600);
    });
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }
  function stopThreatsAll(stop) {
    if (!stop.threat) return [];
    return THREAT_ORDER.filter(function (k) { return stop.threat[k] > 0; }).sort(function (a, b) { return stop.threat[b] - stop.threat[a]; });
  }

  function pickStop(id) {
    var stop = LF.chooseStop(RUN, id);
    if (stop.type === 'camp') showCamp();
    else showIntro();
  }

  function showIntro() {
    var stop = LF.currentStop(RUN), stats = el('div', 'stats');
    G = LF.startBattle(RUN);
    window.G = G;
    LF.ui.startBattleView(G);
    if (G.config.type === 'gate') {
      stats.appendChild(stat('gate', String(G.config.gateHp)));
      if (G.config.turnLimit) stats.appendChild(stat('relic-hourglass', String(G.config.turnLimit)));
    } else {
      stats.appendChild(stat('relic-hourglass', String(G.config.turns)));
    }
    showCard([head(stopIcon(stop)), stats, goButton('begin-battle', auto ? runAuto : beginBattle)]);
  }

  function runAuto() {
    var res = LF.botBattle(G, auto), stats = el('div', 'stats');
    stats.appendChild(stat('relic-hourglass', String(res.turns)));
    stats.appendChild(yardRow(G.heights));
    if (res.yardLost > 0) stats.appendChild(el('span', 'stat lost', '-' + res.yardLost));
    showCard([head(res.won ? 'trophy' : 'goblin-skull'), stats, goButton('result-continue', onBattleEnd)]);
  }

  function showReward() {
    var choices = LF.rewardChoices(RUN, LF.makeRng(RUN.seed * 31 + RUN.battle + 1)), nodes = [head(choices[0].relic ? 'relic-medal' : 'trophy'), offerRow(choices, function (i) { return 'reward-' + i; }, takeReward)];
    if (!choices[0].relic && LF.canSkip(RUN)) nodes.push(skipButton());
    showCard(nodes);
  }

  function takeReward(choice) {
    var before = masterySet(), art0 = artSnapshot();
    LF.applyReward(RUN, choice.id);
    afterPick(before, art0);
  }

  /* skip the offer: restores one yard space, or two soldiers on the board when the yard is whole */
  function skipButton() {
    var b = el('button', 'btn small skip'), whole = RUN.yard.every(function (h) { return h >= LF.YARD_MAX; });
    b.id = 'skip-reward';
    b.type = 'button';
    b.appendChild(el('span', 'skiplabel', 'Skip'));
    if (whole) {
      b.appendChild(tileIcon('person'));
      b.appendChild(el('span', 'num', '+' + LF.SKIP_SOLDIERS));
    } else {
      b.appendChild(yardRow(RUN.yard.map(function (h, i) { return i === RUN.yard.indexOf(Math.min.apply(null, RUN.yard)) ? h + 1 : h; })));
      b.appendChild(el('span', 'num', '+1'));
    }
    b.addEventListener('click', function () { LF.skipReward(RUN); showMap(); });
    return b;
  }

  /* ---------- camp ---------- */
  function leaveCamp(choice, kind) {
    LF.applyCamp(RUN, choice, kind);
    showMap();
  }

  function campButton(id, iconName, symName, num, onTap, word, text) {
    var b = el('button', 'camp-btn'), why = el('span', 'why', '?'), tip = el('div', 'tip', text);
    b.id = id;
    b.type = 'button';
    b.appendChild(icon(iconName, 'big'));
    if (symName) b.appendChild(icon(symName, 'sym'));
    if (num) b.appendChild(el('span', 'num', num));
    b.appendChild(el('span', 'word', word));
    why.setAttribute('role', 'button');
    b.appendChild(why);
    b.appendChild(tip);
    why.addEventListener('click', function (e) {
      e.stopPropagation();
      b.classList.toggle('tipping');
      if (b.classList.contains('tipping')) setTimeout(function () { b.classList.remove('tipping'); }, 3500);
    });
    tip.addEventListener('click', function (e) {
      e.stopPropagation();
      b.classList.remove('tipping');
    });
    b.addEventListener('click', onTap);
    return b;
  }

  function showCamp() {
    var pair = el('div', 'camp-pair'), choices = LF.campChoices(RUN);
    if (choices.length > 2) pair.className += ' three';
    choices.slice(0, 3).forEach(function (c) {
      if (c === 'mend') pair.appendChild(campButton('camp-mend', 'relic-hearth', 'card-plus', '+' + (LF.MAP.campMend + RUN.campBonus), function () { leaveCamp('mend'); }, 'Repair', 'Repair the yard by ' + (LF.MAP.campMend + RUN.campBonus) + '.'));
      else if (c === 'drill') pair.appendChild(campButton('camp-drill', 'hero-helmet', 'card-minus', '', showDrill, 'Thin', 'Pick a tile: one fewer of it on every board.'));
      else pair.appendChild(campButton('camp-drop', 'card-lock', 'card-minus', '', showDrop, 'Remove', 'Pick a tile to remove for good; soldiers take its place.'));
    });
    showCard([head('campfire'), yardRow(RUN.yard), pair]);
  }

  /* drop a tile kind for good (or clear the run-long rubble): at most three shown, rubble first */
  function showDrop() {
    var all = LF.dropKinds(RUN), rng = LF.makeRng(RUN.seed * 23 + RUN.battle + 1), kinds = all.filter(function (k) { return k === 'rubble'; }), rest = all.filter(function (k) { return k !== 'rubble'; }), row = el('div', 'icards'), i;
    LF.WEAK_KINDS.forEach(function (k) {
      i = rest.indexOf(k);
      if (i >= 0 && kinds.length < 3) kinds.push(rest.splice(i, 1)[0]);
    });
    while (kinds.length < 3 && rest.length) { i = Math.floor(rng() * rest.length); kinds.push(rest.splice(i, 1)[0]); }
    kinds.forEach(function (kind) {
      var card = { id: 'drop-' + kind, kind: 'trim', tile: kind, title: '', text: kind === 'rubble' ? 'Clear the rubble that is placed on every board.' : 'Remove this tile from the board for good; soldiers take its place.' };
      var b = pickCard(card, 'drop-' + kind, function () { leaveCamp('drop', kind); });
      b.querySelector('.word').textContent = kind === 'rubble' ? 'No rubble' : 'Drop';
      row.appendChild(b);
    });
    var back = button('drop-back', '', showCamp, 'small');
    back.setAttribute('aria-label', 'Back');
    back.appendChild(el('span', 'go back'));
    showCard([head('campfire'), row, back]);
  }

  function showDrill() {
    var kinds = LF.drillChoices(RUN, LF.makeRng(RUN.seed * 17 + RUN.battle + 1)), row = el('div', 'icards');
    kinds.forEach(function (kind) {
      var card = { id: 'drill-' + kind, kind: 'trim', tile: kind, title: '', text: 'One fewer on the board.' };
      var b = pickCard(card, 'drill-' + kind, function () { leaveCamp('drill', kind); });
      b.querySelector('.word').textContent = RUN.weights[kind] + ' → ' + (RUN.weights[kind] - 1);
      row.appendChild(b);
    });
    var back = button('drill-back', '', showCamp, 'small');
    back.setAttribute('aria-label', 'Back');
    back.appendChild(el('span', 'go back'));
    showCard([head('hero-helmet'), row, back]);
  }

  /* ---------- end of run ---------- */
  function newRun() {
    RUN = LF.newRun(Math.floor(Math.random() * 1e9));
    window.RUN = RUN;
    showTitle();
  }

  function showLost() {
    var stats = el('div', 'stats');
    stats.appendChild(stat('stop-battle', RUN.step + '/' + LF.MAP.steps));
    stats.appendChild(yardRow(G.heights, G.heights.indexOf(0)));
    showCard([head('goblin-skull'), stats, button('new-run', 'Again', newRun)]);
  }

  function showWon() {
    var stats = el('div', 'stats');
    stats.appendChild(yardRow(RUN.yard));
    showCard([head('trophy'), stats, button('new-run', 'Again', newRun)]);
  }

  function onBattleEnd() {
    if (SB && SB.live) { showSandboxResult(); return; }
    var result = LF.finishBattle(RUN, G);
    if (result === 'lost') showLost();
    else if (result === 'won') showWon();
    else showReward();
  }
  LF.ui.onBattleEnd = onBattleEnd;
  LF.ui.panelShowing = panelShowing;

  A.load(params.get('sandbox') === '1' ? showSandbox : showTitle);
})();
