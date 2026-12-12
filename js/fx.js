// WARBOARD — light particle layer. One full-screen canvas, pooled particles,
// nothing runs when nothing is alive. Effects can be switched off in settings.

const MAX = 420;
let cv, ctx, dpr = 1, running = false;
const parts = [];
const projectiles = [];
const rings = [];
export const fxState = { enabled: true, ambient: 0 };

export function initFx(canvas) {
  cv = canvas;
  ctx = cv.getContext('2d');
  const resize = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
    cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
  };
  addEventListener('resize', resize);
  resize();
}

function kick() {
  if (!running) { running = true; requestAnimationFrame(tick); }
}

let last = 0;
function tick(t) {
  const dt = Math.min(0.05, (t - (last || t)) / 1000);
  last = t;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, innerWidth, innerHeight);

  // ambient embers on the title screen
  if (fxState.ambient && fxState.enabled && parts.length < 90 && Math.random() < 0.35) {
    spawn({ x: Math.random() * innerWidth, y: innerHeight + 10, vx: (Math.random() - 0.5) * 12, vy: -20 - Math.random() * 40,
      life: 5 + Math.random() * 4, size: 1 + Math.random() * 2.2, color: Math.random() < 0.7 ? '#ffb45a' : '#b98cff', glow: true, drag: 0, gravity: -2, fade: 'inout' });
  }

  ctx.globalCompositeOperation = 'lighter';
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i];
    r.t += dt;
    const k = r.t / r.life;
    if (k >= 1) { rings.splice(i, 1); continue; }
    const e = 1 - Math.pow(1 - k, 3);
    ctx.globalAlpha = (1 - k) * r.alpha;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = r.width * (1 - k) + 0.5;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.r * e, r.r * e * r.squash, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.t += dt;
    if (p.t >= p.life) { parts.splice(i, 1); continue; }
    p.vx *= 1 - p.drag * dt; p.vy *= 1 - p.drag * dt;
    p.vy += p.gravity * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    const k = p.t / p.life;
    let a = p.fade === 'inout' ? Math.sin(k * Math.PI) : 1 - k;
    if (p.smoke) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = a * 0.5;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 + k * 2.2), 0, Math.PI * 2); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      continue;
    }
    ctx.globalAlpha = a;
    if (p.streak) {
      ctx.strokeStyle = p.color; ctx.lineWidth = p.size;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); ctx.stroke();
    } else {
      if (p.glow) {
        ctx.fillStyle = p.color; ctx.globalAlpha = a * 0.25;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 3, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = a;
      }
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
  }

  for (let i = projectiles.length - 1; i >= 0; i--) {
    const q = projectiles[i];
    q.t += dt;
    const k = Math.min(1, q.t / q.dur);
    const e = q.ease ? k * k : k;
    const x = q.x0 + (q.x1 - q.x0) * e;
    const y = q.y0 + (q.y1 - q.y0) * e - Math.sin(k * Math.PI) * (q.arc || 0);
    q.draw(ctx, x, y, q, k);
    if (fxState.enabled && q.trail) q.trail(x, y);
    if (k >= 1) { projectiles.splice(i, 1); q.done(); }
  }

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  if (parts.length || projectiles.length || rings.length || fxState.ambient) requestAnimationFrame(tick);
  else { running = false; last = 0; ctx.clearRect(0, 0, innerWidth, innerHeight); }
}

function spawn(p) {
  if (parts.length >= MAX) parts.shift();
  parts.push({ t: 0, drag: 2, gravity: 0, size: 2, life: 0.6, color: '#fff', ...p });
  kick();
}

export function ambient(on) {
  fxState.ambient = on;
  if (!on) for (let i = parts.length - 1; i >= 0; i--) if (parts[i].fade === 'inout' && parts[i].gravity < 0) parts.splice(i, 1);
  kick();
}

// ---------------------------------------------------------------- recipes

export function burst(x, y, { n = 16, color = '#ffd27a', speed = 160, life = 0.5, size = 2, gravity = 260, streak = true, glow = false, spread = Math.PI * 2, angle = 0 } = {}) {
  if (!fxState.enabled) return;
  for (let i = 0; i < n; i++) {
    const a = angle + (Math.random() - 0.5) * spread;
    const v = speed * (0.4 + Math.random() * 0.8);
    spawn({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.6 + Math.random() * 0.6), size: size * (0.6 + Math.random() * 0.8), color, gravity, streak, glow, drag: 3 });
  }
}

