// Le seul pont entre la page et le système. La page peut DEMANDER, jamais
// choisir un chemin ni lancer une commande : tout est revalidé dans main.js.
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('claude', {
  etat: () => ipcRenderer.invoke('claude:etat'),
  installer: () => ipcRenderer.invoke('claude:installer'),
  connecter: () => ipcRenderer.invoke('claude:connecter'),
  offres: () => ipcRenderer.invoke('claude:offres'),
  aide: () => ipcRenderer.invoke('claude:aide'),
})

// Chaque nom correspond à une action de main.js, et à elle seule : la page ne
// peut pas inventer un canal.
const ACTIONS = [
  'etat', 'apercu', 'creer', 'ouvrirDossier', 'ajouterPiece', 'modifierPiece', 'fermerPiece',
  'profil', 'regler', 'decorer', 'habiller', 'decouvrir', 'courrier',
  'lettre', 'choisirDocument', 'ouvrirFichier', 'poster', 'arreter', 'comparer',
  'avis', 'depenses', 'diagnostic', 'ouvrirChantier', 'ficheCollegue', 'corrigerFiche',
  'modifierFiche', 'annulerFiche', 'renvoyer', 'reembaucher', 'apercuAgent', 'embaucher',
  'ia', 'activerIA', 'ouvrirDoc', 'ouvrirLien', 'ouvrirLienDe', 'lireFichier',
  'chefQuestions', 'chefPlan', 'chefSecours', 'chefArreter',
  'demarrerProjet', 'validerEtape', 'rouvrirEtape', 'modifierProjet', 'rangerProjet',
]
const api = {}
for (const nom of ACTIONS) api[nom] = (...args) => ipcRenderer.invoke('openspace:' + nom, ...args)
// le direct : ce que fait un collègue pendant qu'il travaille
api.surDirect = suite => { ipcRenderer.on('openspace:direct', (_e, d) => suite(d)) }
contextBridge.exposeInMainWorld('openspace', api)
