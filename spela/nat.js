// Förbindelsen mellan telefonerna. Två öppna reläer används samtidigt så att det räcker att ett fungerar.
// Allt krypteras med en nyckel ur rumskoden innan det lämnar telefonen.
const RELAYS = ["wss://broker.emqx.io:8084/mqtt", "wss://broker.hivemq.com:8884/mqtt"];
const enc = new TextEncoder(), dec = new TextDecoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const str = s => { const b = enc.encode(s); return cat([b.length >> 8, b.length & 255], b); };
function packet(type, ...parts) {
  const body = cat(...parts), len = []; let n = body.length;
  do { let d = n % 128; n = n / 128 | 0; if (n) d |= 128; len.push(d); } while (n);
  return cat([type], len, body);
}
class Relay {
  constructor(url, topic, got, change) { Object.assign(this, { url, topic, got, change, up: false, dead: false }); this.open(); }
  open() {
    if (this.dead) return;
    this.buf = new Uint8Array(0); this.seen = Date.now();
    const ws = this.ws = new WebSocket(this.url, "mqtt"); ws.binaryType = "arraybuffer";
    ws.onopen = () => ws.send(packet(0x10, str("MQTT"), [4, 2, 0, 40], str("fsp" + hex(crypto.getRandomValues(new Uint8Array(9))))));
    ws.onmessage = e => { if (this.ws === ws) { this.seen = Date.now(); this.buf = cat(this.buf, new Uint8Array(e.data)); this.parse(); } };
    ws.onclose = ws.onerror = () => { if (this.ws !== ws) return; this.ws = null; this.set(false); clearInterval(this.ping); setTimeout(() => this.ws || this.open(), 1500); };
    clearInterval(this.ping);
    this.ping = setInterval(() => { if (Date.now() - this.seen > 35000) { ws.close(); ws.onclose(); } else if (ws.readyState === 1) ws.send(packet(0xc0)); }, 12000);
  }
  set(v) { if (this.up !== v) { this.up = v; this.change(); } }
  parse() {
    for (;;) {
      const b = this.buf; let i = 1, n = 0, m = 1;
      for (;;) { if (i >= b.length) return; const d = b[i++]; n += (d & 127) * m; m *= 128; if (!(d & 128)) break; if (i > 4) { this.ws.close(); return; } }
      if (b.length < i + n) return;
      const body = b.slice(i, i + n); this.buf = b.slice(i + n);
      const t = b[0] >> 4;
      if (t === 2 && body[1] === 0) this.ws.send(packet(0x82, [0, 1], str(this.topic), [0]));
      else if (t === 9) this.set(body[2] !== 128);
      else if (t === 3) { const l = body[0] << 8 | body[1]; this.got(body.slice(2 + l + (b[0] & 6 ? 2 : 0))); }
    }
  }
  send(topic, data) { if (this.up && this.ws?.readyState === 1) this.ws.send(packet(0x30, str(topic), data)); }
  end() { this.dead = true; clearInterval(this.ping); const w = this.ws; this.ws = null; w?.close(); }
}
export async function connect(code, box, onMessage, onChange) {
  const raw = await crypto.subtle.importKey("raw", enc.encode(code), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode("falskspel-webb-1"), iterations: 200000 }, raw, 512));
  const key = await crypto.subtle.importKey("raw", bits.slice(0, 32), "AES-GCM", false, ["encrypt", "decrypt"]);
  const base = "fsp1/" + hex(bits.slice(32, 48)) + "/", seen = new Set();
  const got = async data => {
    try {
      const m = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: data.slice(0, 12), additionalData: enc.encode(box) }, key, data.slice(12))));
      if (seen.has(m.n)) return; seen.add(m.n); if (seen.size > 4000) seen.clear();
      onMessage(m);
    } catch { /* inte vårt meddelande */ }
  };
  const relays = RELAYS.map(u => new Relay(u, base + box, got, () => onChange(relays.some(r => r.up))));
  return {
    async send(to, m) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const body = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(to) }, key, enc.encode(JSON.stringify({ ...m, n: hex(crypto.getRandomValues(new Uint8Array(8))) })));
      const data = cat(iv, new Uint8Array(body)); relays.forEach(r => r.send(base + to, data));
    },
    wake() { relays.forEach(r => { if (Date.now() - r.seen > 15000 || r.ws?.readyState !== 1) { const w = r.ws; r.ws = null; w?.close(); r.set(false); r.open(); } }); },
    end() { relays.forEach(r => r.end()); }
  };
}
