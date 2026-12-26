#!/usr/bin/env node
// tools/build-world-code.mjs
//
// Un World Code de Bloxd est UN seul script, collé dans F8, limité à 512 000
// caractères. Les sources de `src/` sont faites pour être lues (commentaires,
// indentation, noms explicites) ; ce script les assemble en un bundle compact
// et autonome dans `world-code/worldCode.js`, versionné pour être copié depuis
// GitHub.
//
// Usage :
//   npm run build    écrit world-code/worldCode.js
//   npm run check    vérifie qu'il est à jour, sans écrire (utilisé par la CI)
//   npm run watch    reconstruit automatiquement à chaque sauvegarde
//
// Un bundle n'est accepté que s'il contient encore ce que Bloxd lit depuis
// l'extérieur du code : les affectations de callbacks, et les fonctions que les
// blocs de code du monde appellent (`nom = () => {}`). Un renommage qui
// casserait l'un ou l'autre se voit ici, pas en jeu : un nom absent ne lève
// aucune erreur, il ne se passe simplement jamais rien.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENTRY = path.join(ROOT, "src", "worldCode.js");
const OUT_DIR = path.join(ROOT, "world-code");
const OUT_FILE = path.join(OUT_DIR, "worldCode.js");

const CHECK_ONLY = process.argv.includes("--check");
const WATCH = process.argv.includes("--watch");

/** Limite officielle Bloxd.io du World Code. */
const WORLD_LIMIT = 512_000;

/** Callbacks attendus par le moteur Bloxd : un renommage accidentel fait échouer le build. */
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

/**
 * Fonctions appelables depuis un bloc de code du monde.
 *
 * Elles doivent exister à plat, sous la forme `nom = () => {}` : un objet
 * (`globalThis.Backrooms.startTutorial`) n'est pas joignable d'un bloc de code,
 * et c'est exactement le bug qui empêchait le tutoriel de démarrer.
 */
const WORLD_FUNCTIONS = [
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

/** Appels d'API sans lesquels le jeu ne peut pas fonctionner. */
const REQUIRED_CALLS = [
  "setClientOptions",
  "sendFlyingMiddleMessage",
  "progressBarUpdate",
  "copyChunk",
  "getBlock",
  "setBlock",
  "addQTE",
  "hasActiveQTE",
  "createItemDrop",
  "attemptSpawnMob",
  "getPlayerIds",
  "playSound",
];

function validate(code) {
  if (/^\s*(?:import|export)\b/m.test(code)) {
    throw new Error("Le World Code généré ne doit contenir aucun import/export.");
  }
  if (/\bawait\b/.test(code)) {
    throw new Error("Le World Code généré ne doit contenir aucun `await` (Bloxd ne l'attend pas).");
  }
  for (const callback of CALLBACKS) {
    const assignment = new RegExp(`(?:^|[;,\\s{}])${callback}\\s*=`);
    if (!assignment.test(code)) {
      throw new Error(`Callback perdu au bundling : ${callback}`);
    }
  }
  for (const name of WORLD_FUNCTIONS) {
    const assignment = new RegExp(`(?:^|[;,\\s{}])${name}\\s*=\\s*\\(?[^)]*\\)?\\s*=>`);
    if (!assignment.test(code)) {
      throw new Error(`Fonction de bloc de code perdue au bundling : ${name} (attendu : ${name} = () => {})`);
    }
  }
  for (const call of REQUIRED_CALLS) {
    if (!code.includes(call)) {
      throw new Error(`api.${call} n'est appelé nulle part dans le bundle.`);
    }
  }
  if (code.length > WORLD_LIMIT) {
    throw new Error(
      `Le World Code fait ${code.length} caractères, au-delà de la limite Bloxd (${WORLD_LIMIT}).`,
    );
  }
}

function buildOptions() {
  return {
    entryPoints: [ENTRY],
    outfile: OUT_FILE,
    bundle: true,
    write: false,
    format: "iife",
    platform: "browser",
    target: "es2020",
    // `minifyIdentifiers` reste à false : les noms restent lisibles dans le
    // code collé en jeu, ce qui rend un rapport de bug exploitable.
    minifyWhitespace: true,
    minifySyntax: true,
    minifyIdentifiers: false,
    legalComments: "none",
    charset: "ascii",
    logLevel: "warning",
  };
}

function extractCode(result) {
  const output = result.outputFiles?.find((file) => path.resolve(file.path) === OUT_FILE);
  if (!output) throw new Error("esbuild n'a pas produit world-code/worldCode.js");
  const code = output.text.trim() + "\n";
  validate(code);
  return code;
}

function writeOutput(code) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, code, "utf8");
  const pct = ((code.length / WORLD_LIMIT) * 100).toFixed(1);
  console.log(
    `world-code/worldCode.js écrit (${code.length.toLocaleString("en-US")} / ${WORLD_LIMIT.toLocaleString("en-US")} caractères, ${pct}%).`,
  );
}

if (WATCH && CHECK_ONLY) {
  throw new Error("Utiliser --watch ou --check, pas les deux.");
}

if (WATCH) {
  const context = await esbuild.context({
    ...buildOptions(),
    plugins: [
      {
        name: "write-validated-world-code",
        setup(build) {
          build.onEnd((result) => {
            if (result.errors.length > 0) return;
            try {
              writeOutput(extractCode(result));
            } catch (error) {
              console.error(error.message || error);
            }
          });
        },
      },
    ],
  });
  await context.watch();
  console.log("Watch actif : src/ -> world-code/worldCode.js");
} else {
  const result = await esbuild.build(buildOptions());
  const code = extractCode(result);
  if (CHECK_ONLY) {
    const current = fs.existsSync(OUT_FILE) ? fs.readFileSync(OUT_FILE, "utf8") : "";
    if (current.trim() !== code.trim()) {
      console.error("world-code/worldCode.js n'est pas à jour : lancer `npm run build`.");
      process.exit(1);
    }
    const pct = ((code.length / WORLD_LIMIT) * 100).toFixed(1);
    console.log(
      `world-code/worldCode.js est à jour (${code.length.toLocaleString("en-US")} caractères, ${pct}%).`,
    );
  } else {
    writeOutput(code);
  }
}
