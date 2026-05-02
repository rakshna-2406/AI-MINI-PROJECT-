# AI Treasure Hunt (Python + Web)

Grid-based treasure hunt where player(s) and AI compete to maximize score.

## Features

- Game modes:
  - Player vs AI (`pve`)
  - Player vs Player (`pvp`)
  - AI Demo (`ai_demo`)
- AI uses informed search:
  - A* pathfinding
  - heuristic factors:
    - distance to treasure
    - treasure value
    - obstacle avoidance
  - intelligent target selection (best utility, not nearest only)
- Random map generation
- Difficulty levels (`easy`, `medium`, `hard`)
- Turn and score tracking
- Timer and restart controls in UI
- Firebase hosting config for frontend

## Folder Structure

```text
AI_mini_project/
├── backend/
│   ├── requirements.txt
│   ├── main.py
│   └── game/
│       ├── __init__.py
│       ├── config.py
│       ├── state.py
│       ├── engine.py
│       └── ai.py
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── app.js
├── docs/
│   ├── ARCHITECTURE.md
│   └── WORKFLOW.md
├── firebase.json
├── .firebaserc
└── README.md
```

## Backend API

- `POST /api/generate-grid` -> create game grid
- `POST /api/player-move` -> move player one step
- `POST /api/ai-move` -> execute AI step
- `GET /api/state/<game_id>` -> full game state
- `GET /api/score/<game_id>` -> score and winner status

## Run Locally

### 1) Start backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python main.py
```

Backend runs at `http://localhost:8000`.

### 2) Start frontend

Open `frontend/index.html` in browser or run a static server:

```bash
cd frontend
python3 -m http.server 5500
```

Then open `http://localhost:5500`.

## AI Explanation (A* + Heuristic)

In `backend/game/ai.py`, A* evaluates path cost while expanding nodes.  
The heuristic combines:

- `distance`: Manhattan distance to a treasure.
- `value bonus`: higher-value treasure lowers heuristic cost.
- `obstacle penalty`: cells near obstacles are penalized for safer movement.

After computing paths to all reachable treasures, AI selects the target with highest utility:

`utility = (value * weight) - (path_cost * weight) - obstacle_risk`

This makes AI strategic (high-value and efficient), rather than only nearest-target greedy.

## Firebase Hosting (Frontend)

1. Install Firebase CLI:
   ```bash
   npm install -g firebase-tools
   ```
2. Login:
   ```bash
   firebase login
   ```
3. Update `.firebaserc` with your Firebase project id.
4. From project root:
   ```bash
   firebase init hosting
   firebase deploy
   ```

Current `firebase.json` is configured to deploy the `frontend/` directory.

## Notes

- Backend currently stores game state in memory (good for demo/project use).
- For production, move game state to Redis/DB and add auth + rate limits.
