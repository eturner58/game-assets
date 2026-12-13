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
        var roll = rng();
        if (roll < 0.34) dj = 0;
        else if (roll < 0.67) di = 0;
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

LF.newMap = function (seed) {
  var M = LF.MAP, rng = LF.makeRng(seed * 7919 + 13);
  var counts = [], steps = [], s, k, n, stops, stop, camped, r, links;
  for (s = 1; s <= M.steps; s++) {
    if (s === M.steps) n = 1;
    else n = M.stopsMin + Math.floor(rng() * (M.stopsMax - M.stopsMin + 1));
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
      } else {
        r = rng();
        if (s >= M.eliteFrom && r < M.eliteChance) {
          stop.type = 'elite';
        } else if (s >= M.campFrom && !camped && rng() < M.campChance) {
          stop.type = 'camp';
          camped = true;
        } else {
          stop.type = rng() < 0.5 ? 'gate' : 'survive';
        }
        if (stop.type === 'gate' || stop.type === 'survive') stop.battle = stop.type;
        else if (stop.type === 'elite') stop.battle = rng() < 0.5 ? 'gate' : 'survive';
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
  var byId = {};
  steps.forEach(function (row) { row.forEach(function (st) { byId[st.id] = st; }); });
  return { seed: seed, steps: steps, byId: byId };
};

if (typeof module !== 'undefined') module.exports = LF;
