/* Dotation du joueur : la lampe torche et l'armure militaire.
 *
 * Ce que le joueur reçoit en entrant en partie, et rien d'autre. La lampe est
 * le vrai objet **Flashlight** du jeu (le code d'origine se contentait de
 * renommer une torche « Flash Light ») ; l'armure occupe les cinq slots
 * d'équipement et ne peut pas être retirée (voir `src/game/inventory.js`).
 *
 * La dotation est posée à chaque début de partie : le lobby vide l'inventaire
 * (`api.clearInventory`), donc rien ne peut s'accumuler d'une partie à l'autre.
 */

import { ARMOR, ARMOR_DESCRIPTION } from "../data/armor.js";
import { reportError } from "../utils/safe.js";
import { isInventoryEnabled } from "./state.js";

/** Nom du vrai objet de jeu utilisé comme lampe. */
export const FLASHLIGHT_ITEM = "Flashlight";

/** Donne la lampe torche (elle s'allume avec le clic, côté moteur). */
export function giveFlashlight(playerId) {
  if (!isInventoryEnabled(playerId)) return false;
  api.giveItem(playerId, FLASHLIGHT_ITEM, 1);
  return true;
}

/**
 * Équipe les cinq pièces d'armure.
 *
 * `setItemSlot` sur un slot d'équipement (46 à 50) vaut « porter » : le joueur
 * l'a sur lui dès le premier tick de la partie.
 *
 * Rien à faire si le joueur n'a pas d'inventaire : pendant l'introduction
 * (`useInventory: false`), le moteur refuse l'écriture du slot et lève une
 * erreur. On équipe donc au retour de l'inventaire, pas avant.
 */
export function equipArmor(playerId) {
  if (!isInventoryEnabled(playerId)) return false;
  for (let i = 0; i < ARMOR.length; i++) {
    const piece = ARMOR[i];
    api.setItemSlot(playerId, piece.slot, piece.item, 1, {
      customDescription: ARMOR_DESCRIPTION,
    });
  }
  return true;
}

/** Toute la dotation d'un coup (lampe + armure). */
export function equipLoadout(playerId) {
  try {
    giveFlashlight(playerId);
    equipArmor(playerId);
  } catch (error) {
    reportError("dotation", error);
  }
}
