// ui.js — renders the game state into the page and wires the player's
// clicks and keys. All game rules live in logic.js; this file only shows.
import {
  selectedWord,
  canSelect,
  selectCell,
  clearSelection,
  submitWord,
  startGame,
  useHint,
  shuffleBoard,
  bestWord,
} from "./logic.js";

const LETTER_VALUES = { J: 4, Q: 4, X: 4, Z: 4, K: 2, F: 2, V: 2, W: 2, Y: 2, B: 2 };

export function buildBoard(root, game, onAction) {
  root.innerHTML = "";
  game.grid.forEach((letter, index) => {
    const tile = document.createElement("button");
    tile.className = "tile";
    tile.type = "button";
    tile.dataset.index = String(index);
    tile.innerHTML =
      `<span class="tile-letter">${letter}</span>` +
      `<span class="tile-value">${LETTER_VALUES[letter] || 1}</span>`;
    tile.addEventListener("click", () => onAction({ type: "select", index }));
    root.appendChild(tile);
  });
}

export function paintBoard(root, game) {
  const selected = new Set(game.selection);
  const hintPath = game.hint ? new Set(game.hint.path) : new Set();
  for (const tile of root.children) {
    const index = Number(tile.dataset.index);
    tile.classList.toggle("selected", selected.has(index));
    tile.classList.toggle("hint", hintPath.has(index) && !selected.has(index));
    tile.disabled = game.status !== "playing" || (game.selection.length > 0 && !canSelect(game, index) && !selected.has(index));
  }
}

export function paintHud(game, els) {
  els.score.textContent = String(game.score);
  els.chain.textContent = `x${Math.max(1, game.chainLength)}`;
  els.words.textContent = String(game.wordsFound);
  els.timer.textContent = `${Math.floor(game.secondsLeft / 60)}:${String(game.secondsLeft % 60).padStart(2, "0")}`;
  els.timerBar.style.width = `${(game.secondsLeft / 90) * 100}%`;
  els.timerBar.classList.toggle("low", game.secondsLeft <= 15);
  els.nextLetter.textContent = game.requiredStart
    ? `Next word must start with “${game.requiredStart.toUpperCase()}”`
    : "First word: any word of 3+ letters";
  els.currentWord.textContent = selectedWord(game).toUpperCase() || "—";
  els.feedback.textContent = game.feedback;
  els.feedback.className = `feedback ${game.feedbackKind}`;
  els.submit.disabled = game.status !== "playing" || game.selection.length === 0;
  els.hint.disabled = game.status !== "playing";
  els.shuffle.disabled = game.status !== "playing";
  els.playedList.innerHTML = game.playedWords
    .slice()
    .reverse()
    .map(
      (entry) =>
        `<li><b>${entry.word.toUpperCase()}</b><span>+${entry.points} · chain x${entry.chainStep}</span></li>`
    )
    .join("");
}

export function showHowTo(els) {
  els.howTo.classList.remove("hidden");
  els.endScreen.classList.add("hidden");
}

export function hideHowTo(els) {
  els.howTo.classList.add("hidden");
}

export function showEnd(game, els) {
  const best = bestWord(game);
  els.finalScore.textContent = String(game.score);
  els.finalWords.textContent = String(game.wordsFound);
  els.finalChain.textContent = String(game.chainLength);
  els.finalBest.textContent = best ? `${best.word.toUpperCase()} (+${best.points})` : "—";
  els.endScreen.classList.remove("hidden");
}

export function hideEnd(els) {
  els.endScreen.classList.add("hidden");
}

// Wire every control on the page to the game. Returns a handle with the
// pieces main.js needs (tick loop and shot presets).
export function wireGame(game, els) {
  buildBoard(els.board, game, (action) => {
    if (action.type === "select") {
      if (selectCell(game, action.index)) {
        game.hint = null;
        refresh(game, els);
      }
    }
  });

  els.submit.addEventListener("click", () => {
    submitWord(game);
    refresh(game, els);
  });
  els.clear.addEventListener("click", () => {
    clearSelection(game);
    refresh(game, els);
  });
  els.hint.addEventListener("click", () => {
    useHint(game);
    refresh(game, els);
  });
  els.shuffle.addEventListener("click", () => {
    shuffleBoard(game, (Math.random() * 1e9) | 0);
    buildBoard(els.board, game, (action) => {
      if (action.type === "select" && selectCell(game, action.index)) {
        game.hint = null;
        refresh(game, els);
      }
    });
    refresh(game, els);
  });
  els.playAgain.addEventListener("click", () => window.location.reload());
  els.howToPlay.addEventListener("click", () => showHowTo(els));
  els.startButton.addEventListener("click", () => {
    hideHowTo(els);
    startGame(game);
    refresh(game, els);
  });
  els.closeHowTo.addEventListener("click", () => {
    hideHowTo(els);
    if (game.status === "ready") {
      startGame(game);
      refresh(game, els);
    }
  });

  document.addEventListener("keydown", (event) => {
    if (game.status !== "playing") return;
    if (event.key === "Enter") {
      submitWord(game);
      refresh(game, els);
    } else if (event.key === "Backspace") {
      clearSelection(game);
      refresh(game, els);
    } else if (event.key.toLowerCase() === "h") {
      useHint(game);
      refresh(game, els);
    }
  });

  refresh(game, els);
}

export function refresh(game, els) {
  paintBoard(els.board, game);
  paintHud(game, els);
}
