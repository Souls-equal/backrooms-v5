/* Boutique du vendeur : or, achat au slot tenu en main, vol puni.
 *
 * Le vendeur ne vend rien : il rachète ce que le joueur tient. Un objet pris
 * sans payer porte `customAttributes.isBought: false` ; à la sortie, chaque vol
 * a une chance d'être repéré (`SHOP.stealCatchChance`), auquel cas l'objet
 * disparaît et l'or est prélevé (sans jamais devenir négatif).
 *
 * Les prix sont dans `src/data/shop.js`, l'arithmétique dans `src/core/shop.js`.
 */

import { SHOP } from "../config.js";
import { GOLD_DB_KEY, SHOP_PRICES } from "../data/shop.js";
import { canPay, clampGold, goldAfter, priceOf } from "../core/shop.js";
import { message } from "../utils/message.js";
import { reportError } from "../utils/safe.js";

/* ------------------------------------------------------------------ *
 * Or
 * ------------------------------------------------------------------ */

/** Or du joueur, créé à zéro à la première lecture. */
export function getGold(playerId) {
  if (api.getPlayerDbValue(playerId, GOLD_DB_KEY) === null) {
    api.setPlayerDbValue(playerId, GOLD_DB_KEY, 0);
  }
  return api.getPlayerDbValue(playerId, GOLD_DB_KEY) || 0;
}

/** Fixe l'or du joueur (jamais négatif). */
export function setGold(playerId, amount) {
  api.setPlayerDbValue(playerId, GOLD_DB_KEY, clampGold(amount));
}

/** Ajoute (ou retire) de l'or. */
export function addGold(playerId, amount) {
  setGold(playerId, goldAfter(getGold(playerId), amount));
}

/* ------------------------------------------------------------------ *
 * Achat
 * ------------------------------------------------------------------ */

/**
 * Pose un objet de la boutique dans l'inventaire, non payé.
 *
 * C'est l'aide qu'utilise le monde (bouton ou bloc de code) pour présenter un
 * article : l'objet porte `isBought: false`, et le clic sur le vendeur le
 * transforme en achat. Exposé aux blocs de code sous le nom `giveShopItem`
 * (voir `src/game/worldApi.js` et `src/worldCode.js`).
 */
export function giveShopItem(playerId, itemName, amount) {
  const count = amount || 1;
  api.giveItem(playerId, itemName, count, {
    customDescription: "An item of the shop\n\nNot Bought",
    customAttributes: { isBought: false },
  });
  message(playerId, 'The seller: "So you take this..."\n\n\n', "cyan", 4);
}

/**
 * Le joueur clique sur le vendeur en tenant un objet : il l'achète.
 *
 * Un objet déjà payé n'est pas racheté ; un objet sans prix est refusé ; un
 * joueur trop pauvre reçoit son solde et le prix.
 */
export function boughtShopHeld(playerId) {
  const item = api.getHeldItem(playerId);
  if (!item) return;
  const attributes = item.customAttributes || {};
  if (attributes.isBought === true) return;

  const price = priceOf(SHOP_PRICES, item.name, item.amount);
  if (price === 0) {
    message(playerId, 'The seller: "You have to hold an item to buy it!!"', "yellow");
    return;
  }

  const gold = getGold(playerId);
  if (!canPay(gold, price)) {
    message(playerId, 'The seller: "You\u2019re too poor, you can\u2019t buy this"\n\n\n', "red", 4);
    message(playerId, 'The seller: "You have only ' + gold + "/" + price + '"\n\n\n\n\n', "orange", 4);
    return;
  }

  addGold(playerId, -price);
  const slot = api.getSelectedInventorySlotI(playerId);
  api.setItemSlot(playerId, slot, item.name, item.amount, {
    customDisplayName: item.customDisplayName,
    customDescription: (item.customDescription || "") + "\n\n Bought item!",
    customAttributes: { isBought: true },
  });
  message(playerId, 'The seller: "Thanks for the ' + price + ' gold! Hehehe"\n\n\n\n', "yellow");
  api.playSound(playerId, "cashRegister", 1, 1);
}

/* ------------------------------------------------------------------ *
 * Vendeur
 * ------------------------------------------------------------------ */

/** Y a-t-il moins de `amount` mobs de ce type dans la zone ? */
function hasFewerThan(mobType, min, max, amount) {
  const ids = api.getEntitiesInRect(min, max);
  let count = 0;
  for (let i = 0; i < ids.length; i++) {
    if (api.getEntityType(ids[i]) === mobType) count++;
  }
  return count < amount;
}

/**
 * Fait apparaître le vendeur s'il n'y en a pas déjà assez dans la boutique.
 * @returns {string|null} identifiant du mob créé
 */
export function trySpawnSeller(playerId) {
  const listener = playerId || api.getPlayerIds()[0];
  if (!hasFewerThan("NPC", SHOP.sellerAreaMin, SHOP.sellerAreaMax, SHOP.maxSellers)) return null;
  const position = SHOP.sellerPosition;
  const sellerId = api.attemptSpawnMob("NPC", position[0], position[1], position[2], {
    name: "The Seller",
    variation: "leo",
    physicsOpts: { collidesEntities: false },
  });
  if (!sellerId) return null;
  api.setMobAiState(sellerId, "idle", null);
  if (listener) api.passifyHostility(sellerId, listener);
  return sellerId;
}

/** Téléporte le joueur dans la boutique et s'assure que le vendeur est là. */
export function enterShop(playerId) {
  api.setPosition(playerId, SHOP.enterPosition);
  message(
    playerId,
    'The seller: "Welcome to my shop, take what you need and take your time.\nYou\u2019re safe here ...probably"\n\n\n',
    "gray",
    3,
  );
  try {
    trySpawnSeller(playerId);
  } catch (error) {
    reportError("vendeur", error);
  }
}

/**
 * Sortie de la boutique : les objets non payés peuvent être repérés.
 *
 * Un vol repéré coûte l'objet et `SHOP.stealFine` d'or (borné à zéro par
 * `setGold`), et le joueur est prévenu.
 */
export function exitShop(playerId) {
  let caught = false;
  for (let i = 0; i < 38; i++) {
    const item = api.getItemSlot(playerId, i);
    if (!item) continue;
    /* `getItemSlot` rend les champs personnalisés dans `attributes` ; le code
     * d'origine les cherchait directement sur l'objet, où ils ne sont jamais,
     * si bien que le vol n'était jamais repéré. Les deux formes sont lues pour
     * rester juste si l'API change de forme. */
    const attributes = (item.attributes && item.attributes.customAttributes) || item.customAttributes;
    if (attributes && attributes.isBought === false) {
      if (Math.random() < SHOP.stealCatchChance) {
        api.setItemSlot(playerId, i, null, 0);
        addGold(playerId, -SHOP.stealFine);
        message(playerId, 'The seller: "You really think you can steal me?!"\n\n', "red");
        caught = true;
      }
    }
  }
  if (!caught) {
    message(playerId, 'The seller: "See you later, if you have more money for me"\n:)\n\n', "green");
  }
  api.setPosition(playerId, SHOP.exitPosition);
}
