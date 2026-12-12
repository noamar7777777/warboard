// WARBOARD — the game shell: screens, board, input, animation playback, clock, online.
// The rules engine (rules.js) decides; this file only shows what it decided.

import { CONFIG } from './config.js?v=5';
import * as R from './rules.js?v=5';
import { defsSVG, figureSVG, TEAM } from './art.js?v=5';
import * as FX from './fx.js?v=5';
import { sfx, unlockAudio, startMusic, setVolume, vol } from './audio.js?v=5';
import { Link, makeCode } from './net.js?v=5';
import { chooseAction } from './ai.js?v=5';

const $ = (s) => document.querySelector(s);
const wait = (ms) => new Promise((r) => setTimeout(r, ms * speed()));
const speed = () => (opts.fast ? 0.55 : 1);
const opts = Object.assign({ fast: false, fx: true }, JSON.parse(localStorage.getItem('wb.opts') || '{}'));
FX.fxState.enabled = opts.fx;

const app = {
  mode: 'local',          // local | online
  mySide: 'b',            // online: the side this browser controls
  names: { b: 'Azure', r: 'Crimson' },
  timed: true,
  st: null,
  actions: [],
  clocks: { b: 0, r: 0 },
  lastTick: 0,
  busy: false,
  queue: [],
  sel: -1,
  armed: false,
  swapFirst: -1,
  last: [],
  gameNo: 0,
  link: null,
  role: null,             // host | guest
  room: null,
  rematch: { me: false, them: false },
  ended: false,
};

// ================================================================ boot
document.getElementById('defs').innerHTML = defsSVG();
FX.initFx($('#fx'));
makeStoneTextures();
buildTitle();
buildCodex();
wireSettings();
setInterval(clockTick, 100);
addEventListener('resize', () => { if (app.st) layoutBoard(); });

const params = new URLSearchParams(location.search);
const savedName = localStorage.getItem('wb.name') || '';
$('#nameInput').value = savedName;
if (params.get('room')) {
  app.room = params.get('room').toUpperCase();
  if (params.get('host') === '1') {
    // the host refreshed: bring the room back
    resumeHost();
  } else {
    $('#hostActions').classList.add('hidden');
    $('#joinActions').classList.remove('hidden');
    $('#clockSeg').closest('.field').classList.add('hidden');
    $('#joinCode').textContent = 'Room ' + app.room;
    // a guest who refreshes mid-battle goes straight back in
    if (sessionStorage.getItem('wb.guest.' + app.room)) { readMenu(); startGuest(); }
  }
}
FX.ambient(true);

function show(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  FX.ambient(id !== 'game');
}

function toast(msg, ms = 2200) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms);
}

function firstGesture() { unlockAudio(); startMusic(); }
addEventListener('pointerdown', firstGesture, { once: true });
addEventListener('keydown', firstGesture, { once: true });

// ================================================================ title
function buildTitle() {
  const L = $('#lineup');
  const left = ['assassin', 'warrior', 'archmage'].map((t, i) => figureSVG(t, 'b').replace('<svg', `<svg style="animation-delay:${0.15 + i * 0.08}s"`));
  const right = ['archmage', 'warrior', 'sniper'].map((t, i) => figureSVG(t, 'r').replace('<svg', `<svg style="animation-delay:${0.55 + i * 0.08}s"`));
  L.innerHTML = left.join('') + '<div class="vs">VS</div>' + right.join('');

  $('#clockSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    sfx('click');
    $('#clockSeg').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
  });
  $('#btnLocal').onclick = () => { readMenu(); startLocal(); };
  $('#btnAI').onclick = () => { readMenu(); startAI(); };
  $('#btnOnline').onclick = () => { readMenu(); startHost(); };
  $('#btnJoin').onclick = () => { readMenu(); startGuest(); };
  $('#btnHow').onclick = () => openOverlay('#rulesOverlay');
  $('#btnLobbyBack').onclick = () => { app.link?.destroy(); app.link = null; history.replaceState(null, '', location.pathname); show('title'); };
  $('#btnCopy').onclick = async () => {
    try { await navigator.clipboard.writeText($('#shareLink').value); toast('Link copied. Send it to your opponent.'); }
    catch { $('#shareLink').select(); document.execCommand('copy'); toast('Link copied.'); }
    sfx('click');
  };
}

function readMenu() {
  const n = $('#nameInput').value.trim().slice(0, 16);
  if (n) localStorage.setItem('wb.name', n);
  app.myName = n || 'Commander';
  app.timed = $('#clockSeg .on')?.dataset.clock !== 'none';
}

function buildCodex() {
  const order = ['minion', 'warrior', 'assassin', 'sniper', 'archmage', 'king'];
  $('#codex').innerHTML = order.map((t) => {
    const ab = CONFIG.abilities[t];
    return `<div class="c"><div class="portrait">${figureSVG(t, 'b')}</div>
      <h5>${R.PIECE_INFO[t].name}</h5>
      <div class="mv">${R.PIECE_INFO[t].moves}</div>
      <div class="pw">${ab ? `<b>${ab.name}</b> · ${ab.cost} mana. ${R.ABILITY_TEXT[t]}` : 'No power. Reach the far side and he becomes an Archmage.'}</div></div>`;
  }).join('');
}

// ================================================================ settings & overlays
function openOverlay(sel) { $(sel).classList.add('show'); sfx('click'); }
document.querySelectorAll('.overlay').forEach((o) => o.addEventListener('click', (e) => {
  if (e.target === o || e.target.matches('[data-close]')) { if (o.id !== 'endOverlay') o.classList.remove('show'); }
}));

function wireSettings() {
  $('#volMusic').value = vol.music; $('#volSfx').value = vol.sfx;
  $('#optFast').checked = opts.fast; $('#optFx').checked = opts.fx;
  $('#volMusic').oninput = (e) => setVolume('music', +e.target.value);
  $('#volSfx').oninput = (e) => setVolume('sfx', +e.target.value);
  const save = () => localStorage.setItem('wb.opts', JSON.stringify(opts));
  $('#optFast').onchange = (e) => { opts.fast = e.target.checked; save(); };
  $('#optFx').onchange = (e) => { opts.fx = e.target.checked; FX.fxState.enabled = opts.fx; document.body.classList.toggle('reduced', !opts.fx); save(); };
  document.body.classList.toggle('reduced', !opts.fx);
  $('#btnSettings').onclick = () => openOverlay('#settingsOverlay');
  $('#btnRules').onclick = () => openOverlay('#rulesOverlay');
  $('#btnResign').onclick = () => {
    if (!app.st || app.ended) return;
    $('#confirmText').textContent = app.mode === 'local' ? `${app.names[app.st.turn]} surrenders. The other army wins.` : 'Your opponent wins this battle.';
    openOverlay('#confirmOverlay');
  };
  $('#confirmYes').onclick = () => {
    $('#confirmOverlay').classList.remove('show');
    const side = app.mode === 'local' ? app.st.turn : app.mySide;
    if (app.mode === 'online') app.link.send({ t: 'resign', side });
    endGame('resign', R.other(side));
  };
  $('#btnRematch').onclick = () => requestRematch();
  $('#btnMenu').onclick = () => {
    app.link?.destroy(); app.link = null; app.st = null;
    $('#endOverlay').classList.remove('show');
    history.replaceState(null, '', location.pathname);
    $('#hostActions').classList.remove('hidden'); $('#joinActions').classList.add('hidden');
    $('#clockSeg').closest('.field').classList.remove('hidden');
    show('title');
  };
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (app.armed) { disarm(); renderAll(); } else if (app.sel >= 0) { app.sel = -1; renderAll(); } }
    if ((e.key === 'a' || e.key === 'A') && app.sel >= 0 && !e.target.matches('input')) armAbility();
  });
}

