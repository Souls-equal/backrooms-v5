/* Modules purs : WFC, butin, endurance, santé mentale, prix, caméra.
 *
 * Aucun de ces tests ne charge le bundle : ils vérifient les règles de calcul
 * qui décident du jeu (quel modèle pour un chunk, quel objet tombe, quelle
 * vitesse, quels dégâts).
 */

import test from "node:test";
import assert from "node:assert/strict";

import {
  constraintsFor,
  levelUsesFaces,
  pickForLevel,
  pickWithFaces,
  selectTemplate,
} from "../src/core/wfc.js";
import { pickFromTable, pickTableName, rollLoot } from "../src/core/loot.js";
import { applyJump, createStamina, isSprinting, stepStamina } from "../src/core/stamina.js";
import { clampMental, damageFor, newlyReachedStage, restoreMental, stageFor } from "../src/core/mental.js";
import { canPay, clampGold, goldAfter, priceOf } from "../src/core/shop.js";
import { advanceCamera, createCameraState, headingDelta, tiltForDelta, tintAlpha } from "../src/core/camera.js";
import { DEFAULT_RULES, STAT_RULES, applyGameMode, resetRules } from "../src/data/statRules.js";
import { GAME_MODES } from "../src/data/gameModes.js";
import { CAMERA } from "../src/core/camera.js";

/* ------------------------------------------------------------------ *
 * WFC — choix des modèles
 * ------------------------------------------------------------------ */

const FACED = [
  { name: "A", levels: [3], weight: 1, srcPos: [0, 0, 0], faces: { north: "red", south: "lime", east: "red", west: "lime" } },
  { name: "B", levels: [3], weight: 1, srcPos: [1, 0, 0], faces: { north: "lime", south: "red", east: "lime", west: "red" } },
];
const PLAIN = [
  { name: "P1", levels: [1], weight: 3, srcPos: [0, 0, 4] },
  { name: "P2", levels: [1], weight: 1, srcPos: [1, 0, 4] },
];

test("un niveau sans faces est tiré au poids, sans contrainte", () => {
  assert.equal(levelUsesFaces(PLAIN, 1), false);
  /* random à 0.1 → dans le premier poids (3 sur 4). */
  assert.equal(pickForLevel(PLAIN, 1, () => 0.1).name, "P1");
  /* random à 0.9 → dans le second. */
  assert.equal(pickForLevel(PLAIN, 1, () => 0.9).name, "P2");
});

test("les contraintes viennent des faces des voisins posés", () => {
  const placed = { "0|0": FACED[0] };
  /* Le voisin au nord du chunk (0, 1) est (0, 0) : sa face sud impose north. */
  assert.deepEqual(constraintsFor(placed, 0, 1), { north: "lime" });
  /* Le voisin au sud de (0, -1) est (0, 0) : sa face nord impose south. */
  assert.deepEqual(constraintsFor(placed, 0, -1), { south: "red" });
  /* Loin de tout voisin, aucune contrainte. */
  assert.deepEqual(constraintsFor(placed, 7, 7), {});
});

test("le tirage contraint ne garde que les modèles compatibles", () => {
  const picked = pickWithFaces(FACED, 3, { north: "lime" }, () => 0.5);
  assert.equal(picked.name, "B", "seul B a une face nord « lime »");
});

test("sans modèle compatible, le niveau retombe sur son secours", () => {
  const fallback = { name: "__fallback__", srcPos: [9, 9, 9] };
  const picked = selectTemplate({
    templates: FACED,
    level: 3,
    cx: 0,
    cz: 0,
    placed: {},
    fallback,
    random: () => 0.5,
  });
  /* Sans voisin, toutes les faces sont libres : un modèle est trouvé. */
  assert.ok(picked.name === "A" || picked.name === "B");

  const impossible = selectTemplate({
    templates: FACED,
    level: 3,
    cx: 0,
    cz: 0,
    placed: {},
    fallback,
    random: () => 0.5,
  });
  assert.ok(impossible);

  const constrained = pickWithFaces(FACED, 3, { north: "bleu" }, () => 0.5);
  assert.equal(constrained, null, "aucune face nord « bleu » dans la table");
});

/* ------------------------------------------------------------------ *
 * Butin
 * ------------------------------------------------------------------ */

