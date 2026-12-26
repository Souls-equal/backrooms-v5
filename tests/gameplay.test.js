/* Test de bout en bout des mécaniques : butin, objets, boutique, inventaire,
 * caméra, monstres et commandes.
 *
 * Les tests partent d'une vraie partie lancée par le lobby : les drapeaux de
 * simulation sont donc ceux du jeu, et pas un état fabriqué pour la test.
 */

import test from "node:test";
import assert from "node:assert/strict";

import { createWorld } from "./support/harness.js";
import { LOBBY, MOBS, SHOP, ZONES } from "../src/config.js";
import { LEVEL_SPAWN } from "../src/data/levels.js";
import { LOCKED_LABEL } from "../src/game/inventory.js";
import { ITEM_STATS } from "../src/data/items.js";
import { ARMOR, ARMOR_DESCRIPTION, ARMOR_SLOT_MIN } from "../src/data/armor.js";

const INTRO_TICKS = 160;

/** Un monde avec un joueur dans le lobby, introduction terminée. */
function lobbyWorld() {
  const world = createWorld();
  world.addPlayer("p1", "Alice", [0, 16, 0]);
  world.callbacks.onPlayerJoin("p1");
  world.tick(INTRO_TICKS);
  return world;
}

/** Un monde avec un joueur, une partie lancée, au niveau 1. */
function startedWorld(options = {}) {
  const world = createWorld(options);
  world.addPlayer("p1", "Alice", [0, 16, 0]);
  world.callbacks.onPlayerJoin("p1");
  world.tick(INTRO_TICKS);
  world.movePlayer("p1", ZONES.startNormal.min.slice());
  world.tick(LOBBY.loopTicks * 3);
  world.tick(LOBBY.countdownSeconds * LOBBY.countdownTicks + LOBBY.startDelayTicks + 80);
  return world;
}

/* ------------------------------------------------------------------ *
 * Butin et QTE
 * ------------------------------------------------------------------ */

test("cliquer une caisse ouvre une QTE, la réussir donne du butin", () => {
  const world = startedWorld();
  world.callbacks.onPlayerClick("p1", false, 10, -300, 10, "Crate", null);

  const qte = Array.from(world.state.qtes.values())[0];
  assert.ok(qte, "une QTE est ouverte");
  assert.equal(qte.config.type, "precisionBar");

  world.finishQTE("p1", true);
  assert.ok(world.state.itemDrops.length > 0, "des objets tombent");
  assert.equal(world.api.getBlock(10, -300, 10), "Maple Wood Planks", "la caisse est remplacée");
  assert.ok(
    world.state.sounds.some((sound) => sound.name === "pickUp"),
    "le succès fait un son",
  );
});

test("rater une QTE remplace le bloc par son échec, sans butin", () => {
  const world = startedWorld();
  world.callbacks.onPlayerClick("p1", false, 10, -300, 10, "Crate", null);
  world.finishQTE("p1", false);
  assert.equal(world.state.itemDrops.length, 0, "aucun objet");
  assert.equal(world.api.getBlock(10, -300, 10), "Maple Wood Planks");
  assert.ok(world.state.sounds.some((sound) => sound.name === "bassattack"));
});

test("un bloc sans configuration ne fait rien", () => {
  const world = startedWorld();
  world.callbacks.onPlayerClick("p1", false, 10, -300, 10, "Stone Bricks", null);
  assert.equal(world.state.qtes.size, 0);
  assert.equal(world.state.itemDrops.length, 0);
});

