/* Test de bout en bout du bundle réel.
 *
 * `world-code/worldCode.js` est chargé dans un contexte `vm` avec la fausse API
 * du banc d'essai : c'est exactement le fichier qui sera collé dans Bloxd,
 * exécuté par une vraie boucle de ticks. Ces tests couvrent l'accueil d'un
 * joueur, le lobby, le lancement d'une partie, la génération et le retour au
 * lobby.
 *
 * Limite assumée : la physique et le rendu ne sont pas simulés. Ce qui est
 * vérifié ici est la logique du jeu et les appels d'API, pas ce que le moteur
 * affiche.
 */

import test from "node:test";
import assert from "node:assert/strict";

import { createWorld } from "./support/harness.js";
import { CHUNK_SIZE, GENERATION, LOBBY, MOBS, SHOP, ZONES } from "../src/config.js";
import { LEVEL_SPAWN } from "../src/data/levels.js";
import { LOCKED_LABEL } from "../src/game/inventory.js";
import { CAMERA } from "../src/core/camera.js";

/** Ticks nécessaires pour traverser l'introduction d'un joueur. */
const INTRO_TICKS = 160;

/** Ajoute un joueur et le laisse traverser l'introduction. */
function join(world, playerId, name, position) {
  world.addPlayer(playerId, name, position);
  world.callbacks.onPlayerJoin(playerId);
  world.tick(INTRO_TICKS);
}

/** Deux joueurs dans le lobby, prêts à marcher sur les pads. */
function lobbyWorld() {
  const world = createWorld();
  join(world, "p1", "Alice", [0, 16, 0]);
  join(world, "p2", "Bob", [0, 16, 0]);
  return world;
}

/** Place un joueur sur un pad et laisse la boucle du lobby le voir. */
function standOn(world, playerId, mode) {
  const zone = mode === "hardcore" ? ZONES.startHardcore : ZONES.startNormal;
  world.movePlayer(playerId, zone.min.slice());
  world.tick(LOBBY.loopTicks * 2);
}

/** Fait avancer le monde jusqu'au lancement effectif de la partie (et un peu au-delà). */
function playCountdown(world) {
  world.tick(LOBBY.countdownSeconds * LOBBY.countdownTicks + LOBBY.startDelayTicks + 80);
}

/* ------------------------------------------------------------------ *
 * Chargement
 * ------------------------------------------------------------------ */

test("le bundle se charge et définit tous les callbacks attendus", () => {
  const world = createWorld();
  for (const name of [
    "tick",
    "onPlayerJoin",
    "onPlayerLeave",
    "onPlayerClick",
    "onPlayerJump",
    "onPlayerFinishQTE",
    "onPlayerFinishChargingItem",
    "onPlayerMoveInvenItem",
    "onPlayerDropItem",
    "onPlayerPickedUpItem",
    "onPlayerAttemptOpenChest",
    "onMobKilledPlayer",
    "onRespawnRequest",
    "playerCommand",
  ]) {
    assert.equal(typeof world.callbacks[name], "function", "callback absent : " + name);
  }
  world.tick();
  assert.match(
    world.state.broadcasts.map((entry) => entry.text).join("\n"),
    /World Code loaded/,
    "le chargement est annoncé une fois",
  );
});

/* ------------------------------------------------------------------ *
 * Accueil
 * ------------------------------------------------------------------ */

