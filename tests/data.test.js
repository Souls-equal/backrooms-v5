/* Intégrité des tables de données.
 *
 * Ces tables sont remplies à la main (coordonnées de chunks, prix, butin) :
 * une faute de frappe n'est pas attrapée par un test de logique, elle se voit
 * en jeu. Ces vérifications portent donc sur la cohérence des tables entre
 * elles.
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { CHUNK_TEMPLATES } from "../src/data/templates.js";
import {
  LEVEL_DEST_CY,
  LEVEL_FALLBACK,
  LEVEL_SPAWN,
  LEVEL_SPAWN_CHUNK,
  MAX_LEVEL,
  nextLevel,
} from "../src/data/levels.js";
import { LOOT_TABLES } from "../src/data/lootTables.js";
import { ITEM_EFFECTS, ITEM_STATS } from "../src/data/items.js";
import { CRAFTING_RECIPES } from "../src/data/recipes.js";
import { SHOP_PRICES } from "../src/data/shop.js";
import { GAME_MODES } from "../src/data/gameModes.js";
import { CHUNK_SIZE, LOBBY, ZONES } from "../src/config.js";
import { selectTemplate } from "../src/core/wfc.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FACE_COLOURS = new Set(["red", "lime", "blue", "orange", "magenta", "pink"]);

test("chaque niveau jouable a un spawn, une couche et un secours", () => {
  for (let level = 1; level <= MAX_LEVEL; level++) {
    assert.equal(LEVEL_SPAWN[level].length, 3, "spawn du niveau " + level);
    assert.equal(typeof LEVEL_DEST_CY[level], "number", "couche du niveau " + level);
    assert.ok(LEVEL_SPAWN_CHUNK[level], "chunk de spawn du niveau " + level);
    assert.ok(LEVEL_FALLBACK[level], "modèle de secours du niveau " + level);
    assert.equal(LEVEL_SPAWN_CHUNK[level].srcPos.length, 3);
  }
  assert.equal(LEVEL_SPAWN[0].length, 3, "le tutoriel a aussi un spawn");
});

test("le spawn de chaque niveau tombe dans son chunk de spawn", () => {
  for (let level = 1; level <= MAX_LEVEL; level++) {
    const spawn = LEVEL_SPAWN[level];
    const chunk = LEVEL_SPAWN_CHUNK[level];
    assert.equal(Math.floor(spawn[0] / CHUNK_SIZE), chunk.spawnCx, "x du niveau " + level);
    assert.equal(Math.floor(spawn[2] / CHUNK_SIZE), chunk.spawnCz, "z du niveau " + level);
    assert.equal(
      Math.floor(spawn[1] / CHUNK_SIZE),
      LEVEL_DEST_CY[level],
      "la hauteur de spawn est dans la couche de génération du niveau " + level,
    );
  }
});

test("la table des modèles n'a pas de doublon et reste en identifiants de chunks", () => {
  const names = new Set();
  for (const template of CHUNK_TEMPLATES) {
    assert.equal(names.has(template.name), false, "nom en double : " + template.name);
    names.add(template.name);
    assert.equal(template.srcPos.length, 3, template.name + " : srcPos doit être [x, y, z]");
    for (const value of template.srcPos) {
      assert.equal(Number.isInteger(value), true, template.name + " : coordonnée non entière");
    }
    assert.ok(template.weight > 0, template.name + " : poids nul ou négatif");
    assert.ok(template.levels.length > 0, template.name + " : aucun niveau");
  }
});

/** Niveaux dont les modèles sont construits dans le monde. */
const BUILT_LEVELS = [1, 2, 3];

test("les niveaux 1 à 3 ont des modèles, les autres vivent sur leur secours", () => {
  for (let level = 1; level <= MAX_LEVEL; level++) {
    const pool = CHUNK_TEMPLATES.filter((template) => template.levels.indexOf(level) !== -1);
    if (BUILT_LEVELS.indexOf(level) !== -1) {
      assert.ok(pool.length > 0, "aucun modèle pour le niveau " + level);
      /* Le chunk de spawn est posé directement, il n'est pas tiré : il doit
       * seulement exister quelque part dans la table. */
      const spawnName = LEVEL_SPAWN_CHUNK[level].name;
      assert.ok(
        CHUNK_TEMPLATES.some((template) => template.name === spawnName),
        "le chunk de spawn " + spawnName + " est absent de la table",
      );
      continue;
    }
    /* Les niveaux 4 et 5 n'ont pas encore de modèles : chaque chunk y prend le
     * modèle de secours. C'est ce que fait `selectTemplate`, et c'est vérifié
     * ici pour que l'oubli se voie le jour où on remplira la table. */
    const picked = selectTemplate({
      templates: CHUNK_TEMPLATES,
      level: level,
      cx: 0,
      cz: 0,
      placed: {},
      fallback: LEVEL_FALLBACK[level],
      random: () => 0.5,
    });
    assert.equal(picked.name, LEVEL_FALLBACK[level].name, "niveau " + level);
  }
});

