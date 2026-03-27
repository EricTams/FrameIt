const STRONG_CANNY_LOW = 80;
const STRONG_CANNY_HIGH = 200;
const WEAK_CANNY_LOW = 20;
const WEAK_CANNY_HIGH = 80;
const BLUR_SIZE = 3;
const MIN_CONTOUR_AREA_RATIO = 0.002;
const MAX_CONTOUR_AREA_RATIO = 0.7;
const EDGE_DISTANCE_THRESHOLD = 25;
const PROXIMITY_STROKE_WIDTH = EDGE_DISTANCE_THRESHOLD * 2;
const DISPLACEMENT_SMOOTH_WINDOW = 8;
const BLEND_BLUR_SIZE = 15;
const BLEND_THRESHOLD = 128;
const OUTSIDE_OPACITY = 0.2;

export interface ScoreResult {
  stars: number;
  matchDataUrl: string;
  blendedCutoutDataUrl: string;
}

interface OverlayBounds {
  cx: number;
  cy: number;
  minX: number;
  minY: number;
  width: number;
  height: number;
  area: number;
}

interface MatchedEdges {
  strong: number[][];
  weak: number[][];
}

export function scoreCapture(
  imageData: ImageData,
  overlayPoints: number[][],
  overlayPath: Path2D,
  canvasWidth: number,
  canvasHeight: number,
): ScoreResult {
  const overlayBounds = computeOverlayBounds(overlayPoints);
  const proximityMask = createProximityMask(overlayPath, canvasWidth, canvasHeight);
  const stencilMask = rasterizeStencilMask(overlayPath, canvasWidth, canvasHeight);

  const src = cv.matFromImageData(imageData);
  const gray = new cv.Mat();
  const blurred = new cv.Mat();
  const strongEdges = new cv.Mat();
  const weakEdges = new cv.Mat();
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();

  try {
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, blurred, new cv.Size(BLUR_SIZE, BLUR_SIZE), 0);

    cv.Canny(blurred, strongEdges, STRONG_CANNY_LOW, STRONG_CANNY_HIGH);
    cv.Canny(blurred, weakEdges, WEAK_CANNY_LOW, WEAK_CANNY_HIGH);

    const matched = findMatchedEdges(
      strongEdges.data, weakEdges.data, proximityMask, canvasWidth,
    );

    cv.findContours(weakEdges, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
    const canvasArea = canvasWidth * canvasHeight;
    const bestIdx = findBestContour(contours, overlayBounds, canvasArea);
    const matchDataUrl = renderMatchImage(
      src, contours, bestIdx, overlayPath, canvasWidth, canvasHeight,
    );

    const edgeMask = createEdgeMask(stencilMask, matched, canvasWidth, canvasHeight);
    const blendedMask = createBlendedMask(stencilMask, edgeMask, canvasWidth, canvasHeight);
    const blendedCutoutDataUrl = extractCutoutFromMask(
      imageData, blendedMask, overlayBounds, canvasWidth, canvasHeight,
    );

    const stars = bestIdx >= 0
      ? computeStars(contours.get(bestIdx), overlayBounds, overlayPoints)
      : 1;

    return { stars, matchDataUrl, blendedCutoutDataUrl };
  } finally {
    src.delete();
    gray.delete();
    blurred.delete();
    strongEdges.delete();
    weakEdges.delete();
    contours.delete();
    hierarchy.delete();
  }
}

function rasterizeStencilMask(
  overlayPath: Path2D,
  w: number,
  h: number,
): Uint8Array {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fill(overlayPath, "evenodd");

  const data = ctx.getImageData(0, 0, w, h).data;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i++) {
    mask[i] = data[i * 4 + 3] > 128 ? 255 : 0;
  }
  return mask;
}

