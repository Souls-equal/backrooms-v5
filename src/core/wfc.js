/* Choix de modèle de chunk — le « WFC-lite » du code d'origine.
 *
 * Le principe : chaque modèle peut déclarer ses quatre faces
 * (`faces: { north, south, east, west }`). Quand un niveau utilise les faces,
 * un chunk posé à côté d'un chunk déjà posé doit présenter la face
 * complémentaire :
 *
 *     north = cz - 1     south = cz + 1
 *     west  = cx - 1     east  = cx + 1
 *
 * c'est-à-dire que la face `north` du chunk courant doit égaler la face `south`
 * du chunk situé au nord.
 *
 * Si au moins un modèle d'un niveau déclare des faces, le niveau est « à
 * faces » ; sinon il est tiré au poids, sans contrainte. Quand aucune
 * combinaison ne satisfait les contraintes, le niveau retombe sur son modèle de
 * secours (`LEVEL_FALLBACK`).
 *
 * Module pur : les modèles, la mémoire des chunks posés et le hasard sont des
 * paramètres.
 */

import { chunkKey } from "../utils/geometry.js";

/** Le niveau utilise-t-il les faces ? (au moins un de ses modèles en déclare) */
export function levelUsesFaces(templates, level) {
  for (let i = 0; i < templates.length; i++) {
    const template = templates[i];
    if (template.levels.indexOf(level) !== -1 && template.faces) return true;
  }
  return false;
}

/**
 * Contraintes imposées par les voisins déjà posés.
 *
 * `placed` est la mémoire `clé "cx|cz" → modèle`.
 */
export function constraintsFor(placed, cx, cz) {
  const constraints = {};
  const north = placed[chunkKey(cx, cz - 1)];
  if (north && north.faces) constraints.north = north.faces.south;
  const south = placed[chunkKey(cx, cz + 1)];
  if (south && south.faces) constraints.south = south.faces.north;
  const west = placed[chunkKey(cx - 1, cz)];
  if (west && west.faces) constraints.west = west.faces.east;
  const east = placed[chunkKey(cx + 1, cz)];
  if (east && east.faces) constraints.east = east.faces.west;
  return constraints;
}

/** Tirage au poids dans une liste de modèles ; `null` si la liste est vide. */
export function pickWeighted(pool, random) {
  if (pool.length === 0) return null;
  const draw = random === undefined ? Math.random : random;
  let total = 0;
  for (let i = 0; i < pool.length; i++) total += pool[i].weight;
  const target = draw() * total;
  let cumulative = 0;
  for (let i = 0; i < pool.length; i++) {
    cumulative += pool[i].weight;
    if (target <= cumulative) return pool[i];
  }
  return pool[pool.length - 1];
}

/** Tous les modèles d'un niveau (sans contrainte de face). */
export function templatesForLevel(templates, level) {
  const pool = [];
  for (let i = 0; i < templates.length; i++) {
    if (templates[i].levels.indexOf(level) !== -1) pool.push(templates[i]);
  }
  return pool;
}

/** Tirage sans contrainte : le niveau n'utilise pas les faces. */
export function pickForLevel(templates, level, random) {
  return pickWeighted(templatesForLevel(templates, level), random);
}

/** Tirage contraint par les faces des voisins. */
export function pickWithFaces(templates, level, constraints, random) {
  const pool = [];
  for (let i = 0; i < templates.length; i++) {
    const template = templates[i];
    if (template.levels.indexOf(level) === -1 || !template.faces) continue;
    if (constraints.north !== undefined && template.faces.north !== constraints.north) continue;
    if (constraints.south !== undefined && template.faces.south !== constraints.south) continue;
    if (constraints.east !== undefined && template.faces.east !== constraints.east) continue;
    if (constraints.west !== undefined && template.faces.west !== constraints.west) continue;
    pool.push(template);
  }
  return pickWeighted(pool, random);
}

/**
 * Modèle retenu pour un chunk.
 *
 * @param {object} options
 * @param {Array} options.templates table `CHUNK_TEMPLATES`
 * @param {number} options.level niveau courant
 * @param {number} options.cx colonne du chunk
 * @param {number} options.cz ligne du chunk
 * @param {object} options.placed mémoire des chunks posés
 * @param {object} options.fallback modèle de secours du niveau
 * @param {function} [options.random] hasard injectable
 */
export function selectTemplate(options) {
  const { templates, level, cx, cz, placed, fallback, random } = options;
  if (levelUsesFaces(templates, level)) {
    return pickWithFaces(templates, level, constraintsFor(placed, cx, cz), random) || fallback;
  }
  return pickForLevel(templates, level, random) || fallback;
}
