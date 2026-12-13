// The one man-made floor in the world: the village pier (src/data/landmarks.json). Pure, so the player can walk it.

/** @returns {number|null} deck height at (x,z), or null off the pier */
export function deckAt(pier, x, z) {
  return x >= pier.x0 && x <= pier.x1 && Math.abs(z - pier.z) <= pier.width / 2 ? pier.y : null;
}

/** the terrain with the pier laid over it, for walking */
export function walkable(terrain, pier) {
  return { heightAt: (x, z) => Math.max(terrain.heightAt(x, z), deckAt(pier, x, z) ?? -Infinity) };
}
