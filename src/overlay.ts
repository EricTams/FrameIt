import { OverlayData } from "./types";

const OVERLAY_MANIFEST: { name: string; url: string }[] = [
  { name: "star", url: "assets/overlays/star.svg" },
  { name: "pear", url: "assets/overlays/pear.svg" },
  { name: "cup", url: "assets/overlays/cup.svg" },
  { name: "tree", url: "assets/overlays/tree.svg" },
];

export function getOverlayNames(): string[] {
  return OVERLAY_MANIFEST.map((o) => o.name);
}

export async function loadOverlay(name: string): Promise<OverlayData> {
  const entry = OVERLAY_MANIFEST.find((o) => o.name === name);
  if (!entry) throw new Error(`Unknown overlay: ${name}`);

  const base = import.meta.env.BASE_URL;
  const resp = await fetch(`${base}${entry.url}`);
  if (!resp.ok) throw new Error(`Failed to load overlay SVG: ${entry.url}`);

  const text = await resp.text();
  return parseSvgOverlay(name, text);
}

function parseSvgOverlay(name: string, svgText: string): OverlayData {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgText, "image/svg+xml");

  const svg = doc.querySelector("svg");
  if (!svg) throw new Error(`No <svg> element found in overlay: ${name}`);

  const viewBox = svg.getAttribute("viewBox");
  if (!viewBox) throw new Error(`No viewBox on overlay SVG: ${name}`);

  const [, , wStr, hStr] = viewBox.split(/\s+/);
  const svgWidth = parseFloat(wStr);
  const svgHeight = parseFloat(hStr);

  const pathEl = doc.querySelector("path");
  if (!pathEl) throw new Error(`No <path> element in overlay: ${name}`);

  const d = pathEl.getAttribute("d");
  if (!d) throw new Error(`No d attribute on path in overlay: ${name}`);

  const path = new Path2D(d);
  const points = extractPoints(d);

  return { name, path, points, svgWidth, svgHeight };
}

function extractPoints(d: string): number[][] {
  const points: number[][] = [];
  const numberPairs = d.match(/-?\d+\.?\d*/g);
  if (!numberPairs) return points;

  for (let i = 0; i + 1 < numberPairs.length; i += 2) {
    points.push([parseFloat(numberPairs[i]), parseFloat(numberPairs[i + 1])]);
  }
  return points;
}
