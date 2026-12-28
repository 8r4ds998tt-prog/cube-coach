// node tests/icons.js  -- draws the Home Screen icons
const zlib = require('zlib'), fs = require('fs'), path = require('path'), out = path.join(__dirname, '../icons'); fs.mkdirSync(out, { recursive: true });
const X = [0.866, 0.5], Z = [-0.866, 0.5], Y = [0, 1], R = 0.335, hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const P = { y: '#ffd500', o: '#ff7a00', g: '#00a550', w: '#ffffff', r: '#d3132b', b: '#0a55d0' };
const FACES = [{ a: X, b: Z, o: [0, -1], c: 'ywy yyb ryy' }, { a: X, b: Y, o: [-0.866, -0.5], c: 'ggw gog rgg', k: 0.95 }, { a: [0.866, -0.5], b: Y, o: [0, 0], c: 'oob oro yoo', k: 0.86 }].map(f => ({ ...f, c: f.c.replace(/ /g, '') }));
function px(u, v) { // u,v in -0.5..0.5
  const x = u / R, y = (v - 0.0) / R;
  for (const f of FACES) {
    const dx = x - f.o[0], dy = y - f.o[1], det = f.a[0] * f.b[1] - f.a[1] * f.b[0], s = (dx * f.b[1] - dy * f.b[0]) / det, t = (f.a[0] * dy - f.a[1] * dx) / det;
    if (s < -0.012 || t < -0.012 || s > 1.012 || t > 1.012) continue;
    const i = Math.min(2, Math.max(0, Math.floor(s * 3))), j = Math.min(2, Math.max(0, Math.floor(t * 3))), a = Math.abs(s * 3 - i - 0.5), b = Math.abs(t * 3 - j - 0.5), h = 0.42, r = 0.12;
    const qx = Math.max(0, a - h + r), qy = Math.max(0, b - h + r);
    if (Math.hypot(qx, qy) <= r) return hex(P[f.c[j * 3 + i]]).map(v => v * (f.k || 1));
    var body = true;
  }
  return body ? [22, 19, 28] : [203, 184, 240];
}
const crcT = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length, 0); b.copy(o, 4); o.writeUInt32BE(crc(b), b.length + 4); return o; };
for (const n of [180, 192, 512]) {
  const raw = Buffer.alloc(n * (n * 3 + 1)), q = 4;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const s = [0, 0, 0]; for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) px((x + (i + 0.5) / q) / n - 0.5, (y + (j + 0.5) / q) / n - 0.5).forEach((v, k) => { s[k] += v; });
    s.forEach((v, k) => { raw[y * (n * 3 + 1) + 1 + x * 3 + k] = Math.round(v / q / q); });
  }
  const h = Buffer.alloc(13); h.writeUInt32BE(n, 0); h.writeUInt32BE(n, 4); h[8] = 8; h[9] = 2;
  fs.writeFileSync(path.join(out, `icon-${n}.png`), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}
