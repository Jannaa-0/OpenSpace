// OpenSpace — processus principal (le seul qui a le droit de lancer Claude Code).
// La page (index.html) n'a AUCUN accès au système : elle passe par preload.js,
// qui n'expose qu'une liste d'actions fixe. Moindre privilège, appliqué à l'appli.

const { app, BrowserWindow, ipcMain, shell, dialog, Notification } = require('electron')
const { spawn } = require('node:child_process')
const path = require('node:path')
const fs = require('node:fs')
const arbo = require('./arborescence')
const agents = require('./agents')
const ia = require('./connecteurs')
const claudeCode = require('./claude-code')
const taches = require('./taches')
const fiches = require('./fiches')
const couts = require('./couts')
const diagnostic = require('./diagnostic')
const maison = require('./maison')
const chef = require('./chef')
const projets = require('./projets')
const J = require('./jeu-donnees')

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

/** La date d'ici (pas celle de Londres : après minuit, elles diffèrent). */
function aujourdhui() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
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

let fenetre = null
const versPage = (canal, donnees) => { if (fenetre && !fenetre.isDestroyed()) fenetre.webContents.send(canal, donnees) }

function ouvrirFenetre() {
  fenetre = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 620,
    show: false, // montrée une fois dessinée : pas d'éclair blanc
    backgroundColor: '#23264a',
    title: 'OpenSpace',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  fenetre.once('ready-to-show', () => fenetre.show())

  // La page ne va nulle part ailleurs et n'ouvre aucune fenêtre.
  fenetre.webContents.on('will-navigate', e => e.preventDefault())
  fenetre.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  // Quitter pendant qu'un collègue travaille : on demande avant de perdre son travail.
  fenetre.on('close', e => {
    if (!enCours.size || process.env.OPENSPACE_ESSAI) return
    const choix = dialog.showMessageBoxSync(fenetre, {
      type: 'question', buttons: ['Rester', 'Quitter quand même'], defaultId: 0, cancelId: 0, title: 'OpenSpace',
      message: enCours.size > 1 ? `${enCours.size} collègues travaillent encore.` : 'Un collègue travaille encore.',
      detail: 'Si tu quittes maintenant, leur travail s\'arrête et leur réponse est perdue.',
    })
    if (choix === 0) e.preventDefault()
  })
  fenetre.on('closed', () => { fenetre = null })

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

// L'accueil. La page envoie des réponses ; c'est ICI qu'elles sont revalidées
// et transformées en fichiers. La page ne choisit jamais un chemin.
/** Tout ce que la page a besoin de savoir pour dessiner l'open space. */
async function toutLire() {
  const r = racine(), etat = arbo.lireEtat(r)
  const t = await trouves(), choix = ia.lireChoix(r)
  const m = maison.lire(r)
  const equipe = etat ? agents.lireEquipe(r, etat).map(c => ({ ...c, plafond: taches.plafondDuCollegue(c) })) : [], carnet = taches.lireCarnet(r), lettres = etat ? maison.lireCourrier(r) : []
  return {
    version: app.getVersion(), racine: r, etat, equipe: equipe.map(c => ({
      ...c, id: idDe(c.zone, c.fichier),
      allure: m.allures[idDe(c.zone, c.fichier)] || maison.allureParDefaut(idDe(c.zone, c.fichier)),
      travaille: enCours.has(idDe(c.zone, c.fichier)),
      notes: carnet.taches.filter(x => x.ok && x.zone === c.zone && x.fichier === c.fichier).length,
    })),
    phrases: Object.fromEntries((etat ? etat.pieces : []).map(p => [p.cle, arbo.phraseDe(r, p)])),
    projets: projets.pourLaPage(r, etat, lettres),
    maison: m, jour: couts.duJour(carnet), notes: carnet.taches.filter(x => x.ok && !x.chef).length,
    nonLues: lettres.filter(l => !l.lue).map(l => ({ id: l.id, qui: idDe(l.zone, l.fichier) })),
    passerelles: Object.keys(await passerelles()), // les noms seulement : la page ne voit aucun chemin
    iaNouvelles: Object.keys(t).filter(c => !choix.vues.includes(c)),
  }
}
const idDe = (zone, fichier) => zone + '|' + fichier
ipcMain.handle('openspace:etat', toutLire)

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

// L'embauche. Le bureau est revérifié contre .openspace.json : la page ne
// désigne jamais un dossier, seulement la clé d'un bureau qui doit exister.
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
    cles: plan.cles,
    fichiers: plan.fichiers.map(f => ({ chemin: f.chemin, contenu: f.bloc })),
  }
})