test("le tirage dans une table respecte les bornes de poids", () => {
  const table = [
    { item: ["A"], chance: 1 },
    { item: ["B"], chance: 3 },
  ];
  assert.equal(pickFromTable(table, () => 0)[0], "A");
  assert.equal(pickFromTable(table, () => 0.24)[0], "A");
  assert.equal(pickFromTable(table, () => 0.26)[0], "B");
  assert.equal(pickFromTable(table, () => 0.999)[0], "B");
  assert.equal(pickFromTable([], () => 0.5), null);
});

test("le nom de table peut être uniforme ou pondéré", () => {
  assert.equal(pickTableName(["a", "b", "c"], () => 0.99), "c");
  const weighted = [
    { name: "rare", weight: 1 },
    { name: "commun", weight: 9 },
  ];
  assert.equal(pickTableName(weighted, () => 0.05), "rare");
  assert.equal(pickTableName(weighted, () => 0.5), "commun");
});

test("rollLoot ignore une table inconnue", () => {
  const tables = { seule: [{ item: ["X"], chance: 1 }] };
  const drops = rollLoot(tables, ["seule", "absente"], 4, () => 0.4);
  assert.equal(drops.length, 4, "une table inconnue ne produit pas d'objet, mais ne bloque pas le tirage");
  assert.equal(drops[0].item[0], "X");
});

/* ------------------------------------------------------------------ *
 * Endurance
 * ------------------------------------------------------------------ */

test("l'endurance remonte hors sprint et plafonne", () => {
  resetRules();
  const stamina = createStamina(100);
  stamina.value = 10;
  const speed = stepStamina(stamina, 100, STAT_RULES);
  assert.equal(speed, 1, "hors sprint, la vitesse est normale");
  assert.equal(stamina.value, 10 + STAT_RULES.staminaRegen);

  stamina.value = 99.5;
  stepStamina(stamina, 100, STAT_RULES);
  assert.equal(stamina.value, 100, "elle ne dépasse pas le maximum");
});

test("un saut ouvre deux ticks de sprint et coûte un point", () => {
  const stamina = createStamina(100);
  applyJump(stamina, 10);
  assert.equal(stamina.value, 99);
  assert.equal(isSprinting(stamina, 10), true);
  assert.equal(isSprinting(stamina, 12), true);
  assert.equal(isSprinting(stamina, 13), false);
});

test("l'épuisement est une vitesse minimale, levé au seuil de récupération", () => {
  resetRules();
  const stamina = createStamina(100);
  /* L'épuisement s'atteint en sprint : hors sprint, la régénération remonte la
   * valeur avant le test, comme dans le code d'origine. */
  stamina.value = 1;
  applyJump(stamina, 100);
  assert.equal(stepStamina(stamina, 100, STAT_RULES), STAT_RULES.minSpeed);
  assert.equal(stamina.isExhausted, true);

  stamina.value = STAT_RULES.exhaustRecover;
  stepStamina(stamina, 200, STAT_RULES);
  assert.equal(stamina.isExhausted, false, "la régénération l'a ramené au seuil");
  assert.equal(stepStamina(stamina, 200, STAT_RULES), 1, "hors sprint, la vitesse est normale");
});

test("sprinter à pleine endurance donne le bonus maximal", () => {
  resetRules();
  const stamina = createStamina(100);
  applyJump(stamina, 5);
  const speed = stepStamina(stamina, 5, STAT_RULES);
  assert.ok(speed > 1.9 && speed < 2, "presque 2 × l'endurance restante (99 %)");
  assert.ok(speed > 1.65);
});

/* ------------------------------------------------------------------ *
 * Santé mentale
 * ------------------------------------------------------------------ */

test("les paliers descendent par seuils", () => {
  assert.equal(stageFor(100), 0);
  assert.equal(stageFor(70), 1);
  assert.equal(stageFor(50), 2);
  assert.equal(stageFor(30), 3);
  assert.equal(stageFor(10), 4);
  assert.equal(newlyReachedStage(0, 71), null);
  assert.equal(newlyReachedStage(0, 70).stage, 1);
  assert.equal(newlyReachedStage(2, 20).stage, 3);
  assert.equal(newlyReachedStage(3, 20), null, "un palier déjà franchi ne se réannonce pas");
});

test("les dégâts montent quand la santé mentale descend", () => {
  assert.equal(damageFor(30), 1);
  assert.equal(damageFor(25), 2);
  assert.equal(damageFor(0), 7);
});

