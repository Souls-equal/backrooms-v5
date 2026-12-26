/* Objets : effets à l'utilisation et statistiques affichées.
 *
 * Deux tables, deux usages :
 *   - `ITEM_EFFECTS` est lue au clic (voir `src/game/loot.js`) : chaque entrée
 *     décrit ce que l'objet fait (`hunger`, `mental`, `mentalFull`, `medkit`,
 *     `message`), ou `null` pour un objet qui ne s'utilise pas ;
 *   - `ITEM_STATS` est appliquée slot par slot à l'arrivée (voir
 *     `src/game/intro.js`), pour ce que le joueur lit dans l'inventaire.
 *
 * Les descriptions d'objets sont en anglais, comme tout le texte visible en
 * jeu ; les commentaires restent en français.
 */

export const ITEM_EFFECTS = {

  // — FOOD —
  "Brown Mushroom":  { effect: { hunger: 11 } },
  "Apple":           { effect: { hunger: 16 } },
  "Bread":           { effect: { hunger: 20 } },

  // — MENTAL / SANITY —
  "White Carpet":    { effect: { mental: 25,      message: "You feel a little better" } },
  "Bone Meal":       { effect: { mentalFull: 55,  message: "You feel better"          } },
  "Milk Potion":     { effect: { mentalFull: true, message: "You feel really good"    } },

  // — HEAL —
  "Medkit":          { effect: { medkit: true } },

  // — BAGS —
  "Brown Paintball": { effect: null },

  // — MATERIALS —
  "Iron Fragment":     { effect: null },
  "Maple Wood Planks": { effect: null },
  "Stick":             { effect: null },
  "Dangling Rope":     { effect: null },

  // — GUNS —
  "M1911|RequiresAmmo":    { effect: null },
  "Deagle|RequiresAmmo":   { effect: null },
  "Block-19|RequiresAmmo": { effect: null },
  "SKAR|RequiresAmmo":     { effect: null },
  "M16|RequiresAmmo":      { effect: null },
  "FMR|RequiresAmmo":      { effect: null },
  "AK-47|RequiresAmmo":    { effect: null },
  "Ammo":                  { effect: null },
};

/** Statistiques d'inventaire : une valeur par clé, appliquée par `api.setItemStat`. */
export const ITEM_STATS = {
  "Milk Potion": {
  displayName:   "Almond Water",
  description:   "An amazing drink that calms your mind.\nKeeps you from losing grip on reality.",
  altActionable: false,
  eatHealAmt:    0,
  },
  "Bread": {
  displayName:   "Bread",
  description:   "A simple bread.\nRestores some hunger and heals.",
  altActionable: false,
  eatHealAmt:    0,
  },
  "Maple Wood Planks": {
  displayName:  "Planks",
  description:  "Sturdy wooden planks.\nCollect enough to craft a ladder and climb out.",
  },
  "Apple": {
  displayName:   "Apple",
  description:   "A crisp apple found in this endless maze.\nRestores hunger and a bit of life.",
  altActionable: false,
  eatHealAmt:    0,
  },
  "Brown Paintball": {
  displayName:  "Bag",
  description:  "A bag to have more space.",
  },
  "Iron Fragment": {
  displayName:  "Scrap",
  description:  "Some useful materials.",
  },
  "Stick": {
  displayName:  "Stick",
  description:  "A wood stick!!!",
  },
  "Dangling Rope": {
  displayName:  "Rope",
  description:  "Some rope to attach things.",
  },
  "Bone Meal": {
  displayName:  "Antiseptic",
  description:  "Heals some mental health. Can be used to craft a medkit.",
  },
  "White Carpet": {
  displayName:  "Bandage",
  description:  "Heals some health. Can be used to craft a medkit.",
  },
  "Maple Ladder": {
  displayName:  "Exit Ladder",
  description:  `Click on "Potato Block" with it to leave this level,\nare you ready?`,
  },
  "Medkit": {
  displayName:  "Medkit",
  description:  "Heal a lot of health.",
  },
  "Iron Hoe": {
  displayName:  "Crowbar",
  description:  "Can be used to unlock locked doors or chests.",
  },
};