test("un joueur qui arrive est accueilli, équipé et verrouillé", () => {
  const world = createWorld();
  world.addPlayer("p1", "Alice", [0, 16, 0]);
  world.callbacks.onPlayerJoin("p1");
  world.tick(INTRO_TICKS);

  assert.equal(world.state.maxPlayers.join(","), LOBBY.minPlayers + "," + LOBBY.maxPlayers);
  assert.match(world.textFor("p1"), /Welcome to the Backrooms/);

  /* Recettes : un effacement puis les trois recettes du jeu. */
  const removals = world.state.craftingRecipes.filter((entry) => entry.removed);
  assert.equal(removals.length, 1, "les recettes par défaut sont effacées");
  const added = world.state.craftingRecipes.filter((entry) => !entry.removed);
  assert.equal(added.length, 3, "les trois recettes du jeu sont posées");
  assert.deepEqual(added.map((entry) => entry.name).sort(), ["Iron Hoe", "Maple Ladder", "Medkit"]);

  /* Statistiques d'objets : au moins les douze objets décrits. */
  assert.ok(world.state.itemStats.length >= 12, "les statistiques d'objets sont appliquées");

  /* Inventaire verrouillé : les 36 derniers slots. */
  const locked = world.inventoryOf("p1").filter(
    (slot) => slot.customDisplayName === LOCKED_LABEL,
  );
  assert.equal(locked.length, SHOP.lockedSlots);
  const lockedIndexes = locked.map((slot) => slot.index).sort((a, b) => a - b);
  assert.equal(lockedIndexes[0], SHOP.totalSlots - SHOP.lockedSlots);

  /* Lobby : le joueur voit « Waiting... ». */
  assert.match(JSON.stringify(world.option("p1", "middleTextLower")), /Waiting/);
});

test("le PNJ du lobby est configuré une fois et caché", () => {
  const world = createWorld();
  join(world, "p1", "Alice", [0, 16, 0]);
  const defaults = world.state.mobDefaults.filter((entry) => entry.mobType === "NPC");
  assert.ok(defaults.some((entry) => entry.setting === "attackDamage" && entry.value === 999));
  assert.ok(
    world.state.playerSettings.some(
      (entry) => entry.entityId === "p1" && entry.setting === "nameTagInfo",
    ),
    "l'étiquette du joueur est masquée",
  );
});

/* ------------------------------------------------------------------ *
 * Lobby et compte à rebours
 * ------------------------------------------------------------------ */

test("le compte à rebours ne démarre que si tout le monde est prêt sur le même pad", () => {
  const world = lobbyWorld();
  world.movePlayer("p1", ZONES.startNormal.min.slice());
  world.movePlayer("p2", [0, 16, 0]);
  world.tick(LOBBY.loopTicks * 2);
  assert.match(JSON.stringify(world.option("p1", "middleTextLower")), /Waiting/);

  standOn(world, "p1", "normal");
  standOn(world, "p2", "normal");
  assert.match(JSON.stringify(world.option("p1", "middleTextLower")), /sec/);
  assert.match(JSON.stringify(world.option("p1", "middleTextUpper")), /NORMAL/);
  world.tick(LOBBY.countdownTicks);
  assert.ok(
    world.state.sounds.some((sound) => sound.name === "pickUp"),
    "le compte à rebours fait entendre un tick",
  );
});

test("des modes différents bloquent le lancement et s'expliquent", () => {
  const world = lobbyWorld();
  standOn(world, "p1", "normal");
  standOn(world, "p2", "hardcore");
  assert.match(JSON.stringify(world.option("p1", "middleTextLower")), /same mode/);
  world.tick(LOBBY.countdownSeconds * LOBBY.countdownTicks);
  assert.deepEqual(
    world.api.getPosition("p1"),
    ZONES.startNormal.min,
    "personne n'est parti en partie",
  );
});

test("quitter le pad annule le compte à rebours", () => {
  const world = lobbyWorld();
  standOn(world, "p1", "normal");
  standOn(world, "p2", "normal");
  world.tick(LOBBY.countdownTicks * 2);
  assert.match(JSON.stringify(world.option("p1", "middleTextLower")), /sec/);

  world.movePlayer("p2", [0, 16, 0]);
  world.tick(LOBBY.loopTicks * 2);
  assert.match(JSON.stringify(world.option("p1", "middleTextLower")), /Waiting/);
});

