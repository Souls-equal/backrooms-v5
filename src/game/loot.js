/* Butin, QTE et interactions au clic.
 *
 * Trois choses vivent ici, parce qu'elles forment une seule boucle de jeu :
 *   - `LOOT_BLOCKS` décrit ce que fait chaque bloc cliquable (type de QTE,
 *     tables de butin, bloc de remplacement, échec) ;
 *   - `onPlayerClick` route le clic vers la sortie de niveau, l'ouverture de
 *     caisse, la réparation du générateur ou l'utilisation d'un objet ;
 *   - `onPlayerFinishQTE` termine la QTE et distribue (ou non) le butin.
 *
 * Les effets d'objet sont dans `ITEM_EFFECTS` (données) ; ce module les
 * applique.
 */

import { ITEM_EFFECTS } from "../data/items.js";
import { LOOT_TABLES } from "../data/lootTables.js";
import { nextLevel } from "../data/levels.js";
import { rollLoot } from "../core/loot.js";
import { restoreMental } from "../core/mental.js";
import { afterTicks } from "../utils/scheduler.js";
import { message } from "../utils/message.js";
import { reportError } from "../utils/safe.js";
import { session } from "./session.js";
import { anyFlag, playerState } from "./state.js";
import { changeHunger, startHealing } from "./stats.js";
import { startLevel } from "./generation.js";
import { boughtShopHeld } from "./shop.js";

/** Durée de vie d'un objet au sol : 5 minutes. */
const DROP_LIFETIME_MS = 1000 * 5 * 60;

/** QTE en cours : identifiant → `{ playerId, block, x, y, z }`. */
const activeQTEs = {};

/** Tables et compte de butin communs aux caisses « basiques ». */
const BASIC_LOOT = {
  lootTables: [
    { name: "medical", weight: 45 },
    { name: "basic", weight: 50 },
    { name: "materials", weight: 35 },
    { name: "bags", weight: 13 },
  ],
  lootCount: () => Math.floor(Math.random() * 8) + 1,
};

/** Paramètres de QTE partagés par les trois caisses « précision ». */
function precisionBar(speed, successZoneSize, icon) {
  return {
    type: "precisionBar",
    params: {
      speed: speed,
      successZoneSize: successZoneSize,
      label: [{ str: "Click to loot", style: { color: "#d4cfa5", fontSize: "60px" } }],
      icon: icon,
    },
  };
}

/**
 * Blocs cliquables.
 *
 * `qte` décrit la barre affichée ; `lootTables`/`lootCount` le butin ; `onSuccess`
 * ou `onFail` remplacent le comportement par défaut (`_defaultBlockSuccess`).
 */
