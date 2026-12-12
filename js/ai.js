// WARBOARD — computer opponent.
// Looks two half-moves ahead (its move, your best reply), then judges the position:
// material, pieces left hanging, mana in hand, centre and Minion progress.
// It knows every power, because it searches the same legal actions you get.

import * as R from './rules.js?v=5';

const VAL = { minion: 1, assassin: 3.1, sniper: 3.3, warrior: 5, archmage: 9, king: 0 };
const MATE = 10000;

function centre(i) {
  const f = R.fileOf(i), r = R.rankOf(i);
  return 3.5 - Math.max(Math.abs(f - 3.5), Math.abs(r - 3.5));
}

// Static score from `me`'s point of view. `toMove` may capture next, so its
// opponent's undefended or under-defended pieces count as partly lost.
function evaluate(st, me) {
  const b = st.board;
  let score = 0;
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!p) continue;
    let v = VAL[p.type];
    if (p.type === 'minion') v += 0.08 * (p.side === 'b' ? R.rankOf(i) - 1 : 6 - R.rankOf(i));
    else if (p.type !== 'king') v += 0.06 * centre(i);
    score += p.side === me ? v : -v;
  }
  score += 0.18 * (st.mana[me] - st.mana[R.other(me)]);

  // hanging pieces of the side that just moved
  const victim = R.other(st.turn);
  let worst = 0;
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!p || p.side !== victim || p.type === 'king') continue;
    const atk = R.attackersOf(b, i, st.turn);
    if (!atk.length) continue;
    const defended = R.isAttacked(b, i, victim);
    const loss = defended ? Math.max(0, VAL[p.type] - cheapestAttacker(b, i, st.turn)) : VAL[p.type];
    if (loss > worst) worst = loss;
  }
  score += (victim === me ? -1 : 1) * worst * 0.85;
  if (R.inCheck(st, R.other(st.turn)) === false && R.inCheck(st, st.turn)) score += st.turn === me ? -0.3 : 0.3;
  return score;
}

function cheapestAttacker(b, target, side) {
  let best = 99;
  for (const i of R.attackersOf(b, target, side)) best = Math.min(best, VAL[b[i].type] || 0.5);
  return best === 99 ? 0 : best;
}

// Returns the chosen action, or null if there is none.
export function chooseAction(st) {
  const me = st.turn;
  const mine = R.legalActions(st);
  if (!mine.length) return null;
  let best = -Infinity, choices = [];
  for (const a of mine) {
    const s1 = R.clone(st);
    R.apply(s1, a, true);
    const replies = R.legalActions(s1);
    let worst;
    if (!replies.length) worst = R.inCheck(s1, s1.turn) ? MATE : 0;
    else {
      worst = Infinity;
      for (const r of replies) {
        const s2 = R.clone(s1);
        R.apply(s2, r, true);
        const v = evaluate(s2, me);
        if (v < worst) worst = v;
        if (worst < best - 0.05) break; // cannot beat what we already have
      }
    }
    // spending mana must buy something: a tiny tax keeps it from casting for nothing
    if (a.kind === 'ability') worst -= 0.12;
    if (worst > best + 0.05) { best = worst; choices = [a]; }
    else if (Math.abs(worst - best) <= 0.05) choices.push(a);
  }
  return choices[Math.floor(Math.random() * choices.length)];
}
