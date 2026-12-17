// OpenSpace — relier l'appli à Claude Code. Processus principal UNIQUEMENT.
//
// Trois vérifications, aucune ne coûte un token (aucun appel au modèle) :
//   ① installé  → on trouve le programme `claude` et il répond à --version
//   ② connecté  → `claude auth status` (commande officielle : code 0 = connecté)
//   ③ compte adapté → l'offre gratuite n'inclut pas Claude Code ; une clé API
//      présente sur le PC est TOUJOURS utilisée, même avec un abonnement, et
//      facture à l'usage : on le signale.
// Sources (2026-12-16) : code.claude.com/docs/en/setup.md, authentication.md,
// cli-reference.md, troubleshoot-install.md.
//
// Installer et se connecter se font dans une FENÊTRE VISIBLE, après un clic
// de l'utilisateur, avec les commandes officielles d'Anthropic. L'appli ne
// voit ni ne touche jamais aux identifiants.
'use strict'

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFile, spawn } = require('node:child_process')
const { trouverExe, dossiersCommuns } = require('./connecteurs')

// Les commandes officielles (setup.md, « Native install », recommandée)
const INSTALLATION = {
  win32: 'irm https://claude.ai/install.ps1 | iex',
  autre: 'curl -fsSL https://claude.ai/install.sh | bash',
}
const commandeInstallation = (systeme = process.platform) =>
  systeme === 'win32' ? INSTALLATION.win32 : INSTALLATION.autre