// ================================================================ starting games
function freshGame() {
  app.st = R.newGame();
  app.actions = [];
  app.clocks = { b: CONFIG.clock.minutes * 60000, r: CONFIG.clock.minutes * 60000 };
  app.sel = -1; disarm();
  app.last = [];
  app.ended = false;
  app.busy = false; app.queue = [];
  app.rematch = { me: false, them: false };
  $('#log').innerHTML = '';
  $('#endOverlay').classList.remove('show');
}

function startLocal() {
  app.mode = 'local';
  app.mySide = 'b';
  app.names = { b: 'Azure', r: 'Crimson' };
  freshGame();
  enterGame();
}

function startAI() {
  app.mode = 'ai';
  app.mySide = 'b';
  app.names = { b: app.myName, r: 'The Machine' };
  freshGame();
  enterGame();
}

function aiTurn() {
  if (app.mode !== 'ai' || app.ended || !app.st || app.st.status !== 'playing' || app.st.turn === app.mySide || app.busy) return;
  setTimeout(async () => {
    if (app.mode !== 'ai' || app.ended || app.st.turn === app.mySide) return;
    const a = chooseAction(app.st);
    if (!a) return;
    if (app.timed && app.st.ply >= 1) app.clocks[app.st.turn] += CONFIG.clock.incrementSec * 1000;
    await perform(a, true);
  }, 450 * speed());
}

function enterGame() {
  show('game');
  buildBoard();
  layoutBoard();
  syncPieces(true);
  renderAll();
  banner(app.mode === 'local' || app.mySide === 'b' ? 'BATTLE' : 'BATTLE', 'gold');
  sfx('promote');
}

// ---------------------------------------------------------------- online: host
function startHost() {
  app.mode = 'online'; app.role = 'host';
  app.room = makeCode();
  app.gameNo = 0;
  history.replaceState(null, '', `?room=${app.room}&host=1`);
  saveSession();
  openHostLink();
  $('#shareLink').value = `${location.origin}${location.pathname}?room=${app.room}`;
  $('#lobbyTitle').textContent = 'Send this link to your opponent';
  $('#lobbyStatus').textContent = 'Opening the battle room…';
  show('lobby');
}

function openHostLink() {
  app.link = new Link({
    onReady: () => { if (!app.st) $('#lobbyStatus').textContent = 'Waiting for your opponent…'; },
    onOpen: () => {},
    onMessage: onNet,
    onClose: () => netStatus('Opponent disconnected. Waiting for them to come back…'),
    onError: (e) => { $('#lobbyStatus').textContent = 'Connection problem: ' + (e.type || e.message); netStatus('Connection problem. Try refreshing.'); },
  });
  app.link.host(app.room).catch((e) => { $('#lobbyStatus').textContent = e.message; });
}

function resumeHost() {
  const s = JSON.parse(sessionStorage.getItem('wb.session.' + app.room) || 'null');
  if (!s) { history.replaceState(null, '', location.pathname); return; }
  Object.assign(app, { mode: 'online', role: 'host', myName: s.myName, timed: s.timed, gameNo: s.gameNo, names: s.names });
  openHostLink();
  if (s.actions && s.started) {
    app.mySide = hostSide();
    freshGame();
    for (const a of s.actions) { const l = R.findLegal(app.st, a); if (l) { R.apply(app.st, l); app.actions.push(l); } }
    if (s.clocks) app.clocks = s.clocks;
    enterGame();
    rebuildLog();
    netStatus('Reconnecting with your opponent…');
  } else {
    $('#shareLink').value = `${location.origin}${location.pathname}?room=${app.room}`;
    show('lobby');
  }
}

const hostSide = () => (app.gameNo % 2 === 0 ? 'b' : 'r');

function saveSession() {
  if (app.role !== 'host') return;
  sessionStorage.setItem('wb.session.' + app.room, JSON.stringify({
    myName: app.myName, timed: app.timed, gameNo: app.gameNo, names: app.names,
    actions: app.actions, clocks: app.clocks, started: !!app.st,
  }));
}

function hostSendStart(fresh) {
  app.link.send({ t: 'start', gameNo: app.gameNo, timed: app.timed, names: app.names, hostSide: hostSide(), actions: app.actions, clocks: app.clocks, fresh });
}

// ---------------------------------------------------------------- online: guest
function startGuest() {
  app.mode = 'online'; app.role = 'guest';
  sessionStorage.setItem('wb.guest.' + app.room, '1');
  $('#shareLink').value = location.href;
  $('#lobbyTitle').textContent = 'Joining room ' + app.room;
  $('#lobbyStatus').textContent = 'Connecting…';
  $('#btnCopy').classList.add('hidden');
  show('lobby');
  app.link = new Link({
    onOpen: () => { app.link.send({ t: 'hello', name: app.myName }); netStatus(null); },
    onWaiting: () => { $('#lobbyStatus').textContent = 'The room is not open yet. Retrying…'; },
    onMessage: onNet,
    onClose: () => netStatus('Lost the connection. Reconnecting…'),
    onError: (e) => { $('#lobbyStatus').textContent = 'Connection problem: ' + (e.type || e.message); },
  });
  app.link.join(app.room).catch((e) => { $('#lobbyStatus').textContent = e.message; });
}

// ---------------------------------------------------------------- messages
function onNet(m) {
  if (!m || typeof m !== 'object') return;
  if (m.t === 'hello' && app.role === 'host') {
    netStatus(null);
    const fresh = !app.st;
    if (fresh) {
      app.names = hostSide() === 'b' ? { b: app.myName, r: m.name || 'Rival' } : { b: m.name || 'Rival', r: app.myName };
      app.mySide = hostSide();
      freshGame();
      saveSession();
      hostSendStart(true);
      enterGame();
    } else {
      // the guest came back: give them the whole battle so far
      const opp = R.other(app.mySide);
      if (m.name) app.names[opp] = m.name;
      hostSendStart(false);
      renderAll();
      toast('Your opponent is back.');
    }
    return;
  }
  if (m.t === 'start' && app.role === 'guest') {
    app.gameNo = m.gameNo; app.timed = m.timed; app.names = m.names;
    app.mySide = R.other(m.hostSide);
    const sameGame = app.st && app.gameNo === m.gameNo && m.actions.length >= app.actions.length && !m.fresh;
    if (sameGame) {
      for (let i = app.actions.length; i < m.actions.length; i++) { const l = R.findLegal(app.st, m.actions[i]); if (l) { R.apply(app.st, l); app.actions.push(l); } }
      app.clocks = m.clocks;
      syncPieces(true); renderAll();
      return;
    }
    freshGame();
    for (const a of m.actions) { const l = R.findLegal(app.st, a); if (l) { R.apply(app.st, l); app.actions.push(l); } }
    app.clocks = m.clocks;
    enterGame();
    rebuildLog();
    return;
  }
  if (!app.st) return;
  if (m.t === 'act') {
    if (m.n <= app.actions.length) return;           // already have it
    if (m.n !== app.actions.length + 1) { if (app.role === 'guest') app.link.send({ t: 'hello', name: app.myName }); return; }
    app.queue.push(m);
    pump();
    return;
  }
  if (m.t === 'resign') { endGame('resign', R.other(m.side)); return; }
  if (m.t === 'flag') { if (!app.ended) { app.clocks[m.side] = 0; endGame('timeout', R.other(m.side)); } return; }
  if (m.t === 'rematch') { app.rematch.them = true; updateRematch(); return; }
}

