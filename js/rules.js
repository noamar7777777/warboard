// WARBOARD — rules engine.
// Pure logic: no DOM, no timers, no randomness. Both players run this same code
// and send each other only the actions, so the board can never drift apart.
//
// Squares are 0..63: index = rank * 8 + file. Rank 0 is Blue's back rank.
// Blue moves first and walks "up" (+rank); Red walks "down".

import { CONFIG } from './config.js?v=5';
export { CONFIG }; // tests reach the same instance through here

export const TYPES = ['minion', 'warrior', 'assassin', 'sniper', 'archmage', 'king'];
export const SIDES = ['b', 'r'];
export const other = (s) => (s === 'b' ? 'r' : 'b');
export const sq = (file, rank) => rank * 8 + file;
export const fileOf = (i) => i & 7;
export const rankOf = (i) => i >> 3;
const onBoard = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8;
const fwd = (side) => (side === 'b' ? 1 : -1);
const startRank = (side) => (side === 'b' ? 1 : 6);
const lastRank = (side) => (side === 'b' ? 7 : 0);
const backRank = (side) => (side === 'b' ? 0 : 7);

const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const ALL8 = [...ORTHO, ...DIAG];
const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];

export const PIECE_INFO = {
  minion:   { name: 'Minion',   value: 1, moves: 'Steps forward. Strikes one square diagonally forward. First step can be two squares.' },
  warrior:  { name: 'Warrior',  value: 5, moves: 'Charges any distance in straight lines.' },
  assassin: { name: 'Assassin', value: 3, moves: 'Leaps in an L-shape, over anything in the way.' },
  sniper:   { name: 'Sniper',   value: 3, moves: 'Moves any distance along diagonals.' },
  archmage: { name: 'Archmage', value: 9, moves: 'Moves any distance in any direction. Your strongest piece.' },
  king:     { name: 'King',     value: 0, moves: 'One step in any direction. If he is trapped, the battle is lost.' },
};

export const ABILITY_TEXT = {
  warrior:  'Shove an adjacent enemy one square away. Kings cannot be shoved.',
  sniper:   'Pin an enemy along your diagonals. It cannot act on its next turn and threatens no one.',
  assassin: 'Teleport to any empty square up to 2 squares away.',
  king:     'Summon a new Minion on an empty square next to the King.',
  archmage: 'Swap the places of any two of your pieces (not the King).',
  minion:   null,
};

// ---------------------------------------------------------------- setup

export function newGame() {
  let id = 1;
  const board = new Array(64).fill(null);
  const back = ['warrior', 'assassin', 'sniper', 'archmage', 'king', 'sniper', 'assassin', 'warrior'];
  for (const side of SIDES) {
    const br = backRank(side);
    const mr = startRank(side);
    for (let f = 0; f < 8; f++) {
      board[sq(f, br)] = mk(back[f], side, id++);
      board[sq(f, mr)] = mk('minion', side, id++);
    }
  }
  const st = {
    board,
    turn: 'b',
    mana: { b: CONFIG.mana.start, r: CONFIG.mana.start },
    ep: -1,              // en-passant target square, or -1
    ply: 0,
    status: 'playing',   // playing | checkmate | stalemate | resign | timeout
    winner: null,
    nextId: 100,
    captured: { b: [], r: [] }, // pieces each side has lost
  };
  gainMana(st, 'b');
  return st;
}

function mk(type, side, id) {
  return { id, type, side, moved: false, rooted: false };
}

export function clone(st) {
  return {
    ...st,
    board: st.board.map((p) => (p ? { ...p } : null)),
    mana: { ...st.mana },
    captured: { b: [...st.captured.b], r: [...st.captured.r] },
  };
}

function gainMana(st, side) {
  st.mana[side] = Math.min(CONFIG.mana.cap, st.mana[side] + CONFIG.mana.perTurn);
}

// ---------------------------------------------------------------- attacks

