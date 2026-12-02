// grid.js — the letter board: seeded random generation, chain-aware
// placement so a round is always playable, and the word finder the Hint
// button uses. Pure logic, no DOM: the same code runs in the browser and
// in the Node test harness.
import { WORDS, WORDS_BY_FIRST } from "./words.js";

export const GRID_SIZE = 5;

// Small deterministic RNG (mulberry32) so a ?seed= URL replays one board.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Weighted letter bag: common letters show up more, vowels stay plentiful
// so words are actually formable.
const LETTER_BAG =
  "EEEEEEEEAAAAAAIIIIOOOOUU" +
  "TTTTNNNSSSHHRRDDLLCCMM" +
  "FFGGPPBBVVKKJQXZYYWW";
export function randomLetter(rng) {
  return LETTER_BAG[Math.floor(rng() * LETTER_BAG.length)];
}

export function cellIndex(row, col) {
  return row * GRID_SIZE + col;
}

export function neighboursOf(index) {
  const row = Math.floor(index / GRID_SIZE);
  const col = index % GRID_SIZE;
  const out = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr;
      const c = col + dc;
      if (r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE) {
        out.push(cellIndex(r, c));
      }
    }
  }
  return out;
}

// Pick a chain of dictionary words where each word starts with the last
// letter of the previous one. This is the seed the board is built from.
// A chain that dead-ends (a last letter with no follower word) restarts
// from a fresh word instead of returning short.
export function pickSeedChain(rng, count) {
  const starters = WORDS.filter((w) => w.length >= 3 && w.length <= 5);
  for (let attempt = 0; attempt < 60; attempt++) {
    const chain = [starters[Math.floor(rng() * starters.length)]];
    while (chain.length < count) {
      const last = chain[chain.length - 1];
      const next = WORDS_BY_FIRST.get(last[last.length - 1]) || [];
      const pool = next.filter(
        (w) => w.length >= 3 && w.length <= 5 && !chain.includes(w)
      );
      if (pool.length === 0) break;
      chain.push(pool[Math.floor(rng() * pool.length)]);
    }
    if (chain.length >= count) return chain;
  }
  return [];
}

// Lay one word on the board as a connected path of empty cells (or cells
// already holding the same letter). Returns the path or null.
function layWordPath(grid, word, rng) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const start = Math.floor(rng() * GRID_SIZE * GRID_SIZE);
    if (grid[start] !== "" && grid[start] !== word[0]) continue;
    const path = [start];
    const used = new Set([start]);
    let ok = true;
    for (let i = 1; i < word.length; i++) {
      const options = neighboursOf(path[path.length - 1]).filter(
        (n) => !used.has(n) && (grid[n] === "" || grid[n] === word[i])
      );
      if (options.length === 0) {
        ok = false;
        break;
      }
      const next = options[Math.floor(rng() * options.length)];
      path.push(next);
      used.add(next);
    }
    if (!ok) continue;
    for (let i = 0; i < word.length; i++) grid[path[i]] = word[i];
    return path;
  }
  return null;
}

// Build a board: lay the seed chain first so its words are always on it,
// then fill the rest with weighted random letters.
export function generateGrid(seed) {
  const rng = makeRng(seed);
  for (let retry = 0; retry < 200; retry++) {
    const grid = new Array(GRID_SIZE * GRID_SIZE).fill("");
    const chain = pickSeedChain(rng, 4);
    let placed = 0;
    for (const word of chain) {
      if (layWordPath(grid, word, rng)) placed++;
    }
    // Every chain word must be on the board: the round is only fair if
    // the chain it was seeded with is actually playable.
    if (chain.length < 4 || placed < chain.length) continue;
    for (let i = 0; i < grid.length; i++) {
      if (grid[i] === "") grid[i] = randomLetter(rng);
    }
    return { grid, chain, seed };
  }
  // Fallback: a plain random board (should not happen in practice).
  const grid = new Array(GRID_SIZE * GRID_SIZE);
  for (let i = 0; i < grid.length; i++) grid[i] = randomLetter(rng);
  return { grid, chain: [], seed };
}

// Depth-first search: can `word` be spelled on this board with adjacent,
// non-repeating cells? Returns the cell path or null.
export function findWordPath(grid, word) {
  const first = word[0];
  const starts = [];
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] === first) starts.push(i);
  }
  for (const start of starts) {
    const path = dfs(grid, word, 0, start, new Set());
    if (path) return path;
  }
  return null;
}

function dfs(grid, word, pos, index, used) {
  if (grid[index] !== word[pos]) return null;
  used.add(index);
  if (pos === word.length - 1) return [index];
  for (const n of neighboursOf(index)) {
    if (used.has(n)) continue;
    const rest = dfs(grid, word, pos + 1, n, used);
    if (rest) return [index, ...rest];
  }
  used.delete(index);
  return null;
}

// Find any dictionary word on the board whose first letter is `startLetter`
// (the chain rule) and that is not in `usedWords`. Longest first, so the
// hint is worth playing. Returns { word, path } or null.
export function findHint(grid, startLetter, usedWords) {
  const pool = (WORDS_BY_FIRST.get(startLetter) || [])
    .filter((w) => w.length >= 3 && !usedWords.has(w))
    .sort((a, b) => b.length - a.length);
  for (const word of pool) {
    const path = findWordPath(grid, word);
    if (path) return { word, path };
  }
  return null;
}

// How many dictionary words of length >= 3 exist on this board at all.
// Used by the self-test to prove a board is playable.
export function countPlayableWords(grid) {
  let count = 0;
  for (const w of new Set(WORDS)) {
    if (w.length >= 3 && findWordPath(grid, w)) count++;
  }
  return count;
}
