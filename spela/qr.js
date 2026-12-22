// QR version 4-L, byteläge, mask 0. Räcker till 78 tecken.
export function qr(text) {
  const data = new TextEncoder().encode(text), N = 33, bits = [];
  if (data.length > 78) throw Error("för lång");
  const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push(v >> i & 1); };
  put(4, 4); put(data.length, 8); data.forEach(b => put(b, 8)); put(0, Math.min(4, 640 - bits.length)); while (bits.length % 8) bits.push(0);
  const cw = []; for (let i = 0; i < bits.length; i += 8) cw.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  for (let p = 0xec; cw.length < 80; p ^= 0xfd) cw.push(p);
  const exp = [], log = []; for (let i = 0, x = 1; i < 255; i++) { exp[i] = x; log[x] = i; x <<= 1; if (x > 255) x ^= 0x11d; }
  const mul = (a, b) => a && b ? exp[(log[a] + log[b]) % 255] : 0;
  let gen = [1]; for (let i = 0; i < 20; i++) { const g = Array(gen.length + 1).fill(0); gen.forEach((c, j) => { g[j] ^= c; g[j + 1] ^= mul(c, exp[i]); }); gen = g; }
  const rem = [...cw, ...Array(20).fill(0)]; for (let i = 0; i < 80; i++) { const f = rem[i]; gen.forEach((c, j) => rem[i + j] ^= mul(c, f)); }
  const all = [...cw, ...rem.slice(80)].flatMap(b => [7, 6, 5, 4, 3, 2, 1, 0].map(i => b >> i & 1));
  const m = Array.from({ length: N }, () => Array(N).fill(null));
  const finder = (r, c) => { for (let y = -1; y < 8; y++) for (let x = -1; x < 8; x++) if (m[r + y]?.[c + x] !== undefined) { const d = Math.max(Math.abs(y - 3), Math.abs(x - 3)); m[r + y][c + x] = +(d !== 2 && d < 4); } };
  finder(0, 0); finder(0, N - 7); finder(N - 7, 0);
  for (let y = -2; y < 3; y++) for (let x = -2; x < 3; x++) m[26 + y][26 + x] = +(Math.max(Math.abs(y), Math.abs(x)) !== 1);
  for (let i = 8; i < N - 8; i++) m[6][i] = m[i][6] = +(i % 2 === 0);
  const f = [..."111011111000100"].map(Number);
  for (let i = 0; i < 15; i++) {
    const [y, x] = i < 6 ? [8, i] : i < 8 ? [8, i + 1] : i === 8 ? [7, 8] : [14 - i, 8]; m[y][x] = f[i];
    if (i < 7) m[N - 1 - i][8] = f[i]; else m[8][N - 15 + i] = f[i];
  }
  m[N - 8][8] = 1;
  let k = 0; for (let c = N - 1, up = true; c > 0; c -= 2, up = !up) { if (c === 6) c--; for (let i = 0; i < N; i++) { const y = up ? N - 1 - i : i; for (const x of [c, c - 1]) if (m[y][x] === null) m[y][x] = (all[k++] ?? 0) ^ +((y + x) % 2 === 0); } }
  const path = m.flatMap((r, y) => r.map((v, x) => v ? `M${x + 2} ${y + 2}h1v1h-1z` : "")).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${N + 4} ${N + 4}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h37v37H0z"/><path d="${path}"/></svg>`;
}