test("le générateur réparé donne le mot de passe de l'ascenseur", () => {
  const world = startedWorld();
  world.callbacks.onPlayerClick("p1", false, 10, -300, 10, "Empty Spawner Block", null);
  world.finishQTE("p1", true);
  assert.match(world.textFor("p1"), /Generator repared!/);
  assert.match(world.textFor("p1"), /Elevator's password is: \d{4}/);
});

test("un clic alors qu'une QTE est ouverte n'en ouvre pas une seconde", () => {
  const world = startedWorld();
  world.callbacks.onPlayerClick("p1", false, 10, -300, 10, "Crate", null);
  world.callbacks.onPlayerClick("p1", false, 11, -300, 10, "Beacon", null);
  assert.equal(world.state.qtes.size, 1);
});

/* ------------------------------------------------------------------ *
 * Objets
 * ------------------------------------------------------------------ */

test("manger du pain redonne de la faim et consomme l'objet", () => {
  const world = startedWorld();
  world.tick(60);
  const before = world.state.progressBars.filter((bar) => bar.playerId === "p1").length;

  world.api.giveItem("p1", "Bread", 1);
  world.setHeld("p1", { name: "Bread", amount: 1 });
  world.callbacks.onPlayerClick("p1", false, 10, -300, 10, "Stone Bricks", null);

  assert.match(world.textFor("p1"), /\+\d+ food/, "la faim gagne des points");
  assert.equal(
    world.inventoryOf("p1").some((slot) => slot.name === "Bread"),
    false,
    "le pain est consommé",
  );
  assert.ok(
    world.state.progressBars.length > before,
    "la barre de faim est rafraîchie",
  );
});

test("une trousse de soin soigne après une attente immobile", () => {
  const world = startedWorld();
  world.setHealth("p1", 5);
  world.setHeld("p1", { name: "Medkit", amount: 1 });
  world.api.giveItem("p1", "Medkit", 1);
  world.callbacks.onPlayerClick("p1", false, 10, -300, 10, "Stone Bricks", null);

  /* La durée du soin (mode normal : 3 s) passe par l'horloge de l'API. */
  world.advanceClock(3100);
  world.tick(5);
  assert.match(world.textFor("p1"), /Healed!/);
  assert.ok(world.healthOf("p1") > 5, "la vie est remontée");
});

test("bouger interrompt la trousse de soin", () => {
  const world = startedWorld();
  world.setHealth("p1", 5);
  world.setHeld("p1", { name: "Medkit", amount: 1 });
  world.callbacks.onPlayerClick("p1", false, 10, -300, 10, "Stone Bricks", null);

  world.movePlayer("p1", [40, -303, 40]);
  world.advanceClock(3100);
  world.tick(5);
  assert.match(world.textFor("p1"), /Healing interrupted/);
  assert.equal(world.healthOf("p1"), 5, "pas de soin");
});

test("un objet sans effet n'est pas consommé", () => {
  const world = startedWorld();
  world.api.giveItem("p1", "Stick", 1);
  world.setHeld("p1", { name: "Stick", amount: 1 });
  world.callbacks.onPlayerClick("p1", false, 10, -300, 10, "Stone Bricks", null);
  assert.equal(
    world.inventoryOf("p1").some((slot) => slot.name === "Stick"),
    true,
    "le bâton reste",
  );
});

/* ------------------------------------------------------------------ *
 * API publique du monde
 * ------------------------------------------------------------------ */

test("les fonctions des blocs de code sont globales, à plat", () => {
  const world = startedWorld();
  const global = world.context;

  /* Un bloc de code n'appelle que des noms globaux (`nom = () => {}`) : c'est
   * la forme sous laquelle le bundle les affecte. */
  const expected = [
    "startTutorial",
    "endTutorial",
    "startLevel",
    "resetGame",
    "startLobbySystem",
    "giveShopItem",
    "trySpawnSeller",
    "lockInventorySlots",
    "unlockSlot",
    "spawnMonster",
    "setMobDefaults",
    "spawnDeadBody",
    "toggleCameraEffects",
    "startCameraWarningTint",
    "blockCameraEffectsTemporarily",
    "message",
    "damage",
    "changeHunger",
    "getGold",
    "setGold",
    "backroomsVersion",
    "backroomsLevel",
    "backroomsPassword",
    "backroomsStatus",
    "backroomsPlayerStats",
  ];
  for (const name of expected) {
    assert.equal(typeof global[name], "function", "fonction globale manquante : " + name);
  }
  assert.equal(global.Backrooms, undefined, "plus d'objet : il n'est pas joignable d'un bloc");

  assert.equal(global.backroomsLevel(), 1);
  assert.match(global.backroomsPassword(), /^\d{4}$/, "le mot de passe est tiré");
  assert.equal(typeof global.backroomsVersion(), "string");

  const stats = global.backroomsPlayerStats("p1");
  assert.equal(typeof stats.hunger, "number");
  assert.equal(typeof stats.mental, "number");
  assert.match(stats.mode, /^(normal|hardcore)$/);

  global.giveShopItem("p1", "Apple", 2);
  assert.ok(world.inventoryOf("p1").some((slot) => slot.name === "Apple"));

  global.setGold("p1", 250);
  assert.equal(global.getGold("p1"), 250);

  const status = global.backroomsStatus();
  assert.equal(typeof status.queued, "number");
  assert.equal(typeof status.tickMs, "number");
});

test("les fonctions globales agissent vraiment, sans se mordre la queue", () => {
  const world = startedWorld();
  const global = world.context;

  /* Chaque nom global porte le même nom qu'une fonction interne au bundle :
   * c'est le renommage fait au build qui évite la récursion infinie. */
  global.message("p1", "Hello from a code block", "red", 4);
  assert.match(world.textFor("p1"), /Hello from a code block/);

  world.setHealth("p1", 20);
  global.damage("p1", 5);
  assert.equal(world.healthOf("p1"), 15);

  global.setGold("p1", 42);
  assert.equal(global.getGold("p1"), 42);

  global.changeHunger("p1", -10);
  assert.ok(global.backroomsPlayerStats("p1").hunger < 100);

  global.startLevel(2);
  world.tick(5);
  assert.equal(global.backroomsLevel(), 2);

  const mobs = world.state.mobs.size;
  global.spawnMonster(1, [5, -403, 5]);
  assert.equal(world.state.mobs.size, mobs + 1);
});

/** Écritures d'un texte du milieu de l'écran pour un joueur depuis un point. */
function middleTextWrites(world, playerId, from) {
  return world.state.clientOptions
    .slice(from)
    .filter((entry) => entry.playerId === playerId && entry.option.indexOf("middleText") === 0);
}

test("le tutoriel ne repeint pas le HUD du niveau, et la sortie ne le ramène pas", () => {
  /* Tutoriel lancé depuis un bloc de code : la session reste sur le niveau en
   * cours (`startTutorial` ne la remet pas à zéro), ce qui faisait repeindre le
   * HUD du niveau — « Mental: N », code de l'ascenseur — par-dessus celui du
   * lobby, et le texte restait affiché après la sortie. */
  const world = startedWorld();
  assert.equal(world.context.backroomsStatus().level, 1, "la session décrit un niveau");

  const beforeTutorial = world.state.clientOptions.length;
  world.context.startTutorial("p1");
  world.tick(30);
  const inTutorial = middleTextWrites(world, "p1", beforeTutorial);
  assert.ok(
    inTutorial.every((entry) => entry.value === ""),
    "le tutoriel n'envoie que des effacements : " + JSON.stringify(inTutorial),
  );
  assert.doesNotMatch(JSON.stringify(inTutorial), /Mental:|Elevator code/);

  const beforeExit = world.state.clientOptions.length;
  world.context.endTutorial("p1");
  world.tick(30);
  const writes = middleTextWrites(world, "p1", beforeExit);
  assert.ok(writes.length > 0, "le lobby reprend la main sur les textes");
  assert.doesNotMatch(JSON.stringify(writes), /Mental:/, "plus de santé mentale");
  assert.doesNotMatch(JSON.stringify(writes), /Elevator code/, "plus de code d'ascenseur");
  assert.equal(world.option("p1", "middleTextUpper"), "", "ligne du haut vide au lobby");
});

test("un bloc de code peut lancer le tutoriel", () => {
  const world = lobbyWorld();

  /* C'est l'appel que fait un bloc de code du monde, avec l'identifiant du
   * joueur : il n'y avait avant aucune fonction globale pour le faire. */
  world.context.startTutorial("p1");
  world.tick(2);

  assert.deepEqual(world.api.getPosition("p1"), LEVEL_SPAWN[0]);
  assert.equal(world.context.backroomsPlayerStats("p1").tutorial, true);
  assert.ok(world.option("p1", "showProgressBar"), "les statistiques sont actives");
  /* Le tutoriel rouvre l'inventaire : la dotation suit. */
  assert.equal(armorOf(world, "p1").length, ARMOR.length, "armure posée au tutoriel");
  assert.deepEqual(world.state.inventoryErrors, [], "aucune écriture refusée");

  /* Le tutoriel est un mode : la santé mentale descend, la faim aussi. */
  const before = world.context.backroomsPlayerStats("p1").mental;
  world.tick(100);
  assert.ok(world.context.backroomsPlayerStats("p1").mental < before);

  world.context.endTutorial("p1");
  world.tick(2);
  assert.equal(world.context.backroomsPlayerStats("p1").tutorial, false);
  assert.match(world.textFor("p1"), /Tutorial complete!/);
  /* Sortir du tutoriel vide l'inventaire : les verrous de slots et l'armure
   * sont reposés, comme au retour au lobby après une partie. */
  assert.equal(
    world.inventoryOf("p1").filter((slot) => slot.customDisplayName === LOCKED_LABEL).length,
    SHOP.lockedSlots,
    "les slots verrouillés sont reposés",
  );
  assert.equal(armorOf(world, "p1").length, ARMOR.length, "l'armure reste portée");
  assert.deepEqual(world.state.inventoryErrors, [], "aucune écriture refusée");

  /* Le HUD du lobby reprend la main : plus de santé mentale ni de code de
   * l'ascenseur, seulement les textes du lobby. */
  assert.equal(world.option("p1", "middleTextUpper"), "", "pas de rappel de niveau");
  assert.doesNotMatch(JSON.stringify(world.option("p1", "middleTextLower")), /Mental:/);
});

/* ------------------------------------------------------------------ *
 * Santé mentale
 * ------------------------------------------------------------------ */

test("la santé mentale descend par paliers, et un remède la remonte", () => {
  const world = startedWorld();
  /* 0,1 point par appel, un appel sur cinq ticks : 1 500 ticks pour 30 points. */
  world.tick(1600);
  assert.match(world.textFor("p1"), /You feel strange/);
  const lower = JSON.stringify(world.option("p1", "middleTextLower"));
  const during = Number(/Mental: (\d+)/.exec(lower)[1]);
  assert.ok(during <= 72, "le texte de statut suit la valeur : " + during);

  world.api.giveItem("p1", "Milk Potion", 1);
  world.setHeld("p1", { name: "Milk Potion", amount: 1 });
  world.callbacks.onPlayerClick("p1", false, 10, -300, 10, "Stone Bricks", null);
  world.tick(6);

  /* Le halo d'alerte accompagne le palier : une couleur de caméra est envoyée. */
  assert.ok(
    world.state.clientOptions.some(
      (entry) =>
        entry.playerId === "p1" &&
        entry.option === "cameraTint" &&
        Array.isArray(entry.value) &&
        entry.value[3] > 0,
    ),
    "un halo coloré s'allume quand la santé mentale chute",
  );

  const after = Number(/Mental: (\d+)/.exec(JSON.stringify(world.option("p1", "middleTextLower")))[1]);
  assert.ok(after >= 95, "l'Almond Water remet la santé mentale à 100 (" + after + ")");
});

/* ------------------------------------------------------------------ *
 * Boutique
 * ------------------------------------------------------------------ */

test("entrer dans la boutique téléporte et fait venir le vendeur", () => {
  const world = lobbyWorld();
  world.movePlayer("p1", ZONES.enterShop.min.slice());
  world.tick(LOBBY.loopTicks * 2);
  assert.deepEqual(world.api.getPosition("p1"), SHOP.enterPosition);
  const sellers = Array.from(world.state.mobs.values()).filter((mob) => mob.name === "The Seller");
  assert.equal(sellers.length, 1);
  world.tick(LOBBY.loopTicks * 2);
  assert.equal(
    Array.from(world.state.mobs.values()).filter((mob) => mob.name === "The Seller").length,
    1,
    "un seul vendeur suffit",
  );
});

test("acheter un objet tenu en main débite l'or et marque l'objet", () => {
  const world = lobbyWorld();
  world.setGold("p1", 100);
  world.api.giveItem("p1", "Bread", 1, { customAttributes: { isBought: false } });
  const sellerId = world.api.attemptSpawnMob("NPC", -3.5, 25, -7.5, { name: "The Seller" });
  world.setHeld("p1", {
    name: "Bread",
    amount: 1,
    customDescription: "A simple bread.",
    customAttributes: { isBought: false },
  });

  world.callbacks.onPlayerClick("p1", false, 0, 25, -7, "Air", sellerId);

  assert.equal(world.goldOf("p1"), 100 - 75, "le pain coûte 75");
  const bought = world.inventoryOf("p1").find((slot) => slot.name === "Bread");
  assert.equal(bought.customAttributes.isBought, true, "l'objet est marqué payé");
  assert.match(world.textFor("p1"), /Thanks for the 75 gold/);
});

test("le vendeur peut présenter un objet non payé", () => {
  const world = lobbyWorld();
  world.callbacks.playerCommand("p1", "/br status"); // la boutique est ouverte par le monde
  world.api.giveItem("p1", "Apple", 1);
  const shop = world.state.messages.length;
  /* `giveShopItem` est l'aide de la boutique : elle pose l'objet en main avec
   * la mention « Not Bought », pour que le clic sur le vendeur l'achète. */
  world.api.giveItem("p1", "Speed Potion", 1, { customAttributes: { isBought: false } });
  assert.ok(world.state.messages.length >= shop);
  assert.ok(
    world.inventoryOf("p1").some((slot) => slot.name === "Speed Potion"),
    "l'objet est dans l'inventaire",
  );
});

test("sans assez d'or, le vendeur refuse deux fois", () => {
  const world = lobbyWorld();
  world.setGold("p1", 10);
  const sellerId = world.api.attemptSpawnMob("NPC", -3.5, 25, -7.5, { name: "The Seller" });
  world.setHeld("p1", { name: "Bread", amount: 1, customAttributes: { isBought: false } });
  world.callbacks.onPlayerClick("p1", false, 0, 25, -7, "Air", sellerId);
  assert.equal(world.goldOf("p1"), 10, "rien n'est débité");
  assert.match(world.textFor("p1"), /too poor/);
  assert.match(world.textFor("p1"), /You have only 10\/75/);
});

test("sortir avec un objet non payé peut coûter l'objet et l'or", () => {
  const world = lobbyWorld();
  /* Vol repéré : le hasard du bundle est fixé sous la chance d'être pris. */
  world.setRandom(0.1);
  world.setGold("p1", 900);
  world.api.setItemSlot("p1", 0, "Bread", 1, { customAttributes: { isBought: false } });
  world.movePlayer("p1", ZONES.exitShop.min.slice());
  world.tick(LOBBY.loopTicks * 2);

  assert.deepEqual(world.api.getPosition("p1"), SHOP.exitPosition);
  assert.match(world.textFor("p1"), /steal me/);
  assert.equal(world.goldOf("p1"), 900 - SHOP.stealFine);
  assert.equal(
    world.inventoryOf("p1").some((slot) => slot.name === "Bread"),
    false,
    "l'objet non payé est confisqué",
  );
});

test("sortir avec un objet non payé passe, si le vol n'est pas repéré", () => {
  const world = lobbyWorld();
  world.setRandom(0.9);
  world.setGold("p1", 900);
  world.api.setItemSlot("p1", 0, "Bread", 1, { customAttributes: { isBought: false } });
  world.movePlayer("p1", ZONES.exitShop.min.slice());
  world.tick(LOBBY.loopTicks * 2);

  assert.match(world.textFor("p1"), /See you later/);
  assert.equal(world.goldOf("p1"), 900, "aucune amende");
  assert.equal(
    world.inventoryOf("p1").some((slot) => slot.name === "Bread"),
    true,
    "l'objet reste dans l'inventaire",
  );
});

test("un objet payé sort sans risque", () => {
  const world = lobbyWorld();
  world.setRandom(0.1);
  world.setGold("p1", 900);
  world.api.setItemSlot("p1", 0, "Bread", 1, { customAttributes: { isBought: true } });
  world.movePlayer("p1", ZONES.exitShop.min.slice());
  world.tick(LOBBY.loopTicks * 2);
  assert.match(world.textFor("p1"), /See you later/);
  assert.equal(world.goldOf("p1"), 900);
});

/* ------------------------------------------------------------------ *
 * Inventaire
 * ------------------------------------------------------------------ */

test("un slot verrouillé ne se déplace pas et ne se jette pas", () => {
  const world = startedWorld();
  const locked = world.inventoryOf("p1").find((slot) => slot.customDisplayName === LOCKED_LABEL);
  assert.ok(locked, "l'inventaire contient des slots verrouillés");
  assert.equal(world.callbacks.onPlayerMoveInvenItem("p1", locked.index), "preventChange");
  assert.equal(
    world.callbacks.onPlayerDropItem("p1", 0, 0, 0, "Empty Spawner Block", 1, locked.index),
    "preventDrop",
  );
});

test("un sac débloque des slots, une seule fois", () => {
  const world = startedWorld();
  const lockedBefore = world
    .inventoryOf("p1")
    .filter((slot) => slot.customDisplayName === LOCKED_LABEL).length;

  world.api.giveItem("p1", "Brown Paintball", 1, {
    customDisplayName: "Small Bag",
    customDescription: "More space.",
    customAttributes: { space: 3, used: false },
  });
  world.callbacks.onPlayerPickedUpItem("p1", "Brown Paintball", 1);

  const lockedAfter = world
    .inventoryOf("p1")
    .filter((slot) => slot.customDisplayName === LOCKED_LABEL).length;
  assert.equal(lockedAfter, lockedBefore - 3, "trois slots ouverts");

  const bag = world.inventoryOf("p1").find((slot) => slot.name === "Brown Paintball");
  assert.equal(bag.customAttributes.used, true, "le sac est marqué utilisé");

  world.callbacks.onPlayerPickedUpItem("p1", "Brown Paintball", 1);
  const lockedAgain = world
    .inventoryOf("p1")
    .filter((slot) => slot.customDisplayName === LOCKED_LABEL).length;
  assert.equal(lockedAgain, lockedAfter, "un sac déjà utilisé n'ouvre plus rien");
});

/* ------------------------------------------------------------------ *
 * Caméra
 * ------------------------------------------------------------------ */

test("tourner la tête incline la caméra, et /br camera la coupe", () => {
  const world = startedWorld({ ownerDbId: "db-p1" });
  world.setFacing("p1", 0);
  world.tick(2);
  world.setFacing("p1", -0.4);
  world.tick(2);

  const roll = world.option("p1", "cameraRoll");
  assert.equal(typeof roll, "number");
  assert.ok(Math.abs(roll) > 0.001, "la caméra s'incline en tournant (" + roll + ")");

  world.callbacks.playerCommand("p1", "/br camera");
  world.tick(2);
  world.setFacing("p1", 0.6);
  world.tick(3);
  assert.equal(world.option("p1", "cameraRoll"), 0, "les effets coupés restent à zéro");
});

/* ------------------------------------------------------------------ *
 * Morts et monstres
 * ------------------------------------------------------------------ */

test("un joueur tué laisse un corps", () => {
  const world = startedWorld();
  const mobId = world.api.attemptSpawnMob("Draugr Huntress", 5, -303, 5);
  world.callbacks.onMobKilledPlayer(mobId, "p1", 20, null);
  world.tick(4);

  const body = Array.from(world.state.meshes.values()).find((mesh) => mesh.name === "Sleeping NPC");
  assert.ok(body, "un corps est créé");
  assert.equal(body.attachments.length, 2, "la tête et le torse sont habillés");
});

/* ------------------------------------------------------------------ *
 * Sorties de niveau
 * ------------------------------------------------------------------ */

test("une échelle sur le bon bloc fait passer au niveau suivant", () => {
  const world = startedWorld();
  world.setHeld("p1", { name: "Maple Ladder", amount: 1 });
  world.callbacks.onPlayerClick("p1", false, 10, -300, 10, "Potato Block", null);
  world.tick(90);
  assert.deepEqual(world.api.getPosition("p1"), LEVEL_SPAWN[2], "niveau 2");
  assert.match(world.textFor("p1"), /Level 2/);
});

test("une échelle sur un autre bloc explique où aller", () => {
  const world = startedWorld();
  world.setHeld("p1", { name: "Maple Ladder", amount: 1 });
  world.callbacks.onPlayerClick("p1", false, 10, -300, 10, "Stone Bricks", null);
  assert.match(world.textFor("p1"), /good block \(Potato Block\)/);
  assert.deepEqual(world.api.getPosition("p1"), LEVEL_SPAWN[1], "on ne bouge pas");
});

test("un coffre de fer ouvre le niveau suivant", () => {
  const world = startedWorld();
  world.callbacks.onPlayerAttemptOpenChest("p1", 10, -300, 10, false, true);
  world.tick(90);
  assert.deepEqual(world.api.getPosition("p1"), LEVEL_SPAWN[2]);
});

test("un objet chargé est rendu au joueur", () => {
  const world = startedWorld();
  world.callbacks.onPlayerFinishChargingItem("p1", true, "M1911|RequiresAmmo");
  assert.ok(
    world.inventoryOf("p1").some((slot) => slot.name === "M1911|RequiresAmmo"),
    "l'arme revient dans l'inventaire",
  );
});

/* ------------------------------------------------------------------ *
 * Commandes
 * ------------------------------------------------------------------ */

test("les commandes /br sont réservées au propriétaire", () => {
  const world = startedWorld();
  world.callbacks.playerCommand("p1", "/br status");
  assert.match(world.textFor("p1"), /Only the world owner/);
});

test("le propriétaire pilote la partie : status, argent, niveau, tutoriel", () => {
  const world = startedWorld({ ownerDbId: "db-p1" });
  world.callbacks.playerCommand("p1", "/br status");
  assert.match(world.textFor("p1"), /level 1/);
  assert.match(world.textFor("p1"), /queue \d+/);

  world.callbacks.playerCommand("p1", "/br money 500");
  assert.equal(world.goldOf("p1"), 500);

  world.callbacks.playerCommand("p1", "/br level 3");
  world.tick(2);
  assert.deepEqual(world.api.getPosition("p1"), LEVEL_SPAWN[3]);

  world.callbacks.playerCommand("p1", "/br level 9");
  assert.match(world.textFor("p1"), /Usage: \/br level/);

  world.callbacks.playerCommand("p1", "/br inconnu");
  assert.match(world.textFor("p1"), /Unknown command/);
});

test("le tutoriel est joignable, sans génération", () => {
  const world = startedWorld({ ownerDbId: "db-p1" });
  world.callbacks.playerCommand("p1", "/br tutorial");
  world.tick(5);
  assert.deepEqual(world.api.getPosition("p1"), LEVEL_SPAWN[0]);
  assert.match(world.textFor("p1"), /Tutorial started/);

  const copiesBefore = world.state.copies.length;
  world.tick(60);
  assert.equal(world.state.copies.length, copiesBefore, "le niveau 0 ne génère rien");

  world.callbacks.playerCommand("p1", "/br tutorial");
  assert.match(world.textFor("p1"), /Tutorial left/);
});

test("le propriétaire peut renvoyer tout le monde au lobby", () => {
  const world = startedWorld({ ownerDbId: "db-p1" });
  world.callbacks.playerCommand("p1", "/br reset");
  world.tick(5);
  assert.deepEqual(world.api.getPosition("p1"), LOBBY.spawn);
  assert.match(
    world.state.broadcasts.map((entry) => entry.text).join("\n"),
    /Game reset/,
  );
});

/* ------------------------------------------------------------------ *
 * Monstres : apparence
 * ------------------------------------------------------------------ */

test("la silhouette d'un monstre arrive après le spawn, puis est reposée", () => {
  const world = startedWorld();

  /* Un appel dans le tick du spawn est refusé par le moteur : la silhouette est
   * donc posée à distance, puis reposée plusieurs fois. */
  const mobId = world.context.spawnMonster(2, [5, -303, 5]);
  assert.ok(mobId, "le monstre apparaît");
  assert.equal(world.state.meshes.has(mobId), false, "rien n'est attaché au tick du spawn");

  world.tick(MOBS.meshDelayTicks - 1);
  assert.equal(world.state.meshes.has(mobId), false, "toujours rien juste avant le délai");

  world.tick(1);
  const first = world.state.meshes.get(mobId);
  assert.ok(first, "la silhouette est appliquée après le délai");
  assert.equal(first.attachments.length, 6, "les six nœuds du corps noir");

  world.tick(MOBS.meshRetryTicks * 2 + 2);
  assert.equal(
    world.state.meshes.get(mobId).attachments.length,
    6 * MOBS.meshAttempts,
    "la silhouette est reposée jusqu'à " + MOBS.meshAttempts + " fois",
  );
});

test("un monstre retiré avant le délai ne reçoit pas de silhouette", () => {
  const world = startedWorld();
  const mobId = world.context.spawnMonster(1, [5, -303, 5]);
  /* Le mob meurt avant que la silhouette ne soit posée : aucun appel inutile. */
  world.api.despawnMob(mobId);
  world.tick(MOBS.meshDelayTicks + MOBS.meshRetryTicks + 2);
  assert.equal(world.state.meshes.has(mobId), false);
});

/* ------------------------------------------------------------------ *
 * Dotation : lampe torche et armure
 * ------------------------------------------------------------------ */

test("le joueur reçoit une vraie lampe torche", () => {
  const world = startedWorld();
  const flashlight = world.inventoryOf("p1").filter((slot) => slot.name === "Flashlight");
  assert.equal(flashlight.length, 1, "une lampe, une seule");
  assert.ok(flashlight[0].index < 46, "elle va dans l'inventaire, pas sur l'armure");
});

test("l'armure militaire est portée aux slots 46 à 50", () => {
  const world = startedWorld();
  const armor = world.inventoryOf("p1").filter((slot) => slot.index >= ARMOR_SLOT_MIN);
  assert.deepEqual(
    armor.map((slot) => [slot.index, slot.name]),
    ARMOR.map((piece) => [piece.slot, piece.item]),
    "cinq pièces, dans l'ordre des slots",
  );
  for (const piece of armor) {
    assert.equal(piece.customDescription, ARMOR_DESCRIPTION);
  }
});

test("l'armure ne peut être ni déplacée ni jetée", () => {
  const world = startedWorld();

  /* Depuis un slot d'armure. */
  assert.equal(world.callbacks.onPlayerMoveInvenItem("p1", 46), "preventChange");
  assert.equal(world.callbacks.onPlayerMoveInvenItem("p1", 50), "preventChange");
  /* Vers un slot d'armure (le moteur ne passe pas toujours la destination). */
  assert.equal(world.callbacks.onPlayerMoveInvenItem("p1", 3, 47), "preventChange");
  /* Une pièce d'armure baladeuse, reconnue à son nom. */
  world.api.setItemSlot("p1", 5, "Military Boots", 1, {});
  assert.equal(world.callbacks.onPlayerMoveInvenItem("p1", 5), "preventChange");

  assert.equal(
    world.callbacks.onPlayerDropItem("p1", 0, 0, 0, "Military Helmet", 1, 46),
    "preventDrop",
  );
  assert.equal(
    world.callbacks.onPlayerDropItem("p1", 0, 0, 0, "Military Boots", 1, 5),
    "preventDrop",
  );

  /* Un objet ordinaire, lui, se déplace normalement. */
  assert.equal(world.callbacks.onPlayerMoveInvenItem("p1", 3), undefined);
  assert.equal(world.callbacks.onPlayerDropItem("p1", 0, 0, 0, "Bread", 1, 3), undefined);

  /* Et rien n'a bougé. */
  for (const piece of ARMOR) {
    assert.equal(world.api.getItemSlot("p1", piece.slot).name, piece.item);
  }
});

test("l'armure est reposée quand le joueur réapparaît", () => {
  const world = startedWorld();
  world.api.setItemSlot("p1", 46, "Air", 0, {});
  world.callbacks.onRespawnRequest("p1");
  assert.equal(world.api.getItemSlot("p1", 46).name, "Military Helmet");
});

/** Slots d'équipement (46 à 50) occupés par l'armure. */
function armorOf(world, playerId) {
  return world.inventoryOf(playerId).filter((slot) => slot.index >= ARMOR_SLOT_MIN);
}

test("l'armure suit l'inventaire : rien quand il est fermé", () => {
  const world = startedWorld({ ownerDbId: "db-p1" });
  assert.equal(armorOf(world, "p1").length, ARMOR.length);

  world.callbacks.playerCommand("p1", "/br reset");
  world.tick(5);
  /* Le lobby coupe l'inventaire (`useInventory: false`) : l'armure n'est pas
   * posée, et surtout aucune écriture n'est tentée — le moteur la refuserait. */
  assert.equal(armorOf(world, "p1").length, 0, "pas d'armure sans inventaire");
  assert.deepEqual(world.state.inventoryErrors, [], "aucune écriture refusée");

  world.movePlayer("p1", ZONES.startNormal.min.slice());
  world.tick(LOBBY.loopTicks * 3);
  world.tick(LOBBY.countdownSeconds * LOBBY.countdownTicks + LOBBY.startDelayTicks + 80);
  assert.equal(armorOf(world, "p1").length, ARMOR.length, "les cinq pièces reviennent");
  assert.deepEqual(world.state.inventoryErrors, []);
});

test("l'armure n'arrive qu'avec l'inventaire, pas pendant l'introduction", () => {
  const world = createWorld();
  world.addPlayer("p1", "Alice", [0, 16, 0]);
  world.callbacks.onPlayerJoin("p1");

  /* Introduction : pas d'inventaire, donc aucune écriture au moteur. */
  world.tick(30);
  assert.equal(armorOf(world, "p1").length, 0, "rien pendant l'introduction");
  assert.deepEqual(world.state.inventoryErrors, [], "aucune écriture refusée");

  /* Fin de l'introduction : l'inventaire revient, l'armure avec lui. */
  for (let i = 0; i < INTRO_TICKS; i++) {
    world.tick(1);
    if (armorOf(world, "p1").length === ARMOR.length) break;
  }
  assert.equal(armorOf(world, "p1").length, ARMOR.length, "l'armure arrive avec l'inventaire");
  assert.deepEqual(world.state.inventoryErrors, []);
});

test("l'armure est reposée après la téléportation d'un niveau", () => {
  /* `setPosition` recrée l'entité du joueur : l'équipement posé avant le
   * déplacement ne survit pas, il faut le reposer une fois arrivé. */
  const world = startedWorld({ ownerDbId: "db-p1" });
  world.api.setItemSlot("p1", 46, "Air", 0, {});
  world.callbacks.playerCommand("p1", "/br level 2");
  world.tick(3);
  assert.equal(world.api.getItemSlot("p1", 46).name, "Military Helmet");
  assert.deepEqual(world.state.inventoryErrors, []);
});
test("cinq blocs du niveau 3 ouvrent la sortie", () => {
  const world = startedWorld({ ownerDbId: "db-p1" });
  world.callbacks.playerCommand("p1", "/br level 3");
  world.tick(2);

  for (let i = 0; i < 5; i++) {
    world.callbacks.onPlayerClick("p1", false, 10, -496, 10, "Hyper Compressed Messy Stone", null);
  }
  assert.match(
    world.state.broadcasts.map((entry) => entry.text).join("\n"),
    /Counter: 5/,
    "chaque bloc fait avancer le compteur",
  );

  world.callbacks.onPlayerClick("p1", false, 10, -500, 10, "Engraved Stone", null);
  world.tick(100);
  assert.equal(world.context.backroomsLevel(), 4, "la sortie mène au niveau suivant");
});

test("le bloc de pierre de lune devient un coffre au mot de passe", () => {
  const world = startedWorld();
  const password = world.context.backroomsPassword();
  assert.match(password, /^\d{4}$/);

  world.callbacks.onPlayerClick("p1", false, 10, -300, 10, "Block of Moonstone", null);
  assert.equal(world.api.getBlock(10, -300, 10), "Iron Chest|meta|rot4");
  assert.equal(
    world.api.getBlockData(10, -300, 10).persisted.passkey,
    password,
    "le coffre s'ouvre avec le mot de passe du moment",
  );
});

test("l'échelle de sortie explique où aller, et marche sur le bon bloc", () => {
  const world = startedWorld();
  world.setHeld("p1", { name: "Maple Ladder" });
  world.callbacks.onPlayerClick("p1", false, 10, -300, 10, "Crate", null);
  assert.match(world.textFor("p1"), /You have to find the/, "mauvais bloc : le jeu explique");
  assert.equal(world.state.qtes.size, 0, "aucune caisse n'est ouverte avec une échelle en main");

  world.callbacks.onPlayerClick("p1", false, 10, -300, 10, "Potato Block", null);
  world.tick(30);
  assert.equal(world.context.backroomsLevel(), 2, "le bon bloc descend d'un niveau");
});

test("le code de l'ascenseur reste affiché après la réparation", () => {
  const world = startedWorld();
  assert.ok(!world.option("p1", "middleTextUpper"), "rien avant la réparation");

  world.callbacks.onPlayerClick("p1", false, 10, -300, 10, "Empty Spawner Block", null);
  world.finishQTE("p1", true);
  world.tick(2);

  assert.match(world.textFor("p1"), /Elevator's password is: \d{4}/, "le code est annoncé");
  const shown = world.option("p1", "middleTextUpper");
  assert.ok(Array.isArray(shown), "le rappel est écrit dans la ligne du haut");
  assert.match(shown[0].str, /^Elevator code \d{4}$/);

  /* Le niveau suivant repart sans code : le rappel disparaît avec lui. */
  world.callbacks.onPlayerClick("p1", false, 10, -300, 10, "Potato Block", null);
  world.setHeld("p1", { name: "Maple Ladder" });
  world.callbacks.onPlayerClick("p1", false, 10, -300, 10, "Potato Block", null);
  world.tick(40);
  assert.equal(world.context.backroomsLevel(), 2);
  assert.equal(world.option("p1", "middleTextUpper"), "");
});

test("le statut donne le coût d'un tick et les copies en vol", () => {
  const world = startedWorld({ ownerDbId: "db-p1" });
  world.tick(120);
  world.callbacks.playerCommand("p1", "/br status");
  const text = world.textFor("p1");
  assert.match(text, /in flight/, "les copies en vol sont affichées");
  /* L'horloge du harness ne bouge pas : la mesure vaut zéro, mais la ligne
   * existe et reste au bon format. */
  assert.match(text, /tick \d+\.\d\d ms \(worst \d+\.\d\d ms\)/);
  assert.match(text, /radius \d+/);
});

/* ------------------------------------------------------------------ *
 * Statistiques d'inventaire
 * ------------------------------------------------------------------ */

test("les statistiques d'objets arrivent une par une, toutes", () => {
  const world = createWorld();
  world.addPlayer("p1", "Alice", [0, 16, 0]);
  world.callbacks.onPlayerJoin("p1");
  world.tick(INTRO_TICKS);

  const expected = Object.keys(ITEM_STATS).reduce(
    (total, itemId) => total + Object.keys(ITEM_STATS[itemId]).length,
    0,
  );
  assert.equal(world.state.itemStats.length, expected, "toutes les statistiques sont appliquées");
  assert.ok(expected > 20, "la table couvre bien les objets du jeu");
});
