import { GameState, RoundResult, Screen, TOTAL_ROUNDS } from "./types";
import { getOverlayNames } from "./overlay";

export function createInitialState(): GameState {
  return {
    screen: "loading",
    round: 0,
    overlayOrder: [],
    results: [],
  };
}

export function transitionTo(state: GameState, screen: Screen): GameState {
  return { ...state, screen };
}

export function startGame(state: GameState): GameState {
  return {
    ...state,
    screen: "playing",
    round: 1,
    results: [],
    overlayOrder: pickOverlays(TOTAL_ROUNDS),
  };
}

export function getCurrentOverlayName(state: GameState): string {
  return state.overlayOrder[state.round - 1];
}

export function recordResult(state: GameState, result: RoundResult): GameState {
  return {
    ...state,
    screen: "result",
    results: [...state.results, result],
  };
}

export function advanceRound(state: GameState): GameState {
  const nextRound = state.round + 1;
  if (nextRound > TOTAL_ROUNDS) {
    return { ...state, screen: "summary" };
  }
  return { ...state, screen: "playing", round: nextRound };
}

export function getTotalStars(state: GameState): number {
  return state.results.reduce((sum, r) => sum + r.stars, 0);
}

function pickOverlays(count: number): string[] {
  const names = getOverlayNames();
  const shuffled = [...names].sort(() => Math.random() - 0.5);
  const picks: string[] = [];

  while (picks.length < count) {
    for (const name of shuffled) {
      if (picks.length >= count) break;
      picks.push(name);
    }
  }

  return picks;
}
