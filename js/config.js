// WARBOARD — balance sheet.
// Every number that decides how the game plays lives here. Change a value,
// reload the page, play again. Nothing else in the code needs to change.

export const CONFIG = {
  mana: {
    start: 0,        // mana each side starts with
    perTurn: 1,      // mana gained at the start of each of your turns
    cap: 6,          // most mana you can hold
  },

  clock: {
    minutes: 5,      // per player, for the timed mode
    incrementSec: 3, // added after each of your moves
  },

  // Promotion: what a Minion becomes on the far rank.
  promoteTo: 'archmage',

  // Most Minions one side may have on the board (limits the King's summon).
  maxMinions: 8,

  abilities: {
    warrior:  { name: 'Shield Bash',   cost: 2, range: 1, pushDistance: 1 },
    sniper:   { name: 'Pinning Shot',  cost: 3, range: 7 },
    assassin: { name: 'Shadowstep',    cost: 4, range: 2 },
    king:     { name: 'Call to Arms',  cost: 5 },
    archmage: { name: 'Arcane Swap',   cost: 6 },
    minion:   null,
  },
};
