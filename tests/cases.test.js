// node tests/cases.test.js  -- every follow-along case: does the picture match its words, do the turns finish it, are any cases missing?
global.window = globalThis; ['cube', 'solver', 'words', 'cases'].forEach(f => require(`../js/${f}.js`));
const { Cube: C, Solver, Words, Cases } = globalThis, cent = [0, 1, 2, 3, 4, 5], W = 3, Y = 0;
let bad = 0, n = 0; const fail = (...m) => { bad++; console.log('FAIL', ...m); }, at = C.at;
const home = (s, k) => at(s, k).every((x, i) => x === s[C.centre(k[i])]), UE = ['UF', 'UR', 'UB', 'UL'], UC = ['UFR', 'UFL', 'UBL', 'UBR'], DC = ['DFR', 'DFL', 'DBL', 'DBR'], DE = ['DF', 'DR', 'DB', 'DL'], ME = ['FR', 'FL', 'BR', 'BL'];
const all = (s, l) => l.every(k => home(s, k)), upE = s => UE.filter(k => at(s, k)[0] === Y).join(), upC = s => UC.filter(k => at(s, k)[0] === Y).join(), heads = s => [[18, 20], [9, 11], [45, 47], [36, 38]].map(([a, b], i) => (s[a] === s[b] ? 'FRBL'[i] : '')).join('');
const placed = s => UC.filter(k => C.same(at(s, k), [...k].map(f => s[C.centre(f)]))).join(), side = (s, a) => [a, a + 1, a + 2].every(i => s[i] === s[a]);
const wOn = (k, f) => s => at(s, k)[[...k].indexOf(f)] === W; // {W} sticker of slot k is on face f
const fullPair = (s, w) => C.same(at(s, 'UFR'), [W, 2, 1]) && at(s, 'UFR')['UFR'.indexOf(w)] === W;
const SEES = { // start position of each case, in the order listed
  daisy: [wOn('FR', 'F'), wOn('FL', 'F'), wOn('DF', 'D'), wOn('DF', 'F'), wOn('UF', 'F')],
  cross: ['F', 'R', 'L', 'B'].map(f => s => UE.every(k => at(s, k)[0] === W) && new Set(UE.map(k => at(s, k)[1])).size === 4 && at(s, 'UF')[1] === s[C.centre(f)] && s[22] === 2), // a whole daisy, with the front petal belonging on that side
  direct: [s => at(s, 'UF').join() === '3,2', s => at(s, 'UF').join() === '2,3', s => at(s, 'FR').join() === '3,1' && s[C.centre('R')] === 1, s => at(s, 'FL').join() === '3,4' && s[C.centre('L')] === 4, s => at(s, 'FR').join() === '3,2', s => at(s, 'FL').join() === '3,2', s => at(s, 'DF').join() === '2,3'],
  corners: [s => fullPair(s, 'R'), s => fullPair(s, 'F'), s => fullPair(s, 'U'), s => at(s, 'DFR').includes(W) && !home(s, 'DFR')],
  middle: [s => at(s, 'UF').join() === '1,2', s => at(s, 'UF').join() === '4,2', s => at(s, 'FR').join() === '1,2'],
  ycross: [s => upE(s) === '', s => upE(s) === 'UB,UL', s => upE(s) === 'UR,UL'], eo: [s => upE(s) === '', s => upE(s) === 'UB,UL', s => upE(s) === 'UR,UL'],
  yedges: [s => UE.filter(k => home(s, k)).join() === 'UR,UB', s => UE.filter(k => home(s, k)).join() === 'UF,UB', s => all(C.apply(s, 'U'), UE)],
  yplace: [s => placed(s) === 'UFR', s => placed(s) === ''],
  ytwist: [s => at(s, 'UFR')[1] === Y, s => at(s, 'UFR')[2] === Y, s => at(s, 'UFR')[0] === Y && upC(s) !== UC.join(), s => upC(s) === UC.join()],
  co: [s => upC(s) === 'UFL', s => upC(s) === 'UBR', s => upC(s) === '', s => upC(s) === '', s => upC(s) === 'UBL,UBR', s => upC(s) === 'UFR,UFL', s => upC(s) === 'UFR,UBL'],
  cp: [s => heads(s) === 'L', s => heads(s) === ''], ep: [...[1, 1, 0, 0].map((back, i) => s => all(s, UC) && home(s, 'UB') === !!back && !['UF', 'UR', 'UL'].some(k => home(s, k)) && (i < 2 || at(s, 'UF')[1] === s[C.centre(i === 2 ? 'B' : 'L')])), s => C.isSolved(C.apply(s, 'U'))],
};
// where a partial case should leave you: it must look like one of the other cases, or at least be ready for it
const THEN = { 'direct 4': SEES.direct[0], 'direct 5': SEES.direct[0], 'direct 6': SEES.direct[1], 'corners 3': s => UC.some(k => at(s, k).includes(W)), 'middle 2': s => UE.some(k => C.same(at(s, k), [1, 2])),
  'ycross 0': s => ['UF', 'UR', 'UB', 'UL'].filter(k => at(s, k)[0] === Y).length === 2, 'eo 0': s => upE(s).split(',').length === 2, 'ycross 1': SEES.ycross[2], 'yplace 1': s => placed(s).split(',').length === 1 && placed(s) !== '',
  'yedges 1': s => ['', 'U', "U'", 'U2'].some(t => UE.filter(k => home(C.applyAll(s, t), k)).length === 2), 'ytwist 0': SEES.ytwist[2], 'ytwist 1': SEES.ytwist[2], 'ytwist 2': SEES.ytwist[1] };
