# Photog -- Game Design

## Concept

Photog is a mobile-first browser game that uses the phone's camera. A semi-transparent grey mask covers the live camera preview, with a recognizable **shape cut out** of it -- a pear, a banjo, a Christmas tree, etc. The player sees the real world through that silhouette and physically moves their phone to line up a matching real-world object. One tap captures the photo.

After capture, edge detection extracts a cutout from the photo and scores how well the player's framing matched the overlay shape. Five rounds per game, one overlay per round.

## Core Loop

```mermaid
flowchart LR
  Start[Start Game] --> Round["Round N/5"]
  Round --> Show[Show Overlay on Camera]
  Show --> Snap[Player Taps to Capture]
  Snap --> Detect[Edge Detection + Cutout]
  Detect --> Score["Score: 1-5 Stars + Cutout Image"]
  Score --> Next{More Rounds?}
  Next -->|Yes| Round
  Next -->|No| Summary[Final Score Summary]
```

### Round Flow

1. **Overlay appears** -- the grey mask fades in over the camera preview with the shape cutout visible.
2. **Player aligns** -- move the phone, zoom with distance, rotate to fit a real object into the cutout.
3. **Capture** -- tap the shutter button. The current camera frame is grabbed.
4. **Processing** -- edge detection runs on the captured frame. The algorithm finds contours and extracts a cutout image.
5. **Results** -- the player sees 1-5 stars and the extracted cutout image, then advances to the next round.

### Game Session

- 5 rounds per game.
- Each round uses a different overlay shape selected from the bundled set.
- After round 5, a summary screen shows all five cutout images and the total star count.

## Scoring

### Pipeline

1. Run **Canny edge detection** on the captured photo.
2. **Find contours** in the edge map.
3. Select the contour that best matches the overlay shape's position and boundary.
4. Use the selected contour as a mask to **extract a cutout** -- a slice of the original photo in the shape of the detected edges.
5. Score 1-5 stars based on:
   - **Coverage** -- how much of the overlay boundary has detected edges nearby.
   - **Tightness** -- how close the detected edges are to the overlay boundary (less distance = better).

### Result Display

- **Stars**: 1-5 star rating shown prominently.
- **Cutout image**: the extracted slice of the photo, masked by detected edges, displayed alongside the stars so the player can see exactly what the algorithm "saw."

## Overlay System

### Format

- Pre-made **SVG silhouettes** bundled with the game.
- Each SVG contains a single closed path defining the shape outline.
- Stored in `assets/overlays/` as individual `.svg` files.

### Rendering

- The overlay is composited onto the camera preview via Canvas.
- The grey mask fills the entire canvas at reduced opacity.
- The shape path is "punched out" of the mask using a destination-out composite operation, revealing the live camera feed through the silhouette.

### Starter Set

Aim for 10-15 shapes across varied categories so rounds feel distinct:

- **Food**: pear, banana, apple
- **Instruments**: guitar, banjo
- **Nature**: tree, leaf, flower
- **Objects**: cup, key, lightbulb
- **Seasonal**: Christmas tree, star, snowman

## UX Considerations

- **Mobile-first**: designed for phones held in portrait. Camera preview fills the viewport.
- **One-hand operation**: shutter button is a large tap target at the bottom of the screen.
- **Minimal chrome**: during a round, the only UI elements are the overlay mask and the shutter button. Round number shown unobtrusively.
- **Fast feedback**: edge detection and scoring should complete in under a second so the result feels instant.
- **No persistence for now**: scores are not saved between sessions. This is intentionally deferred until gameplay is validated.