test("le compte à rebours lance la partie, jusqu'au niveau 1", () => {
  const world = lobbyWorld();
  standOn(world, "p1", "normal");
  standOn(world, "p2", "normal");
  playCountdown(world);

  assert.equal(world.state.maxPlayers.join(","), "1,1", "le monde se ferme pendant la partie");
  assert.deepEqual(world.api.getPosition("p1"), LEVEL_SPAWN[1]);
  assert.deepEqual(world.api.getPosition("p2"), LEVEL_SPAWN[1]);
  assert.match(world.textFor("p1"), /Level 1/);

  const flashlight = world.inventoryOf("p1").find((slot) => slot.name === "Flashlight");
  assert.ok(flashlight, "le joueur reçoit la vraie lampe torche du jeu");
  assert.equal(
    world.inventoryOf("p1").some((slot) => slot.name === "Torch"),
    false,
    "plus de torche renommée",
  );

  /* Statistiques actives : la faim descend et la barre suit. */
  world.tick(45);
  const bars = world.state.progressBars.filter((entry) => entry.playerId === "p1");
  assert.ok(bars.length > 0, "la barre de faim est mise à jour");
  assert.ok(bars[bars.length - 1].progress < 1, "la faim a commencé à descendre");
});

/* ------------------------------------------------------------------ *
 * Génération
 * ------------------------------------------------------------------ */

test("la génération copie des chunks en parallèle, sans jamais dépasser la marge", () => {
  const world = lobbyWorld();
  standOn(world, "p1", "normal");
  standOn(world, "p2", "normal");
  playCountdown(world);
  world.tick(400);

  const copies = world.state.copies;
  assert.ok(copies.length > 10, "des chunks ont été copiés : " + copies.length);

  /* La couche de destination est celle du niveau 1 (-10 × 32). */
  for (const copy of copies) {
    assert.equal(copy.to[1], -10 * CHUNK_SIZE, "toutes les copies vont dans la couche du niveau");
    assert.equal(copy.from.length, 3);
  }

  /* Le pipeline ne dépasse jamais `maxInFlight` copies dans le même tick. */
  const perTick = new Map();
  for (const copy of copies) perTick.set(copy.tick, (perTick.get(copy.tick) || 0) + 1);
  const busiest = Math.max(...perTick.values());
  assert.ok(
    busiest <= GENERATION.maxInFlight,
    "au plus " + GENERATION.maxInFlight + " copies par tick, vu " + busiest,
  );
  assert.ok(busiest > 1, "les copies avancent bien en parallèle (vu " + busiest + ")");

  /* Aucun chunk destination n'est copié deux fois. */
  const destinations = copies.map((copy) => copy.to.join(","));
  assert.equal(new Set(destinations).size, destinations.length, "un chunk n'est copié qu'une fois");

  /* Chaque chunk copié est marqué : le marqueur est un bedrock au coin. */
  const markers = Array.from(world.state.blocks.entries())
    .filter(([, block]) => block === "Bedrock")
    .map(([position]) => position);
  /* Les copies encore en vol au dernier tick seront marquées juste après : la
   * marge est donc d'un `maxInFlight`. */
  assert.ok(
    destinations.length - markers.length <= GENERATION.maxInFlight,
    "une copie, un marqueur (" +
      markers.length +
      " marqueurs pour " +
      destinations.length +
      " copies)",
  );
});

test("la génération n'écrit aucun bloc en dehors du marqueur", () => {
  const world = lobbyWorld();
  standOn(world, "p1", "normal");
  standOn(world, "p2", "normal");
  playCountdown(world);
  world.tick(300);

  const written = Array.from(world.state.blocks.entries());
  assert.ok(written.length > 0);
  for (const [position, block] of written) {
    assert.equal(block, "Bedrock", "seul le marqueur est écrit : " + position + " = " + block);
    const [x, y, z] = position.split(",").map(Number);
    /* `Math.abs` : un multiple négatif de 32 donne `-0`, que `assert.equal`
     * distingue de `0`. */
    assert.equal(Math.abs(x % CHUNK_SIZE), 0, "le marqueur est au coin du chunk (x)");
    assert.equal(Math.abs(z % CHUNK_SIZE), 0, "le marqueur est au coin du chunk (z)");
    assert.equal(y, -10 * CHUNK_SIZE);
  }
});

test("un chunk déjà marqué n'est pas recopié après un redémarrage", () => {
  const world = lobbyWorld();
  standOn(world, "p1", "normal");
  standOn(world, "p2", "normal");
  playCountdown(world);
  world.tick(200);
  const before = world.state.copies.length;

  /* Recharger le niveau relit les marqueurs : rien n'est recopié. */
  world.callbacks.playerCommand("p1", "/br reload");
  world.tick(200);
  assert.ok(world.state.copies.length >= before, "la file repart");
  const destinations = world.state.copies.map((copy) => copy.to.join(","));
  assert.equal(new Set(destinations).size, destinations.length, "toujours aucune copie en double");
});

