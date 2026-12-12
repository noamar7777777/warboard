// Rules tests. Run: node tests/rules.test.mjs
import { CONFIG } from '../js/config.js';
import * as R from '../js/rules.js';

let pass = 0, fail = 0;
const t = (name, cond, extra = '') => {
  if (cond) pass++; else { fail++; console.log('FAIL', name, extra); }
};

const MAP = { p: 'minion', r: 'warrior', n: 'assassin', b: 'sniper', q: 'archmage', k: 'king' };
// Classic FEN, uppercase = Blue (white), lowercase = Red (black).
function fromFEN(fen, mana = 0) {
  const [rows, turn, castle, ep] = fen.split(' ');
  const st = R.newGame();
  st.board.fill(null);
  let id = 1;
  rows.split('/').forEach((row, ri) => {
    const rank = 7 - ri; let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) { f += +ch; continue; }
      const side = ch === ch.toUpperCase() ? 'b' : 'r';
      st.board[R.sq(f, rank)] = { id: id++, type: MAP[ch.toLowerCase()], side, moved: true, rooted: false };
      f++;
    }
  });
  const unmove = (f, r) => { const p = st.board[R.sq(f, r)]; if (p) p.moved = false; };
  if (castle.includes('K')) { unmove(4, 0); unmove(7, 0); }
  if (castle.includes('Q')) { unmove(4, 0); unmove(0, 0); }
  if (castle.includes('k')) { unmove(4, 7); unmove(7, 7); }
  if (castle.includes('q')) { unmove(4, 7); unmove(0, 7); }
  // minions on their start rank still have the double step
  for (let i = 0; i < 64; i++) {
    const p = st.board[i];
    if (p && p.type === 'minion' && R.rankOf(i) === (p.side === 'b' ? 1 : 6)) p.moved = false;
  }
  st.turn = turn === 'w' ? 'b' : 'r';
  st.ep = ep === '-' ? -1 : R.sq(ep.charCodeAt(0) - 97, +ep[1] - 1);
  st.mana = { b: mana, r: mana };
  return st;
}

function perft(st, d) {
  if (d === 0) return 1;
  const acts = R.legalActions(st);
  if (d === 1) return acts.length;
  let n = 0;
  for (const a of acts) { const s = R.clone(st); R.apply(s, a); n += perft(s, d - 1); }
  return n;
}

// ---- 1. Pure chess must be exact: switch every ability off and count positions.
const saved = JSON.parse(JSON.stringify(CONFIG.abilities));
for (const k of Object.keys(CONFIG.abilities)) if (CONFIG.abilities[k]) CONFIG.abilities[k].cost = 999;
{
  const st = R.newGame();
  t('perft start d1', perft(st, 1) === 20);
  t('perft start d2', perft(st, 2) === 400);
  t('perft start d3', perft(st, 3) === 8902, perft(st, 3));
  const kiwi = fromFEN('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -');
  t('perft kiwipete d1', perft(kiwi, 1) === 48, perft(kiwi, 1));
  t('perft kiwipete d2', perft(kiwi, 2) === 2039, perft(kiwi, 2));
  const p3 = fromFEN('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -');
  t('perft pos3 d3', perft(p3, 3) === 2812, perft(p3, 3));
  const p4 = fromFEN('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -');
  // Chess counts 264; WARBOARD always promotes to the Archmage, so the 12 promotions x 3
  // under-promotions (36) do not exist here: 264 - 36 = 228.
  t('perft pos4 d2 (no under-promotion)', perft(p4, 2) === 228, perft(p4, 2));
  // Fool's mate
  let s = R.newGame();
  const play = (from, to) => { const a = R.legalActions(s).find((x) => x.kind === 'move' && x.from === from && x.to === to); if (!a) throw new Error('illegal ' + from + to); return R.apply(s, a); };
  play(R.sq(5, 1), R.sq(5, 2)); play(R.sq(4, 6), R.sq(4, 4)); play(R.sq(6, 1), R.sq(6, 3));
  const ev = play(R.sq(3, 7), R.sq(7, 3));
  t('fools mate', s.status === 'checkmate' && s.winner === 'r', s.status);
  t('end event', ev.some((e) => e.type === 'end'));
}
Object.assign(CONFIG.abilities, saved);
for (const k of Object.keys(saved)) if (saved[k]) CONFIG.abilities[k] = saved[k];

// ---- 2. Mana
{
  const s = R.newGame();
  t('blue starts with 1 mana', s.mana.b === 1 && s.mana.r === 0);
  for (let i = 0; i < 20; i++) { s.mana.b = Math.min(s.mana.b, 6); }
  const s2 = fromFEN('4k3/8/8/8/8/8/8/4K3 w - -', 6);
  const a = R.legalActions(s2).find((x) => x.kind === 'move');
  R.apply(s2, a);
  t('mana capped at 6', s2.mana.r === 6, s2.mana.r);
}

