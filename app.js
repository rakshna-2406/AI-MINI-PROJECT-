const gridEl = document.getElementById("grid");
const scoreEl = document.getElementById("scoreboard");
const statusEl = document.getElementById("status");
const modeEl = document.getElementById("mode");
const difficultyEl = document.getElementById("difficulty");

const startBtn = document.getElementById("start-btn");
const aiStepBtn = document.getElementById("ai-step-btn");
const moveButtons = Array.from(document.querySelectorAll("[data-move]"));

let state = null;
let timerHandle = null;
const DELTAS = {
  up: [-1, 0],
  down: [1, 0],
  left: [0, -1],
  right: [0, 1],
};

const DIFFICULTY = {
  easy: { size: 8, obstacleRatio: 0.1, treasureCount: 9, turns: 60, timer: 180 },
  medium: { size: 10, obstacleRatio: 0.15, treasureCount: 13, turns: 85, timer: 210 },
  hard: { size: 12, obstacleRatio: 0.2, treasureCount: 18, turns: 110, timer: 240 },
};

function posKey(r, c) {
  return `${r},${c}`;
}

function fromKey(key) {
  const [r, c] = key.split(",").map(Number);
  return { r, c };
}

function randomEmptyCell(size, blockedSet) {
  while (true) {
    const r = Math.floor(Math.random() * size);
    const c = Math.floor(Math.random() * size);
    const key = posKey(r, c);
    if (!blockedSet.has(key)) return { r, c };
  }
}

function makeGame(mode, difficulty) {
  const cfg = DIFFICULTY[difficulty];
  const blockedSet = new Set();
  const obstacles = [];
  const obstacleCount = Math.floor(cfg.size * cfg.size * cfg.obstacleRatio);
  for (let i = 0; i < obstacleCount; i += 1) {
    const cell = randomEmptyCell(cfg.size, blockedSet);
    obstacles.push(cell);
    blockedSet.add(posKey(cell.r, cell.c));
  }

  const turnOrder = mode === "pvp" ? ["player1", "player2"] : mode === "ai_demo" ? ["ai", "ai2"] : ["player1", "ai"];
  const players = {};
  turnOrder.forEach((actor) => {
    const spawn = randomEmptyCell(cfg.size, blockedSet);
    blockedSet.add(posKey(spawn.r, spawn.c));
    players[actor] = spawn;
  });

  const treasures = [];
  for (let i = 0; i < cfg.treasureCount; i += 1) {
    const t = randomEmptyCell(cfg.size, blockedSet);
    blockedSet.add(posKey(t.r, t.c));
    treasures.push({ ...t, value: 5 + Math.floor(Math.random() * 26) });
  }

  const scores = Object.fromEntries(turnOrder.map((a) => [a, 0]));
  return {
    mode,
    difficulty,
    size: cfg.size,
    obstacles,
    players,
    treasures,
    scores,
    turnOrder,
    currentTurn: turnOrder[0],
    turnsTaken: 0,
    maxTurns: cfg.turns,
    timerSeconds: cfg.timer,
    gameOver: false,
    winner: "",
  };
}

function actorIcon(actor) {
  if (actor === "player1") return "P1";
  if (actor === "player2") return "P2";
  if (actor === "ai") return "AI";
  if (actor === "ai2") return "A2";
  return "?";
}

function setStatus(message) {
  statusEl.textContent = message;
}

function obstacleSet() {
  return new Set(state.obstacles.map((o) => posKey(o.r, o.c)));
}

function manhattan(a, b) {
  return Math.abs(a.r - b.r) + Math.abs(a.c - b.c);
}

function neighbors(cell, size) {
  return Object.values(DELTAS)
    .map(([dr, dc]) => ({ r: cell.r + dr, c: cell.c + dc }))
    .filter((p) => p.r >= 0 && p.r < size && p.c >= 0 && p.c < size);
}

function obstaclePenalty(cell, obsSet, size) {
  return neighbors(cell, size).reduce((acc, n) => acc + (obsSet.has(posKey(n.r, n.c)) ? 0.35 : 0), 0);
}

function heuristic(node, goal, value, obsSet, size) {
  return manhattan(node, goal) + obstaclePenalty(node, obsSet, size) - value / 20;
}

