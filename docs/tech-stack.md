# Photog -- Tech Stack

## Overview

Photog is a fully client-side web game. No backend server is needed -- camera access, image processing, and scoring all run in the browser. The game is hosted as a static site on GitHub Pages.

## Stack

| Area | Choice | Rationale |
|---|---|---|
| **Language** | TypeScript, HTML, CSS | Type safety matters for image-processing math. Standard web platform, no plugins. |
| **Build** | Vite | Fast dev server with HMR, native TypeScript support, single-command production build, trivial GitHub Pages deployment. |
| **Camera** | `getUserMedia` (WebRTC) | Standard browser API. Works on mobile Safari and Chrome. Provides live video stream for the canvas preview. |
| **Image Processing** | OpenCV.js (WASM) | Mature computer-vision library compiled to WebAssembly. Provides Canny edge detection, `findContours`, and `matchShapes` -- the three primitives the scoring pipeline needs. |
| **Rendering** | HTML5 Canvas | Single surface for camera preview, overlay compositing, and cutout rendering. No framework overhead. |
| **Overlay Format** | SVG | Clean scalable outlines. Easy to author in any vector editor. Paths convert directly to Canvas `Path2D` objects for mask compositing. |
| **Hosting** | GitHub Pages | Free static hosting. Deployed from `dist/` via a GitHub Actions workflow. |
| **Package Manager** | npm | Standard choice; works well with Vite and TypeScript tooling. |

## Key Technical Details

### Camera Access

Request the rear-facing camera at a reasonable resolution:

```typescript
const stream = await navigator.mediaDevices.getUserMedia({
  video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } }
});
```

The stream feeds a hidden `<video>` element. Each animation frame, `drawImage` copies the video onto the main Canvas.

### OpenCV.js Initialization

OpenCV.js is a ~8 MB WASM module. It must be loaded and initialized before any image-processing calls. The game shows a loading screen while OpenCV initializes.

Load pattern:

```typescript
await new Promise<void>((resolve) => {
  const script = document.createElement("script");
  script.src = "opencv.js";
  script.onload = () => {
    const waitForCV = () => cv.Mat ? resolve() : setTimeout(waitForCV, 30);
    waitForCV();
  };
  document.head.appendChild(script);
});
```

### Canvas Pipeline

```mermaid
flowchart TD
  Video[Camera Video Frame] --> Draw[drawImage onto Canvas]
  Draw --> Mask[Draw Grey Overlay Mask]
  Mask --> Punch["Punch Out Shape (destination-out)"]
  Punch --> Preview[Live Preview Visible to Player]
  Preview -->|Capture| Grab[getImageData from Canvas]
  Grab --> Canny[OpenCV Canny Edge Detection]
  Canny --> Contours[findContours]
  Contours --> Match[Select Best Contour vs Overlay Shape]
  Match --> Cutout[Mask Original Frame with Contour]
  Cutout --> ScoreCalc[Calculate Star Score]
  ScoreCalc --> Display["Show Stars + Cutout Image"]
```

### Overlay Rendering

1. Fill the entire canvas with semi-transparent grey (`rgba(0, 0, 0, 0.6)`).
2. Create a `Path2D` from the SVG overlay's path data.
3. Use `globalCompositeOperation = 'destination-out'` to punch the shape out of the grey layer.

The result: a grey-masked camera view with the shape silhouette showing through clearly.

### Scoring Algorithm

1. Convert captured frame to greyscale (`cv.cvtColor`).
2. Apply Gaussian blur to reduce noise (`cv.GaussianBlur`).
3. Run Canny edge detection (`cv.Canny`).
4. Find contours (`cv.findContours`).
5. For each contour, compute similarity to the overlay shape using `cv.matchShapes` or positional overlap with the overlay region.
6. Select the best-matching contour.
7. Use the contour as a mask to extract the cutout image from the original frame.
8. Score based on boundary alignment (coverage and tightness) mapped to 1-5 stars.

### Mobile-First CSS

- Layout uses `100dvh` (dynamic viewport height) to handle mobile browser chrome.
- Touch targets are at least 48x48px.
- No horizontal scroll; single-column layout.
- Portrait orientation assumed; landscape is acceptable but not optimized.

### Deployment

A GitHub Actions workflow builds and deploys on push to `main`:

1. Checkout repository.
2. `npm ci`
3. `npm run build`
4. Deploy `dist/` to GitHub Pages.

Vite's `base` config is set to the repository name for correct asset paths on Pages.
