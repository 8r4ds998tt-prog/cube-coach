// Working out blank squares: nothing filled in may ever be wrong. node tests/deduce.test.js [cubes]
require('../js/cube.js'); const C = globalThis.Cube, N = +process.argv[2] || 60, ORDER = [2, 1, 5, 4, 0, 3]; let bad = 0, hand = [], slow = 0, sides = [0, 0, 0, 0, 0, 0], clashes = 0;
for (let n = 0; n < N; n++) {
  const real = C.randomState().state; let mine = real.map((c, i) => (i % 9 === 4 ? c : null)), shown = mine, count = 0;
  for (const [k, f] of ORDER.entries()) { for (let i = 0; i < 9; i++) {
    const j = f * 9 + i; if (shown[j] != null) continue; mine[j] = real[j]; count++; const t = Date.now(), r = C.deduce(mine); slow = Math.max(slow, Date.now() - t); shown = r.state;
    if (r.clash || shown.some((c, q) => c != null && c !== real[q]) || r.sure.some(q => mine[q] != null)) bad++;
  } sides[k] += count; }
  if (shown.some(c => c == null)) bad++; hand.push(count);
  const wrong = mine.slice(), at = wrong.findIndex((c, i) => c != null && i % 9 !== 4); wrong[at] = (wrong[at] + 3) % 6; if (C.deduce(wrong).clash) clashes++;
}
hand.sort((a, b) => a - b); console.log(`${N} cubes: ${hand[0]} to ${hand[N - 1]} squares to enter by hand, usually ${hand[N >> 1]} of 48; total after each side ${sides.map(s => Math.round(s / N)).join(', ')}; a wrong colour noticed ${clashes} of ${N}; slowest ${slow} ms; ${bad} failures`); process.exitCode = bad ? 1 : 0;
