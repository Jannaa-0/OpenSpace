// OpenSpace — les projets : une idée, un plan, et des étapes qu'on coche.
// Utilisé UNIQUEMENT par le processus principal.
//
//   .openspace-projets.json          le plan de chaque bureau, et où il en est
//   <bureau>/CLAUDE.md               un court bloc : le but, les étapes
//   <bureau>/Étapes/1 - ….md         la réponse d'un collègue, une fois validée
//
// Un collègue oublie tout entre deux notes. C'est donc OpenSpace qui se
// souvient : à chaque étape, il lui rend le but, les réponses de la personne et
// le résultat des étapes dont il a besoin.
//
// Un projet suit le DOSSIER de son bureau (jamais sa clé, qui peut resservir).
// Rien n'avance sans un clic, et rien n'est jamais effacé : un projet rangé
// garde ses fichiers.
'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { dansRacine, nomDossierSur, ecrireBloc, retirerBloc } = require('./arborescence')
const agents = require('./agents')
const maison = require('./maison')
const chef = require('./chef')

const FICHIER = '.openspace-projets.json'
const PROJET = ['<!-- openspace:projet -->', '<!-- /openspace:projet -->']
const RANGEMENT = 'Étapes'
const POSTES = 5            // cinq collègues par bureau, comme dans la scène
const MAX_REPONSE = 2000    // ce que la personne écrit à la fin d'une étape
const MAX_PROJETS = 80
const PART = 6000           // ce qu'on redonne d'une étape, au plus
const TOTAL = 16_000        // … et de toutes les étapes réunies

const { ligne } = agents
const objet = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}
const liste = v => Array.isArray(v) ? v : []
const memeDossier = (a, b) => String(a).normalize('NFC').toLowerCase() === String(b).normalize('NFC').toLowerCase()

// ---------------------------------------------------------------------------
//  Lire et écrire
// ---------------------------------------------------------------------------

function etapeSure(e) {
  const o = objet(e)
  return {
    id: /^e\d{1,4}$/.test(o.id) ? o.id : '', titre: ligne(o.titre, 80), qui: ligne(o.qui, 60) || 'toi', quoi: ligne(o.quoi, 200), note: chef.bloc(o.note, chef.MAX_NOTE),
    avec: liste(o.avec).filter(x => /^e\d{1,4}$/.test(x)), faite: ligne(o.faite, 30), passee: o.passee === true,
    texte: chef.bloc(o.texte, MAX_REPONSE), lettre: ligne(o.lettre, 60), fichiers: liste(o.fichiers).filter(f => typeof f === 'string').slice(0, 30), trace: ligne(o.trace, 200),
  }
}
function projetSur(p) {
  const o = objet(p), etapes = liste(o.etapes).map(etapeSure).filter(e => e.id && e.titre).slice(0, 40)
  if (!ligne(o.dossier, 60) || !etapes.length) return null
  return {
    id: ligne(o.id, 40), dossier: ligne(o.dossier, 60), idee: ligne(o.idee, chef.MAX_IDEE), but: ligne(o.but, 220), source: ligne(o.source, 12),
    cree: ligne(o.cree, 30), touche: ligne(o.touche, 30), fini: ligne(o.fini, 30), range: ligne(o.range, 30),
    reponses: liste(o.reponses).map(objet).map(r => ({ question: ligne(r.question, 140), reponse: ligne(r.reponse, 200) })).filter(r => r.question && r.reponse).slice(0, 5),
    compteur: Math.max(Number(o.compteur) || 0, ...etapes.map(e => Number(e.id.slice(1)))), etapes,
  }
}
function lire(racine) {
  const j = maison.lireJson(dansRacine(racine, FICHIER), x => x && Array.isArray(x.projets))
  return j ? j.projets.map(projetSur).filter(Boolean) : []
}
/** Les plus vieux projets rangés laissent la place ; un projet ouvert ne disparaît jamais. */
function ecrire(racine, projets) {
  const trop = projets.length - MAX_PROJETS
  const garder = trop > 0 ? projets.filter((p, i) => !p.range || projets.slice(0, i).filter(x => x.range).length >= trop) : projets
  maison.ecrirePrudemment(dansRacine(racine, FICHIER), JSON.stringify({ version: 1, projets: garder }, null, 2))
}

const pieceDe = (etat, cle) => ((etat && etat.pieces) || []).find(p => p.cle === cle)
const ouvert = (projets, piece) => projets.find(p => !p.range && memeDossier(p.dossier, piece.dossier))
/** L'étape à faire maintenant : la première qui n'est pas cochée. */
const prochaine = p => p.etapes.find(e => !e.faite) || null

