// 3D views (fibres today, every future 3D drawing): a point of the world seen from a direction.
//
// The world: X to the right, Y up, Z towards the reader. The view turns by `yaw` [°] around Y (left / right), then
// by `pitch` [°] around the horizontal (up / down; y stays up: no twist, lib/zoom.js orbit).
// Returns [x, y, depth]: x to the right and y UP on the screen (an SVG drawing writes cy − s · y), depth > 0 = closer.
export function turn3d([X, Y, Z], yaw, pitch) {
  const a = (yaw * Math.PI) / 180, b = (pitch * Math.PI) / 180;
  const x1 = X * Math.cos(a) + Z * Math.sin(a), z1 = -X * Math.sin(a) + Z * Math.cos(a);
  return [x1, Y * Math.cos(b) + z1 * Math.sin(b), -Y * Math.sin(b) + z1 * Math.cos(b)];
}