export function smoke(x, y, { n = 14, color = 'rgba(20,18,30,1)', spread = 26, rise = 30, size = 7, life = 0.9 } = {}) {
  if (!fxState.enabled) return;
  for (let i = 0; i < n; i++) {
    spawn({ x: x + (Math.random() - 0.5) * spread, y: y + (Math.random() - 0.5) * spread * 0.5, vx: (Math.random() - 0.5) * 30, vy: -rise * Math.random(), life: life * (0.6 + Math.random() * 0.7), size: size * (0.6 + Math.random() * 0.8), color, smoke: true, drag: 1.5 });
  }
}

export function motes(x, y, { n = 26, color = '#c9a8ff', up = 80, spread = 30, life = 1.1, size = 2 } = {}) {
  if (!fxState.enabled) return;
  for (let i = 0; i < n; i++) {
    spawn({ x: x + (Math.random() - 0.5) * spread, y: y + (Math.random() - 0.5) * spread, vx: (Math.random() - 0.5) * 40, vy: -up * (0.3 + Math.random()), life: life * (0.5 + Math.random() * 0.8), size: size * (0.5 + Math.random()), color, glow: true, drag: 1, fade: 'inout' });
  }
}

export function converge(x, y, { n = 18, color = '#c9a8ff', radius = 46, life = 0.35 } = {}) {
  if (!fxState.enabled) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = radius * (0.7 + Math.random() * 0.5);
    spawn({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: -Math.cos(a) * r / life, vy: -Math.sin(a) * r / life, life, size: 1.6, color, glow: true, drag: 0 });
  }
}

export function ring(x, y, { r = 50, color = '#fff2c4', width = 5, life = 0.45, squash = 0.42, alpha = 0.9 } = {}) {
  if (!fxState.enabled) return;
  rings.push({ x, y, r, color, width, life, squash, alpha, t: 0 });
  kick();
}

export function slashArc(x, y, size, color, flip = false) {
  if (!fxState.enabled) return;
  const n = 16;
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1);
    const a = (flip ? Math.PI : 0) + (-0.9 + k * 1.8) * (flip ? -1 : 1) - 0.6;
    spawn({ x: x + Math.cos(a) * size, y: y + Math.sin(a) * size * 0.8, vx: Math.cos(a + 1.57) * 60, vy: Math.sin(a + 1.57) * 60, life: 0.28 + k * 0.08, size: 2.6 - k, color, glow: true, drag: 4 });
  }
}

// Fires a projectile; resolves when it lands.
export function projectile(kind, x0, y0, x1, y1, dur, color) {
  return new Promise((done) => {
    const ang = Math.atan2(y1 - y0, x1 - x0);
    const q = { x0, y0, x1, y1, dur, t: 0, done, color };
    if (kind === 'arrow') {
      q.draw = (c, x, y) => {
        c.save(); c.translate(x, y); c.rotate(ang);
        c.globalAlpha = 1;
        c.strokeStyle = color; c.lineWidth = 2.2; c.beginPath(); c.moveTo(-26, 0); c.lineTo(6, 0); c.stroke();
        c.fillStyle = '#fff'; c.beginPath(); c.moveTo(10, 0); c.lineTo(2, -4); c.lineTo(2, 4); c.fill();
        c.restore();
      };
      q.trail = (x, y) => { if (Math.random() < 0.8) spawn({ x, y, vx: 0, vy: 0, life: 0.22, size: 1.6, color, glow: true }); };
    } else {
      q.draw = (c, x, y, _q, k) => {
        c.globalAlpha = 0.35; c.fillStyle = color;
        c.beginPath(); c.arc(x, y, 16, 0, Math.PI * 2); c.fill();
        c.globalAlpha = 1; c.fillStyle = '#fff';
        c.beginPath(); c.arc(x, y, 5 + Math.sin(k * 30), 0, Math.PI * 2); c.fill();
        c.fillStyle = color; c.beginPath(); c.arc(x, y, 8, 0, Math.PI * 2); c.globalAlpha = 0.7; c.fill();
      };
      q.trail = (x, y) => { spawn({ x: x + (Math.random() - 0.5) * 6, y: y + (Math.random() - 0.5) * 6, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40, life: 0.35, size: 2.2, color, glow: true, drag: 3 }); };
    }
    if (!fxState.enabled) q.trail = null;
    projectiles.push(q);
    kick();
  });
}

export function shadowTrail(x, y, color) {
  if (!fxState.enabled) return;
  spawn({ x: x + (Math.random() - 0.5) * 18, y: y + (Math.random() - 0.5) * 24, vx: 0, vy: -10, life: 0.4, size: 9, color, smoke: true, drag: 1 });
}