ipcMain.handle('openspace:creer', (_e, reponses) => {
  try {
    const fait = arbo.creer(racine(), reponses, aujourdhui())
    for (const [r, quoi] of aCompter.splice(0)) compterClawd(r, quoi) // ce que Clawd a consommé pendant l'arrivée
    return { ok: true, ...fait }
  } catch (erreur) {
    return { ok: false, erreur: String(erreur && erreur.message || erreur) }
  }
})

ipcMain.handle('openspace:ouvrirDossier', () => shell.openPath(racine()))

// ---------------------------------------------------------------------------
//  L'open space : bureaux, décor, allures, souvenirs, réglages (voir maison.js)
// ---------------------------------------------------------------------------

/** Une action qui écrit : elle rend toujours un résultat, jamais une erreur brute. */
const sur = (canal, action) => ipcMain.handle(canal, async (_e, ...args) => {
  try {
    return await action(...args)
  } catch (erreur) {
    return { ok: false, raison: 'erreur', detail: String(erreur && erreur.message || erreur).slice(0, 200) }
  }
})

sur('openspace:ajouterPiece', (nom, description) => arbo.ajouterPiece(racine(), textes(nom), textes(description)))
sur('openspace:modifierPiece', (zone, b) => arbo.modifierPiece(racine(), textes(zone), b))
sur('openspace:fermerPiece', zone => {
  if (equipeActuelle().some(c => c.zone === textes(zone))) return { ok: false, raison: 'habitee' }
  return arbo.fermerPiece(racine(), textes(zone))
})
sur('openspace:profil', p => arbo.modifierProfil(racine(), p))
sur('openspace:regler', r => ({ ok: true, maison: maison.regler(racine(), r) }))
sur('openspace:decorer', (zone, a) => ({ ok: true, maison: maison.decorer(racine(), textes(zone), textes(a)) }))
sur('openspace:habiller', (zone, fichier, allure) => ({ ok: true, maison: maison.habiller(racine(), idDe(textes(zone), textes(fichier)), allure) }))
sur('openspace:decouvrir', cle => ({ ok: true, nouveau: maison.decouvrir(racine(), textes(cle)) }))
sur('openspace:courrier', () => maison.lireCourrier(racine()).map(l => ({ ...l, reponse: String(l.reponse || '').slice(0, 220) })))
sur('openspace:lettre', id => {
  const l = maison.lireLettre(racine(), textes(id))
  if (l) maison.marquerLue(racine(), l.id)
  return l
})
sur('openspace:choisirDocument', async zone => {
  const piece = pieceDe(zone)
  if (!piece) return { ok: false, raison: 'zone' }
  const r = await dialog.showOpenDialog(fenetre, { title: 'Joindre un document', buttonLabel: 'Joindre', properties: ['openFile'] })
  if (r.canceled || !r.filePaths[0]) return { ok: false, raison: 'annule' }
  return maison.recevoirDocument(arbo.dansRacine(racine(), piece.dossier), r.filePaths[0])
})
sur('openspace:ouvrirFichier', async (zone, relatif) => {
  const piece = pieceDe(zone)
  if (!piece) return { ok: false }
  const base = arbo.dansRacine(racine(), piece.dossier)
  const cible = arbo.dansRacine(base, textes(relatif))
  if (!fs.existsSync(cible)) return { ok: false, raison: 'absent' }
  // rien d'exécutable ne s'ouvre d'un clic : on montre seulement où il est
  if (maison.peutSouvrir(cible)) await shell.openPath(cible)
  else if (maison.estPage(cible)) { // une page web faite par un collègue : on demande avant
    const r = await dialog.showMessageBox(fenetre, {
      type: 'question', buttons: ['Ouvrir', 'Annuler'], defaultId: 0, cancelId: 1, title: 'OpenSpace',
      message: `Ouvrir « ${path.basename(cible)} » dans ton navigateur ?`, detail: 'Cette page a été fabriquée ici, par un collègue. Elle s\'ouvre comme n\'importe quelle page web : n\'y tape pas de mot de passe.',
    })
    if (r.response !== 0) return { ok: false, raison: 'annule' }
    await shell.openPath(cible)
  } else shell.showItemInFolder(cible)
  return { ok: true }
})

