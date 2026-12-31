// OpenSpace — la fiche d'un collègue : la lire, la corriger après un 👎, la
// modifier, le renvoyer (et le réembaucher). Processus principal UNIQUEMENT.
//
// Idée pédagogique : un collègue se comporte comme le dit sa fiche. Quand il
// a mal travaillé, on ne le gronde pas : on corrige sa fiche, ligne par ligne,
// SANS IA (0 token), et on montre « avant / après ».
//
// Règles :
//  - le collègue est retrouvé sur le disque (agents.lireEquipe), jamais par
//    un chemin venu de la page
//  - avant chaque changement, l'ancienne fiche est gardée (on peut annuler)
//  - renvoyer ne supprime rien : la fiche part dans « anciens-collegues »,
//    hors de .claude/agents (Claude Code ne la charge donc plus)
'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { dansRacine } = require('./arborescence')
const A = require('./agents')
const E = require('./embauche-donnees')

const DOSSIER_ANCIENS = path.join('.claude', 'anciens-collegues')
const DOSSIER_VERSIONS = path.join('.claude', 'openspace-versions')
const MAX_VERSIONS = 10
const MAX_REGLES = 8

const T_MISSION = 'Ta mission'
const T_INTERDITS = 'Ce que tu ne fais jamais'
const T_CRITERE = 'C\'est bien fait quand'
const T_FACON = 'Ta façon de travailler'

// ---------------------------------------------------------------------------
//  Lire et réécrire une fiche, section par section
// ---------------------------------------------------------------------------

const lignesDe = texte => String(texte).replace(/\r\n/g, '\n').split('\n')

