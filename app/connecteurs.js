// OpenSpace — le catalogue des autres IA qu'un collègue peut faire travailler.
// Utilisé UNIQUEMENT par le processus principal.
//
// Règles (décidées le 2026-12-15, après recherche dans les docs officielles) :
//  - une IA n'entre dans le catalogue que si elle a une PORTE OFFICIELLE
//    (une commande documentée qui fait une tâche puis s'arrête)
//  - détection sans console : on cherche le programme (.exe) dans le PATH,
//    puis on lui demande sa version. Rien n'est envoyé, rien n'est installé
//  - rien n'est utilisé sans l'ACCORD de l'utilisateur (écran « Mes IA »),
//    gardé dans .openspace-ia.json
'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { execFile, execFileSync } = require('node:child_process')
const { dansRacine } = require('./arborescence')

const CATALOGUE = [
  {
    cle: 'antigravity',
    nom: 'Antigravity (Google)',
    exe: 'agy',
    // l'installeur officiel le range ici sous Windows (doc « Quickstart »)
    dossiers: env => [path.join(env.LOCALAPPDATA || '', 'agy', 'bin')],
    doc: 'https://antigravity.google/docs/cli/headless',
  },
  {
    cle: 'codex',
    nom: 'Codex (OpenAI)',
    exe: 'codex',
    // l'installeur officiel (install.ps1) range codex.exe ici sous Windows
    // (script lu le 2026-12-16). Une installation par npm ne laisse qu'un
    // codex.cmd, qu'on ne lance pas : l'installeur officiel propose d'ailleurs
    // de la remplacer.
    dossiers: env => [path.join(env.LOCALAPPDATA || '', 'Programs', 'OpenAI', 'Codex', 'bin')],
    doc: 'https://learn.chatgpt.com/docs/non-interactive-mode',
  },
]

const FICHIER_CHOIX = '.openspace-ia.json'

/**
 * Le PATH du Terminal, sur Mac et Linux. Une appli ouverte depuis le Finder
 * reçoit un PATH minimal (/usr/bin:/bin…) : sans ça, ni claude, ni agy, ni
 * Node (dont a besoin un claude installé par npm, nvm, Homebrew…) ne sont
 * trouvés. On demande donc au shell de connexion de l'utilisateur son PATH,
 * exactement comme le Terminal le voit. Rien d'autre n'est lu ni gardé.
 * Renvoie null sous Windows, ou si le shell ne répond pas (5 s maximum).
 */
const MARQUE = '__OPENSPACE_PATH__'
function pathDuShell(env = process.env, executer = execFileSync, systeme = process.platform) {
  if (systeme === 'win32') return null
  const shell = env.SHELL || (systeme === 'darwin' ? '/bin/zsh' : '/bin/sh')
  try {
    const sortie = executer(shell, ['-ilc', `printf '${MARQUE}%s${MARQUE}' "$PATH"`], {
      encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'],
    })
    // les marques isolent le PATH de tout ce qu'un .zshrc pourrait afficher
    const m = String(sortie).match(new RegExp(MARQUE + '([^\\n]*?)' + MARQUE))
    return m && m[1].trim() ? m[1].trim() : null
  } catch {
    return null
  }
}

/** Ajoute le PATH du Terminal à celui de l'appli (sans doublon). Mac/Linux seulement. */
function heriterPathDuTerminal(env = process.env, executer = execFileSync, systeme = process.platform) {
  const p = pathDuShell(env, executer, systeme)
  if (!p) return false
  const tous = [...p.split(':'), ...String(env.PATH || '').split(':')].filter(Boolean)
  env.PATH = [...new Set(tous)].join(':')
  return true
}

/**
 * Les dossiers où les installeurs officiels rangent leurs programmes.
 * Indispensable sur Mac : une appli lancée depuis le Finder ne reçoit PAS le
 * PATH du terminal, donc ~/.local/bin (claude, agy) y serait invisible.
 */