function aStar(start, goal, value, obsSet, size) {
  const startK = posKey(start.r, start.c);
  const goalK = posKey(goal.r, goal.c);
  if (startK === goalK) return [start];

  const open = [{ key: startK, f: 0 }];
  const g = new Map([[startK, 0]]);
  const cameFrom = new Map();
  const closed = new Set();

  while (open.length) {
    open.sort((a, b) => a.f - b.f);
    const current = open.shift();
    if (!current) break;
    if (closed.has(current.key)) continue;
    closed.add(current.key);
    if (current.key === goalK) {
      const path = [];
      let k = current.key;
      path.push(fromKey(k));
      while (cameFrom.has(k)) {
        k = cameFrom.get(k);
        path.push(fromKey(k));
      }
      return path.reverse();
    }

    const cur = fromKey(current.key);
    for (const nxt of neighbors(cur, size)) {
      const nxtK = posKey(nxt.r, nxt.c);
      if (obsSet.has(nxtK)) continue;
      const tentative = (g.get(current.key) || 0) + 1 + obstaclePenalty(nxt, obsSet, size);
      if (tentative < (g.get(nxtK) ?? Infinity)) {
        cameFrom.set(nxtK, current.key);
        g.set(nxtK, tentative);
        open.push({ key: nxtK, f: tentative + heuristic(nxt, goal, value, obsSet, size) });
      }
    }
  }
  return null;
}

function chooseBestTreasure(start, treasures, size, obsSet) {
  let bestPath = null;
  let bestScore = -Infinity;
  for (const t of treasures) {
    const path = aStar(start, t, t.value, obsSet, size);
    if (!path) continue;
    const pathCost = path.length - 1;
    const risk = path.reduce((acc, p) => acc + obstaclePenalty(p, obsSet, size), 0) / path.length;
    const utility = t.value * 1.8 - pathCost * 1.2 - risk;
    if (utility > bestScore) {
      bestScore = utility;
      bestPath = path;
    }
  }
  return { bestPath };
}

function collectTreasure(actor) {
  const pos = state.players[actor];
  const idx = state.treasures.findIndex((t) => t.r === pos.r && t.c === pos.c);
  if (idx >= 0) {
    state.scores[actor] += state.treasures[idx].value;
    state.treasures.splice(idx, 1);
  }
}

function resolveWinner() {
  const entries = Object.entries(state.scores).sort((a, b) => b[1] - a[1]);
  state.winner = entries[0][1] === entries[1]?.[1] ? "draw" : entries[0][0];
}

function advanceTurn() {
  const idx = state.turnOrder.indexOf(state.currentTurn);
  state.currentTurn = state.turnOrder[(idx + 1) % state.turnOrder.length];
  state.turnsTaken += 1;
  if (state.turnsTaken >= state.maxTurns || state.treasures.length === 0) {
    state.gameOver = true;
    resolveWinner();
  }
}

function drawGrid() {
  if (!state) return;
  gridEl.innerHTML = "";
  gridEl.style.gridTemplateColumns = `repeat(${state.size}, 1fr)`;

  const obstacleSet = new Set(state.obstacles.map((o) => `${o.r},${o.c}`));
  const treasureMap = new Map(state.treasures.map((t) => [`${t.r},${t.c}`, t.value]));
  const playersByPos = new Map();
  Object.entries(state.players).forEach(([actor, pos]) => playersByPos.set(`${pos.r},${pos.c}`, actor));

  for (let r = 0; r < state.size; r += 1) {
    for (let c = 0; c < state.size; c += 1) {
      const key = `${r},${c}`;
      const cell = document.createElement("div");
      cell.className = "cell empty";
      if (obstacleSet.has(key)) {
        cell.className = "cell obstacle";
      } else if (treasureMap.has(key)) {
        cell.className = "cell treasure";
        cell.textContent = String(treasureMap.get(key));
      }
      if (playersByPos.has(key)) {
        const actor = playersByPos.get(key);
        cell.className = `cell ${actor}`;
        cell.textContent = actorIcon(actor);
      }
      gridEl.appendChild(cell);
    }
  }
}

