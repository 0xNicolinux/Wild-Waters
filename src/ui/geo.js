// Pure helpers for the menu and HUD. North is -z, east is +x; yaw 0 looks along +z.

/** compass bearing in degrees (0 = north, 90 = east) for a yaw in radians */
export function bearing(yaw) {
  return Math.round(((Math.atan2(Math.sin(yaw), -Math.cos(yaw)) * 180) / Math.PI + 360) % 360) % 360;
}

const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** the eight-point compass name of a bearing */
export const compassPoint = (deg) => POINTS[Math.round(deg / 45) % 8];

/** which side of the lake (centred on the origin) a position is on: 'norte' | 'sul' | 'leste' | 'oeste' */
export function sectorOf(x, z) {
  if (Math.abs(x) > Math.abs(z)) return x > 0 ? 'leste' : 'oeste';
  return z > 0 ? 'sul' : 'norte';
}

/** the menu background name for a game hour, from src/data/menu.json backgrounds */
export function backgroundFor(bands, hour) {
  return (bands.find((b) => hour < b.until) ?? bands[bands.length - 1]).image;
}
