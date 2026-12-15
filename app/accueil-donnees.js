// OpenSpace — les questions de l'accueil, validées le 2026-12-15.
// Partagé entre la page (window.Accueil) et le processus principal (require).
// Aucune question ne coûte de jeton : tout est écrit d'avance.
;(function (racine) {
  'use strict'

  const CHANTIERS = [
    ['etudes', 'Études'],
    ['travail', 'Travail'],
    ['perso', 'Projet perso'],
    ['emploi', 'Recherche d\'emploi'],
    ['autre', 'Autre…'],
  ]

  const AIDES = [
    ['ecrire', 'Écrire'],
    ['organiser', 'M\'organiser'],
    ['apprendre', 'Apprendre'],
    ['comprendre', 'Comprendre des documents'],
    ['chercher', 'Chercher des infos'],
    ['autre', 'Autre…'],
  ]

  const NIVEAUX = [
    ['jamais', 'Jamais'],
    ['unpeu', 'Un peu'],
    ['souvent', 'Souvent'],
  ]

  const STYLES = [
    ['direct', 'Droit au but'],
    ['exemples', 'Avec des exemples'],
    ['detail', 'En détail'],
  ]

  // L'ordre de l'accueil. La question 4 se répète pour chaque chantier coché.
  const QUESTIONS = [
    { cle: 'prenom', type: 'texte', max: 40,
      clawd: 'Salut ! Moi c\'est Clawd. Et toi, comment tu t\'appelles ?' },
    { cle: 'niveau', type: 'choix', options: NIVEAUX,
      clawd: 'Tu as déjà utilisé une IA comme moi ?' },
    { cle: 'chantiers', type: 'cases', options: CHANTIERS,
      clawd: 'Qu\'est-ce qui occupe tes journées ?',
      aide: 'Chaque case cochée deviendra une pièce de ton open space.' },
    { cle: 'descriptions', type: 'parChantier', max: 200,
      clawd: 'Raconte-moi en une phrase ce que tu fais côté « {nom} ».' },
    { cle: 'aides', type: 'cases', options: AIDES,
      clawd: 'Tu voudrais un coup de main pour quoi, en premier ?',
      aide: 'Je m\'en souviendrai pour te proposer des collègues plus tard.' },
    { cle: 'style', type: 'choix', options: STYLES,
      clawd: 'Comment tu préfères que je t\'explique ?' },
  ]

  const MAX_AUTRE = 40

  /** Une description trop courte mérite UNE relance, jamais deux. */
  function estFloue(texte) {
    const t = String(texte || '').trim()
    return t.length < 12 || t.split(/\s+/).length < 3
  }

  const donnees = Object.freeze({
    CHANTIERS, AIDES, NIVEAUX, STYLES, QUESTIONS, MAX_AUTRE, estFloue,
  })

  if (typeof module !== 'undefined' && module.exports) module.exports = donnees
  else racine.Accueil = donnees
})(this)
