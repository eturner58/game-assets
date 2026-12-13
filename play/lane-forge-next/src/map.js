var LF = (typeof LF !== 'undefined' && LF) || (typeof globalThis !== 'undefined' && globalThis.LF) || {};
if (typeof globalThis !== 'undefined') globalThis.LF = LF;

LF.mapLinks = function (a, b, rng) {
  var i, j, di, dj, links, extra, tries = 0;
  for (;;) {
    tries += 1;
    if (tries > 200) throw new Error('could not link ' + a + ' to ' + b + ' stops');
    i = 0; j = 0;
    links = [[0, 0]];
    extra = false;
    while (i < a - 1 || j < b - 1) {
      di = i < a - 1 ? 1 : 0;
      dj = j < b - 1 ? 1 : 0;
      if (di && dj) {
        var roll = rng(), side = (1 - LF.MAP.diagChance) / 2;
        if (roll < side) dj = 0;
        else if (roll < 2 * side) di = 0;
      }
      if (!di && dj) {
        if (links.filter(function (l) { return l[0] === i; }).length >= 2) { extra = true; break; }
      }
      i += di;
      j += dj;
      links.push([i, j]);
    }
    if (!extra) return links;
  }
};

LF.mapStop = function (steps, id) {
  var parts = id.split('-');
  return steps[Number(parts[0]) - 1][Number(parts[1])];
};

// No false choices: two stops offered together (the first step as a row, later steps as one stop's links) must differ in
// type or faction, so neither is a copy of the other (the reward follows the type, the threat follows type and faction).
// Where the rolled stops collide, the later one is redrawn from the gate/survive and faction combinations the rules allow.
// Step 1 always holds two stops (bone, so a gate and a survive), since three could not all differ.
LF.separateOptions = function (steps, byId, seed) {
  var rng = LF.makeRng(seed * 4243 + 17), parents = {}, sets = [];
  steps[0].length > 1 && sets.push(steps[0]);
  steps.forEach(function (row) { row.forEach(function (st) { parents[st.id] = []; }); });
  steps.forEach(function (row) {
    row.forEach(function (st) {
      if (st.next.length > 1) sets.push(st.next.map(function (id) { return byId[id]; }));
      st.next.forEach(function (id) { parents[id].push(st); });
    });
  });
  function mutable(st) { return st.type === 'gate' || st.type === 'survive'; }
  function same(a, b) { return a.type === b.type && a.faction === b.faction; }
  function rivals(st) {
    var out = [];
    sets.forEach(function (set) { if (set.indexOf(st) >= 0) set.forEach(function (o) { if (o !== st && out.indexOf(o) < 0) out.push(o); }); });
    return out;
  }
  steps.forEach(function (row) {
    row.forEach(function (st) {
      var rival = rivals(st).filter(function (o) { return o.index < st.index || o.step < st.step; });
      var facs, cands = [];
      if (!mutable(st) || !rival.some(function (o) { return same(o, st); })) return;
      facs = st.step === 1 ? ['bone'] : (st.step >= 5 && st.step <= 8 ? ['bone', 'imp', 'mixed'] : ['bone', 'imp']);
      ['gate', 'survive'].forEach(function (t) {
        facs.forEach(function (f) {
          var probe = { type: t, faction: f };
          if (!rival.some(function (o) { return same(o, probe); })) cands.push(probe);
        });
      });
      if (cands.length === 0) return;
      var pick = cands[Math.floor(rng() * cands.length)];
      st.type = pick.type;
      st.battle = pick.type;
      st.faction = pick.faction;
    });
  });
};

