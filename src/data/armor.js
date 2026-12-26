/* Armure de dotation : cinq pièces portées aux slots d'équipement.
 *
 * Les slots 46 à 50 sont les slots d'armure de Bloxd (tête, torse, mains,
 * jambes, pieds), au-delà des 46 slots d'inventaire (0 à 45). Une pièce posée
 * là par `api.setItemSlot` est *portée*, pas rangée.
 *
 * Cette armure est donnée à chaque partie et **ne se retire pas** : le joueur
 * ne peut ni la déplacer ni la jeter (voir `src/game/inventory.js`). C'est une
 * décision de jeu, pas une limite du moteur — le monde militaire des Backrooms
 * ne laisse pas le choix.
 */

/** Pièces d'armure, dans l'ordre des slots. */
export const ARMOR = [
  { slot: 46, item: "Military Helmet" },
  { slot: 47, item: "Military Chestplate" },
  { slot: 48, item: "Military Gauntlets" },
  { slot: 49, item: "Military Leggings" },
  { slot: 50, item: "Military Boots" },
];

/** Première et dernière place d'armure (bornes des slots d'équipement). */
export const ARMOR_SLOT_MIN = 46;
export const ARMOR_SLOT_MAX = 50;

/** Description commune, lue par le joueur dans son inventaire. */
export const ARMOR_DESCRIPTION = "Military surplus. It cannot be removed.";