/** Où commence et finit le contenu d'une section « ## titre ». */
function bornes(lignes, titre) {
  const i = lignes.findIndex(l => l.trim() === '## ' + titre)
  if (i < 0) return null
  let j = i + 1
  while (j < lignes.length && !/^## /.test(lignes[j]) && !/^<!-- openspace:/.test(lignes[j])) j++
  let fin = j
  while (fin > i + 1 && lignes[fin - 1].trim() === '') fin--
  return { debut: i + 1, fin }
}

function lireSection(texte, titre) {
  const l = lignesDe(texte), b = bornes(l, titre)
  return b ? l.slice(b.debut, b.fin).map(x => x.trim()).filter(Boolean) : []
}

function ecrireSection(texte, titre, contenu) {
  const l = lignesDe(texte)
  const b = bornes(l, titre)
  if (b) {
    l.splice(b.debut, b.fin - b.debut, ...contenu)
    return l.join('\n')
  }
  // section absente : on l'ajoute avant « Ta façon de travailler », ou avant le repère final
  let i = l.findIndex(x => x.trim() === '## ' + T_FACON)
  if (i < 0) i = l.findIndex(x => /^<!-- openspace:/.test(x))
  if (i < 0) i = l.length
  l.splice(i, 0, '## ' + titre, ...contenu, '')
  return l.join('\n')
}

/** Une ligne de l'en-tête (entre les deux « --- »). */
function enTete(texte) {
  const m = String(texte).match(/^---\r?\n([\s\S]*?)\r?\n---/)
  return m ? m[1] : ''
}
function lireEntete(texte, cle) {
  return ((enTete(texte).match(new RegExp('^' + cle + ':\\s*(.*)$', 'm')) || [])[1] || '').trim()
}
function ecrireEntete(texte, cle, valeur) {
  const t = enTete(texte)
  const re = new RegExp('^' + cle + ':.*$', 'm')
  const nouveau = re.test(t) ? t.replace(re, () => cle + ': ' + valeur) : t + '\n' + cle + ': ' + valeur
  return String(texte).replace(t, () => nouveau)
}

const outilsDe = texte => lireEntete(texte, 'tools').split(',').map(s => s.trim()).filter(Boolean)
const sansTiret = l => l.replace(/^-\s*/, '')
const phrase = s => /[.!?»]$/.test(s) ? s : s + '.'

/** Ce que la page affiche : la fiche, en clair. */
function vue(texte) {
  const outils = outilsDe(texte)
  return {
    nom: (String(texte).match(A.REPERE_NOM) || [])[1] || lireEntete(texte, 'name'),
    mission: lireSection(texte, T_MISSION).join(' '),
    interdits: lireSection(texte, T_INTERDITS).map(sansTiret),
    critere: lireSection(texte, T_CRITERE).join(' '),
    facon: lireSection(texte, T_FACON).map(sansTiret),
    modele: lireEntete(texte, 'model') === 'sonnet' ? 'sonnet' : 'haiku',
    ecrit: outils.includes('Write') || outils.includes('Edit'),
    web: outils.includes('WebSearch') || outils.includes('WebFetch'),
    ia: (String(texte).match(/<!-- openspace:ia=([a-z]+) -->/) || [])[1] || 'claude',
  }
}

// Les lignes techniques de l'en-tête, dites en français
const NOM_OUTIL = {
  Read: 'lire', Glob: null, Grep: null, Write: 'créer des fichiers', Edit: 'modifier des fichiers',
  WebSearch: 'chercher sur le web', WebFetch: null, PowerShell: 'lancer des commandes', Bash: 'lancer des commandes',
}
function humain(l) {
  let m = l.match(/^tools:\s*(.*)$/)
  if (m) {
    const droits = [...new Set(m[1].split(',').map(s => s.trim()).map(o => o in NOM_OUTIL ? NOM_OUTIL[o] : o).filter(Boolean))]
    return 'Ses droits : ' + droits.join(', ')
  }
  m = l.match(/^model:\s*(\S+)/)
  if (m) return 'Son modèle : ' + (m[1] === 'sonnet' ? 'Sonnet' : 'Haiku')
  m = l.match(/^description:\s*(.*)$/)
  if (m) return 'Sa présentation pour Claude : ' + m[1].replace(/^"|"$/g, '')
  return l.replace(/^-\s*/, '')
}

/** Les lignes enlevées (−) et ajoutées (+), pour montrer « avant / après », en français. */
function ecart(avant, apres) {
  const a = lignesDe(avant).filter(l => l.trim()), b = lignesDe(apres).filter(l => l.trim())
  const reste = [...b]
  const moins = []
  for (const l of a) {
    const i = reste.indexOf(l)
    if (i >= 0) reste.splice(i, 1)
    else moins.push(l)
  }
  return [...moins.map(l => ({ signe: '-', ligne: humain(l) })), ...reste.map(l => ({ signe: '+', ligne: humain(l) }))]
}

// ---------------------------------------------------------------------------
//  Après un 👎 : « qu'est-ce qui n'allait pas ? » → une ligne de fiche
// ---------------------------------------------------------------------------

const MOTIFS = [
  ['long', 'C\'était trop long'],
  ['pasDemande', 'Ce n\'est pas ce que j\'avais demandé'],
  ['invente', 'Il a inventé des choses'],
  ['horsMission', 'Il est sorti de sa mission'],
  ['fichier', 'Il n\'a pas pu créer le fichier'],
  ['leger', 'Pas assez réfléchi'],
  ['autre', 'Autre chose'],
]

const REGLE = {
  long: 'Va à l\'essentiel : 10 lignes maximum, sauf si la demande en veut plus.',
  pasDemande: 'Avant de commencer, relis la demande. Si elle peut se comprendre de deux façons, ne devine pas : pose UNE question et arrête-toi.',
  invente: 'N\'affirme rien que tu n\'as pas lu dans la demande ou dans un fichier : sinon, écris « je ne sais pas ».',
  verifier: 'Avant de rendre ton travail, relis-le point par point et vérifie le critère « c\'est bien fait quand ».',
}

const ajouterRegle = (texte, titre, regle) => {
  const l = lireSection(texte, titre)
  if (l.some(x => sansTiret(x) === regle)) return null // déjà dans la fiche
  return ecrireSection(texte, titre, [...l, '- ' + regle])
}

/**
 * La correction, sans IA. Rend { ok, texte, explication } ou { ok:false, raison }.
 * raison : 'motif' (inconnu), 'deja' (la fiche le dit déjà), 'floue', 'passerelle'.
 */
function corriger(texte, motif, autre = '') {
  const v = vue(texte)
  const passerelle = v.ia !== 'claude'
  const fini = (nouveau, explication) => nouveau ? { ok: true, texte: nouveau, explication } : { ok: false, raison: 'deja' }
  switch (motif) {
    case 'long':
      return fini(ajouterRegle(texte, T_FACON, REGLE.long), 'Il saura qu\'on attend du court.')
    case 'pasDemande':
      return fini(ajouterRegle(texte, T_FACON, REGLE.pasDemande), 'Plutôt que de deviner, il posera une question. Une question coûte moins cher qu\'un travail à refaire.')
    case 'invente':
      return fini(ajouterRegle(texte, T_INTERDITS, REGLE.invente), 'Une IA invente quand on ne lui interdit pas de deviner. Maintenant, c\'est écrit noir sur blanc.')
    case 'horsMission': {
      const regle = `Ne fais que ta mission (« ${v.mission.replace(/[.!]+$/, '')} ») : pour toute autre demande, réponds en une phrase que ce n'est pas ton rôle.`
      return fini(ajouterRegle(texte, T_INTERDITS, regle), 'Plus sa mission est précise, mieux il reste dedans.')
    }
    case 'fichier': {
      if (passerelle) return { ok: false, raison: 'passerelle' }
      if (v.ecrit) return { ok: false, raison: 'deja' }
      const outils = outilsDe(texte)
      let nouveau = ecrireEntete(texte, 'tools', [...outils, 'Write', 'Edit'].join(', '))
      // « demander avant d'écrire » : sans personne pour répondre, il n'écrirait jamais
      const interdits = lireSection(nouveau, T_INTERDITS)
      const sans = interdits.filter(l => sansTiret(l) !== A.PHRASE_INTERDIT.fichiers)
      if (sans.length !== interdits.length) {
        nouveau = ecrireSection(nouveau, T_INTERDITS, sans.length ? sans : ['- Reste dans ta mission : pour tout le reste, renvoie vers Claude.'])
      }
      return fini(nouveau, 'Sa fiche ne lui donnait que le droit de lire. Il pourra créer des fichiers, mais seulement dans le dossier de son chantier.')
    }
    case 'leger': {
      if (passerelle) return { ok: false, raison: 'passerelle' }
      if (v.modele === 'haiku') {
        return fini(ecrireEntete(texte, 'model', 'sonnet'), 'Il passe à Sonnet : il réfléchit mieux, mais chaque note consomme plus (limite de 0,50 $ au lieu de 0,10 $).')
      }
      return fini(ajouterRegle(texte, T_FACON, REGLE.verifier), 'Il a déjà Sonnet, le modèle le plus fort de l\'équipe : on lui demande plutôt de se relire avant de rendre.')
    }
    case 'autre': {
      const t = A.ligne(autre, E.MAX_TEXTE)
      if (E.estFloue(t)) return { ok: false, raison: 'floue' }
      return fini(ajouterRegle(texte, T_FACON, phrase(t)), 'Ta règle est écrite dans sa fiche : il la lira à chaque tâche.')
    }
    default:
      return { ok: false, raison: 'motif' }
  }
}

// ---------------------------------------------------------------------------
//  « Modifier » : mission, critère, interdits, cerveau, droit d'écrire
// ---------------------------------------------------------------------------

function lireDescription(texte) {
  const brut = lireEntete(texte, 'description')
  const m = brut.match(/^"(.*)"$/)
  return m ? m[1].replace(/\\"/g, '"').replace(/\\\\/g, '\\') : brut
}

/** Rend { ok, texte, attention } ou { ok:false, raison:'mission' }. */
function modifier(texte, champs) {
  const c = champs && typeof champs === 'object' ? champs : {}
  const v = vue(texte)
  let t = texte
  if (typeof c.mission === 'string') {
    const mission = A.ligne(c.mission, E.MAX_TEXTE).replace(/[.!]+$/, '')
    if (E.estFloue(mission)) return { ok: false, raison: 'mission' }
    t = ecrireSection(t, T_MISSION, [mission + '.'])
    const suite = (lireDescription(t).match(/ À utiliser quand .*$/) || [''])[0]
    t = ecrireEntete(t, 'description', A.yaml(mission + '.' + suite))
  }
  if (typeof c.critere === 'string') {
    t = ecrireSection(t, T_CRITERE, [A.ligne(c.critere, E.MAX_TEXTE) || 'La personne dit que ça lui convient.'])
  }
  if (Array.isArray(c.interdits)) {
    const regles = c.interdits.map(x => A.ligne(x, E.MAX_TEXTE).replace(/^-\s*/, '')).filter(Boolean).slice(0, MAX_REGLES)
    t = ecrireSection(t, T_INTERDITS, (regles.length ? regles : ['Reste dans ta mission : pour tout le reste, renvoie vers Claude.']).map(r => '- ' + phrase(r)))
  }
  if (v.ia === 'claude') { // une passerelle garde son terminal et Haiku
    if (c.modele === 'haiku' || c.modele === 'sonnet') t = ecrireEntete(t, 'model', c.modele)
    if (typeof c.ecrit === 'boolean' || typeof c.web === 'boolean') {
      const dit = k => typeof c[k] === 'boolean' ? c[k] : v[k]
      const acces = ['lire', ...(dit('ecrit') ? ['ecrire'] : []), ...(dit('web') ? ['web'] : [])]
      t = ecrireEntete(t, 'tools', A.outilsDe(acces).join(', '))
    }
  }
  const apres = vue(t)
  const contradiction = apres.ecrit && apres.interdits.includes(A.PHRASE_INTERDIT.fichiers)
  return {
    ok: true, texte: t,
    attention: contradiction ? 'Il peut écrire, mais sa fiche lui dit de demander d\'abord : comme personne ne peut lui répondre pendant une tâche, il n\'écrira rien. Enlève cette règle si tu veux qu\'il crée des fichiers.' : '',
  }
}

// ---------------------------------------------------------------------------
//  Sur le disque
// ---------------------------------------------------------------------------

/** Retrouve un collègue réel. Rend { ok, collegue, piece, cible, texte }. */
function trouver(racine, etat, zone, fichier) {
  const c = A.lireEquipe(racine, etat).find(x => x.zone === zone && x.fichier === fichier)
  const piece = (etat && etat.pieces || []).find(p => p.cle === zone)
  if (!c || !piece) return { ok: false, raison: 'collegue' }
  const cible = dansRacine(racine, path.join(piece.dossier, A.DOSSIER_AGENTS, c.fichier + '.md'))
  let texte = ''
  try { texte = fs.readFileSync(cible, 'utf8') } catch { return { ok: false, raison: 'collegue' } }
  return { ok: true, collegue: c, piece, cible, texte, relatif: path.join(piece.dossier, A.DOSSIER_AGENTS, c.fichier + '.md') }
}

const horodatage = (d = new Date()) => d.toISOString().replace(/[:.]/g, '-')

function dossierVersions(racine, t) {
  return dansRacine(racine, path.join(t.piece.dossier, DOSSIER_VERSIONS, t.collegue.fichier))
}

/** Garde l'ancienne fiche (les 10 dernières), puis écrit la nouvelle. */
function remplacer(racine, t, nouveau) {
  const d = dossierVersions(racine, t)
  fs.mkdirSync(d, { recursive: true })
  fs.writeFileSync(path.join(d, horodatage() + '.md'), t.texte, 'utf8')
  const anciennes = fs.readdirSync(d).filter(f => f.endsWith('.md')).sort()
  for (const f of anciennes.slice(0, Math.max(0, anciennes.length - MAX_VERSIONS))) fs.rmSync(path.join(d, f))
  fs.writeFileSync(t.cible, nouveau, 'utf8')
}

/** Remet la dernière version gardée. */
function annuler(racine, t) {
  const d = dossierVersions(racine, t)
  let versions = []
  try { versions = fs.readdirSync(d).filter(f => f.endsWith('.md')).sort() } catch { /* aucune */ }
  if (!versions.length) return { ok: false, raison: 'rien' }
  const derniere = path.join(d, versions[versions.length - 1])
  const avant = t.texte
  const texte = fs.readFileSync(derniere, 'utf8')
  fs.writeFileSync(t.cible, texte, 'utf8')
  fs.rmSync(derniere)
  return { ok: true, ecart: ecart(avant, texte) }
}

/** Renvoyer : la fiche quitte .claude/agents pour « anciens-collegues ». Rien n'est supprimé. */
function renvoyer(racine, t) {
  const d = dansRacine(racine, path.join(t.piece.dossier, DOSSIER_ANCIENS))
  fs.mkdirSync(d, { recursive: true })
  let nom = t.collegue.fichier + '.md'
  for (let i = 2; fs.existsSync(path.join(d, nom)); i++) nom = `${t.collegue.fichier}-${i}.md`
  fs.renameSync(t.cible, path.join(d, nom))
  return { ok: true, archive: nom, dossier: path.join(t.piece.dossier, DOSSIER_ANCIENS) }
}

/** Réembaucher un ancien : sa fiche revient, si personne n'a pris sa place. */
function reembaucher(racine, etat, zone, archive) {
  const piece = (etat && etat.pieces || []).find(p => p.cle === zone)
  if (!piece || !/^[a-z0-9-]+\.md$/.test(String(archive))) return { ok: false, raison: 'collegue' }
  const source = dansRacine(racine, path.join(piece.dossier, DOSSIER_ANCIENS, archive))
  let texte = ''
  try { texte = fs.readFileSync(source, 'utf8') } catch { return { ok: false, raison: 'collegue' } }
  const fichier = A.slug(lireEntete(texte, 'name') || archive.slice(0, -3))
  const cible = dansRacine(racine, path.join(piece.dossier, A.DOSSIER_AGENTS, fichier + '.md'))
  if (fs.existsSync(cible)) return { ok: false, raison: 'existe' }
  fs.mkdirSync(path.dirname(cible), { recursive: true })
  fs.renameSync(source, cible)
  return { ok: true, fichier, nom: vue(texte).nom }
}

/**
 * Une ancienne fiche passerelle appelait l'autre IA par son CHEMIN
 * (`& "C:\...\agy.exe" -p`). Claude Code ne sait pas l'autoriser seule :
 * on la réécrit PAR SON NOM (`agy -p`). Rend le nouveau texte, ou null.
 */
function migrerPasserelle(texte) {
  if (vue(texte).ia === 'claude') return null
  let nouveau = String(texte).replace(/(?:& )?"[^"\n]*[\\/](agy\.ps1|agy|codex)(?:\.exe|\.cmd)?"/g, (_, nom) => nom)
  // et il rend le résultat lui-même, pas seulement « c'est fait »
  // Codex : --json pour savoir ce qu'il consomme, et comment lire sa réponse
  if (vue(texte).ia === 'codex' && !nouveau.includes('exec --json')) {
    nouveau = nouveau.replace(/\bcodex exec --skip-git-repo-check\b/g, 'codex exec --json --skip-git-repo-check')
    if (!nouveau.includes(A.LECTURE_CODEX[0])) nouveau = nouveau.replace(/^(3\. Codex travaille en LECTURE SEULE.*)$/m, (l) => l + '\n' + A.LECTURE_CODEX.join('\n'))
  }
  if (!nouveau.includes(A.REGLE_RENDU)) nouveau = nouveau.replace(/^(- Revérifie TOUJOURS .*)$/m, (l) => l + '\n' + A.REGLE_RENDU)
  return nouveau === texte ? null : nouveau
}

module.exports = {
  migrerPasserelle, MOTIFS, REGLE, DOSSIER_ANCIENS, lireSection, ecrireSection, lireEntete, ecrireEntete,
  vue, ecart, corriger, modifier, trouver, remplacer, annuler, renvoyer, reembaucher,
}