LF.newMap = function (seed) {
  var M = LF.MAP, rng = LF.makeRng(seed * 7919 + 13);
  var counts = [], steps = [], s, k, n, stops, stop, camped, links;
  for (s = 1; s <= M.steps; s++) {
    if (s === M.steps) n = 1;
    else n = rng() < M.threeChance && s > 1 ? M.stopsMax : M.stopsMin;
    counts.push(n);
  }
  for (s = 1; s <= M.steps; s++) {
    stops = [];
    camped = false;
    for (k = 0; k < counts[s - 1]; k++) {
      stop = { id: s + '-' + k, step: s, index: k, type: null, battle: null, next: [] };
      if (s === M.steps) {
        stop.type = 'boss';
        stop.battle = 'gate';
        stop.boss = LF.BOSSES[Math.floor(LF.makeRng(seed * 104729 + 5)() * LF.BOSSES.length)].id;
      } else {
        if (s >= M.campFrom && !camped && rng() < M.campChance) {
          stop.type = 'camp';
          camped = true;
        } else {
          stop.type = rng() < 0.5 ? 'gate' : 'survive';
        }
        if (stop.type === 'gate' || stop.type === 'survive') stop.battle = stop.type;
      }
      stops.push(stop);
    }
    if (s === M.steps - 1 && !camped) {
      k = Math.floor(rng() * stops.length);
      stops[k].type = 'camp';
      stops[k].battle = null;
    }
    steps.push(stops);
  }
  for (s = 0; s < M.steps - 1; s++) {
    links = LF.mapLinks(steps[s].length, steps[s + 1].length, rng);
    links.forEach(function (l) { steps[s][l[0]].next.push(steps[s + 1][l[1]].id); });
  }
  var parents = {};
  steps.forEach(function (row) { row.forEach(function (st) { parents[st.id] = []; }); });
  steps.forEach(function (row) { row.forEach(function (st) { st.next.forEach(function (id) { parents[id].push(st); }); }); });
  function canBeElite(t) {
    if (t.step < M.eliteFrom || t.type === 'camp' || t.type === 'elite' || t.type === 'boss') return false;
    return parents[t.id].every(function (p) {
      return p.next.some(function (id) {
        var o = LF.mapStop(steps, id);
        return o !== t && o.type !== 'elite';
      });
    });
  }
  for (s = 0; s < M.steps - 1; s++) {
    steps[s].forEach(function (st) {
      if (st.next.length < 2 || rng() >= M.eliteChance) return;
      var targets = st.next.map(function (id) { return LF.mapStop(steps, id); });
      var open = targets.filter(function (t) { return t.type !== 'elite'; }).filter(canBeElite);
      if (targets.some(function (t) { return t.type === 'elite'; }) || open.length === 0) return;
      var t = open[Math.floor(rng() * open.length)];
      t.type = 'elite';
      t.battle = rng() < 0.5 ? 'gate' : 'survive';
    });
  }
  var byId = {};
  steps.forEach(function (row) { row.forEach(function (st) { byId[st.id] = st; }); });
  var trng = LF.makeRng(seed * 31337 + 11), frng = LF.makeRng(seed * 7717 + 3);
  steps.forEach(function (row) {
    row.forEach(function (st) {
      var roll = frng();
      st.faction = 'bone';
      if (st.type === 'boss') st.faction = LF.bossOf(st.boss).faction;
      else if (st.type !== 'camp' && st.step > 1) {
        if (st.type === 'elite' || (st.step >= 5 && st.step <= 8 && roll < 0.35)) st.faction = 'mixed';
        else st.faction = roll < 0.55 ? 'bone' : 'imp';
      }
      st.throw = null;
      st.curse = 0;
      if (st.type === 'elite' && trng() < LF.MAP.throwElite) {
        st.throw = { from: 2, every: 4, count: st.step < 8 ? 1 : 2 };
        st.curse = 1;
      }
    });
  });
  LF.separateOptions(steps, byId, seed);
  steps.forEach(function (row) {
    row.forEach(function (st) {
      st.reward = LF.REWARD_OF[st.type];
      st.threat = st.type === 'camp' ? null : LF.stopThreat(st);
      st.pressure = LF.stopPressure(st);
    });
  });
  return { seed: seed, steps: steps, byId: byId };
};

if (typeof module !== 'undefined') module.exports = LF;
