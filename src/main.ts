import "./style.css";
import { loadOpenCv } from "./opencv-loader";
import { startCamera, stopCamera } from "./camera";
import { loadOverlay } from "./overlay";
import { drawFrame, drawOverlayMask, grabFrame, getScaledOverlayPoints, scaleOverlayPath } from "./canvas";
import { scoreCapture } from "./scoring";
import {
  createInitialState,
  transitionTo,
  startGame,
  getCurrentOverlayName,
  recordResult,
  advanceRound,
  getTotalStars,
} from "./game";
import { createUi, showScreen, updateRoundBadge, showResult, showSummary } from "./ui";
import type { GameState, OverlayData } from "./types";

let state: GameState = createInitialState();
let stream: MediaStream | null = null;
let currentOverlay: OverlayData | null = null;
let animFrameId = 0;

const ui = createUi();

function setState(next: GameState): void {
  state = next;
  showScreen(ui, state);
}

async function init(): Promise<void> {
  setState(transitionTo(state, "loading"));
  await loadOpenCv();
  setState(transitionTo(state, "start"));
}

async function onPlay(): Promise<void> {
  setState(startGame(state));
  await beginRound();
}

async function beginRound(): Promise<void> {
  const overlayName = getCurrentOverlayName(state);
  currentOverlay = await loadOverlay(overlayName);
  updateRoundBadge(ui, state.round);
  resizeCanvas();
  stream = await startCamera(ui.video);
  startRenderLoop();
}

function resizeCanvas(): void {
  ui.canvas.width = ui.video.videoWidth || 640;
  ui.canvas.height = ui.video.videoHeight || 480;
}

function startRenderLoop(): void {
  cancelAnimationFrame(animFrameId);
  const ctx = ui.canvas.getContext("2d")!;

  const loop = () => {
    if (state.screen !== "playing") return;

    if (ui.video.videoWidth && ui.canvas.width !== ui.video.videoWidth) {
      resizeCanvas();
    }

    drawFrame(ctx, ui.video);
    if (currentOverlay) {
      drawOverlayMask(ctx, currentOverlay);
    }
    animFrameId = requestAnimationFrame(loop);
  };
  animFrameId = requestAnimationFrame(loop);
}

async function onShutter(): Promise<void> {
  if (state.screen !== "playing" || !currentOverlay) return;

  cancelAnimationFrame(animFrameId);
  setState(transitionTo(state, "processing"));

  const ctx = ui.canvas.getContext("2d")!;
  const imageData = grabFrame(ctx, ui.video);

  const overlayPoints = getScaledOverlayPoints(
    currentOverlay,
    ui.canvas.width,
    ui.canvas.height,
  );

  const overlayPath = scaleOverlayPath(
    currentOverlay,
    ui.canvas.width,
    ui.canvas.height,
  );

  const scoreResult = scoreCapture(
    imageData,
    overlayPoints,
    overlayPath,
    ui.canvas.width,
    ui.canvas.height,
  );

  const result = {
    ...scoreResult,
    overlayName: currentOverlay.name,
  };

  setState(recordResult(state, result));
  showResult(ui, result);

  if (stream) {
    stopCamera(stream);
    stream = null;
  }
}

async function onNext(): Promise<void> {
  const next = advanceRound(state);
  setState(next);

  if (next.screen === "playing") {
    await beginRound();
  } else if (next.screen === "summary") {
    showSummary(ui, state.results, getTotalStars(state));
  }
}

function onPlayAgain(): void {
  setState(transitionTo(state, "start"));
}

ui.btnPlay.addEventListener("click", onPlay);
ui.btnShutter.addEventListener("click", onShutter);
ui.btnNext.addEventListener("click", onNext);
ui.btnAgain.addEventListener("click", onPlayAgain);

init().catch((err) => {
  const app = document.getElementById("app")!;
  app.innerHTML = `<div class="screen" style="color:#f44;gap:12px">
    <p>Failed to initialize:</p>
    <p>${err instanceof Error ? err.message : String(err)}</p>
  </div>`;
});