/** Les dossiers où les installeurs officiels rangent `claude`, en plus du PATH. */
function dossiersClaude(env = process.env, systeme = process.platform) {
  const d = dossiersCommuns(env, systeme === 'win32')
  if (systeme === 'win32') {
    const W = path.win32
    if (env.LOCALAPPDATA) d.push(W.join(env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links')) // WinGet
    if (env.APPDATA) d.push(W.join(env.APPDATA, 'npm', 'node_modules', '@anthropic-ai', 'claude-code', 'bin')) // npm
  } else {
    const maison = env.HOME || ''
    if (maison) d.push(path.join(maison, '.npm-global', 'bin'))
  }
  return d
}

/**
 * Sous Windows, npm installe un raccourci `claude.cmd` qu'on ne peut pas lancer
 * sans console. Il pointe vers le vrai programme (un .exe, d'après la doc) :
 * on lit le raccourci pour y trouver ce chemin. Rien n'est exécuté.
 */
function exeDuRaccourciNpm(env, existe, lire) {
  if (!env.APPDATA) return null
  const W = path.win32 // un raccourci Windows : chemins à la façon Windows, sur tous les systèmes
  const raccourci = W.join(env.APPDATA, 'npm', 'claude.cmd')
  if (!existe(raccourci)) return null
  let texte = ''
  try { texte = lire(raccourci) } catch { return null }
  // ex. "%~dp0\node_modules\@anthropic-ai\claude-code\bin\claude.exe"  (%~dp0 = le dossier du raccourci)
  for (const [, brut] of texte.matchAll(/"([^"\r\n]*\.exe)"/gi)) {
    const cible = W.normalize(brut.replace(/%~?dp0%?/i, W.dirname(raccourci) + W.sep))
    if (/claude/i.test(W.basename(cible)) && existe(cible)) return cible
  }
  return null
}

/** Le chemin complet de `claude`, ou null. */
function trouverClaude({ env = process.env, existe = fs.existsSync, lire = f => fs.readFileSync(f, 'utf8'), systeme = process.platform } = {}) {
  return trouverExe('claude', env, existe, dossiersClaude(env, systeme), systeme === 'win32')
    || (systeme === 'win32' ? exeDuRaccourciNpm(env, existe, lire) : null)
}

/** Lance un programme sans fenêtre et rend { code, sortie }. */
function executer(chemin, args, delai = 15_000) {
  return new Promise(resolve => {
    execFile(chemin, args, { windowsHide: true, timeout: delai }, (erreur, sortie) => {
      resolve({ code: erreur ? (typeof erreur.code === 'number' ? erreur.code : -1) : 0, sortie: String(sortie || '') })
    })
  })
}

/**
 * Ce qu'on garde de `claude auth status` : connecté ou non, la méthode et le
 * type d'abonnement. L'e-mail, l'organisation, etc. ne sont JAMAIS gardés.
 */
function resumerConnexion(code, sortie) {
  let j = {}
  try { j = JSON.parse(sortie) } catch { /* réponse illisible : on se fie au code */ }
  const connecte = code === 0 && j.loggedIn !== false && j.authMethod !== 'none'
  return {
    connecte,
    methode: connecte ? String(j.authMethod || '') : '',
    abonnement: connecte ? String(j.subscriptionType || j.planTier || '').toLowerCase() : '',
  }
}

/** ③ Le compte permet-il d'utiliser Claude Code ? null tant qu'on n'est pas connecté. */
function compteAdapte(connexion) {
  if (!connexion.connecte) return null
  return connexion.abonnement !== 'free'
}

/** Le tableau de bord complet, pour la page. Aucun chemin, aucun identifiant. */
async function lireEtat({ env = process.env, trouver = () => trouverClaude({ env }), lancer = executer } = {}) {
  const chemin = trouver()
  const vide = { installe: false, version: '', connecte: false, methode: '', abonnement: '', adapte: null }
  const cleApi = Boolean(env.ANTHROPIC_API_KEY)
  if (!chemin) return { chemin: null, resume: { ...vide, cleApi } }
  const v = await lancer(chemin, ['--version'])
  if (v.code !== 0) return { chemin: null, resume: { ...vide, cleApi } }
  const a = await lancer(chemin, ['auth', 'status'])
  const connexion = resumerConnexion(a.code, a.sortie)
  return {
    chemin,
    resume: { ...vide, installe: true, version: v.sortie.trim().split(/\s/)[0], ...connexion, adapte: compteAdapte(connexion), cleApi },
  }
}

// ---------------------------------------------------------------------------
//  Une fenêtre de terminal VISIBLE, pour installer ou se connecter
// ---------------------------------------------------------------------------

const FIN = 'Termine ! Tu peux fermer cette fenetre et revenir dans OpenSpace.'
const entreApostrophesPs = s => "'" + String(s).replace(/'/g, "''") + "'"
const entreApostrophesSh = s => "'" + String(s).replace(/'/g, "'\\''") + "'"

/**
 * Ouvre une fenêtre de terminal qui lance `commande` (texte fixe, jamais tapé
 * par l'utilisateur). Windows : une console PowerShell à elle. Mac : un fichier
 * .command ouvert dans Terminal (sans demander à « contrôler » Terminal).
 */
function ouvrirTerminal(commande, { systeme = process.platform, lancer = spawn, ecrire = fs.writeFileSync, dossier = os.tmpdir() } = {}) {
  if (systeme === 'win32') {
    const enfant = lancer('powershell.exe',
      ['-NoExit', '-NoProfile', '-Command', `${commande}; Write-Host ''; Write-Host '${FIN}'`],
      { detached: true, stdio: 'ignore', windowsHide: false })
    enfant.unref()
    return true
  }
  const fichier = path.join(dossier, 'openspace-claude-code.command')
  ecrire(fichier, `#!/bin/sh\n${commande}\necho\necho "${FIN}"\n`, { mode: 0o755 })
  const enfant = lancer('open', ['-a', 'Terminal', fichier], { detached: true, stdio: 'ignore' })
  enfant.unref()
  return true
}

const installer = (o = {}) => ouvrirTerminal(commandeInstallation(o.systeme), o)

/** Connexion officielle : `claude auth login` (ouvre le navigateur). */
function connecter(chemin, o = {}) {
  const systeme = o.systeme || process.platform
  const appel = systeme === 'win32' ? `& ${entreApostrophesPs(chemin)} auth login` : `${entreApostrophesSh(chemin)} auth login`
  return ouvrirTerminal(appel, o)
}

module.exports = {
  commandeInstallation, dossiersClaude, exeDuRaccourciNpm, trouverClaude,
  resumerConnexion, compteAdapte, lireEtat, ouvrirTerminal, installer, connecter,
}