const keeps = { corners: DE, pairs: DE, middle: [...DE, ...DC], ycross: [...DE, ...DC, ...ME] }; ['yedges', 'yplace', 'eo', 'co', 'cp', 'ep'].forEach(k => { keeps[k] = keeps.ycross; });
for (const id of Object.keys(Cases.STAGE)) {
  const L = Cases.list(id), key = s => s.map(x => x ?? '-').join('');
  if (id !== 'pairs' && L.length !== SEES[id].length) fail(id, 'has', L.length, 'cases');
  if (new Set(L.map(c => key(Cases.start(id, c, cent)))).size !== L.length) fail(id, 'two cases share a picture');
  L.forEach((c, i) => {
    n++; const s = Cases.start(id, c, cent), end = C.applyAll(s, c.alg), goal = Cases.goal(id, cent, c.only), full = C.applyAll(C.solvedState(), C.invertAll([...C.parse(c.alg), ...C.parse(c.rest || '')])), tag = `${id} ${i} (${c.name})`;
    if (id !== 'pairs' && !SEES[id][i](s)) fail(tag, 'picture does not match the words');
    if (id === 'cross') { if (!home(end, 'DF') || end[31] !== W || UE.filter(k => at(end, k)[0] === W).length !== 3) fail(tag, 'does not land one petal'); }
    else if (!c.rest && key(end) !== key(goal)) fail(tag, 'turns do not finish it');
    if (c.rest && !(THEN[`${id} ${i}`] || (() => false))(end)) fail(tag, 'does not lead where it says');
    if (keeps[id] && !all(full, keeps[id].filter(k => !(c.only || []).includes(k)))) fail(tag, 'starts with finished pieces out of place');
    if (keeps[id] && !all(C.applyAll(full, c.alg), keeps[id].filter(k => !(c.only || []).includes(k)))) fail(tag, 'breaks finished pieces');
    if (/undefined/.test([c.name, c.when, c.group].join())) fail(tag, 'bad words');
  });
}
// pairs: 41 arrangements, each picture showing what its name says, none missing
const P = Cases.list('pairs'); if (P.length !== 41) fail('pairs has', P.length);
P.forEach(c => { const s = Cases.start('pairs', c, cent), i = c.info, e = at(s, i.edge); if (!C.same(at(s, i.corner), [3, 2, 1]) || at(s, i.corner)[[...i.corner].indexOf(i.white)] !== W || e[0] !== (i.up === 'front' ? 2 : 1)) fail('pairs', c.name, 'picture does not match'); });
// the route lists match what the solver does, in order
for (const r in Words.ROUTES) if (Solver.solve(C.randomState().state, r).stages.map(s => s.id).join() !== Words.ROUTES[r].stages.join()) fail('stages for', r);

