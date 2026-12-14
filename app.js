"use strict";
const $ = id => document.getElementById(id);
const DICTIONARY_PATH = "./resources/TileWordsDictionary.json";
const OVERVIEW_HINT = "Drag the lens to position it. Tap to zoom.";
const BONUS_NAMES = { DL: "Double Letter", TL: "Triple Letter", DW: "Double Word", TW: "Triple Word", ST: "Center Star" };
const MODES = ["computer", "friends", "correspondence"];
const DIFFICULTIES = ["easy", "medium", "hard"];
const WINNING_SCORES = [100, 200, 250, 300, 350];
const HASTE_STEPS = [
  { label: "Instant", delay: 0, description: "No delay" },
  { label: "Hasty", delay: 500, description: "0.5 seconds per step" },
  { label: "Standard", delay: 1000, description: "1 second per step" },
  { label: "Relaxed", delay: 1500, description: "1.5 seconds per step" }
];
const HASTE_KEY = "webble.haste";
const DEFAULT_HASTE = 1;
const SIZE = 15;
const RACK = 7;
const VALUES = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8,
  K: 5, L: 1, M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1,
  U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10, "?": 0
};
let dictionaries;
let activeGame;
let hasteIndex = loadHaste();

function loadHaste() {
  try {
    const saved = localStorage.getItem(HASTE_KEY);
    if (saved != null && /^[0-3]$/.test(saved)) return Number(saved);
  } catch {
    // The setting still works for this session when browser storage is unavailable.
  }
  return DEFAULT_HASTE;
}

function refreshHasteControl() {
  const control = $("haste");
  const { label, description } = HASTE_STEPS[hasteIndex];
  control.value = String(hasteIndex);
  control.dataset.selected = String(hasteIndex);
  control.setAttribute("aria-valuetext", label + ", " + description.toLowerCase());
  $("hasteValue").textContent = description;
}

function playbackDelay() {
  return HASTE_STEPS[hasteIndex].delay;
}