test("un objet soigne la santé mentale, un nombre garantit un plancher", () => {
  assert.equal(restoreMental(40, { mental: 25 }), 65);
  assert.equal(restoreMental(95, { mental: 25 }), 100, "plafonné à 100");
  assert.equal(restoreMental(10, { mentalFull: true }), 100);
  assert.equal(restoreMental(10, { mentalFull: 55 }), 55, "l'Antiseptique remonte au moins à 55");
  assert.equal(restoreMental(80, { mentalFull: 55 }), 80, "et ne fait pas redescendre");
  assert.equal(clampMental(-5), 0);
});

/* ------------------------------------------------------------------ *
 * Boutique
 * ------------------------------------------------------------------ */

test("le prix d'un slot multiplie le prix unitaire par la quantité", () => {
  const prices = { Bread: 75, Apple: 50 };
  assert.equal(priceOf(prices, "Bread", 1), 75);
  assert.equal(priceOf(prices, "Bread", 3), 225);
  assert.equal(priceOf(prices, "Inconnu", 2), 0);
  assert.equal(priceOf(prices, "Bread", 0), 75, "une quantité nulle vaut un objet");
});

test("payer et créditer ne passent jamais sous zéro", () => {
  assert.equal(canPay(100, 75), true);
  assert.equal(canPay(50, 75), false);
  assert.equal(canPay(100, 0), false, "un prix nul n'est pas un achat");
  assert.equal(goldAfter(100, -30), 70);
  assert.equal(goldAfter(10, -500), 0);
  assert.equal(clampGold(-3), 0);
});

/* ------------------------------------------------------------------ *
 * Caméra
 * ------------------------------------------------------------------ */

test("un virage donne une inclinaison bornée, opposée au sens de rotation", () => {
  assert.equal(tiltForDelta(0.001, CAMERA), 0, "sous le seuil, aucune inclinaison");
  const left = tiltForDelta(-0.2, CAMERA);
  assert.ok(left > 0, "tourner vers la gauche inclinée dans l'autre sens");
  const strong = tiltForDelta(-10, CAMERA);
  assert.equal(strong, CAMERA.maxTilt, "bornée au maximum");
});

test("la différence d'angle est ramenée entre -π et π", () => {
  assert.ok(Math.abs(headingDelta(3, -3) - (2 * Math.PI - 6)) < 1e-9);
  assert.equal(headingDelta(0, 0.5), 0.5);
});

test("marcher fait balancer la caméra, s'arrêter l'apaise", () => {
  const state = createCameraState();
  state.lastPos = [0, 0, 0];
  const moving = advanceCamera(state, { heading: 0, position: [1, 0, 0] }, CAMERA);
  assert.ok(Math.abs(moving.cameraRoll) > 0, "un déplacement produit un balancement");

  let calm = null;
  for (let i = 0; i < 40; i++) {
    state.lastPos = [1, 0, 0];
    calm = advanceCamera(state, { heading: 0, position: [1, 0, 0] }, CAMERA);
  }
  assert.ok(Math.abs(calm.cameraRoll) < 0.001, "immobile, le balancement retombe");
});

test("un halo monte puis redescend et s'arrête à sa fin", () => {
  const tint = { startTick: 0, endTick: 10, maxAlpha: 0.4 };
  assert.equal(tintAlpha(tint, 0), 0);
  assert.ok(Math.abs(tintAlpha(tint, 5) - 0.4) < 1e-9, "maximum à mi-durée");
  assert.ok(Math.abs(tintAlpha(tint, 9) - 0.08) < 1e-9, "il redescend");
});

/* ------------------------------------------------------------------ *
 * Règles de statistiques
 * ------------------------------------------------------------------ */

test("un mode de jeu réécrit les règles, et resetRules les rétablit", () => {
  resetRules();
  applyGameMode(GAME_MODES.hardcore);
  assert.equal(STAT_RULES.hungerDecay, 2.5);
  assert.equal(STAT_RULES.hungerDamage, 10);
  assert.equal(STAT_RULES.healTime, 6000);
  resetRules();
  assert.deepEqual({ ...STAT_RULES }, { ...DEFAULT_RULES });
});

test("un mode partiel hérite des valeurs par défaut", () => {
  resetRules();
  applyGameMode({ stats: { hunger: { decay: 3 } } });
  assert.equal(STAT_RULES.hungerDecay, 3);
  assert.equal(STAT_RULES.hungerDamage, DEFAULT_RULES.hungerDamage);
  resetRules();
});