test("un niveau à faces les déclare toutes, avec des couleurs connues", () => {
  const levels = new Set();
  for (const template of CHUNK_TEMPLATES) {
    for (const level of template.levels) levels.add(level);
  }
  for (const level of levels) {
    const pool = CHUNK_TEMPLATES.filter((template) => template.levels.indexOf(level) !== -1);
    const withFaces = pool.filter((template) => template.faces);
    if (withFaces.length === 0) continue;
    assert.equal(
      withFaces.length,
      pool.length,
      "niveau " + level + " : si un modèle déclare des faces, tous doivent le faire",
    );
    for (const template of pool) {
      for (const side of ["north", "south", "east", "west"]) {
        assert.ok(
          FACE_COLOURS.has(template.faces[side]),
          template.name + " : face " + side + " inconnue (" + template.faces[side] + ")",
        );
      }
    }
  }
});

test("les tables de butin sont bien formées", () => {
  for (const name of Object.keys(LOOT_TABLES)) {
    assert.ok(LOOT_TABLES[name].length > 0, "table vide : " + name);
    for (const entry of LOOT_TABLES[name]) {
      assert.equal(entry.item.length, 4, name + " : une entrée doit être [nom, affichage, description, attributs]");
      assert.equal(typeof entry.item[0], "string");
      assert.equal(typeof entry.item[1], "string");
      assert.ok(entry.chance > 0, name + " : chance nulle");
    }
  }
});

test("les recettes ne demandent que des objets connus", () => {
  for (const recipe of CRAFTING_RECIPES) {
    assert.ok(recipe.name, "une recette sans nom");
    assert.ok(recipe.requires.length > 0, recipe.name + " : aucune exigence");
    for (const requirement of recipe.requires) {
      for (const item of requirement.items) {
        const known = ITEM_EFFECTS[item] !== undefined || ITEM_STATS[item] !== undefined;
        assert.ok(known, recipe.name + " demande un objet inconnu : " + item);
      }
    }
  }
});

test("les prix du vendeur sont positifs et les modes cohérents", () => {
  for (const name of Object.keys(SHOP_PRICES)) {
    assert.ok(SHOP_PRICES[name] > 0, "prix nul ou négatif : " + name);
  }
  for (const name of Object.keys(GAME_MODES)) {
    const mode = GAME_MODES[name];
    assert.ok(mode.stats.hunger.max > 0, name + " : faim maximale");
    assert.ok(mode.stats.stamina.max > 0, name + " : endurance maximale");
    assert.ok(mode.item.medkit.healTime > 0, name + " : durée de soin");
    assert.ok(mode.level >= 0, name + " : niveau de départ");
  }
});

test("le niveau suivant boucle après le dernier", () => {
  assert.equal(nextLevel(1), 2);
  assert.equal(nextLevel(MAX_LEVEL), 1);
});

test("les zones du lobby sont des rectangles valides", () => {
  for (const name of Object.keys(ZONES)) {
    const zone = ZONES[name];
    assert.equal(zone.min.length, 3, name + " : min");
    assert.equal(zone.max.length, 3, name + " : max");
    for (let axis = 0; axis < 3; axis++) {
      assert.equal(Number.isFinite(zone.min[axis]), true);
      assert.equal(Number.isFinite(zone.max[axis]), true);
    }
  }
  assert.ok(LOBBY.countdownSeconds > 0);
  assert.ok(LOBBY.maxPlayers >= LOBBY.minPlayers);
});

test("aucun emoji dans le code ni dans les textes", () => {
  const files = [];
  const walk = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".js")) files.push(full);
    }
  };
  walk(path.join(ROOT, "src"));

  const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/u;
  for (const file of files) {
    const text = fs.readFileSync(file, "utf8");
    const match = emoji.exec(text);
    assert.equal(match, null, path.relative(ROOT, file) + " contient un emoji : " + (match ? match[0] : ""));
  }
});
