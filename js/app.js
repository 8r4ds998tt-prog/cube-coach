{
  const { COLOURS, STAGES, PICTURES, TURN, ROUTES } = Words, C = Cube, $ = id => document.getElementById(id), q = s => document.querySelector(s);
  const VERSION = 22; // the same number as in sw.js
  const KEY = 'cube-coach-1', FACE_ORDER = [2, 1, 5, 4, 0, 3]; // front, right, back, left, top, bottom
  const store = { get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private browsing: just don't remember */ } } };

  // ---------- state ----------
  const blank = (cent = [0, 1, 2, 3, 4, 5]) => C.STICKERS.map(s => (s.i === 4 ? cent[s.f] : null));
  const S = Object.assign({
    view: 'home', cube: blank(), auto: [], byHand: false, face: 0, cell: 0, unlocked: false, scramble: null,
    route: 'daisy', oneTrick: false, start: null, pos: 0, learnAt: null,
    held: false, twist: [null, null, null, null], partway: 0, partHeld: false, speed: 'normal', stops: 'stage', spot: true, letters: false, voice: true, noodle: true, level: 'show', done: {}, toured: false, v: 3,
  }, valid(store.get()));
  // places in a solve are counted differently since version 2, and again since 3 if it built the cross directly, so an older one starts again from its first step
  function valid(v) { return v && Array.isArray(v.cube) && v.cube.length === 54 ? (v.v === 3 ? v : { ...v, pos: v.v === 2 && v.route === 'daisy' ? v.pos : 0, v: 3 }) : {}; }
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
  let railOf = '';
  function drawRail(ids, at, attr, width) {
    if (railOf === attr + ids) $('rail').querySelectorAll('button').forEach((b, i) => { b.className = i === at ? 'on' : ''; b.firstChild.style.setProperty('--w', `${width(i)}%`); if (i === at) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }); // the same stages: let the bars slide
    else $('rail').innerHTML = ids.map((id, i) => `<button data-${attr}="${i}" class="${i === at ? 'on' : ''}" aria-label="Go to stage ${i + 1}, ${STAGES[id].name}"${i === at ? ' aria-current="step"' : ''}><i style="--w:${width(i)}%"></i><span>${STAGES[id].name}</span></button>`).join('');
    railOf = attr + ids; $('where').textContent = `Stage ${at + 1} of ${ids.length}: ${STAGES[ids[at]].name}`;
  }

  // ---------- moving smoothly from one screen to the next ----------
  // Every screen fills #body in one go, so watch for that. The new panel fades in, and the cube, the goal picture and Noodle glide from where they were.
  // Nothing waits for any of it: the new screen is already there and working underneath.
  const moving = () => !CubeView.calm.matches && !document.hidden, GLIDE = { duration: 420, easing: 'cubic-bezier(.3,.7,.2,1)' }, seen = { box: {}, key: '', step: '', view: '' }, glides = {};
  const THINGS = { cube: () => $('cube'), goal: () => $('goal'), noodle: () => [...document.querySelectorAll('#noodle, #body .noodle')].find(e => e.offsetWidth) };
  const boxOf = e => { const r = e?.isConnected && e.getBoundingClientRect(); return r && r.width > 4 ? r : null; };
  const fadeIn = (e, ms, rise = 0) => e?.animate([{ opacity: 0, transform: `translateY(${rise}px)` }, { opacity: 1, transform: 'none' }], { duration: ms, easing: 'ease-out' });
  function scene() {
    const t = S.view === 'play' || learn?.item ? tick() : null, view = S.view + document.body.classList.contains('doing');
    const key = [view, learn && [learn.route, learn.si, learn.item?.i, learn.example, learn.mine], S.view === 'play' && t?.si, S.view === 'edit' && S.face].join('|'), step = [key, t && [stepStart(S.pos), t.kind === 'intro', t.part], S.level, !!trial].join('|');
    const first = !seen.key, big = key !== seen.key;
    for (const n in THINGS) {
      const g = glides[n], from = (g?.playState === 'running' && boxOf(g.effect.target)) || seen.box[n]; g?.cancel(); const e = THINGS[n](), to = boxOf(e); seen.box[n] = to; glides[n] = null;
      if (first || !from || !to || !moving() || (n === 'noodle' && !big)) continue;
      const k = n === 'noodle' ? from.width / to.width : Math.min(from.width / 5.3, from.height / 5.7) / Math.min(to.width / 5.3, to.height / 5.7), dx = from.left + from.width / 2 - to.left - to.width / 2, dy = from.top + from.height / 2 - to.top - to.height / 2;
      if (Math.abs(dx) + Math.abs(dy) > 3 || Math.abs(k - 1) > 0.02) glides[n] = e.animate([{ transform: `translate(${dx}px,${dy}px) scale(${k})` }, { transform: 'none' }], GLIDE);
    }
    if (!first && moving()) {
      if (big) fadeIn($('body'), 300, 12); else if (step !== seen.step) fadeIn($('body'), 200);
      if (view !== seen.view) ['now', 'transport', 'top'].forEach(id => fadeIn($(id), 300));
    }
    Object.assign(seen, { key, step, view });
  }
  new MutationObserver(scene).observe($('body'), { childList: true });
  addEventListener('resize', () => { for (const n in THINGS) { glides[n]?.cancel(); glides[n] = null; seen.box[n] = boxOf(THINGS[n]()); } });

  // ---------- timeline ----------
  // one tick per thing the person does: read a stage card, look at something, or make a turn. S.pos is the next tick to do.
  function build() {
    sol = (S.short && !learn && Solver.rescue(S.start, { oneTrick: S.oneTrick })) || Solver.solve(S.start, S.route, { oneTrick: S.oneTrick }); ticks = [];
    if (learn?.mine) sol.stages = sol.stages.filter(g => g.id === 'ytwist');
    let st = S.start; const real = sol.stages;
    real.forEach((g, si) => {
      ticks.push({ kind: 'intro', si, st, empty: !g.steps.length });
      g.steps.forEach((x, xi) => Lesson.beats(g.id, x, st, xi === 0).forEach(b => {
        const m = b.m === undefined ? null : x.moves[b.m].m;
        ticks.push({ ...b, kind: m ? 'move' : 'say', si, xi, mi: b.m, step: x, m, st }); if (m) st = C.apply(st, m);
      }));
    });
    ticks.push({ kind: 'end', si: real.length - 1, st });
    S.pos = Math.min(S.pos, ticks.length - 1); S.held &&= tick().kind === 'move';
  }
  const tick = () => ticks[S.pos];
  // After a turn has been shown, the picture waits (S.held) with the turn done, until the person has done it on their own cube.
  // on the Clue level the person is told what the next turn is for, and has to work out which turn that is
  const hides = t => S.level === 'clue' && t.kind === 'move' && !S.held && !!t.why && t.m[0] !== 'y' && !learn?.item;
  const nowState = () => (S.held ? C.apply(tick().st, tick().m) : tick().st);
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
  // Browsers offer very different voices. The natural-sounding ones usually need the internet, so there's always a built-in one to fall back on.
  const voiceId = v => v.voiceURI || v.name, natural = v => /natural|neural|premium|enhanced|siri/i.test(v.name), region = v => v.lang.slice(3, 5).toUpperCase();
  const PLACES = { GB: 'UK', US: 'US', AU: 'Australia', IE: 'Ireland', NZ: 'New Zealand' };
  const rank = v => (region(v) === 'GB' ? 0 : 10) + (natural(v) ? 0 : /google/i.test(v.name) ? 2 : 4) + (/sonia/i.test(v.name) ? 0 : 0.5);
  const voices = () => { const all = synth ? synth.getVoices().filter(v => /^en/i.test(v.lang)) : [], near = all.filter(v => PLACES[region(v)]); const seen = new Set(); return (near.length ? near : all).sort((a, b) => rank(a) - rank(b)).filter(v => { const n = voiceName(v); return !seen.has(n) && seen.add(n); }); };
  const voiceName = v => `${v.name.replace(/^(Microsoft|Google) /, '').replace(/ (Online|Desktop|Multilingual)|Multilingual| \(Natural.*| - .*|\(.*/g, '').trim()}, ${PLACES[region(v)] || v.lang}${natural(v) ? ', natural' : ''}`;
  let restUntil = 0; // after an internet voice fails, use a built-in one for a minute before trying it again
  const pickVoice = () => { const l = voices(), ok = v => v.localService || (Date.now() > restUntil && navigator.onLine !== false); return l.find(v => voiceId(v) === S.voiceId && ok(v)) || l.find(ok) || null; };
  function speak(text, onword) {
    return new Promise(res => {
      const voice = pickVoice(), rate = { slow: 0.8, normal: 0.95, fast: 1.25 }[S.speed], turn = talk; let u, over = false;
      const end = ok => { if (!over) { over = true; res(ok); } };
      const retry = () => { if (over) return; over = true; if (turn !== talk) return res(false); restUntil = Date.now() + 60000; utter = null; synth.cancel(); speak(text, onword).then(res); };
      u = utter = new SpeechSynthesisUtterance(text); u.lang = voice ? voice.lang : 'en-GB'; u.voice = voice; u.rate = rate; let begun = false;
      u.onstart = () => { begun = true; }; u.onend = () => end(true); u.onboundary = e => { begun = true; if (!over) onword(e.charIndex); };
      u.onerror = e => (voice && !voice.localService && !begun && !/cancel|interrupt|not-allowed/.test(e?.error || 'cancel') ? retry() : end(false));
      if (voice && !voice.localService) setTimeout(() => { if (!begun) retry(); }, 5000);
      setTimeout(() => end(false), text.length * 110 / rate + 9000); synth.speak(u); // some devices never say they've finished
    });
  }
  // stop talking; whatever was still to come is shown at once
  function hush() { talk++; snake.classList.remove('talking'); if (synth && (synth.speaking || synth.pending)) synth.cancel(); if (!told.done) told.cut = true; document.querySelectorAll('#say .w').forEach(w => w.classList.add('in')); }
  function tell(html, glyphHtml = '') {
    hush(); const me = talk; $('now').innerHTML = `${glyphHtml}<span id="say">${html}</span>`;
    const el = $('say'), text = el.textContent, words = []; let at = 0;
    const wrap = node => { const w = document.createElement('span'); w.className = 'w'; w.textContent = node.textContent; at += node.length; words.push([w, at - node.length]); return w; };
    [...el.childNodes].forEach(n => {
      if (n.nodeType !== 3) { n.classList.add('w'); words.push([n, at]); at += n.textContent.length; return; }
      n.replaceWith(...n.textContent.split(/(\s+)/).filter(Boolean).map(s => (/\s/.test(s) ? (at += s.length, s) : wrap(document.createTextNode(s)))));
    });
    snake.classList.add('talking'); const mine = (told = { done: false, cut: false }), upTo = i => words.forEach(([w, a]) => { if (a <= i) w.classList.add('in'); });
    const quick = CubeView.calm.matches, talking = canTalk(), rate = { slow: 0.8, normal: 0.95, fast: 1.25 }[S.speed];
    const typed = (async () => { for (const [w] of words) { if (me !== talk) return; w.classList.add('in'); if (!quick) await wait(talking ? (w.textContent.length + 1) * 62 / rate : { slow: 330, normal: 220, fast: 80 }[S.speed]); } if (quick && !talking) await wait(words.length * 220); })();
    const spoken = talking ? wait(60).then(() => me === talk && speak(text, upTo)) : Promise.resolve(false);
    mine.over = Promise.all([typed, spoken]).then(([, ok]) => wait(ok ? 350 : { slow: 1500, normal: 900, fast: 250 }[S.speed])).then(() => { mine.done = !mine.cut; if (told === mine) snake.classList.remove('talking'); });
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
    const t = tick(); if (trying(t)) return drawTrial(); trial = null; document.body.classList.remove('trial'); view.stop(); view.state = nowState();
    const id2 = learn?.item ? caseStage() : sol.stages[t.si].id, steps = t.kind === 'intro' ? sol.stages[t.si].steps : []; // with a picture open there may be no solve at all
    view.glow = (t.glow || []).map(q => (q.space && S.held ? { space: C.carry(q.space, t.m) } : q)); view.focus = !S.spot || id2 === 'ytwist' ? null : t.step ? t.step.focus && [...t.step.focus, ...view.glow.filter(q => q.piece).map(q => q.piece), ...(learn?.item ? [] : finished(sol.stages[t.si].id, ticks[stepStart(S.pos)].st))] : steps.length && steps.every(x => x.focus) ? steps.flatMap(x => x.focus) : null;
    view.arrow = t.kind === 'move' && !S.held && !hides(t) ? t.m : null; view.marks = []; view.letters = S.letters; view.label = 'Front';
    const id = t.step || t, at = lookFor(t).join();
    if (id !== lastStep || at !== lastLook) { if (!t.step || id !== lastStep) $('body').scrollTop = 0; lastStep = id; lastLook = at; resetLook(t); }
    const held = centresOf(t.st), yaw = t.step ? frontYaw(t.step) : learn?.item ? frontYaw(learn.item) : undefined;
    const end = learn?.item ? undefined : ticks.find((x, i) => i > S.pos && (x.si > t.si || x.kind === 'end'))?.st; // this very cube once the stage is done
    if (t.kind === 'intro' && !t.empty) aim('duo', id2, held, yaw, [learn && !learn.mine ? 'Example cube now' : 'Your cube now', 'After this stage'], end);
    else if (t.step || learn?.item) aim('corner', id2, held[0] === cent(0) ? held : centresOf(ticks[stepStart(S.pos)].st), yaw, [], end);
    else aim('');
    view.draw(); if (toldTick !== t) view.pulse(); if (learn && !learn.example && !learn.mine) drawCase(); else drawPanel(); drawHeld(); mood(t.part === 'home' || (t.kind === 'end' && !learn?.item) ? 'happy' : ''); drawCrumbs(); if (learn?.mine) { S.partway = t.kind === 'end' ? 0 : S.pos; S.partHeld = S.held; } drawWays(); save();
  }
  const again = Object.assign(document.createElement('button'), { id: 'replay', className: 'plain', textContent: 'Show it again', hidden: true }); again.dataset.act = 'replay'; q('.field').append(again);
  function drawHeld() {
    const el = $('say'), on = el?.querySelector('.yours'); again.hidden = !S.held;
    if (S.held && el && !on) el.insertAdjacentHTML('beforeend', `<em class="yours">${S.level === 'clue' && tick().why && !learn?.item ? 'Did you pick the same turn?' : 'Now do this on your cube'}</em>`); else if (!S.held) on?.remove();
  }
  function resetLook(t = tick()) { back = false; view.moved = false; $('behind').textContent = 'See the back'; view.look(...lookFor(t)); }
  // turns are always shown from the usual side; when there's something to find, the view swings round to it
  function lookFor(t) {
    const yaw = t.step ? frontYaw(t.step) : learn?.item ? frontYaw(learn.item) : CubeView.REST.yaw, under = beneath(t);
    return t.kind === 'say' && !under && !learn?.item ? view.bestLook(yaw) : [yaw, tilt(under)];
  }

  // one press: on to the next thing to read, or show a turn and wait there, or carry on once that turn has been copied
  async function forward() {
    const t = tick(); if (t.kind === 'end') return false;
    if (t.kind === 'move' && !S.held) {
      if (!view.turn) { // tapped again mid-turn: finish it at once
        const ms = SPEED[S.speed] * (t.m[1] === '2' ? 1.5 : 1) * (CubeView.calm.matches ? 0.5 : 1);
        if (!(await view.play(t.m, ms))) return false;
      }
      S.held = true;
    } else { S.held = false; S.pos++; }
    show(); return true;
  }
  async function backward() {
    pause();
    if (view.turn) return show();
    if (!S.held) { if (!S.pos) return; S.pos--; if (tick().kind !== 'move') return show(); }
    S.held = false; drawHeld(); view.arrow = null; if (await view.play(C.invert(tick().m), SPEED[S.speed] * 0.7)) show();
  }
  const LEAD = { slow: 1700, normal: 1100, fast: 350 }, COPY = { slow: 4500, normal: 2800, fast: 700 };
  // the big button. "Done it" goes straight on to the next turn of the same set: its arrow first, then the turn itself.
  async function press() {
    const done = S.held; pause(true); const me = runId; // the voice carries on while the turn it's describing happens
    if (!(await forward()) || !done || tick().kind !== 'move' || hides(tick())) return;
    await wait(LEAD[S.speed]); if (me === runId && !S.held && !view.turn) forward();
  }
  function jump(i) { pause(); S.held = false; S.pos = Math.max(0, Math.min(ticks.length - 1, i)); show(); }
  const nextStep = () => { let i = S.pos + 1; while (i < ticks.length - 1 && within(i)) i++; jump(i); };
  const prevStep = () => { const s = stepStart(S.pos); jump(s < S.pos ? s : stepStart(Math.max(0, s - 1))); };
  const playWord = w => { $('play').setAttribute('aria-label', w); const l = $('play').querySelector('small'); if (l) l.textContent = w; };
  function pause(talkOn) { if (!talkOn) hush(); runId++; playing = false; document.body.classList.remove('playing'); playWord('Play'); }
  async function play() {
    if (playing) return pause();
    if (tick().kind === 'end') { S.pos = 0; show(); }
    playing = true; const me = ++runId; document.body.classList.add('playing'); playWord('Pause'); awake();
    if (told.cut && !S.held) { toldTick = null; show(); } // paused part way through a sentence: say it again
    let first = true;
    while (me === runId && tick().kind !== 'end') {
      const t = tick();
      if (!first && !S.held && (t.kind === 'intro' ? !t.empty && S.stops !== 'never' : S.stops === 'step' && !within(S.pos))) break;
      if (S.held) { if (!first) await wait(COPY[S.speed]); } // time to copy the turn
      else if (t.kind !== 'intro') await told.over; else if (!first) await wait(t.empty ? 1600 : 4000); // never move until the words have been read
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
  const sayTick = t => (hides(t) ? tellTick(t.quiz ||= {}, `${rich(t.why)}. Which turn does that?`, '<b>?</b>') : tellTick(t, rich(t.say, { F: t.m ? C.apply(t.st, t.m)[22] : undefined }), glyphOf(t.m)));
  const voiceButton = () => (synth ? `<button data-act="voice" class="pill" aria-pressed="${S.voice}">${S.voice ? 'Voice on' : 'Voice off'}</button>` : '');
  // the stage's numbered instructions, with the one being done now picked out
  const stepList = (id, at) => `<ol class="walk">${Cases.steps(id, true).map((x, i) => `<li class="${i === at ? 'on' : ''}"${i === at ? ' aria-current="step"' : ''}>${rich(x)}</li>`).join('')}</ol>`;
  // the bar covers the stage you're in, not the whole solve; the strip along the top is for moving between stages
  const chapter = () => { const si = tick().si, from = ticks.findIndex(x => x.si === si); let to = from; while (ticks[to + 1]?.si === si) to++; return { from, to }; };
  const count = document.createElement('p'); count.id = 'count'; $('transport').prepend(count);
  [['pstep', 'Skip back', 'Go to the start of this part, or the part before'], ['prev', 'Back', 'Go back one instruction'], ['play', 'Play', 'Play the instructions one after another'], ['nstep', 'Skip', 'Skip to the next part']].forEach(([id, word, tip]) => { $(id).title = tip; $(id).setAttribute('aria-label', word === 'Play' ? word : tip); $(id).append(Object.assign(document.createElement('small'), { textContent: word })); });
  let bar = {}, dragging = false; // where the bar is now, so it can slide to the next place; under a finger it just follows
  function slideBar(from, at, len) {
    const s = $('scrub'), put = v => { s.value = v; bar.v = v; s.style.setProperty('--p', `${len ? v / len * 100 : 100}%`); }, was = bar.from === from && bar.len === len ? bar.v : null, me = (bar = { from, len, v: was ?? at }), t0 = performance.now();
    s.max = len; s.step = 1; if (was === null || was === at || dragging || !moving()) return put(at);
    s.step = 'any'; const f = now => { if (bar !== me) return; const t = Math.min(1, Math.max(0, (now - t0) / 220)), e = 1 - (1 - t) ** 3; if (t === 1) s.step = 1; put(t === 1 ? at : was + (at - was) * e); if (t < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }
  function drawTransport(t) {
    const { from, to } = chapter(), at = S.pos - from, len = to - from;
    $('scrub').disabled = !len; slideBar(from, at, len);
    count.innerHTML = `<b>${learn?.item ? 'These turns' : STAGES[sol.stages[t.si].id].name}</b><span>${t.kind === 'end' ? 'Finished' : `Instruction ${at + 1} of ${len + (ticks[to].kind === 'end' ? 0 : 1)}`}</span>`;
    $('prev').disabled = $('pstep').disabled = !S.pos; $('nstep').disabled = $('next').disabled = t.kind === 'end';
  }
  function railFor(t) {
    if (learn?.mine) return drawLearnRail();
    drawRail(sol.stages.map(s => s.id), t.si, 'stage', i => {
      const from = ticks.findIndex(x => x.si === i), len = ticks.filter(x => x.si === i && x.kind !== 'end').length;
      return Math.max(0, Math.min(1, (S.pos - from) / len)) * 100;
    });
  }
  function drawPanel() {
    const t = tick(), g = sol.stages[t.si], W = STAGES[g.id], n = sol.stages.length;
    railFor(t);
    drawTransport(t); $('scrub').setAttribute('aria-valuetext', `${W.name}, ${count.lastChild.textContent}`);
    $('next').textContent = S.held ? 'Done it' : hides(t) ? 'Check my answer' : t.kind === 'move' ? 'Show the turn' : t.kind === 'say' ? 'Next' : t.kind === 'end' ? 'Solved' : t.empty ? 'Skip ahead' : 'Start';

    const mine = learn && !learn.mine ? `<button data-learn="${t.si}">Now try it on my cube</button>` : '<button data-act="lost">My cube looks different</button>';
    if (t.step) {
      const x = t.step; sayTick(t);
      if (t.part) return storyPanel(t, mine);
      $('body').innerHTML = g.id === 'ytwist' ? twistPanel(t, mine) : `<p class="kick"><span>${x.pieces ? cap(x.pieces) : `Stage ${t.si + 1} of ${n}`}</span>${learn ? '<span class="tag">Example cube</span>' : x.special ? '<span class="tag">Special case</span>' : ''}${voiceButton()}</p>
        <h2>${rich(W.title)}</h2>${stepList(g.id, t.at)}${chips(x)}${learn && ASK[g.id] ? `<h3>This cube is only an example. ${ASK[g.id]} on yours?</h3>${picks(Cases.STAGE[g.id])}` : learn && Cases.STAGE[g.id].jumps ? '<p class="soft">This cube is only an example. If yours looks different, use the buttons at the bottom.</p>' : ''}${g.id === 'middle' && learn ? `<div class="stack">${wayButton(wayOf(x) === 'right' ? 'left' : 'right', 'Show me one that goes')}</div>` : ''}${kindsButton}
        ${snags(g.id)}<div class="row">${mine}</div>`;
      const on = q('.walk .on'), b = $('body'), low = on.offsetTop + on.offsetHeight - b.offsetTop, top = on.offsetTop - b.offsetTop; // keep the current instruction in sight
      if (low > b.scrollTop + b.clientHeight - 8 || top < b.scrollTop) b.scrollTop = Math.max(0, top - 12);
    } else if (t.kind === 'intro') {
      tellTick(t, t.empty ? 'Already done' : '');
      const count = g.steps.length, turns = g.steps.flatMap(x => x.moves).filter(m => m.m[0] !== 'y').length;
      $('body').innerHTML = `<p class="kick"><span>Stage ${t.si + 1} of ${n}</span><span>${t.empty ? 'Nothing to do' : `${count} step${count > 1 ? 's' : ''}, ${turns} turn${turns === 1 ? '' : 's'}`}</span>${voiceButton()}</p>
        <h2>${rich(W.title)}</h2>${t.empty ? '<p>Your cube already has this part finished, so you can go straight to the next stage.</p>' : Cases.STAGE[g.id]?.parts ? story(g.id) : speech(rich(W.goal)) + stepList(g.id, -1)}
        ${snags(g.id)}<div class="row"><button data-act="steps">See every step</button>${mine}</div>`;
    } else {
      tellTick(t, 'All six sides are done');
      $('body').innerHTML = learn?.mine ? `<h2>Solved</h2><p>Every corner has ${chip(cent(0))} on top and every side matches.</p><div class="stack"><button data-act="home" class="go">Solved it</button><button data-act="restart">Watch it again</button></div><div class="row"><button data-act="lost">My cube isn’t solved</button></div>` : `<h2>Solved</h2><p>That took ${plural(sol.turns)} by the ${ROUTES[sol.route].name.toLowerCase()} route. ${sol.route === 'pairs' ? 'Do the same patterns often enough and you’ll stop needing the prompts.' : 'Scramble it and go again. Try to predict each step before you tap.'}</p>
        <div class="stack"><button data-act="new" class="go">Enter another cube</button><button data-act="practise">Practise on a scramble</button><button data-act="restart">Replay this solve</button></div>
        <div class="row"><button data-act="lost">My cube isn’t solved</button></div>`;
    }
  }

  // ---------- the Corners stage, told as what each piece is doing ----------
  const PART = { find: ['Find it', 'Find the corner and its space'], line: ['Line it up', 'Get the corner above its space'], tip: ['Tip it', 'Tip the corner over'], in: ['Put it in', 'Put the corner in its space'], out: ['Lift it out', 'Lift the stuck corner out'], home: ['Done', 'That’s it done'] };
  const LEVELS = [['show', 'Show me'], ['clue', 'Give me a clue'], ['try', 'Let me try']];
  const noodleButton = () => (window.Noodle ? `<button data-act="noodle" class="pill" aria-pressed="${S.noodle}">${S.noodle ? 'Noodle on' : 'Noodle off'}</button>` : '');
  const allSteps = (id, at = -1) => `<details><summary>Read all the steps</summary>${stepList(id, at)}</details>`;
  const speech = words => (S.noodle && window.Noodle ? `<div class="chat"><span class="noodle">${Noodle.SVG}</span><p>${words}</p></div>` : `<p>${words}</p>`);
  // the idea of the stage, then the three things you do for every corner
  const story = id => { const K = Cases.STAGE[id]; return `${speech(rich(K.idea))}<ol class="big">${K.parts.map(([a, b], i) => `<li><strong>${a}</strong><span>${rich(b)}</span>${K.show && i === 1 ? '<div class="cases" data-pics></div>' : ''}</li>`).join('')}</ol>`; };
  // each turn beside what it's for; on the Clue level the turn itself stays hidden until it's been shown
  const why = (list, at) => `<div class="why">${list.map(({ i, m, w }) => { const now = i === at, hide = S.level === 'clue' && !learn?.item && m[0] !== 'y' && (i > at || (now && !S.held)); return `<button data-go="${i}" class="${i < at ? 'was' : now ? 'is' : ''}"${now ? ' aria-current="step"' : ''}><b>${hide ? '?' : moveLabel(m)}</b><span>${rich(w)}</span></button>`; }).join('')}</div>`;
  function storyPanel(t, mine) {
    const x = t.step, id = sol.stages[t.si].id, own = ticks.map((q, i) => ({ q, i })).filter(o => o.q.step === x), parts = [...new Set(own.map(o => o.q.part))].filter(p => p !== 'home'), rows = own.filter(o => o.q.part === t.part && o.q.why).map(o => ({ i: o.i, m: o.q.m, w: o.q.why }));
    $('body').innerHTML = `<p class="kick"><span>${cap(x.pieces)}</span>${learn ? '<span class="tag">Example cube</span>' : ''}${voiceButton()}${noodleButton()}</p>
      <ol class="parts">${parts.map(p => `<li><button data-go="${own.find(o => o.q.part === p).i}" class="${p === t.part ? 'is' : own.find(o => o.q.part === p).i < S.pos ? 'was' : ''}"${p === t.part ? ' aria-current="step"' : ''}>${PART[p][0]}</button></li>`).join('')}</ol>
      <h2>${t.part === 'home' ? (x.out ? 'It’s out' : 'It’s home!') : PART[t.part][1]}</h2>
      ${x.reps && t.part === 'in' ? chips(x) : rows.length ? why(rows, S.pos) : ''}
      ${t.part === 'in' && !x.reps ? '<p class="note">To remember it: lift, slide, lower.</p>' : ''}
      <h3>How much help do you want?</h3>${seg('level', LEVELS)}
      ${allSteps(id, t.at)}${kindsButton}${snags(id)}<div class="row">${mine}</div>`;
  }

  // ---------- Let me try: turn the cube on screen, without touching the real one ----------
  let trial = null;
  const trying = t => S.level === 'try' && !!t.part && !learn?.item;
  const PAD = [['U', 'Top ←'], ["U'", 'Top →'], ['R', 'Right ↑'], ["R'", 'Right ↓'], ['F', 'Front ↻'], ["F'", 'Front ↺'], ['y', 'Cube ←'], ["y'", 'Cube →']], LOW = ['DF', 'DR', 'DB', 'DL', 'DFR', 'DFL', 'DBL', 'DBR'];
  const isHome = (st, k) => C.at(st, k).every((x, i) => x === st[C.centre(k[i])]);
  // where things stand: is the corner in, is anything else out of place, and what's worth saying about it
  function trialNow() {
    const { st, space, piece, out, kept } = trial, W = st[31], at = C.CORNERS.find(k => C.same(C.at(st, k), piece)), safe = kept.every(p => LOW.some(k => C.same(C.at(st, k), p) && isHome(st, k))), n = trial.past.filter(p => p[2][0] !== 'y').length;
    const up = !!space && !['DFR', 'DFL', 'DBL', 'DBR'].some(k => C.same(C.slot[k], space)), inside = !!space && C.same(C.slot[at], space);
    if (out ? at[0] === 'U' && safe : inside && !up && isHome(st, at) && safe) return { won: true, say: out ? 'You got it out! Now it can go in the normal way.' : `You did it! That corner’s home, in ${plural(n)}.` };
    if (!trial.past.length) return { say: out ? 'Your go! This corner is stuck. Can you lift it out to the top?' : 'Your go! Can you put this corner in its space? Your real cube stays as it is.' };
    if (out) return { say: at[0] === 'U' ? 'It’s on top. Move it out of the way, then put the {W} layer back together.' : !safe ? 'The {W} layer has come apart for a moment. Put it back together, or undo.' : at === 'DFR' ? 'It’s at the front-right. Now lift it up to the top.' : 'First turn the whole cube until that corner is at the front-right.' };
    if (inside) return up ? { say: 'It’s in its space. Now lower it back down.' } : isHome(st, at) ? { bad: true, say: 'Oh no! That corner’s home, but something else has moved. Undo a few turns.' } : { bad: true, say: 'Oh no! It’s in its space, but {W} isn’t underneath. Undo a few turns and try another way.' };
    if (up) return { say: 'The space is up. Now slide the corner in.' };
    if (!safe) return { say: 'The {W} layer has come apart for a moment. Put it back together, or undo.' };
    if (at === 'UFR' && C.same(space, C.slot.DFR)) return { say: { U: 'It’s above its space, but {W} faces up. Can you tip it over first?', F: 'It’s right above its space, and {W} faces you. Which side will you lift?', R: 'It’s right above its space, and {W} faces right. Which side will you lift?' }['UFR'[C.at(st, at).indexOf(W)]] };
    return { say: C.same(space, C.slot.DFR) ? 'Its space is at the front-right. Now get the corner right above it.' : 'First turn the whole cube until its space is at the front-right.' };
  }
  const trialGlow = () => [{ piece: trial.piece }, ...(trial.space ? [{ space: trial.space }] : [])];
  function drawTrial() {
    pause(true); S.pos = stepStart(S.pos); S.held = false; const t = tick(), x = t.step;
    if (trial?.step !== x) {
      const st = t.st, piece = x.focus[0], W = st[31], sp = x.out ? null : ['DFR', 'DFL', 'DBL', 'DBR'].find(k => C.same([...k].map(f => st[C.centre(f)]), piece));
      trial = { step: x, st, piece, out: !!x.out, space: sp && C.slot[sp], past: [], kept: LOW.filter(k => isHome(st, k)).map(k => C.at(st, k)) };
    }
    const now = trialNow(), id = sol.stages[t.si].id; trial.won = !!now.won; document.body.classList.add('trial');
    view.stop(); Object.assign(view, { state: trial.st, glow: trialGlow(), focus: S.spot ? [trial.piece, ...trial.kept] : null, arrow: null, marks: [], letters: S.letters, label: 'Front' });
    if (lastStep !== trial) { lastStep = trial; view.moved = false; view.look(CubeView.REST.yaw, CubeView.REST.pitch); $('body').scrollTop = 0; } view.draw();
    aim('corner', id, centresOf(t.st), undefined, [], ticks.find((q, i) => i > S.pos && (q.si > t.si || q.kind === 'end'))?.st);
    railFor(t); tellTick(trial.told?.say === now.say ? trial.told : (trial.told = now), rich(now.say)); again.hidden = true; mood(now.bad ? 'dead' : now.won ? 'happy' : '');
    const y = $('body').scrollTop;
    $('body').innerHTML = `<p class="kick"><span>${cap(x.pieces)}</span>${learn ? '<span class="tag">Example cube</span>' : ''}${voiceButton()}${noodleButton()}</p><h2>${now.won ? 'You did it!' : 'Your go'}</h2>
      ${now.won ? `<div class="stack">${learn ? `<button data-act="trynext" class="go">${ticks.some((q, i) => i > S.pos && q.si === t.si && q.step && q.step !== x) ? 'Try the next one' : 'That’s the last one. Carry on'}</button>` : '<button data-act="tryreal" class="go">Now do it on my cube</button>'}<button data-act="tryagain">Do that one again</button></div>`
        : `<div class="pad">${PAD.map(([m, w]) => `<button data-turn="${m}" aria-label="${m[0] === 'y' ? w : `${glyph(m)}. ${TURN[m]}`}"><b>${moveLabel(m)}</b><span>${w}</span></button>`).join('')}</div><div class="row"><button data-act="tryundo"${trial.past.length ? '' : ' disabled'}>Undo</button><button data-act="tryagain"${trial.past.length ? '' : ' disabled'}>Start again</button></div>`}
      ${trial.past.length ? `<p class="soft">So far: ${trial.past.map(p => (p[2][0] === 'y' ? 'whole cube' : glyph(p[2]))).join(', ')}</p>` : ''}
      <h3>${now.won ? 'How much help do you want next?' : 'Stuck? Pick more help'}</h3>${seg('level', LEVELS)}${allSteps(id)}`; $('body').scrollTop = y;
    drawWays(); drawCrumbs(); if (learn?.mine) S.partway = 0; save();
  }
  async function tryTurn(m) {
    if (!trial || trial.won) return; view.stop(); Object.assign(view, { state: trial.st, glow: trialGlow() }); const mine = trial;
    trial.past.push([trial.st, trial.space, m]); trial.st = C.apply(trial.st, m); if (trial.space) trial.space = C.carry(trial.space, m);
    if (await view.play(m, SPEED[S.speed] * 0.6) && trial === mine) drawTrial();
  }

  // ---------- Noodle ----------
  const snake = Object.assign(document.createElement('div'), { id: 'noodle', className: 'noodle' }); snake.innerHTML = window.Noodle ? Noodle.SVG : ''; q('.field').append(snake);
  // on a stage's opening page Noodle is in the panel, so not beside the cube as well
  function mood(m = '') { const t = tick(); document.body.classList.toggle('with-noodle', !!window.Noodle && S.noodle && !(t?.kind === 'intro' && !t.empty)); snake.classList.toggle('dead', m === 'dead'); snake.classList.toggle('happy', m === 'happy'); }

  // ---------- a look round the screen: one thing at a time, lit up, with Noodle saying what it's for ----------
  const tour = Object.assign(document.createElement('dialog'), { id: 'tour' }); tour.setAttribute('aria-label', 'A look round'); tour.innerHTML = '<div class="spot"></div><div class="card"></div>'; document.body.append(tour);
  let stops = [], stop = 0, after = null;
  const STOPS = [
    ['#cube', () => `This is the cube. A solid outline shows the piece to look at.${(view.glow || []).some(g => g.space) ? ' A dashed outline shows the space it belongs in.' : ''} Drag the cube to see its other sides.`],
    ['#now', () => `${S.noodle ? 'I tell you what to do down here' : 'What to do is written here'}, one instruction at a time.`],
    ['#next', () => 'Press this big button to go on. If there’s a turn to do, the cube shows it first, then waits until you’ve done it on yours.'],
    ['#prev', () => 'Missed something? Back takes you back one instruction. You can press it as often as you like.'],
    ['.scrub', () => 'This bar is the stage you’re in now. Drag it to go back or forward.', '#count'],
    ['#rail', () => 'These are all the stages, from start to finish. Tap one to go to it.'],
    ['#body [data-set=level]', () => 'Choose how much help you want. Start with Show me. When it gets easy, try a clue, then have a go by yourself.'],
    ['#menu', () => 'If you’re lost, open the Menu. It has all the stages, more help, the voices, and this look round.'],
  ];
  const shown = e => { const r = e?.getBoundingClientRect(); return !!r && r.width > 4 && r.height > 4; };
  const target = ([a, , b]) => { let e = q(a); if (a.includes('level')) e = e?.parentNode; return shown(e) ? [e, ...(b && shown(q(b)) ? [q(b)] : [])] : null; };
  function startTour() {
    const inPlayer = S.view === 'play' || learn?.item; after = null;
    if (!inPlayer) { // there's nothing to show yet, so open an example corner, then put everything back
      const was = { view: S.view, at: S.learnAt, level: S.level, learn: learn && { route: learn.route, si: learn.si } }; S.level = 'show';
      openLearn('daisy', 2); startExample(); const i = ticks.findIndex((t, k) => k > S.pos && t.glow?.some(g => g.space)); if (i > 0) jump(i);
      after = () => { S.level = was.level; if (was.learn) openLearn(was.learn.route, was.learn.si); else { homeView(); S.learnAt = was.at; homeView(); if (was.view === 'edit') edit(S.face); else if (was.view === 'route' && S.start) routes(S.start); } };
    }
    pause(); stops = STOPS.filter(target); stop = 0; document.body.classList.add('touring'); tour.classList.add('still'); tour.showModal(); showStop(); tour.offsetWidth; tour.classList.remove('still'); // start in place, and glide after that
  }
  function placeStop() {
    if (!tour.open) return; const els = target(stops[stop]); if (!els) return;
    const rs = els.map(e => e.getBoundingClientRect()), W = innerWidth, H = innerHeight, pad = 6, L = Math.max(4, Math.min(...rs.map(r => r.left)) - pad), T = Math.max(4, Math.min(...rs.map(r => r.top)) - pad), R = Math.min(W - 4, Math.max(...rs.map(r => r.right)) + pad), B = Math.min(H - 4, Math.max(...rs.map(r => r.bottom)) + pad);
    Object.assign(tour.querySelector('.spot').style, { left: `${L}px`, top: `${T}px`, width: `${R - L}px`, height: `${B - T}px` });
    const card = tour.querySelector('.card'), w = card.offsetWidth, h = card.offsetHeight, g = 16, mx = x => Math.max(12, Math.min(W - w - 12, x)), my = y => Math.max(12, Math.min(H - h - 12, y));
    const [x, y] = B + g + h < H ? [mx((L + R - w) / 2), B + g] : T - g - h > 0 ? [mx((L + R - w) / 2), T - g - h] : R + g + w < W ? [R + g, my((T + B - h) / 2)] : L - g - w > 0 ? [L - g - w, my((T + B - h) / 2)] : [mx((L + R - w) / 2), H - h - 12];
    Object.assign(card.style, { left: `${x}px`, top: `${y}px` });
  }
  function showStop() {
    const words = stops[stop][1](), last = stop === stops.length - 1; target(stops[stop])?.[0].closest('#body') && target(stops[stop])[0].scrollIntoView({ block: 'center' });
    tour.querySelector('.card').innerHTML = `${speech(words)}<div class="row"><button data-act="tourback"${stop ? '' : ' disabled'}>Back</button><button data-act="tournext" class="go">${last ? 'Got it' : 'Next'}</button></div><div class="foot"><span>${stop + 1} of ${stops.length}</span>${last ? '' : '<button data-act="tourend">Skip the tour</button>'}</div>`;
    placeStop(); if (moving() && !tour.classList.contains('still')) fadeIn(tour.querySelector('.chat p') || tour.querySelector('.card p'), 260); tour.querySelector('.go').focus({ preventScroll: true }); hush();
    if (canTalk()) { const s = tour.querySelector('.noodle'), me = ++talk; s?.classList.add('talking'); speak(words, () => {}).then(() => { if (me === talk) s?.classList.remove('talking'); }); }
  }
  function endTour() { if (tour.open) tour.close(); }
  tour.addEventListener('close', () => { hush(); document.body.classList.remove('touring'); S.toured = true; const f = after; after = null; if (f) f(); save(); });
  addEventListener('resize', placeStop);

  // Finish keeps one layout from the first corner to the last: which round this is, its four turns, and the instructions underneath
  function twistPanel(t, mine) {
    const x = t.step, lead = x.moves.findIndex(m => m.kind === 'alg'), n = t.m ? t.mi - lead : -1, over = !t.m && t.at > 2, round = over ? x.reps - 1 : Math.max(0, Math.floor(n / 4));
    const title = !x.reps ? 'Line up the top' : n >= 0 ? `Round ${round + 1} of ${x.reps}` : t.m ? 'Turn only the top' : ['Hold it like this', 'Find the corner', `${x.reps} rounds for this corner`][t.at] || 'That corner’s done';
    const btn = j => { const m = x.moves[lead + round * 4 + j].m, i = ticks.findIndex(k => k.step === x && k.mi === lead + round * 4 + j); return `<button data-go="${i}" class="${i < S.pos ? 'was' : i === S.pos ? 'is' : ''}" aria-label="Round ${round + 1}, turn ${j + 1}, ${glyph(m)}. ${TURN[m]}"${i === S.pos ? ' aria-current="step"' : ''}><b>${glyph(m)}</b><span>${SHORT[m]}</span></button>`; };
    return `<p class="kick"><span>${x.pieces ? cap(x.pieces) : 'Last turn'}</span>${learn && !learn.mine ? '<span class="tag">Example cube</span>' : ''}${voiceButton()}</p><h2>${title}</h2>
      ${x.reps ? `<div class="turns" style="--n:4">${[0, 1, 2, 3].map(btn).join('')}</div><p class="soft">${rich('Finish all four turns of every round. This corner’s {Y} comes up on the very last one.')}</p>` : ''}
      ${stepList('ytwist', t.at)}${snags('ytwist')}<div class="row">${mine}</div>`;
  }

  // ---------- sheets ----------
  const sheet = $('sheet');
  function openSheet(html) { pause(); $('sheetBody').innerHTML = html; if (!sheet.open) sheet.showModal(); else if (moving()) fadeIn($('sheetBody'), 200); const h = sheet.querySelector('.here'); if (h) h.scrollIntoView({ block: 'center' }); else sheet.scrollTop = 0; }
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
  const voicePicker = () => { const l = voices(), now = pickVoice(); return l.length > 1 ? `<div class="voice"><label for="voicepick">Voice</label><select id="voicepick">${l.map(v => `<option value="${voiceId(v).replace(/"/g, '&quot;')}"${v === now ? ' selected' : ''}>${voiceName(v)}</option>`).join('')}</select><button data-act="hear">Hear it</button></div>${l.some(v => !v.localService) ? '<p class="soft">Some voices need the internet. Without it, you’ll hear a built-in one.</p>' : ''}` : ''; };
  const hear = () => { pause(); hush(); speak(`${S.noodle ? 'Hi, I’m Noodle!' : 'Hello!'} Lift the space up, slide the corner in, and lower it back down.`, () => {}); };
  function settings() {
    const following = learn && !learn.example && !learn.mine;
    return `<h3>Speed</h3>${seg('speed', [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']])}
      ${following ? '' : `<h3>When playing, stop at</h3>${seg('stops', [['step', 'Each step'], ['stage', 'Each stage'], ['never', 'The end']])}${toggle('spot', 'Dim the pieces that don’t matter yet')}`}${toggle('letters', 'Show colour letters on stickers')}${synth ? toggle('voice', 'Read the instructions aloud') : ''}${voicePicker()}${window.Noodle ? toggle('noodle', 'Show Noodle the snake') : ''}
      <details><summary>What the letters mean</summary><div class="moves">${['R', "R'", 'L', "L'", 'U', "U'", 'F', "F'", 'D', "D'", 'M', 'R2'].map(m => `<b>${glyph(m)}</b><span>${TURN[m]}</span>`).join('')}<b>${SPIN.replace('<svg', '<svg width="20" height="20"')}</b><span>Turn the whole cube in your hands. No layers move.</span></div></details>`;
  }
  function lostSheet() {
    let i = S.held ? S.pos : S.pos - 1; while (i > 0 && ticks[i].kind === 'say') i--; const p = ticks[i], m = p && p.kind === 'move' ? p.m : null;
    const slip = m && m[0] !== 'y' && m[1] !== '2' ? `<h3>Turned the last one the wrong way?</h3><p>The last turn was <b>${glyph(m)}</b>. If you did <b>${glyph(C.invert(m))}</b> by mistake, do <b>${glyph(m)}</b> twice now and you’re back on track.</p>` : '';
    openSheet(`${head('My cube looks different')}
      <h3>Check how you’re holding it</h3><p>${rich('{Y} centre on top, ')}${chip(nowState()[22])} centre facing you. If the picture has been turned round, tap Reset view.</p>${slip}
      <h3>Lost track?</h3><p>Enter the cube as it is now, and I’ll work out the rest from there. Nothing you’ve finished is wasted.</p>
      <div class="stack"><button data-act="rescan" class="go">Edit from what I expected</button><button data-act="new">Enter all the colours again</button></div>`);
  }

  // ---------- entering the cube ----------
  // Each side is copied down whichever way up it's being held. Its centre says which side it is, and Cube.fit works out how the sides go together.
  const LOOK = [[0, 1.25], [-Math.PI / 2, 0.3], [0, 0.3], [0, -1.25], [Math.PI / 2, 0.3], [Math.PI, 0.3]];
  const sideOf = i => Math.floor(i / 9), squares = f => [0, 1, 2, 3, 4, 5, 6, 7, 8].map(k => f * 9 + k), blanks = f => squares(f).filter(i => S.cube[i] == null).length, sideChip = f => chip(cent(f));
  const known = r => r.cubes.length || r.near.length || !r.sure; // some real cube, or one that's been twisted by hand, still fits
  let clash = false, ties = null, undo = [];
  function edit(face = S.face) {
    pause(); aim(''); learn = null; S.start = null; trial = null; document.body.classList.remove('doing', 'trial', 'with-noodle'); S.view = 'edit'; S.face = face; ties = null; undo = []; document.body.dataset.view = 'edit';
    if (new Set(S.auto.map(sideOf)).size > 1) S.auto = []; // squares worked out one at a time by version 17
    setFace(face);
  }
  function lookAt(ms) { const [y, p] = LOOK[FACE_ORDER[S.face]]; view.look(y + (p === 0.3 ? -0.35 : 0), p, ms); }
  // once five sides are in, the sixth can usually be worked out; done afresh after every change
  function workOut() {
    S.auto.forEach(i => { S.cube[i] = null; }); S.auto = []; clash = false;
    const full = [0, 1, 2, 3, 4, 5].filter(f => !blanks(f)); if (full.length < 2 || full.length > 5) return;
    const r = C.fit(S.cube); clash = !known(r); if (clash || full.length < 5 || !r.sure || !r.cubes.length || S.byHand) return;
    const f = [0, 1, 2, 3, 4, 5].find(blanks), pics = r.cubes.map(x => squares(f).map(i => x[i])), norm = a => [0, 1, 2, 3].map(k => C.turned(a, k).join()).sort()[0];
    if (squares(f).some(i => i % 9 !== 4 && S.cube[i] != null) || new Set(pics.map(norm)).size > 1) return;
    S.auto = squares(f).filter(i => i % 9 !== 4); S.auto.forEach(i => { S.cube[i] = pics[0][i % 9]; });
  }
  function drawEdit() {
    if (ties) return drawTies();
    const f = FACE_ORDER[S.face], bad = problems?.stickers || [], mine = S.auto.includes(f * 9), only = S.cube.map((c, i) => (sideOf(i) === f ? c : null)), here = bad.filter(i => sideOf(i) === f);
    Object.assign(view, { state: only, glow: [], focus: null, arrow: null, label: '', letters: S.letters, marks: here.length ? here : mine || S.cell < 0 ? [] : [f * 9 + S.cell] }); view.stop(); view.draw();
    $('back').textContent = 'Home'; $('now').innerHTML = ''; drawCrumbs();
    const counts = COLOURS.map((_, i) => S.cube.filter(x => x === i).length), left = S.cube.filter(x => x == null).length;
    const cell = i => { const c = S.cube[f * 9 + i], fixed = i === 4 && !S.unlocked; return `<button data-cell="${i}" class="${i === S.cell && !mine ? 'sel ' : ''}${bad.includes(f * 9 + i) ? 'bad' : ''}${mine ? ' auto' : ''}" style="${c == null ? '' : `--k:${COLOURS[c].hex};`}--t:${c == null ? '#fff' : ink(c)}${fixed ? ';opacity:1' : ''}"${fixed ? ' disabled' : ''} aria-label="Row ${Math.floor(i / 3) + 1}, column ${i % 3 + 1}, ${c == null ? 'blank' : nameOf(c)}${mine ? ', worked out for you' : ''}">${S.letters && c != null ? nameOf(c)[0].toUpperCase() : ''}</button>`; };
    const mini = (F, k) => `<button data-face="${k}" class="${k === S.face ? 'on' : ''}" aria-label="${cap(nameOf(cent(F)))} side${blanks(F) ? '' : ', filled in'}"${k === S.face ? ' aria-current="true"' : ''}><span class="mini">${squares(F).map(i => { const c = S.cube[i]; return `<i class="${bad.includes(i) ? 'bad' : ''}" style="${c == null ? '' : `--k:${COLOURS[c].hex}`}"></i>`; }).join('')}</span></button>`;
    const todo = [1, 2, 3, 4, 5].map(d => (S.face + d) % 6).find(k => blanks(FACE_ORDER[k])), full = !blanks(f), autoSide = S.auto.length ? FACE_ORDER.indexOf(sideOf(S.auto[0])) : -1;
    const next = mine ? '<button data-act="check" class="go">Yes, it matches</button><button data-act="byhand">No, let me enter it</button>'
      : autoSide >= 0 ? `<button data-face="${autoSide}" class="go">Last one: check the ${nameOf(cent(FACE_ORDER[autoSide]))} side</button>`
      : !left ? `<button data-act="check" class="go">${problems ? 'Check it again' : 'All done. Work out my cube'}</button>`
      : `${todo === undefined ? '' : `<button data-face="${todo}" class="${full ? 'go' : ''}">${full ? 'Next: ' : 'Skip to '}the ${nameOf(cent(FACE_ORDER[todo]))} side</button>`}${undo.length ? '<button data-act="undo">Undo the last square</button>' : ''}`;
    $('body').innerHTML = `${problems ? problemHtml() : ''}
      <h2>Side ${S.face + 1} of 6: ${sideChip(f)}</h2>
      ${mine ? `<p>I worked this side out from the other five. Find the ${sideChip(f)} centre on your cube and compare. Any way up is fine, so turn it until it lines up.</p>`
        : `<ol><li>Find the side with the ${sideChip(f)} centre. Hold it facing you, <strong>any way up</strong>.</li><li>Keep it still and copy it, left to right, starting with the top row.</li><li>Tap each colour, or type its first letter. Backspace takes one back.</li></ol>${full ? '<p class="soft">This side’s full. To change a square, tap it, then its colour.</p>' : ''}`}
      ${clash && !problems ? '<div class="problem"><h3>One of these squares can’t be right</h3><p>Carry on anyway. Once all six sides are in, I can usually tell you exactly which one it is.</p></div>' : ''}
      <div class="paint"><div class="face"><div class="grid">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(cell).join('')}</div></div>
      <div class="pal">${[3, 0, 4, 1, 5, 2].map(i => `<button data-paint="${i}" style="--k:${COLOURS[i].hex};--t:${ink(i)}">${cap(nameOf(i))}<small>${counts[i]} of 9</small></button>`).join('')}</div></div>
      <div class="stack">${next}</div>
      <div class="faces">${FACE_ORDER.map(mini).join('')}</div>
      <p class="soft">The sides don’t have to line up with each other. I’ll work out how they fit together.</p>
      <details${S.unlocked ? ' open' : ''}><summary>Other ways to fill it in</summary><div class="stack">${toggle('unlocked', 'My cube’s centres are arranged differently')}${S.unlocked ? '<p class="soft">Tap a centre, then its real colour. The two centres swap.</p>' : ''}
      ${toggle('letters', 'Show colour letters on stickers')}<button data-act="blankface">Clear this side</button><button data-act="new">Clear the whole cube</button></div></details>`;
  }
  function problemHtml() {
    const p = problems, n = p.near && C.check(p.near, nameOf).fixable;
    const byHand = n ? `<p>Hold ${sideChip(0)} on top with ${sideChip(2)} facing you while you do this:</p><ol>${n.steps.map(x => `<li>${x.text}</li>`).join('')}</ol><button data-act="fixed">I’ve done that, carry on</button>` : '';
    return `<h2>${p.title}</h2><div class="problem"><p>${p.text}</p>${p.fix ? '<button data-act="guess" class="go">Yes, fix it for me</button>' : ''}${(p.sides || []).map(f => `<button data-face="${FACE_ORDER.indexOf(f)}">Look at the ${nameOf(cent(f))} side</button>`).join('')}${!p.fix && !p.sides ? byHand : ''}</div>${byHand && (p.fix || p.sides) ? `<details><summary>No, my cube really does look like that</summary><div class="problem"><p>Then a piece has been twisted or put back wrongly, and it needs a one-off fix.</p>${byHand}</div></details>` : ''}`;
  }
  function paint(c) {
    if (S.auto.includes(FACE_ORDER[S.face] * 9)) ACT.byhand();
    if (S.cell < 0) return;
    const base = FACE_ORDER[S.face] * 9, at = S.cell, i = base + at;
    if (at === 4) {
      if (!S.unlocked) { S.cell = 5; return drawEdit(); }
      const j = [4, 13, 22, 31, 40, 49].find(k => S.cube[k] === c), old = S.cube[i]; S.cube[i] = c; S.cube[j] = old; undo = []; workOut();
    } else {
      const was = S.cube[i]; undo.push([S.face, at, was]); S.cube[i] = c; workOut();
      const gap = [1, 2, 3, 4, 5, 6, 7, 8].map(d => (at + d) % 9).find(k => S.cube[base + k] == null); // on to the next blank
      S.cell = gap ?? -1; // a full side has no square picked, so one colour too many can't spoil it
    }
    problems = null; const y = $('body').scrollTop; drawEdit(); $('body').scrollTop = y; save();
  }
  function takeBack() {
    if (!undo.length) return; const [face, cell, was] = undo.pop(); S.cube[FACE_ORDER[face] * 9 + cell] = was; problems = null; workOut(); const moved = face !== S.face; S.face = face; S.cell = cell; const y = $('body').scrollTop; drawEdit(); $('body').scrollTop = y; if (moved) lookAt(); save();
  }
  function setFace(k, cell) { S.face = k; const f = FACE_ORDER[k], gap = [0, 1, 2, 3, 5, 6, 7, 8].find(i => S.cube[f * 9 + i] == null); S.cell = cell ?? gap ?? -1; drawEdit(); lookAt(); save(); }
  // nothing fits: look for the one square, or the two swapped squares, that would put it right, and failing that for the side to blame
  function diagnose(cube, near) {
    const hits = C.slips(cube), n = [0, 1, 2, 3, 4, 5].map(c => cube.filter(x => x === c).length), odd = n.filter(x => x !== 9).length, spot = i => `${sideChip(sideOf(i))} side, row ${Math.floor(i % 9 / 3) + 1}, square ${i % 3 + 1}`;
    if (hits.length === 1) {
      const { fix, stickers } = hits[0], one = stickers.length === 1;
      return { near, fix, stickers, title: one ? 'One square looks wrong' : odd ? 'Two squares look wrong' : 'Two squares look swapped', text: `${stickers.map(i => `${spot(i)}: you have ${chip(cube[i])}, but it should be ${chip(fix[i])}.`).join(' ')} Check ${one ? 'it' : 'them'} on your cube.` };
    }
    const some = [...new Set(hits.flatMap(h => h.stickers))];
    if (some.length && some.length < 9) return { near, stickers: some, sides: [...new Set(some.map(sideOf))], title: 'I’ve nearly found the mistake', text: 'It’s among the striped squares. Compare them with your cube.' };
    if (near) return { near, stickers: [], title: 'This cube can’t be solved by turning', text: 'All the pieces are real, but one has been twisted or put back wrongly. That happens when a cube is dropped, taken apart or knocked.' };
    const blame = [0, 1, 2, 3, 4, 5].filter(f => known(C.fit(cube.map((c, i) => (sideOf(i) === f && i % 9 !== 4 ? null : c)))));
    const count = odd ? ` You have ${n.map((x, c) => (x > 9 ? `${x} ${nameOf(c)}` : '')).filter(Boolean).join(' and ')}, and there should be 9 of each.` : '';
    return blame.length && blame.length < 4 ? { stickers: [], sides: blame, title: blame.length === 1 ? 'One side doesn’t fit' : 'Something doesn’t fit', text: `The other sides go together, so the mistake is probably on ${blame.length === 1 ? 'this one' : 'one of these'}. Compare it with your cube, square by square.${count}` }
      : { stickers: [], sides: [], title: 'The sides don’t fit together yet', text: `There’s probably a mistake on more than one side.${count} Tap each small picture and compare that side with your cube. Any way up is fine.` };
  }
  function checkCube() {
    const r = C.fit(S.cube); problems = null;
    if (r.cubes.length > 1) { ties = r.cubes; return drawTies(); }
    if (r.cubes.length) return settle(r.cubes[0]);
    S.auto = []; problems = diagnose(S.cube, r.near[0]); const at = problems.stickers[0]; if (at !== undefined) { S.face = FACE_ORDER.indexOf(sideOf(at)); S.cell = at % 9; } else if (problems.sides?.length) S.face = FACE_ORDER.indexOf(problems.sides[0]);
    drawEdit(); lookAt(); $('body').scrollTop = 0; save();
  }
  function settle(cube) { S.cube = cube.slice(); S.auto = []; S.byHand = false; ties = problems = null; clash = false; undo = []; S.scramble = null; routes(S.cube); }
  // a few nearly solved cubes fit together in more than one way: ask about the square that tells them apart best
  function drawTies() {
    const at = [...squares(2), ...squares(0), ...squares(1)].concat([...squares(5), ...squares(4), ...squares(3)]).map(i => [i, new Set(ties.map(s => s[i])).size]).sort((a, b) => b[1] - a[1])[0][0], f = sideOf(at), k = at % 9;
    Object.assign(view, { state: ties[0].map((c, i) => (ties.every(s => s[i] === c) ? c : null)), glow: [], focus: null, arrow: null, label: 'Front', letters: S.letters, marks: [at] }); view.stop(); view.look(f === 4 ? -CubeView.REST.yaw : f === 5 ? Math.PI - CubeView.REST.yaw : CubeView.REST.yaw, f === 3 ? -0.5 : CubeView.REST.pitch); view.draw();
    $('back').textContent = 'Home'; $('now').innerHTML = ''; drawCrumbs();
    $('body').innerHTML = `<h2>One last question</h2><p>Your sides fit together in ${ties.length} different ways, so I need to know one more colour.</p><ol><li>Hold the cube with ${sideChip(0)} on top and ${sideChip(2)} facing you.</li><li>Find the outlined square. It’s on the ${sideChip(f)} side.</li><li>Tap its colour.</li></ol>
      <div class="picks">${[...new Set(ties.map(s => s[at]))].map(c => `<button data-tie="${at}:${c}"><strong>${chip(c, true)}</strong></button>`).join('')}</div><div class="row"><button data-act="again">Go back to the sides</button></div>`; $('body').scrollTop = 0;
  }

  // ---------- choosing a route ----------
  const plural = n => `${n} turn${n === 1 ? '' : 's'}`;
  let options = {}, left = null; // `left` is the solve that was going on before coming back to this page
  function routes(state) {
    left = S.view === 'play' && !learn && S.pos ? { pos: S.pos, held: S.held, route: S.route, short: S.short, start: S.start } : left?.start.join() === state.join() ? left : null;
    pause(); aim(''); learn = null; S.start = state.slice(); S.pos = 0; S.held = false; trial = null; document.body.classList.remove('doing', 'trial', 'with-noodle'); S.view = 'route'; document.body.dataset.view = 'route'; drawRoutes(); save();
  }
  function drawRoutes() {
    Object.assign(view, { state: S.start, glow: [], focus: null, arrow: null, marks: [], label: 'Front', letters: S.letters }); view.stop(); view.look(CubeView.REST.yaw);
    $('back').textContent = 'Edit'; $('now').innerHTML = ''; drawCrumbs();
    if (C.isSolved(S.start)) { $('body').innerHTML = '<h2>This cube is already solved</h2><p>Give it a scramble and come back, or practise on one of ours.</p><div class="stack"><button data-act="practise" class="go">Practise on a scramble</button><button data-act="new">Enter another cube</button></div>'; return; }
    const near = S.scramble ? null : Solver.rescue(S.start, { oneTrick: S.oneTrick });
    options = Object.fromEntries(Object.keys(ROUTES).map(k => [k, Solver.solve(S.start, k, { oneTrick: S.oneTrick }).turns])); const max = Math.max(...Object.values(options));
    const done = Solver.solve(S.start, S.route, { oneTrick: S.oneTrick }).stages, from = done.findIndex(g => g.steps.length);
    $('body').innerHTML = `${left ? '<div class="stack"><button data-act="carrysolve" class="go">Carry on where I was</button></div>' : ''}${near ? `<h2>There’s a short way back</h2><p>Your cube only came apart near the end. ${near.turns === near.back ? `${plural(near.turns)} will finish it.` : `${plural(near.back)} will put the bottom two layers back together, and then the last stages finish it. That’s ${plural(near.turns)} in all, and you don’t start again.`}</p><p>Hold it with ${chip(cent(0))} on top and ${chip(cent(2))} facing you. It should look just like the picture. If it does, tap the button.</p><div class="stack"><button data-act="short" class="go">Show me the way back</button></div>` : S.scramble ? '' : `<h2>Your cube is fine</h2><p>It can be solved. ${from > 0 ? `The first ${from === 1 ? 'stage is' : `${from} stages are`} already done, so you’ll start at ${STAGES[done[from].id].name}.` : 'I’ll show you every turn from here.'} Hold it with ${chip(cent(0))} on top and ${chip(cent(2))} facing you. It should look just like the picture.</p>`}${S.scramble ? `<h3>Scramble a solved cube to match</h3><p>Hold ${chip(cent(0))} on top and ${chip(cent(2))} facing you, then do these turns. Or just watch.</p><p class="scr">${S.scramble.map(glyph).join(' ')}</p>` : ''}
      ${near ? '<h3>Or solve it from the beginning</h3>' : S.scramble ? '<h2>How do you want to solve it?</h2>' : '<h3>Pick a way to solve it, then tap Start solving</h3>'}<div class="stack" role="radiogroup" aria-label="Route">${Object.entries(ROUTES).map(([k, r]) => `<button class="route" role="radio" data-route="${k}" aria-checked="${S.route === k}"><strong><span>${r.name}</span><span>${plural(options[k])}</span></strong><i style="--w:${options[k] / max * 100}%"></i><span>${rich(r.text)}</span></button>`).join('')}</div>
      ${S.route === 'pairs' ? '' : toggle('oneTrick', 'Repeat one set of turns for the first corners. More turns, less to remember.')}
      <div class="stack"><button data-act="start" class="${near ? '' : 'go'}">Start solving</button></div>`;
  }
  function startPlay(keep) {
    if (!keep) { S.pos = 0; S.held = false; }
    S.view = 'play'; document.body.dataset.view = 'play'; $('back').textContent = learn ? 'Back' : 'My cube'; lastStep = null; build(); if (!keep && !learn) S.pos = Math.max(0, ticks.findIndex(t => !t.empty)); show(); awake(); // begin at the first stage that needs doing
  }
  function practise() { const r = C.randomState([0, 1, 2, 3, 4, 5]); S.cube = r.state; S.auto = []; S.scramble = r.scramble; problems = null; routes(r.state); }

  // ---------- following along without entering a cube ----------
  let thumbs = [];
  const dropThumbs = () => { thumbs.forEach(v => v.ro.disconnect()); thumbs = []; };
  function openLearn(route, si = 0) {
    pause();
    if (!learn) learn = { keep: { cube: S.cube, start: S.start, scramble: S.scramble, route: S.route, pos: S.pos, held: S.held, view: resumeView } };
    else if (learn.example || learn.ret || learn.mine) { const { view: _, ...mine } = learn.keep; Object.assign(S, mine); }
    if (ROUTES[route].stages[si] === 'ytwist' && !learn.mine && !S.partway) S.twist = [null, null, null, null]; // a new cube, so ask about its corners afresh
    Object.assign(learn, { route, si, item: null, example: false, ret: null, mine: false });
    S.learnAt = { route, si }; S.view = 'learn'; document.body.dataset.view = 'learn'; ticks = []; lastStep = null;
    drawStage(); drawWays(); $('body').scrollTop = 0; save(); awake();
  }
  // ---------- finding your way round ----------
  const crumbs = Object.assign(document.createElement('nav'), { id: 'crumbs' }); crumbs.setAttribute('aria-label', 'Where you are'); $('top').prepend(crumbs); $('menu').textContent = 'Menu';
  function drawCrumbs() {
    const c = [['Home', 'data-act="gohome"']], add = (name, attr = '') => c.push([name, attr]), v = S.view;
    if (v === 'edit') add('Enter my cube');
    if (v === 'route') { add(S.scramble ? 'Practice cube' : 'My cube', S.scramble ? '' : 'data-act="editcube"'); add('Choose a way'); }
    if (v === 'learn' || (v === 'play' && learn)) {
      const id = learn.route && ROUTES[learn.route].stages[learn.example && v === 'play' ? tick().si : learn.si];
      add(`${ROUTES[learn.route].name} route`, 'data-act="menu"'); add(STAGES[id].name, learn.ret ? 'data-act="wayback"' : `data-learn="${ROUTES[learn.route].stages.indexOf(id)}"`);
      if (learn.item) add(rich(learn.item.title || learn.item.name)); else if (learn.mine) add('My corners'); else if (learn.example) add('Example', `data-go="${ticks.findIndex(t => t.si === tick().si)}"`);
    } else if (v === 'play') { add(S.scramble ? 'Practice cube' : 'My cube', 'data-act="routes"'); add(STAGES[sol.stages[tick().si].id].name, `data-go="${ticks.findIndex(t => t.si === tick().si)}"`); }
    if (v === 'play' && !learn?.item && tick().step?.pieces) add(cap(tick().step.pieces), `data-go="${stepStart(S.pos)}"`);
    crumbs.innerHTML = `<ol>${c.map(([name, attr], i) => `<li>${i === c.length - 1 || !attr ? `<span${i === c.length - 1 ? ' aria-current="page"' : ''}>${name}</span>` : `<button ${attr}>${name}</button>`}</li>`).join('')}</ol>`;
  }
  // every stage with the finished ones ticked, the places you can go, and the settings
  function menuSheet() {
    const solving = S.view === 'play', route = learn ? learn.route : S.route, own = solving && !learn, ids = own ? sol.stages.map(g => g.id) : learn ? ROUTES[route].stages : [], at = own ? tick().si : learn ? ids.indexOf(solving && !learn.mine ? sol.stages[tick().si].id : ids[learn.si]) : -1, done = S.done[route] || [];
    const row = (id, i) => { const ok = own ? i < at || !sol.stages[i].steps.length || tick().kind === 'end' : done.includes(id); return `<button ${own ? `data-stage="${i}"` : `data-learn="${i}"`} class="${i === at ? 'here' : ''}"${i === at ? ' aria-current="step"' : ''}><i aria-hidden="true">${ok ? '✓' : i + 1}</i><span>${STAGES[id].name}<small>${rich(STAGES[id].title)}</small></span>${i === at ? '<em>You’re here</em>' : ok ? '<em>Done</em>' : ''}</button>`; };
    openSheet(`${head('Menu')}${ids.length ? `<h3>${own ? 'Solving my cube' : `${ROUTES[route].name} route`}</h3><div class="steps stages">${ids.map(row).join('')}</div>` : ''}
      <h3>Go to</h3><div class="row"><button data-act="gohome">Home</button><button data-act="mycubemenu">My cube</button>${own ? '<button data-act="routes">Solve it another way</button>' : ''}</div>
      <h3>Help</h3><div class="row">${solving ? '<button data-act="steps">See every step</button>' : ''}${own || learn?.mine ? '<button data-act="lost">My cube looks different</button>' : ''}<button data-act="kinds">Edges, corners and centres</button><button data-act="tour">Show me around</button></div>
      ${settings()}`); sheet.scrollTop = 0;
  }
  function drawLearnRail() {
    $('back').textContent = learn.item || learn.mine ? 'Back' : 'Home';
    drawRail(ROUTES[learn.route].stages, learn.si, 'learn', i => ((S.done[learn.route] || []).includes(ROUTES[learn.route].stages[i]) ? 100 : 0));
  }
  const kick = () => `<p class="kick"><span>Stage ${learn.si + 1} of ${ROUTES[learn.route].stages.length}, ${ROUTES[learn.route].name} route</span></p>`;
  const onward = go => (learn.si < ROUTES[learn.route].stages.length - 1 ? `<button data-learn="${learn.si + 1}" data-done="${ROUTES[learn.route].stages[learn.si]}" class="${go ? 'go' : ''}">Done. Next: ${STAGES[ROUTES[learn.route].stages[learn.si + 1]].name}</button>` : `<button data-act="home" class="${go ? 'go' : ''}">Solved it</button>`);
  function drawStage() {
    const id = ROUTES[learn.route].stages[learn.si], W = STAGES[id], K = Cases.STAGE[id]; dropThumbs();
    document.body.classList.remove('doing', 'trial', 'with-noodle'); trial = null; drawLearnRail(); drawCrumbs(); if (id === 'ytwist') return drawTwist();
    const cents = SIDES.map(cent); view.stop();
    Object.assign(view, { state: Cases.begin(id, cents), glow: [], focus: null, arrow: null, marks: [], label: 'Front', letters: S.letters });
    view.look(CubeView.REST.yaw, tilt(UNDER[id]?.[0])); view.draw(); $('now').innerHTML = '';
    aim('duo', id, cents, undefined, ['Start', 'Finish']);
    const card = (c, i) => `<button class="case" data-case="${i}"><canvas data-thumb="${i}" aria-hidden="true"></canvas><span>${rich(c.name)}</span></button>`;
    const pics = K.show ? K.show.pics(cents) : [], list = Cases.list(id), groups = [...new Set(list.map(c => c.group))];
    const cards = l => `<div class="cases">${l.map(c => card(c, list.indexOf(c))).join('')}</div>`;
    $('body').innerHTML = K.parts ? `<p class="kick"><span>Stage ${learn.si + 1} of ${ROUTES[learn.route].stages.length}, ${ROUTES[learn.route].name} route</span>${noodleButton()}</p><h2>${rich(W.title)}</h2>${story(id)}
      <div class="stack"><button data-act="example" class="go">Do one with me</button></div>
      <h3>${rich(K.pick)}</h3><p class="soft">Tap the one that looks like yours. The side colours are only examples.</p>${cards(list)}
      ${allSteps(id)}${kindsButton}${snags(id)}<div class="stack">${onward(false)}<button data-act="new">I’m stuck, let me enter my cube</button></div>`
      : `${kick()}<h2>${rich(W.title)}</h2>${speech(rich(W.goal))}${learn.si ? '' : `<h3>First, the three kinds of piece</h3>${kinds()}<h3>What to do</h3>`}<ol>${K.steps.map((x, i) => `<li>${rich(x)}${K.show?.step === i ? `<div class="cases${pics.length === 3 ? ' three' : ''}">${pics.map((p, k) => `<figure class="case"><canvas data-pic="${k}" aria-hidden="true"></canvas><figcaption>${rich(p.name)}</figcaption></figure>`).join('')}</div>` : ''}</li>`).join('')}</ol>${ASK[id] ? `<h3>${ASK[id]} on your cube?</h3>${picks(K)}` : ''}${learn.si ? kindsButton : ''}
      ${id === 'middle' ? `${bothWays()}<div class="row">${wayButton('right', 'Example: going')}${wayButton('left', 'Example: going')}</div>` : '<div class="stack"><button data-act="example">Step through it on an example</button></div>'}
      <h3>Which of these do you see?</h3>${['cross', 'direct', 'corners', 'middle', 'pairs'].includes(id) ? '<p class="soft">The side colours in the pictures are only examples.</p>' : ''}
      ${groups.map(g => { const cards = `<div class="cases">${list.map((c, i) => (c.group === g ? card(c, i) : '')).join('')}</div>`; return g ? `<details><summary><span>${rich(g)}</span></summary>${cards}</details>` : cards; }).join('')}
      ${snags(id)}
      <div class="stack">${onward(true)}<button data-act="new">I’m stuck, let me enter my cube</button></div>`;
    const spot = q('[data-pics]'); if (spot) spot.innerHTML = pics.map((p, k) => `<figure class="case"><canvas data-pic="${k}" aria-hidden="true"></canvas><figcaption>${rich(p.name)}</figcaption></figure>`).join('');
    document.querySelectorAll('[data-pic]').forEach(cv => thumbs.push(new CubeView(cv, COLOURS, { state: pics[cv.dataset.pic].state, glow: pics[cv.dataset.pic].glow, shadow: false, letters: S.letters, scale: 1.1 })));
    thumbs.push(...drawKinds($('body')));
    document.querySelectorAll('[data-thumb]').forEach(cv => { const c = list[cv.dataset.thumb]; thumbs.push(new CubeView(cv, COLOURS, { state: Cases.start(id, c, [0, 1, 2, 3, 4, 5].map(cent)), glow: c.why ? caseGlow(c, cents) : [], yaw: frontYaw(asStep(c)), pitch: c.under ? -0.5 : CubeView.REST.pitch, shadow: false, letters: S.letters, scale: 1.1 })); });
  }
  // Finish follows your own cube. With everything else done, where yellow is on the four top corners says exactly what the whole cube looks like.
  const WHERE = { UFR: 'Front-right', UFL: 'Front-left', UBL: 'Back-left', UBR: 'Back-right' };
  function drawTwist() {
    const cents = SIDES.map(cent), st = Cases.twisted(cents, S.twist), todo = S.twist.indexOf(null), now = Cases.TOPS[todo], r = now ? null : C.check(st, nameOf), up = S.twist.every(x => x === 0);
    aim(''); view.stop(); $('now').innerHTML = '';
    Object.assign(view, { state: st, glow: [], focus: null, arrow: null, marks: now ? C.slot[now] : [], label: 'Front', letters: S.letters });
    view.look({ UFL: -CubeView.REST.yaw, UBL: CubeView.REST.yaw + Math.PI, UBR: Math.PI - CubeView.REST.yaw }[now] ?? CubeView.REST.yaw, CubeView.REST.pitch); view.draw();
    const row = (n, i) => `<div class="${n === now ? 'on' : ''}" role="group" aria-label="${WHERE[n]} corner"><strong>${WHERE[n]}</strong>${['On top', `${chip(cents['URFDLB'.indexOf(n[1])], true)} side`, `${chip(cents['URFDLB'.indexOf(n[2])], true)} side`].map((x, k) => `<button data-twist="${i}:${k}" aria-pressed="${S.twist[i] === k}">${x}</button>`).join('')}</div>`;
    const next = now ? `<p class="soft">${rich(`The picture shows the ${WHERE[now].toLowerCase()} corner. Keep {${cents[2]}} facing you and look at that corner on your cube.`)}</p>`
      : !r.ok ? `<div class="problem"><h3>Check those corners again</h3><p>Turning a cube never leaves its corners like this, so one answer is probably wrong. Start with the front-right.</p></div>${r.fixable ? `<details><summary>They’re all right</summary><p>Then a corner has been twisted by hand or knocked round. It needs a one-off fix, holding the cube the same way:</p><ol>${r.fixable.steps.map(s => `<li>${s.text}</li>`).join('')}</ol><div class="stack"><button data-act="untwist">I’ve done that, carry on</button></div></details>` : ''}`
      : up ? `<p>Then the corners are done. Turn the top until the sides match, and the cube is solved.</p><div class="stack"><button data-act="home" class="go">Solved it</button></div>`
      : `<div class="stack">${S.partway > 1 ? '<button data-act="carryon" class="go">Carry on where I left off</button><button data-act="mine">Start again from the first turn</button><button data-act="clearmine">Clear these, it’s a different cube</button>' : '<button data-act="mine" class="go">Show me the turns</button>'}</div>`;
    $('body').innerHTML = `${kick()}<h2>${rich(STAGES.ytwist.title)}</h2>${speech(rich(STAGES.ytwist.goal))}<ol><li>${rich(`Hold the cube with {Y} on top and {${cents[2]}} facing you.`)}</li><li>${rich('Check that the bottom two layers are done, and that all four sides of the {Y} cross match.')}</li><li>${rich('Tap where {Y} is on each top corner.')}</li></ol>
      <div class="twist">${Cases.TOPS.map(row).join('')}</div>${next}
      <details><summary>My lower layers are mixed up</summary><p>${S.partway > 1 ? 'That’s right if you’re part way through, so carry on where you left off. If you’ve lost your place, enter' : 'Then these corners aren’t enough to go on. Enter'} your cube, and I’ll show you a short way back.</p><div class="stack"><button data-act="new">Enter my cube</button></div></details>
      <details><summary>The turns, if you’d rather do it yourself</summary><p>One round is ${C.parse(Cases.list('ytwist')[0].alg).slice(0, 4).map(glyph).join(' ')}. Look at the corner on top, at the front-right:</p><dl>${Cases.list('ytwist').map(c => `<div><dt>${rich(c.name)}</dt><dd>${rich(c.when)}</dd></div>`).join('')}</dl></details>
      ${kindsButton}${snags('ytwist')}`;
  }
  // step through every turn on the cube those corners describe
  function startMine(pos, held = false) {
    const st = Cases.twisted(SIDES.map(cent), S.twist); learn.mine = true; learn.example = false; learn.item = learn.ret = null; dropThumbs();
    Object.assign(S, { cube: st, start: st, scramble: null, route: learn.route, pos, held }); startPlay(true);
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
    const was = S.view === 'play' ? nowState() : null;
    if (S.view === 'play') {
      const ret = { pos: S.pos, held: S.held, own: !learn }, id = sol.stages[tick().si].id;
      if (!learn) learn = { keep: { cube: S.cube, start: S.start, scramble: S.scramble, route: S.route, pos: S.pos, held: S.held, view: 'play' } };
      Object.assign(learn, { route: S.route, si: ROUTES[S.route].stages.indexOf(id), example: false, ret }); S.view = 'learn'; document.body.dataset.view = 'learn';
      if (ASK[id]) pickFrom(was, id);
    }
    if (k !== undefined) (learn.picks ||= {})[i] = k;
    openCase(i, Cases.list(caseStage())[i].first ? 0 : 1); // if the pattern has to be lined up first, start by saying how
  }
  function wayBack() {
    const { pos, held, own } = learn.ret; pause(); document.body.classList.remove('doing');
    if (own) { Object.assign(S, learn.keep); learn = null; } else Object.assign(learn, { item: null, ret: null, example: true });
    S.pos = pos; S.held = held; startPlay(true);
  }
  // a corner's picture: the corner, and the space it belongs in
  const caseGlow = (c, cents) => [{ piece: [3, 2, 1].map(k => cents[k]) }, ...(c.rest ? [] : [{ space: C.slot.DFR }])];
  function openCase(i, pos = 0) {
    pause(); const id = ROUTES[learn.route].stages[learn.si], c = Cases.list(id)[i]; dropThumbs();
    const cents = c.swapped || c.corner ? spun(SIDES.map(cent), learn.picks?.[i] || 0) : SIDES.map(cent);
    let st = Cases.start(id, c, cents); const words = x => (typeof x === 'function' ? x(cents, st) : x);
    learn.item = { ...c, ...asStep(c), i, first: words(c.first), hold: words(c.hold) }; ticks = [];
    const goal = C.applyAll(st, [...C.parse(c.alg), ...C.parse(c.rest || '')]), glow = c.why ? caseGlow(c, cents) : c.corner ? [{ piece: C.at(st, 'UFR') }] : c.swapped ? ['UF', 'UR', 'UB', 'UL'].map(n => C.at(st, n)).filter(e => c.swapped(cents).includes(e[1])).map(e => ({ piece: e, col: e[1] })) : (c.only || []).map(n => ({ piece: C.at(goal, n) })); // the pieces this picture is about
    ticks.push({ kind: 'say', si: 0, step: learn.item, st, glow, say: learn.item.first ? learn.item.first : c.under ? 'Hold your cube like this. The piece to look for is lit up, underneath.' : glow.length ? 'Hold your cube like this. The piece to look for is lit up.' : 'Hold your cube like this.' });
    let lit = glow; learn.item.moves.forEach((m, mi) => { ticks.push({ kind: 'move', si: 0, mi, step: learn.item, m: m.m, st, glow: lit, why: c.why?.[mi], say: `${c.why ? `${c.why[mi]}. ` : ''}${TURN[m.m]}` }); st = C.apply(st, m.m); lit = lit.map(q => (q.space ? { space: C.carry(q.space, m.m) } : q)); });
    ticks.push({ kind: 'end', si: 0, st, glow: lit }); S.pos = pos; S.held = false; lastStep = null; document.body.classList.add('doing'); show(); $('body').scrollTop = 0;
  }
  function drawCase() {
    const t = tick(), c = learn.item, K = Cases.STAGE[ROUTES[learn.route].stages[learn.si]], end = t.kind === 'end';
    drawLearnRail(); drawTransport(t); $('scrub').setAttribute('aria-valuetext', count.lastChild.textContent); $('next').textContent = S.held ? 'Done it' : end ? 'Done' : t.kind === 'say' ? 'Next' : 'Show the turn';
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
    $('body').innerHTML = `${kick().replace('</p>', `${voiceButton()}</p>`)}<h2>${rich(c.name)}</h2>${c.why ? `<p>${rich(c.when)}</p>${why(ticks.map((q, i) => ({ i, m: q.m, w: q.why })).filter(r => r.m), S.pos)}` : `${chips(c)}<p>${rich(c.when)}</p>`}${c.snag !== undefined ? `<div class="stack">${showSnag(caseStage(), c.snag)}</div>` : ''}<p class="note">${rich(K.until)}</p>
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
    pause(); aim(''); dropThumbs(); trial = null; document.body.classList.remove('doing', 'trial', 'with-noodle');
    if (learn) { Object.assign(S, learn.keep); learn = null; }
    if (S.view !== 'home') resumeView = S.view;
    S.view = 'home'; document.body.dataset.view = 'home'; save(); const me = ++demo;
    const canResume = S.start && resumeView === 'play', part = S.cube.filter(x => x != null).length > 6 && !canResume, at = S.learnAt, whole = !S.scramble && S.cube.every(x => x != null);
    const route = ([k, r]) => { const si = at && at.route === k && r.stages[at.si] ? at.si : 0; return `<button data-learn="${si}" data-route="${k}" class="way"><strong>${r.name}</strong><small>${si ? `Carry on at stage ${si + 1} of ${r.stages.length}` : r.short}</small></button>`; };
    $('body').innerHTML = `<h1>Cube Coach</h1>${speech(`${S.noodle && window.Noodle ? 'Hi, I’m Noodle! ' : ''}${S.toured ? '' : 'Is this your first time? I can show you around. Or '}${S.toured ? 'Pick' : 'pick'} a way to solve it and follow along with your own cube.`)}${S.toured ? '' : '<div class="row"><button data-act="tour" class="go">Show me around</button><button data-act="notour">No thanks</button></div>'}
      <div class="stack ways">${Object.entries(ROUTES).map(route).join('')}</div>
      <p>Stuck? Show me your cube’s colours and I’ll solve it from there.</p>
      <div class="row">${canResume ? '<button data-act="resume" class="go">Carry on solving my cube</button>' : ''}${whole ? `<button data-act="mycube" class="${canResume ? '' : 'go'}">Use the cube I entered</button><button data-act="new">Enter my cube again</button>` : `<button data-act="${part ? 'continue' : 'new'}" class="${part ? 'go' : ''}">${part ? 'Finish entering my cube' : 'Enter my cube'}</button>`}<button data-act="practise">Practise on a scramble</button></div>`;
    Object.assign(view, { state: C.solvedState(), glow: [], focus: null, arrow: null, marks: [], label: '', letters: false }); view.look(CubeView.REST.yaw, CubeView.REST.pitch); view.draw();
    if (CubeView.calm.matches) { view.state = C.applyAll(C.solvedState(), "R U F' L"); view.draw(); return; }
    (async () => { const seq = "R U R' U' F' L F R2 U".split(' '), all = [...seq, ...C.invertAll(seq)]; for (let i = 0; me === demo && S.view === 'home'; i++) { await wait(260); if (me !== demo || S.view !== 'home') return; if (!(await view.play(all[i % all.length], 620))) return; } })();
  }

  // ---------- events ----------
  const ACT = {
    close: () => sheet.close(), home: () => { S.learnAt = null; S.partway = 0; if (learn) S.done[learn.route] = []; homeView(); }, gohome: () => homeView(), menu: () => menuSheet(), tour: startTour, notour: () => { S.toured = true; homeView(); }, tourend: endTour, tourback: () => { stop--; showStop(); }, tournext: () => { if (stop === stops.length - 1) endTour(); else { stop++; showStop(); } }, hear: () => { restUntil = 0; hear(); }, editcube: () => edit(0),
    mycubemenu: () => { homeView(); if (S.start && resumeView === 'play') startPlay(true); else if (!S.scramble && S.cube.every(x => x != null)) ACT.mycube(); else if (S.cube.filter(x => x != null).length > 6 && !S.scramble) ACT.continue(); else ACT.new(); },
    noodle: () => { S.noodle = !S.noodle; save(); if (S.view === 'play' || learn?.item) show(); else drawStage(); },
    tryundo: () => { const p = trial.past.pop(); [trial.st, trial.space] = p; drawTrial(); }, tryagain: () => { if (trial.past.length) [trial.st, trial.space] = trial.past[0]; trial.past = []; drawTrial(); }, trynext: () => nextStep(), tryreal: () => { S.level = 'show'; show(); },
    mine: () => startMine(1), carryon: () => startMine(S.partway, S.partHeld), clearmine: () => { S.twist = [null, null, null, null]; S.partway = 0; drawStage(); save(); },
    untwist: () => { const c = SIDES.map(cent), s = C.check(Cases.twisted(c, S.twist), nameOf).fixable.state; S.twist = Cases.TOPS.map(n => C.at(s, n).indexOf(c[0])); S.partway = 0; drawStage(); save(); },
    new: () => { S.auto = []; S.byHand = false; clash = false; S.cube = blank(S.unlocked ? [0, 1, 2, 3, 4, 5].map(f => (S.start || S.cube)[f * 9 + 4]) : undefined); S.cell = 0; problems = null; S.scramble = null; edit(0); },
    continue: () => edit(S.face), mycube: () => { edit(S.face); checkCube(); }, practise, start: () => { S.short = false; startPlay(); }, short: () => { S.short = true; startPlay(); },
    guess: () => { S.cube = problems.fix; checkCube(); }, undo: takeBack, again: () => { ties = null; drawEdit(); lookAt(); },
    byhand: () => { S.auto.forEach(i => { S.cube[i] = null; }); S.auto = []; S.byHand = true; setFace(S.face, 0); }, resume: () => startPlay(true), restart: () => jump(0), carrysolve: () => { const l = left; Object.assign(S, { route: l.route, short: l.short, pos: l.pos, held: l.held }); startPlay(true); },
    check: checkCube,
    blankface: () => { const f = FACE_ORDER[S.face]; for (let i = 0; i < 9; i++) if (i !== 4) S.cube[f * 9 + i] = null; workOut(); problems = null; undo = []; setFace(S.face); },
    fixed: () => settle(C.check(problems.near, nameOf).fixable.state),
    example: () => startExample(), wayback: wayBack, replay: () => { pause(true); S.held = false; show(); forward(); },
    voice: () => { S.voice = !S.voice; toldTick = null; if (!S.voice) hush(); show(); },
    steps: stepsSheet, lost: lostSheet, kinds: kindsSheet, two: twoSheet, routes: () => routes(S.start),
    rescan: () => {
      // offer the expected position, held the way the entry screen asks for it
      const front = S.start[22]; let st = nowState();
      let spin = ['', 'y', "y'", 'y2'].find(s => { const x = C.applyAll(st, s); return x[22] === front && x[4] === S.start[4]; });
      if (spin === undefined) { st = ticks[stepStart(S.pos)].st; spin = ['', 'y', "y'", 'y2'].find(s => C.applyAll(st, s)[22] === front); }
      S.auto = []; clash = false; S.cube = C.applyAll(st, spin || ''); S.scramble = null; problems = null; S.cell = 0; edit(0);
    },
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.act) { if (d.act !== 'close' && sheet.open && !['steps', 'lost', 'kinds', 'two', 'menu', 'hear'].includes(d.act)) sheet.close(); ACT[d.act](); }
    else if (d.go !== undefined) { if (sheet.open) sheet.close(); jump(+d.go); }
    else if (d.turn) tryTurn(d.turn);
    else if (d.learn !== undefined) { if (sheet.open) sheet.close(); if (d.done) { const l = (S.done[learn.route] ||= []); if (!l.includes(d.done)) l.push(d.done); } openLearn(d.route || learn.route, +d.learn); }
    else if (d.case !== undefined) openCase(+d.case);
    else if (d.snag) { startExample(d.snag); $('body').scrollTop = 0; }
    else if (d.jump) goWay(+d.jump);
    else if (d.pick) { goWay(...d.pick.split(':').map(Number)); }
    else if (d.twist) { const [i, k] = d.twist.split(':').map(Number), y = $('body').scrollTop; if (S.twist[i] !== k) S.partway = 0; S.twist[i] = k; drawStage(); $('body').scrollTop = y; save(); }
    else if (d.way) { startExample('', d.way); $('body').scrollTop = 0; }
    else if (d.stage !== undefined) { if (sheet.open) sheet.close(); jump(ticks.findIndex(t => t.si === +d.stage)); }
    else if (d.cell !== undefined) { S.cell = +d.cell; drawEdit(); }
    else if (d.face !== undefined) setFace(+d.face);
    else if (d.paint !== undefined) paint(+d.paint);
    else if (d.tie) { const [i, c] = d.tie.split(':').map(Number); ties = ties.filter(s => s[i] === c); if (ties.length > 1) drawTies(); else settle(ties[0]); }
    else if (d.route) { S.route = d.route; const y = $('body').scrollTop; drawRoutes(); $('body').scrollTop = y; save(); }
    else if (d.set === 'level') { pause(); S.level = d.v; S.held = false; toldTick = null; show(); }
    else if (d.set) { S[d.set] = d.v; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); save(); }
  });
  // iPhones and iPads only let a page speak later on if it has already spoken during a tap
  if (synth) document.addEventListener('click', () => { if (S.voice) synth.speak(new SpeechSynthesisUtterance(' ')); }, { once: true, capture: true });
  if (synth) synth.getVoices(); // some browsers only start loading the list when asked
  document.addEventListener('change', e => {
    if (e.target.id === 'voicepick') { S.voiceId = e.target.value; restUntil = 0; save(); hear(); return; }
    const k = e.target.dataset.toggle; if (!k) return; S[k] = e.target.checked; save();
    if (k === 'voice') toldTick = null;
    if (S.view === 'edit') { if (k === 'unlocked' && !S.unlocked && S.cell === 4) S.cell = 0; drawEdit(); } else if (S.view === 'route') { const y = $('body').scrollTop; drawRoutes(); $('body').scrollTop = y; } else if (S.view === 'play' || learn?.item) show(); else if (learn) drawStage();
  });
  $('next').onclick = press;
  $('prev').onclick = backward; $('nstep').onclick = nextStep; $('pstep').onclick = prevStep; $('play').onclick = play; $('menu').onclick = menuSheet;
  $('scrub').oninput = e => { dragging = true; jump(chapter().from + Math.round(e.target.value)); dragging = false; };
  $('behind').onclick = () => { if (back || view.moved) resetLook(); else { back = true; $('behind').textContent = 'Reset view'; view.look(CubeView.REST.yaw + Math.PI); } };
  $('back').onclick = () => {
    if (learn?.ret) wayBack(); else if (learn && (learn.example || learn.item || learn.mine)) openLearn(learn.route, learn.si);
    else if (S.view === 'play') routes(S.start); else if (S.view === 'route') edit(0); else homeView();
  };
  document.addEventListener('keydown', e => {
    if (S.view === 'edit' && !ties && !sheet.open && !e.ctrlKey && !e.metaKey && !e.altKey) { // copy a side by typing: a letter for each colour, arrows to move
      const c = COLOURS.findIndex(x => x.name[0].toLowerCase() === e.key.toLowerCase()), step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[e.key], shut = S.auto.includes(FACE_ORDER[S.face] * 9);
      if (e.key === 'Enter' && !e.target.closest('button,summary,input')) { e.preventDefault(); $('body').querySelector('.stack .go')?.click(); } else if (c >= 0 && !shut && !e.repeat) { e.preventDefault(); paint(c); } else if (e.key === 'Backspace') { e.preventDefault(); takeBack(); }
      else if (step && !e.target.matches('input')) { e.preventDefault(); let k = S.cell < 0 ? 0 : S.cell + step; if (k === 4 && !S.unlocked) k += step; if (k >= 0 && k < 9) { S.cell = k; drawEdit(); } }
      return;
    }
    if (tour.open) { if (e.key === 'ArrowRight') tour.querySelector('.go').click(); else if (e.key === 'ArrowLeft' && stop) ACT.tourback(); return; }
    if (!(S.view === 'play' || learn?.item) || sheet.open || e.target.matches('input')) return;
    if (trial) { if (e.key === 'Backspace' && trial.past.length) { e.preventDefault(); ACT.tryundo(); } return; }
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