test("les monstres n'apparaissent qu'en partie, et suivent les traces", () => {
  const world = lobbyWorld();
  standOn(world, "p1", "normal");
  standOn(world, "p2", "normal");
  playCountdown(world);
  assert.equal(world.state.mobs.size, 0, "aucun monstre au démarrage du niveau");

  /* Trois échantillons espacés de la boucle de spawn, puis un spawn. */
  for (let i = 0; i < 4; i++) {
    world.tick(MOBS.loopTicks);
    world.movePlayer("p1", [5 + i, -303, 5]);
    world.movePlayer("p2", [5, -303, 5 + i]);
  }
  assert.ok(
    world.state.mobs.size > 0,
    "un monstre est apparu après " + MOBS.samplesBeforeSpawn + " échantillons",
  );
  const monster = Array.from(world.state.mobs.values())[0];
  assert.equal(monster.type, "Draugr Huntress");
});

test("le niveau est copié avant la fin du fondu d'arrivée", () => {
  const world = lobbyWorld();
  standOn(world, "p1", "normal");
  standOn(world, "p2", "normal");
  playCountdown(world);

  /* Le fondu noir d'arrivée dure 60 ticks : à ce moment, la grille doit être là. */
  world.tick(60);
  const cells = (2 * GENERATION.chunkRadius + 1) * (2 * GENERATION.chunkRadius + 1);
  const destinations = new Set(world.state.copies.map((copy) => copy.to.join(",")));
  assert.ok(
    destinations.size >= cells,
    "grille complète après 60 ticks : " + destinations.size + "/" + cells,
  );
});

test("les rayons de traque des monstres sont posés au premier niveau", () => {
  const world = lobbyWorld();
  standOn(world, "p1", "normal");
  standOn(world, "p2", "normal");
  playCountdown(world);
  world.tick(10);

  const settings = world.state.mobDefaults.filter((entry) => entry.mobType === MOBS.baseType);
  const names = settings.map((entry) => entry.setting).sort();
  assert.deepEqual(names, ["chaseRadius", "hostilityRadius", "stoppingRadius", "territoryRadius"]);
  for (const entry of settings) {
    assert.equal(entry.value, MOBS.settings[entry.setting]);
  }
  /* Les dégâts restent ceux du moteur : le code ne fixe pas `attackDamage`. */
  assert.equal(
    settings.some((entry) => entry.setting === "attackDamage"),
    false,
  );
});

test("les monstres sortent sous deux formes", () => {
  /* Hasard fixé : au-dessus du seuil, silhouette noire ; en dessous, smiler. */
  const black = lobbyWorld();
  black.setRandom(0.9);
  standOn(black, "p1", "normal");
  standOn(black, "p2", "normal");
  playCountdown(black);
  for (let i = 0; i < 4; i++) {
    black.tick(MOBS.loopTicks);
    black.movePlayer("p1", [5 + i, -303, 5]);
    black.movePlayer("p2", [5, -303, 5 + i]);
  }
  const blackMob = Array.from(black.state.mobs.keys())[0];
  const blackNodes = black.state.meshes.get(blackMob).attachments.map((entry) => entry.node);
  assert.ok(blackNodes.includes("TorsoNode"), "la silhouette noire habille le corps");
  assert.equal(new Set(blackNodes).size, 6, "six nœuds habillés, même avec les reprises");

  const smiler = lobbyWorld();
  smiler.setRandom(0.1);
  standOn(smiler, "p1", "normal");
  standOn(smiler, "p2", "normal");
  playCountdown(smiler);
  for (let i = 0; i < 4; i++) {
    smiler.tick(MOBS.loopTicks);
    smiler.movePlayer("p1", [5 + i, -303, 5]);
    smiler.movePlayer("p2", [5, -303, 5 + i]);
  }
  const smilerMob = Array.from(smiler.state.mobs.keys())[0];
  const smilerAttachments = smiler.state.meshes.get(smilerMob).attachments;
  const smilerNodes = [...new Set(smilerAttachments.map((entry) => entry.node))];
  assert.equal(smilerNodes.length, 6, "corps complet, tête comprise");
  assert.equal(
    smilerAttachments[0].node,
    "HeadMesh",
    "la tête est le premier nœud habillé",
  );
  assert.equal(
    smilerAttachments[0].meshOptions.texture,
    "yellow_concrete",
    "texture de bloc existante : `patterned_glass_yellow` n'existe pas dans le jeu",
  );
  assert.equal(
    smilerAttachments[1].meshOptions.texture,
    "black_concrete",
    "le corps garde la silhouette noire",
  );
});

