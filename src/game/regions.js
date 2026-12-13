// Which region of the lake a point is in (src/data/regions.json; island circles come from src/data/world.json).

/**
 * @param {{islands:{id:string,name:string,margin:number}, anchors:{id:string,name:string,x:number,z:number}[]}} cfg
 * @param {{x:number,z:number,r:number}[]} islands
 * @returns {{id:string, name:string}}
 */
export function regionAt(cfg, islands, x, z) {
  if (islands.some((i) => Math.hypot(x - i.x, z - i.z) <= i.r + cfg.islands.margin)) return cfg.islands;
  const d = (a) => Math.hypot(x - a.x, z - a.z);
  return cfg.anchors.reduce((best, a) => (d(a) < d(best) ? a : best));
}