function createEdgeMask(
  stencilMask: Uint8Array,
  matched: MatchedEdges,
  w: number,
  h: number,
): Uint8Array {
  const stencilMat = new cv.Mat(h, w, cv.CV_8UC1);
  stencilMat.data.set(stencilMask);

  const stencilContours = new cv.MatVector();
  const stencilHierarchy = new cv.Mat();
  cv.findContours(stencilMat, stencilContours, stencilHierarchy, cv.RETR_CCOMP, cv.CHAIN_APPROX_SIMPLE);

  const allMatchedPts = buildSpatialLookup(matched, w);

  const displacedContours: number[][][] = [];
  for (let i = 0; i < stencilContours.size(); i++) {
    const contour = stencilContours.get(i);
    const pts = contourToPoints(contour);
    if (pts.length < 3) continue;
    const displaced = displaceContourToEdges(pts, allMatchedPts, w);
    displacedContours.push(displaced);
  }

  const mask = fillContoursToMask(displacedContours, w, h);

  stencilMat.delete();
  stencilContours.delete();
  stencilHierarchy.delete();

  return mask;
}

interface SpatialCell {
  pts: number[][];
  hasStrong: boolean;
}

function buildSpatialLookup(
  matched: MatchedEdges,
  w: number,
): Map<number, SpatialCell> {
  const cellSize = EDGE_DISTANCE_THRESHOLD;
  const cols = Math.ceil(w / cellSize);
  const grid = new Map<number, SpatialCell>();

  const addPoint = (pt: number[], strong: boolean) => {
    const gx = Math.floor(pt[0] / cellSize);
    const gy = Math.floor(pt[1] / cellSize);
    const key = gy * cols + gx;
    let cell = grid.get(key);
    if (!cell) {
      cell = { pts: [], hasStrong: false };
      grid.set(key, cell);
    }
    cell.pts.push(pt);
    if (strong) cell.hasStrong = true;
  };

  for (const pt of matched.strong) addPoint(pt, true);
  for (const pt of matched.weak) addPoint(pt, false);

  return grid;
}

function findNearestEdge(
  x: number,
  y: number,
  grid: Map<number, SpatialCell>,
  w: number,
): number[] | null {
  const cellSize = EDGE_DISTANCE_THRESHOLD;
  const cols = Math.ceil(w / cellSize);
  const gx = Math.floor(x / cellSize);
  const gy = Math.floor(y / cellSize);

  let bestPt: number[] | null = null;
  let bestDist = EDGE_DISTANCE_THRESHOLD;
  let bestIsStrong = false;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const key = (gy + dy) * cols + (gx + dx);
      const cell = grid.get(key);
      if (!cell) continue;

      for (const pt of cell.pts) {
        const d = Math.hypot(pt[0] - x, pt[1] - y);
        if (d >= bestDist) continue;

        const isStrong = cell.hasStrong && d < EDGE_DISTANCE_THRESHOLD;
        if (bestPt && bestIsStrong && !isStrong) continue;

        bestPt = pt;
        bestDist = d;
        bestIsStrong = isStrong;
      }
    }
  }

  return bestPt;
}

function displaceContourToEdges(
  contourPts: number[][],
  grid: Map<number, SpatialCell>,
  w: number,
): number[][] {
  const displaced = contourPts.map(([x, y]) => {
    const nearest = findNearestEdge(x, y, grid, w);
    return nearest ? [nearest[0], nearest[1]] : [x, y];
  });

  return smoothContour(displaced, DISPLACEMENT_SMOOTH_WINDOW);
}

function smoothContour(pts: number[][], window: number): number[][] {
  const len = pts.length;
  const out: number[][] = new Array(len);

  for (let i = 0; i < len; i++) {
    let sx = 0, sy = 0, count = 0;
    for (let d = -window; d <= window; d++) {
      const idx = (i + d + len) % len;
      sx += pts[idx][0];
      sy += pts[idx][1];
      count++;
    }
    out[i] = [sx / count, sy / count];
  }

  return out;
}

function fillContoursToMask(
  contours: number[][][],
  w: number,
  h: number,
): Uint8Array {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#fff";
  ctx.beginPath();
  for (const pts of contours) {
    if (pts.length < 3) continue;
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.closePath();
  }
  ctx.fill("evenodd");

  const data = ctx.getImageData(0, 0, w, h).data;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i++) {
    mask[i] = data[i * 4 + 3] > 128 ? 255 : 0;
  }
  return mask;
}

