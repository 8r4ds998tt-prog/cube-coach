{
  const { COLOURS, STAGES, TURN, ROUTES } = Words, C = Cube, $ = id => document.getElementById(id);
  const KEY = 'cube-coach-1', FACE_ORDER = [2, 1, 5, 4, 0, 3]; // front, right, back, left, top, bottom
  const store = { get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private browsing: just don't remember */ } } };

  // ---------- state ----------
  const blank = (cent = [0, 1, 2, 3, 4, 5]) => C.STICKERS.map(s => (s.i === 4 ? cent[s.f] : null));
  const S = Object.assign({
    view: 'home', cube: blank(), face: 0, cell: 0, unlocked: false, scramble: null,
    route: 'daisy', oneTrick: false, start: null, pos: 0,
    speed: 'normal', stops: 'stage', spot: true, letters: false,
  }, valid(store.get()));
  function valid(v) { return v && Array.isArray(v.cube) && v.cube.length === 54 ? v : {}; }
  const save = () => store.set(S);
  let sol = null, ticks = [], problems = null, playing = false, runId = 0, back = false;

  // ---------- words ----------
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const chip = (n, up) => `<b class="c" style="--k:${COLOURS[n].hex}">${up ? cap(COLOURS[n].name) : COLOURS[n].name}</b>`;
  const cent = f => (S.start || S.cube)[f * 9 + 4];
  const rich = (s, extra = {}) => s.replace(/\{W\}/g, `{${cent(3)}}`).replace(/\{Y\}/g, `{${cent(0)}}`).replace(/\{F\}/g, `{${extra.F}}`)
    .replace(/(^|[.!?] )?\{(\d)\}/g, (_, a, n) => (a || '') + chip(+n, a !== undefined));
  const nameOf = n => COLOURS[n].name;
  const glyph = m => m.replace("'", '′');
  const SPIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20.5 2.5v5h-5"/></svg>';
  const moveLabel = m => (m[0] === 'y' ? SPIN : glyph(m));
  const ink = n => ([0, 1, 3].includes(n) ? '#16131c' : '#fff');

  const view = new CubeView($('cube'), COLOURS, { drag: true });
  view.onorbit = () => { back = false; $('behind').textContent = 'Reset view'; };

  // ---------- timeline ----------
  // one tick per thing the person does: read a stage card, or make a turn. S.pos is the next tick to do.
  function build() {
    sol = Solver.solve(S.start, S.route, { oneTrick: S.oneTrick }); ticks = [];
    let st = S.start; const real = sol.stages;
    real.forEach((g, si) => {
      ticks.push({ kind: 'intro', si, st, empty: !g.steps.length });
      g.steps.forEach((x, xi) => x.moves.forEach((m, mi) => { ticks.push({ kind: 'move', si, xi, mi, step: x, m: m.m, st }); st = C.apply(st, m.m); }));
    });
    ticks.push({ kind: 'end', si: real.length - 1, st });
    S.pos = Math.min(S.pos, ticks.length - 1);
  }
  const tick = () => ticks[S.pos];
  const stepStart = i => { while (i > 0 && ticks[i].kind === 'move' && ticks[i].mi > 0) i--; return i; };
  const frontYaw = x => { const l = x.moves.some(m => m.m[0] === 'L'), r = x.moves.some(m => m.m[0] === 'R'); return l && !r ? -CubeView.REST.yaw : CubeView.REST.yaw; };
  const SPEED = { slow: [1000, 800], normal: [600, 420], fast: [260, 90] };
  const wait = ms => new Promise(r => setTimeout(r, ms));

  let lastStep = null;
  function show() {
    const t = tick(); view.stop(); view.state = t.st;
    view.focus = S.spot && t.kind === 'move' ? t.step.focus : null;
    view.arrow = t.kind === 'move' ? t.m : null; view.marks = []; view.letters = S.letters; view.label = 'Front';
    const id = t.kind === 'move' ? t.step : t;
    if (id !== lastStep) { lastStep = id; resetLook(t); $('body').scrollTop = 0; }
    view.draw(); drawPanel(); save();
  }
  function resetLook(t = tick()) { back = false; view.moved = false; $('behind').textContent = 'See the back'; view.look(t.kind === 'move' ? frontYaw(t.step) : CubeView.REST.yaw); }

  async function forward() {
    const t = tick(); if (t.kind === 'end') return false;
    if (view.turn) { S.pos++; show(); return true; } // tapped again mid-turn: finish it at once
    if (t.kind === 'move') {
      const ms = SPEED[S.speed][0] * (t.m[1] === '2' ? 1.5 : 1) * (CubeView.calm.matches ? 0.5 : 1);
      if (!(await view.play(t.m, ms))) return false;
    }
    S.pos++; show(); return true;
  }
  async function backward() {
    pause();
    if (view.turn) return show();
    if (!S.pos) return;
    const p = ticks[S.pos - 1];
    if (p.kind === 'move') { view.arrow = null; if (!(await view.play(C.invert(p.m), SPEED[S.speed][0] * 0.7))) return; }
    S.pos--; show();
  }
  function jump(i) { pause(); S.pos = Math.max(0, Math.min(ticks.length - 1, i)); show(); }
  const nextStep = () => { let i = S.pos + 1; while (i < ticks.length - 1 && ticks[i].kind === 'move' && ticks[i].mi) i++; jump(i); };
  const prevStep = () => { const s = stepStart(S.pos); jump(s < S.pos ? s : stepStart(Math.max(0, s - 1))); };
  function pause() { runId++; playing = false; document.body.classList.remove('playing'); $('play').setAttribute('aria-label', 'Play'); }
  async function play() {
    if (playing) return pause();
    if (tick().kind === 'end') S.pos = 0;
    playing = true; const me = ++runId; document.body.classList.add('playing'); $('play').setAttribute('aria-label', 'Pause'); awake();
    let first = true;
    while (me === runId && tick().kind !== 'end') {
      const t = tick();
      if (!first) {
        if (t.kind === 'intro' && !t.empty && S.stops !== 'never') break;
        if (t.kind === 'move' && t.mi === 0 && S.stops === 'step') break;
        await wait(t.kind === 'intro' ? 1600 : SPEED[S.speed][1] * (t.mi === 0 ? 2.5 : 1)); if (me !== runId) return;
      }
      first = false;
      if (!(await forward())) { if (me === runId) pause(); return; }
    }
    if (me === runId) pause();
  }
  let lock = null;
  async function awake() { try { if (!lock || lock.released) lock = await navigator.wakeLock.request('screen'); } catch { /* not supported here */ } }
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else if (S.view === 'play') awake(); });

  // ---------- player panel ----------
  function goalState(id) {
    const cube = C.solvedState([0, 1, 2, 3, 4, 5].map(cent)), g = blank([0, 1, 2, 3, 4, 5].map(cent));
    const put = names => names.forEach(n => C.slot[n].forEach(i => { g[i] = cube[i]; }));
    const topOnly = names => names.forEach(n => { g[C.slot[n][0]] = cube[4]; });
    const DE = ['DF', 'DR', 'DB', 'DL'], DC = ['DFR', 'DFL', 'DBL', 'DBR'], ME = ['FR', 'FL', 'BR', 'BL'], UE = ['UF', 'UR', 'UB', 'UL'], UC = ['UFR', 'UFL', 'UBL', 'UBR'];
    if (id === 'daisy') { UE.forEach(n => { g[C.slot[n][0]] = cent(3); }); return g; }
    put(DE); if (id === 'cross' || id === 'direct') return g;
    put(DC); if (id === 'corners') return g;
    put(ME); if (id === 'middle' || id === 'pairs') return g;
    if (id === 'ycross' || id === 'eo') { topOnly(UE); return g; }
    if (id === 'co') { topOnly([...UE, ...UC]); return g; }
    if (id === 'cp') { topOnly(UE); put(UC); return g; }
    put(UE); if (id === 'yedges') return g;
    put(UC); if (id === 'yplace') { const [u, f, r] = C.slot.UFR;[g[u], g[f], g[r]] = [g[f], g[r], g[u]]; }
    return g;
  }
  const snags = (id, open) => `<details${open ? ' open' : ''}><summary>If something looks odd</summary><dl>${STAGES[id].snags.map(([a, b]) => `<div><dt>${rich(a)}</dt><dd>${rich(b)}</dd></div>`).join('')}</dl></details>`;
  let goalView = null;
  function drawPanel() {
    const t = tick(), g = sol.stages[t.si], W = STAGES[g.id], n = sol.stages.length;
    // stage rail
    $('rail').innerHTML = sol.stages.map((s, i) => {
      const from = ticks.findIndex(x => x.si === i), len = ticks.filter(x => x.si === i && x.kind !== 'end').length;
      const w = Math.max(0, Math.min(1, (S.pos - from) / len)) * 100;
      return `<button data-stage="${i}" class="${i === t.si ? 'on' : ''}" aria-label="Go to stage ${i + 1}, ${STAGES[s.id].name}"${i === t.si ? ' aria-current="step"' : ''}><i style="--w:${w}%"></i></button>`;
    }).join('');
    $('scrub').max = ticks.length - 1; $('scrub').value = S.pos; $('scrub').style.setProperty('--p', S.pos / (ticks.length - 1) * 100 + '%');
    $('scrub').setAttribute('aria-valuetext', `Stage ${t.si + 1}, ${W.name}`);
    $('prev').disabled = $('pstep').disabled = !S.pos; $('nstep').disabled = $('next').disabled = t.kind === 'end';
    $('next').textContent = t.kind === 'move' ? 'Next turn' : t.kind === 'end' ? 'Solved' : t.empty ? 'Skip ahead' : 'Start stage';

    if (t.kind === 'move') {
      const x = t.step, F = C.apply(t.st, t.m)[22];
      $('now').innerHTML = `${t.m[0] === 'y' ? SPIN : `<b>${glyph(t.m)}</b>`}<span>${rich(TURN[t.m], { F })}</span>`;
      const base = S.pos - t.mi, btn = i => `<button data-go="${base + i}" class="${i < t.mi ? 'was' : i === t.mi ? 'is' : ''}" aria-label="${x.moves[i].m[0] === 'y' ? 'Turn the whole cube' : x.moves[i].m}"${i === t.mi ? ' aria-current="step"' : ''}>${moveLabel(x.moves[i].m)}</button>`;
      const groups = []; x.moves.forEach((m, i) => { const last = groups[groups.length - 1], size = x.reps ? 4 : 99; if (last && last.kind === m.kind && last.ids.length < size) last.ids.push(i); else groups.push({ kind: m.kind, ids: [i] }); });
      $('body').innerHTML = `<p class="kick"><span>Stage ${t.si + 1} of ${n}: ${rich(W.name)}</span>${x.pieces ? `<span>${cap(x.pieces)}</span>` : ''}${x.special ? '<span class="tag">Special case</span>' : ''}</p>
        <h2>${rich(x.title)}</h2>
        <div class="seq">${groups.map(q => `<span class="${q.kind === 'setup' ? 'set' : ''}">${q.ids.map(btn).join('')}</span>`).join('')}</div>
        <p>${rich(x.text)}</p>${x.note ? `<p class="note">${rich(x.note)}</p>` : ''}
        ${snags(g.id)}<div class="row"><button data-act="lost">My cube looks different</button></div>`;
    } else if (t.kind === 'intro') {
      $('now').innerHTML = `<span>${t.empty ? 'Already done' : rich(W.goal)}</span>`;
      const count = g.steps.length, turns = g.steps.flatMap(x => x.moves).filter(m => m.m[0] !== 'y').length;
      $('body').innerHTML = `<p class="kick"><span>Stage ${t.si + 1} of ${n}</span><span>${t.empty ? 'Nothing to do' : `${count} step${count > 1 ? 's' : ''}, ${turns} turn${turns === 1 ? '' : 's'}`}</span></p>
        <div class="intro"><div><h2>${rich(W.title)}</h2><p>${t.empty ? 'Your cube already has this part finished, so you can go straight to the next stage.' : rich(W.look)}</p></div><canvas id="goal" role="img" aria-label="What the cube looks like at the end of this stage"></canvas></div>
        ${snags(g.id, true)}<div class="row"><button data-act="steps">See every step</button><button data-act="lost">My cube looks different</button></div>`;
      if (goalView) goalView.ro.disconnect();
      const under = ['cross', 'direct', 'corners'].includes(g.id);
      goalView = new CubeView($('goal'), COLOURS, { state: goalState(g.id), pitch: under ? -0.55 : 0.6, scale: 1.12, shadow: false });
      goalView.draw();
    } else {
      $('now').innerHTML = '<span>All six sides done</span>';
      $('body').innerHTML = `<h2>Solved</h2><p>That took ${sol.turns} turns by the ${ROUTES[sol.route].name.toLowerCase()} route. ${sol.route === 'pairs' ? 'Do the same patterns often enough and you’ll stop needing the prompts.' : 'Scramble it and go again. Try to predict each step before you tap.'}</p>
        <div class="stack"><button data-act="new" class="go">Enter another cube</button><button data-act="practise">Practise on a scramble</button><button data-act="restart">Replay this solve</button></div>
        <div class="row"><button data-act="lost">My cube isn’t solved</button></div>`;
    }
  }

  // ---------- sheets ----------
  const sheet = $('sheet');
  function openSheet(html) { pause(); $('sheetBody').innerHTML = html; if (!sheet.open) sheet.showModal(); const h = sheet.querySelector('.here'); if (h) h.scrollIntoView({ block: 'center' }); else sheet.scrollTop = 0; }
  sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });
  const head = t => `<div class="head"><h2>${t}</h2><button data-act="close">Close</button></div>`;
  function stepsSheet() {
    let html = head('Every step') + '<div class="steps">'; const here = stepStart(S.pos);
    ticks.forEach((t, i) => {
      if (t.kind === 'intro') html += `<h3>${t.si + 1}. ${rich(STAGES[sol.stages[t.si].id].title)}</h3><button data-go="${i}" class="${i === here ? 'here' : ''}"><span>${t.empty ? 'Already done' : 'What to look for'}</span></button>`;
      else if (t.kind === 'move' && t.mi === 0) html += `<button data-go="${i}" class="${i === here ? 'here' : ''}"><span>${rich(t.step.title)}</span><small>${t.step.moves.length} ${t.step.moves.length === 1 ? 'move' : 'moves'}</small></button>`;
    });
    openSheet(html + '</div>');
  }
  const seg = (k, opts) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button data-set="${k}" data-v="${v}" aria-pressed="${S[k] === v}">${l}</button>`).join('')}</div>`;
  const toggle = (k, l) => `<label class="check"><input type="checkbox" id="t-${k}" data-toggle="${k}"${S[k] ? ' checked' : ''}><span>${l}</span></label>`;
  function optionsSheet() {
    openSheet(`${head('Options')}<div class="stack"><button data-act="steps">See every step</button><button data-act="lost">My cube looks different</button><button data-act="routes">Change route</button></div>
      <h3>Turning speed</h3>${seg('speed', [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']])}
      <h3>When playing, stop at</h3>${seg('stops', [['step', 'Each step'], ['stage', 'Each stage'], ['never', 'The end']])}
      ${toggle('spot', 'Dim the pieces that don’t matter yet')}${toggle('letters', 'Show colour letters on stickers')}
      <h3>What the letters mean</h3><div class="moves">${['R', "R'", 'L', "L'", 'U', "U'", 'F', "F'", 'D', "D'", 'M', 'R2'].map(m => `<b>${glyph(m)}</b><span>${TURN[m]}</span>`).join('')}<b>${SPIN.replace('<svg', '<svg width="20" height="20"')}</b><span>Turn the whole cube in your hands. No layers move.</span></div>`);
  }
  function lostSheet() {
    const p = ticks[S.pos - 1], m = p && p.kind === 'move' ? p.m : null;
    const slip = m && m[0] !== 'y' && m[1] !== '2' ? `<h3>Turned the last one the wrong way?</h3><p>The last turn was <b>${glyph(m)}</b>. If you did <b>${glyph(C.invert(m))}</b> by mistake, do <b>${glyph(m)}</b> twice now and you’re back on track.</p>` : '';
    openSheet(`${head('My cube looks different')}
      <h3>Check how you’re holding it</h3><p>${rich('{Y} centre on top, ')}${chip(tick().st[22])} centre facing you. If the picture has been turned round, tap Reset view.</p>${slip}
      <h3>Lost track?</h3><p>Enter the cube as it is now, and I’ll work out the rest from there. Nothing you’ve finished is wasted.</p>
      <div class="stack"><button data-act="rescan" class="go">Edit from what I expected</button><button data-act="new">Enter all the colours again</button></div>`);
  }

  // ---------- entering the cube ----------
  const SIDE = ['top', 'right', 'front', 'bottom', 'left', 'back'];
  const AROUND = [[5, 1, 2, 4], [0, 5, 3, 2], [0, 1, 3, 4], [2, 1, 5, 4], [0, 2, 3, 5], [0, 4, 3, 1]]; // neighbours: above, right, below, left
  const LOOK = [[0, 1.25], [-Math.PI / 2, 0.3], [0, 0.3], [0, -1.25], [Math.PI / 2, 0.3], [Math.PI, 0.3]];
  const filled = () => S.cube.filter(x => x != null).length;
  function holdText(f) {
    const c = k => chip(cent(k)), C1 = k => chip(cent(k), true);
    if (f === 0) return `Tip the cube forward so ${c(0)} faces you, with ${c(2)} underneath.`;
    if (f === 3) return `Tip the cube back so ${c(3)} faces you, with ${c(2)} above it.`;
    return `Hold ${c(0)} on top and turn the cube so the ${c(f)} centre faces you.`;
  }
  function edit(face = S.face) {
    pause(); S.start = null; S.view = 'edit'; S.face = face; document.body.dataset.view = 'edit'; drawEdit(); lookAt(); save();
  }
  function lookAt(ms) { const [y, p] = LOOK[FACE_ORDER[S.face]]; view.look(y + (p === 0.3 ? -0.35 : -0.2), p, ms); }
  function drawEdit() {
    const f = FACE_ORDER[S.face], bad = problems ? problems.problems.flatMap(p => p.stickers) : [];
    Object.assign(view, { state: S.cube, focus: null, arrow: null, label: '', letters: S.letters, marks: bad.length && bad.length < 9 ? bad : [f * 9 + S.cell] }); view.stop(); view.draw();
    $('back').textContent = 'Start'; $('now').innerHTML = '';
    const counts = COLOURS.map((_, i) => S.cube.filter(x => x === i).length), left = 54 - filled();
    const cell = i => { const c = S.cube[f * 9 + i], fixed = i === 4 && !S.unlocked; return `<button data-cell="${i}" class="${i === S.cell ? 'sel ' : ''}${bad.includes(f * 9 + i) ? 'bad' : ''}" style="${c == null ? '' : `--k:${COLOURS[c].hex};`}--t:${c == null ? '#fff' : ink(c)}" ${fixed ? 'disabled style="opacity:1"' : ''} aria-label="Row ${Math.floor(i / 3) + 1}, column ${i % 3 + 1}, ${c == null ? 'blank' : nameOf(c)}">${S.letters && c != null ? nameOf(c)[0].toUpperCase() : ''}</button>`.replace(/style="([^"]*)" disabled style="opacity:1"/, 'style="$1;opacity:1" disabled'); };
    const mini = (F, k) => `<button data-face="${k}" class="${k === S.face ? 'on' : ''}" aria-label="${cap(SIDE[F])} side"${k === S.face ? ' aria-current="true"' : ''}><span class="mini">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => { const c = S.cube[F * 9 + i]; return `<i class="${bad.includes(F * 9 + i) ? 'bad' : ''}" style="${c == null ? '' : `--k:${COLOURS[c].hex}`}"></i>`; }).join('')}</span></button>`;
    $('body').innerHTML = `${problems ? problemHtml() : ''}
      <p>${holdText(f)} Match the coloured bars to the sides around it.</p>
      <div class="paint"><div class="face">${AROUND[f].map(k => `<u style="--k:${COLOURS[cent(k)].hex}"></u>`).join('')}<div class="grid">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(cell).join('')}</div></div>
      <div class="pal">${[3, 0, 4, 1, 5, 2].map(i => `<button data-paint="${i}" style="--k:${COLOURS[i].hex};--t:${ink(i)}">${cap(nameOf(i))}<small>${counts[i]} of 9</small></button>`).join('')}</div></div>
      <div class="faces">${FACE_ORDER.map(mini).join('')}</div>
      <div class="row">${S.face < 5 ? '<button data-act="nextface">Next side</button>' : ''}<button data-act="check" class="${left ? '' : 'go'}"${left ? ' disabled' : ''}>${left ? `${left} stickers to go` : 'Solve this cube'}</button></div>
      <details${S.unlocked ? ' open' : ''}><summary>Other ways to fill it in</summary><div class="stack">${toggle('unlocked', 'My cube’s centres are arranged differently')}${S.unlocked ? '<p class="soft">Tap a centre, then its real colour. The two centres swap.</p>' : ''}
      ${toggle('letters', 'Show colour letters on stickers')}<button data-act="blankface">Clear this side</button><button data-act="new">Clear the whole cube</button></div></details>`;
  }
  function problemHtml() {
    const fx = problems.fixable;
    return problems.problems.map((p, i) => `<div class="problem"><h3>${p.title}</h3><p>${p.text}</p>${p.stickers.length ? `<button data-show="${i}">Show me</button>` : ''}</div>`).join('')
      + (fx ? `<div class="problem"><h3>If your cube really does look like this</h3><p>Check the colours first, because that’s the usual cause. If they’re all right, the cube needs a one-off fix by hand:</p><ol>${fx.steps.map(s => `<li>${s.text}</li>`).join('')}</ol><p>Hold ${chip(cent(0))} on top with ${chip(cent(2))} facing you while you do it.</p><button data-act="fixed">I’ve done that, carry on</button></div>` : '');
  }
  function paint(c) {
    const i = FACE_ORDER[S.face] * 9 + S.cell;
    if (S.cell === 4) {
      if (!S.unlocked) { S.cell = 5; return drawEdit(); }
      const j = [4, 13, 22, 31, 40, 49].find(k => S.cube[k] === c), old = S.cube[i]; S.cube[i] = c; S.cube[j] = old;
    } else {
      S.cube[i] = c; S.cell = Math.min(8, S.cell + (S.cell === 3 ? 2 : 1));
    }
    problems = null; const y = $('body').scrollTop; drawEdit(); $('body').scrollTop = y; save();
  }
  function setFace(k, cell) { S.face = k; const f = FACE_ORDER[k]; const gap = [0, 1, 2, 3, 5, 6, 7, 8].find(i => S.cube[f * 9 + i] == null); S.cell = cell ?? gap ?? 0; drawEdit(); lookAt(); save(); }
  function checkCube() {
    const r = C.check(S.cube, nameOf);
    if (r.ok) { problems = null; S.scramble = null; return routes(S.cube); }
    problems = r; drawEdit(); $('body').scrollTop = 0;
    if (r.fixable) { view.marks = r.fixable.steps.flatMap(s => s.stickers); view.label = 'Front'; view.look(CubeView.REST.yaw); }
  }

  // ---------- choosing a route ----------
  let options = {};
  function routes(state) {
    pause(); S.start = state.slice(); S.pos = 0; S.view = 'route'; document.body.dataset.view = 'route'; drawRoutes(); save();
  }
  function drawRoutes() {
    Object.assign(view, { state: S.start, focus: null, arrow: null, marks: [], label: 'Front', letters: S.letters }); view.stop(); view.look(CubeView.REST.yaw);
    $('back').textContent = 'Edit'; $('now').innerHTML = '';
    if (C.isSolved(S.start)) { $('body').innerHTML = '<h2>This cube is already solved</h2><p>Give it a scramble and come back, or practise on one of ours.</p><div class="stack"><button data-act="practise" class="go">Practise on a scramble</button><button data-act="new">Enter another cube</button></div>'; return; }
    options = Object.fromEntries(Object.keys(ROUTES).map(k => [k, Solver.solve(S.start, k, { oneTrick: S.oneTrick }).turns])); const max = Math.max(...Object.values(options));
    $('body').innerHTML = `${S.scramble ? `<h3>Scramble a solved cube to match</h3><p>Hold ${chip(cent(0))} on top and ${chip(cent(2))} facing you, then do these turns. Or just watch.</p><p class="scr">${S.scramble.map(glyph).join(' ')}</p>` : ''}
      <h2>How do you want to solve it?</h2><div class="stack" role="radiogroup" aria-label="Route">${Object.entries(ROUTES).map(([k, r]) => `<button class="route" role="radio" data-route="${k}" aria-checked="${S.route === k}"><strong><span>${r.name}</span><span>${options[k]} turns</span></strong><i style="--w:${options[k] / max * 100}%"></i><span>${rich(r.text)}</span></button>`).join('')}</div>
      ${S.route === 'pairs' ? '' : toggle('oneTrick', 'Repeat one set of turns for the first corners. More turns, less to remember.')}
      <div class="stack"><button data-act="start" class="go">Start solving</button></div>`;
  }
  function startPlay(keep) {
    if (!keep) S.pos = 0;
    S.view = 'play'; document.body.dataset.view = 'play'; $('back').textContent = 'My cube'; lastStep = null; build(); show(); awake();
  }
  function practise() { const r = C.randomState([0, 1, 2, 3, 4, 5]); S.cube = r.state; S.scramble = r.scramble; problems = null; routes(r.state); }

  // ---------- home ----------
  let demo = 0;
  function homeView(saved) {
    pause(); S.view = 'home'; document.body.dataset.view = 'home'; const me = ++demo;
    const canResume = saved && saved.start && saved.view === 'play', part = saved && saved.cube.filter(x => x != null).length;
    $('body').innerHTML = `<h1>Cube Coach</h1><p>Show me your scrambled cube and I’ll walk you through solving it, one turn at a time.</p>
      <div class="stack">${canResume ? '<button data-act="resume" class="go">Carry on where I left off</button>' : ''}<button data-act="${part > 6 && !canResume ? 'continue' : 'new'}" class="${canResume ? '' : 'go'}">${part > 6 && !canResume ? 'Finish entering my cube' : 'Enter my cube'}</button><button data-act="practise">Practise on a scramble</button></div>`;
    Object.assign(view, { state: C.solvedState(), focus: null, arrow: null, marks: [], label: '', letters: false }); view.look(CubeView.REST.yaw, CubeView.REST.pitch, 0); view.draw();
    if (CubeView.calm.matches) { view.state = C.applyAll(C.solvedState(), "R U F' L"); view.draw(); return; }
    (async () => { const seq = "R U R' U' F' L F R2 U".split(' '), all = [...seq, ...C.invertAll(seq)]; for (let i = 0; me === demo && S.view === 'home'; i++) { await wait(260); if (me !== demo || S.view !== 'home') return; if (!(await view.play(all[i % all.length], 620))) return; } })();
  }

  // ---------- events ----------
  const ACT = {
    close: () => sheet.close(),
    new: () => { S.cube = blank(S.unlocked ? [0, 1, 2, 3, 4, 5].map(f => (S.start || S.cube)[f * 9 + 4]) : undefined); S.cell = 0; problems = null; S.scramble = null; edit(0); },
    continue: () => edit(S.face), practise, start: () => startPlay(), resume: () => startPlay(true), restart: () => jump(0),
    check: checkCube, nextface: () => setFace(S.face + 1),
    blankface: () => { const f = FACE_ORDER[S.face]; for (let i = 0; i < 9; i++) if (i !== 4) S.cube[f * 9 + i] = null; problems = null; setFace(S.face); },
    fixed: () => { S.cube = problems.fixable.state.slice(); problems = null; S.scramble = null; routes(S.cube); },
    steps: stepsSheet, lost: lostSheet, routes: () => routes(S.start),
    rescan: () => {
      // offer the expected position, held the way the entry screen asks for it
      const front = S.start[22]; let st = tick().st;
      let spin = ['', 'y', "y'", 'y2'].find(s => { const x = C.applyAll(st, s); return x[22] === front && x[4] === S.start[4]; });
      if (spin === undefined) { st = ticks[stepStart(S.pos)].st; spin = ['', 'y', "y'", 'y2'].find(s => C.applyAll(st, s)[22] === front); }
      S.cube = C.applyAll(st, spin || ''); S.scramble = null; problems = null; S.cell = 0; edit(0);
    },
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.act) { if (d.act !== 'close' && sheet.open && !['steps', 'lost'].includes(d.act)) sheet.close(); ACT[d.act](); }
    else if (d.go !== undefined) { if (sheet.open) sheet.close(); jump(+d.go); }
    else if (d.stage !== undefined) jump(ticks.findIndex(t => t.si === +d.stage));
    else if (d.cell !== undefined) { S.cell = +d.cell; drawEdit(); }
    else if (d.face !== undefined) setFace(+d.face);
    else if (d.paint !== undefined) paint(+d.paint);
    else if (d.show !== undefined) { const i = problems.problems[d.show].stickers[0]; setFace(FACE_ORDER.indexOf(Math.floor(i / 9)), i % 9); document.querySelector('.paint').scrollIntoView({ block: 'center' }); }
    else if (d.route) { S.route = d.route; const y = $('body').scrollTop; drawRoutes(); $('body').scrollTop = y; save(); }
    else if (d.set) { S[d.set] = d.v; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); save(); }
  });
  document.addEventListener('change', e => {
    const k = e.target.dataset.toggle; if (!k) return; S[k] = e.target.checked; save();
    if (S.view === 'edit') { if (k === 'unlocked' && !S.unlocked && S.cell === 4) S.cell = 0; drawEdit(); } else if (S.view === 'route') { const y = $('body').scrollTop; drawRoutes(); $('body').scrollTop = y; } else if (S.view === 'play') show();
  });
  $('next').onclick = () => { pause(); forward(); };
  $('prev').onclick = backward; $('nstep').onclick = nextStep; $('pstep').onclick = prevStep; $('play').onclick = play; $('menu').onclick = optionsSheet;
  $('scrub').oninput = e => jump(+e.target.value);
  $('behind').onclick = () => { if (back || view.moved) resetLook(); else { back = true; $('behind').textContent = 'Reset view'; view.look(CubeView.REST.yaw + Math.PI); } };
  $('back').onclick = () => { if (S.view === 'play') routes(S.start); else if (S.view === 'route') { edit(0); } else homeView(S); };
  document.addEventListener('keydown', e => {
    if (S.view !== 'play' || sheet.open || e.target.matches('input')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); $('next').click(); } else if (e.key === 'ArrowLeft') { e.preventDefault(); backward(); } else if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); play(); }
  });

  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => view.draw());
  new MutationObserver(() => view.draw()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  homeView({ ...S, cube: S.cube.slice() });
  if ('serviceWorker' in navigator && location.protocol === 'https:' && window.top === window) navigator.serviceWorker.register('sw.js').catch(() => {});
}
