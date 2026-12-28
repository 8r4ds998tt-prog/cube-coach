// Staged human-style solver. Every route returns stages -> steps -> moves, with words for each step.
// In text, {n} stands for colour n; the page shows it as a swatch and a name.
(function (root) {
  const C = root.Cube;
  const { at, slot, centre, apply, applyAll, parse, move } = C;
  const TURNS = ['', 'U', "U'", 'U2'], SPINS = ['', 'y', "y'", 'y2'];
  const EDGES_U = ['UF', 'UR', 'UB', 'UL'], EDGES_M = ['FR', 'FL', 'BR', 'BL'], EDGES_D = ['DF', 'DR', 'DB', 'DL'];
  const CORN_U = ['UFR', 'UFL', 'UBL', 'UBR'], CORN_D = ['DFR', 'DFL', 'DBL', 'DBR'];
  const c = n => `{${n}}`;
  const list = m => (m ? [m] : []);
  const faceCol = (st, f) => st[centre(f)];
  const home = (st, n) => at(st, n).every((x, k) => x === faceCol(st, n[k]));
  const count = seq => seq.filter(m => !'xyz'.includes(m[0])).length;
  const has = (cols, ...w) => w.every(x => cols.includes(x));
  const where = (st, slots, cols) => slots.find(n => C.same(at(st, n), cols));
  const min = (arr, f) => arr.reduce((b, x) => (!b || f(x) < f(b) ? x : b), null);

  class Solve {
    constructor(state, opts) {
      this.st = state.slice(); this.stages = []; this.opts = opts;
      this.W = faceCol(state, 'D'); this.Y = faceCol(state, 'U');
    }
    stage(id) { this.stages.push({ id, steps: [] }); }
    // moves: [['setup', 'y U'], ['alg', "R U R'"]]
    step(info, parts) {
      const moves = [];
      for (const [kind, seq] of parts) for (const m of parse(seq)) { moves.push({ m, kind }); this.st = apply(this.st, m); }
      if (moves.length) this.stages[this.stages.length - 1].steps.push({ ...info, moves });
    }
    topEdges() { return EDGES_U.map(n => at(this.st, n)); }
    topCorners() { return CORN_U.map(n => at(this.st, n)); }
  }

  // ---------- white edges ----------
  const crossDone = st => EDGES_D.every(n => home(st, n));

  function daisy(S) {
    S.stage('daisy');
    if (crossDone(S.st)) return;
    const { W } = S;
    const petal = (st, n) => at(st, n)[0] === W;
    const petals = st => EDGES_U.filter(n => petal(st, n)).length;
    const free = (st, n) => TURNS.find(t => !petal(applyAll(st, t), n));
    while (petals(S.st) < 4) {
      const plans = [];
      for (const spin of SPINS) {
        const st = applyAll(S.st, spin);
        const add = (kind, n, build) => {
          const cols = at(st, n), seq = []; let s = st, busy = false;
          const go = m => { list(m).forEach(x => { seq.push(x); s = apply(s, x); }); };
          const clear = t => { const u = free(s, t); if (u) busy = true; go(u); };
          build(go, clear);
          plans.push({ spin, kind, n, cols, seq, busy, cost: seq.length + (spin ? 0.6 : 0) });
        };
        const Wf = (n, k) => at(st, n)[k] === W;
        if (Wf('FR', 0)) add('side', 'FR', (go, clear) => { clear('UR'); go('R'); });
        if (Wf('FL', 0)) add('side', 'FL', (go, clear) => { clear('UL'); go("L'"); });
        if (Wf('DF', 0)) add('under', 'DF', (go, clear) => { clear('UF'); go('F2'); });
        for (const [n, k] of [['DF', 1], ['UF', 1]]) if (Wf(n, k)) {
          const viaR = n === 'DF' ? "F'" : 'F', viaL = n === 'DF' ? 'F' : "F'";
          const kind = n === 'DF' ? 'low' : 'flipped';
          add(kind, n, (go, clear) => { if (n === 'DF') clear('UF'); go(viaR); clear('UR'); go('R'); });
          add(kind, n, (go, clear) => { if (n === 'DF') clear('UF'); go(viaL); clear('UL'); go("L'"); });
        }
      }
      const p = min(plans, x => x.cost), other = p.cols.find(x => x !== W), piece = `${c(W)}-${c(other)} edge`;
      const T = {
        side: ['Lift an edge from the middle row', `The ${piece} is in the middle row, with its ${c(W)} sticker facing you. One turn of that side lifts it to the top, ${c(W)} side up.`],
        under: ['Swing an edge up from underneath', `The ${piece} is on the bottom with ${c(W)} facing down. A half turn of the front carries it to the top with ${c(W)} facing up.`],
        low: ['Bottom edge facing outwards', `The ${piece} is on the bottom, but ${c(W)} faces you instead of the floor. A half turn would bring it up the wrong way round, so move it to the middle row first, then lift it.`],
        flipped: ['Flip a petal that’s the wrong way round', `The ${piece} is already on top, but ${c(W)} faces sideways. Drop it into the middle row, then lift it back with ${c(W)} up.`],
      }[p.kind];
      const special = p.kind === 'low' || p.kind === 'flipped';
      S.step({
        title: T[0], text: T[1], special, focus: [p.cols], pieces: `petal ${petals(S.st) + 1} of 4`,
        note: p.busy ? `There’s already a petal where this one needs to land. Turning the top first moves it out of the way.` : '',
      }, [['setup', list(p.spin)], ['alg', p.seq]]);
    }
  }

  function daisyToCross(S) {
    S.stage('cross');
    const { W } = S;
    for (let guard = 0; !crossDone(S.st) && guard < 8; guard++) {
      const plans = [];
      // the order the instructions give: petal to the front, top round to its centre, then face it
      for (const face of SPINS) for (const t of TURNS) for (const spin of SPINS) {
        const s = applyAll(S.st, face); if (at(s, 'UF')[0] !== W || (spin && !t)) continue;
        const b = at(s, 'UF')[1], st = applyAll(applyAll(s, t), spin);
        if (C.same(at(st, 'UF'), [W, b]) && b === faceCol(st, 'F')) plans.push({ face, spin, t, b, cost: (face ? 0.6 : 0) + (spin ? 0.6 : 0) + (t ? 1 : 0) });
      }
      const p = min(plans, x => x.cost);
      S.step({
        title: `Send the ${c(p.b)} petal down`, focus: [[W, p.b]], pieces: `petal ${EDGES_D.filter(n => home(S.st, n)).length + 1} of 4`,
        text: `Look at the side of the petal, not the top. Its ${c(p.b)} sticker must sit directly above the ${c(p.b)} centre. When they match, turn that face twice and the petal lands on the bottom.`,
        note: p.t ? '' : 'This one is already lined up, so there’s no need to turn the top.',
      }, [['setup', [...list(p.face), ...list(p.t), ...list(p.spin)]], ['alg', 'F2']]);
    }
  }

  // shortest turn sequence that brings one white edge home and leaves finished ones in place
  const CROSS_MOVES = ['U', 'R', 'F', 'L', 'D'].flatMap(f => [f, f + "'", f + '2']);
  let TO = null;
  function crossSearch(st, W, targets) {
    if (!TO) TO = Object.fromEntries(CROSS_MOVES.map(m => { const t = new Uint8Array(54); move(m).from.forEach((from, i) => { t[from] = i; }); return [m, t]; }));
    const all = [...EDGES_U, ...EDGES_M, ...EDGES_D];
    const start = targets.map(n => { const w = where(st, all, [W, faceCol(st, n[1])]); return slot[w][at(st, w).indexOf(W)]; });
    const goal = targets.map(n => slot[n][0]).join();
    if (start.join() === goal) return [];
    const seen = new Set([start.join()]); let front = [{ p: start, seq: [] }];
    while (front.length) {
      const next = [];
      for (const x of front) for (const m of CROSS_MOVES) {
        if (x.seq.length && x.seq[x.seq.length - 1][0] === m[0]) continue;
        const p = x.p.map(i => TO[m][i]), k = p.join();
        if (seen.has(k)) continue;
        const seq = [...x.seq, m];
        if (k === goal) return seq;
        seen.add(k); next.push({ p, seq });
      }
      front = next;
    }
  }
  function directCross(S) {
    S.stage('direct');
    const { W } = S;
    while (!crossDone(S.st)) {
      const plans = [];
      for (const spin of SPINS) {
        const st = applyAll(S.st, spin);
        if (home(st, 'DF')) continue;
        const done = EDGES_D.filter(n => home(st, n));
        const seq = crossSearch(st, W, [...done, 'DF']);
        plans.push({ spin, seq, st, done, col: faceCol(st, 'F'), cost: seq.length + (spin ? 0.6 : 0) });
      }
      const p = min(plans, x => x.cost), cols = [W, p.col];
      const n = where(p.st, C.EDGES, cols), wf = n[at(p.st, n).indexOf(W)], piece = `${c(W)}-${c(p.col)} edge`;
      let text, special = false;
      if (n === 'DF') { text = `The ${piece} is in the right place but flipped, so ${c(W)} faces you instead of down. Take it out, turn it round and put it back.`; special = true; }
      else if (n[0] === 'D') { text = `The ${piece} is on the bottom but in the wrong place${wf === 'D' ? '' : ' and facing outwards'}. Move it round to sit under the ${c(p.col)} centre.`; special = true; }
      else if (n[0] === 'U' && wf === 'U') text = `The ${piece} is on top with ${c(W)} facing up. Get its ${c(p.col)} side over the ${c(p.col)} centre, then swing it down.`;
      else if (n[0] === 'U') { text = `The ${piece} is on top, but ${c(W)} faces sideways, so a half turn would land it flipped. Go through the middle row instead.`; special = true; }
      else text = `The ${piece} is in the middle row. Line things up so one side turn drops it under the ${c(p.col)} centre with ${c(W)} facing down.`;
      S.step({
        title: `Place the ${c(p.col)} cross edge`, text, special, focus: [cols], pieces: `edge ${p.done.length + 1} of 4`,
        note: p.done.length && p.seq.length > 2 ? 'If a finished edge moves out of place on the way, that’s fine. It’s back by the last turn.' : '',
      }, [['setup', list(p.spin)], ['alg', p.seq]]);
    }
  }

  // ---------- white corners ----------
  function corners(S) {
    S.stage('corners');
    const { W } = S, trick = "R U R' U'";
    while (!CORN_D.every(n => home(S.st, n))) {
      const plans = [];
      for (const spin of SPINS) for (const t of TURNS) {
        const st = applyAll(applyAll(S.st, spin), t), cols = at(st, 'UFR');
        if (!C.same(cols, [W, faceCol(st, 'F'), faceCol(st, 'R')])) continue;
        const face = 'UFR'[cols.indexOf(W)];
        let alg = { R: "R U R'", F: "F' U' F", U: "R U2 R' U' R U R'" }[face], reps = 0;
        if (S.opts.oneTrick) {
          let s = st; const seq = [];
          while (!home(s, 'DFR')) { s = applyAll(s, trick); seq.push(...parse(trick)); reps++; }
          alg = seq;
        }
        plans.push({ spin, t, face, alg: parse(alg), reps, cols, cost: parse(alg).length + (spin ? 0.6 : 0) + (t ? 1 : 0) });
      }
      const n = CORN_D.filter(x => home(S.st, x)).length;
      if (plans.length) {
        const p = min(plans, x => x.cost), [a, b] = p.cols.filter(x => x !== W), piece = `${c(W)}-${c(a)}-${c(b)} corner`;
        const facing = { R: 'faces right', F: 'faces you', U: 'faces up' }[p.face];
        const text = S.opts.oneTrick
          ? `Put the ${piece} at the top-front-right, directly above its home between the ${c(a)} and ${c(b)} centres. Then repeat R U R′ U′ until it drops in with ${c(W)} facing down. ${c(W)} ${facing} here, so it takes ${p.reps === 1 ? 'one round' : p.reps + ' rounds'}.`
          : `Put the ${piece} at the top-front-right, directly above its home between the ${c(a)} and ${c(b)} centres. ${c(W)} ${facing}, ${{ R: 'so three turns on the right slot it in.', F: 'so do the same thing from the front instead.', U: 'which is the awkward one: the first four turns tip it on its side, then the last three slot it in.' }[p.face]}`;
        S.step({ title: { R: 'Corner with white facing right', F: 'Corner with white facing you', U: 'Corner with white facing up' }[p.face].replace('white', c(W)), text, special: p.face === 'U', focus: [p.cols], pieces: `corner ${n + 1} of 4`, reps: p.reps > 1 ? p.reps : 0 },
          [['setup', [...list(p.spin), ...list(p.t)]], ['alg', p.alg]]);
      } else {
        const spin = SPINS.find(s => { const st = applyAll(S.st, s); return at(st, 'DFR').includes(W) && !home(st, 'DFR'); });
        const st = applyAll(S.st, spin), cols = at(st, 'DFR');
        const twisted = C.same(cols, [W, faceCol(st, 'F'), faceCol(st, 'R')]);
        S.step({
          title: twisted ? 'Corner is home but twisted' : 'Corner is stuck in the wrong slot', special: true, out: true, focus: [cols], pieces: `corner ${n + 1} of 4`,
          text: `No ${c(W)} corners are left on top, but the bottom isn’t finished. This one is ${twisted ? 'in the right place with the wrong side down' : 'sitting in another corner’s home'}. Bring it up to the top and it becomes a normal case.`,
        }, [['setup', list(spin)], ['alg', "R U R'"]]);
      }
    }
  }

  // ---------- middle row ----------
  const RIGHT = "U R U' R' U' F' U F", LEFT = "U' L' U L U F U' F'";
  function middle(S) {
    S.stage('middle');
    const { Y } = S;
    while (!EDGES_M.every(n => home(S.st, n))) {
      const plans = [];
      for (const spin of SPINS) for (const t of TURNS) {
        const st = applyAll(applyAll(S.st, spin), t), [u, f] = at(st, 'UF');
        if (u === Y || f === Y || f !== faceCol(st, 'F')) continue;
        plans.push({ spin, t, u, f, right: u === faceCol(st, 'R'), cost: (spin ? 0.6 : 0) + (t ? 1 : 0) });
      }
      const n = EDGES_M.filter(x => home(S.st, x)).length;
      if (plans.length) {
        const p = min(plans, x => x.cost), dir = p.right ? 'right' : 'left';
        S.step({
          title: `Edge goes to the ${dir}`, focus: [[p.u, p.f]], pieces: `edge ${n + 1} of 4`,
          text: `The ${c(p.f)}-${c(p.u)} edge has no ${c(Y)}, so it belongs in the middle row. Match its front sticker to the ${c(p.f)} centre. Its top sticker is ${c(p.u)}, and the ${c(p.u)} side is on your ${dir}. Turn the top away from there, then pair the edge with its corner and slot both in together.`,
        }, [['setup', [...list(p.t), ...list(p.spin)]], ['alg', p.right ? RIGHT : LEFT]]);
      } else {
        const spin = SPINS.find(s => { const st = applyAll(S.st, s); return !home(st, 'FR') && !at(st, 'FR').includes(Y); });
        const st = applyAll(S.st, spin), cols = at(st, 'FR'), flipped = C.same(cols, [faceCol(st, 'F'), faceCol(st, 'R')]);
        S.step({
          title: flipped ? 'Edge is home but flipped' : 'Edge is stuck in the wrong slot', special: true, out: true, focus: [cols], pieces: `edge ${n + 1} of 4`,
          text: `Every edge on top has ${c(Y)} on it, so there’s nothing to insert, yet the middle row isn’t finished. The ${c(cols[0])}-${c(cols[1])} edge is ${flipped ? 'in its own slot the wrong way round' : 'in another edge’s slot'}. Do the “goes to the right” turns once to knock it out to the top.`,
        }, [['setup', list(spin)], ['alg', RIGHT]]);
      }
    }
  }

  // ---------- last layer: beginner ----------
  const up = (S, st = S.st) => EDGES_U.filter(n => at(st, n)[0] === S.Y);
  function yellowCross(S, quick) {
    S.stage(quick ? 'eo' : 'ycross');
    const { Y } = S;
    for (let guard = 0; up(S).length < 4 && guard < 4; guard++) {
      const on = up(S), focus = S.topEdges(), LINE = "F R U R' U' F'", ELL = "F U R U' R' F'";
      if (!on.length) S.step({ title: 'Dot: no edges facing up', special: true, focus, text: `Only the ${c(Y)} centre is showing, with no ${c(Y)} edges next to it. Ignore the corners. It doesn’t matter which way you hold the cube: do the turns once and you’ll get an L shape.` }, [['alg', LINE]]);
      else {
        const line = C.same(on, ['UF', 'UB']) || C.same(on, ['UR', 'UL']);
        const t = TURNS.find(x => C.same(up(S, applyAll(S.st, x)), line ? ['UL', 'UR'] : ['UL', 'UB']));
        if (line) S.step({ title: 'Line', focus, text: `Two ${c(Y)} edges make a straight line through the centre. Hold the line flat, running left to right, and do the turns once.` }, [['setup', list(t)], ['alg', LINE]]);
        else if (quick) S.step({ title: 'L shape', focus, text: `Two ${c(Y)} edges make an L. Hold it so they sit at the back and left, like nine o’clock. This version swaps the middle turns and finishes in one go.` }, [['setup', list(t)], ['alg', ELL]]);
        else S.step({ title: 'L shape', focus, text: `Two ${c(Y)} edges make an L. Hold it so they sit at the back and left, like nine o’clock, and do the turns once. You’ll get a line next.` }, [['setup', list(t)], ['alg', LINE]]);
      }
    }
  }

  const SUNE = "R U R' U R U2 R'";
  function yellowEdges(S) {
    S.stage('yedges');
    for (let guard = 0; !EDGES_U.every(n => home(S.st, n)) && guard < 4; guard++) {
      const focus = S.topEdges();
      const looks = TURNS.map(t => { const st = applyAll(S.st, t); return { t, ok: EDGES_U.filter(n => home(st, n)) }; });
      const all = looks.find(l => l.ok.length === 4);
      if (all) { S.step({ title: 'Just turn the top', focus, text: 'The four edges are already in the right order. Turn the top until every side sticker matches its centre.' }, [['setup', all.t]]); break; }
      const adj = looks.find(l => l.ok.length === 2 && !C.same(l.ok, ['UF', 'UB']) && !C.same(l.ok, ['UR', 'UL']));
      if (adj) {
        const st = applyAll(S.st, adj.t), spin = SPINS.find(s => { const x = applyAll(st, s); return home(x, 'UB') && home(x, 'UR'); });
        S.step({ title: 'Two neighbours match', focus, text: 'Turn the top until exactly two edges next to each other match their centres. Hold those two at the back and the right, then do the turns. The last turn of the top lines everything up.' }, [['setup', [...list(adj.t), ...list(spin)]], ['alg', SUNE + ' U']]);
      } else {
        const opp = looks.find(l => l.ok.length === 2);
        S.step({ title: 'Two opposite edges match', special: true, focus, text: 'The only matches are opposite each other, so you can’t hold them at the back and right. Do the turns once from here. Afterwards, two neighbours will match.' }, [['setup', list(opp.t)], ['alg', SUNE]]);
      }
    }
  }

  const placed = (st, n) => C.same(at(st, n), [...n].map(f => faceCol(st, f)));
  function yellowCornersPlace(S) {
    S.stage('yplace');
    const ALG = "U R U' L' U R' U' L";
    for (let guard = 0; !CORN_U.every(n => placed(S.st, n)) && guard < 4; guard++) {
      const focus = S.topCorners(), ok = CORN_U.filter(n => placed(S.st, n));
      if (!ok.length) S.step({ title: 'No corner is in place yet', special: true, focus, text: 'A corner counts as in place when its three colours match the three sides it touches, even if it’s twisted. None do yet, so do the turns once from any side. One will be right afterwards.' }, [['alg', ALG]]);
      else {
        const spin = SPINS.find(s => placed(applyAll(S.st, s), 'UFR')), again = guard > 0 && S.stages[S.stages.length - 1].steps.some(x => x.good);
        S.step({ title: again ? 'Same again' : 'Keep the good corner at front-right', good: true, focus, text: again ? 'The other three corners still need one more step round. Keep the good corner at the top-front-right and do exactly the same turns again.' : 'One corner has the right three colours for its spot, even if it’s twisted. Hold it at the top-front-right. The turns move the other three round and leave it alone. This takes one or two goes.' }, [['setup', list(spin)], ['alg', ALG]]);
      }
    }
  }

  function yellowCornersTwist(S) {
    S.stage('ytwist');
    const { Y } = S, ALG = "R' D' R D", good = st => at(st, 'UFR')[0] === Y;
    const wrong = () => CORN_U.filter(n => at(S.st, n)[0] !== Y).length;
    const total = wrong(); let first = true;
    while (wrong()) {
      const opts = first ? SPINS : TURNS;
      const t = min(opts.filter(x => !good(applyAll(S.st, x))), x => (x === '' ? 0 : x[1] === '2' ? 2 : 1));
      const st = applyAll(S.st, t), cols = at(st, 'UFR'); let s = st, reps = 0;
      while (!good(s)) { s = applyAll(s, ALG + ' ' + ALG); reps += 2; }
      S.step({
        title: first ? 'Twist the first corner' : 'Bring the next corner round', focus: [cols], reps, pieces: `corner ${total - wrong() + 1} of ${total}`,
        text: first ? `Hold a corner that needs twisting at the top-front-right. Repeat R′ D′ R D until its ${c(Y)} sticker faces up. This one takes ${reps} rounds.`
          : `Turn only the top layer to bring the next unfinished corner to the top-front-right. Keep the whole cube facing the same way. Then repeat R′ D′ R D until ${c(Y)} faces up, ${reps} rounds this time.`,
        note: first ? 'The lower layers will look scrambled while you do this. That’s expected. They come back when the last corner is done, as long as you always finish the full four turns.' : 'Still looks scrambled? Keep going.',
      }, [['setup', list(t)], ['alg', Array(reps).fill(ALG).join(' ')]]);
      first = false;
    }
    finishTurn(S);
  }
  function finishTurn(S) {
    if (C.isSolved(S.st)) return;
    const t = TURNS.find(x => C.isSolved(applyAll(S.st, x)));
    if (t) S.step({ title: 'Final turn of the top', focus: null, text: 'Everything is in order. Turn the top until the sides match, and the cube is solved.' }, [['setup', t]]);
  }

  // ---------- pairs route ----------
  const PAIR_MACROS = [...TURNS.slice(1), "R U R'", "R U' R'", "R U2 R'", "F' U F", "F' U' F", "F' U2 F"].map(parse);
  let PAIR_TO = null, PAIR_TABLE = null;
  function pairTable() {
    // cheapest way home for every corner/edge arrangement around the front-right slot, searched outward from solved
    PAIR_TO = PAIR_MACROS.map(seq => { const st = applyAll(C.STICKERS.map((_, i) => i), C.invertAll(seq)); return st; });
    const goal = [slot.DFR[0], slot.FR[0]], T = { [goal.join()]: { cost: 0, seq: [] } };
    let open = [{ p: goal, cost: 0 }];
    while (open.length) {
      open.sort((a, b) => a.cost - b.cost);
      const x = open.shift(), kx = T[x.p.join()];
      if (kx.cost < x.cost) continue;
      PAIR_MACROS.forEach((seq, i) => {
        // sticker that was at q moves to x.p after seq, so q = where x.p came from
        const from = seq.slice().reverse().reduce((idx, m) => idx.map(k => move(m).from[k]), x.p);
        const k = from.join(), cost = x.cost + seq.length;
        if (!T[k] || cost < T[k].cost) { T[k] = { cost, seq: [...seq, ...kx.seq] }; open.push({ p: from, cost }); }
      });
    }
    return T;
  }
  function pairPlan(st, W) {
    if (!PAIR_TABLE) PAIR_TABLE = pairTable();
    const f = faceCol(st, 'F'), r = faceCol(st, 'R');
    const cs = where(st, [...CORN_U, 'DFR'], [W, f, r]), es = where(st, [...EDGES_U, 'FR'], [f, r]);
    if (!cs || !es) return null;
    const hit = PAIR_TABLE[[slot[cs][at(st, cs).indexOf(W)], slot[es][at(st, es).indexOf(f)]].join()];
    return hit && { ...hit, cs, es, cols: [[W, f, r], [f, r]] };
  }
  const PAIR_SLOTS = [['DFR', 'FR'], ['DFL', 'FL'], ['DBR', 'BR'], ['DBL', 'BL']];
  const pairHome = (st, [a, b]) => home(st, a) && home(st, b);
  function bestPair(st, W) {
    const plans = [];
    for (const spin of SPINS) {
      const s = applyAll(st, spin);
      if (pairHome(s, PAIR_SLOTS[0])) continue;
      const p = pairPlan(s, W);
      if (p) plans.push({ ...p, spin, f: faceCol(s, 'F'), r: faceCol(s, 'R'), total: p.cost + (spin ? 0.6 : 0) });
    }
    return min(plans, x => x.total);
  }
  function pairs(S) {
    S.stage('pairs');
    const { W } = S, done = () => PAIR_SLOTS.filter(p => pairHome(S.st, p)).length;
    while (done() < 4) {
      const p = bestPair(S.st, W), n = done();
      if (p) {
        const inC = p.cs === 'DFR', inE = p.es === 'FR', pair = `${c(p.f)}-${c(p.r)}`;
        const [title, text, special] = inC && inE ? ['Pair is in its slot the wrong way round', `Both ${pair} pieces are in the right slot, but at least one is turned wrongly. Take them out, sort them on top, and put them back together.`, true]
          : inC ? ['Corner is already in the slot', `The ${pair} corner is in the slot while its edge is on top. Lift the corner out so it meets the edge, then slot them in as a pair.`, true]
            : inE ? ['Edge is already in the slot', `The ${pair} edge is in the slot while its corner is on top. Lift the edge out to join the corner, then slot them in as a pair.`, true]
              : p.cost <= 4 ? ['Easy pair', `The ${pair} corner and edge are both on top and ready to go. Open the slot, let the pair drop in, and close it.`, false]
                : ['Make a pair, then slot it', `The ${pair} corner and edge are both on top but not joined correctly. The first few turns line them up as a pair, and the last three put them in the slot.`, false];
        S.step({ title, text, special, focus: p.cols, pieces: `pair ${n + 1} of 4` }, [['setup', list(p.spin)], ['alg', p.seq]]);
        continue;
      }
      // nothing reachable: something is trapped in another pair's slot. Look for the pop that helps most.
      let found = null, layer = [{ st: S.st, parts: [] }];
      for (let depth = 0; depth < 3 && !found; depth++) {
        const next = [], hits = [];
        for (const x of layer) for (const spin of SPINS) {
          const s = applyAll(x.st, spin);
          if (pairHome(s, PAIR_SLOTS[0])) continue;
          for (const t of TURNS) for (const alg of ["R U R'", "R U' R'", "F' U F", "F' U' F"]) {
            const parts = [...x.parts, { setup: [...list(spin), ...list(t)], alg }], st = applyAll(applyAll(s, t), alg), b = bestPair(st, W);
            const cost = parts.reduce((a, q) => a + q.setup.length + 3, 0) + (b ? b.total : 0);
            (b ? hits : next).push({ st, parts, cost });
          }
        }
        found = min(hits, x => x.cost); layer = next;
      }
      const part = found.parts[0], st = applyAll(S.st, part.setup);
      S.step({
        title: 'A piece is trapped in another slot', special: true, out: true, focus: [at(st, 'DFR'), at(st, 'FR')], pieces: `pair ${n + 1} of 4`,
        text: 'None of the remaining pairs has both pieces within reach, because at least one is stuck in a slot that belongs to a different pair. Lift out what’s in this slot, then carry on as normal.',
      }, [['setup', part.setup], ['alg', part.alg]]);
    }
  }

  const OLL = [
    ['Sune', 'One corner faces up. Hold it at the front-left.', "R U R' U R U2 R'"],
    ['Reverse Sune', 'One corner faces up. Hold it at the back-right this time.', "R U2 R' U' R U' R'"],
    ['H shape', 'No corners face up, and the {Y} side stickers come in two matching pairs, on the left and right.', "R U R' U R U' R' U R U2 R'"],
    ['Pi shape', 'No corners face up, with one pair of {Y} stickers together on the left side.', "R U2 R2 U' R2 U' R2 U2 R"],
    ['Headlights', 'Two neighbouring corners face up. Hold them at the back, so two {Y} stickers face you like headlights.', "R2 D R' U2 R D' R' U2 R'"],
    ['T shape', 'Two neighbouring corners face up. Hold them at the front, so the other two {Y} stickers point left and right.', "R U R D R' U' R D' R2"],
    ['Bow tie', 'Two diagonal corners face up. Hold the cube so the front-left corner has its {Y} sticker facing you.', "R' F R B' R' F' R B"],
  ];
  function orientCorners(S) {
    S.stage('co');
    const { Y } = S, good = st => CORN_U.every(n => at(st, n)[0] === Y) && EDGES_U.every(n => at(st, n)[0] === Y);
    if (good(S.st)) return;
    const hits = OLL.flatMap(([name, look, alg]) => TURNS.filter(t => good(applyAll(S.st, `${t} ${alg}`))).map(t => ({ name, look, alg, t })));
    const h = min(hits, x => parse(x.alg).length + (x.t ? 1 : 0));
    S.step({ title: h.name, look: h.look, focus: S.topCorners(), text: `${h.look.replace('{Y}', c(Y))} These turns finish the whole ${c(Y)} face in one go.` }, [['setup', list(h.t)], ['alg', h.alg]]);
  }
  const cornersOrdered = st => TURNS.some(t => CORN_U.every(n => home(applyAll(st, t), n)));
  function placeCorners(S) {
    S.stage('cp');
    if (cornersOrdered(S.st)) return;
    const T = "R U R' U' R' F R2 U' R' U' R U R' F'", DIAG = "F R U' R' U' R U R' F' R U R' U' R' F R F'";
    const t = TURNS.find(x => cornersOrdered(applyAll(S.st, `${x} ${T}`))), focus = S.topCorners();
    if (t !== undefined) S.step({ title: 'One side has matching corners', focus, text: 'Look for a side where both corner stickers are the same colour. Hold that side on the left. The turns swap the two corners on the right.' }, [['setup', list(t)], ['alg', T]]);
    else S.step({ title: 'No side has matching corners', special: true, focus, text: 'No side has two corner stickers the same, so two diagonal corners need to swap. Hold the cube any way round and do the longer version.' }, [['alg', DIAG]]);
  }
  const EPLL = [
    ['Three edges, anticlockwise', 'One side is completely finished. Hold it at the back. The other three edges move round one way.', "R U' R U R U R U' R' U' R2"],
    ['Three edges, clockwise', 'One side is completely finished. Hold it at the back. The other three edges move round the other way.', "R2 U R U R' U' R' U' R' U R'"],
    ['Opposite edges swap', 'No side is finished, and each edge belongs on the opposite side. M is the slice between left and right.', 'M2 U M2 U2 M2 U M2'],
    ['Neighbouring edges swap', 'No side is finished, and each edge belongs next door. M is the slice between left and right.', "M' U M2 U M2 U M' U2 M2"],
  ];
  function placeEdges(S) {
    S.stage('ep');
    const nearly = st => TURNS.some(t => C.isSolved(applyAll(st, t)));
    if (!nearly(S.st)) {
      const hits = EPLL.flatMap(([title, text, alg]) => TURNS.filter(t => nearly(applyAll(S.st, `${t} ${alg}`))).map(t => ({ title, text, alg, t })));
      const h = min(hits, x => parse(x.alg).length + (x.t ? 1 : 0));
      S.step({ title: h.title, text: h.text, focus: S.topEdges() }, [['setup', list(h.t)], ['alg', h.alg]]);
    }
    finishTurn(S);
  }

  // ---------- routes ----------
  const beginner = [corners, middle, S => yellowCross(S), yellowEdges, yellowCornersPlace, yellowCornersTwist];
  const ROUTES = {
    daisy: { name: 'Daisy', run: [daisy, daisyToCross, ...beginner] },
    direct: { name: 'Straight to the cross', run: [directCross, ...beginner] },
    pairs: { name: 'Pairs', run: [directCross, pairs, S => yellowCross(S, true), orientCorners, placeCorners, placeEdges] },
  };
  function solve(state, route = 'daisy', opts = {}) {
    const S = new Solve(state, opts);
    if (!C.isSolved(state)) for (const f of ROUTES[route].run) f(S);
    const moves = S.stages.flatMap(s => s.steps.flatMap(x => x.moves.map(m => m.m)));
    return { route, stages: S.stages, final: S.st, turns: count(moves), moves, solved: C.isSolved(S.st) };
  }
  // A slip in Finish leaves the lower layers in pieces with very little really wrong. Look for the few turns that bring the bottom
  // two layers back, then carry on from there with the usual last stages. Null if there's nothing near enough to be worth it.
  let NEAR = null;
  function rescue(state, opts = {}) {
    const ids = C.STICKERS.map((_, i) => i), top = [...EDGES_U, ...CORN_U].flatMap(n => slot[n]), low = ids.filter(i => i > 8 && !top.includes(i)), ROUND = "R' D' R D";
    const back = s => low.every(i => s[i] === s[Math.floor(i / 9) * 9 + 4]);
    if (back(state)) return null; // the bottom two layers are fine, so the usual stages start at the right place already
    NEAR ||= [...[1, 2, 3, 4, 5].map(k => ({ alg: Array(k).fill(ROUND).join(' '), reps: k, title: k === 1 ? 'Four turns' : `The same four turns, ${k} times` })), ...["D' R D", 'R D', 'D', 'R', "R'", "D'"].map(alg => ({ alg, title: 'Undo the slip' })),
      ...['U', "U'", 'U2'].map(alg => ({ alg, title: 'Turn the top' })), ...['y', "y'", 'y2'].map(alg => ({ alg, title: 'Turn the whole cube' }))].map(t => ({ ...t, from: applyAll(ids, t.alg), n: t.alg[0] === 'y' ? 0 : parse(t.alg).length }));
    const seen = new Set([state.join('')]); let open = [{ s: state, seq: [], n: 0 }], hits = [];
    for (let d = 0; d < 4 && !hits.length; d++) {
      const next = [];
      for (const o of open) for (const t of NEAR) {
        const s = t.from.map(i => o.s[i]), k = s.join(''); if (seen.has(k)) continue; seen.add(k);
        const x = { s, seq: [...o.seq, t], n: o.n + t.n }; (back(s) ? hits : next).push(x);
      }
      open = next;
    }
    if (!hits.length) return null;
    const best = min(hits.sort((a, b) => a.n - b.n).slice(0, 12).map(h => ({ ...h, rest: solve(h.s, 'daisy', opts) })), h => h.n + h.rest.turns), whole = solve(state, 'daisy', opts);
    if (best.n + best.rest.turns >= whole.turns) return null;
    const steps = best.seq.map(t => ({ title: t.title, text: '', focus: null, reps: t.reps, moves: parse(t.alg).map(m => ({ m, kind: 'alg' })) }));
    const moves = [...steps.flatMap(x => x.moves.map(m => m.m)), ...best.rest.moves];
    return { route: 'daisy', stages: [{ id: 'rescue', steps }, ...best.rest.stages.filter(g => g.steps.length)], final: best.rest.final, turns: best.n + best.rest.turns, back: best.n, moves, solved: best.rest.solved };
  }
  // every arrangement of one corner and its edge around the front-right slot, with the shortest way home for each.
  // The top is assumed to be turned so the corner (or, if that's in the slot, the edge) sits above the slot: 41 in all.
  function pairCases() {
    if (!PAIR_TABLE) PAIR_TABLE = pairTable();
    const out = [], add = (group, cs, w, es, f) => { const hit = PAIR_TABLE[[slot[cs][w], slot[es][f]].join()]; if (hit && hit.seq.length) out.push({ group, corner: cs, white: cs[w], edge: es, up: f ? 'right' : 'front', seq: hit.seq }); };
    for (const [g, w] of [['right', 2], ['front', 1], ['up', 0]]) for (const e of EDGES_U) for (const f of [0, 1]) add(g, 'UFR', w, e, f);
    for (const w of [0, 1, 2]) for (const f of [0, 1]) add('corner', 'DFR', w, 'UF', f);
    for (const w of [0, 1, 2]) for (const f of [0, 1]) add('edge', 'UFR', w, 'FR', f);
    for (const w of [0, 1, 2]) for (const f of [0, 1]) add('both', 'DFR', w, 'FR', f);
    return out;
  }
  root.Solver = { solve, rescue, ROUTES, pairCases, OLL, EPLL };
})(typeof globalThis !== 'undefined' ? globalThis : window);