// Un texte écrit par un collègue se lit dans l'appli : inutile d'avoir un
// programme pour les .md. Seulement dans le dossier de ce bureau.
const texteDuBureau = (zone, relatif) => {
  const piece = pieceDe(textes(zone))
  return piece ? maison.lireTexte(arbo.dansRacine(arbo.dansRacine(racine(), piece.dossier), textes(relatif))) : { ok: false, raison: 'absent' }
}
sur('openspace:lireFichier', texteDuBureau)

// Un lien cité dans une réponse, ou dans un texte du bureau : seulement s'il y est
// VRAIMENT, et après avoir montré le site. (La page n'ouvre pas une adresse de son choix.)
sur('openspace:ouvrirLien', (id, url) => proposerLien((maison.lireLettre(racine(), textes(id)) || {}).reponse, url))
sur('openspace:ouvrirLienDe', (zone, relatif, url) => proposerLien(texteDuBureau(zone, relatif).texte, url))
async function proposerLien(source, url) {
  if (!/^https:\/\/[^\s]+$/.test(textes(url)) || !textes(source).includes(url)) return { ok: false }
  const r = await dialog.showMessageBox(fenetre, {
    type: 'question', buttons: ['Ouvrir', 'Annuler'], defaultId: 0, cancelId: 1, title: 'OpenSpace',
    message: `Ouvrir ${new URL(url).hostname} dans ton navigateur ?`, detail: 'Cette adresse a été citée par une IA : vérifie qu\'elle te paraît sérieuse.',
  })
  if (r.response === 0) await shell.openExternal(url)
  return { ok: r.response === 0 }
}

// ---------------------------------------------------------------------------
//  Confier une tâche à un collègue (voir taches.js). Tout est relu sur le
//  disque : la page ne fournit que la zone, le nom de fichier et la demande.
// ---------------------------------------------------------------------------

const textes = v => typeof v === 'string' ? v : ''

// Plusieurs collègues peuvent travailler en même temps, mais un seul par bureau :
// ainsi, un fichier créé est toujours attribué au bon.
const MAX_EN_MEME_TEMPS = 3
const enCours = new Map() // id → { zone, arreter }
const pieceDe = zone => (arbo.lireEtat(racine())?.pieces || []).find(p => p.cle === textes(zone))

function place(id, zone) {
  if (enCours.has(id)) return 'occupe'
  if (enCours.size >= MAX_EN_MEME_TEMPS) return 'complet'
  if ([...enCours.values()].some(t => t.zone === zone)) return 'piece'
  return ''
}

/** La réserve du jour est-elle vide ? (0 = pas de limite) */
function reserveVide() {
  const { reserve } = maison.lire(racine()).reglages
  return reserve > 0 && J.tasses(couts.duJour(taches.lireCarnet(racine())).jetons) >= reserve
}

/** Lance une tâche en prévenant la page de chaque geste. */
async function executer(plan, demande) {
  const id = idDe(plan.zone, plan.fichier)
  let quota = null
  const brut = await taches.lancer(cheminClaude, plan, demande, {
    surDepart: arreter => { const t = enCours.get(id); if (t) { t.arreter = arreter; if (t.annule) arreter() } },
    surEvenement: e => {
      quota = taches.quota(e) || quota
      const d = taches.direct(e)
      if (d) versPage('openspace:direct', { id, modele: plan.modele, ...d })
    },
  })
  if (quota) maison.changer(racine(), m => { m.quota = { ...quota, vu: new Date().toISOString() } })
  return taches.lireResultat(brut, { passerelle: Boolean(plan.passerelle) })
}

