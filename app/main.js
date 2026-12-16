// OpenSpace — processus principal (le seul qui a le droit de lancer Claude Code).
// La page (index.html) n'a AUCUN accès au système : elle passe par preload.js,
// qui n'expose que deux fonctions. Moindre privilège, appliqué à l'appli.

const { app, BrowserWindow, ipcMain, shell } = require('electron')
const { spawn } = require('node:child_process')
const path = require('node:path')
const arbo = require('./arborescence')
const agents = require('./agents')
const ia = require('./connecteurs')
const claudeCode = require('./claude-code')

// Sur Mac, une appli ouverte depuis le Finder ne reçoit pas le PATH du
// Terminal : sans lui, Claude Code est « introuvable ». On le récupère
// AVANT toute recherche de programme. (Sans effet sous Windows.)
ia.heriterPathDuTerminal()

// Le dossier de l'utilisateur : Documents/OpenSpace. Visible, à lui, et
// effaçable d'un coup. On ne touche JAMAIS à ~/.claude.
// OPENSPACE_RACINE sert uniquement aux vérifications automatiques.
function racine() {
  return process.env.OPENSPACE_RACINE || path.join(app.getPath('documents'), 'OpenSpace')
}

// Les autres IA (voir connecteurs.js). La détection se fait une fois par
// lancement : on cherche le programme et on lui demande sa version, rien de plus.
// La passerelle perso de développement (agy.ps1) ne sert qu'en secours, si le CLI
// officiel d'Antigravity est absent. OPENSPACE_AGY permet de la déplacer.
// Elle passe par une interface INTERNE d'Antigravity : elle n'existe donc que
// dans la version de développement, JAMAIS dans l'appli installée.
let detection = null
function trouves() {
  if (!detection) {
    detection = ia.detecter({
      passerellePerso: app.isPackaged ? null
        : process.env.OPENSPACE_AGY || path.join(app.getPath('documents'), 'CLAUDE', 'Antigravity', 'agy.ps1'),
    })
  }
  return detection
}

/** Les IA utilisables pour embaucher : installées ET acceptées par l'utilisateur. */
async function passerelles() {
  return ia.disponibles(await trouves(), ia.lireChoix(racine()))
}

/** Ce que l'écran « Mes IA » montre. Aucun chemin n'est envoyé à la page. */
async function listeIA() {
  const t = await trouves(), choix = ia.lireChoix(racine())
  return ia.CATALOGUE.map(c => ({
    cle: c.cle, nom: c.nom,
    trouve: Boolean(t[c.cle]), mode: t[c.cle] ? t[c.cle].mode : '',
    actif: choix.actives.includes(c.cle) && Boolean(t[c.cle]),
  }))
}

function aujourdhui() {
  return new Date().toISOString().slice(0, 10)
}

// Le binaire officiel, déjà installé et connecté par l'utilisateur.
// Jamais modifié, jamais embarqué, jamais d'identifiant touché.
// Le chemin COMPLET de claude est recherché à chaque vérification (voir
// claude-code.js) : s'il vient d'être installé, l'appli le voit sans redémarrer.
let cheminClaude = null
async function etatClaude() {
  const { chemin, resume } = await claudeCode.lireEtat()
  cheminClaude = chemin
  // aucun chemin, aucun identifiant ne part vers la page ; la commande
  // officielle d'installation est montrée à l'utilisateur avant le clic
  return { ...resume, commande: claudeCode.commandeInstallation() }
}

// Appel sobre, mesuré le 2026-12-15 : ~1 000 jetons au lieu de ~90 000.
// --strict-mcp-config est ce qui fait la différence (les serveurs MCP de
// l'utilisateur pèsent ~89 000 jetons de définitions d'outils).
const OPTIONS_SOBRES = [
  '--model', 'haiku',
  '--tools', '',
  '--no-session-persistence',
  '--disable-slash-commands',
  '--strict-mcp-config',
]

const CONSIGNE = [
  'Tu es Clawd, le petit manager mignon de l\'application OpenSpace.',
  'Tu aides la personne à construire son équipe d\'agents Claude Code.',
  'Réponds en français, avec chaleur, en trois phrases au plus.',
].join(' ')

const LONGUEUR_MAX = 2000
const DELAI_MAX_MS = 120_000

function demander(question) {
  return new Promise(resolve => {
    if (typeof question !== 'string' || !question.trim()) {
      return resolve({ ok: false, raison: 'vide' })
    }
    const texte = question.slice(0, LONGUEUR_MAX)

    // La question passe par l'entrée standard, jamais par la ligne de commande :
    // aucun guillemet ni retour à la ligne de l'utilisateur ne peut s'y glisser.
    if (!cheminClaude) return resolve({ ok: false, raison: 'absent' })
    const enfant = spawn(
      cheminClaude,
      ['-p', '--output-format', 'json', ...OPTIONS_SOBRES, '--system-prompt', CONSIGNE],
      { windowsHide: true, cwd: app.getPath('userData') },
    )

    let sortie = ''
    let erreurs = ''
    const minuterie = setTimeout(() => enfant.kill(), DELAI_MAX_MS)

    enfant.stdout.on('data', d => { sortie += d })
    enfant.stderr.on('data', d => { erreurs += d })
    enfant.on('error', () => {
      clearTimeout(minuterie)
      resolve({ ok: false, raison: 'absent' })
    })
    enfant.on('close', () => {
      clearTimeout(minuterie)
      try {
        const j = JSON.parse(sortie)
        const u = j.usage ?? {}
        resolve({
          ok: !j.is_error,
          texte: j.result ?? '',
          jetons: (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0)
            + (u.cache_creation_input_tokens ?? 0) + (u.output_tokens ?? 0),
        })
      } catch {
        resolve({ ok: false, raison: 'illisible', detail: (erreurs || sortie).slice(0, 400) })
      }
    })

    enfant.stdin.end(texte)
  })
}

