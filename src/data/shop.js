/* Boutique du vendeur : prix de rachat au slot.
 *
 * Le vendeur ne vend que ce que le joueur tient en main : le prix est celui de
 * l'objet, multiplié par la quantité du slot. Un objet absent de cette table
 * vaut 0 et provoque le refus du vendeur.
 */

export const SHOP_PRICES = {
  Bread: 75,
  Apple: 50,
  "Speed Potion": 200,
  "Speed Potion II": 280,
};

/** Clé de base de données du porte-monnaie (or du joueur). */
export const GOLD_DB_KEY = "money";