function prevenir(titre, corps) {
  if (!fenetre || fenetre.isDestroyed() || fenetre.isFocused() || process.env.OPENSPACE_ESSAI || !Notification.isSupported()) return
  const n = new Notification({ title: titre, body: corps, silent: true })
  n.on('click', () => { if (fenetre) { fenetre.show(); fenetre.focus() } })
  n.show()
}

sur('openspace:poster', async brut => {
  const d = brut && typeof brut === 'object' ? brut : {}
  const zone = textes(d.zone), fichier = textes(d.fichier), id = idDe(zone, fichier)
  const etat = arbo.lireEtat(racine())
  const precedente = d.suiteDe ? maison.lireLettre(racine(), textes(d.suiteDe)) : null
  if (d.suiteDe && (!precedente || precedente.zone !== zone || precedente.fichier !== fichier)) return { ok: false, raison: 'suite' }
  const prep = taches.preparer(racine(), etat, agents.lireEquipe(racine(), etat),
    { zone, fichier, demande: textes(d.demande), suite: Boolean(precedente) }, await passerelles())
  if (!prep.ok) return prep
  const refus = place(id, zone)
  if (refus) return { ok: false, raison: refus }
  if (reserveVide() && d.quandMeme !== true) return { ok: false, raison: 'reserve' }

  // une étape du plan de ce bureau : relue dans le projet, jamais crue sur parole
  const projet = projets.ouvert(projets.lire(racine()), pieceDe(zone))
  const voulue = precedente ? (projet && precedente.projet === projet.id ? precedente.etape : '') : textes(d.etape)
  const etape = projet && voulue ? projet.etapes.find(e => e.id === voulue && !e.faite && e.qui === fichier) : null

  // sur internet, il n'ouvre que les adresses écrites par la personne : dans cette note, celle d'avant, ou ses réponses
  if (prep.plan.web) prep.plan.sites = taches.sitesCites([prep.demande, precedente ? precedente.demande : '', etape ? projets.paroles(projet, etape) : ''].join('\n'))

  // le document joint : un nom rendu par « choisirDocument », revérifié ici
  let document = ''
  if (typeof d.document === 'string' && d.document) {
    const base = arbo.dansRacine(racine(), pieceDe(zone).dossier)
    const f = arbo.dansRacine(path.join(base, maison.RECUS), path.basename(d.document))
    if (!fs.existsSync(f)) return { ok: false, raison: 'document' }
    document = maison.RECUS + '/' + path.basename(f)
  }

  enCours.set(id, { zone, arreter: null, annule: false })
  try {
    await etatClaude()
    if (!cheminClaude) return { ok: false, raison: 'absent' }
    if (prep.plan.passerelle) { // une ancienne fiche appelait l'IA par son chemin : on la met à jour (ancienne version gardée)
      const t = fiches.trouver(racine(), etat, prep.plan.zone, prep.plan.fichier)
      const nouveau = t.ok && fiches.migrerPasserelle(t.texte)
      if (nouveau) fiches.remplacer(racine(), t, nouveau)
    }
    const note = etape && !precedente ? projets.noteComplete(racine(), etat, zone, etape.id, prep.demande) : prep.demande
    const demande = taches.avecSuite(precedente, note) + (document ? `\n\nDocument à lire pour cette demande : « ${document} »` : '')
    const avant = taches.photo(prep.plan.dossier)
    const r = await executer(prep.plan, demande)
    const apres = taches.photo(prep.plan.dossier), fichiers = taches.changements(avant, apres).slice(0, 30)
    // une étape demande un fichier précis : est-il vraiment là ? Sinon, la page le dit avant de passer à la suite.
    const manque = etape && r.ok ? taches.manquants(prep.demande, apres) : []
    const inchange = Boolean(etape && r.ok && prep.plan.ecrit && !fichiers.length && taches.fichiersNommes(prep.demande).length)
    const idTache = taches.noterDansCarnet(racine(), prep.plan, prep.demande, r)
    const lettre = {
      id: idTache, date: new Date().toISOString(), zone, fichier, nom: prep.plan.nom, modele: prep.plan.modele, ia: prep.plan.ia,
      demande: prep.demande, document, suiteDe: precedente ? precedente.id : '', reponse: r.texte, ok: r.ok, raison: r.raison,
      fichiers, jetons: r.jetons, lu: r.lu, ecrit: r.ecrit, coutUSD: r.coutUSD, duree: r.duree, plafond: prep.plan.plafond,
      refus: r.refus, autre: r.autre, avis: '', lue: false, ...(etape ? { projet: projet.id, etape: etape.id, manque, inchange } : {}),
    }
    maison.garderLettre(racine(), lettre)
    if (r.raison !== 'arret') prevenir(r.ok ? `${prep.plan.nom} t'a répondu` : `${prep.plan.nom} n'a pas pu finir`, prep.demande.slice(0, 90))
    const carnet = taches.lireCarnet(racine())
    return {
      ok: true, lettre, jour: couts.duJour(carnet), quota: maison.lire(racine()).quota,
      habitude: couts.habitude(carnet, zone, fichier, idTache, r.jetons), conseils: couts.conseils(carnet, equipeActuelle()),
    }
  } finally {
    enCours.delete(id)
  }
})

