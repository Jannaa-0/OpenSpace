// Le seul pont entre la page et le système. La page peut DEMANDER, jamais
// choisir un chemin ni lancer une commande : tout est revalidé dans main.js.
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('claude', {
  etat: () => ipcRenderer.invoke('claude:etat'),
  installer: () => ipcRenderer.invoke('claude:installer'),
  connecter: () => ipcRenderer.invoke('claude:connecter'),
  offres: () => ipcRenderer.invoke('claude:offres'),
  aide: () => ipcRenderer.invoke('claude:aide'),
  demander: question => ipcRenderer.invoke('claude:demander', question),
})

contextBridge.exposeInMainWorld('openspace', {
  etat: () => ipcRenderer.invoke('openspace:etat'),
  apercu: reponses => ipcRenderer.invoke('openspace:apercu', reponses),
  creer: reponses => ipcRenderer.invoke('openspace:creer', reponses),
  ouvrirDossier: () => ipcRenderer.invoke('openspace:ouvrirDossier'),
  collegue: (zone, fichier) => ipcRenderer.invoke('openspace:collegue', zone, fichier),
  confierTache: demande => ipcRenderer.invoke('openspace:confierTache', demande),
  avisTache: (id, avis) => ipcRenderer.invoke('openspace:avisTache', id, avis),
  labo: demande => ipcRenderer.invoke('openspace:labo', demande),
  depenses: () => ipcRenderer.invoke('openspace:depenses'),
  diagnostic: () => ipcRenderer.invoke('openspace:diagnostic'),
  ouvrirChantier: zone => ipcRenderer.invoke('openspace:ouvrirChantier', zone),
  ficheCollegue: (zone, fichier) => ipcRenderer.invoke('openspace:ficheCollegue', zone, fichier),
  corrigerFiche: (zone, fichier, motif, autre, ecrire) => ipcRenderer.invoke('openspace:corrigerFiche', zone, fichier, motif, autre, ecrire),
  modifierFiche: (zone, fichier, champs) => ipcRenderer.invoke('openspace:modifierFiche', zone, fichier, champs),
  annulerFiche: (zone, fichier) => ipcRenderer.invoke('openspace:annulerFiche', zone, fichier),
  renvoyer: (zone, fichier) => ipcRenderer.invoke('openspace:renvoyer', zone, fichier),
  reembaucher: (zone, archive) => ipcRenderer.invoke('openspace:reembaucher', zone, archive),
  apercuAgent: poste => ipcRenderer.invoke('openspace:apercuAgent', poste),
  embaucher: poste => ipcRenderer.invoke('openspace:embaucher', poste),
  ia: () => ipcRenderer.invoke('openspace:ia'),
  activerIA: (cle, oui) => ipcRenderer.invoke('openspace:activerIA', cle, oui),
  ouvrirDoc: cle => ipcRenderer.invoke('openspace:ouvrirDoc', cle),
})
