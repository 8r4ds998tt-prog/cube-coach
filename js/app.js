{
  const { COLOURS, STAGES, PICTURES, TURN, ROUTES } = Words, C = Cube, $ = id => document.getElementById(id), q = s => document.querySelector(s);
  const VERSION = 17; // the same number as in sw.js
  const KEY = 'cube-coach-1', FACE_ORDER = [2, 1, 5, 4, 0, 3]; // front, right, back, left, top, bottom
  const store = { get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private browsing: just don't remember */ } } };

  // ---------- state ----------
  const blank = (cent = [0, 1, 2, 3, 4, 5]) => C.STICKERS.map(s => (s.i === 4 ? cent[s.f] : null));
  const S = Object.assign({
    view: 'home', cube: blank(), auto: [], face: 0, cell: 0, unlocked: false, scramble: null,
    route: 'daisy', oneTrick: false, start: null, pos: 0, learnAt: null,
    speed: 'normal', stops: 'stage', spot: true, letters: false, voice: true, v: 2,
  }, valid(store.get()));
  // places in a solve are counted differently since version 2, so an older one starts again from its first step
  function valid(v) { return v && Array.isArray(v.cube) && v.cube.length === 54 ? (v.v === 2 ? v : { ...v, pos: 0, v: 2 }) : {}; }
  // The follow-along guide and its example solves borrow the player, so while one is open the person's own solve is kept aside in learn.keep.
  let learn = null, resumeView = S.view;
  const save = () => store.set({ ...S, view: S.view === 'home' ? resumeView : S.view, ...(learn ? learn.keep : {}) });
  let sol = null, ticks = [], problems = null, playing = false, runId = 0, back = false;

  // ---------- words ----------
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const chip = (n, up) => `<b class="c" style="--k:${COLOURS[n].hex}">${up ? cap(COLOURS[n].name) : COLOURS[n].name}</b>`;
  const cent = f => (S.start || S.cube)[f * 9 + 4];
  const rich = (s, extra = {}) => s.replace(/\{W\}/g, `{${cent(3)}}`).replace(/\{Y\}/g, `{${cent(0)}}`).replace(/\{F\}/g, `{${extra.F}}`)
    .replace(/\{(\d)\}/g, (_, n, i, all) => chip(+n, !i || /[.!?] $/.test(all.slice(0, i))));
  const nameOf = n => COLOURS[n].name;
  const glyph = m => m.replace("'", '′');
  const SPIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20.5 2.5v5h-5"/></svg>';
  const moveLabel = m => (m[0] === 'y' ? SPIN : glyph(m));
  const ink = n => ([0, 1, 3].includes(n) ? '#16131c' : '#fff');

  const view = new CubeView($('cube'), COLOURS, { drag: true });
  view.onorbit = () => { back = false; $('behind').textContent = 'Reset view'; };

  // ---------- what the stage is aiming for ----------
  // A second cube shows how the stage finishes: beside the first one as a stage starts ('duo'), then small in the corner during the turns ('corner').
  const aimView = new CubeView($('goal'), COLOURS, { drag: true, shadow: false });
  const SIDES = [0, 1, 2, 3, 4, 5], centresOf = st => SIDES.map(f => st[f * 9 + 4]);
  const UNDER = { cross: [0, 1], direct: [0, 1], corners: [1, 1], pairs: [1, 1] }; // seen from underneath as the stage starts, and as it finishes
  const tilt = u => (u ? -0.5 : CubeView.REST.pitch);
  let aimKey = '';
  function aim(mode, id, cents, yaw = CubeView.REST.yaw, heads = [], end) {
    document.body.dataset.aim = mode; if (!mode) { aimKey = ''; $('capA').textContent = $('capB').textContent = ''; return; }
    const duo = mode === 'duo', [a, b] = UNDER[id] || [0, 0], key = mode + id + yaw;
    Object.assign(aimView, { state: end ? Cases.after(id, end, cents) : Cases.goal(id, cents), letters: S.letters, label: duo ? 'Front' : '' });
    if (key !== aimKey) {
      aimKey = key; aimView.look(yaw, tilt(duo ? a : b), 0);
      if (duo && a !== b) setTimeout(() => { if (aimKey === key) aimView.look(yaw, tilt(b), 1200); }, 800); // tip it over, so it's clear this is the same cube from underneath
    }
    aimView.draw();
    $('capA').innerHTML = duo ? `<strong>${heads[0]}</strong> ${rich(PICTURES[id][0])}` : '';
    $('capB').innerHTML = duo ? `<strong>${heads[1]}</strong> ${rich(PICTURES[id][1])}` : 'Goal';
  }
  // the bar along the top: every stage by name where there's room, otherwise just the one you're on
  function drawRail(ids, at, attr, width) {
    $('rail').innerHTML = ids.map((id, i) => `<button data-${attr}="${i}" class="${i === at ? 'on' : ''}" aria-label="Go to stage ${i + 1}, ${STAGES[id].name}"${i === at ? ' aria-current="step"' : ''}><i style="--w:${width(i)}%"></i><span>${STAGES[id].name}</span></button>`).join('');
    $('where').textContent = `Stage ${at + 1} of ${ids.length}: ${STAGES[ids[at]].name}`;
  }

  // ---------- timeline ----------
  // one tick per thing the person does: read a stage card, look at something, or make a turn. S.pos is the next tick to do.
  function build() {
    sol = (S.short && !learn && Solver.rescue(S.start, { oneTrick: S.oneTrick })) || Solver.solve(S.start, S.route, { oneTrick: S.oneTrick }); ticks = [];
    let st = S.start; const real = sol.stages;
    real.forEach((g, si) => {
      ticks.push({ kind: 'intro', si, st, empty: !g.steps.length });
      g.steps.forEach((x, xi) => Lesson.beats(g.id, x, st, xi === 0).forEach(b => {
        const m = b.m === undefined ? null : x.moves[b.m].m;
        ticks.push({ ...b, kind: m ? 'move' : 'say', si, xi, mi: b.m, step: x, m, st }); if (m) st = C.apply(st, m);
      }));
    });
    ticks.push({ kind: 'end', si: real.length - 1, st });
    S.pos = Math.min(S.pos, ticks.length - 1);
  }
  const tick = () => ticks[S.pos];
  const within = i => i > 0 && !!ticks[i].step && ticks[i - 1].step === ticks[i].step; // part way through a step
  const stepStart = i => { while (within(i)) i--; return i; };
  const frontYaw = x => { const l = x.moves.some(m => m.m[0] === 'L'), r = x.moves.some(m => m.m[0] === 'R'); return l && !r ? -CubeView.REST.yaw : CubeView.REST.yaw; };
  const SPEED = { slow: 1300, normal: 850, fast: 350 };
  const wait = ms => new Promise(r => setTimeout(r, ms));

  // ---------- saying it ----------
  // The words under the cube appear one at a time, and are spoken if the voice is on. told.over settles once there's been time to take them in.
  const synth = window.speechSynthesis && window.SpeechSynthesisUtterance ? window.speechSynthesis : null;
  let told = { over: Promise.resolve() }, toldTick = null, talk = 0, utter = null;
  const canTalk = () => S.voice && synth;
  function speak(text, onword) {
    return new Promise(res => {
      const u = (utter = new SpeechSynthesisUtterance(text)), all = synth.getVoices(), rate = { slow: 0.8, normal: 0.95, fast: 1.25 }[S.speed];
      u.lang = 'en-GB'; u.voice = all.find(v => /^en[-_]GB/i.test(v.lang) && v.localService) || all.find(v => /^en[-_]GB/i.test(v.lang)) || all.find(v => /^en/i.test(v.lang)) || null; u.rate = rate;
      u.onend = () => res(true); u.onerror = () => res(false); u.onboundary = e => onword(e.charIndex);
      setTimeout(() => res(false), text.length * 110 / rate + 4000); synth.speak(u); // some devices never say they've finished
    });
  }
  // stop talking; whatever was still to come is shown at once
  function hush() { talk++; if (synth && (synth.speaking || synth.pending)) synth.cancel(); if (!told.done) told.cut = true; document.querySelectorAll('#say .w').forEach(w => w.classList.add('in')); }
  function tell(html, glyphHtml = '') {
    hush(); const me = talk; $('now').innerHTML = `${glyphHtml}<span id="say">${html}</span>`;
    const el = $('say'), text = el.textContent, words = []; let at = 0;
    const wrap = node => { const w = document.createElement('span'); w.className = 'w'; w.textContent = node.textContent; at += node.length; words.push([w, at - node.length]); return w; };
    [...el.childNodes].forEach(n => {
      if (n.nodeType !== 3) { n.classList.add('w'); words.push([n, at]); at += n.textContent.length; return; }
      n.replaceWith(...n.textContent.split(/(\s+)/).filter(Boolean).map(s => (/\s/.test(s) ? (at += s.length, s) : wrap(document.createTextNode(s)))));
    });
    const mine = (told = { done: false, cut: false }), upTo = i => words.forEach(([w, a]) => { if (a <= i) w.classList.add('in'); });
    const quick = CubeView.calm.matches, talking = canTalk(), rate = { slow: 0.8, normal: 0.95, fast: 1.25 }[S.speed];
    const typed = (async () => { for (const [w] of words) { if (me !== talk) return; w.classList.add('in'); if (!quick) await wait(talking ? (w.textContent.length + 1) * 62 / rate : { slow: 330, normal: 220, fast: 80 }[S.speed]); } if (quick && !talking) await wait(words.length * 220); })();
    const spoken = talking ? wait(60).then(() => me === talk && speak(text, upTo)) : Promise.resolve(false);
    mine.over = Promise.all([typed, spoken]).then(([, ok]) => wait(ok ? 350 : { slow: 1500, normal: 900, fast: 250 }[S.speed])).then(() => { mine.done = !mine.cut; });
  }
  // say a tick's words once, however often the page is redrawn while it's up
  function tellTick(t, html, glyphHtml) { if (toldTick === t) return; toldTick = t; tell(html, glyphHtml); }

  // finished pieces stay bright while the layers are being built, so you can see the daisy, cross or layer you already have
  function finished(id, st) {
    const W = st[31], home = k => C.at(st, k).every((x, i) => x === st[C.centre(k[i])]), petals = ['UF', 'UR', 'UB', 'UL'].filter(k => C.at(st, k)[0] === W);
    const D = ['DF', 'DR', 'DB', 'DL'], DC = ['DFR', 'DFL', 'DBL', 'DBR'], M = ['FR', 'FL', 'BR', 'BL'];
    const kept = { daisy: petals, cross: [...petals, ...D], direct: D, corners: [...D, ...DC], middle: [...D, ...DC, ...M], pairs: [...D, ...DC, ...M] }[id] || [];
    return kept.filter(k => petals.includes(k) || home(k)).map(k => C.at(st, k));
  }
  let lastStep = null, lastLook = '';
  const caseStage = () => ROUTES[learn.route].stages[learn.si];
  // look from underneath when that's where the thing to see is
  function beneath(t = tick()) {
    if (t.under) return true;
    if (learn?.item) return S.pos === 0 ? !!learn.item.under : t.kind === 'end' && !learn.item.rest && !!UNDER[caseStage()]?.[1];
    return t.kind === 'intro' && !t.empty && !!UNDER[sol.stages[t.si].id]?.[0];
  }
  function show() {
    const t = tick(); view.stop(); view.state = t.st;
    const steps = t.kind === 'intro' ? sol.stages[t.si].steps : [];
    view.glow = t.glow || []; view.focus = !S.spot ? null : t.step ? t.step.focus && [...t.step.focus, ...view.glow.filter(q => q.piece).map(q => q.piece), ...(learn?.item ? [] : finished(sol.stages[t.si].id, ticks[stepStart(S.pos)].st))] : steps.length && steps.every(x => x.focus) ? steps.flatMap(x => x.focus) : null;
    view.arrow = t.kind === 'move' ? t.m : null; view.marks = []; view.letters = S.letters; view.label = 'Front';
    const id = t.step || t, at = lookFor(t).join();
    if (id !== lastStep || at !== lastLook) { if (!t.step || id !== lastStep) $('body').scrollTop = 0; lastStep = id; lastLook = at; resetLook(t); }
    const id2 = learn?.item ? caseStage() : sol.stages[t.si].id, held = centresOf(t.st), yaw = t.step ? frontYaw(t.step) : learn?.item ? frontYaw(learn.item) : undefined;
    const end = learn?.item ? undefined : ticks.find((x, i) => i > S.pos && (x.si > t.si || x.kind === 'end'))?.st; // this very cube once the stage is done
    if (t.kind === 'intro' && !t.empty) aim('duo', id2, held, yaw, [learn ? 'Example cube now' : 'Your cube now', 'After this stage'], end);
    else if (t.step || learn?.item) aim('corner', id2, held[0] === cent(0) ? held : centresOf(ticks[stepStart(S.pos)].st), yaw, [], end);
    else aim('');
    view.draw(); if (toldTick !== t) view.pulse(); if (learn && !learn.example) drawCase(); else drawPanel(); drawWays(); save();
  }
  function resetLook(t = tick()) { back = false; view.moved = false; $('behind').textContent = 'See the back'; view.look(...lookFor(t)); }
  // turns are always shown from the usual side; when there's something to find, the view swings round to it
  function lookFor(t) {
    const yaw = t.step ? frontYaw(t.step) : learn?.item ? frontYaw(learn.item) : CubeView.REST.yaw, under = beneath(t);
    return t.kind === 'say' && !under && !learn?.item ? view.bestLook(yaw) : [yaw, tilt(under)];
  }

  async function forward() {
    const t = tick(); if (t.kind === 'end') return false;
    if (view.turn) { S.pos++; show(); return true; } // tapped again mid-turn: finish it at once
    if (t.kind === 'move') {
      const ms = SPEED[S.speed] * (t.m[1] === '2' ? 1.5 : 1) * (CubeView.calm.matches ? 0.5 : 1);
      if (!(await view.play(t.m, ms))) return false;
    }
    S.pos++; show(); return true;
  }
  async function backward() {
    pause();
    if (view.turn) return show();
    if (!S.pos) return;
    const p = ticks[S.pos - 1];
    if (p.kind === 'move') { view.arrow = null; if (!(await view.play(C.invert(p.m), SPEED[S.speed] * 0.7))) return; }
    S.pos--; show();
  }
  function jump(i) { pause(); S.pos = Math.max(0, Math.min(ticks.length - 1, i)); show(); }
  const nextStep = () => { let i = S.pos + 1; while (i < ticks.length - 1 && within(i)) i++; jump(i); };
  const prevStep = () => { const s = stepStart(S.pos); jump(s < S.pos ? s : stepStart(Math.max(0, s - 1))); };
  function pause(talkOn) { if (!talkOn) hush(); runId++; playing = false; document.body.classList.remove('playing'); $('play').setAttribute('aria-label', 'Play'); }
  async function play() {
    if (playing) return pause();
    if (tick().kind === 'end') { S.pos = 0; show(); }
    playing = true; const me = ++runId; document.body.classList.add('playing'); $('play').setAttribute('aria-label', 'Pause'); awake();
    if (told.cut) { toldTick = null; show(); } // paused part way through a sentence: say it again
    let first = true;
    while (me === runId && tick().kind !== 'end') {
      const t = tick();
      if (!first && (t.kind === 'intro' ? !t.empty && S.stops !== 'never' : S.stops === 'step' && !within(S.pos))) break;
      if (t.kind !== 'intro') await told.over; else if (!first) await wait(t.empty ? 1600 : 4000); // never move until the words have been read
      if (me !== runId) return;
      first = false;
      if (!(await forward())) { if (me === runId) pause(); return; }
    }
    if (me === runId) pause(true);
  }
  let lock = null;
  async function awake() { try { if (!lock || lock.released) lock = await navigator.wakeLock.request('screen'); } catch { /* not supported here */ } }
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else if (S.view === 'play' || S.view === 'learn') awake(); });

  // ---------- player panel ----------
  const showSnag = (id, i) => `<button data-snag="${id}:${i}" class="show">Show me how</button>`; // steps through an example where that happens
  const snags = (id, open) => `<details${open ? ' open' : ''}><summary>If something looks odd</summary><dl>${STAGES[id].snags.map(([a, b, seen], i) => `<div><dt>${rich(a)}</dt><dd>${rich(b)}${seen && learn ? showSnag(id, i) : ''}</dd></div>`).join('')}</dl></details>`;
  // the step's turns in a row; tap one to go to it
  function chips(x) {
    const go = x.moves.map((_, i) => ticks.findIndex(q => q.step === x && q.mi === i));
    const btn = i => `<button data-go="${go[i]}" class="${go[i] < S.pos ? 'was' : go[i] === S.pos ? 'is' : ''}" aria-label="${x.moves[i].m[0] === 'y' ? 'Turn the whole cube' : x.moves[i].m}"${go[i] === S.pos ? ' aria-current="step"' : ''}>${moveLabel(x.moves[i].m)}</button>`;
    const groups = []; x.moves.forEach((m, i) => { const last = groups[groups.length - 1], size = x.reps ? 4 : 99; if (last && last.kind === m.kind && last.ids.length < size) last.ids.push(i); else groups.push({ kind: m.kind, ids: [i] }); });
    return `<div class="seq">${groups.map(q => `<span class="${q.kind === 'setup' ? 'set' : ''}">${q.ids.map(btn).join('')}</span>`).join('')}</div>`;
  }
  // the three kinds of piece: each picture colours in all of one kind and lights up one of them
  const KINDS = [['Centre', '1 sticker', [], { centre: 2 }], ['Edge', '2 stickers', C.EDGES, { piece: [0, 2] }], ['Corner', '3 stickers', C.CORNERS, { piece: [0, 1, 2] }]];
  const kinds = () => `<div class="cases three">${KINDS.map(([name, n], i) => `<figure class="case"><canvas data-kind="${i}" aria-hidden="true"></canvas><figcaption>${name}<small>${n}</small></figcaption></figure>`).join('')}</div>
    <p><strong>Centres</strong> never swap places, so the centre tells you what colour that whole side will be. <strong>Edges</strong> sit between two corners, and there are twelve. <strong>Corners</strong> are the eight points of the cube.</p>
    <p>The stickers on a piece always move together. “An edge with ${chip(cent(3))} on it” means that one of its two stickers is ${chip(cent(3))}.</p>`;
  const drawKinds = box => [...box.querySelectorAll('[data-kind]')].map(cv => {
    const [, , slots, g] = KINDS[cv.dataset.kind], cents = SIDES.map(cent), on = new Set(slots.flatMap(n => C.slot[n])), solved = C.solvedState(cents);
    return new CubeView(cv, COLOURS, { state: solved.map((c, i) => (slots.length ? on.has(i) : i % 9 === 4) ? c : null), glow: [g.piece ? { piece: g.piece.map(f => cents[f]) } : { centre: cents[g.centre] }], shadow: false, letters: S.letters, scale: 1.1 });
  });
  const kindsButton = '<button data-act="kinds" class="show">What are edges, corners and centres?</button>';
  function kindsSheet() { openSheet(head('The three kinds of piece') + kinds()); const v = drawKinds($('sheetBody')); sheet.addEventListener('close', () => v.forEach(x => x.ro.disconnect()), { once: true }); }
  // with the top edges matched, none, one or all four corners are in place, never two: two that look right means the others are only twisted
  function twoSheet() {
    const cents = SIDES.map(cent), own = learn?.ret?.own, pics = [[C.solvedState(cents), 'Exactly right'], [C.applyAll(Cases.goal('yplace', spun(cents, 1)), "y'"), 'In place, but twisted']];
    openSheet(`${head('Two corners match')}<p>Then all four are almost certainly in place, and the other two only need twisting. You don’t need any more turns in this stage.</p>
      <h3>Check the other two</h3><p>Look only at their colours, not which way round they are. Each one should have the same three colours as the three sides it touches.</p>
      <div class="cases">${pics.map(([, name], i) => `<figure class="case"><canvas data-two="${i}" aria-hidden="true"></canvas><figcaption>${name}</figcaption></figure>`).join('')}</div>
      ${own ? '' : `<div class="stack"><button data-learn="${learn.si + 1}" class="go">They’re only twisted. Go to Finish</button></div>`}
      <h3>If their colours are wrong</h3><p>${rich('Check that all four side stickers of the {Y} cross still match their centres. If they don’t, turn the top until they do, then compare the corners again.')}</p>
      <p>If the sides do match and two corners are still in each other’s places, that can’t happen by turning. A piece has come out and gone back in the wrong place. Enter your cube and I’ll check it.</p>
      ${own ? '' : '<div class="stack"><button data-act="new">Enter my cube</button></div>'}`);
    const v = pics.map(([state], i) => new CubeView($('sheetBody').querySelector(`[data-two="${i}"]`), COLOURS, { state, glow: [{ piece: C.at(state, 'UFR') }], shadow: false, letters: S.letters, scale: 1.1 }));
    sheet.addEventListener('close', () => v.forEach(x => x.ro.disconnect()), { once: true });
  }
  // the middle row's two sets of turns, side by side
  const wayOf = x => (x.moves.find(m => m.kind === 'alg').m === 'U' ? 'right' : 'left');
  const wayButton = (way, words) => `<button data-way="${way}">${words} ${way}</button>`;
  const bothWays = () => `<h3>The two sets of turns to remember</h3><dl class="ways2">${['right', 'left'].map((way, i) => { const a = C.parse(Cases.STAGE.middle.list[i].alg).map(glyph), four = l => `<span>${l.join(' ')}</span>`; return `<div><dt>To the ${way}</dt><dd>${four(a.slice(0, 4))}${four(a.slice(4))}</dd></div>`; }).join('')}</dl>
    <p class="soft">They’re mirror images. Each one starts by turning the top away from the side the edge is going to.</p>`;
  const glyphOf = m => (m ? (m[0] === 'y' ? SPIN : `<b>${glyph(m)}</b>`) : '');
  const sayTick = t => tellTick(t, rich(t.say, { F: t.m ? C.apply(t.st, t.m)[22] : undefined }), glyphOf(t.m));
  const voiceButton = () => (synth ? `<button data-act="voice" class="pill" aria-pressed="${S.voice}">${S.voice ? 'Voice on' : 'Voice off'}</button>` : '');
  // the stage's numbered instructions, with the one being done now picked out
  const stepList = (id, at) => `<ol class="walk">${Cases.steps(id, true).map((x, i) => `<li class="${i === at ? 'on' : ''}"${i === at ? ' aria-current="step"' : ''}>${rich(x)}</li>`).join('')}</ol>`;
  function drawTransport(t) {
    $('scrub').max = ticks.length - 1; $('scrub').value = S.pos; $('scrub').style.setProperty('--p', S.pos / (ticks.length - 1) * 100 + '%');
    $('prev').disabled = $('pstep').disabled = !S.pos; $('nstep').disabled = $('next').disabled = t.kind === 'end';
  }
  function drawPanel() {
    const t = tick(), g = sol.stages[t.si], W = STAGES[g.id], n = sol.stages.length;
    // stage rail
    drawRail(sol.stages.map(s => s.id), t.si, 'stage', i => {
      const from = ticks.findIndex(x => x.si === i), len = ticks.filter(x => x.si === i && x.kind !== 'end').length;
      return Math.max(0, Math.min(1, (S.pos - from) / len)) * 100;
    });
    drawTransport(t); $('scrub').setAttribute('aria-valuetext', `Stage ${t.si + 1}, ${W.name}`);
    $('next').textContent = t.kind === 'move' ? 'Show the turn' : t.kind === 'say' ? 'Next' : t.kind === 'end' ? 'Solved' : t.empty ? 'Skip ahead' : 'Start';

    const mine = learn ? `<button data-learn="${learn.si}">Now try it on my cube</button>` : '<button data-act="lost">My cube looks different</button>';
    if (t.step) {
      const x = t.step; sayTick(t);
      $('body').innerHTML = `<p class="kick"><span>${x.pieces ? cap(x.pieces) : `Stage ${t.si + 1} of ${n}`}</span>${learn ? '<span class="tag">Example cube</span>' : x.special ? '<span class="tag">Special case</span>' : ''}${voiceButton()}</p>
        <h2>${rich(W.title)}</h2>${stepList(g.id, t.at)}${chips(x)}${learn && ASK[g.id] ? `<h3>This cube is only an example. ${ASK[g.id]} on yours?</h3>${picks(Cases.STAGE[g.id])}` : learn && Cases.STAGE[g.id].jumps ? '<p class="soft">This cube is only an example. If yours looks different, use the buttons at the bottom.</p>' : ''}${g.id === 'middle' && learn ? `<div class="stack">${wayButton(wayOf(x) === 'right' ? 'left' : 'right', 'Show me one that goes')}</div>` : ''}${kindsButton}
        ${snags(g.id)}<div class="row">${mine}</div>`;
      const on = q('.walk .on'), b = $('body'), low = on.offsetTop + on.offsetHeight - b.offsetTop, top = on.offsetTop - b.offsetTop; // keep the current instruction in sight
      if (low > b.scrollTop + b.clientHeight - 8 || top < b.scrollTop) b.scrollTop = Math.max(0, top - 12);
    } else if (t.kind === 'intro') {
      tellTick(t, t.empty ? 'Already done' : '');
      const count = g.steps.length, turns = g.steps.flatMap(x => x.moves).filter(m => m.m[0] !== 'y').length;
      $('body').innerHTML = `<p class="kick"><span>Stage ${t.si + 1} of ${n}</span><span>${t.empty ? 'Nothing to do' : `${count} step${count > 1 ? 's' : ''}, ${turns} turn${turns === 1 ? '' : 's'}`}</span>${voiceButton()}</p>
        <h2>${rich(W.title)}</h2>${t.empty ? '<p>Your cube already has this part finished, so you can go straight to the next stage.</p>' : stepList(g.id, -1)}
        ${snags(g.id)}<div class="row"><button data-act="steps">See every step</button>${mine}</div>`;
    } else {
      tellTick(t, 'All six sides are done');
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
      else if (t.step && !within(i)) html += `<button data-go="${i}" class="${i === here ? 'here' : ''}"><span>${rich(t.step.title)}</span><small>${t.step.moves.length} ${t.step.moves.length === 1 ? 'move' : 'moves'}</small></button>`;
    });
    openSheet(html + '</div>');
  }
  const seg = (k, opts) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button data-set="${k}" data-v="${v}" aria-pressed="${S[k] === v}">${l}</button>`).join('')}</div>`;
  const toggle = (k, l) => `<label class="check"><input type="checkbox" id="t-${k}" data-toggle="${k}"${S[k] ? ' checked' : ''}><span>${l}</span></label>`;
  function optionsSheet() {
    const following = learn && !learn.example;
    openSheet(`${head('Options')}${following ? '' : `<div class="stack"><button data-act="steps">See every step</button><button data-act="lost">My cube looks different</button><button data-act="routes">Change route</button></div>`}
      <h3>Speed</h3>${seg('speed', [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']])}
      ${following ? '' : `<h3>When playing, stop at</h3>${seg('stops', [['step', 'Each step'], ['stage', 'Each stage'], ['never', 'The end']])}${toggle('spot', 'Dim the pieces that don’t matter yet')}`}${toggle('letters', 'Show colour letters on stickers')}${synth ? toggle('voice', 'Read the instructions aloud') : ''}
      <h3>What the letters mean</h3><div class="moves">${['R', "R'", 'L', "L'", 'U', "U'", 'F', "F'", 'D', "D'", 'M', 'R2'].map(m => `<b>${glyph(m)}</b><span>${TURN[m]}</span>`).join('')}<b>${SPIN.replace('<svg', '<svg width="20" height="20"')}</b><span>Turn the whole cube in your hands. No layers move.</span></div>`);
  }
  function lostSheet() {
    let i = S.pos - 1; while (i > 0 && ticks[i].kind === 'say') i--; const p = ticks[i], m = p && p.kind === 'move' ? p.m : null;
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
    if (f === 0) return `Turn the cube back to ${c(2)} facing you, then tip the top towards you. Now ${c(0)} faces you and ${c(2)} is underneath.`;
    if (f === 3) return `Go back to ${c(2)} facing you with ${c(0)} on top, then tip the top away from you. Now ${c(3)} faces you and ${c(2)} is above it.`;
    return `Hold the cube with ${c(0)} on top and the ${c(f)} centre facing you.`;
  }
  function edit(face = S.face) {
    pause(); aim(''); learn = null; S.start = null; S.view = 'edit'; S.face = face; document.body.dataset.view = 'edit'; drawEdit(); lookAt(); save();
  }
  function lookAt(ms) { const [y, p] = LOOK[FACE_ORDER[S.face]]; view.look(y + (p === 0.3 ? -0.35 : -0.2), p, ms); }
  // fill in what can be worked out from the squares entered by hand; done afresh after every change, so a corrected mistake corrects these too
  let clash = null;
  function workOut() {
    S.auto.forEach(i => { S.cube[i] = null; }); const r = C.deduce(S.cube);
    clash = r.clash ? r.where.flatMap(n => C.slot[n]) : null; S.auto = r.sure; S.cube = r.state;
  }
  function drawEdit() {
    const f = FACE_ORDER[S.face], bad = problems ? problems.problems.flatMap(p => p.stickers) : clash || [];
    Object.assign(view, { state: S.cube, glow: [], focus: null, arrow: null, label: '', letters: S.letters, marks: bad.length && bad.length < 9 ? bad : [f * 9 + S.cell] }); view.stop(); view.draw();
    $('back').textContent = 'Home'; $('now').innerHTML = '';
    const counts = COLOURS.map((_, i) => S.cube.filter(x => x === i).length), left = 54 - filled();
    const cell = i => { const c = S.cube[f * 9 + i], fixed = i === 4 && !S.unlocked; return `<button data-cell="${i}" class="${i === S.cell ? 'sel ' : ''}${bad.includes(f * 9 + i) ? 'bad' : ''}${S.auto.includes(f * 9 + i) ? ' auto' : ''}" style="${c == null ? '' : `--k:${COLOURS[c].hex};`}--t:${c == null ? '#fff' : ink(c)}" ${fixed ? 'disabled style="opacity:1"' : ''} aria-label="Row ${Math.floor(i / 3) + 1}, column ${i % 3 + 1}, ${c == null ? 'blank' : nameOf(c)}${S.auto.includes(f * 9 + i) ? ', worked out for you' : ''}">${S.letters && c != null ? nameOf(c)[0].toUpperCase() : ''}</button>`.replace(/style="([^"]*)" disabled style="opacity:1"/, 'style="$1;opacity:1" disabled'); };
    const mini = (F, k) => `<button data-face="${k}" class="${k === S.face ? 'on' : ''}" aria-label="${cap(SIDE[F])} side"${k === S.face ? ' aria-current="true"' : ''}><span class="mini">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => { const c = S.cube[F * 9 + i]; return `<i class="${bad.includes(F * 9 + i) ? 'bad' : ''}" style="${c == null ? '' : `--k:${COLOURS[c].hex}`}"></i>`; }).join('')}</span></button>`;
    const gaps = k => S.cube.slice(FACE_ORDER[k] * 9, FACE_ORDER[k] * 9 + 9).filter(x => x == null).length, todo = [1, 2, 3, 4, 5].map(d => (S.face + d) % 6).find(gaps), full = !gaps(S.face);
    $('body').innerHTML = `${problems ? problemHtml() : ''}
      <h2>Side ${S.face + 1} of 6: ${chip(cent(f))}</h2>
      <ol><li>${holdText(f)}</li><li>The bars round the grid show which centre is on each side. Check they match your cube.</li><li>Tap the colour that goes in the outlined square. The outline then moves to the next one.</li></ol>${clash ? `<div class="problem"><h3>That doesn’t fit</h3><p>${clash.length ? 'The striped squares belong to a piece that no cube has.' : 'No cube can have all the colours you’ve entered so far.'} Check them against your cube, and tap any square to change it.</p><p>If most of this side looks wrong, it was probably held a different way up. Open Other ways to fill it in, tap Clear this side, and hold the cube as step 1 says.</p></div>` : ''}${S.auto.length ? `<p class="soft">${S.auto.length} square${S.auto.length === 1 ? ' is' : 's are'} marked with a dot. I worked ${S.auto.length === 1 ? 'it' : 'them'} out from the others, so you can skip ${S.auto.length === 1 ? 'it' : 'them'}.</p>` : ''}
      <div class="paint"><div class="face">${AROUND[f].map(k => `<u style="--k:${COLOURS[cent(k)].hex}"></u>`).join('')}<div class="grid">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(cell).join('')}</div></div>
      <div class="pal">${[3, 0, 4, 1, 5, 2].map(i => `<button data-paint="${i}" style="--k:${COLOURS[i].hex};--t:${ink(i)}">${cap(nameOf(i))}<small>${counts[i]} of 9</small></button>`).join('')}</div></div>
      <div class="faces">${FACE_ORDER.map(mini).join('')}</div>
      <div class="stack">${left ? `${todo === undefined ? '' : `<button data-face="${todo}" class="${full ? 'go' : ''}">${full ? 'This side’s done. Next: ' : 'Skip to '}${nameOf(cent(FACE_ORDER[todo]))}</button>`}<p class="soft">${left} sticker${left === 1 ? '' : 's'} to go. When they’re all in, I’ll check them and show you what to do next.</p>` : `${S.auto.length ? '<p><strong>Compare the dotted squares with your cube.</strong> Tap through the six small pictures above to see each side. If one is different, a colour you entered is wrong.</p>' : ''}<button data-act="check" class="go">${problems ? 'Check it again' : S.auto.length ? 'They match. Check my cube' : 'All done. Check my cube'}</button>`}</div>
      <details${S.unlocked ? ' open' : ''}><summary>Other ways to fill it in</summary><div class="stack">${toggle('unlocked', 'My cube’s centres are arranged differently')}${S.unlocked ? '<p class="soft">Tap a centre, then its real colour. The two centres swap.</p>' : ''}
      ${toggle('letters', 'Show colour letters on stickers')}<button data-act="blankface">Clear this side</button><button data-act="new">Clear the whole cube</button></div></details>`;
  }
  function problemHtml() {
    const fx = problems.fixable, g = problems.guess, box = (p, i) => `<div class="problem"><h3>${p.title}</h3><p>${p.text}</p>${p.stickers.length ? `<button data-show="${i}">Show me</button>` : ''}</div>`, l = problems.problems.map(box), n = l.length - 1;
    if (g) return `<h2>Nearly there</h2><div class="problem"><h3>${g.title}</h3><p>${g.text}</p><button data-act="guess" class="go">Yes, fix it for me</button></div>${`<details><summary>What didn’t match</summary>${l.join('')}</details>`}`;
    return `<h2>Something doesn’t match yet</h2><p>That’s usually one side entered the wrong way up, or a sticker or two in the wrong colour. Start with this one:</p>${l[0]}${n > 0 ? `<details><summary>${n} more, which may go once that’s fixed</summary>${l.slice(1).join('')}</details>` : ''}`
      + (fx ? `<div class="problem"><h3>If your cube really does look like this</h3><p>Check the colours first, because that’s the usual cause. If they’re all right, the cube needs a one-off fix by hand:</p><ol>${fx.steps.map(s => `<li>${s.text}</li>`).join('')}</ol><p>Hold ${chip(cent(0))} on top with ${chip(cent(2))} facing you while you do it.</p><button data-act="fixed">I’ve done that, carry on</button></div>` : '');
  }
  function paint(c) {
    const i = FACE_ORDER[S.face] * 9 + S.cell;
    if (S.cell === 4) {
      if (!S.unlocked) { S.cell = 5; return drawEdit(); }
      const j = [4, 13, 22, 31, 40, 49].find(k => S.cube[k] === c), old = S.cube[i]; S.cube[i] = c; S.cube[j] = old; workOut();
    } else {
      const at = S.cell, was = S.cube[i], base = i - at; S.auto = S.auto.filter(k => k !== i); S.cube[i] = c; workOut();
      const gap = [1, 2, 3, 4, 5, 6, 7, 8].map(d => (at + d) % 9).find(k => S.cube[base + k] == null); // on to the next blank, or the next square when changing one
      S.cell = was == null ? gap ?? at : Math.min(8, at + (at === 3 ? 2 : 1));
    }
    problems = null; const y = $('body').scrollTop; drawEdit(); $('body').scrollTop = y; save();
  }
  function setFace(k, cell) { S.face = k; const f = FACE_ORDER[k]; const gap = [0, 1, 2, 3, 5, 6, 7, 8].find(i => S.cube[f * 9 + i] == null); S.cell = cell ?? gap ?? 0; drawEdit(); lookAt(); save(); }
  // most mistakes are one side entered turned round, or a sticker or two in the wrong colour: if exactly one such change makes a real cube, offer it
  const TURNED = [6, 3, 0, 7, 4, 1, 8, 5, 2];
  function guess(cube) {
    const good = s => C.check(s, nameOf).ok, hits = new Map(), add = (s, title, text, face, cell) => { if (good(s)) hits.set(s.join(), { state: s, title, text, face, cell }); };
    const turn = (s, f, k) => { let t = s; for (; k; k--) { const u = t; t = u.slice(); TURNED.forEach((from, i) => { t[f * 9 + i] = u[f * 9 + from]; }); } return t; }, side = f => chip(cent(f));
    for (let f = 0; f < 6; f++) for (let k = 1; k < 4; k++) add(turn(cube, f, k), `The ${side(f)} side looks turned round`, 'All its colours fit if that side is turned. It was probably held a different way when you filled it in.', f);
    if (!hits.size) for (let f = 0; f < 6; f++) for (let g = f + 1; g < 6; g++) for (let k = 1; k < 4; k++) for (let j = 1; j < 4; j++) add(turn(turn(cube, f, k), g, j), `The ${side(f)} and ${side(g)} sides look turned round`, 'All their colours fit if those two sides are turned. They were probably held a different way when you filled them in.', f);
    const where = i => `${side(Math.floor(i / 9))} side, row ${Math.floor(i % 9 / 3) + 1}, square ${i % 3 + 1}`;
    if (!hits.size) for (let i = 0; i < 54; i++) if (i % 9 !== 4) for (let c = 0; c < 6; c++) if (c !== cube[i]) { const s = cube.slice(); s[i] = c; add(s, 'One sticker looks wrong', `${where(i)}: you have ${chip(cube[i])}, but it should be ${chip(c)}. Check it on your cube.`, Math.floor(i / 9), i % 9); }
    if (!hits.size) for (let i = 0; i < 54; i++) for (let j = i + 1; j < 54; j++) if (i % 9 !== 4 && j % 9 !== 4 && cube[i] !== cube[j]) { const s = cube.slice(); [s[i], s[j]] = [s[j], s[i]]; add(s, 'Two stickers look swapped', `${where(i)} should be ${chip(cube[j])}, and ${where(j)} should be ${chip(cube[i])}. Check them on your cube.`, Math.floor(i / 9), i % 9); }
    return hits.size === 1 ? [...hits.values()][0] : null;
  }
  function checkCube() {
    const r = C.check(S.cube, nameOf); if (!r.ok) r.guess = guess(S.cube);
    if (r.ok) { problems = null; S.scramble = null; return routes(S.cube); }
    problems = r; if (r.guess) { S.face = FACE_ORDER.indexOf(r.guess.face); S.cell = r.guess.cell ?? 0; } drawEdit(); if (r.guess) lookAt(); $('body').scrollTop = 0;
    if (r.fixable && !r.guess) { view.marks = r.fixable.steps.flatMap(s => s.stickers); view.label = 'Front'; view.look(CubeView.REST.yaw); }
  }

  // ---------- choosing a route ----------
  let options = {};
  function routes(state) {
    pause(); aim(''); learn = null; S.start = state.slice(); S.pos = 0; S.view = 'route'; document.body.dataset.view = 'route'; drawRoutes(); save();
  }
  function drawRoutes() {
    Object.assign(view, { state: S.start, glow: [], focus: null, arrow: null, marks: [], label: 'Front', letters: S.letters }); view.stop(); view.look(CubeView.REST.yaw);
    $('back').textContent = 'Edit'; $('now').innerHTML = '';
    if (C.isSolved(S.start)) { $('body').innerHTML = '<h2>This cube is already solved</h2><p>Give it a scramble and come back, or practise on one of ours.</p><div class="stack"><button data-act="practise" class="go">Practise on a scramble</button><button data-act="new">Enter another cube</button></div>'; return; }
    const near = S.scramble ? null : Solver.rescue(S.start, { oneTrick: S.oneTrick });
    options = Object.fromEntries(Object.keys(ROUTES).map(k => [k, Solver.solve(S.start, k, { oneTrick: S.oneTrick }).turns])); const max = Math.max(...Object.values(options));
    const done = Solver.solve(S.start, S.route, { oneTrick: S.oneTrick }).stages, from = done.findIndex(g => g.steps.length);
    $('body').innerHTML = `${near ? `<h2>There’s a short way back</h2><p>Your cube only came apart near the end. ${near.back} turns put the bottom two layers back together, and then the last stages finish it. That’s ${near.turns} turns in all, and you don’t start again.</p><p>Hold it with ${chip(cent(0))} on top and ${chip(cent(2))} facing you, then tap the button.</p><div class="stack"><button data-act="short" class="go">Show me the way back</button></div>` : S.scramble ? '' : `<h2>Your cube is fine</h2><p>It can be solved. ${from > 0 ? `The first ${from === 1 ? 'stage is' : `${from} stages are`} already done, so you’ll start at ${STAGES[done[from].id].name}.` : 'I’ll show you every turn from here.'} Hold it with ${chip(cent(0))} on top and ${chip(cent(2))} facing you.</p>`}${S.scramble ? `<h3>Scramble a solved cube to match</h3><p>Hold ${chip(cent(0))} on top and ${chip(cent(2))} facing you, then do these turns. Or just watch.</p><p class="scr">${S.scramble.map(glyph).join(' ')}</p>` : ''}
      ${near ? '<h3>Or solve it from the beginning</h3>' : S.scramble ? '<h2>How do you want to solve it?</h2>' : '<h3>Pick a way to solve it, then tap Start solving</h3>'}<div class="stack" role="radiogroup" aria-label="Route">${Object.entries(ROUTES).map(([k, r]) => `<button class="route" role="radio" data-route="${k}" aria-checked="${S.route === k}"><strong><span>${r.name}</span><span>${options[k]} turns</span></strong><i style="--w:${options[k] / max * 100}%"></i><span>${rich(r.text)}</span></button>`).join('')}</div>
      ${S.route === 'pairs' ? '' : toggle('oneTrick', 'Repeat one set of turns for the first corners. More turns, less to remember.')}
      <div class="stack"><button data-act="start" class="${near ? '' : 'go'}">Start solving</button></div>`;
  }
  function startPlay(keep) {
    if (!keep) S.pos = 0;
    S.view = 'play'; document.body.dataset.view = 'play'; $('back').textContent = learn ? 'Back' : 'My cube'; lastStep = null; build(); if (!keep && !learn) S.pos = Math.max(0, ticks.findIndex(t => !t.empty)); show(); awake(); // begin at the first stage that needs doing
  }
  function practise() { const r = C.randomState([0, 1, 2, 3, 4, 5]); S.cube = r.state; S.auto = []; S.scramble = r.scramble; problems = null; routes(r.state); }

  // ---------- following along without entering a cube ----------
  let thumbs = [];
  const dropThumbs = () => { thumbs.forEach(v => v.ro.disconnect()); thumbs = []; };
  function openLearn(route, si = 0) {
    pause();
    if (!learn) learn = { keep: { cube: S.cube, start: S.start, scramble: S.scramble, route: S.route, pos: S.pos, view: resumeView } };
    else if (learn.example || learn.ret) { const { view: _, ...mine } = learn.keep; Object.assign(S, mine); }
    Object.assign(learn, { route, si, item: null, example: false, ret: null });
    S.learnAt = { route, si }; S.view = 'learn'; document.body.dataset.view = 'learn'; ticks = []; lastStep = null;
    drawStage(); drawWays(); $('body').scrollTop = 0; save(); awake();
  }
  function drawLearnRail() {
    $('back').textContent = learn.item ? 'Back' : 'Home';
    drawRail(ROUTES[learn.route].stages, learn.si, 'learn', i => (i < learn.si ? 100 : 0));
  }
  const kick = () => `<p class="kick"><span>Stage ${learn.si + 1} of ${ROUTES[learn.route].stages.length}, ${ROUTES[learn.route].name} route</span></p>`;
  const onward = go => (learn.si < ROUTES[learn.route].stages.length - 1 ? `<button data-learn="${learn.si + 1}" class="${go ? 'go' : ''}">Done. Next: ${STAGES[ROUTES[learn.route].stages[learn.si + 1]].name}</button>` : `<button data-act="home" class="${go ? 'go' : ''}">Solved it</button>`);
  function drawStage() {
    const id = ROUTES[learn.route].stages[learn.si], W = STAGES[id], K = Cases.STAGE[id]; dropThumbs();
    document.body.classList.remove('doing'); drawLearnRail();
    const cents = SIDES.map(cent); view.stop();
    Object.assign(view, { state: Cases.begin(id, cents), glow: [], focus: null, arrow: null, marks: [], label: 'Front', letters: S.letters });
    view.look(CubeView.REST.yaw, tilt(UNDER[id]?.[0]), 0); view.draw(); $('now').innerHTML = '';
    aim('duo', id, cents, undefined, ['Start', 'Finish']);
    const card = (c, i) => `<button class="case" data-case="${i}"><canvas data-thumb="${i}" aria-hidden="true"></canvas><span>${rich(c.name)}</span></button>`;
    const pics = K.show ? K.show.pics(cents) : [], list = Cases.list(id), groups = [...new Set(list.map(c => c.group))];
    $('body').innerHTML = `${kick()}<h2>${rich(W.title)}</h2>${learn.si ? '' : `<h3>First, the three kinds of piece</h3>${kinds()}<h3>What to do</h3>`}<ol>${K.steps.map((x, i) => `<li>${rich(x)}${K.show?.step === i ? `<div class="cases${pics.length === 3 ? ' three' : ''}">${pics.map((p, k) => `<figure class="case"><canvas data-pic="${k}" aria-hidden="true"></canvas><figcaption>${rich(p.name)}</figcaption></figure>`).join('')}</div>` : ''}</li>`).join('')}</ol>${ASK[id] ? `<h3>${ASK[id]} on your cube?</h3>${picks(K)}` : ''}${learn.si ? kindsButton : ''}
      ${id === 'middle' ? `${bothWays()}<div class="row">${wayButton('right', 'Example: going')}${wayButton('left', 'Example: going')}</div>` : '<div class="stack"><button data-act="example">Step through it on an example</button></div>'}
      <h3>Which of these do you see?</h3>${['cross', 'direct', 'corners', 'middle', 'pairs'].includes(id) ? '<p class="soft">The side colours in the pictures are only examples.</p>' : ''}
      ${groups.map(g => { const cards = `<div class="cases">${list.map((c, i) => (c.group === g ? card(c, i) : '')).join('')}</div>`; return g ? `<details><summary><span>${rich(g)}</span></summary>${cards}</details>` : cards; }).join('')}
      ${snags(id)}
      <div class="stack">${onward(true)}<button data-act="new">I’m stuck, let me enter my cube</button></div>`;
    document.querySelectorAll('[data-pic]').forEach(cv => thumbs.push(new CubeView(cv, COLOURS, { state: pics[cv.dataset.pic].state, glow: pics[cv.dataset.pic].glow, shadow: false, letters: S.letters, scale: 1.1 })));
    thumbs.push(...drawKinds($('body')));
    document.querySelectorAll('[data-thumb]').forEach(cv => { const c = list[cv.dataset.thumb]; thumbs.push(new CubeView(cv, COLOURS, { state: Cases.start(id, c, [0, 1, 2, 3, 4, 5].map(cent)), yaw: frontYaw(asStep(c)), pitch: c.under ? -0.5 : CubeView.REST.pitch, shadow: false, letters: S.letters, scale: 1.1 })); });
  }
  const asStep = c => ({ moves: C.parse(c.alg).map(m => ({ m, kind: 'alg' })), reps: c.reps });
  const SHORT = { U: 'Top ←', "U'": 'Top →', R: 'Right ↑', "R'": 'Right ↓', L: 'Left ↓', "L'": 'Left ↑', F: 'Front ↻', "F'": 'Front ↺', U2: 'Top twice', D: 'Bottom →', "D'": 'Bottom ←' };
  const spun = (cents, k) => centresOf(C.applyAll(C.solvedState(cents), Array(k).fill('y'))); // the same colours with the whole cube turned k times
  // Some stages keep buttons on screen for the turns you need again and again (`jumps` in cases.js). Each opens that set of
  // turns, and learn.ret remembers where you were: a step in an example, or in your own solve.
  let waysFor = '';
  function drawWays() {
    const id = S.view === 'learn' ? caseStage() : tick().kind === 'end' ? '' : sol.stages[tick().si].id, l = Cases.STAGE[id]?.jumps; $('ways').hidden = !l;
    if (!l) return;
    if (waysFor !== id) { waysFor = id; $('ways').innerHTML = l.map(([name, i]) => `<button data-jump="${i}">${name}</button>`).join(''); }
    $('ways').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', !!learn?.item && learn.item.i === +b.dataset.jump));
  }
  const ASK = { yedges: 'Which two are swapped', yplace: 'Which corner is in place' }; // the stages where you choose by your own colours
  // every pair of sides that can be swapped, naming the two that match as well; the one being shown is marked
  function picks(K, now) {
    const base = SIDES.map(cent), names = l => l.map(n => chip(n, true)).join(' and ');
    if (K === Cases.STAGE.yplace) { // the four corners, or none
      const one = (key, on, big, small) => `<button data-pick="${key}" aria-pressed="${on}"><strong>${big}</strong><small>${small}</small></button>`;
      return `<div class="picks">${[0, 1, 2, 3].map(k => one(`0:${k}`, now === 0 && k === (learn.picks?.[0] || 0), names(K.list[0].corner(spun(base, k))), 'The corner where they meet')).join('')}${one('1:0', now === 1, 'None of them', 'No corner is in place')}<button data-act="two"><strong>Two of them</strong><small>See what that means</small></button></div>`;
    }
    return `<div class="picks">${K.jumps.flatMap(([, i]) => (i ? [0, 1] : [0, 1, 2, 3]).map(k => { const x = spun(base, k), sw = K.list[i].swapped(x); return `<button data-pick="${i}:${k}" aria-pressed="${i === now && k === (learn.picks?.[i] || 0)}"><strong>${names(sw)}</strong><small>${[1, 2, 4, 5].map(f => x[f]).filter(n => !sw.includes(n)).map((n, j) => (j ? nameOf(n) : cap(nameOf(n)))).join(' and ')} match</small></button>`; })).join('')}</div>`;
  }
  // if you were part way through a cube, start with the colours that are swapped on that one
  function pickFrom(st, id) {
    if (id === 'yplace') {
      const n = ['UFR', 'UFL', 'UBL', 'UBR'].find(n => C.same(C.at(st, n), [...n].map(f => st[C.centre(f)]))), k = n ? [0, 1, 2, 3].find(k => { const x = spun(SIDES.map(cent), k); return C.same([x[1], x[2]], [st[C.centre(n[1])], st[C.centre(n[2])]]); }) : 0;
      learn.picks = { 0: k }; return;
    }
    const l = Cases.STAGE.yedges.list, sw = Cases.left(st); learn.picks = {};
    [[0, 4], [1, 2]].forEach(([i, n]) => { for (let k = 0; k < n; k++) if (C.same(l[i].swapped(spun(SIDES.map(cent), k)), sw)) learn.picks[i] = k; });
  }
  function goWay(i, k) {
    const was = S.view === 'play' ? tick().st : null;
    if (S.view === 'play') {
      const ret = { pos: S.pos, own: !learn }, id = sol.stages[tick().si].id;
      if (!learn) learn = { keep: { cube: S.cube, start: S.start, scramble: S.scramble, route: S.route, pos: S.pos, view: 'play' } };
      Object.assign(learn, { route: S.route, si: ROUTES[S.route].stages.indexOf(id), example: false, ret }); S.view = 'learn'; document.body.dataset.view = 'learn';
      if (ASK[id]) pickFrom(was, id);
    }
    if (k !== undefined) (learn.picks ||= {})[i] = k;
    openCase(i, Cases.list(caseStage())[i].first ? 0 : 1); // if the pattern has to be lined up first, start by saying how
  }
  function wayBack() {
    const { pos, own } = learn.ret; pause(); document.body.classList.remove('doing');
    if (own) { Object.assign(S, learn.keep); learn = null; } else Object.assign(learn, { item: null, ret: null, example: true });
    S.pos = pos; startPlay(true);
  }
  function openCase(i, pos = 0) {
    pause(); const id = ROUTES[learn.route].stages[learn.si], c = Cases.list(id)[i]; dropThumbs();
    const cents = c.swapped || c.corner ? spun(SIDES.map(cent), learn.picks?.[i] || 0) : SIDES.map(cent);
    let st = Cases.start(id, c, cents); const words = x => (typeof x === 'function' ? x(cents, st) : x);
    learn.item = { ...c, ...asStep(c), i, first: words(c.first), hold: words(c.hold) }; ticks = [];
    const goal = C.applyAll(st, [...C.parse(c.alg), ...C.parse(c.rest || '')]), glow = c.corner ? [{ piece: C.at(st, 'UFR') }] : c.swapped ? ['UF', 'UR', 'UB', 'UL'].map(n => C.at(st, n)).filter(e => c.swapped(cents).includes(e[1])).map(e => ({ piece: e, col: e[1] })) : (c.only || []).map(n => ({ piece: C.at(goal, n) })); // the pieces this picture is about
    ticks.push({ kind: 'say', si: 0, step: learn.item, st, glow, say: learn.item.first ? learn.item.first : c.under ? 'Hold your cube like this. The piece to look for is lit up, underneath.' : glow.length ? 'Hold your cube like this. The piece to look for is lit up.' : 'Hold your cube like this.' });
    learn.item.moves.forEach((m, mi) => { ticks.push({ kind: 'move', si: 0, mi, step: learn.item, m: m.m, st, glow, say: TURN[m.m] }); st = C.apply(st, m.m); });
    ticks.push({ kind: 'end', si: 0, st, glow }); S.pos = pos; lastStep = null; document.body.classList.add('doing'); show(); $('body').scrollTop = 0;
  }
  function drawCase() {
    const t = tick(), c = learn.item, K = Cases.STAGE[ROUTES[learn.route].stages[learn.si]], end = t.kind === 'end';
    drawLearnRail(); drawTransport(t); $('scrub').setAttribute('aria-valuetext', `Step ${S.pos + 1} of ${ticks.length}`); $('next').textContent = end ? 'Done' : t.kind === 'say' ? 'Next' : 'Show the turn';
    if (end) tellTick(t, rich(c.after || 'That’s the whole set of turns')); else sayTick(t);
    if (K.jumps?.some(j => j[1] === c.i)) {
      $('body').innerHTML = `<div class="head"><h2>${rich(c.title || K.jumps.find(j => j[1] === c.i)[0].replace(/^L$/, 'L shape'))}</h2>${voiceButton()}</div>
        ${ASK[caseStage()] ? picks(K, c.i) : ''}${c.reps ? `<p class="soft">${S.pos && !end ? `Round ${Math.ceil(S.pos / 4)} of ${c.reps}` : `Do these four turns ${c.reps === 2 ? 'twice' : 'four times'}`}</p>` : ''}
        <div class="turns" style="--n:${c.reps ? 4 : Math.ceil(c.moves.length / 2)}">${(c.reps ? c.moves.slice(0, 4) : c.moves).map((m, j) => { const i = c.reps ? j + 4 * Math.min(c.reps - 1, Math.floor(Math.max(0, S.pos - 1) / 4)) : j; return `<button data-go="${i + 1}" class="${i + 1 < S.pos ? 'was' : i + 1 === S.pos ? 'is' : ''}" aria-label="${i + 1}, ${glyph(m.m)}. ${TURN[m.m]}"${i + 1 === S.pos ? ' aria-current="step"' : ''}><b>${glyph(m.m)}</b><span>${SHORT[m.m]}</span></button>`; }).join('')}</div>
        <p>${rich(c.hold)}</p>
        <div class="row">${learn.ret ? '<button data-act="wayback" class="go">Back to where I was</button>' : `<button data-learn="${learn.si}" class="${end ? 'go' : ''}">Look for the next one</button>${onward(false)}`}</div>`;
      const on = q('.turns .is'), b = $('body'); if (on) { const low = on.offsetTop + on.offsetHeight - b.offsetTop, top = on.offsetTop - b.offsetTop; if (low > b.scrollTop + b.clientHeight - 8) b.scrollTop = low - b.clientHeight + 8; else if (top < b.scrollTop) b.scrollTop = top - 8; }
      return;
    }
    $('body').innerHTML = `${kick().replace('</p>', `${voiceButton()}</p>`)}<h2>${rich(c.name)}</h2>${chips(c)}<p>${rich(c.when)}</p>${c.snag !== undefined ? `<div class="stack">${showSnag(caseStage(), c.snag)}</div>` : ''}<p class="note">${rich(K.until)}</p>
      <div class="row"><button data-learn="${learn.si}" class="${end ? 'go' : ''}">Look for the next one</button>${onward(false)}</div>`;
  }
  const isSnag = (seen, x) => seen.test(x.title) || seen.test(x.text || '') || seen.test(x.note || '');
  function startExample(snag, way) { // an example where something odd happens ('stage:which'), or whose first edge goes left or right
    const [sid, n] = (snag || '').split(':'), seen = sid && STAGES[sid].snags[n][2]; if (seen) learn.si = ROUTES[learn.route].stages.indexOf(sid);
    const { si, route } = learn; let r, i = 0; // a cube that shows what this stage is about
    const good = steps => (way ? steps[0] && !steps[0].out && wayOf(steps[0]) === way : seen ? steps.some(x => isSnag(seen, x)) : steps[0]?.moves.some(m => m.kind === 'setup'));
    do r = C.randomState(SIDES.map(cent)); while (++i < (seen || way ? 600 : 40) && !good(Solver.solve(r.state, route, { oneTrick: S.oneTrick }).stages[si].steps));
    learn.example = true; learn.item = learn.ret = null; document.body.classList.remove('doing'); dropThumbs();
    Object.assign(S, { cube: r.state, start: r.state, scramble: r.scramble, route }); startPlay(); jump(ticks.findIndex(t => t.si === si && (way ? t.step : !seen || t.step && isSnag(seen, t.step))));
  }

  // ---------- home ----------
  let demo = 0;
  function homeView() {
    pause(); aim(''); dropThumbs(); document.body.classList.remove('doing');
    if (learn) { Object.assign(S, learn.keep); learn = null; }
    if (S.view !== 'home') resumeView = S.view;
    S.view = 'home'; document.body.dataset.view = 'home'; save(); const me = ++demo;
    const canResume = S.start && resumeView === 'play', part = S.cube.filter(x => x != null).length > 6 && !canResume, at = S.learnAt, whole = !S.scramble && S.cube.every(x => x != null);
    const route = ([k, r]) => { const si = at && at.route === k && r.stages[at.si] ? at.si : 0; return `<button data-learn="${si}" data-route="${k}" class="way"><strong>${r.name}</strong><small>${si ? `Carry on at stage ${si + 1} of ${r.stages.length}` : r.short}</small></button>`; };
    $('body').innerHTML = `<h1>Cube Coach</h1><p>Pick a way to solve it and follow along with your own cube.</p>
      <div class="stack ways">${Object.entries(ROUTES).map(route).join('')}</div>
      <p>Stuck? Show me your cube’s colours and I’ll solve it from there.</p>
      <div class="row">${canResume ? '<button data-act="resume" class="go">Carry on solving my cube</button>' : ''}${whole ? `<button data-act="mycube" class="${canResume ? '' : 'go'}">Use the cube I entered</button><button data-act="new">Enter my cube again</button>` : `<button data-act="${part ? 'continue' : 'new'}" class="${part ? 'go' : ''}">${part ? 'Finish entering my cube' : 'Enter my cube'}</button>`}<button data-act="practise">Practise on a scramble</button></div>`;
    Object.assign(view, { state: C.solvedState(), glow: [], focus: null, arrow: null, marks: [], label: '', letters: false }); view.look(CubeView.REST.yaw, CubeView.REST.pitch, 0); view.draw();
    if (CubeView.calm.matches) { view.state = C.applyAll(C.solvedState(), "R U F' L"); view.draw(); return; }
    (async () => { const seq = "R U R' U' F' L F R2 U".split(' '), all = [...seq, ...C.invertAll(seq)]; for (let i = 0; me === demo && S.view === 'home'; i++) { await wait(260); if (me !== demo || S.view !== 'home') return; if (!(await view.play(all[i % all.length], 620))) return; } })();
  }

  // ---------- events ----------
  const ACT = {
    close: () => sheet.close(), home: () => { S.learnAt = null; homeView(); },
    new: () => { S.auto = []; clash = null; S.cube = blank(S.unlocked ? [0, 1, 2, 3, 4, 5].map(f => (S.start || S.cube)[f * 9 + 4]) : undefined); S.cell = 0; problems = null; S.scramble = null; edit(0); },
    continue: () => edit(S.face), mycube: () => { edit(S.face); checkCube(); }, practise, start: () => { S.short = false; startPlay(); }, short: () => { S.short = true; startPlay(); },
    guess: () => { S.auto = []; clash = null; S.cube = problems.guess.state; problems = null; checkCube(); }, resume: () => startPlay(true), restart: () => jump(0),
    check: checkCube, nextface: () => setFace(S.face + 1),
    blankface: () => { const f = FACE_ORDER[S.face]; for (let i = 0; i < 9; i++) if (i !== 4) S.cube[f * 9 + i] = null; S.auto = S.auto.filter(i => Math.floor(i / 9) !== f); workOut(); problems = null; setFace(S.face); },
    fixed: () => { S.auto = []; S.cube = problems.fixable.state.slice(); problems = null; S.scramble = null; routes(S.cube); },
    example: () => startExample(), wayback: wayBack,
    voice: () => { S.voice = !S.voice; toldTick = null; if (!S.voice) hush(); show(); },
    steps: stepsSheet, lost: lostSheet, kinds: kindsSheet, two: twoSheet, routes: () => routes(S.start),
    rescan: () => {
      // offer the expected position, held the way the entry screen asks for it
      const front = S.start[22]; let st = tick().st;
      let spin = ['', 'y', "y'", 'y2'].find(s => { const x = C.applyAll(st, s); return x[22] === front && x[4] === S.start[4]; });
      if (spin === undefined) { st = ticks[stepStart(S.pos)].st; spin = ['', 'y', "y'", 'y2'].find(s => C.applyAll(st, s)[22] === front); }
      S.auto = []; clash = null; S.cube = C.applyAll(st, spin || ''); S.scramble = null; problems = null; S.cell = 0; edit(0);
    },
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.act) { if (d.act !== 'close' && sheet.open && !['steps', 'lost', 'kinds', 'two'].includes(d.act)) sheet.close(); ACT[d.act](); }
    else if (d.go !== undefined) { if (sheet.open) sheet.close(); jump(+d.go); }
    else if (d.learn !== undefined) { if (sheet.open) sheet.close(); openLearn(d.route || learn.route, +d.learn); }
    else if (d.case !== undefined) openCase(+d.case);
    else if (d.snag) { startExample(d.snag); $('body').scrollTop = 0; }
    else if (d.jump) goWay(+d.jump);
    else if (d.pick) { goWay(...d.pick.split(':').map(Number)); }
    else if (d.way) { startExample('', d.way); $('body').scrollTop = 0; }
    else if (d.stage !== undefined) jump(ticks.findIndex(t => t.si === +d.stage));
    else if (d.cell !== undefined) { S.cell = +d.cell; drawEdit(); }
    else if (d.face !== undefined) setFace(+d.face);
    else if (d.paint !== undefined) paint(+d.paint);
    else if (d.show !== undefined) { const i = problems.problems[d.show].stickers[0]; setFace(FACE_ORDER.indexOf(Math.floor(i / 9)), i % 9); document.querySelector('.paint').scrollIntoView({ block: 'center' }); }
    else if (d.route) { S.route = d.route; const y = $('body').scrollTop; drawRoutes(); $('body').scrollTop = y; save(); }
    else if (d.set) { S[d.set] = d.v; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); save(); }
  });
  // iPhones and iPads only let a page speak later on if it has already spoken during a tap
  if (synth) document.addEventListener('click', () => { if (S.voice) synth.speak(new SpeechSynthesisUtterance(' ')); }, { once: true, capture: true });
  document.addEventListener('change', e => {
    const k = e.target.dataset.toggle; if (!k) return; S[k] = e.target.checked; save();
    if (k === 'voice') toldTick = null;
    if (S.view === 'edit') { if (k === 'unlocked' && !S.unlocked && S.cell === 4) S.cell = 0; drawEdit(); } else if (S.view === 'route') { const y = $('body').scrollTop; drawRoutes(); $('body').scrollTop = y; } else if (S.view === 'play' || learn?.item) show(); else if (learn) drawStage();
  });
  $('next').onclick = () => { pause(true); forward(); }; // the voice carries on while the turn it's describing happens
  $('prev').onclick = backward; $('nstep').onclick = nextStep; $('pstep').onclick = prevStep; $('play').onclick = play; $('menu').onclick = optionsSheet;
  $('scrub').oninput = e => jump(+e.target.value);
  $('behind').onclick = () => { if (back || view.moved) resetLook(); else { back = true; $('behind').textContent = 'Reset view'; view.look(CubeView.REST.yaw + Math.PI); } };
  $('back').onclick = () => {
    if (learn?.ret) wayBack(); else if (learn && (learn.example || learn.item)) openLearn(learn.route, learn.si);
    else if (S.view === 'play') routes(S.start); else if (S.view === 'route') edit(0); else homeView();
  };
  document.addEventListener('keydown', e => {
    if (!(S.view === 'play' || learn?.item) || sheet.open || e.target.matches('input')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); $('next').click(); } else if (e.key === 'ArrowLeft') { e.preventDefault(); backward(); } else if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); play(); }
  });

  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { view.draw(); aimView.draw(); });
  new MutationObserver(() => { view.draw(); aimView.draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  if ($('ver')) $('ver').textContent = `Version ${VERSION}`; // versions up to 5 could pair this file with an older page
  homeView();
  if ('serviceWorker' in navigator && location.protocol === 'https:' && window.top === window) {
    // look for a new version on opening, and on coming back to the first screen of an app that was left open
    navigator.serviceWorker.register('sw.js').then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden && S.view === 'home') r.update().catch(() => {}); })).catch(() => {});
  }
}