async function pump() {
  if (app.busy) return;
  const m = app.queue.shift();
  if (!m) return;
  const legal = R.findLegal(app.st, m.a);
  if (!legal) { toast('Out of sync — resyncing'); if (app.role === 'guest') app.link.send({ t: 'hello', name: app.myName }); return; }
  if (m.clocks) app.clocks = m.clocks;
  await perform(legal, true);
  pump();
}

function netStatus(msg) {
  const n = $('#netStatus');
  if (!msg) { n.classList.add('hidden'); return; }
  n.textContent = msg; n.classList.remove('hidden', 'ok');
}

// ================================================================ board
let SQ = 64;
const squareEls = [];
const pieceEls = new Map();

function bottomSide() { return app.mode === 'online' ? app.mySide : 'b'; }

function screenRC(i) {
  const f = R.fileOf(i), r = R.rankOf(i);
  return bottomSide() === 'b' ? { c: f, row: 7 - r } : { c: 7 - f, row: r };
}
function xy(i) { const { c, row } = screenRC(i); return { x: c * SQ, y: row * SQ }; }

// page coordinates of a square's center (for the particle canvas)
function pagePt(i, lift = 0.5) {
  const b = $('#board').getBoundingClientRect();
  const { x, y } = xy(i);
  return { x: b.left + x + SQ / 2, y: b.top + y + SQ * lift };
}

function buildBoard() {
  const sqs = $('#squares');
  sqs.innerHTML = '';
  squareEls.length = 0;
  for (let row = 0; row < 8; row++) {
    for (let c = 0; c < 8; c++) {
      const d = document.createElement('div');
      const f = bottomSide() === 'b' ? c : 7 - c;
      const r = bottomSide() === 'b' ? 7 - row : row;
      const i = R.sq(f, r);
      d.className = 'sqr ' + ((f + r) % 2 ? 'l' : 'd') + ((f === 3 || f === 4) && (r === 3 || r === 4) ? ' rune' : '');
      d.dataset.i = i;
      sqs.appendChild(d);
      squareEls[i] = d;
    }
  }
  const files = 'abcdefgh'.split('');
  const ranks = '12345678'.split('');
  if (bottomSide() === 'r') files.reverse(); else ranks.reverse();
  $('#filesLbl').innerHTML = files.map((f) => `<span>${f}</span>`).join('');
  $('#ranksLbl').innerHTML = ranks.map((r) => `<span>${r}</span>`).join('');
  $('#pieces').innerHTML = '';
  pieceEls.clear();
  sqs.onclick = onSquareClick;
}

function layoutBoard() {
  let s;
  if (innerWidth > 1080) {
    const h = innerHeight - 32 - 40;
    const w = innerWidth - 280 - 310 - 56 - 32 - 40;
    s = Math.min(h, w) / 8;
  } else {
    s = Math.min(innerWidth - 20 - 28, Math.max(innerHeight * 0.58, 320)) / 8;
  }
  SQ = Math.max(36, Math.min(100, Math.floor(s)));
  document.documentElement.style.setProperty('--sq', SQ + 'px');
  for (const [, el] of pieceEls) placeEl(el, el._sq);
  renderMarks();
}

function placeEl(el, i) {
  el._sq = i;
  const { x, y } = xy(i);
  el.style.transform = `translate(${x}px, ${y - SQ * 0.12 - SQ * 0.06}px)`;
  el.style.zIndex = 10 + screenRC(i).row;
}

function makePieceEl(p, i) {
  const el = document.createElement('div');
  el.className = 'piece';
  el.innerHTML = figureSVG(p.type, p.side);
  el.querySelector('.breath').style.setProperty('--d', `${-(p.id * 0.37) % 3.4}s`);
  el._type = p.type; el._id = p.id;
  $('#pieces').appendChild(el);
  pieceEls.set(p.id, el);
  placeEl(el, i);
  return el;
}

// Make the DOM match the true game state (called after every animation).
function syncPieces() {
  const seen = new Set();
  app.st.board.forEach((p, i) => {
    if (!p) return;
    seen.add(p.id);
    let el = pieceEls.get(p.id);
    if (el && el._type !== p.type) { el.remove(); pieceEls.delete(p.id); el = null; }
    if (!el) el = makePieceEl(p, i);
    el.getAnimations().forEach((a) => a.cancel());
    el.querySelectorAll('.fig, .arm').forEach((n) => n.getAnimations().forEach((a) => a.cancel()));
    el.style.opacity = '';
    placeEl(el, i);
    el.classList.toggle('pinned', p.rooted);
    el.classList.toggle('sel', i === app.sel);
  });
  for (const [id, el] of pieceEls) if (!seen.has(id)) { el.remove(); pieceEls.delete(id); }
}

// ================================================================ input
function canAct() {
  if (!app.st || app.ended || app.busy || app.st.status !== 'playing') return false;
  return app.mode === 'local' || app.st.turn === app.mySide;
}
const vsPeople = () => app.mode !== 'ai';

function onSquareClick(e) {
  const d = e.target.closest('.sqr'); if (!d) return;
  const i = +d.dataset.i;
  const st = app.st;
  const p = st.board[i];

  if (app.armed && canAct()) {
    const acts = abilityActs(app.sel);
    if (st.board[app.sel].type === 'archmage') {
      if (app.swapFirst < 0) {
        if (acts.some((a) => a.target === i || a.target2 === i)) { app.swapFirst = i; sfx('select'); renderMarks(); return; }
      } else {
        const a = acts.find((x) => (x.target === app.swapFirst && x.target2 === i) || (x.target2 === app.swapFirst && x.target === i));
        if (a) return commit(a);
        if (i === app.swapFirst) { app.swapFirst = -1; renderMarks(); return; }
      }
    } else {
      const a = acts.find((x) => abilityClickSq(x) === i);
      if (a) return commit(a);
    }
    disarm(); renderAll();
    return;
  }

  if (app.sel >= 0 && canAct() && st.board[app.sel]?.side === st.turn) {
    const a = R.legalActions(st, app.sel).find((x) => x.kind === 'move' && x.to === i);
    if (a) return commit(a);
  }

  if (p) {
    app.sel = i === app.sel ? -1 : i;
    disarm();
    sfx('select');
  } else {
    app.sel = -1; disarm();
  }
  renderAll();
}

const abilityClickSq = (a) => (a.ability === 'warrior' || a.ability === 'sniper' ? a.target : a.to);
const abilityActs = (from) => R.legalActions(app.st, from).filter((a) => a.kind === 'ability');

function armAbility() {
  if (!canAct() || app.sel < 0) return;
  const p = app.st.board[app.sel];
  if (!p || p.side !== app.st.turn) return;
  if (app.armed) { disarm(); renderAll(); return; }
  if (!abilityActs(app.sel).length) return;
  app.armed = true; app.swapFirst = -1;
  sfx('charge');
  renderAll();
}
function disarm() { app.armed = false; app.swapFirst = -1; }

async function commit(a) {
  const mover = app.st.turn;
  if (app.timed && app.st.ply >= 1) app.clocks[mover] += CONFIG.clock.incrementSec * 1000;
  app.sel = -1; disarm();
  if (app.mode === 'online') {
    app.link.send({ t: 'act', a, n: app.actions.length + 1, clocks: app.clocks });
  }
  await perform(a, false);
}

