/* game/mkw/render/viewports.mjs: one canvas, one or two viewports side by side (left Player 1, right Player 2), in CSS pixels.
   WebGL's viewport origin is the bottom left, so y is flipped by the caller (renderer.setViewport takes CSS pixels from the bottom). */
export function viewportRects(W, H, n) {
  if (n < 2) return [{ x: 0, y: 0, w: W, h: H }];
  const half = Math.floor(W / 2), gap = 2;
  return [{ x: 0, y: 0, w: half - gap / 2, h: H }, { x: half + gap / 2, y: 0, w: W - half - gap / 2, h: H }];
}