function dossiersCommuns(env, windows = process.platform === 'win32') {
  const maison = env.USERPROFILE || env.HOME || ''
  if (windows) return [path.join(maison, '.local', 'bin')]
  return [path.join(maison, '.local', 'bin'), '/opt/homebrew/bin', '/usr/local/bin']
}

/**
 * Cherche un programme dans le PATH (et quelques dossiers connus), sans shell.
 * Sous Windows, seulement les .exe : un .cmd ne se lance pas sans console.
 */
function trouverExe(nom, env, existe, enPlus = [], windows = process.platform === 'win32') {
  const extensions = windows ? ['.exe'] : ['']
  const dossiers = [...String(env.PATH || env.Path || '').split(path.delimiter), ...enPlus].filter(Boolean)
  for (const d of dossiers) {
    for (const e of extensions) {
      const f = path.join(d, nom + e)
      if (existe(f)) return f
    }
  }
  return null
}

/** Le programme répond-il à --version ? (10 s maximum, sans fenêtre) */
function repond(chemin) {
  return new Promise(resolve => {
    execFile(chemin, ['--version'], { windowsHide: true, timeout: 10_000 }, erreur => resolve(!erreur))
  })
}

/**
 * Ce qui est installé sur ce PC : { cle: { mode, chemin } }.
 * mode 'officiel' = la commande documentée ; mode 'perso' = la passerelle
 * personnelle de développement (agy.ps1), gardée en secours pour Antigravity.
 */
async function detecter({ env = process.env, existe = fs.existsSync, passerellePerso = null } = {}) {
  const trouves = {}
  for (const c of CATALOGUE) {
    const chemin = trouverExe(c.exe, env, existe, [...c.dossiers(env), ...dossiersCommuns(env)])
    if (chemin && await repond(chemin)) trouves[c.cle] = { mode: 'officiel', chemin }
  }
  if (!trouves.antigravity && passerellePerso && existe(passerellePerso)) {
    trouves.antigravity = { mode: 'perso', chemin: passerellePerso }
  }
  return trouves
}

// ---------------------------------------------------------------------------
//  L'accord de l'utilisateur
// ---------------------------------------------------------------------------

const cles = new Set(CATALOGUE.map(c => c.cle))
const propre = v => Array.isArray(v) ? [...new Set(v.filter(x => cles.has(x)))] : []

function lireChoix(racine) {
  try {
    const brut = JSON.parse(fs.readFileSync(dansRacine(racine, FICHIER_CHOIX), 'utf8'))
    return { actives: propre(brut.actives), vues: propre(brut.vues) }
  } catch {
    return { actives: [], vues: [] }
  }
}

function ecrireChoix(racine, choix) {
  const net = { actives: propre(choix.actives), vues: propre(choix.vues) }
  fs.writeFileSync(dansRacine(racine, FICHIER_CHOIX), JSON.stringify(net, null, 2), 'utf8')
  return net
}

/** Active ou coupe une IA. Une clé inconnue est ignorée. */
function activer(racine, cle, oui) {
  const choix = lireChoix(racine)
  if (!cles.has(cle)) return choix
  const actives = new Set(choix.actives)
  if (oui) actives.add(cle)
  else actives.delete(cle)
  return ecrireChoix(racine, { actives: [...actives], vues: [...choix.vues, cle] })
}

function marquerVues(racine, liste) {
  const choix = lireChoix(racine)
  return ecrireChoix(racine, { ...choix, vues: [...choix.vues, ...liste] })
}

/** Les IA utilisables pour une embauche : installées ET acceptées. */
function disponibles(trouves, choix) {
  const r = {}
  for (const cle of choix.actives) if (trouves[cle]) r[cle] = trouves[cle]
  return r
}

module.exports = { CATALOGUE, FICHIER_CHOIX, trouverExe, dossiersCommuns, pathDuShell, heriterPathDuTerminal, detecter, lireChoix, activer, marquerVues, disponibles }