/** Ouvre le projet d'un bureau, le change, le réécrit, et met à jour son CLAUDE.md. */
function changer(racine, etat, cle, action, date = new Date().toISOString()) {
  const piece = pieceDe(etat, cle)
  if (!piece) return { ok: false, raison: 'bureau' }
  const tous = lire(racine), projet = ouvert(tous, piece)
  if (!projet) return { ok: false, raison: 'projet' }
  const r = action(projet, piece, date) || {}
  if (r.ok === false) return r
  projet.touche = date
  projet.fini = prochaine(projet) ? '' : projet.fini || date
  ecrire(racine, tous)
  raconter(racine, piece, projet)
  return { ok: true, projet, ...r }
}

// ---------------------------------------------------------------------------
//  Ce que les collègues savent du projet
// ---------------------------------------------------------------------------

const fait = e => e.passee ? ' (passée)' : e.faite ? ' (faite)' : ''
/** Le bloc du CLAUDE.md : court exprès, il est relu à chaque note. */
function raconter(racine, piece, projet) {
  const chemin = path.join(piece.dossier, 'CLAUDE.md')
  if (projet.range) return retirerBloc(racine, chemin, PROJET)
  ecrireBloc(racine, chemin, [
    PROJET[0], '## Le projet en cours',
    projet.idee && `- L'idée de départ : ${projet.idee}`,
    projet.but && `- Le but : ${projet.but}`,
    ...projet.reponses.map(r => `- ${r.question} ${r.reponse}`),
    `- Les étapes : ${projet.etapes.map((e, i) => `${i + 1}. ${e.titre}${fait(e)}`).join(' ; ')}`,
    PROJET[1],
  ].filter(Boolean).join('\n'), PROJET)
}

