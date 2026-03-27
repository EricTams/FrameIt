export type Screen = "loading" | "start" | "playing" | "processing" | "result" | "summary";

export interface OverlayData {
  name: string;
  path: Path2D;
  points: number[][];
  svgWidth: number;
  svgHeight: number;
}

export interface RoundResult {
  stars: number;
  matchDataUrl: string;
  blendedCutoutDataUrl: string;
  overlayName: string;
}

export interface GameState {
  screen: Screen;
  round: number;
  overlayOrder: string[];
  results: RoundResult[];
}

export const TOTAL_ROUNDS = 5;
export const MAX_STARS = 5;
export const CAMERA_WIDTH = 1280;
export const CAMERA_HEIGHT = 720;
export const OVERLAY_OPACITY = 0.3;