test("au plafond de monstres, le plus ancien s'efface (pas toute la carte)", () => {
  const world = lobbyWorld();
  standOn(world, "p1", "normal");
  standOn(world, "p2", "normal");
  playCountdown(world);

  /* On laisse la population monter jusqu'au plafond. */
  for (let i = 0; i < 30; i++) {
    world.tick(MOBS.loopTicks);
    world.movePlayer("p1", [5 + (i % 5), -303, 5]);
    world.movePlayer("p2", [5, -303, 5 + (i % 5)]);
  }
  const mobs = Array.from(world.state.mobs.keys());
  assert.ok(mobs.length <= MOBS.maxAlive, "le plafond tient : " + mobs.length);
  assert.ok(mobs.length >= MOBS.maxAlive - 3, "la carte est peuplée : " + mobs.length);

  /* Aucune disparition en masse : le plus ancien seulement. */
  const oldest = mobs[0];
  world.tick(MOBS.loopTicks * 3);
  assert.equal(world.state.mobs.has(oldest), false, "le plus ancien a laissé la place");
  assert.ok(world.state.mobs.size > 1, "les autres monstres sont toujours là");
});

/* ------------------------------------------------------------------ *
 * Retour au lobby
 * ------------------------------------------------------------------ */

test("tous les joueurs morts ramènent au lobby", () => {
  const world = lobbyWorld();
  standOn(world, "p1", "normal");
  standOn(world, "p2", "normal");
  playCountdown(world);
  world.tick(20);

  world.callbacks.onRespawnRequest("p1");
  world.tick(10);
  assert.notDeepEqual(world.api.getPosition("p1"), LOBBY.spawn, "un seul mort ne suffit pas");

  world.callbacks.onRespawnRequest("p2");
  world.tick(80);

  assert.deepEqual(world.api.getPosition("p1"), LOBBY.spawn);
  assert.deepEqual(world.api.getPosition("p2"), LOBBY.spawn);
  assert.match(
    world.state.broadcasts.map((entry) => entry.text).join("\n"),
    /Game reset/,
    "le retour au lobby est annoncé",
  );
});

test("le lobby repart après un retour au lobby", () => {
  const world = lobbyWorld();
  standOn(world, "p1", "normal");
  standOn(world, "p2", "normal");
  playCountdown(world);
  world.tick(20);

  world.callbacks.onRespawnRequest("p1");
  world.callbacks.onRespawnRequest("p2");
  world.tick(120);

  /* Les pads fonctionnent encore : c'est la régression corrigée (le code
   * d'origine ne relançait jamais la boucle du lobby). */
  standOn(world, "p1", "hardcore");
  standOn(world, "p2", "hardcore");
  assert.match(JSON.stringify(world.option("p1", "middleTextUpper")), /HARDCORE/);
  assert.match(JSON.stringify(world.option("p1", "middleTextLower")), /sec/);

  playCountdown(world);
  assert.deepEqual(world.api.getPosition("p1"), LEVEL_SPAWN[1], "une deuxième partie démarre");
});

test("départ d'un joueur : aucun reste, aucune erreur", () => {
  const world = lobbyWorld();
  world.callbacks.onPlayerLeave("p1");
  world.tick(30);
  world.callbacks.onPlayerJoin("p1");
  world.tick(INTRO_TICKS);

  const logs = world.state.messages.filter((entry) => entry.kind === "log");
  assert.deepEqual(logs, [], "aucune erreur journalisée : " + JSON.stringify(logs));
  assert.equal(world.state.online.length, 2);
});
