// Whether the pointer has left a set of boxes. Herdr reports no leave when the pointer goes straight out of the window, which is
// what happens below a bar at its bottom edge, and the last known position stays put. So a last step that, twice over, crosses
// the window's edge counts as gone. A pointer that only stopped near the edge is back on its next move.
const track = { at: null, step: { x: 0, y: 0 } };

export function pointerMoved(p) {
  if (track.at) track.step = { x: p.x - track.at.x, y: p.y - track.at.y };
  track.at = p;
}

export const within = (b, p) => Boolean(b && p) && p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height;

export function pointerGone(boxes) {
  const p = globalThis.window.mouse_position?.(), size = globalThis.window.viewport_size?.();
  if (!p) return false;
  if (size && track.at?.x === p.x && track.at.y === p.y) {
    const x = p.x + 2 * track.step.x, y = p.y + 2 * track.step.y;
    if (x < 0 || y < 0 || x >= size.width || y >= size.height) return true;
  }
  return !boxes.some((b) => within(b, p));
}
