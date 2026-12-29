// OpenSpace — les comparaisons de coût qui marquent.
// Fonctions pures sur le carnet des tâches (aucune IA, aucun disque) :
// le compteur du jour, « comparé à d'habitude », et les conseils de Mèche.
//
// Les chiffres des conseils viennent du carnet de l'utilisateur, ou de
// mesures réelles des 2026-12-16 et 2026-12-29 (claude 2.1.326, même agent, même
// question) : Sonnet 10 à 32× plus cher que Haiku ; tâches enchaînées 35 à
// 60 % moins chères grâce à la mémoire (cache) de la tâche d'avant.
'use strict'

const MINUTE = 60 * 1000
const HEURE = 60 * MINUTE
const JOUR = 24 * HEURE

const date = t => new Date(t.date).getTime() || 0
const vraies = carnet => (carnet && Array.isArray(carnet.taches) ? carnet.taches : []).filter(t => !t.labo)
const somme = (liste, cle) => liste.reduce((s, t) => s + (Number(t[cle]) || 0), 0)

/** Le compteur du jour (heure locale), labo compris : c'est de la vraie dépense. */
function duJour(carnet, maintenant = new Date()) {
  const jour = maintenant.toDateString()
  const siennes = (carnet && carnet.taches || []).filter(t => new Date(t.date).toDateString() === jour)
  return { taches: siennes.length, jetons: somme(siennes, 'jetons'), coutUSD: somme(siennes, 'coutUSD') }
}

/** Cette tâche, comparée aux précédentes du même collègue (il en faut au moins 2). */
function habitude(carnet, zone, fichier, id, jetons) {
  const avant = vraies(carnet).filter(t => t.zone === zone && t.fichier === fichier && t.id !== id && t.ok && t.jetons > 0)
  if (avant.length < 2 || !jetons) return null
  const moyenne = somme(avant, 'jetons') / avant.length
  return { moyenne, ratio: jetons / moyenne, taches: avant.length }
}

/** Haiku contre Sonnet, sur la même demande. */
function comparer(haiku, sonnet) {
  const ratio = haiku.coutUSD > 0 ? sonnet.coutUSD / haiku.coutUSD : 0
  return {
    ratioCout: ratio,
    plusRapide: haiku.duree <= sonnet.duree ? 'haiku' : 'sonnet',
    ecartSecondes: Math.round(Math.abs(haiku.duree - sonnet.duree) / 1000),
  }
}

/**
 * Les conseils de Mèche, du plus utile au moins utile. Sans IA.
 * equipe = agents.lireEquipe (pour le nom et le cerveau ACTUEL de chacun).
 */
function conseils(carnet, equipe, maintenant = new Date()) {
  const ici = maintenant.getTime()
  const taches = vraies(carnet).filter(t => ici - date(t) < 7 * JOUR).sort((a, b) => date(a) - date(b))
  const sesTaches = c => taches.filter(t => t.zone === c.zone && t.fichier === c.fichier)
  const liste = []

  // 1. des 👎 qui se répètent : c'est sa fiche qu'il faut corriger
  for (const c of equipe || []) {
    const dernieres = sesTaches(c).slice(-3)
    const non = dernieres.filter(t => t.avis === 'pasbien').length
    if (non >= 2) {
      liste.push({
        cle: 'fiche', zone: c.zone, fichier: c.fichier,
        texte: `${non} réponses à revoir sur les ${dernieres.length} dernières de ${c.nom}. Ce n'est pas sa faute, c'est sa fiche : corrigeons-la.`,
      })
    }
  }

  // 2. beaucoup de petites tâches d'affilée : chacune paie son « démarrage »
  for (const c of equipe || []) {
    const jour = sesTaches(c).filter(t => ici - date(t) < JOUR)
    for (let i = 0; i + 2 < jour.length; i++) {
      const paquet = jour.slice(i, i + 3)
      if (date(paquet[2]) - date(paquet[0]) <= 30 * MINUTE && paquet.every(t => (t.ecrit || 0) < 400)) {
        const entree = Math.min(...paquet.map(t => t.lu || t.jetons || 0))
        liste.push({
          cle: 'regrouper', zone: c.zone, fichier: c.fichier, entree,
          texte: `Tu as posté ${paquet.length} petites lettres à ${c.nom} en moins d'une demi-heure. Chacune lui fait lire environ ${Math.round(entree).toLocaleString('fr-FR')} tokens rien que pour démarrer : regroupe-les en une seule.`,
        })
        break
      }
    }
  }

  // 3. un collègue sur Sonnet à qui tout réussit : Haiku suffirait peut-être
  for (const c of equipe || []) {
    if (c.modele !== 'sonnet') continue
    const siennes = sesTaches(c)
    const oui = siennes.filter(t => t.avis === 'bien').length
    if (siennes.length >= 3 && oui >= 2 && !siennes.some(t => t.avis === 'pasbien')) {
      liste.push({
        cle: 'haiku', zone: c.zone, fichier: c.fichier,
        texte: `${c.nom} brûle une grande flamme (Sonnet) et tout se passe bien. Essaie la balance, depuis sa fiche : sur une même question, la petite flamme (Haiku) a coûté 10 à 32 fois moins.`,
      })
    }
  }

  // 4. des tâches très espacées : la mémoire de la tâche d'avant est perdue
  const recentes = taches.slice(-6)
  let espacees = 0
  for (let i = 1; i < recentes.length; i++) if (date(recentes[i]) - date(recentes[i - 1]) > HEURE) espacees++
  if (recentes.length >= 4 && espacees >= 3) {
    liste.push({
      cle: 'enchainer',
      texte: 'Tes lettres sont souvent espacées de plus d\'une heure. Juste après une réponse, Claude garde encore une partie de ses consignes en mémoire : postées à la suite, elles coûtent 35 à 60 % de moins.',
    })
  }
  return liste
}

module.exports = { duJour, habitude, comparer, conseils }
