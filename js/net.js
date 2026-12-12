// WARBOARD — online play.
// The two browsers talk directly (WebRTC). PeerJS's free public service only
// introduces them, and its TURN relay carries the traffic when a home network
// blocks a direct line. Only actions travel: a few bytes per move.

const PEERJS = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
const PREFIX = 'warboard-v1-';
let loading = null;

function loadPeer() {
  if (window.Peer) return Promise.resolve();
  if (!loading) {
    loading = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = PEERJS; s.onload = res; s.onerror = () => rej(new Error('Could not reach the matchmaking service.'));
      document.head.appendChild(s);
    });
  }
  return loading;
}

export function makeCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += A[Math.floor(Math.random() * A.length)];
  return s;
}

// A small wrapper with the same face for host and guest.
// handlers: { onOpen(), onMessage(msg), onClose(), onError(err) }
export class Link {
  constructor(handlers) { this.h = handlers; this.conn = null; this.peer = null; this.closed = false; }

  async host(code) {
    await loadPeer();
    this.code = code;
    const tryOpen = (attempt) => {
      this.peer = new window.Peer(PREFIX + code, { debug: 0 });
      this.peer.on('open', () => this.h.onReady?.());
      this.peer.on('connection', (c) => this.attach(c));
      this.peer.on('error', (e) => {
        // after a refresh the old id can stay reserved for a few seconds
        if (e.type === 'unavailable-id' && attempt < 8) { this.peer.destroy(); setTimeout(() => tryOpen(attempt + 1), 1500); return; }
        this.h.onError?.(e);
      });
      this.peer.on('disconnected', () => { if (!this.closed) this.peer.reconnect(); });
    };
    tryOpen(0);
  }

  async join(code) {
    this.role = 'guest';
    await loadPeer();
    this.code = code;
    this.peer = new window.Peer({ debug: 0 });
    this.peer.on('open', () => this.dial());
    this.peer.on('error', (e) => {
      if (e.type === 'peer-unavailable') { this.h.onWaiting?.(); setTimeout(() => this.dial(), 2500); return; }
      this.h.onError?.(e);
    });
    this.peer.on('disconnected', () => { if (!this.closed) this.peer.reconnect(); });
  }

  dial() {
    if (this.closed) return;
    const c = this.peer.connect(PREFIX + this.code, { reliable: true, serialization: 'json' });
    this.attach(c);
  }

  attach(c) {
    if (this.conn && this.conn.open && this.conn !== c) this.conn.close();
    this.conn = c;
    c.on('open', () => this.h.onOpen?.());
    c.on('data', (m) => this.h.onMessage?.(m));
    c.on('close', () => { if (this.conn === c) { this.h.onClose?.(); if (this.role === 'guest' && !this.closed) setTimeout(() => this.dial(), 2000); } });
    c.on('error', () => {});
  }

  send(msg) { if (this.conn && this.conn.open) { this.conn.send(msg); return true; } return false; }
  get open() { return !!(this.conn && this.conn.open); }
  destroy() { this.closed = true; try { this.peer?.destroy(); } catch {} }
}