async function perform(a, remote) {
  app.busy = true;
  const prev = R.clone(app.st);
  const events = R.apply(app.st, a);
  app.actions.push(a);
  saveSession();
  app.sel = -1; disarm();
  renderMarks(true);
  try { await play(events, prev); } catch (err) { console.error(err); }
  app.last = lastSquares(a);
  syncPieces();
  addLog(prev.turn, events);
  app.busy = false;
  renderAll();
  const end = events.find((e) => e.type === 'end');
  if (end) endGame(end.status, end.winner);
  else if (app.mode === 'online' && app.st.turn === app.mySide) sfx('turn');
  else if (app.mode === 'ai') aiTurn();
}

function lastSquares(a) {
  if (a.kind === 'move') return [a.from, a.to];
  if (a.ability === 'archmage') return [a.target, a.target2];
  return [a.from, a.to ?? a.target];
}

// ================================================================ rendering panels
function renderAll() {
  renderMarks();
  renderCards();
  renderInfo();
  for (const [, el] of pieceEls) el.classList.toggle('sel', el._sq === app.sel);
}

function mark(i, cls) {
  const d = document.createElement('div');
  d.className = 'mark ' + cls;
  const { x, y } = xy(i);
  d.style.transform = `translate(${x}px, ${y}px)`;
  return d;
}

function renderMarks(hideTargets = false) {
  const M = $('#marks');
  if (!M || !app.st) return;
  M.innerHTML = '';
  const st = app.st;
  for (const i of app.last) M.appendChild(mark(i, 'last'));
  if (st.status === 'playing' || st.status === 'checkmate') {
    const side = st.turn;
    if (R.inCheck(st, side)) M.appendChild(mark(R.kingSquare(st.board, side), 'check'));
  }
  if (hideTargets || app.sel < 0) return;
  M.appendChild(mark(app.sel, 'sel'));
  const p = st.board[app.sel];
  if (!p) return;
  const mine = p.side === st.turn && canAct();
  if (app.armed && mine) {
    const acts = abilityActs(app.sel);
    if (p.type === 'archmage') {
      if (app.swapFirst < 0) {
        const s = new Set(); acts.forEach((a) => { s.add(a.target); s.add(a.target2); });
        s.forEach((i) => M.appendChild(mark(i, 'power')));
      } else {
        M.appendChild(mark(app.swapFirst, 'sel'));
        acts.filter((a) => a.target === app.swapFirst || a.target2 === app.swapFirst)
          .forEach((a) => M.appendChild(mark(a.target === app.swapFirst ? a.target2 : a.target, 'power')));
      }
    } else {
      acts.forEach((a) => M.appendChild(mark(abilityClickSq(a), 'power' + (a.ability === 'warrior' || a.ability === 'sniper' ? ' foe' : ''))));
    }
    return;
  }
  // show reach even for enemy pieces (read-only), so players learn by looking
  let moves;
  if (mine) moves = R.legalActions(st, app.sel).filter((a) => a.kind === 'move');
  else {
    const s = R.clone(st); s.turn = p.side; s.board.forEach((q) => { if (q) q.rooted = false; });
    moves = R.legalActions(s, app.sel).filter((a) => a.kind === 'move');
  }
  for (const a of moves) {
    const kill = st.board[a.to] || a.ep;
    const d = mark(a.to, kill ? 'kill' : 'move');
    if (!mine) d.style.opacity = '.45';
    M.appendChild(d);
  }
}

function manaHTML(side, spendPreview = 0) {
  const m = app.st.mana[side];
  let h = '<span class="lbl">Mana</span>';
  for (let k = 0; k < CONFIG.mana.cap; k++) {
    const full = k < m;
    const spend = full && k >= m - spendPreview;
    h += `<span class="crystal ${full ? 'full' : ''} ${spend ? 'spend' : ''}" data-k="${k}"></span>`;
  }
  return h + `<span class="count">${m}/${CONFIG.mana.cap}</span>`;
}

function renderCards() {
  if (!app.st) return;
  const bottom = bottomSide(), top = R.other(bottom);
  for (const [id, side] of [['#cardTop', top], ['#cardBottom', bottom]]) {
    const el = $(id);
    const active = app.st.turn === side && app.st.status === 'playing' && !app.ended;
    const selP = app.sel >= 0 ? app.st.board[app.sel] : null;
    const preview = app.armed && selP && selP.side === side ? CONFIG.abilities[selP.type].cost : 0;
    const youTag = app.mode !== 'local' && side === app.mySide ? ' (you)' : '';
    el.className = `pcard ${side} ${active ? 'active' : ''}`;
    const prevMana = el._mana;
    el.innerHTML = `
      <div class="portrait">${figureSVG('king', side)}</div>
      <div class="who"><span class="name">${esc(app.names[side])}${youTag}</span>${app.names[side] === TEAM[side].name ? '' : `<span class="army">${TEAM[side].name}</span>`}</div>
      <div class="clock ${app.timed ? '' : 'hidden'}" data-clock="${side}">${fmt(app.clocks[side])}</div>
      <div class="mana">${manaHTML(side, preview)}</div>
      <div class="captured">${app.st.captured[R.other(side)].map((t) => figureSVG(t, R.other(side))).join('')}</div>`;
    const m = app.st.mana[side];
    if (prevMana !== undefined && m > prevMana) el.querySelector(`.crystal[data-k="${m - 1}"]`)?.classList.add('gain');
    el._mana = m;
  }
  const tb = $('#turnBox');
  const turn = app.st.turn;
  tb.className = `turnbox ${turn} ${app.mode !== 'local' && turn === app.mySide ? 'mine' : ''}`;
  let txt;
  if (app.ended || app.st.status !== 'playing') txt = 'Battle over';
  else if (app.mode === 'online' || app.mode === 'ai') txt = turn === app.mySide ? 'Your move' : `${app.names[turn]} is thinking`;
  else txt = `${TEAM[turn].name} to move`;
  if (!app.ended && app.st.status === 'playing' && R.inCheck(app.st, turn)) txt += ' · Check!';
  $('#turnText').textContent = txt;
}

