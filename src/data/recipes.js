/* Recettes d'artisanat, réécrites chez chaque joueur à l'arrivée.
 *
 * Bloxd ne propose que des recettes par joueur : `intro.js` commence par les
 * supprimer toutes (`removeItemCraftingRecipes(id, null)`) puis réinstalle
 * celles-ci, une par tick, pour ne pas saturer un seul appel.
 */

export const CRAFTING_RECIPES = [
  {
    name: "Medkit",
    requires: [
      { items: ["White Carpet"], amt: 3 },
      { items: ["Bone Meal"], amt: 2 },
    ],
  },
  {
    name: "Iron Hoe",
    requires: [
      { items: ["Iron Fragment"], amt: 3 },
      { items: ["Stick"], amt: 1 },
      { items: ["Dangling Rope"], amt: 2 },
    ],
  },
  {
    name: "Maple Ladder",
    requires: [
      { items: ["Maple Wood Planks"], amt: 4 },
      { items: ["Stick"], amt: 2 },
      { items: ["Dangling Rope"], amt: 4 },
    ],
  },
];