sur('openspace:arreter', (zone, fichier) => {
  const t = enCours.get(idDe(textes(zone), textes(fichier)))
  if (!t) return { ok: false }
  t.annule = true
  if (t.arreter) t.arreter()
  return { ok: true }
})

// ---------------------------------------------------------------------------
//  Clawd, chef de projet (voir chef.js et projets.js). Il réfléchit sur un clic,
//  jamais tout seul ; ce qu'il propose n'est écrit qu'une fois accepté.
// ---------------------------------------------------------------------------

let reflexion = null // une seule idée à la fois
const aCompter = []  // à l'arrivée, rien n'est encore écrit sur l'ordinateur : on notera après

/** Ce que Clawd consomme entre dans le carnet, comme le reste. */
function compterClawd(r, quoi) {
  if (!r.jetons) return
  if (!arbo.lireEtat(racine())) return void aCompter.push([r, quoi])
  taches.noterDansCarnet(racine(), { zone: '', fichier: 'clawd', modele: chef.MODELE, chef: true }, quoi, r)
}

async function reflechir(consigne, quoi, quandMeme, comprendre) {
  if (reflexion) return { ok: false, raison: 'occupe' }
  if (arbo.lireEtat(racine()) && reserveVide() && quandMeme !== true) return { ok: false, raison: 'reserve' }
  const moi = reflexion = { arreter: null, annule: false }
  try {
    await etatClaude()
    if (!cheminClaude) return { ok: false, raison: 'absent' }
    let texte = '', vu = '', quota = null
    const brut = await taches.lancer(cheminClaude, { args: chef.argsDe(), dossier: app.getPath('temp') }, consigne, {
      delai: chef.DELAI,
      surDepart: arreter => { moi.arreter = arreter; if (moi.annule) arreter() },
      surEvenement: e => { // on montre le plan qui s'écrit : une équipe, puis des étapes
        quota = taches.quota(e) || quota
        const d = taches.direct(e)
        if (!d || d.type !== 'texte') return
        texte += d.texte
        const la = chef.enRoute(texte), signe = JSON.stringify(la)
        if (signe !== vu) { vu = signe; versPage('openspace:direct', { id: 'clawd', type: 'plan', ...la }) }
      },
    })
    const r = taches.lireResultat(brut, { passerelle: false })
    compterClawd(r, quoi)
    if (quota && arbo.lireEtat(racine())) maison.changer(racine(), m => { m.quota = { ...quota, vu: new Date().toISOString() } })
    return r.ok ? { ...comprendre(r.texte), jetons: r.jetons } : { ok: false, raison: r.raison }
  } finally {
    reflexion = null
  }
}

