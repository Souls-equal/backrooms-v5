/* Mesure du coût d'un tick, hors du jeu.
 *
 * Le moteur Bloxd n'exécute qu'un tick toutes les 50 ms : tant qu'un tick coûte
 * moins que ça, le jeu a de la marge. Ce script mesure cette marge avec le
 * bundle réel (`world-code/worldCode.js`) et le faux `api` des tests, sur 1, 2
 * et 4 joueurs, puis affiche :
 *
 *   - le coût d'un tick en microsecondes ;
 *   - le nombre de ticks qu'on pourrait tenir par seconde ;
 *   - le temps de remplissage du niveau (copies de chunks) ;
 *   - le nombre de monstres en vie.
 *
 * Ce que la mesure ne dit pas : le coût des vrais appels `api` côté serveur
 * (copie de chunk, spawn de mob), qui n'appartient pas au World Code. Elle dit
 * ce que coûte **notre** code, ce qui est exactement ce qu'on pilote ici.
 *
 *   node tools/bench-tick.mjs [--ticks=2000]
 */

import { createWorld } from "../tests/support/harness.js";
import { GENERATION, LOBBY, MOBS, ZONES } from "../src/config.js";

const args = process.argv.slice(2);
const ticksArg = args.find((arg) => arg.startsWith("--ticks="));
const MEASURED_TICKS = ticksArg ? Number(ticksArg.split("=")[1]) : 2000;

/** Amène un monde jusqu'au niveau 1, avec `count` joueurs. */
function playingWorld(count) {
  const world = createWorld();
  for (let i = 0; i < count; i++) {
    const id = "p" + i;
    world.addPlayer(id, "Player " + i, [0, 16, 0]);
    world.callbacks.onPlayerJoin(id);
  }
  /* Introduction, puis pad de difficulté, compte à rebours, lancement. */
  world.tick(160);
  for (let i = 0; i < count; i++) world.movePlayer("p" + i, ZONES.startNormal.min.slice());
  world.tick(LOBBY.loopTicks * 3);
  world.tick(LOBBY.countdownSeconds * LOBBY.countdownTicks + LOBBY.startDelayTicks + 80);
  return world;
}

/** Ticks écoulés entre la première et la dernière copie du niveau. */
function fillTime(world) {
  const copies = world.state.copies;
  if (copies.length < 2) return 0;
  return copies[copies.length - 1].tick - copies[0].tick + 1;
}

function measure(count) {
  const world = playingWorld(count);
  const filled = fillTime(world);

  /* Mesure à chaud : le monde est déjà rempli, comme en jeu. */
  world.tick(200);
  const started = process.hrtime.bigint();
  world.tick(MEASURED_TICKS);
  const elapsedNs = Number(process.hrtime.bigint() - started);

  const microsPerTick = elapsedNs / 1000 / MEASURED_TICKS;
  return {
    players: count,
    microsPerTick,
    ticksPerSecond: 1e9 / (elapsedNs / MEASURED_TICKS),
    fillTicks: filled,
    copies: world.state.copies.length,
    mobs: world.state.mobs.size,
  };
}

const rows = [1, 2, 4].map(measure);
const budgetMs = 1000 / 20; // 20 ticks par seconde

console.log(
  "Backrooms — coût d'un tick (bundle réel, faux api, " +
    MEASURED_TICKS +
    " ticks mesurés)\n",
);
console.log(
  "joueurs | µs/tick | ticks/s | marge  | remplissage | chunks | monstres",
);
console.log(
  "--------|---------|---------|--------|-------------|--------|---------",
);
for (const row of rows) {
  const headroom = budgetMs * 1000 / row.microsPerTick;
  console.log(
    [
      String(row.players).padStart(7),
      row.microsPerTick.toFixed(1).padStart(7),
      Math.round(row.ticksPerSecond).toString().padStart(7),
      ("×" + Math.round(headroom)).padStart(6),
      (row.fillTicks + " ticks").padStart(11),
      String(row.copies).padStart(6),
      String(row.mobs).padStart(8),
    ].join(" | "),
  );
}
console.log(
  "\nBudget d'un tick : 50 ms (20 ticks/s). Marge = 50 ms / coût mesuré." +
    "\nLe plafond de monstres est de " +
    MOBS.maxAlive +
    " ; une boucle de spawn dure " +
    MOBS.loopTicks +
    " ticks fonctionne." +
    "\nRemplissage : ticks entre la première et la dernière copie d'un niveau de " +
    (2 * GENERATION.chunkRadius + 1) * (2 * GENERATION.chunkRadius + 1) +
    " chunks.",
);
