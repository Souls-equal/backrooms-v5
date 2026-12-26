/* Inventaire : slots verrouillés, armure et sacs.
 *
 * Au départ, tout l'inventaire est verrouillé sauf les dix premiers slots. Un
 * slot verrouillé contient un bloc « Empty Spawner Block » nommé
 * « Locked Slot » : il ne peut être ni déplacé ni jeté. Un sac trouvé
 * (`Brown Paintball` avec `space`) débloque des slots, une seule fois.
 *
 * L'armure militaire (slots 46 à 50, voir `src/data/armor.js`) est protégée de
 * la même façon, mais pour une autre raison : ce n'est pas un manque de place,
 * c'est une pièce d'équipement que le joueur ne peut pas quitter. Aucun
 * déplacement ni jet n'est accepté, ni depuis un slot d'armure, ni vers lui.
 */

import { SHOP } from "../config.js";
import { ARMOR } from "../data/armor.js";
import { reportError } from "../utils/safe.js";

/** Nom affiché d'un slot verrouillé. */
export const LOCKED_LABEL = "Locked Slot";

/** Objet qui matérialise un slot verrouillé. */
const LOCKED_ITEM = "Empty Spawner Block";

/** Le slot est-il verrouillé ? (`attributes` porte les champs personnalisés) */
export function isLockedSlot(item) {
  if (!item || !item.attributes) return false;
  return item.attributes.customDisplayName === LOCKED_LABEL;
}

/** Ce slot est-il un slot d'armure (46 à 50) ? */
export function isArmorSlot(index) {
  for (let i = 0; i < ARMOR.length; i++) {
    if (ARMOR[i].slot === index) return true;
  }
  return false;
}

/** Une pièce d'armure de la dotation, reconnue à son nom. */
export function isArmorItem(itemName) {
  for (let i = 0; i < ARMOR.length; i++) {
    if (ARMOR[i].item === itemName) return true;
  }
  return false;
}

/**
 * Interdit de déplacer un slot verrouillé ou une pièce d'armure.
 *
 * @param {string} playerId joueur
 * @param {number} fromIdx slot d'origine
 * @param {number} [toIdx] slot d'arrivée, si le moteur le passe
 */
export function onPlayerMoveInvenItem(playerId, fromIdx, toIdx) {
  const item = api.getItemSlot(playerId, fromIdx) || null;
  if (isLockedSlot(item)) return "preventChange";
  /* L'armure ne bouge pas : ni pour sortir de son slot, ni pour y entrer (un
   * objet glissé sur la pièce la remplacerait). `toIdx` n'est lu que s'il est
   * fourni : le moteur ne le passe pas toujours. */
  if (isArmorSlot(fromIdx) || isArmorSlot(toIdx)) return "preventChange";
  if (item && isArmorItem(item.name)) return "preventChange";
  return undefined;
}

/** Interdit de jeter un slot verrouillé ou une pièce d'armure. */
export function onPlayerDropItem(playerId, x, y, z, itemName, itemAmount, fromIdx) {
  const item = api.getItemSlot(playerId, fromIdx) || null;
  if (isLockedSlot(item)) return "preventDrop";
  if (isArmorSlot(fromIdx)) return "preventDrop";
  if (isArmorItem(itemName) || (item && isArmorItem(item.name))) return "preventDrop";
  return undefined;
}

/**
 * Verrouille les `slots` derniers slots de l'inventaire.
 *
 * @param {string} playerId joueur
 * @param {number} slots nombre de slots à verrouiller (0 à 46)
 */
export function lockInventorySlots(playerId, slots) {
  const total = SHOP.totalSlots;
  const count = Math.max(0, Math.min(total, Math.floor(slots)));
  if (count === 0) return;
  for (let i = total - count; i < total; i++) {
    api.setItemSlot(
      playerId,
      i,
      LOCKED_ITEM,
      1,
      {
        customDisplayName: LOCKED_LABEL,
        customDescription: "You need a bag to unlock more slots.",
      },
      true,
    );
  }
}

/**
 * Débloque jusqu'à `amount` slots verrouillés, dans l'ordre.
 * @returns {number} nombre de slots effectivement débloqués
 */
export function unlockSlot(playerId, amount) {
  let unlocked = 0;
  for (let i = 10; i < 34; i++) {
    if (unlocked >= amount) break;
    const item = api.getItemSlot(playerId, i) || null;
    if (isLockedSlot(item)) {
      api.setItemSlot(playerId, i, "Air", 0, {}, true);
      unlocked++;
    }
  }
  return unlocked;
}

/**
 * Un sac vient d'être ramassé : il ouvre ses slots une seule fois.
 *
 * L'objet n'est pas consommé (il reste au sol ou en main) ; il est marqué
 * `used` pour qu'un ramassage ultérieur n'ouvre rien de plus.
 */
export function onPlayerPickedUpItem(playerId, itemName) {
  if (itemName !== "Brown Paintball") return;
  try {
    for (let i = 0; i < 45; i++) {
      const item = api.getItemSlot(playerId, i);
      if (!item || item.name !== "Brown Paintball") continue;
      const custom = item.attributes && item.attributes.customAttributes;
      if (!custom || custom.used === true) continue;
      const space = custom.space;
      if (!(space > 0)) continue;
      unlockSlot(playerId, space);
      api.setItemSlot(playerId, i, "Brown Paintball", 1, {
        customDisplayName: item.attributes.customDisplayName,
        customDescription: item.attributes.customDescription,
        customAttributes: { space: space, used: true },
      });
    }
  } catch (error) {
    reportError("sac", error);
  }
}