/** Ce que Clawd sait en plus de l'idée : le bureau, son équipe, les réponses. Le bureau est relu ici. */
function contexteChef(d) {
  const etat = arbo.lireEtat(racine()), piece = etat && pieceDe(d.cle), equipe = piece ? projets.equipeDe(racine(), etat, piece.cle) : []
  return {
    idee: agents.ligne(textes(d.idee), chef.MAX_IDEE), guidage: chef.GUIDAGES.includes(d.guidage) ? d.guidage : 'ensemble',
    cle: piece ? piece.cle : '', bureau: piece ? piece.nom : '', phrase: piece ? arbo.phraseDe(racine(), piece) : '', equipe, places: 5 - equipe.length,
    teintes: equipe.map(c => (maison.lire(racine()).allures[idDe(c.zone, c.fichier)] || {}).teinte).filter(Boolean),
    reponses: (Array.isArray(d.reponses) ? d.reponses : []).slice(0, 5).map(r => ({ question: agents.ligne(textes(r && r.question), 140), reponse: agents.ligne(textes(r && r.reponse), 200) })).filter(r => r.question && r.reponse),
  }
}
/** Un plan, avec le bureau et les fiches qu'il aurait : la page peut déjà les montrer dans la scène. */
function presenter(r, c) {
  if (!r.ok) return r
  for (const x of r.plan.equipe) x.fichier = agents.slug(x.nom)
  if (!c.cle) {
    const base = r.plan.bureau || chef.nomDepuis(c.idee)
    let f = arbo.futur(racine(), base)
    for (let k = 2; !f.ok && f.raison === 'existe' && k < 10; k++) f = arbo.futur(racine(), `${base.slice(0, 36)} ${k}`)
    r.plan.bureau = f.ok ? f.nom : base
    r.plan.cle = f.ok ? f.cle : ''
  } else Object.assign(r.plan, { bureau: c.bureau, cle: c.cle })
  return r
}

sur('openspace:chefQuestions', brut => {
  const d = brut && typeof brut === 'object' ? brut : {}, c = contexteChef(d)
  if (c.idee.length < 3) return { ok: false, raison: 'vide' }
  return reflechir(chef.consigneQuestions(c), `Clawd prépare ses questions : ${c.idee}`, d.quandMeme, chef.lireQuestions)
})
sur('openspace:chefPlan', brut => {
  const d = brut && typeof brut === 'object' ? brut : {}, c = contexteChef(d), changement = agents.ligne(textes(d.changement), 400)
  // refaire la suite d'un projet commencé : c'est le projet du disque qui compte, pas celui de la page
  const projet = c.cle && changement && !d.plan ? projets.ouvert(projets.lire(racine()), pieceDe(c.cle)) : null
  if (projet) Object.assign(c, { idee: projet.idee || c.bureau, reponses: projet.reponses })
  if (c.idee.length < 3) return { ok: false, raison: 'vide' }
  const nom = f => (c.equipe.find(x => x.fichier === f) || {}).nom || f, faites = projet ? projet.etapes.filter(e => e.faite) : []
  let consigne = chef.consignePlan(c)
  if (projet) consigne = chef.consigneReprise(c, { but: projet.but, etapes: [...faites, ...projet.etapes.filter(e => !e.faite)].map(e => ({ titre: e.titre, qui: nom(e.qui), faite: Boolean(e.faite), resultat: agents.ligne(e.qui === 'toi' ? e.texte : e.fichiers.length ? 'fichiers créés : ' + e.fichiers.join(', ') : '', 300) })) }, changement)
  else if (changement) { const p = chef.lirePlan(d.plan, c); if (!p.ok) return p; consigne = chef.consigneReprise(c, p.plan, changement) }
  return reflechir(consigne, `Clawd prépare un plan : ${c.idee}`, d.quandMeme, t => presenter(chef.lirePlan(t, { ...c, faites: faites.length }), c))
})
// sans Claude (absent, ou en panne) : un plan passe-partout, qui ne coûte rien
sur('openspace:chefSecours', brut => { const c = contexteChef(brut && typeof brut === 'object' ? brut : {}); return presenter(chef.secours(c.idee, c), c) })
sur('openspace:chefArreter', () => {
  if (!reflexion) return { ok: false }
  reflexion.annule = true
  if (reflexion.arreter) reflexion.arreter()
  return { ok: true }
})

