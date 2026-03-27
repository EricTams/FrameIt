import { OverlayData, OVERLAY_OPACITY } from "./types";

export function drawFrame(ctx: CanvasRenderingContext2D, video: HTMLVideoElement): void {
  ctx.drawImage(video, 0, 0, ctx.canvas.width, ctx.canvas.height);
}

let maskCanvas: OffscreenCanvas | null = null;
let maskCtx: OffscreenCanvasRenderingContext2D | null = null;

export function drawOverlayMask(
  ctx: CanvasRenderingContext2D,
  overlay: OverlayData,
): void {
  const { width, height } = ctx.canvas;

  if (!maskCanvas || maskCanvas.width !== width || maskCanvas.height !== height) {
    maskCanvas = new OffscreenCanvas(width, height);
    maskCtx = maskCanvas.getContext("2d")!;
  }

  const scaledPath = scaleOverlayPath(overlay, width, height);

  maskCtx!.clearRect(0, 0, width, height);
  maskCtx!.fillStyle = `rgba(0, 0, 0, ${OVERLAY_OPACITY})`;
  maskCtx!.fillRect(0, 0, width, height);
  maskCtx!.globalCompositeOperation = "destination-out";
  maskCtx!.fillStyle = "#000";
  maskCtx!.fill(scaledPath);
  maskCtx!.globalCompositeOperation = "source-over";

  ctx.drawImage(maskCanvas, 0, 0);
}

export function scaleOverlayPath(
  overlay: OverlayData,
  canvasW: number,
  canvasH: number,
): Path2D {
  const scaleX = canvasW / overlay.svgWidth;
  const scaleY = canvasH / overlay.svgHeight;
  const scale = Math.min(scaleX, scaleY) * 0.7;

  const offsetX = (canvasW - overlay.svgWidth * scale) / 2;
  const offsetY = (canvasH - overlay.svgHeight * scale) / 2;

  const matrix = new DOMMatrix()
    .translateSelf(offsetX, offsetY)
    .scaleSelf(scale, scale);

  const scaled = new Path2D();
  scaled.addPath(overlay.path, matrix);
  return scaled;
}

export function getScaledOverlayPoints(
  overlay: OverlayData,
  canvasW: number,
  canvasH: number,
): number[][] {
  const scaleX = canvasW / overlay.svgWidth;
  const scaleY = canvasH / overlay.svgHeight;
  const scale = Math.min(scaleX, scaleY) * 0.7;

  const offsetX = (canvasW - overlay.svgWidth * scale) / 2;
  const offsetY = (canvasH - overlay.svgHeight * scale) / 2;

  return overlay.points.map(([x, y]) => [
    x * scale + offsetX,
    y * scale + offsetY,
  ]);
}

export function grabFrame(ctx: CanvasRenderingContext2D, video: HTMLVideoElement): ImageData {
  const { width, height } = ctx.canvas;
  ctx.drawImage(video, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height);
}