export const LOOT_BLOCKS = {
  Crate: {
    qte: precisionBar(0.2, 0.1, "Crate"),
    ...BASIC_LOOT,
    replaceWith: "Maple Wood Planks",
    onFail: (data) => {
      api.setBlock(data.x, data.y, data.z, "Maple Wood Planks");
    },
  },

  Beacon: {
    qte: precisionBar(0.25, 0.08, "Beacon"),
    ...BASIC_LOOT,
    replaceWith: "Chiseled Block of Quartz",
    onFail: (data) => {
      api.setBlock(data.x, data.y, data.z, "Chiseled Block of Quartz");
    },
  },

  "_Inactive Radar Back": {
    qte: precisionBar(0.25, 0.08, "_Inactive Radar Back"),
    ...BASIC_LOOT,
    replaceWith: "Iron Ore",
    onFail: (data) => {
      api.setBlock(data.x, data.y, data.z, "Iron Ore");
    },
  },

  Sponge: {
    qte: {
      type: "gravityBar",
      params: {
        progressStartValue: 35,
        catchZoneSize: 0.15,
        moverSpeed: 1,
        moverErraticness: 0.8,
        gravity: 2,
        riseSpeed: 1.5,
        progressGainPerSecond: 12,
        progressDrainPerSecond: 5,
        canFail: true,
        description: [{ str: "Hold to open!" }],
        icon: "Sponge",
      },
    },
    lootTables: ["medical", "materials", "basic"],
    lootCount: () => Math.floor(Math.random() * 6) + 2,
    replaceWith: "Water",
    onFail: (data) => {
      api.setBlock(data.x, data.y, data.z, "Water");
    },
  },

  "Brown Mushroom": {
    qte: {
      type: "progressBar",
      params: {
        progressStartValue: 55,
        progressDecreasePerTick: 0.9,
        progressPerClick: 10,
        canFail: true,
        description: [{ str: "Click to loot", style: { color: "#d4cfa5", fontSize: "60px" } }],
        clickIcon: "Brown Mushroom",
        scale: 3,
      },
    },
    onSuccess: (data) => {
      const drops = Math.floor(Math.random() * 3);
      for (let i = 0; i <= drops; i++) {
        api.createItemDrop(
          data.x + 0.5,
          data.y + 1,
          data.z + 0.5,
          "Brown Mushroom",
          1,
          true,
          { customDisplayName: "Backshroom", customDescription: "A weird but good mushroom" },
          DROP_LIFETIME_MS,
          data.playerId,
        );
      }
      api.setBlock(data.x, data.y, data.z, "Air");
    },
  },

  "Empty Spawner Block": {
    qte: {
      type: "progressBar",
      params: {
        progressStartValue: 0,
        progressDecreasePerTick: 0.14,
        progressPerClick: 3,
        canFail: false,
        description: [{ str: "Click to repare the generator", style: { color: "lightgray", fontSize: "55px" } }],
        clickIcon: "Empty Spawner Block",
        scale: 3,
      },
    },
    onSuccess: (data) => {
      session.generatorRepaired = true;
      api.sendMessage(data.playerId, "Generator repared!", { color: "lightgray" });
      api.sendMessage(data.playerId, "Elevator's password is: " + session.password, {
        color: "lightgray",
      });
    },
  },

  "Red Concrete": {
    qte: {
      type: "progressBar",
      params: {
        progressStartValue: 1,
        progressDecreasePerTick: 0.004,
        progressPerClick: 100 / 5,
        canFail: true,
        description: [{ str: "Click to close the door", style: { color: "white", fontSize: "55px" } }],
        clickIcon: "Empty Spawner Block",
        scale: 3,
      },
    },
    onSuccess: (data) => {
      api.setBlock(data.x, data.y, data.z, "Lime Concrete");
      api.setBlockRect([data.x - 2, data.y - 1, data.z], [data.x - 3, data.y + 2, data.z], "Block of Iron");
    },
  },

  "Lime Concrete": {
    qte: {
      type: "progressBar",
      params: {
        progressStartValue: 1,
        progressDecreasePerTick: 0.004,
        progressPerClick: 100 / 7,
        canFail: true,
        description: [{ str: "Click to open the door", style: { color: "white", fontSize: "55px" } }],
        clickIcon: "Empty Spawner Block",
        scale: 3,
      },
    },
    onSuccess: (data) => {
      api.setBlock(data.x, data.y, data.z, "Red Concrete");
      api.setBlockRect([data.x - 2, data.y - 1, data.z], [data.x - 3, data.y + 1, data.z], "Air");
      api.setBlockRect(
        [data.x - 2, data.y + 2, data.z],
        [data.x - 3, data.y + 2, data.z],
        "Gray Concrete Slab|meta|rot1|top",
      );
    },
  },
};

/* ------------------------------------------------------------------ *
 * Effets d'objet
 * ------------------------------------------------------------------ */

/**
 * Applique l'effet d'un objet consommé.
 *
 * @param {string} playerId joueur
 * @param {string} itemName nom affiché dans les messages
 * @param {object} effect champs : `hunger`, `mental`, `mentalFull`, `medkit`, `message`
 */
