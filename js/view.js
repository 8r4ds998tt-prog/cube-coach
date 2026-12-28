// Draws the cube on a canvas. A turning cube is up to three slabs, each a convex block, so drawing the slabs
// far-to-near and only their front-facing sides is always correct, with no 3D library.
(function (root) {
  const C = root.Cube, S = C.STICKERS, H = 1.5, DIST = 10.5;
  const REST = { yaw: -0.6, pitch: 0.5 };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const css = v => `rgb(${v.map(x => Math.round(Math.max(0, Math.min(255, x)))).join()})`;
  const PIECE = S.map(s => S.map((t, i) => (t.p.join() === s.p.join() ? i : -1)).filter(i => i >= 0));
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const reduce = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  class CubeView {
    constructor(canvas, palette, o = {}) {
      this.cv = canvas; this.g = canvas.getContext('2d'); this.pal = palette.map(p => hex(p.hex)); this.names = palette.map(p => p.name);
      Object.assign(this, { state: C.solvedState(), yaw: REST.yaw, pitch: REST.pitch, focus: null, arrow: null, marks: [], glow: [], turn: null, scale: 1, letters: false, label: '', shadow: true }, o);
      this.ro = new ResizeObserver(() => this.draw()); this.ro.observe(canvas);
      if (o.drag) this.bindDrag();
    }
    bindDrag() {
      let last = null;
      this.cv.style.touchAction = 'none'; this.cv.style.cursor = 'grab';
      this.cv.addEventListener('pointerdown', e => { last = [e.clientX, e.clientY]; this.cv.setPointerCapture(e.pointerId); this.swing = null; });
      this.cv.addEventListener('pointermove', e => {
        if (!last) return;
        this.yaw += (e.clientX - last[0]) * 0.01; this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch + (e.clientY - last[1]) * 0.01));
        last = [e.clientX, e.clientY]; this.moved = true; this.onorbit && this.onorbit(); this.draw();
      });
      const end = () => { last = null; };
      this.cv.addEventListener('pointerup', end); this.cv.addEventListener('pointercancel', end);
    }
    // swing the camera; the cube itself doesn't turn
    look(yaw, pitch = REST.pitch, ms = 450) {
      const y0 = this.yaw, p0 = this.pitch, t0 = performance.now(), me = (this.swing = {});
      let d = (yaw - y0) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
      if (reduce.matches || ms === 0) { this.yaw = yaw; this.pitch = pitch; return this.draw(); }
      const f = now => {
        if (this.swing !== me) return;
        const t = Math.min(1, (now - t0) / ms), e = 1 - (1 - t) ** 3;
        this.yaw = y0 + d * e; this.pitch = p0 + (pitch - p0) * e; this.draw();
        if (t < 1) requestAnimationFrame(f); else { this.yaw = yaw; this.swing = null; }
      };
      requestAnimationFrame(f);
    }
    // animate one move from the current state; resolves true if it ran to the end
    play(name, ms) {
      this.stop();
      const m = C.move(name), me = (this.turn = { m, a: 0 }), t0 = performance.now(); this.same = true;
      return new Promise(res => {
        me.res = res;
        const f = now => {
          if (this.turn !== me) return;
          const t = Math.min(1, (now - t0) / ms), e = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
          me.a = e * m.turns * Math.PI / 2 * m.dir; this.draw();
          if (t < 1) requestAnimationFrame(f); else { this.state = C.apply(this.state, name); this.turn = null; this.same = true; this.draw(); res(true); }
        };
        requestAnimationFrame(f);
      });
    }
    stop() { if (this.turn) { const r = this.turn.res; this.turn = null; r(false); } }

    project(v) {
      const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      const x = v[0] * cy + v[2] * sy, z1 = -v[0] * sy + v[2] * cy, y = v[1] * cp - z1 * sp, z = v[1] * sp + z1 * cp;
      const s = this.unit * DIST / (DIST - z);
      return [this.cx + x * s, this.cy - y * s];
    }
    eye() {
      const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      return [-sy * cp * DIST, sp * DIST, cy * cp * DIST];
    }
    path(pts) { const g = this.g; g.beginPath(); pts.forEach((p, i) => { const q = this.project(p); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.closePath(); }

    draw() {
      const w = this.cv.clientWidth, h = this.cv.clientHeight, dpr = Math.min(3, root.devicePixelRatio || 1);
      if (!w || !h) return;
      this.blend();
      if (this.cv.width !== Math.round(w * dpr) || this.cv.height !== Math.round(h * dpr)) { this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr); }
      const g = this.g; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
      this.unit = Math.min(w / 5.3, h / (this.label ? 5.7 : 5.3)) * this.scale; this.cx = w / 2; this.cy = h * (this.label ? 0.475 : 0.5); this.size = [w, h];
      const eye = this.eye();
      if (this.shadow && this.pitch > 0.05) {
        g.fillStyle = 'rgba(20,10,40,.2)'; const k = 1.72;
        this.path(Array.from({ length: 28 }, (_, i) => { const a = i / 28 * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), q = 1 / (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** 0.2; return [c * q * k + 0.16, -1.62, s * q * k + 0.1]; })); g.fill();
      }
      const t = this.turn, a = t ? t.m.axis : 1;
      let slabs = [[-1, 0, 1]];
      if (t && t.m.layers.length < 3) slabs = t.m.layers[0] === 0 ? [[-1], [0], [1]] : t.m.layers[0] === 1 ? [[-1, 0], [1]] : [[-1], [0, 1]];
      if (eye[a] < -0.5) slabs.reverse(); else if (eye[a] <= 0.5 && slabs.length === 3) slabs = [slabs[0], slabs[2], slabs[1]];
      for (const L of slabs) this.slab(L, a, t && t.m.layers.includes(L[0]) && t.m.layers.includes(L[L.length - 1]) ? t.a : 0, eye);
      this.glow.filter(q => q.space).forEach(q => this.drawSpace(q.space, eye));
      if (this.arrow && !t) this.drawArrow(this.arrow, eye);
      if (this.label && this.pitch > 0) {
        const rear = Math.cos(this.yaw) < 0, p = this.project([0, -1.95, rear ? -1.75 : 1.75]); g.fillStyle = getComputedStyle(this.cv).color; g.globalAlpha = Math.max(0, Math.min(1, Math.abs(Math.cos(this.yaw)) * 2 - 0.4));
        g.font = '600 13px ui-rounded, system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(rear ? 'Back' : this.label, p[0], p[1] + 8); g.globalAlpha = 1;
      }
      const o = this.old; if (!o) return;
      const k = this.unit / o.unit, left = 1 - (performance.now() - o.t0) / 240; if (left <= 0) { this.old = null; return; }
      g.globalAlpha = left * left; g.drawImage(o.img, this.cx - o.cx * k, this.cy - o.cy * k, o.size[0] * k, o.size[1] * k); g.globalAlpha = 1;
      if (!this.due) { this.due = true; requestAnimationFrame(() => { this.due = false; this.draw(); }); }
    }
    // When the colours, outlines or arrow change, keep a copy of the last picture and fade it out over the new one.
    // A turn starting or finishing looks the same either way, so those are let through with `same`.
    blend() {
      const sig = JSON.stringify([this.state, this.glow, this.focus, this.arrow, this.marks, this.label, this.letters, !!this.turn]), was = this.sig; this.sig = sig;
      const same = this.same; this.same = false;
      if (was === undefined || was === sig || same || reduce.matches || !this.size || !this.cv.width) return;
      const img = document.createElement('canvas'); img.width = this.cv.width; img.height = this.cv.height; img.getContext('2d').drawImage(this.cv, 0, 0);
      this.old = { img, unit: this.unit, cx: this.cx, cy: this.cy, size: this.size, t0: performance.now() };
    }
    // turn a point about an axis
    spin(axis, ang) {
      const c = Math.cos(ang), s = Math.sin(ang), i1 = (axis + 1) % 3, i2 = (axis + 2) % 3;
      return v => { if (!ang) return v; const o = v.slice(); o[i1] = c * v[i1] - s * v[i2]; o[i2] = s * v[i1] + c * v[i2]; return o; };
    }
    // a dashed outline round the space a piece belongs in, until the piece is in it
    drawSpace(space, eye) {
      const t = this.turn;
      for (const i of space) {
        if (this.glows(i)) continue;
        const st = S[i], R = t && t.m.name[0] !== 'U' && t.m.layers.includes(st.p[t.m.axis]) ? this.spin(t.m.axis, t.a) : v => v, N = R(st.n), P = R(st.p.map((v, k) => (st.n[k] ? st.n[k] * H : v)));
        if (N[0] * (eye[0] - P[0]) + N[1] * (eye[1] - P[1]) + N[2] * (eye[2] - P[2]) > 0) this.sticker(st, i, R, 1, 'space');
      }
    }
    slab(L, axis, ang, eye) {
      const g = this.g, R = this.spin(axis, ang);
      const lo = L[0] - 0.5, hi = L[L.length - 1] + 0.5;
      for (const n of C.NORMAL) {
        const ax = n.findIndex(Boolean), d = n[ax], off = ax === axis ? (d > 0 ? hi : lo) : d * H;
        const mid = [0, 0, 0]; mid[ax] = off; if (ax !== axis) mid[axis] = (lo + hi) / 2;
        const N = R(n), P = R(mid);
        if (N[0] * (eye[0] - P[0]) + N[1] * (eye[1] - P[1]) + N[2] * (eye[2] - P[2]) <= 0) continue;
        const u = (ax + 1) % 3, v = (ax + 2) % 3, rng = k => (k === axis ? [lo, hi] : [-H, H]), [u0, u1] = rng(u), [v0, v1] = rng(v);
        const pt = (x, y) => { const q = [0, 0, 0]; q[ax] = off; q[u] = x; q[v] = y; return R(q); };
        const inner = ax === axis && Math.abs(off) < H;
        this.path([pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1)]);
        g.fillStyle = inner ? '#2b2733' : '#16131c'; g.fill(); g.strokeStyle = g.fillStyle; g.lineWidth = this.unit * 0.09; g.lineJoin = 'round'; g.stroke();
        if (inner) continue;
        const light = N[1] < -0.7 ? 0.95 : 0.84 + 0.16 * Math.max(0, N[0] * 0.2 + N[1] * 0.8 + N[2] * 0.56); // white has to stay white from underneath
        const mine = S.map((st, i) => i).filter(i => S[i].n === n && L.includes(S[i].p[axis]));
        mine.forEach(i => this.sticker(S[i], i, R, light)); mine.filter(i => this.glows(i)).forEach(i => this.sticker(S[i], i, R, light, true));
      }
    }
    // glow lights up the colours being talked about: { piece: its colours, col: just that one of them } or { centre: colour }.
    // { space: sticker places } marks where a piece belongs, with a dashed outline.
    // It follows the pieces themselves, so they stay lit while they're turning.
    glows(i) { return this.glow.some(q => !q.space && (q.centre !== undefined ? S[i].i === 4 && this.state[i] === q.centre : S[i].i !== 4 && (q.col === undefined || this.state[i] === q.col) && C.same(q.piece, PIECE[i].map(k => this.state[k])))); }
    // the view that shows most of what's lit up, staying as close as it can to the usual one
    bestLook(yaw) {
      const on = this.glow.map(q => q.space || S.map((_, i) => i).filter(i => { const all = this.glow; this.glow = [q]; const y = this.glows(i); this.glow = all; return y; }));
      let best = null;
      for (const [y, p] of [[yaw, REST.pitch], [-yaw, REST.pitch], [yaw, -0.5], [-yaw, -0.5], [yaw + Math.PI, REST.pitch], [Math.PI - yaw, REST.pitch], [yaw + Math.PI, -0.5], [Math.PI - yaw, -0.5]]) {
        const e = [-Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)], n = on.filter(l => l.some(i => S[i].n[0] * e[0] + S[i].n[1] * e[1] + S[i].n[2] * e[2] > 0.3)).length;
        if (!best || n > best.n) best = { n, y, p };
      }
      return [best.y, best.p];
    }
    pulse() {
      if (!this.glow.length || reduce.matches) return;
      const t0 = performance.now(), me = (this.beat = {});
      const f = now => { if (this.beat !== me) return; const t = (now - t0) / 1500; this.swell = t < 1 ? Math.sin(t * Math.PI * 2) ** 2 : 0; if (!this.turn) this.draw(); if (t < 1) requestAnimationFrame(f); };
      requestAnimationFrame(f);
    }
    sticker(st, i, R, light, glow) {
      const g = this.g, n = st.n, ax = n.findIndex(Boolean), u = (ax + 1) % 3, v = (ax + 2) % 3, h = 0.435, r = 0.13, pts = [];
      for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let k = 0; k <= 3; k++) {
        const a = (a0 + k / 3) * Math.PI / 2, q = st.p.slice(); q[ax] = n[ax] * H;
        q[u] += sx * (h - r) + Math.cos(a) * r; q[v] += sy * (h - r) + Math.sin(a) * r; pts.push(R(q));
      }
      const col = this.state[i], lit = !this.focus || st.i === 4 || this.focus.some(f => C.same(f, PIECE[i].map(k => this.state[k])));
      let rgb = col == null ? [120, 114, 132] : this.pal[col].map(x => x * light);
      if (!lit) rgb = mix(rgb, [34, 30, 42], 0.62);
      this.path(pts);
      if (glow === 'space') { const u = this.unit; g.lineJoin = 'round'; g.lineWidth = u * 0.24; g.strokeStyle = '#16131c'; g.stroke(); g.setLineDash([u * 0.2, u * 0.13]); g.lineWidth = u * 0.13; g.strokeStyle = '#fff'; g.stroke(); g.setLineDash([]); return; }
      if (glow) { const w = 0.24 + 0.14 * (this.swell || 0); g.lineJoin = 'round'; for (const [k, c] of [[w + 0.1, '#16131c'], [w, '#fff'], [0.07, '#16131c']]) { g.lineWidth = this.unit * k; g.strokeStyle = c; g.stroke(); } }
      g.fillStyle = css(rgb); g.fill();
      if (this.marks.includes(i)) { g.lineWidth = this.unit * 0.1; g.strokeStyle = '#fff'; g.stroke(); g.lineWidth = this.unit * 0.05; g.strokeStyle = '#16131c'; g.stroke(); }
      if (this.letters && col != null) {
        const q = st.p.slice(); q[ax] = n[ax] * H; const p = this.project(R(q));
        g.fillStyle = [0, 1, 3].includes(col) ? '#16131c' : '#fff'; g.font = `700 ${this.unit * 0.42}px ui-rounded, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(this.names[col][0].toUpperCase(), p[0], p[1]); g.textBaseline = 'alphabetic';
      }
    }
    // an arrow that wraps round the visible sides of the layer about to turn
    drawArrow(name, eye) {
      const m = C.move(name), g = this.g, a = m.axis, lvl = m.layers.length === 3 ? -0.5 : m.layers[0] * 0.5, O = H + 0.07; // along the gap beside the layer, so it doesn't hide the colours
      const ring = []; let n = a === 1 ? [0, 0, 1] : [0, 1, 0];
      for (let k = 0; k < 4; k++) { ring.push(n); n = C.rot(n, a, m.dir); }
      const vis = ring.map(q => q[0] * eye[0] + q[1] * eye[1] + q[2] * eye[2] > H + 0.6);
      if (!vis.some(Boolean)) return;
      let s = vis.findIndex((v, k) => v && !vis[(k + 3) % 4]); if (s < 0) s = 0;
      const run = []; for (let k = s; k < s + 4 && vis[k % 4]; k++) run.push(ring[k % 4]);
      const pt = (q, t, w = 0) => { const tan = C.rot(q, a, m.dir), o = q.map((v, k) => v * O + tan[k] * t); o[a] = lvl + w; return o; };
      const wide = m.layers.length === 3 ? 0.2 : 0.1, last = run[run.length - 1], tip = 1.22;
      const line = [], pts = run.flatMap((q, k) => [pt(q, k ? -O : -1.15), pt(q, k === run.length - 1 ? tip - 0.45 : O)]);
      pts.forEach(p => line.push(p));
      const side = w => line.map(p => { const o = p.slice(); o[a] += w; return o; });
      const heads = m.turns === 2 ? [0, -0.62] : [0];
      const shape = [...side(wide), ...side(-wide).reverse()];
      g.lineJoin = 'round';
      const paint = () => { this.path(shape); g.stroke(); heads.forEach(d => { this.path([pt(last, tip + d + 0.1), pt(last, tip + d - 0.5, wide * 3), pt(last, tip + d - 0.5, -wide * 3)]); g.stroke(); }); };
      g.strokeStyle = '#16131c'; g.lineWidth = this.unit * 0.2; paint();
      g.fillStyle = '#fff'; this.path(shape); g.fill();
      heads.slice().reverse().forEach(d => { this.path([pt(last, tip + d + 0.1), pt(last, tip + d - 0.5, wide * 3), pt(last, tip + d - 0.5, -wide * 3)]); g.strokeStyle = '#16131c'; g.lineWidth = this.unit * 0.09; if (heads.length > 1) g.stroke(); g.fill(); });
    }
  }
  CubeView.REST = REST; CubeView.calm = reduce;
  root.CubeView = CubeView;
})(window);