sur('openspace:demarrerProjet', (cle, brut) => projets.demarrer(racine(), arbo.lireEtat(racine()), textes(cle), brut))
sur('openspace:validerEtape', (cle, id, brut) => projets.valider(racine(), arbo.lireEtat(racine()), textes(cle), textes(id), brut))
sur('openspace:rouvrirEtape', (cle, id) => projets.rouvrir(racine(), arbo.lireEtat(racine()), textes(cle), textes(id)))
sur('openspace:modifierProjet', (cle, brut) => projets.modifier(racine(), arbo.lireEtat(racine()), textes(cle), brut))
sur('openspace:rangerProjet', cle => projets.ranger(racine(), arbo.lireEtat(racine()), textes(cle)))

// La balance : la même demande à Haiku puis à Sonnet
// (Sonnet), sans rien écrire, pour comparer.
sur('openspace:comparer', async brut => {
  const d = brut && typeof brut === 'object' ? brut : {}
  const etat = arbo.lireEtat(racine())
  const zone = textes(d.zone), fichier = textes(d.fichier), id = idDe(zone, fichier)
  const prep = taches.preparer(racine(), etat, agents.lireEquipe(racine(), etat), { zone, fichier, demande: textes(d.demande) })
  if (!prep.ok) return prep
  const refus = place(id, zone)
  if (refus) return { ok: false, raison: refus }
  if (reserveVide() && d.quandMeme !== true) return { ok: false, raison: 'reserve' }
  enCours.set(id, { zone, arreter: null, annule: false })
  try {
    await etatClaude()
    if (!cheminClaude) return { ok: false, raison: 'absent' }
    const res = {}
    for (const modele of ['haiku', 'sonnet']) {
      if (enCours.get(id).annule) return { ok: false, raison: 'arret' }
      const plan = { ...prep.plan, modele, modeleForce: modele, plafond: taches.plafondDe(modele, prep.plan.web), ecrit: false, labo: true }
      const r = await executer(plan, prep.demande)
      taches.noterDansCarnet(racine(), plan, prep.demande, r)
      res[modele] = r
    }
    return { ok: true, ...res, comparaison: couts.comparer(res.haiku, res.sonnet), actuel: prep.plan.modele, jour: couts.duJour(taches.lireCarnet(racine())) }
  } finally {
    enCours.delete(id)
  }
})

// « Mes dépenses » : le compteur du jour, chaque collègue, et les conseils de Clawd.
ipcMain.handle('openspace:depenses', () => {
  const carnet = taches.lireCarnet(racine())
  const equipe = equipeActuelle()
  return {
    jour: couts.duJour(carnet), quota: maison.lire(racine()).quota,
    equipe: equipe.map(c => ({ zone: c.zone, fichier: c.fichier, nom: c.nom, modele: c.modele === 'sonnet' ? 'sonnet' : 'haiku', ia: c.ia, cumul: taches.cumul(carnet, c.zone, c.fichier) })),
    conseils: couts.conseils(carnet, equipe), clawd: taches.cumul(carnet, '', 'clawd'),
  }
})

// « L'image qui enseigne » : ce que Clawd remarque dans l'équipe (sans IA).
ipcMain.handle('openspace:diagnostic', () => {
  const etat = arbo.lireEtat(racine())
  const pieces = (etat && etat.pieces) || []
  const equipe = agents.lireEquipe(racine(), etat)
  const embauches = {}
  for (const c of equipe) {
    const piece = pieces.find(p => p.cle === c.zone)
    try {
      const s = fs.statSync(arbo.dansRacine(racine(), path.join(piece.dossier, agents.DOSSIER_AGENTS, c.fichier + '.md')))
      // la plus ancienne des deux : une fiche recopiée garde sa date de modification
      embauches[c.zone + '|' + c.fichier] = Math.min(s.birthtimeMs || Infinity, s.mtimeMs || Infinity)
    } catch { /* fiche introuvable : on ne devine pas */ }
  }
  return diagnostic.observer({ pieces, equipe, carnet: taches.lireCarnet(racine()), embauches })
})