// Squares a piece threatens with a normal capture (ignores whose turn it is).
function attacksFrom(board, i, out) {
  const p = board[i];
  const f0 = fileOf(i), r0 = rankOf(i);
  const ray = (dirs) => {
    for (const [df, dr] of dirs) {
      let f = f0 + df, r = r0 + dr;
      while (onBoard(f, r)) {
        out.push(sq(f, r));
        if (board[sq(f, r)]) break;
        f += df; r += dr;
      }
    }
  };
  const jump = (deltas) => {
    for (const [df, dr] of deltas) if (onBoard(f0 + df, r0 + dr)) out.push(sq(f0 + df, r0 + dr));
  };
  switch (p.type) {
    case 'minion': jump([[1, fwd(p.side)], [-1, fwd(p.side)]]); break;
    case 'warrior': ray(ORTHO); break;
    case 'sniper': ray(DIAG); break;
    case 'archmage': ray(ALL8); break;
    case 'assassin': jump(KNIGHT); break;
    case 'king': jump(ALL8); break;
  }
}

// Is `target` attacked by any non-pinned piece of `bySide`?
export function isAttacked(board, target, bySide) {
  const tmp = [];
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (!p || p.side !== bySide || p.rooted) continue;
    tmp.length = 0;
    attacksFrom(board, i, tmp);
    if (tmp.includes(target)) return true;
  }
  return false;
}

// Squares of non-pinned `bySide` pieces that attack `target`.
export function attackersOf(board, target, bySide) {
  const out = [], tmp = [];
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (!p || p.side !== bySide || p.rooted) continue;
    tmp.length = 0;
    attacksFrom(board, i, tmp);
    if (tmp.includes(target)) out.push(i);
  }
  return out;
}

export function kingSquare(board, side) {
  return board.findIndex((p) => p && p.type === 'king' && p.side === side);
}

export function inCheck(st, side) {
  const k = kingSquare(st.board, side);
  return k >= 0 && isAttacked(st.board, k, other(side));
}

// Enemy pieces that are currently giving check to `side`.
export function checkers(st, side) {
  const k = kingSquare(st.board, side);
  const out = [];
  if (k < 0) return out;
  const tmp = [];
  for (let i = 0; i < 64; i++) {
    const p = st.board[i];
    if (!p || p.side === side || p.rooted) continue;
    tmp.length = 0;
    attacksFrom(st.board, i, tmp);
    if (tmp.includes(k)) out.push(i);
  }
  return out;
}

// ---------------------------------------------------------------- pseudo-legal actions

function pseudoMoves(st, i, out) {
  const { board } = st;
  const p = board[i];
  const f0 = fileOf(i), r0 = rankOf(i);
  const add = (to, extra) => out.push({ kind: 'move', from: i, to, ...extra });

  if (p.type === 'minion') {
    const d = fwd(p.side);
    const r1 = r0 + d;
    if (onBoard(f0, r1) && !board[sq(f0, r1)]) {
      add(sq(f0, r1));
      const r2 = r0 + 2 * d;
      if (r0 === startRank(p.side) && onBoard(f0, r2) && !board[sq(f0, r2)]) add(sq(f0, r2), { double: true });
    }
    for (const df of [-1, 1]) {
      const f = f0 + df;
      if (!onBoard(f, r1)) continue;
      const t = sq(f, r1);
      if (board[t] && board[t].side !== p.side) add(t);
      else if (t === st.ep) add(t, { ep: true });
    }
    return;
  }

  if (p.type === 'assassin' || p.type === 'king') {
    const deltas = p.type === 'assassin' ? KNIGHT : ALL8;
    for (const [df, dr] of deltas) {
      const f = f0 + df, r = r0 + dr;
      if (!onBoard(f, r)) continue;
      const t = sq(f, r);
      if (!board[t] || board[t].side !== p.side) add(t);
    }
    if (p.type === 'king') castles(st, i, out);
    return;
  }

  const dirs = p.type === 'warrior' ? ORTHO : p.type === 'sniper' ? DIAG : ALL8;
  for (const [df, dr] of dirs) {
    let f = f0 + df, r = r0 + dr;
    while (onBoard(f, r)) {
      const t = sq(f, r);
      if (board[t]) {
        if (board[t].side !== p.side) add(t);
        break;
      }
      add(t);
      f += df; r += dr;
    }
  }
}

