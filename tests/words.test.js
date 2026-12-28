// Checks that what the words say ("hold it at the back-right") is what the cube actually shows at that moment.
require('../js/cube.js'); require('../js/solver.js');
const { Cube: C, Solver } = globalThis; const at = C.at, bad = {}, seen = {};
const Y = st => st[4], cen = (st, f) => st[C.centre(f)], home = (st, n) => at(st, n).every((x, k) => x === cen(st, n[k]));
const upC = st => ['UFR', 'UFL', 'UBL', 'UBR'].filter(n => at(st, n)[0] === Y(st)).join();
const cs = st => C.STICKERS.filter((s, i) => st[i] === Y(st) && s.p[1] === 1 && s.p[0] && s.p[2] && s.f).map(s => C.FACES[s.f]).sort().join('');
const sideDone = (st, f) => { const row = { F: [18, 19, 20], R: [9, 10, 11], B: [45, 46, 47], L: [36, 37, 38] }[f]; return row.every(i => st[i] === st[row[0]]); };
const heads = (st, f) => { const r = { F: [18, 20], R: [9, 11], B: [45, 47], L: [36, 38] }[f]; return st[r[0]] === st[r[1]]; };
// which way the three edges travel, seen from above
const cyc = (a, b) => { const o = ['UF', 'UL', 'UB', 'UR'], from = n => o.find(m => C.same(at(a, m), at(b, n))); return (o.indexOf('UL') - o.indexOf(from('UL')) + 4) % 4; };
const R = {
  Sune: s => upC(s) === 'UFL', 'Reverse Sune': s => upC(s) === 'UBR', 'H shape': s => upC(s) === '' && cs(s) === 'LLRR', 'Pi shape': s => upC(s) === '' && cs(s) === 'BFLL',
  Headlights: s => upC(s) === 'UBL,UBR' && cs(s) === 'FF', 'T shape': s => upC(s) === 'UFR,UFL' && cs(s) === 'LR', 'Bow tie': s => upC(s) === 'UFR,UBL' && cs(s) === 'FR',
  'One side has matching corners': s => heads(s, 'L') && !heads(s, 'F') && !heads(s, 'B') && !heads(s, 'R'), 'No side has matching corners': s => !'FRBL'.split('').some(f => heads(s, f)),
  'Three edges, anticlockwise': s => sideDone(s, 'B'), 'Three edges, clockwise': s => sideDone(s, 'B'),
  'Opposite edges swap': s => !'FRBL'.split('').some(f => sideDone(s, f)), 'Neighbouring edges swap': s => !'FRBL'.split('').some(f => sideDone(s, f)),
  'Two neighbours match': s => home(s, 'UB') && home(s, 'UR') && !home(s, 'UF') && !home(s, 'UL'), 'Two opposite edges match': s => home(s, 'UF') === home(s, 'UB') && home(s, 'UL') === home(s, 'UR') && home(s, 'UF') !== home(s, 'UL'),
  Line: s => at(s, 'UL')[0] === Y(s) && at(s, 'UR')[0] === Y(s) && at(s, 'UF')[0] !== Y(s), 'L shape': s => at(s, 'UL')[0] === Y(s) && at(s, 'UB')[0] === Y(s) && at(s, 'UF')[0] !== Y(s),
};
for (let i = 0; i < 4000; i++) for (const route of ['daisy', 'pairs']) {
  let st = C.randomState().state;
  for (const g of Solver.solve(st, route).stages) for (const x of g.steps) {
    const pre = C.applyAll(st, x.moves.filter(m => m.kind === 'setup').map(m => m.m)), end = C.applyAll(st, x.moves.map(m => m.m));
    if (R[x.title]) { seen[x.title] = 1 + (seen[x.title] || 0); if (!R[x.title](pre)) (bad[x.title] ||= { n: 0, eg: `up:${upC(pre)} sides:${cs(pre)} done:${'FRBL'.split('').filter(f => sideDone(pre, f))} heads:${'FRBL'.split('').filter(f => heads(pre, f))}` }).n++; }
    if (/clockwise$/.test(x.title)) { const alg = x.moves.filter(m => m.kind === 'alg').map(m => m.m); let best = null; for (const t of ['', 'U', "U'", 'U2']) { const e = C.applyAll(end, t); if (sideDone(e, 'B') && home(e, 'UB') === true || true) best = best ?? e; }
      const o = ['UF', 'UL', 'UR'], d = {}; o.forEach(n => { const m = o.find(q => C.same(at(pre, q), at(end, n))); d[m] = n; });
      const cw = d.UR === 'UF' && d.UF === 'UL'; if (cw !== (x.title === 'Three edges, clockwise')) (bad[x.title + ' DIRECTION'] ||= { n: 0, eg: JSON.stringify(d) }).n++; }
    st = end;
  }
}
const missing = Object.keys(R).filter(k => !seen[k]);
console.log(Object.keys(bad).length ? bad : 'all descriptions match', missing.length ? 'never met: ' + missing : `(${Object.keys(seen).length} descriptions checked)`);
process.exitCode = Object.keys(bad).length ? 1 : 0;
