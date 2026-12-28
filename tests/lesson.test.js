// node tests/lesson.test.js [cubes]  -- the step-by-step walkthrough: is every turn explained, in order, before it happens, and do the words match the cube?
global.window = globalThis; ['cube', 'solver', 'words', 'cases', 'lesson'].forEach(f => require(`../js/${f}.js`));
const { Cube: C, Solver, Cases, Lesson } = globalThis, N = +process.argv[2] || 300; let bad = 0, beats = 0, long = ''; const seen = {}, why = {}, told = {}, { Words } = globalThis; let shown = 0;
const fail = (k, x) => { bad++; if (!why[k]) why[k] = x; }, SPOT = { F: 'at the front', R: 'on the right', B: 'at the back', L: 'on the left' };
for (let i = 0; i < N; i++) for (const route of ['daisy', 'direct', 'pairs']) for (const oneTrick of route === 'daisy' ? [false, true] : [false]) {
  let st = C.randomState().state;
  for (const g of Solver.solve(st, route, { oneTrick }).stages) g.steps.forEach((x, xi) => {
    const L = Lesson.beats(g.id, x, st, xi === 0), n = Cases.steps(g.id, true).length, tag = `${g.id}: ${x.title}`; let s = st;
    if (L[0].m !== undefined) fail(tag + ': starts with a turn', L[0].say);
    if (L.filter(b => b.m !== undefined).map(b => b.m).join() !== x.moves.map((_, k) => k).join()) fail(tag + ': turns missing or out of order', L);
    for (const b of L) {
      beats++; seen[g.id + b.at] = 1; const words = b.say.replace(/\{(\d|W|Y)\}/g, 'yellow'); if (words.length > long.length) long = words;
      if (!(b.at >= 0 && b.at < n)) fail(tag + ': no such instruction', b); if (/undefined|NaN|\{[^WYF\d]|[A-Z]′/.test(b.say) || (/\{F\}/.test(b.say) && b.m === undefined)) fail(tag + ': bad words', b.say);
      for (const q of b.glow) if (q.space) { if (!C.CORNERS.some(k => C.same(C.slot[k], q.space))) fail(tag + ': the space isn’t a corner’s place', b); } else if (q.centre === undefined ? ![...C.EDGES, ...C.CORNERS].some(k => C.same(C.at(s, k), q.piece) && (q.col === undefined || q.piece.includes(q.col))) : ![4, 13, 22, 31, 40, 49].some(k => s[k] === q.centre)) fail(tag + ': lights up something that isn’t there', b);
      if (g.id === 'cross') { // the stage people find hardest: check each claim against the cube
        const o = x.focus[0].find(c => c !== 3), m = /centre\. It’s (.*?), so/.exec(b.say); if (m) { const f = 'FRBL'.split('').find(q => s[C.centre(q)] === o); if (m[1] !== SPOT[f]) fail('cross: wrong direction', b.say); }
        if (/already matches/.test(b.say) && !(C.at(s, 'UF')[1] === o && s[22] === o)) fail('cross: does not match', b.say);
        if (/two .* match/.test(b.say) && !['UF', 'UR', 'UB', 'UL'].some(k => C.same(C.at(s, k), [3, o]) && s[C.centre(k[1])] === o)) fail('cross: not lined up', b.say);
        if (/^Look at the side/.test(b.say) && !C.same(C.at(s, 'UF'), [3, o])) fail('cross: petal is not at the front', b.say);
      }
      if (x.out && g.id !== 'pairs') { // a stuck piece: is it where the words say, before and after it's lifted out?
        const p = x.focus[0], T = g.id === 'corners' ? ['UFR', 'UFL', 'UBL', 'UBR'] : ['UF', 'UR', 'UB', 'UL'], low = g.id === 'corners' ? 'DFR' : 'FR', up = T.some(k => C.same(C.at(s, k), p));
        if (/^Look at the four/.test(b.say) && !T.every(k => (g.id === 'corners' ? !C.at(s, k).includes(3) : C.at(s, k).includes(0)))) fail(tag + ': top is not as described', b.say);
        const here = C.at(s, low), sides = [...low].map(f => s[C.centre(f)]), own = C.same(sides, p), nums = [...b.say.matchAll(/\{(\d)\}/g)].map(q => +q[1]), F = s[C.centre('F')], R = s[C.centre('R')];
        if (/^So at least one/.test(b.say) && !['DFR', 'DFL', 'DBL', 'DBR', 'FR', 'FL', 'BR', 'BL'].some(k => C.same(C.at(s, k), p) && [...k].some((f, i) => C.at(s, k)[i] !== s[C.centre(f)]))) fail(tag + ': that piece is fine', b.say);
        const claim = /^(It’s between|Its other two|Its \{|This edge is|So it)/.exec(b.say);
        if (claim) {
          told[`${g.id} ${own ? 'own' : 'wrong'} ${claim[1]}`] = 1;
          if (!C.same(here, p) || here.every((x, i) => x === sides[i])) fail(tag + ': explained before it can be seen', b.say);
          if (/^It’s between/.test(b.say) && !(own && nums[0] === F && nums[1] === R && here[/faces you/.test(b.say) ? 1 : 2] === 3)) fail(tag + ': wrong about the twist', b.say);
          if (/^Its \{/.test(b.say) && !(own && nums.join() === [here[0], F, here[1], R].join() && here[0] === R && here[1] === F)) fail(tag + ': wrong about the flip', b.say);
          if (/^(Its other two|This edge is)/.test(b.say) && !(!own && C.same(nums.slice(0, 2), p.filter(x => x !== 3)) && nums[2] === F && nums[3] === R)) fail(tag + ': wrong about where it is', b.say);
          if (/its own place/.test(b.say) !== (own && /^So it/.test(b.say)) || /belongs/.test(b.say) && own) fail(tag + ': wrong about its place', b.say);
        }
        if (/^Three turns|^Use the turns|^Lift the corner up/.test(b.say) && !C.same(C.at(s, low), p)) fail(tag + ': not at the front-right', b.say);
        if (/^Lower the side/.test(b.say) && !up || /is on top now/.test(b.say) && !up || /^Move it out/.test(b.say) && !C.same(C.at(s, 'UFR'), p)) fail(tag + ': not lifted out', b.say);
      }
      if (g.id === 'middle' && !x.out && b.at === 0) { // the edge to skip and the edge to use, sticker by sticker
        const e = ['UF', 'UR', 'UB', 'UL'].map(k => C.at(s, k)).find(e => C.same(e, b.glow[0].piece)), nums = [...b.say.matchAll(/\{(\d)\}/g)].map(q => +q[1]), skip = /skip it/.test(b.say); told['middle ' + (skip ? 'skip' : 'use')] = 1;
        if (!e || (skip ? !(e[/on top/.test(b.say) ? 0 : 1] === s[4]) : e.includes(s[4]) || nums.join() !== e.join() || !C.same(e, x.focus[0]))) fail('middle: wrong about which edge to use', b.say);
      }
      if (g.id === 'middle' && !x.out && b.at === 3 && b.m === undefined) { // which way it goes, and what each half of the turns does
        const e = x.focus[0], way = (/goes to the (right|left)/.exec(b.say) || /front-(right|left)/.exec(b.say) || [])[1], on = ['UF', 'FR', 'FL', 'DFR', 'DFL', 'UFR', 'UFL'].filter(k => b.glow.some(q => q.piece && C.same(q.piece, C.at(s, k))));
        if (/goes to the/.test(b.say)) told['middle to the ' + way] = 1;
        if (/goes to the/.test(b.say) && s[C.centre(way === 'right' ? 'R' : 'L')] !== e[0]) fail('middle: wrong way', b.say);
        if (/into the gap/.test(b.say) && on.join() !== (way === 'right' ? 'UF,DFR' : 'UF,DFL')) fail('middle: wrong corner', b.say);
        if (/side by side/.test(b.say)) { const k = on[1], c = k && C.at(s, k), u = C.at(s, 'UF'); if (on[0] !== 'UF' || !['UFR', 'UFL'].includes(k) || c[0] !== u[0] || c[1] !== u[1] || x.moves.filter(m => m.kind === 'alg').length !== 8) fail('middle: not joined after four turns', b.say); }
      }
      if (g.id === 'direct') { // where the edge is, which way it faces, and what it's beside
        const p = x.focus[0], o = p[1], z = C.EDGES.find(k => C.same(C.at(s, k), p)), v = C.at(s, z), cen = f => s[C.centre(f)], nums = [...b.say.matchAll(/\{(\d)\}/g)].map(q => +q[1]), no = m => fail('direct: ' + m, b.say), hit = (r, k) => { if (!r.test(b.say)) return false; told['direct ' + k] = 1; return true; };
        if (hit(/^It’s on top, and/, 'top') && !(z[0] === 'U' && cen('FRBL'['at the front|on the right|at the back|on the left'.split('|').findIndex(q => b.say.endsWith(q + '.'))]) === o)) no('wrong about the centre');
        if (hit(/flipped\. /, 'flipped') && !(z[0] === 'D' && cen(z[1]) === o && v[0] === o)) no('not flipped'); if (hit(/^It’s on the bottom/, 'bottom') && !(z[0] === 'D' && cen(z[1]) === nums[0] && nums[0] !== o)) no('wrong about the bottom');
        if (hit(/^It’s in the middle/, 'middle') && !(!/[UD]/.test(z) && (/already/.test(b.say) === (z[0] === 'F' && v[0] === 3)))) no('wrong about the middle row');
        if (hit(/right above/, 'drop') && !(z === 'UF' && v[0] === 3 && cen('F') === o) || hit(/round the right side/, 'round') && !(z === 'UF' && v[1] === 3 && cen('F') === o)) no('not above its centre');
        if (hit(/centre on your (right|left)/, 'beside')) { const f = /on your right/.test(b.say) ? 'R' : 'L'; if (z !== 'F' + f || v[0] !== 3 || (/so is/.test(b.say) ? cen(f) !== o : cen(f) === o || cen(f) !== nums[1])) no('wrong about the centre beside it'); }
        if (hit(/^Half a turn of the front brings/, 'up') && z !== 'DF' || /on top now/.test(b.say) && z[0] !== 'U' || /^Look underneath/.test(b.say) && !(z[0] === 'D' && v[0] === 3 && cen(z[1]) === o)) no('not where it says');
      }
      if (g.id === 'ep' && x.moves.some(m => m.kind === 'alg')) { // corners first, then how to hold it
        const T4 = ['UFR', 'UFL', 'UBL', 'UBR'], E4 = ['UF', 'UR', 'UB', 'UL'], inPlace = k => C.at(s, k).every((c, i) => c === s[C.centre(k[i])]), set = T4.every(inPlace), done = E4.filter(inPlace);
        if (/already match|don’t match/.test(b.say) && /already/.test(b.say) !== set) fail('ep: wrong about the corners', b.say); if (b.at > 0 && b.m === undefined && !set) fail('ep: corners not lined up', b.say);
        if (/^Look for a side/.test(b.say) && (/there is one/.test(b.say) ? done.length !== 1 : done.length)) fail('ep: wrong about a finished side', b.say);
        if (/right way to hold/.test(b.say)) { told['ep hold'] = 1; if (C.at(s, 'UF')[1] !== s[C.centre('L')]) fail('ep: held wrongly', b.say); } if (/have to move round/.test(b.say) && done.join() !== 'UB') fail('ep: finished side is not at the back', b.say);
        if (/cube is solved/.test(b.say) && !C.isSolved(s)) fail('ep: not solved', b.say);
      }
      if (g.id === 'daisy' && /flipped/.test(b.say)) { const k = /on top already/.test(b.say) ? 'UF' : 'DF'; told['daisy ' + k] = 1; if (!C.same(C.at(s, k), x.focus[0]) || C.at(s, k)[1] !== 3 || C.at(C.apply(s, 'F2'), k === 'DF' ? 'UF' : 'DF')[1] !== 3) fail('daisy: not flipped', b.say); }
      if (g.id === 'corners' && !x.out) { // where the corner is, where its space is, and what each turn is said to do
        const p = x.focus[0], CO = ['UFR', 'UFL', 'UBL', 'UBR', 'DFR', 'DFL', 'DBL', 'DBR'], on = st => CO.find(k => C.same(C.at(st, k), p)), z = on(s), w = z[C.at(s, z).indexOf(3)], sp = b.glow.find(q => q.space)?.space, at = sp && CO.find(k => C.same(C.slot[k], sp)), cen = k => [...k].map(f => s[C.centre(f)]), no = m => fail('corners: ' + m, b.say), hit = (r, k) => { if (!r.test(b.say)) return false; told['corner ' + k] = 1; return true; };
        const next = b.m === undefined ? null : C.apply(s, x.moves[b.m].m), z2 = next && on(next), sp2 = next && sp && C.carry(sp, x.moves[b.m].m), low = st => ['DF', 'DR', 'DB', 'DL', 'DFL', 'DBL', 'DBR'].filter(k => C.at(st, k).every((c, i) => c === st[C.centre(k[i])])).length;
        if (!b.part) no('no part'); if (sp && at[0] === 'D' && !C.same(cen(at), p)) no('outlines the wrong space');
        if (hit(/it belongs in the space/, 'belongs')) { const n = [...new Set([...b.say.matchAll(/\{(\d)\}/g)].map(q => +q[1]))]; if (!C.same([3, ...n], p) || !C.same(cen(at), p)) no('wrong about where it belongs'); }
        if (hit(/^Its space is already/, 'space there') && at !== 'DFR' || hit(/until that space/, 'turn to space') && !(at !== 'DFR' && CO.find(k => C.same(C.slot[k], sp2)) === 'DFR')) no('space is not where it says');
        if (hit(/isn’t above its space yet/, 'not above') && !(z !== 'UFR' && at === 'DFR') || hit(/^The corner is right above/, 'above') && !(z === 'UFR' && at === 'DFR') || hit(/^Turn the top until/, 'turn to above') && z2 !== 'UFR') no('wrong about being above its space');
        const f = /^Its \{W\}.* faces (right|you|up)/.exec(b.say); if (f && !(z === 'UFR' && w === { right: 'R', you: 'F', up: 'U' }[f[1]])) no('wrong about which way it faces');
        if (hit(/^Its \{W\} faces (right|you), so/, 'which side') && x.moves.filter(m => m.m[0] !== 'U').pop().m[0] !== (/right side/.test(b.say) ? 'R' : 'F')) no('names the wrong side');
        if (hit(/end up on the side/, 'up')) { const t = C.applyAll(s, "R U R'"); if (!C.same(C.at(t, 'DFR'), p) || C.at(t, 'DFR')[0] === 3) no('wrong about putting it in now'); }
        if (hit(/^Move the corner to the back/, 'tip 1') && z2 !== 'UBR' || hit(/^Bring it round/, 'tip 2') && z2 !== 'UFL' || hit(/layer back together/, 'tip 3') && low(next) !== low(C.applyAll(st, x.moves.filter(m => m.kind === 'setup').map(m => m.m))) || hit(/^Bring it back above/, 'tip 4') && !(z2 === 'UFR' && C.at(next, z2)[2] === 3)) no('wrong about tipping it over');
        if (hit(/^Lift the space up\./, 'lift') && !(at === 'DFR' && C.same(sp2, C.slot.UFR) && z2[0] === 'U' && z2 !== 'UFR') || hit(/^Slide the corner in\./, 'slide') && !C.same(C.slot[z2], sp2) || hit(/^Lower it back down\./, 'lower') && !(z2 === 'DFR' && C.same(sp2, C.slot.DFR) && C.at(next, 'DFR')[0] === 3 && C.same(cen('DFR'), p))) no('wrong about putting it in');
        if (hit(/^It’s home/, 'home') && !(z[0] === 'D' && C.at(s, z).every((c, i) => c === cen(z)[i]))) no('not home');
      }
      if (b.m !== undefined) s = C.apply(s, x.moves[b.m].m);
    }
    st = s;
  });
  if (!C.isSolved(st)) fail('not solved', route);
}
// every exception that offers "Show me how" has to turn up in a stage of that name, quickly enough to find an example
for (const id in Words.STAGES) Words.STAGES[id].snags.forEach(([name, , seen], i) => {
  if (!seen) return; const route = Object.keys(Words.ROUTES).find(r => Words.ROUTES[r].stages.includes(id)); let n = 0;
  while (++n < 600 && !Solver.solve(C.randomState().state, route, {}).stages.find(g => g.id === id).steps.some(x => seen.test(x.title) || seen.test(x.text || '') || seen.test(x.note || '')));
  shown++; if (n >= 600) fail('no example found', id + ': ' + name);
});
const read = f => require('fs').readFileSync(require('path').join(__dirname, '..', f), 'utf8'); if (/cube-coach-(\d+)/.exec(read('sw.js'))[1] !== /VERSION = (\d+)/.exec(read('js/app.js'))[1]) fail('version numbers differ', 'sw.js and js/app.js');
if (N >= 100 && Object.keys(told).length < 38) fail('some explanations never came up', Object.keys(told).sort().join(', '));
if (long.length > 135) fail('too long to read at a glance', long);
console.log(bad ? why : `${beats} beats checked over ${N} cubes, longest ${long.length} letters, ${Object.keys(seen).length} instructions used, ${shown} exceptions shown`, bad ? `${bad} failures` : '0 failures'); process.exitCode = bad ? 1 : 0;
