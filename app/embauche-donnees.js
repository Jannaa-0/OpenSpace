// OpenSpace — les questions de l'entretien d'embauche (validées le 2026-12-15).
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

  const parClaude = p => !p.executant || p.executant === 'claude'

  const MAX_TEXTE = 160
  const MAX_AUTRE = 60
  const MAX_NOM = 30

  const QUESTIONS = [
    {
      cle: 'repetition', type: 'texte', max: MAX_TEXTE, exigeante: true,
      clawd: 'Qu\'est-ce que tu refais souvent côté « {zone} » ?',
      aide: 'Un agent sert pour ce qui revient souvent. Ex. : « je relis mes cours pour en faire des fiches ».',
      objection: 'C\'est un peu court. Qu\'est-ce que tu refais, concrètement ? Ex. : « je fais des fiches de révision chaque semaine ».',
    },
    {
      cle: 'frequence', type: 'choix', options: FREQUENCES,
      clawd: 'Ça revient tous les combien ?',
    },
    {
      cle: 'mission', type: 'texte', max: MAX_TEXTE, exigeante: true, verbe: true,
      clawd: 'Sa mission en une phrase, en commençant par un verbe.',
      aide: 'C\'est cette phrase qui fait que Claude pense à l\'appeler. Ex. : « Résumer mes cours en fiches d\'une page ».',
      objection: 'Sois plus précis : il fait quoi, et pour quel résultat ? Ex. : « Résumer mes cours en fiches d\'une page ».',
      objectionVerbe: 'Commence par un verbe, comme une consigne : « Résumer… », « Relire… », « Préparer… ».',
    },
    {
      cle: 'executant', type: 'choix', options: EXECUTANTS, passerelle: true,
      clawd: 'Qui fait le travail ?',
      aide: 'Avec une autre IA, c\'est elle qui travaille, sur son quota à elle. Ton collègue Claude lui confie la tâche, puis vérifie le résultat.',
    },
    {
      cle: 'interdits', type: 'cases', options: INTERDITS, cleAutre: 'interditAutre', facultatif: true,
      clawd: 'Qu\'est-ce qu\'il ne doit surtout pas faire ?',
      aide: 'Les limites comptent plus que les talents.',
    },
    {
      cle: 'critere', type: 'texte', max: MAX_TEXTE, exigeante: true,
      clawd: 'À quoi tu verras que c\'est bien fait ?',
      aide: '« Fini » doit se voir. Ex. : « une page maximum, avec 3 exemples ».',
      objection: 'Comment tu le verrais, concrètement ? Ex. : « une page maximum », « 3 exemples ».',
    },
    {
      cle: 'niveau', type: 'choix', options: NIVEAUX, si: parClaude,
      clawd: 'Il doit plutôt exécuter vite, ou réfléchir avec toi ?',
      aide: 'Le bon modèle pour la bonne tâche, c\'est des tokens économisés.',
    },
    {
      cle: 'acces', type: 'cases', options: ACCES, si: parClaude,
      clawd: 'De quoi a-t-il besoin ?',
      aide: 'Moins il a d\'accès, plus il est sûr. Ne coche que le nécessaire.',
    },
    {
      cle: 'nom', type: 'texte', max: MAX_NOM,
      clawd: 'Et comment il s\'appelle ?',
      aide: 'Un prénom ou un nom de poste : « Fichou », « Le relecteur »…',
    },
  ]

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

  return { QUESTIONS, EXECUTANTS, FREQUENCES, INTERDITS, NIVEAUX, ACCES, MAX_TEXTE, MAX_AUTRE, MAX_NOM, estFloue, commenceParVerbe }
})