/** Ce qu'une étape a donné : le texte rangé, ou à défaut la lettre. */
function resultat(racine, piece, e) {
  if (e.qui === 'toi') return e.texte
  if (e.trace) { try { return fs.readFileSync(dansRacine(dansRacine(racine, piece.dossier), e.trace), 'utf8').replace(/^# .*\n+/, '') } catch { /* déplacé ou supprimé : il reste la lettre */ } }
  const l = e.lettre && maison.lireLettre(racine, e.lettre)
  return l ? String(l.reponse || '') : ''
}

/** Ce que la personne a écrit elle-même, et qui compte pour cette étape. Jamais le texte d'une IA. */
const paroles = (projet, e) => [projet.idee, ...projet.reponses.map(r => r.reponse), ...projet.etapes.filter(x => x.qui === 'toi' && e.avec.includes(x.id)).map(x => x.texte)].join('\n')

const couper = (t, max) => t.length > max ? t.slice(0, max).replace(/\s+\S*$/, '') + '\n(la suite est dans le fichier)' : t

/** La note d'une étape, telle que le collègue la reçoit : où on en est, ce qu'il lui faut, puis la note. */
function noteComplete(racine, etat, cle, id, demande) {
  const piece = pieceDe(etat, cle), projet = piece && ouvert(lire(racine), piece), e = projet && projet.etapes.find(x => x.id === id)
  if (!e) return demande
  const n = projet.etapes.indexOf(e) + 1
  let reste = TOTAL
  const parts = projet.etapes.filter(x => e.avec.includes(x.id) && x.faite && !x.passee).map(x => {
    const t = couper(resultat(racine, piece, x).trim(), Math.min(PART, reste)); reste = Math.max(0, reste - t.length)
    return [`--- Étape ${projet.etapes.indexOf(x) + 1} : ${x.titre} (${x.qui === 'toi' ? 'ma réponse' : 'travail d\'un collègue'}) ---`,
      x.fichiers.length > 0 && `Fichiers créés dans ce dossier : ${x.fichiers.join(', ')}`, t].filter(Boolean).join('\n')
  })
  return [
    `Nous suivons un plan, étape par étape. Tu fais l'étape ${n} sur ${projet.etapes.length} : « ${e.titre} ».${projet.but ? ` Le but du projet : ${projet.but}` : ''}`,
    'Personne ne peut te répondre pendant que tu travailles : va au bout en une seule fois. S\'il te manque une information, prends le choix le plus simple. Si tu crées ou modifies un fichier, ne me raconte pas tout ce qu\'il contient : dis-moi en cinq lignes au plus ce que tu as fait, et ce que je dois regarder.',
    ...(parts.length ? ['', 'Ce qui est déjà fait, et dont tu as besoin :', ...parts, '--- Fin des étapes d\'avant ---'] : []),
    '', 'Ma note :', demande,
  ].join('\n')
}

// ---------------------------------------------------------------------------
//  Commencer
// ---------------------------------------------------------------------------

const ACCES = { lire: ['lire'], ecrire: ['lire', 'ecrire'], web: ['lire', 'web'] }

/** Embauche l'équipe d'un plan. Rend nom → fiche ; si une fiche échoue, on défait celles qu'on vient d'écrire. */
function embaucherTous(racine, etat, cle, equipe) {
  const fiches = new Map(), ecrites = []
  try {
    for (const c of equipe) {
      let r = null, nom = c.nom
      for (let k = 2; k < 12; k++) {
        r = agents.embaucher(racine, etat, { zone: cle, nom, mission: c.mission, critere: c.critere, interdits: ['inventer'], niveau: c.reflechit ? 'reflechir' : 'executer', acces: ACCES[c.droit] || ACCES.lire, executant: 'claude' })
        if (r.ok || r.raison !== 'existe') break
        nom = `${c.nom.slice(0, 26)} ${k}` // quelqu'un porte déjà ce nom : le nouveau devient « Pixel 2 »
      }
      if (!r.ok) throw new Error('embauche impossible : ' + r.raison)
      ecrites.push(r.chemin)
      const fichier = path.basename(r.chemin, '.md')
      maison.habiller(racine, cle + '|' + fichier, { teinte: c.teinte, accessoire: c.accessoire })
      fiches.set(c.nom, fichier)
    }
  } catch (erreur) {
    for (const f of ecrites) fs.rmSync(dansRacine(racine, f), { force: true })
    throw erreur
  }
  return fiches
}

/** Les étapes d'un plan relu, prêtes à garder : les noms deviennent des fiches, les numéros des identifiants. */
function etapesDe(plan, fiches, equipe, projet, faites = []) {
  const id = new Map(faites.map((e, i) => [i + 1, e.id]))
  const neuves = plan.etapes.map((e, i) => {
    const garde = e.id && projet.etapes.some(x => x.id === e.id && !x.faite) && !plan.etapes.slice(0, i).some(x => x.id === e.id) ? e.id : 'e' + (++projet.compteur)
    id.set(faites.length + i + 1, garde)
    return { id: garde, titre: e.titre, qui: e.qui === 'toi' ? 'toi' : fiches.get(e.qui) || (equipe.find(c => c.nom === e.qui) || {}).fichier || 'toi', quoi: e.quoi, note: e.note, avec: e.avec, faite: '', passee: false, texte: '', lettre: '', fichiers: [], trace: '' }
  })
  for (const e of neuves) e.avec = e.avec.map(n => id.get(n)).filter(Boolean)
  return neuves
}

const equipeDe = (racine, etat, cle) => agents.lireEquipe(racine, etat).filter(c => c.zone === cle)

/** brut = { idee, reponses, source, plan } : tout est relu ici, d'où que ça vienne. */
function demarrer(racine, etat, cle, brut, date = new Date().toISOString()) {
  const piece = pieceDe(etat, cle), b = objet(brut)
  if (!piece) return { ok: false, raison: 'bureau' }
  const tous = lire(racine)
  if (ouvert(tous, piece)) return { ok: false, raison: 'existe' }
  const la = equipeDe(racine, etat, cle), r = chef.lirePlan(objet(b.plan), { equipe: la, places: POSTES - la.length })
  if (!r.ok) return r
  const projet = {
    id: date + '-' + Math.random().toString(36).slice(2, 7), dossier: piece.dossier, idee: ligne(b.idee, chef.MAX_IDEE), but: r.plan.but, source: ligne(b.source, 12),
    cree: date, touche: date, fini: '', range: '', reponses: liste(b.reponses), compteur: 0, etapes: [],
  }
  const fiches = embaucherTous(racine, etat, cle, r.plan.equipe)
  projet.etapes = etapesDe(r.plan, fiches, la, projet)
  const net = projetSur(projet)
  ecrire(racine, [...tous, net])
  raconter(racine, piece, net)
  return { ok: true, projet: net, embauches: [...fiches.values()].map(f => cle + '|' + f) }
}

// ---------------------------------------------------------------------------
//  Avancer
// ---------------------------------------------------------------------------

/** Range la réponse d'un collègue dans un vrai fichier, sans jamais en écraser un. */
function garderTrace(racine, piece, n, e, texte) {
  const base = dansRacine(racine, piece.dossier), d = dansRacine(base, RANGEMENT)
  const titre = nomDossierSur(`${n} - ${e.titre.replace(/[/\\:]+/g, ' ')}`) || `${n}`
  fs.mkdirSync(d, { recursive: true })
  for (let k = 1; k < 100; k++) {
    const nom = titre + (k > 1 ? ` (${k})` : '') + '.md'
    try { fs.writeFileSync(path.join(d, nom), `# ${e.titre}\n\n${texte.trim()}\n`, { encoding: 'utf8', flag: 'wx' }); return RANGEMENT + '/' + nom } catch (erreur) { if (erreur.code !== 'EEXIST') throw erreur }
  }
  return ''
}

/** Coche une étape : avec la réponse d'un collègue, ce que la personne a écrit, ou en la passant. */
function valider(racine, etat, cle, id, brut, date) {
  const b = objet(brut)
  return changer(racine, etat, cle, (projet, piece, quand) => {
    const e = projet.etapes.find(x => x.id === id)
    if (!e) return { ok: false, raison: 'etape' }
    if (e.faite) return { ok: false, raison: 'faite' }
    if (b.passee === true) e.passee = true
    else if (e.qui === 'toi') e.texte = chef.bloc(b.texte, MAX_REPONSE)
    else {
      const l = maison.lireLettre(racine, typeof b.lettre === 'string' ? b.lettre : '')
      if (!l || !l.ok || l.zone !== cle || l.etape !== e.id || l.projet !== projet.id) return { ok: false, raison: 'lettre' }
      e.lettre = l.id
      e.fichiers = liste(l.fichiers).filter(f => typeof f === 'string').slice(0, 30)
      if (!e.fichiers.length && String(l.reponse || '').trim()) e.trace = garderTrace(racine, piece, projet.etapes.indexOf(e) + 1, e, l.reponse)
    }
    e.faite = quand
  }, date)
}

/** On s'est trompé : l'étape redevient à faire. Ses fichiers restent. */
const rouvrir = (racine, etat, cle, id) => changer(racine, etat, cle, projet => {
  const e = projet.etapes.find(x => x.id === id)
  if (!e || !e.faite) return { ok: false, raison: 'etape' }
  Object.assign(e, { faite: '', passee: false })
})

/** Change la suite : ce qui est fait ne bouge pas. brut = { but, equipe, etapes } (les étapes qui restent). */
function modifier(racine, etat, cle, brut, date) {
  const la = equipeDe(racine, etat, cle)
  return changer(racine, etat, cle, projet => {
    const faites = projet.etapes.filter(e => e.faite), b = objet(brut), voulues = liste(b.etapes).map(objet)
    const r = chef.lirePlan(b, { equipe: la, faites: faites.length, places: POSTES - la.length })
    if (!r.ok) return r
    // la page dit quelle étape est laquelle : une réponse déjà reçue reste attachée à la sienne
    let k = 0
    for (const v of voulues) if (ligne(v.titre, 80).replace(/[.\s]+$/, '') && r.plan.etapes[k]) r.plan.etapes[k++].id = v.id
    const fiches = embaucherTous(racine, etat, cle, r.plan.equipe)
    projet.etapes = [...faites, ...etapesDe(r.plan, fiches, la, projet, faites)]
    if (r.plan.but) projet.but = r.plan.but
    return { embauches: [...fiches.values()].map(f => cle + '|' + f) }
  }, date)
}

/** Range un projet, fini ou non : le bureau est libre pour le suivant, les fichiers restent. */
const ranger = (racine, etat, cle, date) => changer(racine, etat, cle, (projet, _p, quand) => { projet.range = quand }, date)

/** Ce que la page montre : le projet ouvert de chaque bureau, et la réponse qui attend d'être lue. */
function pourLaPage(racine, etat, lettres = []) {
  const tous = lire(racine), r = {}
  for (const piece of (etat && etat.pieces) || []) {
    const p = ouvert(tous, piece); if (!p) continue
    const siennes = lettres.filter(x => x.projet === p.id)
    r[piece.cle] = { ...p, notes: siennes.length, jetons: siennes.reduce((n, x) => n + (Number(x.jetons) || 0), 0), etapes: p.etapes.map(e => {
      const l = e.faite ? null : siennes.find(x => x.etape === e.id && x.ok) // la plus récente d'abord
      return { ...e, attend: l ? l.id : '' }
    }) }
  }
  return r
}

module.exports = {
  FICHIER, PROJET, RANGEMENT, lire, prochaine, demarrer, valider, rouvrir, modifier, ranger, noteComplete, paroles, pourLaPage, ouvert, pieceDe, equipeDe,
}
