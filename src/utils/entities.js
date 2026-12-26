/* Réglages d'entités : réglages par défaut d'un type de mob et réglages
 * « pour tout le monde » d'une entité donnée.
 *
 * Ces deux fonctions étaient définies deux fois dans le code d'origine (dans
 * `utils` puis de nouveau dans `lobby`) ; elles vivent ici une seule fois.
 */

/** Applique des réglages par défaut à un TYPE de mob (avant tout spawn). */
export function setMobDefaults(mobType, settings) {
  for (const key in settings) api.setDefaultMobSetting(mobType, key, settings[key]);
}

/**
 * Applique des réglages à une entité ciblée, pour tous les joueurs.
 *
 * @param {string} entityId entité (joueur ou mob)
 * @param {object} settings paires réglage → valeur
 * @param {boolean} [included] le joueur lui-même voit-il le réglage
 */
export function setEntitySettingsForEveryone(entityId, settings, included) {
  const isIncluded = included === undefined ? true : included;
  for (const key in settings) {
    api.setTargetedPlayerSettingForEveryone(entityId, key, settings[key], isIncluded);
  }
}

