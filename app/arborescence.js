// OpenSpace — transforme les réponses de l'accueil en dossiers et fichiers.
// Utilisé UNIQUEMENT par le processus principal : la page n'écrit jamais.
//
// Règles de sécurité :
//  - les réponses de la page sont revalidées ici (on ne lui fait pas confiance)
//  - aucun chemin ne sort du dossier racine
//  - un fichier existant n'est JAMAIS écrasé : on ne remplace que le bloc
//    entre nos repères, ou on l'ajoute à la fin
'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { CHANTIERS, AIDES, NIVEAUX, STYLES, MAX_AUTRE } = require('./accueil-donnees')

const PROFIL = ['<!-- openspace:profil -->', '<!-- /openspace:profil -->']
const CHANTIER = ['<!-- openspace:chantier -->', '<!-- /openspace:chantier -->']
const FICHIER_ETAT = '.openspace.json'

const NOMS_DOSSIERS = {
  etudes: 'Études',
  travail: 'Travail',
  perso: 'Projet perso',
  emploi: 'Recherche d\'emploi',
}

const RESERVES = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$|^claude\.md$/i
const MAX_PIECES = 12
const MAX_PRECISION = 160

// ---------------------------------------------------------------------------
//  Nettoyage des réponses
// ---------------------------------------------------------------------------