export function applyItemEffect(playerId, itemName, effect) {
  if (!effect) return;
  const state = playerState(playerId);

  if (effect.hunger !== undefined) changeHunger(playerId, effect.hunger, itemName);

  if (effect.mental !== undefined || effect.mentalFull !== undefined) {
    state.mental = restoreMental(state.mental, effect);
    state.lowMental = false;
    if (state.mental >= 70) state.mentalStage = 0;
  }

  if (effect.medkit) startHealing(playerId);

  if (effect.message) message(playerId, effect.message, "white", 4, itemName, 100);
}

/** Le joueur clique en tenant un objet : l'objet est consommé et son effet appliqué. */
export function clickWithItem(playerId) {
  const held = api.getHeldItem(playerId);
  if (!held || held.name === "") return;
  const config = ITEM_EFFECTS[held.name];
  const attributes = held.customAttributes || {};
  const effect = attributes.effect || (config && config.effect);
  if (!effect) return;
  api.removeItemName(playerId, held.name, 1);
  applyItemEffect(playerId, held.name, effect);
}

/* ------------------------------------------------------------------ *
 * Butin
 * ------------------------------------------------------------------ */

/** Fait tomber `count` objets tirés de `tables` autour du bloc. */
export function spawnLootFromTables(data, tables, count) {
  const drops = rollLoot(LOOT_TABLES, tables, count);
  for (let i = 0; i < drops.length; i++) {
    const loot = drops[i].item;
    api.createItemDrop(
      data.x + 0.5,
      data.y + 1,
      data.z + 0.5,
      loot[0],
      1,
      true,
      {
        customDisplayName: loot[1],
        customDescription: loot[2],
        customAttributes: loot[3],
      },
      DROP_LIFETIME_MS,
      data.playerId,
    );
  }
}

/** Comportement par défaut d'un bloc réussi : butin, puis remplacement du bloc. */
function defaultBlockSuccess(data, config) {
  if (config.lootTables) {
    spawnLootFromTables(data, config.lootTables, config.lootCount ? config.lootCount() : 1);
  }
  if (config.replaceWith) api.setBlock(data.x, data.y, data.z, config.replaceWith);
}

/* ------------------------------------------------------------------ *
 * QTE
 * ------------------------------------------------------------------ */

/** Callback Bloxd : la QTE d'un joueur est terminée. */
export function onPlayerFinishQTE(playerId, qteId, result) {
  const data = activeQTEs[qteId];
  if (!data) return;

  const config = LOOT_BLOCKS[data.block];
  if (!config) {
    delete activeQTEs[qteId];
    return;
  }

  try {
    if (result) {
      if (typeof config.onSuccess === "function") config.onSuccess(data);
      else defaultBlockSuccess(data, config);
      api.playSound(playerId, "pickUp", 1, 0.9);
    } else {
      if (typeof config.onFail === "function") config.onFail(data);
      api.playSound(playerId, "bassattack", 1, 1);
    }
  } catch (error) {
    reportError("fin de QTE", error);
  } finally {
    delete activeQTEs[qteId];
  }
}

/* ------------------------------------------------------------------ *
 * Clics
 * ------------------------------------------------------------------ */

/**
 * Niveau 3 : cinq blocs « Hyper Compressed Messy Stone » puis un bloc gravé
 * ouvrent la suite. Le compteur est celui du niveau (remis à zéro en arrivant).
 */
function handleClickLevel3(playerId, x, y, z, block) {
  if (block === "Hyper Compressed Messy Stone") {
    session.counter += 1;
    api.setBlock(x, y, z, "Engraved Diorite");
    api.broadcastMessage("Counter: " + session.counter);
  }

  if (block === "Engraved Stone" && session.counter >= 5) {
    api.setBlockRect([x - 1, y + 1, z - 2], [x - 2, y - 1, z - 2], "Air");
    session.counter = 0;
    afterTicks(() => {
      startLevel(nextLevel(session.level));
    }, 80);
  }
}

/**
 * Sortie de niveau : une échelle (Maple Ladder) sur le bon bloc (Potato Block).
 * Une échelle sur un autre bloc explique la marche à suivre.
 */
