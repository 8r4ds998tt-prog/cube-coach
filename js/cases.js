// The follow-along guide: for each stage, every case a person can meet on their own cube, with the turns for it.
// A case is defined by how it ends. Undoing `alg` (then `rest`, for turns that only get part of the way) from the finished
// stage gives the picture, so a picture can never disagree with its turns.
(function (root) {
  const C = root.Cube, { slot, applyAll, invertAll, parse } = C;
  const DE = ['DF', 'DR', 'DB', 'DL'], DC = ['DFR', 'DFL', 'DBL', 'DBR'], ME = ['FR', 'FL', 'BR', 'BL'], UE = ['UF', 'UR', 'UB', 'UL'], UC = ['UFR', 'UFL', 'UBL', 'UBR'];

  // what the cube looks like when a stage is finished; null stickers are ones that don't matter yet.
  // `only` limits the stage's own pieces to the ones a case is about.
  function goal(id, cent, only) {
    const cube = C.solvedState(cent), g = C.STICKERS.map(s => (s.i === 4 ? cent[s.f] : null)), keep = l => (only ? only : l);
    const put = l => l.forEach(n => slot[n].forEach(i => { g[i] = cube[i]; })), top = l => l.forEach(n => { g[slot[n][0]] = cent[0]; });
    if (id === 'daisy') { keep(UE).forEach(n => { g[slot[n][0]] = cent[3]; }); return g; }
    if (id === 'cross' || id === 'direct') { put(keep(DE)); return g; } put(DE);
    if (id === 'corners') { put(keep(DC)); return g; }
    if (id === 'pairs') { put(only || [...DC, ...ME]); return g; } put(DC);
    if (id === 'middle') { put(keep(ME)); return g; } put(ME);
    if (id === 'ycross' || id === 'eo') { top(UE); return g; }
    if (id === 'co') { top([...UE, ...UC]); return g; }
    if (id === 'cp') { top(UE); put(UC); return g; }
    put(UE); if (id === 'yedges') return g;
    put(UC); if (id === 'yplace') { const [u, f, r] = slot.UFR; [g[u], g[f], g[r]] = [g[f], g[r], g[u]]; }
    return g;
  }
  const start = (id, c, cent) => applyAll(goal(id, cent, c.only), invertAll([...parse(c.alg), ...parse(c.rest || '')]));

  const LINE = "F R U R' U' F'", ELL = "F U R U' R' F'", SUNE = "R U R' U R U2 R'", PLACE = "U R U' L' U R' U' L", RIGHT = "U R U' R' U' F' U F", LEFT = "U' L' U L U F U' F'", TWIST = "R' D' R D";
  const times = n => Array(n).fill(TWIST).join(' ');
  const AGAIN = 'Now it’s one of the other pictures';

  const STAGE = {
    daisy: {
      hint: 'Pick any {W} edge that isn’t a petal yet and turn the whole cube until it’s at the front. If a petal is already where the new one will land, turn the top first to move it away.',
      until: 'Do this for one edge at a time until there are four petals.',
      list: [
        { name: 'Middle row, on the right', when: '{W} faces you, on the right. One turn of the right side lifts it up.', alg: 'R', only: ['UR'] },
        { name: 'Middle row, on the left', when: '{W} faces you, on the left. One turn of the left side lifts it up.', alg: "L'", only: ['UL'] },
        { name: 'Underneath, {W} facing down', when: 'Look at the bottom of the cube. If {W} is on the front edge facing the floor, half a turn of the front brings it up.', alg: 'F2', only: ['UF'], under: true },
        { name: 'Bottom row, {W} facing you', when: 'Half a turn would bring it up the wrong way round, so send it through the middle row. Before you start, turn the top so there’s no petal at the front. After the first turn, make sure there’s no petal at the top-right either. If there is, turn the top again.', alg: "F' R", only: ['UR'] },
        { name: 'Already on top, {W} facing you', when: 'It’s in the right place but flipped. Drop it into the middle row, then lift it back. After the first turn, make sure there’s no petal at the top-right. If there is, turn the top to move it away.', alg: 'F R', only: ['UR'] },
      ],
    },
    cross: {
      hint: 'Pick a petal and hold the cube so it’s at the front. Look at its side sticker, and compare it with the centre below.',
      until: 'Do this for all four petals. You should finish with a {W} cross on the bottom, and each side should match its centre.',
      list: [
        { name: 'The side matches the centre', when: 'Turn the front twice and the petal lands on the bottom.', alg: 'F2', only: ['DF'] },
        { name: 'The side doesn’t match', when: 'Turn the top until the petal’s side sticker is above the centre of its own colour. Then turn the cube so that side faces you. It might take more than the one turn shown.', alg: 'U', rest: 'F2', only: ['DF'], after: 'Matched, so it’s ready to send down' },
      ],
    },
    direct: {
      hint: 'Pick a {W} edge and find its other colour. If it’s on top, turn the top until it’s above the centre of that colour, and hold that side towards you.',
      until: 'Do this for one edge at a time until the {W} cross is on the bottom and each side matches its centre.',
      list: [
        { name: 'On top, {W} facing up', when: 'It’s above its own centre with {W} up. Half a turn of the front takes it home.', alg: 'F2', only: ['DF'] },
        { name: 'On top, {W} facing you', when: 'It’s above its own centre but {W} faces you, so half a turn would land it flipped. Go round through the right side instead.', alg: "U' R' F R", only: ['DF'] },
        { name: 'Middle right, its colour facing you', when: 'The sticker facing you matches the front centre and {W} is round on the right. One turn drops it home.', alg: 'F', only: ['DF'] },
        { name: 'Middle left, its colour facing you', when: 'The sticker facing you matches the front centre and {W} is round on the left. One turn drops it home.', alg: "F'", only: ['DF'] },
        { name: 'Middle right, {W} facing you', when: 'Lift it to the top, {W} side up. This leaves the edges you’ve finished where they are.', alg: "R U R'", rest: 'F2', only: ['DF'], after: AGAIN },
        { name: 'Middle left, {W} facing you', when: 'Lift it to the top, {W} side up. This leaves the edges you’ve finished where they are.', alg: "L' U' L", rest: 'F2', only: ['DF'], after: AGAIN },
        { name: 'On the bottom, but wrong', when: 'It’s flipped, or under the wrong centre. Turn that side twice to bring it up to the top, then start it again.', alg: 'F2', rest: "U' R' F R", only: ['DF'], after: AGAIN },
      ],
    },
    corners: {
      hint: 'Find a corner on top with {W} on it. Turn the top until it’s between the two centres that match its other colours, and hold that corner at the front-right.',
      until: 'Do this for all four corners, until the whole bottom layer is done.',
      list: [
        { name: '{W} faces right', when: 'Three turns slot it straight in.', alg: "R U R'", only: ['DFR'] },
        { name: '{W} faces you', when: 'The same idea from the front.', alg: "F' U' F", only: ['DFR'] },
        { name: '{W} faces up', when: 'The first four turns tip it on its side. The last three slot it in.', alg: "R U2 R' U' R U R'", only: ['DFR'] },
        { name: 'Stuck on the bottom', when: 'There are no {W} corners on top, but one on the bottom is twisted or in the wrong place. Hold it at the front-right and lift it out.', alg: "R U R'", rest: "U' R U R'", only: ['DFR'], after: AGAIN },
      ],
    },
    middle: {
      hint: 'Find an edge on top with no {Y} on it. Turn the top until its side sticker matches the centre below, and hold that side towards you. Its top sticker tells you which way it goes.',
      until: 'Do this for all four edges, until the bottom two layers are done.',
      list: [
        { name: 'Top colour is on your right', when: 'The edge’s top sticker matches the centre on your right.', alg: RIGHT, only: ['FR'] },
        { name: 'Top colour is on your left', when: 'The edge’s top sticker matches the centre on your left.', alg: LEFT, only: ['FL'] },
        { name: 'Stuck in the middle row', when: 'Every edge on top has {Y}, but one in the middle row is flipped or in the wrong place. Hold it at the front-right and knock it out.', alg: RIGHT, rest: 'U2 ' + RIGHT, only: ['FR'], after: AGAIN },
      ],
    },
    ycross: {
      hint: 'Look at the {Y} edges on top and ignore the corners. If all four are already {Y}, this stage is done.',
      until: 'It’s the same six turns every time. From a dot you’ll do them three times, from an L twice, and from a line once.',
      list: [
        { name: 'Dot', when: 'Only the centre is {Y}. Hold the cube any way round.', alg: LINE, rest: `U2 ${LINE} ${LINE}`, after: 'Now find the L shape' },
        { name: 'L shape', when: 'Two {Y} edges at the back and left, like nine o’clock.', alg: LINE, rest: LINE, after: 'Now find the line' },
        { name: 'Line', when: 'Two {Y} edges running left to right.', alg: LINE },
      ],
    },
    yedges: {
      hint: 'Turn the top slowly and count how many of its side stickers match the centres below. You can always get either two or four.',
      until: 'You’re done when all four side stickers match.',
      list: [
        { name: 'Two neighbours match', when: 'Hold the two that match at the back and the right.', alg: SUNE + ' U' },
        { name: 'Two opposite each other match', when: 'Hold them at the front and back, and do the turns once.', alg: SUNE, rest: `y' ${SUNE} U y`, after: 'Turn the top until two neighbours match' },
        { name: 'All four can match', when: 'Turn the top until they do. It might take more than the one turn shown.', alg: 'U' },
      ],
    },
    yplace: {
      hint: 'A corner is in place when its three colours are the same as the three sides it touches, even if it’s twisted. Don’t turn the top on its own in this stage, or the edges won’t match any more. If all four are in place, this stage is done.',
      until: 'If it isn’t right after one go, keep the good corner at the front-right and do exactly the same again.',
      list: [
        { name: 'One corner is in place', when: 'Hold the good corner at the front-right. The other three move round.', alg: PLACE },
        { name: 'No corner is in place', when: 'Hold the cube any way round and do the turns once. One corner will then be in place.', alg: PLACE, rest: `y ${PLACE} y'`, after: 'One corner is in place now' },
      ],
    },
    ytwist: {
      hint: 'Hold a corner that isn’t {Y} on top at the front-right. From here on, keep the same side facing you and turn only what’s shown.',
      until: 'The lower layers will look scrambled until the last corner is done. Always finish all four turns, even if {Y} comes up early.',
      list: [
        { name: 'Its {Y} faces right', when: 'Do the four turns twice.', alg: times(2), rest: `U ${times(4)} U'`, reps: 2, after: 'Bring the next corner round' },
        { name: 'Its {Y} faces you', when: 'Do the four turns four times.', alg: times(4), rest: `U ${times(2)} U'`, reps: 4, after: 'Bring the next corner round' },
        { name: 'That corner’s done, others aren’t', when: 'Turn only the top until the next unfinished corner is at the front-right. Don’t turn the whole cube.', alg: 'U', rest: `${times(4)} U'` , after: 'Now twist this one' },
        { name: 'All four corners are done', when: 'Turn the top until the sides match.', alg: 'U', after: 'Solved' },
      ],
    },
    pairs: {
      hint: 'Pick a {W} corner and find the edge with its other two colours. Hold their empty slot at the front-right, and turn the top so the corner is above it. Then open the group that fits.',
      until: 'Do this for all four pairs. If a piece is trapped in a different slot, hold that slot at the front-right, do R U R′ to lift it out, and look again.',
    },
    eo: {
      hint: 'Look at the {Y} edges on top and ignore the corners. If all four are already {Y}, this stage is done.',
      until: 'You’re done when there’s a {Y} cross on top.',
      list: [
        { name: 'Dot', when: 'Only the centre is {Y}. Hold the cube any way round.', alg: LINE, rest: 'U2 ' + ELL, after: 'Now find the L shape' },
        { name: 'L shape', when: 'Two {Y} edges at the back and left, like nine o’clock.', alg: ELL },
        { name: 'Line', when: 'Two {Y} edges running left to right.', alg: LINE },
      ],
    },
    co: {
      hint: 'Count the corners with {Y} on top, then turn the top until yours matches a picture. If the whole top is {Y}, this stage is done.',
      until: 'Once the picture matches, one go finishes the whole {Y} face.',
      list: root.Solver.OLL.map(([name, when, alg]) => ({ name, when, alg })),
    },
    cp: {
      hint: 'Look at the two corner stickers on each side. If every side has a matching pair, this stage is done.',
      until: 'Once the picture matches, one go puts all four corners in order.',
      list: [
        { name: 'One side has a matching pair', when: 'Hold the side with the matching pair on the left.', alg: "R U R' U' R' F R2 U' R' U' R U R' F'" },
        { name: 'No side has a matching pair', when: 'Hold the cube any way round.', alg: "F R U' R' U' R U R' F' R U R' U' R' F R F'" },
      ],
    },
    ep: {
      hint: 'Turn the top until the corners match the sides, then look for a side that’s completely finished.',
      until: 'If you can’t tell which way three edges need to go, try either. If it’s the wrong one, do it again and you’re solved.',
      list: [...root.Solver.EPLL.map(([name, when, alg]) => ({ name, when, alg })), { name: 'Only the top needs turning', when: 'Turn the top until the sides match.', alg: 'U', after: 'Solved' }],
    },
  };
  const GROUP = { right: 'Corner on top, {W} facing right', front: 'Corner on top, {W} facing you', up: 'Corner on top, {W} facing up', corner: 'Corner already in the slot', edge: 'Edge already in the slot', both: 'Both in the slot, but wrong' };
  const AT = { UF: 'front', UR: 'right', UB: 'back', UL: 'left' }, FACE = { U: 'up', D: 'down', F: 'you', R: 'right' };
  let pairList = null;
  function pairs() {
    return (pairList ||= root.Solver.pairCases().map(p => {
      const which = p.up === 'front' ? 'front' : 'right-hand';
      const edge = p.edge === 'FR' ? (p.up === 'front' ? 'edge the right way round' : 'edge flipped') : `edge at the ${AT[p.edge]}, ${which} colour up`;
      const corner = p.group === 'corner' || p.group === 'both' ? `{W} facing ${FACE[p.white]}, ` : '';
      const name = corner + (p.group === 'edge' ? `${edge}, {W} facing ${FACE[p.white]}` : edge);
      return { group: GROUP[p.group], name: name[0].toUpperCase() + name.slice(1), alg: p.seq.join(' '), only: ['DFR', 'FR'], info: p,
        when: 'The front colour is the centre facing you, and the right-hand colour is the centre on your right. These turns bring the pair together and slot it in.' };
    }));
  }
  const list = id => (id === 'pairs' ? pairs() : STAGE[id].list);
  root.Cases = { STAGE, list, goal, start };
})(typeof globalThis !== 'undefined' ? globalThis : window);
