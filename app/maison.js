// OpenSpace 3 — l'open space : ce que le jeu retient, en plus des fiches.
// Processus principal UNIQUEMENT.
//
//   .openspace-maison.json      réglages, décor, allures, souvenirs
//   .openspace-courrier/<id>.json   chaque note et sa réponse, en entier
//
// Écriture « prudente » : on écrit à côté, on garde l'ancienne version, puis on
// échange. Une coupure de courant ne peut plus effacer le fichier.
'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { dansRacine } = require('./arborescence')
const J = require('./jeu-donnees')

const FICHIER = '.openspace-maison.json'
const COURRIER = '.openspace-courrier'
const RECUS = 'Documents reçus'
const MAX_LETTRES = 500
const MAX_DOCUMENT = 20 * 1024 * 1024

// ---------------------------------------------------------------------------
//  Écrire et relire sans rien perdre
// ---------------------------------------------------------------------------

function ecrirePrudemment(cible, texte) {
  const tmp = cible + '.nouveau'
  fs.writeFileSync(tmp, texte, 'utf8')
  if (fs.existsSync(cible)) fs.copyFileSync(cible, cible + '.avant')
  fs.renameSync(tmp, cible)
}

/** Lit un JSON ; s'il est abîmé, reprend la version d'avant. `valide` dit s'il est utilisable. */
function lireJson(cible, valide = Boolean) {
  for (const f of [cible, cible + '.avant']) {
    try {
      const j = JSON.parse(fs.readFileSync(f, 'utf8'))
      if (valide(j)) return j
    } catch { /* absent ou abîmé : on essaie la version d'avant */ }
  }
  return null
}

// ---------------------------------------------------------------------------
//  Les réglages et le décor
// ---------------------------------------------------------------------------

const TEINTES = Object.keys(J.TEINTES)
const ACCESSOIRES = J.ACCESSOIRES.map(([c]) => c)
const SOUVENIRS = new Set(J.SOUVENIRS.map(s => s.cle))
const objet = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}
const cleSure = k => typeof k === 'string' && k.length < 120 && !['__proto__', 'constructor', 'prototype'].includes(k)

const allureSure = a => ({
  teinte: TEINTES.includes(objet(a).teinte) ? a.teinte : 'ocre',
  accessoire: ACCESSOIRES.includes(objet(a).accessoire) ? a.accessoire : 'rien',
})

/** Une allure stable pour un collègue qui n'en a pas (une fiche faite à la main, par exemple). */
function allureParDefaut(id) {
  let h = 7
  for (const c of String(id)) h = (h * 31 + c.codePointAt(0)) >>> 0
  return { teinte: TEINTES[h % TEINTES.length], accessoire: ACCESSOIRES[(h >>> 5) % ACCESSOIRES.length] }
}

function normaliser(brut) {
  const b = objet(brut), r = objet(b.reglages)
  const volume = (v, d) => typeof v === 'number' && v >= 0 && v <= 1 ? v : d
  const m = {
    version: 1,
    reglages: {
      reserve: J.RESERVES.includes(r.reserve) ? r.reserve : 0,
      sons: volume(r.sons, 0.7), musique: volume(r.musique, 0.4),
      calme: r.calme === true,
      visite: r.visite !== false, // le fil des étapes, en haut : jusqu'à la fin, ou jusqu'à ce qu'on le range
      guidage: ['guide', 'ensemble', 'pilote'].includes(r.guidage) ? r.guidage : '', // jusqu'où Clawd décide ; vide = pas encore choisi
    },
    ambiances: {}, allures: {}, souvenirs: {}, quota: null,
  }
  for (const [k, v] of Object.entries(objet(b.ambiances))) if (cleSure(k) && J.AMBIANCES[v]) m.ambiances[k] = v
  for (const [k, v] of Object.entries(objet(b.allures))) if (cleSure(k)) m.allures[k] = allureSure(v)
  for (const [k, v] of Object.entries(objet(b.souvenirs))) if (SOUVENIRS.has(k)) m.souvenirs[k] = String(v).slice(0, 30)
  const q = objet(b.quota)
  if (typeof q.session === 'number') {
    m.quota = { session: q.session, semaine: typeof q.semaine === 'number' ? q.semaine : null, retour: Number(q.retour) || 0, vu: String(q.vu || '').slice(0, 30) }
  }
  return m
}

const lire = racine => normaliser(lireJson(dansRacine(racine, FICHIER)))
function ecrire(racine, m) {
  const net = normaliser(m)
  ecrirePrudemment(dansRacine(racine, FICHIER), JSON.stringify(net, null, 2))
  return net
}
/** Lit, change, réécrit. */
function changer(racine, fonction) {
  const m = lire(racine)
  fonction(m)
  return ecrire(racine, m)
}

const regler = (racine, r) => changer(racine, m => { Object.assign(m.reglages, objet(r)) })
const decorer = (racine, zone, ambiance) => changer(racine, m => { if (cleSure(zone) && J.AMBIANCES[ambiance]) m.ambiances[zone] = ambiance })
const habiller = (racine, id, allure) => changer(racine, m => { if (cleSure(id)) m.allures[id] = allureSure(allure) })

