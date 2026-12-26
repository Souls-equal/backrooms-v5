/* Ordonnanceur : attentes, boucles, coroutines.
 *
 * Le World Code n'a qu'un `tick` : tout ce qui est différé passe par ce module.
 * Ces tests vérifient le rythme (en ticks), l'annulation, et le fait qu'une
 * erreur dans un rappel n'empêche pas les autres.
 */

import test from "node:test";
import assert from "node:assert/strict";

import {
  afterTicks,
  everyTicks,
  pending,
  reset,
  runCoroutine,
  sleep,
  step,
  tickCount,
  until,
} from "../src/utils/scheduler.js";
import { resetErrorLog } from "../src/utils/safe.js";

test("un rappel différé part au bon tick, une seule fois", () => {
  reset();
  let calls = 0;
  afterTicks(() => calls++, 3);
  step();
  step();
  assert.equal(calls, 0, "le rappel ne doit pas partir avant le délai");
  step();
  assert.equal(calls, 1, "trois ticks plus tard, il part");
  for (let i = 0; i < 5; i++) step();
  assert.equal(calls, 1, "un rappel différé ne se répète pas");
  assert.equal(pending(), 0);
});

test("un rappel périodique se répète puis s'arrête", () => {
  reset();
  let calls = 0;
  const timer = everyTicks(() => calls++, 2);
  for (let i = 0; i < 7; i++) step();
  assert.equal(calls, 3, "toutes les deux ticks, à partir du deuxième");
  timer.stop();
  for (let i = 0; i < 6; i++) step();
  assert.equal(calls, 3, "un rappel arrêté ne part plus");
});

test("un rappel de délai nul part au tick suivant", () => {
  reset();
  let calls = 0;
  afterTicks(() => calls++, 0);
  step();
  assert.equal(calls, 1);
});

test("une coroutine attend un nombre de ticks", () => {
  reset();
  const trace = [];
  runCoroutine(
    (function* () {
      trace.push("a:" + tickCount());
      yield sleep(2);
      trace.push("b:" + tickCount());
      yield sleep(1);
      trace.push("c:" + tickCount());
    })(),
  );
  for (let i = 0; i < 5; i++) step();
  /* Le premier pas part au premier tick, pas au tick zéro : `step` avance
   * l'horloge avant de reprendre les coroutines. */
  assert.deepEqual(trace, ["a:1", "b:3", "c:4"]);
  assert.equal(pending(), 0, "une coroutine terminée disparaît");
});

test("une coroutine peut attendre une condition", () => {
  reset();
  let ready = false;
  const trace = [];
  runCoroutine(
    (function* () {
      yield until(() => ready);
      trace.push("libre");
    })(),
  );
  step();
  step();
  assert.deepEqual(trace, []);
  ready = true;
  step();
  assert.deepEqual(trace, ["libre"]);
});

test("deux coroutines avancent dans le même tick", () => {
  reset();
  const trace = [];
  runCoroutine(
    (function* () {
      trace.push("un");
    })(),
  );
  runCoroutine(
    (function* () {
      trace.push("deux");
    })(),
  );
  step();
  assert.deepEqual(trace, ["un", "deux"]);
});

test("une erreur dans un rappel n'empêche pas les autres", () => {
  reset();
  resetErrorLog();
  const logs = [];
  globalThis.api = { log: (message) => logs.push(message) };
  let ok = 0;
  afterTicks(() => {
    throw new Error("boum");
  }, 0);
  afterTicks(() => ok++, 0);
  step();
  assert.equal(ok, 1);
  assert.equal(logs.length, 1, "l'erreur est journalisée une fois");
  assert.match(logs[0], /boum/);
  delete globalThis.api;
});

test("une coroutine fautive est abandonnée, pas relancée à chaque tick", () => {
  reset();
  resetErrorLog();
  const logs = [];
  globalThis.api = { log: (message) => logs.push(message) };
  let runs = 0;
  runCoroutine(
    (function* () {
      runs++;
      throw new Error("coroutine cassée");
    })(),
  );
  for (let i = 0; i < 4; i++) step();
  assert.equal(runs, 1, "elle n'est pas relancée");
  assert.equal(logs.length, 1);
  delete globalThis.api;
});

test("reset vide les files et remet l'horloge à zéro", () => {
  reset();
  afterTicks(() => {}, 100);
  runCoroutine(
    (function* () {
      yield sleep(10);
    })(),
  );
  assert.equal(pending(), 2);
  reset();
  assert.equal(pending(), 0);
  assert.equal(tickCount(), 0);
});
