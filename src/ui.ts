import { GameState, RoundResult, TOTAL_ROUNDS, MAX_STARS } from "./types";

export interface UiElements {
  app: HTMLDivElement;
  loadingScreen: HTMLDivElement;
  startScreen: HTMLDivElement;
  playingScreen: HTMLDivElement;
  processingScreen: HTMLDivElement;
  resultScreen: HTMLDivElement;
  summaryScreen: HTMLDivElement;
  canvas: HTMLCanvasElement;
  video: HTMLVideoElement;
  roundBadge: HTMLSpanElement;
  btnPlay: HTMLButtonElement;
  btnShutter: HTMLButtonElement;
  btnNext: HTMLButtonElement;
  btnAgain: HTMLButtonElement;
  starsEl: HTMLDivElement;
  matchImg: HTMLImageElement;
  blendedCutoutImg: HTMLImageElement;
  summaryGrid: HTMLDivElement;
  totalStarsEl: HTMLDivElement;
}

export function createUi(): UiElements {
  const app = document.getElementById("app") as HTMLDivElement;
  app.innerHTML = "";

  const video = document.createElement("video");
  video.setAttribute("playsinline", "");
  video.setAttribute("autoplay", "");
  video.style.display = "none";
  app.appendChild(video);

  const loadingScreen = createScreen(app, "loading");
  loadingScreen.innerHTML = `<div class="spinner"></div><p>Loading vision engine...</p>`;

  const startScreen = createScreen(app, "start");
  startScreen.innerHTML = `
    <h1>FrameIt</h1>
    <p class="subtitle">Line up real objects with the on-screen shape. 5 rounds, aim for 5 stars each!</p>
    <button class="btn-play">Play</button>
  `;

  const playingScreen = createScreen(app, "playing");
  const canvas = document.createElement("canvas");
  canvas.className = "game-canvas";
  playingScreen.appendChild(canvas);
  playingScreen.insertAdjacentHTML("beforeend", `
    <div class="hud"><span class="round-badge">Round 1/5</span></div>
    <div class="shutter-wrap"><button class="btn-shutter" aria-label="Capture"></button></div>
  `);

  const processingScreen = createScreen(app, "processing");
  processingScreen.innerHTML = `<div class="spinner"></div><p>Analyzing your shot...</p>`;

  const resultScreen = createScreen(app, "result");
  resultScreen.innerHTML = `
    <div class="stars"></div>
    <div class="result-images">
      <div class="result-card">
        <img class="match-img" alt="Match overlay" />
        <span class="result-label">Match</span>
      </div>
      <div class="result-card">
        <img class="blended-cutout-img" alt="Blended cutout" />
        <span class="result-label">Blended</span>
      </div>
    </div>
    <button class="btn-next">Next</button>
  `;

  const summaryScreen = createScreen(app, "summary");
  summaryScreen.innerHTML = `
    <h2>Game Over</h2>
    <div class="total-stars"></div>
    <div class="summary-grid"></div>
    <button class="btn-again">Play Again</button>
  `;

  return {
    app,
    loadingScreen,
    startScreen,
    playingScreen,
    processingScreen,
    resultScreen,
    summaryScreen,
    canvas,
    video,
    roundBadge: playingScreen.querySelector(".round-badge")!,
    btnPlay: startScreen.querySelector(".btn-play")!,
    btnShutter: playingScreen.querySelector(".btn-shutter")!,
    btnNext: resultScreen.querySelector(".btn-next")!,
    btnAgain: summaryScreen.querySelector(".btn-again")!,
    starsEl: resultScreen.querySelector(".stars")!,
    matchImg: resultScreen.querySelector(".match-img")!,
    blendedCutoutImg: resultScreen.querySelector(".blended-cutout-img")!,
    summaryGrid: summaryScreen.querySelector(".summary-grid")!,
    totalStarsEl: summaryScreen.querySelector(".total-stars")!,
  };
}

function createScreen(parent: HTMLElement, name: string): HTMLDivElement {
  const div = document.createElement("div");
  div.className = `screen screen-${name} hidden`;
  parent.appendChild(div);
  return div;
}

export function showScreen(ui: UiElements, state: GameState): void {
  const screens = [
    ui.loadingScreen,
    ui.startScreen,
    ui.playingScreen,
    ui.processingScreen,
    ui.resultScreen,
    ui.summaryScreen,
  ];
  const nameMap: Record<string, HTMLDivElement> = {
    loading: ui.loadingScreen,
    start: ui.startScreen,
    playing: ui.playingScreen,
    processing: ui.processingScreen,
    result: ui.resultScreen,
    summary: ui.summaryScreen,
  };

  for (const s of screens) {
    s.classList.add("hidden");
  }
  nameMap[state.screen]?.classList.remove("hidden");
}

export function updateRoundBadge(ui: UiElements, round: number): void {
  ui.roundBadge.textContent = `Round ${round}/${TOTAL_ROUNDS}`;
}

export function showResult(ui: UiElements, result: RoundResult): void {
  ui.starsEl.textContent = starsString(result.stars);
  ui.matchImg.src = result.matchDataUrl;
  ui.blendedCutoutImg.src = result.blendedCutoutDataUrl;
}

export function showSummary(ui: UiElements, results: RoundResult[], totalStars: number): void {
  const maxTotal = TOTAL_ROUNDS * MAX_STARS;
  ui.totalStarsEl.textContent = `${totalStars} / ${maxTotal} stars`;

  ui.summaryGrid.innerHTML = results
    .map(
      (r) => `
    <div class="summary-card">
      <img src="${r.blendedCutoutDataUrl}" alt="${r.overlayName} cutout" />
      <div class="card-stars">${starsString(r.stars)}</div>
      <div class="card-name">${r.overlayName}</div>
    </div>
  `,
    )
    .join("");
}

function starsString(count: number): string {
  return "\u2605".repeat(count) + "\u2606".repeat(MAX_STARS - count);
}