function drawScoreboard() {
  if (!state) {
    scoreEl.textContent = "";
    return;
  }
  const scores = Object.entries(state.scores).map(([k, v]) => `${k}: ${v}`).join(" | ");
  scoreEl.innerHTML = `
    <div><strong>Turn:</strong> ${state.currentTurn}</div>
    <div><strong>Scores:</strong> ${scores}</div>
    <div><strong>Turns:</strong> ${state.turnsTaken}/${state.maxTurns}</div>
    <div><strong>Treasures left:</strong> ${state.treasures.length}</div>
    <div><strong>Timer:</strong> ${state.timerSeconds}s</div>
  `;
}

function render() {
  drawGrid();
  drawScoreboard();
  if (state?.gameOver) {
    setStatus(`Game over. Winner: ${state.winner}`);
  }
}

function startGame() {
  state = makeGame(modeEl.value, difficultyEl.value);
  setStatus("New game started.");
  startLocalTimer();
  render();
}

function move(direction) {
  if (!state || state.gameOver) return;
  if (!DELTAS[direction]) return;
  const actor = state.currentTurn;
  if (actor === "ai" || actor === "ai2") {
    setStatus("Use Run AI Step or wait for auto AI.");
    return;
  }

  const [dr, dc] = DELTAS[direction];
  const curr = state.players[actor];
  const next = { r: curr.r + dr, c: curr.c + dc };
  if (next.r < 0 || next.r >= state.size || next.c < 0 || next.c >= state.size) {
    setStatus("Move blocked by boundary.");
    return;
  }
  if (obstacleSet().has(posKey(next.r, next.c))) {
    setStatus("Move blocked by obstacle.");
    return;
  }

  state.players[actor] = next;
  collectTreasure(actor);
  advanceTurn();
  render();
}

function performAiMove() {
  if (!state || state.gameOver) return;
  const actor = state.currentTurn;
  if (!(actor === "ai" || actor === "ai2")) {
    setStatus("Current turn is human player.");
    return;
  }
  const obsSet = obstacleSet();
  const { bestPath } = chooseBestTreasure(state.players[actor], state.treasures, state.size, obsSet);
  if (bestPath && bestPath.length > 1) {
    state.players[actor] = bestPath[1];
  }
  collectTreasure(actor);
  advanceTurn();
  render();
}

function shouldAutoAiPlay() {
  if (!state) return false;
  return state.currentTurn === "ai" || state.currentTurn === "ai2";
}

async function tickAutoAi() {
  if (!state || state.gameOver) return;
  if (shouldAutoAiPlay()) {
    performAiMove();
    if (shouldAutoAiPlay() && !state.gameOver) {
      setTimeout(tickAutoAi, 220);
    }
  }
}

function startLocalTimer() {
  if (timerHandle) clearInterval(timerHandle);
  timerHandle = setInterval(() => {
    if (!state || state.gameOver) return;
    state.timerSeconds -= 1;
    if (state.timerSeconds <= 0) {
      state.timerSeconds = 0;
      state.gameOver = true;
      const entries = Object.entries(state.scores).sort((a, b) => b[1] - a[1]);
      state.winner = entries[0][1] === entries[1]?.[1] ? "draw" : entries[0][0];
      setStatus(`Time up. Winner: ${state.winner}`);
    }
    drawScoreboard();
  }, 1000);
}

startBtn.addEventListener("click", () => {
  startGame();
  if (modeEl.value === "ai_demo") {
    tickAutoAi();
  }
});

aiStepBtn.addEventListener("click", () => {
  performAiMove();
});

moveButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    move(btn.dataset.move);
    if (modeEl.value === "pve" && shouldAutoAiPlay()) {
      setTimeout(tickAutoAi, 200);
    }
  });
});

window.addEventListener("keydown", (e) => {
  const keyToMove = {
    ArrowUp: "up",
    ArrowDown: "down",
    ArrowLeft: "left",
    ArrowRight: "right",
  };
  const dir = keyToMove[e.key];
  if (!dir) return;
  e.preventDefault();
  move(dir);
  if (modeEl.value === "pve" && shouldAutoAiPlay()) {
    setTimeout(tickAutoAi, 200);
  }
});

startGame();