function renderInfo() {
  const box = $('#info');
  if (!app.st) return;
  const p = app.sel >= 0 ? app.st.board[app.sel] : null;
  if (!p) {
    const myTurn = canAct();
    box.innerHTML = `<div class="empty">${myTurn ? '<b>Select one of your heroes</b><br>to see where it can go and what its power does.' : 'Waiting for the other army…<br>Tap any piece to study it.'}
      <br><br><span style="font-size:12.5px">Mana fills by 1 each turn (max ${CONFIG.mana.cap}).<br>A power uses your whole turn.</span></div>`;
    return;
  }
  const info = R.PIECE_INFO[p.type];
  const ab = CONFIG.abilities[p.type];
  const mine = p.side === app.st.turn && canAct();
  let abHTML;
  if (!ab) {
    abHTML = `<div class="ability none"><p>No power. Reach the far rank and he is reborn as an <b>Archmage</b>.</p></div>`;
  } else {
    const have = app.st.mana[p.side];
    const acts = mine ? abilityActs(app.sel) : [];
    let btn = '', hint = '';
    if (mine) {
      if (p.rooted) { btn = `<button disabled>Pinned</button>`; hint = '<div class="hint warn">Pinned by a Sniper. It cannot act this turn.</div>'; }
      else if (have < ab.cost) { btn = `<button disabled>Need ${ab.cost} mana</button>`; hint = `<div class="hint">You have ${have}. +1 every turn.</div>`; }
      else if (!acts.length) {
        btn = `<button disabled>No targets</button>`;
        const full = p.type === 'king' && app.st.board.filter((q) => q && q.side === p.side && q.type === 'minion').length >= CONFIG.maxMinions;
        hint = `<div class="hint">${full ? `All ${CONFIG.maxMinions} Minions are already on the board.` : 'Nothing valid in reach right now.'}</div>`;
      }
      else if (app.armed) { btn = `<button class="armed" id="abBtn">Cancel</button>`; hint = `<div class="hint">${armHint(p.type)}</div>`; }
      else btn = `<button id="abBtn">Use power <span style="opacity:.7;font-family:var(--sans);font-size:11px">(A)</span></button>`;
    } else if (p.rooted) hint = '<div class="hint warn">Pinned: cannot act on its next turn.</div>';
    abHTML = `<div class="ability"><div class="top"><span class="aname">${ab.name}</span><span class="cost"><i></i>${ab.cost}</span></div>
      <p>${R.ABILITY_TEXT[p.type]}</p>${btn}${hint}</div>`;
  }
  box.innerHTML = `
    <div class="head"><div class="portrait ${p.side}">${figureSVG(p.type, p.side)}</div>
      <div><h4>${info.name}</h4><div class="role">${TEAM[p.side].name} army${p.rooted ? ' · pinned' : ''}</div></div></div>
    <p class="moves">${info.moves}</p>
    ${abHTML}`;
  const b = $('#abBtn');
  if (b) b.onclick = armAbility;
}

function armHint(type) {
  return {
    warrior: 'Tap a glowing enemy next to the Warrior.',
    sniper: 'Tap a glowing enemy on the Sniper’s diagonals.',
    assassin: 'Tap an empty glowing square.',
    king: 'Tap where the Minion should appear.',
    archmage: app.swapFirst < 0 ? 'Tap the first hero to swap.' : 'Now tap the second hero.',
  }[type];
}

function addLog(side, events) {
  const text = R.describe(events);
  if (!text) return;
  const li = document.createElement('li');
  const kind = events.some((e) => e.type === 'capture') ? 'kill' : events.some((e) => ['push', 'pin', 'blink', 'summon', 'swap'].includes(e.type)) ? 'power' : '';
  li.className = `${side} ${kind}`;
  li.innerHTML = `<span class="n">${Math.ceil(app.actions.length / 2)}</span><span class="dot"></span><span>${text}${events.some((e) => e.type === 'check') ? ' — <b style="color:#ff9c8f">check</b>' : ''}</span>`;
  const L = $('#log');
  L.appendChild(li);
  L.scrollTop = L.scrollHeight;
}

function rebuildLog() {
  $('#log').innerHTML = '';
  const s = R.newGame();
  const keep = app.actions;
  app.actions = [];
  for (const a of keep) { const l = R.findLegal(s, a); if (!l) break; const side = s.turn; const ev = R.apply(s, l); app.actions.push(l); addLog(side, ev); }
}

