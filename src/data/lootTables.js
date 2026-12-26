/* Tables de butin : chaque entrée est `{ item: [nom Bloxd, nom affiché,
 * description, attributs], chance }`.
 *
 * `chance` n'est pas un pourcentage : c'est un poids relatif à l'intérieur de
 * sa table (voir `src/core/loot.js`). Une table est tirée par son nom depuis
 * `LOOT_BLOCKS` (`src/game/lootBlocks.js`).
 */

export const LOOT_TABLES = {
  basic: [
    { item: ["Bread",         "Bread",      "A simple bread.\nRestores some hunger.\n Click with it to use.",        {}], chance: 10 },
    { item: ["Apple",         "Apple",      "A crisp apple.\nRestores hunger.\n Click with it to use.",              {}], chance: 15 },
    { item: ["Brown Mushroom","Backshroom", "A mushroom from the backrooms.\n Click with it to use.",                {}], chance: 15 },
  ],

  medical: [
    { item: ["White Carpet",  "Bandage",      "Heals some mental health.\n Click with it to use.", {}], chance: 25 },
    { item: ["Bone Meal",     "Antiseptic",   "Heals mental health.\n Click with it to use.",      {}], chance: 20 },
    { item: ["Milk Potion",   "Almond Water", "Keeps you sane.\n Click with it to use.",           {}], chance: 40 },
  ],

  materials: [
    { item: ["Iron Fragment",     "Scrap",  "Useful materials.\nUse it in crafts.",          {}], chance: 25 },
    { item: ["Maple Wood Planks", "Planks", "Sturdy wood.\nUse it in crafts.",               {}], chance: 13 },
    { item: ["Stick",             "Stick",  "A wood stick!\nUse it in crafts.",              {}], chance: 10 },
    { item: ["Dangling Rope",     "Rope",   "Some rope to attach things.\nUse it in crafts.",{}], chance: 20 },
  ],

  bags: [
    { item: ["Brown Paintball", "Small Bag", "More space.\n You should drop it after getting it.",      { space: 3, used: false }], chance: 15 },
    { item: ["Brown Paintball", "Huge Bag",  "Even more space.\n You should drop it after getting it.", { space: 6, used: false }], chance: 10 },
  ],

  guns: [
    { item: ["M1911|RequiresAmmo",   "M1911",   "Basic gun.",    {}], chance: 17 },
    { item: ["Deagle|RequiresAmmo",  "Deagle",  "Basic gun.",    {}], chance: 15 },
    { item: ["Block-19|RequiresAmmo","Block-19", "Basic gun.",   {}], chance: 15 },
    { item: ["SKAR|RequiresAmmo",    "SKAR",    "Advanced gun.", {}], chance: 11 },
    { item: ["M16|RequiresAmmo",     "M16",     "Advanced gun.", {}], chance: 11 },
    { item: ["FMR|RequiresAmmo",     "FMR",     "Advanced gun.", {}], chance: 11 },
    { item: ["AK-47|RequiresAmmo",   "AK-47",   "Advanced gun.", {}], chance: 11 },
    { item: ["Ammo",                 "Ammo",    "Some ammo.",    {}], chance: 40 },
  ],
};
