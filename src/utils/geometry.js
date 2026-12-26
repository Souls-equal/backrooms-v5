/* Géométrie : tests d'appartenance à une zone.
 *
 * Une zone est `{ min: [x, y, z], max: [x, y, z] }`. Les deux coins peuvent
 * être donnés dans n'importe quel ordre — le lobby d'origine en contient des
 * deux — donc les bornes sont triées axe par axe avant comparaison.
 */

/** Vrai si `pos` est dans `zone`, bornes comprises. */
export function inZone(pos, zone) {
  if (!pos || !zone || !zone.min || !zone.max) return false;
  const axes = [0, 1, 2];
  for (let i = 0; i < axes.length; i++) {
    const axis = axes[i];
    const low = Math.min(zone.min[axis], zone.max[axis]);
    const high = Math.max(zone.min[axis], zone.max[axis]);
    if (pos[axis] < low || pos[axis] > high) return false;
  }
  return true;
}

/** Coordonnée de chunk (identifiant) d'une coordonnée de bloc. */
export function blockToChunk(block, chunkSize) {
  return Math.floor(block / chunkSize);
}

/** Clé de mémorisation d'un chunk : `"cx|cz"`. */
export function chunkKey(cx, cz) {
  return cx + "|" + cz;
}
