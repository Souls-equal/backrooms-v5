/* Accueil d'un joueur : la coroutine d'introduction.
 *
 * À la connexion, le joueur est accueilli en plusieurs étapes : position,
 * limites de joueurs, options client, recettes d'artisanat, réglages des PNJ,
 * apparence (tête et torse remplacés par des blocs), effets caméra, statistiques
 * d'objets, message d'accueil, verrouillage des slots, puis démarrage du lobby.
 *
 * Tout est séquencé par des attentes en ticks (`sleep`) : c'est une coroutine
 * de l'ordonnanceur, pas une suite d'appels dans `tick`. Une étape qui lève
 * n'empêche pas les suivantes : chaque étape est protégée par l'appelant
 * (`events.js`), et une coroutine fautive est abandonnée par l'ordonnanceur.
 */

import { LOBBY, SHOP } from "../config.js";
import { CRAFTING_RECIPES } from "../data/recipes.js";
import { ITEM_STATS } from "../data/items.js";
import { runCoroutine, sleep } from "../utils/scheduler.js";
import { setEntitySettingsForEveryone, setMobDefaults } from "../utils/entities.js";
import { enableCameraEffects } from "./camera.js";
import { lockInventorySlots } from "./inventory.js";
import { setInventoryEnabled } from "./state.js";
import { equipArmor } from "./loadout.js";
import { startLobbySystem } from "./lobby.js";

/** Message d'accueil affiché au milieu de l'écran (durée en millisecondes). */
const WELCOME_DURATION_MS = 50 * 80;

/** Applique les statistiques d'inventaire, un objet toutes les sept ticks. */
export function* setItemsStats(playerId) {
  for (const itemId in ITEM_STATS) {
    yield sleep(7);
    const stats = ITEM_STATS[itemId];
    for (const stat in stats) {
      api.setItemStat(playerId, itemId, stat, stats[stat]);
    }
  }
}

/**
 * Coroutine d'introduction d'un joueur.
 *
 * `api.setMaxPlayers` et les appels de mesh sont refaits à chaque connexion :
 * ce sont des réglages par joueur côté API, et refaire la séquence est sans
 * effet de bord.
 */
export function* introduction(playerId) {
  yield sleep(4);
  api.setPosition(playerId, [0, 0, 0]);
  yield sleep(1);
  api.setMaxPlayers(LOBBY.minPlayers, LOBBY.maxPlayers);
  yield sleep(1);

  /* L'introduction coupe l'inventaire : plus aucune écriture de slot n'est
   * acceptée jusqu'à la fin de la séquence. */
  setInventoryEnabled(playerId, false);
  api.setClientOptions(playerId, {
    useInventory: false,
    showProgressBar: false,
    maxAuraLevel: 0,
    RightInfoText: "",
    music: "Slow-Motion-Bensound",
    cameraTint: [0, 0, 0, 1],
    lightingOverride: true,
    skyLightColourOverride: "#ffffff",
    jumpAmount: 0,
    walkingSpeed: 3.5,
    runningSpeed: 3.5,
    middleTextUpper: "",
    middleTextLower: "",
    skyBox: "space_red",
    cantChangeError: "",
    hideCoordinates: true,
    usePlayAgainButton: true,
    secsToRespawn: 0,
    showKillfeed: false,
    crosshairText: "",
    showChatBubbles: true,
    useRespawnButton: false,
  });

  yield sleep(2);
  api.removeItemCraftingRecipes(playerId, null);
  yield sleep(1);

  for (let i = 0; i < CRAFTING_RECIPES.length; i++) {
    const recipe = CRAFTING_RECIPES[i];
    yield sleep(1);
    api.editItemCraftingRecipes(playerId, recipe.name, [
      { requires: recipe.requires, produces: 1, onCraftedAura: 0, isStarterRecipe: true },
    ]);
  }

  yield sleep(1);
  setMobDefaults("NPC", {
    chaseRadius: 9999,
    territoryRadius: 9999,
    hostilityRadius: 9999,
    stoppingRadius: 0.45,
    attackDamage: 999,
  });
  yield sleep(1);

  setEntitySettingsForEveryone(
    playerId,
    { nameTagInfo: { content: [], subtitle: [] }, overlayColour: "#FFFF00" },
    true,
  );
  yield sleep(1);

  api.updateEntityNodeMeshAttachment(
    playerId,
    "HeadMesh",
    "BloxdBlock",
    { blockName: "Black Concrete", size: 1.8, meshOffset: [0, 2, 0] },
    [0, 0.9, 0.05],
    [0, 0, 0],
  );
  yield sleep(1);

  api.updateEntityNodeMeshAttachment(
    playerId,
    "TorsoNode",
    "BloxdBlock",
    { blockName: "Yellow Concrete Slab", size: 0.75, meshOffset: [0, 0, 0] },
    [0, 1, -0.1],
    [Math.PI / 2, 0, 0],
  );
  yield sleep(1);

  api.scalePlayerMeshNodes(playerId, { HeadMesh: [0.25, 0.25, 0.25] });
  yield sleep(1);

  enableCameraEffects(playerId);
  yield sleep(1);

  runCoroutine(setItemsStats(playerId));
  yield sleep(20);

  api.sendFlyingMiddleMessage(
    playerId,
    [
      { str: "\n\n\nWelcome to the ", style: { color: "#8e8744", fontSize: "35px" } },
      { str: "Backrooms", style: { color: "#d4cfa5", fontSize: "35px" } },
      { str: "...", style: { color: "#8e8744", fontSize: "35px" } },
    ],
    0,
    WELCOME_DURATION_MS,
  );

  yield sleep(80);

  api.setClientOptions(playerId, {
    cameraTint: [0, 0, 0, 0],
    middleTextUpper: "",
    middleTextLower: [{ str: "You can start now.", style: { color: "#989764" } }],
    useInventory: true,
  });
  /* L'inventaire est revenu : c'est maintenant que l'armure peut être posée. */
  setInventoryEnabled(playerId, true);
  equipArmor(playerId);
  yield sleep(1);

  lockInventorySlots(playerId, SHOP.lockedSlots);
  yield sleep(2);

  startLobbySystem();
}
