// OpenSpace — les choix proposés quand on embauche un collègue.
// Partagé : la page s'en sert pour poser les questions, le processus principal
// pour revalider les réponses. Aucune dépendance.
;(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique()
  else racine.Embauche = fabrique()
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict'

  const FREQUENCES = [
    ['jour', 'Tous les jours'],
    ['semaine', 'Chaque semaine'],
    ['mois', 'Chaque mois'],
    ['rare', 'Rarement'],
  ]

  const INTERDITS = [
    ['inventer', 'Inventer des informations'],
    ['faireAPlace', 'Faire le travail à ma place'],
    ['fichiers', 'Toucher à mes fichiers sans demander'],
    ['autre', 'Autre…'],
  ]

  const NIVEAUX = [
    ['executer', 'Exécuter vite une tâche simple'],
    ['reflechir', 'Réfléchir avec moi'],
  ]

  const ACCES = [
    ['lire', 'Lire mes fichiers'],
    ['ecrire', 'Écrire des fichiers'],
    ['web', 'Chercher sur internet'],
  ]

  // Qui fait le travail. Une autre IA n'est proposée que si sa passerelle
  // est installée sur le PC (le processus principal le vérifie).
  const EXECUTANTS = [
    ['claude', 'Claude'],
    ['antigravity', 'Antigravity (Google)'],
    ['codex', 'Codex (OpenAI)'],
  ]

  const MAX_TEXTE = 160
  const MAX_AUTRE = 60
  const MAX_NOM = 30

  /** Trop court pour être utile (même règle que l'accueil). */
  function estFloue(texte) {
    const t = String(texte || '').trim()
    return t.length < 12 || t.split(/\s+/).length < 3
  }

  /** La phrase commence-t-elle par un verbe à l'infinitif ? (sans IA) */
  function commenceParVerbe(texte) {
    const mots = String(texte || '').trim().toLowerCase()
      .replace(/^(me |te |se |m'|t'|s'|l'|le |la |les |lui |leur )/, '')
      .split(/[\s,.;:!?]+/)
    return /(er|ir|re|oir)$/.test(mots[0] || '')
  }

  return { EXECUTANTS, FREQUENCES, INTERDITS, NIVEAUX, ACCES, MAX_TEXTE, MAX_AUTRE, MAX_NOM, estFloue, commenceParVerbe }
})
