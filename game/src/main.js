// main.js — boots WORDCHAIN: reads ?seed= and ?shot= from the URL,
// builds the game, wires the UI and runs the round timer.
//
// ?shot=start renders the how-to-play screen, ?shot=play a round in
// progress and ?shot=end the finished round — the screenshots are taken
// from these states, so they are deterministic for a given seed.
import { createGame, startGame, submitWord, tick } from "./logic.js";
import { findHint } from "./grid.js";
import { wireGame, refresh, showHowTo, showEnd, hideHowTo } from "./ui.js";

function elementIds() {
  const ids = [
    "board", "score", "chain", "words", "timer", "timerBar", "nextLetter",
    "currentWord", "feedback", "submit", "clear", "hint", "shuffle",
    "playedList", "howTo", "endScreen", "finalScore", "finalWords",
    "finalChain", "finalBest", "playAgain", "howToPlay", "startButton",
    "closeHowTo",
  ];
  const els = {};
  for (const id of ids) els[id] = document.getElementById(id);
  return els;
}

// Play one hint word end to end: select its path, submit it.
function autoPlayWord(game) {
  const found = game.requiredStart
    ? findHint(game.grid, game.requiredStart, game.usedWords)
    : findHint(game.grid, "e", game.usedWords) ||
      findHint(game.grid, "a", game.usedWords) ||
      findHint(game.grid, "t", game.usedWords);
  if (!found) return false;
  game.selection = [...found.path];
  const result = submitWord(game);
  return result.ok;
}

function applyShot(game, els, shot) {
  if (shot === "play") {
    hideHowTo(els);
    startGame(game);
    autoPlayWord(game);
    autoPlayWord(game);
    autoPlayWord(game);
    // Leave a word half-spelled: the next hint's first two tiles selected.
    const next = game.requiredStart
      ? findHint(game.grid, game.requiredStart, game.usedWords)
      : null;
    if (next) game.selection = next.path.slice(0, 2);
    game.secondsLeft = 47;
    game.feedback = "Three words linked — the chain multiplier is climbing.";
    game.feedbackKind = "good";
  } else if (shot === "end") {
    hideHowTo(els);
    startGame(game);
    autoPlayWord(game);
    autoPlayWord(game);
    autoPlayWord(game);
    autoPlayWord(game);
    game.secondsLeft = 0;
    game.status = "over";
    showEnd(game, els);
  } else {
    // start: the how-to-play screen over a fresh board.
    showHowTo(els);
  }
  refresh(game, els);
}

function main() {
  const params = new URLSearchParams(window.location.search);
  const seed = Number(params.get("seed") || (Math.random() * 1e9) | 0);
  const shot = params.get("shot") || "";
  const game = createGame(seed);
  const els = elementIds();
  wireGame(game, els);

  if (shot === "play" || shot === "end") {
    // Static render for the screenshot: no ticking clock.
    applyShot(game, els, shot);
    return;
  }
  if (shot === "start") {
    applyShot(game, els, shot);
    return;
  }

  // Normal play: the how-to screen first, then a live 90-second round.
  showHowTo(els);
  window.setInterval(() => {
    if (game.status !== "playing") return;
    tick(game);
    if (game.status === "over") showEnd(game, els);
    refresh(game, els);
  }, 1000);
}

main();