function createBlendedMask(
  stencilMask: Uint8Array,
  edgeMask: Uint8Array,
  w: number,
  h: number,
): Uint8Array {
  const avg = new Uint8Array(w * h);
  for (let i = 0; i < avg.length; i++) {
    avg[i] = (stencilMask[i] + edgeMask[i]) >> 1;
  }

  const mat = new cv.Mat(h, w, cv.CV_8UC1);
  mat.data.set(avg);

  const blurredMat = new cv.Mat();
  cv.GaussianBlur(mat, blurredMat, new cv.Size(BLEND_BLUR_SIZE, BLEND_BLUR_SIZE), 0);

  const result = new Uint8Array(w * h);
  const blurData = blurredMat.data;
  for (let i = 0; i < result.length; i++) {
    result[i] = blurData[i] >= BLEND_THRESHOLD ? 255 : 0;
  }

  mat.delete();
  blurredMat.delete();

  return result;
}

function extractCutoutFromMask(
  imageData: ImageData,
  mask: Uint8Array,
  bounds: OverlayBounds,
  canvasW: number,
  canvasH: number,
): string {
  const pixelCount = canvasW * canvasH;
  const rgba = new Uint8ClampedArray(pixelCount * 4);
  const srcData = imageData.data;
  const dimAlpha = Math.round(OUTSIDE_OPACITY * 255);

  for (let i = 0; i < pixelCount; i++) {
    const off = i * 4;
    rgba[off] = srcData[off];
    rgba[off + 1] = srcData[off + 1];
    rgba[off + 2] = srcData[off + 2];
    rgba[off + 3] = mask[i] ? 255 : dimAlpha;
  }

  const pad = 10;
  const cropX = Math.max(0, Math.floor(bounds.minX) - pad);
  const cropY = Math.max(0, Math.floor(bounds.minY) - pad);
  const cropW = Math.min(canvasW - cropX, Math.ceil(bounds.width) + pad * 2);
  const cropH = Math.min(canvasH - cropY, Math.ceil(bounds.height) + pad * 2);

  const out = document.createElement("canvas");
  out.width = cropW;
  out.height = cropH;
  const ctx = out.getContext("2d")!;
  ctx.putImageData(new ImageData(rgba, canvasW, canvasH), -cropX, -cropY);

  return out.toDataURL("image/png");
}

function createProximityMask(
  overlayPath: Path2D,
  w: number,
  h: number,
): Uint8Array {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = PROXIMITY_STROKE_WIDTH;
  ctx.stroke(overlayPath);

  const data = ctx.getImageData(0, 0, w, h).data;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i++) {
    mask[i] = data[i * 4 + 3] > 0 ? 1 : 0;
  }
  return mask;
}

function findMatchedEdges(
  strongData: Uint8Array,
  weakData: Uint8Array,
  proximityMask: Uint8Array,
  w: number,
): MatchedEdges {
  const strong: number[][] = [];
  const weak: number[][] = [];

  for (let i = 0; i < weakData.length; i++) {
    if (!proximityMask[i]) continue;
    const x = i % w;
    const y = Math.floor(i / w);

    if (strongData[i] > 0) {
      strong.push([x, y]);
    } else if (weakData[i] > 0) {
      weak.push([x, y]);
    }
  }

  return { strong, weak };
}

function computeOverlayBounds(points: number[][]): OverlayBounds {
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  for (const [px, py] of points) {
    minX = Math.min(minX, px);
    maxX = Math.max(maxX, px);
    minY = Math.min(minY, py);
    maxY = Math.max(maxY, py);
  }
  const width = maxX - minX;
  const height = maxY - minY;
  return {
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    minX,
    minY,
    width,
    height,
    area: width * height,
  };
}

