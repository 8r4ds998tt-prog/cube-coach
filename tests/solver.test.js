// node tests/solver.test.js [cubes]  -- solves random cubes by every route and replays the result independently
require('../js/cube.js'); require('../js/solver.js');
const { Cube: C, Solver } = globalThis, N = +process.argv[2] || 3000;
const stat = {}, cases = {}; let fails = 0;
const at = (st, n) => C.at(st, n), home = (st, n) => at(st, n).every((x, k) => x === st[C.centre(n[k])]);
const all = (st, l) => l.split(' ').every(n => home(st, n));
const Yup = (st, l) => l.split(' ').every(n => at(st, n)[0] === st[4]);
const cross = st => all(st, 'DF DR DB DL'), first = st => cross(st) && all(st, 'DFR DFL DBL DBR'), two = st => first(st) && all(st, 'FR FL BR BL');
// what must be true when each stage ends
const after = {
  daisy: st => cross(st) || 'UF UR UB UL'.split(' ').every(n => at(st, n)[0] === st[31]),
  cross, direct: cross, corners: first, middle: two, pairs: two,
  ycross: st => two(st) && Yup(st, 'UF UR UB UL'), eo: st => two(st) && Yup(st, 'UF UR UB UL'),
  yedges: st => two(st) && all(st, 'UF UR UB UL'),
  yplace: st => two(st) && all(st, 'UF UR UB UL') && 'UFR UFL UBL UBR'.split(' ').every(n => C.same(at(st, n), [...n].map(f => st[C.centre(f)]))),
  co: st => two(st) && Yup(st, 'UF UR UB UL UFR UFL UBL UBR'),
  cp: st => two(st) && Yup(st, 'UF UR UB UL UFR UFL UBL UBR'), ytwist: C.isSolved, ep: C.isSolved,
};
function run(state, label) {
  for (const [route, opts] of [['daisy', {}], ['daisy', { oneTrick: true }], ['direct', {}], ['pairs', {}]]) {
    const key = route + (opts.oneTrick ? '+trick' : '');
    try {
      const r = Solver.solve(state, route, opts); let st = state;
      for (const s of r.stages) {
        for (const x of s.steps) {
          if (!x.title || !x.text || /undefined|NaN|\{Y\}/.test(x.title + x.text + (x.note || ''))) throw Error('bad words: ' + x.title + x.text);
          st = C.applyAll(st, x.moves.map(m => m.m)); const k = s.id + ': ' + x.title.replace(/\{\d\}/g, '#'); cases[k] = (cases[k] || 0) + 1;
        }
        if (!after[s.id](st)) throw Error('stage not reached: ' + s.id);
      }
      if (!C.isSolved(st) || !r.solved) throw Error('not solved');
      if (label === "random") { const a = (stat[key] ||= { n: 0, sum: 0, max: 0, min: 999 }); a.n++; a.sum += r.turns; a.max = Math.max(a.max, r.turns); a.min = Math.min(a.min, r.turns); }
  } catch (e) { if (fails++ < 5) console.log('FAIL', key, label, e.message); }
  }
}
const t0 = Date.now();
for (let i = 0; i < N; i++) run(C.randomState([1, 3, 2, 0, 4, 5]).state, 'random');
// awkward starts: nearly solved cubes, one or two turns out, and last-layer-only cases
const F = [...'URFDLB'].flatMap(f => [f, f + "'", f + '2']), S0 = C.solvedState();
run(S0, 'solved');
for (const a of F) { run(C.apply(S0, a), a); for (const b of F) run(C.applyAll(S0, [a, b]), a + b); }
const LL = ["R U R' U R U2 R'", "F R U R' U' F'", "R U R' U' R' F R2 U' R' U' R U R' F'", "M2 U M2 U2 M2 U M2", "U R U' L' U R' U' L"];
for (let i = 0; i < N; i++) { let st = S0; for (let k = 0; k < 5; k++) st = C.applyAll(st, LL[Math.random() * 5 | 0] + ' ' + ['U', "U'", 'U2', 'y'][Math.random() * 4 | 0]); run(st, 'last layer'); }
// flipped / misplaced first-layer pieces with everything else solved
for (let i = 0; i < N; i++) { let st = S0; for (let k = 0; k < 3; k++) st = C.applyAll(st, ["U R U' R' U' F' U F", "R U R'", "F' U' F", 'y', 'U'][Math.random() * 5 | 0]); run(st, 'slots'); }
console.log(`${fails} failures, ${Date.now() - t0} ms`);
for (const k in stat) console.log(k.padEnd(12), `n=${stat[k].n} average ${(stat[k].sum / stat[k].n).toFixed(0)} turns, longest ${stat[k].max}`);
console.log('\nCases met:'); Object.keys(cases).sort().forEach(k => console.log(String(cases[k]).padStart(7), k));
process.exitCode = fails ? 1 : 0;
