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
    put(UC); if (id === 'yplace') ['UFL', 'UBL'].forEach(n => { const [u, f, r] = slot[n]; [g[u], g[f], g[r]] = [g[f], g[r], g[u]]; }); // two corners twisted: a real cube never has just one
    return g;
  }
  // the whole cube at the start of Finish, from where each top corner's yellow is: 0 on top, 1 or 2 on the second or third side in its name, null if not said yet
  function twisted(cent, twist) {
    const s = C.solvedState(cent); UC.forEach((n, i) => { const cols = C.at(s, n); slot[n].forEach((k, j) => { s[k] = twist[i] == null ? null : cols[(j - twist[i] + 3) % 3]; }); }); return s;
  }
  // how a stage really finishes on a particular cube: `end` is that cube afterwards, held here so its centres are where `cent` has them
  function after(id, end, cent) {
    const held = ['', 'y', 'y2', "y'"].map(h => applyAll(end, h)).find(s => s[C.centre('F')] === cent[2]), want = goal(id, cent);
    return held && held[C.centre('U')] === cent[0] ? held.map((c, i) => (want[i] == null ? want[i] : c)) : want;
  }
  // `petals` adds the rest of the daisy to a picture: which side colour the petal in each place has.
  function start(id, c, cent) {
    const seq = [...parse(c.alg), ...parse(c.rest || '')], bare = C.STICKERS.map(s => (s.i === 4 ? s.f : null)), turned = applyAll(bare, seq);
    const s = applyAll(goal(id, cent.map((_, f) => cent[turned[f * 9 + 4]]), c.only), invertAll(seq));
    for (const n in c.petals || {}) { s[slot[n][0]] = cent[3]; s[slot[n][1]] = cent[c.petals[n]]; }
    return s;
  }

  const LINE = "F R U R' U' F'", ELL = "F U R U' R' F'", SUNE = "R U R' U R U2 R'", PLACE = "U R U' L' U R' U' L", RIGHT = "U R U' R' U' F' U F", LEFT = "U' L' U L U F U' F'", TWIST = "D' R' D R";
  const times = n => Array(n).fill(TWIST).join(' ');
  const DOWN = 'Seen from underneath: that petal is now part of the cross';
  const AGAIN = 'Now it’s one of the other pictures';

  const DOT = 'No edge has {Y} facing up. Hold the cube any way round.', LSHAPE = 'Turn the top until the two {Y} edges are at the back and the left.', ROW = 'Turn the top until the two {Y} edges run from left to right.';

  // what each turn is for, in the Corners stage
  const PUT = ['Lift the space up', 'Slide the corner in', 'Lower it back down'], TIP = ['Move the corner to the back', 'Bring it round to the front-left', 'Put the {W} layer back together', 'Bring it back above its space'], OUT = ['Lift the corner up to the top', 'Move it out of the way', 'Lower the side back down'];

  // the two sides still to swap once the top has been turned so that the other two match
  function left(s) {
    for (const u of ['', 'U', 'U2', "U'"]) { const t = applyAll(s, u), off = UE.filter(n => C.at(t, n)[1] !== t[C.centre(n[1])]); if (off.length === 2) return off.map(n => t[C.centre(n[1])]); }
    return [];
  }

  const STAGE = {
    daisy: {
      steps: [
        'Hold the cube with the {Y} centre on top.',
        'Find an edge with {W} on it. An edge is a piece with two stickers. Turn the whole cube until that edge is at the front.',
        'Find the picture below that looks like yours, and do its turns. If there’s already a petal where the new one will land, turn the top first to move it away.',
        'Do the same until there are four petals. Ignore every other sticker for now.',
      ],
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
      steps: [
        'Keep the {Y} centre on top. Pick one petal and hold it facing you.',
        'Look at that petal’s other colour, on the side of the cube. Turn the top until it’s above the centre of the same colour.',
        'Hold that side facing you and turn it twice. The petal swings down and lands next to the {W} centre underneath.',
        'Do the same with the other three. The daisy disappears one petal at a time, and the cross appears underneath.',
      ],
      until: 'Do this for all four petals. You should finish with a {W} cross on the bottom, and each side should match its centre.',
      list: [
        { name: 'It matches the centre below', when: 'The petal is already above its own colour. Turn the front twice and it lands on the bottom.', alg: 'F2', only: ['DF'], petals: { UR: 5, UB: 4, UL: 1 }, after: DOWN },
        { name: 'Its colour is on the right', when: 'Turn the top to carry the petal round to the right. Then turn the whole cube so that side faces you, and send the petal down.', alg: "U' y F2", only: ['DF'], petals: { UR: 2, UB: 4, UL: 5 }, after: DOWN },
        { name: 'Its colour is on the left', when: 'Turn the top to carry the petal round to the left. Then turn the whole cube so that side faces you, and send the petal down.', alg: "U y' F2", only: ['DF'], petals: { UR: 5, UB: 2, UL: 1 }, after: DOWN },
        { name: 'Its colour is at the back', when: 'Turn the top half way to carry the petal to the back. Then turn the whole cube round so that side faces you, and send the petal down.', alg: 'U2 y2 F2', only: ['DF'], petals: { UR: 4, UB: 2, UL: 1 }, after: DOWN },
      ],
    },
    direct: {
      steps: [
        'Keep the {Y} centre on top. You’re building the cross underneath, round the {W} centre.',
        'Find an edge with {W} on it that still needs placing. If any are on top, start with one of those.',
        'If it’s on top, look at its other colour. Turn the top until it’s above the centre of that colour, then hold that side facing you.',
        'If it’s in the middle row, turn the whole cube until its {W} faces you. If it’s on the bottom, turn the whole cube until it’s at the front.',
        'Find the picture below that looks like yours, and do its turns. Then do the same for the other edges.',
      ],
      until: 'Do this for one edge at a time until the {W} cross is on the bottom and each side matches its centre.',
      list: [
        { name: 'On top, {W} facing up', when: 'It’s above its own centre with {W} up. Half a turn of the front takes it home.', alg: 'F2', only: ['DF'] },
        { name: 'On top, {W} facing you', when: 'It’s above its own centre but {W} faces you, so half a turn would land it flipped. Go round through the right side instead.', alg: "U' R' F R", only: ['DF'] },
        { name: 'Middle right, and it matches', when: '{W} faces you. The edge’s other colour is round on the right, and it matches the centre there. One turn drops it home.', alg: "R'", only: ['DR'] },
        { name: 'Middle left, and it matches', when: '{W} faces you. The edge’s other colour is round on the left, and it matches the centre there. One turn drops it home.', alg: 'L', only: ['DL'] },
        { name: 'Middle right, no match', when: '{W} faces you, but the edge’s other colour doesn’t match the centre on the right. Lift it to the top, {W} side up. This leaves the edges you’ve finished where they are.', alg: "R U R'", rest: 'F2', only: ['DF'], after: AGAIN },
        { name: 'Middle left, no match', when: '{W} faces you, but the edge’s other colour doesn’t match the centre on the left. Lift it to the top, {W} side up. This leaves the edges you’ve finished where they are.', alg: "L' U' L", rest: 'F2', only: ['DF'], after: AGAIN },
        { name: 'On the bottom, but wrong', when: 'It’s flipped, or under the wrong centre. Hold it at the front and turn the front twice. That brings it up to the top, so you can start it again.', alg: 'F2', rest: "U' R' F R", only: ['DF'], after: AGAIN },
      ],
    },
    corners: {
      show: { step: 3, pics: cent => [['Yes: it’s right above', ''], ['Not yet: keep turning the top', 'U']].map(([name, turn]) => ({ name, state: applyAll(start('corners', STAGE.corners.list[0], cent), turn), glow: [{ piece: [cent[3], cent[2], cent[1]] }, { space: slot.DFR }] })) },
      idea: 'Every {W} corner has a space it belongs in. You find one, line it up with its space and put it in. Do that for all four and this layer is done.',
      parts: [
        ['Find it', 'Look on top for a corner with {W} on it. Its other two colours tell you where it belongs: in the space between those two sides.'],
        ['Line it up', 'Turn the whole cube until that space is at the front-right. Then turn the top until the corner is right above it.'],
        ['Put it in', 'Lift the space up, slide the corner in, and lower it back down. Which way its {W} sticker faces tells you which turns do that.'],
      ],
      pick: 'Which way does its {W} sticker face?',
      steps: [
        'Keep the {Y} centre on top. Look at the four corners in the top layer. A corner is a piece with three stickers. Find one with {W} on it.',
        'If none of them have {W} but the bottom isn’t finished, a {W} corner is stuck down there. Lift it out to the top first.',
        'Look at the corner’s other two colours, and find the two centres that match them. Turn the whole cube until one of those centres faces you and the other is on your right.',
        'Turn the top until the corner is at the front-right, right above the space where those two sides meet.',
        'See which way its {W} sticker points and pick that picture. Then do the same for the other corners.',
      ],
      until: 'Do this for all four corners, until the whole bottom layer is done.',
      list: [
        { name: '{W} faces right', when: 'Use the right side to lift the space up.', why: PUT, alg: "R U R'", only: ['DFR'] },
        { name: '{W} faces you', when: 'The same idea, but use the front to lift the space up.', why: PUT, alg: "F' U' F", only: ['DFR'] },
        { name: '{W} faces up', snag: 0, when: 'If you did the usual three turns now, it would land with {W} facing sideways. The first four turns tip it over so {W} faces right, and the last three put it in.', why: [...TIP, ...PUT], alg: "R U2 R' U' R U R'", only: ['DFR'] },
        { name: 'Stuck on the bottom', snag: 1, when: 'There are no {W} corners on top, but one on the bottom is twisted or in the wrong place. Hold it at the front-right and lift it out.', why: OUT, alg: "R U R'", rest: "U' R U R'", only: ['DFR'], after: AGAIN },
      ],
    },
    middle: {
      jumps: [['Go left', 1], ['Go right', 0]], // buttons that stay on screen, each opening one of the pictures below
      show: { step: 0, pics: cent => [['Use it: no {Y}', 1, 2], ['Skip it: {Y} on top', 0, 2], ['Skip it: {Y} on the side', 2, 0]].map(([name, up, side]) => { const state = goal('corners', cent); state[slot.UF[0]] = cent[up]; state[slot.UF[1]] = cent[side]; return { name, state, glow: [{ piece: [cent[up], cent[side]] }] }; }) },
      steps: [
        'Pick one of the four edges in the top layer. Check the sticker on top, then the one on the side. If either is {Y}, skip it and check the next edge. If neither is, use that one.',
        'If you had to skip all four but the middle row isn’t finished, the edge you need is already in that row, in the wrong place or the wrong way round. Bring it up to the top first.',
        'Turn the top until the edge’s side sticker matches the centre below it. Hold that side towards you.',
        'Look at the edge’s top sticker. It matches the centre on your left or on your right, and that tells you which picture to use.',
        'Do the same until the middle row is full.',
      ],
      until: 'Do this for all four edges, until the bottom two layers are done.',
      list: [
        { name: 'Top colour is on your right', hold: 'Before you start, hold the cube so the edge is at the top, facing you, and its side sticker matches the centre below it. Its top sticker should match the centre on your right. Your colours may be different from the picture.', when: 'The edge’s top sticker matches the centre on your right.', alg: RIGHT, only: ['FR'] },
        { name: 'Top colour is on your left', hold: 'Before you start, hold the cube so the edge is at the top, facing you, and its side sticker matches the centre below it. Its top sticker should match the centre on your left. Your colours may be different from the picture.', when: 'The edge’s top sticker matches the centre on your left.', alg: LEFT, only: ['FL'] },
        { name: 'Stuck in the middle row', snag: 0, when: 'Every edge on top has {Y}, but one in the middle row is flipped or in the wrong place. Hold it at the front-right and bring it up to the top.', alg: RIGHT, rest: 'U2 ' + RIGHT, only: ['FR'], after: AGAIN },
      ],
    },
    ycross: {
      jumps: [['Dot', 0], ['L', 1], ['Line', 2]],
      steps: [
        'Look only at the four edges touching the {Y} centre, and count how many have {Y} facing up. Ignore the corners, even if they’re {Y}.',
        'If all four are {Y}, this stage is done. If not, turn the top until it looks like one of the pictures.',
        'Do the turns and look again. The dot turns into the L, the L into the line, and the line into the cross.',
      ],
      until: 'It’s the same six turns every time. From a dot you’ll do them three times, from an L twice, and from a line once.',
      list: [
        { name: 'Dot', first: DOT, hold: 'These six turns give you an L. Look at the top again, then tap L.', when: 'Only the centre is {Y}. Hold the cube any way round.', alg: LINE, rest: `U2 ${LINE} ${LINE}`, after: 'Now find the L shape' },
        { name: 'L shape', first: LSHAPE, hold: 'These six turns give you the line. Look at the top again, then tap Line.', when: 'Two {Y} edges at the back and left, like nine o’clock.', alg: LINE, rest: LINE, after: 'Now find the line' },
        { name: 'Line', first: ROW, hold: 'These six turns give you the {Y} cross, and that finishes this stage.', when: 'Two {Y} edges running left to right.', alg: LINE },
      ],
    },
    yedges: {
      jumps: [['Next to each other', 0], ['Opposite', 1]],
      steps: [
        'Turn the top a quarter at a time. Each time, count how many side stickers of the {Y} cross match the centres below them. Keep going until two or four match.',
        'If you can get all four to match, this stage is done.',
        'If not, stop when two match. The other two are swapped. Tap your swapped colours below to see how to hold your cube and which turns to do.',
      ],
      until: 'You’re done when all four side stickers match.',
      list: [
        { name: 'Two neighbours match', swapped: c => [c[2], c[4]], title: 'Which two are swapped?', first: c => `Hold the cube with {${c[2]}} facing you and {${c[1]}} on your right. That puts {${c[5]}} at the back.`, hold: 'These eight turns swap those two sides, and then all four match.', when: 'Hold the two that match at the back and the right.', alg: SUNE + ' U' },
        { name: 'Two opposite each other match', swapped: c => [c[1], c[4]], title: 'Which two are swapped?', first: c => `Hold the cube with {${c[2]}} facing you. That puts {${c[5]}} at the back.`, hold: (c, s) => { const [a, b] = left(applyAll(s, SUNE)); return `This one takes two goes. After these seven turns, turn the top until two sides match. {${a}} and {${b}} are then the two left to swap, so tap those above.`; }, when: 'Hold them at the front and back, and do the turns once.', alg: SUNE, rest: `y' ${SUNE} U y`, after: 'Turn the top until two neighbours match' },
        { name: 'All four can match', when: 'Turn the top until they do. It might take more than the one turn shown.', alg: 'U' },
      ],
    },
    yplace: {
      jumps: [['One in place', 0], ['None in place', 1]],
      steps: [
        'Don’t turn the top on its own in this stage, or the sides you’ve just matched will move.',
        'Compare each top corner’s three colours with the three sides it touches. If they’re the same colours, it’s in place, even if it’s twisted.',
        'If all four are in place, this stage is done. If not, tap what your cube shows below, to see how to hold it and which turns to do.',
        'Do the turns, then check again. It can take more than one go.',
      ],
      until: 'If it isn’t right after one go, keep the good corner at the front-right and do exactly the same again.',
      list: [
        { name: 'One corner is in place', corner: c => [c[2], c[1]], title: 'Which corner is in place?', first: c => `Hold the cube with {${c[2]}} facing you and {${c[1]}} on your right. That corner is then on top, at the front-right.`, hold: 'That corner stays put while the other three move round. The turns are the same whether it’s twisted or not. If all four aren’t in place afterwards, hold the cube the same way and do these turns again.', when: 'Hold the good corner at the front-right. The other three move round.', alg: PLACE },
        { name: 'No corner is in place', title: 'Which corner is in place?', first: 'Hold the cube any way round, with {Y} on top.', hold: 'After these eight turns, one corner is in place. Find it, then tap its colours above.', when: 'Hold the cube any way round and do the turns once. One corner will then be in place.', alg: PLACE, rest: `y ${PLACE} y'`, after: 'One corner is in place now' },
      ],
    },
    ytwist: { // this order of turns brings the corner’s yellow up on the very last one, so it never looks finished too soon
      steps: [
        'Hold the cube with {Y} on top. Keep the same side facing you until the cube is solved.',
        'Turn only the top, until a corner without {Y} on top is at the front-right.',
        'One round is D′ R′ D R. If that corner’s {Y} faces you, do 2 rounds. If it faces right, do 4.',
        'Do the same for the next corner. The lower layers look scrambled until the last one is done.',
        'When all four corners have {Y} on top, turn the top until the sides match.',
      ],
      until: 'The lower layers will look scrambled until the last corner is done. Always finish all four turns of a round.',
      list: [
        { name: 'Its {Y} faces you', when: 'Do 2 rounds.', alg: times(2), rest: `U ${times(4)} U'`, reps: 2 },
        { name: 'Its {Y} faces right', when: 'Do 4 rounds.', alg: times(4), rest: `U ${times(2)} U'`, reps: 4 },
        { name: 'It has {Y} on top, but others don’t', when: 'Turn only the top, to bring the next corner to the front-right.', alg: 'U', rest: `${times(4)} U'` },
        { name: 'All four have {Y} on top', when: 'Turn the top until the sides match.', alg: 'U' },
      ],
    },
    pairs: {
      steps: [
        'Pick a {W} corner, then find the edge with its other two colours. That’s a pair.',
        'Turn the whole cube until one of those two centres faces you and the other is on your right. The slot is where those two sides meet.',
        'Turn the top until the corner is above that slot.',
        'Open the group below that fits, find your picture and do its turns. Then do the same for the other three pairs.',
      ],
      until: 'Do this for all four pairs. If a piece is trapped in a different slot, hold that slot at the front-right, do R U R′ to lift it out, and look again.',
    },
    eo: {
      jumps: [['Dot', 0], ['L', 1], ['Line', 2]],
      steps: [
        'Look only at the four edges touching the {Y} centre, and count how many have {Y} facing up. Ignore the corners, even if they’re {Y}.',
        'If all four are {Y}, this stage is done. If not, turn the top until it looks like one of the pictures, then do its turns.',
      ],
      until: 'You’re done when there’s a {Y} cross on top.',
      list: [
        { name: 'Dot', first: DOT, hold: 'These six turns give you an L. Look at the top again, then tap L.', when: 'Only the centre is {Y}. Hold the cube any way round.', alg: LINE, rest: 'U2 ' + ELL, after: 'Now find the L shape' },
        { name: 'L shape', first: LSHAPE, hold: 'These six turns give you the {Y} cross, and that finishes this stage.', when: 'Two {Y} edges at the back and left, like nine o’clock.', alg: ELL },
        { name: 'Line', first: ROW, hold: 'These six turns give you the {Y} cross, and that finishes this stage.', when: 'Two {Y} edges running left to right.', alg: LINE },
      ],
    },
    co: {
      steps: [
        'If the whole top is {Y}, this stage is done.',
        'If not, count the corners with {Y} on top.',
        'Turn the top until yours looks like one of the pictures, then do its turns.',
      ],
      until: 'Once the picture matches, one go finishes the whole {Y} face.',
      list: root.Solver.OLL.map(([name, when, alg]) => ({ name, when, alg })),
    },
    cp: {
      steps: [
        'Look at the two top corner stickers on each side of the cube.',
        'If they match each other on every side, this stage is done.',
        'If not, hold the cube as the picture shows and do its turns.',
      ],
      until: 'Once the picture matches, one go puts all four corners in order.',
      list: [
        { name: 'One side has a matching pair', when: 'Hold the side with the matching pair on the left.', alg: "R U R' U' R' F R2 U' R' U' R U R' F'" },
        { name: 'No side has a matching pair', when: 'Hold the cube any way round.', alg: "F R U' R' U' R U R' F' R U R' U' R' F R F'" },
      ],
    },
    ep: {
      steps: [
        'Turn the top until the corners match the sides.',
        'Look for a side that’s completely finished. If there is one, hold it at the back.',
        'Find the picture that looks like yours, hold the cube the way it says, and do its turns.',
      ],
      until: 'If you can’t tell which way three edges need to go, try either. If it’s the wrong one, do it again and you’re solved.',
      list: [...root.Solver.EPLL.map(([name, when, alg]) => ({ name, when, alg })), { name: 'Only the top needs turning', when: 'Turn the top until the sides match.', alg: 'U', after: 'Solved' }],
    },
  };
  // the same instructions for the walkthrough, where the turns are shown and there are no pictures to pick from
  const WALK = {
    daisy: [2, 'Bring it up next to the {Y} centre, {W} side up. If there’s a petal in the way, turn the top first.'],
    direct: [4, 'Drop it in under its own centre. If it can’t go in yet, bring it up to the top and start it again.'],
    corners: [4, 'See which way its {W} sticker points, and do the turns for that. Then do the same for the other corners.'],
    middle: [3, 'Look at the edge’s top sticker. It matches the centre on your left or on your right, and that tells you which way to send it.'],
    ycross: [1, 'If all four are {Y}, this stage is done. If not, turn the top until the L or the line is the right way round.'],
    yedges: [2, 'If not, stop when two match. Hold them at the back and the right, then do the turns.'],
    pairs: [3, 'Do the turns that join the pair and slot it in. Then do the same for the other three pairs.'],
    eo: [1, 'If all four are {Y}, this stage is done. If not, turn the top until the L or the line is the right way round, then do its turns.'],
    co: [2, 'Turn the top until the pattern is the right way round, then do its turns.'],
    cp: [2, 'If not, hold the matching side on the left and do the turns. If no side matches, hold the cube any way round.'],
    ep: [2, 'Do the turns that move the last edges round.'],
  };
  WALK.yedges = [2, 'If not, stop when two match. The other two are swapped. Hold the cube as the picture shows, then do the turns.'];
  WALK.yplace = [2, 'If all four are in place, this stage is done. If one is, hold it at the front-right. If none are, hold the cube any way round.'];
  const RESCUE = ['Hold your cube exactly like the picture, with {Y} on top and the same colour facing you.', 'Do the turns one at a time. After each one, check your cube still matches the picture.', 'The bottom two layers come back together. Then the last few stages finish the cube.'];
  const steps = (id, walking) => id === 'rescue' ? RESCUE : STAGE[id].steps.map((t, i) => (walking && WALK[id] && WALK[id][0] === i ? WALK[id][1] : t));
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
  // what the cube looks like as a stage begins: the end of the one before, or a typical case where that shows more
  const BEFORE = { corners: 'cross', pairs: 'cross', middle: 'corners' }, TYPICAL = { cross: 1, ycross: 1, yedges: 0, yplace: 0, ytwist: 0, eo: 1, co: 0, cp: 0, ep: 0 };
  const begin = (id, cent) => (BEFORE[id] ? goal(BEFORE[id], cent) : id in TYPICAL ? start(id, list(id)[TYPICAL[id]], cent) : applyAll(C.solvedState(cent), "R U2 F' L D B2 R' F U L2 D' B R2 U'"));
  root.Cases = { PUT, TIP, OUT, left, twisted, TOPS: UC, STAGE, steps, list, goal, after, start, begin };
})(typeof globalThis !== 'undefined' ? globalThis : window);
