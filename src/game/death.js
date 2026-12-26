/* Corps des joueurs morts.
 *
 * Un joueur qui meurt laisse une silhouette allongée là où il est tombé : une
 * entité « mesh » (Person, pose `sleeping`) habillée de deux blocs. Les
 * réglages ne peuvent pas être appliqués dans le tick du spawn — l'entité
 * n'existe pour le moteur qu'au tick suivant — d'où l'attente de deux ticks.
 */

import { afterTicks } from "../utils/scheduler.js";
import { setEntitySettingsForEveryone } from "../utils/entities.js";
import { reportError } from "../utils/safe.js";

/** Décalage vertical pour poser le corps au sol. */
const BODY_OFFSET_Y = 1.49;

/** Applique l'apparence du corps (appelé deux ticks après la création). */
function dressBody(npcId) {
  setEntitySettingsForEveryone(
    npcId,
    { nameTagInfo: { content: [], subtitle: [] }, overlayColour: "#FFFF00" },
    true,
  );
  api.updateEntityNodeMeshAttachment(
    npcId,
    "HeadMesh",
    "BloxdBlock",
    { blockName: "Black Concrete", size: 0.65, meshOffset: [0, 0, 0] },
    [0, 0.26, -0.01],
    [0, 0, 0],
  );
  api.updateEntityNodeMeshAttachment(
    npcId,
    "TorsoNode",
    "BloxdBlock",
    { blockName: "Yellow Concrete Slab", size: 0.85, meshOffset: [0, 0, 0] },
    [0, 1, -0.1],
    [Math.PI / 2, 0, 0],
  );
}

/**
 * Fait apparaître un corps à `position`.
 * @returns {string|null} identifiant de l'entité créée
 */
export function spawnDeadBody(position) {
  if (!position) return null;
  const npcId = api.attemptCreateMeshEntity(
    "Person",
    { size: 1, pose: "sleeping", textures: { head: "zombie" } },
    "Sleeping NPC",
  );
  if (!npcId) return null;
  api.setPosition(npcId, position[0], position[1] - BODY_OFFSET_Y, position[2]);
  afterTicks(() => {
    try {
      dressBody(npcId);
    } catch (error) {
      reportError("corps", error);
    }
  }, 2);
  return npcId;
}

/** Callback Bloxd : un monstre vient de tuer un joueur. */
export function onMobKilledPlayer(attacker, victim) {
  const position = api.getPosition(victim);
  if (position) spawnDeadBody(position);
}
