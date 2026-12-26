/* Tirage de butin : deux niveaux de hasard, comme dans le code d'origine.
 *
 *   1. le choix de la table (soit au hasard uniforme dans une liste de noms, soit
 *      au poids dans une liste `{ name, weight }`) ;
 *   2. le choix de l'objet dans la table, au poids `chance`.
 *
 * Module pur : le hasard est un paramètre (par défaut `Math.random`), ce qui
 * permet de rejouer un tirage exact dans les tests.
 */

/** Choisit un objet dans une table `[{ item, chance }, ...]`. */
export function pickFromTable(table, random) {
  if (!table || table.length === 0) return null;
  const draw = random === undefined ? Math.random : random;
  let total = 0;
  for (let i = 0; i < table.length; i++) total += table[i].chance;
  const target = draw() * total;
  let cumulative = 0;
  for (let i = 0; i < table.length; i++) {
    cumulative += table[i].chance;
    if (target <= cumulative) return table[i].item;
  }
  return null;
}

/** Choisit le nom d'une table : liste de noms (uniforme) ou liste pondérée. */
export function pickTableName(tables, random) {
  if (!tables || tables.length === 0) return null;
  const draw = random === undefined ? Math.random : random;
  if (typeof tables[0] === "string") {
    return tables[Math.min(tables.length - 1, Math.floor(draw() * tables.length))];
  }
  let total = 0;
  for (let i = 0; i < tables.length; i++) total += tables[i].weight;
  const target = draw() * total;
  let cumulative = 0;
  for (let i = 0; i < tables.length; i++) {
    cumulative += tables[i].weight;
    if (target <= cumulative) return tables[i].name;
  }
  return tables[0].name;
}

/**
 * Tire `count` objets.
 *
 * Renvoie une liste d'entrées `{ table, item }` ; les tables inconnues et les
 * tirages vides sont ignorés (ils ne produisent simplement aucun objet).
 */
export function rollLoot(lootTables, tables, count, random) {
  const results = [];
  const total = Math.max(0, Math.floor(count));
  for (let i = 0; i < total; i++) {
    const tableName = pickTableName(tables, random);
    const table = tableName ? lootTables[tableName] : null;
    if (!table) continue;
    const item = pickFromTable(table, random);
    if (!item) continue;
    results.push({ table: tableName, item });
  }
  return results;
}
