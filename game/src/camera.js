// Camera: centre in world units + pixels-per-unit scale, and the
// world<->screen transforms every renderer shares. Default scale 0.85
// shows about 1500x850 world units of the 9000x6000 pan.

export function makeCamera() { return { x: 0, y: 0, scale: 0.85 }; }
export const w2sx = (cam, x) => 640 + (x - cam.x) * cam.scale;
export const w2sy = (cam, y) => 360 + (y - cam.y) * cam.scale;
export const s2wx = (cam, x) => cam.x + (x - 640) / cam.scale;
export const s2wy = (cam, y) => cam.y + (y - 360) / cam.scale;
