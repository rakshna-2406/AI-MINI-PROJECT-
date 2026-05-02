from typing import Dict

from flask import Flask, jsonify, request
from flask_cors import CORS

from game import serialize_state
from game.config import DIFFICULTY_LEVELS
from game.engine import ai_move, move_actor
from game.state import GameState, generate_game


app = Flask(__name__)
CORS(app)

GAMES: Dict[str, GameState] = {}


def _get_game_or_404(game_id: str):
    game = GAMES.get(game_id)
    if not game:
        return None, (jsonify({"error": "Invalid game_id"}), 404)
    return game, None


@app.get("/api/health")
def health():
    return jsonify({"status": "ok"})


@app.post("/api/generate-grid")
def generate_grid():
    payload = request.get_json(silent=True) or {}
    mode = payload.get("mode", "pve")
    difficulty = payload.get("difficulty", "medium")
    seed = payload.get("seed")

    if mode not in {"pve", "pvp", "ai_demo"}:
        return jsonify({"error": "mode must be pve, pvp, or ai_demo"}), 400
    if difficulty not in DIFFICULTY_LEVELS:
        return jsonify({"error": f"difficulty must be one of {list(DIFFICULTY_LEVELS.keys())}"}), 400

    state = generate_game(mode=mode, difficulty_name=difficulty, seed=seed)
    GAMES[state.game_id] = state
    return jsonify({"state": serialize_state(state)})


@app.post("/api/player-move")
def player_move():
    payload = request.get_json(silent=True) or {}
    game_id = payload.get("game_id")
    actor = payload.get("actor", "player1")
    direction = payload.get("direction")

    game, err = _get_game_or_404(game_id)
    if err:
        return err

    result = move_actor(game, actor, direction)
    if not result["ok"]:
        return jsonify({"error": result["reason"], "state": serialize_state(game)}), 400
    return jsonify({"state": serialize_state(game)})


@app.post("/api/ai-move")
def ai_move_route():
    payload = request.get_json(silent=True) or {}
    game_id = payload.get("game_id")
    actor = payload.get("actor", "ai")

    game, err = _get_game_or_404(game_id)
    if err:
        return err

    result = ai_move(game, actor)
    if not result["ok"]:
        return jsonify({"error": result["reason"], "state": serialize_state(game)}), 400
    return jsonify({"state": serialize_state(game), "ai_path": result.get("path_used", [])})


@app.get("/api/state/<game_id>")
def state(game_id):
    game, err = _get_game_or_404(game_id)
    if err:
        return err
    return jsonify({"state": serialize_state(game)})


@app.get("/api/score/<game_id>")
def score(game_id):
    game, err = _get_game_or_404(game_id)
    if err:
        return err
    return jsonify(
        {
            "scores": game.scores,
            "turns_taken": game.turns_taken,
            "max_turns": game.max_turns,
            "game_over": game.game_over,
            "winner": game.winner,
        }
    )


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8000, debug=True)