function renderMatchImage(
  src: cv.Mat,
  contours: cv.MatVector,
  bestIdx: number,
  overlayPath: Path2D,
  w: number,
  h: number,
): string {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  const clampedArr = new Uint8ClampedArray(src.data);
  ctx.putImageData(new ImageData(clampedArr, w, h), 0, 0);

  ctx.globalAlpha = 0.4;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1.0;

  ctx.strokeStyle = "#00ccff";
  ctx.lineWidth = 3;
  ctx.stroke(overlayPath);

  if (bestIdx >= 0) {
    drawContourOutline(ctx, contours.get(bestIdx), "#ff3366", 3);
  }

  return canvas.toDataURL("image/png");
}

function drawContourOutline(
  ctx: CanvasRenderingContext2D,
  contour: cv.Mat,
  color: string,
  lineWidth: number,
): void {
  const data = contour.data32S;
  if (data.length < 4) return;
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(data[0], data[1]);
  for (let i = 2; i < data.length; i += 2) {
    ctx.lineTo(data[i], data[i + 1]);
  }
  ctx.closePath();
  ctx.stroke();
}

function findBestContour(
  contours: cv.MatVector,
  overlay: OverlayBounds,
  canvasArea: number,
): number {
  const minArea = canvasArea * MIN_CONTOUR_AREA_RATIO;
  const maxArea = canvasArea * MAX_CONTOUR_AREA_RATIO;

  let bestIdx = -1;
  let bestScore = -Infinity;

  for (let i = 0; i < contours.size(); i++) {
    const contour = contours.get(i);
    const area = cv.contourArea(contour);
    if (area < minArea || area > maxArea) continue;

    const rect = cv.boundingRect(contour);
    const cx = rect.x + rect.width / 2;
    const cy = rect.y + rect.height / 2;

    const dist = Math.hypot(cx - overlay.cx, cy - overlay.cy);
    const overlayDiag = Math.hypot(overlay.width, overlay.height);
    const proximityScore = Math.max(0, 1 - dist / overlayDiag);

    const wRatio = Math.min(rect.width, overlay.width) / Math.max(rect.width, overlay.width);
    const hRatio = Math.min(rect.height, overlay.height) / Math.max(rect.height, overlay.height);
    const sizeScore = (wRatio + hRatio) / 2;

    const score = proximityScore * 0.5 + sizeScore * 0.5;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestIdx;
}

function computeStars(
  contour: cv.Mat,
  overlay: OverlayBounds,
  overlayPoints: number[][],
): number {
  const rect = cv.boundingRect(contour);
  const contourCx = rect.x + rect.width / 2;
  const contourCy = rect.y + rect.height / 2;

  const positionError = Math.hypot(contourCx - overlay.cx, contourCy - overlay.cy);
  const overlayDiag = Math.hypot(overlay.width, overlay.height);
  const positionScore = Math.max(0, 1 - positionError / overlayDiag);

  const wRatio = Math.min(rect.width, overlay.width) / Math.max(rect.width, overlay.width);
  const hRatio = Math.min(rect.height, overlay.height) / Math.max(rect.height, overlay.height);
  const sizeScore = (wRatio + hRatio) / 2;

  const contourPoints = contourToPoints(contour);
  const coverageScore = computeCoverage(contourPoints, overlayPoints);

  const combined = positionScore * 0.35 + sizeScore * 0.3 + coverageScore * 0.35;
  return Math.max(1, Math.min(5, Math.round(combined * 5)));
}

function computeCoverage(contourPoints: number[][], overlayPoints: number[][]): number {
  let closeCount = 0;
  for (const [ox, oy] of overlayPoints) {
    for (const [cx, cy] of contourPoints) {
      if (Math.hypot(cx - ox, cy - oy) < EDGE_DISTANCE_THRESHOLD) {
        closeCount++;
        break;
      }
    }
  }
  return closeCount / overlayPoints.length;
}

function contourToPoints(contour: cv.Mat): number[][] {
  const pts: number[][] = [];
  const data = contour.data32S;
  for (let i = 0; i < data.length; i += 2) {
    pts.push([data[i], data[i + 1]]);
  }
  return pts;
}
