/* Contraintes du World Code collé dans Bloxd.
 *
 * Le bundle est le seul fichier que le moteur exécute : il n'a ni module, ni
 * `await`, ni minuterie native, et il tient dans la limite de caractères de
 * Bloxd. Ces vérifications sont volontairement séparées des tests de jeu :
 * elles portent sur le fichier, pas sur son comportement.
 */

import test from "node:test";
import assert from "node:assert/strict";

import { readBundle } from "./support/harness.js";

const LIMIT = 512_000;

/** Callbacks que le moteur doit pouvoir appeler (voir `tools/build-world-code.mjs`). */
const CALLBACKS = [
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
];

test("le bundle tient dans la limite Bloxd", () => {
  const code = readBundle();
  assert.ok(code.length > 0);
  assert.ok(
    code.length <= LIMIT,
    "le World Code fait " + code.length + " caractères, au-delà de " + LIMIT,
  );
});

test("le bundle est autonome : ni import, ni export, ni await", () => {
  const code = readBundle();
  assert.equal(/^\s*(?:import|export)\b/m.test(code), false, "aucun import/export");
  assert.equal(/\bawait\b/.test(code), false, "aucun await");
});

test("le bundle ne dépend ni du Code Loader ni de eval", () => {
  const code = readBundle();
  /* Le code d'origine appelait `eval()` pour « réinitialiser les unités
   * d'interruption » du Code Loader, et utilisait son objet global `S`. */
  assert.equal(/\beval\s*\(/.test(code), false, "aucun eval");
  assert.equal(/\bSTOPPED\b/.test(code), false, "aucun interrupteur du Code Loader");
});

test("chaque callback attendu est affecté dans le bundle", () => {
  const code = readBundle();
  for (const callback of CALLBACKS) {
    const assignment = new RegExp("(?:^|[;,\\s{}])" + callback + "\\s*=");
    assert.ok(assignment.test(code), "callback absent du bundle : " + callback);
  }
});

test("les appels d'API indispensables sont présents", () => {
  const code = readBundle();
  for (const call of [
    "setClientOptions",
    "sendFlyingMiddleMessage",
    "progressBarUpdate",
    "copyChunk",
    "getBlock",
    "setBlock",
    "addQTE",
    "createItemDrop",
    "attemptSpawnMob",
    "playSound",
  ]) {
    assert.ok(code.includes(call), "api." + call + " n'est appelé nulle part");
  }
});

test("les fonctions des blocs de code sont à plat, pas dans un objet", () => {
  const code = readBundle();
  /* Bloxd n'expose à un bloc de code que les fonctions affectées à un nom
   * global (`nom = () => {}`) : un objet n'y est pas joignable. */
  for (const name of ["startTutorial", "endTutorial", "startLevel", "resetGame", "message"]) {
    const flat = new RegExp("(?:^|[;,\\s{}])" + name + "\\s*=\\s*\\(?[^)]*\\)?\\s*=>");
    assert.ok(flat.test(code), "fonction globale absente ou encapsulée : " + name);
  }
  assert.equal(/globalThis\.Backrooms\s*=/.test(code), false, "plus d'objet global");
});

test("aucun emoji dans le bundle", () => {
  const code = readBundle();
  const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]/u;
  assert.equal(emoji.test(code), false);
});

test("le bundle ne contient pas de minuterie native", () => {
  const code = readBundle();
  assert.equal(/\bsetInterval\s*\(/.test(code), false, "pas de setInterval");
});
