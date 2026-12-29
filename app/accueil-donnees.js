// OpenSpace — les choix proposés à l'arrivée dans l'open space.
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

  const MAX_AUTRE = 40

  /** Une description trop courte mérite UNE relance, jamais deux. */
  function estFloue(texte) {
    const t = String(texte || '').trim()
    return t.length < 12 || t.split(/\s+/).length < 3
  }

  const donnees = Object.freeze({
    CHANTIERS, AIDES, NIVEAUX, STYLES, MAX_AUTRE, estFloue,
  })

  if (typeof module !== 'undefined' && module.exports) module.exports = donnees
  else racine.Accueil = donnees
})(this)