function castles(st, k, out) {
  const { board } = st;
  const king = board[k];
  if (king.moved || king.rooted) return;
  const r = backRank(king.side);
  if (k !== sq(4, r)) return;
  const enemy = other(king.side);
  if (isAttacked(board, k, enemy)) return;
  // [rook file, squares that must be empty, squares the king crosses, king target, rook target]
  const options = [
    [7, [5, 6], [5, 6], 6, 5],
    [0, [1, 2, 3], [3, 2], 2, 3],
  ];
  for (const [rf, empty, cross, kf, rtf] of options) {
    const rook = board[sq(rf, r)];
    if (!rook || rook.type !== 'warrior' || rook.side !== king.side || rook.moved || rook.rooted) continue;
    if (empty.some((f) => board[sq(f, r)])) continue;
    if (cross.some((f) => isAttacked(board, sq(f, r), enemy))) continue;
    out.push({ kind: 'move', from: k, to: sq(kf, r), castle: { from: sq(rf, r), to: sq(rtf, r) } });
  }
}

function pseudoAbilities(st, i, out) {
  const { board } = st;
  const p = board[i];
  const def = CONFIG.abilities[p.type];
  if (!def || st.mana[p.side] < def.cost) return;
  const f0 = fileOf(i), r0 = rankOf(i);
  const add = (a) => out.push({ kind: 'ability', ability: p.type, from: i, ...a });

  if (p.type === 'warrior') {
    for (const [df, dr] of ALL8) {
      for (let dist = 1; dist <= def.range; dist++) {
        const f = f0 + df * dist, r = r0 + dr * dist;
        if (!onBoard(f, r)) break;
        const t = sq(f, r);
        const v = board[t];
        if (!v) continue;
        if (v.side === p.side || v.type === 'king') break;
        const tf = f + df * def.pushDistance, tr = r + dr * def.pushDistance;
        if (!onBoard(tf, tr)) break;
        const dest = sq(tf, tr);
        if (board[dest]) break;
        if (v.type === 'minion' && (tr === lastRank(v.side) || tr === backRank(v.side))) break;
        add({ target: t, to: dest });
        break;
      }
    }
  } else if (p.type === 'sniper') {
    for (const [df, dr] of DIAG) {
      for (let dist = 1; dist <= def.range; dist++) {
        const f = f0 + df * dist, r = r0 + dr * dist;
        if (!onBoard(f, r)) break;
        const t = sq(f, r);
        const v = board[t];
        if (!v) continue;
        if (v.side !== p.side && v.type !== 'king' && !v.rooted) add({ target: t });
        break;
      }
    }
  } else if (p.type === 'assassin') {
    for (let dr = -def.range; dr <= def.range; dr++) {
      for (let df = -def.range; df <= def.range; df++) {
        if (!df && !dr) continue;
        const f = f0 + df, r = r0 + dr;
        if (onBoard(f, r) && !board[sq(f, r)]) add({ to: sq(f, r) });
      }
    }
  } else if (p.type === 'king') {
    const count = board.filter((x) => x && x.side === p.side && x.type === 'minion').length;
    if (count >= CONFIG.maxMinions) return;
    for (const [df, dr] of ALL8) {
      const f = f0 + df, r = r0 + dr;
      if (!onBoard(f, r) || board[sq(f, r)]) continue;
      if (r === backRank(p.side) || r === lastRank(p.side)) continue;
      add({ to: sq(f, r) });
    }
  } else if (p.type === 'archmage') {
    const mine = [];
    for (let j = 0; j < 64; j++) {
      const q = board[j];
      if (q && q.side === p.side && q.type !== 'king' && !q.rooted) mine.push(j);
    }
    for (let a = 0; a < mine.length; a++) {
      for (let b = a + 1; b < mine.length; b++) {
        const A = board[mine[a]], B = board[mine[b]];
        if (A.type === B.type) continue;
        if (A.type === 'minion' && rankOf(mine[b]) === lastRank(A.side)) continue;
        if (B.type === 'minion' && rankOf(mine[a]) === lastRank(B.side)) continue;
        add({ target: mine[a], target2: mine[b] });
      }
    }
  }
}

