(function () {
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

  var STOP_WORD = { gate: 'Gate', survive: 'Hold', elite: 'Elite', camp: 'Camp', boss: 'Boss' };
  var ROW_H = 56, STOP_H = 42;
  var SVG_NS = 'http://www.w3.org/2000/svg';

  function panelShowing() { return panel.classList.contains('show'); }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(id, label, onTap) {
    var b = el('button', 'btn', label);
    b.id = id;
    b.type = 'button';
    b.addEventListener('click', onTap);
    return b;
  }

  function showCard(title, lines, controls, cardClass) {
    while (panelCard.firstChild) panelCard.removeChild(panelCard.firstChild);
    panelCard.className = cardClass ? 'card ' + cardClass : 'card';
    panelCard.appendChild(el('h2', '', title));
    lines.forEach(function (t) { panelCard.appendChild(el('p', '', t)); });
    controls.forEach(function (node) { panelCard.appendChild(node); });
    panel.classList.add('show');
  }

  function beginBattle() { panel.classList.remove('show'); }

  function stopLabel(stop) {
    if (stop.type === 'gate') return 'Gate battle';
    if (stop.type === 'survive') return 'Hold the line';
    if (stop.type === 'elite') return 'Elite ' + (stop.battle === 'gate' ? 'gate battle' : 'hold the line');
    if (stop.type === 'camp') return 'Camp';
    return 'Boss';
  }

  var PICK_KIND = { fork: 'Fork', new: 'New tile', more: 'More', trim: 'Trim', relic: 'Relic' };

  function pickCard(card, id, onTap) {
    var b = el('button', 'btn pick ' + (card.relic ? 'relic' : card.kind), '');
    b.id = id;
    b.type = 'button';
    b.appendChild(el('span', 'pick-kind', PICK_KIND[card.relic ? 'relic' : card.kind]));
    b.appendChild(el('strong', '', card.title));
    b.appendChild(el('span', 'reward-text', card.text));
    b.addEventListener('click', onTap);
    return b;
  }

  function showTitle() {
    var boss = LF.bossOf(RUN.map.steps[LF.MAP.steps - 1][0].boss);
    var line = auto ? 'Twelve steps to ' + boss.name + '. Bot (' + auto + ') plays the battles.' : 'Twelve steps. Choose your path to ' + boss.name + '.';
    showCard('Lane Forge', [line], [button('start-run', 'Start run', showStartRelic)]);
  }

  function showStartRelic() {
    var choices = LF.startRelicChoices(RUN, LF.makeRng(RUN.seed * 57 + 3));
    var controls = choices.map(function (relic, i) {
      return pickCard(relic, 'start-relic-' + i, function () {
        LF.applyStartRelic(RUN, relic.id);
        showMap();
      });
    });
    showCard('Starting relic', ['Choose one'], controls);
  }

  function svgEl(tag, attrs) {
    var node = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    return node;
  }

  function stopCentre(stop) {
    var n = RUN.map.steps[stop.step - 1].length;
    return 100 * (stop.index + 0.5) / n;
  }

  function stopTop(stop) { return (LF.MAP.steps - stop.step) * ROW_H; }

  function showMap() {
    var M = LF.MAP, reach = {}, trail = {}, height = M.steps * ROW_H - (ROW_H - STOP_H);
    LF.nextStops(RUN).forEach(function (s) { reach[s.id] = true; });
    RUN.trail.forEach(function (id) { trail[id] = true; });
    var box = el('div', 'map');
    box.style.height = height + 'px';
    var svg = svgEl('svg', { viewBox: '0 0 100 ' + height, preserveAspectRatio: 'none', width: '100%', height: String(height) });
    svg.setAttribute('class', 'map-lines');
    RUN.map.steps.forEach(function (row) {
      row.forEach(function (stop) {
        stop.next.forEach(function (id) {
          var to = RUN.map.byId[id];
          var used = trail[stop.id] && trail[id];
          var open = RUN.pos === stop.id;
          var line = svgEl('line', {
            x1: stopCentre(stop), y1: stopTop(stop), x2: stopCentre(to), y2: stopTop(to) + STOP_H,
            stroke: used ? '#3b2f22' : (open ? '#7a5a2e' : '#b9a98a'), 'stroke-width': used || open ? 3 : 1.5,
            'vector-effect': 'non-scaling-stroke'
          });
          svg.appendChild(line);
        });
      });
    });
    box.appendChild(svg);
    RUN.map.steps.forEach(function (row) {
      row.forEach(function (stop) {
        var cls = 'stop ' + stop.type;
        if (RUN.pos === stop.id) cls += ' here';
        else if (trail[stop.id]) cls += ' done';
        else if (reach[stop.id]) cls += ' open';
        var b = el('button', cls, STOP_WORD[stop.type]);
        b.id = 'stop-' + stop.id;
        b.type = 'button';
        b.style.top = stopTop(stop) + 'px';
        b.style.height = STOP_H + 'px';
        b.style.left = stopCentre(stop) + '%';
        b.style.width = row.length === 3 ? '29%' : '38%';
        if (reach[stop.id]) {
          b.addEventListener('click', function () { pickStop(stop.id); });
        } else {
          b.disabled = true;
        }
        box.appendChild(b);
      });
    });
    var head = el('p', 'map-head', (RUN.step === 0 ? 'Pick your first stop' : 'Step ' + RUN.step + ' of ' + M.steps + ' done') + ' · Lives ' + RUN.lives);
    var held = RUN.relics.map(function (id) {
      return LF.RELICS.filter(function (r) { return r.id === id; })[0].title;
    });
    var relics = el('p', 'map-relics', 'Relics: ' + (held.length ? held.join(', ') : 'none'));
    var boss = LF.bossOf(RUN.map.steps[M.steps - 1][0].boss);
    var bossLine = el('p', 'map-boss', 'Boss: ' + boss.name + ' \u2014 ' + boss.text);
    var kit = el('p', 'map-kit', 'Tiles: ' + LF.heldKinds(RUN).map(function (k) { return LF.tileLabel(k) + ' ' + RUN.weights[k]; }).join(', ') +
      ' \u00b7 ' + LF.MELEE[RUN.melee].label + ', ' + LF.RANGED[RUN.ranged].label);
    showCard('Choose your path', [], [head, bossLine, relics, kit, box], 'map-card');
  }

  function pickStop(id) {
    var stop = LF.chooseStop(RUN, id);
    if (stop.type === 'camp') showCamp();
    else showIntro();
  }

  function showIntro() {
    var stop = LF.currentStop(RUN);
    G = LF.startBattle(RUN);
    window.G = G;
    LF.ui.startBattleView(G);
    var line = G.config.type === 'gate'
      ? 'Break the gate at the far end.'
      : 'Hold the line for ' + G.config.turns + ' turns.';
    showCard(stopLabel(stop) + ' · step ' + stop.step + ' of ' + LF.MAP.steps, [line],
      [button('begin-battle', 'Begin', auto ? runAuto : beginBattle)]);
  }

  function runAuto() {
    var res = LF.botBattle(G, auto);
    showCard(res.won ? 'Battle won' : 'Battle lost',
      ['Turns: ' + res.turns, 'Lives lost: ' + res.livesLost],
      [button('result-continue', 'Continue', onBattleEnd)]);
  }

  function showReward() {
    var choices = LF.rewardChoices(RUN, LF.makeRng(RUN.seed * 31 + RUN.battle + 1));
    var controls = choices.map(function (choice, i) {
      return pickCard(choice, 'reward-' + i, function () {
        LF.applyReward(RUN, choice.id);
        showMap();
      });
    });
    showCard(choices[0].relic ? 'Relic' : 'Victory', ['Choose one'], controls);
  }

  function leaveCamp(choice, kind) {
    LF.applyCamp(RUN, choice, kind);
    showMap();
  }

  function showCamp() {
    var cap = RUN.maxLives;
    var drill = button('camp-drill', 'Drill: fewer of one tile kind', showDrill);
    if (LF.drillKinds(RUN).length === 0) drill.disabled = true;
    showCard('Camp', ['Lives ' + RUN.lives + ' of ' + cap],
      [button('camp-mend', 'Mend: regain ' + LF.MAP.campMend + ' lives', function () { leaveCamp('mend'); }), drill]);
  }

  function showDrill() {
    var names = { sword: 'swords', bow: 'bows', dragon: 'horses', shield: 'shields', spear: 'spears' };
    var controls = LF.drillChoices(RUN, LF.makeRng(RUN.seed * 17 + RUN.battle + 1)).map(function (kind) {
      return button('drill-' + kind, 'Fewer ' + names[kind] + ' (now ' + RUN.weights[kind] + ')', function () { leaveCamp('drill', kind); });
    });
    controls.push(button('drill-back', 'Back', showCamp));
    showCard('Drill', ['Choose a tile kind'], controls);
  }

  function newRun() {
    RUN = LF.newRun(Math.floor(Math.random() * 1e9));
    window.RUN = RUN;
    showTitle();
  }

  function showLost() {
    showCard('Overrun', ['You fell at step ' + RUN.step + ' of ' + LF.MAP.steps + '.'], [button('new-run', 'New run', newRun)]);
  }

  function showWon() {
    showCard('Run complete', ['Lives left: ' + RUN.lives], [button('new-run', 'New run', newRun)]);
  }

  function onBattleEnd() {
    var result = LF.finishBattle(RUN, G);
    if (result === 'lost') showLost();
    else if (result === 'won') showWon();
    else showReward();
  }
  LF.ui.onBattleEnd = onBattleEnd;
  LF.ui.panelShowing = panelShowing;

  showTitle();
})();