// ---- 3. Sniper pin escapes check: the pinned checker stops threatening.
{
  // Blue K e1, Blue Sniper c3; Red Warrior on e8 checking down the e-file? Use a6-e2 diagonal:
  // Red archmage h4 gives check to e1 via diagonal h4-e1. Blue sniper at f6? Simpler:
  // Red Warrior e5 checks e1; Blue Sniper c3 sees e5 diagonally (c3-d4-e5).
  const s = fromFEN('4k3/8/8/4r3/8/2B5/8/4K3 w - -', 3);
  t('in check', R.inCheck(s, 'b'));
  const pin = R.legalActions(s).find((x) => x.kind === 'ability' && x.ability === 'sniper' && x.target === R.sq(4, 4));
  t('pinning the checker is legal', !!pin);
  R.apply(s, pin);
  t('pinned warrior cannot act', R.legalActions(s, R.sq(4, 4)).length === 0);
  t('mana spent', s.mana.b === 0);
  // Red moves something else (king); pin wears off after Red acts.
  const km = R.legalActions(s).find((x) => x.from === R.sq(4, 7));
  R.apply(s, km);
  t('pin wears off after owner turn', s.board[R.sq(4, 4)].rooted === false);
}

// ---- 4. Checkmate must count abilities: a mate that a summon can block is not mate.
{
  // Blue King h2, own Minions g3 h3. Red Warriors a2 (check along rank 2) and a1 (covers rank 1).
  const fen = '7k/8/8/8/8/6PP/r6K/r7 w - -';
  const s = fromFEN(fen, 0);
  t('in check', R.inCheck(s, 'b'));
  t('without mana it is checkmate', R.legalActions(s).length === 0);
  const s2 = fromFEN(fen, 5);
  const acts = R.legalActions(s2);
  t('with 5 mana the only escape is a summon on g2', acts.length === 1 && acts[0].ability === 'king' && acts[0].to === R.sq(6, 1), JSON.stringify(acts));
}

// ---- 5. Warrior shove, Assassin shadowstep, Archmage swap
{
  const s = fromFEN('4k3/8/8/8/3n4/3R4/8/4K3 w - -', 2);
  const push = R.legalActions(s).find((x) => x.ability === 'warrior');
  t('warrior can shove adjacent enemy', push && push.target === R.sq(3, 3) && push.to === R.sq(3, 4), JSON.stringify(push));
  R.apply(s, push);
  t('shoved piece moved', s.board[R.sq(3, 4)]?.type === 'assassin' && !s.board[R.sq(3, 3)]);

  const s2 = fromFEN('4k3/8/8/8/8/8/8/N3K3 w - -', 4);
  const blinks = R.legalActions(s2).filter((x) => x.ability === 'assassin');
  t('shadowstep range 2 from corner', blinks.length === 8, blinks.length);

  const s3 = fromFEN('4k3/8/8/8/8/8/P7/R2QK3 w - -', 6);
  const swaps = R.legalActions(s3).filter((x) => x.ability === 'archmage');
  t('swap pairs exclude king', swaps.length === 3, swaps.length);
  t('cannot shove king', !R.legalActions(fromFEN('8/8/8/8/8/3k4/3R4/K7 w - -', 6)).some((x) => x.ability === 'warrior'));
}

// ---- 6. Promotion & determinism
{
  const s = fromFEN('4k3/P7/8/8/8/8/8/4K3 w - -', 0);
  const a = R.legalActions(s).find((x) => x.from === R.sq(0, 6) && x.to === R.sq(0, 7));
  const ev = R.apply(s, a);
  t('minion promotes to archmage', s.board[R.sq(0, 7)].type === 'archmage' && ev.some((e) => e.type === 'promote'));

  // Two games fed the same random actions end identical.
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const g1 = R.newGame(), g2 = R.newGame();
  for (let i = 0; i < 120 && g1.status === 'playing'; i++) {
    const acts = R.legalActions(g1);
    const a = acts[Math.floor(rnd() * acts.length)];
    R.apply(g1, a);
    const b = R.findLegal(g2, JSON.parse(JSON.stringify(a)));
    if (!b) { t('replay found action', false, i); break; }
    R.apply(g2, b);
  }
  t('replayed games identical', JSON.stringify(g1) === JSON.stringify(g2));
}

// ---- 7. Random self-play never leaves a king capturable and never crashes
{
  let seed = 99; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let ok = true, games = 0, mates = 0;
  for (let g = 0; g < 40; g++) {
    const s = R.newGame();
    for (let i = 0; i < 300 && s.status === 'playing'; i++) {
      const acts = R.legalActions(s);
      const mover = s.turn;
      R.apply(s, acts[Math.floor(rnd() * acts.length)]);
      const k = R.kingSquare(s.board, mover);
      if (k < 0 || R.isAttacked(s.board, k, R.other(mover))) { ok = false; break; }
    }
    games++; if (s.status === 'checkmate') mates++;
  }
  t('self-play: kings always safe after own action', ok);
  console.log(`self-play: ${games} games, ${mates} checkmates`);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
