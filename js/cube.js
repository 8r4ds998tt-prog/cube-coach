// Cube model: 54 stickers, moves as permutations, piece lookup, and checks for impossible cubes.
// Faces are indexed U R F D L B = 0..5. A state is an array of 54 colour ids (or null when not entered).
(function (root) {
  const FACES = 'URFDLB';
  const NORMAL = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];

  // position + outward normal for every sticker; x right, y up, z towards the viewer
  const STICKERS = [];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 9; i++) {
    const r = Math.floor(i / 3), c = i % 3;
    const p = [
      [c - 1, 1, r - 1], [1, 1 - r, 1 - c], [c - 1, 1 - r, 1],
      [c - 1, -1, 1 - r], [-1, 1 - r, c - 1], [1 - c, 1 - r, -1],
    ][f];
    STICKERS.push({ p, n: NORMAL[f], f, i });
  }
  const keyOf = (p, n) => p.join() + '|' + n.join();
  const INDEX = {};
  STICKERS.forEach((s, i) => { INDEX[keyOf(s.p, s.n)] = i; });

  // one quarter turn about an axis; dir -1 is clockwise seen from the positive end
  function rot(v, axis, dir) {
    const a = (axis + 1) % 3, b = (axis + 2) % 3, o = v.slice();
    o[a] = -dir * v[b] || 0;
    o[b] = dir * v[a] || 0;
    return o;
  }

  // base letter -> axis, layers that move, direction of a plain (clockwise) turn
  const BASE = {
    U: [1, [1], -1], D: [1, [-1], 1], R: [0, [1], -1], L: [0, [-1], 1], F: [2, [1], -1], B: [2, [-1], 1],
    M: [0, [0], 1], y: [1, [-1, 0, 1], -1], x: [0, [-1, 0, 1], -1], z: [2, [-1, 0, 1], -1],
  };
  const MOVE_CACHE = {};
  function move(name) {
    if (MOVE_CACHE[name]) return MOVE_CACHE[name];
    const [axis, layers, d] = BASE[name[0]];
    const turns = name[1] === '2' ? 2 : 1;
    const dir = name[1] === "'" ? -d : d;
    const from = STICKERS.map((_, i) => i);
    STICKERS.forEach((s, i) => {
      if (!layers.includes(s.p[axis])) return;
      let p = s.p, n = s.n;
      for (let t = 0; t < turns; t++) { p = rot(p, axis, dir); n = rot(n, axis, dir); }
      from[INDEX[keyOf(p, n)]] = i;
    });
    return (MOVE_CACHE[name] = { name, axis, layers, dir, turns, from });
  }
  // where a space (a list of sticker places) goes in a turn: with its layer, except that turning the top only moves pieces in and out of it
  const carry = (space, name) => { if (name[0] === 'U') return space; const f = move(name).from; return space.map(i => f.indexOf(i)); };
  const apply = (state, name) => { const f = move(name).from; return f.map(i => state[i]); };
  const parse = s => (Array.isArray(s) ? s : s.split(/\s+/).filter(Boolean));
  const applyAll = (state, seq) => parse(seq).reduce(apply, state);
  const invert = m => (m[1] === '2' ? m : m[1] === "'" ? m[0] : m + "'");
  const invertAll = seq => parse(seq).slice().reverse().map(invert);

  // piece slots by name, e.g. UF -> [sticker on U, sticker on F]
  const slot = {};
  const EDGES = 'UF UR UB UL FR FL BR BL DF DR DB DL'.split(' ');
  const CORNERS = 'UFR UFL UBL UBR DFR DFL DBL DBR'.split(' ');
  for (const name of [...EDGES, ...CORNERS]) {
    const ns = [...name].map(ch => NORMAL[FACES.indexOf(ch)]);
    const p = [0, 1, 2].map(k => ns.reduce((a, n) => a + n[k], 0));
    slot[name] = ns.map(n => INDEX[keyOf(p, n)]);
  }
  const centre = f => FACES.indexOf(f) * 9 + 4;
  const at = (state, name) => slot[name].map(i => state[i]);
  const solvedState = (centres = [0, 1, 2, 3, 4, 5]) => STICKERS.map(s => centres[s.f]);
  const isSolved = st => st.every((c, i) => c === st[Math.floor(i / 9) * 9 + 4]);
  const same = (a, b) => a.length === b.length && a.every(x => b.includes(x));

  function randomState(centres, rnd = Math.random) {
    // random legal cube: random pieces, then repaired into the reachable set
    let st = solvedState(centres), last = '', seq = [];
    while (seq.length < 25) {
      const f = 'URFDLB'[Math.floor(rnd() * 6)];
      if (f === last[0] || (last[1] === f)) continue;
      last = f + ({ U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' }[f]);
      seq.push(f + ['', "'", '2'][Math.floor(rnd() * 3)]);
    }
    return { state: applyAll(st, seq), scramble: seq };
  }

  // ---------- checks ----------
  // Works out whether the stickers describe a cube that can really exist, and if not, says why.
  function check(state, nameOf) {
    const cent = [0, 1, 2, 3, 4, 5].map(f => state[f * 9 + 4]);
    const out = { ok: false, problems: [], fixable: null };
    const add = (title, text, stickers) => out.problems.push({ title, text, stickers });
    const blanks = state.map((c, i) => (c == null ? i : -1)).filter(i => i >= 0);
    if (blanks.length) {
      add('Some stickers are blank', `${blanks.length} sticker${blanks.length > 1 ? 's still need' : ' still needs'} a colour.`, blanks);
      return out;
    }
    const over = [], under = [];
    cent.forEach(c => {
      const n = state.filter(x => x === c).length;
      if (n > 9) over.push([c, n]); if (n < 9) under.push([c, n]);
    });
    if (over.length) {
      const say = ([c, n]) => `${n} ${nameOf(c)}`;
      add('The colour counts are off',
        `Every colour appears exactly 9 times. You have ${over.map(say).join(' and ')}, but only ${under.map(say).join(' and ')}.`,
        state.map((c, i) => (over.some(o => o[0] === c) && i % 9 !== 4 ? i : -1)).filter(i => i >= 0));
    }
    const oppOf = c => cent[(cent.indexOf(c) + 3) % 6];
    const solved = solvedState(cent);
    const homes = [...EDGES, ...CORNERS].map(n => ({ n, cols: at(solved, n) }));
    const seen = {}, place = {};
    let bad = false;
    for (const n of [...EDGES, ...CORNERS]) {
      const cols = at(state, n), kind = n.length === 2 ? 'edge' : 'corner', where = slotWords(n);
      const say = cols.map(nameOf).join('-');
      if (new Set(cols).size < cols.length) {
        bad = true;
        add(`The ${where} ${kind} repeats a colour`, `It reads ${say}. No piece has the same colour twice.`, slot[n]); continue;
      }
      if (cols.some(c => cols.includes(oppOf(c)))) {
        const a = cols.find(c => cols.includes(oppOf(c)));
        bad = true;
        add(`The ${where} ${kind} can’t exist`, `It reads ${say}, but ${nameOf(a)} and ${nameOf(oppOf(a))} are on opposite sides, so they never share a piece.`, slot[n]); continue;
      }
      const home = homes.find(h => h.cols.length === cols.length && same(h.cols, cols));
      if (kind === 'corner' && !sameTurn(n, cols, home.n, home.cols)) {
        bad = true;
        add(`The ${where} corner is a mirror image`, `It has the right three colours (${say}) in the wrong order round the corner. Two of them have probably been swapped.`, slot[n]); continue;
      }
      if (seen[home.n]) {
        bad = true;
        add(`The ${say} ${kind} appears twice`, `It's at the ${slotWords(seen[home.n])} and the ${where}. There is only one on the cube, so one of these is wrong.`, [...slot[seen[home.n]], ...slot[n]]); continue;
      }
      seen[home.n] = n; place[n] = home;
    }
    if (bad || over.length) return out;

    // every piece is genuine; is the arrangement reachable by turning?
    let flips = 0, twist = 0;
    for (const n of EDGES) flips += edgeFlip(n, at(state, n), place[n]);
    for (const n of CORNERS) twist += cornerTwist(n, at(state, n), cent);
    const parity = l => { const idx = l.map(n => l.indexOf(place[n].n)); let p = 0; for (let i = 0; i < idx.length; i++) for (let j = i + 1; j < idx.length; j++) p ^= idx[i] > idx[j]; return p; };
    const flip = flips % 2 === 1, tw = twist % 3, swap = parity(EDGES) !== parity(CORNERS);
    if (!flip && !tw && !swap) { out.ok = true; return out; }

    const steps = []; let fixed = state.slice();
    if (swap) {
      const a = at(fixed, 'UF'), b = at(fixed, 'UR');
      slot.UF.forEach((i, k) => { fixed[i] = b[k]; }); slot.UR.forEach((i, k) => { fixed[i] = a[k]; });
      steps.push({ text: 'Pop out the top-front and top-right edges and put each one back in the other’s place, keeping the sticker that faced up facing up.', stickers: [...slot.UF, ...slot.UR] });
      // swapping between slots UF and UR keeps U stickers on U, so flips are unchanged
    }
    if (flip) {
      const [a, b] = slot.UF; [fixed[a], fixed[b]] = [fixed[b], fixed[a]];
      steps.push({ text: 'Pop out the top-front edge, flip it over, and push it back into the same place.', stickers: slot.UF });
    }
    if (tw) {
      const [u, f, r] = slot.UFR, [cu, cf, cr] = [fixed[u], fixed[f], fixed[r]];
      const cw = () => { [fixed[r], fixed[f], fixed[u]] = [cu, cr, cf]; };
      const ccw = () => { [fixed[f], fixed[r], fixed[u]] = [cu, cf, cr]; };
      const total = () => CORNERS.reduce((s, n) => s + cornerTwist(n, at(fixed, n), cent), 0) % 3;
      cw(); let word = 'clockwise';
      if (total() !== 0) { fixed[u] = cu; fixed[f] = cf; fixed[r] = cr; ccw(); word = 'anticlockwise'; }
      steps.push({ text: `Grip the top-front-right corner and twist it one third of a turn ${word} without turning any layer.`, stickers: slot.UFR });
    }
    const why = [swap && 'two pieces are swapped', flip && 'one edge is flipped', tw && 'one corner is twisted'].filter(Boolean);
    add('This cube can’t be solved by turning',
      `Every piece is real, but ${why.join(' and ')}. Usually one sticker or two were entered wrongly. It can also really happen, when a cube has been dropped, taken apart, or had a corner twisted.`, []);
    out.fixable = { steps, state: fixed, why };
    return out;
  }
  // going clockwise round a corner, colours of the same piece always come in the same cyclic order
  const CW = {};
  CORNERS.forEach(n => {
    const ns = [...n].map(c => NORMAL[FACES.indexOf(c)]);
    const [a, b, c] = ns, det = a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    CW[n] = det > 0 ? [0, 2, 1] : [0, 1, 2];
  });
  function sameTurn(n1, c1, n2, c2) {
    const a = CW[n1].map(k => c1[k]), b = CW[n2].map(k => c2[k]), s = a.indexOf(b[0]);
    return a[(s + 1) % 3] === b[1];
  }
  const cornerTwist = (n, cols, cent) => CW[n].map(k => cols[k]).findIndex(c => c === cent[0] || c === cent[3]);
  const edgeFlip = (n, cols, home) => (cols[0] === home.cols[0] ? 0 : 1);

  // Work out blank stickers from the ones already filled in. Each piece exists once and fits only certain ways round, so a blank is
  // sure when every way of finishing the cube gives it the same colour. `clash` means no real cube fits what's been entered.
  function deduce(state) {
    const cent = [0, 1, 2, 3, 4, 5].map(f => state[f * 9 + 4]), solved = solvedState(cent), out = state.slice(), sure = [];
    const kinds = [EDGES, CORNERS].map(names => {
      const pieces = names.map(n => at(solved, n)), ways = n => pieces.flatMap((cols, p) => (n.length === 2 ? [[0, 1], [1, 0]] : [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]).map(o => ({ p, cols: o.map(k => cols[k]) })))
        .filter(w => w.cols.every((c, k) => state[slot[n][k]] == null || state[slot[n][k]] === c) && (n.length === 2 || sameTurn(n, w.cols, names[w.p], pieces[w.p])));
      return { names, opts: names.map(ways) };
    });
    const empty = kinds.flatMap(k => k.names.filter((_, i) => !k.opts[i].length)); if (empty.length) return { state: out, sure, clash: true, where: empty };
    // can every other place still be filled if this piece goes here?
    const fits = (opts, s0, p0) => {
      const used = new Map([[p0, s0]]), find = (s, seen) => { for (const p of new Set(opts[s].map(w => w.p))) { if (p === p0 || seen.has(p)) continue; seen.add(p); if (!used.has(p) || find(used.get(p), seen)) { used.set(p, s); return true; } } return false; };
      return opts.every((_, s) => s === s0 || find(s, new Set()));
    };
    for (const k of kinds) { k.opts = k.opts.map((l, s) => { const ok = new Map(); return l.filter(w => { if (!ok.has(w.p)) ok.set(w.p, fits(k.opts, s, w.p)); return ok.get(w.p); }); }); if (k.opts.some(l => !l.length)) return { state: out, sure, clash: true, where: [] }; }
    // few enough ways left: try them all, and keep only cubes that can really be solved
    const LIMIT = 400, every = k => { const order = k.opts.map((_, i) => i).sort((a, b) => k.opts[a].length - k.opts[b].length), done = [], pick = [], used = new Set(); let steps = 0;
      const go = d => { if (done.length > LIMIT || ++steps > 20000) return false; if (d === order.length) { done.push(pick.slice()); return true; } const s = order[d]; for (const w of k.opts[s]) { if (used.has(w.p)) continue; used.add(w.p); pick[s] = w; const ok = go(d + 1); used.delete(w.p); if (!ok) return false; } return true; };
      return go(0) ? done : null; };
    const E = every(kinds[0]), Q = E && every(kinds[1]); let full = null;
    if (E && Q && E.length * Q.length <= LIMIT) {
      const put = (st, k, l) => l.forEach((w, s) => slot[k.names[s]].forEach((i, j) => { st[i] = w.cols[j]; }));
      full = E.flatMap(e => Q.map(q => { const st = state.slice(); put(st, kinds[0], e); put(st, kinds[1], q); return st; })).filter(st => check(st, String).ok); if (!full.length) full = null;
    }
    kinds.forEach(k => k.names.forEach((n, s) => slot[n].forEach((i, j) => {
      if (state[i] != null) return; const c = new Set(full ? full.map(st => st[i]) : k.opts[s].map(w => w.cols[j])); if (c.size === 1) { out[i] = [...c][0]; sure.push(i); }
    })));
    return { state: out, sure, clash: false, where: [] };
  }

  // Sides copied down any way up: find every real cube they can make. Only sides with all nine colours are used, and blank ones are worked out
  // where they can be. `cubes` lists the answers, held the usual way; `near` the ones where every piece is real but turning can't reach it;
  // `sure` is false if some way of fitting the sides together leaves squares that can't be worked out.
  const QUARTER = [6, 3, 0, 7, 4, 1, 8, 5, 2], turned = (side, k) => { for (; k; k--) side = QUARTER.map(i => side[i]); return side; };
  function fit(state) {
    const cent = [0, 1, 2, 3, 4, 5].map(f => state[f * 9 + 4]), solved = solvedState(cent), out = { cubes: [], near: [], sure: true }, seen = new Set();
    const side = f => state.slice(f * 9, f * 9 + 9), full = [0, 1, 2, 3, 4, 5].filter(f => side(f).every(c => c != null));
    const homes = [...EDGES, ...CORNERS].map(n => ({ n, cols: at(solved, n) })), memo = new Map();
    const real = (n, cols) => { // could a real piece show these colours here? blanks can be anything
      const key = n + cols.join(); if (memo.has(key)) return memo.get(key);
      const known = cols.filter(c => c != null), ok = new Set(known).size === known.length && homes.some(h => h.n.length === n.length && known.every(c => h.cols.includes(c)) && (cols.length === 2 || known.length < 2 || sameTurnPart(n, cols, h.n, h.cols)));
      memo.set(key, ok); return ok;
    };
    const slots = homes.map(h => ({ n: h.n, last: Math.max(...slot[h.n].map(i => full.indexOf(Math.floor(i / 9)))) })), st = Array(54).fill(null); cent.forEach((c, f) => { st[f * 9 + 4] = c; });
    const go = d => {
      if (d === full.length) {
        const whole = full.length === 6 ? { state: st.slice(), clash: false } : deduce(st); if (whole.clash) return;
        if (whole.state.some(c => c == null)) { out.sure = false; return; }
        const k = whole.state.join(); if (seen.has(k)) return; seen.add(k);
        const r = check(whole.state, String); if (r.ok) out.cubes.push(whole.state); else if (r.fixable) out.near.push(whole.state); return;
      }
      const f = full[d], tried = new Set();
      for (let k = 0; k < 4; k++) {
        const t = turned(side(f), k), key = t.join(); if (tried.has(key)) continue; tried.add(key);
        t.forEach((c, i) => { st[f * 9 + i] = c; }); if (slots.every(q => q.last !== d || real(q.n, at(st, q.n)))) go(d + 1);
      }
      for (let i = 0; i < 9; i++) if (i !== 4) st[f * 9 + i] = null;
    };
    go(0); return out;
  }
  // Nothing fits: which one or two squares, put right, would make a real cube? How many there are of each colour says what to try.
  function slips(state) {
    const n = [0, 1, 2, 3, 4, 5].map(c => state.filter(x => x === c).length), over = n.flatMap((x, c) => Array(Math.max(0, x - 9)).fill(c)), under = n.flatMap((x, c) => Array(Math.max(0, 9 - x)).fill(c)), hits = new Map();
    const attempt = (...ch) => { const s = state.slice(); ch.forEach(([i, c]) => { s[i] = c; }); if (fit(s).cubes.length) hits.set(s.join(), { fix: s, stickers: ch.map(x => x[0]) }); }, of = c => state.map((x, i) => (x === c && i % 9 !== 4 ? i : -1)).filter(i => i >= 0);
    if (over.length === 1) of(over[0]).forEach(i => attempt([i, under[0]]));
    if (over.length === 2) for (const i of of(over[0])) for (const j of of(over[1])) if (i !== j) { attempt([i, under[0]], [j, under[1]]); if (under[0] !== under[1]) attempt([i, under[1]], [j, under[0]]); }
    if (!over.length) for (let i = 0; i < 54 && hits.size < 6; i++) for (let j = i + 1; j < 54; j++) if (i % 9 !== 4 && j % 9 !== 4 && state[i] !== state[j]) attempt([i, state[j]], [j, state[i]]);
    return [...hits.values()];
  }
  // the colours known so far run round this corner in the same order as on the real piece
  function sameTurnPart(n1, c1, n2, c2) {
    const a = CW[n1].map(k => c1[k]), b = CW[n2].map(k => c2[k]); return [0, 1, 2].some(s => a.every((c, i) => c == null || c === b[(i + s) % 3]));
  }

  const WORD = { U: 'top', D: 'bottom', F: 'front', B: 'back', R: 'right', L: 'left' };
  const slotWords = n => [...n].map(c => WORD[c]).join('-');

  root.Cube = { FACES, NORMAL, STICKERS, EDGES, CORNERS, slot, centre, at, move, carry, apply, applyAll, parse, invert, invertAll, solvedState, isSolved, randomState, check, deduce, fit, slips, turned, same, slotWords, rot };
})(typeof globalThis !== 'undefined' ? globalThis : window);
