// A cube that comes apart during Finish: the short way back has to solve it, say only true things, and be worth having.
// node tests/rescue.test.js [how many of each slip]
globalThis.window = globalThis; for (const f of ['cube', 'solver', 'words', 'cases', 'lesson']) require(`../js/${f}.js`);
const { Cube: C, Solver, Lesson, Words, Cases } = globalThis, N = +process.argv[2] || 40, T = "R' D' R D", X = n => Array(n).fill(T).join(' '), rnd = n => Math.floor(Math.random() * n), pick = l => l[rnd(l.length)], J = l => l.filter(Boolean).join(' ');
const LOW = ['DF', 'DR', 'DB', 'DL', 'DFR', 'DFL', 'DBL', 'DBR', 'FR', 'FL', 'BR', 'BL'], back = s => LOW.every(n => C.at(s, n).every((x, i) => x === s[C.centre(n[i])]));
let bad = 0; const fail = (...m) => { bad++; if (bad < 12) console.log('FAIL', ...m); };
const start = () => { let s = C.solvedState(); const k = [0, 0, 0].map(() => 2 * rnd(3)); k.push((12 - k[0] - k[1] - k[2]) % 6); for (const q of k) s = C.applyAll(s, J([X(q), 'U'])); return s; };
const held = s => ['', 'y', 'y2', "y'"].map(h => C.applyAll(s, h)).find(x => x[22] === 2); // entered with green facing you, whatever way it was held
const SLIPS = { 'stopped after one corner': () => X(pick([2, 4])), 'stopped part way through a round': () => J([X(pick([1, 2, 3])), pick(["R'", "R' D'", "R' D' R"])]), 'missed the last turn, then went on': () => J([X(1), "R' D' R", 'U', X(pick([2, 4]))]),
  'turned the whole cube between corners': () => J([X(pick([2, 4])), pick(['y', "y'"]), X(pick([2, 4]))]), 'mixed up the two buttons': () => J([X(4), 'U', X(4)]) };
for (const n in SLIPS) {
  let found = 0, turns = 0, whole = 0;
  for (let i = 0; i < N; i++) {
    const s = held(C.applyAll(start(), SLIPS[n]())); if (back(s)) { if (Solver.rescue(s)) fail(n, 'offered when nothing is wrong'); found++; continue; }
    const r = Solver.rescue(s); if (!r) { continue; } found++; turns += r.turns; whole += Solver.solve(s, 'daisy').turns;
    if (r.stages[0].id !== 'rescue' || !C.isSolved(C.applyAll(s, r.moves.join(' '))) || r.stages.slice(1).some(g => !g.steps.length)) fail(n, 'does not solve it');
    let st = s; r.stages.forEach((g, gi) => g.steps.forEach((x, xi) => { const b = Lesson.beats(g.id, x, st, xi === 0); let cur = st;
      if (b.filter(q => q.m !== undefined).map(q => q.m).join() !== x.moves.map((_, k) => k).join()) fail(n, 'a turn is missing or out of order', g.id);
      b.forEach(q => { if (q.at >= Cases.steps(g.id, true).length || /undefined/.test(q.say)) fail(n, 'bad words', q.say); if (q.m !== undefined) { cur = C.apply(cur, x.moves[q.m].m); const f = /so \{(\d)\} faces you/.exec(q.say); if (g.id === 'rescue' && f && cur[22] !== +f[1]) fail(n, 'says the wrong side faces you'); } });
      if (g.id === 'rescue' && b.some(q => /back together/.test(q.say)) !== back(cur)) fail(n, 'says the layers are back at the wrong time', xi); st = cur; }));
    for (const g of r.stages) if (!Words.STAGES[g.id] || !Words.PICTURES[g.id]) fail('no words for', g.id);
  }
  console.log(`${n}: ${found} of ${N} found, ${Math.round(turns / N)} turns instead of ${Math.round(whole / N)}`); if (found < N) fail(n, 'not always found', found, N);
}
let odd = 0, slow = 0; for (let i = 0; i < N; i++) { const s = C.randomState().state, t = Date.now(), r = Solver.rescue(s); slow = Math.max(slow, Date.now() - t); if (r) { odd++; if (!C.isSolved(C.applyAll(s, r.moves.join(' ')))) fail('random'); } }
console.log(`ordinary scrambles: offered for ${odd} of ${N}, slowest search ${slow} ms, ${bad} failures`); process.exitCode = bad ? 1 : 0;