function storageKey(mode) {
  return "webble.save." + mode;
}
function loadSave(mode) {
  try {
    return JSON.parse(localStorage.getItem(storageKey(mode))) || null;
  }
  catch {
    return null;
  }
}
function saveState(state) {
  try {
    if (state.ended && state.gameMode !== "correspondence") {
      localStorage.removeItem(storageKey(state.gameMode));
    }
    else {
      localStorage.setItem(storageKey(state.gameMode), JSON.stringify(state));
    }
  }
  catch {
    $("storageNotice")?.remove();
    const notice = document.createElement("p");
    notice.id = "storageNotice";
    notice.textContent = "Browser storage is unavailable. This game cannot be resumed after closing the page.";
    $("setupForm").appendChild(notice);
  }
}
function updateSetup() {
  const mode = $("mode").value;
  const computer = mode === "computer";
  $("difficultyField").hidden = !computer;
  $("countField").hidden = computer;
  const hasSave = Boolean(loadSave(mode));
  $("resume").hidden = !hasSave;
  $("deleteSave").hidden = !hasSave;
  const names = $("playerNames");
  const count = computer ? 1 : Number($("playerCount").value);
  while (names.children.length > count)
    names.lastElementChild.remove();
  while (names.children.length < count) {
    const name = "Player " + (names.children.length + 1);
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.placeholder = name;
    input.maxLength = 24;
    label.append(name, input);
    names.append(label);
  }
}
function openMenu() {
  if (activeGame) {
    activeGame.save();
    activeGame.dispose();
    activeGame = null;
  }
  for (const id of ["blankPicker", "turnShare", "gameOver"]) {
    $(id).close();
  }
  $("game").hidden = true;
  $("setup").hidden = false;
  document.documentElement.dataset.theme = $("theme").value;
  updateSetup();
  $("mode").focus();
}
function launchGame(options) {
  const theme = options.theme === "dark" ? "dark" : "paper";
  document.documentElement.dataset.theme = theme;
  $("overviewPanel").hidden = false;
  $("zoomPanel").hidden = true;
  $("setup").hidden = true;
  $("game").hidden = false;
  activeGame = createGame({ ...options, theme });
}
$("mode").addEventListener("change", updateSetup);
$("playerCount").addEventListener("change", updateSetup);
$("theme").addEventListener("change", () => {
  document.documentElement.dataset.theme = $("theme").value;
});
$("haste").addEventListener("input", () => {
  const index = Number($("haste").value);
  if (!Number.isInteger(index) || !HASTE_STEPS[index]) return;
  hasteIndex = index;
  refreshHasteControl();
  try {
    localStorage.setItem(HASTE_KEY, String(index));
  } catch {
    // The current session still uses the chosen pace.
  }
});
refreshHasteControl();
$("menu").addEventListener("click", openMenu);
$("deleteSave").addEventListener("click", () => {
  if (!window.confirm("Delete the saved game for this mode?")) return;
  localStorage.removeItem(storageKey($("mode").value));
  updateSetup();
});
$("resultMenu").addEventListener("click", openMenu);
$("gameOver").addEventListener("cancel", event => {
  event.preventDefault();
  openMenu();
});
$("closeShare").addEventListener("click", () => $("turnShare").close());
$("copyTurn").addEventListener("click", async () => {
  const box = $("turnLink");
  let copied = false;
  try {
    await navigator.clipboard.writeText(box.value);
    copied = true;
  }
  catch {
    box.focus();
    box.select();
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
  }
  $("copyResult").textContent = copied ? "Copied to the clipboard." : "Select the message above and choose Copy.";
});
$("game").addEventListener("click", event => {
  const action = event.target.closest("button[data-action]")?.dataset.action;
  if (action)
    activeGame?.[action]();
});
$("setupForm").addEventListener("submit", event => {
  event.preventDefault();
  if (!dictionaries)
    return;
  const gameMode = $("mode").value;
  if (loadSave(gameMode) && !window.confirm("Replace the saved game for this mode?"))
    return;
  const difficulty = gameMode === "computer" ? $("difficulty").value : null;
  const playerNames = [...$("playerNames").querySelectorAll("input")]
    .map(input => input.value.trim() || input.placeholder);
  if (difficulty)
    playerNames.push("Computer (" + difficulty + ")");
  launchGame({
    gameMode, difficulty, playerNames,
    theme: $("theme").value,
    winningScore: Number($("winningScore").value)
  });
});
$("resume").addEventListener("click", () => {
  const savedState = loadSave($("mode").value);
  if (dictionaries && savedState)
    launchGame({ ...savedState, savedState });
});
function encodeTile(tile) {
  return tile.blank ? tile.letter.toLowerCase() : tile.letter;
}
function decodeTile(code) {
  const letter = code.toUpperCase();
  const blank = code === "?" || code !== letter;
  return { letter, blank, value: blank ? 0 : VALUES[letter], texture: randomTexture() };
}
const TILE_CROPS = [
  [33, 28, 149, 167], [217, 29, 148, 166], [398, 28, 150, 166],
  [35, 214, 150, 167], [218, 215, 148, 166], [400, 214, 149, 166],
  [31, 399, 152, 169], [217, 404, 147, 166], [402, 404, 151, 168]
];
function randomTexture() {
  return Math.floor(Math.random() * TILE_CROPS.length);
}
function applyTileTexture(element, tile) {
  // The sheet has uneven gutters, so size and align each crop independently.
  const [x, y, width, height] = TILE_CROPS[tile.texture];
  element.style.backgroundSize = `${581 / width * 100}% ${600 / height * 100}%`;
  element.style.backgroundPosition = `${x / (581 - width) * 100}% ${y / (600 - height) * 100}%`;
}
function gameTiles(board, bag, players) {
  return [...board.flat().filter(Boolean), ...bag, ...players.flatMap(player => player.rack)];
}
function makeTurnLink(state) {
  const packet = {
    v: 1,
    id: state.gameId,
    turn: state.turnNumber,
    score: state.winningScore,
    current: state.current,
    passes: state.scoreless,
    ended: state.ended,
    board: state.board.flat().map(tile => tile ? encodeTile(tile) : ".").join(""),
    bag: state.bag.map(encodeTile).join(""),
    players: state.players.map(player => [player.name, player.score, player.rack.map(encodeTile).join("")]),
    textures: gameTiles(state.board, state.bag, state.players).map(tile => tile.texture).join(""),
    lastPlay: state.lastPlay ?? undefined
  };
  const bytes = new TextEncoder().encode(JSON.stringify(packet));
  const link = new URL(location.href);
  link.hash = "turn=" + btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return link;
}
function readTurnLink(encoded) {
  if (encoded.length > 8192 || !/^[A-Za-z0-9_-]+$/.test(encoded))
    throw new Error("Invalid turn link.");
  const bytes = Uint8Array.from(atob(encoded.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  const packet = JSON.parse(new TextDecoder().decode(bytes));
  const validPlayer = player => Array.isArray(player) && typeof player[0] === "string" &&
    player[0].length > 0 && player[0].length <= 24 && Number.isSafeInteger(player[1]) &&
    typeof player[2] === "string" && /^[A-Z?]{0,7}$/.test(player[2]);
  if (!packet || packet.v !== 1 || typeof packet.id !== "string" || !/^[a-z0-9]{1,40}$/.test(packet.id) ||
    !Number.isSafeInteger(packet.turn) || packet.turn < 0 ||
    !WINNING_SCORES.includes(packet.score) || !Number.isInteger(packet.current) || packet.current < 0 ||
    !Number.isInteger(packet.passes) || packet.passes < 0 || packet.passes > 6 ||
    typeof packet.ended !== "boolean" ||
    typeof packet.board !== "string" || packet.board.length !== SIZE * SIZE || !/^[A-Za-z.]+$/.test(packet.board) ||
    typeof packet.bag !== "string" || !/^[A-Z?]{0,100}$/.test(packet.bag) ||
    !Array.isArray(packet.players) || packet.players.length < 2 || packet.players.length > 4 ||
    packet.current >= packet.players.length || !packet.players.every(validPlayer)) {
    throw new Error("Invalid turn link.");
  }
  const board = Array.from({ length: SIZE }, (_, row) => [...packet.board.slice(row * SIZE, (row + 1) * SIZE)].map(code => code === "." ? null : decodeTile(code)));
  const bag = [...packet.bag].map(decodeTile);
  const players = packet.players.map(([name, score, rack]) => ({ name, score, rack: [...rack].map(decodeTile) }));
  const play = packet.lastPlay;
  const lastPlay = play && Number.isInteger(play.actor) && players[play.actor] &&
    Number.isSafeInteger(play.before) && Array.isArray(play.squares) && play.squares.length > 0 &&
    play.squares.length <= RACK && new Set(play.squares).size === play.squares.length &&
    play.squares.every(index => Number.isInteger(index) && index >= 0 && index < SIZE * SIZE &&
      board[Math.floor(index / SIZE)][index % SIZE])
    ? { actor: play.actor, before: play.before, squares: play.squares } : null;
  if (packet.textures !== undefined) {
    const tiles = gameTiles(board, bag, players);
    if (typeof packet.textures !== "string" || !/^[0-8]*$/.test(packet.textures) ||
        packet.textures.length !== tiles.length) throw new Error("Invalid tile textures.");
    tiles.forEach((tile, index) => { tile.texture = Number(packet.textures[index]); });
  }
  return {
    gameMode: "correspondence", gameId: packet.id, turnNumber: packet.turn, theme: $("theme").value,
    winningScore: packet.score, current: packet.current, scoreless: packet.passes, ended: packet.ended,
    firstMove: !board.some(row => row.some(Boolean)), board, bag, players, lastPlay
  };
}
async function initialize() {
  updateSetup();
  try {
    const response = await fetch(DICTIONARY_PATH);
    if (!response.ok)
      throw new Error("HTTP " + response.status);
    const source = await response.json();
    const levels = DIFFICULTIES.map(level => {
      if (!Array.isArray(source?.[level]))
        throw new Error("Missing " + level + " words");
      return source[level].map(word => String(word).trim().toUpperCase().replace(/[^A-Z]/g, ""))
        .filter(word => word.length >= 2 && word.length <= SIZE);
    });
    const [easy, medium, hard] = levels;
    dictionaries = { easy: new Set(easy), medium: new Set([...easy, ...medium]), hard: new Set([...easy, ...medium, ...hard]) };
    if (!dictionaries.hard.size)
      throw new Error("The dictionary has no usable words");
    $("setupStatus").textContent = "";
    $("start").disabled = false;
  }
  catch (error) {
    $("setupStatus").textContent = "Could not load resources/TileWordsDictionary.json. " + error.message;
    return;
  }
  if (!location.hash.startsWith("#turn="))
    return;
  try {
    const imported = readTurnLink(location.hash.slice(6));
    const saved = loadSave("correspondence");
    $("mode").value = "correspondence";
    updateSetup();
    if (saved?.gameId === imported.gameId && saved.turnNumber >= imported.turnNumber) {
      launchGame({ ...saved, savedState: saved });
    }
    else if (saved && saved.gameId !== imported.gameId &&
      !window.confirm("Replace the saved correspondence game with this turn?")) {
      return;
    }
    else {
      launchGame({ ...imported, savedState: imported, replayIncoming: Boolean(imported.lastPlay) });
    }
    history.replaceState(null, "", location.pathname + location.search);
  }
  catch {
    $("setupStatus").textContent = "This correspondence turn link is invalid or incomplete.";
  }
}
const DISTRIBUTION = { A: 9, B: 2, C: 2, D: 4, E: 12, F: 2, G: 3, H: 2, I: 9, J: 1, K: 1, L: 4, M: 2, N: 6, O: 8, P: 2, Q: 1, R: 6, S: 4, T: 6, U: 4, V: 2, W: 2, X: 1, Y: 2, Z: 1, "?": 2 };
const bonuses = Array.from({ length: SIZE }, () => Array(SIZE).fill(""));
[[0, 0], [0, 7], [0, 14], [7, 0], [7, 14], [14, 0], [14, 7], [14, 14]].forEach(([r, c]) => bonuses[r][c] = "TW");
[[1, 1], [2, 2], [3, 3], [4, 4], [10, 10], [11, 11], [12, 12], [13, 13], [1, 13], [2, 12], [3, 11], [4, 10], [10, 4], [11, 3], [12, 2], [13, 1]].forEach(([r, c]) => bonuses[r][c] = "DW");
bonuses[7][7] = "ST";
[[1, 5], [1, 9], [5, 1], [5, 5], [5, 9], [5, 13], [9, 1], [9, 5], [9, 9], [9, 13], [13, 5], [13, 9]].forEach(([r, c]) => bonuses[r][c] = "TL");
[[0, 3], [0, 11], [2, 6], [2, 8], [3, 0], [3, 7], [3, 14], [6, 2], [6, 6], [6, 8], [6, 12], [7, 3], [7, 11], [8, 2], [8, 6], [8, 8], [8, 12], [11, 0], [11, 7], [11, 14], [12, 6], [12, 8], [14, 3], [14, 11]].forEach(([r, c]) => bonuses[r][c] = "DL");
function createGame(input) {
  const restored = input.savedState;
  const gameId = restored?.gameId ?? ("tw" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7));
  const { gameMode, difficulty, winningScore, theme } = input;
  const correspondence = gameMode === "correspondence";
  const dictionary = dictionaries.hard;
  const computerDictionary = dictionaries[difficulty];
  const overview = $("overview");
  const magnifier = $("magnifier");
  const lensImage = $("lensImage");
  const zoom = $("zoom");
  const zoomGlass = $("zoomGlass");
  const zoomLens = $("zoomLens");
  const zoomViewport = $("zoomViewport");
  const boardArea = $("boardArea");
  const scoreBubble = $("scoreBubble");
  const scores = $("scores");
  const rack = $("rack");
  let turnNumber = restored?.turnNumber ?? 0;
  let awaitingTurn = restored?.awaitingTurn ?? false;
  let aiThinking = false;
  let disposed = false;
  const board = restored?.board ?? Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  const bag = restored?.bag ?? shuffle(Object.entries(DISTRIBUTION).flatMap(([letter, count]) => Array.from({ length: count }, () => decodeTile(letter))));
  const players = restored?.players ?? input.playerNames.map((name, index) => ({
    name, score: 0, rack: [], computer: gameMode === "computer" && index === 1
  }));
  let current = restored?.current ?? 0;
  let selected = restored?.selected ?? null;
  let pending = restored?.pending ?? [];
  let viewR = restored?.viewR ?? 5;
  let viewC = restored?.viewC ?? 5;
  let firstMove = restored?.firstMove ?? true;
  let scoreless = restored?.scoreless ?? 0;
  let exchangeMode = restored?.exchangeMode ?? false;
  let ended = restored?.ended ?? false;
  let cancelTileDrag;
  let cancelBoardDrag;
  let zoomAnimation;
  const zoomTouches = new Map();
  let pinchStart = 0;
  let suppressZoomTap = false;
  let playback = null;
  let lastPlay = restored?.lastPlay ?? null;
  let squareMarks = new Map();
  let bubbleAnchor;
  let bubblePosition;
  let bubbleFrame;
  const canAct = () => !ended && !awaitingTurn && !aiThinking && !playback && !isComputerTurn();
  hideScoreBubble();
  if (!restored)
    players.forEach(draw);
  for (const tile of gameTiles(board, bag, players)) {
    if (!Number.isInteger(tile.texture) || !TILE_CROPS[tile.texture]) tile.texture = randomTexture();
  }
  for (const placement of pending) placement.tile = board[placement.r][placement.c];
  bindBoardControls();
  $("gameSubtitle").textContent = (gameMode === "computer" ? "Computer · " + difficulty :
    correspondence ? "Correspondence" : "Local friends") + " · First to " + winningScore;
  $("shareButton").hidden = !correspondence || !awaitingTurn;
  setStatus(awaitingTurn ? "Waiting for " + players[current].name + " to send a turn." :
    OVERVIEW_HINT, "");
  renderAll();
  saveGame();
  if (input.replayIncoming)
    replayIncomingMove();
  else if (ended)
    showResults();
  if (isComputerTurn())
    setTimeout(computerTurn, playbackDelay());
  function gameState() {
    return {
      gameId, turnNumber, awaitingTurn, gameMode, difficulty, winningScore, theme,
      board, bag, players, current, selected, pending, viewR, viewC,
      firstMove, scoreless, exchangeMode, ended, lastPlay
    };
  }
  function saveGame() {
    saveState(gameState());
  }
  function showTurnShare() {
    if (!correspondence || (!awaitingTurn && !ended))
      return;
    $("turnSharePrompt").textContent = ended ? "Share the final scores with the other players." :
      "Send this message to " + players[current].name + ".";
    $("turnLink").value = (ended ? "Webble game results" : "Webble · Your turn, " + players[current].name) +
      "\n" + makeTurnLink(gameState()).href;
    $("copyResult").textContent = "";
    $("turnShare").showModal();
  }
  function completeTurn(actor, played = null) {
    if (correspondence) {
      lastPlay = played;
      turnNumber++;
    }
    if (checkScoreWin(players[actor]))
      return;
    advanceTurn();
    if (ended)
      return;
    if (correspondence) {
      awaitingTurn = true;
      $("shareButton").hidden = false;
    }
    renderAll();
    saveGame();
    if (correspondence) {
      showTurnShare();
      setStatus("Waiting for " + players[current].name + " to send a turn.", "");
    }
  }
  function showResults() {
    const ordered = [...players].sort((a, b) => b.score - a.score);
    const winner = ordered[0].score >= winningScore ? ordered[0] : null;
    $("resultTitle").textContent = winner ? winner.name + " wins!" : "Game Over";
    $("results").replaceChildren(...ordered.map(player => {
      const line = document.createElement("p");
      line.textContent = player.name + " · " + player.score;
      return line;
    }));
    $("resultShare").hidden = !correspondence;
    $("resultShare").onclick = showTurnShare;
    const colors = ["#e66767", "#f2d39b", "#4e91c7", "#8eaa86"];
    $("confetti").replaceChildren(...(winner ? Array.from({ length: 24 }, (_, index) => {
      const piece = document.createElement("i");
      piece.style.left = (index * 4) + "%";
      piece.style.background = colors[index % colors.length];
      piece.style.animationDelay = (index % 7) * .09 + "s";
      return piece;
    }) : []));
    $("gameOver").showModal();
  }
  function finishGame(finisher) {
    ended = true;
    const penalties = players.map(player => player.rack.reduce((total, tile) => total + tile.value, 0));
    players.forEach((player, index) => {
      player.score -= penalties[index];
      if (finisher !== null && index !== finisher)
        players[finisher].score += penalties[index];
    });
    concludeGame();
  }
  function concludeGame() {
    setStatus("The game is complete.", "ok");
    renderAll();
    saveGame();
    showResults();
  }
  function checkScoreWin(player) {
    if (player.score < winningScore)
      return false;
    ended = true;
    concludeGame();
    return true;
  }
  function setStatus(message, kind) {
    $("status").textContent = message;
    $("status").className = kind;
  }
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function draw(p) {
    while (p.rack.length < RACK && bag.length)
      p.rack.push(bag.pop());
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }
  function renderAll() {
    cancelBoardDrag?.();
    renderScores();
    renderOverview();
    renderZoom();
    renderRack();
    renderControls();
  }
  function renderControls() {
    for (const button of document.querySelectorAll(".controls button:not(#shareButton)"))
      button.disabled = !canAct() || (button.dataset.action === "shuffleRack" && players[current].rack.length < 2);
  }
  function renderScores() {
    const totals = players.map((player, i) => playback?.actor === i ? playback.visibleScore : player.score);
    const high = Math.max(...totals);
    scores.innerHTML = players.map((p, i) => `<div class="score ${i === (playback?.actor ?? current) ? 'active' : ''}"><b>${totals[i] === high ? '👑 ' : ''}${esc(p.name)}</b><span>${totals[i]}</span></div>`).join("");
  }
  function renderOverview() {
    overview.innerHTML = "";
    lensImage.innerHTML = "";
    positionMagnifier(viewR, viewC);
    for (let r = 0; r < SIZE; r++)
      for (let c = 0; c < SIZE; c++) {
        const tile = displayTile(r, c), bonus = bonuses[r][c];
        const cell = document.createElement("button");
        cell.className = "miniCell" + (bonus ? " " + bonus.toLowerCase() : "") +
          (tile ? " occupied" : "") + squareMarkClass(r, c);
        renderMiniFace(cell, tile, bonus);
        const glassCell = document.createElement("span");
        glassCell.className = cell.className;
        renderMiniFace(glassCell, tile, bonus);
        lensImage.appendChild(glassCell);
        labelSquare(cell, r, c, tile);
        cell.onclick = () => {
          if (selected !== null && !exchangeMode && canAct()) return tapCell(r, c);
          openZoom(r, c);
        };
        overview.appendChild(cell);
      }
  }

  function renderMiniFace(cell, tile, bonus) {
    if (tile) {
      cell.textContent = tile.letter;
      applyTileTexture(cell, tile);
    } else if (bonus) {
      cell.appendChild(bonusLabel(bonus));
    }
  }

  function bonusLabel(bonus) {
    const label = document.createElement("span");
    label.className = "bonus";
    label.textContent = BONUS_NAMES[bonus].replace(" ", "\n");
    return label;
  }

  function labelSquare(cell, row, column, tile) {
    const label = tile?.letter || BONUS_NAMES[bonuses[row][column]];
    cell.setAttribute("aria-label", `Row ${row + 1}, column ${column + 1}${label ? ", " + label : ""}`);
    cell.dataset.row = row;
    cell.dataset.column = column;
  }

  function positionMagnifier(row, column) {
    magnifier.style.setProperty("--lens-row", row);
    magnifier.style.setProperty("--lens-column", column);
  }

  function openZoom(row, column) {
    zoomAnimation?.cancel();
    let source;
    if (row === undefined) {
      source = lensImage.parentElement.getBoundingClientRect();
    } else {
      viewR = clamp(row - 2, 0, SIZE - 5);
      viewC = clamp(column - 2, 0, SIZE - 5);
      const first = overview.children[viewR * SIZE + viewC].getBoundingClientRect();
      const last = overview.children[(viewR + 4) * SIZE + viewC + 4].getBoundingClientRect();
      source = { left: first.left, top: first.top, width: last.right - first.left, height: last.bottom - first.top };
    }

    zoomViewport.classList.add("is-moving");
    $("overviewPanel").hidden = true;
    $("zoomPanel").hidden = false;
    if ($("status").textContent === OVERVIEW_HINT) setStatus("", "");
    renderZoom();
    // Commit the crop before allowing pan transitions again.
    zoom.getBoundingClientRect();
    zoomViewport.classList.remove("is-moving");

    const target = zoomViewport.getBoundingClientRect();
    if (source.width > 0 && source.height > 0 && target.width > 0 && target.height > 0) {
      const frame = zoomLens.getBoundingClientRect();
      const transformOrigin = `${target.left - frame.left}px ${target.top - frame.top}px`;
      animateZoom(zoomLens, [
        {
          transformOrigin,
          transform: `translate(${source.left - target.left}px, ${source.top - target.top}px) scale(${source.width / target.width}, ${source.height / target.height})`,
          opacity: .65
        },
        { transformOrigin, transform: "none", opacity: 1 }
      ]);
    }
    zoomLens.focus({ preventScroll: true });
    saveGame();
  }

  function closeZoom() {
    cancelBoardDrag?.();
    for (const pointerId of zoomTouches.keys()) {
      if (zoomViewport.hasPointerCapture(pointerId)) zoomViewport.releasePointerCapture(pointerId);
    }
    zoomTouches.clear();
    pinchStart = 0;
    $("zoomPanel").hidden = true;
    zoomGlass.replaceChildren();
    $("overviewPanel").hidden = false;
    if (!$("status").textContent) setStatus(OVERVIEW_HINT, "");
    renderOverview();
    animateZoom(magnifier, [{ transform: "scale(1.25)", opacity: .55 }, { transform: "none", opacity: 1 }]);
    magnifier.focus({ preventScroll: true });
  }

  function animateZoom(element, frames) {
    zoomAnimation?.cancel();
    if (element.animate && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      zoomAnimation = element.animate(frames, { duration: 230, easing: "cubic-bezier(.2,.7,.25,1)" });
    }
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function setZoomPosition(row, column) {
    zoomViewport.style.setProperty("--zoom-row", row);
    zoomViewport.style.setProperty("--zoom-column", column);
  }

  function updateZoomWindow() {
    setZoomPosition(viewR, viewC);
    for (const cell of zoom.children) {
      const row = Number(cell.dataset.row), column = Number(cell.dataset.column);
      const inView = row >= viewR && row < viewR + 5 && column >= viewC && column < viewC + 5;
      cell.tabIndex = inView ? 0 : -1;
      cell.setAttribute("aria-hidden", String(!inView));
    }
  }

  function renderZoom() {
    zoom.innerHTML = "";
    zoomGlass.replaceChildren();
    const showRefraction = !$("zoomPanel").hidden;
    for (let r = 0; r < SIZE; r++)
      for (let c = 0; c < SIZE; c++) {
        const tile = displayTile(r, c), bonus = bonuses[r][c];
        const cell = document.createElement("button");
        cell.className = "zoomCell " + bonus.toLowerCase() + (pending.some(x => x.r === r && x.c === c) ? " pending" : "") + squareMarkClass(r, c);
        if (tile) {
          const face = document.createElement("span");
          face.className = "tile";
          face.innerHTML = `${tile.letter}<small>${tile.value}</small>`;
          applyTileTexture(face, tile);
          cell.appendChild(face);
        } else if (bonus) {
          cell.appendChild(bonusLabel(bonus));
        }
        labelSquare(cell, r, c, tile);
        cell.onclick = event => {
          if (!event?.detail || (!suppressZoomTap && !cell.dataset.dragged)) return tapCell(r, c);
        };
        zoom.appendChild(cell);
        if (showRefraction) zoomGlass.appendChild(cell.cloneNode(true));
      }
    updateZoomWindow();
  }

  function boardSquareAt(x, y) {
    return document.elementsFromPoint(x, y).find(element => element.matches("button.miniCell, button.zoomCell"));
  }

  function bindBoardControls() {
    magnifier.onclick = event => {
      if (event.detail && magnifier.dataset.dragged) return;
      if (event.detail && selected !== null && !exchangeMode && canAct()) {
        const square = boardSquareAt(event.clientX, event.clientY);
        if (square) return tapCell(Number(square.dataset.row), Number(square.dataset.column));
      }
      openZoom();
    };
    magnifier.onpointerdown = event => dragBoardView(event, magnifier, overview, positionMagnifier, 1);
    zoom.onpointerdown = event => {
      if (!event.isPrimary) return;
      suppressZoomTap = false;
      const cell = event.target.closest(".zoomCell");
      if (cell) dragBoardView(event, cell, zoomViewport, setZoomPosition, -1);
    };
    zoomViewport.onpointerdown = event => {
      if (event.pointerType !== "touch" || zoomTouches.size >= 2) return;
      zoomTouches.set(event.pointerId, [event.clientX, event.clientY]);
      if (zoomTouches.size !== 2) return;
      cancelBoardDrag?.();
      suppressZoomTap = true;
      for (const pointerId of zoomTouches.keys()) zoomViewport.setPointerCapture(pointerId);
      pinchStart = pinchDistance();
    };
    zoomViewport.onpointermove = event => {
      if (!zoomTouches.has(event.pointerId)) return;
      zoomTouches.set(event.pointerId, [event.clientX, event.clientY]);
      if (zoomTouches.size === 2 && pinchStart > 0 && pinchDistance() < pinchStart * .77) closeZoom();
    };
    zoomViewport.onpointerup = zoomViewport.onpointercancel = event => {
      zoomTouches.delete(event.pointerId);
      if (zoomTouches.size < 2) pinchStart = 0;
    };
    const directions = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    zoomLens.onkeydown = event => {
      if (!directions[event.key]) return;
      event.preventDefault();
      const [dr, dc] = directions[event.key];
      zoomLens.focus({ preventScroll: true });
      viewR = clamp(viewR + dr, 0, SIZE - 5);
      viewC = clamp(viewC + dc, 0, SIZE - 5);
      updateZoomWindow();
      saveGame();
    };
  }

  function pinchDistance() {
    const [[x1, y1], [x2, y2]] = zoomTouches.values();
    return Math.hypot(x2 - x1, y2 - y1);
  }

  function dragBoardView(event, source, surface, update, direction) {
    delete source.dataset.dragged;
    if (event.button !== 0 || !event.isPrimary || cancelBoardDrag || cancelTileDrag) return;
    zoomAnimation?.cancel();
    const { pointerId, clientX: startX, clientY: startY } = event;
    const { width } = surface.getBoundingClientRect();
    const cellWidth = direction > 0 ? (width - 3) / SIZE : width / 5;
    if (cellWidth <= 0) return;

    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    const movingLayer = direction > 0 ? magnifier : zoomViewport;
    let row = viewR;
    let column = viewC;
    source.setPointerCapture(pointerId);

    function stop(commit) {
      listeners.abort();
      if (source.hasPointerCapture(pointerId)) source.releasePointerCapture(pointerId);
      movingLayer.classList.remove("is-moving");
      cancelBoardDrag = undefined;
      if (!source.dataset.dragged) return;
      if (commit) {
        viewR = Math.round(row);
        viewC = Math.round(column);
        saveGame();
      }
      update(viewR, viewC);
      if (direction < 0) updateZoomWindow();
    }

    cancelBoardDrag = () => stop(false);
    source.addEventListener("pointermove", move => {
      if (move.pointerId !== pointerId) return;
      const dx = move.clientX - startX, dy = move.clientY - startY;
      if (!source.dataset.dragged && Math.hypot(dx, dy) < 6) return;
      source.dataset.dragged = "true";
      movingLayer.classList.add("is-moving");
      row = clamp(viewR + direction * dy / cellWidth, 0, SIZE - 5);
      column = clamp(viewC + direction * dx / cellWidth, 0, SIZE - 5);
      update(row, column);
    }, options);
    source.addEventListener("pointerup", up => {
      if (up.pointerId === pointerId) stop(true);
    }, options);
    source.addEventListener("pointercancel", cancelBoardDrag, options);
    source.addEventListener("lostpointercapture", cancelBoardDrag, options);
  }
  function renderRack() {
    cancelTileDrag?.();
    rack.innerHTML = "";
    if (awaitingTurn || ended)
      return;
    players[current].rack.forEach((t, i) => {
      const b = document.createElement("button");
      b.className = "rackTile" + (selected === i ? " selected" : "") + (exchangeMode && t.exchange ? " exchange" : "");
      b.innerHTML = `${t.letter}<small>${t.value}</small>`;
      applyTileTexture(b, t);
      b.setAttribute("aria-label", t.blank ? "Blank tile" : t.letter + ", " + t.value + " points");
      b.setAttribute("aria-pressed", String(selected === i || Boolean(exchangeMode && t.exchange)));
      b.setAttribute("aria-keyshortcuts", "Shift+ArrowLeft Shift+ArrowRight");
      b.onpointerdown = event => startTileDrag(event, i);
      b.onkeydown = event => {
        if (!event.shiftKey || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        const next = i + (event.key === "ArrowLeft" ? -1 : 1);
        if (moveRackTile(i, next)) rack.children[next].focus();
      };
      b.onclick = event => {
        if (event?.detail && b.dataset.dragged) return;
        tapRack(i);
      };
      rack.appendChild(b);
    });
  }
  function startTileDrag(event, index) {
    const tile = event.currentTarget;
    delete tile.dataset.dragged;
    if (event.button !== 0 || !event.isPrimary || !canAct() ||
        $("blankPicker").open || cancelTileDrag || cancelBoardDrag) return;

    const { pointerId, clientX: startX, clientY: startY } = event;
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    let ghost;
    let target;
    let slots = [];
    tile.setPointerCapture(pointerId);

    function rackIndexAt(x, y) {
      const bounds = rack.getBoundingClientRect();
      if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) return -1;
      const next = slots.findIndex((slot, i) => i + 1 < slots.length && x < (slot.center + slots[i + 1].center) / 2);
      return next === -1 ? slots.length - 1 : next;
    }

    function previewRack(destination) {
      tile.classList.toggle("rackGap", destination !== -1);
      slots.forEach(({ button, center }, i) => {
        let adjacent;
        if (index < i && i <= destination) adjacent = slots[i - 1];
        if (destination !== -1 && destination <= i && i < index) adjacent = slots[i + 1];
        button.style.translate = adjacent ? (adjacent.center - center) + "px" : "";
      });
    }

    function stop() {
      listeners.abort();
      ghost?.remove();
      target?.classList.remove("dropTarget");
      tile.classList.remove("dragSource");
      previewRack(-1);
      cancelTileDrag = undefined;
      if (tile.hasPointerCapture(pointerId)) tile.releasePointerCapture(pointerId);
    }
    cancelTileDrag = stop;

    tile.addEventListener("pointermove", move => {
      if (move.pointerId !== pointerId) return;
      const { clientX: x, clientY: y } = move;
      if (!ghost) {
        if (Math.hypot(x - startX, y - startY) < 7) return;
        tile.dataset.dragged = "true";
        slots = [...rack.children].map(button => {
          const bounds = button.getBoundingClientRect();
          return { button, center: bounds.left + bounds.width / 2 };
        });
        const { width, height } = tile.getBoundingClientRect();
        ghost = tile.cloneNode(true);
        ghost.className = "rackTile dragTile";
        ghost.setAttribute("aria-hidden", "true");
        ghost.tabIndex = -1;
        ghost.style.width = width + "px";
        ghost.style.height = height + "px";
        document.body.append(ghost);
        tile.classList.add("dragSource");
      }
      const destination = rackIndexAt(x, y);
      previewRack(destination);
      ghost.style.left = x + "px";
      ghost.style.top = (y - (event.pointerType === "touch" && destination === -1 ? 24 : 0)) + "px";
      target?.classList.remove("dropTarget");
      target = destination === -1 && !exchangeMode ? boardSquareAt(x, y) : null;
      target?.classList.add("dropTarget");
    }, options);

    tile.addEventListener("pointerup", async up => {
      if (up.pointerId !== pointerId) return;
      const destination = ghost ? rackIndexAt(up.clientX, up.clientY) : -1;
      const square = ghost && destination === -1 && !exchangeMode && boardSquareAt(up.clientX, up.clientY);
      stop();
      if (destination !== -1) {
        moveRackTile(index, destination);
      } else if (square) {
        const row = Number(square.dataset.row);
        const column = Number(square.dataset.column);
        await placeTile(row, column, index);
      }
    }, options);
    tile.addEventListener("pointercancel", stop, options);
    tile.addEventListener("lostpointercapture", stop, options);
  }

  function updateRackOrder(change) {
    const tiles = players[current].rack;
    const selectedTile = tiles[selected];
    change(tiles);
    if (selectedTile) selected = tiles.indexOf(selectedTile);
    renderRack();
    saveGame();
  }

  function moveRackTile(from, to) {
    const count = players[current].rack.length;
    if (!canAct() || from === to || to < 0 || to >= count) return false;
    updateRackOrder(tiles => {
      const [tile] = tiles.splice(from, 1);
      tiles.splice(to, 0, tile);
    });
    return true;
  }

  function shuffleRack() {
    const tiles = players[current].rack;
    if (!canAct() || tiles.length < 2) return;
    const previous = [...tiles];
    updateRackOrder(order => {
      shuffle(order);
      if (order.every((tile, i) => tile === previous[i])) order.push(order.shift());
    });
    setStatus("Rack shuffled.", "");
  }

  function tapRack(i) {
    if (!canAct())
      return;
    if (exchangeMode) {
      players[current].rack[i].exchange = !players[current].rack[i].exchange;
      renderRack();
      saveGame();
      return;
    }
    selected = selected === i ? null : i;
    renderRack();
    saveGame();
  }
  function chooseBlankLetter() {
    return new Promise(resolve => {
      const picker = $("blankPicker");
      const grid = $("letterGrid");
      grid.replaceChildren();
      $("blankCancel").onclick = () => picker.close("");
      picker.addEventListener("close", () => resolve(picker.returnValue), { once: true });
      picker.returnValue = "";
      for (const letter of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
        const button = document.createElement("button");
        button.className = "letterChoice";
        button.textContent = letter;
        button.onclick = () => picker.close(letter);
        grid.append(button);
      }
      picker.showModal();
    });
  }
  async function tapCell(r, c) {
    if (!canAct() || $("blankPicker").open || exchangeMode)
      return;
    const pi = pending.findIndex(x => x.r === r && x.c === c);
    if (pi >= 0) {
      markSquares([], "");
      const placed = pending[pi];
      board[r][c] = null;
      if (placed.tile.blank)
        placed.tile.letter = "?";
      players[current].rack.push(placed.tile);
      pending.splice(pi, 1);
      selected = null;
      renderAll();
      saveGame();
      return;
    }
    await placeTile(r, c, selected);
  }
  async function placeTile(r, c, rackIndex) {
    if (!canAct() || $("blankPicker").open || exchangeMode) return;
    if (board[r][c] || rackIndex === null) {
      setStatus(board[r][c] ? "That square is occupied." : "Select a rack tile first.", "error");
      return;
    }
    const p = players[current], tile = p.rack[rackIndex];
    if (!tile) return;
    if (tile.blank) {
      const l = await chooseBlankLetter();
      if (disposed) return;
      if (!l) {
        setStatus("Blank tile placement cancelled.", "");
        renderRack();
        return;
      }
      tile.letter = l;
      tile.value = 0;
    }
    markSquares([], "");
    p.rack.splice(rackIndex, 1);
    board[r][c] = tile;
    pending.push({ r, c, tile });
    selected = null;
    if (!$("overviewPanel").hidden) {
      viewR = clamp(r - 2, 0, SIZE - 5);
      viewC = clamp(c - 2, 0, SIZE - 5);
    }
    renderAll();
    setStatus("Tile placed. Add tiles or play the word.", "");
    saveGame();
  }
  function recallTiles() {
    if (!canAct())
      return;
    markSquares([], "");
    for (const q of pending) {
      board[q.r][q.c] = null;
      if (q.tile.blank)
        q.tile.letter = "?";
      players[current].rack.push(q.tile);
    }
    pending = [];
    selected = null;
    renderAll();
    setStatus("Tiles returned to the rack.", "");
    saveGame();
  }
  function squareIndex({ r, c }) {
    return r * SIZE + c;
  }

  function squareMarkClass(r, c) {
    const mark = squareMarks.get(r * SIZE + c);
    return mark ? " " + mark : "";
  }

  function markSquares(squares, mark) {
    const layers = [overview, lensImage, zoom, zoomGlass];
    for (const [index, oldMark] of squareMarks) {
      for (const layer of layers) layer.children[index]?.classList.remove(oldMark);
    }
    squareMarks = new Map(squares.map(square => [squareIndex(square), mark]));
    for (const [index, newMark] of squareMarks) {
      for (const layer of layers) layer.children[index]?.classList.add(newMark);
    }
  }

  function displayTile(r, c) {
    const index = r * SIZE + c;
    if (playback?.hiddenTiles.has(index)) return null;
    return playback?.shownTiles.get(index) ?? board[r][c];
  }

  function followSquare({ r, c }) {
    if ($("zoomPanel").hidden) return;
    const row = clamp(viewR, Math.max(0, r - 4), Math.min(r, SIZE - 5));
    const column = clamp(viewC, Math.max(0, c - 4), Math.min(c, SIZE - 5));
    if (row === viewR && column === viewC) return;
    viewR = row;
    viewC = column;
    updateZoomWindow();
  }

  function positionScoreBubble() {
    const zoomed = !$("zoomPanel").hidden;
    const layer = zoomed ? zoom : overview;
    const cell = layer.children[squareIndex(bubbleAnchor)];
    if (!cell) return;
    const bounds = boardArea.getBoundingClientRect();
    const square = cell.getBoundingClientRect();
    const boardBounds = (zoomed ? zoomViewport : overview).getBoundingClientRect();
    const { width, height } = scoreBubble.getBoundingClientRect();
    const anchorX = clamp(square.left + square.width / 2, boardBounds.left, boardBounds.right) - bounds.left;
    const targetX = clamp(anchorX, width / 2 + 3, bounds.width - width / 2 - 3);
    const tileTop = Math.max(square.top, boardBounds.top) - bounds.top;
    const below = tileTop < height + 9;
    const targetY = below ? Math.min(square.bottom, boardBounds.bottom) - bounds.top + 5 : tileTop - height - 8;
    if (!bubblePosition) bubblePosition = { x: targetX, y: targetY };
    else {
      bubblePosition.x += (targetX - bubblePosition.x) * .32;
      bubblePosition.y += (targetY - bubblePosition.y) * .32;
    }
    scoreBubble.style.transform = `translate3d(${bubblePosition.x - width / 2}px, ${bubblePosition.y}px, 0)`;
    scoreBubble.style.setProperty("--tail-x", clamp(anchorX - bubblePosition.x + width / 2, 10, width - 10) + "px");
    scoreBubble.classList.toggle("belowTile", below);
    bubbleFrame = window.requestAnimationFrame?.(positionScoreBubble);
  }

  function showScoreBubble(tile, total, tint) {
    bubbleAnchor = tile;
    scoreBubble.dataset.tint = tint;
    scoreBubble.textContent = total + " pts";
    if (scoreBubble.hidden) {
      scoreBubble.hidden = false;
      positionScoreBubble();
    }
  }

  function hideScoreBubble() {
    if (bubbleFrame !== undefined) window.cancelAnimationFrame?.(bubbleFrame);
    bubbleFrame = undefined;
    bubblePosition = undefined;
    scoreBubble.hidden = true;
  }

  async function playScore(actor, before, plan, revealedInOrder = []) {
    const delay = playbackDelay();
    if (!delay || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return !disposed;
    const pause = () => new Promise(resolve => setTimeout(resolve, delay));
    const name = players[actor].name;
    playback = {
      actor, visibleScore: before,
      hiddenTiles: new Set(revealedInOrder.map(squareIndex)), shownTiles: new Map()
    };
    markSquares([], "");
    renderAll();

    for (const placement of revealedInOrder) {
      const index = squareIndex(placement);
      followSquare(placement);
      playback.hiddenTiles.delete(index);
      playback.shownTiles.set(index, placement.tile);
      renderOverview();
      renderZoom();
      markSquares([placement], "moveReveal");
      setStatus(name + " placed " + placement.tile.letter + ".", "counting");
      await pause();
      if (disposed) return false;
    }

    let running = 0;
    let lastTile;
    for (const word of plan.words) {
      for (const tile of word.tiles) {
        lastTile = tile;
        followSquare(tile);
        markSquares([tile], "scoreLift");
        running += tile.points;
        showScoreBubble(tile, running, tile.bonus.endsWith("L") ? "letter" : tile.bonus ? "word" : "");
        playback.visibleScore = before + running;
        renderScores();
        setStatus(word.word + " · " + tile.letter + " +" + tile.points + " · " + running + " pts", "counting");
        await pause();
        if (disposed) return false;
      }
      if (word.multiplier > 1) {
        const bonusTile = word.tiles.find(tile => tile.bonus === "DW" || tile.bonus === "TW" || tile.bonus === "ST");
        lastTile = bonusTile;
        followSquare(bonusTile);
        markSquares([bonusTile], "scoreLift");
        running += word.total - word.subtotal;
        showScoreBubble(bonusTile, running, "word");
        playback.visibleScore = before + running;
        renderScores();
        setStatus(word.word + " · ×" + word.multiplier + " word bonus · " + running + " pts", "counting");
        await pause();
        if (disposed) return false;
      }
    }
    if (plan.bingo) {
      showScoreBubble(lastTile, plan.total, "");
      playback.visibleScore = before + plan.total;
      renderScores();
      setStatus("Seven-tile bonus +" + plan.bingo + " · " + plan.total + " pts", "counting");
      await pause();
      if (disposed) return false;
    }
    hideScoreBubble();
    markSquares([], "");
    playback = null;
    return true;
  }

  async function replayIncomingMove() {
    const { actor, before, squares } = lastPlay;
    const placements = squares.map(index => {
      const r = Math.floor(index / SIZE), c = index % SIZE;
      return { r, c, tile: board[r][c] };
    });
    const plan = scorePlan(placements, findWords(placements));
    if (!await playScore(actor, before, plan, placements)) return;
    setScoredStatus(actor, plan);
    renderAll();
    if (ended) showResults();
  }

  function setScoredStatus(actor, plan) {
    setStatus(players[actor].name + " played " + plan.words.map(word => word.word).join(", ") +
      " for " + plan.total + " " + (plan.total === 1 ? "point." : "points."), "ok");
  }

  function awardPlay(actor, plan, placements) {
    const player = players[actor];
    const played = { actor, before: player.score, squares: placements.map(squareIndex) };
    player.score += plan.total;
    pending = [];
    firstMove = false;
    scoreless = plan.total === 0 ? scoreless + 1 : 0;
    draw(player);
    setScoredStatus(actor, plan);
    completeTurn(actor, played);
  }

  async function playTurn() {
    if (!canAct()) return;
    markSquares([], "");
    if (!pending.length) {
      setStatus("Place at least one tile.", "error");
      return;
    }
    const check = validateMove();
    if (!check.ok) {
      if (check.invalid?.length) {
        const squares = check.invalid.flatMap(word => word.cells);
        followSquare(squares[0]);
        markSquares(squares, "wordInvalid");
      }
      setStatus(check.message, "error");
      return;
    }
    const actor = current;
    const placements = pending;
    const plan = scorePlan(placements, check.words);
    if (!await playScore(actor, players[actor].score, plan)) return;
    awardPlay(actor, plan, placements);
  }
  function validateMove() {
    const rows = [...new Set(pending.map(x => x.r))], cols = [...new Set(pending.map(x => x.c))];
    if (rows.length > 1 && cols.length > 1)
      return { ok: false, message: "All new tiles must be in one row or one column." };
    const horizontal = rows.length === 1;
    const fixed = horizontal ? rows[0] : cols[0], positions = pending.map(x => horizontal ? x.c : x.r), min = Math.min(...positions), max = Math.max(...positions);
    for (let n = min; n <= max; n++) {
      const r = horizontal ? fixed : n, c = horizontal ? n : fixed;
      if (!board[r][c])
        return { ok: false, message: "The word has a gap." };
    }
    if (firstMove && !pending.some(x => x.r === 7 && x.c === 7))
      return { ok: false, message: "The first word must cover the center star." };
    if (!firstMove) {
      let connected = false;
      for (const q of pending)
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const r = q.r + dr, c = q.c + dc;
          if (r >= 0 && r < SIZE && c >= 0 && c < SIZE && board[r][c] && !pending.some(x => x.r === r && x.c === c))
            connected = true;
        }
      if (!connected)
        return { ok: false, message: "The new word must connect to an existing tile." };
    }
    const words = findWords(pending);
    if (!words.length)
      return { ok: false, message: "The move must make a word with at least two letters." };
    const invalid = words.filter(word => !dictionary.has(word.word));
    if (invalid.length)
      return { ok: false, invalid, message: "Not in dictionary: " + invalid.map(word => word.word).join(", ") };
    return { ok: true, words };
  }

  function tileOnBoard(r, c) {
    return board[r][c];
  }

  function findWords(placements, tileAt = tileOnBoard) {
    const vertical = placements.length > 1 && placements[0].c === placements[1].c;
    const directions = vertical ? [[1, 0], [0, 1]] : [[0, 1], [1, 0]];
    const words = new Map();
    for (const { r, c } of placements) {
      for (const [dr, dc] of directions) {
        const word = readWord(r, c, dr, dc, tileAt);
        if (word.cells.length > 1) words.set(word.cells.map(squareIndex).join(","), word);
      }
    }
    return [...words.values()];
  }

  function scorePlan(placements, words, tileAt = tileOnBoard) {
    const fresh = new Set(placements.map(squareIndex));
    const detailed = words.map(({ word, cells }) => {
      let multiplier = 1;
      const tiles = cells.map(square => {
        const { r, c } = square;
        const tile = tileAt(r, c);
        const bonus = fresh.has(squareIndex(square)) ? bonuses[r][c] : "";
        const points = tile.value * (bonus === "DL" ? 2 : bonus === "TL" ? 3 : 1);
        if (bonus === "DW" || bonus === "ST") multiplier *= 2;
        if (bonus === "TW") multiplier *= 3;
        return { ...square, letter: tile.letter, points, bonus };
      });
      const subtotal = tiles.reduce((sum, tile) => sum + tile.points, 0);
      return { word, tiles, subtotal, multiplier, total: subtotal * multiplier };
    });
    const bingo = placements.length === RACK ? 50 : 0;
    return { words: detailed, bingo, total: detailed.reduce((sum, word) => sum + word.total, bingo) };
  }

  function readWord(r, c, dr, dc, tileAt) {
    while (r - dr >= 0 && r - dr < SIZE && c - dc >= 0 && c - dc < SIZE && tileAt(r - dr, c - dc)) {
      r -= dr;
      c -= dc;
    }
    const cells = [], letters = [];
    while (r >= 0 && r < SIZE && c >= 0 && c < SIZE) {
      const tile = tileAt(r, c);
      if (!tile) break;
      cells.push({ r, c });
      letters.push(tile.letter);
      r += dr;
      c += dc;
    }
    return { word: letters.join(""), cells };
  }
  function toggleExchange() {
    if (!canAct())
      return;
    selected = null;
    if (pending.length) {
      setStatus("Recall placed tiles before an exchange.", "error");
      return;
    }
    if (bag.length < 7) {
      setStatus("At least 7 tiles must remain in the bag.", "error");
      return;
    }
    if (!exchangeMode) {
      exchangeMode = true;
      players[current].rack.forEach(t => t.exchange = false);
      setStatus("Select tiles, then select Exchange again.", "");
      renderRack();
      saveGame();
      return;
    }
    const actor = current, p = players[current], out = p.rack.filter(t => t.exchange);
    if (!out.length) {
      exchangeMode = false;
      setStatus("No tiles were selected.", "error");
      renderRack();
      saveGame();
      return;
    }
    p.rack = p.rack.filter(t => !t.exchange);
    out.forEach(t => {
      delete t.exchange;
      if (t.blank)
        t.letter = "?";
      bag.unshift(t);
    });
    if (gameMode !== "correspondence")
      shuffle(bag);
    draw(p);
    exchangeMode = false;
    scoreless++;
    setStatus(out.length + " tile" + (out.length === 1 ? "" : "s") + " exchanged.", "");
    completeTurn(actor);
  }
  function passTurn() {
    if (!canAct())
      return;
    if (pending.length)
      recallTiles();
    const actor = current;
    exchangeMode = false;
    scoreless++;
    setStatus(players[current].name + " passed.", "");
    completeTurn(actor);
  }
  function advanceTurn() {
    if (players[current].rack.length === 0 && bag.length === 0) {
      finishGame(current);
      return;
    }
    if (scoreless >= 6) {
      finishGame(null);
      return;
    }
    current = (current + 1) % players.length;
    selected = null;
    players[current].rack.forEach(t => delete t.exchange);
    if (isComputerTurn())
      setTimeout(computerTurn, playbackDelay());
  }
  function isComputerTurn() {
    return gameMode === "computer" && players[current]?.computer && !ended;
  }
  function computerTurn() {
    if (disposed || !isComputerTurn() || aiThinking || ended)
      return;
    aiThinking = true;
    const bonusChance = difficulty === "hard" ? .90 : difficulty === "medium" ? .75 : .50;
    const considerPremiumSpaces = Math.random() < bonusChance;
    renderAll();
    setStatus(players[current].name + " is thinking…", "");
    setTimeout(async () => {
      if (disposed)
        return;
      try {
        const moves = findComputerMoves(players[current].rack, considerPremiumSpaces);
        if (moves.length) {
          const move = chooseComputerMove(moves);
          await applyComputerMove(move);
        }
        else if (bag.length >= 7 && shouldComputerExchange(players[current].rack)) {
          computerExchange();
        }
        else {
          computerPass();
        }
      }
      catch (e) {
        console.log("Computer turn error: " + e);
        if (!disposed) {
          playback = null;
          hideScoreBubble();
          markSquares([], "");
          computerPass();
        }
      }
      finally {
        aiThinking = false;
        if (!disposed) renderAll();
      }
    }, playbackDelay() ? 30 : 0);
  }
  function findComputerMoves(rackTiles, considerPremiumSpaces) {
    const counts = {};
    let blanks = 0;
    rackTiles.forEach(t => t.blank ? blanks++ : counts[t.letter] = (counts[t.letter] || 0) + 1);
    const anchors = [];
    for (let r = 0; r < SIZE; r++)
      for (let c = 0; c < SIZE; c++) {
        const tile = board[r][c];
        if (tile || hasNeighbor(r, c))
          anchors.push({ r, c, letter: tile?.letter });
      }
    const moves = [], limit = difficulty === "hard" ? 180 : difficulty === "medium" ? 90 : 45;
    for (const word of computerDictionary) {
      if (firstMove && word.length > rackTiles.length)
        continue;
      for (const [dr, dc] of [[0, 1], [1, 0]]) {
        const starts = [];
        if (firstMove) {
          for (let k = 0; k < word.length; k++)
            starts.push([7 - k * dr, 7 - k * dc]);
        }
        else {
          for (const { r, c, letter } of anchors)
            for (let k = 0; k < word.length; k++)
              if (!letter || word[k] === letter)
                starts.push([r - k * dr, c - k * dc]);
        }
        const seen = new Set();
        for (const [sr, sc] of starts) {
          const key = sr + "," + sc;
          if (seen.has(key))
            continue;
          seen.add(key);
          const m = evaluateComputerPlacement(word, sr, sc, dr, dc, counts, blanks, considerPremiumSpaces);
          if (m)
            moves.push(m);
        }
      }
      if (moves.length > limit * 4) {
        moves.sort((a, b) => b.score - a.score);
        moves.length = limit * 2;
      }
    }
    return moves.sort((a, b) => b.score - a.score).slice(0, limit);
  }
  function hasNeighbor(r, c) {
    return [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dr, dc]) => {
      const rr = r + dr, cc = c + dc;
      return rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE && board[rr][cc];
    });
  }
  function evaluateComputerPlacement(word, sr, sc, dr, dc, baseCounts, baseBlanks, considerPremiumSpaces) {
    const er = sr + dr * (word.length - 1), ec = sc + dc * (word.length - 1);
    if (sr < 0 || sc < 0 || er >= SIZE || ec >= SIZE)
      return null;
    const pr = sr - dr, pc = sc - dc, nr = er + dr, nc = ec + dc;
    if (pr >= 0 && pc >= 0 && pr < SIZE && pc < SIZE && board[pr][pc] || nr >= 0 && nc >= 0 && nr < SIZE && nc < SIZE && board[nr][nc])
      return null;
    const counts = { ...baseCounts }, placed = [];
    let blanks = baseBlanks, connected = firstMove;
    for (let i = 0; i < word.length; i++) {
      const r = sr + dr * i, c = sc + dc * i, l = word[i], old = board[r][c];
      if (old) {
        if (old.letter !== l)
          return null;
        connected = true;
      }
      else {
        let blank = false;
        if (counts[l] > 0)
          counts[l]--;
        else if (blanks > 0) {
          blanks--;
          blank = true;
        }
        else
          return null;
        placed.push({ r, c, letter: l, blank, value: blank ? 0 : VALUES[l] });
        if (hasNeighbor(r, c))
          connected = true;
      }
    }
    if (!placed.length || !connected || firstMove && !placed.some(q => q.r === 7 && q.c === 7))
      return null;
    const placedMap = new Map(placed.map(q => [q.r + ":" + q.c, q]));
    let score = scoreVirtualWord(sr, sc, dr, dc, placedMap, considerPremiumSpaces);
    for (const q of placed) {
      const cross = readVirtualWord(q.r, q.c, dc, dr, placedMap);
      if (cross.word.length > 1) {
        if (!dictionary.has(cross.word))
          return null;
        score += scoreVirtualCells(cross.cells, placedMap, considerPremiumSpaces);
      }
    }
    if (placed.length === 7) {
      score += 50;
    }
    return { score, placed };
  }
  function virtualTile(r, c, map) {
    return map.get(r + ":" + c) || board[r][c];
  }
  function readVirtualWord(r, c, dr, dc, map) {
    return readWord(r, c, dr, dc, (row, column) => virtualTile(row, column, map));
  }
  function scoreVirtualWord(sr, sc, dr, dc, map, considerPremiumSpaces = true) {
    return scoreVirtualCells(readVirtualWord(sr, sc, dr, dc, map).cells, map, considerPremiumSpaces);
  }
  function scoreVirtualCells(cells, map, considerPremiumSpaces = true) {
    let sum = 0, mult = 1;
    for (const x of cells) {
      const fresh = map.has(x.r + ":" + x.c), b = fresh && considerPremiumSpaces ? bonuses[x.r][x.c] : "", v = virtualTile(x.r, x.c, map).value;
      sum += v * (b === "DL" ? 2 : b === "TL" ? 3 : 1);
      if (b === "DW" || b === "ST")
        mult *= 2;
      if (b === "TW")
        mult *= 3;
    }
    return sum * mult;
  }
  function chooseComputerMove(moves) {
    if (difficulty === "hard") {
      const best = moves[0].score;
      const tactical = moves.filter(m => m.score >= best - 2);
      return tactical[Math.floor(Math.random() * Math.min(3, tactical.length))];
    }
    if (difficulty === "medium") {
      const top = moves.slice(0, Math.min(8, moves.length));
      return top[Math.floor(Math.random() * top.length)];
    }
    const playable = moves.filter(m => m.score <= Math.max(12, moves[0].score * .55));
    const pool = (playable.length ? playable : moves.slice(Math.floor(moves.length / 2))).slice(0, 20);
    return pool[Math.floor(Math.random() * pool.length)];
  }
  async function applyComputerMove(move) {
    const actor = current;
    const player = players[actor];
    const remaining = [...player.rack];
    const placements = move.placed.map(({ r, c, letter, blank }) => {
      const index = remaining.findIndex(tile => blank ? tile.blank : !tile.blank && tile.letter === letter);
      const [tile] = remaining.splice(index, 1);
      return { r, c, tile: tile.blank ? { ...tile, letter } : tile };
    });
    const placementMap = new Map(placements.map(({ r, c, tile }) => [r + ":" + c, tile]));
    const tileAt = (r, c) => virtualTile(r, c, placementMap);
    const plan = scorePlan(placements, findWords(placements, tileAt), tileAt);
    if (!await playScore(actor, player.score, plan, placements)) return;
    for (const { r, c, tile } of placements) board[r][c] = tile;
    player.rack = remaining;
    awardPlay(actor, plan, placements);
  }
  function shouldComputerExchange(rackTiles) {
    const vowels = rackTiles.filter(t => "AEIOU".includes(t.letter)).length;
    return difficulty === "easy" ? Math.random() < .35 : vowels === 0 || vowels >= 6 || rackTiles.filter(t => t.value >= 8).length >= 3;
  }
  function computerExchange() {
    const p = players[current], keep = difficulty === "hard" ? "AEINRST" : "AEIRST", out = [];
    for (let i = p.rack.length - 1; i >= 0; i--) {
      const t = p.rack[i];
      if (out.length < 3 && !keep.includes(t.letter)) {
        out.push(...p.rack.splice(i, 1));
      }
    }
    if (!out.length)
      out.push(p.rack.pop());
    out.forEach(t => {
      if (t.blank)
        t.letter = "?";
      bag.unshift(t);
    });
    shuffle(bag);
    draw(p);
    scoreless++;
    setStatus(p.name + " exchanged " + out.length + " tile" + (out.length === 1 ? "" : "s") + ".", "");
    advanceTurn();
    if (!ended) {
      renderAll();
      saveGame();
    }
  }
  function computerPass() {
    scoreless++;
    setStatus(players[current].name + " passed.", "");
    advanceTurn();
    if (!ended) {
      renderAll();
      saveGame();
    }
  }
  return {
    save: saveGame, dispose: () => {
      cancelTileDrag?.();
      cancelBoardDrag?.();
      zoomAnimation?.cancel();
      hideScoreBubble();
      disposed = true;
    }, closeZoom,
    playTurn, recallTiles, shuffleRack, toggleExchange, passTurn, showTurnShare
  };
}
initialize();