function ouvrirFenetre() {
  const fenetre = new BrowserWindow({
    width: 900,
    height: 680,
    backgroundColor: '#faf6ee',
    title: 'OpenSpace',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  // La page ne va nulle part ailleurs et n'ouvre aucune fenêtre.
  fenetre.webContents.on('will-navigate', e => e.preventDefault())
  fenetre.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  fenetre.loadFile(path.join(__dirname, 'index.html'))
}

ipcMain.handle('claude:etat', () => etatClaude())

// Installer / se connecter : une fenêtre VISIBLE, après un clic, avec les
// commandes officielles d'Anthropic. Rien n'est lancé sans l'utilisateur.
ipcMain.handle('claude:installer', () => claudeCode.installer())
ipcMain.handle('claude:connecter', async () => {
  await etatClaude()
  return cheminClaude ? claudeCode.connecter(cheminClaude) : false
})
ipcMain.handle('claude:offres', () => shell.openExternal('https://claude.com/pricing'))
ipcMain.handle('claude:aide', () => shell.openExternal('https://code.claude.com/docs/en/setup'))
ipcMain.handle('claude:demander', (_e, question) => demander(question))

// L'accueil. La page envoie des réponses ; c'est ICI qu'elles sont revalidées
// et transformées en fichiers. La page ne choisit jamais un chemin.
ipcMain.handle('openspace:etat', async () => {
  const etat = arbo.lireEtat(racine())
  const t = await trouves(), choix = ia.lireChoix(racine())
  return {
    racine: racine(), etat,
    equipe: etat ? agents.lireEquipe(racine(), etat) : [],
    passerelles: Object.keys(await passerelles()), // les noms seulement : la page ne voit aucun chemin
    iaNouvelles: Object.keys(t).filter(c => !choix.vues.includes(c)), // trouvées, jamais présentées
  }
})

// L'écran « Mes IA » : l'utilisateur décide. Rien ne s'active sans lui.
ipcMain.handle('openspace:ia', async () => {
  if (arbo.lireEtat(racine())) ia.marquerVues(racine(), Object.keys(await trouves()))
  return listeIA()
})

ipcMain.handle('openspace:activerIA', async (_e, cle, oui) => {
  if (!arbo.lireEtat(racine())) return listeIA()
  if (typeof cle === 'string' && (await trouves())[cle]) ia.activer(racine(), cle, oui === true)
  return listeIA()
})

// La doc officielle d'une IA du catalogue, dans le navigateur. Seulement ces adresses-là.
ipcMain.handle('openspace:ouvrirDoc', (_e, cle) => {
  const c = ia.CATALOGUE.find(x => x.cle === cle)
  if (c && c.doc.startsWith('https://')) shell.openExternal(c.doc)
})

// L'embauche. La zone est revérifiée contre .openspace.json : la page ne
// désigne jamais un dossier, seulement une clé de pièce qui doit exister.
ipcMain.handle('openspace:apercuAgent', async (_e, poste) => {
  const plan = agents.planifier(racine(), arbo.lireEtat(racine()), poste, await passerelles())
  if (!plan.ok) return plan
  return { ok: true, chemin: plan.chemin, contenu: plan.contenu, existe: plan.existe }
})

ipcMain.handle('openspace:embaucher', async (_e, poste) => {
  try {
    const p = await passerelles()
    const etat = arbo.lireEtat(racine())
    const r = agents.embaucher(racine(), etat, poste, p)
    return r.ok ? { ...r, equipe: agents.lireEquipe(racine(), etat) } : r
  } catch (erreur) {
    return { ok: false, raison: 'erreur', erreur: String(erreur && erreur.message || erreur) }
  }
})

ipcMain.handle('openspace:apercu', (_e, reponses) => {
  const plan = arbo.planifier(reponses)
  return {
    racine: racine(),
    pieces: plan.pieces,
    fichiers: plan.fichiers.map(f => ({ chemin: f.chemin, contenu: f.bloc })),
  }
})

ipcMain.handle('openspace:creer', (_e, reponses) => {
  try {
    return { ok: true, ...arbo.creer(racine(), reponses, aujourdhui()) }
  } catch (erreur) {
    return { ok: false, erreur: String(erreur && erreur.message || erreur) }
  }
})

ipcMain.handle('openspace:ouvrirDossier', () => shell.openPath(racine()))

app.whenReady().then(ouvrirFenetre)
app.on('window-all-closed', () => app.quit())