// ---------------------------------------------------------------- apply

// Applies an action that is already known to be legal. Returns the events the
// renderer plays (animations and sounds listen to these, never to the board).
export function apply(st, a, quick = false) {
  const { board } = st;
  const side = st.turn;
  const events = [];
  const p = board[a.from];
  let newEp = -1;

  if (a.kind === 'move') {
    let victimSq = board[a.to] ? a.to : -1;
    if (a.ep) victimSq = sq(fileOf(a.to), rankOf(a.from));
    if (victimSq >= 0) {
      const v = board[victimSq];
      events.push({ type: 'capture', attacker: { ...p }, victim: { ...v }, from: a.from, to: a.to, at: victimSq });
      st.captured[v.side].push(v.type);
      board[victimSq] = null;
    } else {
      events.push({ type: 'move', piece: { ...p }, from: a.from, to: a.to });
    }
    board[a.to] = p;
    board[a.from] = null;
    p.moved = true;
    if (a.castle) {
      const rook = board[a.castle.from];
      board[a.castle.to] = rook;
      board[a.castle.from] = null;
      rook.moved = true;
      events.push({ type: 'move', piece: { ...rook }, from: a.castle.from, to: a.castle.to, castle: true });
    }
    if (a.double) newEp = sq(fileOf(a.from), (rankOf(a.from) + rankOf(a.to)) / 2);
    if (p.type === 'minion' && rankOf(a.to) === lastRank(side)) {
      p.type = a.promo || CONFIG.promoteTo;
      events.push({ type: 'promote', piece: { ...p }, at: a.to });
    }
  } else {
    const def = CONFIG.abilities[a.ability];
    st.mana[side] -= def.cost;
    events.push({ type: 'mana', side, amount: -def.cost });
    if (a.ability === 'warrior') {
      const v = board[a.target];
      board[a.to] = v; board[a.target] = null;
      if (v.type === 'minion' || v.type === 'warrior' || v.type === 'king') v.moved = true;
      events.push({ type: 'push', piece: { ...p }, at: a.from, victim: { ...v }, from: a.target, to: a.to });
    } else if (a.ability === 'sniper') {
      board[a.target].rooted = true;
      events.push({ type: 'pin', piece: { ...p }, at: a.from, victim: { ...board[a.target] }, target: a.target });
    } else if (a.ability === 'assassin') {
      board[a.to] = p; board[a.from] = null; p.moved = true;
      events.push({ type: 'blink', piece: { ...p }, from: a.from, to: a.to });
    } else if (a.ability === 'king') {
      const m = mk('minion', side, st.nextId++);
      m.moved = true; // summoned minions never get the double step
      board[a.to] = m;
      events.push({ type: 'summon', piece: { ...m }, king: a.from, at: a.to });
    } else if (a.ability === 'archmage') {
      const A = board[a.target], B = board[a.target2];
      board[a.target] = B; board[a.target2] = A;
      events.push({ type: 'swap', piece: { ...p }, at: a.from, a: { ...A }, b: { ...B }, sqA: a.target, sqB: a.target2 });
    }
  }

  st.ep = newEp;
  // A pin lasts through its owner's next turn: when that side has acted, it wears off.
  for (const q of board) if (q && q.side === side && q.rooted) { q.rooted = false; events.push({ type: 'unpin', id: q.id }); }
  st.ply++;
  st.turn = other(side);
  gainMana(st, st.turn);
  events.push({ type: 'turn', side: st.turn, mana: st.mana[st.turn] });
  if (quick) return events; // search uses this: no end-of-game bookkeeping

  const replies = legalActions(st);
  const check = inCheck(st, st.turn);
  if (!replies.length) {
    st.status = check ? 'checkmate' : 'stalemate';
    st.winner = check ? side : null;
    events.push({ type: 'end', status: st.status, winner: st.winner });
  } else if (check) {
    events.push({ type: 'check', side: st.turn, king: kingSquare(board, st.turn) });
  }
  return events;
}

