// Entering a cube with every side copied any way up, and the slips people make while doing it.
// node tests/fit.test.js [how many of each kind]
globalThis.window = globalThis; require('../js/cube.js');
const C = globalThis.Cube, N = +process.argv[2] || 60, rnd = n => Math.floor(Math.random() * n), S0 = C.solvedState(), R = "D' R' D R", X = (n, r = R) => Array(n).fill(r).join(' '), J = (...l) => l.filter(Boolean).join(' ');
const finish = () => { let s = S0; const k = [0, 0, 0].map(() => 2 * rnd(3)); k.push((12 - k[0] - k[1] - k[2]) % 6); for (const q of k) s = C.applyAll(s, J(X(q), 'U')); return s; };
const KIND = { scrambled: () => C.randomState().state, 'last corners': finish, 'came apart in Finish': () => C.applyAll(finish(), J([X(2), X(4), "D' R' D", X(3, "R' D' R D")][rnd(4)], 'U', X(2))), 'a few turns': () => { let s = S0; for (let i = 0; i < 1 + rnd(4); i++) s = C.apply(s, 'RUFLDB'[rnd(6)]); return s; } };
const side = (s, f) => s.slice(f * 9, f * 9 + 9), copied = s => [0, 1, 2, 3, 4, 5].flatMap(f => C.turned(side(s, f), rnd(4))), blank = (s, f) => s.map((c, i) => (Math.floor(i / 9) === f && i % 9 !== 4 ? null : c));
let bad = 0; const fail = (...m) => { if (++bad < 12) console.log('FAIL', ...m); };
for (const k in KIND) {
  let one = 0, filled = 0, slow = 0; const fix = [0, 0, 0], wrong = [0, 0, 0];
  for (let n = 0; n < N; n++) {
    const s = KIND[k](), x = copied(s), t = Date.now(), r = C.fit(x), has = l => l.some(q => q.join() === s.join());
    if (!has(r.cubes) || r.cubes.some(q => !C.check(q, String).ok)) fail(k, 'the real cube is missing, or an impossible one is offered'); one += r.cubes.length === 1; if (!C.isSolved(s) && k !== 'a few turns' && r.cubes.length > 4) fail(k, 'too many answers', r.cubes.length);
    const f = rnd(6), five = C.fit(blank(x, f)); if (five.sure && !has(five.cubes)) fail(k, 'the sixth side was worked out wrongly'); filled += five.sure && five.cubes.length === 1;
    // one wrong square, two swapped, two wrong: whatever's offered as a repair has to be a real cube, and is nearly always this one
    const pickOne = () => { let i; do i = rnd(54); while (i % 9 === 4); return i; };
    [0, 1, 2].forEach(m => { const y = x.slice(), i = pickOne(); let j = pickOne(); if (m === 1) { while (x[j] === x[i]) j = pickOne(); [y[i], y[j]] = [y[j], y[i]]; } else { y[i] = (y[i] + 1 + rnd(5)) % 6; if (m === 2) { while (j === i) j = pickOne(); y[j] = (y[j] + 1 + rnd(5)) % 6; } }
      if (C.fit(y).cubes.length) return; const h = C.slips(y); if (h.some(q => !C.fit(q.fix).cubes.length)) fail(k, 'a repair that is not a real cube'); if (h.length === 1) (h[0].fix.join() === x.join() ? fix : wrong)[m]++; });
    slow = Math.max(slow, Date.now() - t);
  }
  console.log(`${k}: one answer ${one}, sixth side worked out ${filled}, found: one wrong ${fix[0]}, two swapped ${fix[1]}, two wrong ${fix[2]} of ${N}; a different repair offered ${wrong.join('/')}; slowest ${slow} ms`);
  if (k !== 'a few turns' && (one < N * 0.9 || fix[0] < N * 0.85)) fail(k, 'works too rarely');
}
{ const s = C.applyAll(S0, "R U F' L D"), t = s.slice(), [a, b, c] = C.slot.UFR; [t[a], t[b], t[c]] = [t[b], t[c], t[a]]; const r = C.fit(copied(t)); if (r.cubes.length || !r.near.some(q => q.join() === t.join()) || !C.check(t, String).fixable) fail('a corner twisted by hand is not recognised'); }
console.log(bad, 'failures'); process.exitCode = bad ? 1 : 0;
