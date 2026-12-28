// Breaks each solving step into small beats that follow the stage's numbered instructions, one thing at a time.
// A beat is { say, at, glow, m?, under? }: the words, which numbered instruction it belongs to, what to light up,
// which of the step's moves it does (none if it's only something to look at), and whether to look from underneath.
(function (root) {
  const C = root.Cube, { at, centre, applyAll, same } = C, TURN = root.Words.TURN;
  const UE = ['UF', 'UR', 'UB', 'UL'], UC = ['UFR', 'UFL', 'UBL', 'UBR'], c = n => `{${n}}`;
  const col = (st, f) => st[centre(f)], home = (st, n) => at(st, n).every((x, i) => x === col(st, n[i]));
  const SIDE = { F: 'at the front', R: 'on the right', B: 'at the back', L: 'on the left' };
  const find = (st, slots, cols) => slots.find(n => same(at(st, n), cols));
  const place = n => (n.length === 2 && 'UD'.includes(n[0]) ? `${n[0] === 'U' ? 'on top' : 'on the bottom'}, ${SIDE[n[1]]}` : n.length === 2 ? `in the middle row, at the ${n[0] === 'F' ? 'front' : 'back'}-${n[1] === 'R' ? 'right' : 'left'}` : '');
  const P = (piece, c1) => ({ piece, col: c1 }), K = n => ({ centre: n });
  const left = n => (n === 1 ? 'One more to go.' : `${['', '', 'Two', 'Three'][n]} more to go.`);

  function beats(id, x, st0, first) {
    const out = [], alg = x.moves.map((m, i) => ({ ...m, i })), states = [st0]; alg.forEach(m => states.push(C.apply(states[states.length - 1], m.m)));
    const end = states[states.length - 1], W = col(st0, 'D'), Y = col(st0, 'U'), piece = x.focus && x.focus[0], k = +(/\d/.exec(x.pieces || '') || [0])[0];
    const setup = alg.filter(m => m.kind === 'setup'), turns = alg.filter(m => m.kind === 'alg');
    const say = (say, n, glow = [], more) => out.push({ say, at: n, glow, ...more }), go = (m, words, n, glow, more) => out.push({ say: words, at: n, glow: glow || [], m: m.i, ...more });
    const isY = m => m.m[0] === 'y', each = (n, glow, last) => turns.forEach((m, i) => go(m, i === turns.length - 1 && last ? `${TURN[m.m]} ${last}` : TURN[m.m], n, glow));
    const ready = setup.length ? states[setup.length] : st0; // just before the main turns

    if (id === 'rescue') {
      if (first) say(`Hold your cube exactly like this, with {Y} on top and ${c(col(st0, 'F'))} facing you.`, 0, [K(Y), K(col(st0, 'F'))]);
      alg.forEach((m, i) => go(m, isY(m) ? `Turn the whole cube so ${c(col(states[i + 1], 'F'))} faces you. Keep {Y} on top.` : `${x.reps > 1 && i % 4 === 0 ? `Round ${i / 4 + 1} of ${x.reps}. ` : ''}${TURN[m.m]}`, 1));
      if (['DF', 'DR', 'DB', 'DL', 'DFR', 'DFL', 'DBL', 'DBR', 'FR', 'FL', 'BR', 'BL'].every(n => home(end, n))) say('The bottom two layers are back together.', 2);
    } else if (id === 'daisy') {
      const o = piece.find(n => n !== W), n = find(st0, C.EDGES, piece), g = [P(piece)];
      if (first) say('Hold the cube with the {Y} centre on top. You’re going to put four {W} petals round it.', 0, [K(Y)]);
      say(`Find an edge with {W} on it. We’ll use the one with ${c(o)} on its other side. It’s ${place(n)}.`, 1, g);
      setup.forEach(m => go(m, 'Turn the whole cube so that piece is at the front.', 1, g));
      const q = at(ready, 'UF').includes(W) && same(at(ready, 'UF'), piece) ? 'top' : same(at(ready, 'DF'), piece) && at(ready, 'DF')[1] === W ? 'low' : '';
      if (q) say(q === 'top' ? 'It’s on top already, but {W} faces you instead of up, so it’s flipped. Drop it into the middle row, then lift it back.' : '{W} faces you, not the floor. Half a turn would bring it up flipped, so take it through the middle row instead.', 2, [P(piece, W)]);
      turns.forEach((m, i) => go(m, m.m[0] === 'U' ? 'There’s already a petal where this one will land. Turn the top to move it out of the way.' : `${TURN[m.m]} ${i === turns.length - 1 ? 'The piece goes to the top, {W} side up.' : 'The piece moves into the middle row.'}`, 2, g));
      say(k < 4 ? `That’s a petal. ${left(4 - k)}` : 'That’s four petals, so the daisy is finished.', 3, k < 4 ? g : UE.map(s => P(at(end, s), W)));
    } else if (id === 'cross') {
      const o = piece.find(n => n !== W), n = find(st0, UE, piece), g = [P(piece)], u = setup.findIndex(m => !isY(m)), before = u < 0 ? setup : setup.slice(0, u), after = u < 0 ? [] : setup.slice(u);
      say(`${first ? 'Keep the {Y} centre on top. ' : ''}Pick a petal. We’ll use this one, ${SIDE[n[1]]}.`, 0, g);
      before.forEach(m => go(m, 'Turn the whole cube so the petal faces you.', 0, g));
      const now = states[before.length], f = ['F', 'R', 'B', 'L'].find(q => col(now, q) === o);
      say(`Look at the side of the petal, not the top. Its other colour is ${c(o)}.`, 1, [P(piece, o)]);
      say(f === 'F' ? `The centre below it is ${c(o)} too, so this petal already matches.` : `Now find the ${c(o)} centre. It’s ${SIDE[f]}, so that’s where this petal has to go.`, 1, f === 'B' ? [K(o)] : [P(piece, o), K(o)]);
      after.forEach(m => (isY(m) ? go(m, `The two ${c(o)} stickers match. Turn the whole cube so they face you.`, 2, [P(piece, o), K(o)])
        : go(m, `Turn the top ${{ U: 'to the left', "U'": 'to the right', U2: 'half way round' }[m.m]}, so ${c(o)} is above ${c(o)}.`, 1, [P(piece), K(o)])));
      go(turns[0], 'Turn the front twice. The petal swings down to the bottom.', 2, g);
      say(k < 4 ? `Look underneath. The petal is next to the {W} centre now. ${left(4 - k)}` : 'Look underneath. All four petals are down, and they make a {W} cross.', 3, k < 4 ? [P(piece), K(W)] : [...['DF', 'DR', 'DB', 'DL'].map(s => P(at(end, s), W)), K(W)], { under: true });
    } else if (id === 'direct') {
      const o = piece.find(n => n !== W), n = find(st0, C.EDGES, piece), g = [P(piece)], go2 = [P(piece), K(o)], up = at(st0, n)[0] === W, on = n[0] === 'U', low = n[0] === 'D', step = on ? 2 : 3;
      if (first) say('Keep the {Y} centre on top. The cross goes underneath, round the {W} centre.', 0, [K(Y)]);
      say(`Find an edge with {W} on it. We’ll use this one. Its other colour is ${c(o)}.`, 1, g);
      if (on) say(`It’s on top, and it belongs with the ${c(o)} centre, ${SIDE[['F', 'R', 'B', 'L'].find(f => col(st0, f) === o)]}.`, step, go2);
      else if (low) say(col(st0, n[1]) === o ? `It’s under the ${c(o)} centre already, but it’s flipped. {W} should face down.` : `It’s on the bottom, but it’s under the ${c(col(st0, n[1]))} centre, not the ${c(o)} one.`, step, [P(piece), K(col(st0, n[1]))]);
      else say(setup.length ? 'It’s in the middle row, so hold the cube with its {W} sticker facing you.' : 'It’s in the middle row, and its {W} sticker already faces you.', step, [P(piece, W)]);
      setup.forEach(m => go(m, !isY(m) ? `Turn the top until the edge is above the ${c(o)} centre.` : on ? `Turn the whole cube so the ${c(o)} centre faces you.` : low ? 'Turn the whole cube so that edge is at the front.' : 'Turn the whole cube until its {W} sticker faces you.', step, on ? go2 : g));
      const slotNow = find(ready, C.EDGES, piece), beside = slotNow[1], b = col(ready, beside), way = beside === 'R' ? 'right' : 'left';
      if (on) say(up ? `Its ${c(o)} side is right above the ${c(o)} centre. Half a turn of the front drops it home.` : `It’s above the ${c(o)} centre, but {W} faces you. Half a turn would land it flipped, so take it round the right side instead.`, 4, go2);
      else if (low) say('Half a turn of the front brings it up to the top.', 4, g);
      else say(x.out ? `Its other colour is ${c(o)}, but the centre on your ${way} is ${c(b)}. It can’t go in from here, so lift it to the top.` : `Its other colour is ${c(o)}, and so is the centre on your ${way}. One turn drops it home.`, 4, [P(piece), K(b)]);
      each(4, g);
      if (x.out) say('It’s on top now, so start it again from the second instruction.', 4, g);
      else say(k < 4 ? `Look underneath. It’s next to the {W} centre, and the ${c(o)} side matches. ${left(4 - k)}` : 'Look underneath. That’s the whole {W} cross.', 4, k < 4 ? [P(piece), K(W)] : ['DF', 'DR', 'DB', 'DL'].map(s => P(at(end, s), W)), { under: true });
    } else if (id === 'corners') {
      const g = [P(piece)], [a, b] = piece.filter(n => n !== W);
      if (x.out) {
        const f = col(ready, 'F'), r = col(ready, 'R'), own = same([W, f, r], piece), here = [...g, K(f), K(r)];
        say('Look at the four corners on top. None of them have {W} on them, but the {W} side isn’t finished.', 0, UC.map(n => P(at(st0, n))), { part: 'find' });
        say('So at least one corner on the bottom is wrong. Here’s one.', 1, g, { part: 'find' });
        setup.forEach(m => go(m, 'Turn the whole cube so that corner is at the front-right, on the bottom. Now you can see what’s wrong with it.', 1, g, { part: 'find', why: 'Bring it to the front-right' }));
        say(own ? `It’s between its own two sides, ${c(f)} and ${c(r)}. But {W} should face down, and here it ${at(ready, 'DFR')[1] === W ? 'faces you' : 'faces right'}.` : `Its other two colours are ${c(a)} and ${c(b)}, but it’s between the ${c(f)} side and the ${c(r)} side.`, 1, here, { part: 'find' });
        say(own ? 'So it’s in its own place, but twisted. You can’t twist it where it is, so take it out and put it back in.' : 'So it belongs in a different corner. Take it out first, then put it where it belongs.', 1, here, { part: 'find' });
        say('Three turns lift it out. Another corner drops into its place, and that’s fine.', 1, g, { part: 'out' });
        turns.forEach((m, i) => go(m, `${root.Cases.OUT[i]}. ${TURN[m.m]}`, 1, g, { part: 'out', why: root.Cases.OUT[i] }));
        say('The corner is on top now, with {W} on it. Start again and put it in the normal way.', 1, g, { part: 'home' });
      } else {
        const wf = 'UFR'[at(ready, 'UFR').indexOf(W)], tops = setup.filter(m => !isY(m)), ys = setup.filter(isY), own = ['DFR', 'DFL', 'DBL', 'DBR'].find(n => same([...n].map(q => col(st0, q)), piece));
        const spaces = [C.slot[own]]; alg.forEach(m => spaces.push(C.carry(spaces[spaces.length - 1], m.m)));
        const lit = i => [P(piece), { space: spaces[i] }], turn = (m, why, n, part) => go(m, `${why}. ${TURN[m.m]}`, n, lit(m.i), { part, why });
        say('Find a corner on top with {W} on it. We’ll use this one.', 0, g, { part: 'find' });
        say(`It’s {W}, ${c(a)} and ${c(b)}, so it belongs in the space between the ${c(a)} side and the ${c(b)} side.`, 2, [...lit(0), K(a), K(b)], { part: 'find' });
        ys.forEach(m => go(m, 'Turn the whole cube until that space is at the front-right.', 2, lit(m.i), { part: 'line', why: 'Bring its space to the front-right' }));
        if (!ys.length) say('Its space is already at the front-right, so you’re holding the cube the right way.', 2, lit(0), { part: 'line' });
        if (tops.length) say('The corner isn’t above its space yet.', 3, lit(ys.length), { part: 'line' });
        tops.forEach(m => go(m, 'Turn the top until the corner is right above its space.', 3, lit(m.i), { part: 'line', why: 'Bring the corner above its space' }));
        say('The corner is right above its space. Now you can put it in.', 3, lit(setup.length), { part: 'line' });
        const w = [P(piece, W), { space: C.slot.DFR }], slide = side => `Its {W} faces ${side === 'right side' ? 'right' : 'you'}, so use the ${side}. Lift the space up, slide the corner in, lower it back down.`;
        if (x.reps) {
          say(`Its {W} sticker ${{ R: 'faces right', F: 'faces you', U: 'faces up' }[wf]}. Do the same four turns ${x.reps} times.`, 4, w, { part: 'in' });
          turns.forEach(m => go(m, TURN[m.m], 4, g, { part: 'in' }));
        } else {
          if (wf === 'U') {
            say('Its {W} faces up. If you put it in now, {W} would end up on the side instead of underneath.', 4, w, { part: 'tip' });
            say('So tip it over first. Four turns bring it back to the same place, with {W} facing right.', 4, lit(setup.length), { part: 'tip' });
            turns.slice(0, 4).forEach((m, i) => turn(m, root.Cases.TIP[i], 4, 'tip'));
          }
          say(slide(wf === 'F' ? 'front' : 'right side'), 4, w, { part: 'in' });
          turns.slice(wf === 'U' ? 4 : 0).forEach((m, i) => turn(m, root.Cases.PUT[i] || 'Turn the top back', 4, 'in')); // repeating one set of four turns adds a last turn of the top
        }
        say(k < 4 ? `It’s home. {W} is underneath, and ${c(a)} and ${c(b)} match their sides. ${left(4 - k)}` : 'That’s all four corners, so the whole {W} side is done.', 4, g, { under: true, part: 'home' });
      }
    } else if (id === 'middle') {
      const g = [P(piece)];
      if (x.out) {
        const f = col(ready, 'F'), r = col(ready, 'R'), own = same([f, r], piece), [sf, sr] = at(ready, 'FR'), here = [...g, K(f), K(r)];
        say('Look at the four edges on top. Each one has {Y} on top or on the side, but the middle row isn’t finished.', 0, UE.map(n => P(at(st0, n))));
        say('So at least one edge in the middle row is wrong. Here’s one.', 1, g);
        setup.forEach(m => go(m, 'Turn the whole cube so that edge is at the front-right. Now you can see both of its stickers.', 1, g));
        say(own ? `Its ${c(sf)} sticker is on the ${c(f)} side, and its ${c(sr)} sticker is on the ${c(r)} side.` : `This edge is ${c(sf)} and ${c(sr)}, but it’s between the ${c(f)} side and the ${c(r)} side.`, 1, here);
        say(own ? 'So it’s in its own place, but the wrong way round. You can’t flip it where it is, so take it out and put it back in.' : 'So it belongs somewhere else in the middle row. Take it out first, then put it where it belongs.', 1, here);
        say('Use the turns that send an edge to the right. They put another edge in its place and bring this one up to the top.', 1, g);
        each(1, g); say('The edge is on top now. Start again from the first instruction and put it in the normal way.', 1, g);
      } else {
        const [u, f] = piece, dir = col(ready, 'R') === u ? 'right' : 'left';
        const skip = first && UE.map(n => at(st0, n)).find(e => e.includes(Y)); // one to skip, so it's clear what's being looked for
        if (skip) say(`Check the edges in the top layer one at a time. This one has {Y} ${skip[0] === Y ? 'on top' : 'on the side'}, so skip it.`, 0, [P(skip)]);
        say(`This edge has ${c(u)} on top and ${c(f)} on the side. Neither of them is {Y}, so use this one.`, 0, g);
        say(`The colour on its side is ${c(f)}, so it has to go above the ${c(f)} centre.`, 2, [P(piece, f), K(f)]);
        setup.forEach(m => go(m, isY(m) ? `Turn the whole cube so ${c(f)} faces you.` : 'Turn the top until the two match.', 2, [P(piece, f), K(f)]));
        say(`The colour on top is ${c(u)}. The ${c(u)} centre is on your ${dir}, so this edge goes to the ${dir}.`, 3, [P(piece, u), K(u)]);
        const under = P(at(ready, dir === 'right' ? 'DFR' : 'DFL')), both = [...g, under]; // the eight turns lift out this corner, join it to the edge, and put the two back together
        say(`It has to go into the gap at the front-${dir}, just above this corner.`, 3, both);
        say('The first four turns lift that corner out and join it to the edge. The {W} layer looks broken, but only for a moment.', 3, both);
        turns.slice(0, 4).forEach(m => go(m, TURN[m.m], 3, both));
        say('The corner and the edge are side by side, and their colours match. The last four turns drop them in together.', 3, both);
        turns.slice(4).forEach(m => go(m, TURN[m.m], 3, both)); say(k < 4 ? `The edge is in. ${left(4 - k)}` : 'The middle row is full, so the bottom two layers are done.', 4, g);
      }
    } else if (id === 'ycross' || id === 'eo') {
      const lit = st => UE.filter(n => at(st, n)[0] === Y).map(n => P(at(st, n), Y)), n = lit(st0).length, last = id === 'eo' ? 1 : 2, z = lit(end), row = st => at(st, 'UF')[0] === at(st, 'UB')[0], shape = row(st0) ? 'line' : 'L';
      say(!n ? 'Look at the edges next to the {Y} centre. None of them are {Y}, so this is the dot.' : `Look at the edges next to the {Y} centre. Two of them are {Y}, and they make ${shape === 'L' ? 'an L' : 'a line'}.`, 0, [...lit(st0), K(Y)]);
      setup.forEach(m => go(m, shape === 'L' ? 'Turn the top until the two {Y} edges are at the back and the left.' : 'Turn the top until the line runs from left to right.', 1, [...lit(st0), K(Y)]));
      say(`Do these six turns${!n ? '. You can hold the cube any way round.' : '.'}`, last, [...lit(ready), K(Y)]); each(last, []);
      say(z.length === 4 ? 'That’s the {Y} cross.' : `Now you have ${row(end) ? 'a line' : 'an L'}. Do the same again.`, last, [...z, K(Y)]);
    } else if (id === 'yedges') {
      const ok = st => UE.filter(n => home(st, n)).flatMap(n => [P(at(st, n), at(st, n)[1]), K(at(st, n)[1])]), us = setup.filter(m => !isY(m)).length, all = !turns.length, opp = !all && !!x.special;
      say(first ? 'Look at the side stickers of the {Y} cross. Each one has to match the centre below it.' : 'Look at the side stickers of the cross again.', 0, UE.map(n => P(at(st0, n), at(st0, n)[1])));
      setup.filter(m => !isY(m)).forEach(m => go(m, all ? 'Turn the top until all four match.' : opp ? 'Turn the top until two match. Here, only two opposite each other can.' : 'Turn the top until two neighbours match.', all ? 1 : 0, ok(states[us])));
      if (!all) say(opp ? 'These two match, but they’re opposite each other. Do the turns once from here.' : `The ${ok(states[us]).filter(q => q.centre !== undefined).map(q => c(q.centre)).join(' and ')} sides match, and they’re next to each other.`, 2, ok(states[us]));
      setup.filter(isY).forEach(m => go(m, 'Turn the whole cube so {F} faces you. The two that match are then at the back and the right.', 2, ok(states[us])));
      each(2, []); say(UE.every(n => home(end, n)) ? 'All four sides match now.' : 'Now two neighbours can match, so do it once more.', all ? 1 : 2, ok(end));
    } else if (id === 'yplace') {
      const good = st => UC.filter(n => same(at(st, n), [...n].map(f => col(st, f)))), a = good(st0)[0], z = good(end).length;
      if (first) say('From here on, don’t turn the top on its own, or the sides you’ve matched will move.', 0);
      say(a ? 'On this cube, one corner has the same three colours as the sides it touches. It’s in place, even if it’s twisted.' : 'On this cube, no corner has the same three colours as the sides it touches, so none are in place yet.', 1, a ? [P(at(st0, a)), ...[...a].map(f => K(col(st0, f)))] : UC.map(n => P(at(st0, n))));
      const g = a ? [P(at(st0, a))] : [];
      setup.forEach(m => go(m, 'Turn the whole cube so that corner is at the front-right.', 2, g));
      say(a ? 'Keep it at the front-right. These eight turns move the other three corners round.' : 'Hold the cube any way round and do these eight turns.', a ? 3 : 2, g); each(3, g);
      say(z === 4 ? 'Every corner is in its own place now.' : a ? 'Not there yet, so do exactly the same again.' : 'One corner is in place now.', 3, good(end).map(n => P(at(end, n))));
    } else if (id === 'ytwist' && piece) {
      const w = [P(piece)], f = c(col(st0, 'F')), you = at(ready, 'UFR')[1] === Y, g = [P(piece, Y)];
      if (first) say(`Hold the cube with {Y} on top and ${f} facing you. Keep ${f} facing you until the cube is solved.`, 0, [K(Y), K(col(st0, 'F'))]);
      say(`${first ? 'Find a top corner without {Y} on top.' : 'Find the next corner without {Y} on top.'} ${setup.length ? 'We’ll use this one.' : 'This one is already at the front-right.'}`, 1, w);
      setup.forEach(m => go(m, 'Turn only the top, to bring that corner to the front-right.', 1, w));
      say(`Its {Y} faces ${you ? 'you' : 'right'}, so this corner takes ${x.reps} rounds of the four turns.`, 2, g);
      turns.forEach((m, i) => go(m, `${i % 4 ? '' : `Round ${i / 4 + 1} of ${x.reps}. `}${TURN[m.m]}`, 2, g));
      say(UC.every(n => at(end, n)[0] === Y) ? 'Every corner has {Y} on top now, and the lower layers are back.' : 'That corner is done. The lower layers still look scrambled, and that’s right. Leave them as they are.', UC.every(n => at(end, n)[0] === Y) ? 4 : 3, g);
    } else if (id === 'pairs') {
      const g = x.focus.map(q => P(q));
      if (x.out) {
        say('Each pair left has a piece stuck in the wrong slot. Lift out what’s in this slot first.', 0, g);
        setup.forEach(m => go(m, isY(m) ? 'Turn the whole cube so that slot is at the front-right.' : 'Turn the top first, so nothing useful gets knocked away.', isY(m) ? 1 : 2, g));
        each(3, g); say('Now look for a pair again.', 3, []);
      } else {
        const [a, b] = x.focus[1], inC = same(at(ready, 'DFR'), x.focus[0]), inE = same(at(ready, 'FR'), x.focus[1]);
        say(`The next pair is this {W} corner and this ${c(a)}-${c(b)} edge.`, 0, g);
        setup.forEach(m => go(m, `Turn the whole cube so ${c(col(ready, 'F'))} faces you and ${c(col(ready, 'R'))} is on your right. Their slot is where those sides meet.`, 1, [...g, K(a), K(b)]));
        say(inC && inE ? 'Both pieces are in their slot, but turned wrongly. Take them out, join them up and put them back.' : inC ? 'The corner is already in the slot. Lift it out to meet the edge, then slot them in together.' : inE ? 'The edge is already in the slot. Lift it out to meet the corner, then slot them in together.'
          : x.moves.length - setup.length <= 4 ? 'They’re ready to go. Open the slot, let the pair drop in, and close it.' : 'The first few turns join them up as a pair. The last three put them in the slot.', 2, g);
        each(3, g); say(k < 4 ? `The pair is in. ${left(4 - k)}` : 'All four pairs are in, so the bottom two layers are done.', 3, g);
      }
    } else if (id === 'co') {
      const lit = st => UC.filter(n => at(st, n)[0] === Y).map(n => P(at(st, n), Y)), n = lit(st0).length;
      say(`Count the corners with {Y} on top. There ${n === 1 ? 'is one' : `are ${n ? 'two' : 'none'}`}. This pattern is called ${/ (shape|tie)$/.test(x.title) ? 'the ' : ''}${x.title}.`, 1, lit(st0));
      setup.forEach(m => go(m, 'Turn the top until it matches the pattern.', 2, lit(st0)));
      say(x.look, 2, lit(ready)); each(2, []); say('The whole top is {Y} now.', 2, lit(end));
    } else if (id === 'cp') {
      const pair = !x.special;
      say(pair ? 'Look at the two top corner stickers on each side. On one side they’re the same colour.' : 'Look at the two top corner stickers on each side. No side has two the same.', 0, pair ? ['UBL', 'UFL'].map(n => P(at(ready, n), at(ready, n)[2])) : UC.map(n => P(at(st0, n))));
      setup.forEach(m => go(m, 'Turn the top until the matching side is on the left.', 2, ['UBL', 'UFL'].map(n => P(at(ready, n), at(ready, n)[2]))));
      say(pair ? 'These turns swap the two corners on the right.' : 'These turns swap two corners that are diagonal from each other. You can hold the cube any way round.', 2, (pair ? ['UFR', 'UBR'] : UC).map(n => P(at(ready, n)))); each(2, []);
      say('The corners are in order now.', 2, UC.map(n => P(at(end, n))));
    } else if (id === 'ep' && turns.length) {
      const one = /^Three/.test(x.title), back = ['UBL', 'UB', 'UBR'].map(n => P(at(ready, n), at(ready, n)[1])), rest = UE.filter(n => !one || n !== 'UB').map(n => P(at(ready, n), at(ready, n)[1]));
      const tops = setup.filter(m => !isY(m)), ends = UC.map(n => P(at(st0, n)));
      say(tops.length ? 'Look at the top corners. They’re in order, but they don’t match the sides below them yet.' : 'Look at the top corners. They already match the sides below them.', 0, ends);
      tops.forEach(m => go(m, 'Turn the top until the corners match the sides.', 0, ends));
      say(one ? 'Look for a side that’s completely finished. This time there is one.' : 'Look for a side that’s completely finished. This time there isn’t one.', 1, one ? back : rest);
      const swap = /^Neigh/.test(x.title), f = at(ready, 'UF')[1], spins = setup.filter(isY);
      spins.forEach(m => go(m, one ? 'Turn the whole cube so the finished side is at the back.' : 'Turn the whole cube until the front edge matches the centre on your left.', 1, one ? back : [P(at(ready, 'UF'), f), K(f)]));
      if (swap) say(`The front edge is ${c(f)}, and the ${c(f)} centre is on your left. That’s the right way to hold it.`, 1, [P(at(ready, 'UF'), f), K(f)]);
      say(one ? `The other three edges have to move round, ${/anti/.test(x.title) ? 'anticlockwise' : 'clockwise'}.` : /^Opp/.test(x.title) ? 'Each edge has to swap with the one opposite.' : 'Each edge has to swap with the one next to it.', 2, rest);
      each(2, []); say('Every side matches now, so the cube is solved.', 2, UE.map(n => P(at(end, n), at(end, n)[1])));
    } else { // the last turn of the top, in either route
      const n = id === 'ep' ? 2 : 4; say('Everything is in order. Only the top still needs turning.', n);
      alg.forEach(m => go(m, 'Turn the top until the sides match.', n));
    }
    return out;
  }
  root.Lesson = { beats };
})(typeof globalThis !== 'undefined' ? globalThis : window);
