// All the fixed wording: colours, stages, turns. {W} and {Y} are the bottom and top colours of the cube being solved.
(function (root) {
  // colour ids follow the way the cube is held: top, right, front, bottom, left, back
  const COLOURS = [
    { name: 'yellow', hex: '#ffd500' }, { name: 'orange', hex: '#ff7a00' }, { name: 'green', hex: '#00a550' },
    { name: 'white', hex: '#ffffff' }, { name: 'red', hex: '#d3132b' }, { name: 'blue', hex: '#0a55d0' },
  ];
  const STAGES = {
    daisy: {
      name: 'Daisy', title: 'Make a daisy', goal: 'Put four {W} petals round the {Y} centre.',
      look: 'Hold {Y} on top. You only need the edges, which are the pieces with two colours. Find the four that have {W} on them and ignore everything else.',
      snags: [['A petal is already where the next one lands', 'Turn the top first to swing it clear, then bring the new one up.', /already a petal where/], ['The petal is on top but {W} faces sideways', 'It’s flipped. Drop it to the middle row and lift it back.', /^Flip a petal/], ['{W} is on the bottom row, facing outwards', 'A half turn brings it up flipped. Go through the middle row instead.', /^Bottom edge facing/]],
    },
    cross: {
      name: 'Cross', title: 'Turn the daisy into a cross', goal: 'Move each petal down so {W} makes a cross on the bottom, with the sides matching.',
      look: 'Look at the side sticker of each petal. It has to be above the centre of the same colour before you send it down.',
      snags: [['Two petals match at once', 'Send either one first. The order doesn’t matter.'], ['You sent one down without matching it', 'Turn that face twice to bring it back up, then match it first.']],
    },
    direct: {
      name: 'Cross', title: 'Build the cross directly', goal: 'Put the four {W} edges round the {W} centre on the bottom, with the sides matching.',
      look: 'Each {W} edge goes straight home, with no daisy in between. There’s one stage less, but you have to picture where {W} will land.',
      snags: [['An edge is under its own centre but flipped', 'Turn that side twice to bring it up to the top, then put it back in the right way round.', /right place but flipped/], ['An edge is on the bottom under the wrong centre', 'Turn that side twice to bring it up to the top, then take it to its own centre.', /on the bottom but in the wrong place/], ['An edge is in the middle row, but it doesn’t match the centre beside it', 'Three turns lift it to the top without moving the ones you’ve finished.', /not beside its own centre/], ['A finished edge gets moved', 'That happens part way through some steps. It’s back in place by the last turn.']],
    },
    corners: {
      name: 'Corners', title: 'Finish the {W} layer', goal: 'Put the four {W} corners in, so the whole bottom layer is done.',
      look: 'Corners have three colours. Find one with {W} in the top layer. Its other two colours tell you which two centres it lives between.',
      snags: [['{W} is facing straight up', 'It can’t go straight in, because it would land with {W} facing sideways. Four turns tip it over first, then the usual three put it in.', /^Corner with .* facing up/], ['There are no {W} corners on top, but the layer isn’t finished', 'One is stuck on the bottom, twisted or in the wrong place. Three turns lift it out to the top, and then it goes in the normal way.', /^Corner is/]],
    },
    middle: {
      name: 'Middle', title: 'Fill the middle row', goal: 'Put four edges into the middle row, so the bottom two layers are done.',
      look: 'Look for edges on top with no {Y} on them. Those belong in the middle row.',
      snags: [['Every edge on top has {Y}, but the middle isn’t finished', 'One is stuck in the middle row. The same eight turns bring it up to the top, and then it goes in the normal way.', /^Edge is/], ['An edge is in its own slot but flipped', 'You can’t flip it where it is. Do the eight turns once to take it out, and once more to put it back in the right way round.', /^Edge is home but flipped/]],
    },
    ycross: {
      name: 'Top cross', title: 'Make the {Y} cross', goal: 'Get all four top edges showing {Y}. The corners don’t matter yet.',
      look: 'Look only at the edges next to the {Y} centre. You’ll see a dot, an L, a line, or a finished cross.',
      snags: [['Only the centre is {Y}', 'That’s the dot. It takes the turns three times.', /^Dot/], ['You see one or three {Y} edges', 'First check that the bottom two layers are completely finished. If they are, an edge was put in flipped at some point, and turning can’t fix that. Enter your cube’s colours and I’ll check it.']],
    },
    yedges: {
      name: 'Top edges', title: 'Match the top edges', goal: 'Line up the side of the {Y} cross with the centres.',
      look: 'Turn the top slowly and count how many side stickers match their centres. You can always get two or four.',
      snags: [['The two that match are opposite each other', 'Do the turns once from there and you’ll get two neighbours.', /^Two opposite/], ['All four match', 'Nothing more to do in this stage.']],
    },
    rescue: {
      name: 'Way back', title: 'Get back on track', goal: 'Bring the bottom two layers back together.',
      look: 'Hold the cube exactly like the picture before you start.',
      snags: [['My cube doesn’t match the picture', 'Stop there. Tap My cube looks different, below, and I’ll work it out again from what you have.']],
    },
    yplace: {
      name: 'Top corners', title: 'Put the top corners in place', goal: 'Get each corner to its own spot. It can still be twisted.',
      look: 'For each corner, compare its three colours with the three sides it touches. Ignore which way round it is.',
      snags: [['No corner is in place', 'Do the turns once from anywhere. That puts one right.', /^No corner/], ['One corner is in place', 'Keep it at the front-right and do the turns once or twice more.', /^Keep the good corner/], ['Two corners look right and two don’t', 'Then all four are in place, and the other two are only twisted. Check they have the same three colours as the sides they touch, then go on to Finish.']],
    },
    ytwist: {
      name: 'Finish', title: 'Twist the last corners', goal: 'Turn each corner until {Y} faces up. Then you’re done.',
      look: 'Keep the same side facing you for the whole stage. Only the top layer moves between corners.',
      snags: [['The bottom of the cube looks scrambled', 'It’s meant to. It sorts itself out once the last corner is done.'], ['{Y} comes up part way through a round', 'That’s a different corner passing through. Keep counting, and always finish all four turns of the round.'], ['I’ve lost count', 'Don’t guess. Enter your cube as it is now, and I’ll show you a short way back.'], ['One single corner is left twisted at the end', 'That can’t happen by turning. The corner has been knocked round, so twist it back by hand.']],
    },
    pairs: {
      name: 'Pairs', title: 'Slot in four pairs', goal: 'Join each {W} corner to its matching edge and put both in together.',
      look: 'Find a {W} corner, then the edge that shares its other two colours. This does the work of two beginner stages at once.',
      snags: [['One of the pieces is already in the slot', 'Lift it out so it meets its partner on top.', /is already in the slot/], ['A piece is trapped in another pair’s slot', 'Take it out first, then pair it up.', /^A piece is trapped/], ['Both are in the right slot but turned wrongly', 'Take them out, split them and pair them again.', /^Pair is in its slot/]],
    },
    eo: {
      name: 'Top cross', title: 'Make the {Y} cross', goal: 'Get all four top edges showing {Y}.',
      look: 'Same as the beginner step, but the L shape has its own quicker version.',
      snags: [['Only the centre is {Y}', 'Do the line turns from anywhere, then the L turns.', /^Dot/], ['You see one or three {Y} edges', 'First check that the bottom two layers are completely finished. If they are, an edge was put in flipped at some point, and turning can’t fix that. Enter your cube’s colours and I’ll check it.']],
    },
    co: {
      name: 'Top face', title: 'Finish the {Y} face', goal: 'Turn all the corners {Y} side up at once.',
      look: 'Count the corners facing up, then look at where the other {Y} stickers point. There are seven patterns.',
      snags: [['The whole face is already {Y}', 'It happens about once in 27 goes. Skip to the next stage.']],
    },
    cp: {
      name: 'Top corners', title: 'Put the top corners in order', goal: 'Get the four corners the right way round relative to each other.',
      look: 'Check each side for two corner stickers of the same colour.',
      snags: [['Every side has a matching pair', 'The corners are already in order.'], ['No side has a matching pair', 'Two diagonal corners need to swap. That has its own longer set of turns.', /^No side/]],
    },
    ep: {
      name: 'Finish', title: 'Put the last edges in order', goal: 'Move the last edges round, and the cube is solved.',
      look: 'Look for a side that’s completely finished. If there is one, three edges need to move round. If there isn’t, two pairs swap.',
      snags: [['Only the top needs turning', 'You’ve been lucky. Turn it until the sides match.'], ['Only two edges look swapped', 'That can’t happen by turning. The cube was put together wrongly at some point.']],
    },
  };
  // captions for the two pictures at the start of each stage: what you have, and what you're aiming for
  const PICTURES = {
    rescue: ['The bottom two layers have come apart', 'The bottom two layers are back together'],
    daisy: ['A scrambled cube', 'Four {W} petals round the {Y} centre'],
    cross: ['Your daisy, with the {W} petals on top', 'Seen from underneath: a {W} cross, and all the sides match'],
    direct: ['A scrambled cube', 'Seen from underneath: a {W} cross, and all the sides match'],
    corners: ['The {W} cross, seen from underneath', 'The whole {W} side done, seen from underneath'],
    middle: ['{Y} on top again, with the {W} layer done underneath', 'The bottom two layers are done'],
    ycross: ['Two layers done, and no {Y} cross yet', 'A {Y} cross on top'],
    yedges: ['A {Y} cross, but its sides don’t all match', 'All four sides of the cross match'],
    yplace: ['Some top corners are in the wrong place', 'Every corner is in its own place, even if it’s twisted'],
    ytwist: ['Corners in place, but some are twisted', 'Solved'],
    pairs: ['The {W} cross, seen from underneath', 'The bottom two layers done, seen from underneath'],
    eo: ['Two layers done, and no {Y} cross yet', 'A {Y} cross on top'],
    co: ['A {Y} cross, but the corners aren’t all {Y}', 'The whole top is {Y}'],
    cp: ['The top is {Y}, but the corners are out of order', 'The corners all match the sides'],
    ep: ['Only some top edges are left', 'Solved'],
  };
  const TURN = {
    U: 'Top layer. The front edge goes left.', "U'": 'Top layer. The front edge goes right.', U2: 'Top layer, half way round.',
    R: 'Right side, up and away from you.', "R'": 'Right side, down towards you.', R2: 'Right side, half way round.',
    L: 'Left side, down towards you.', "L'": 'Left side, up and away from you.', L2: 'Left side, half way round.',
    F: 'Front, clockwise.', "F'": 'Front, anticlockwise.', F2: 'Front, half way round.',
    D: 'Bottom layer. The front edge goes right.', "D'": 'Bottom layer. The front edge goes left.', D2: 'Bottom layer, half way round.',
    B: 'Back. Its top edge goes left.', "B'": 'Back. Its top edge goes right.', B2: 'Back, half way round.',
    M: 'Middle slice, down towards you.', "M'": 'Middle slice, up and away from you.', M2: 'Middle slice, half way round.',
    y: 'Turn the whole cube so {F} faces you.', "y'": 'Turn the whole cube so {F} faces you.', y2: 'Turn the whole cube right round so {F} faces you.',
  };
  const ROUTES = {
    daisy: { name: 'Daisy', short: 'The beginner way. Least to remember.', stages: ['daisy', 'cross', 'corners', 'middle', 'ycross', 'yedges', 'yplace', 'ytwist'], text: 'The one you may already know. Make a daisy, then a cross, then work up a layer at a time. Only a few sets of turns to remember.' },
    direct: { name: 'Straight to the cross', short: 'The beginner way without the daisy.', stages: ['direct', 'corners', 'middle', 'ycross', 'yedges', 'yplace', 'ytwist'], text: 'The same method without the daisy. One stage less and about as many turns, but you need to picture where each {W} edge will land.' },
    pairs: { name: 'Pairs', short: 'Faster, with more patterns to learn.', stages: ['direct', 'pairs', 'eo', 'co', 'cp', 'ep'], text: 'The next step up, and the start of how fast solvers do it. Corners and edges go in together, and there are more patterns to learn.' },
  };
  root.Words = { COLOURS, STAGES, PICTURES, TURN, ROUTES };
})(window);
