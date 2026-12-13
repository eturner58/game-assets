(function () {
  var panel = document.getElementById('panel');
  var panelCard = panel.querySelector('.card');

  var seedParam = new URLSearchParams(location.search).get('seed');
  var seed = (seedParam !== null && seedParam.trim() !== '' && isFinite(Number(seedParam)))
    ? Number(seedParam) : Math.floor(Math.random() * 1e9);
  var RUN = LF.newRun(seed);
  var battleRaw = new URLSearchParams(location.search).get('battle');
  var battleNum = battleRaw === null ? 0 : Math.floor(Number(battleRaw));
  var skipTitle = battleNum >= 1 && battleNum <= LF.BATTLES.length;
  if (skipTitle) RUN.battle = battleNum - 1;
  if (new URLSearchParams(location.search).get('kit') === 'all') {
    RUN.weights.shield = 2;
    RUN.weights.spear = 2;
    LF.BATTLES.forEach(function (b) { b.archerFrom = 2; b.archerEvery = 2; });
  }
  window.RUN = RUN;
  var G = LF.startBattle(RUN);
  window.G = G;
  LF.ui.startBattleView(G);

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

  function showCard(title, lines, controls) {
    while (panelCard.firstChild) panelCard.removeChild(panelCard.firstChild);
    panelCard.appendChild(el('h2', '', title));
    lines.forEach(function (t) { panelCard.appendChild(el('p', '', t)); });
    controls.forEach(function (node) { panelCard.appendChild(node); });
    panel.classList.add('show');
  }

  function beginBattle() { panel.classList.remove('show'); }

  function showTitle() {
    showCard('Lane Forge', ['Six battles. Break the gate, or hold the line.'],
      [button('start-run', 'Start run', showIntro)]);
  }

  function showIntro() {
    G = LF.startBattle(RUN);
    window.G = G;
    LF.ui.startBattleView(G);
    var line = G.config.type === 'gate'
      ? 'Break the gate at the far end.'
      : 'Hold the line for ' + G.config.turns + ' turns.';
    showCard('Battle ' + (RUN.battle + 1) + ' of 6', [line], [button('begin-battle', 'Begin', beginBattle)]);
  }

  function showReward() {
    var choices = LF.rewardChoices(RUN, LF.makeRng(RUN.seed * 31 + RUN.battle + 1));
    var controls = choices.map(function (choice, i) {
      var b = el('button', 'btn', '');
      b.id = 'reward-' + i;
      b.type = 'button';
      b.appendChild(el('strong', '', choice.title));
      b.appendChild(el('span', 'reward-text', choice.text));
      b.addEventListener('click', function () {
        LF.applyReward(RUN, choice.id);
        showIntro();
      });
      return b;
    });
    showCard('Victory', ['Choose one'], controls);
  }

  function newRun() {
    RUN = LF.newRun(Math.floor(Math.random() * 1e9));
    window.RUN = RUN;
    showTitle();
  }

  function showLost() {
    showCard('Overrun', ['You reached battle ' + (RUN.battle + 1) + ' of 6.'], [button('new-run', 'New run', newRun)]);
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

  if (skipTitle) showIntro();
  else showTitle();
})();
