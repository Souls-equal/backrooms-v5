/* Effets caméra : inclinaison en virage et balancement de marche.
 *
 * Deux effets, calculés à partir de ce que le moteur sait dire (cap et
 * position) :
 *   - l'inclinaison (roll) suit la vitesse de rotation du regard ;
 *   - le balancement suit la vitesse de déplacement, avec une amplitude plus
 *     forte en sprint, et un lissage vertical pour éviter les à-coups.
 *
 * Module pur : la configuration est un paramètre, l'état est muté sur place.
 */

export const CAMERA = {
  maxTilt: 0.12,
  tiltDecay: 0.9,
  turnSensitivity: 1.5,
  turnThreshold: 0.004,
  bobFrequency: 0.8,
  bobAmplitude: 0.014,
  bobVerticalAmplitude: 0.3,
  bobVerticalSmoothing: 0.84,
  walkThreshold: 0.52,
  sprintMultiplier: 1.4,
  /** Au-delà de cette vitesse (blocs/tick), le balancement est celui du sprint. */
  sprintThreshold: 5,
  /** Facteur de conversion déplacement par tick → vitesse de balancement. */
  speedScale: 20,
};

/** État caméra d'un joueur qui arrive dans le monde. */
export function createCameraState() {
  return { lastHeading: null, currentTilt: 0, bobPhase: 0, currentVerticalBob: 0, lastPos: null };
}

/** Différence d'angle ramenée dans ]-π, π]. */
export function headingDelta(previous, heading) {
  let delta = heading - previous;
  while (delta > Math.PI) delta -= 2 * Math.PI;
  while (delta < -Math.PI) delta += 2 * Math.PI;
  return delta;
}

/** Inclinaison visée pour un virage, bornée par `maxTilt`. */
export function tiltForDelta(delta, config) {
  const settings = config || CAMERA;
  if (Math.abs(delta) <= settings.turnThreshold) return 0;
  const target = -delta * settings.turnSensitivity;
  return Math.max(-settings.maxTilt, Math.min(settings.maxTilt, target));
}

/** Vitesse horizontale (blocs par tick) entre deux positions. */
export function speedBetween(previous, current, config) {
  const settings = config || CAMERA;
  if (!previous || !current) return 0;
  const dx = current[0] - previous[0];
  const dz = current[2] - previous[2];
  return Math.sqrt(dx * dx + dz * dz) * settings.speedScale;
}

/**
 * Avance l'état caméra d'un tick.
 *
 * @param {object} state état mutable (`createCameraState`)
 * @param {object} input `{ heading, position }`
 * @param {object} [config] constantes (`CAMERA`)
 * @returns {{cameraRoll: number, verticalBob: number}}
 */
export function advanceCamera(state, input, config) {
  const settings = config || CAMERA;
  const heading = input.heading === null || input.heading === undefined ? null : input.heading;

  let targetTilt = 0;
  if (heading !== null && state.lastHeading !== null) {
    targetTilt = tiltForDelta(headingDelta(state.lastHeading, heading), settings);
  }
  state.currentTilt = state.currentTilt * settings.tiltDecay + targetTilt * (1 - settings.tiltDecay);

  const speed = speedBetween(state.lastPos, input.position, settings);
  state.lastPos = input.position;

  let bobRoll = 0;
  let targetVertical = 0;
  if (speed > settings.walkThreshold) {
    const multiplier = speed > settings.sprintThreshold ? settings.sprintMultiplier : 1;
    state.bobPhase += speed * settings.bobFrequency * 0.05;
    const wave = Math.sin(state.bobPhase);
    bobRoll = wave * settings.bobAmplitude * multiplier;
    targetVertical = Math.abs(wave) * settings.bobVerticalAmplitude * multiplier;
  } else {
    state.bobPhase = 0;
  }

  state.currentVerticalBob =
    state.currentVerticalBob * settings.bobVerticalSmoothing +
    targetVertical * (1 - settings.bobVerticalSmoothing);
  state.lastHeading = heading;

  return { cameraRoll: state.currentTilt + bobRoll, verticalBob: state.currentVerticalBob };
}

/** Remet l'état à plat (changement de niveau, blocage temporaire). */
export function resetCameraState(state) {
  state.lastHeading = null;
  state.currentTilt = 0;
  state.currentVerticalBob = 0;
  state.bobPhase = 0;
  return state;
}

/**
 * Alpha d'un halo coloré qui monte puis redescend sur sa durée.
 *
 * `tint` porte `startTick`, `endTick` et `maxAlpha` ; au-delà de `endTick`,
 * l'effet est terminé et l'appelant doit le retirer.
 */
export function tintAlpha(tint, tick) {
  const total = Math.max(1, tint.endTick - tint.startTick);
  const progress = (tick - tint.startTick) / total;
  if (progress <= 0.5) return tint.maxAlpha * (progress / 0.5);
  return tint.maxAlpha * ((1 - progress) / 0.5);
}