/** Pose un souvenir sur l'étagère. Rend true seulement la première fois. */
function decouvrir(racine, cle, date = new Date().toISOString()) {
  if (!SOUVENIRS.has(cle) || lire(racine).souvenirs[cle]) return false
  changer(racine, m => { m.souvenirs[cle] = date })
  return true
}

// ---------------------------------------------------------------------------
//  Le courrier : la note ET la réponse, gardées sur l'ordinateur
// ---------------------------------------------------------------------------

/** Un identifiant de tâche → un nom de fichier sûr (les « : » sont interdits sous Windows). */
const nomLettre = id => String(id).replace(/[^\w-]/g, '-').slice(0, 80) + '.json'

function garderLettre(racine, lettre) {
  const d = dansRacine(racine, COURRIER)
  fs.mkdirSync(d, { recursive: true })
  fs.writeFileSync(path.join(d, nomLettre(lettre.id)), JSON.stringify(lettre, null, 2), 'utf8')
  const toutes = fs.readdirSync(d).filter(f => f.endsWith('.json')).sort()
  for (const f of toutes.slice(0, Math.max(0, toutes.length - MAX_LETTRES))) fs.rmSync(path.join(d, f), { force: true })
}

function lireLettre(racine, id) {
  try {
    const l = JSON.parse(fs.readFileSync(path.join(dansRacine(racine, COURRIER), nomLettre(id)), 'utf8'))
    return l && l.id === id ? l : null
  } catch { return null }
}

function marquerLue(racine, id) {
  const l = lireLettre(racine, id)
  if (l && !l.lue) { l.lue = true; garderLettre(racine, l) }
  return Boolean(l)
}

/** Toutes les notes, la plus récente d'abord. */
function lireCourrier(racine) {
  let noms = []
  const d = dansRacine(racine, COURRIER)
  try { noms = fs.readdirSync(d).filter(f => f.endsWith('.json')) } catch { return [] }
  const l = []
  for (const f of noms) {
    try {
      const x = JSON.parse(fs.readFileSync(path.join(d, f), 'utf8'))
      if (x && typeof x.id === 'string' && nomLettre(x.id) === f) l.push(x)
    } catch { /* une note abîmée n'empêche pas de lire les autres */ }
  }
  return l.sort((a, b) => String(b.date).localeCompare(String(a.date)))
}

// ---------------------------------------------------------------------------
//  Joindre un document : une COPIE, rangée dans la zone du collègue
// ---------------------------------------------------------------------------

// Ce que Claude Code sait lire directement (texte, code, PDF, images)
const LISIBLES = /\.(txt|md|csv|tsv|json|xml|ya?ml|html?|css|js|ts|py|c|h|cpp|hpp|java|php|sql|sh|ps1|log|ini|tex|pdf|png|jpe?g|gif|webp)$/i

function recevoirDocument(dossierPiece, source) {
  const s = fs.statSync(source)
  if (!s.isFile()) return { ok: false, raison: 'fichier' }
  if (s.size > MAX_DOCUMENT) return { ok: false, raison: 'gros' }
  if (!LISIBLES.test(source)) return { ok: false, raison: 'format' }
  const d = path.join(dossierPiece, RECUS)
  fs.mkdirSync(d, { recursive: true })
  const { name, ext } = path.parse(source)
  let nom = name + ext
  // jamais d'écrasement : si le nom est pris, on numérote
  for (let i = 2; ; i++) {
    try { fs.copyFileSync(source, path.join(d, nom), fs.constants.COPYFILE_EXCL); break } catch (e) {
      if (e.code !== 'EEXIST') throw e
      if (fs.readFileSync(source).equals(fs.readFileSync(path.join(d, nom)))) break // le même document : on le réutilise
      nom = `${name} (${i})${ext}`
    }
  }
  return { ok: true, nom, relatif: RECUS + '/' + nom }
}

// Ouvrir d'un clic, seulement ce qui ne peut pas s'exécuter. Le reste : on montre où il est.
const OUVRABLES = /\.(txt|md|csv|pdf|png|jpe?g|gif|webp|docx|xlsx|pptx|odt)$/i
const peutSouvrir = f => OUVRABLES.test(String(f))
/** Un texte du bureau, à lire dans l'appli. { ok, nom, texte } ou { ok: false, raison }. */
const MAX_LECTURE = 200_000
function lireTexte(cible) {
  if (!/\.(md|txt)$/i.test(String(cible))) return { ok: false, raison: 'format' }
  let s; try { s = fs.statSync(cible) } catch { return { ok: false, raison: 'absent' } }
  if (!s.isFile()) return { ok: false, raison: 'absent' }
  if (s.size > MAX_LECTURE) return { ok: false, raison: 'gros' }
  return { ok: true, nom: path.basename(cible), texte: fs.readFileSync(cible, 'utf8').replace(/^\uFEFF/, '') }
}
/** Une page fabriquée par un collègue : elle s'ouvre dans le navigateur, mais après un vrai oui. */
const estPage = f => /\.html?$/i.test(String(f))

module.exports = {
  FICHIER, COURRIER, RECUS, ecrirePrudemment, lireJson, lire, regler, decorer, habiller, decouvrir, changer,
  allureSure, allureParDefaut, garderLettre, lireLettre, lireCourrier, marquerLue, recevoirDocument, peutSouvrir, estPage, lireTexte,
}
