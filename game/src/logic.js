// logic.js — the rules of WORDCHAIN, as pure state. No DOM here: the UI
// renders this state and sends player actions back in.
import { WORD_SET } from "./words.js";
import { generateGrid, findWordPath, findHint, neighboursOf } from "./grid.js";

export const ROUND_SECONDS = 90;
export const MIN_WORD = 3;
export const HINT_COST_SECONDS = 5;

export function letterPoints(letter) {
  // Rare letters pay more: the score rewards reaching for them.
  if ("JQXZ".includes(letter)) return 4;
  if ("KFVWYB".includes(letter)) return 2;
  return 1;
}

export function wordBasePoints(word) {
  let points = 0;
  for (const ch of word.toUpperCase()) points += letterPoints(ch);
  return points;
}

export function createGame(seed) {
  const { grid, chain } = generateGrid(seed);
  return {
    seed,
    grid,
    seedChain: chain,
    status: "ready", // ready | playing | over
    secondsLeft: ROUND_SECONDS,
    score: 0,
    chainLength: 0,
    requiredStart: null, // first letter the next word must start with
    selection: [], // cell indexes, in click order
    playedWords: [], // { word, points, chainStep }
    usedWords: new Set(),
    feedback: "",
    feedbackKind: "", // "" | "good" | "bad" | "info"
    hint: null, // { word, path } while a hint is shown
    wordsFound: 0,
  };
}

export function selectedWord(game) {
  return game.selection.map((i) => game.grid[i]).join("").toLowerCase();
}

export function canSelect(game, index) {
  if (game.status !== "playing") return false;
  if (game.selection.includes(index)) return false;
  if (game.selection.length === 0) return true;
  const last = game.selection[game.selection.length - 1];
  return neighboursOf(last).includes(index);
}

export function selectCell(game, index) {
  if (!canSelect(game, index)) return false;
  game.selection = [...game.selection, index];
  game.feedback = "";
  game.feedbackKind = "";
  return true;
}

export function clearSelection(game) {
  game.selection = [];
  game.feedback = "";
  game.feedbackKind = "";
}

export function startGame(game) {
  game.status = "playing";
  game.feedback = "Find a word of 3+ letters — tap adjacent tiles.";
  game.feedbackKind = "info";
}

export function submitWord(game) {
  const word = selectedWord(game);
  game.selection = [];
  if (word.length < MIN_WORD) {
    game.feedback = `Too short — words need at least ${MIN_WORD} letters.`;
    game.feedbackKind = "bad";
    return { ok: false, reason: "short" };
  }
  if (!WORD_SET.has(word)) {
    game.feedback = `"${word.toUpperCase()}" is not in the word list. Try another.`;
    game.feedbackKind = "bad";
    return { ok: false, reason: "not-word" };
  }
  if (game.usedWords.has(word)) {
    game.feedback = `"${word.toUpperCase()}" was already played. Chain something new.`;
    game.feedbackKind = "bad";
    return { ok: false, reason: "repeat" };
  }
  if (game.requiredStart && word[0] !== game.requiredStart) {
    game.feedback = `The chain needs a word starting with "${game.requiredStart.toUpperCase()}".`;
    game.feedbackKind = "bad";
    return { ok: false, reason: "chain-break" };
  }
  const chainStep = game.chainLength + 1;
  const points = wordBasePoints(word) * chainStep;
  game.score += points;
  game.chainLength = chainStep;
  game.requiredStart = word[word.length - 1];
  game.usedWords.add(word);
  game.playedWords = [...game.playedWords, { word, points, chainStep }];
  game.wordsFound++;
  game.hint = null;
  game.feedback = `+${points} — "${word.toUpperCase()}" links the chain (x${chainStep}). Next word starts with "${game.requiredStart.toUpperCase()}".`;
  game.feedbackKind = "good";
  return { ok: true, word, points, chainStep };
}

export function useHint(game) {
  if (game.status !== "playing") return null;
  if (game.secondsLeft <= HINT_COST_SECONDS) {
    game.feedback = "Not enough time left for a hint.";
    game.feedbackKind = "bad";
    return null;
  }
  const startLetter = game.requiredStart || null;
  // No chain yet: any first letter works, so hint the longest word around.
  let found = null;
  if (startLetter) {
    found = findHint(game.grid, startLetter, game.usedWords);
  } else {
    for (const letter of "etaoins") {
      found = findHint(game.grid, letter, game.usedWords);
      if (found) break;
    }
    if (!found) {
      for (let c = 97; c <= 122; c++) {
        found = findHint(game.grid, String.fromCharCode(c), game.usedWords);
        if (found) break;
      }
    }
  }
  if (!found) {
    game.feedback = "No hint found on this board — shuffle it.";
    game.feedbackKind = "bad";
    return null;
  }
  game.secondsLeft -= HINT_COST_SECONDS;
  game.hint = found;
  game.feedback = `Hint (-${HINT_COST_SECONDS}s): "${found.word.toUpperCase()}" is on the board.`;
  game.feedbackKind = "info";
  return found;
}

export function shuffleBoard(game, seed) {
  const { grid } = generateGrid(seed);
  game.grid = grid;
  game.selection = [];
  game.hint = null;
  game.feedback = "Fresh letters — the chain stays, the board changes.";
  game.feedbackKind = "info";
}

export function tick(game) {
  if (game.status !== "playing") return;
  game.secondsLeft -= 1;
  if (game.secondsLeft <= 0) {
    game.secondsLeft = 0;
    game.status = "over";
    game.selection = [];
    game.hint = null;
  }
}

export function bestWord(game) {
  if (game.playedWords.length === 0) return null;
  return game.playedWords.reduce((best, entry) =>
    entry.points > best.points ? entry : best
  );
}

// Validate a word against the board (used by the self-test): is it on the
// grid, in the list, and does it obey the chain rule?
export function checkWordOnBoard(game, word) {
  if (!WORD_SET.has(word)) return { ok: false, reason: "not-word" };
  if (!findWordPath(game.grid, word)) return { ok: false, reason: "not-on-board" };
  if (game.requiredStart && word[0] !== game.requiredStart) {
    return { ok: false, reason: "chain-break" };
  }
  return { ok: true };
}