// ---------------------------------------------------------------- legality

// Would `side` leave its own King attackable after this action?
function leavesKingSafe(st, a) {
  const side = st.turn;
  const s = clone(st);
  applyBoardOnly(s, a);
  const k = kingSquare(s.board, side);
  return !isAttacked(s.board, k, other(side));
}

// Board effect of an action, without turn bookkeeping (for the legality test).
function applyBoardOnly(s, a) {
  const b = s.board;
  if (a.kind === 'move') {
    const p = b[a.from];
    if (a.ep) b[sq(fileOf(a.to), rankOf(a.from))] = null;
    b[a.to] = p; b[a.from] = null;
    if (a.castle) { b[a.castle.to] = b[a.castle.from]; b[a.castle.from] = null; }
  } else if (a.ability === 'warrior') {
    b[a.to] = b[a.target]; b[a.target] = null;
  } else if (a.ability === 'sniper') {
    b[a.target].rooted = true;
  } else if (a.ability === 'assassin') {
    b[a.to] = b[a.from]; b[a.from] = null;
  } else if (a.ability === 'king') {
    b[a.to] = mk('minion', s.turn, -1);
  } else if (a.ability === 'archmage') {
    const A = b[a.target]; b[a.target] = b[a.target2]; b[a.target2] = A;
  }
}

export function legalActions(st, from = null) {
  if (st.status !== 'playing') return [];
  const out = [];
  for (let i = 0; i < 64; i++) {
    if (from !== null && i !== from) continue;
    const p = st.board[i];
    if (!p || p.side !== st.turn || p.rooted) continue;
    pseudoMoves(st, i, out);
    pseudoAbilities(st, i, out);
  }
  return out.filter((a) => leavesKingSafe(st, a));
}

// Stable string key: lets both players agree that an incoming action is legal.
export function actionKey(a) {
  return [a.kind, a.ability || '', a.from, a.to ?? '', a.target ?? '', a.target2 ?? '', a.promo || ''].join(':');
}

export function findLegal(st, a) {
  const key = actionKey(a);
  return legalActions(st).find((x) => actionKey(x) === key) || null;
}

// Human-readable move log line.
const FILES = 'abcdefgh';
export const sqName = (i) => FILES[fileOf(i)] + (rankOf(i) + 1);

export function describe(events) {
  const name = (t) => PIECE_INFO[t].name;
  for (const e of events) {
    if (e.type === 'capture') return `${name(e.attacker.type)} ${sqName(e.from)} slays ${name(e.victim.type)}`;
    if (e.type === 'move' && e.castle) return 'King castles';
    if (e.type === 'move') return `${name(e.piece.type)} ${sqName(e.from)} → ${sqName(e.to)}`;
    if (e.type === 'push') return `Warrior shoves ${name(e.victim.type)} to ${sqName(e.to)}`;
    if (e.type === 'pin') return `Sniper pins ${name(e.victim.type)}`;
    if (e.type === 'blink') return `Assassin shadowsteps to ${sqName(e.to)}`;
    if (e.type === 'summon') return `King summons a Minion`;
    if (e.type === 'swap') return `Archmage swaps ${name(e.a.type)} ⇄ ${name(e.b.type)}`;
  }
  return '';
}