sur('openspace:avis', (id, avis) => {
  const ok = taches.donnerAvis(racine(), textes(id), textes(avis))
  const l = ok && maison.lireLettre(racine(), textes(id))
  if (l) maison.garderLettre(racine(), { ...l, avis: textes(avis), lue: true })
  return { ok }
})

// ---------------------------------------------------------------------------
//  La fiche d'un collègue : voir, corriger après un 👎, modifier, renvoyer
//  (voir fiches.js). Rien d'écrit sans clic ; l'ancienne version est gardée.
// ---------------------------------------------------------------------------

function trouverFiche(zone, fichier) {
  return fiches.trouver(racine(), arbo.lireEtat(racine()), textes(zone), textes(fichier))
}
const equipeActuelle = () => agents.lireEquipe(racine(), arbo.lireEtat(racine()))

ipcMain.handle('openspace:ficheCollegue', (_e, zone, fichier) => {
  const t = trouverFiche(zone, fichier)
  if (!t.ok) return t
  return { ok: true, vue: fiches.vue(t.texte), chemin: t.relatif, contenu: t.texte, motifs: fiches.MOTIFS }
})

ipcMain.handle('openspace:corrigerFiche', (_e, zone, fichier, motif, autre, ecrire) => {
  const t = trouverFiche(zone, fichier)
  if (!t.ok) return t
  const r = fiches.corriger(t.texte, textes(motif), textes(autre))
  if (!r.ok) return r
  if (ecrire === true) fiches.remplacer(racine(), t, r.texte)
  return { ok: true, ecrit: ecrire === true, explication: r.explication, ecart: fiches.ecart(t.texte, r.texte) }
})

ipcMain.handle('openspace:modifierFiche', (_e, zone, fichier, champs) => {
  const t = trouverFiche(zone, fichier)
  if (!t.ok) return t
  const r = fiches.modifier(t.texte, champs)
  if (!r.ok) return r
  const ec = fiches.ecart(t.texte, r.texte)
  if (ec.length) fiches.remplacer(racine(), t, r.texte)
  return { ok: true, ecart: ec, attention: r.attention }
})

ipcMain.handle('openspace:annulerFiche', (_e, zone, fichier) => {
  const t = trouverFiche(zone, fichier)
  return t.ok ? fiches.annuler(racine(), t) : t
})

ipcMain.handle('openspace:renvoyer', (_e, zone, fichier) => {
  const t = trouverFiche(zone, fichier)
  if (!t.ok) return t
  return { ...fiches.renvoyer(racine(), t), equipe: equipeActuelle() }
})

ipcMain.handle('openspace:reembaucher', (_e, zone, archive) => {
  const r = fiches.reembaucher(racine(), arbo.lireEtat(racine()), textes(zone), textes(archive))
  return r.ok ? { ...r, equipe: equipeActuelle() } : r
})

// Le dossier d'un bureau (là où le collègue a rangé son travail)
ipcMain.handle('openspace:ouvrirChantier', (_e, zone) => {
  const piece = (arbo.lireEtat(racine())?.pieces || []).find(p => p.cle === textes(zone))
  if (piece) shell.openPath(arbo.dansRacine(racine(), piece.dossier))
})

// Un seul open space ouvert à la fois : deux fenêtres écriraient dans les mêmes fichiers.
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => { if (fenetre) { if (fenetre.isMinimized()) fenetre.restore(); fenetre.focus() } })
  app.whenReady().then(ouvrirFenetre)
  app.on('window-all-closed', () => app.quit())
  // rien ne continue à consommer des tokens après la fermeture
  app.on('will-quit', () => { for (const t of [...enCours.values(), reflexion]) if (t && t.arreter) t.arreter() })
}