// ================================================================ clock
function fmt(ms) {
  ms = Math.max(0, ms);
  const s = Math.ceil(ms / 1000);
  if (ms < 10000) return (ms / 1000).toFixed(1);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function clockTick() {
  const now = performance.now();
  const dt = app.lastTick ? now - app.lastTick : 0;
  app.lastTick = now;
  if (!app.st || !app.timed || app.ended || app.st.status !== 'playing' || app.st.ply < 1) return;
  if (app.mode === 'online' && !app.link?.open) return;
  const side = app.st.turn;
  app.clocks[side] -= dt;
  const el = document.querySelector(`[data-clock="${side}"]`);
  if (el) { el.textContent = fmt(app.clocks[side]); el.classList.toggle('low', app.clocks[side] < 20000); }
  if (app.clocks[side] <= 0) {
    if (app.mode === 'online') app.link.send({ t: 'flag', side });
    endGame('timeout', R.other(side));
  }
}

// ================================================================ end & rematch
function endGame(status, winner) {
  if (app.ended) return;
  app.ended = true;
  if (status === 'resign' || status === 'timeout') { app.st.status = status; app.st.winner = winner; }
  saveSession();
  renderAll();
  const iWon = app.mode === 'local' ? true : winner === app.mySide;
  const versus = app.mode !== 'local';
  const card = $('#endOverlay .end-card');
  card.classList.toggle('lose', versus && !iWon && !!winner);
  const reason = { checkmate: 'Checkmate', stalemate: 'Stalemate', resign: 'Surrender', timeout: 'Time ran out' }[status];
  $('#endEyebrow').textContent = reason;
  if (!winner) { $('#endTitle').textContent = 'Draw'; $('#endSub').textContent = 'No legal move left, and no check. Nobody wins.'; }
  else if (app.mode === 'local') { $('#endTitle').textContent = `${TEAM[winner].name} wins`; $('#endSub').textContent = `${app.names[winner]} takes the board.`; }
  else { $('#endTitle').textContent = iWon ? 'Victory' : 'Defeat'; $('#endSub').textContent = iWon ? `You beat ${esc(app.names[R.other(app.mySide)])}.` : `${esc(app.names[winner])} takes the board.`; }
  $('#endFigure').innerHTML = figureSVG('king', winner || 'b');
  $('#rematchNote').textContent = app.mode === 'online' ? 'Sides swap' : 'Play again';
  void vsPeople;
  setTimeout(() => {
    $('#endOverlay').classList.add('show');
    if (winner && (app.mode === 'local' || iWon)) {
      sfx('victory');
      const r = $('#endFigure').getBoundingClientRect();
      for (let k = 0; k < 4; k++) setTimeout(() => FX.burst(r.left + r.width / 2, r.top + r.height / 2, { n: 40, color: k % 2 ? '#ffd27a' : '#c9a8ff', speed: 340, life: 1.1, gravity: 300, glow: true, streak: false, size: 2.4 }), k * 180);
    } else sfx('defeat');
  }, status === 'checkmate' ? 900 : 200);
}

function requestRematch() {
  sfx('click');
  if (app.mode === 'local' || app.mode === 'ai') { freshGame(); enterGame(); return; }
  app.rematch.me = true;
  app.link.send({ t: 'rematch' });
  updateRematch();
}

function updateRematch() {
  if (app.mode !== 'online' || !app.ended) return;
  const note = $('#rematchNote');
  if (app.rematch.me && !app.rematch.them) note.textContent = 'Waiting for opponent…';
  if (!app.rematch.me && app.rematch.them) note.textContent = 'Your opponent wants a rematch!';
  if (app.rematch.me && app.rematch.them && app.role === 'host') {
    app.gameNo++;
    app.mySide = hostSide();
    const opp = app.names[R.other(R.other(app.mySide))]; // keep names attached to people
    const me = app.myName;
    const them = app.names.b === me ? app.names.r : app.names.b;
    app.names = app.mySide === 'b' ? { b: me, r: them } : { b: them, r: me };
    void opp;
    freshGame();
    saveSession();
    hostSendStart(true);
    enterGame();
  }
}

// ================================================================ animation playback
const pieceAt = (i) => [...pieceEls.values()].find((el) => el._sq === i);
const pieceById = (id) => pieceEls.get(id);
const ANIM = (el, kf, ms, extra = {}) => el.animate(kf, { duration: ms * speed(), easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards', ...extra }).finished.catch(() => {});

function tr(i, dx = 0, dy = 0) {
  const { x, y } = xy(i);
  return `translate(${x + dx}px, ${y - SQ * 0.18 + dy}px)`;
}

function shakeBoard() {
  if (!opts.fx) return;
  const f = $('#frame');
  f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake');
}

async function slide(el, from, to, ms, { hop = 0, easing } = {}) {
  el.style.zIndex = 40;
  const kf = hop
    ? [{ transform: tr(from) }, { transform: midT(from, to, -SQ * hop), offset: 0.5 }, { transform: tr(to) }]
    : [{ transform: tr(from) }, { transform: tr(to) }];
  await ANIM(el, kf, ms, easing ? { easing } : {});
  placeEl(el, to);
  el.getAnimations().forEach((a) => a.cancel());
}
function midT(a, b, lift) {
  const A = xy(a), B = xy(b);
  return `translate(${(A.x + B.x) / 2}px, ${(A.y + B.y) / 2 - SQ * 0.18 + lift}px)`;
}

const MOVE_STYLE = {
  minion: { ms: 260, sound: 'move' },
  warrior: { ms: 340, sound: 'heavy', hop: 0.12 },
  assassin: { ms: 200, sound: 'move', shadow: true, hop: 0.35 },
  sniper: { ms: 260, sound: 'move' },
  archmage: { ms: 360, sound: 'move', glide: true },
  king: { ms: 380, sound: 'heavy' },
};

async function play(events, prev) {
  for (const e of events) {
    if (e.type === 'move') await animMove(e);
    else if (e.type === 'capture') await animCapture(e);
    else if (e.type === 'push') await animPush(e);
    else if (e.type === 'pin') await animPin(e);
    else if (e.type === 'blink') await animBlink(e);
    else if (e.type === 'summon') await animSummon(e);
    else if (e.type === 'swap') await animSwap(e);
    else if (e.type === 'promote') await animPromote(e);
    else if (e.type === 'mana') animManaSpend(e);
    else if (e.type === 'check') { sfx('check'); banner('CHECK', ''); }
  }
  void prev;
}

async function animMove(e) {
  const el = pieceById(e.piece.id); if (!el) return;
  const st = MOVE_STYLE[e.piece.type];
  const dist = Math.hypot(R.fileOf(e.to) - R.fileOf(e.from), R.rankOf(e.to) - R.rankOf(e.from));
  const ms = st.ms + dist * 28;
  let trail;
  if (st.shadow || st.glide) {
    trail = setInterval(() => {
      const r = el.getBoundingClientRect();
      if (st.shadow) FX.shadowTrail(r.left + r.width / 2, r.top + r.height * 0.6, 'rgba(10,8,20,1)');
      else FX.motes(r.left + r.width / 2, r.top + r.height * 0.7, { n: 2, up: 20, spread: 14, life: 0.6 });
    }, 22);
  }
  await slide(el, e.from, e.to, ms, { hop: st.hop || 0 });
  clearInterval(trail);
  sfx(st.sound);
  const p = pagePt(e.to, 0.85);
  FX.smoke(p.x, p.y, { n: e.piece.type === 'warrior' || e.piece.type === 'king' ? 8 : 4, color: 'rgba(160,150,130,1)', size: 4, rise: 10, life: 0.5, spread: SQ * 0.5 });
  if (e.piece.type === 'warrior') FX.ring(p.x, p.y, { r: SQ * 0.55, color: 'rgba(255,240,210,.8)', width: 3, life: 0.35 });
}

// ---- attacks: approach → strike → impact → death → occupy
const ATTACK = {
  minion: { kind: 'melee', arm: [{ transform: 'rotate(0)' }, { transform: 'rotate(-55deg)', offset: 0.42 }, { transform: 'rotate(80deg)', offset: 0.68 }, { transform: 'rotate(0)' }], ms: 440, hit: 0.62, sound: 'clang' },
  warrior: { kind: 'melee', arm: [{ transform: 'rotate(0)' }, { transform: 'rotate(-38deg)', offset: 0.5 }, { transform: 'rotate(100deg)', offset: 0.72 }, { transform: 'rotate(84deg)', offset: 0.86 }, { transform: 'rotate(0)' }], ms: 680, hit: 0.7, sound: 'clang', heavy: true },
  king: { kind: 'melee', arm: [{ transform: 'rotate(0)' }, { transform: 'rotate(-45deg)', offset: 0.45 }, { transform: 'rotate(85deg)', offset: 0.7 }, { transform: 'rotate(0)' }], ms: 560, hit: 0.66, sound: 'clang', gold: true },
  assassin: { kind: 'dash', arm: [{ transform: 'rotate(0)' }, { transform: 'rotate(-75deg)', offset: 0.35 }, { transform: 'rotate(65deg)', offset: 0.58 }, { transform: 'rotate(0)' }], ms: 320, hit: 0.5, sound: 'slash' },
  sniper: { kind: 'arrow', arm: [{ transform: 'translateX(0)' }, { transform: 'translateX(5px) rotate(-3deg)', offset: 0.65 }, { transform: 'translateX(-5px)', offset: 0.75 }, { transform: 'translateX(0)' }], ms: 460, hit: 0.72, sound: 'bow' },
  archmage: { kind: 'bolt', arm: [{ transform: 'translate(0,0) rotate(0)' }, { transform: 'translate(-2px,-10px) rotate(-14deg)', offset: 0.6 }, { transform: 'translate(3px,2px) rotate(16deg)', offset: 0.78 }, { transform: 'translate(0,0) rotate(0)' }], ms: 620, hit: 0.76, sound: 'zap' },
};

async function animCapture(e) {
  const atk = pieceById(e.attacker.id);
  const vic = pieceAt(e.at);
  if (!atk) return;
  const A = ATTACK[e.attacker.type];
  const arm = atk.querySelector('.arm');
  atk.style.zIndex = 45;

  // stand-off point: melee walks up to the target, ranged stays put
  const F = xy(e.from), T = xy(e.at);
  const dx = T.x - F.x, dy = T.y - F.y, len = Math.hypot(dx, dy) || 1;
  const stop = { x: dx - (dx / len) * SQ * 0.55, y: dy - (dy / len) * SQ * 0.55 };

  if (A.kind === 'melee' || A.kind === 'dash') {
    let trail;
    if (A.kind === 'dash') trail = setInterval(() => { const r = atk.getBoundingClientRect(); FX.shadowTrail(r.left + r.width / 2, r.top + r.height * 0.55, 'rgba(10,8,20,1)'); }, 16);
    const ms = (A.kind === 'dash' ? 170 : 240) + len / SQ * 30;
    await ANIM(atk, [{ transform: tr(e.from) }, { transform: tr(e.from, stop.x, stop.y) }], ms, { easing: A.kind === 'dash' ? 'cubic-bezier(.6,0,.2,1)' : 'cubic-bezier(.22,1,.36,1)' });
    clearInterval(trail);
  } else if (A.kind === 'bolt') {
    sfx('charge');
    const r = atk.getBoundingClientRect();
    const flip = e.attacker.side === 'r';
    FX.converge(r.left + r.width * (flip ? 0.25 : 0.75), r.top + r.height * 0.12, { n: 22 });
  }

  // swing / draw
  sfx(A.kind === 'arrow' ? 'bow' : 'swing');
  const armAnim = ANIM(arm, A.arm, A.ms, { fill: 'none', easing: 'linear' });
  await wait(A.ms * A.hit);

  const vp = pagePt(e.at, 0.42);
  if (A.kind === 'arrow' || A.kind === 'bolt') {
    const r = atk.getBoundingClientRect();
    const flip = e.attacker.side === 'r';
    const sx = A.kind === 'arrow' ? r.left + r.width * (flip ? 0.68 : 0.32) : r.left + r.width * (flip ? 0.25 : 0.75);
    const sy = A.kind === 'arrow' ? r.top + r.height * 0.58 : r.top + r.height * 0.12;
    const dur = (A.kind === 'arrow' ? 0.14 : 0.26) + len / SQ * 0.025;
    await FX.projectile(A.kind, sx, sy, vp.x, vp.y, dur * speed(), A.kind === 'arrow' ? (e.attacker.side === 'b' ? '#9cdcff' : '#ffb0a0') : '#b98cff');
    sfx(A.kind === 'arrow' ? 'thunk' : 'boom');
  } else {
    sfx(A.sound);
  }

  // impact
  if (A.kind === 'bolt') { FX.ring(vp.x, vp.y, { r: SQ * 0.9, color: '#c9a8ff', width: 6 }); FX.burst(vp.x, vp.y, { n: 30, color: '#c9a8ff', speed: 220, glow: true, streak: false, gravity: 0 }); }
  else if (A.kind === 'dash') FX.slashArc(vp.x, vp.y, SQ * 0.32, '#e8e0ff', e.attacker.side === 'r');
  else if (A.kind === 'arrow') FX.burst(vp.x, vp.y, { n: 12, color: '#bff6ff', speed: 160, life: 0.35 });
  else FX.burst(vp.x, vp.y, { n: A.heavy ? 26 : 16, color: A.gold ? '#ffe08a' : '#ffd27a', speed: A.heavy ? 260 : 180 });
  if (A.heavy) { FX.ring(vp.x, vp.y + SQ * 0.3, { r: SQ * 0.9, color: 'rgba(255,230,190,.9)', width: 5 }); shakeBoard(); }
  if (A.kind === 'bolt') shakeBoard();

  // hit-stop + flash
  if (vic) {
    const fig = vic.querySelector('.fig');
    const away = { x: (dx / len) * 6, y: (dy / len) * 4 };
    ANIM(fig, [{ filter: 'brightness(1)', translate: '0 0' }, { filter: 'brightness(4) saturate(0)', translate: `${away.x}px ${away.y}px`, offset: 0.25 }, { filter: 'brightness(1)', translate: '0 0' }], 220, { fill: 'none' });
  }
  await wait(70);
  if (vic) await death(vic, e.victim, e.at);
  await armAnim;

  // occupy
  const occMs = A.kind === 'melee' || A.kind === 'dash' ? 180 : 260 + len / SQ * 25;
  const cur = A.kind === 'melee' || A.kind === 'dash' ? tr(e.from, stop.x, stop.y) : tr(e.from);
  await ANIM(atk, [{ transform: cur }, { transform: tr(e.to) }], occMs);
  placeEl(atk, e.to);
  atk.getAnimations().forEach((a) => a.cancel());
}

async function death(el, v, at) {
  const fig = el.querySelector('.fig');
  const p = pagePt(at, 0.6);
  sfx(v.type === 'warrior' ? 'armor' : v.type === 'assassin' ? 'poof' : 'death');
  const flip = v.side === 'r' ? -1 : 1;
  const ms = 520;
  let kf;
  switch (v.type) {
    case 'minion':
      kf = [{ transform: 'rotate(0)', opacity: 1 }, { transform: `rotate(${-80 * flip}deg) translateY(4%)`, opacity: 1, offset: 0.55 }, { transform: `rotate(${-90 * flip}deg) translateY(8%)`, opacity: 0 }];
      FX.smoke(p.x, p.y + SQ * 0.2, { n: 6, color: 'rgba(150,140,120,1)', size: 4, life: 0.5 });
      break;
    case 'warrior':
      kf = [{ transform: 'translate(0,0)' }, { transform: 'translate(-3px,0)', offset: 0.1 }, { transform: 'translate(3px,0)', offset: 0.2 }, { transform: 'translate(-2px,0)', offset: 0.3 }, { transform: 'translateY(12%) scaleY(.55)', opacity: 1, offset: 0.75 }, { transform: 'translateY(18%) scaleY(.4)', opacity: 0 }];
      FX.burst(p.x, p.y, { n: 18, color: '#cfd6e0', speed: 200, gravity: 500, life: 0.7, streak: false, size: 2.6 });
      setTimeout(() => FX.smoke(p.x, p.y + SQ * 0.25, { n: 10, color: 'rgba(120,110,100,1)' }), 250 * speed());
      break;
    case 'assassin':
      kf = [{ opacity: 1, filter: 'blur(0) brightness(1)' }, { opacity: 0, transform: 'scale(1.12) translateY(-6%)', filter: 'blur(6px) brightness(.2)' }];
      FX.smoke(p.x, p.y, { n: 22, color: 'rgba(14,10,24,1)', size: 9, rise: 50, life: 1 });
      break;
    case 'sniper':
      kf = [{ transform: 'rotate(0)', opacity: 1 }, { transform: `rotate(${70 * flip}deg) translateY(6%)`, opacity: 1, offset: 0.6 }, { transform: `rotate(${85 * flip}deg) translateY(10%)`, opacity: 0 }];
      FX.burst(p.x, p.y, { n: 10, color: '#bff6ff', speed: 120, glow: true, streak: false, gravity: 0 });
      break;
    case 'archmage':
      kf = [{ opacity: 1, filter: 'brightness(1)' }, { filter: 'brightness(3) hue-rotate(40deg)', offset: 0.3 }, { opacity: 0, transform: 'scale(.7) translateY(-14%)', filter: 'brightness(4) blur(3px)' }];
      FX.motes(p.x, p.y, { n: 60, up: 120, spread: SQ * 0.6, life: 1.4, size: 2.2 });
      FX.ring(p.x, p.y, { r: SQ * 0.8, color: '#c9a8ff', width: 4 });
      break;
    default:
      kf = [{ opacity: 1 }, { opacity: 0 }];
  }
  fig.style.transformOrigin = '50% 92%';
  await ANIM(fig, kf, v.type === 'archmage' ? 720 : ms);
  el.style.opacity = '0';
}

// ---- powers
async function animPush(e) {
  const w = pieceById(e.piece.id), v = pieceById(e.victim.id);
  if (!w || !v) return;
  sfx('charge');
  const arm = w.querySelector('.arm');
  const F = xy(e.at), T = xy(e.from);
  const lunge = { x: (T.x - F.x) * 0.25, y: (T.y - F.y) * 0.25 };
  ANIM(arm, [{ transform: 'rotate(0)' }, { transform: 'rotate(-30deg)', offset: 0.4 }, { transform: 'rotate(60deg)', offset: 0.7 }, { transform: 'rotate(0)' }], 520, { fill: 'none' });
  await ANIM(w, [{ transform: tr(e.at) }, { transform: tr(e.at, -lunge.x * 0.4, -lunge.y * 0.4), offset: 0.45 }, { transform: tr(e.at, lunge.x, lunge.y), offset: 0.75 }, { transform: tr(e.at) }], 520, { fill: 'none' });
  const p = pagePt(e.from, 0.5);
  sfx('boom'); shakeBoard();
  FX.ring(p.x, p.y, { r: SQ * 1.1, color: '#ffe7b0', width: 7 });
  FX.burst(p.x, p.y, { n: 20, color: '#ffd27a', speed: 220 });
  await slide(v, e.from, e.to, 260, { easing: 'cubic-bezier(.1,.9,.2,1)' });
  const q = pagePt(e.to, 0.85);
  FX.smoke(q.x, q.y, { n: 10, color: 'rgba(150,140,120,1)', size: 5, rise: 12 });
  placeEl(w, e.at);
}

async function animPin(e) {
  const s = pieceById(e.piece.id); if (!s) return;
  const arm = s.querySelector('.arm');
  sfx('bow');
  ANIM(arm, ATTACK.sniper.arm, 520, { fill: 'none', easing: 'linear' });
  await wait(360);
  const r = s.getBoundingClientRect();
  const flip = e.piece.side === 'r';
  const vp = pagePt(e.target, 0.5);
  await FX.projectile('arrow', r.left + r.width * (flip ? 0.68 : 0.32), r.top + r.height * 0.58, vp.x, vp.y, 0.22 * speed(), '#7ff6ff');
  sfx('pin');
  FX.ring(vp.x, vp.y + SQ * 0.4, { r: SQ * 0.7, color: '#7ff6ff', width: 5 });
  FX.burst(vp.x, vp.y, { n: 16, color: '#7ff6ff', glow: true, streak: false, speed: 140, gravity: 0 });
  pieceById(e.victim.id)?.classList.add('pinned');
  banner('PINNED', 'violet');
  await wait(260);
}

async function animBlink(e) {
  const el = pieceById(e.piece.id); if (!el) return;
  const a = pagePt(e.from, 0.55), b = pagePt(e.to, 0.55);
  sfx('blink');
  FX.smoke(a.x, a.y, { n: 24, color: 'rgba(12,8,22,1)', size: 9, rise: 40 });
  await ANIM(el.querySelector('.fig'), [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.6,1.3) translateY(-10%)' }], 200);
  placeEl(el, e.to);
  await wait(120);
  FX.smoke(b.x, b.y, { n: 24, color: 'rgba(12,8,22,1)', size: 9, rise: 40 });
  FX.burst(b.x, b.y, { n: 10, color: '#c9a8ff', glow: true, streak: false, speed: 90, gravity: 0 });
  await ANIM(el.querySelector('.fig'), [{ opacity: 0, transform: 'scale(.6,1.3) translateY(-10%)' }, { opacity: 1, transform: 'scale(1)' }], 260);
}

async function animSummon(e) {
  const k = pieceAt(e.king);
  if (k) ANIM(k.querySelector('.arm'), [{ transform: 'rotate(0)' }, { transform: 'rotate(-60deg)', offset: 0.5 }, { transform: 'rotate(0)' }], 600, { fill: 'none' });
  sfx('summon');
  const p = pagePt(e.at, 0.5);
  FX.ring(p.x, p.y + SQ * 0.35, { r: SQ * 0.8, color: '#ffe08a', width: 6, life: 0.6 });
  FX.motes(p.x, p.y + SQ * 0.3, { n: 40, color: '#ffe08a', up: 160, spread: SQ * 0.5, life: 0.9 });
  await wait(260);
  const el = makePieceEl(e.piece, e.at);
  await ANIM(el.querySelector('.fig'), [{ opacity: 0, transform: 'translateY(30%) scale(.4)', filter: 'brightness(4)' }, { opacity: 1, transform: 'translateY(-6%) scale(1.06)', filter: 'brightness(2)', offset: 0.7 }, { opacity: 1, transform: 'none', filter: 'brightness(1)' }], 480);
  el.querySelector('.fig').getAnimations().forEach((a) => a.cancel());
}

async function animSwap(e) {
  const m = pieceById(e.piece.id);
  const A = pieceById(e.a.id), B = pieceById(e.b.id);
  if (m) ANIM(m.querySelector('.arm'), ATTACK.archmage.arm, 600, { fill: 'none', easing: 'linear' });
  sfx('swap');
  const pa = pagePt(e.sqA, 0.5), pb = pagePt(e.sqB, 0.5);
  FX.motes(pa.x, pa.y, { n: 24, spread: SQ * 0.4 }); FX.motes(pb.x, pb.y, { n: 24, spread: SQ * 0.4 });
  const out = [{ opacity: 1, filter: 'brightness(1)', transform: 'scale(1)' }, { opacity: 0, filter: 'brightness(3) hue-rotate(60deg)', transform: 'scale(.5,1.4)' }];
  await Promise.all([A && ANIM(A.querySelector('.fig'), out, 280), B && ANIM(B.querySelector('.fig'), out, 280)]);
  if (A) placeEl(A, e.sqB);
  if (B) placeEl(B, e.sqA);
  FX.ring(pa.x, pa.y + SQ * 0.3, { r: SQ * 0.6, color: '#c9a8ff' }); FX.ring(pb.x, pb.y + SQ * 0.3, { r: SQ * 0.6, color: '#c9a8ff' });
  const back = [...out].reverse();
  await Promise.all([A && ANIM(A.querySelector('.fig'), back, 320), B && ANIM(B.querySelector('.fig'), back, 320)]);
}

async function animPromote(e) {
  const p = pagePt(e.at, 0.5);
  sfx('promote');
  FX.ring(p.x, p.y, { r: SQ, color: '#ffe08a', width: 7, life: 0.7 });
  FX.motes(p.x, p.y, { n: 50, color: '#ffe08a', up: 140, spread: SQ * 0.5 });
  banner('ASCENDED', 'gold');
  const el = pieceById(e.piece.id);
  if (el) { el.remove(); pieceEls.delete(e.piece.id); }
  const n = makePieceEl(e.piece, e.at);
  await ANIM(n.querySelector('.fig'), [{ opacity: 0, filter: 'brightness(5)', transform: 'scale(.5)' }, { opacity: 1, filter: 'brightness(1)', transform: 'scale(1)' }], 520);
}

function animManaSpend(e) {
  const id = e.side === bottomSide() ? '#cardBottom' : '#cardTop';
  const cr = [...document.querySelectorAll(`${id} .crystal.full`)].slice(e.amount);
  cr.forEach((c) => {
    const r = c.getBoundingClientRect();
    FX.burst(r.left + r.width / 2, r.top + r.height / 2, { n: 8, color: '#c9a8ff', speed: 90, glow: true, streak: false, gravity: 0, life: 0.5 });
    c.classList.remove('full'); c.classList.add('spend');
  });
  sfx('mana');
}

function banner(text, cls) {
  const b = $('#banner');
  b.className = 'banner ' + (cls || '');
  b.textContent = text;
  void b.offsetWidth;
  b.classList.add('show');
}

// ================================================================ stone textures
function makeStoneTextures() {
  const svg = (seed, base, a, b) => `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.035' numOctaves='4' seed='${seed}'/><feColorMatrix values='0 0 0 0 ${a}  0 0 0 0 ${a}  0 0 0 0 ${b}  0 0 0 .55 0'/></filter><rect width='160' height='160' fill='${base}'/><rect width='160' height='160' filter='url(%23n)' opacity='.55'/></svg>`
  ).replace(/%2523/g, '%23')}")`;
  document.documentElement.style.setProperty('--stoneL', svg(3, '#7b776b', 0.62, 0.56));
  document.documentElement.style.setProperty('--stoneD', svg(7, '#353a49', 0.08, 0.14));
}

function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// debugging/verification hook (read-only)
window.__wb = { app, R, perform, syncPieces, renderAll };