/** Une ligne de texte sûre : pas de retour à la ligne, pas de repère HTML. */
function ligne(v, max) {
  return String(typeof v === 'string' ? v : '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/<!--|-->/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}

/** Un nom de dossier valable sur Windows comme sur Mac, ou null. */
function nomDossierSur(v) {
  const nom = ligne(v, MAX_AUTRE)
    .replace(/[<>:"/\\|?*]/g, '')
    .replace(/[. ]+$/, '')
    .trim()
  if (!nom || nom === '.' || nom === '..' || RESERVES.test(nom)) return null
  return nom
}

/** Le dossier d'un bureau : « Jardin : nord/sud » devient « Jardin - nord - sud ». Rien de caché, rien de réservé. */
function dossierDe(nom) {
  const d = nomDossierSur(ligne(nom, MAX_AUTRE).replace(/\s*[/\\|:]+\s*/g, ' - ').replace(/^[\s-]+|[\s-]+$/g, ''))
  return d && !d.startsWith('.') ? d : null
}
const memeDossier = (a, b) => a.normalize('NFC').toLowerCase() === b.normalize('NFC').toLowerCase()
/** Un bureau connu garde sa clé (donc son décor) ; les autres en reçoivent une nouvelle. */
function cleDe(dossier, prises) {
  const connue = Object.entries(NOMS_DOSSIERS).find(([c, d]) => memeDossier(d, dossier) && !prises.includes(c))
  if (connue) return connue[0]
  let n = 1
  while (prises.includes('piece' + n)) n++
  return 'piece' + n
}
/** Les bureaux tapés librement à l'arrivée : des noms sûrs, sans doublon, douze au plus. */
function bureauxSurs(v) {
  const liste = []
  v.slice(0, 60).forEach((b, rang) => {
    const o = b && typeof b === 'object' ? b : {}, dossier = dossierDe(o.nom)
    if (!dossier || liste.length >= MAX_PIECES || liste.some(x => memeDossier(x.dossier, dossier))) return
    liste.push({ rang, cle: cleDe(dossier, liste.map(x => x.cle)), nom: ligne(o.nom, MAX_AUTRE), dossier, description: ligne(o.description, 200) })
  })
  return liste
}

const parmi = (liste, v) => liste.some(([cle]) => cle === v) ? v : ''
const cochees = (liste, v) =>
  Array.isArray(v) ? liste.map(([cle]) => cle).filter(cle => v.includes(cle)) : []

/** Revalide tout ce qui vient de la page. Renvoie des réponses propres. */
function normaliser(brut) {
  const r = brut && typeof brut === 'object' ? brut : {}
  // deux façons de répondre : des bureaux tapés librement, ou (avant la 3.1) des cases cochées
  const bureaux = Array.isArray(r.bureaux) ? bureauxSurs(r.bureaux) : null
  const chantiers = bureaux ? [] : cochees(CHANTIERS, r.chantiers)
  const descriptions = {}
  const source = r.descriptions && typeof r.descriptions === 'object' ? r.descriptions : {}
  for (const cle of chantiers) descriptions[cle] = ligne(source[cle], 200)
  for (const b of bureaux || []) descriptions[b.cle] = b.description

  return {
    prenom: ligne(r.prenom, 40),
    niveau: parmi(NIVEAUX, r.niveau),
    precision: ligne(r.precision, MAX_PRECISION),
    bureaux,
    chantiers,
    chantierAutre: chantiers.includes('autre') ? ligne(r.chantierAutre, MAX_AUTRE) : '',
    descriptions,
    aides: cochees(AIDES, r.aides),
    aideAutre: Array.isArray(r.aides) && r.aides.includes('autre') ? ligne(r.aideAutre, MAX_AUTRE) : '',
    style: parmi(STYLES, r.style),
  }
}

/** La liste des bureaux : clé, nom affiché, nom du dossier. Sans doublon. */
function pieces(r) {
  if (r.bureaux) return r.bureaux.map(({ cle, nom, dossier }) => ({ cle, nom, dossier }))
  const vus = new Set()
  const liste = []
  for (const cle of r.chantiers) {
    const dossier = cle === 'autre'
      ? (nomDossierSur(r.chantierAutre) || 'Autre')
      : NOMS_DOSSIERS[cle]
    if (vus.has(dossier.toLowerCase())) continue
    vus.add(dossier.toLowerCase())
    liste.push({ cle, nom: dossier, dossier })
  }
  return liste
}

// ---------------------------------------------------------------------------
//  Le contenu des fichiers — court exprès : Claude le relit à chaque message
// ---------------------------------------------------------------------------

const PHRASE_NIVEAU = {
  jamais: 'Je débute avec l\'IA : explique chaque mot technique simplement.',
  unpeu: 'J\'ai déjà un peu utilisé l\'IA.',
  souvent: 'J\'utilise souvent l\'IA : inutile de m\'expliquer les bases.',
}

const PHRASE_STYLE = {
  direct: 'Je préfère des réponses droit au but.',
  exemples: 'Je préfère un exemple concret avant l\'explication.',
  detail: 'Je préfère des explications détaillées.',
}

function blocProfil(r) {
  const lignes = []
  if (r.prenom) lignes.push(`- Je m'appelle ${r.prenom}.`)
  if (r.niveau) lignes.push(`- ${PHRASE_NIVEAU[r.niveau]}`)
  if (r.style) lignes.push(`- ${PHRASE_STYLE[r.style]}`)
  if (r.precision) lignes.push(`- À savoir : ${r.precision}`)
  const p = r.pieces || pieces(r) // les bureaux ajoutés après l'accueil comptent aussi
  if (p.length) {
    lignes.push(`- Mes chantiers : ${p.map(x => x.nom).join(', ')}. ` +
      'Chacun a son dossier ici, avec son propre CLAUDE.md.')
  }
  if (!lignes.length) lignes.push('- (à compléter avec Clawd)')

  return [PROFIL[0], '## Qui je suis', ...lignes, PROFIL[1]].join('\n')
}

/** Un bureau remis en place sans nouvelle phrase garde celle qui était déjà dans son dossier. */
const garderPhrase = (existant, description) => !description && existant.includes(CHANTIER[0])

function blocChantier(piece, description) {
  return [
    CHANTIER[0],
    `## Chantier : ${piece.nom}`,
    `Ce que j'y fais : ${description || 'à préciser.'}`,
    CHANTIER[1],
  ].join('\n')
}

/**
 * Remplace notre bloc s'il existe déjà, sinon l'ajoute à la fin.
 * Tout le reste du fichier est conservé tel quel.
 */
function fusionner(existant, bloc, [debut, fin]) {
  const i = existant.indexOf(debut)
  const j = existant.indexOf(fin)
  if (i >= 0 && j > i) {
    return existant.slice(0, i) + bloc + existant.slice(j + fin.length)
  }
  if (!existant.trim()) return bloc + '\n'
  return existant.replace(/\s*$/, '') + '\n\n' + bloc + '\n'
}

// ---------------------------------------------------------------------------
//  Le plan, puis l'écriture
// ---------------------------------------------------------------------------

/** Ce qui SERAIT écrit. Ne touche pas au disque : sert à l'aperçu. */
function planifier(brut) {
  const r = normaliser(brut)
  const p = pieces(r)
  const fichiers = [{ chemin: 'CLAUDE.md', bloc: blocProfil(r), reperes: PROFIL }]
  for (const piece of p) {
    fichiers.push({
      chemin: path.join(piece.dossier, 'CLAUDE.md'),
      bloc: blocChantier(piece, r.descriptions[piece.cle]),
      reperes: CHANTIER,
      sansPhrase: !r.descriptions[piece.cle],
    })
  }
  const etat = {
    version: 1,
    prenom: r.prenom,
    niveau: r.niveau,
    style: r.style,
    precision: r.precision,
    pieces: p,
    aides: r.aides,
    aideAutre: r.aideAutre,
  }
  // pour chaque bureau tapé, sa clé ; rien si son nom ne peut pas servir (vide, en double…)
  const cles = []
  for (const b of r.bureaux || []) { while (cles.length < b.rang) cles.push(''); cles.push(b.cle) }
  return { reponses: r, pieces: p, cles, fichiers, etat }
}

/** Un chemin garanti à l'intérieur de la racine, sinon une erreur. */
function dansRacine(racine, relatif) {
  const base = path.resolve(racine)
  const cible = path.resolve(base, relatif)
  if (cible !== base && !cible.startsWith(base + path.sep)) {
    throw new Error('chemin hors du dossier OpenSpace : ' + relatif)
  }
  return cible
}

/** Écrit l'arborescence. Renvoie ce qui a été fait, fichier par fichier. */
function creer(racine, brut, jour) {
  const plan = planifier(brut)
  fs.mkdirSync(dansRacine(racine, '.'), { recursive: true })

  const fait = []
  for (const f of plan.fichiers) {
    const cible = dansRacine(racine, f.chemin)
    fs.mkdirSync(path.dirname(cible), { recursive: true })
    const existe = fs.existsSync(cible)
    const avant = existe ? fs.readFileSync(cible, 'utf8') : ''
    if (f.sansPhrase && garderPhrase(avant, '')) { fait.push({ chemin: f.chemin, action: 'gardé' }); continue }
    fs.writeFileSync(cible, fusionner(avant, f.bloc, f.reperes), 'utf8')
    fait.push({ chemin: f.chemin, action: existe ? 'complété' : 'créé' })
  }

  const etat = { ...plan.etat, cree: jour }
  fs.writeFileSync(dansRacine(racine, FICHIER_ETAT), JSON.stringify(etat, null, 2), 'utf8')
  return { fait, etat }
}

/** L'état sauvegardé, ou null si l'œuf n'a jamais éclos ici. */
function lireEtat(racine) {
  try {
    const brut = JSON.parse(fs.readFileSync(dansRacine(racine, FICHIER_ETAT), 'utf8'))
    if (!brut || brut.version !== 1 || !Array.isArray(brut.pieces)) return null
    return brut
  } catch {
    return null
  }
}

const ecrireEtat = (racine, etat) =>
  fs.writeFileSync(dansRacine(racine, FICHIER_ETAT), JSON.stringify(etat, null, 2), 'utf8')

function ecrireBloc(racine, chemin, bloc, reperes) {
  const cible = dansRacine(racine, chemin)
  fs.mkdirSync(path.dirname(cible), { recursive: true })
  const avant = fs.existsSync(cible) ? fs.readFileSync(cible, 'utf8') : ''
  fs.writeFileSync(cible, fusionner(avant, bloc, reperes), 'utf8')
}

/** Retire un bloc à nous, et lui seul : le reste du fichier ne bouge pas. */
function retirerBloc(racine, chemin, [debut, fin]) {
  const cible = dansRacine(racine, chemin)
  const t = fs.existsSync(cible) ? fs.readFileSync(cible, 'utf8') : '', i = t.indexOf(debut), j = t.indexOf(fin)
  if (i < 0 || j < i) return false
  const avant = t.slice(0, i).replace(/\s*$/, ''), apres = t.slice(j + fin.length).replace(/^\s*/, '')
  fs.writeFileSync(cible, [avant, apres].filter(Boolean).join('\n\n') + (apres ? '' : '\n'), 'utf8')
  return true
}

/** La clé et le nom qu'aurait un bureau, s'il était installé maintenant. Rien n'est écrit. */
function futur(racine, nom) {
  const etat = lireEtat(racine), dossier = dossierDe(nom), la = etat ? etat.pieces : []
  if (!dossier) return { ok: false, raison: 'nom' }
  if (la.some(p => memeDossier(p.dossier, dossier))) return { ok: false, raison: 'existe' }
  if (la.length >= MAX_PIECES) return { ok: false, raison: 'plein' }
  return { ok: true, cle: cleDe(dossier, la.map(p => p.cle)), nom: ligne(nom, MAX_AUTRE), dossier }
}

/** Installe un bureau : un dossier, son CLAUDE.md, et une ligne dans le profil. */
function ajouterPiece(racine, nom, description) {
  const etat = lireEtat(racine)
  if (!etat) return { ok: false, raison: 'etat' }
  if (etat.pieces.length >= MAX_PIECES) return { ok: false, raison: 'plein' }
  const dossier = dossierDe(nom)
  if (!dossier) return { ok: false, raison: 'nom' }
  if (etat.pieces.some(p => memeDossier(p.dossier, dossier))) return { ok: false, raison: 'existe' }
  const piece = { cle: cleDe(dossier, etat.pieces.map(p => p.cle)), nom: ligne(nom, MAX_AUTRE), dossier }
  etat.pieces.push(piece)
  const fiche = path.join(dossier, 'CLAUDE.md'), phrase = ligne(description, 200), deja = dansRacine(racine, fiche)
  if (!garderPhrase(fs.existsSync(deja) ? fs.readFileSync(deja, 'utf8') : '', phrase)) ecrireBloc(racine, fiche, blocChantier(piece, phrase), CHANTIER)
  ecrireBloc(racine, 'CLAUDE.md', blocProfil(etat), PROFIL)
  ecrireEtat(racine, etat)
  return { ok: true, piece, etat }
}

/** La phrase d'un bureau, relue dans son CLAUDE.md (on a pu aussi la changer à la main). */
function phraseDe(racine, piece) {
  try {
    const t = fs.readFileSync(dansRacine(racine, path.join(piece.dossier, 'CLAUDE.md')), 'utf8')
    const m = t.slice(Math.max(0, t.indexOf(CHANTIER[0])), t.indexOf(CHANTIER[1])).match(PHRASE)
    return m && m[1].trim() !== 'à préciser.' ? ligne(m[1], 200) : ''
  } catch { return '' }
}
const PHRASE = /^Ce que j'y fais : (.*)$/m

/** Change le nom affiché ou la phrase d'un bureau. Son dossier garde son nom : aucun fichier ne bouge. */
function modifierPiece(racine, cle, brut) {
  const etat = lireEtat(racine), piece = etat && etat.pieces.find(p => p.cle === cle)
  if (!piece) return { ok: false, raison: 'bureau' }
  const b = brut && typeof brut === 'object' ? brut : {}
  const nom = typeof b.nom === 'string' ? ligne(b.nom, MAX_AUTRE) : piece.nom
  if (!dossierDe(nom)) return { ok: false, raison: 'nom' }
  if (etat.pieces.some(p => p !== piece && p.nom.toLowerCase() === nom.toLowerCase())) return { ok: false, raison: 'existe' }
  const phrase = typeof b.description === 'string' ? ligne(b.description, 200) : phraseDe(racine, piece)
  piece.nom = nom
  // deux lignes changent, le reste du bloc (complété à la main, peut-être) reste tel quel
  const fiche = path.join(piece.dossier, 'CLAUDE.md'), cible = dansRacine(racine, fiche)
  const t = fs.existsSync(cible) ? fs.readFileSync(cible, 'utf8') : '', i = t.indexOf(CHANTIER[0]), j = t.indexOf(CHANTIER[1])
  let bloc = blocChantier(piece, phrase)
  if (i >= 0 && j > i && PHRASE.test(t.slice(i, j)) && /^## Chantier : .*$/m.test(t.slice(i, j))) {
    const [titre, dit] = bloc.split('\n').slice(1)
    bloc = t.slice(i, j).replace(/^## Chantier : .*$/m, () => titre).replace(PHRASE, () => dit) + CHANTIER[1]
  }
  ecrireBloc(racine, fiche, bloc, CHANTIER)
  ecrireBloc(racine, 'CLAUDE.md', blocProfil(etat), PROFIL)
  ecrireEtat(racine, etat)
  return { ok: true, piece, phrase }
}

/** Retire un bureau : il quitte l'open space, son dossier et ses fichiers restent. */
function fermerPiece(racine, cle) {
  const etat = lireEtat(racine)
  const piece = etat && etat.pieces.find(p => p.cle === cle)
  if (!piece) return { ok: false, raison: 'zone' }
  etat.pieces = etat.pieces.filter(p => p !== piece)
  ecrireBloc(racine, 'CLAUDE.md', blocProfil(etat), PROFIL)
  ecrireEtat(racine, etat)
  return { ok: true, etat, dossier: piece.dossier }
}

/** Change le prénom, le niveau ou la façon d'expliquer, sans toucher aux bureaux. */
function modifierProfil(racine, brut) {
  const etat = lireEtat(racine)
  if (!etat) return { ok: false, raison: 'etat' }
  const b = brut && typeof brut === 'object' ? brut : {}
  if (typeof b.prenom === 'string') etat.prenom = ligne(b.prenom, 40)
  if (parmi(NIVEAUX, b.niveau)) etat.niveau = b.niveau
  if (parmi(STYLES, b.style)) etat.style = b.style
  if (typeof b.precision === 'string') etat.precision = ligne(b.precision, MAX_PRECISION)
  ecrireBloc(racine, 'CLAUDE.md', blocProfil(etat), PROFIL)
  ecrireEtat(racine, etat)
  return { ok: true, etat }
}

module.exports = {
  ajouterPiece, modifierPiece, phraseDe, fermerPiece, modifierProfil, futur, ecrireBloc, retirerBloc, MAX_PIECES,
  normaliser, pieces, planifier, creer, lireEtat, fusionner, nomDossierSur,
  dansRacine, PROFIL, CHANTIER, FICHIER_ETAT,
}