// the two pictures at the start of every stage: worded, different, and the first really is the stage before
for (const id of Object.keys(Cases.STAGE)) {
  const b = Cases.begin(id, cent), g = Cases.goal(id, cent);
  if (!Words.PICTURES[id] || !Cases.STAGE[id].steps?.length) fail(id, 'has no pictures or steps'); if (b.join() === g.join()) fail(id, 'starts and finishes the same');
  if (keeps[id] && !all(b, keeps[id])) fail(id, 'starts with finished pieces missing'); if ([0, 9, 18, 27, 36, 45].some(f => b[f + 4] !== g[f + 4])) fail(id, 'pictures are held differently');
}

// The real test: solve random cubes using only the guide, the way a person would. Turn or hold the cube until a case fits, do it, look again.
const T = ['', 'U', "U'", 'U2'], H = ['', 'y', "y'", 'y2'], fits = {}, seen = (s, m, map) => m.every(i => s[i] === map[i]);
function byGuide(state, route) {
  let s = state, steps = 0;
  const cen = () => [0, 1, 2, 3, 4, 5].map(f => s[f * 9 + 4]);
  const done = { daisy: x => UE.every(k => at(x, k)[0] === W), cross: x => all(x, DE), direct: x => all(x, DE), corners: x => all(x, [...DE, ...DC]), middle: x => all(x, [...DE, ...DC, ...ME]), pairs: x => all(x, [...DE, ...DC, ...ME]),
    ycross: x => UE.every(k => at(x, k)[0] === Y), eo: x => UE.every(k => at(x, k)[0] === Y), yedges: x => all(x, UE), yplace: x => placed(x).split(',').length === 4, co: x => UC.every(k => at(x, k)[0] === Y), cp: x => heads(x).length === 4, ep: C.isSolved, ytwist: C.isSolved };
  const good = { daisy: x => UE.filter(k => at(x, k)[0] === W).length, cross: x => DE.filter(k => home(x, k)).length, corners: x => DC.filter(k => home(x, k)).length, middle: x => ME.filter(k => home(x, k)).length, pairs: x => [['DFR', 'FR'], ['DFL', 'FL'], ['DBR', 'BR'], ['DBL', 'BL']].filter(p => all(x, p)).length }; good.direct = good.cross;
  for (const id of Words.ROUTES[route].stages) {
    let first = true;
    for (let g = 0; !done[id](s); g++) {
      if (g > 40) return `stuck in ${id}`;
      let best = null;
      const spins = id === 'ytwist' ? [''] : H;
      for (const h of spins) for (const t of (['ytwist', 'yplace', 'cross'].includes(id) ? [''] : T)) {
        const x = C.applyAll(C.applyAll(s, h), t); const c6 = [0, 1, 2, 3, 4, 5].map(f => x[f * 9 + 4]);
        Cases.list(id).forEach((c, i) => {
          if (id === 'pairs' && all(x, ['DFR', 'FR'])) return;
          let match;
          if (id === 'daisy') { const f = SEES.daisy[i]; match = f(x) && !(i < 3 && at(x, ['UR', 'UL', 'UF'][i])[0] === W) && !(i === 3 && at(x, 'UF')[0] === W); }
          else if (id === 'cross') match = at(x, 'UF')[0] === W && at(x, 'UF')[1] === x[C.centre('FRLB'[i])];
          else if (id === 'corners' && i === 3) match = at(x, 'DFR').includes(W) && !home(x, 'DFR') && !UC.some(k => at(x, k).includes(W));
          else if (id === 'middle' && i === 2) match = !at(x, 'FR').includes(Y) && !home(x, 'FR') && UE.every(k => at(x, k).includes(Y));
          else if (id === 'direct' && i > 3) match = [0, 0, 0, 0, wOn('FR', 'F'), wOn('FL', 'F'), z => at(z, 'DF').includes(W) && !home(z, 'DF')][i](x);
          else if (id === 'ytwist') match = i === 0 ? at(x, 'UFR')[1] === Y : i === 1 ? at(x, 'UFR')[2] === Y : i === 2 ? at(x, 'UFR')[0] === Y && upC(x).split(',').length < 4 : upC(x).split(',').length === 4;
          else if (id === 'yplace' && i === 1) match = placed(x) === '';
          else if (id === 'yplace') match = placed(x) === 'UFR';
          else if (['yedges', 'ycross', 'eo', 'cp', 'co'].includes(id) && !(id === 'yedges' && i === 2)) { const y = Cases.start(id, c, c6); match = id === 'yedges' ? SEES[id][i](x) || (i === 1 && SEES[id][1](C.applyAll(x, 'y'))) : id === 'co' ? y.every((v, k) => (v === Y) === (x[k] === Y) || Math.floor(k / 9) === 3 || C.STICKERS[k].p[1] < 1) : SEES[id][i](x); }
          else if (id === 'ep' && i < 4) match = C.STICKERS.some(() => true) && ['', 'U', "U'", 'U2'].some(a => C.isSolved(C.applyAll(x, c.alg + ' ' + a)));
          else { const want = Cases.start(id, c, c6), only = c.only ? C.STICKERS.map((_, k) => k).filter(k => want[k] != null && c.only.some(sl => C.same(at(want, [...C.EDGES, ...C.CORNERS].find(q => C.slot[q].includes(k)) || 'UF'), sl === undefined ? [] : at(C.solvedState(c6), sl)))) : null; match = only ? seen(x, only, want) : seen(x, want.map((v, k) => (v == null ? -1 : k)).filter(k => k >= 0), want); }
          if (!match) return;
          let y = C.applyAll(x, c.alg);
          if (id === 'daisy' && i > 2) { const mid = C.apply(x, C.parse(c.alg)[0]); y = C.apply(C.applyAll(mid, T.find(u => at(C.applyAll(mid, u), 'UR')[0] !== W)), 'R'); } // "if there is, turn the top"
          const rank = (c.rest ? 10 : 0) + (h ? 1 : 0) + (t ? 1 : 0) - (good[id] ? (good[id](y) - good[id](s)) * 5 : 0);
          if (!best || rank < best.rank) best = { rank, y, k: `${id}: ${c.name}` };
        });
      }
      if (!best && id === 'pairs') { // the advice under the pictures: lift a trapped piece out
        const o = H.flatMap(h => T.map(t => C.applyAll(C.applyAll(s, h), t))).filter(x => !all(x, ['DFR', 'FR'])); best = { y: C.applyAll(o[Math.floor(Math.random() * o.length)], "R U R'"), k: 'pairs: trapped' };
      }
      if (!best) return `no picture fits in ${id}`;
      s = best.y; steps++; first = false; fits[best.k] = 1;
    }
  }
  return C.isSolved(s) || ['', 'U', "U'", 'U2'].some(t => C.isSolved(C.applyAll(s, t))) ? '' : 'finished unsolved';
}
const N = +process.argv[2] || 150, why = {};
for (let i = 0; i < N; i++) for (const r in Words.ROUTES) { const e = byGuide(C.randomState().state, r); if (e) why[`${r}: ${e}`] = (why[`${r}: ${e}`] || 0) + 1; }
if (Object.keys(why).length) fail('following the guide', why);
console.log(`${n} cases checked, ${N} random cubes solved by following only the guide on each route, ${Object.keys(fits).length} different cases used, ${bad} failures`);
process.exitCode = bad ? 1 : 0;
// the Dot, L and Line buttons: what each says about lining up and what comes next has to be true of its picture and its turns
for (const id of ['ycross', 'eo']) Cases.STAGE[id].jumps.forEach(([name, i]) => {
  const c = Cases.list(id)[i], up = s => ['UF', 'UR', 'UB', 'UL'].filter(k => Cube.at(s, k)[0] === 0).join(), s = Cases.start(id, c, [0, 1, 2, 3, 4, 5]), now = up(s), after = up(Cube.applyAll(s, c.alg)).split(',').filter(Boolean);
  const next = after.length === 4 ? 'cross' : after.length !== 2 ? '?' : after.join().replace(/U/g, '').match(/^(F,B|R,L)$/) ? 'Line' : 'L', want = /cross/.test(c.hold) ? 'cross' : /tap Line/.test(c.hold) ? 'Line' : 'L';
  if (now !== { Dot: '', L: 'UB,UL', Line: 'UR,UL' }[name] || next !== want) { console.log('jump button wrong:', id, name, now, next, want); process.exitCode = 1; } else console.log(id, name, 'gives', next);
});
// the same for the stages after it: how to hold the cube, whichever two colours match, and what the turns do
{
  const wrong = (...m) => { console.log('jump button wrong:', ...m); process.exitCode = 1; }, sides = s => ['UF', 'UR', 'UB', 'UL'].filter(k => C.at(s, k)[1] === s[C.centre(k[1])]).join(), placed = s => UC.filter(k => C.same(C.at(s, k), [...k].map(f => s[C.centre(f)]))).join();
  const [near, opp] = Cases.list('yedges'), seen = new Set();
  for (let k = 0; k < 4; k++) {
    const full = C.applyAll(C.solvedState(), Array(k).fill('y')), c = [0, 1, 2, 3, 4, 5].map(f => full[f * 9 + 4]), s = Cases.start('yedges', near, c), [front, right, m1] = [...near.first(c).matchAll(/\{(\d)\}/g)].map(q => +q[1]), m2 = right;
    if (s[C.centre('F')] !== front || s[C.centre('R')] !== right || s[C.centre('B')] !== m1 || sides(s) !== 'UR,UB' || !C.same([m1, m2], [C.at(s, 'UR')[1], C.at(s, 'UB')[1]]) || sides(C.applyAll(s, near.alg)).split(',').length !== 4) wrong('yedges', k); seen.add([m1, m2].sort().join());
  }
  if (seen.size !== 4) wrong('some pairs of colours are missing');
  const swaps = new Set(), off = s => ['UF', 'UR', 'UB', 'UL'].filter(k => C.at(s, k)[1] !== s[C.centre(k[1])]).map(k => s[C.centre(k[1])]);
  for (const [x, turns] of [[near, 4], [opp, 2]]) for (let k = 0; k < turns; k++) { // all six swaps: the colours named, how to hold it, and what's left afterwards
    const full = C.applyAll(C.solvedState(), Array(k).fill('y')), c = [0, 1, 2, 3, 4, 5].map(f => full[f * 9 + 4]), s = Cases.start('yedges', x, c), sw = x.swapped(c), said = [...x.first(c).matchAll(/\{(\d)\}/g)].map(q => +q[1]);
    swaps.add([...sw].sort().join()); if (!C.same(off(s), sw) || said[0] !== s[C.centre('F')] || said[said.length - 1] !== s[C.centre('B')]) wrong('swap', k, sw, off(s));
    const after = C.applyAll(s, x.alg);
    if (x === near) { if (off(after).length) wrong('not all matching after the swap', k); continue; }
    const named = [...x.hold(c, s).matchAll(/\{(\d)\}/g)].map(q => +q[1]), tops = ['', 'U', 'U2', "U'"].map(u => off(C.applyAll(after, u))).filter(l => l.length === 2); // turning the top until two match
    if (tops.length !== 1 || !C.same(tops[0], named)) wrong('the two left to swap', k, tops, named);
    if (![0, 1, 2, 3].some(r => C.same(near.swapped([0, 1, 2, 3, 4, 5].map(f => C.applyAll(C.solvedState(), Array(r).fill('y'))[f * 9 + 4])), named))) wrong('no button for the two left', k, named);
  }
  if (swaps.size !== 6) wrong('some swaps are missing', [...swaps]);
  const [one, none] = Cases.list('yplace'), s1 = Cases.start('yplace', one, cent), s0 = Cases.start('yplace', none, cent);
  if (placed(s1) !== 'UFR' || placed(s0) !== '' || placed(C.applyAll(s0, none.alg)).split(',').filter(Boolean).length !== 1) wrong('yplace', placed(s1), placed(s0));
  const corners = new Set();
  for (let k = 0; k < 4; k++) { // whichever corner is in place: how to hold it, that it isn't twisted or moved, and that one or two goes finish it
    const full = C.applyAll(C.solvedState(), Array(k).fill('y')), c = [0, 1, 2, 3, 4, 5].map(f => full[f * 9 + 4]), s = Cases.start('yplace', one, c), [front, right] = [...one.first(c).matchAll(/\{(\d)\}/g)].map(q => +q[1]), a = C.applyAll(s, one.alg);
    corners.add([...one.corner(c)].sort().join());
    if (s[C.centre('F')] !== front || s[C.centre('R')] !== right || !C.same(one.corner(c), [front, right]) || placed(s) !== 'UFR' || C.at(s, 'UFR')[0] !== 0 || !C.same(C.at(s, 'UFR'), C.at(a, 'UFR')) || placed(a).split(',').length !== 4 || sides(a) !== 'UF,UR,UB,UL') wrong('corner', k, front, right, placed(s), placed(a));
    if (!C.isSolved(globalThis.Solver.solve(s, 'daisy').stages.flatMap(g => g.steps).flatMap(x => x.moves).reduce((q, v) => C.apply(q, v.m), s))) wrong('corner picture is not a real cube', k);
  }
  if (corners.size !== 4) wrong('some corners are missing');
  { // with everything else done, none, one or all four top corners can be in place, never two, and two exactly right means all four are in place
    const S0 = C.solvedState(), seen = new Map([[S0.join(), S0]]), q = [S0], T = 'U ' + "D' R' D R ".repeat(2) + "U' " + "D' R' D R ".repeat(4), back = { '': '', y: "y'", y2: 'y2', "y'": 'y' };
    const gens = Object.keys(back).flatMap(h => [one.alg, T.trim()].map(x => `${h} ${x} ${back[h]}`.trim()));
    while (q.length) { const s = q.pop(); for (const g of gens) { const x = C.applyAll(s, g), k = x.join(); if (!seen.has(k)) { seen.set(k, x); q.push(x); } } }
    const bad = [...seen.values()].filter(s => { const n = placed(s).split(',').filter(Boolean).length, right = UC.filter(k => C.at(s, k).join() === C.at(S0, k).join()).length; return ![0, 1, 4].includes(n) || right > 1 && n !== 4; });
    if (seen.size !== 324 || bad.length) wrong('two corners in place', seen.size, bad.length);
  }
  { // Finish on your own cube: every set of answers gives a real cube exactly when it should, and the turns solve it without ever turning the whole cube
    let ok = 0; for (let q = 0; q < 81; q++) { const tw = [0, 1, 2, 3].map(k => Math.floor(q / 3 ** k) % 3), s = Cases.twisted(cent, tw), cw = tw.map((x, i) => (x === 0 ? 0 : (x === 1) === (i % 2 === 0) ? 1 : 2)), can = cw.reduce((a, b) => a + b) % 3 === 0;
      if (Cases.TOPS.some((n, i) => C.at(s, n)[tw[i]] !== 0) || C.check(s, String).ok !== can) wrong('corner answers', tw); if (!can) { if (!C.isSolved(C.check(s, String).fixable.state) && !C.check(C.check(s, String).fixable.state, String).ok) wrong('no hand fix', tw); continue; }
      ok++; let x = s; for (const g of Solver.solve(s, 'daisy').stages) for (const st of g.steps) { if (g.id !== 'ytwist') wrong('another stage has work to do', g.id); const n = st.moves.length; let mine = null;
        st.moves.forEach((m, i) => { if (m.m[0] === 'y') wrong('turns the whole cube'); if (m.kind === 'alg' && !mine) mine = C.at(x, 'UFR'); x = C.apply(x, m.m); if (mine && i < n - 1 && C.at(x, 'UFR')[0] === 0 && C.same(C.at(x, 'UFR'), mine)) wrong('looks finished before the last turn', tw, i); });
        if (st.reps && (C.at(x, 'UFR')[0] !== 0 || !C.same(C.at(x, 'UFR'), mine))) wrong('corner not finished', tw); }
      if (!C.isSolved(x)) wrong('does not solve', tw); }
    if (ok !== 27) wrong('real corner sets', ok); console.log(ok, 'sets of corners solved, and none looks finished too soon');
  }
  // the "after this stage" picture has to be what the turns really do to that cube, however it's held, and the stage's own pictures have to be real cubes
  const real = s => C.isSolved(Solver.solve(s, 'daisy').stages.flatMap(g => g.steps).flatMap(x => x.moves).reduce((q, v) => C.apply(q, v.m), s)); let pictures = 0;
  for (const id of ['yplace', 'ytwist']) if (!real(Cases.goal(id, cent)) || !real(Cases.begin(id, cent))) wrong('not a real cube', id);
  { const t = C.applyAll(Cases.goal('yplace', [0, 1, 2, 3, 4, 5].map(f => C.apply(C.solvedState(), 'y')[f * 9 + 4])), "y'"); if (!C.same([0, 1, 2, 3, 4, 5].map(f => t[f * 9 + 4]), cent) || !placed(t).startsWith('UFR,') || C.at(t, 'UFR')[0] === 0 || !real(t)) wrong('twisted picture'); }
  for (let n = 0; n < 40; n++) for (const route in Words.ROUTES) { let s = C.randomState().state; for (const g of Solver.solve(s, route).stages) {
    const was = [0, 1, 2, 3, 4, 5].map(f => s[f * 9 + 4]); s = g.steps.flatMap(x => x.moves).reduce((q, v) => C.apply(q, v.m), s); if (s[4] !== was[0]) continue;
    const pic = Cases.after(g.id, s, was), full = ['', 'y', 'y2', "y'"].map(h => C.applyAll(s, h)).find(x => x[22] === was[2]); pictures++;
    if (pic.some((c, i) => c != null && c !== full[i]) || !C.same([0, 1, 2, 3, 4, 5].map(f => pic[f * 9 + 4]), was) || (g.id === 'yplace' && placed(pic).split(',').length !== 4)) wrong('after picture', g.id);
  } }
  console.log(pictures, 'after pictures match the real result');
  Cases.list('ytwist').slice(0, 2).forEach((x, i) => { const s = Cases.start('ytwist', x, cent); if (C.at(s, 'UFR')[i + 1] !== 0 || C.at(C.applyAll(s, x.alg), 'UFR')[0] !== 0 || C.parse(x.alg).length !== x.reps * 4) wrong('ytwist', x.name); });
  console.log('buttons for the later stages checked');
}
// Follow the words to the letter, from every position there is, holding the cube only the way they say.
{
  const wrong = (...m) => { console.log('following the words:', ...m); process.exitCode = 1; }, L = Cases.list('direct'), pics = new Set(); let tried = 0;
  // straight to the cross: each edge from all 23 wrong places, whichever others are finished, held each way round to begin with
  for (const own of DE) for (const n of C.EDGES) for (const flip of [0, 1]) for (let kept = 0; kept < 8; kept++) {
    const others = DE.filter(d => d !== own).filter((_, i) => kept >> i & 1), o = C.solvedState()[C.centre(own[1])]; if (others.includes(n) || (n === own && !flip)) continue;
    let s = C.solvedState().map((c, i) => (i % 9 === 4 ? c : null)); others.forEach(d => C.slot[d].forEach((i, j) => { s[i] = j ? C.solvedState()[i] : W; })); C.slot[n].forEach((i, j) => { s[i] = j === flip ? W : o; }); // where the edge is, and which way round
    const is = (x, k) => C.same(at(x, k).filter(v => v != null), [W, o]) && at(x, k).length === 2, find = x => C.EDGES.find(k => is(x, k)); let goes = 0;
    while (find(s) !== DE.find(d => s[C.centre(d[1])] === o) || at(s, find(s))[0] !== W) {
      if (++goes > 3) { wrong('direct: still not in after three goes', n, flip); break; }
      const k = find(s); let hit;
      if (k[0] === 'U') { s = C.applyAll(s, T.find(t => { const x = C.applyAll(s, t); return x[C.centre(find(x)[1])] === o; })); s = C.applyAll(s, H.find(h => C.applyAll(s, h)[22] === o)); hit = at(s, 'UF')[0] === W ? 0 : 1; }
      else if (k[0] === 'D') { s = C.applyAll(s, H.find(h => is(C.applyAll(s, h), 'DF'))); hit = 6; }
      else { s = C.applyAll(s, H.find(h => { const x = C.applyAll(s, h), q = find(x); return x[C.slot[q][0]] === W && q[0] === 'F'; })); const right = is(s, 'FR'); hit = (s[C.centre(right ? 'R' : 'L')] === o ? 2 : 4) + (right ? 0 : 1); }
      pics.add(hit); s = C.applyAll(s, L[hit].alg);
      if (others.some(d => { const c = C.solvedState()[C.centre(d[1])], q = DE.find(z => s[C.centre(z[1])] === c); return at(s, q).join() !== [W, c].join(); })) { wrong('direct: disturbs a finished edge', n, flip, L[hit].name); break; }
    }
    tried++;
  }
  if (pics.size !== 7) wrong('direct: pictures never used', [...pics]); console.log(tried, 'cross positions followed to the letter');
  // the last edges: line the corners up, hold a finished side at the back or do what the picture says, then do its turns once
  const perms = []; (function go(a, l) { if (!l.length) perms.push(a); l.forEach((x, i) => go([...a, x], l.filter((_, j) => j !== i))); })([], [0, 1, 2, 3]);
  const even = perms.filter(p => p.flatMap((x, i) => p.slice(i + 1).filter(y => y < x)).length % 2 === 0), E = Cases.list('ep'), S0 = C.solvedState(); let ok = 0;
  for (const p of even) for (const t of T) for (const h of H) {
    let s = S0.slice(); UE.forEach((k, i) => { s[C.slot[k][1]] = S0[C.slot[UE[p[i]]][1]]; }); s = C.applyAll(s, `${t} ${h}`);
    s = C.applyAll(s, T.find(u => all(C.applyAll(s, u), UC))); if (C.isSolved(s)) { ok++; continue; }
    const holds = H.map(x => C.applyAll(s, x)), done = UE.filter(k => home(s, k)).length, opp = at(s, 'UF')[1] === s[C.centre('B')];
    const tries = done ? holds.filter(x => home(x, 'UB')).map(x => [x, at(x, 'UF')[1] === x[C.centre('R')] ? 0 : 1]) : opp ? holds.map(x => [x, 2]) : holds.filter(x => at(x, 'UF')[1] === x[C.centre('L')]).map(x => [x, 3]);
    if (!tries.length) wrong('last edges: no way to hold it', p); for (const [x, i] of tries) if (!C.isSolved(C.applyAll(x, E[i].alg))) wrong('last edges: does not solve', p, E[i].name); ok++;
  }
  if (even.length !== 12 || ok !== 192) wrong('last edges tried', even.length, ok); else console.log(ok, 'last-edge positions followed to the letter');
  for (let n = 0; n < 60; n++) for (const g of Solver.solve(C.randomState().state, 'direct').stages.slice(0, 1)) for (const x of g.steps) if (!L.some(c => c.alg === x.moves.filter(m => m.kind === 'alg').map(m => m.m).join(' '))) wrong('the example does turns that aren’t in any picture', x.title);
}
