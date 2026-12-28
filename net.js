// Friends' packets through a relay (game/src/net/wires.blood says what is sent): fetched only when a room is opened. Everything that leaves is sealed with a key out of the room's code; a relay sees neither the code nor a word of it.
const enc = new TextEncoder();
export class Net {
  constructor(say) { this.say = say; this.lines = []; this.last = Promise.resolve(); this.round = 0; }
  wake(code) {
    const round = ++this.round, mine = () => round === this.round;
    this.key = (async () => {
      const raw = await crypto.subtle.importKey('raw', code, 'PBKDF2', false, ['deriveBits']), b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('stagfall-together-1'), iterations: 120000 }, raw, 384));
      const k = await crypto.subtle.importKey('raw', b.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']); if (mine()) this.say(3, 0, b.slice(32)); return k;
    })(); this.key.catch(() => {});
  }
  open(i, url) {
    this.shut(i); let w; try { w = new WebSocket(url, 'mqtt'); } catch { return this.say(1, i); } this.lines[i] = w; w.binaryType = 'arraybuffer'; const mine = () => this.lines[i] === w;
    w.onopen = () => mine() && this.say(0, i); w.onmessage = (m) => { if (!mine() || typeof m.data === 'string') return; const b = new Uint8Array(m.data); for (let k = 0; k < b.length; k += 16000) this.say(2, i, b.subarray(k, k + 16000)); };
    w.onclose = () => { if (mine()) { this.lines[i] = null; this.say(1, i); } };
  }
  shut(i) { const w = this.lines[i]; this.lines[i] = null; if (w) { w.onopen = w.onmessage = w.onclose = null; w.close(); } }
  put(i, head, body) { this.last = this.last.then(async () => {
    const w = this.lines[i]; if (w?.readyState !== 1 || w.bufferedAmount > 60000) return; if (!body.length) return w.send(head); // (a way that is choked: what is lost is sent again later)
    const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await this.key, body)), o = new Uint8Array(head.length + 13 + c.length); o.set(head); o[head.length] = 1; o.set(iv, head.length + 1); o.set(c, head.length + 13); if (w.readyState === 1) w.send(o);
  }).catch(() => {}); }
  async opens(b) { try { if (b[0] === 1 && b.length > 29) this.say(4, 0, new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(1, 13) }, await this.key, b.subarray(13)))); } catch {} } // (not ours, or not with this code)
  rest() { this.round++; const l = this.lines.length; this.last = this.last.then(() => { for (let i = 0; i < l; i++) this.shut(i); }); }
}