function handleExitLadder(playerId, block, held) {
  if (block === "Potato Block") {
    afterTicks(() => {
      startLevel(nextLevel(session.level));
    }, 20);
    return true;
  }
  if (held.name === "Maple Ladder") {
    api.sendMessage(playerId, [
      { str: "You have to find the ", style: { color: "gray" } },
      { str: "exit", style: { color: "lime" } },
      { str: " to use the Exit Ladder\nand click on the ", style: { color: "gray" } },
      { str: "good block (Potato Block)", style: { color: "gold" } },
      { str: ".", style: { color: "gray" } },
    ]);
    return true;
  }
  return false;
}

/**
 * Traite un clic sur un bloc.
 * @returns {boolean} vrai si le clic a été consommé (QTE lancée, niveau quitté…)
 */
export function clickOnBlock(playerId, block, x, y, z) {
  handleClickLevel3(playerId, x, y, z, block);

  const held = api.getHeldItem(playerId);
  if (held && held.name === "Maple Ladder") {
    if (handleExitLadder(playerId, block, held)) return true;
  }

  if (block === "Block of Moonstone") {
    api.setBlock(x, y, z, "Iron Chest|meta|rot4");
    api.setCanChangeBlock(playerId, x, y, z);
    let data = api.getBlockData(x, y, z);
    if (!data) data = { persisted: { shared: {}, chestStr: "[]" } };
    if (!data.persisted) data.persisted = {};
    if (!data.persisted.shared) data.persisted.shared = {};
    data.persisted.shared.ownerDbId = "";
    data.persisted.shared.passkeyLastUpdated = Date.now();
    data.persisted.passkey = String(session.password);
    api.setBlockData(x, y, z, data);
  }

  if (api.hasActiveQTE(playerId)) return false;

  const config = LOOT_BLOCKS[block];
  if (!config || !config.qte) return false;

  const parameters = Object.assign({}, config.qte.params || {});
  const qteId = api.addQTE(playerId, { type: config.qte.type, parameters: parameters });
  if (!qteId) return false;

  activeQTEs[qteId] = { playerId: playerId, block: block, x: x, y: y, z: z };
  return true;
}

/**
 * Clic sur une entité : le vendeur rachète l'objet tenu.
 * @returns {boolean} vrai si l'entité a traité le clic
 */
function clickOnEntity(playerId, targetId) {
  if (!targetId) return false;
  if (api.getEntityName(targetId) === "The Seller") {
    boughtShopHeld(playerId);
    return true;
  }
  return false;
}

/** Callback Bloxd : clic (ou alt-clic) d'un joueur. */
export function onPlayerClick(playerId, isAlt, x, y, z, block, targetId) {
  /* Un clic sur le vendeur s'arrête là : dans le code d'origine, le même clic
   * achetait l'objet tenu puis le consommait aussitôt (`clickWithItem`). */
  if (clickOnEntity(playerId, targetId)) return;
  if (!anyFlag(playerId)) return;
  const used = clickOnBlock(playerId, block, x, y, z);
  if (used) return;
  if (api.hasActiveQTE(playerId)) return;
  clickWithItem(playerId);
}

/**
 * Callback Bloxd : le joueur essaie d'ouvrir un coffre.
 *
 * Un coffre de fer est la sortie du niveau : il se ferme et le niveau suivant
 * se lance. Ce callback ne figurait pas dans la liste d'événements du Code
 * Loader : avec un World Code autonome, il est enfin appelé.
 */
export function onPlayerAttemptOpenChest(playerId, x, y, z, isMoon, isIron) {
  if (!isIron) return;
  api.closeChestForPlayer(playerId);
  afterTicks(() => {
    startLevel(nextLevel(session.level));
  }, 80);
}

/** Callback Bloxd : objet chargé (les armes à munitions rendent l'objet). */
export function onPlayerFinishChargingItem(playerId, used, itemName) {
  if (!used) return;
  api.giveItem(playerId, itemName);
}

/** Une QTE de ce joueur est-elle en cours ? (diagnostic) */
export function hasActiveQTE(playerId) {
  for (const key in activeQTEs) {
    if (activeQTEs[key].playerId === playerId) return true;
  }
  return false;
}
